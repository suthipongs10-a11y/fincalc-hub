/**
 * Boot the single-file artifact the way the owner does: open the HTML off disk.
 *
 * `npm run smoke` drives the dev server, which uses a different Vite config to
 * `npm run artifact`. That gap is not theoretical — the artifact config once
 * lacked the `@kit` alias and produced a build that could not resolve a single
 * shared system, while dev, tests and `npm run build` were all green. This runs
 * the file that actually gets sent to a phone.
 *
 *   npm run artifact && npm run smoke:artifact
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const SHOTS = process.env.SHOTS_DIR ?? './.smoke';
mkdirSync(SHOTS, { recursive: true });
const FILE = resolve(process.argv[2] ?? './dist-artifact/standalone.html');

const errors = [];
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
);
const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 3 });
// A failed subresource is reported twice: once here with no URL, and once by
// `requestfailed` with one. Keep the version that can actually be judged.
page.on('console', (m) => {
  if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) errors.push(m.text());
});
page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
page.on('requestfailed', (r) => errors.push(`REQFAIL: ${r.url()} :: ${r.failure()?.errorText ?? ''}`));

await page.goto('file://' + FILE, { waitUntil: 'load' });
await page.waitForSelector('canvas', { timeout: 20000 });
await page.waitForTimeout(2500);

// The canvas must be the device-resolution buffer, not the logical 360x640.
// A soft, upscaled build is a silent regression: it looks fine in a screenshot
// thumbnail and wrong on the phone.
const size = await page.evaluate(() => {
  const c = document.querySelector('canvas');
  return { w: c.width, h: c.height };
});
if (size.w < 360 || size.w % 360 !== 0 || size.h !== (size.w / 360) * 640) {
  errors.push(`canvas backing store is ${size.w}x${size.h}, expected a whole multiple of 360x640`);
}

// Start a run and take one jump, so the sim, renderer and input are all proven.
const box = await page.locator('canvas').boundingBox();
const s = Math.min(box.width / 360, box.height / 640);
const at = (lx, ly) => ({ x: box.x + (box.width - 360 * s) / 2 + lx * s, y: box.y + (box.height - 640 * s) / 2 + ly * s });
await page.screenshot({ path: `${SHOTS}/a1-title.png` });
const start = at(180, 300);
await page.mouse.click(start.x, start.y);
await page.waitForTimeout(1500);
const hold = at(260, 384);
await page.mouse.move(hold.x, hold.y);
await page.mouse.down();
await page.waitForTimeout(400);
await page.mouse.up();
await page.waitForTimeout(1200);
await page.screenshot({ path: `${SHOTS}/a2-playing.png` });

// A fresh visitor has no save, so this run is on the shipped DEFAULT renderer.
// The 3D one draws on a second canvas of its own, which makes "did the default
// actually take effect in the BUILT file" something this can count rather than
// assume - a production build has no `window.game` to ask.
const canvases = await page.evaluate(() => document.querySelectorAll('canvas').length);
if (canvases !== 2) {
  errors.push(`a first-time player got ${canvases} canvas(es); the 3D default did not start`);
}

await browser.close();

// The webfont and favicon are fetched from the network; a machine without one
// (CI, an offline check) is not a broken build. Everything else is.
const real = errors.filter((e) => !e.includes('404') && !e.includes('fonts.googleapis.com') && !e.includes('fonts.gstatic.com'));
if (real.length) {
  console.error('ARTIFACT SMOKE FAILED:\n' + real.slice(0, 10).join('\n'));
  process.exit(1);
}
console.log(`artifact OK - canvas ${size.w}x${size.h}, screenshots in ${SHOTS}`);
