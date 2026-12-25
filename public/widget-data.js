// A widget's data: starting values, field-level changes, compact text for agents, and the size its card takes.
// Used by the server and the page alike (no DOM), beside widget-language.js.
//
// Data is plain JSON on the item: {tasks: [{id: "r1", name: "…"}], budget: 1200, before: {items: […]}}. Rows have
// short ids, so a change names one cell ("tasks.r2.status") and two writers only meet when they change the same one. A list
// never uses an id twice: $ids keeps the highest it has used, for as long as no row shows it. $open holds the open folds.
import {compile, findDef, initialValue, fullRow, parseRow, rowText, toValue, show, sayLabel, today, cell, scopeOf, rowsOf, rowValue, overRows, order, words, optionsOf, run, holds, sayWords, spent, SPENT, condition, Mistake} from "./widget-language.js";

const clone = value => structuredClone(value);
const refuse = message => { throw new Mistake(message); };
const container = (data, path, make = false) => {
  const parts = path.split("."); let at = data;
  for (const part of parts.slice(0, -1)) { if (!at[part] && make) at[part] = {}; at = at?.[part]; }
  return [at, parts.at(-1)];
};
export const readAt = (data, path) => path.split(".").reduce((at, key) => at?.[key], data);
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const idNumber = id => /^r[1-9]\d{0,11}$/.test(id) ? Number(id.slice(1)) : 0;
const highest = rows => (Array.isArray(rows) ? rows : []).reduce((n, row) => Math.max(n, idNumber(row?.id)), 0);
/** The highest row number a list has used, by rows gone since too. */
export const topId = (data, path) => Math.max(idNumber(`r${data?.$ids?.[path]}`), highest(readAt(data, path)));
export const nextId = (data, path) => `r${topId(data, path) + 1}`;
/** Keeps `top` as used in this list, when no row in it shows that. */
function keepTop(data, path, top) {
  if (top > highest(readAt(data, path))) (data.$ids ||= {})[path] = top;
  else if (data.$ids) { delete data.$ids[path]; if (!Object.keys(data.$ids).length) delete data.$ids; }
}
/** Rows with ids: the ones they were `given` with, where those hold, and new ones after `top`. */
function numbered(def, rows, given = [], top = 0) {
  const seen = new Set(), ids = rows.map((_, i) => { const id = given[i]?.id; return idNumber(id) && !seen.has(id) ? (seen.add(id), id) : null; });
  let n = Math.max(top, highest([...seen].map(id => ({id}))));
  return rows.map((row, i) => ({id: ids[i] || `r${++n}`, ...fullRow(def, row)}));
}

/** Every list and value with its path, used widgets included. */
export function eachDef(spec, prefix = "") {
  return spec.data.flatMap(def => def.kind === "widget" ? eachDef(def.spec, `${prefix}${def.name}.`) : [{def, path: prefix + def.name}]);
}
/** The data a new widget starts with: its rows and defaults, then what the caller gives by name (a copy: another's data, whole). */
export function startingData(spec, given = {}) {
  const data = {...bookkeeping(given)};
  const seedsOf = (s, prefix = "") => ({...Object.assign({}, ...s.data.filter(d => d.kind === "widget").map(d => seedsOf(d.spec, `${prefix}${d.name}.`))),
    ...Object.fromEntries(Object.entries(s.seeds).map(([path, value]) => [prefix + path, value]))});
  const seeds = seedsOf(spec);
  for (const {def, path} of eachDef(spec)) {
    if (def.kind === "formula") continue;
    const [at, key] = container(data, path, true), handed = readAt(given, path) ?? given[path];
    if (def.kind === "value") at[key] = handed !== undefined ? named(path, () => toValue(def.type, handed)) : seeds[path] ?? initialValue(def);
    else { const top = topId(data, path); at[key] = handed !== undefined ? rowsFrom(def, path, handed, top) : numbered(def, seeds[path] || [], [], top); keepTop(data, path, top); }
  }
  const known = eachDef(spec).filter(({def}) => def.kind !== "formula").map(({path}) => path);
  const walk = (value, prefix) => { for (const key of Object.keys(value || {})) { const path = prefix + key; if (known.includes(path) || path === "$open" || path === "$ids") continue; if (known.some(k => k.startsWith(`${path}.`)) && typeof value[key] === "object") walk(value[key], `${path}.`); else refuse(`Nothing here is named ${path}. It holds: ${known.join(", ")}.`); } };
  walk(given, "");
  return data;
}
/** What data holds beside its lists and values. */
function bookkeeping(data) {
  const some = (all, keep) => { const own = Object.entries(all && typeof all === "object" ? all : {}).filter(([, value]) => keep(value)); return own.length ? Object.fromEntries(own) : null; };
  const open = some(data?.$open, value => typeof value === "boolean"), ids = some(data?.$ids, value => idNumber(`r${value}`));
  return {...(open ? {$open: open} : {}), ...(ids ? {$ids: ids} : {})};
}
const named = (path, action) => { try { return action(); } catch (error) { if (error instanceof Mistake && !error.message.startsWith(`${path}: `)) error.message = `${path}: ${error.message}`; throw error; } };
// A cell from outside is a word, a number, yes or no, or a list of tags; anything deeper would be stored as "[object Object]".
const deep = value => !!value && typeof value === "object" && (!Array.isArray(value) || value.some(each => each && typeof each === "object"));
const flatRow = row => { if (row && typeof row === "object") for (const [key, value] of Object.entries(row)) if (deep(value)) refuse(`${key} holds more than one cell can: ${JSON.stringify(value).slice(0, 60)}.`); return row; };
function rowsFrom(def, path, input, top) {
  const list = Array.isArray(input) ? input : String(input).split("\n").map(s => s.trim().replace(/^[-*]\s+/, "")).filter(Boolean);
  if (list.length > 2000) refuse(`${path}: at most 2000 rows.`);
  return numbered(def, list.map((row, i) => { try { return parseRow(def, flatRow(row)); } catch (error) { if (error instanceof Mistake) error.message = `${path} row ${i + 1}: ${error.message}`; throw error; } }), list, top);
}
/** Days as a form keeps them, from the day it is saved: it is filled in on another one. */
const fromToday = iso => { const n = Math.round((Date.parse(iso) - Date.parse(today())) / 864e5); return n ? `today${n < 0 ? "-" : "+"}${Math.abs(n)}` : "today"; };
const formCell = (type, value) => type.t === "date" && value ? fromToday(value) : value;
const isKept = def => def.kind === "list" ? def.columns.some(c => c.kept) : def.kind === "value" && !!def.kept;
/**
 * The description as a form: only what is marked `kept` is written in, the rows of a list with a kept column with those
 * cells alone. {text, kept: [path], left: {rows, values}}, `left` counting what is somebody's own and stays behind.
 */
