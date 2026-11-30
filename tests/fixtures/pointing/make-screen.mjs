// Renders screen.html to screen.png (2x, as a retina screenshot) and writes screen.json: the boxes and words of its
// parts in the picture's pixels, the truth tests/pointing-snap-layout.test.mjs checks the picture's structure against.
//   PLAYWRIGHT_MODULE=… CHROMIUM_EXECUTABLE=… node tests/fixtures/pointing/make-screen.mjs
import {createRequire} from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {}), args: ['--mute-audio']});
try {
  const page = await browser.newPage({viewport: {width: 1000, height: 560}, deviceScaleFactor: 2});
  await page.goto(pathToFileURL(path.join(here, 'screen.html')).href);
  await page.screenshot({path: path.join(here, 'screen.png')});
  const truth = await page.evaluate(() => {
    const box = el => { const r = el.getBoundingClientRect(); return [r.left * 2, r.top * 2, r.width * 2, r.height * 2].map(Math.round); };
    const lines = el => { const r = document.createRange(); r.selectNodeContents(el); const rows = []; for (const b of r.getClientRects()) { const last = rows.at(-1); if (last && Math.abs(last[1] - b.top * 2) < 4) { last[2] = b.right * 2 - last[0]; } else rows.push([b.left * 2, b.top * 2, b.width * 2, b.height * 2]); } return rows.map(x => x.map(Math.round)); };
    const out = {};
    for (const id of ['title', 'para', 'para2', 'card', 'card2', 'btn', 'field', 'cardtext']) out[id] = box(document.getElementById(id));
    out.paraLines = lines(document.getElementById('para'));
    out.nav = box(document.querySelector('nav'));
    return out;
  });
  fs.writeFileSync(path.join(here, 'screen.json'), JSON.stringify(truth, null, 1) + '\n');
} finally { await browser.close(); }
