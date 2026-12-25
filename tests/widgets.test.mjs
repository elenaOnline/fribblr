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
import {compile} from '../public/widget-language.js';
import {applyChanges, outline, startingData} from '../public/widget-data.js';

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
  assert.equal(examples.length, 3);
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
  const kinds = [{set: 'n', value: 7}, {set: 'a.r2.name', value: 'deux'}, {set: 'a', value: ['only']}, {add: 'a', row: 'four'},
    {add: 'a', row: 'half', before: 'r2'}, {remove: 'a.r2'}, {move: 'a.r3', before: 'r1'}, {move: 'a.r1', before: null}];
  for (const changes of [...kinds.map(change => [change]), kinds]) {
    const done = applyChanges(spec, before, changes);
    assert.notDeepEqual(done.data, before, JSON.stringify(changes));
    assert.deepEqual(applyChanges(spec, done.data, done.inverse, {lenient: true}).data, before, JSON.stringify(changes));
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
  assert.match(saved.note, /2 rows were left out/);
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
  const commands = blocks('sh').flatMap(block => block.split('\n')).filter(line => /^node cli\.mjs widget (?!make BOARD --config PATH <<)/.test(line));
  assert(commands.length >= 7);
  for (const line of commands) {
    const words = [...line.replace(/\s+#.*$/, '').matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]).slice(3);
    ok(words.map(word => word === 'PATH' ? f.file : word === 'BOARD' ? 'home' : word));
  }
  assert.match(ok(['read', 'weekly-chores', ...config]), /r1 \| Dishes \| Ana \| .* \| x/);
  assert.match(ok(['library', 'chores', ...config]), /chores\(name/);
  ok(['edit', 'weekly-chores', '--old', 'sort due', '--new', 'sort -due', ...config]);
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