export function asForm(spec, data) {
  const kept = [], left = {rows: 0, values: 0}, only = {}, bare = startingData({...spec, seeds: {}});
  for (const {def, path} of eachDef(spec)) {
    const now = readAt(data, path);
    if (def.kind === "list") {
      const own = def.columns.filter(c => c.kept && stored(c)), rows = own.length ? now.filter(row => own.some(c => !["", null, false].includes(row[c.name]) && row[c.name]?.length !== 0)) : [];
      if (rows.length) { kept.push(path); only[path] = rows.map(row => Object.fromEntries(own.map(c => [c.name, formCell(c.type, row[c.name])]))); } else left.rows += now.length;
    } else if (def.kind === "value") { if (def.kept) { kept.push(path); only[path] = formCell(def.type, now); } else if (!same(now, readAt(bare, path))) left.values++; }
  }
  const [head, ...tail] = spec.text.split(/^---$/m), own = [], nested = [];
  const lines = (def, rows) => rows.map(row => `- ${def.columns.filter(stored).map((c, i) => { const v = row[c.name]; return v === undefined || v === null || v === false ? "" : `${!i && /^\[[ xX]?\]/.test(cell(v)) ? "\\" : ""}${cell(v)}`; }).join(" | ").replace(/(?: \| )+$/, "").trimEnd()}`.trimEnd());
  for (const line of head.trim().split("\n")) { own.push(line); const def = spec.data.find(d => d.kind === "list" && new RegExp(`^${d.name}\\s*(?:"[^"]*"\\s*)?\\(`, "u").test(line)); if (def && only[def.name]) own.push(...lines(def, only[def.name])); }
  for (const {def, path} of eachDef(spec)) if (path in only) {
    if (def.kind === "value") nested.push(`${path} = ${cell(only[path])}`.trimEnd()); else if (path.includes(".")) nested.push(path, ...lines(def, only[path]));
  }
  return {text: [...own, ...nested, ...(tail.length ? ["---", tail.join("---").trim()] : [])].join("\n"), kept, left};
}
/** The description with its data written in as starting rows and values, for the library. */
export function withData(spec, data) {
  const [head, ...tail] = spec.text.split(/^---$/m), lines = head.trim().split("\n"), own = [], nested = [], fresh = startingData(spec);
  for (const line of lines) {
    own.push(line);
    const def = spec.data.find(d => d.kind === "list" && new RegExp(`^${d.name}\\s*(?:"[^"]*"\\s*)?\\(`, "u").test(line));
    if (def) own.push(...rowLines(def, data[def.name]));
  }
  for (const {def, path} of eachDef(spec)) {
    const now = readAt(data, path), start = readAt(fresh, path);
    if (def.kind === "value") { if (!same(now, start)) nested.push(`${path} = ${cell(now)}`.trimEnd()); }
    // A used widget may have starting rows of its own: its list is named even when this one's is empty.
    else if (def.kind === "list" && path.includes(".") && (now?.length || start.length)) nested.push(path, ...rowLines(def, now));
  }
  return [...own, ...nested, ...(tail.length ? ["---", tail.join("---").trim()] : [])].join("\n");
}
const rowLines = (def, rows = []) => rows.map(row => `- ${rowText(def, row)}`.trimEnd());
/** The text is read again as it will be: null when it gives this data back, or the first list or value that comes back otherwise. */
export function unlike(spec, data) {
  const again = startingData(spec), spaced = value => JSON.stringify(value ?? null, (key, v) => key === "id" ? undefined : typeof v === "string" ? v.replace(/\s+/g, " ").trim() : v);
  return eachDef(spec).find(({def, path}) => def.kind !== "formula" && spaced(readAt(again, path)) !== spaced(readAt(data, path)))?.path ?? null;
}
const stored = column => !column.expr && column.formula === undefined;
/** The column of `was` whose values this one takes: its own name's, or that of the one it took the place of (a renamed column). */
function cameFrom(def, was, name) {
  const o = was?.columns?.[def.columns.findIndex(c => c.name === name)];
  return o && stored(o) && !was.columns.some(c => c.name === name) && !def.columns.some(c => c.name === o.name) ? o.name : name;
}
const isRows = value => Array.isArray(value) && value.every(row => row && typeof row === "object");
/**
 * After the description changes: what still fits is kept, new columns get their defaults, a renamed column or list keeps its
 * values. `lost` names every list, column and value that held something and is gone; `renamed` maps a list's new name to its old.
 */
export function carryData(spec, before, old) {
  const data = {...bookkeeping(before)}, fresh = startingData(spec), whole = [], cells = [], renamed = new Map(), lists = s => eachDef(s).filter(({def}) => def.kind === "list");
  if (old) {
    // One list gone and one new one with the same columns: that list, renamed.
    const columns = def => def.columns.filter(stored).map(c => c.name).sort().join(), went = lists(old).filter(({path}) => findDef(spec, path)?.kind !== "list"), came = lists(spec).filter(({path}) => findDef(old, path)?.kind !== "list");
    if (went.length === 1 && came.length === 1 && columns(went[0].def) === columns(came[0].def)) renamed.set(came[0].path, went[0].path);
  }
  const holds = value => !["null", '""', "[]", "false"].includes(JSON.stringify(value ?? null)), values = n => `${n} value${n === 1 ? "" : "s"}`;
  for (const {def, path} of eachDef(spec)) {
    if (def.kind === "formula") continue;
    const [at, key] = container(data, path, true), source = renamed.get(path) ?? path, was = def.kind === "list" && old ? findDef(old, source) : null;
    const prior = readAt(before, source), from = name => was?.kind === "list" ? cameFrom(def, was, name) : name;
    const keep = (type, value, fallback, name) => { try { return toValue(type, value); } catch (error) { if (!(error instanceof Mistake)) throw error; cells.push(`${name}: ${show(value)}`); return fallback; } };
    if (prior === undefined || (def.kind === "list") !== isRows(prior)) { at[key] = readAt(fresh, path); continue; }
    if (def.kind === "value") { at[key] = keep(def.type, prior, initialValue(def), path); continue; }
    const own = def.columns.filter(stored).map(c => [c, from(c.name)]), taken = new Set(own.map(([, name]) => name));
    at[key] = prior.map(row => ({id: row.id, ...Object.fromEntries(own.map(([c, name]) => [c.name, row[name] === undefined ? initialValue(c) : keep(c.type, row[name], initialValue(c), `${path}.${row.id}.${c.name}`)]))}));
    for (const c of was?.kind === "list" ? was.columns.filter(stored) : []) { const n = taken.has(c.name) ? 0 : prior.filter(row => holds(row[c.name])).length; if (n) whole.push(`${source}.${c.name} (${values(n)})`); }
  }
  for (const {def, path} of old ? eachDef(old) : []) {
    const prior = readAt(before, path), now = findDef(spec, path);
    if (def.kind === "list") {
      for (const [to, from] of [[path, path], ...renamed]) if (from === path) keepTop(data, to, Math.max(topId(before, path), topId(data, to)));
      if (now?.kind !== "list" && ![...renamed.values()].includes(path) && prior?.length) whole.push(`${path} (${prior.length} row${prior.length === 1 ? "" : "s"})`);
    } else if (def.kind === "value" && now?.kind !== "value" && holds(prior) && !same(prior, initialValue(def))) whole.push(`${path} (${show(prior, def.type).slice(0, 80)})`);
  }
  return {data, lost: [...whole, ...cells.slice(0, 8), ...(cells.length > 8 ? [`${cells.length - 8} more cells`] : [])], renamed};
}
/**
 * The changes that turn `from` into `to`, two states of one widget. A list's are one change, {set, rows, was}: only the cells
 * that differ, and what they were, so that rows and cells others have changed by the time it is applied stay theirs.
 * `still(path, column)` false: that column's cells are put back whatever they hold by then.
 */
export function changesTo(spec, from, to, still = () => true) {
  const changes = [];
  for (const {def, path} of eachDef(spec)) {
    const a = readAt(from, path), b = readAt(to, path);
    if (def.kind === "formula" || b === undefined || same(a, b)) continue;
    if (def.kind === "value") { changes.push({set: path, value: b, was: a ?? null}); continue; }
    const had = new Map(a.map(row => [row.id, row])), has = new Set(b.map(row => row.id)), rows = [], was = a.filter(row => !has.has(row.id)), all = was.length || b.some(row => !had.has(row.id));
    const pick = (row, names) => ({id: row.id, ...Object.fromEntries(names.map(name => [name, row[name] ?? null]))});
    for (const row of b) {
      const then = had.get(row.id), names = def.columns.filter(c => stored(c) && !same(then?.[c.name], row[c.name])).map(c => c.name);
      if (!then) rows.push(row); else if (names.length || all) { rows.push(pick(row, names)); was.push(pick(then, names.filter(name => still(path, name)))); }
    }
    if (rows.length || was.length) changes.push({set: path, rows, was});
  }
  return changes;
}
/** Whether a cell put back into `spec` can be told from one written since, with the list now `now`: it held the same kind of value there. */
export function stillThere(spec, now, {renamed}) {
  return (path, name) => {
    const def = findDef(spec, path), list = findDef(now, renamed.get(path) ?? path), from = list?.kind === "list" && cameFrom(def, list, name), column = from && list.columns.find(c => c.name === from && stored(c));
    return !!column && (from === name || column.type.t === def.columns.find(c => c.name === name).type.t);
  };
}

// ---- Changes. {set: path, value} · {add: list, row, before?} · {remove: "list.r2"} · {move: "list.r2", before: "r4"|null} ----
// A whole list: {set: list, value: [row, …]}, or `rows` with their ids; with `was` beside `rows`, only what differs (changesTo).

function rowAt(spec, data, path) {
  const cut = path.lastIndexOf("."), list = path.slice(0, cut), id = path.slice(cut + 1), def = findDef(spec, list);
  if (def?.kind !== "list") return null;
  const rows = readAt(data, list), index = rows.findIndex(row => row.id === id);
  return {def, list, rows, index, id};
}
const listPaths = spec => eachDef(spec).filter(({def}) => def.kind === "list").map(({path}) => path);
const needRow = (hit, path) => { if (!hit) refuse(`${path} is not a row. Name it list.id, such as tasks.r2.`); if (hit.index < 0) refuse(`${hit.list} has no row ${hit.id}.${hit.rows.length ? ` Its rows: ${hit.rows.slice(0, 30).map(r => r.id).join(", ")}${hit.rows.length > 30 ? ", …" : ""}.` : " It is empty."}`); return hit; };

/**
 * Applies changes in order to a copy. Returns {data, inverse, added}, `added` with one path for every add, null for one that
 * was skipped. `lenient` skips a change whose row has gone or whose value moved on since (an undo, or a click on a row
 * somebody just removed) instead of refusing. An add may ask for an id; when the list has used it, the row gets the next one
 * and the changes after it follow.
 */
