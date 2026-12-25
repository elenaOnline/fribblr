// What the third pass of the 25 found: cards above the board's zero line, cards that stand close, blank cells for worked-out
// columns, and fitting a card to its content without the card's menu.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {callTool} from '../lib/tools.mjs';
import {applyOperation, getBoardSnapshot} from '../lib/workspace.mjs';
import {cardSize, startingData, widgetSize} from '../public/widget-data.js';
import {compile, mistakes, parseRow} from '../public/widget-language.js';

const read = text => { const spec = compile(text); assert.equal(mistakes(spec.errors), ''); return {spec, data: startingData(spec)}; };
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'widgets-four-')); t.after(() => rm(root, {recursive: true, force: true}));
  const file = path.join(root, 'config.json'); await main(['init', '--config', file, '--boards', path.join(root, 'boards'), '--label', 'Widgets']);
  const config = await loadConfig(file); await applyOperation(config, {type: 'createBoard', id: 'home', title: 'Home'});
  const call = (name, input) => callTool(config, `widget.${name}`, input), placement = async itemId => (await getBoardSnapshot(config, 'home')).placements.find(p => p.itemId === itemId);
  return {config, file, call, placement, op: (type, input) => applyOperation(config, {type, ...input}), make: async (widget, more = {}) => (await call('make', {boardId: 'home', widget, ...more})).itemId,
    size: async id => { const {width, height} = await placement(id); return {width, height}; }};
}
const rows = n => `# Long\nl(name, amount number, day date)\n${Array.from({length: n}, (_, i) => `- Row ${i} | ${i} | today`).join('\n')}\n---\ntable l`;
const own = (x, y, width, height) => ({id: 'card', x, y, width, height, fittedWidth: width, fitted: height});

// ---- Room ----

test('a card has the same room wherever on the board it stands', () => {
  const {spec, data} = read(rows(9)), wants = widgetSize(spec, data), below = {id: 'o', width: 200, height: 100};
  for (const [x, y] of [[0, 0], [0, -3000], [-3000, 0], [-3000, -3000], [2000, 2000]]) {
    const size = (dx, dy, card = own(x, y, wants.width, 120)) => { const {width, height} = cardSize([card, {...below, x: x + dx, y: y + dy}], card, spec, data); return [width, height]; };
    assert.deepEqual(size(0, 3000), [wants.width, wants.height], 'Far below: all of it'); assert.deepEqual(size(0, 200), [wants.width, 172], 'It stops 28 short');
    assert.deepEqual(size(0, wants.height + 10), [wants.width, wants.height], 'Closer where that shows all of it'); assert.deepEqual(size(0, 125), [wants.width, 120], 'Close under a short card: it stays');
    assert.equal(size(wants.width - 100, 0, own(x, y, wants.width - 200, wants.height))[0], wants.width - 128, 'The same sideways');
  }
});

test('a growing card never comes over another, on boards made at random', () => {
  let seed = 7; const random = (a, b) => { seed = seed * 48271 % 2147483647; return a + seed % (b - a); };
  const over = (a, b) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y, some = [2, 6, 14].map(n => read(rows(n))); let grew = 0;
  for (let i = 0; i < 3000; i++) {
    const {spec, data} = some[i % 3], card = own(random(-900, 900), random(-900, 900), random(120, 420), random(80, 400)), all = [card, ...Array.from({length: 6}, (_, n) => ({id: `o${n}`, x: random(-1200, 1200), y: random(-1200, 1200), width: random(40, 400), height: random(40, 400)}))];
    const after = {...card, ...cardSize(all, card, spec, data, {edited: i % 2 === 0})}; grew += after.height > card.height || after.width > card.width;
    for (const o of all.slice(1)) assert.ok(over(card, o) || !over(after, o), JSON.stringify({card, after, o}));
    const far = all.map(o => ({...o, x: o.x - 5000, y: o.y - 5000})), {width, height} = cardSize(far, far[0], spec, data, {edited: i % 2 === 0}); assert.deepEqual([width, height], [after.width, after.height], 'And the same further up and left');
  }
  assert.ok(grew > 500);
});

test('rows added above the zero line, over a card close below: it grows to that card and no further', async t => {
  const f = await fixture(t), id = await f.make(rows(2), {x: -700, y: -800}), was = await f.size(id); await f.make('# Under\n---\nnote "x"', {x: -700, y: -800 + was.height + 60});
  await f.call('data', {itemId: id, add: {l: Array.from({length: 12}, (_, i) => `More ${i} | 1`)}}); assert.deepEqual(await f.size(id), {width: was.width, height: was.height + 32});
});

