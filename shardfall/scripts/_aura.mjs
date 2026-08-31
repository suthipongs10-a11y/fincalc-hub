/** The four deep bosses with their auras, live, and the particle cost. */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const PORT = 5193;
const BASE = `http://localhost:${PORT}/`;
const SHOTS = process.argv[2] ?? './.aura';
mkdirSync(SHOTS, { recursive: true });

const root = '/home/user/fincalc-hub/shardfall/';
const server = spawn(`${root}node_modules/.bin/vite`, ['--port', String(PORT), '--strictPort'], {
  cwd: root, stdio: ['ignore', 'pipe', 'pipe'],
});
process.on('exit', () => server.kill('SIGTERM'));
for (let i = 0; i < 60; i++) {
  try { if ((await fetch(BASE)).ok) break; } catch { /* not up */ }
  await new Promise((r) => setTimeout(r, 500));
}

const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: 420, height: 760 } });
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(BASE + '?debug=1', { waitUntil: 'networkidle' });
await page.click('.title__play');
await page.waitForTimeout(900);

for (const key of ['qilin', 'golem', 'dragon', 'sentinel']) {
  // No holder, no forcing: drop in just before the band and let the real boss
  // spawn. Fighting the game loop to place one produced pictures with no boss
  // in them at all, three different ways.
  const zone = await page.evaluate(async (k) => {
    const { BOSSES } = await import('/src/config/bosses.ts');
    const def = BOSSES.find((b) => b.key === k);
    window.__shardfall.toBoss(def.zone);
    return def.zone;
  }, key);

  // Play until it turns up, holding the water off so nothing drowns while we
  // wait, and pressing nothing — falling is enough to reach it.
  let found = false;
  for (let i = 0; i < 40 && !found; i++) {
    found = await page.evaluate(() => {
      const run = window.__shardfall.run;
      run.waterY = run.player.y - 4000;
      if (run.phase === 'resting') run.leaveRest();
      return !!run.boss?.alive;
    });
    if (!found) await page.waitForTimeout(150);
  }
  if (found) {
    // Hurt it so the band is at its thickest, and catch it with plates open.
    await page.evaluate(() => {
      const b = window.__shardfall.run.boss;
      if (b) b.hp = 1;
    });
    for (let i = 0; i < 30; i++) {
      const open = await page.evaluate(() => {
        const run = window.__shardfall.run;
        run.waterY = run.player.y - 4000;
        return run.boss?.open === true;
      });
      if (open) break;
      await page.waitForTimeout(60);
    }
  }
  await page.screenshot({ path: `${SHOTS}/${key}.png` });
  const n = await page.evaluate(() => window.__shardfall.renderer.particles().used);
  console.log(key.padEnd(9), found ? `zone ${zone} · particles ${n}` : '** no boss appeared **');
}