export function applyChanges(spec, before, changes, {lenient = false} = {}) {
  const data = clone(before), inverse = [], added = [], names = new Map();
  const attempt = action => { try { action(); } catch (error) { if (!(lenient && error instanceof Mistake)) throw error; } };
  for (const change of changes) {
    const n = added.length, isAdd = change?.add !== undefined && change.set === undefined;
    attempt(() => one(names.size ? renameRows(change, names) : change));
    if (isAdd && added.length === n) added.push(null);
    if (isAdd && change.id && added[n] !== `${change.add}.${change.id}`) names.set(`${change.add}.${change.id}`, added[n] ?? `${change.add}.${NOBODY}`);
  }
  return {data, inverse: inverse.reverse(), added};
  function one(change) {
    if (!change || typeof change !== "object") refuse("A change is set, add, remove or move.");
    if (change.set !== undefined) {
      const path = String(change.set);
      if (path.startsWith("$open.")) { const key = path.slice(6); data.$open ||= {}; data.$open[key] = !!change.value; return; }
      const def = findDef(spec, path);
      if (def?.kind === "value") {
        const [at, key] = container(data, path), old = at[key], value = named(path, () => toValue(def.type, flat(change.value)));
        write(at, key, old, value, change, path); return;
      }
      if (def?.kind === "list") {
        const [at, key] = container(data, path), old = at[key], top = topId(data, path);
        if (change.rows !== undefined && !(isRows(change.rows) && change.rows.every(row => !Array.isArray(row)))) refuse(`${path}: rows is a list of rows, each with its cells by column name.`);
        if (change.rows && change.was !== undefined) { if (!isRows(change.was)) refuse(`${path}: was is a list of rows.`); return patch(def, path, change.rows, change.was); }
        // Rows put back may hold a column that is gone since; what is left of them still comes back.
        const own = row => lenient && change.rows ? Object.fromEntries(Object.entries(row).filter(([name]) => name === "id" || def.columns.some(c => stored(c) && c.name === name))) : row;
        const rows = rowsFrom(def, path, change.rows ? change.rows.map(own) : change.value, top);
        inverse.push({set: path, rows: old}); at[key] = rows; keepTop(data, path, top); return;
      }
      if (def?.kind === "formula") refuse(`${path} is worked out; change what it is made of.`);
      const cut = path.lastIndexOf("."), hit = cut > 0 ? rowAt(spec, data, path.slice(0, cut)) : null;
      if (!hit) refuse(`Nothing here is named ${path}. Set ${[...eachDef(spec).filter(({def}) => def.kind === "value").map(({path}) => path), ...listPaths(spec).map(l => `${l}.r1.${findDef(spec, l).columns[0].name}`)].slice(0, 12).join(", ")}.`);
      needRow(hit, path.slice(0, cut));
      const name = path.slice(cut + 1), column = hit.def.columns.find(c => c.name === name);
      if (!column) refuse(`${hit.list} has no column ${name}. Its columns: ${hit.def.columns.filter(c => !c.expr).map(c => c.name).join(", ")}.`);
      if (column.expr) refuse(`${path} is worked out; change what it is made of.`);
      const row = hit.rows[hit.index];
      const old = row[name], value = named(path, () => toValue(column.type, flat(change.value)));
      write(row, name, old, value, change, path);
      if (!Object.hasOwn(change, "was") && row[name] === value) follow(hit.list, name, old, value, hit.rows);
    } else if (change.add !== undefined) {
      const path = String(change.add), def = findDef(spec, path);
      if (def?.kind !== "list") refuse(`${path} is not a list. Lists here: ${listPaths(spec).join(", ") || "none"}.`);
      if (readAt(data, path).length >= 2000) refuse(`${path} is full (2000 rows).`);
      added.push(`${path}.${put(def, path, change)}`);
    } else if (change.remove !== undefined) {
      const path = String(change.remove), hit = needRow(rowAt(spec, data, path), path), top = topId(data, hit.list), [row] = hit.rows.splice(hit.index, 1), {id, ...cells} = row;
      inverse.push({add: hit.list, row: cells, id, back: true, before: hit.rows[hit.index]?.id ?? null}); keepTop(data, hit.list, top);
    } else if (change.move !== undefined) {
      const path = String(change.move), hit = needRow(rowAt(spec, data, path), path), after = hit.rows[hit.index + 1]?.id ?? null;
      if (change.before === hit.id) return;
      if (change.before && !hit.rows.some(r => r.id === change.before)) refuse(`${hit.list} has no row ${change.before}.`);
      const [row] = hit.rows.splice(hit.index, 1), at = change.before ? hit.rows.findIndex(r => r.id === change.before) : hit.rows.length;
      hit.rows.splice(at, 0, row); inverse.push({move: path, before: after});
    } else refuse("A change is set, add, remove or move.");
  }
  /** Renaming what a people.name column names renames it there too, or its rows would be nobody's. Not when two rows share the name, or it was another's already. */
  function follow(list, name, old, value, rows) {
    if (typeof old !== "string" || typeof value !== "string" || !old || !value || old === value || rows.filter(r => r[name] === value).length > 1 || rows.some(r => r[name] === old)) return;
    for (const {def, path} of eachDef(spec)) {
      const home = path.slice(0, path.length - def.name.length), names = c => c?.type?.from && `${home}${c.type.from.list}` === list && c.type.from.column === name;
      if (def.kind === "value" && names(def)) { const [at, key] = container(data, path); if (at[key] === old) write(at, key, old, value, {}, path); }
      if (def.kind === "list") for (const c of def.columns.filter(names)) for (const row of readAt(data, path)) if (row[c.name] === old) write(row, c.name, old, value, {}, `${path}.${row.id}.${c.name}`);
    }
  }
  /** Puts a row in. It gets the id it asks for when that is new to the list, or its own and it comes `back`. */
  function put(def, path, {row: cells, id: asked, back, before}) {
    const rows = readAt(data, path), top = topId(data, path), free = idNumber(asked) && (idNumber(asked) > top || back && !rows.some(r => r.id === asked));
    const row = {id: free ? asked : nextId(data, path), ...fullRow(def, named(path, () => parseRow(def, flatRow(cells ?? ""))))}, at = before ? rows.findIndex(r => r.id === before) : -1;
    rows.splice(at < 0 ? rows.length : at, 0, row); keepTop(data, path, top); inverse.push({remove: `${path}.${row.id}`});
    return row.id;
  }
  /** Takes a list from `was` to `rows`: cells changed since then keep what they were given, and rows added since stay. */
  function patch(def, path, rows, was) {
    const then = new Map(was.map(row => [row.id, row])), kept = new Set(rows.map(row => row.id)), now = new Map(readAt(data, path).map(row => [row.id, row]));
    for (const id of then.keys()) if (!kept.has(id) && now.has(id)) one({remove: `${path}.${id}`});
    for (let i = rows.length - 1; i >= 0; i--) {
      const {id, ...cells} = rows[i], row = now.get(id), prior = then.get(id);
      if (!row && !prior) attempt(() => put(def, path, {row: cells, id, back: true, before: rows[i + 1]?.id}));
      for (const [name, value] of row && !(prior === undefined) ? Object.entries(cells) : []) attempt(() => {
        const at = `${path}.${id}.${name}`, column = def.columns.find(c => c.name === name && stored(c)); if (!column) refuse(`${path} has no column ${name}.`);
        write(row, name, row[name], named(at, () => toValue(column.type, flat(value))), Object.hasOwn(prior, name) ? {was: prior[name]} : {}, at);
      });
    }
  }
  function write(at, key, old, value, change, path) {
    if (Object.hasOwn(change, "was") && JSON.stringify(old ?? null) !== JSON.stringify(change.was ?? null)) return;   // somebody changed it since: an undo leaves theirs
    if (JSON.stringify(old) === JSON.stringify(value)) return;
    at[key] = value; inverse.push({set: path, value: old, was: value});
  }
}
const flat = value => { if (deep(value)) refuse(`A cell is a word, a number, yes or no, not ${JSON.stringify(value).slice(0, 60)}.`); return value; };
const NOBODY = "r0";   // ids start at r1: a change that names this row finds nothing
/** A change with its rows under other names, all in one pass: {"tasks.r3" → "tasks.r4", "tasks.r4" → "tasks.r5"}. */
export function renameRows(change, names) {
  const to = path => names.get(path) ?? path, id = (list, row) => row ? to(`${list}.${row}`).split(".").at(-1) : row, out = {...change};
  if (change.add !== undefined) for (const key of ["id", "before"]) { if (change[key]) out[key] = id(change.add, change[key]); }
  else if (change.set !== undefined) { const path = String(change.set), cut = path.lastIndexOf("."); if (cut > 0) out.set = to(path.slice(0, cut)) + path.slice(cut); }
  else for (const key of ["remove", "move"]) if (change[key] !== undefined) { const path = String(change[key]); out[key] = to(path); if (change.before) out.before = id(path.slice(0, path.lastIndexOf(".")), change.before); }
  return out;
}
/** The names rows got, by the names their adds asked for; `given` is what applyChanges says it added. */
export const namesGiven = (changes, given) => new Map(changes.filter(c => c.add !== undefined).map((c, i) => [`${c.add}.${c.id}`, given[i] === null ? `${c.add}.${NOBODY}` : given[i] ?? `${c.add}.${c.id}`]));
const LITERAL = e => Object.hasOwn(e, "lit") || e.op === "neg" && LITERAL(e.a);
/**
 * What pressing a button changes, as changes to paths under `prefix`: {changes, idle}, `idle` naming the actions that
 * change nothing. Every condition and value is read from the data as it was before the press, so the order of the actions
 * does not matter. One thing carries over: a single value set to something worked out (`set current = due`) is what the
 * actions after it read. Set to a plain word or number, or blank, it is a field being reset, and they still read what was in it.
 * `row`: the row a button on every row was pressed on.
 */
