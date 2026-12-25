// What a first try gets right, what a press does, times, and what a saved widget keeps.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {applyOperation, getBoardSnapshot, getItemSnapshot} from '../lib/workspace.mjs';
import {callTool} from '../lib/tools.mjs';
import {main} from '../lib/cli.mjs';
import {compile, mistakes} from '../public/widget-language.js';
import {applyChanges, fitOf, outline, pressChanges, startingData, ticking, widgetSize} from '../public/widget-data.js';

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'fribblr-widgets-two-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'config.json');
  await main(['init', '--config', file, '--boards', path.join(dir, 'boards'), '--label', 'Widgets']);
  const config = JSON.parse(await readFile(file, 'utf8'));
  config.boardsRoot = path.resolve(dir, config.boardsRoot);
  await applyOperation(config, {type: 'createBoard', id: 'home', title: 'Home'});
  const call = (name, input = {}) => callTool(config, `widget.${name}`, input);
  const make = async (widget, more = {}) => (await call('make', {boardId: 'home', widget, ...more})).itemId;
  const data = async id => (await getItemSnapshot(config, id)).content.data;
  const placement = async id => (await getBoardSnapshot(config, 'home')).placements.find(p => p.itemId === id);
  return {config, call, make, data, placement};
}
const read = text => { const spec = compile(text); assert.deepEqual(spec.errors, [], text); return {spec, data: startingData(spec)}; };
const press = ({spec, data}, label, row) => applyChanges(spec, data, pressChanges(spec, data, label, row).changes).data;
const day = days => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

test('a label and a starting value are read in either order', () => {
  const both = (a, b) => { const x = read(a), y = read(b); assert.deepEqual(x.data, y.data, a); assert.equal(outline(x.spec, x.data), outline(y.spec, y.data), a); };
  both('wait number "Days to wait" = 7\n---\nfield wait', 'wait number = 7 "Days to wait"\n---\nfield wait');
  both('a "Option A" = Riverside\n---\nfield a', 'a text = Riverside "Option A"\n---\nfield a');
  both('state "How it goes" todo|doing = doing\n---\nfield state', 'state todo|doing = doing "How it goes"\n---\nfield state');
  both('l(n "How many" number = 2)\n-\n---\ntable l', 'l(n number = 2 "How many")\n-\n---\ntable l');
  both('l(n)\n---\nstat "Open" count(l)', 'l(n)\n---\nstat count(l) "Open"');
  both('l(n)\n---\ntable "This week" l sort n', 'l(n)\n---\ntable l sort n "This week"');
});

test('reasonable guesses are taken as meant', () => {
  const {data} = read('limit = 3\nprice = $1,200\nlead = Priya\nx = "two words"\n---\nfield limit\nfield price\nfield lead\nfield x');
  assert.deepEqual([data.limit, data.price, data.lead, data.x], [3, 1200, 'Priya', 'two words']);
  const {spec, data: d} = read('costs(item, kind A|B, amount number $, twice = amount * 2)\n- x | A | 5 | \n---\nstat sum(costs.amount) "Sum"\nstat sum(costs, amount where kind = A) "A"\ntable costs columns item, amount filter kind = A sort by amount desc\nbutton "Clear" -> remove costs');
  assert.match(outline(spec, d), /"Sum": \$5\n.*"A": \$5/);
});

test('one mistake is reported once, at its cause', () => {
  const {errors} = compile('limit nmber = 3\ntasks(name, due dat, done check)\n- a | today\n---\nstat limit\ntable tasks sort due bad when due < today\ntext "{limit} left"\nfield limt');
  const said = mistakes(errors);
  assert.match(said, /nmber/); assert.match(said, /No type dat/); assert.match(said, /limt/); assert.doesNotMatch(said, /Nothing is named limit\b/);
  assert.equal(errors.length, 3, said);
});

test('what the outline says is on the card, and a stat names itself', () => {
  const {spec, data} = read('open_items number = 4\nl(a)\n- x\n---\nstat open_items\ntable l "This week"');
  const said = outline(spec, data);
  assert.match(said, /stat "Open items": 4/); assert.match(said, /table l "This week"/);
  assert.ok(widgetSize(spec, data).height > widgetSize(read('open_items number = 4\nl(a)\n- x\n---\nstat open_items\ntable l').spec, data).height, 'the label has its own room');
});

// ---- Presses ----

