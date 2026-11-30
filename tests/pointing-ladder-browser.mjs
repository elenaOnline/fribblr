// Every reference is on a ladder (round 4, fix round 4): ⌥↑ / ⌥↓ step it one level larger or smaller, or say why it has
// the one level it has, for every way a reference is made and every source. A click on a live page's or a document's
// text (on its card and in the opened item): smaller goes paragraph, line, the word under the click, then stays;
// larger goes to the section round it, then the card or item, then stays. A loop round a photo, swept 2 px at a time,
// changes at most once (a part, then the item) and never back; a region it offers steps out to the item and in to
// what was drawn. ⌥R, the @ list, several things at once, a spot on the board and a draft brought back after a reload
// each have a ladder or a status line that says why not. Isolated fixture, headless, port 0.
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {applyOperation} from '../lib/workspace.mjs';
import {createAppServer, closeAppServer} from '../server.mjs';
const {chromium} = await import(process.env.PLAYWRIGHT_MODULE ? pathToFileURL(process.env.PLAYWRIGHT_MODULE).href : 'playwright');
const fixture = await mkdtemp(path.join(os.tmpdir(), 'fribblr-ladder-'));
const evidence = process.env.TINKA_EVIDENCE_DIR || path.join(fixture, 'evidence'); await mkdir(evidence, {recursive: true});
let server, browser, config, url; const results = [];
const until = async (fn, ms = 6000) => { const end = Date.now() + ms; let last; while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 80)); } return last; };
let shoot = null;
async function check(name, body) { try { await body(); results.push({name, pass: true}); } catch (e) { results.push({name, pass: false, error: String(e.message).split('\n').slice(0, 8).join(' | ')}); await shoot?.(`fail-${results.length}`).catch(() => {}); } }
try {
  const configFile = path.join(fixture, 'local/config.json');
  await main(['init', '--config', configFile, '--boards', path.join(fixture, 'boards'), '--label', 'Ladder fixture']);
  config = await loadConfig(configFile);
  server = createAppServer(config); await new Promise(r => server.listen(0, '127.0.0.1', r)); url = `http://127.0.0.1:${server.address().port}`;
  const assets = path.join(config.boardsRoot, 'assets'); await mkdir(assets);
  await writeFile(path.join(assets, 'page.html'), `<!doctype html><body style="margin:24px;font:18px/1.5 sans-serif"><h1>Sample page</h1><p id="lede">Plain sample text with enough words in it to wrap onto a second and a third line inside the card at this width, so it has lines and words.</p><div style="display:flex;gap:24px"><div><h2>One</h2><p>First column of sample text.</p></div><div><h2>Two</h2><p id="two">Second column of sample text.</p></div></div></body>`);
  await writeFile(path.join(assets, 'doc.md'), `# Sample document\n\nAn opening line.\n\n## First section\n\nParagraph one of the first section. It is long enough to wrap onto more than one line in the card, which gives it lines and words to step through.\n\nParagraph two of the first section.\n\n## Second section\n\nA closing paragraph.\n`);
  // A picture with no text or flat ground (a photo): shapes on a gradient.
  await writeFile(path.join(assets, 'photo.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b4a6f"/><stop offset="1" stop-color="#d98c5f"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><rect x="0" y="0" width="260" height="900" fill="#1d2b3a"/><circle cx="820" cy="450" r="250" fill="#f2d7a1"/><circle cx="1330" cy="250" r="150" fill="#7fb3c9"/></svg>`);
  // The showcase's test chart: a gradient, a frame, diagonals, a disc and its aspect ratio as text (a photo to snapping).
  await writeFile(path.join(assets, 'chart.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f6f8f"/><stop offset="1" stop-color="#6a994e"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><rect x="96" y="54" width="1408" height="792" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="8"/><path d="M0 0L1600 900M1600 0L0 900" stroke="#fff" stroke-opacity=".35" stroke-width="5.3"/><circle cx="800" cy="450" r="162" fill="#fff" fill-opacity=".85"/><text x="800" y="495" font-family="Helvetica,Arial,sans-serif" font-size="128.6" font-weight="700" text-anchor="middle" fill="#222">16:9</text></svg>`);
  await applyOperation(config, {type: 'updateWorkspace', patch: {resourceRoots: {assets: {path: '../assets'}}}});
  const boardId = (await applyOperation(config, {type: 'createBoard', title: 'Ladder'})).result.boardId;
  const make = async (title, content, placement) => (await applyOperation(config, {type: 'createItem', boardId, item: {title, content}, placement})).result;
  await make('Sample page', {kind: 'html', resource: {rootId: 'assets', path: 'page.html'}}, {x: 0, y: 0, width: 440, height: 320, presentation: {viewport: {width: 640, height: 520}}});
  await make('Sample document', {kind: 'markdown', resource: {rootId: 'assets', path: 'doc.md'}}, {x: 480, y: 0, width: 420, height: 320});
  await make('Test chart', {kind: 'image', resource: {rootId: 'assets', path: 'chart.svg'}}, {x: 0, y: 360, width: 230, height: 170});
  await make('Wide picture', {kind: 'image', resource: {rootId: 'assets', path: 'photo.svg'}}, {x: 270, y: 360, width: 480, height: 270});
  await applyOperation(config, {type: 'createDecoration', boardId, decoration: {id: 'stk', type: 'region', shape: 'rectangle', x: 790, y: 380, width: 150, height: 110, color: '#f6e6a4', text: 'A sticky'}});
  // A container holding two things side by side: stepping in from the container gives the run of its contents.
  await applyOperation(config, {type: 'createDecoration', boardId, decoration: {id: 'in1', type: 'region', shape: 'rectangle', x: 1010, y: 80, width: 110, height: 90, color: '#f6e6a4', text: 'One'}});
  await applyOperation(config, {type: 'createDecoration', boardId, decoration: {id: 'in2', type: 'region', shape: 'rectangle', x: 1140, y: 80, width: 110, height: 90, color: '#f6e6a4', text: 'Two'}});
  await applyOperation(config, {type: 'createDecoration', boardId, decoration: {id: 'frm', type: 'region', x: 980, y: 0, width: 144, height: 64, color: '#dfe8ee', text: 'Frame', container: {layout: 'horizontal', children: ['in1', 'in2']}}});
  browser = await chromium.launch({headless: true, args: ['--mute-audio'], ...(process.env.CHROMIUM_EXECUTABLE ? {executablePath: process.env.CHROMIUM_EXECUTABLE} : {})});
  const context = await browser.newContext({viewport: {width: 1000, height: 820}, reducedMotion: 'reduce'}), page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000); page.on('pageerror', e => errors.push(e.message));
  shoot = name => page.screenshot({path: path.join(evidence, `${name}.png`)});
  const load = async () => {
    await page.goto(`${url}/boards/${boardId}/`, {waitUntil: 'domcontentloaded', timeout: 30000}); await page.waitForSelector('#world .workspace-card img'); await page.waitForSelector('[data-pointing-enter]', {state: 'attached'});
    await until(() => page.evaluate(() => [...document.querySelectorAll('#world .workspace-card iframe')].filter(f => f.contentDocument?.body?.textContent.trim()).length >= 2), 10000);
    await page.waitForTimeout(400);
  };
  await load();
  const mode = fn => page.evaluate(async src => { const {pointingGuard} = await import('/app/pointing-guard.js'); return new Function('m', `return (${src})(m)`)(pointingGuard.mode); }, fn.toString());
  const lastMark = () => mode(m => { const x = [...m.marks.values()].at(-1); return x && JSON.parse(JSON.stringify(x)); });
  const status = () => page.locator('.pointing-status').textContent();
  const enter = async () => { await page.evaluate(() => (document.getElementById('viewport') || document.body).focus()); await page.keyboard.press('p'); await until(() => page.evaluate(() => document.body.classList.contains('pointing-on'))); await page.waitForTimeout(200); };
  // Client px of the words `q` in a card's (or the opened item's) page: the middle of the word.
  const wordAt = (title, q) => page.evaluate(async ([title, q]) => {
    const {toTop} = await import('/app/pointing-reader.js');
    const top = title ? [...document.querySelectorAll('#world .workspace-card')].find(c => c.querySelector('.workspace-card-title, header')?.textContent.includes(title) || c.textContent.includes(title))?.querySelector('iframe')?.contentWindow
      : document.getElementById('active-reader').contentWindow;
    // the words, in this frame or a frame inside it
    const find = win => {
      let doc; try { doc = win.document; } catch { return null; } if (!doc?.body) return null;
      const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const i = n.nodeValue.indexOf(q); if (i < 0) continue;
        const r = doc.createRange(); r.setStart(n, i); r.setEnd(n, i + q.length); const b = r.getBoundingClientRect(), t = toTop(win);
        return {x: t.x + t.k * (b.left + b.width / 2), y: t.y + t.k * (b.top + b.height / 2)};
      }
      for (const f of doc.querySelectorAll('iframe')) { const got = find(f.contentWindow); if (got) return got; }
      return null;
    };
    return top ? find(top) : null;
  }, [title, q]);
  // What the reference is now: its chip, its outline's area (board units; the whole item's box when it is whole), whole.
  const now = () => mode(m => {
    const x = [...m.marks.values()].at(-1), s = x.snap?.shape, t = x.targets[0];
    const box = s ? (s.kind === 'rect' ? s : (() => { const ps = (s.rings || [s.points]).flat(), xs = ps.map(p => p[0]), ys = ps.map(p => p[1]); return {w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; })()) : null;
    return {label: x.label, chip: document.querySelector(`.pointing-chip[data-mark="${x.id}"] .cref-label`)?.textContent, area: box ? box.w * box.h : null, whole: !!t?.whole, snapped: !!s, source: x.snap?.source || null};
  });
  // Step `key` until it stays: the labels on the way, and the status line at the end.
  const climb = async (key, max = 8) => {
    const seen = [await now()];
    for (let i = 0; i < max; i++) {
      await page.keyboard.press(key); await page.waitForTimeout(60);
      const n = await now(), p = seen.at(-1);
      if (n.label === p.label && n.area === p.area) return {seen, status: await status()};
      seen.push(n);
    }
    return {seen, status: await status(), runaway: true};
  };
  // Where a card's picture is drawn, in client px (its <img> fits the picture in, keeping its shape).
  const picture = title => page.evaluate(t => { const img = [...document.querySelectorAll('#world .workspace-card')].find(c => c.textContent.includes(t)).querySelector('img'), r = img.getBoundingClientRect(), k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight), w = img.naturalWidth * k, h = img.naturalHeight * k; return {x: r.left + (r.width - w) / 2, y: r.top + (r.height - h) / 2, w, h}; }, title);
  const ladderFromClick = async (where, q) => {
    await page.keyboard.press('Alt+KeyP'); await page.keyboard.type(' and ');
    const p = await until(() => wordAt(where, q)); assert.ok(p, `the words "${q}"`);
    await page.mouse.click(p.x, p.y); await page.waitForTimeout(150);
    const first = await now();
    assert.match(first.label, /^paragraph/, `a click on a paragraph's words names the paragraph: ${first.label}`);
    const down = await climb('Alt+ArrowDown');
    assert.deepEqual(down.seen.slice(1).map(s => s.label.replace(/ ".*$/, '')), ['line of text', 'word'], `in: ${down.seen.map(s => s.label).join(' / ')}`);
    for (let i = 1; i < down.seen.length; i++) assert.ok(down.seen[i].area < down.seen[i - 1].area, 'each step in is smaller');
    assert.match(down.status, /already the smallest part/);
    // back out: the line, the paragraph, the section, the whole item; then it stays
    const up = await climb('Alt+ArrowUp');
    for (let i = 1; i < up.seen.length; i++) if (!up.seen[i].whole) assert.ok(up.seen[i].area > up.seen[i - 1].area, `each step out is larger: ${up.seen.map(s => s.label).join(' / ')}`);
    assert.ok(up.seen.some(s => /^section/.test(s.label)), `out through its section: ${up.seen.map(s => s.label).join(' / ')}`);
    // (inside the opened item every reference is the item; its largest is the whole item)
    assert.ok(up.seen.at(-1).whole || /whole item/.test(up.seen.at(-1).label), `out to the whole item: ${up.seen.map(s => s.label).join(' / ')}`);
    assert.match(up.status, /already the largest part/);
    return {down, up};
  };

  await enter();
  await check('a click on a live page\'s paragraph on its card: ⌥↓ line, word, stays; ⌥↑ out through its section to the card, stays', async () => {
    await page.keyboard.type('this');
    await ladderFromClick('Sample page', 'second and a third');
  });
  await check('a click on a document\'s paragraph on its card: the same ladder', async () => {
    await ladderFromClick('Sample document', 'long enough to wrap');
  });
  await check('a click on a heading: ⌥↓ its word, then stays; ⌥↑ its section, then the card', async () => {
    await page.keyboard.press('Alt+KeyP'); await page.keyboard.type(' and ');
    const p = await wordAt('Sample document', 'First'); await page.mouse.click(p.x, p.y); await page.waitForTimeout(150);
    assert.match((await now()).label, /^heading/);
    const down = await climb('Alt+ArrowDown');
    assert.deepEqual(down.seen.slice(1).map(s => s.label.replace(/ ".*$/, '')), ['word']);
    const up = await climb('Alt+ArrowUp');
    assert.ok(up.seen.some(s => /^section "First section"/.test(s.label)), up.seen.map(s => s.label).join(' / '));
    assert.equal(up.seen.at(-1).whole, true);
  });
  await check('a loop round a photo (a test chart on a small card), swept 2 px at a time from 30 px smaller to 40 px larger than a loose loop, changes at most once: a part, then the item, never back', async () => {
    await page.keyboard.press('Alt+KeyL');
    const r = await picture('Test chart');
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    await page.mouse.move(cx, cy); await page.waitForTimeout(1200);
    const seq = [];
    for (let d = -30; d <= 40; d += 2) {
      const rx = r.w / 2 + 14 + d, ry = r.h / 2 + 12 + d;
      await page.keyboard.type(' x');
      await page.mouse.move(cx, cy - ry); await page.mouse.down();
      for (let i = 1; i <= 40; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / 40; await page.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); }
      await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(60);
      await until(async () => !(await mode(m => m.waiting)));
      const n = await now(); seq.push(`${d}:${n.whole ? 'item' : n.source === 'pixels' ? 'region' : 'drawn'}`);
    }
    const kinds = seq.map(s => s.split(':')[1] === 'item');
    let changes = 0; for (let i = 1; i < kinds.length; i++) if (kinds[i] !== kinds[i - 1]) changes++;
    assert.ok(changes <= 1 && !(changes === 1 && kinds[0]), `at most one change, part to item: ${seq.join(' ')}`);
    assert.equal(kinds.at(-1), true, `a loose loop round the whole picture is the item: ${seq.join(' ')}`);
  });
  // (a draft holds at most 40 references: start the rest afresh)
  await mode(m => m.clear());
  await check('a region in a photo steps out to the item and in to exactly what was drawn', async () => {
    const r = await picture('Wide picture');
    // a loop with a little room round the small disc (centre 1330, 250, radius 150 of 1600 x 900)
    const cx = r.x + r.w * 1330 / 1600, cy = r.y + r.h * 250 / 900, rx = r.w * 168 / 1600, ry = r.h * 168 / 900;
    await page.keyboard.type(' and ');
    // (resting on the picture first: its edges are read once, off the pointer's path)
    await page.mouse.move(cx, cy); await page.waitForTimeout(1500);
    await page.mouse.move(cx, cy - ry); await page.mouse.down();
    for (let i = 1; i <= 40; i++) { const a = -Math.PI / 2 + 2 * Math.PI * i / 40; await page.mouse.move(cx + rx * Math.cos(a), cy + ry * Math.sin(a)); }
    await page.waitForTimeout(600); await page.mouse.up(); await until(async () => !(await mode(m => m.waiting)));
    const got = await now();
    assert.equal(got.source, 'pixels', `the disc, found in the picture: ${got.label}`);
    await page.keyboard.press('Alt+ArrowUp'); assert.equal((await now()).whole, true, 'out: the item');
    await page.keyboard.press('Alt+ArrowUp'); assert.match(await status(), /already the largest/);
    await page.keyboard.press('Alt+ArrowDown'); assert.equal((await now()).source, 'pixels', 'in: the region again');
    await page.keyboard.press('Alt+ArrowDown');
    const drawn = await now(); assert.equal(drawn.snapped, false, `in from the region: what was drawn (${drawn.label})`); assert.match(drawn.label, /^part of /);
    await page.keyboard.press('Alt+ArrowDown'); assert.match(await status(), /already the smallest/);
  });
  await check('a thing on the board (a sticky, clicked): ⌥↓ says it is the whole of it, ⌥↑ the largest; never "no other level"', async () => {
    await page.keyboard.press('Alt+KeyP'); await page.keyboard.type(' and ');
    const s = await page.locator('#world .workspace-decoration[data-decoration="stk"]').boundingBox();
    await page.mouse.click(s.x + s.width / 2, s.y + s.height - 8); await page.waitForTimeout(150);
    await page.keyboard.press('Alt+ArrowDown'); assert.match(await status(), /whole of "Sticky · A sticky": point inside it/);
    await page.keyboard.press('Alt+ArrowUp'); assert.match(await status(), /already the largest/);
  });
  await check('a container holding two things, taken with a marquee: ⌥↓ steps in to its contents as a run, ⌥↑ back to the container; no page error', async () => {
    await page.keyboard.press('Alt+KeyM'); await page.keyboard.type(' and ');
    const before = await mode(m => m.marks.size);
    // the frame sits to the right of the opening view: pan to it with the wheel (which pans while pointing), and back after
    await page.mouse.move(500, 300); await page.mouse.wheel(420, 0); await page.waitForTimeout(250);
    const f = await page.locator('#world .workspace-decoration[data-decoration="frm"]').boundingBox();
    const bar = await page.locator('.pointing-bar').boundingBox();
    assert.ok(f.x > 8 && f.y > 60 && f.x + f.width < 992 && f.y + f.height + 8 < bar.y, `the frame is in view, clear of the composer: ${JSON.stringify(f)}`);
    await page.mouse.move(f.x - 6, f.y - 6); await page.mouse.down(); await page.mouse.move(f.x + f.width + 6, f.y + f.height + 6, {steps: 8}); await page.mouse.up(); await page.waitForTimeout(300);
    assert.equal(await mode(m => m.marks.size), before + 1, 'the marquee made one reference');
    const label = () => mode(m => [...m.marks.values()].sort((p, q) => p.n - q.n).at(-1).label);
    const whole = await label(); assert.match(whole, /Frame/, `the frame was taken: ${whole}`);
    await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(150);
    assert.match(await label(), /2 items/, `stepped in to the contents: ${await label()} (${await status()})`);
    await page.keyboard.press('Alt+ArrowUp'); await page.waitForTimeout(150);
    assert.equal(await label(), whole, 'stepped back out to the frame');
    assert.deepEqual(errors, [], 'no page error from stepping');
    await page.mouse.move(500, 300); await page.mouse.wheel(-420, 0); await page.waitForTimeout(250);
  });
  await check('a spot on the board: the status line says why it has no other level', async () => {
    await page.keyboard.type(' and ');
    const vp = await page.locator('#viewport').boundingBox();
    await page.mouse.click(vp.x + vp.width - 15, vp.y + vp.height - 200); await page.waitForTimeout(150);
    assert.equal((await lastMark()).targets.length, 0);
    await page.keyboard.press('Alt+ArrowUp'); assert.match(await status(), /a spot on the board, not a thing on it: it has no other level/);
  });
  await check('⌥R on one selected card: ⌥↓ says it is the whole card, ⌥↑ the largest; on two cards: why it has one level', async () => {
    await mode(m => { const ids = m.board.snapshot.placements.filter(p => !p.removedAt).map(p => p.id); m.board.selection = new Set([ids[1]]); });
    await page.keyboard.type(' and '); await page.keyboard.press('Alt+KeyR'); await page.waitForTimeout(150);
    assert.equal((await lastMark()).tool, 'keyboard');
    await page.keyboard.press('Alt+ArrowDown'); assert.match(await status(), /whole of "Sample document": point inside it/);
    await page.keyboard.press('Alt+ArrowUp'); assert.match(await status(), /already the largest/);
    await mode(m => { const ids = m.board.snapshot.placements.filter(p => !p.removedAt).map(p => p.id); m.board.selection = new Set(ids.slice(0, 2)); });
    await page.keyboard.type(' and '); await page.keyboard.press('Alt+KeyR'); await page.waitForTimeout(150);
    await page.keyboard.press('Alt+ArrowUp'); assert.match(await status(), /points at 2 things together: it has no other level/);
    await mode(m => { m.board.selection = new Set(); });
  });
  await check('a reference from the @ list: ⌥↓ says it is the whole item', async () => {
    await page.keyboard.type(' and @Wide');
    await until(() => page.locator('.cref-picker [role="option"], [role="listbox"] [role="option"]').first().isVisible());
    await page.keyboard.press('Enter'); await page.waitForTimeout(200);
    assert.equal((await lastMark()).tool, 'keyboard');
    await page.keyboard.press('Alt+ArrowDown'); assert.match(await status(), /whole of "Wide picture": point inside it/);
  });
  await check('inside the opened document: a click on a paragraph has the same ladder, and the item as shown says why it has one level', async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await until(async () => !(await page.evaluate(() => document.body.classList.contains('pointing-on'))));
    const key = await page.evaluate(() => [...document.querySelectorAll('#world .workspace-card[data-placement]')].find(c => c.textContent.includes('Sample document'))?.dataset.key);
    await page.evaluate(k => { location.hash = k; }, key);
    await page.waitForSelector('#reader-dialog[open]'); await until(() => mode(m => !!m.board.hooks.reader())); await page.waitForTimeout(900);
    await page.keyboard.press('p'); await until(() => page.evaluate(() => document.body.classList.contains('pointing-on'))); await page.waitForTimeout(300);
    await page.keyboard.type('here');
    await ladderFromClick(null, 'long enough to wrap');
    await page.keyboard.type(' and '); await page.keyboard.press('Alt+KeyR'); await page.waitForTimeout(150);
    await page.keyboard.press('Alt+ArrowDown'); assert.match(await status(), /this item as shown: point inside it/);
  });
  await check('a draft brought back after a reload: its references still step', async () => {
    await page.keyboard.press('Escape'); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await load(); await enter(); await mode(m => m.clear());
    await page.keyboard.press('Alt+KeyP'); await page.keyboard.type('this ');
    const p = await until(() => wordAt('Sample page', 'second and a third')); await page.mouse.click(p.x, p.y); await page.waitForTimeout(600);
    await load(); await enter();
    // the first reference: a click on the page's paragraph, left on its card
    const first = page.locator('.pointing-field .pointing-chip').first(); await until(() => first.isVisible()); await first.click();
    const before = await mode(m => [...m.marks.values()][0].label);
    await page.keyboard.press('Alt+ArrowDown'); await page.waitForTimeout(100);
    const after = await mode(m => [...m.marks.values()][0].label);
    assert.notEqual(after, before, `it stepped: ${before} -> ${after} (${await status()})`);
  });
  await check('no page errors', async () => assert.deepEqual(errors, []));
} finally {
  await browser?.close(); if (server) await closeAppServer(server);
}
for (const r of results) console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.error ? `  -- ${r.error}` : ''}`);
console.log(JSON.stringify({passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length, evidence}));
process.exitCode = results.every(r => r.pass) ? 0 : 1;