export function actionChanges(spec, data, actions, prefix = "", row = null) {
  let now = data, before = data; const all = [], idle = [], gone = new Set();   // `now` only numbers new rows
  for (const action of actions) {
    const scope = scopeOf(spec, before), rows = row ? [{$row: row}] : [], changes = []; scope.rows = rows;
    const each = action.row ? [{row}] : action.list && action.do !== "add" ? rowsOf(scope, action.list, action) : [];
    if (action.do === "set" && !action.list) {
      const value = run(action.expr, scope); changes.push({set: action.path, value});
      if (!LITERAL(action.expr)) before = withValue(before, action.path, named(action.path, () => toValue(action.type, value)));
    } else if (action.do === "set") { for (const {row: on} of each) if (!gone.has(`${action.list}.${on.id}`)) changes.push({set: `${action.list}.${on.id}.${action.column}`, value: run(action.expr, {...scope, rows: action.row ? rows : [...rows, {$row: on}]})}); }
    else if (action.do === "remove") { for (const {row: on} of each) if (!gone.has(`${action.list}.${on.id}`)) { gone.add(`${action.list}.${on.id}`); changes.push({remove: `${action.list}.${on.id}`}); } }
    else if (action.do === "add") {
      const def = findDef(spec, action.list), top = nextId(now, action.list), sources = action.from ? rowsOf(scope, action.from, action).map(({row: on}) => ({...scope, rows: [...rows, {$row: on}]})) : [scope];
      sources.forEach((scope, i) => { const cells = Object.fromEntries(Object.entries(action.cells).map(([key, value]) => {
        const {type} = def.columns.find(c => c.name === key), only = value?.words?.filter(w => typeof w !== "string" || w.trim());
        const given = !value?.words ? value : only.length === 1 && typeof only[0] !== "string" ? run(only[0], scope) : sayWords(value.words, scope);
        return [key, ["date", "time", "datetime"].includes(type.t) && given !== null ? named(`${action.list}.${key}`, () => toValue(type, given)) : given];   // "now" is this minute, here and on the server
      }));
      changes.push({add: action.list, row: cells, id: `r${Number(top.slice(1)) + i}`}); });
    }
    if (spent(scope)) refuse("This button has too much to work out at once. Nothing was changed.");   // blanks would be written over what is there
    all.push(...changes); if (!changes.length) idle.push(action.text);
    if (changes.length) now = applyChanges(spec, now, changes, {lenient: true}).data;
  }
  return {changes: all.map(change => { const [[kind, path], ...rest] = Object.entries(change); return {[kind]: prefix + path, ...Object.fromEntries(rest)}; }), idle};
}
/** The data with one value another, everything else the same rows. */
function withValue(data, path, value) { const [head, ...rest] = path.split("."); return {...data, [head]: rest.length ? withValue(data[head] || {}, rest.join("."), value) : value}; }
/** Every button, used widgets' included: {label, prefix, node, spec}, and `list` when it is on every row of one. */
export function buttonsOf(spec, prefix = "") {
  const one = (node, list) => ({label: node.label, prefix, node, spec, ...(list ? {list} : {})});
  // `under`: the conditions of the parts it is in, each with the data it reads. Nobody can press what they hide.
  const walk = (nodes, over) => nodes.flatMap(node => { const under = node.when && node.part !== "button" ? [...over, {when: node.when, spec, prefix}] : over;
    return node.part === "button" ? [{...one(node), under}] : node.part === "use" ? buttonsOf(node.def.spec, `${prefix}${node.name}.`).map(b => ({...b, under: [...under, ...b.under]})) : [...(node.buttons || []).map(b => ({...one(b, node.list), under})), ...walk(node.children || [], under)]; });
  return walk(spec.view, []);
}
/** What pressing the button with this label changes, as actionChanges says it. One inside a used widget may be named by it too: "before.Reset". `row`: "topics.r2", for a button on every row. */
export function pressChanges(spec, data, label, row) {
  const all = buttonsOf(spec), wanted = String(label).trim(), full = b => b.prefix + b.label, is = (a, b) => a.toLowerCase() === b.toLowerCase();
  let hits = [];
  for (const fits of [b => full(b) === wanted, b => b.label === wanted, b => is(full(b), wanted) || is(b.label, wanted)]) if (!hits.length) hits = all.filter(fits);
  if (!hits.length) refuse(all.length ? `No button is labelled ${JSON.stringify(wanted)}. Buttons here: ${all.map(b => JSON.stringify(full(b))).join(", ")}.` : "This widget has no buttons.");
  // The same button on two views of one list is one button.
  if (row !== undefined && hits.some(b => b.list)) { const cut = row.lastIndexOf("."), of = hits.filter(b => b.list && (cut < 0 || `${b.prefix}${b.list}` === row.slice(0, cut))); if (!of.length) refuse(`${JSON.stringify(wanted)} is on the rows of ${[...new Set(hits.filter(b => b.list).map(b => b.prefix + b.list))].join(", ")}, not of ${row.slice(0, cut)}.`); hits = of; }
  const does = b => `${full(b)}\n${b.list || ""}\n${b.node.actions.map(a => a.text).join(";")}`;
  if (new Set(hits.map(does)).size > 1) refuse(`${hits.length} buttons are labelled ${JSON.stringify(wanted)}: ${hits.map(b => JSON.stringify(full(b))).join(", ")}.${new Set(hits.map(full)).size < hits.length ? " Give them labels of their own with widget.edit." : " Give one as written here."}`);
  const seen = b => b.under.every(({when, spec: s, prefix: at}) => holds(when, scopeOf(s, at ? readAt(data, at.slice(0, -1)) : data)));
  const [{prefix, node, spec: own, list}, there = true] = [hits.find(seen) || hits[0], hits.some(seen)], mine = prefix ? readAt(data, prefix.slice(0, -1)) : data;
  if (list && row === undefined) refuse(`${JSON.stringify(wanted)} is on every row of ${prefix}${list}. Name the row too: ${prefix}${list}.${readAt(mine, list)[0]?.id || "r1"}.`);
  if (!list && row !== undefined) refuse(`${JSON.stringify(wanted)} is not on a row; press it alone.`);
  const on = list ? needRow(rowAt(own, mine, `${list}.${row.split(".").at(-1)}`), row) : null, pressed = on && on.rows[on.index];
  if (!there) refuse(`${JSON.stringify(wanted)} is not shown now, so nobody could press it.`);
  if (node.when && !holds(node.when, {...scopeOf(own, mine), rows: pressed ? [{$row: pressed}] : []})) refuse(`${JSON.stringify(wanted)} is not shown ${pressed ? "on that row " : ""}now, so nobody could press it.`);
  return actionChanges(own, mine, node.actions, prefix, pressed);
}
/** How often what a widget shows may change by the clock alone: each "minute", each "day", or null for never. */
export function clockOf(spec) {
  const parts = [spec.clock, ...spec.data.filter(d => d.kind === "widget").map(d => clockOf(d.spec))];
  return ["minute", "day"].find(turn => parts.includes(turn)) || null;
}

// ---- Reading back, compactly ----

