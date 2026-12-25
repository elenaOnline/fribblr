import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {applyOperation, getBoardSnapshot, getItemSnapshot} from '../lib/workspace.mjs';
import {callTool} from '../lib/tools.mjs';
import {searchWorkspace} from '../lib/discovery.mjs';
import {main} from '../lib/cli.mjs';
import {compile, toValue} from '../public/widget-language.js';
import {actionChanges, applyChanges, buttonsOf, cardLines, dataText, outline, pressChanges, startingData, widgetSize} from '../public/widget-data.js';

const guide = await readFile(new URL('../docs/WIDGETS.md', import.meta.url), 'utf8');
const blocks = language => [...guide.matchAll(new RegExp(`^\`\`\`${language}\\n([\\s\\S]*?)^\`\`\``, 'gm'))].map(match => match[1]);
// The guide's descriptions: the heredoc of its first command, and each text block.
const examples = [...blocks('sh').flatMap(block => [...block.matchAll(/<<'EOF'\n([\s\S]*?)\nEOF/g)].map(match => match[1])), ...blocks('text')];

const CHORES = 'chores(name, who Ana|Bo, due date, done check)\n- Dishes | Ana | today+1\n- Bins | Bo | today | x\n---\ntable chores';

async function fixture(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'fribblr-widgets-'));
  t.after(() => rm(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'config.json');
  await main(['init', '--config', file, '--boards', path.join(dir, 'boards'), '--label', 'Widgets']);
  const config = JSON.parse(await readFile(file, 'utf8'));
  config.boardsRoot = path.resolve(dir, config.boardsRoot);
  await applyOperation(config, {type: 'createBoard', id: 'home', title: 'Home'});
  const call = (name, input = {}) => callTool(config, `widget.${name}`, input);
  const make = async (widget, more = {}) => (await call('make', {boardId: 'home', widget, ...more})).itemId;
  const content = async id => (await getItemSnapshot(config, id)).content;
  const placement = async id => (await getBoardSnapshot(config, 'home')).placements.find(p => p.itemId === id);
  const update = async (itemId, fields) => (await applyOperation(config, {type: 'updateWidget', itemId, ...fields})).result;
  return {dir, file, config, call, make, content, placement, update};
}

// Every fenced description in the guide. The parts it names that are not built yet fail here until they are.
test('every example description in the guide compiles and can be put on a board', async t => {
  assert.equal(examples.length, 2);
  const f = await fixture(t);
  for (const text of examples) {
    const spec = compile(text);
    assert.deepEqual(spec.errors, [], spec.title);
    assert((await f.call('make', {boardId: 'home', widget: text})).shows);
  }
});

test('a mistake names its line and what would be right', async t => {
  const f = await fixture(t);
  const cases = [
    ['a(name, due dat)\n---\ntable a', /line 1 .*No type dat\. Did you mean date\?/],
    ['a(name)\n---\ntabel a', /line 3 \(tabel a\): No part tabel\. Did you mean table\?/],
    ['a(name, done check)\n---\ntable a show nam', /line 3 .*a has no column nam\. Did you mean name\? Use one of: name, done\./],
    ['a(name)\n---\ntable a by nam', /line 3 .*Did you mean name\?/],
    ['a(name, state todo|done)\n---\ntable a where state = gone', /line 3 .*Use one of: todo, done\./],
  ];
  for (const [widget, message] of cases) await assert.rejects(f.call('make', {boardId: 'home', widget}), {status: 400, message}, widget);
  const id = await f.make(CHORES);
  await assert.rejects(f.call('data', {itemId: id, set: {'chores.r1.who': 'Cy'}}), {status: 400, message: /"Cy" is not one of its options: Ana, Bo\./});
  await assert.rejects(f.call('data', {itemId: id, set: {'chores.r1.whom': 'Bo'}}), {message: /Its columns: name, who, due, done\./});
  await assert.rejects(f.call('data', {itemId: id, set: {'chores.r9.done': 'x'}}), {message: /Its rows: r1, r2\./});
});

test('each kind of change has an inverse that gives the data back exactly', () => {
  const spec = compile('n number = 2\na(name, done check)\n- one\n- two\n- three\n---\ntable a');
  const before = startingData(spec);
  const kinds = [{set: 'n', value: 7}, {set: 'a.r2.name', value: 'deux'}, {add: 'a', row: 'four'},
    {add: 'a', row: 'half', before: 'r2'}, {remove: 'a.r2'}, {move: 'a.r3', before: 'r1'}, {move: 'a.r1', before: null}, {set: 'a', value: ['only']}];
  for (const changes of [...kinds.map(change => [change]), kinds]) {
    const done = applyChanges(spec, before, changes);
    assert.notDeepEqual(done.data, before, JSON.stringify(changes));
    const {$ids, ...back} = applyChanges(spec, done.data, done.inverse, {lenient: true}).data;   // $ids: which ids a list has used; it only goes up
    assert.deepEqual(back, before, JSON.stringify(changes));
  }
});

test('the inverse of a stored change, description included, restores the widget', async t => {
  const f = await fixture(t), id = await f.make(CHORES), before = await f.content(id);
  const changed = await f.update(id, {changes: [{set: 'chores.r1.done', value: true}, {remove: 'chores.r2'}]});
  await f.update(id, changed.inverse);
  assert.deepEqual(await f.content(id), before);
  const edited = await f.update(id, {widget: 'chores(name, done check)\n---\nlist chores'});
  assert.equal((await f.content(id)).data.chores[0].who, undefined);
  await f.update(id, edited.inverse);
  assert.deepEqual(await f.content(id), before);
});

test('writers at the same time keep each other\'s cells and rows', async t => {
  const f = await fixture(t), id = await f.make(CHORES);
  await Promise.all([f.update(id, {changes: [{set: 'chores.r1.done', value: true}]}), f.update(id, {changes: [{set: 'chores.r1.who', value: 'Bo'}]})]);
  let [first] = (await f.content(id)).data.chores;
  assert.deepEqual([first.done, first.who], [true, 'Bo']);
  await Promise.all(['Post', 'Plants'].map(name => f.call('data', {itemId: id, add: {chores: [name]}})));
  const rows = (await f.content(id)).data.chores;
  assert.deepEqual(rows.map(row => row.id), ['r1', 'r2', 'r3', 'r4']);
  assert.deepEqual(rows.slice(2).map(row => row.name).sort(), ['Plants', 'Post']);
});

