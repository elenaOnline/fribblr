// What the second pass of the 25 found: the size a card follows, the clock, and what an agent reads back.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {main} from '../cli.mjs';
import {loadConfig} from '../lib/config.mjs';
import {callTool} from '../lib/tools.mjs';
import {applyOperation, getBoardSnapshot} from '../lib/workspace.mjs';
import {acrossOf, clockOf, fitOf, momentRoom, outline, startingData, widgetSize} from '../public/widget-data.js';
import {compile, mistakes, scopeOf} from '../public/widget-language.js';

const read = (text, uses) => { const spec = compile(text, {uses}); assert.equal(mistakes(spec.errors), ''); return {spec, data: startingData(spec)}; };
const wrong = text => compile(text).errors.map(e => e.message).join('\n');
async function fixture(t) {
  const root = await mkdtemp(path.join(tmpdir(), 'widgets-three-')); t.after(() => rm(root, {recursive: true, force: true}));
  const file = path.join(root, 'config.json'); await main(['init', '--config', file, '--boards', path.join(root, 'boards'), '--label', 'Widgets']);
  const config = await loadConfig(file); await applyOperation(config, {type: 'createBoard', id: 'home', title: 'Home'});
  const call = (name, input) => callTool(config, `widget.${name}`, input), placement = async itemId => (await getBoardSnapshot(config, 'home')).placements.find(p => p.itemId === itemId);
  return {config, file, call, placement, op: (type, input) => applyOperation(config, {type, ...input}), make: async (widget, more = {}) => (await call('make', {boardId: 'home', widget, ...more})).itemId,
    size: async id => { const {width, height} = await placement(id); return {width, height}; }};
}
const TASKS = '# Tasks\ntasks(name, due date, amount number $, done check)\n---\ntable tasks\n  button "Tomorrow" when not done set due = today + 1\n  button "Next week" when amount > 100 set due = today + 7';

// ---- The size of a card ----

test('an empty list keeps a place for its row buttons, and the card widens as rows bring more', async t => {
  const f = await fixture(t), id = await f.make(TASKS), empty = await f.size(id);
  await f.call('data', {itemId: id, add: {tasks: ['Rent | today | 5']}}); const one = await f.size(id);
  assert.equal(one.width, empty.width); assert.ok(one.height > empty.height);
  await f.call('data', {itemId: id, add: {tasks: ['Deposit | today | 500']}}); const two = await f.size(id); assert.ok(two.width > one.width, `${one.width} → ${two.width}`);
  await f.call('data', {itemId: id, remove: ['tasks.r2']}); assert.equal((await f.size(id)).width, two.width, 'It does not narrow as rows go');
});

test('an edited description takes the width it wants, both ways, where there is room', async t => {
  const f = await fixture(t), id = await f.make(TASKS), was = await f.size(id), more = [['done check)', 'done check, who text, place text)']], less = [[', who text, place text)', ')']];
  assert.equal((await f.call('edit', {itemId: id, replace: more})).notes, undefined); assert.ok((await f.size(id)).width > was.width + 100);
  await f.call('edit', {itemId: id, replace: less}); assert.deepEqual(await f.size(id), was);
  // Up to what stands beside it, and never over it.
  const at = await f.placement(id); await f.make('# Beside\n---\nnote "x"', {x: at.x + at.width + 60, y: at.y});
  assert.match(String((await f.call('edit', {itemId: id, replace: more})).notes), /Something stands to its right/); assert.equal((await f.size(id)).width, was.width + 32);
});

test('a width set by hand stays, and one brought back to what the widget wants follows it again', async t => {
  const f = await fixture(t), id = await f.make(TASKS), was = await f.placement(id), resize = patch => f.op('updatePlacement', {boardId: 'home', placementId: was.id, patch});
  await resize({width: 400}); assert.match(String((await f.call('edit', {itemId: id, replace: [['# Tasks', '# To do']]})).notes), /400 wide is narrower than it wants \(\d+\)\. That width was set, so it stays/);
  await f.call('data', {itemId: id, add: {tasks: ['Deposit | today | 500']}}); assert.equal((await f.size(id)).width, 400);
  const {spec, data} = read(`${TASKS.replace('---', '- Deposit | today | 500\n---')}`), wants = widgetSize(spec, data);
  await resize({width: wants.width}); assert.deepEqual(await f.size(id), wants);
  await f.call('edit', {itemId: id, replace: [['done check)', 'done check, who text)']]}); assert.ok((await f.size(id)).width > wants.width);
  const given = await f.make(TASKS, {width: 420, x: 0, y: 3000}); await f.call('data', {itemId: given, add: {tasks: ['Deposit | today | 500']}}); assert.equal((await f.size(given)).width, 420);
});

test('undoing a resize gives back the width, the height for it, and what rows have done since', async t => {
  const f = await fixture(t), text = `# Words\nl(n)\n---\nnote "${'A line of words that wraps when the card is narrow. '.repeat(6)}"\nlist l`, id = await f.make(text), was = await f.placement(id);
  const moved = await f.op('updatePlacement', {boardId: 'home', placementId: was.id, patch: {width: 260}}); assert.ok((await f.size(id)).height > was.height);
  await f.call('data', {itemId: id, add: {l: ['one', 'two']}}); assert.ok(moved.history);
  await f.op('restoreMovement', {history: moved.history}); const {spec, data} = read(text.replace('---', '- one\n- two\n---')); assert.deepEqual(await f.size(id), widgetSize(spec, data, was.width));
});

