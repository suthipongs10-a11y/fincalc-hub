/**
 * Inline the single-file build into one HTML document.
 *
 * Output is a fragment (title + style + markup + script) rather than a full
 * document, because the artifact host wraps it in its own <html>/<head>/<body>.
 * A standalone copy with the wrapper is written alongside it for any other host.
 *
 *   npm run artifact
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const OUT = 'dist-artifact';
const bundle = readFileSync(join(OUT, 'bundle.js'), 'utf8');

const head = `<title>ปีนฟ้า Sky Climber</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link
  href="https://fonts.googleapis.com/css2?family=Noto+Sans+Thai:wght@400;600;700&display=swap"
  rel="stylesheet"
/>
<style>
  :root { color-scheme: dark; }
  html, body {
    margin: 0; padding: 0; height: 100%; background: #0b1020;
    overflow: hidden; overscroll-behavior: none; touch-action: none;
    -webkit-tap-highlight-color: transparent;
    font-family: "Noto Sans Thai", system-ui, sans-serif;
  }
  /* Centre the canvas and keep it clear of notches on a phone. */
  #game {
    width: 100%; height: 100dvh; display: flex;
    align-items: center; justify-content: center; box-sizing: border-box;
    padding: env(safe-area-inset-top) env(safe-area-inset-right)
             env(safe-area-inset-bottom) env(safe-area-inset-left);
  }
  #game canvas {
    display: block; touch-action: none;
    /* A soft rim so the portrait canvas is framed rather than floating on
       desktop, where the viewport is far wider than the game. */
    box-shadow: 0 0 0 1px #1c2540, 0 24px 60px -20px #000;
    border-radius: 6px;
  }
  @media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
</style>`;

const body = `<div id="game"></div>
<script type="module">
${bundle}
</script>`;

writeFileSync(join(OUT, 'artifact.html'), `${head}\n${body}\n`);
writeFileSync(
  join(OUT, 'standalone.html'),
  `<!doctype html>\n<html lang="th">\n<head>\n<meta charset="utf-8" />\n<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />\n${head}\n</head>\n<body>\n${body}\n</body>\n</html>\n`
);

const kb = (s) => `${(Buffer.byteLength(s) / 1024).toFixed(0)} kB`;
console.log(`artifact.html   ${kb(head + body)}  (fragment for the artifact host)`);
console.log(`standalone.html ${kb(head + body)}  (open directly in any browser)`);
