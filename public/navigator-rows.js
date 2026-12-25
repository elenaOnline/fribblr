// The Navigator's rows and headings. Pure: data in, markup out. Everything ↑ and ↓ reach from the search field is a
// ui-command-item (one stop, the field: ui-sdk.md § Navigator); All boards is a ui-tree.
import {escape as esc} from './workspace.js';
import {ageLabels, ageTip, ageName, holds} from './age-tags.js';
import {toDate, calendarDaysBetween} from './relative-dates.js';
import {pictureHTML, pictureOf} from './navigator-pictures.js';

export const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${body}</svg>`;
export const ICON = {
  sidebar:'<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M9.5 4.5v15"/>',
  search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  pin:'<path d="M9 4h6l-1 5 3.5 3.5h-11L10 9z"/><path d="M12 12.5V20"/>',
  right:'<path d="m9.5 6 6 6-6 6"/>', down:'<path d="m6 9.5 6 6 6-6"/>',
  shared:'<path d="M9 7h8v8M17 7 7 17"/>',
};
export const boardURL = (id, from) => `/boards/${encodeURIComponent(id)}/${from ? `?from=${encodeURIComponent(from)}` : ''}`;
const revealURL = (boardId, placementId) => `${boardURL(boardId)}${placementId ? `?reveal=${encodeURIComponent(placementId)}` : ''}`;
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const PLAIN = 6;

/** The heading a date belongs under: Today, Yesterday, Past week, then its month. */
export function section(value, now = new Date()) {
  const date = toDate(value);
  if (!date) return 'No date';
  const days = calendarDaysBetween(now, date);
  return days <= 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? 'Past week'
    : date.toLocaleDateString(undefined, date.getFullYear() === now.getFullYear() ? {month:'long'} : {month:'long', year:'numeric'});
}
const fold = text => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Highlight the search's own words, whatever their case or accents. */
export function highlight(text, terms = []) {
  text = String(text ?? '');
  if (!terms.length) return esc(text);
  let folded = ''; const at = [];
  for (let i = 0; i < text.length; i++) for (const letter of fold(text[i])) { folded += letter; at.push(i); }
  const on = new Array(text.length).fill(false);
  for (const term of terms) for (let from = term ? folded.indexOf(term) : -1; from >= 0; from = folded.indexOf(term, from + term.length)) for (let i = at[from]; i <= at[from + term.length - 1]; i++) on[i] = true;
  let out = '';
  for (let i = 0; i < text.length;) { let end = i; while (end < text.length && on[end] === on[i]) end++; out += on[i] ? `<mark>${esc(text.slice(i, end))}</mark>` : esc(text.slice(i, end)); i = end; }
  return out;
}

// One command of the field's list. A link keeps being a link (as-child): Enter and a click both go through its href.
const command = (value, html, attrs = '') => `<ui-command-item value="${esc(value)}"${attrs}>${html}</ui-command-item>`;
const link = (value, attrs, html) => command(value, `<a tabindex="-1" ${attrs}>${html}</a>`, ' as-child');
const when = (label, changed, createdAt) => label
  ? `<time class="navigator-when" data-tip="${esc(ageTip(changed, createdAt))}">${esc(label.main)}${label.sub ? `<small>${esc(label.sub)}</small>` : ''}</time>` : '<span></span>';
const inside = trail => trail?.length ? `in ${trail.map(place => place.title).join(' / ')}` : '';
const line = (text, terms, dim = false, wrap = false) => text ? `<span class="navigator-line${dim ? ' is-dim' : ''}${wrap ? ' is-wrap' : ''}">${highlight(text, terms)}</span>` : '';
// A row whose line of words is cut off shows it whole on hover.
const rowTip = text => text ? ` data-tip="${esc(text)}" data-tip-truncated=".navigator-line"` : '';

/** What happened on a board, in one line. */
export function says(entry) {
  const {total = 0, counts = {}, rows = [], changed = {}} = entry, what = changed.what || [];
  const verb = counts.added === total ? 'Added' : counts.edited === total ? 'Edited' : 'Changed';
  if (total > 1) return `${verb} ${total} items`;
  if (total === 1) return `${verb} ${rows[0]?.title || '1 item'}`;
  if (entry.preview?.kind === 'board' && !entry.preview.tiles?.length) return holds(0, entry.board.drawnCount);
  if (entry.boardAdded || what.includes('created')) return 'Added this board';
  return what.includes('added') ? 'Brought in from another board' : what.includes('drawings') ? 'Changed drawings on the board' : what.includes('removed') ? 'Removed something from the board'
    : what.includes('renamed') ? 'Renamed' : what.includes('edited') ? 'Changed its description' : 'Changed or rearranged';
}
function recentRow(entry, label, {boardId, open}) {
  const {board, total = 0, rows = [], placementIds = []} = entry, here = board.id === boardId, several = total > 1;
  const labels = several && open ? ageLabels(rows.map(row => row.changed.at)) : [];
  const run = several && open ? `<div class="navigator-run">${rows.map((row, i) => link(`run:${board.id}:${row.placementId || row.id}`, `class="navigator-run-row" data-nav-key="run-${esc(row.placementId || row.id)}" href="${esc(revealURL(board.id, row.placementId))}" data-nav-board="${esc(board.id)}" data-nav-placement="${esc(row.placementId || '')}"`,
    `${pictureHTML(row.preview, {id:row.id, title:row.title})}<span class="navigator-run-name">${esc(row.title)}<span class="sr-only">${esc(ageName(row.changed))}</span></span><time data-tip="${esc(ageTip(row.changed))}">${esc(labels[i]?.sub || labels[i]?.main || '')}</time>`)).join('')}${total > rows.length ? link(`run:${board.id}:more`, `class="navigator-run-row" href="${esc(revealURL(board.id, placementIds[0]))}" data-nav-board="${esc(board.id)}" data-nav-run="${esc(board.id)}"`, `<span></span><span class="navigator-run-name">${total - rows.length} more on the board</span>`) : ''}</div>` : '';
  const picture = total ? pictureOf(rows.map(row => row.preview && {...row.preview, itemId:row.id})) : entry.preview, text = says(entry);
  return `<div class="navigator-row${here ? ' is-here' : ''}" data-nav-key="recent-${esc(board.id)}"${several ? '' : rowTip(text)}>${pictureHTML(picture, {title:rows[0]?.title, board:true})}<div class="navigator-text">${link(`recent:${board.id}`, `class="navigator-go is-place" href="${esc(revealURL(board.id, placementIds[0]))}" data-nav-board="${esc(board.id)}" data-nav-run="${esc(board.id)}"${here ? ' aria-current="page"' : ''}`, `${esc(board.title)}<span class="sr-only">${esc(ageName(entry.changed))}</span>`)}${several ? command(`runs:${board.id}`, `<span>${esc(text)}</span>${svg(open ? ICON.down : ICON.right)}`, ` class="navigator-open-run" data-nav-open="${esc(board.id)}" aria-expanded="${open}" aria-label="${esc(`${text} on ${board.title}`)}"`) : line(text)}${line(inside(board.trail), [], true)}</div>${when(label, entry.changed)}${run}</div>`;
}
/** An item or a board, in This board and in search results. */
function plainRow(row, label, {boardId, terms = [], listing = false, lit}) {
  const board = row.type === 'board', placement = row.place?.placementId || '', here = board && row.id === boardId;
  const target = board ? row.id : row.place?.boardId || '', drawing = row.match?.decorationId || '';
  const href = target ? board ? boardURL(row.id) : revealURL(target, placement) : row.url;
  const holding = board && !row.legacy ? holds(row.itemCount, row.drawnCount) : '';
  const place = listing ? '' : inside(row.trail) + (row.placeCount > 1 ? ` and ${plural(row.placeCount - 1, 'more place')}` : '');
  const text = row.match && !row.match.name && row.match.text ? `${row.match.in === 'drawn' ? 'Text on the board: ' : ''}${row.match.text}` : '';
  const other = row.cardTitle && terms.some(term => fold(row.cardTitle).includes(term) && !fold(row.title).includes(term)) ? `Its card says ${row.cardTitle}` : '';
  const facts = [holding, place].filter(Boolean).join(' · ');
  return `<div class="navigator-row${here && !listing ? ' is-here' : ''}${lit?.has(placement) ? ' is-selected' : ''}" data-nav-key="${esc(row.type)}-${esc(row.id)}"${row.here && placement ? ` data-nav-point="${esc(placement)}"` : ''}${rowTip(facts || other)}>${pictureHTML(row.preview, {id:row.id, title:row.title, board})}<div class="navigator-text">${link(`${row.type}:${row.id}`, `class="navigator-go${board ? ' is-place' : ''}" href="${esc(href)}"${target ? ` data-nav-board="${esc(target)}"` : ''}${!board && placement ? ` data-nav-placement="${esc(placement)}"` : ''}${drawing ? ` data-nav-drawing="${esc(drawing)}"` : ''}${here ? ' aria-current="page"' : ''}`, `${highlight(row.title, terms)}<span class="sr-only">${esc(ageName(row.changed))}</span>`)}${line(facts, terms)}${line(other, terms, true)}${line(text, terms, true, true)}</div>${when(label, row.changed, row.createdAt)}</div>`;
}
const foldLine = (value, text, count = '') => command(value, `${esc(text)}<i>${count}</i>${svg(ICON.right)}`, ` class="navigator-fold" data-nav-key="${esc(value)}"`);
const group = (name, rows, key = name) => `<ui-command-group class="navigator-section" data-nav-key="section-${esc(key)}"><ui-command-group-label class="navigator-heading-line">${esc(name)}</ui-command-group-label>${rows}</ui-command-group>`;
/** Newest rows open under a day or month heading; everything older folds to one line per
 *  section, so 40 and 300 boards read alike. A handful of rows needs no headings. */
export function timed(rows, {budget, unfolded, row, now = new Date()}) {
  const labels = ageLabels(rows.map(entry => entry.changed?.at), now), groups = [];
  rows.forEach((entry, i) => { const name = section(entry.changed?.at, now); if (groups.at(-1)?.name !== name) groups.push({name, rows:[]}); groups.at(-1).rows.push([entry, labels[i]]); });
  const plain = rows.length <= PLAIN; let left = budget;
  return groups.map(({name, rows:all}) => {
    const opened = unfolded.has(name), shown = opened ? all.length : Math.min(left, all.length), rest = all.length - shown;
    if (!opened) left -= shown;
    if (!shown) return foldLine(`fold:${name}`, name, all.length);
    const body = `${all.slice(0, shown).map(([entry, label]) => row(entry, label)).join('')}${rest ? foldLine(`fold:${name}`, `${rest} more in ${name}`) : ''}`;
    return plain ? body : group(name, body);
  }).join('');
}
const none = body => `<div class="navigator-none">${body}</div>`;
export const recentMarkup = (entries, {boardId, open, unfolded}) => entries.length
  ? timed(entries, {budget:14, unfolded, row:(entry, label) => recentRow(entry, label, {boardId, open:open.has(entry.board.id)})})
  : none('<p>No boards yet.</p>');
export const hereMarkup = (rows, {boardId, unfolded, lit}) => rows.length
  ? timed(rows, {budget:40, unfolded, row:(entry, label) => plainRow(entry, label, {boardId, lit, listing:true})})
  : none('<p>Nothing is on this board yet.</p>');
export function resultsMarkup(rows, {boardId, terms, more, listing}) {
  const labels = ageLabels(rows.map(row => row.changed?.at)), named = rows.filter(row => row.match?.name !== false).length;
  const all = rows.map((row, i) => plainRow(row, labels[i], {boardId, terms, listing}));
  return all.slice(0, named).join('')
    + (named < all.length ? group(named ? 'Not in the name, but mentioned here' : 'Not in a name, but mentioned here', all.slice(named).join(''), 'mentioned') : '')
    + (more ? foldLine('nav:more', `Show ${more} more`) : '');
}
export const failedMarkup = () => none(`<p>This list could not be loaded.</p>${command('nav:retry', 'Try again', ' class="tk-btn tk-sm tk-tonal"')}`);
// Months, weekdays and bare numbers are how people type dates, which search does not read yet.
const DATE_WORD = /^(\d+(st|nd|rd|th)?|(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?|mon(day)?|tue(s(day)?)?|wed(nesday)?|thu(rs(day)?)?|fri(day)?|sat(urday)?|sun(day)?|today|yesterday))$/;
export function nothingMarkup(query, words = []) {
  const alone = words.filter(({word, count}) => count > 0 && word.length > 2 && !DATE_WORD.test(word));
  return `${none(`<p>Nothing matches “${esc(query)}”.</p>${alone.length ? `<p>Try one word:</p>${alone.map(({word, count}) => command(`try:${word}`, `${esc(word)} · ${count}`, ' class="tk-btn tk-sm tk-tonal"')).join('')}` : ''}<p>${command('nav:clear', 'Show what changed last', ' class="tk-btn tk-sm tk-tonal"')}</p>`)}<p class="navigator-note">Search reads names, descriptions, places, text drawn on boards and what widgets hold. It does not look inside files.</p>`;
}
const LIMIT = 1000;
/** Every board by name, nested, each with the newest change anywhere inside it. A board reached a second time is a
 *  shared reference (a leaf). */
export function treeMarkup(graph, {expanded, currentId}) {
  const visited = new Set(), open = []; let count = 0, truncated = false;
  const node = (id, parent) => {
    if (count >= LIMIT) { truncated = true; return ''; }
    count++;
    const board = graph.boards.get(id), repeated = visited.has(id); visited.add(id);
    const children = repeated ? '' : (graph.children.get(id) || []).map(child => node(child, id)).join('');
    const value = repeated ? `s:${parent}>${id}` : `b:${id}`, [label] = ageLabels([board.changed?.at]);
    if (children && expanded.has(id)) open.push(value);
    const lead = children ? `<ui-tree-item-indicator class="navigator-disc">${svg(ICON.right)}</ui-tree-item-indicator>` : `<span class="navigator-branch" aria-hidden="true">${repeated ? svg(ICON.shared) : ''}</span>`;
    return `<ui-tree-item value="${esc(value)}" label="${esc(board.title)}"><ui-tree-item-label as-child><a class="navigator-tree-row" href="${boardURL(id, parent)}" data-nav-board="${esc(id)}" data-tip="${esc(board.title)}${repeated ? ' · also listed above' : ''}"${repeated ? '' : ' data-tip-truncated=".navigator-name"'}>${lead}<span class="navigator-name">${esc(board.title)}</span>${label ? `<time datetime="${esc(toDate(board.changed.at).toISOString())}" data-tip="${esc(ageTip(board.changed))}">${esc(label.main)}</time>` : ''}</a></ui-tree-item-label>${children ? `<ui-tree-group>${children}</ui-tree-group>` : ''}</ui-tree-item>`;
  };
  const rows = graph.roots.map(id => node(id, null)).join('');
  if (!rows) return none('<p>No boards yet.</p>');
  const current = currentId && graph.boards.has(currentId) ? ` current="${esc(`b:${currentId}`)}"` : '';
  return `<ui-tree class="navigator-tree" aria-label="All boards" mode="none" expand-on-press="false"${current} default-expanded="${esc(open.join(','))}">${rows}</ui-tree>${truncated ? '<p class="navigator-note">More boards are available. Search by name to find them.</p>' : ''}`;
}
