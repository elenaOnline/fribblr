// Widgets inside the store: what a widget item holds, how one call changes it, and the room its card takes.
// Pure functions over workspace state, used by workspace.mjs. The language itself is public/widget-language.js.
//
// content: {kind: "widget", widget: "<description>", uses: {name: "<description>"}, data: {…}}
import {compile, mistakes, Mistake} from '../public/widget-language.js';
import {applyChanges, carryData, changesTo, readAt, startingData, stillThere, widgetOf, widgetSize, inTheWay, cardSize, ownWidth, ownHeight} from '../public/widget-data.js';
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
const isPanel = placement => ['panel', undefined].includes(placement.presentation?.mode);
/** A new card's marks: the width and the height nobody asked for by number are fribblr's (cardSize, widget-data.js). */
export function markSize(placement, given = {}) {
  if (!isPanel(placement)) return;
  if (given.width === undefined) placement.fittedWidth = placement.width;
  if (given.height === undefined) placement.fitted = placement.height;
}
const follow = (board, placement, item, how) => { const {spec, data} = widgetOf(item.content); return cardSize(inTheWay(board), placement, spec, data, how); };
/**
 * After a hand's change of size: a card made wider or narrower keeps fitting what is in it, unless its height was set as well
 * (or was before). One brought back to the size its widget wants is fribblr's again.
 */
export function refit(board, placement, was, item) {
  if (item.content?.kind !== 'widget' || !isPanel(placement) || placement.width === was.width && placement.height === was.height) return;
  const wants = sizeOf(item.content), given = {...placement, height: was.height, fittedWidth: null, fitted: was.height}, {height} = follow(board, given, item);
  if (Math.abs(placement.width - wants.width) <= 1) placement.fittedWidth = placement.width;
  if (placement.width !== was.width && ownHeight(was) && Math.abs(placement.height - was.height) < 1) placement.height = height;
  if (Math.abs(placement.height - height) <= 1) placement.fitted = placement.height;
}
/** "Fit card to content", by hand or by an agent: the size is fribblr's again, whoever set it, and the card takes what its content wants in the room there is. */
export function fitCard(board, placement, item) {
  if (item.content?.kind !== 'widget' || !isPanel(placement)) throw storeError(400, 'Only a widget\'s card has a size to fit to.');
  Object.assign(placement, follow(board, {...placement, fittedWidth: placement.width, fitted: placement.height}, item, {edited: true}));
}
/** A card put back at an earlier width: its height is worked out for it again. */
export function settle(board, placement, item) { if (item.content?.kind === 'widget') placement.fitted = placement.height = follow(board, placement, item).height; }
/** The cards of a changed widget follow it (cardSize). `sizes` takes each new size by placement id, for the page that made the change. */
function followSize(state, item, before, edited, sizes = {}) {
  let old;
  for (const board of Object.values(state.boards)) for (const placement of board.placements) {
    if (placement.itemId !== item.id || !live(placement) || !isPanel(placement)) continue;
    // A card from before widths were marked: fribblr's if it is what fribblr would have given it. Only a changed description
    // looks, as a new mark is a change of arrangement, and a move from before it could not be undone.
    if (edited && placement.fittedWidth === undefined && placement.width === (old ||= sizeOf(before)).width) placement.fittedWidth = placement.width;
    const size = follow(board, placement, item, {edited});
    if (['width', 'height', 'fittedWidth', 'fitted'].every(key => size[key] === placement[key])) continue;
    if (size.width !== placement.width || size.height !== placement.height) sizes[placement.id] = size;
    Object.assign(placement, size); board.updatedAt = new Date().toISOString();
  }
  return sizes;
}
/** The cards a widget has: how wide and high each is, whether the width and the height are fribblr's own, and the height it needs at that width. */
export const cardsOf = (state, item) => Object.values(state.boards).flatMap(board => board.placements.filter(p => p.itemId === item.id && live(p) && isPanel(p)).map(p => ({id: p.id, width: p.width, height: p.height, own: ownWidth(p), tall: ownHeight(p), needs: sizeOf(item.content, p.width).height})));
export const widgetBoards = (state, itemId) => Object.values(state.boards).filter(board => board.placements.some(p => p.itemId === itemId && live(p)));

/**
 * One change to a widget: {widget?, uses?, changes?, lenient?, fit?}. Changes name single cells, so two windows and an agent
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
  if (inverse || op.fit !== true) { item.content = content; item.updatedAt = new Date().toISOString(); }
  const sizes = followSize(state, item, before, op.widget !== undefined);
  if (op.fit === true) for (const board of widgetBoards(state, item.id)) for (const placement of board.placements) if (placement.itemId === item.id && live(placement) && isPanel(placement)) {
    const {width, height} = placement; fitCard(board, placement, item);
    if (placement.width !== width || placement.height !== height) { sizes[placement.id] = {width: placement.width, height: placement.height, fittedWidth: placement.fittedWidth, fitted: placement.fitted}; board.updatedAt = new Date().toISOString(); }
  }
  if (op.widget !== undefined || op.fit === true) result.cards = cardsOf(state, item);
  return {...result, inverse, ...(Object.keys(sizes).length ? {sizes} : {})};
}
