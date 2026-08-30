/**
 * The M0 gate, automated.
 *
 * CLAUDE.md's gate for M0 is "`npm run dev` brings up a Title you can switch
 * between two languages, `npm test` passes". The unit tests cover the tables;
 * this covers the half of the gate a table cannot: that the page actually
 * boots, that three.js gets a live WebGL context, that every visible string
 * really does come from the language file, and that the `?debug=1` overlay
 * reports numbers inside the section 3 budget.
 *
 * It starts and stops its own dev server, so it is one command locally and in
 * CI: `npm run smoke`.
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const PORT = Number(process.env.SMOKE_PORT ?? 5177);
const BASE = `http://localhost:${PORT}/`;
const SHOTS = process.env.SHOTS_DIR ?? './.smoke';
const BUDGET = { drawCalls: 60, tris: 50000, debris: 500, particles: 800 };

const th = JSON.parse(readFileSync(new URL('../src/i18n/th.json', import.meta.url), 'utf8'));
const en = JSON.parse(readFileSync(new URL('../src/i18n/en.json', import.meta.url), 'utf8'));

const errors = [];
const fail = (msg) => errors.push(msg);
const eq = (got, want, what) => {
  if (got !== want) fail(`${what}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
};

mkdirSync(SHOTS, { recursive: true });

// --- dev server -------------------------------------------------------------

// The local binary, not `npx`: npx wraps vite in a second process, and killing
// the wrapper leaves the server holding the port — the next run then silently
// tests against a stale server instead of the one it started.
const root = fileURLToPath(new URL('..', import.meta.url));
const server = spawn(`${root}node_modules/.bin/vite`, ['--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d));
server.stderr.on('data', (d) => (serverLog += d));

const waitForServer = async () => {
  for (let i = 0; i < 60; i++) {
    try {
      const res = await fetch(BASE);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`dev server never came up on ${PORT}\n${serverLog}`);
};

const stop = () => server.kill('SIGTERM');
// Belt and braces: a thrown error above must not leave a server running.
process.on('exit', stop);

try {
  await waitForServer();

  // Prefer a Chromium already on the machine over the one Playwright expects to
  // have downloaded: CI installs its own, but a sandbox usually ships one at a
  // fixed path and no network to fetch another.
  const preinstalled = `${process.env.PLAYWRIGHT_BROWSERS_PATH ?? ''}/chromium`;
  const exe =
    process.env.CHROMIUM_PATH ??
    (process.env.PLAYWRIGHT_BROWSERS_PATH && existsSync(preinstalled) ? preinstalled : null);
  const browser = await chromium.launch({
    ...(exe ? { executablePath: exe } : {}),
    // Running as root in a container, and software GL: without these the
    // renderer either refuses to start or comes up with no WebGL at all.
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
  });
  const page = await browser.newPage({
    viewport: { width: 390, height: 780 },
    deviceScaleFactor: 2,
  });
  page.on('console', (m) => m.type() === 'error' && fail(`console: ${m.text()}`));
  page.on('pageerror', (e) => fail(`pageerror: ${e.message}`));

  // --- boots, with a live WebGL context -------------------------------------

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('canvas#stage', { timeout: 15000 });
  await page.waitForTimeout(800);

  const gl = await page.evaluate(() => {
    const c = document.getElementById('stage');
    const ctx = c.getContext('webgl2') ?? c.getContext('webgl');
    return { w: c.width, h: c.height, live: !!ctx && !ctx.isContextLost() };
  });
  if (!gl.live) fail('no live WebGL context on #stage');
  if (gl.w < 100 || gl.h < 100) fail(`canvas buffer too small: ${gl.w}x${gl.h}`);

  // --- the Title, in Thai by default ----------------------------------------

  const name = () => page.locator('h1.title__name').textContent();
  const tagline = () => page.locator('.title__tagline').textContent();
  const pressed = () =>
    page.locator('.lang[aria-pressed="true"]').first().getAttribute('data-lang');

  eq(await name(), th['game.title'], 'title on boot');
  eq(await tagline(), th['game.subtitle'], 'tagline on boot');
  eq(await pressed(), 'th', 'language button on boot');
  eq(
    await page.locator('.title__howto li').first().textContent(),
    th['title.howto.move'],
    'how-to line on boot'
  );
  await page.screenshot({ path: `${SHOTS}/1-title-th.png` });

  // --- switching languages ---------------------------------------------------

  await page.locator('.lang[data-lang="en"]').click();
  eq(await name(), en['game.title'], 'title after switching to en');
  eq(await tagline(), en['game.subtitle'], 'tagline after switching to en');
  eq(await pressed(), 'en', 'language button after switching to en');
  eq(
    await page.locator('.title__howto li').first().textContent(),
    en['title.howto.move'],
    'how-to line after switching to en'
  );
  eq(await page.evaluate(() => document.documentElement.lang), 'en', 'html lang attribute');
  await page.screenshot({ path: `${SHOTS}/2-title-en.png` });

  // The choice has to survive a reload or it is a toggle, not a setting.
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('h1.title__name');
  eq(await name(), en['game.title'], 'title after reload');

  await page.locator('.lang[data-lang="th"]').click();
  eq(await name(), th['game.title'], 'title after switching back to th');

  // --- the guide: what everything is -------------------------------------

  /*
   * Checked here rather than only in a unit test because what can break it is
   * not the data — that has its own test — but the page: a panel behind the
   * canvas, a body that will not scroll, a row list that never gets rebuilt on
   * a language switch. All three are invisible to vitest and obvious here.
   */
  await page.locator('.title__guide').click();
  await page.waitForSelector('.guide:not([hidden])', { timeout: 3000 });
  /*
   * That it RENDERED, not what is in it. The exact per-section counts are
   * checked against the config tables in tests/guide.test.ts, which is where
   * they belong — duplicating them here meant every gun added to the game
   * broke the smoke test for no reason, and a number nobody trusts is a
   * number people start editing without reading.
   */
  eq(await page.locator('.guide__section').count(), 4, 'sections in the guide');
  const guideRows = await page.locator('.guide__row').count();
  if (guideRows < 20) fail(`the guide rendered ${guideRows} rows`);
  for (const section of await page.locator('.guide__section').all()) {
    const heading = (await section.textContent()) ?? '';
    if (heading.trim() === '') fail('a guide section has no heading');
  }
  eq(
    await page.locator('.guide__name').first().textContent(),
    th['gun.pistol'],
    'first row of the guide'
  );
  // It must be readable, not merely present: something has to be scrollable or
  // thirty rows in 640 px means twenty of them are off the bottom for good.
  const scrolls = await page.evaluate(() => {
    const el = document.querySelector('.guide__body');
    return el ? el.scrollHeight > el.clientHeight + 8 : false;
  });
  if (!scrolls) fail('the guide does not scroll — most of it cannot be reached');
  await page.screenshot({ path: `${SHOTS}/6-guide.png` });

  // Open, and the language switch behind it still reaches it.
  await page.locator('.guide__close').click();
  await page.waitForSelector('.guide[hidden]', { state: 'attached', timeout: 3000 });
  await page.locator('.lang[data-lang="en"]').click();
  await page.locator('.title__guide').click();
  eq(
    await page.locator('.guide__name').first().textContent(),
    en['gun.pistol'],
    'first row of the guide after switching to en'
  );
  await page.locator('.guide__close').click();
  await page.locator('.lang[data-lang="th"]').click();

  // --- the menu: shop, rewards, ranking ------------------------------------

  /*
   * The three tabs open, and each renders something. What this is really
   * guarding is the same failure the guide had: a full-bleed panel that is
   * `display: flex` swallows every tap behind it once `[hidden]` stops
   * hiding it, and nothing in vitest can see that.
   */
  await page.locator('.title__menu').click();
  await page.waitForSelector('.meta:not([hidden])', { timeout: 3000 });
  eq(await page.locator('.meta__tab').count(), 3, 'tabs in the menu');
  if ((await page.locator('.meta__row').count()) < 5) fail('the shop tab is empty');
  const wallet = await page.locator('.meta__wallet').textContent();
  if (!/^◆ [\d,]+$/.test(wallet ?? '')) fail(`wallet reads "${wallet}"`);
  await page.screenshot({ path: `${SHOTS}/7-shop.png` });

  // Claiming the first login reward must actually move the wallet.
  await page.locator('.meta__tab').nth(1).click();
  await page.waitForSelector('.meta__strip', { timeout: 3000 });
  eq(await page.locator('.meta__day').count(), 7, 'days in the login strip');
  const claim = page.locator('.meta__act--take:not(:disabled)').first();
  const before = await page.locator('.meta__wallet').textContent();
  await claim.click();
  const after = await page.locator('.meta__wallet').textContent();
  if (before === after) fail('claiming a reward did not change the wallet');
  await page.screenshot({ path: `${SHOTS}/8-rewards.png` });

  await page.locator('.meta__tab').nth(2).click();
  await page.waitForSelector('.meta__boards', { timeout: 3000 });
  await page.waitForSelector('.meta__rank', { timeout: 3000 });
  // An empty ranking reads as broken, so a fresh save must still show rows.
  if ((await page.locator('.meta__rank').count()) < 5) fail('the ranking is empty');
  await page.screenshot({ path: `${SHOTS}/9-rank.png` });

  await page.locator('.meta__close').click();
  await page.waitForSelector('.meta[hidden]', { state: 'attached', timeout: 3000 });

  /*
   * CLAUDE.md section 6, the M6 gate in its own words: close the app, open it
   * again, and the data is all still there. A reward claimed into memory and
   * never written is the whole of that failure, and it looks identical to a
   * working one until the reload.
   */
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('h1.title__name');
  await page.locator('.title__menu').click();
  await page.waitForSelector('.meta:not([hidden])', { timeout: 3000 });
  eq(await page.locator('.meta__wallet').textContent(), after, 'wallet after a reload');
  await page.locator('.meta__close').click();
  await page.waitForSelector('.meta[hidden]', { state: 'attached', timeout: 3000 });

  // --- endless: the second way to play --------------------------------------

  /*
   * That the button starts a run in the other mode, and that the mode reaches
   * the simulation. A title button wired to the wrong argument looks identical
   * from the outside and produces a classic run under an endless label.
   */
  await page.locator('.title__endless').click();
  await page.waitForSelector('.hud:not([hidden])', { timeout: 3000 });
  const endlessMode = await page.evaluate(() => window.__shardfall?.run?.mode);
  eq(endlessMode, 'endless', 'mode after pressing endless');
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('h1.title__name');

  // --- play: the run actually runs ---------------------------------------

  await page.locator('.title__play').click();
  await page.waitForSelector('.title[hidden]', { state: 'attached', timeout: 3000 });
  await page.waitForSelector('.hud:not([hidden])', { timeout: 3000 });

  // Hold in the middle of the screen: jump, then dig straight down.
  await page.mouse.move(195, 420);
  await page.mouse.down();
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${SHOTS}/3-play.png` });

  /*
   * The buff status row.
   *
   * The owner asked for this after the game already had one, which is the
   * whole finding: it was a 10 px line of names wedged into the left column
   * beside the depth, and a status you cannot find is a status you do not
   * have. Buffs are forced on here rather than waited for — a real one turns
   * up every few layers and this test would otherwise be a coin toss.
   */
  await page.evaluate(() => {
    const run = window.__shardfall?.run;
    if (!run) return;
    run.powers.set('star', 8);
    run.powers.set('wings', 10);
    run.powers.set('pocketbomb', Infinity);
  });
  await page.waitForTimeout(120);
  const chips = await page.locator('.hud__power').count();
  if (chips !== 3) fail(`the buff row drew ${chips} chips, expected 3`);
  const chipText = (await page.locator('.hud__power').allTextContents()).join(' | ');
  if (!chipText.includes(th['power.star'])) fail(`buff row reads "${chipText}"`);
  // A held buff has no clock; a timed one does. Showing "Infinity" would be
  // worse than showing nothing.
  if (/Infinity|NaN/.test(chipText)) fail(`buff row shows a bad number: "${chipText}"`);
  await page.screenshot({ path: `${SHOTS}/11-buffs.png` });
  await page.evaluate(() => window.__shardfall?.run?.powers?.clear());

  const mid = await page.evaluate(() => {
    const run = window.__shardfall?.run;
    return run
      ? { depth: run.depth, dug: run.dug, state: run.state, blocks: run.grid.size }
      : null;
  });
  if (!mid) fail('no dev handle — cannot tell whether the game is running');
  else {
    if (!(mid.depth > 5)) fail(`player only reached ${mid.depth?.toFixed(2)} m while digging`);
    if (!(mid.dug > 0)) fail('holding the boots down broke no blocks');
  }

  await page.mouse.up();

  // --- the rest room -------------------------------------------------------
  // Reached by the dev teleport rather than by playing: the scripted player
  // above dies long before 122 m, and the room still has to be checked.
  await page.evaluate(() => window.__shardfall.toZone(1));
  await page.mouse.move(195, 420);
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(150);
    const p = await page.evaluate(() => window.__shardfall?.run?.phase);
    if (p === 'resting') break;
  }

  const restState = await page.evaluate(() => {
    const run = window.__shardfall?.run;
    return run ? { phase: run.phase, depth: run.depth, gems: run.gems } : null;
  });
  if (restState?.phase !== 'resting') {
    fail(`falling onto the zone-1 floor did not open a rest room: ${JSON.stringify(restState)}`);
  } else {
    await page.waitForSelector('.rest:not([hidden])', { timeout: 3000 });
    await page.screenshot({ path: `${SHOTS}/5-rest.png` });
    const cards = await page.locator('.rest .card').count();
    if (cards < 3) fail(`rest room offered ${cards} upgrade cards, expected at least 3`);
    const stalls = await page.locator('.rest .stall').count();
    if (stalls < 3) fail(`shop showed ${stalls} items`);
    /*
     * The gun rack, which replaced the shelf that sold a random gun. Every gun
     * must be on it: that is the whole point of the thing, and it is the only
     * place in the game a player can meet one they were never lucky enough to
     * find. One row must be marked as the gun already in hand.
     */
    const rack = await page.locator('.rest .gunstall').count();
    if (rack < 8) fail(`the gun rack showed ${rack} guns`);
    const held = await page.locator('.rest .gunstall.is-held').count();
    if (held !== 1) fail(`${held} guns marked as in use, expected exactly 1`);
    // Scroll the rack into view and photograph it: the last three problems in
    // this panel were all things only a picture showed.
    await page.locator('.rest .gunstall').last().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/10-rack.png` });
    const before = await page.evaluate(() => window.__shardfall?.run?.gunKey);
    await page.locator('.rest .gunstall:not(.is-held)').first().click();
    const swapped = await page.evaluate(() => window.__shardfall?.run?.gunKey);
    if (swapped === before) fail(`buying from the rack left the gun as ${before}`);
    await page.locator('.rest .card').first().click();
    const after = await page.evaluate(() => window.__shardfall?.run?.upgrades?.size ?? 0);
    if (after !== 1) fail(`taking a card left ${after} upgrades on the run`);
    /*
     * Tapping "dive" has to get the player OUT, and that is not the same
     * question as whether the phase changed.
     *
     * The phase check below used to be the whole test, and it passed happily
     * through the bug the owner hit twice: the overlay lives inside the box
     * the input layer listens on, so the tap that left the room was also a
     * jump, and the hole was cut in the open air the player was passing
     * through. The room said "diving", the floor stayed shut, the water came
     * back, and the run ended on the one floor in the game a shot cannot get
     * through. So this now watches the body, not the flag.
     */
    const floorRow = await page.evaluate(() => {
      const p = window.__shardfall.run.player;
      return Math.floor((p.y + p.h) / 24);
    });
    await page.locator('.rest__dive').click();
    await page.waitForSelector('.rest[hidden]', { state: 'attached', timeout: 3000 });
    const phase = await page.evaluate(() => window.__shardfall?.run?.phase);
    if (phase !== 'diving') fail(`diving on left the run in phase ${phase}`);

    // Then play on, the way a person does: hold to dig.
    await page.mouse.move(195, 600);
    await page.mouse.down();
    await page.waitForTimeout(2500);
    await page.mouse.up();
    const out = await page.evaluate(() => {
      const run = window.__shardfall.run;
      return {
        feet: Math.floor((run.player.y + run.player.h) / 24),
        state: run.state,
        depth: run.depth,
      };
    });
    if (out.feet <= floorRow) {
      fail(
        `stranded on the rest floor: feet still on row ${out.feet} ` +
          `(floor ${floorRow}) after diving and digging for 2.5 s`
      );
    }
    if (out.state !== 'playing') fail(`the run ended in the rest room: ${out.state}`);
    console.log(
      `rest room:        left it and dug from row ${floorRow} to ${out.feet} ` +
        `(${out.depth.toFixed(0)} m)`
    );
  }

  // --- ?debug=1 reports inside the section 3 budget, mid-run ----------------

  await page.goto(`${BASE}?debug=1`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.debug', { timeout: 5000 });
  await page.locator('.title__play').click();
  // Wait for the HUD before touching: starting a run clears held input, so a
  // finger already down when the title fades out would be thrown away.
  await page.waitForSelector('.hud:not([hidden])', { timeout: 3000 });
  await page.mouse.move(195, 420);
  await page.mouse.down();

  // Sample while digging, so the debris figure is a peak under load rather
  // than whatever happened to be on screen at one instant. This is the number
  // the M2 gate is about.
  let peakDebris = 0;
  let peakParticles = 0;
  let peakCalls = 0;
  let peakTris = 0;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(120);
    const now = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.debug__row')].map((r) => r.children[1].textContent);
      return rows;
    });
    const [, calls, tris, pool, particles] = now;
    peakCalls = Math.max(peakCalls, Number(calls));
    peakTris = Math.max(peakTris, Number(tris));
    peakDebris = Math.max(peakDebris, Number(String(pool).split('/')[0]));
    peakParticles = Math.max(peakParticles, Number(String(particles).split('/')[0]));
  }

  const rows = await page.evaluate(() =>
    [...document.querySelectorAll('.debug__row')].map((r) => [
      r.children[0].textContent,
      r.children[1].textContent,
    ])
  );
  const read = (label) => rows.find(([l]) => l === label)?.[1];
  const fps = Number(read(th['debug.fps']));
  const calls = Number(read(th['debug.drawCalls']));
  const tris = Number(read(th['debug.triangles']));
  const pool = read(th['debug.pool']);

  if (!(fps > 0)) fail(`debug overlay reported no fps (rows: ${JSON.stringify(rows)})`);
  if (!(calls > 0)) fail('debug overlay reported no draw calls — is anything being drawn?');
  if (peakCalls > BUDGET.drawCalls) fail(`draw calls peaked at ${peakCalls}, budget ${BUDGET.drawCalls}`);
  if (peakTris > BUDGET.tris) fail(`triangles peaked at ${peakTris}, budget ${BUDGET.tris}`);
  if (peakDebris > BUDGET.debris) fail(`debris peaked at ${peakDebris}, budget ${BUDGET.debris}`);
  if (!(peakDebris > 0)) fail('nothing broke into pieces while digging for three seconds');
  if (peakParticles > BUDGET.particles) fail(`particles peaked at ${peakParticles}, budget ${BUDGET.particles}`);
  if (!(peakParticles > 0)) fail('digging for three seconds threw no dust at all');
  await page.screenshot({ path: `${SHOTS}/4-debug.png` });
  await page.mouse.up();

  const end = await page.evaluate(() => {
    const run = window.__shardfall?.run;
    return run ? { depth: run.depth, gems: run.gems, dug: run.dug } : {};
  });
  if (!(end.depth > 5)) fail(`debug run only reached ${end.depth?.toFixed(2)} m`);

  // --- and again on the heaviest screen the game has: a boss fight ----------
  //
  // A boss is a body of segments, its bombs or its summons, and whatever the
  // biome was already spawning, all at once — 120 m past where this scripted
  // player would ever reach on its own. CLAUDE.md section 7 asks for the debug
  // numbers every time something new goes on screen, so the M3 additions are
  // measured where they cost the most rather than where they are cheapest.
  await page.evaluate(() => window.__shardfall?.toBoss(1));
  await page.mouse.move(195, 420);
  await page.mouse.down();
  let bossCalls = 0;
  let bossTris = 0;
  let bossDebris = 0;
  let bossParticles = 0;
  let sawBoss = false;
  for (let i = 0; i < 30; i++) {
    await page.waitForTimeout(120);
    const now = await page.evaluate(() => ({
      rows: [...document.querySelectorAll('.debug__row')].map((r) => r.children[1].textContent),
      boss: !!window.__shardfall?.run?.boss,
    }));
    const [, calls, tris, pool, particles] = now.rows;
    sawBoss = sawBoss || now.boss;
    bossCalls = Math.max(bossCalls, Number(calls));
    bossTris = Math.max(bossTris, Number(tris));
    bossDebris = Math.max(bossDebris, Number(String(pool).split('/')[0]));
    bossParticles = Math.max(bossParticles, Number(String(particles).split('/')[0]));
  }
  await page.mouse.up();
  await page.screenshot({ path: `${SHOTS}/5-boss.png` });

  if (!sawBoss) fail('dropped into the boss band and no boss ever turned up');
  if (bossCalls > BUDGET.drawCalls) fail(`draw calls peaked at ${bossCalls} in a boss fight, budget ${BUDGET.drawCalls}`);
  if (bossTris > BUDGET.tris) fail(`triangles peaked at ${bossTris} in a boss fight, budget ${BUDGET.tris}`);
  if (bossDebris > BUDGET.debris) fail(`debris peaked at ${bossDebris} in a boss fight, budget ${BUDGET.debris}`);
  if (bossParticles > BUDGET.particles) fail(`particles peaked at ${bossParticles} in a boss fight, budget ${BUDGET.particles}`);

  console.log(
    `peak in a boss fight: draw calls ${bossCalls}/${BUDGET.drawCalls} · ` +
      `triangles ${bossTris}/${BUDGET.tris} · debris ${bossDebris}/${BUDGET.debris} · ` +
      `particles ${bossParticles}/${BUDGET.particles}\n` +
      `peak while digging: draw calls ${peakCalls}/${BUDGET.drawCalls} · ` +
      `triangles ${peakTris}/${BUDGET.tris} · debris ${peakDebris}/${BUDGET.debris} · ` +
      `particles ${peakParticles}/${BUDGET.particles}` +
      `\nat the end:        fps ${Math.round(fps)} · draw calls ${calls} · ` +
      `triangles ${tris} · pool ${pool}` +
      `\n                  ${end.depth?.toFixed(1)} m · ${end.gems} crystals · ${end.dug} blocks dug` +
      `\n(headless chromium/swiftshader — fps here is not a device figure)`
  );

  await browser.close();
} catch (e) {
  fail(String(e && e.stack ? e.stack : e));
} finally {
  stop();
}

if (errors.length) {
  console.error(`\nsmoke FAILED (${errors.length}):`);
  for (const e of errors) console.error('  - ' + e);
  process.exit(1);
}
console.log('\nsmoke OK — Title boots, both languages switch, a run plays, debug within budget');
