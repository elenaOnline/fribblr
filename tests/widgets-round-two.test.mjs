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
import {applyChanges, fitOf, outline, pressChanges, clockOf, startingData, widgetSize} from '../public/widget-data.js';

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

test('now is written by a button, and the card reads the clock each minute', () => {
  const w = read('started datetime\nlog(start datetime, minutes number min)\n---\nstat now - started "So far" when started\nbutton "Start" when not started set started = now\nbutton "Stop" when started add log {started} | {now - started}; set started = blank');
  assert.equal(clockOf(w.spec), 'minute');
  const going = press(w, 'Start'); assert.match(going.started, /^\d{4}-\d\d-\d\dT?\s?\d\d:\d\d/);
  const done = press({spec: w.spec, data: going}, 'Stop'); assert.equal(done.log.length, 1); assert.equal(done.log[0].start, going.started);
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
  assert.match(String((await f.call('make', {boardId: 'home', widget: text, width: 240})).notes), /^240 wide is narrower than it wants \(\d+\)\.$/); assert.deepEqual(fitOf(w.spec, w.data, 240).cut, [], 'The figures go on on the next line');
  assert.match(String((await f.call('make', {boardId: 'home', widget: '# B\n---\nbutton "Send everybody a reminder" set x = 1\n'.replace('---', 'x number\n---'), width: 160})).notes), /Cut off at 160 wide: button "Send/);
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

// ---- What the first fresh agents wrote and expected ----

test('quotes inside braces, a quoted option in a row, and a day by its own name', () => {
  const {spec, data} = read(`n number = 2
bags(date = today, bag Suitcase|"Wash bag")
- today-1 | "Wash bag"
- | Suitcase
---
text "{if(n > 1, "It is a tie", "No")}"
table bags`);
  assert.match(outline(spec, data), /^text: It is a tie/); assert.deepEqual(data.bags.map(r => [r.date, r.bag]), [[day(-1), 'Wash bag'], [day(0), 'Suitcase']]);
  assert.match(spec.text, /text "\{if\(n > 1, "It is a tie", "No"\)\}"/, 'the description stays as it was written');
});

test('spans, weeks and months', () => {
  const {spec, data} = read(`renews date = 2026-01-31
next date = renews + 1 month
later date = renews + 2 weeks
start time = 9:00
end time = start + 30 minutes
long number h = 1.5
over check = long > 80 minutes
under check = long > 2 hours
start_of_week = week(2026-12-25)
first_day = month(2026-12-25)
named = weekday(2026-12-25)
friday check = weekday(2026-12-25) = Friday
step = choose(3, 1, 3, 7, 14)
bags = ceil(2.1)
l(d date)
- 2026-01-01
- 2026-02-01
---
timeline l by d`);
  const said = outline(spec, data); assert.ok(said);
  const values = compile(`${spec.text.split('---')[0]}---\n${'next later end over under start_of_week first_day named friday step bags'.split(' ').map(n => `stat ${n}`).join('\n')}`);
  assert.deepEqual(values.errors, []);
  const lines = outline(values, startingData(values)).split('\n').map(l => l.split(': ')[1]);
  assert.match(lines[0], /^28 Feb/); assert.match(lines[1], /^14 Feb/); assert.deepEqual([lines[2], lines[3], lines[4]], ['09:30', 'Yes', 'No']);
  assert.match(lines[5], /^21 Dec/); assert.match(lines[6], /^1 Dec/); assert.deepEqual(lines.slice(7), ['Fri', 'Yes', '7', '3']);
  assert.match(compile('minutes number\nx check = minutes > 2 hours\n---\nstat x').errors[0].message, /minutes has no unit/);
});

test('renaming a person renames them where their name is chosen, and one undo takes it all back', () => {
  const {spec, data} = read('projects(name)\n- Thesis\n- Garden\nlog(project projects.name, hours number)\n- Thesis | 3\n- Garden | 1\ncurrent projects.name = Thesis\n---\ntable log');
  const set = value => applyChanges(spec, data, [{set: 'projects.r1.name', value}]), done = set('Essay');
  assert.deepEqual([done.data.log.map(r => r.project), done.data.current], [['Essay', 'Garden'], 'Essay']);
  assert.deepEqual(applyChanges(spec, done.data, done.inverse).data, data);
  assert.deepEqual(set('Garden').data.log.map(r => r.project), ['Thesis', 'Garden'], 'two of one name are not made into one');
  assert.deepEqual(set('').data.log.map(r => r.project), ['Thesis', 'Garden']);
});

test('nobody presses a button that is not shown; blank clears; a timeline and a calendar go by a worked-out date', async t => {
  const f = await fixture(t), id = await f.make('# T\nstarted datetime\ndue date = 2026-01-05\nlog(on date, next date = on + 7)\n- 2026-01-01\n---\nrow when started\n  button "Stop" add log 2026-02-02; set started = blank\ntimeline log by next\ncalendar log by next');
  await assert.rejects(f.call('data', {itemId: id, press: 'Stop'}), /not shown now/);
  await f.call('data', {itemId: id, set: {started: 'now'}}); await f.call('data', {itemId: id, press: 'Stop'}); assert.equal((await f.data(id)).log.length, 2);
  await f.call('data', {itemId: id, set: {due: 'blank'}}); assert.equal((await f.data(id)).due, null);
  assert.match(String((await f.call('read', {itemId: id, what: 'outline'})).outline), /timeline log: 2 rows; next[^]*8 Jan[^]*calendar log by next: 2 dated/);
});

test('adding from another list adds a row for each of its rows', () => {
  const w = read('habits(name, times number, goal number = 3)\n- Read | 4\n- Run | 1\npast(week date, habit, times number, met check)\n---\ntable habits\nbutton "File" add past {week(today)} | {habits.name} | {habits.times} | {habits.times >= habits.goal}; set habits.times = 0\nbutton "File some" add past today | {habits.name} where habits.times > 2');
  const filed = press(w, 'File'); assert.deepEqual(filed.past.map(r => [r.id, r.habit, r.times, r.met]), [['r1', 'Read', 4, true], ['r2', 'Run', 1, false]]); assert.deepEqual(filed.habits.map(r => r.times), [0, 0]);
  assert.deepEqual(press(w, 'File some').past.map(r => r.habit), ['Read']);
});
