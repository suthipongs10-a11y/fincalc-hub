/**
 * The 3D renderer's geometric contract: what is DRAWN must be where the
 * simulation says it IS.
 *
 * The camera is placed so that at the PLAY PLANE the projection is exactly
 * 1:1 — a point N world units above the camera's eye draws N logical pixels
 * above the middle of the screen. That is what lets a 3D view leave a game
 * tuned in 2D alone.
 *
 * It only holds for things actually drawn ON that plane. Anything nudged
 * toward the camera is pushed away from the screen centre, so it renders
 * HIGHER than the height it claims — and the player, flying at the true
 * height, appears to fall short of it. That is exactly what a trajectory
 * guide at z=26 and platform lips at z=46 did: every jump looked weaker than
 * the line promised, and looked worse the higher it went.
 *
 * The second half is horizontal. A platform's `x` is its LEFT edge — the
 * simulation puts a landing player at `x + w / 2` — while a box mesh is
 * positioned by its CENTRE. Passing one straight to the other drew every
 * platform half a width to the left of where it could actually be stood on,
 * so the character always looked like it was hanging off the right-hand edge
 * and fell through ground that appeared solid.
 *
 *   npm run dev &
 *   CHROMIUM_PATH=... node scripts/check-3d-plane.mjs
 */
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:5199/';
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForSelector('canvas', { timeout: 20000 });
await page.evaluate(() => {
  const k = 'skyclimber.save.v2';
  const s = JSON.parse(localStorage.getItem(k) ?? '{}');
  s.flags = { ...(s.flags ?? {}), render3d: true, tutorialDone: true };
  localStorage.setItem(k, JSON.stringify(s));
});
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2000);
await page.evaluate(() => window.game.scene.start('Game', {
  cfg: { mode: 'infinity', seed: 7, hearts: 5, diffOffsetM: 0, lavaMult: 1 },
}));
await page.waitForTimeout(1800);

const result = await page.evaluate(() => {
  const g = window.game.scene.getScene('Game');
  const w = g.world;
  const fx = g.fx;
  const cam = fx.stage.camera;
  const V = cam.position.constructor;
  const H = 640;
  const problems = [];

  // Part 1: the projection at the play plane must be 1:1.
  const eye = cam.position.y;
  const screenY = (y, z) => {
    const v = new V(0, y, z);
    v.project(cam);
    return (1 - (v.y + 1) / 2) * H;
  };
  const scale = [];
  for (const above of [60, 150, 240, 300]) {
    const drawn = H / 2 - screenY(eye + above, 0);
    scale.push({ above, drawn: +drawn.toFixed(2) });
    if (Math.abs(drawn - above) > 0.5) {
      problems.push(`projection is not 1:1 at the play plane: ${above} world units drew as ${drawn.toFixed(2)} px`);
    }
  }

  // Part 2: everything the player compares must be ON that plane.
  // Charge so the guide and the charge ring are live.
  for (let i = 0; i < 60 && w.player.charge < 0.9; i++) w.step(1 / 120, { dir: 1, held: true });
  fx.draw(w, performance.now());

  const zOf = (pool) => [...new Set((pool.items ?? []).filter((o) => o.visible).map((o) => +o.position.z.toFixed(3)))];
  const onPlane = {
    player: [+fx.player.group.position.z.toFixed(3)],
    guideDots: zOf(fx.dots),
    chargeRing: zOf(fx.ringDots),
    enemies: [...fx.enemyPools.values()].flatMap(zOf),
    pickups: zOf(fx.pickups),
    boxes: zOf(fx.boxes),
    springs: zOf(fx.springs),
    lavaCrust: [+fx.lavaCrust.position.z.toFixed(3)],
  };
  for (const [name, zs] of Object.entries(onPlane)) {
    for (const z of zs) {
      if (Math.abs(z) > 0.001) problems.push(`${name} is drawn at z=${z}, not on the play plane`);
    }
  }

  // A category with nothing on screen proves nothing, so the ones that are
  // always present while charging are required to be there. Silent gaps in a
  // check are how the bug this file exists for got through in the first place.
  for (const name of ['player', 'guideDots', 'chargeRing']) {
    if (onPlane[name].length === 0) problems.push(`${name} drew nothing, so its depth went unchecked`);
  }

  // Platforms are the exception that proves the rule: the BODY sits behind the
  // plane, but the front face — the lip the player aims at — must be on it.
  const slabs = (fx.platforms.items ?? []).filter((m) => m.visible);
  const fronts = [...new Set(slabs.map((m) => +(m.position.z + m.scale.z / 2).toFixed(3)))];
  for (const f of fronts) {
    if (Math.abs(f) > 0.001) problems.push(`a platform's front face is at z=${f}, not on the play plane`);
  }

  // And every slab must occupy exactly the span the simulation gives it.
  let matched = 0;
  for (const m of slabs) {
    const topY = m.position.y + m.scale.y / 2;
    const sim = w.platforms.find((q) => Math.abs(q.y - topY) < 0.5 && Math.abs(q.w - m.scale.x) < 0.5);
    if (!sim) continue;
    matched++;
    const drawnLeft = m.position.x + 180 - m.scale.x / 2;
    const drawnRight = m.position.x + 180 + m.scale.x / 2;
    if (Math.abs(drawnLeft - sim.x) > 0.5 || Math.abs(drawnRight - (sim.x + sim.w)) > 0.5) {
      problems.push(
        `a platform is drawn at [${drawnLeft.toFixed(1)}..${drawnRight.toFixed(1)}] ` +
        `but the simulation puts it at [${sim.x.toFixed(1)}..${(sim.x + sim.w).toFixed(1)}]`
      );
    }
  }
  if (matched < 3) problems.push(`only ${matched} slabs could be matched to the simulation, so spans went unchecked`);

  return { scale, onPlane, platformFronts: fronts, slabCount: slabs.length, spanChecked: matched, problems };
});

await browser.close();
console.log('projection at the play plane:', JSON.stringify(result.scale));
console.log('depths:', JSON.stringify(result.onPlane));
const empty = Object.entries(result.onPlane).filter(([, z]) => z.length === 0).map(([k]) => k);
if (empty.length) console.log('not on screen this frame, so unchecked:', empty.join(', '));
console.log(`platform front faces (${result.slabCount} slabs):`, JSON.stringify(result.platformFronts));
console.log(`platform spans verified against the simulation: ${result.spanChecked}`);
const all = [...result.problems, ...errors];
if (all.length) {
  console.error('\n3D PLANE CHECK FAILED:\n' + all.join('\n'));
  process.exit(1);
}
console.log('\n3d geometry OK - guide, character and platform lips project 1:1, and slabs sit where the simulation puts them');