test('the card follows its rows until a person resizes it', async t => {
  const f = await fixture(t), id = await f.make(CHORES), made = await f.placement(id);
  await f.call('data', {itemId: id, add: {chores: ['Post', 'Plants']}});
  const grown = await f.placement(id);
  assert(grown.height > made.height);
  await f.call('data', {itemId: id, remove: ['chores.r4']});
  assert((await f.placement(id)).height < grown.height);
  await applyOperation(f.config, {type: 'updatePlacement', boardId: 'home', placementId: made.id, patch: {height: 500}});
  await f.call('data', {itemId: id, add: {chores: ['a', 'b', 'c']}});
  assert.equal((await f.placement(id)).height, 500);
});

test('a changed description keeps data by column name and says what was lost', async t => {
  const f = await fixture(t), id = await f.make(CHORES);
  const out = await f.call('edit', {itemId: id, widget: 'chores(done check, name, who Ana|Cy, note)\n---\ntable chores'});
  assert.match(out.notes.join(' '), /chores\.r2\.who: Bo/);
  const rows = (await f.content(id)).data.chores;
  assert.deepEqual(rows.map(row => [row.name, row.who, row.done, row.note]), [['Dishes', 'Ana', false, ''], ['Bins', null, true, '']]);
  await assert.rejects(f.call('edit', {itemId: id, replace: [['nowhere', 'x']]}), {message: /not in the description/});
});

test('the library: saving, placing copies, using one inside another, and leaving placed widgets alone', async t => {
  const f = await fixture(t), id = await f.make(`# Weekly chores\n${CHORES}`);
  const saved = await f.call('save', {itemId: id, name: 'chores'});
  assert.match(saved.note, /Left out: 2 rows\./);
  assert.deepEqual((await f.call('library')).widgets.map(w => [w.name, w.title, w.holds]), [['chores', 'Weekly chores', 'chores(name, who, due, done)']]);
  await assert.rejects(f.call('save', {itemId: id, name: 'chores'}), {status: 409, message: /replace: true \(CLI: --replace\)/});
  const copy = (await f.call('make', {boardId: 'home', from: 'chores', data: {chores: ['Windows | Bo']}})).itemId;
  assert.deepEqual((await f.content(copy)).data.chores.map(row => row.name), ['Windows']);
  assert.equal((await f.content(id)).data.chores.length, 2);

  const outer = await f.make('place text\n---\nfield place\nuse chores as before "Before"');
  await f.call('data', {itemId: outer, add: {'before.chores': ['Passport']}});
  assert.equal((await f.content(outer)).data.before.chores[0].name, 'Passport');
  const placed = [await f.content(copy), await f.content(outer)];
  await f.call('save', {widget: 'other(thing)\n---\nlist other', name: 'chores', replace: true});
  assert.deepEqual([await f.content(copy), await f.content(outer)], placed);
  await f.call('data', {itemId: outer, add: {'before.chores': ['Keys']}});
  assert.equal((await f.content(outer)).data.before.chores.length, 2);
});

test('a duplicate has its own data and a reference shares it', async t => {
  const f = await fixture(t), id = await f.make(CHORES);
  const copy = (await applyOperation(f.config, {type: 'duplicate', itemId: id, targetBoardId: 'home'})).result.itemId;
  await applyOperation(f.config, {type: 'createBoard', id: 'other', title: 'Other'});
  await callTool(f.config, 'placement.reference', {itemIds: [id], targetBoardId: 'other'});
  await f.call('data', {itemId: id, set: {'chores.r1.name': 'Changed'}});
  assert.notEqual(copy, id);
  assert.equal((await f.content(copy)).data.chores[0].name, 'Dishes');
  const shared = (await getBoardSnapshot(f.config, 'other'));
  assert.equal(shared.items[id].content.data.chores[0].name, 'Changed');
});

test('search finds a widget by its title, and with body by the words in its rows', async t => {
  const f = await fixture(t), id = await f.make(`# Weekly chores\n${CHORES}`);
  const found = async (query, body = false) => (await searchWorkspace(f.config, {query, body})).results.map(row => row.id);
  assert.deepEqual(await found('weekly'), [id]);
  assert.deepEqual(await found('Dishes'), []);
  assert.deepEqual(await found('dishes', true), [id]);
  await f.call('data', {itemId: id, add: {chores: ['Descale kettle']}});
  assert.deepEqual(await found('kettle', true), [id]);
});

test('code in a description, a value or a formula stays text', async t => {
  const f = await fixture(t), code = 'process.exit(1)';
  for (const widget of [`x = ${code}`, 'x = constructor("return 1")()', 'a(name)\n---\ntext "{process.exit(1)}"', 'a(name)\n---\nbutton "b" eval x'])
    await assert.rejects(f.call('make', {boardId: 'home', widget}), {status: 400}, widget);
  const id = await f.make(`word text = ${code}\ncopy = word\na(name)\n- \${globalThis.hit = 1}\n---\nnote "{copy}"\nnote "<img src=x onerror=alert(1)>"\nlist a`);
  await f.call('data', {itemId: id, add: {a: ['{1+1}']}});
  const {data} = await f.content(id);
  assert.equal(data.word, code);
  assert.deepEqual(data.a.map(row => row.name), ['${globalThis.hit = 1}', '{1+1}']);
  assert.equal(globalThis.hit, undefined);
  const {outline} = await f.call('read', {itemId: id, what: 'outline'});
  assert(outline.includes(`note: ${code}`));
  assert(outline.includes('<img src=x onerror=alert(1)>'));
});

