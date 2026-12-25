// A widget's data: starting values, field-level changes, compact text for agents, and the size its card takes.
// Used by the server and the page alike (no DOM), beside widget-language.js.
//
// Data is plain JSON on the item: {tasks: [{id: "r1", name: "…"}], budget: 1200, before: {items: […]}}. Rows have
// short ids, so a change names one cell ("tasks.r2.status") and two writers only meet when they change the same one.
import {compile, findDef, initialValue, fullRow, parseRow, toValue, show, cell, scopeOf, rowsOf, rowValue, overRows, order, words, optionsOf, run, holds, sayWords, Mistake} from "./widget-language.js";

const clone = value => structuredClone(value);
const refuse = message => { throw new Mistake(message); };
const container = (data, path, make = false) => {
  const parts = path.split("."); let at = data;
  for (const part of parts.slice(0, -1)) { if (!at[part] && make) at[part] = {}; at = at?.[part]; }
  return [at, parts.at(-1)];
};
export const readAt = (data, path) => path.split(".").reduce((at, key) => at?.[key], data);
export function nextId(rows, offset = 0) { return `r${rows.reduce((n, row) => Math.max(n, /^r(\d+)$/.test(row.id) ? Number(row.id.slice(1)) : 0), 0) + 1 + offset}`; }

/** Every list and value with its path, used widgets included. */
export function eachDef(spec, prefix = "") {
  return spec.data.flatMap(def => def.kind === "widget" ? eachDef(def.spec, `${prefix}${def.name}.`) : [{def, path: prefix + def.name}]);
}
/** The data a new widget starts with: its rows and defaults, then what the caller gives by name. */
export function startingData(spec, given = {}) {
  const data = {};
  const seedsOf = (s, prefix = "") => ({...Object.assign({}, ...s.data.filter(d => d.kind === "widget").map(d => seedsOf(d.spec, `${prefix}${d.name}.`))),
    ...Object.fromEntries(Object.entries(s.seeds).map(([path, value]) => [prefix + path, value]))});
  const seeds = seedsOf(spec);
  for (const {def, path} of eachDef(spec)) {
    if (def.kind === "formula") continue;
    const [at, key] = container(data, path, true), handed = readAt(given, path) ?? given[path];
    if (def.kind === "value") at[key] = handed !== undefined ? named(path, () => toValue(def.type, handed)) : seeds[path] ?? initialValue(def);
    else at[key] = (handed !== undefined ? rowsFrom(def, path, handed) : seeds[path] || []).map((row, i) => ({id: `r${i + 1}`, ...fullRow(def, row)}));
  }
  const known = eachDef(spec).filter(({def}) => def.kind !== "formula").map(({path}) => path);
  const walk = (value, prefix) => { for (const key of Object.keys(value || {})) { const path = prefix + key; if (known.includes(path)) continue; if (known.some(k => k.startsWith(`${path}.`)) && typeof value[key] === "object") walk(value[key], `${path}.`); else refuse(`Nothing here is named ${path}. It holds: ${known.join(", ")}.`); } };
  walk(given, "");
  return data;
}
const named = (path, action) => { try { return action(); } catch (error) { if (error instanceof Mistake && !error.message.startsWith(`${path}: `)) error.message = `${path}: ${error.message}`; throw error; } };
function rowsFrom(def, path, input) {
  const list = Array.isArray(input) ? input : String(input).split("\n").map(s => s.trim().replace(/^[-*]\s+/, "")).filter(Boolean);
  if (list.length > 2000) refuse(`${path}: at most 2000 rows.`);
  return list.map((row, i) => { try { return parseRow(def, row); } catch (error) { if (error instanceof Mistake) error.message = `${path} row ${i + 1}: ${error.message}`; throw error; } });
}
/** The description with its data written in as starting rows and values, for the library. */
export function withData(spec, data) {
  const [head, ...tail] = spec.text.split(/^---$/m), lines = head.trim().split("\n"), own = [], nested = [];
  for (const line of lines) {
    own.push(line);
    const def = spec.data.find(d => d.kind === "list" && new RegExp(`^${d.name}\\s*\\(`, "u").test(line));
    if (def) own.push(...rowLines(def, data[def.name]));
  }
  for (const {def, path} of eachDef(spec)) {
    const now = readAt(data, path);
    if (def.kind === "value") { if (JSON.stringify(now) !== JSON.stringify(initialValue(def))) nested.push(`${path} = ${cell(now)}`); }
    else if (def.kind === "list" && path.includes(".") && now?.length) nested.push(path, ...rowLines(def, now));
  }
  return [...own, ...nested, ...(tail.length ? ["---", tail.join("---").trim()] : [])].join("\n");
}
const rowLines = (def, rows = []) => rows.map(row => `- ${def.columns.filter(c => !c.expr).map(c => cell(row[c.name])).join(" | ").replace(/(?: \| )+$/, "")}`.trimEnd());
/** After the description changes: what still fits is kept, new columns get their defaults, a renamed column keeps its values. */
export function carryData(spec, before, old) {
  const data = {}, fresh = startingData(spec), lost = [];
  for (const {def, path} of eachDef(spec)) {
    if (def.kind === "formula") continue;
    const [at, key] = container(data, path, true), was = def.kind === "list" && old ? findDef(old, path) : null;
    const prior = readAt(before, path);
    // A column that took the place of one that went is that column renamed.
    const from = name => { const i = def.columns.findIndex(c => c.name === name), o = was?.columns?.[i]; return was?.kind === "list" && o && !o.expr && !was.columns.some(c => c.name === name) && !def.columns.some(c => c.name === o.name) ? o.name : name; };
    const keep = (type, value, fallback, name) => { try { return toValue(type, value); } catch (error) { if (!(error instanceof Mistake)) throw error; if (lost.length < 8) lost.push(`${name}: ${show(value)}`); return fallback; } };
    if (prior === undefined || (def.kind === "list") !== (Array.isArray(prior) && prior.every(r => r && typeof r === "object"))) { at[key] = readAt(fresh, path); continue; }
    at[key] = def.kind === "value" ? keep(def.type, prior, initialValue(def), path)
      : prior.map(row => ({id: row.id, ...Object.fromEntries(def.columns.filter(c => !c.expr).map(c => [c, row[from(c.name)]]).map(([c, value]) => [c.name, value === undefined ? initialValue(c) : keep(c.type, value, initialValue(c), `${path}.${row.id}.${c.name}`)]))}));
  }
  if (before?.$open) data.$open = clone(before.$open);
  return {data, lost};
}

