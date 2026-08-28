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
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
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
 * The UI font travels with the file.
 *
 * The stylesheet asks for `/assets/fonts/*.woff2`, which is right for the app
 * and wrong for a single HTML file served from somewhere else entirely — so
 * every face is inlined as a data URI here. It costs about a third more than
 * the raw bytes and it is what makes the artifact look like the game rather
 * than like whatever sans-serif the viewer's phone defaults to.
 */
const fontDir = join(DIST, 'assets', 'fonts');
const inlineFonts = (sheet) =>
  sheet.replace(/url\(([^)]*\/)?([\w-]+\.woff2)\)/g, (whole, _dir, file) => {
    const path = join(fontDir, file);
    if (!existsSync(path)) throw new Error(`${file} is not in ${fontDir} — run npm run build`);
    return `url(data:font/woff2;base64,${readFileSync(path).toString('base64')})`;
  });

const head = `<title>ขุดลง Shardfall</title>
<style>
${inlineFonts(css)}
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
