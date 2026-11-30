// Round 4 snapping on a real board page, with a real pointer and keyboard, on a picture of a plain sample page
// (tests/fixtures/pointing/screen.png): a marquee round a button in the picture takes the button, ⌥↑ steps it to the
// card round it and then the whole picture, ⌥↓ back and then to the shape as drawn; the step keys beside its number do
// the same by mouse; ↑ while the button is held takes the level above before release; a lasso round a sentence takes
// its words on two lines (not a word); ⌘ held takes what was drawn. Isolated fixture, headless, port 0.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, copyFile, readFile, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation} from '../lib/workspace.mjs';
import {createAppServer, closeAppServer} from '../server.mjs';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = await mkdtemp(path.join(os.tmpdir(), 'fribblr-snap-'));
const evidence = process.env.TINKA_EVIDENCE_DIR || path.join(fixture, 'evidence'); await mkdir(evidence, {recursive: true});
const MOD = process.platform === 'darwin' ? 'Meta' : 'Control';
const truth = JSON.parse(await readFile(path.join(here, 'fixtures/pointing/screen.json'), 'utf8'));
let server, browser, config, url; const results = [];
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; let last; while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 80)); } return last; };
let shoot = null;
async function check(name, body) { try { await body(); results.push({name, pass: true}); } catch (e) { results.push({name, pass: false, error: String(e.message).split('\n').slice(0, 8).join(' | ')}); await shoot?.(`fail-${results.length}`).catch(() => {}); } }
try {
  const configFile = path.join(fixture, 'local/config.json');
  await main(['init', '--config', configFile, '--boards', path.join(fixture, 'boards'), '--label', 'Snap fixture']);
  config = await loadConfig(configFile);
  server = createAppServer(config); await new Promise(r => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${server.address().port}`;
  const assets = path.join(config.boardsRoot, 'assets'); await mkdir(assets);
  await copyFile(path.join(here, 'fixtures/pointing/screen.png'), path.join(assets, 'screen.png'));
  await applyOperation(config, {type: 'updateWorkspace', patch: {resourceRoots: {assets: {path: '../assets'}}}});
  const boardId = (await applyOperation(config, {type: 'createBoard', title: 'Snap'})).result.boardId;
  await applyOperation(config, {type: 'createItem', boardId, item: {title: 'Sample screen', content: {kind: 'image', resource: {rootId: 'assets', path: 'screen.png'}}}, placement: {x: 0, y: 0, width: 900, height: 560}});
  // A picture with no text or flat ground (a photo, for snapping): shapes on a gradient, on a board of its own.
  await writeFile(path.join(assets, 'photo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b4a6f"/><stop offset="1" stop-color="#d98c5f"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><rect x="0" y="0" width="260" height="900" fill="#1d2b3a"/><circle cx="900" cy="450" r="260" fill="#f2d7a1"/><circle cx="1240" cy="260" r="90" fill="#7fb3c9"/></svg>`);
  const photoBoard = (await applyOperation(config, {type: 'createBoard', title: 'Photo'})).result.boardId;
  await applyOperation(config, {type: 'createItem', boardId: photoBoard, item: {title: 'Wide picture', content: {kind: 'image', resource: {rootId: 'assets', path: 'photo.svg'}}}, placement: {x: 0, y: 0, width: 640, height: 400}});
  browser = await chromium.launch({headless: true, args: ['--mute-audio'], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 700}, reducedMotion: 'reduce'}), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  shoot = name => page.screenshot({path: path.join(evidence, `${name}.png`)});
  await page.goto(`${url}/boards/${boardId}/`); await page.waitForSelector('#world .workspace-card img'); await page.waitForSelector('[data-pointing-enter]', {state: 'attached'}); await page.waitForTimeout(500);
  const mode = fn => page.evaluate(async src => { const {pointingGuard} = await import('/app/pointing-guard.js'); return new Function('m', `return (${src})(m)`)(pointingGuard.mode); }, fn.toString());
  const lastMark = () => mode(m => { const x = [...m.marks.values()].at(-1); return x && JSON.parse(JSON.stringify(x)); });
  const chips = () => page.locator('.pointing-field .pointing-chip .cref-label').allTextContents();
  // picture px -> client px, through the card's <img> (object-fit)
  const toScreen = () => page.evaluate(() => { const img = document.querySelector('#world .workspace-card img'), r = img.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; return {x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, k}; });
  const S = await (async () => { await page.keyboard.press('p'); await until(() => page.evaluate(() => document.body.classList.contains('pointing-on'))); return toScreen(); })();
  const at = (x, y) => [S.x + x * S.k, S.y + y * S.k];
  const B = ([x, y, w, h]) => ({x, y, w, h});
  const marquee = async (b, pad = 8) => { const [x0, y0] = at(b.x, b.y), [x1, y1] = at(b.x + b.w, b.y + b.h); await page.mouse.move(x0 - pad, y0 - pad * .7); await page.mouse.down(); for (let i = 1; i <= 12; i++) await page.mouse.move(x0 - pad + (x1 - x0 + pad * 2.2) * i / 12, y0 - pad * .7 + (y1 - y0 + pad * 1.6) * i / 12); return async () => page.mouse.up(); };
  const ready = () => until(() => mode(m => { const s = m.snapSources.find(x => x.late); const c = document.querySelector('#world .workspace-card'); const p = m.board.snapshot.placements[0]; return s.source.ready(m.board.snapshot.items[p.itemId], c); }), 15000);
  // the snapped outline's box in picture px (board units -> client -> picture)
  const takenBox = () => mode(m => {
    const x = [...m.marks.values()].at(-1), s = x?.snap?.shape; if (!s) return null;
    const v = m.boardView(), img = document.querySelector('#world .workspace-card img'), r = img.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight), ox = r.left + (r.width - img.naturalWidth * k) / 2, oy = r.top + (r.height - img.naturalHeight * k) / 2;
    const pts = s.kind === 'rect' ? [[s.x, s.y], [s.x + s.w, s.y + s.h]] : (s.rings || [s.points]).flat();
    const c = pts.map(([bx, by]) => [((v.left + (bx + v.ox) * v.zoom) - ox) / k, ((v.top + (by + v.oy) * v.zoom) - oy) / k]);
    const xs = c.map(p => p[0]), ys = c.map(p => p[1]); return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)};
  });
  const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = ix * iy; return i / (a.w * a.h + b.w * b.h - i); };

  await check('the picture is ready to snap to on first hover (its structure found in the worker)', async () => {
    const [x, y] = at(truth.btn[0], truth.btn[1]); await page.mouse.move(x, y); assert.ok(await ready(), 'ready');
  });
  await check('a marquee round a button in the picture takes the button, and the chip says so', async () => {
    await page.keyboard.type('this ');
    const up = await marquee(B(truth.btn)); await up();
    const m = await until(lastMark);
    assert.equal(m.snap?.source, 'pixels', JSON.stringify(m.snap));
    assert.ok(iou(await takenBox(), B(truth.btn)) > 0.75, `the button: ${JSON.stringify(await takenBox())}`);
    assert.match((await chips()).at(-1), /^box$/, 'the level first, the picture in the hint');
    assert.deepEqual(m.shape.kind, 'rect', 'the drawn shape is kept as drawn');
  });
  await check('⌥↑ takes the card round it, then the whole picture; ⌥↓ steps back through the button to smaller parts, never anything larger, and at the bottom stays and says so', async () => {
    await page.keyboard.press('Alt+ArrowUp');
    assert.ok(iou(await takenBox(), B(truth.card)) > 0.8, `the card: ${JSON.stringify(await takenBox())}`);
    await page.keyboard.press('Alt+ArrowUp');
    let m = await lastMark(); assert.equal(m.targets[0].whole, true, 'the whole picture'); assert.equal(m.snap?.source, 'object');
    await page.keyboard.press('Alt+ArrowDown'); await page.keyboard.press('Alt+ArrowDown');
    assert.ok(iou(await takenBox(), B(truth.btn)) > 0.75, 'back to the button');
    await page.keyboard.press('Alt+ArrowDown');
    m = await lastMark(); assert.match(m.snap?.label || '', /^line of text/, 'one in from the button: its label');
    // smaller and smaller, then it stays put (the drawn marquee round the button is larger than its label: it is not
    // a smaller part)
    let box = await takenBox(), area = box.w * box.h, stayed = false;
    for (let i = 0; i < 4 && !stayed; i++) {
      await page.keyboard.press('Alt+ArrowDown');
      const now = await takenBox(); assert.ok(now, 'still a part of the picture, never as drawn');
      assert.ok(now.w * now.h <= area + 1, `smaller never larger: ${JSON.stringify(now)} after ${JSON.stringify(box)}`);
      stayed = now.w * now.h === area; box = now; area = now.w * now.h;
    }
    assert.ok(stayed, 'it stops at the smallest part');
    assert.match(await page.locator('.pointing-status').textContent(), /already the smallest part/);
    assert.equal(await page.locator('.pointing-field').evaluate(f => f.textContent.includes('this')), true, 'the words typed are untouched');
  });
  await check('the step keys beside the newest number do the same by mouse', async () => {
    const step = page.locator('.pointing-step');
    await until(() => step.isVisible());
    // up from the smallest part: to the button, then the card
    for (let i = 0; i < 4 && iou(await takenBox(), B(truth.btn)) <= 0.75; i++) await step.locator('[data-step="1"]').click();
    assert.ok(iou(await takenBox(), B(truth.btn)) > 0.75, `the button: ${JSON.stringify(await takenBox())}`);
    await step.locator('[data-step="1"]').click();
    assert.ok(iou(await takenBox(), B(truth.card)) > 0.8, `then the card: ${JSON.stringify(await takenBox())}`);
    assert.equal(await step.locator('[data-step="1"]').getAttribute('aria-label'), 'Larger part');
    assert.equal(await step.locator('[data-step="-1"]').getAttribute('aria-keyshortcuts'), 'Alt+ArrowDown');
  });
  await check('↑ while the button is held takes one level larger before release', async () => {
    await page.keyboard.type(' and ');
    const up = await marquee(B(truth.btn)); await page.keyboard.press('ArrowUp'); await page.waitForTimeout(60); await up();
    assert.ok(iou(await takenBox(), B(truth.card)) > 0.8, `the card: ${JSON.stringify(await takenBox())}`);
  });
  await check('a lasso round a sentence on two lines takes its words on both lines, not one word', async () => {
    await page.keyboard.type(' and ');
    const l = truth.paraLines, a = l[0], b = l[1];
    // round the end of line 1 and the start of line 2, as a staircase
    const pts = [[a[0] + a[2] * 0.66, a[1] - 6], [a[0] + a[2] + 8, a[1] - 6], [a[0] + a[2] + 8, b[1] - 2], [a[0] + a[2] * 0.6, b[1] + 2], [a[0] + a[2] * 0.6, b[1] + b[3] + 6], [a[0] - 8, b[1] + b[3] + 6], [a[0] - 8, b[1] - 2], [a[0] + a[2] * 0.64, a[1] + a[3] + 2]];
    const ring = [...pts, pts[0]].flatMap((p, i, all) => i ? Array.from({length: 6}, (_, k) => [all[i - 1][0] + (p[0] - all[i - 1][0]) * (k + 1) / 6, all[i - 1][1] + (p[1] - all[i - 1][1]) * (k + 1) / 6]) : []);
    await page.keyboard.press('Alt+KeyL');
    const [x0, y0] = at(...ring[0]); await page.mouse.move(x0, y0); await page.mouse.down();
    for (const p of ring) { const [x, y] = at(...p); await page.mouse.move(x, y); }
    await page.mouse.up();
    const m = await until(lastMark);
    assert.equal(m.snap?.source, 'pixels');
    assert.match((await chips()).at(-1), /^\d+ words on 2 lines$/);
    assert.equal(m.snap.shape.rings?.length, 2, 'outlined line by line');
    // Its picture keeps only the two outlined strips: the rectangle round them is transparent where the words before
    // the sentence are (top left) and after it (bottom right), never the neighbours cut mid-word.
    const alpha = await until(() => mode(async m => {
      await m.attachments.settled(); const it = m.attachments.list().find(i => i.markId === [...m.marks.values()].at(-1).id), crop = it?.pictures.find(p => p.role === 'crop');
      if (crop?.state !== 'ready') return null;
      const bmp = await createImageBitmap(await (await fetch(crop.url)).blob()), c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d'); g.drawImage(bmp, 0, 0);
      const a = (x, y) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
      return {topLeft: a(2, 2), bottomRight: a(bmp.width - 3, bmp.height - 3), inside: a(bmp.width - 3, 2)};
    }), 15000);
    assert.deepEqual(alpha, {topLeft: 0, bottomRight: 0, inside: 255}, JSON.stringify(alpha));
  });
  await check('a gesture that starts on the step keys is a gesture, never swallowed by them', async () => {
    await page.keyboard.press('Alt+KeyM'); await page.keyboard.type(' then ');
    const n0 = await mode(m => m.marks.size), step = await page.locator('.pointing-step').boundingBox();
    assert.ok(step, 'the step keys show');
    const [bx, by] = at(truth.card[0] + truth.card[2] * 0.5, truth.card[1] + truth.card[3] * 0.9);
    await page.mouse.move(step.x + step.width / 2, step.y + step.height / 2); await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(step.x + step.width / 2 + (bx - step.x - step.width / 2) * i / 10, step.y + step.height / 2 + (by - step.y - step.height / 2) * i / 10);
    await page.mouse.up();
    assert.equal(await until(() => mode(m => m.marks.size)) && await until(async () => (await mode(m => m.marks.size)) === n0 + 1), true, 'one more reference');
  });
  await check('the step keys act on the chip chosen: clicking an older chip, then ⌥↑, changes that one and not the newest', async () => {
    const before = await mode(m => [...m.marks.values()].map(x => [x.n, x.label]));
    const first = page.locator('.pointing-field .pointing-chip').first(); await first.click();
    await page.keyboard.press('Alt+ArrowUp');
    const after = await mode(m => [...m.marks.values()].map(x => [x.n, x.label]));
    assert.notDeepEqual(after[0], before[0], `the first changed: ${JSON.stringify(after)}`);
    assert.deepEqual(after.at(-1), before.at(-1), 'the newest did not');
    const nb = await page.locator(`.pointing-badge[data-n="${after[0][0]}"]`).boundingBox(), step = await page.locator('.pointing-step').boundingBox();
    assert.ok(nb && step && Math.abs(step.y + step.height / 2 - (nb.y + nb.height / 2)) < 12, 'the step keys sit beside its number');
    await page.keyboard.press('Alt+ArrowDown');
    await page.locator('.pointing-field').press('End'); await page.keyboard.type(' ');
  });
  await check('before release a tag names what the chip will say', async () => {
    await page.keyboard.press('Alt+KeyM');
    const up = await marquee(B(truth.btn)); await page.waitForTimeout(150);
    const tag = await mode(m => m.gesture && (m.preview(m.gesture).tag ?? m.tagText(m.preview(m.gesture))));
    await up();
    assert.equal(tag, (await chips()).at(-1));
  });
  await check('⌘ held takes exactly what was drawn', async () => {
    await page.keyboard.press('Alt+KeyM'); await page.keyboard.type(' and ');
    await page.keyboard.down(MOD); const up = await marquee(B(truth.btn)); await up(); await page.keyboard.up(MOD);
    const m = await lastMark(); assert.equal(m.snap, undefined);
  });
  await check('a click on a paragraph, then ⌥↓: the line under the click, then its word; never the whole picture', async () => {
    await page.keyboard.press('Alt+KeyP'); await page.keyboard.type(' and ');
    const l = truth.paraLines[1], [x, y] = at(l[0] + l[2] * 0.3, l[1] + l[3] / 2);
    await page.mouse.click(x, y);
    const m = await until(lastMark); assert.equal(m.tool, 'click');
    assert.match((await chips()).at(-1), /^paragraph$/);
    let box = await takenBox(), area = box.w * box.h;
    const names = [];
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Alt+ArrowDown');
      const now = await takenBox(), mk = await lastMark();
      assert.ok(now && !mk.targets[0].whole, `step ${i + 1} is a part, not the whole picture (${mk.label})`);
      assert.ok(now.w * now.h <= area + 1, `step ${i + 1}: smaller never larger`);
      names.push((await chips()).at(-1)); area = now.w * now.h;
      const [px, py] = [(x - S.x) / S.k, (y - S.y) / S.k];
      assert.ok(px >= now.x - 4 && px <= now.x + now.w + 4 && py >= now.y - 4 && py <= now.y + now.h + 4, `step ${i + 1} holds the clicked point`);
    }
    assert.deepEqual(names, ['line of text', 'word', 'word'], 'line, word, and there it stays');
    assert.match(await page.locator('.pointing-status').textContent(), /already the smallest part/);
  });
  await check('what lands is what the tag showed at release: a late answer from the picture never replaces it, and a shown one lands', async () => {
    // a page of its own, on a board holding one picture with no text or flat ground (a photo)
    const pg = await context.newPage(); pg.setDefaultTimeout(8000); pg.on('pageerror', e => errors.push(e.message));
    try {
      await pg.goto(`${url}/boards/${photoBoard}/`, {waitUntil: 'domcontentloaded', timeout: 30000}); await pg.waitForSelector('#world .workspace-card img'); await pg.waitForSelector('[data-pointing-enter]', {state: 'attached'}); await pg.waitForTimeout(400);
      const md = fn => pg.evaluate(async src => { const {pointingGuard} = await import('/app/pointing-guard.js'); return new Function('m', `return (${src})(m)`)(pointingGuard.mode); }, fn.toString());
      await pg.keyboard.press('p'); await until(() => pg.evaluate(() => document.body.classList.contains('pointing-on')));
      await pg.keyboard.press('Alt+KeyL');
      // the picture's answer for a gesture is held back while the button is down (a slow worker): the tag cannot show it
      await md(m => { const s = m.snapSources.find(x => x.late).source; s.__propose ||= s.propose; s.propose = req => window.__holdLate ? null : s.__propose(req); });
      const card = await pg.evaluate(() => { const r = document.querySelector('#world .workspace-card img').getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height}; });
      await pg.mouse.move(card.x + card.w / 2, card.y + card.h / 2); await pg.waitForTimeout(600);
      // a loop round the disc in the picture (centre 900, 450, radius 260 of 1600 x 900), with room
      const loopRound = async wait => {
        const cx = card.x + card.w * 900 / 1600, cy = card.y + card.h * 450 / 900, rx = card.w * 310 / 1600, ry = card.h * 310 / 900;
        await pg.mouse.move(cx + rx, cy); await pg.mouse.down();
        for (let i = 1; i <= 40; i++) { const t = i / 40 * 2 * Math.PI; await pg.mouse.move(cx + rx * Math.cos(t), cy + ry * Math.sin(t)); }
        await pg.waitForTimeout(wait);
        const pre = await md(m => { const p = m.preview(m.gesture); return {tag: p.tag ?? m.tagText(p), source: p.snap?.source || null}; });
        const n0 = await md(m => m.marks.size);
        await pg.mouse.up();
        await until(async () => (await md(m => m.marks.size)) > n0 && !(await md(m => m.waiting)));
        await pg.waitForTimeout(300);
        const m = await md(m => JSON.parse(JSON.stringify([...m.marks.values()].at(-1))));
        return {pre, m, chip: (await pg.locator('.pointing-field .pointing-chip .cref-label').allTextContents()).at(-1)};
      };
      for (const held of [true, false]) {
        await pg.evaluate(h => { window.__holdLate = h; }, held);
        await pg.keyboard.type(' and ');
        const {pre, m, chip} = await loopRound(held ? 30 : 700);
        assert.equal(m.snap?.source || null, pre.source, `${held ? 'held back' : 'shown'}: promised ${pre.source} "${pre.tag}", landed ${m.snap?.source} "${m.label}"`);
        // (a part as drawn: the tag says "as drawn", the chip "part of" the picture)
        if (pre.tag === 'as drawn') assert.match(chip, /^part of /, `${held ? 'held back' : 'shown'}: as drawn`);
        else assert.equal(chip, pre.tag, `${held ? 'held back' : 'shown'}: the chip says what the tag said`);
      }
      // a loop round the whole picture, held long enough for the picture's answer to arrive: the card, never a region
      // round part of it (the card and a region compete by how like the gesture each is)
      await pg.keyboard.type(' and ');
      const cx = card.x + card.w / 2, cy = card.y + card.h / 2, rx = card.w * 0.56, ry = card.h * 0.56;
      await pg.mouse.move(cx + rx, cy); await pg.mouse.down();
      for (let i = 1; i <= 40; i++) { const t = i / 40 * 2 * Math.PI; await pg.mouse.move(cx + rx * Math.cos(t), cy + ry * Math.sin(t)); }
      await pg.waitForTimeout(700);
      const n0 = await md(m => m.marks.size); await pg.mouse.up();
      await until(async () => (await md(m => m.marks.size)) > n0 && !(await md(m => m.waiting)));
      const w = await md(m => JSON.parse(JSON.stringify([...m.marks.values()].at(-1))));
      assert.equal(w.targets[0]?.whole, true, `the whole card: ${w.label}`);
    } finally { await pg.close(); }
  });
  await check('no page errors', async () => assert.deepEqual(errors, []));
} finally {
  await browser?.close(); if (server) await closeAppServer(server);
}
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.error ? `  -- ${r.error}` : ''}`);
console.log(JSON.stringify({passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, evidence}));
process.exitCode = results.every(r => r.pass) ? 0 : 1;