/** The data as an agent reads it: one line a row, worked-out columns last after "=". */
export function dataText(spec, data, {list, where, limit = 200} = {}) {
  const top = scopeOf(spec, data), out = [];
  for (const {def, path} of eachDef(spec)) {
    if (list && path !== list) continue;
    const [scope, name] = homeOf(top, path);
    if (def.kind === "list") {
      const own = def.columns.filter(c => !c.expr), worked = def.columns.filter(c => c.expr);
      const cond = where && list ? named("where", () => condition(scope.spec, def, where)) : null, rows = rowsOf(scope, name, {where: cond});
      out.push(`${path}(id | ${own.map(c => c.name).join(" | ")}${worked.length ? ` | ${worked.map(c => `=${c.name}`).join(" | ")}` : ""})${rows.length ? "" : " no rows"}`);
      for (const {row} of rows.slice(0, limit)) out.push([row.id, ...own.map(c => cell(row[c.name])), ...worked.map(c => cell(tidy(rowValue(def, c, row, scope))))].join(" | ").replace(/(?: \| )+$/, ""));
      if (rows.length > limit) out.push(`… ${rows.length - limit} more (narrow with where)`);
    } else out.push(`${path} ${def.kind === "formula" ? "worked out as" : "="} ${cell(def.kind === "formula" ? tidy(run({at: {path: name}}, scope)) : readAt(data, path)) || "(blank)"}`);
  }
  if (spent(top)) out.push(SPENT);
  if (list && !out.length) refuse(`${list} is not here. It holds: ${eachDef(spec).map(({path}) => path).join(", ")}.`);
  return out.join("\n");
}
const tidy = v => typeof v === "number" ? Math.round(v * 100) / 100 : v;
/** The scope of the widget a path's data belongs to (a used one's own), and its name there. */
function homeOf(scope, path) {
  const [name, ...rest] = path.split("."); if (!rest.length) return [scope, name];
  return homeOf(inner(scope, {name, def: scope.spec.data.find(d => d.name === name)}), rest.join("."));
}

// ---- Size and outline: what the card holds, worked out without a browser ----
// The numbers here are widget.css's: a part's height is fixed there, so the card can be made the right size at once.