const TOPICS = `topics(topic, level 1..5 = 1, last date = today, next date = last + level)
- X | 2 | 2026-12-20
- Y | 1 | 2026-12-01
log(day date, topic, level number)
current
due = first(topics sort next, topic)
---
table topics
  button "Remembered" set level = min(level + 1, 5); set last = today; add log today | {topic} | {level}
  button "Drop" when level > 1 remove
button "Both" set topics.level = 5 where topic = due; set topics.last = today where topic = due
button "Both, other order" set topics.last = today where topic = due; set topics.level = 5 where topic = due
button "Carried" set current = due; set topics.level = 4 where topic = current
button "Reset" add log today | {current} | 0; set current = blank
button "Reset first" set current = blank; add log today | {current} | 0`;

test('every action reads the data as it was before the press, in any order', () => {
  const w = read(TOPICS), rows = d => d.topics.map(r => [r.level, r.last]);
  const both = press(w, 'Both');
  assert.deepEqual(rows(both), [[2, '2026-12-20'], [5, day(0)]], 'one topic changes, not two');
  assert.deepEqual(rows(press(w, 'Both, other order')), rows(both));
  assert.deepEqual(rows(press(w, 'Carried')), [[2, '2026-12-20'], [4, '2026-12-01']], 'a value worked out first is carried on');
  const filled = {spec: w.spec, data: {...w.data, current: 'Z'}};
  for (const label of ['Reset', 'Reset first']) { const after = press(filled, label); assert.equal(after.log[0].topic, 'Z', label); assert.ok(!after.current, label); }
});

test('a button on a row acts on that row, and only where it is shown', async t => {
  const w = read(TOPICS), after = press(w, 'Remembered', 'topics.r2');
  assert.deepEqual(after.topics.map(r => [r.level, r.last]), [[2, '2026-12-20'], [2, day(0)]]);
  assert.deepEqual([after.log[0].topic, after.log[0].level], ['Y', 1], 'the log has the level it had');
  assert.throws(() => pressChanges(w.spec, w.data, 'Drop', 'topics.r2'), /not shown on that row/);
  assert.throws(() => pressChanges(w.spec, w.data, 'Drop'), /row/);
  const f = await fixture(t), id = await f.make(`# Topics\n${TOPICS}`);
  const {changes} = await f.call('data', {itemId: id, press: 'Remembered', row: 'topics.r2'});
  assert.match(String(changes), /topics\.r2\.level \(Y\): 1 → 2/); assert.match(String(changes), /added log\.r1/);
  await f.call('data', {itemId: id, press: 'Drop', row: 'topics.r1'});
  assert.deepEqual((await f.data(id)).topics.map(r => r.topic), ['Y']);
});

test('a press says when an action found no row', async t => {
  const f = await fixture(t), id = await f.make('# A\na(n, ok check)\n- x\n---\ntable a\nbutton "Clear" remove a where ok');
  assert.match(String((await f.call('data', {itemId: id, press: 'Clear'})).changes), /no row/i);
});

// ---- Times ----

test('times add and subtract, and overlap can be asked for', () => {
  const {spec, data} = read(`blocks(start time, length number min, end time = start + length, clash check = count(blocks where start < this.end and end > this.start) > 1)
- 9:00 | 90
- 10:00 | 30
- 13:00 | 60
gap number h = 17:00 - 9:30
next date = 2026-01-31 + 1
---
table blocks bad when clash
stat gap
stat next`);
  const said = outline(spec, data);
  assert.match(said, /9:00 .*10:30.*\[bad\]/); assert.match(said, /10:00 .*10:30.*\[bad\]/); assert.doesNotMatch(said.split('\n').find(l => l.includes('13:00')), /bad/);
  assert.match(said, /"Gap": 7\.5 h/); assert.match(said, /1 Feb/);
});

test('now is written by a button, and the card counts only once somebody started it', () => {
  const w = read('started datetime\nlog(start datetime, minutes number min)\n---\nstat now - started "So far" when started\nbutton "Start" when not started set started = now\nbutton "Stop" when started add log {started} | {now - started}; set started = blank');
  assert.equal(ticking(w.spec, w.data), false);
  const going = press(w, 'Start'); assert.match(going.started, /^\d{4}-\d\d-\d\dT?\s?\d\d:\d\d/); assert.equal(ticking(w.spec, going), true);
  const done = press({spec: w.spec, data: going}, 'Stop'); assert.equal(done.log.length, 1); assert.equal(done.log[0].start, going.started); assert.equal(ticking(w.spec, done), false);
});

test('several sort columns, each its own way; when hides a part', () => {
  const {spec, data} = read('l(n, a number, done check)\n- one | 1 | x\n- two | 2\n- three | 3\nshowit check\n---\ntable l sort done, -a\nnote "Only then" when showit');
  const said = outline(spec, data); assert.match(said, /three[^]*two[^]*  one/);
  assert.match(said, /hidden now: note/);
});

