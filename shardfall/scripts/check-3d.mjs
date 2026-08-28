/**
 * Prove the picture is not lying about where anything is.
 *
 * ARCH.md section 2 commits to this from M1 rather than after a bug report,
 * because the first game shipped exactly this class of fault twice: markers
 * nudged a few units toward the camera drew high enough that players said
 * "the jump does not reach the guide line", and platforms drawn half a width
 * off let players fall through ground that looked solid. Neither shows up in a
 * screenshot. Both show up here, in numbers.
 *
 * Three things are checked, in a real browser against a real running game:
 *   1. the play plane projects exactly 1:1 — one logical pixel is one on screen
 *   2. every gameplay object sits on that plane
 *   3. the blocks drawn line up with the cells the grid says are solid
 *
 *   npm run check:3d
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.CHECK_PORT ?? 5178);
const BASE = `http://localhost:${PORT}/`;
/** Sub-pixel tolerance. Anything above this is visible on a phone. */
const EPS = 0.01;

const fails = [];
const check = (ok, msg) => {
  if (!ok) fails.push(msg);
};

const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn(`${root}node_modules/.bin/vite`, ['--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
server.stdout.on('data', (d) => (log += d));
server.stderr.on('data', (d) => (log += d));
const stop = () => server.kill('SIGTERM');
process.on('exit', stop);

try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(BASE)).ok) break;
    } catch {
      /* not up yet */
    }
    if (i > 60) throw new Error(`dev server never came up\n${log}`);
    await new Promise((r) => setTimeout(r, 500));
  }

  const preinstalled = `${process.env.PLAYWRIGHT_BROWSERS_PATH ?? ''}/chromium`;
  const exe =
    process.env.CHROMIUM_PATH ??
    (process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(preinstalled) ? preinstalled : null);
  const browser = await chromium.launch({
    ...(exe ? { executablePath: exe } : {}),
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
  page.on('pageerror', (e) => fails.push(`pageerror: ${e.message}`));

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas#stage');
  await page.locator('.title__play').click();
  // Wait for the HUD: starting a run clears held input, so pressing before the
  // title finishes fading would be thrown away and nothing would move.
  await page.waitForSelector('.hud:not([hidden])', { timeout: 3000 });
  // Dig for a moment so there are enemies, bullets and items to inspect.
  await page.mouse.move(195, 400);
  await page.mouse.down();
  await page.waitForTimeout(2500);
  await page.mouse.up();
  await page.waitForTimeout(200);

  const probe = await page.evaluate(() => {
    const g = window.__shardfall;
    if (!g) return { error: 'no dev handle on window' };
    const THREE_Z = 0;
    const { stage } = g;
    const run = g.run;
    const cam = stage.camera;

    // --- 1. does the play plane measure 1:1? ---
    // Project two points a known distance apart on z = 0 and compare.
    const project = (x, y) => {
      const v = new (Object.getPrototypeOf(cam.position).constructor)(x, y, THREE_Z);
      v.project(cam);
      return v;
    };
    const a = project(0, cam.position.y);
    const b = project(100, cam.position.y);
    // NDC spans 2 across the viewport, which is T.W logical px wide.
    const pxPerUnit = (((b.x - a.x) / 2) * 360) / 100;

    // --- 2. is everything on the plane? ---
    const offPlane = [];
    const seen = [];
    stage.scene.traverse((o) => {
      if (!o.isMesh && !o.isInstancedMesh) return;
      const name = o.geometry?.type ?? 'mesh';
      if (o.isInstancedMesh) {
        if (o.count === 0) return;
        const m = new (Object.getPrototypeOf(o.matrix).constructor)();
        let worstZ = 0;
        for (let i = 0; i < o.count; i++) {
          o.getMatrixAt(i, m);
          const z = m.elements[14];
          if (Math.abs(z) > Math.abs(worstZ)) worstZ = z;
        }
        // A mesh may opt out by saying why, in code. The exception is then
        // printed on every run rather than living in someone's memory.
        seen.push({ name, count: o.count, worstZ, exempt: o.userData.offPlane ?? null });
      }
    });

    // --- 3. do the drawn blocks match the grid? ---
    // Read the block instance positions back and compare with grid.solid().
    const blocks = [];
    stage.scene.traverse((o) => {
      if (o.isInstancedMesh && o.geometry?.type === 'BoxGeometry' && o.count > 50) blocks.push(o);
    });
    const mismatches = [];
    let checked = 0;
    if (blocks.length && run) {
      const mesh = blocks[0];
      const m = new (Object.getPrototypeOf(mesh.matrix).constructor)();
      for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, m);
        const wx = m.elements[12];
        const wy = m.elements[13];
        const wz = m.elements[14];
        // Undo the mapping the renderer used: X = x - W/2, Y = -y.
        const lx = wx + 360 / 2;
        const ly = -wy;
        const c = Math.round((lx - 24 / 2) / 24);
        const r = Math.round((ly - 24 / 2) / 24);
        checked++;
        if (!run.grid.solid(c, r)) mismatches.push({ c, r });
        if (Math.abs(wz) > 0.001) offPlane.push({ c, r, z: wz });
      }
    }

    // The block geometry must be pushed back so its FRONT face is on z = 0.
    let frontFaceZ = null;
    if (blocks.length) {
      blocks[0].geometry.computeBoundingBox();
      frontFaceZ = blocks[0].geometry.boundingBox.max.z;
    }

    return {
      pxPerUnit,
      camZ: cam.position.z,
      fov: cam.fov,
      instanced: seen,
      blockInstances: checked,
      mismatches: mismatches.slice(0, 8),
      mismatchCount: mismatches.length,
      offPlane: offPlane.slice(0, 8),
      frontFaceZ,
      enemies: run?.enemies.length ?? 0,
      bullets: run?.bullets.length ?? 0,
      depth: run?.depth ?? 0,
    };
  });

  if (probe.error) throw new Error(probe.error);

  console.log(`camera   z ${probe.camZ.toFixed(2)} · fov ${probe.fov}`);
  console.log(`scale    ${probe.pxPerUnit.toFixed(5)} screen px per logical px at z=0`);
  console.log(`blocks   ${probe.blockInstances} drawn · front face z ${probe.frontFaceZ}`);
  console.log(`live     ${probe.enemies} enemies · ${probe.bullets} bullets · ${probe.depth.toFixed(1)} m`);
  for (const m of probe.instanced) {
    const note = m.exempt ? `  [exempt] ${m.exempt}` : '';
    console.log(
      `  ${m.name.padEnd(20)} ${String(m.count).padStart(4)} instances · worst z ${m.worstZ}${note}`
    );
  }

  check(Math.abs(probe.pxPerUnit - 1) < EPS,
    `play plane does not project 1:1 (${probe.pxPerUnit})`);
  check(probe.blockInstances > 50, `only ${probe.blockInstances} blocks drawn — nothing to check`);
  check(probe.mismatchCount === 0,
    `${probe.mismatchCount} block(s) drawn where the grid has no block: ` +
      JSON.stringify(probe.mismatches));
  check(probe.offPlane.length === 0, `blocks off the play plane: ${JSON.stringify(probe.offPlane)}`);
  check(probe.frontFaceZ === 0,
    `block front face is at z=${probe.frontFaceZ}, not 0 — it will draw off-centre`);
  for (const m of probe.instanced) {
    if (m.exempt) continue;
    check(Math.abs(m.worstZ) < 0.001, `${m.name} has an instance at z=${m.worstZ}`);
  }
  check(
    probe.instanced.filter((m) => m.exempt).length <= 1,
    'more than one mesh has opted out of the play plane — the exception is spreading'
  );
  check(probe.depth > 0, 'the player never moved — the checks above proved nothing');

  await browser.close();
} catch (e) {
  fails.push(String(e?.stack ?? e));
} finally {
  stop();
}

if (fails.length) {
  console.error(`\ncheck:3d FAILED (${fails.length}):`);
  for (const f of fails) console.error('  - ' + f);
  process.exit(1);
}
console.log('\ncheck:3d OK — the play plane is 1:1 and everything gameplay sits on it');