// ---- Changes. {set: path, value} · {add: list, row, before?} · {remove: "list.r2"} · {move: "list.r2", before: "r4"|null} ----

function rowAt(spec, data, path) {
  const cut = path.lastIndexOf("."), list = path.slice(0, cut), id = path.slice(cut + 1), def = findDef(spec, list);
  if (def?.kind !== "list") return null;
  const rows = readAt(data, list), index = rows.findIndex(row => row.id === id);
  return {def, list, rows, index, id};
}
const listPaths = spec => eachDef(spec).filter(({def}) => def.kind === "list").map(({path}) => path);
const needRow = (hit, path) => { if (!hit) refuse(`${path} is not a row. Name it list.id, such as tasks.r2.`); if (hit.index < 0) refuse(`${hit.list} has no row ${hit.id}.${hit.rows.length ? ` Its rows: ${hit.rows.slice(0, 30).map(r => r.id).join(", ")}${hit.rows.length > 30 ? ", …" : ""}.` : " It is empty."}`); return hit; };

/**
 * Applies changes in order to a copy. Returns {data, inverse, added}. `lenient` skips a change whose row has gone or whose
 * value moved on since (an undo, or a click on a row somebody just removed) instead of refusing.
 */
export function applyChanges(spec, before, changes, {lenient = false} = {}) {
  const data = clone(before), inverse = [], added = [];
  for (const change of changes) {
    try { one(change); } catch (error) { if (!(lenient && error instanceof Mistake)) throw error; }
  }
  return {data, inverse, added};
  function one(change) {
    if (change.set !== undefined) {
      const path = String(change.set);
      if (path.startsWith("$open.")) { const key = path.slice(6); data.$open ||= {}; data.$open[key] = !!change.value; return; }
      const def = findDef(spec, path);
      if (def?.kind === "value") {
        const [at, key] = container(data, path), old = at[key], value = named(path, () => toValue(def.type, change.value));
        write(at, key, old, value, change, path); return;
      }
      if (def?.kind === "list") {
        const [at, key] = container(data, path), old = at[key];
        const rows = change.rows || rowsFrom(def, path, change.value).map((row, i) => ({id: `r${i + 1}`, ...fullRow(def, row)}));
        inverse.unshift({set: path, rows: old}); at[key] = clone(rows); return;
      }
      if (def?.kind === "formula") refuse(`${path} is worked out; change what it is made of.`);
      const cut = path.lastIndexOf("."), hit = cut > 0 ? rowAt(spec, data, path.slice(0, cut)) : null;
      if (!hit) refuse(`Nothing here is named ${path}. Set ${[...eachDef(spec).filter(({def}) => def.kind === "value").map(({path}) => path), ...listPaths(spec).map(l => `${l}.r1.${findDef(spec, l).columns[0].name}`)].slice(0, 12).join(", ")}.`);
      needRow(hit, path.slice(0, cut));
      const name = path.slice(cut + 1), column = hit.def.columns.find(c => c.name === name);
      if (!column) refuse(`${hit.list} has no column ${name}. Its columns: ${hit.def.columns.filter(c => !c.expr).map(c => c.name).join(", ")}.`);
      if (column.expr) refuse(`${path} is worked out; change what it is made of.`);
      const row = hit.rows[hit.index];
      write(row, name, row[name], named(path, () => toValue(column.type, change.value)), change, path);
    } else if (change.add !== undefined) {
      const path = String(change.add), def = findDef(spec, path);
      if (def?.kind !== "list") refuse(`${path} is not a list. Lists here: ${listPaths(spec).join(", ") || "none"}.`);
      const rows = readAt(data, path);
      if (rows.length >= 2000) refuse(`${path} is full (2000 rows).`);
      const row = {id: change.id && !rows.some(r => r.id === change.id) && /^r\d+$/.test(change.id) ? change.id : nextId(rows), ...fullRow(def, named(path, () => parseRow(def, change.row ?? "")))};
      const at = change.before ? rows.findIndex(r => r.id === change.before) : -1;
      rows.splice(at < 0 ? rows.length : at, 0, row);
      added.push(`${path}.${row.id}`); inverse.unshift({remove: `${path}.${row.id}`});
    } else if (change.remove !== undefined) {
      const path = String(change.remove), hit = needRow(rowAt(spec, data, path), path), [row] = hit.rows.splice(hit.index, 1), {id, ...cells} = row;
      inverse.unshift({add: hit.list, row: cells, id, before: hit.rows[hit.index]?.id ?? null});
    } else if (change.move !== undefined) {
      const path = String(change.move), hit = needRow(rowAt(spec, data, path), path), after = hit.rows[hit.index + 1]?.id ?? null;
      if (change.before === hit.id) return;
      if (change.before && !hit.rows.some(r => r.id === change.before)) refuse(`${hit.list} has no row ${change.before}.`);
      const [row] = hit.rows.splice(hit.index, 1), at = change.before ? hit.rows.findIndex(r => r.id === change.before) : hit.rows.length;
      hit.rows.splice(at, 0, row); inverse.unshift({move: path, before: after});
    } else refuse("A change is set, add, remove or move.");
  }
  function write(at, key, old, value, change, path) {
    if (Object.hasOwn(change, "was") && JSON.stringify(old ?? null) !== JSON.stringify(change.was ?? null)) return;   // somebody changed it since: an undo leaves theirs
    if (JSON.stringify(old) === JSON.stringify(value)) return;
    at[key] = value; inverse.unshift({set: path, value: old, was: value});
  }
}
/** What pressing a button changes, as changes. */
export function actionChanges(spec, data, actions) {
  let now = data; const all = [];
  for (const action of actions) {
    const scope = scopeOf(spec, now), changes = [];
    if (action.do === "set" && !action.list) changes.push({set: action.path, value: run(action.expr, scope)});
    else if (action.do === "set") { const def = findDef(spec, action.list); for (const {row} of rowsOf(scope, action.list, action)) changes.push({set: `${action.list}.${row.id}.${action.column}`, value: run(action.expr, {...scope, rows: [{$def: def, $row: row}]})}); }
    else if (action.do === "remove") for (const {row} of rowsOf(scope, action.list, action)) changes.push({remove: `${action.list}.${row.id}`});
    else if (action.do === "add") {
      const row = Object.fromEntries(Object.entries(action.row).map(([key, value]) => {
        if (!value?.words) return [key, value];
        const only = value.words.filter(w => typeof w !== "string" || w.trim()); return [key, only.length === 1 && typeof only[0] !== "string" ? run(only[0], scope) : sayWords(value.words, scope)];
      }));
      changes.push({add: action.list, row, id: nextId(readAt(now, action.list))});
    }
    all.push(...changes);
    if (changes.length) now = applyChanges(spec, now, changes, {lenient: true}).data;
  }
  return all;
}

