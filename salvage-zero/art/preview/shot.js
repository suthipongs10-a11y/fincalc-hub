// Usage: node shot.js <model.glb> <out.png>  — renders three views of a GLB.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const [model, out] = process.argv.slice(2);
const root = __dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = p === '/model.glb' ? path.resolve(model) : path.join(root, p);
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}).listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('console:', m.text()); });
  await page.goto(`http://localhost:${port}/view.html?model=/model.glb`);
  await page.waitForFunction(() => document.title !== '', null, { timeout: 30000 });
  console.log(await page.title());
  await page.screenshot({ path: out });
  await browser.close(); server.close();
});
