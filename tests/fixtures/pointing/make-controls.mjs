// Renders controls.html to controls.png (2x, as a retina screenshot) and writes controls.json: the boxes of its
// gradient buttons, the price and the window in the picture's pixels (tests/pointing-snap-tree.test.mjs). Generic
// material, made here.
//   PLAYWRIGHT_MODULE=… CHROMIUM_EXECUTABLE=… node tests/fixtures/pointing/make-controls.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {}), args: ['--mute-audio']});
try {
  const page = await browser.newPage({viewport: {width: 840, height: 300}, deviceScaleFactor: 2});
  await page.goto(pathToFileURL(path.join(here, 'controls.html')).href);
  await page.screenshot({path: path.join(here, 'controls.png')});
  const truth = await page.evaluate(() => {
    const box = el => { const r = el.getBoundingClientRect(); return [r.left * 2, r.top * 2, r.width * 2, r.height * 2].map(Math.round); };
    const out = {};
    for (const id of ['price', 'buy', 'ghost', 'win']) out[id] = box(document.getElementById(id));
    return out;
  });
  fs.writeFileSync(path.join(here, 'controls.json'), JSON.stringify(truth, null, 1) + '\n');
} finally { await browser.close(); }
