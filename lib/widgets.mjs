// The widget toolkit (docs/WIDGETS.md): make, read, change and save widgets, and the workspace's library of them.
// Library widgets are plain text files, <boards>/.tinka/widgets/<name>.txt, that a person can read and edit.
import {mkdir, readdir, readFile, rename, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {applyOperation, getItemSnapshot} from './workspace.mjs';
import {readDescription, reading} from './widget-state.mjs';
import {storeError, workspaceRoot} from './store.mjs';
import {FUNCTIONS, PARTS, TONES, TYPES, cell, compile, mistakes} from '../public/widget-language.js';
import {applyChanges, dataText, eachDef, outline, pressChanges, readAt, startingData, unlike, widgetOf, widgetSize, withData, SIZE} from '../public/widget-data.js';

// ---- The library ----

const NAME = /^[\p{L}\p{N}][\p{L}\p{N}_-]{0,63}$/u;
export const libraryName = name => String(name ?? '').trim().toLowerCase().replace(/\s+/g, '-');
function named(name) { const clean = libraryName(name); if (!NAME.test(clean)) throw storeError(400, 'A saved widget\'s name is letters, digits and dashes: weekly-chores.'); return clean; }
const folder = config => path.join(workspaceRoot(config), 'widgets');
const file = (config, name) => path.join(folder(config), `${name}.txt`);
async function libraryNames(config) {
  try { return (await readdir(folder(config), {withFileTypes: true})).filter(e => e.isFile() && e.name.endsWith('.txt') && NAME.test(e.name.slice(0, -4))).map(e => e.name.slice(0, -4)).sort(); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
}
async function librarySource(config, name) {
  try { return (await readFile(file(config, named(name)), 'utf8')).slice(0, 200000); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const names = await libraryNames(config);
    throw storeError(404, `No saved widget is named ${name}. ${names.length ? `Saved: ${names.slice(0, 60).join(', ')}.` : 'Nothing is saved yet.'}`);
  }
}
const usedNames = text => [...String(text).matchAll(/^\s*use\s+(?:"([^"]+)"|([\p{L}\p{N}_-]+))/gmu)].map(m => m[1] || m[2]);
/** Every saved widget a description uses, by name, theirs included: they are written into the item, so a later library edit or delete never changes a widget already on a board. */
export async function usesOf(config, text, have = {}) {
  const uses = {}, open = usedNames(text);
  while (open.length) {
    const name = open.shift(); if (Object.hasOwn(uses, name)) continue;
    if (Object.keys(uses).length >= 24) throw storeError(400, 'At most 24 saved widgets in one.');
    uses[name] = Object.hasOwn(have, name) ? have[name] : await librarySource(config, name);
    open.push(...usedNames(uses[name]));
  }
  return uses;
}
const holds = spec => eachDef(spec).filter(({def}) => def.kind !== 'formula').map(({def, path: at}) => def.kind === 'list' ? `${at}(${def.columns.filter(c => !c.expr).map(c => c.name).join(', ')})` : at).join('; ');
/** One short line a widget; its text for one name. */
export async function widgetLibrary(config, {name, remove} = {}) {
  if (remove) { await librarySource(config, name || ''); await unlink(file(config, named(name))); return {removed: named(name)}; }
  if (name) { const text = await librarySource(config, name); return {name: named(name), text}; }
  const widgets = [];
  for (const each of await libraryNames(config)) {
    try {
      const text = await librarySource(config, each), uses = await usesOf(config, text), spec = compile(text, {uses});
      if (spec.errors.length) { widgets.push({name: each, title: spec.title || each, error: mistakes(spec.errors.slice(0, 1))}); continue; }
      const data = startingData(spec), rows = eachDef(spec).filter(({def}) => def.kind === 'list').reduce((n, {path: at}) => n + readAt(data, at).length, 0);
      widgets.push({name: each, title: spec.title || each, holds: holds(spec), ...(rows ? {rows} : {})});
    } catch (error) { widgets.push({name: each, title: each, error: error.message}); }
  }
  return {widgets};
}
async function writeLibrary(config, name, text) {
  await mkdir(folder(config), {recursive: true});
  const target = file(config, name), temporary = `${target}.${randomUUID()}.tmp`;
  await writeFile(temporary, `${text.trim()}\n`, {flag: 'wx'}); await rename(temporary, target);
}
/** Saves a widget on a board (or a description) under a name. Its rows are left out unless asked for. */
export async function saveWidget(config, {itemId, widget, name, rows, replace}) {
  const clean = named(name), exists = (await libraryNames(config)).includes(clean);
  if (exists && !replace) throw storeError(409, `${clean} is already saved. Pass replace: true (CLI: --replace) to save over it; widgets already placed do not change.`);
  let text, uses, left = 0, bare, whole;
  if (itemId) {
    const {item, spec, data} = await stored(config, itemId); uses = item.content.uses || {};
    const titled = spec.title ? spec : {...spec, text: `# ${item.title}\n${spec.text}`};
    bare = titled.text; text = rows ? withData(titled, data) : bare; if (rows) whole = data;
    if (!rows) left = eachDef(spec).filter(({def}) => def.kind === 'list').reduce((n, {path: at}) => n + readAt(data, at).length, 0);
  } else { uses = await usesOf(config, widget); readDescription(widget, uses); text = bare = widget; }
  // Read as it will be read from the library before anything is written there: with the parts saved under these names now.
  const names = await libraryNames(config), own = Object.fromEntries(Object.entries(uses).filter(([used]) => !names.includes(named(used))));
  const then = await usesOf(config, bare, own), {errors} = compile(bare, {uses: then});
  if (errors.length) {
    const changed = Object.keys(uses).filter(used => then[used]?.trim() !== uses[used].trim()).join(', ');
    throw storeError(400, `${clean} was not saved: it would not read again. ${mistakes(errors.slice(0, 1))}${changed ? `\nThe library's ${changed} has changed since this widget was placed. Remove it there (widget.library, remove: true) and save again: this widget's own copy is then saved with it.` : ''}`);
  }
  if (whole) {
    const back = compile(text, {uses: then}), leave = 'Save it without its rows.';
    if (text.length > 20000 || text.split('\n').length > 400) throw storeError(400, `${clean} was not saved: with its rows it is too long to be read again (at most 400 lines and 20,000 characters). ${leave}`);
    const odd = back.errors.length ? mistakes(back.errors.slice(0, 1)) : unlike(back, whole);
    if (odd) throw storeError(400, `${clean} was not saved: its rows would not come back as they are (${odd}). ${leave}`);
  }
  for (const [used, source] of Object.entries(own)) await writeLibrary(config, named(used), source);
  await writeLibrary(config, clean, text);
  return {saved: clean, ...(left ? {note: `Its ${left} row${left === 1 ? ' was' : 's were'} left out; rows: true (CLI: --rows) saves them as starting rows.`} : {})};
}

// ---- Widgets on boards ----

async function stored(config, itemId) {
  const item = await getItemSnapshot(config, itemId);
  if (!item) throw storeError(404, 'Item not found.');
  if (item.content?.kind !== 'widget') throw storeError(400, `${item.title} is not a widget.`);
  return {item, ...widgetOf(item.content)};
}
// What an agent would only notice by looking: a table wider than the card, a description with nothing after ---.
function notesOn(spec, size) {
  const notes = [], needs = widgetSize(spec, startingData(spec)).width;
  if (needs >= SIZE.max + SIZE.cardPad.x) notes.push(`It is wider than a card (${SIZE.max}); wide tables scroll sideways. "show a, b" picks columns.`);
  else if (size.width < needs - 20) notes.push(`${size.width} wide is narrower than it wants (${needs}).`);
  if (!/^---$/m.test(spec.text)) notes.push('No view after ---, so each list and value shows as its usual part.');
  return notes;
}
export async function makeWidget(config, {boardId, widget, from, title, data, x, y, width, height}) {
  if (!!widget === !!from) throw storeError(400, 'Give widget (a description) or from (a saved name).');
  const text = from ? await librarySource(config, from) : widget, uses = await usesOf(config, text);
  const spec = readDescription(text, uses), given = reading(() => startingData(spec, data || {}));
  const placement = Object.fromEntries(Object.entries({x, y, width, height}).filter(([, v]) => v !== undefined));
  if (x !== undefined && y === undefined || y !== undefined && x === undefined) Object.assign(placement, {x: x ?? 0, y: y ?? 0});
  const size = widgetSize(spec, given, width);
  // A short readable id (weekly-chores) is what every later call names it by.
  const name = title || spec.title || 'Widget', slug = name.normalize('NFKD').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase().slice(0, 32).replace(/-+$/, '') || 'widget';
  let made;
  for (let n = 1; !made; n++) {
    try {
      made = await applyOperation(config, {type: 'createItem', boardId, placement,
        item: {id: n === 1 ? slug : n < 40 ? `${slug}-${n}` : `${slug}-${randomUUID().slice(0, 8)}`, title: name, content: {kind: 'widget', widget: text, uses, data: data || {}}}});
    } catch (error) { if (error.message !== 'Item already exists.' || n > 41) throw error; }
  }
  return {revision: made.revision, result: made.result, itemId: made.result.itemId, size: `${width ?? size.width}×${height ?? size.height}`, shows: outline(spec, given, {rows: 3}), notes: notesOn(spec, {width: width ?? size.width})};
}
export async function readWidget(config, {itemId, what = 'data', list, where}) {
  const {item, spec, data} = await stored(config, itemId);
  if (where && !list) throw storeError(400, 'where needs its list.');
  const part = {data: () => reading(() => dataText(spec, data, {list, where})), description: () => spec.text, outline: () => outline(spec, data)};
  return {title: item.title, ...(what === 'all' ? {description: part.description(), data: part.data()} : {[what]: part[what]()})};
}
/** set: {path: value}; add: {list: [row, …]}; remove: [path, …]; move: {path: before row id or null}; press: a button's label, pressed after the rest. */
export async function changeWidgetData(config, {itemId, set = {}, add = {}, remove = [], move = {}, press}) {
  const changes = [...Object.entries(set).map(([at, value]) => ({set: at, value})),
    ...Object.entries(add).flatMap(([list, rows]) => (Array.isArray(rows) ? rows : [rows]).map(row => ({add: list, row}))),
    ...Object.entries(move).map(([at, before]) => ({move: at, before})), ...remove.map(at => ({remove: at}))];
  if (!changes.length && press === undefined) throw storeError(400, 'Nothing to change. Give set, add, remove, move or press.');
  if (press !== undefined) {
    const {spec, data} = await stored(config, itemId);
    // What a person's press sends: every change of the button in one write, so one undo takes it back.
    changes.push(...reading(() => pressChanges(spec, changes.length ? applyChanges(spec, data, changes).data : data, press)));
    if (!changes.length) return {changed: 0, changes: ['Nothing: no row fits what the button does.']};
  }
  const done = await applyOperation(config, {type: 'updateWidget', itemId, changes});
  return {revision: done.revision, changed: done.result.inverse.changes.length, ...(done.result.added ? {added: done.result.added.join(', ')} : {}), ...(press === undefined ? {} : {changes: saidChanges(done.result.inverse.changes)})};
}
/** What happened, a line each, from the changes that would take it back. */
function saidChanges(inverse) {
  const say = v => typeof v === 'boolean' ? v ? 'yes' : 'no' : cell(v) || '(blank)';
  const said = [...inverse].reverse().map(c => c.set !== undefined ? 'was' in c ? `${c.set}: ${say(c.value)} → ${say(c.was)}` : `${c.set} changed` : c.remove !== undefined ? `added ${c.remove}` : c.add !== undefined ? `removed ${c.add}.${c.id}` : `moved ${c.move}`);
  return said.length ? [...said.slice(0, 40), ...(said.length > 40 ? [`… ${said.length - 40} more`] : [])] : ['Nothing: it already was as the button makes it.'];
}
/** `undo` asks for the change that takes the edit back too (the page's own undo sends it). */
export async function editWidget(config, {itemId, widget, replace, title, undo}) {
  const {item, spec} = await stored(config, itemId);
  let text = widget;
  if (replace) {
    if (widget) throw storeError(400, 'Give widget or replace, not both.');
    text = spec.text;
    for (const [old, next] of replace) {
      const count = text.split(old).length - 1;
      if (count !== 1) throw storeError(400, `${JSON.stringify(old)} is ${count ? `there ${count} times; give more of the line` : 'not in the description'}. It reads:\n${text}`);
      text = text.replace(old, () => next);
    }
  }
  if (text === undefined && title === undefined) throw storeError(400, 'Give widget, replace or title.');
  const done = await applyOperation(config, {type: 'updateWidget', itemId, ...(title === undefined ? {} : {title}),
    ...(text === undefined ? {} : {widget: text, uses: await usesOf(config, text, item.content.uses || {})})});
  const now = await stored(config, itemId), {lost, ignored} = done.result;
  return {revision: done.revision, shows: outline(now.spec, now.data, {rows: 3}),
    ...(undo ? {undo: done.result.inverse} : {}),
    // Putting the old description back brings none of it back; only the change in `undo` does.
    notes: [...(lost ? [`Cleared, as the new description has no place for it: ${lost.join('; ')}. ${undo ? 'Undo brings it back.' : 'Editing the old description back in does not bring it back.'}`] : []), ...(ignored ? [`Rows written under ${ignored.join(', ')} were ignored: the widget keeps its own. Change them with widget.data.`] : [])]};
}

// ---- The reference, from the language's own tables ----

export function widgetHelp({part} = {}) {
  const groups = new Map(); for (const [name, info] of Object.entries(PARTS)) groups.set(info.group, [...(groups.get(info.group) || []), name]);
  if (!part) return {help: [...[...groups].map(([group, names]) => `${group}: ${names.join(', ')}`), `Column types: ${Object.keys(TYPES).join(', ')}`, `Functions: ${Object.keys(FUNCTIONS).join(', ')}`, `Tones: ${TONES.join(', ')}`, 'One of them: widget.help with its name.'].join('\n')};
  const key = String(part).trim().toLowerCase(), out = [];
  if (Object.hasOwn(PARTS, key)) { const {form, what, clauses, example} = PARTS[key]; out.push(form, what, ...(clauses.length ? [`Then any of: ${clauses.map(c => CLAUSES[c]).join('; ')}`] : []), `Example: ${example}`); }
  if (Object.hasOwn(TYPES, key)) out.push(`${key} column or value: ${TYPES[key].what}`, `Example: ${TYPES[key].example}`);
  if (Object.hasOwn(FUNCTIONS, key)) out.push(FUNCTIONS[key]);
  if (Object.hasOwn(CLAUSES, key)) out.push(CLAUSES[key], `Taken by: ${Object.entries(PARTS).filter(([, i]) => i.clauses.includes(key)).map(([n]) => n).join(', ')}`);
  if (Object.hasOwn(TOPICS, key)) out.push(TOPICS[key]);
  if (key === 'types') out.push(...Object.entries(TYPES).map(([n, t]) => `${n}: ${t.what}. ${t.example}`));
  if (key === 'functions') out.push(...Object.values(FUNCTIONS));
  if (!out.length) throw storeError(404, `Nothing is named ${part}. Parts: ${Object.keys(PARTS).join(', ')}. Also types, functions, conditions, formulas, actions, options, labels, filter, or one of their names.`);
  return {help: out.join('\n')};
}
const CLAUSES = {where: 'where cond', sort: 'sort column (-column for largest first)', show: 'show a, b (those columns, in that order)', fixed: 'fixed (no adding, removing or reordering by hand)', by: 'by column', total: 'total a, b (their sums below, and beside each group)', search: 'search (a find field above; it filters what one person sees)',
  good: 'good when cond', warn: 'warn when cond', bad: 'bad when cond', of: 'of expr (the full amount)', open: 'open', as: 'as short'};

const CONDITIONS = 'done, not done, due < today, status != done, who = "Ana Bell", (a or b) and c, note = blank. A blank is never before or after anything. Inside a list\'s condition a name is that list\'s column, then the column of the row being worked out, then a single value: sum(sessions where subject = name, minutes).';
const FORMULAS = 'cost = price * count, or with a type when it should read as one: hours number h = minutes / 60. A condition can be a column: late = due < today and not done. Then "bad when late". Words: if(over, "Over", "Fine"). Functions: widget.help functions.';
const ACTIONS = 'button "Label" action; action. set x = expr. set L.column = expr where cond. toggle x. add L a | {expr} | c (cells in column order). remove L where cond. They run in order, each on what the one before left. Try one: widget press ID "Label", or widget.data with press.';
const TOPICS = {where: CONDITIONS, condition: CONDITIONS, conditions: CONDITIONS, blank: 'blank means nothing written: due = blank. In a row an empty cell stays blank unless its column has a start: status todo|doing = todo. There, the word blank in a row leaves it empty.',
  formula: FORMULAS, formulas: FORMULAS, columns: FORMULAS, action: ACTIONS, actions: ACTIONS, set: ACTIONS, add: ACTIONS, remove: ACTIONS, toggle: ACTIONS,
  options: 'status "to do"|doing|done:good. A tone after : colours one. = todo gives new rows a start. people.name offers the names in the list people.',
  label: 'due_date shows as "Due date". For other words: due date "Hand in by", or table tasks "This week".',
  filter: 'person all|Ana|Bo, then segments person and table tasks where person = all or who = person. Or search on the table for a find field.'};
TOPICS.labels = TOPICS.label;

const TOOLS = {'widget.make': makeWidget, 'widget.read': readWidget, 'widget.data': changeWidgetData, 'widget.edit': editWidget, 'widget.save': saveWidget, 'widget.library': widgetLibrary, 'widget.help': (_config, input) => widgetHelp(input)};
export const isWidgetTool = name => Object.hasOwn(TOOLS, name);
export async function dispatchWidgetTool(config, name, input) {
  const out = await TOOLS[name](config, input);
  if (Array.isArray(out.notes) && !out.notes.length) delete out.notes;
  return out;
}
