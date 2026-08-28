/**
 * Fold `dist/` into one self-contained HTML file, so a milestone can be opened
 * and judged on a real phone instead of described in a status file.
 *
 * Two outputs from the same content:
 *   dist-artifact/artifact.html    fragment (title + style + markup + script) —
 *                                  the artifact host supplies html/head/body
 *   dist-artifact/standalone.html  the same with a wrapper, for any other host
 *
 *   npm run artifact
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const DIST = 'dist';
const OUT = 'dist-artifact';
mkdirSync(OUT, { recursive: true });

const assets = readdirSync(join(DIST, 'assets'));
const pick = (ext) => {
  const f = assets.find((n) => n.endsWith(ext));
  if (!f) throw new Error(`no ${ext} in ${DIST}/assets — run npm run build first`);
  return readFileSync(join(DIST, 'assets', f), 'utf8');
};

const js = pick('.js');
const css = pick('.css');
const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const markup = html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')).trim();

// A bundle can contain the literal characters `</script` inside a string; left
// alone the browser would end the script tag there and render the rest as text.
const inlineSafe = (code) => code.replace(/<\/script/gi, '<\\/script');

/*
 * Strip the service-worker registration.
 *
 * A single file opened from somewhere that is not the app's own origin cannot
 * register a worker, and the failed attempt logs an error that looks like a
 * game bug to whoever is looking at the page.
 */
const body = markup.replace(/<script[^>]*registerSW[^<]*<\/script>/g, '');

/*
 * The canvas needs a height to exist in.
 *
 * The artifact host puts the page inside a frame whose body has no height of
 * its own, and a fixed-position canvas in a zero-height body renders as
 * nothing. Saying so here rather than in the app's stylesheet keeps the app
 * unaffected.
 */
const hostFix = `
html, body { height: 100%; min-height: 100vh; margin: 0; overflow: hidden; }
`;

const fragment = `<title>ผีพันช์ — Phi Punch</title>
<style>${css}${hostFix}</style>
${body}
<script type="module">${inlineSafe(js)}</script>`;

writeFileSync(join(OUT, 'artifact.html'), fragment);

writeFileSync(
  join(OUT, 'standalone.html'),
  `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
${fragment}
</head>
<body></body>
</html>`.replace('<body></body>', '')
);

const kb = (s) => `${Math.round(Buffer.byteLength(s) / 1024)} kB`;
console.log(`artifact.html    ${kb(fragment)}  (fragment for the artifact host)`);
console.log(`standalone.html  ${kb(fragment)}  (open this one directly in a browser)`);
