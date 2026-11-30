// Renders headings.html to headings.png (2x, as a retina screenshot) and writes headings.json: the boxes of its heavy
// one-line display headings (letters touching, as hero headings are set), their words, a chip and a paragraph, in the
// picture's pixels (tests/pointing-snap-tree.test.mjs). The third heading has word spaces of two widths, one tight
// (a hero heading set with tight word spacing), as a screenshot's heading had. Generic material, made here.
//   PLAYWRIGHT_MODULE=… CHROMIUM_EXECUTABLE=… node tests/fixtures/pointing/make-headings.mjs
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const browser = await chromium.launch({headless: true, ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {}), args: ['--mute-audio']});
try {
  const page = await browser.newPage({viewport: {width: 840, height: 560}, deviceScaleFactor: 2});
  await page.goto(pathToFileURL(path.join(here, 'headings.html')).href);
  await page.screenshot({path: path.join(here, 'headings.png')});
  const truth = await page.evaluate(() => {
    const box = r => [r.left * 2, r.top * 2, r.width * 2, r.height * 2].map(Math.round);
    // the ink of a run of text: its words' boxes (one Range per word)
    const words = el => { const out = []; for (const t of [...el.childNodes].flatMap(n => n.nodeType === 3 ? [n] : [...n.childNodes].filter(c => c.nodeType === 3))) { const re = /\S+/g; let m; while ((m = re.exec(t.textContent))) { const r = document.createRange(); r.setStart(t, m.index); r.setEnd(t, m.index + m[0].length); out.push(box(r.getBoundingClientRect())); } } return out.sort((a, b) => a[0] - b[0]); };
    const out = {};
    for (const id of ['h1text', 'h2text', 'h3text', 'chip', 'para']) out[id] = box(document.getElementById(id).getBoundingClientRect());
    out.h1words = words(document.getElementById('h1text')); out.h2words = words(document.getElementById('h2text')); out.h3words = words(document.getElementById('h3text'));
    return out;
  });
  fs.writeFileSync(path.join(here, 'headings.json'), JSON.stringify(truth, null, 1) + '\n');
} finally { await browser.close(); }