test('a row that is too narrow goes on on the next line; a table, a list and a board scroll in their place', () => {
  const five = read(`n number $ = 123456.78\n---\nrow\n${['a', 'b', 'c', 'd', 'e'].map(w => `  stat n "Total ${w}"`).join('\n')}`), wide = widgetSize(five.spec, five.data);
  const lines = (w, {spec, data}) => { const scope = scopeOf(spec, data); return acrossOf(spec.view[0], spec, scope, w - 28); };
  assert.equal(lines(wide.width, five).length, 1); assert.equal(lines(360, five).length, 2); assert.deepEqual(fitOf(five.spec, five.data, 360).cut, []); assert.ok(widgetSize(five.spec, five.data, 360).height > wide.height);
  for (const line of lines(360, five)) assert.ok(line.reduce((n, p) => n + p.width, 14 * (line.length - 1)) <= 332.01);
  const board = read('l(n, day Mon|Tue|Wed|Thu|Fri, sum number $, due date)\n---\nboard l by day\ntable l\nlist l');
  assert.deepEqual(fitOf(board.spec, board.data, 400).scrolls, ['board l', 'table l', 'list l']); assert.deepEqual(fitOf(board.spec, board.data, widgetSize(board.spec, board.data).width).scrolls, []);
});

// ---- The clock, dates and names ----

test('what reads the clock is known from the description', () => {
  const clock = (text, uses) => clockOf(read(text, uses).spec);
  assert.equal(clock('l(n, start datetime)\n---\ntable l good when start <= now'), 'minute');
  assert.equal(clock('l(n, due date)\n---\ntable l bad when due < today'), 'day'); assert.equal(clock('l(n, due date, left = days(due))\n---\ntable l'), 'day');
  assert.equal(clock('l(n, due date)\n---\ntimeline l'), 'day'); assert.equal(clock('l(n, due date)\n---\ncalendar l'), 'day');
  assert.equal(clock('l(n, due date = today)\n---\ntable l\nbutton "Late" set l.due = today where n = blank'), null, 'A button reads it when it is pressed');
  assert.equal(clock('---\nuse due', {due: 'l(n, due date)\n---\nlist l where due <= today'}), 'day');
});

test('a day is only a day: a date worked out from a date with a time drops the time', () => {
  const {spec, data} = read('log(start datetime, day date = start, at time = start)\n- 2026-12-24 10:00\n- 2026-12-24 16:30\n- 2026-12-25 09:00\n---\ntable log\nchart count(log) by day');
  const said = outline(spec, data); assert.match(said, /24 Dec 10:00 \| 24 Dec \| 10:00/); assert.match(said, /a line: 24 Dec 2, 25 Dec 1/);
});

test('a bare number on a timeline has its column\'s name and the room for it', () => {
  const {spec, data} = read('l(what, due date, slipped number, cost number $)\n- Launch | today | 9 | 40\n---\ntimeline l'), {cells} = momentRoom(spec.view[0], scopeOf(spec, data));
  const by = Object.fromEntries(cells.map(c => [c.column.name, c])); assert.equal(by.slipped.named || by.cost.named, true); assert.ok(by.slipped.width > 60);
});

// ---- What an agent reads back ----

test('a formula where a value goes says to use braces, or that only a button works one out', () => {
  assert.match(wrong('l(day date)\n---\ntable l\nbutton "Add" add l week(today)'), /in braces: \{week\(today\)\}/);
  assert.match(wrong('l(day date)\n- week(today)-14\n---\ntable l'), /today or today\+3\. A row holds values as they are/);
});

test('kept after a list keeps all of its rows, and is no name for a column', async t => {
  assert.match(wrong('days(name, kept)\n---\nlist days'), /days\(…\) kept for a whole list/);
  const f = await fixture(t), id = await f.make('# Week\ndays(name, hours number, twice = hours * 2) kept\ndone(what)\n---\ntable days\nlist done');
  await f.call('data', {itemId: id, add: {days: ['Mon | 3', 'Tue | 4'], done: ['Bins']}});
  assert.match((await f.call('save', {itemId: id, name: 'week'})).note, /Kept with the form: days\. Left out: 1 row\./);
  assert.match((await f.call('library', {name: 'week'})).text, /kept\n- Mon \| 3\n- Tue \| 4\ndone\(what\)\n---/);
});

test('saving says which starting values every copy will have', async t => {
  const f = await fixture(t), id = await f.make('# Project\nproject text = Office move\nowner text\n- Ana\nlimit number kept = 3\nshow all|open\n---\nfield project');
  const {note} = await f.call('save', {itemId: id, name: 'project'});
  assert.match(note, /^Every copy starts with project = Office move, as its line says\./); assert.doesNotMatch(note, /limit = 3|show = /); assert.match(note, /Left out: 1 filled-in value/);
});

test('widget edit --refresh does not wait for a description that never comes', async t => {
  const f = await fixture(t), id = await f.make(TASKS), cli = path.join(import.meta.dirname, '../cli.mjs');
  // Standard input open with nothing on it, as an agent's shell leaves it.
  const child = spawn(process.execPath, [cli, 'widget', 'edit', id, '--refresh', '--config', f.file], {stdio: ['pipe', 'pipe', 'pipe']}); let out = '', bad = '';
  child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { bad += d; });
  assert.equal(await new Promise(resolve => child.on('exit', resolve)), 0, bad); assert.match(out, /table tasks/);
});