// ---- Reading back, compactly ----

/** The data as an agent reads it: one line a row, worked-out columns last after "=". */
export function dataText(spec, data, {list, where, limit = 200} = {}) {
  const scope = scopeOf(spec, data), out = [];
  for (const {def, path} of eachDef(spec)) {
    if (list && path !== list) continue;
    if (def.kind === "list") {
      const own = def.columns.filter(c => !c.expr), worked = def.columns.filter(c => c.expr);
      const cond = where && list ? compileWhere(spec, path, where) : null, rows = rowsOf(scope, path, {where: cond});
      out.push(`${path}(id | ${own.map(c => c.name).join(" | ")}${worked.length ? ` | ${worked.map(c => `=${c.name}`).join(" | ")}` : ""})${rows.length ? "" : " no rows"}`);
      for (const {row} of rows.slice(0, limit)) out.push([row.id, ...own.map(c => cell(row[c.name])), ...worked.map(c => cell(tidy(rowValue(def, c, row, scope))))].join(" | ").replace(/(?: \| )+$/, ""));
      if (rows.length > limit) out.push(`… ${rows.length - limit} more (narrow with where)`);
    } else out.push(`${path} ${def.kind === "formula" ? "worked out as" : "="} ${cell(def.kind === "formula" ? tidy(pathValue(spec, data, path)) : readAt(data, path)) || "(blank)"}`);
  }
  if (list && !out.length) refuse(`${list} is not here. It holds: ${eachDef(spec).map(({path}) => path).join(", ")}.`);
  return out.join("\n");
}
const tidy = v => typeof v === "number" ? Math.round(v * 100) / 100 : v;
export const pathValue = (spec, data, path) => run({at: {path}, name: path, word: path}, scopeOf(spec, data));
// A condition given on its own is checked as it would be on a part.
function compileWhere(spec, path, where) {
  const probe = compile(`${specText(spec, path)}\n---\ntable ${path.split(".").at(-1)} where ${where}`);
  if (probe.errors.length) refuse(`where: ${probe.errors[0].message}`);
  return probe.view[0].where;
}
const specText = (spec, path) => { const parts = path.split("."); let at = spec; for (const p of parts.slice(0, -1)) at = at.data.find(d => d.name === p).spec; return at.text.split(/^---$/m)[0].trim(); };

