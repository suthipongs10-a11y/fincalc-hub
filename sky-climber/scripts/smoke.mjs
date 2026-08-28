/**
 * End-to-end smoke test: boot the game in a real browser, play a few jumps and
 * assert nothing threw. Catches the whole class of bugs unit tests cannot see -
 * a mis-registered scene, a broken hit area, a renderer exception on frame one.
 *
 *   npm run dev &            # or point SMOKE_URL at a preview build
 *   npm run smoke
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const SHOTS = process.env.SHOTS_DIR ?? './.smoke';
const errors = [];
mkdirSync(SHOTS, { recursive: true });

// Playwright ships no browser here; point at whichever Chromium the machine has.
const exe = process.env.CHROMIUM_PATH;
const browser = await chromium.launch(exe ? { executablePath: exe } : {});
const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 });
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));

const BASE = process.env.SMOKE_URL ?? 'http://localhost:5199/';

/**
 * Which renderer to exercise. Defaults to the one a new player gets, but both
 * ship, so both have to be run: with 3D as the default, leaving this implicit
 * would quietly drop every bit of browser coverage 2.5D had.
 *
 *   RENDER_MODE=2d npm run smoke
 */
const MODE = process.env.RENDER_MODE === '2d' ? '2d' : '3d';
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForSelector('canvas', { timeout: 15000 });
await page.evaluate((wants3d) => {
  const k = 'skyclimber.save.v2';
  const s = JSON.parse(localStorage.getItem(k) ?? '{}');
  s.flags = { ...(s.flags ?? {}), render3d: wants3d };
  localStorage.setItem(k, JSON.stringify(s));
}, MODE === '3d');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForSelector('canvas', { timeout: 15000 });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${SHOTS}/1-title.png` });

// Read the live Phaser scene list so we assert on real state, not pixels.
// `window.game` is exposed by main.ts in dev builds only.
const sceneOf = () =>
  page.evaluate(() =>
    window.game ? window.game.scene.scenes.filter((s) => s.scene.isActive()).map((s) => s.scene.key) : null
  );
const expectScene = async (key, label) => {
  const active = await sceneOf();
  if (!active?.includes(key)) errors.push(`expected scene ${key} ${label}, got ${JSON.stringify(active)}`);
};

// Map logical game coordinates (360x640) onto the letterboxed canvas.
const box = await page.locator('canvas').boundingBox();
const scale = Math.min(box.width / 360, box.height / 640);
const ox = box.x + (box.width - 360 * scale) / 2;
const oy = box.y + (box.height - 640 * scale) / 2;
const at = (lx, ly) => ({ x: ox + lx * scale, y: oy + ly * scale });

await expectScene('Title', 'on boot');

/**
 * Find a button by its label rather than by coordinates: the menu gets laid out
 * again every time the design changes, and a smoke test that breaks on every
 * layout tweak stops being run.
 */
const tapLabel = async (label) => {
  const pos = await page.evaluate((want) => {
    const scene = window.game.scene.getScenes(true)[0];
    for (const obj of scene.children.list) {
      if (!obj.list) continue;
      const text = obj.list.find((c) => c.type === 'Text' && c.text === want);
      if (text) return { x: obj.x, y: obj.y };
    }
    return null;
  }, label);
  if (!pos) {
    errors.push(`button "${label}" not found on screen`);
    return false;
  }
  const p = at(pos.x, pos.y);
  await page.mouse.click(p.x, p.y);
  await page.waitForTimeout(1200);
  return true;
};

// Title -> Infinity. The label comes from the Thai table, which is the default.
await tapLabel('โหมดไม่สิ้นสุด');
await expectScene('Game', 'after tapping Infinity');
await page.screenshot({ path: `${SHOTS}/2-game.png` });

// Hold to charge (shows the trajectory preview), then release to jump.
let p = at(260, 384);
await page.mouse.move(p.x, p.y);
await page.mouse.down();
await page.waitForTimeout(420);
await page.screenshot({ path: `${SHOTS}/3-charging.png` });
await page.mouse.up();
await page.waitForTimeout(700);
await page.screenshot({ path: `${SHOTS}/4-airborne.png` });

// Play a few more jumps so the camera climbs and enemies/items appear.
for (let i = 0; i < 6; i++) {
  const q = at(i % 2 === 0 ? 260 : 100, 384);
  await page.mouse.move(q.x, q.y);
  await page.mouse.down();
  await page.waitForTimeout(300 + i * 40);
  await page.mouse.up();
  await page.waitForTimeout(900);
}
await page.screenshot({ path: `${SHOTS}/5-climbing.png` });

// A run can legitimately end during the random jumping above, so accept either
// here; the assertion that matters is reaching the results screen at all.
{
  const active = await sceneOf();
  if (!active?.some((k) => k === 'Game' || k === 'GameOver')) {
    errors.push(`expected Game or GameOver while playing, got ${JSON.stringify(active)}`);
  }
}

// Bring the lava up under the player so the results overlay appears.
//
// This used to just wait for the lava. That stopped working once the lava was
// slowed and its leash lengthened for the flight update: an idle player now
// survives about 100 seconds, past any deadline worth putting in a smoke test.
// What this check is actually about is "does the run end and the results
// screen appear", so it ends the run directly rather than racing a clock.
await page.evaluate(() => {
  const w = window.game.scene.getScene('Game')?.world;
  if (w) w.lavaY = w.player.y - 4;
});
const deadline = Date.now() + 20000;
while (Date.now() < deadline) {
  const active = await sceneOf();
  if (active?.includes('GameOver')) break;
  await page.waitForTimeout(500);
}
await page.screenshot({ path: `${SHOTS}/6-gameover.png` });
await expectScene('GameOver', 'after the lava ends the run');

/**
 * Every menu screen, opened for real.
 *
 * These screens are where the shared arcade-kit systems actually get called —
 * reward tables, mission pools, the season table, the product catalogue, the
 * ranking board. A unit test proves those systems compute the right answer; it
 * cannot prove a screen renders one without throwing, and after the kit split
 * that is exactly the risk. So each scene is started and then inspected: it has
 * to be the active scene and it has to have drawn something.
 */
const MENUS = ['Stages', 'Rewards', 'Rank', 'Shop', 'Pass', 'Settings'];
for (const key of MENUS) {
  const before = errors.length;
  await page.evaluate((k) => {
    for (const s of window.game.scene.getScenes(true)) window.game.scene.stop(s.scene.key);
    window.game.scene.start(k);
  }, key);
  await page.waitForTimeout(900);
  await expectScene(key, 'after opening it from the menu');

  // An empty display list means the scene threw part-way through `create()`,
  // which Phaser swallows into a console error rather than a failed navigation.
  const drawn = await page.evaluate((k) => {
    const scene = window.game.scene.getScene(k);
    return scene ? scene.children.list.length : 0;
  }, key);
  if (drawn < 3) errors.push(`scene ${key} rendered only ${drawn} objects - it probably threw in create()`);

  await page.screenshot({ path: `${SHOTS}/7-menu-${key.toLowerCase()}.png` });
  if (errors.length > before) console.error(`  menu ${key}: FAILED`);
}

// The favicon 404 is expected until an icon ships in Phase 3.
const real = errors.filter((e) => !e.includes('404'));
await browser.close();
if (real.length) {
  console.error('SMOKE FAILED:\n' + real.slice(0, 10).join('\n'));
  process.exit(1);
}
console.log(`smoke OK (${MODE}) - screenshots in ${SHOTS}`);