// ---- Size ----

test('a card the kit sizes fits its figures, and says so when it is made too narrow', async t => {
  const f = await fixture(t), text = '# Money\na number $ = 1691.05\nb number $ = 12508.95\nl(n)\n- one\n- two\n- three\n---\nrow\n  stat a\n  stat b\n  stat a + b "Both"\n  stat b - a "Between"\ntable l';
  const w = read(text), size = widgetSize(w.spec, w.data); assert.deepEqual(fitOf(w.spec, w.data, size.width).cut, []);
  const made = await f.call('make', {boardId: 'home', widget: text}); assert.equal(made.notes, undefined);
  assert.match(String((await f.call('make', {boardId: 'home', widget: text, width: 240})).notes), /Cut off at 240 wide: stat "A"/);
});

test('a new width refits the height, and undo gives both back', async t => {
  const f = await fixture(t), id = await f.make(`# Words\n---\nnote "${'A line of words that wraps when the card is narrow. '.repeat(6)}"`, {width: 640});
  const was = await f.placement(id), resize = patch => applyOperation(f.config, {type: 'updatePlacement', boardId: 'home', placementId: was.id, patch});
  await resize({width: 300}); const narrow = await f.placement(id); assert.ok(narrow.height > was.height, `${was.height} → ${narrow.height}`);
  await resize({width: 640}); assert.equal((await f.placement(id)).height, was.height);
  await resize({width: 300, height: 500}); assert.equal((await f.placement(id)).height, 500, 'a height given with it is kept');
});

// ---- The form and what people wrote ----

test('a saved widget keeps its form and leaves out what people wrote', async t => {
  const f = await fixture(t);
  const id = await f.make(`# Meals
meals(day date kept, dinner)
- today+1 | Soup
- today+2 | Rice
people(name)
- Ana
option_a text "Option A" = Name it
- Riverside flat
serves number kept = 2
---
field option_a
table meals
table people
field serves`);
  await f.call('data', {itemId: id, set: {serves: '4'}});
  const saved = await f.call('save', {itemId: id, name: 'meals'}); assert.match(String(saved.note), /Left out/);
  const {itemId} = await f.call('make', {boardId: 'home', from: 'meals'}), copy = await f.data(itemId);
  assert.deepEqual(copy.meals.map(r => [r.day, r.dinner ?? '']), [[day(1), ''], [day(2), '']]);
  assert.equal((copy.people || []).length, 0); assert.equal(copy.option_a, 'Name it'); assert.equal(copy.serves, 4);
  assert.match(String((await f.call('library', {name: 'meals'})).text), /today\+1/, 'a kept date stays that many days ahead');
  await f.call('save', {itemId: id, name: 'meals-full', rows: true});
  const full = await f.data((await f.call('make', {boardId: 'home', from: 'meals-full'})).itemId); assert.deepEqual(full.meals.map(r => r.dinner), ['Soup', 'Rice']); assert.equal(full.option_a, 'Riverside flat');
});

test('an edit says when a used widget has a newer version, and refresh brings it in with the data kept', async t => {
  const f = await fixture(t), list = await f.make('# Work\ntasks(task)\n---\ntable tasks');
  await f.call('save', {itemId: list, name: 'work'});
  const id = await f.make('# Page\nx\nw.tasks\n- One\n---\nuse work as w\nfield x'); assert.equal((await f.data(id))['w.tasks']?.length ?? (await f.data(id)).w?.tasks?.length, 1, 'rows for a used widget');
  await f.call('edit', {itemId: list, widget: '# Work\ntasks(task, done check)\n---\ntable tasks'}); await f.call('save', {itemId: list, name: 'work', replace: true});
  assert.match(String((await f.call('edit', {itemId: id, replace: [['field x', 'field x "X"']]})).notes), /another version of work/);
  const {shows} = await f.call('edit', {itemId: id, refresh: true}); assert.match(String(shows), /done/); assert.match(String(shows), /One/);
});

test('check reads a description, tries a button, and places nothing', async t => {
  const f = await fixture(t), out = await f.call('check', {widget: `# T\n${TOPICS}`, press: 'Remembered', row: 'topics.r2'});
  assert.match(String(out.shows), /table topics: 2 rows/); assert.match(String(out.changes), /1 → 2/);
  assert.equal((await getBoardSnapshot(f.config, 'home')).placements.length, 0);
  await assert.rejects(f.call('check', {widget: 'a(n)\n---\ntabel a'}), /Did you mean table/);
});