// The commands as the guide writes them, so they stay true to the CLI.
test('the CLI: make on standard input, read, set, add, remove, edit, save, library and help', async t => {
  const f = await fixture(t), cli = fileURLToPath(new URL('../cli.mjs', import.meta.url));
  const run = (args, input = '') => spawnSync(process.execPath, [cli, 'widget', ...args], {input, encoding: 'utf8'});
  const ok = (args, input) => { const out = run(args, input); assert.equal(out.status, 0, `${args.join(' ')}\n${out.stderr}${out.stdout}`); return out.stdout; };
  const config = ['--config', f.file];
  assert.match(ok(['make', 'home', ...config], examples[0]), /itemId: weekly-chores/);
  assert.match(ok(['make', 'home', ...config], examples[1]), /itemId: time-log/);
  const commands = blocks('sh').flatMap(block => block.split('\n')).filter(line => /^node cli\.mjs widget (?!make BOARD --config PATH <<)/.test(line));
  assert(commands.length >= 7);
  for (const line of commands) {
    const words = [...line.replace(/\s+#.*$/, '').matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]).slice(3);
    ok(words.map(word => word === 'PATH' ? f.file : word === 'BOARD' ? 'home' : word));
  }
  assert.match(ok(['read', 'weekly-chores', ...config]), /r1 \| Dishes \| Ana \| .* \| x/);
  assert.match(ok(['library', 'chores', ...config]), /chores\(name/);
  ok(['edit', 'weekly-chores', '--old', 'sort done, due', '--new', 'sort -due', ...config]);
  assert.match((await f.content('weekly-chores')).widget, /table chores sort -due/);
  ok(['edit', 'weekly-chores', '--title', 'Renamed', ...config]);
  assert.equal((await getItemSnapshot(f.config, 'weekly-chores')).title, 'Renamed');
  ok(['save', 'weekly-chores', 'chores', '--replace', '--rows', ...config]);
  ok(['library', 'chores', '--remove', ...config]);
  assert.match(ok(['help']), /Lists: table, list/);
  assert.match(ok(['help', 'board']), /board L by column/);
  const bad = run(['make', 'home', ...config], 'a(name)\n---\ntabel a');
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr + bad.stdout, /Did you mean table\?/);
});

test("names that objects already hold are refused", () => {
  for (const text of ["constructor(a)\n- b", "toString number", "l(__proto__, a)", "c = 1\n---\nuse x as __proto__"]) assert.ok(compile(text, {uses: {x: "items(a)\n- b"}}).errors.some(e => /cannot be a name/.test(e.message)), text);
  assert.equal({}.items, undefined);
});

test('worked-out columns read their own row wherever they are asked for, and a blank stays blank', () => {
  const spec = compile(`goals(name, pct = avg(results where goal = name, done), hours number h = 90 / 60)
- Fit
- Read
results(goal goals.name, now number, target number, done progress now of target, mins number min, long = mins / 60)
- Fit | 5 | 10 | 90
- Fit | 10 | 10
- Read | 1 | 4
guests(name, answer yes|no, side a|b = b)
- Bo
---
table goals
table results
table guests`);
  assert.deepEqual(spec.errors, []);
  const said = outline(spec, startingData(spec));
  assert.match(said, /Fit \| 75\D* \| 1\.5 h/); assert.match(said, /Read \| 25/); assert.match(said, /90 min \| 1\.5\n/); assert.match(said, /Bo \| – \| b/);
  assert.match(compile('a(name, next step, due date)').errors[0].message, /No type step\..* join it: next_step\./);
});

// ---- The language: limits, values as written, buttons, labels ----

// In a child process with a time limit: what these check is that nothing hangs.
const inChild = (body, limit = 8000) => {
  const at = name => JSON.stringify(new URL(`../public/${name}`, import.meta.url).href);
  const out = spawnSync(process.execPath, ['--input-type=module', '-e', `import * as L from ${at('widget-language.js')};import * as D from ${at('widget-data.js')};
    const drawn = (text, given = {}, uses = {}) => { const spec = L.compile(text, {uses}); if (spec.errors.length) return spec.errors.map(e => e.message).join('\\n'); const data = D.startingData(spec, given); D.widgetSize(spec, data); return D.outline(spec, data); };
    const out = (() => { ${body} })(); process.stdout.write(JSON.stringify(out));`], {encoding: 'utf8', timeout: limit});
  assert.equal(out.signal, null, `hangs: ${body.slice(0, 80)}`); assert.equal(out.status, 0, out.stderr);
  return JSON.parse(out.stdout);
};

test('a card narrower than its parts still gets a size', () => {
  const many = Array.from({length: 18}, (_, i) => `o${i}`).join('|');
  const sizes = inChild(`const s = L.compile('t(name, s ${many})\\n- A thing | o1\\n---\\nboard t by s\\nrow\\n  text "some words"\\n  text "more words"'), d = D.startingData(s); return [undefined, 200, 20, 1].map(w => D.widgetSize(s, d, w).height);`);
  assert(sizes.every(h => h > 100 && h < 1000), String(sizes));
});

test('formulas worked out from each other are refused by name, and stored ones are blank', () => {
  const [pair, own, chain, stored] = inChild(`return [drawn('a = b + b\\nb = a + a\\n---\\nstat a'), drawn('l(n number, a = sum(l, a))\\n- 1\\n---\\ntable l'), drawn('x = l.n\\nl(n number, s = sum(l, n) + total)\\ntotal = sum(l, s)\\n---\\ntable l'),
    D.outline(L.compile('a = b + b\\nb = a + a\\n---\\nstat a'), {})];`);
  assert.match(pair, /^a, b are worked out from each other: a → b → a\./);
  assert.match(own, /^l\.a is worked out from itself\./);
  assert.match(chain, /l\.s, total are worked out from each other: l\.s → total → l\.s\./);
  assert.equal(stored, 'stat "A": –');
});

test('long chains and nested lists are worked out once each; what is too much is blank and says so', () => {
  const [chain, lists, much] = inChild(`const rows = n => Array.from({length: n}, (_, i) => String(i));
    return [drawn('x0 = 1\\n' + Array.from({length: 28}, (_, i) => 'x' + (i + 1) + ' = x' + i + ' + x' + i).join('\\n') + '\\n---\\nstat x28'),
      drawn('c(n number)\\nb(n number, x = sum(c, n))\\na(n number, y = sum(b, x))\\n---\\nstat sum(a, y)', {a: rows(1000), b: rows(1000), c: rows(1000)}),
      drawn('m(k number, s = sum(l where d = k, d))\\nl(d number)\\n---\\ntable m total s where s > 1\\nstat sum(m, s)', {m: rows(2000), l: rows(2000)})];`);
  assert.equal(chain, 'stat "X28": 268,435,456'); assert.equal(lists, 'stat: 499,500,000,000');
  assert.match(much, /table m: 2000 rows/); assert.match(much, /total: s \nstat: –\nnote: Some values are blank: this widget has too much to work out at once\./);
  // The usual case stays quick: 400 rows with two worked-out columns, one a sum over 100 others.
  const spec = compile('l(subject, amount number, spent = sum(ses where topic = subject, minutes), over = amount > spent)\nses(topic, minutes number)\n---\ntable l bad when over total spent');
  const data = startingData(spec, {l: Array.from({length: 400}, (_, i) => `s${i % 50} | ${i}`), ses: Array.from({length: 100}, (_, i) => `s${i % 50} | ${i}`)}), times = [];
  for (let i = 0; i < 9; i++) { const from = performance.now(); widgetSize(spec, data); times.push(performance.now() - from); }
  assert(Math.min(...times) < 40, `sizes in ${times.map(t => t.toFixed(1))} ms`);
});

test('what is worked out follows the data, in a used widget its own', () => {
  const w = 'rate number = 1\nitems(name, price number, cost = price * rate)\nall = sum(items, cost)\n---\ntable items';
  const spec = compile('rate number = 100\nboth = a.all + sum(b.items, cost)\n---\nuse w as a\nuse w as b\nstat both', {uses: {w}}), data = startingData(spec, {a: {rate: 2, items: ['x | 3']}, b: {rate: 5, items: ['y | 4']}});
  assert.deepEqual(spec.errors, []);
  assert.match(outline(spec, data), /x \| 3 \| 6[\s\S]*y \| 4 \| 20[\s\S]*stat "Both": 26/);
  assert.match(outline(spec, applyChanges(spec, data, [{set: 'b.rate', value: 10}]).data), /y \| 4 \| 40[\s\S]*stat "Both": 46/);
  assert.match(dataText(spec, data, {list: 'b.items', where: 'cost > rate'}), /r1 \| y \| 4 \| 20/);
  const outer = compile('t(n number, big = n > b.rate)\n- 1\n- 9\n---\nuse w as b\ntable t', {uses: {w}});
  assert.match(dataText(outer, startingData(outer, {b: {rate: 4}}), {list: 't', where: 'big'}), /\)\nr2 \| 9 \| x$/);
  assert.throws(() => dataText(outer, startingData(outer), {list: 't', where: 'bigg'}), /where: Nothing is named bigg\. Did you mean big\?/);
});

test('comparing times and using many saved widgets take no longer than their text', () => {
  const [time, many, itself] = inChild(`const u = k => 'x' + k + '\\n---\\n' + Array.from({length: 20}, (_, i) => 'use w' + (k + 1) + ' as a' + i).join('\\n');
    return [drawn('t time\\nx = ' + 't < ('.repeat(40) + 't' + ')'.repeat(40) + '\\n---\\nstat x'), drawn(u(0), {}, {w1: u(1), w2: u(2), w3: 'z'}), drawn('---\\nuse w', {}, {w: 'a\\n---\\nuse w'})];`);
  assert.match(time, /^stat "X": /); assert.match(many, /At most 24 saved widgets in one/); assert.match(itself, /w uses itself\./);
  assert.match(compile('at time\nlate = at > 9:30 and at < 17\n---\nstat late').errors.map(e => e.message).join(), /^$/);
});

test('a date moved past the calendar is blank', () => {
  const spec = compile('start date = 2026-01-01\nn number\nend = start + n\nback = start - n\n---\nstat end\nstat back'), said = n => outline(spec, startingData(spec, {n}));
  assert.equal(said(1e9), 'stat "End": –\nstat "Back": –'); assert.equal(said(31), 'stat "End": 1 Feb\nstat "Back": 1 Dec 2025'.replace('1 Feb', new Date().getFullYear() === 2026 ? '1 Feb' : '1 Feb 2026'));
});

test('a number, date, time or check is read as written, never out of other words', () => {
  const read = (type, text) => { try { return toValue(type, text); } catch (error) { return error.message; } };
  const number = {t: 'number', unit: 'kg'};
  for (const [text, value] of [['1200', 1200], ['1,200.5', 1200.5], ['$1,200', 1200], ['-$5', -5], ['−3', -3], ['12 kg', 12], ['1 200', 1200], ['.5', .5], ['1e-7', 1e-7]]) assert.equal(read(number, text), value, text);
  for (const text of ['if(a = b, 1, 2)', '5 apples', 'about 5', '1,2', '1.2.3', '5%', '3/5']) assert.equal(read(number, text), `"${text}" is not a number. Write 12 or 12 kg.`);
  for (const text of ['12/25/2026', '2026-13-01', 'todayish', 'today+99999999999']) assert.match(String(read({t: 'date'}, text)), /is not a date\. Write 2026-12-28, today or today\+3\./);
  for (const text of ['at 9', '1 2', '25:00']) assert.match(String(read({t: 'time'}, text)), /is not a time/);
  assert.equal(read({t: 'time'}, '9:30 pm'), '21:30'); assert.match(String(read({t: 'check'}, 'yes please')), /is not yes or no/);
});

test('after a type, a value is a start and anything worked out is a formula of that type', () => {
  const line = text => { const spec = compile(`price number $ = 24\nbilling monthly|yearly = yearly\nstart date = 2026-01-01\n${text}`); return spec.errors.length ? spec.errors[0].message : dataText(spec, startingData(spec)).split('\n').at(-1); };
  assert.equal(line('per_month number $ = if(billing = yearly, price / 12, price)'), 'per_month worked out as 2');
  assert.equal(line('n number = $1,200'), 'n = 1200'); assert.equal(line('n number = 1/2'), 'n worked out as 0.5');
  assert.equal(line('end date = start + 7'), 'end worked out as 2026-01-08'); assert.equal(line('dear check = price > 3'), 'dear worked out as x'); assert.equal(line('at time = 9:30'), 'at = 09:30');
  assert.equal(line('n number = 12 apples'), '"12 apples" is not a number. Write 1200 or 3.5.'); assert.match(line('n number = twelve'), /Nothing is named twelve\..* For a starting value write 1200 or 3\.5\./);
  assert.match(line('d date = 12/25/2026'), /is not a date/);
});

test('pressing a button does its actions in order, in one write that one undo takes back', async t => {
  const f = await fixture(t), text = 'chores(name, last date, done check)\n- Dishes | 2026-01-01 | x\n- Bins | 2026-01-02\nround number = 1\n---\nlist chores\nfold "More"\n  button "New round" set chores.last = today where done; set chores.done = no where done; set round = round + 1; add chores Round {round} | today';
  const id = await f.make(text), before = await f.content(id), day = (await import('../public/widget-language.js')).today();
  const out = await f.call('data', {itemId: id, press: 'New round'}), {data} = await f.content(id);
  assert.deepEqual(data.chores.map(r => [r.name, r.last, r.done]), [['Dishes', day, false], ['Bins', '2026-01-02', false], ['Round 2', day, false]]);
  assert.deepEqual(out.changes, [`chores.r1.last (Dishes): 2026-01-01 → ${day}`, 'chores.r1.done (Dishes): yes → no', 'round: 1 → 2', `added chores.r3: Round 2 | ${day}`]); assert.equal(out.changed, 4);
  // By hand: the same changes, in one batch under the button's name.
  const spec = compile(before.widget), session = {sent: []}, [button] = buttonsOf(spec);
  const {WidgetSession} = await import('../public/widget-session.js'), hand = new WidgetSession(id, {send: async (_id, body) => { session.sent.push(body.changes); return new Promise(() => {}); }});
  hand.receive(before, 1); hand.change(actionChanges(hand.spec, hand.data, button.node.actions, button.prefix).changes, button.label);
  assert.equal(session.sent.length, 1); assert.deepEqual(hand.data.chores, data.chores);
  const undone = applyChanges(spec, before.data, pressChanges(spec, before.data, 'new round').changes).inverse;
  await f.update(id, {changes: undone, lenient: true}); const {chores, round} = (await f.content(id)).data; assert.deepEqual({chores, round}, {chores: before.data.chores, round: 1});
  await assert.rejects(f.call('data', {itemId: id, press: 'Log'}), {status: 400, message: 'No button is labelled "Log". Buttons here: "New round".'});
});

test('a button in a used widget is pressed on its own data, and one with nothing to do says so', async t => {
  const f = await fixture(t);
  await f.call('save', {widget: 'items(name, done check)\n---\nlist items\nbutton "Reset" set items.done = no where done', name: 'pack'});
  const id = await f.make('---\nuse pack as a\nuse pack as b', {data: {a: {items: ['x | x']}, b: {items: ['y | x']}}});
  await assert.rejects(f.call('data', {itemId: id, press: 'Reset'}), {message: /2 buttons are labelled "Reset": "a\.Reset", "b\.Reset"\. Give one as written here\./});
  assert.deepEqual((await f.call('data', {itemId: id, press: 'b.Reset'})).changes, ['b.items.r1.done (y): yes → no']);
  assert.deepEqual([(await f.content(id)).data.a.items[0].done, (await f.content(id)).data.b.items[0].done], [true, false]);
  assert.match((await f.call('data', {itemId: id, press: 'b.Reset'})).changes[0], /^Nothing/);
});

test('"today" in a button and as a start is the day it is used', t => {
  const spec = compile('log(day date = today, note)\n---\nbutton "Log" add log today+1 | hello; add log | later'); assert.deepEqual(spec.errors, []);
  t.mock.timers.enable({apis: ['Date'], now: new Date(2031, 4, 6, 12)});
  assert.deepEqual(applyChanges(spec, startingData(spec), pressChanges(spec, startingData(spec), 'Log').changes).data.log.map(r => r.day), ['2031-05-07', '2031-05-06']);
});

test('the outline names a column that has its own label by both', () => {
  const spec = compile('flats(name, rent 1..5 "Affordability", per = rent * 2 "Twice")\n- A | 3\n---\ntable flats');
  assert.equal(outline(spec, startingData(spec)), 'table flats: 1 row; name | rent "Affordability" | per "Twice"\n  A | 3 | 6');
  assert.match(dataText(spec, startingData(spec)), /^flats\(id \| name \| rent \| =per\)/);
});

// ---- Data that is kept: copies, undo, saving, windows and agents at once ----

const TASKS = 'tasks(name, done check)\n- one\n- two\n---\ntable tasks', rowsOf = (data, list = 'tasks') => data[list].map(r => `${r.id} ${r.name}`);
/** A page's session with a server of its own: `s.op` is anybody's change, `s.reply` holds answers back or loses them. */
async function sessionOn(text) {
  const {WidgetSession} = await import('../public/widget-session.js'), {changeWidget} = await import('../lib/widget-state.mjs');
  const spec = compile(text), item = {id: 'w', title: 'w', content: {kind: 'widget', widget: spec.text, data: startingData(spec)}}, seen = new Map(), s = {item, revision: 1, failed: [], reply: answer => answer, tick: () => new Promise(resolve => setTimeout(resolve, 2))};
  s.op = body => { if (seen.has(body.operationId)) return structuredClone(seen.get(body.operationId)); const result = changeWidget({boards: {}}, item, body), out = {revision: ++s.revision, result}; if (body.operationId) seen.set(body.operationId, structuredClone(out)); return structuredClone(out); };
  s.page = new WidgetSession('w', {send: async (_id, body) => s.reply(s.op(body), body), failed: message => s.failed.push(message)});
  s.read = () => s.page.receive(structuredClone(item.content), s.revision); s.again = async () => { await s.page.flush(); await s.tick(); };
  s.read(); return s;
}

test('a widget with a fold opened can be duplicated, pasted and made again from its content', async t => {
  const f = await fixture(t), id = await f.make('t(name)\n- a\n- b\n---\nfold "More"\n  table t');
  await f.update(id, {changes: [{set: '$open.More', value: true}, {remove: 't.r2'}]});
  const {data} = await f.content(id); assert.deepEqual(data, {t: [{id: 'r1', name: 'a'}], $open: {More: true}, $ids: {t: 2}});
  const copy = (await applyOperation(f.config, {type: 'duplicate', itemId: id, targetBoardId: 'home'})).result.itemId; assert.deepEqual((await f.content(copy)).data, data);
  const made = await applyOperation(f.config, {type: 'createItem', boardId: 'home', item: {title: 'Copy', content: await f.content(id)}}); assert.deepEqual((await f.content(made.result.itemId)).data, data);
  await assert.rejects(f.call('make', {boardId: 'home', widget: 't(name)', data: {$else: 1}}), {message: /Nothing here is named \$else/});
});

test('undoing a changed description gives back what it took and keeps what came after', async t => {
  const f = await fixture(t), id = await f.make('# Jobs\ntasks(name, who Ana|Bo, note)\n- one | Ana | n1\n- two | Bo | n2\n- three | Bo\nbudget number = 5\n---\ntable tasks'), before = await f.content(id);
  const {undo} = await f.call('edit', {itemId: id, widget: '# Work\ntasks(name, who Ana|Cy, due date)\n---\ntable tasks', undo: true});
  assert.equal((await getItemSnapshot(f.config, id)).title, 'Work');
  await f.call('data', {itemId: id, set: {'tasks.r1.name': 'ONE', 'tasks.r2.due': '2026-12-30', 'tasks.r3.who': 'Ana'}, add: {tasks: ['agent | Ana']}, remove: []});
  const redo = (await f.update(id, {...undo, lenient: true})).inverse, now = await f.content(id);
  assert.equal(now.widget, before.widget); assert.equal((await getItemSnapshot(f.config, id)).title, 'Jobs'); assert.equal(now.data.budget, 5);
  assert.deepEqual(now.data.tasks.map(r => [r.id, r.name, r.who, r.note]), [['r1', 'ONE', 'Ana', 'n1'], ['r2', 'two', 'Bo', 'n2'], ['r3', 'three', 'Ana', ''], ['r4', 'agent', 'Ana', '']]);
  // And forth again: the date set under the new description is there.
  await f.update(id, {...redo, lenient: true}); assert.deepEqual((await f.content(id)).data.tasks.map(r => [r.name, r.who, r.due]), [['ONE', 'Ana', null], ['two', null, '2026-12-30'], ['three', 'Ana', null], ['agent', 'Ana', null]]);
  assert.equal((await f.call('edit', {itemId: id, title: 'Other'})).undo, undefined);
});

test('undoing a description that dropped a long list brings all its rows back', async t => {
  const f = await fixture(t), rows = Array.from({length: 2000}, (_, i) => `row ${i} | ${i}`), id = await f.make('a(name, n number)\nb\n---\ntable a', {data: {a: rows}}), before = await f.content(id);
  const {inverse, lost} = await f.update(id, {widget: 'b\n---\nfield b'}); assert.deepEqual(lost, ['a (2000 rows)']);
  await f.update(id, {...inverse, lenient: true}); assert.deepEqual(await f.content(id), before);
});

test('a save is measured in bytes, and an answer keeps its code', async t => {
  const {sender} = await import('../public/board-widgets.js');
  const asked = []; let answer = () => new Response('{"revision":1}');
  t.mock.method(globalThis, 'fetch', async (url, init) => { asked.push([String(url), init?.keepalive === true]); return answer(url); });
  await sender('w')('i', {changes: [{set: 'a', value: 'x'.repeat(25000)}]}); await sender('w')('i', {changes: [{set: 'a', value: '漢'.repeat(25000)}]});
  assert.deepEqual(asked.map(([, keepalive]) => keepalive), [true, false]);
  // Two at once share the browser's 64 KB.
  asked.length = 0; await Promise.all([1, 2].map(() => sender('w')('i', {value: 'x'.repeat(40000)}))); assert.deepEqual(asked.map(([, keepalive]) => keepalive), [true, false]);
  answer = () => new Response('{"error":"Busy","code":"WORKSPACE_BUSY"}', {status: 409}); await assert.rejects(sender('w')('i', {}), {status: 409, code: 'WORKSPACE_BUSY'});
});

test('a busy workspace is asked again; a change that can never be sent gives way to the next; one refused is dropped', async () => {
  const s = await sessionOn(TASKS); let n = 0;
  s.reply = answer => { if (!n++) throw Object.assign(new Error('Busy'), {status: 409, code: 'WORKSPACE_BUSY'}); return answer; };
  s.page.change([{set: 'tasks.r1.name', value: 'typed'}]); await s.tick(); assert.equal(s.page.data.tasks[0].name, 'typed'); assert(s.page.busy);
  await s.again(); assert(!s.page.busy); assert.equal(s.item.content.data.tasks[0].name, 'typed');
  const {send} = s.page; s.page.send = async (id, body) => { if (body.changes[0].value === 'never') throw Object.assign(new TypeError('Failed to fetch'), {reached: true}); return send(id, body); };
  s.failed.length = 0; s.page.change([{set: 'tasks.r1.name', value: 'never'}], 'a'); s.page.change([{set: 'tasks.r2.name', value: 'next'}], 'b'); await s.tick();
  for (let i = 0; i < 4; i++) { assert.equal(s.item.content.data.tasks[1].name, 'two'); await s.again(); }
  assert.deepEqual(s.item.content.data.tasks.map(r => r.name), ['typed', 'next']); assert.deepEqual(s.page.data.tasks, s.item.content.data.tasks); assert.match(s.failed.at(-1), /could not be sent/);
  // A server that is away is waited for.
  s.page.send = async () => { throw new TypeError('Failed to fetch'); }; s.page.change([{set: 'tasks.r1.name', value: 'kept'}]); for (let i = 0; i < 9; i++) await s.again();
  assert(s.page.busy); s.page.send = send; await s.again(); assert.equal(s.item.content.data.tasks[0].name, 'kept');
});

test('rows added here while others add theirs: every change on its way follows its own row', async () => {
  for (const reads of [false, true]) {
    const s = await sessionOn(TASKS); let go; const gate = new Promise(resolve => { go = resolve; });
    s.page.send = async (_id, body) => { await gate; return s.op(body); };
    s.page.change([{add: 'tasks', row: 'A'}, {add: 'tasks', row: 'B'}], 'Add');
    s.op({changes: [{add: 'tasks', row: 'agent'}]}); if (reads) s.read();
    const [a, b] = s.page.data.tasks.slice(-2).map(r => r.id);
    s.page.change([{set: `tasks.${a}.done`, value: true}], 'Tick'); s.page.change([{add: 'tasks', row: 'C', before: b}], 'Add'); s.page.change([{move: 'tasks.r1', before: b}], 'Move');
    s.page.change([{add: 'tasks', row: 'D'}, {set: `tasks.${b}.name`, value: 'B!'}], 'Both'); go(); await s.tick(); await s.tick();
    const {tasks} = s.item.content.data; assert.deepEqual(tasks.map(r => [r.name, r.done]), [['two', false], ['agent', false], ['A', true], ['C', false], ['one', false], ['B!', false], ['D', false]]);
    s.read(); assert.deepEqual(s.page.data, s.item.content.data); assert.equal(new Set(tasks.map(r => r.id)).size, 7);
  }
  // In one batch: what follows an add goes to the row it made.
  const spec = compile(TASKS), taken = applyChanges(spec, startingData(spec), [{add: 'tasks', row: 'agent'}]).data;
  assert.deepEqual(applyChanges(spec, taken, [{add: 'tasks', row: 'A', id: 'r3'}, {add: 'tasks', row: 'B', id: 'r4'}, {set: 'tasks.r3.done', value: true}, {remove: 'tasks.r4'}]).data.tasks.map(r => [r.id, r.name, r.done]).slice(2), [['r3', 'agent', false], ['r4', 'A', true]]);
});

test('an add the server skips has its place in the answer, and changes to that row go nowhere', async () => {
  const s = await sessionOn('a(x)\nb(x)\n- q\n---\ntable a\ntable b'); let go, first = true; const gate = new Promise(resolve => { go = resolve; });
  s.page.send = async (_id, body) => { if (first) { first = false; await gate; } return s.op(body); };
  s.page.change([{add: 'a', row: 'A'}, {add: 'b', row: 'B'}], 'Add'); s.op({widget: 'b(x)\n---\ntable b'});
  s.page.change([{set: 'a.r1.x', value: 'for A'}], 'x'); s.page.change([{set: 'b.r2.x', value: 'for B'}], 'x'); go(); await s.tick(); await s.tick();
  assert.deepEqual(s.item.content.data.b.map(r => r.x), ['q', 'for B']);
});

test('an answer that was lost: the batch goes again and is not laid over a base that has it', async () => {
  const s = await sessionOn(TASKS); let n = 0; s.reply = answer => { if (!n++) throw new TypeError('Failed to fetch'); return answer; };
  s.page.change([{add: 'tasks', row: 'NEW'}, {set: 'tasks.r1.name', value: 'mine'}]); await s.tick(); s.op({changes: [{set: 'tasks.r1.name', value: 'later'}]}); s.read(); await s.again();
  assert.deepEqual(rowsOf(s.page.data), ['r1 later', 'r2 two', 'r3 NEW']); assert.deepEqual(s.page.data, s.item.content.data);
  // Told by another window whose copy lacks this page's change: that one is laid down.
  let go; const gate = new Promise(resolve => { go = resolve; }), old = structuredClone(s.item.content); s.reply = async answer => { await gate; return answer; };
  s.page.change([{add: 'tasks', row: 'MINE'}]); s.page.receive({...old, data: applyChanges(s.page.spec, old.data, [{set: 'tasks.r2.name', value: 'told'}]).data}, s.revision + 1, {told: true}); go(); await s.tick();
  assert.deepEqual(rowsOf(s.page.data), ['r1 later', 'r2 told', 'r3 NEW', 'r4 MINE']);
});

test('a list or column that goes is named with what it held; a list renamed keeps its rows', async t => {
  const f = await fixture(t), text = 'tasks(name, note, done check)\n- one | n | x\n- two | n\nbudget number $ = 0\nwho Ana|Bo\nnothing(x)\n---\ntable tasks', id = await f.make(text);
  await f.call('data', {itemId: id, set: {budget: 1200}});
  const renamed = await f.call('edit', {itemId: id, replace: [['tasks(', 'todos('], ['table tasks', 'table todos']]}); assert.equal(renamed.notes, undefined);
  assert.deepEqual(rowsOf((await f.content(id)).data, 'todos'), ['r1 one', 'r2 two']); await f.call('data', {itemId: id, add: {todos: ['three']}}); assert.equal((await f.content(id)).data.todos[2].id, 'r3');
  const {notes} = await f.call('edit', {itemId: id, widget: 'todos(name)\n---\nlist todos'}); assert.match(notes[0], /: todos\.note \(2 values\); todos\.done \(1 value\); budget \(\$1,200\)\. Editing the old description back in does not bring it back\.$/);
  await f.call('edit', {itemId: id, widget: text}); assert.deepEqual([(await f.content(id)).data.budget, (await f.content(id)).data.tasks.length], [0, 2]);
});

test('a widget saved with its rows comes back as it is, or is refused with what to do', async t => {
  const f = await fixture(t), text = 't(name, labels tags, done check = yes, status a|b = a, more long = blank, n number)\nv\nw long\nlone check = yes\n---\ntable t';
  const rows = [{name: '\\neq and C:\\new', labels: ['p|q', 'a, b', 'c\\'], done: false, status: null, more: 'two\nlines \\| x', n: -2.5}, {name: '[x] buy', done: true, status: 'b', more: 'blank'}, {name: 'blank', labels: [], more: '\\blank'}, {name: '- a | b\\'}, {}];
  const id = await f.make(text, {data: {t: rows, v: '\\nabla | = "x"', w: 'a\n\nb', lone: false}}), data = (await f.content(id)).data;
  await f.call('save', {itemId: id, name: 'all', rows: true}); assert.deepEqual((await f.content((await f.call('make', {boardId: 'home', from: 'all'})).itemId)).data, data);
  // By hand: `blank` leaves empty a column that has a start.
  assert.deepEqual(startingData(compile('t(name, status a|b = a)\n- x | blank\n- blank |\n---\ntable t')).t.map(r => [r.name, r.status]), [['x', null], ['blank', 'a']]);
  const many = await f.make('t(name)\n---\ntable t', {data: {t: Array.from({length: 500}, (_, i) => `row ${i}`)}});
  await assert.rejects(f.call('save', {itemId: many, name: 'many', rows: true}), {status: 400, message: /^many was not saved: with its rows it is too long .* Save it without its rows\.$/});
  assert.deepEqual((await f.call('library')).widgets.map(w => w.name), ['all']); await f.call('save', {itemId: many, name: 'many'});
});

test('a widget whose library part has changed since is not saved as something that does not read', async t => {
  const f = await fixture(t); await f.call('save', {widget: 'items(name)\n- start\n---\ntable items', name: 'part'});
  const id = await f.make('n = count(part.items)\n---\nuse part\nstat n'); await f.call('data', {itemId: id, remove: ['part.items.r1']});
  await f.call('save', {itemId: id, name: 'fine', rows: true}); assert.deepEqual((await f.content((await f.call('make', {boardId: 'home', from: 'fine'})).itemId)).data.part.items, []);
  await f.call('save', {widget: 'things(name)\n---\ntable things', name: 'part', replace: true});
  await assert.rejects(f.call('save', {itemId: id, name: 'whole'}), {status: 400, message: /whole was not saved: .*part\.items[\s\S]*library's part has changed .* Remove it there/});
  await f.call('library', {name: 'part', remove: true}); await f.call('library', {remove: true, name: 'fine'}); await f.call('save', {itemId: id, name: 'whole'}); assert.match((await f.call('library', {name: 'part'})).text, /items\(name\)/);
});

test('a row id is never used twice in a list', async t => {
  const f = await fixture(t), id = await f.make(TASKS), mine = await f.update(id, {changes: [{add: 'tasks', row: 'mine'}]});
  await f.call('data', {itemId: id, remove: ['tasks.r3']}); assert.equal((await f.call('data', {itemId: id, add: {tasks: ['agent']}})).added, 'tasks.r4');
  await f.update(id, {...mine.inverse, lenient: true}); assert.deepEqual(rowsOf((await f.content(id)).data), ['r1 one', 'r2 two', 'r4 agent']);
  const gone = await f.update(id, {changes: [{remove: 'tasks.r4'}]}); assert.doesNotMatch((await f.call('read', {itemId: id, what: 'all'})).data, /\$/);
  await f.call('edit', {itemId: id, replace: [['done check', 'done check, note']]}); await f.call('data', {itemId: id, set: {tasks: ['all', 'new']}}); assert.deepEqual(rowsOf((await f.content(id)).data), ['r5 all', 'r6 new']);
  // The row itself, put back by an undo, has the id it had.
  await f.update(id, {...gone.inverse, lenient: true}); assert.deepEqual(rowsOf((await f.content(id)).data), ['r5 all', 'r6 new', 'r4 agent']);
  const copy = (await applyOperation(f.config, {type: 'duplicate', itemId: id, targetBoardId: 'home'})).result.itemId; await f.call('data', {itemId: copy, remove: ['tasks.r6']}); assert.equal((await f.call('data', {itemId: copy, add: {tasks: ['x']}})).added, 'tasks.r7');
});

test('a widget is at most 2 MB from the start, and a heavier one can be made lighter', async t => {
  const f = await fixture(t), rows = Array.from({length: 150}, (_, i) => i + 'x'.repeat(19000)), text = 't(name long)\n---\ntable t';
  await assert.rejects(f.make(text, {data: {t: rows}}), {status: 400, message: /holds too much \(2\.9 MB; at most 2 MB\)\. Take rows out/});
  const {changeWidget} = await import('../lib/widget-state.mjs'), spec = compile(text), item = {id: 'w', title: 'w', content: {kind: 'widget', widget: text, data: startingData(spec, {t: rows})}};
  changeWidget({boards: {}}, item, {changes: [{remove: 't.r1'}]}); assert.equal(item.content.data.t.length, 149);
  assert.throws(() => changeWidget({boards: {}}, item, {changes: [{add: 't', row: 'one more'}]}), {status: 400});
});

test('rows given whole are checked like any others', async t => {
  const f = await fixture(t), id = await f.make('t(name, n number)\n- a | 1\n---\ntable t'), set = rows => f.update(id, {changes: [{set: 't', rows}]});
  for (const rows of [5, null, 'a', [null], [['a']], [{id: 'r1', name: {x: 1}}], [{name: 'a', n: 'many'}], [{nome: 'a'}]]) await assert.rejects(set(rows), {status: 400}, JSON.stringify(rows));
  await assert.rejects(f.update(id, {changes: [null]}), {status: 400}); await assert.rejects(f.update(id, {changes: [{set: 't.r1.name', value: {x: 1}}]}), {status: 400});
  const {inverse} = await set([{id: 'a.b', name: 'x'}, {id: 'r7', name: 'y', n: '2'}, {id: 'r7', name: 'z'}]); assert.deepEqual((await f.content(id)).data.t, [{id: 'r8', name: 'x', n: null}, {id: 'r7', name: 'y', n: 2}, {id: 'r9', name: 'z', n: null}]);
  await f.update(id, inverse); assert.deepEqual((await f.content(id)).data.t, [{id: 'r1', name: 'a', n: 1}]);
});

test('the guide stays within 1,500 tokens', () => assert(guide.length <= 6000, `${guide.length} characters`));

test('a chart of some of the rows says which in its own title', () => {
  const titled = where => { const spec = compile(`# T\ntasks(task, who Ana|Bo, state todo|done, ok check)\n---\nchart count(tasks where ${where}) by who`); return outline(spec, startingData(spec)); };
  assert.match(String(titled('state != done')), /"Tasks by who: not done"/);
  assert.match(String(titled('ok')), /"Tasks by who: ok"/);
  assert.match(String(titled('ok and state = done')), /"Tasks by who: some of them"/);
});

test('a board card names what a bare value would leave unsaid', () => {
  const of = columns => { const {lines, short, named} = cardLines(compile(`# T\nt(${columns})\n---\ntable t`).view[0].def.columns); return [lines, short, named].map(l => l.map(c => c.name).join(' ')); };
  assert.deepEqual(of('who, pages number, read number, done progress read of pages, stars rating'), ['who', 'stars', 'pages read done']);
  assert.deepEqual(of('cost number $, due date'), ['', 'cost due', '']);
  assert.deepEqual(of('planned number $, actual number $, from date, to date, packed check'), ['', '', 'planned actual from to packed']);
});

test('a card a neighbour stopped short grows with the next change once the neighbour is gone', async t => {
  const f = await fixture(t), {itemId: a} = await f.call('make', {boardId: 'home', widget: `# A\n${CHORES}`, x: 0, y: 0});
  const height = async () => (await getBoardSnapshot(f.config, 'home')).placements.find(p => p.itemId === a).height, first = await height();
  const {itemId: b} = await f.call('make', {boardId: 'home', widget: `# B\n${CHORES}`, x: 0, y: first + 20});
  await f.call('data', {itemId: a, add: {chores: ['Sweep', 'Post', 'Plants']}}); const stopped = await height(); assert(stopped < first + 34);
  await applyOperation(f.config, {type: 'updatePlacement', boardId: 'home', placementId: (await getBoardSnapshot(f.config, 'home')).placements.find(p => p.itemId === b).id, patch: {y: 2000}});
  await f.call('data', {itemId: a, set: {'chores.r1.done': true}}); assert.equal(await height(), first + 3 * 34);
});