export const SIZE = {gap: 14, control: 32, row: 34, head: 26, line: 20, label: 16, stat: 52, progress: 32, heading: 20, title: 28, figure: 25, key: 24, search: 40, group: 30, boardColumn: 140, scroll: 12, bar: 26, plot: 116, chartHead: 22, cardPad: {x: 28, y: 54}, min: 260, max: 1040};
const CHAR = 7.05;   // IBM Plex Sans at 13.5 px, on average
const wide = text => [...String(text)].reduce((n, c) => n + (/[\u1100-\uffdc]|\p{Extended_Pictographic}/u.test(c) ? 13.5 : /[MW@%mw]/.test(c) ? 10.5 : /[iljtf.,:;'|! ]/.test(c) ? 4 : CHAR), 0);
// Never narrower than a word: a part squeezed to nothing scrolls or clips, it does not take a line a letter.
const linesOf = (text, room) => { const width = Math.max(44, room || 0); return String(text ?? "").split("\n").reduce((n, line) => {
  let at = 0, count = 1; for (const word of line.split(/(?<=\s)/)) { const w = wide(word); if (at && at + w > width) { count++; at = 0; } at += w; if (at > width) { const more = Math.ceil(at / width) - 1; count += more; at -= more * width; } } return n + count;
}, 0); };
/** A column's width: [preferred, smallest, how much it takes of spare room]. */
export function columnWidth(column, scope) {
  const {t} = column.type, head = wide(sayLabel(column, scope)) * .9 + (column.labelWords ? 24 : 14);   // a heading somebody types has some to spare
  if (column.type.bar) return {width: Math.ceil(Math.max(head, 112)), grow: 0};
  const base = {check: [34, 0], time: [66, 0], datetime: [118, 0], link: [130, 1], number: [Math.max(72, column.expr ? 60 : 72), 0], date: [104, 0], rating: [(column.type.max || 5) * 18 + 10, 0], tags: [150, 1], long: [220, 3], text: [150, 2], any: [80, 0],
    choice: [Math.min(170, Math.max(76, ...optionsOf(column.type, scope).map(o => wide(o.value) + 40))), 0]}[t] || [100, 1];
  return {width: Math.ceil(Math.max(head, base[0])), grow: base[1]};
}
const digits = text => [...text].reduce((n, c) => n + (/\d/.test(c) ? 8.1 : wide(c)), 0);   // figures are all one width
const measured = new WeakMap();   // for one drawing: a scope is made anew for each
/** A column's width in this part: wide enough for the longest number it holds, its total included, and for most links. */
export function widthIn(node, column, scope) {
  if (!measured.has(scope)) measured.set(scope, new Map());
  const known = measured.get(scope), key = `${node.list}.${column.name}.${!!node.total?.includes(column.name)}`;
  if (!known.has(key)) known.set(key, measure(node, column, scope));
  return known.get(key);
}
function measure(node, column, scope) {
  const at = columnWidth(column, scope); if (column.type.bar || !["number", "link", "any"].includes(column.type.t)) return at;
  const longest = Math.max(0, ...[...rowsOf(scope, node.list).map(({row}) => rowValue(node.def, column, row, scope)), ...(node.total?.includes(column.name) ? [totalOf(node, column, rowsOf(scope, node.list), scope).value] : [])].map(v => typeof v === "number" ? digits(show(tidy(v), column.type)) : column.type.t === "link" && v ? Math.min(180, wide(show(v, column.type)) + 24) : 0));
  return {...at, width: Math.max(at.width, Math.ceil(longest + 18))};
}
// The board, the calendar and the timeline show the column they go by themselves. Groups do too, when every option has a
// group to move a row to; otherwise the column stays, so its value can still be changed by hand.
const hidesBy = node => !["table", "list"].includes(node.part) || everyGroup(node) && columnOf(node, node.by).type.t === "choice";
export const shownColumns = node => node.show ? node.show.map(name => node.def.columns.find(c => c.name === name)) : node.def.columns.filter(c => !(c.name === node.by && hidesBy(node)));
/**
 * What a board's card says under its lead: words on lines of their own, short things side by side, then what only its name
 * explains, each in a place of its own with the name before it: a number without a unit, a share, a second box, and any two
 * numbers, dates, times or ratings.
 */
export function cardLines(rest) {
  const words = c => ["text", "long", "any"].includes(c.type.t), alike = c => ["number", "date", "time", "datetime", "rating"].includes(c.type.t) && rest.filter(o => o.type.t === c.type.t).length > 1;
  const named = rest.filter(c => !words(c) && (c.type.t === "check" || c.type.bar || c.type.t === "number" && !c.type.unit || alike(c)));
  return {lines: rest.filter(words), named, short: rest.filter(c => !words(c) && !named.includes(c))};
}
/** The room one named value takes on every card of a board, so they stand in the same places; a share has a line of its own. */
export const namedWidth = (node, scope) => Math.ceil(Math.max(60, ...cardLines(leadOf(node).rest).named.filter(c => !c.type.bar).map(c => {
  const value = {check: 20, date: 76, time: 40, datetime: 104, rating: (c.type.max || 5) * 18}[c.type.t] ?? Math.max(16, ...shownRows(node, scope).map(({row}) => digits(show(rowValue(node.def, c, row, scope), c.type)) * .9));
  return wide(sayLabel(c, scope)) * .9 + 6 + value + 4;
})));
const CARD_GAP = 10;
/** The column a compact row leads with, and its checkbox. */
export function leadOf(node) {
  const columns = shownColumns(node), lead = columns.find(c => ["text", "long"].includes(c.type.t) && !c.expr) || columns.find(c => c.type.t !== "check") || columns[0];
  const box = columns.find(c => c.type.t === "check" && !c.expr && c !== lead);
  return {lead, box, rest: columns.filter(c => c !== lead && c !== box)};
}
const GUTTER = {grip: 18, remove: 26, cell: 8};
/**
 * The room the rows' own buttons take at their end: what the row that shows most of them needs. "Start" and "Stop", never
 * both there, share one place. The widest one always has its place, on an empty list too, so the first row finds it there.
 */
export function buttonRoom(node, scope) {
  if (!node.buttons?.length) return 0;
  if (!measured.has(scope)) measured.set(scope, new Map());
  const known = measured.get(scope), size = buttons => buttons.length ? Math.ceil(buttons.reduce((n, b) => n + wide(b.label) * .92 + 20 + 6, 0) + 8) : 0;
  if (!known.has(node)) known.set(node, node.buttons.some(b => b.when) ? Math.max(...node.buttons.map(b => size([b])), ...shownRows(node, scope).map(({row}) => size(node.buttons.filter(b => shown(b, {...scope, rows: [{$row: row}]}))))) : size(node.buttons));
  return known.get(node);
}
/** Whether a part is shown now ("when cond"). */
export const shown = (node, scope) => !node.when || holds(node.when, scope);
/** The words over a part that has no other place for its label. Everything else draws its label itself. */
const TITLED = ["table", "list", "board", "calendar", "timeline", "row", "column", "tabs"];
export const hasTitle = node => !!node.label && (node.part === "use" || !!node.labelled && TITLED.includes(node.part));
export const titleOf = (node, scope) => hasTitle(node) ? sayLabel(node, scope) : "";
export const figureOf = (node, scope) => { const v = run(node.expr, scope); return show(typeof v === "number" ? tidy(v) : v, node.type) || "–"; };
/** How wide a stat's figure is at its full size. Where it has less room it is drawn smaller, down to 12 px, before anything of it is cut. */
export const figureWide = text => digits(text) * SIZE.figure / 13.5 * 1.03;
/** The column that takes a row's colour: its first words, or else its first cell that is not a checkbox. */
export const toneColumn = columns => columns.find(c => ["text", "long"].includes(c.type.t)) || columns.find(c => c.type.t !== "check") || columns[0];
export function tableWidths(node, scope, width) {
  const columns = shownColumns(node).map(column => ({column, ...widthIn(node, column, scope)})), edge = (node.fixed ? 0 : GUTTER.grip + GUTTER.remove) + buttonRoom(node, scope);
  const need = edge + columns.reduce((n, c) => n + c.width, 0);
  if (width === undefined) return {columns, need};
  const spare = Math.max(0, width - need), grow = columns.reduce((n, c) => n + c.grow, 0);
  return {columns: columns.map(c => ({...c, width: c.width + (grow ? spare * c.grow / grow : spare / columns.length)})), need};
}
export function widthOf(node, spec, scope) {
  const label = sayLabel(node, scope) || "", kids = () => node.children.map(c => widthOf(c, spec, scope));
  switch (node.part) {
    case "table": return tableWidths(node, scope).need;
    case "list": return Math.max(300, 190 + besideWords(node, scope));
    case "board": return boardWide(node, scope, 180);
    case "calendar": return 300;
    case "timeline": return Math.max(320, 130 + besideWords(node, scope));
    case "row": { const w = kids(); return w.reduce((n, x) => n + x, 0) + SIZE.gap * Math.max(0, w.length - 1); }
    case "tabs": return Math.max(node.children.reduce((n, c) => n + wide(sayLabel(c, scope)) + 26, 0), ...kids());
    case "column": case "tab": case "fold": return Math.max(180, ...kids());
    case "use": return Math.max(...node.def.spec.view.map(c => widthOf(c, node.def.spec, inner(scope, node))));
    case "chart": return 280;
    case "counter": return 156;
    case "stat": return Math.ceil(Math.max(96, wide(label) * .9 + 16, figureWide(figureOf(node, scope)) + 8));
    case "progress": return Math.max(180, node.labelled ? wide(label) * .9 + digits(progressOf(node, scope).text) * .95 + 20 : 0);
    case "button": return wide(node.label) + 28;
    case "segments": return optionsOf(node.type, scope).reduce((n, o) => n + wide(o.value) + 22, 0) + (node.labelled ? wide(label) + 12 : 0);
    case "field": return node.type.t === "check" ? wide(label) + 34 : node.type.t === "datetime" ? 160 : 150;
    case "text": case "note": case "heading": return Math.min(320, wide(sayWords(node.words, scope)) + 4);
    default: return 150;
  }
}
const MOMENT_LEFT = 116;   // the date and the dot
/** What a list's or a timeline's row takes beside its words, and the least it is drawn at: with some room for the words. */
const besideWords = (node, scope) => { if (node.part === "timeline") return MOMENT_LEFT + momentRoom(node, scope).beside; const {box, rest} = leadOf(node); return (box ? 30 : 0) + rest.reduce((n, c) => n + widthIn(node, c, scope).width, 0) + (node.fixed ? 0 : GUTTER.grip + GUTTER.remove) + buttonRoom(node, scope); };
export const lineLeast = (node, scope) => besideWords(node, scope) + 110;
/** A board's columns side by side, each this wide. */
const boardWide = (node, scope, column) => Math.max(2, optionsOf(columnOf(node, node.by).type, scope).length) * (column + 10) - 10;
/** The least room a part can do with: narrower, something of it is cut or has to scroll sideways. Parts in a row that have less than this each go on on the next line. */
export function leastOf(node, spec, scope) {
  const label = sayLabel(node, scope) || "", wants = widthOf(node, spec, scope), kids = (nodes = node.children, s = spec, sc = scope) => Math.max(0, ...nodes.filter(c => shown(c, sc)).map(c => leastOf(c, s, sc)));
  const least = () => { switch (node.part) {
    case "table": case "button": case "segments": case "progress": return wants;
    case "list": case "timeline": return lineLeast(node, scope);
    case "board": return boardWide(node, scope, SIZE.boardColumn);
    case "calendar": return 250;
    case "chart": return 200;
    case "stat": return Math.max(60, wide(label) * .9, figureWide(figureOf(node, scope)) * .64) + 2;
    case "field": case "slider": case "counter": case "switch": return node.type.t === "check" ? wants : Math.max(node.part === "counter" ? 156 : 110, node.inRow ? wide(label) * .9 + 2 : 0);
    case "row": return kids(node.children.map(c => ({...c, inRow: true})));
    case "column": case "tab": case "fold": return kids();
    case "tabs": return Math.max(node.children.reduce((n, c) => n + wide(sayLabel(c, scope)) + 26, 0), kids());
    case "use": return kids(node.def.spec.view, node.def.spec, inner(scope, node));
    default: return 120;
  } };
  return Math.ceil(Math.min(wants, least()));
}
/** What a timeline's rows hold beside their words: the short cells and the row's buttons. What only its name explains has it before it, as on a board's cards. */
export function momentRoom(node, scope) {
  const {lead, box, rest} = leadOf(node), rows = shownRows(node, scope), beside = [...rest.filter(c => c.name !== node.by), ...(box ? [box] : [])], {named} = cardLines(beside.filter(c => c !== box));
  const cells = beside.map(c => c.type.t === "check" ? 28 : c.type.bar ? 112 : c.type.t === "rating" ? (c.type.max || 5) * 18 + 10 : Math.min(180, Math.max(16, ...rows.map(({row}) => wide(show(rowValue(node.def, c, row, scope), c.type)))) + 12) + (named.includes(c) ? wide(sayLabel(c, scope)) * .9 + 8 : 0));
  return {lead, cells: beside.map((column, i) => ({column, named: named.includes(column), width: Math.ceil(cells[i])})), beside: cells.reduce((n, w) => n + w, 0) + (node.buttons ? buttonRoom(node, scope) + 6 : 0)};
}
const columnOf = (node, name) => node.def.columns.find(c => c.name === name);

// ---- Groups, totals, search, row tones and charts: what they hold, for the drawing, the size and the outline alike ----

/** How wide a widget is when opened on its own. */
export const openedWidth = content => { const {spec, data} = widgetOf(content); return Math.max(560, Math.min(1100, widgetSize(spec, data).width)); };
/** What stands on a board and so may be in a card's way: not what was removed or archived, nor a container, which makes way, nor an arrow, which leads somewhere. */
export const inTheWay = ({placements, decorations}) => [...placements.filter(p => !p.archivedAt && !p.removedAt && !p.deletedAt), ...(decorations || []).filter(d => !d.container && d.type !== "line")];
/**
 * How far a card may grow: to 28 px before the nearest thing, or closer, to 8, where that shows all of it. `gaps` are the
 * distances from the card's own edge to them, so a place above or left of the board's zero is as good as any. It never
 * gives up room it has: what already stands closer, or overlaps it, only stops it from growing.
 */
const upTo = (gaps, wanted, now) => Math.min(wanted, Math.max(now, Math.min(...gaps.map(gap => wanted <= gap - 8 ? wanted : gap - 28))));
const others = (all, card) => all.filter(o => o !== card && o.id !== card.id && [o.x, o.y, o.width, o.height].every(Number.isFinite));
/** A card grows with its rows until the next thing below it; from there its rows scroll inside it. The server and the page both use this. What lies wholly on the card is not below it. */
function heightInRoom(all, card, wanted) {
  return upTo(others(all, card).filter(o => o.x < card.x + card.width && o.x + o.width > card.x && o.y > card.y && o.y + o.height > card.y + card.height).map(o => o.y - card.y), wanted, card.height);
}
/** The same sideways: a card grows wider until the next thing to its right that stands beside it at this height. */
function widthInRoom(all, card, wanted, height) {
  return upTo(others(all, card).filter(o => o.x > card.x && o.x + o.width > card.x + card.width && o.y < card.y + height && o.y + o.height > card.y && !(o.y >= card.y + card.height && o.x < card.x + card.width)).map(o => o.x - card.x), wanted, card.width);
}
const near = (a, b) => Math.abs((a ?? NaN) - b) <= 1;
/** Whether fribblr gave this card its width (fittedWidth) or its height (fitted), and no hand has set it since. */
export const ownWidth = card => near(card.fittedWidth, card.width), ownHeight = card => near(card.fitted, card.height);
/**
 * The one rule for a card's size. A width or a height that fribblr gave follows what is in the widget; one set by hand (or
 * asked for by number) stays. It grows into free room only, never over what stands beside or below. Rows make a card wider,
 * never narrower: a longer number would otherwise move the card's edge back and forth. A changed description (`edited`) does both.
 * What then still has no room goes on on the next line, or scrolls in its place with its edge faded (widget.css).
 */
export function cardSize(all, card, spec, data, {edited = false} = {}) {
  let {width, height} = card, floor = height; const mine = {wide: ownWidth(card), tall: ownHeight(card)};
  if (mine.wide) {
    const wants = widgetSize(spec, data).width, high = mine.tall ? heightInRoom(all, card, widgetSize(spec, data, wants).height) : height;
    width = widthInRoom(all, card, edited ? wants : Math.max(wants, width), high);
    if (width > card.width) floor = Math.min(floor, high);   // wider, it may stand over something it stood beside
  }
  if (mine.tall) height = heightInRoom(all, {...card, width, height: floor}, widgetSize(spec, data, width).height);
  return {width, height, ...(mine.wide ? {fittedWidth: width} : {}), ...(mine.tall ? {fitted: height} : {})};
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
const groupName = (column, value, scope) => column.type.t === "check" ? value ? sayLabel(column, scope) : `Not ${sayLabel(column, scope).toLowerCase()}` : keyOf(value) === "" ? "None" : show(typeof value === "number" ? tidy(value) : value, column.type);
/**
 * Rows gathered by a column's value: options in the order they are written, everything else in its own order (dates, times
 * and numbers rising, words by letter), blanks last. `kept` holds a row in the group it was in while its list is being used.
 */
export function groupsOf(node, scope, rows, {all = false, kept} = {}) {
  const by = columnOf(node, node.by), check = by.type.t === "check", options = check ? [{value: false}, {value: true}] : by.type.t === "choice" ? optionsOf(by.type, scope) : [];
  const groups = new Map(), group = value => { const key = keyOf(value); if (!groups.has(key)) groups.set(key, {key, value: key ? value : null, name: groupName(by, value, scope), tone: options.find(o => o.value === value)?.tone, rows: []}); return groups.get(key); };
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
  return {value, text: spent(scope) ? "" : show(tidy(value), {t: "number", unit: column.type.unit})};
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
  return {line, points, more, low, high, name: chartName(node, scope), say: v => v === null ? "–" : show(tidy(v), {t: "number", unit: node.type.unit})};
}
/** What a chart of some of the rows says about which, in its own title: "Tasks by who: not done". */
function onlyWhere(where) {
  if (!where) return "";
  const no = where.op === "not" || where.op === "!=", column = where.op === "not" ? where.a : where, word = ["=", "!="].includes(where.op) ? where.a?.at?.column && where.b?.lit : column.at?.column && column.at.of.label.toLowerCase();
  return typeof word === "string" ? `: ${no ? "not " : ""}${word}` : ": some of them";
}
function chartName(node, scope) {
  if (node.label !== undefined) return sayLabel(node, scope);
  const {fn, args: [arg]} = node.expr, column = arg?.at?.column && node.def.columns.find(c => c.name === arg.at.column), by = ` by ${sayLabel(columnOf(node, node.by), scope).toLowerCase()}${onlyWhere(node.expr.where)}`;
  if (fn === "count") return node.def.label + by;
  const what = column ? sayLabel(column, scope) : words(fn), lead = {avg: "Average", min: "Lowest", max: "Highest"}[fn];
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
/** Parts under each other; those hidden now take no room, nor a gap. */
const stackOf = (nodes, spec, scope, width) => { const on = nodes.filter(node => shown(node, scope)); return on.reduce((n, node) => n + heightOf(node, spec, scope, width), 0) + SIZE.gap * Math.max(0, on.length - 1); };
const titleHeight = (node, scope, width) => { const title = titleOf(node, scope); return title ? linesOf(title, width) * SIZE.heading + SIZE.title - SIZE.heading : 0; };
const heightOf = (node, spec, scope, width) => titleHeight(node, scope, width) + bodyHeight(node, spec, scope, width);
/** The parts of a row that show now, in the lines they take in this room, each with its width there: shared by what each wants, none below its least. As the browser lays out .w-row. */
export function acrossOf(node, spec, scope, width) {
  const lines = []; let taken = Infinity;
  for (const child of node.children) if (shown(child, scope)) {
    const part = {...child, inRow: true}, wants = widthOf(child, spec, scope), least = Math.min(width, leastOf(part, spec, scope));
    if (taken + SIZE.gap + least > width + .01) { lines.push([]); taken = -SIZE.gap; }
    lines.at(-1).push({node: part, wants, least, width: 0}); taken += SIZE.gap + least;
  }
  for (const line of lines) {
    let free = line, room = width - SIZE.gap * (line.length - 1);
    while (free.length) {
      const total = free.reduce((n, p) => n + p.wants, 0) || 1; for (const p of free) p.width = Math.max(0, room * p.wants / total);
      const short = free.filter(p => p.width < p.least); if (!short.length) break;
      for (const p of short) { p.width = p.least; room -= p.least; } free = free.filter(p => !short.includes(p));
    }
  }
  return lines;
}
function bodyHeight(node, spec, scope, width) {
  const stack = (list, s = spec, sc = scope, w = width) => stackOf(list, s, sc, w);
  switch (node.part) {
    case "table": {
      const {columns, need} = tableWidths(node, scope, width);
      const rows = shownRows(node, scope).reduce((n, {row}) => n + Math.max(1, ...columns.map(({column, width: w}) => ["text", "long"].includes(column.type.t) ? linesOf(show(rowValue(node.def, column, row, scope)), w - 17) : 1)) * SIZE.line + (SIZE.row - SIZE.line), 0);
      return SIZE.head + rows + around(node, scope, rows) + (need > width + 1 ? SIZE.scroll : 0);
    }
    case "list": {
      const {lead} = leadOf(node), least = lineLeast(node, scope), room = Math.max(width, least) - besideWords(node, scope) - 17, rows = shownRows(node, scope);
      return rows.reduce((n, {row}) => n + linesOf(show(rowValue(node.def, lead, row, scope)), room) * SIZE.line + (SIZE.row - SIZE.line), 0) + around(node, scope, rows.length) + (least > width + 1 ? SIZE.scroll : 0);
    }
    case "board": {
      const options = optionsOf(columnOf(node, node.by).type, scope), rows = shownRows(node, scope), w = Math.max(SIZE.boardColumn, (width + 10) / Math.max(1, options.length) - 10), {lead, box, rest} = leadOf(node), face = w - 24 - (box ? 25 : 0) - (node.fixed ? 0 : 27), {lines, short, named} = cardLines(rest);
      const plain = named.filter(c => !c.type.bar).length, across = Math.max(1, Math.floor((w - 28 + CARD_GAP) / (namedWidth(node, scope) + CARD_GAP))), below = (Math.ceil(plain / across) + named.length - plain) * 20;
      const said = (c, row) => show(rowValue(node.def, c, row, scope), c.type);
      const tall = options.map(o => rows.filter(({row}) => row[node.by] === o.value).reduce((n, {row}) => n + linesOf(show(rowValue(node.def, lead, row, scope)), face) * SIZE.line + 14 + lines.reduce((m, c) => m + (said(c, row) ? linesOf(said(c, row), (w - 28) * 1.1) * 18 : 0), 0) + (short.some(c => said(c, row)) ? 22 : 0) + (below ? below + 2 : 0) + (node.buttons ? SIZE.key + 6 : 0) + 8, 0));
      return 30 + Math.max(60, ...tall) + (node.fixed ? 0 : SIZE.row) + 8 + (options.length * (w + 10) - 10 > width + 1 ? SIZE.scroll : 0);
    }
    case "calendar": return 34 + 22 + 6 * 34 + 8 + SIZE.head + SIZE.row * (node.fixed ? 2 : 3);
    case "timeline": { const {lead} = leadOf(node), least = lineLeast(node, scope), room = Math.max(width, least) - besideWords(node, scope), rows = shownRows(node, scope); return (rows.length ? rows.reduce((n, {row}) => n + linesOf(show(rowValue(node.def, lead, row, scope)), room) * SIZE.line + SIZE.row - SIZE.line, 0) : SIZE.row) + (least > width + 1 ? SIZE.scroll : 0); }
    case "row": { const lines = acrossOf(node, spec, scope, width); return lines.reduce((n, line) => n + Math.max(0, ...line.map(each => heightOf(each.node, spec, scope, each.width))), 0) + SIZE.gap * Math.max(0, lines.length - 1); }
    case "column": case "tab": return stack(node.children);
    // As tall as its tallest tab. Which tab is open is one person's view and the card's size is everybody's; a card that changed
    // size with it would run into what is below it, and take the tabs from under the pointer (STATUS.md, "Tabs").
    case "tabs": return SIZE.control + SIZE.gap + Math.max(0, ...node.children.map(c => heightOf(c, spec, scope, width)));
    case "fold": return 30 + (foldOpen(node, scope.data) ? 8 + stack(node.children) : 0);
    case "use": return stack(node.def.spec.view, node.def.spec, inner(scope, node));
    // Of one height whatever they say, but worked out all the same: running out of steps adds a line to the card.
    case "stat": run(node.expr, scope); return SIZE.stat;
    case "progress": progressOf(node, scope); return SIZE.progress;
    case "chart": { const {line, points, more, name} = chartOf(node, scope); return (name ? SIZE.chartHead : 0) + (!points.length ? SIZE.row : line ? SIZE.plot : points.length * SIZE.bar + (more ? SIZE.line : 0)); }
    case "heading": return linesOf(sayWords(node.words, scope), width) * SIZE.heading;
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
  const height = stackOf(spec.view, spec, scope, Math.max(80, inside)) + (spent(scope) ? SIZE.gap + linesOf(SPENT, inside) * SIZE.line : 0);
  return {width: Math.ceil(inside) + x, height: Math.min(2400, Math.ceil(height) + y + 4)};
}

/**
 * What does not fit in a card this wide, and what it wastes: {cut: ["button \"…\""], scrolls: ["table tasks"], empty}, `empty`
 * the height a short first tab leaves under it. Figures shrink before they are cut, and texts and rows wrap: those are not here.
 */
export function fitOf(spec, data, width) {
  const scope = scopeOf(spec, data), cut = [], scrolls = []; let empty = 0;
  const walk = (nodes, s, sc, w) => { for (const node of nodes) {
    const label = sayLabel(node, sc) || "", say = (needs, name = `${node.part} "${label}"`) => { if (needs > w + 2) cut.push(name); };
    switch (node.part) {
      case "stat": say(Math.max(wide(label) * .9, figureWide(figureOf(node, sc)) * 12 / SIZE.figure)); break;
      case "button": say(wide(node.label) + 28); break;
      case "segments": say(widthOf(node, s, sc), `segments ${node.name}`); break;
      case "field": case "counter": case "slider": case "switch": if (node.inRow || node.type.t === "long") say(wide(label) * .9); break;
      case "board": if (boardWide(node, sc, SIZE.boardColumn) > w + 2) scrolls.push(`board ${node.list}`); break;
      case "table": case "list": case "timeline": if ((node.part === "table" ? tableWidths(node, sc).need : lineLeast(node, sc)) > w + 2) scrolls.push(`${node.part} ${node.list}`); break;
      case "row": for (const each of acrossOf(node, s, sc, w).flat()) walk([each.node], s, sc, each.width); break;
      case "column": case "fold": walk(node.children, s, sc, w); break;
      case "use": walk(node.def.spec.view, node.def.spec, inner(sc, node), w); break;
      case "tabs": { say(node.children.reduce((n, c) => n + wide(sayLabel(c, sc)) + 26, 0), `the names of the tabs`); const tall = node.children.map(c => heightOf(c, s, sc, w)); empty = Math.max(empty, Math.max(...tall) - tall[0]); for (const tab of node.children) walk(tab.children, s, sc, w); }
    }
  } };
  walk(spec.view, spec, scope, width - SIZE.cardPad.x);
  return {cut: [...new Set(cut)], scrolls: [...new Set(scrolls)], empty: Math.round(empty)};
}

/** What the card shows, as text: an agent's look at its work without a browser. */
export function outline(spec, data, {rows: most = 5} = {}) {
  const out = [];
  const tone = (node, scope) => { const t = node.tones?.find(t => holds(t.when, scope)); return t ? ` [${t.tone}]` : ""; };
  const walk = (nodes, scope, pad) => { for (const node of nodes) {
    const say = line => out.push(pad + line), label = sayLabel(node, scope), title = titleOf(node, scope), named = title ? ` "${title}"` : "";
    if (!shown(node, scope)) { say(`hidden now: ${node.part}${node.name || node.list ? ` ${node.name || node.list}` : label ? ` "${label}"` : ""}`); continue; }
    const onRows = () => { if (node.buttons) say(`  on every row: ${node.buttons.map(b => `button "${b.label}"${b.when ? " (at times)" : ""}`).join(", ")}`); };
    switch (node.part) {
      case "table": case "list": case "timeline": {
        const rows = shownRows(node, scope), columns = [...(node.part === "timeline" ? [columnOf(node, node.by)] : []), ...shownColumns(node)], all = (readAt(scope.data, node.list) || []).length;
        say(`${node.part} ${node.list}${named}: ${rows.length}${rows.length === all ? "" : ` of ${all}`} row${all === 1 ? "" : "s"}; ${columns.map(c => c.labelled && node.part === "table" ? `${c.name} "${sayLabel(c, scope)}"` : c.name).join(" | ")}`);
        const line = (row, pad) => { const t = rowTone(node, row, scope); say(`${pad}${columns.map(c => { const v = rowValue(node.def, c, row, scope); return c.type.t === "check" ? v ? "[x]" : "[ ]" : show(typeof v === "number" ? tidy(v) : v, c.type) || "–"; }).join(" | ")}${t ? ` [${t}]` : ""}`); };
        const some = (list, pad) => { for (const {row} of list.slice(0, most)) line(row, pad); if (list.length > most) say(`${pad}… ${list.length - most} more`); };
        const sums = list => node.total.map(name => `${name} ${totalOf(node, columnOf(node, name), list, scope).text}`).join(", ");
        if (node.search) say("  find field");
        if (["table", "list"].includes(node.part) && node.by) for (const g of partGroups(node, scope, rows)) { say(`  ${g.name} (${g.rows.length})${node.total ? `: ${sums(g.rows)}` : ""}`); some(g.rows, "    "); }
        else some(rows, "  ");
        if (node.total) say(`  total: ${sums(rows)}`); onRows(); break;
      }
      case "board": { const rows = shownRows(node, scope), {lead} = leadOf(node);
        say(`board ${node.list}${named} by ${node.by}: ${optionsOf(columnOf(node, node.by).type, scope).map(o => { const list = rows.filter(({row}) => row[node.by] === o.value); return `${o.value} (${list.length})${list.length ? ` ${list.slice(0, 3).map(({row}) => show(rowValue(node.def, lead, row, scope))).join(", ")}${list.length > 3 ? ", …" : ""}` : ""}`; }).join(" / ")}`); onRows(); break; }
      case "calendar": { const rows = shownRows(node, scope).filter(({row}) => rowValue(node.def, columnOf(node, node.by), row, scope)); say(`calendar ${node.list}${named} by ${node.by}: ${rows.length} dated`); onRows(); break; }
      case "progress": { const {value, max, text} = progressOf(node, scope); say(`progress${node.labelled ? ` "${label}"` : ""}: ${text} (${max ? Math.round(value / max * 100) : 0}%)${tone(node, scope)}`); break; }
      case "stat": say(`stat${label ? ` "${label}"` : ""}: ${figureOf(node, scope)}${tone(node, scope)}`); break;
      case "chart": { const {line, points, more, name, say: read} = chartOf(node, scope), of = line && points.length > 6 ? [...points.slice(0, 2), null, ...points.slice(-2)] : points;
        say(`chart ${node.source} by ${node.by}${name ? ` "${name}"` : ""}, ${line ? "a line" : "bars"}: ${of.map(p => p ? `${p.name} ${read(p.value)}` : "…").join(", ") || "nothing to show yet"}${more ? `, and ${more} more` : ""}`); break; }
      case "text": case "note": case "heading": say(`${node.part}: ${sayWords(node.words, scope)}${tone(node, scope)}`); break;
      case "field": case "slider": case "counter": case "switch": case "segments": say(`${node.part} ${node.part === "segments" && !node.labelled ? node.name : `"${label}"`}: ${show(readAt(scope.data, node.name), node.type) || "–"}`); break;
      case "button": say(`button "${node.label}"`); break;
      case "use": say(`use ${node.saved}${named}`); walk(node.def.spec.view, inner(scope, node), `${pad}  `); break;
      case "fold": say(`fold "${label}" ${foldOpen(node, scope.data) ? "open" : "closed"}`); walk(node.children, scope, `${pad}  `); break;
      default: say(`${node.part}${label ? ` "${label}"` : ""}`); if (node.children) walk(node.children, scope, `${pad}  `);
    }
  } };
  const top = scopeOf(spec, data); walk(spec.view, top, "");
  if (spent(top)) out.push(`note: ${SPENT}`);
  return out.join("\n");
}
/** A progress part's numbers and words. */
export function progressOf(node, scope) {
  if (node.list) {
    const all = rowsOf(scope, node.list).length, done = rowsOf(scope, node.list, {where: node.where}).length;
    return spent(scope) ? {value: 0, max: all, text: "–"} : {value: done, max: all, text: `${done} of ${all}`};
  }
  const value = Number(run(node.expr, scope)) || 0, max = node.of ? Number(run(node.of, scope)) || 0 : node.type.max ?? 1;
  if (spent(scope)) return {value: 0, max, text: "–"};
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
