/**
 * A pose sheet of every punch move, caught at full extension.
 *
 * A move list is only worth having if the moves look different, and that is not
 * a thing you can check by reading rotation numbers. This freezes each one at
 * the top of its swing and writes a PNG, so a knee that looks like a jab is
 * obvious rather than theoretical.
 *
 *   npm run dev &
 *   node scripts/move-sheet.mjs
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const URL = process.env.SMOKE_URL ?? 'http://localhost:5188/';
const OUT = './.shots/moves';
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
await page.waitForTimeout(900);
await page.evaluate(() => {
  document.getElementById('ui').style.display = 'none';
});

const chars = await page.evaluate(async () => {
  const mod = await import('/src/config/skills.ts');
  return Object.entries(mod.PUNCHES).map(([k, v]) => [k, v.map((m) => m.key)]);
});

for (const [charKey, moves] of chars) {
  for (let i = 0; i < moves.length; i++) {
    await page.evaluate(
      ({ charKey, i }) => {
        const pp = window.__pp;
        const a = pp.run.arena;
        a.enemies.length = 0;
        a.obstacles.length = 0;
        pp.actors.applyCharacter(charKey);
        // Freeze the rig at the top of the swing: atkT at the move's full time
        // means t = 1, which is where `sin(t * PI)` peaks.
        return import('/src/config/skills.ts').then((mod) => {
          const move = mod.PUNCHES[charKey][i];
          a.move = move;
          a.atkT = move.time * 0.5;
          a.atkSide = 1;
          a.stun = 0;
        });
      },
      { charKey, i }
    );
    // One frame, then freeze the loop so the pose survives the screenshot.
    await page.evaluate(() => {
      const a = window.__pp.run.arena;
      const held = { move: a.move, atkT: a.atkT };
      Object.defineProperty(a, 'atkT', { get: () => held.atkT, set: () => {}, configurable: true });
    });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${OUT}/${charKey}-${moves[i]}.png`, clip: { x: 95, y: 380, width: 200, height: 260 } });
    await page.evaluate(() => {
      const a = window.__pp.run.arena;
      delete a.atkT;
      a.atkT = 0;
    });
  }
  console.log(`${charKey}: ${moves.join(' ')}`);
}
await browser.close();
console.log(`\nposes in ${OUT}`);
