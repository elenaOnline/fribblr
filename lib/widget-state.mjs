// Widgets inside the store: what a widget item holds, how one call changes it, and the room its card takes.
// Pure functions over workspace state, used by workspace.mjs. The language itself is public/widget-language.js.
//
// content: {kind: "widget", widget: "<description>", uses: {name: "<description>"}, data: {…}}
import {compile, mistakes, Mistake} from '../public/widget-language.js';
import {applyChanges, carryData, changesTo, readAt, startingData, stillThere, widgetOf, widgetSize, heightInRoom} from '../public/widget-data.js';
import {storeError} from './store.mjs';

const live = placement => !placement.archivedAt && !placement.removedAt && !placement.deletedAt;
/** Runs an action, turning a mistake in what the caller wrote into a 400 with its message. */
export function reading(action) { try { return action(); } catch (error) { if (error instanceof Mistake) throw storeError(400, error.message); throw error; } }
export function readDescription(text, uses = {}) {
  if (typeof text !== 'string' || !text.trim()) throw storeError(400, 'A widget needs its description. See widget.help.');
  const spec = compile(text, {uses});
  if (spec.errors.length) throw storeError(400, `The description does not read yet.\n${mistakes(spec.errors)}`);
  return spec;
}
/** The cheap check every write makes on every stored widget. A description is only read again when it changes. */
export function checkWidget(value) {
  if (typeof value.widget !== 'string' || value.widget.length > 20000) throw storeError(400, 'A widget needs its description as text.');
  for (const key of ['data', 'uses']) if (value[key] !== undefined && (!value[key] || typeof value[key] !== 'object' || Array.isArray(value[key]))) throw storeError(400, `Invalid widget ${key}.`);
}
const weight = content => Buffer.byteLength(JSON.stringify(content)), MOST = 2000000;
/** At most 2 MB, from the start; one that is over already may still be made smaller. */
function weigh(content, before = null) {
  const now = weight(content);
  if (now > MOST && !(before && now < weight(before))) throw storeError(400, `This widget holds too much (${(now / 1e6).toFixed(1)} MB; at most 2 MB). Take rows out, or keep some in another widget.`);
  return content;
}
/** A new widget's content: the description without its rows, and its data. `keep` data already belongs to it. */
export function newWidget(content, {keep = false} = {}) {
  const spec = readDescription(content.widget, content.uses);
  const data = reading(() => keep ? carryData(spec, content.data || {}).data : startingData(spec, content.data || {}));
  const {widget, uses, data: _, ...rest} = content;
  return weigh({...rest, widget: spec.text, ...(uses && Object.keys(uses).length ? {uses} : {}), data});
}
export const widgetTitle = content => compile(content.widget, {uses: content.uses || {}}).title;
export const sizeOf = (content, width) => { const {spec, data} = widgetOf(content); return widgetSize(spec, data, width); };

/** A place for a new card: beside or below what is there (below with room for a few more rows above it), keeping the board's shape near a screen's. */
export function openSpot(board, {width, height}) {
  const gap = 40, under = 96, boxes = [...board.placements.filter(live), ...board.decorations.filter(d => !d.container && Number.isFinite(d.x) && Number.isFinite(d.width))]
    .map(p => ({x: p.x, y: p.y, r: p.x + p.width, b: p.y + p.height}));
  if (!boxes.length) return {x: 0, y: 0};
  const left = Math.min(...boxes.map(b => b.x)), top = Math.min(...boxes.map(b => b.y)), right = Math.max(...boxes.map(b => b.r)), bottom = Math.max(...boxes.map(b => b.b));
  const spots = [{x: right + gap, y: top}, {x: left, y: bottom + under}, ...boxes.flatMap(b => [{x: b.r + gap, y: b.y}, {x: b.x, y: b.b + under}, {x: b.r + gap, y: top}])]
    .filter(s => s.x >= left && s.y >= top && !boxes.some(b => s.x < b.r + gap / 2 && s.x + width > b.x - gap / 2 && s.y < b.b + gap / 2 && s.y + height > b.y - gap / 2));
  const cost = s => { const w = Math.max(right, s.x + width) - left, h = Math.max(bottom, s.y + height) - top; return Math.max(w, h * 1.6) * 4 + s.y - top + (s.x - left) / 4; };
  return spots.sort((a, b) => cost(a) - cost(b))[0];
}
const fitted = (board, placement, wanted) => heightInRoom([...board.placements.filter(live), ...board.decorations.filter(d => !d.container)], placement, wanted);
/** A widget's card made wider or narrower keeps fitting what is in it, unless its height was set as well (or was set by hand before). */
export function refit(board, placement, was, item) {
  if (item.content?.kind !== 'widget' || placement.width === was.width || !['panel', undefined].includes(placement.presentation?.mode)) return;
  const wanted = fitted(board, placement, sizeOf(item.content, placement.width).height);
  if (Math.abs((was.fitted ?? NaN) - was.height) <= 1 && Math.abs(placement.height - was.height) < 1) placement.height = wanted;
  if (Math.abs(placement.height - wanted) <= 1) placement.fitted = placement.height;
}
/**
 * Cards still at the height fribblr gave them (placement.fitted) follow their widget; one a person has resized is left alone.
 * One a neighbour stops short keeps that mark, and grows on with its next change once there is room.
 */
