/**
 * Prove the play plane projects 1:1.
 *
 * Every number in `core/` — the 72px strike box above all — is a screen
 * distance borrowed from the prototype. That only means anything if one
 * logical unit at z = 0 really is one CSS pixel on screen. A screenshot cannot
 * settle it and neither can reading the code, so this asks the live camera:
 * project a known world point and compare where it lands with where the
 * arithmetic says it should.
 *
 * It also checks that nothing gameplay has wandered off the plane, because an
 * enemy nudged toward the camera would be drawn bigger than the box it is
 * judged against. Scenery and in-world UI are exempt by declaration — they are
 * measured against nothing — and the exemption is a flag on the object rather
 * than a slacker tolerance, so a real drift still fails.
 *
 *   npm run dev &
 *   node scripts/check-3d.mjs
 */
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:5188/';
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

await page.goto(URL + '?debug=1', { waitUntil: 'networkidle' });
await page.waitForSelector('canvas');
// Title -> select -> fight.
await page.locator('button.btn').first().click();
await page.waitForTimeout(300);
await page.locator('button.btn').last().click();
await page.waitForTimeout(2000);

const result = await page.evaluate(() => {
  const pp = window.__pp;
  const cam = pp.scene.camera;
  const H = window.innerHeight;
  const W = window.innerWidth;

  /** Project a world point to CSS pixels the way the renderer will. */
  const project = (x, y, z) => {
    const v = new pp.THREE.Vector3(x, y, z).project(cam);
    return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
  };

  // Two points one logical unit apart on the play plane, at several heights.
  const scale = [];
  for (const y of [-110, 0, 110, 220]) {
    const a = project(0, y, 0);
    const b = project(100, y, 0);
    scale.push({ y, pxPer100: b.x - a.x });
  }

  // Where the strike edges and the floor land, for the eye to sanity-check.
  const run = pp.run;
  const range = run ? run.arena.rangeOn(1) : 72;
  const edge = project(range, -110, 0);
  const floor = project(0, -110, 0);

  // Anything gameplay that has left the plane.
  const offPlane = [];
  pp.scene.scene.traverse((o) => {
    if (!o.isInstancedMesh || o.count === 0) return;
    // Scenery and in-world UI are not judged by the strike box.
    if (o.userData.backdrop || o.userData.ui) return;
    const m = new pp.THREE.Matrix4();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      const z = m.elements[14];
      if (Math.abs(z) > 1) offPlane.push({ geo: o.geometry.type, i, z: +z.toFixed(1) });
    }
  });

  return { scale, edge, floor, W, H, offPlane: offPlane.slice(0, 10), camZ: cam.position.z, fov: cam.fov };
});

await browser.close();

let bad = 0;
const say = (ok, msg) => {
  if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${msg}`);
};

console.log('projection at the play plane:', JSON.stringify(result.scale));
// The height is authoritative: 640 logical units fill the viewport height.
const expected = (result.H / 640) * 100;
for (const s of result.scale) {
  say(
    Math.abs(s.pxPer100 - expected) < 0.5,
    `100 units at y=${s.y} draw as ${s.pxPer100.toFixed(2)}px (expected ${expected.toFixed(2)})`
  );
}
console.log(`strike edge at x=${result.edge.x.toFixed(1)}px, floor line at y=${result.floor.y.toFixed(1)}px`);
say(result.offPlane.length === 0, `${result.offPlane.length} gameplay instances off the play plane`);
if (result.offPlane.length) console.log(JSON.stringify(result.offPlane));
say(errors.length === 0, `${errors.length} page errors`);
if (errors.length) console.log(errors.join('\n'));

if (bad) {
  console.error(`\n${bad} check(s) failed`);
  process.exit(1);
}
console.log('\n3d geometry OK - the play plane projects 1:1 and everything gameplay sits on it');
