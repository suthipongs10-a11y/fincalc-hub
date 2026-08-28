/**
 * Fold `dist/` into one self-contained HTML file, so a milestone can be opened
 * and judged on a real phone instead of described in a status file.
 *
 * Two outputs from the same content:
 *   dist-artifact/artifact.html    fragment (title + style + markup + script) —
 *                                  the artifact host supplies <html>/<head>/<body>
 *   dist-artifact/standalone.html  the same with a wrapper, for any other host
 *
 *   npm run build && npm run artifact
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

const head = `<title>ขุดลง Shardfall</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;600;700;800&display=swap"
  rel="stylesheet"
/>
<style>
${css}
/* The host machine may have no Thai font of its own; ask for one by name. */
:root { --font: "Noto Sans Thai", system-ui, -apple-system, sans-serif; }
</style>`;

const body = `${markup}
<script type="module">
${inlineSafe(js)}
</script>`;

writeFileSync(join(OUT, 'artifact.html'), `${head}\n${body}\n`);
writeFileSync(
  join(OUT, 'standalone.html'),
  `<!doctype html>
<html lang="th">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />
<meta name="theme-color" content="#08060c" />
${head}
</head>
<body>
${body}
</body>
</html>
`
);

const kb = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(0)} kB`;
console.log(`artifact.html    ${kb(head + body)}  (fragment for the artifact host)`);
console.log(`standalone.html  ${kb(head + body)}  (open this one directly in a browser)`);