// ---- Blank cells for worked-out columns ----

const BLOCKS = '# Day\nblocks(start time, end time = start + minutes, activity, minutes number, done check)\n';
test('a blank cell in a worked-out column\'s place is read as that, also in a row with no cell too many', () => {
  const seeds = text => read(BLOCKS + text).spec.seeds.blocks, write = {start: '09:00', activity: 'Write', minutes: 90};
  assert.deepEqual(seeds('- 9:00 | | Write | 90'), [write]); assert.deepEqual(seeds('- 9:00 | Write | 90'), [write]); assert.deepEqual(seeds('- [x] 9:00 | | Write | 90'), [{done: true, ...write}]);
  assert.deepEqual(seeds('- 9:00 | | 90\n- 9:00 | Write | 90'), [{start: '09:00', minutes: 90}, write], 'Another row settles it: a blank activity');
  const {def} = {def: read(BLOCKS).spec.data[0]}; assert.deepEqual(parseRow(def, '9:00 | | Write | 90'), write, 'One row added on its own too');
});
test('a row that does not read says which cell was taken for which column; one that reads both ways is said', async t => {
  assert.match(mistakes(compile(`${BLOCKS}- 9:00 | | Write | soon`).errors), /minutes: "Write" is not a number\..* end is worked out and takes no cell, so the row was read as start: 9:00 \| activity: blank \| minutes: Write \| done: soon\./);
  assert.doesNotMatch(mistakes(compile('l(a, n number)\n- x | y').errors), /worked out/);
  const f = await fixture(t), {notes} = await f.call('check', {widget: `${BLOCKS}- 9:00 | | 90\n---\ntable blocks`}); assert.match(notes.join(), /blocks: a blank cell stands where end would be, .* read as activity\. If that is wrong, leave the cell out\./);
  assert.doesNotMatch(String((await f.call('check', {widget: `${BLOCKS}- 9:00 | | 90\n- 9:00 | Write | 90\n---\ntable blocks`})).notes), /blank cell/);
});

// ---- Fit card to content ----

test('an agent fits a card to its content as the card\'s menu does', async t => {
  const f = await fixture(t), id = await f.make(rows(9), {x: 0, y: -900}), whole = await f.size(id), p = await f.placement(id), cli = path.join(import.meta.dirname, '../cli.mjs');
  const set = patch => f.op('updatePlacement', {boardId: 'home', placementId: p.id, patch}), stamp = async () => (await getBoardSnapshot(f.config, 'home')).items[id].updatedAt;
  await set({width: 300, height: 140}); await f.call('data', {itemId: id, set: {'l.r1.name': 'Row 0'}}); assert.deepEqual(await f.size(id), {width: 300, height: 140});
  const at = await stamp(), out = await f.call('edit', {itemId: id, fit: true}); assert.equal(out.size, `${whole.width} × ${whole.height}`); assert.equal(out.shows, undefined); assert.deepEqual(await f.size(id), whole); assert.equal(await stamp(), at, 'What it says did not change');
  await f.call('data', {itemId: id, add: {l: ['One more | 1']}}); assert.ok((await f.size(id)).height > whole.height, 'It follows its content again'); await f.call('data', {itemId: id, remove: ['l.r10']});
  await set({width: 300, height: 140}); const ran = spawnSync(process.execPath, [cli, 'widget', 'edit', id, '--fit', '--config', f.file], {encoding: 'utf8', input: ''}); assert.equal(ran.status, 0, ran.stderr); assert.match(ran.stdout, new RegExp(`^size: ${whole.width} × ${whole.height}`)); assert.deepEqual(await f.size(id), whole);
  // The menu's call, beside something in the way: it takes the room there is.
  await f.make('# Under\n---\nnote "x"', {x: 0, y: -700}); await set({width: 300, height: 140}); await f.op('updatePlacement', {boardId: 'home', placementId: p.id, patch: {}, fit: true}); assert.deepEqual(await f.size(id), {width: whole.width, height: 172});
  await set({height: 100}); assert.match((await f.call('edit', {itemId: id, replace: [['# Long', '# Longer']]})).notes.join(), /That height was set, so it stays; fit: true/); assert.match((await f.call('edit', {itemId: id, fit: true})).notes.join(), /Move what is below it/);
  await assert.rejects(f.op('updatePlacement', {boardId: 'home', placementId: 'nothing', patch: {}, fit: true}));
});
