// The widget toolkit (docs/WIDGETS.md): make, read, change and save widgets, and the workspace's library of them.
// Library widgets are plain text files, <boards>/.tinka/widgets/<name>.txt, that a person can read and edit.
import {mkdir, readdir, readFile, rename, unlink, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {applyOperation, getItemSnapshot} from './workspace.mjs';
import {readDescription, reading} from './widget-state.mjs';
import {storeError, workspaceRoot} from './store.mjs';
import {FUNCTIONS, PARTS, TONES, TYPES, cell, compile, findDef, mistakes} from '../public/widget-language.js';
import {applyChanges, asForm, dataText, eachDef, fitOf, outline, pressChanges, readAt, startingData, unlike, widgetOf, widgetSize, withData, SIZE} from '../public/widget-data.js';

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
const several = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
/**
 * Saves a widget on a board (or a description, as written) under a name. What is saved is the form: the description, the
 * values its lines start with, and what it marks `kept`. What somebody filled in is left out unless `rows` asks for it.
 */
export async function saveWidget(config, {itemId, widget, name, rows, replace}) {
  const clean = named(name), exists = (await libraryNames(config)).includes(clean);
  if (exists && !replace) throw storeError(409, `${clean} is already saved. Pass replace: true (CLI: --replace) to save over it; widgets already placed do not change.`);
  let text, uses, bare, whole, form;
  if (itemId) {
    const {item, spec, data} = await stored(config, itemId); uses = item.content.uses || {};
    const titled = spec.title ? spec : {...spec, text: `# ${item.title}\n${spec.text}`};
    form = asForm(titled, data); bare = form.text; text = rows ? withData(titled, data) : bare; if (rows) whole = data;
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
  // "project text = Office move": a start written into the line is the form's, so every copy has it. An agent that meant it for this one only reads so here.
  const starts = compile(text, {uses: then}).data.filter(d => d.kind === 'value' && d.value !== undefined && !d.kept && !['choice', 'check'].includes(d.type.t)).map(d => `${d.name} = ${cell(d.value)}`);
  const {kept = [], left = {rows: 0, values: 0}} = form && !rows ? form : {}, out = [left.rows && several(left.rows, 'row'), left.values && several(left.values, 'filled-in value')].filter(Boolean);
  return {saved: clean, ...(out.length || kept.length || starts.length ? {note: [starts.length ? `Every copy starts with ${starts.slice(0, 8).join(', ')}${starts.length > 8 ? ', …' : ''}, as its line says. What is only this one's goes on a "- " line below it.` : '', kept.length ? `Kept with the form: ${kept.join(', ')}.` : '', out.length ? `Left out: ${out.join(' and ')}. Mark a column or value kept if it belongs to the form; rows: true (CLI: --rows) saves everything.` : ''].filter(Boolean).join(' ')} : {})};
}

// ---- Widgets on boards ----

async function stored(config, itemId) {
  const item = await getItemSnapshot(config, itemId);
  if (!item) throw storeError(404, 'Item not found.');
  if (item.content?.kind !== 'widget') throw storeError(400, `${item.title} is not a widget.`);
  return {item, ...widgetOf(item.content)};
}
/** What an agent would only notice by looking: a table wider than the card, something cut off, a figure nobody can name. */
function notesOn(spec, size, data = startingData(spec), cards = []) {
  const notes = [], needs = widgetSize(spec, data).width, {cut, scrolls, empty} = fitOf(spec, data, size.width), most = SIZE.max + SIZE.cardPad.x, narrow = size.width < needs - 20;
  if (narrow) notes.push(`${size.width} wide is narrower than it wants (${needs}).${size.own === undefined ? '' : size.own ? ' Something stands to its right; it widens with its next change once there is room.' : ' That width was set, so it stays; fit: true (CLI: --fit) lets fribblr set it.'}`);
  if (scrolls.length) notes.push(`Scrolls sideways at ${size.width} wide: ${scrolls.join(', ')}.${narrow && needs < most ? '' : ` A card is at most ${most} wide; "show a, b" picks columns.`}`);
  if (cut.length) notes.push(`Cut off at ${size.width} wide: ${cut.slice(0, 6).join(', ')}. Split the row, shorten the words, or give it more width.`);
  const short = cards.find(card => card.height < card.needs - 2); if (short) notes.push(`The card is ${Math.round(short.height)} high and needs ${short.needs}: the rest scrolls inside it. ${short.tall ? 'Move what is below it, then edit with fit: true (CLI: --fit).' : 'That height was set, so it stays; fit: true (CLI: --fit) lets fribblr set it.'}`);
  if (empty > 120) notes.push(`The first tab leaves ${empty} px empty: a card with tabs is as tall as its tallest tab. A fold for the long part takes only the room it needs.`);
  const bare = unnamed(spec.view); if (bare.length) notes.push(`A figure without a name: ${bare.join(', ')}. Add "Label" after it.`);
  for (const path of spec.unsure || []) { const {columns} = findDef(spec, path), worked = columns.filter(c => c.formula !== undefined).map(c => c.name).join(', '); notes.push(`${path}: a blank cell stands where ${worked} would be, but worked-out columns take no cell, so it was read as ${columns.find((c, i) => c.formula === undefined && columns.slice(0, i).some(b => b.formula !== undefined))?.name}. If that is wrong, leave the cell out.`); }
  if (!/^---$/m.test(spec.text)) notes.push('No view after ---, so each list and value shows as its usual part.');
  return notes;
}
const unnamed = nodes => nodes.flatMap(node => node.part === 'stat' && !node.label && !node.labelled ? ['stat'] : node.part === 'use' ? [] : unnamed(node.children || []));
/** Reads a description as make would, and places nothing: its mistakes, or its size and what it would show. `press` tries one of its buttons too. */
export async function checkDescription(config, {widget, from, data, width, press, row}) {
  if (!!widget === !!from) throw storeError(400, 'Give widget (a description) or from (a saved name).');
  const text = from ? await librarySource(config, from) : widget, spec = readDescription(text, await usesOf(config, text)), given = reading(() => startingData(spec, data || {})), size = widgetSize(spec, given, width);
  const pressed = press === undefined ? null : reading(() => { const {changes, idle} = pressChanges(spec, given, press, row), done = applyChanges(spec, given, changes); return said(spec, given, done, idle); });
  return {reads: 'yes; nothing was placed', size: `${size.width}×${size.height}`, shows: outline(spec, given, {rows: 3}), notes: notesOn(spec, size, given), ...(pressed ? {changes: pressed} : {})};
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
  const {cards = [], ...result} = made.result;
  return {revision: made.revision, result, itemId: result.itemId, size: `${width ?? size.width}×${height ?? size.height}`, shows: outline(spec, given, {rows: 3}), notes: notesOn(spec, {width: width ?? size.width}, given, cards)};
}
export async function readWidget(config, {itemId, what = 'data', list, where}) {
  const {item, spec, data} = await stored(config, itemId);
  if (where && !list) throw storeError(400, 'where needs its list.');
  const part = {data: () => reading(() => dataText(spec, data, {list, where})), description: () => spec.text, outline: () => outline(spec, data)};
  return {title: item.title, ...(what === 'all' ? {description: part.description(), data: part.data()} : {[what]: part[what]()})};
}
/** set: {path: value}; add: {list: [row, …]}; remove: [path, …]; move: {path: before row id or null}; press: a button's label, pressed after the rest; row: which row's, for one on every row. */
export async function changeWidgetData(config, {itemId, set = {}, add = {}, remove = [], move = {}, press, row}) {
  const changes = [...Object.entries(set).map(([at, value]) => ({set: at, value: typeof value === 'string' && value.trim() === 'blank' ? null : value})),
    ...Object.entries(add).flatMap(([list, rows]) => (Array.isArray(rows) ? rows : [rows]).map(row => ({add: list, row}))),
    ...Object.entries(move).map(([at, before]) => ({move: at, before})), ...remove.map(at => ({remove: at}))];
  if (!changes.length && press === undefined) throw storeError(400, 'Nothing to change. Give set, add, remove, move or press.');
  if (row !== undefined && press === undefined) throw storeError(400, 'row says where a button is pressed; give press too.');
  let before, idle = [];
  if (press !== undefined) {
    before = await stored(config, itemId); const {spec, data} = before;
    // What a person's press sends: every change of the button in one write, so one undo takes it back.
    const pressed = reading(() => pressChanges(spec, changes.length ? applyChanges(spec, data, changes).data : data, press, row)); idle = pressed.idle;
    changes.push(...pressed.changes);
    if (!changes.length) return {changed: 0, changes: said(spec, data, {data, inverse: []}, idle)};
  }
  const done = await applyOperation(config, {type: 'updateWidget', itemId, changes});
  return {revision: done.revision, changed: done.result.inverse.changes.length, ...(done.result.added ? {added: done.result.added.join(', ')} : {}), ...(press === undefined ? {} : {changes: said(before.spec, before.data, {data: (await stored(config, itemId)).data, inverse: done.result.inverse.changes}, idle)})};
}
/** What a press did, a line each, from the changes that would take it back; each row by its id and its words. `idle`: the actions that found nothing to do. */
function said(spec, before, {data, inverse}, idle = []) {
  const say = v => typeof v === 'boolean' ? v ? 'yes' : 'no' : cell(v) || '(blank)', lists = new Map(eachDef(spec).filter(({def}) => def.kind === 'list').map(({def, path: at}) => [at, def]));
  const find = (from, at) => { const cut = at.lastIndexOf('.'), def = lists.get(at.slice(0, cut)); return def && {def, row: readAt(from, at.slice(0, cut))?.find(r => r.id === at.slice(cut + 1))}; };
  const name = at => { const {def, row} = find(before, at) || {}, lead = row && def.columns.find(c => !c.expr && ['text', 'long', 'choice'].includes(c.type.t) && row[c.name]); return lead ? ` (${cell(row[lead.name]).slice(0, 40)})` : ''; };
  const cells = (def, row) => { const text = def && row ? def.columns.filter(c => !c.expr).map(c => cell(row[c.name])).join(' | ').replace(/(?: \| )+$/, '') : ''; return text ? `: ${text.slice(0, 120)}` : ''; };
  const lines = [...inverse].reverse().map(c => {
    if (c.set !== undefined) { const at = c.set.slice(0, c.set.lastIndexOf('.')), of = at && find(before, at) ? name(at) : ''; return 'was' in c ? `${c.set}${of}: ${say(c.value)} → ${say(c.was)}` : `${c.set} changed`; }
    if (c.remove !== undefined) { const {def, row} = find(data, c.remove) || {}; return `added ${c.remove}${cells(def, row)}`; }
    return c.add !== undefined ? `removed ${c.add}.${c.id}${cells(lists.get(c.add), c.row)}` : `moved ${c.move}${name(c.move)}`;
  });
  const none = idle.map(action => `no row fits: ${action}`);
  if (!lines.length && !none.length) return ['Nothing: it already was as the button makes it.'];
  return [...(lines.length ? [] : ['Nothing changed.']), ...lines.slice(0, 40), ...(lines.length > 40 ? [`… ${lines.length - 40} more`] : []), ...none];
}
/** The saved widgets in use here that read differently in the library now, those inside them included. */
async function newerParts(config, text, have) {
  const out = [];
  for (const name of new Set([...usedNames(text), ...Object.keys(have)])) if (have[name] !== undefined) { const now = await librarySource(config, name).catch(error => { if (error.status === 404) return null; throw error; }); if (now !== null && now.trim() !== have[name].trim()) out.push(name); }
  return out;
}
/** `undo` asks for the change that takes the edit back too (the page's own undo sends it). `refresh` takes the saved widgets it uses as the library has them now; the data stays. */
export async function editWidget(config, {itemId, widget, replace, title, undo, refresh, fit}) {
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
  if (text === undefined && refresh) text = spec.text;
  if (text === undefined && title === undefined && !fit) throw storeError(400, 'Give widget, replace, title, refresh or fit.');
  const have = item.content.uses || {}, gone = refresh ? Object.fromEntries((await Promise.all(Object.keys(have).map(async name => [name, (await libraryNames(config)).includes(named(name)) ? null : have[name]]))).filter(([, text]) => text !== null)) : have;
  const done = await applyOperation(config, {type: 'updateWidget', itemId, ...(title === undefined ? {} : {title}), ...(fit ? {fit} : {}),
    ...(text === undefined ? {} : {widget: text, uses: await usesOf(config, text, gone)})});
  const now = await stored(config, itemId), {lost, ignored, cards = []} = done.result, newer = await newerParts(config, now.spec.text, now.item.content.uses || {});
  const widest = cards.toSorted((a, b) => a.width - b.width)[0];
  return {revision: done.revision, ...(fit && cards.length ? {size: cards.map(c => `${Math.round(c.width)} × ${Math.round(c.height)}`).join(', ')} : {}), ...(text === undefined && fit ? {} : {shows: outline(now.spec, now.data, {rows: 3})}),
    ...(undo ? {undo: done.result.inverse} : {}),
    // Putting the old description back brings none of it back; only the change in `undo` does.
    notes: [...(lost ? [`Cleared, as the new description has no place for it: ${lost.join('; ')}. ${undo ? 'Undo brings it back.' : 'Editing the old description back in does not bring it back.'}`] : []), ...(ignored ? [`Rows written under ${ignored.join(', ')} were ignored: the widget keeps its own. Change them with widget.data (CLI: widget set, add, remove).`] : []),
      ...(newer.length ? [`The library now has another version of ${newer.join(', ')}. This widget keeps the one it has; refresh: true (CLI: --refresh) takes the library's and keeps the data.`] : []),
      ...((text !== undefined || fit) && widest ? notesOn(now.spec, widest, now.data, cards) : [])]};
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
const CLAUSES = {where: 'where cond', sort: 'sort column (-column for largest first; sort done, due for several)', show: 'show a, b (those columns, in that order)', fixed: 'fixed (no adding, removing or reordering by hand)', by: 'by column', total: 'total a, b (their sums below, and beside each group)', search: 'search (a find field above; it filters what one person sees)',
  good: 'good when cond', warn: 'warn when cond', bad: 'bad when cond', of: 'of expr (the full amount)', open: 'open', as: 'as short'};

const CONDITIONS = 'done, not done, due < today, status != done, who = "Ana Bell", (a or b) and c, note = blank. A blank is never before or after anything. Inside a list\'s condition a name is that list\'s column, then the column of the row being worked out, then a single value: sum(sessions where subject = name, minutes).';
const FORMULAS = 'cost = price * count, or with a type when it should read as one: hours number h = minutes / 60. Spans: due + 1 month, start + 30 minutes, now - started > 2 hours. A condition can be a column: late = due < today and not done. Then "bad when late". Words: if(over, "Over", "Fine"). Functions: widget.help functions.';
const ACTIONS = 'button "Label" action; action. set x = expr. set L.column = expr where cond. toggle x. add L a | {expr} | c (cells in column order); add past today | {habits.name} where habits.done adds one row for each such habit. remove L where cond. Every condition and value reads the data as it was before the press, so the order does not matter. To carry a result along, set a single value to it first: after set current = due, the actions after it read the new current. A value set to a plain word, number or blank is only being reset: the others still read what was in it. Indented under a table, list or board a button is on every row: there set level = 1 and remove are about that row, and "when cond" before the actions shows it on some. Try one: widget press ID "Label" (and the row: tasks.r2), or widget check --press "Label" on a description.';
const TOPICS = {where: CONDITIONS, condition: CONDITIONS, conditions: CONDITIONS, blank: 'blank means nothing written: due = blank. In a row an empty cell stays blank unless its column has a start: status todo|doing = todo. There, the word blank in a row leaves it empty.',
  formula: FORMULAS, formulas: FORMULAS, columns: FORMULAS, action: ACTIONS, actions: ACTIONS, set: ACTIONS, add: ACTIONS, remove: ACTIONS, toggle: ACTIONS,
  now: 'now is this minute. set started = now writes it in a datetime, a time or a date. now - started is the minutes since; what reads now is right each minute, and what reads today from midnight on, on a board left open. now is kept as written by a button; in a formula it is always this minute.',
  this: 'this.start is the row the column or button belongs to, inside a sum over the same list: count(blocks where start < this.end and end > this.start) > 1 marks an overlap.',
  when: 'when cond, at the end of any part: it is there only then. On a button it comes before the actions: button "Chase" when late set asked = today.',
  kept: 'kept on a column or value (day kept, limit number kept = 6): it belongs to the form. A saved copy has the rows of a list with a kept column, with those cells alone, and a date there as days from today. After a whole list, days(name, hours number) kept, all of its rows. Everything else starts empty or at its = start.',
  options: 'status "to do"|doing|done:good. A tone after : colours one. = todo gives new rows a start. people.name offers the names in the list people.',
  label: 'due_date shows as "Due date". For other words: due date "Hand in by", or table tasks "This week". A label can hold a value: score 1..5 "{option_a}".',
  filter: 'person all|Ana|Bo, then segments person and table tasks where person = all or who = person. Or search on the table for a find field.'};
TOPICS.width = TOPICS.size = 'A card is as large as what is in it: it grows with its rows, and a changed description takes the width it wants, up to what stands beside or below it. A width or height you give (--width), or a person sets, stays until widget edit ID --fit, or "Fit card to content" on the card, gives it back. In less room a row goes on on the next line, texts wrap, and a table, list, timeline or board scrolls sideways in its place, its edge faded. The answer to make and edit says what scrolls or is cut.';
TOPICS.labels = TOPICS.label; TOPICS.form = TOPICS.kept;

const TOOLS = {'widget.check': checkDescription, 'widget.make': makeWidget, 'widget.read': readWidget, 'widget.data': changeWidgetData, 'widget.edit': editWidget, 'widget.save': saveWidget, 'widget.library': widgetLibrary, 'widget.help': (_config, input) => widgetHelp(input)};
export const isWidgetTool = name => Object.hasOwn(TOOLS, name);
export async function dispatchWidgetTool(config, name, input) {
  const out = await TOOLS[name](config, input);
  if (Array.isArray(out.notes) && !out.notes.length) delete out.notes;
  return out;
}
