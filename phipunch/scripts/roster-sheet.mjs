/**
 * A contact sheet of the whole cast, at the size they are actually played at.
 *
 * GDD §4 makes a hard promise — a ghost announces how to deal with it inside
 * half a second — and there is no way to check that by reading a table of hex
 * codes. So this poses every ghost in turn on a real stage, at a real distance,
 * and writes one PNG per row of four. Looking at them side by side is the only
 * way to find the two that turn out to be the same creature in different paint.
 *
 *   npm run dev &
 *   node scripts/roster-sheet.mjs
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:5188/';
const OUT = './.shots/roster';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage({ viewport: { width: 390, height: 780 } });
await page.goto(URL + '?debug=1', { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.locator('button.btn').first().click();
await page.waitForTimeout(250);
await page.locator('button.btn').last().click();
await page.waitForTimeout(1000);
await page.evaluate(() => {
  document.getElementById('ui').style.display = 'none';
});

const keys = await page.evaluate(() => window.__pp.run.arena.scene && null);
void keys;

// Every ghost, four at a time, two per lane at two distances.
const roster = await page.evaluate(async () => {
  const mod = await import('/src/config/enemies.ts');
  return mod.ENEMIES.map((e) => ({ key: e.key, role: e.role, shape: e.shape, scene: e.scene }));
});

for (let i = 0; i < roster.length; i += 4) {
  const group = roster.slice(i, i + 4);
  await page.evaluate((batch) => {
    const a = window.__pp.run.arena;
    a.enemies.length = 0;
    a.obstacles.length = 0;
    a.projectiles.length = 0;
    batch.forEach((g, j) => {
      const side = j % 2 === 0 ? -1 : 1;
      // Well clear of the fighter: at 46 the near pair stood inside the
      // player and the sheet was unreadable behind them.
      a.spawnEnemy(g.key, side, 95 + Math.floor(j / 2) * 105);
    });
  }, group);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${OUT}/row-${i / 4}.png` });
  console.log(`row ${i / 4}: ${group.map((g) => `${g.key}(${g.role})`).join('  ')}`);
}

// And the mounts, which have the same problem for the same reason.
const mounts = await page.evaluate(async () => {
  const mod = await import('/src/config/mounts.ts');
  return mod.MOUNTS.map((m) => m.key);
});
for (const key of mounts) {
  await page.evaluate((k) => {
    const a = window.__pp.run.arena;
    a.enemies.length = 0;
    // Swap the mount in place and force the player onto it.
    const cfg = a.mountKind;
    Object.assign(cfg, { ...cfg });
    a.mountCharge = 1;
    a.mounted = false;
    window.__pp.run.mountKey = k;
    return k;
  }, key);
  await page.evaluate(async (k) => {
    const mod = await import('/src/config/mounts.ts');
    const a = window.__pp.run.arena;
    // `mountKind` is readonly by design; reach into it for the sheet only.
    a.mountKind = mod.mount(k);
    a.mountCharge = 1;
    a.mounted = false;
  }, key);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/mount-${key}.png` });
  console.log(`mount ${key}`);
}

await browser.close();
console.log(`\nsheets in ${OUT}`);