// ---- Size and outline: what the card holds, worked out without a browser ----
// The numbers here are widget.css's: a part's height is fixed there, so the card can be made the right size at once.

export const SIZE = {gap: 14, control: 32, row: 34, head: 26, line: 20, label: 16, stat: 52, progress: 32, heading: 24, search: 40, group: 30, bar: 26, plot: 116, chartHead: 22, cardPad: {x: 28, y: 54}, min: 260, max: 1040};
const CHAR = 7.05;   // IBM Plex Sans at 13.5 px, on average
const wide = text => [...String(text)].reduce((n, c) => n + (/[\u1100-\uffdc]|\p{Extended_Pictographic}/u.test(c) ? 13.5 : /[MW@%mw]/.test(c) ? 10.5 : /[iljtf.,:;'|! ]/.test(c) ? 4 : CHAR), 0);
const linesOf = (text, width) => String(text ?? "").split("\n").reduce((n, line) => {
  let at = 0, count = 1; for (const word of line.split(/(?<=\s)/)) { const w = wide(word); if (at && at + w > width) { count++; at = 0; } at += w; while (at > width) { count++; at -= width; } } return n + count;
}, 0);
/** A column's width: [preferred, smallest, how much it takes of spare room]. */
export function columnWidth(column, scope) {
  const {t} = column.type, head = wide(column.label) * .9 + 14;
  if (column.type.bar) return {width: Math.ceil(Math.max(head, 112)), grow: 0};
  const base = {check: [34, 0], time: [66, 0], link: [130, 1], number: [Math.max(72, column.expr ? 60 : 72), 0], date: [104, 0], rating: [(column.type.max || 5) * 18 + 10, 0], tags: [150, 1], long: [220, 3], text: [150, 2], any: [80, 0],
    choice: [Math.min(170, Math.max(76, ...optionsOf(column.type, scope).map(o => wide(o.value) + 40))), 0]}[t] || [100, 1];
  return {width: Math.ceil(Math.max(head, base[0])), grow: base[1]};
}
const digits = text => [...text].reduce((n, c) => n + (/\d/.test(c) ? 8.1 : wide(c)), 0);   // figures are all one width
const measured = new WeakMap();   // for one drawing: a scope is made anew for each
/** A column's width in this part: wide enough for the longest number it holds, its total included, and for most links. */
export function widthIn(node, column, scope) {
  const at = columnWidth(column, scope); if (column.type.bar || !["number", "link", "any"].includes(column.type.t)) return at;
  if (!measured.has(scope)) measured.set(scope, new Map());
  const known = measured.get(scope), key = `${node.list}.${column.name}`;
  if (!known.has(key)) known.set(key, Math.max(0, ...[...rowsOf(scope, node.list).map(({row}) => rowValue(node.def, column, row, scope)), ...(node.total?.includes(column.name) ? [totalOf(node, column, rowsOf(scope, node.list), scope).value] : [])].map(v => typeof v === "number" ? digits(show(tidy(v), column.type)) : column.type.t === "link" && v ? Math.min(180, wide(show(v, column.type)) + 24) : 0)));
  return {...at, width: Math.max(at.width, Math.ceil(known.get(key) + 18))};
}
// The board, the calendar and the timeline show the column they go by themselves. Groups do too, when every option has a
// group to move a row to; otherwise the column stays, so its value can still be changed by hand.
const hidesBy = node => !["table", "list"].includes(node.part) || everyGroup(node) && columnOf(node, node.by).type.t === "choice";
export const shownColumns = node => node.show ? node.show.map(name => node.def.columns.find(c => c.name === name)) : node.def.columns.filter(c => !(c.name === node.by && hidesBy(node)));
/** What a board's card says under its lead: words on lines of their own, then short things side by side. */
export const cardLines = rest => ({lines: rest.filter(c => ["text", "long", "any"].includes(c.type.t)), short: rest.filter(c => !["text", "long", "any"].includes(c.type.t))});
/** The column a compact row leads with, and its checkbox. */
export function leadOf(node) {
  const columns = shownColumns(node), lead = columns.find(c => ["text", "long"].includes(c.type.t) && !c.expr) || columns.find(c => c.type.t !== "check") || columns[0];
  const box = columns.find(c => c.type.t === "check" && !c.expr && c !== lead);
  return {lead, box, rest: columns.filter(c => c !== lead && c !== box)};
}
const GUTTER = {grip: 18, remove: 26, cell: 8};
export function tableWidths(node, scope, width) {
  const columns = shownColumns(node).map(column => ({column, ...widthIn(node, column, scope)})), edge = node.fixed ? 0 : GUTTER.grip + GUTTER.remove;
  const need = edge + columns.reduce((n, c) => n + c.width, 0);
  if (width === undefined) return {columns, need};
  const spare = Math.max(0, width - need), grow = columns.reduce((n, c) => n + c.grow, 0);
  return {columns: columns.map(c => ({...c, width: c.width + (grow ? spare * c.grow / grow : spare / columns.length)})), need};
}
export function widthOf(node, spec, scope) {
  const kids = () => node.children.map(c => widthOf(c, spec, scope));
  switch (node.part) {
    case "table": return tableWidths(node, scope).need;
    case "list": { const {lead, box, rest} = leadOf(node); return Math.max(300, (box ? 30 : 0) + 190 + rest.reduce((n, c) => n + widthIn(node, c, scope).width, 0) + (node.fixed ? 0 : 44)); }
    case "board": return Math.max(2, optionsOf(columnOf(node, node.by).type, scope).length) * 190 - 10;
    case "calendar": return 300;
    case "timeline": return 320;
    case "row": { const w = kids(); return w.reduce((n, x) => n + x, 0) + SIZE.gap * Math.max(0, w.length - 1); }
    case "tabs": return Math.max(node.children.reduce((n, c) => n + wide(c.label) + 26, 0), ...kids());
    case "column": case "tab": case "fold": return Math.max(180, ...kids());
    case "use": return Math.max(...node.def.spec.view.map(c => widthOf(c, node.def.spec, inner(scope, node))));
    case "chart": return 280;
    case "counter": return 156;
    case "stat": return Math.max(96, wide(node.label || "") * .9 + 16);
    case "progress": return 180;
    case "button": return wide(node.label) + 28;
    case "segments": return optionsOf(node.type, scope).reduce((n, o) => n + wide(o.value) + 22, 0) + (node.labelled ? wide(node.label) + 12 : 0);
    case "field": return node.type.t === "check" ? wide(node.label) + 34 : 150;
    case "text": case "note": case "heading": return Math.min(320, wide(sayWords(node.words, scope)) + 4);
    default: return 150;
  }
}
const columnOf = (node, name) => node.def.columns.find(c => c.name === name);

// ---- Groups, totals, search, row tones and charts: what they hold, for the drawing, the size and the outline alike ----

/** How wide a widget is when opened on its own. */
export const openedWidth = content => { const {spec, data} = widgetOf(content); return Math.max(560, Math.min(1100, widgetSize(spec, data).width)); };
/** A card grows with its rows until the next thing below it; from there its rows scroll inside it. The server and the page both use this. */
export function heightInRoom(others, card, wanted) {
  const below = others.filter(o => o !== card && o.id !== card.id && Number.isFinite(o.height) && o.x < card.x + card.width && o.x + o.width > card.x && o.y >= card.y + 120).map(o => o.y - 28);
  return Math.max(Math.min(wanted, 160), Math.min(wanted, ...below));
}
/** What a new row needs so that the part it is added in shows it: "status = todo and who = person" gives both. */
export function wantedBy(where, scope) {
  const out = {}, walk = e => {
    if (!e) return;
    if (e.op === "and") { walk(e.a); walk(e.b); return; }
    const column = x => x?.at?.column !== undefined && x.at.level === 0 ? x.at.column : null;
    if (e.op === "=") { const name = column(e.a) || column(e.b), other = column(e.a) ? e.b : e.a; if (name && !column(other)) try { out[name] = run(other, scope); } catch {} }
    else if (column(e)) out[column(e)] = true;
  };
  walk(where); return out;
}
// Every option has its group, empty ones too, where a row can be added or moved to it.
const everyGroup = node => { const by = node.by && columnOf(node, node.by); return !!by && !node.fixed && !by.expr && ["choice", "check"].includes(by.type.t); };
export const keyOf = value => value === null || value === undefined || value === "" ? "" : String(value);
const groupName = (column, value) => column.type.t === "check" ? value ? column.label : `Not ${column.label.toLowerCase()}` : keyOf(value) === "" ? "None" : show(typeof value === "number" ? tidy(value) : value, column.type);
/**
 * Rows gathered by a column's value: options in the order they are written, everything else in its own order (dates, times
 * and numbers rising, words by letter), blanks last. `kept` holds a row in the group it was in while its list is being used.
 */
export function groupsOf(node, scope, rows, {all = false, kept} = {}) {
  const by = columnOf(node, node.by), check = by.type.t === "check", options = check ? [{value: false}, {value: true}] : by.type.t === "choice" ? optionsOf(by.type, scope) : [];
  const groups = new Map(), group = value => { const key = keyOf(value); if (!groups.has(key)) groups.set(key, {key, value: key ? value : null, name: groupName(by, value), tone: options.find(o => o.value === value)?.tone, rows: []}); return groups.get(key); };
  const fits = value => !node.where || holds(node.where, {...scope, rows: [...scope.rows, {$def: node.def, $row: {...fullRow(node.def, {}), ...wantedBy(node.where, scope), [by.name]: value}}]});
  if (all) for (const o of options) if (fits(o.value)) group(o.value);
  for (const r of rows) { const value = kept?.has(r.row.id) ? kept.get(r.row.id) : rowValue(node.def, by, r.row, scope); group(check ? !!value : value).rows.push(r); }
  const place = g => { const i = options.findIndex(o => o.value === g.value); return i < 0 ? options.length : i; }, down = node.sort?.column === by.name && node.sort.desc ? -1 : 1;
  return [...groups.values()].sort((a, b) => !a.key || !b.key ? (a.key ? 0 : 1) - (b.key ? 0 : 1) : down * (place(a) - place(b) || order(a.value, b.value)));
}
/** The groups a table or list shows. */
export const partGroups = (node, scope, rows, options) => groupsOf(node, scope, rows, {all: everyGroup(node), ...options});
/** A column added up over rows, and how it reads. */
export function totalOf(node, column, rows, scope) {
  const value = rows.reduce((n, {row}) => n + (Number(rowValue(node.def, column, row, scope)) || 0), 0);
  return {value, text: show(tidy(value), {t: "number", unit: column.type.unit})};
}
/** The rows that hold every word typed, in any column shown. */
export function matching(node, scope, rows, typed) {
  const wanted = String(typed || "").toLowerCase().split(/\s+/).filter(Boolean); if (!wanted.length) return rows;
  const columns = [...new Set([...shownColumns(node), ...(node.by ? [columnOf(node, node.by)] : [])])];
  return rows.filter(({row}) => { const text = columns.map(c => { const v = rowValue(node.def, c, row, scope); return typeof v === "boolean" ? "" : `${show(v, c.type)} ${c.type.t === "link" ? v ?? "" : ""}`; }).join(" ").toLowerCase(); return wanted.every(w => text.includes(w)); });
}
/** The tone a row takes from "bad when …" on its list. */
export const rowTone = (node, row, scope) => node.tones?.find(t => holds(t.when, {...scope, rows: [...scope.rows, {$def: node.def, $row: row}]}))?.tone;
/** A chart's name, and its points in order: {line, points: [{name, value, tone}], more}. */
export function chartOf(node, scope) {
  const {expr} = node, by = columnOf(node, node.by), line = by.type.t === "date", counts = ["sum", "count"].includes(expr.fn);
  let points = groupsOf(node, scope, rowsOf(scope, expr.list, expr), {all: true}).map(g => ({...g, value: overRows(expr, g.rows, scope), at: g.value})).map(({rows, ...g}) => g);
  if (line) points = points.filter(p => p.key && p.value !== null);
  // Words have no order of their own: the largest first. Options, dates and numbers keep theirs.
  const free = ["text", "link"].includes(by.type.t) || !!by.type.from, most = free ? 12 : 40;
  if (free) points.sort((a, b) => (a.key ? 0 : 1) - (b.key ? 0 : 1) || (b.value ?? -Infinity) - (a.value ?? -Infinity));
  const more = line ? 0 : Math.max(0, points.length - most); if (more) points.length = most;
  const values = points.map(p => p.value ?? 0), low = Math.min(...values, ...(counts || !line ? [0] : [])), high = Math.max(...values, ...(counts || !line ? [0] : []));
  return {line, points, more, low, high, name: chartName(node), say: v => v === null ? "–" : show(tidy(v), {t: "number", unit: node.type.unit})};
}
function chartName(node) {
  if (node.label !== undefined) return node.label;
  const {fn, args: [arg]} = node.expr, column = arg?.at?.column && node.def.columns.find(c => c.name === arg.at.column), by = ` by ${columnOf(node, node.by).label.toLowerCase()}`;
  if (fn === "count") return node.def.label + by;
  const what = column ? column.label : words(fn), lead = {avg: "Average", min: "Lowest", max: "Highest"}[fn];
  return (lead && column ? `${lead} ${what.toLowerCase()}` : what) + by;
}
export const inner = (scope, node) => { const data = scope.data?.[node.name] || {}, s = {...scope, spec: node.def.spec, data, rows: []}; s.root = s; return s; };
/** The rows a part shows, in its order. */
export const shownRows = (node, scope) => rowsOf(scope, node.list, {where: node.where, sort: node.sort || (node.part === "timeline" ? {column: node.by} : null)});
// What a table or list has besides its rows: the find field, group headings, the lines that add a row, "No rows", the total.
function around(node, scope, any) {
  const groups = node.by ? partGroups(node, scope, shownRows(node, scope)).length : 0, adds = node.fixed ? 0 : groups && !columnOf(node, node.by).expr ? groups : 1;
  return (node.search ? SIZE.search : 0) + groups * SIZE.group + adds * SIZE.row + (node.fixed && !any ? SIZE.row : 0) + (node.total ? SIZE.row : 0);
}
function heightOf(node, spec, scope, width) {
  const stack = (list, s = spec, sc = scope, w = width) => list.reduce((n, c) => n + heightOf(c, s, sc, w), 0) + SIZE.gap * Math.max(0, list.length - 1);
  switch (node.part) {
    case "table": {
      const {columns} = tableWidths(node, scope, width);
      const rows = shownRows(node, scope).reduce((n, {row}) => n + Math.max(1, ...columns.map(({column, width: w}) => ["text", "long"].includes(column.type.t) ? linesOf(show(rowValue(node.def, column, row, scope)), w - 17) : 1)) * SIZE.line + (SIZE.row - SIZE.line), 0);
      return SIZE.head + rows + around(node, scope, rows);
    }
    case "list": {
      const {lead, box, rest} = leadOf(node), room = width - (box ? 30 : 0) - (node.fixed ? 0 : 44) - rest.reduce((n, c) => n + widthIn(node, c, scope).width, 0) - 17, rows = shownRows(node, scope);
      return rows.reduce((n, {row}) => n + linesOf(show(rowValue(node.def, lead, row, scope)), Math.max(80, room)) * SIZE.line + (SIZE.row - SIZE.line), 0) + around(node, scope, rows.length);
    }
    case "board": {
      const options = optionsOf(columnOf(node, node.by).type, scope), rows = shownRows(node, scope), w = (width + 10) / Math.max(1, options.length) - 10, {lead, rest} = leadOf(node), {lines, short} = cardLines(rest);
      const said = (c, row) => show(rowValue(node.def, c, row, scope), c.type);
      const tall = options.map(o => rows.filter(({row}) => row[node.by] === o.value).reduce((n, {row}) => n + linesOf(show(rowValue(node.def, lead, row, scope)), w - 52) * SIZE.line + 14 + lines.reduce((m, c) => m + (said(c, row) ? linesOf(said(c, row), (w - 28) * 1.1) * 18 : 0), 0) + (short.some(c => said(c, row)) ? 22 : 0) + 8, 0));
      return 30 + Math.max(60, ...tall) + (node.fixed ? 0 : SIZE.row) + 8;
    }
    case "calendar": return 34 + 22 + 6 * 34 + 8 + SIZE.head + SIZE.row * (node.fixed ? 2 : 3);
    case "timeline": return Math.max(1, shownRows(node, scope).length) * SIZE.row;
    case "row": {
      const kids = node.children, wants = kids.map(c => widthOf(c, spec, scope)), room = width - SIZE.gap * Math.max(0, kids.length - 1), total = wants.reduce((n, w) => n + w, 0) || 1;
      return Math.max(0, ...kids.map((c, i) => heightOf({...c, inRow: true}, spec, scope, room * wants[i] / total)));
    }
    case "column": case "tab": return stack(node.children);
    case "tabs": return SIZE.control + SIZE.gap + Math.max(0, ...node.children.map(c => heightOf(c, spec, scope, width)));
    case "fold": return 30 + (foldOpen(node, scope.data) ? 8 + stack(node.children) : 0);
    case "use": return (node.label ? SIZE.heading + 8 : 0) + stack(node.def.spec.view, node.def.spec, inner(scope, node));
    case "stat": return SIZE.stat;
    case "progress": return SIZE.progress;
    case "chart": { const {line, points, more, name} = chartOf(node, scope); return (name ? SIZE.chartHead : 0) + (!points.length ? SIZE.row : line ? SIZE.plot : points.length * SIZE.bar + (more ? SIZE.line : 0)); }
    case "heading": return SIZE.heading;
    case "divider": return 1;
    case "text": case "note": return linesOf(sayWords(node.words, scope), width) * SIZE.line;
    case "field": case "slider": case "counter": case "switch": case "segments": {
      const body = node.type.t === "long" ? Math.max(3, linesOf(scope.data?.[node.name] || "", width - 20)) * SIZE.line + 12 : SIZE.control;
      return (node.inRow || node.type.t === "long") && node.type.t !== "check" && !(node.part === "segments" && !node.labelled) ? body + SIZE.label + 4 : body;
    }
    default: return SIZE.control;
  }
}
export const foldKey = node => node.label;
export const foldOpen = (node, data) => data?.$open?.[foldKey(node)] ?? !!node.open;
/** The card size a widget takes: {width, height} of the placement. A width given is kept. */
export function widgetSize(spec, data, width) {
  const scope = scopeOf(spec, data), {x, y} = SIZE.cardPad;
  const inside = width ? width - x : Math.min(SIZE.max, Math.max(SIZE.min, ...spec.view.map(node => widthOf(node, spec, scope))));
  const height = spec.view.reduce((n, node) => n + heightOf(node, spec, scope, inside), 0) + SIZE.gap * Math.max(0, spec.view.length - 1);
  return {width: Math.ceil(inside) + x, height: Math.min(2400, Math.ceil(height) + y + 4)};
}

/** What the card shows, as text: an agent's look at its work without a browser. */
export function outline(spec, data, {rows: most = 5} = {}) {
  const out = [];
  const tone = (node, scope) => { const t = node.tones?.find(t => holds(t.when, scope)); return t ? ` [${t.tone}]` : ""; };
  const walk = (nodes, scope, pad) => { for (const node of nodes) {
    const say = line => out.push(pad + line);
    switch (node.part) {
      case "table": case "list": case "timeline": {
        const rows = shownRows(node, scope), columns = [...(node.part === "timeline" ? [columnOf(node, node.by)] : []), ...shownColumns(node)], all = (readAt(scope.data, node.list) || []).length;
        say(`${node.part} ${node.list}${node.labelled ? ` "${node.label}"` : ""}: ${rows.length}${rows.length === all ? "" : ` of ${all}`} row${all === 1 ? "" : "s"}; ${columns.map(c => c.name).join(" | ")}`);
        const line = (row, pad) => { const t = rowTone(node, row, scope); say(`${pad}${columns.map(c => { const v = rowValue(node.def, c, row, scope); return c.type.t === "check" ? v ? "[x]" : "[ ]" : show(typeof v === "number" ? tidy(v) : v, c.type) || "–"; }).join(" | ")}${t ? ` [${t}]` : ""}`); };
        const some = (list, pad) => { for (const {row} of list.slice(0, most)) line(row, pad); if (list.length > most) say(`${pad}… ${list.length - most} more`); };
        const sums = list => node.total.map(name => `${name} ${totalOf(node, columnOf(node, name), list, scope).text}`).join(", ");
        if (node.search) say("  find field");
        if (["table", "list"].includes(node.part) && node.by) for (const g of partGroups(node, scope, rows)) { say(`  ${g.name} (${g.rows.length})${node.total ? `: ${sums(g.rows)}` : ""}`); some(g.rows, "    "); }
        else some(rows, "  ");
        if (node.total) say(`  total: ${sums(rows)}`); break;
      }
      case "board": { const rows = shownRows(node, scope), {lead} = leadOf(node);
        say(`board ${node.list} by ${node.by}: ${optionsOf(columnOf(node, node.by).type, scope).map(o => { const list = rows.filter(({row}) => row[node.by] === o.value); return `${o.value} (${list.length})${list.length ? ` ${list.slice(0, 3).map(({row}) => show(rowValue(node.def, lead, row, scope))).join(", ")}${list.length > 3 ? ", …" : ""}` : ""}`; }).join(" / ")}`); break; }
      case "calendar": { const rows = shownRows(node, scope).filter(({row}) => row[node.by]); say(`calendar ${node.list} by ${node.by}: ${rows.length} dated`); break; }
      case "progress": { const {value, max, text} = progressOf(node, scope); say(`progress${node.labelled ? ` "${node.label}"` : ""}: ${text} (${max ? Math.round(value / max * 100) : 0}%)${tone(node, scope)}`); break; }
      case "stat": say(`stat${node.label ? ` "${node.label}"` : ""}: ${show(tidy(run(node.expr, scope)), node.type) || "–"}${tone(node, scope)}`); break;
      case "chart": { const {line, points, more, name, say: read} = chartOf(node, scope), of = line && points.length > 6 ? [...points.slice(0, 2), null, ...points.slice(-2)] : points;
        say(`chart ${node.source} by ${node.by}${name ? ` "${name}"` : ""}, ${line ? "a line" : "bars"}: ${of.map(p => p ? `${p.name} ${read(p.value)}` : "…").join(", ") || "nothing to show yet"}${more ? `, and ${more} more` : ""}`); break; }
      case "text": case "note": case "heading": say(`${node.part}: ${sayWords(node.words, scope)}${tone(node, scope)}`); break;
      case "field": case "slider": case "counter": case "switch": case "segments": say(`${node.part} "${node.label}": ${show(readAt(scope.data, node.name), node.type) || "–"}`); break;
      case "button": say(`button "${node.label}"`); break;
      case "use": say(`use ${node.saved}${node.label ? ` "${node.label}"` : ""}`); walk(node.def.spec.view, inner(scope, node), `${pad}  `); break;
      case "fold": say(`fold "${node.label}" ${foldOpen(node, scope.data) ? "open" : "closed"}`); walk(node.children, scope, `${pad}  `); break;
      default: say(`${node.part}${node.label ? ` "${node.label}"` : ""}`); if (node.children) walk(node.children, scope, `${pad}  `);
    }
  } };
  walk(spec.view, scopeOf(spec, data), "");
  return out.join("\n");
}
/** A progress part's numbers and words. */
export function progressOf(node, scope) {
  if (node.list) {
    const all = rowsOf(scope, node.list).length, done = rowsOf(scope, node.list, {where: node.where}).length;
    return {value: done, max: all, text: `${done} of ${all}`};
  }
  const value = Number(run(node.expr, scope)) || 0, max = node.of ? Number(run(node.of, scope)) || 0 : node.type.max ?? 1;
  return {value, max, text: node.of || node.type.max !== undefined && !node.type.bar ? `${show(tidy(value), node.type)} of ${show(tidy(max), node.type)}` : node.type.bar ? show(tidy(value), node.type) : `${Math.round(value * 100)}%`};
}
/** The widget an item holds, read: its description compiled and its data, or null. */
const read = new Map();
export function widgetOf(content) {
  if (content?.kind !== "widget" || typeof content.widget !== "string") return null;
  const key = JSON.stringify([content.widget, content.uses || null]);
  let spec = read.get(key);
  if (!spec) { spec = compile(content.widget, {uses: content.uses || {}}); read.set(key, spec); if (read.size > 200) read.delete(read.keys().next().value); }
  const data = content.data || {};
  // Data written by hand or by an older description may lack a list; the part still draws.
  const whole = eachDef(spec).every(({def, path}) => def.kind === "formula" || (def.kind === "list" ? Array.isArray(readAt(data, path)) : readAt(data, path) !== undefined));
  return {spec, data: whole || spec.errors.length ? data : carryData(spec, data).data};
}