function followSize(state, item, before, heights = {}) {
  for (const board of Object.values(state.boards)) for (const placement of board.placements) {
    if (placement.itemId !== item.id || !live(placement) || !['panel', undefined].includes(placement.presentation?.mode)) continue;
    // A changed description may want another width too, when there is room for it.
    if (item.content.widget !== before.widget && placement.width === sizeOf(before).width) {
      const old = sizeOf(before).height, size = sizeOf(item.content), room = [...board.placements.filter(p => live(p) && p !== placement)].every(o => o.x >= placement.x + size.width + 12 || o.x + o.width <= placement.x || o.y >= placement.y + size.height + 12 || o.y + o.height <= placement.y);
      if (Math.abs(old - placement.height) <= 1 && room && size.width !== placement.width) { Object.assign(placement, size, {fitted: size.height}); board.updatedAt = new Date().toISOString(); continue; }
    }
    const was = sizeOf(before, placement.width).height, now = sizeOf(item.content, placement.width).height;
    // One still at the height fribblr gave it is fitted again with every change: what it lacked room for may have room now.
    const follows = Math.abs((placement.fitted ?? NaN) - placement.height) <= 1;
    if (!follows && (was === now || ![was, fitted(board, placement, was), placement.fitted ?? NaN].some(h => Math.abs(h - placement.height) <= 1))) continue;
    const height = fitted(board, placement, now);
    if (height !== placement.height || placement.fitted !== height) { placement.fitted = placement.height = heights[placement.id] = height; board.updatedAt = new Date().toISOString(); }
  }
  return heights;
}
/** The cards a widget has: how wide and high each is, and the height it needs at that width. */
export const cardsOf = (state, item) => Object.values(state.boards).flatMap(board => board.placements.filter(p => p.itemId === item.id && live(p) && ['panel', undefined].includes(p.presentation?.mode)).map(({width, height}) => ({width, height, needs: sizeOf(item.content, width).height})));
export const widgetBoards = (state, itemId) => Object.values(state.boards).filter(board => board.placements.some(p => p.itemId === itemId && live(p)));

/**
 * One change to a widget: {widget?, uses?, changes?, lenient?}. Changes name single cells, so two windows and an agent
 * only meet on the same cell, where the later one wins. Returns {inverse, added, lost, ignored}. The inverse of a changed
 * description puts back what the change took and leaves what was added or changed after it.
 */
export function changeWidget(state, item, op) {
  if (item.content?.kind !== 'widget') throw storeError(400, `${item.title} is not a widget.`);
  const before = item.content, titled = item.title, result = {itemId: item.id};
  let content = before, inverse = null, retitled = false;
  if (op.widget !== undefined) {
    const uses = op.uses ?? before.uses ?? {}, spec = readDescription(op.widget, uses), old = widgetOf(before);
    const {data, lost, renamed} = carryData(spec, old.data, old.spec);
    content = {...before, widget: spec.text, data};
    if (Object.keys(uses).length) content.uses = uses; else delete content.uses;
    if (lost.length) result.lost = lost;
    const seeded = Object.entries(spec.seeds).filter(([path, rows]) => Array.isArray(rows) && rows.length && readAt(old.data, renamed.get(path) ?? path) !== undefined).map(([path]) => path);
    if (seeded.length) result.ignored = seeded;
    retitled = spec.title !== old.spec.title;
    if (op.title === undefined && spec.title && retitled) item.title = spec.title;
  }
  if (op.changes !== undefined) {
    if (!Array.isArray(op.changes) || op.changes.length > 2000) throw storeError(400, 'changes must be a list of at most 2000.');
    const {spec, data} = widgetOf(content), done = reading(() => applyChanges(spec, data, op.changes, {lenient: op.lenient === true}));
    content = {...content, data: done.data};
    if (done.added.length) result.added = done.added;   // one for each add, null for one that was skipped
    inverse = {changes: done.inverse};
  }
  if (op.widget !== undefined) {
    // What going back to the old description alone would not bring back.
    const old = widgetOf(before), now = widgetOf(content), back = carryData(old.spec, now.data, now.spec);
    inverse = {widget: before.widget, uses: before.uses || {}, changes: changesTo(old.spec, back.data, old.data, stillThere(old.spec, now.spec, back))};
  }
  if (op.title !== undefined) item.title = op.title;
  if (retitled || item.title !== titled) inverse = {...inverse, title: titled};
  weigh(content, before);
  item.content = content; item.updatedAt = new Date().toISOString();
  const heights = followSize(state, item, before);
  if (op.widget !== undefined) result.cards = cardsOf(state, item);
  return {...result, inverse, ...(Object.keys(heights).length ? {heights} : {})};
}
