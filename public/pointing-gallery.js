// The composer's references gallery (pointing mode, round 4): every reference of the draft as the agent will receive
// it, before sending. A key at the side of the composer shows how many there are and opens a panel above it, an even
// grid of the references' pictures, each numbered as its chip and its mark on the board, with its name beneath (the
// arrangement of a folder opened from the macOS Dock; fribblr's own float, no translucency).
//
// The pictures are the files the server holds for the draft (pointing-attach.js `list()`), so what shows here is
// exactly what the agent gets. A reference whose picture is still being made says so; one with none says why.
//
// Keys: ⌥A opens the gallery with focus on its grid (from the composer, ⌥A again goes back to the composer and the
// gallery closes; if the gallery was opened by pointer and focus is still in the composer, ⌥A goes into the grid).
// In the grid: arrows, Home, End move; Enter or Space enlarges; Delete or Backspace removes the reference; any other
// typing goes to the composer. Enlarged: ← → step, Escape goes back to the grid. Escape in the grid, or anywhere while
// it is open, closes it, and focus is back in the composer.
//
// Where it sits: on the composer, rising from its key (as a Dock folder rises from its icon): its foot just above the
// composer's top, centred on the key as far as the window allows, as wide as its tiles (up to four columns) and as tall
// as its rows (up to the top bar), so it covers as little of the board as it can. It grows upward as references
// arrive, which the reviewer causes; the composer growing lifts it with it. Its words are not selectable, and a drag
// that starts on it says that pointing is done on the board.
//
// While it is open, pointing at the board keeps working: a new reference appears in the grid as it is made. Typing
// in the composer keeps it open too. A press anywhere else (the top bar, a panel) closes it.
import {sharedPopover} from './popups.js';
import {esc} from './comment-refs.js';

const TILE = 200, GAP = 10, PAD = 12, MAX_WIDTH = 980, MAX_COLS = 4;
// Its foot OFFSET above the composer; its top never above the top bar (EDGE from the window's top without one).
const EDGE = 12, OFFSET = 8;
const ICON = {
  // An even grid of four pictures.
  key: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>',
  remove: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8"/></svg>',
  prev: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m12 4.5-5.5 5.5 5.5 5.5"/></svg>',
  next: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m8 4.5 5.5 5.5-5.5 5.5"/></svg>',
  back: '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="3" y="3" width="6" height="6" rx="1.2"/><rect x="11" y="3" width="6" height="6" rx="1.2"/><rect x="3" y="11" width="6" height="6" rx="1.2"/><rect x="11" y="11" width="6" height="6" rx="1.2"/></svg>',
};
export const GALLERY_KEY_ICON = ICON.key;

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const size = p => p?.width ? `${p.width} × ${p.height} px` : '';
// A reason as a sentence (the server's notes start lower case: "the mark lies outside the rendered board.").
const sentence = text => { const t = String(text || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; };

export class Gallery {
  constructor(mode, button) {
    this.mode = mode; this.button = button;
    this.items = [];           // attachments.list(), in chip order
    this.ui = null;            // {root, content}, made on first open
    this.isOpen = false;
    this.current = null;       // mark id of the tile with the grid's one tab stop
    this.enlarged = null;      // mark id shown enlarged, or null for the grid
    this.picked = null;        // mark id lit on the board
    this.count = button.querySelector('.pointing-attach-count');
    button.addEventListener('click', e => this.press(e));
    mode.attachments.subscribe(list => this.update(list));
    // Typing in the composer puts the board's light back to plain (a reference shown from here stays lit until then).
    mode.field.addEventListener('input', () => { if (!this.isOpen) this.pick(null); });
    this.onResize = () => { if (this.isOpen) { this.layout(); this.place(); } };
    this.sync();
  }

  // ---------- the key ----------
  sync() {
    const n = this.items.length;
    this.count.textContent = String(n);
    const empty = n === 0;
    if (empty) this.button.setAttribute('aria-disabled', 'true'); else this.button.removeAttribute('aria-disabled');
    this.button.setAttribute('aria-label', empty ? 'References: none' : `References: ${n}`);
    this.button.dataset.tip = empty ? 'No references yet. Point at something to add one.' : `References (${n}): check each one before sending`;
  }
  press(e) {
    if (!this.items.length) return;
    if (this.isOpen) this.close({focus: true});
    else this.open({keyboard: e.detail === 0});
  }
  // ⌥A, from the composer or the gallery.
  key() {
    if (!this.isOpen) { if (this.items.length) this.open({keyboard: true}); else this.mode.notify?.('No references yet. Point at something to add one.'); return; }
    if (this.ui.content.contains(document.activeElement)) this.close({focus: true});
    else this.focusCurrent();
  }

  // ---------- the panel ----------
  parts() {
    if (this.ui) return this.ui;
    const ui = this.ui = sharedPopover({id: 'pointing-gallery', label: 'References', className: 'pointing-gallery'});
    const {root, content} = ui;
    root.setAttribute('modal', 'false');
    content.id = 'pointing-gallery-content';
    for (const [k, v] of [['side', 'top'], ['align', 'center'], ['side-offset', String(OFFSET)], ['collision-padding', '12'], ['initial-focus', 'none'], ['final-focus', 'none']]) content.setAttribute(k, v);
    content.tabTrigger = () => this.button;
    root.addEventListener('openchange', e => {
      if (e.detail.value) return;
      const why = e.detail.reason, ev = e.detail.event;
      // Focus moving to the composer (the field, its keys) or to nothing in particular (a press on the board keeps it
      // where it was) is not leaving: pointing and typing go on with the gallery open.
      if (why === 'focus-out') {
        const to = ev?.relatedTarget;
        if (!to || this.mode.bar.contains(to)) { e.preventDefault(); return; }
      }
      // The composer and the step keys beside the newest number (a reference one level larger or smaller, whose new
      // pictures then arrive in the grid) are part of pointing, not leaving it.
      if ((why === 'outside-press' || why === 'focus-out') && ev?.target instanceof Node && (this.mode.bar.contains(ev.target) || this.mode.stepper?.contains(ev.target))) { e.preventDefault(); return; }
      this.closed();
    });
    root.addEventListener('openchangecomplete', e => {
      if (e.detail.value || this.isOpen) return;
      const now = document.activeElement;
      if (this.mode.active && (!now || now === document.body || content.contains(now))) this.mode.focusField();
    });
    // (a drag that ended where it started on a tile is not a press on it)
    content.addEventListener('click', e => { if (this.dragged) { this.dragged = false; e.preventDefault(); e.stopPropagation(); } }, true);
    content.addEventListener('click', e => this.clicked(e));
    content.addEventListener('keydown', e => this.keydown(e));
    // Pointing at a tile lights its mark on the board (still: a heavier line, nothing moves).
    content.addEventListener('pointerover', e => { const id = e.target.closest?.('[data-mark-id]')?.dataset.markId; if (id && this.isOpen && !this.enlarged) this.pick(id); });
    content.addEventListener('pointerleave', () => { if (this.isOpen && !this.enlarged) this.pick(this.focusedId()); });
    // A drag that starts on the panel points at nothing: it says where pointing is done (and selects no words).
    content.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      const x = e.clientX, y = e.clientY, id = e.pointerId; this.dragged = false;
      const move = m => { if (m.pointerId === id && Math.hypot(m.clientX - x, m.clientY - y) > 8) { stop(); this.dragged = true; this.mode.notify?.('Point on the board: the references panel only shows them.'); } };
      const stop = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', stop, true); };
      addEventListener('pointermove', move, true); addEventListener('pointerup', stop, true);
    });
    content.addEventListener('focusin', e => {
      // The focused tile always shows its ring while focus is in the grid, however focus got there (a key after a
      // click: pointer-focus.js marks focus that follows a press as quiet).
      e.target.closest?.('.pg-tile')?.removeAttribute('data-pointer-focus');
      const id = e.target.closest?.('.pg-tile')?.dataset.markId;
      // The focused tile's reference is the one the step keys act on (⌥↑ ⌥↓ here too, and the keys beside its number).
      if (id) { this.current = id; this.syncTabStop(); this.pick(id); this.mode.stepTarget = id; this.mode.schedule?.(); }
    });
    return ui;
  }
  open({keyboard = false} = {}) {
    const {root, content} = this.parts();
    const host = this.mode.bar.closest('dialog[open]') || document.body;
    if (root.parentElement !== host) host.append(root);
    this.isOpen = true; this.enlarged = null;
    if (!this.items.some(i => i.markId === this.current)) this.current = this.items[0]?.markId || null;
    this.button.setAttribute('aria-expanded', 'true');
    this.render();
    addEventListener('resize', this.onResize);
    // On the composer, rising from its key: the anchor is the key's span along the composer's top edge.
    this.place();
    if (!this.watch && typeof ResizeObserver === 'function') this.watch = new ResizeObserver(() => { if (this.isOpen) this.fitRoom(); });
    // (the panel too: it is shown a frame or two later, and hidden it has no size to count tiles by)
    this.watch?.observe(content);
    this.watch?.observe(this.mode.bar); if (this.mode.status) this.watch?.observe(this.mode.status);
    const anchor = {getBoundingClientRect: () => { const k = this.button.getBoundingClientRect(); return new DOMRect(k.left, this.barTop(), k.width, 0); }};
    // Focus goes in once the panel is shown (it is positioned over a frame or two; a hidden tile takes no focus).
    const focusIn = (k = 0) => { if (!this.isOpen) return; this.focusCurrent(); if (k < 20 && !this.ui.content.contains(document.activeElement)) requestAnimationFrame(() => focusIn(k + 1)); };
    const go = () => { if (this.isOpen) { root.api.open({anchor}); if (keyboard) requestAnimationFrame(() => focusIn()); } };
    if (root.api) go(); else customElements.whenDefined('ui-popover').then(() => requestAnimationFrame(go));
  }
  close({focus = false} = {}) {
    if (!this.isOpen) return;
    const inside = this.ui.content.contains(document.activeElement);
    this.closed();
    this.ui.root.api?.close?.({reason: 'imperative'});
    if ((focus || inside) && this.mode.active) this.mode.focusField();
  }
  closed() {
    if (!this.isOpen) return;
    this.isOpen = false; this.enlarged = null;
    this.button.setAttribute('aria-expanded', 'false');
    removeEventListener('resize', this.onResize);
    this.watch?.disconnect();
    if (this.picked && !this.shown) this.pick(null);
    this.shown = false;
  }

  // ---------- keeping up with the draft ----------
  update(list) {
    const added = list.filter(i => !this.items.some(o => o.markId === i.markId));
    const key = list.map(sig).join('|'), same = key === this.seen;
    this.items = list; this.seen = key;
    this.sync();
    if (!this.isOpen) { if (this.picked && !list.some(i => i.markId === this.picked)) this.pick(null); else if (added.length) this.pick(null); return; }
    if (!list.length) { this.close({focus: true}); return; }
    if (same && !this.refocus) return;
    const hadFocus = this.ui.content.contains(document.activeElement) || this.refocus;
    if (!list.some(i => i.markId === this.current)) this.current = this.after ?? list[0].markId;
    if (this.enlarged && !list.some(i => i.markId === this.enlarged)) this.enlarged = this.after ?? null;
    this.after = undefined;
    this.render();
    if (hadFocus) { this.refocus = false; this.focusCurrent(); }
    // A reference made while it is open: its tile comes into view (it moved because the reviewer pointed).
    if (added.length && !this.enlarged) this.tileOf(added.at(-1).markId)?.scrollIntoView({block: 'nearest'});
  }

  // ---------- drawing ----------
  // The top of the composer (and of its status line when that shows), in the window.
  barTop() {
    const r = this.mode.bar.getBoundingClientRect(), s = this.mode.status && !this.mode.status.hidden ? this.mode.status.getBoundingClientRect() : null;
    return s && s.height ? Math.min(r.top, s.top) : r.top;
  }
  // The highest its top may go: never over the top bar (the board's, or the opened item's), which stays a place to
  // press to close the panel.
  place() {
    const head = document.getElementById(this.mode.bar.closest('dialog[open]') ? 'reader-header' : 'canvas-header')?.getBoundingClientRect();
    this.top = head && head.height ? Math.max(EDGE, head.bottom + OFFSET) : EDGE; this.fitRoom();
  }
  fitRoom() {
    if (!this.ui) return;
    let room = Math.max(160, this.barTop() - OFFSET - this.top);
    this.ui.content.style.setProperty('--pg-room', `${room}px`);
    // The grid shows whole rows: a row is never cut at its name or size line (the rule and the count say there are more).
    const head = this.ui.content.querySelector('.pg-head'), item = this.ui.content.querySelector('.pg-grid .pg-item');
    if (!this.enlarged && head && item) {
      const c = this.ui.content, edges = c.offsetHeight - c.clientHeight; // the panel's own border
      const h = item.getBoundingClientRect().height, top = head.getBoundingClientRect().height + 2 + 1 + edges, foot = GAP - 2 + 1; // (the foot ends inside the gap below the last whole row)
      const rows = Math.ceil(this.items.length / (this.cols || 1)), fit = Math.max(1, Math.floor((room - top - foot + GAP) / (h + GAP)));
      if (rows > fit) room = Math.min(room, Math.ceil(top + fit * (h + GAP) - GAP + foot));
    }
    this.ui.content.style.maxHeight = `${room}px`;
    this.more();
  }
  // As wide as its tiles: one column per reference up to what the window holds (at most four), so a panel of one
  // picture is one tile wide, not a slab.
  layout() {
    const {content} = this.ui;
    const room = Math.min(MAX_WIDTH, innerWidth - 2 * 16);
    this.cols = Math.max(1, Math.min(MAX_COLS, this.items.length, Math.floor((room - 2 * PAD + GAP) / (TILE + GAP))));
    const grid = this.cols * TILE + (this.cols - 1) * GAP + 2 * PAD;
    content.style.width = `${Math.min(room, Math.max(grid, this.enlarged ? Math.min(room, 760) : 0))}px`;
    content.style.setProperty('--pg-cols', this.cols);
  }
  // Tiles wholly out of the grid's view: the header says how many above and below (a tile partly in view is in view),
  // and a rule marks the edge they are beyond. Counted again after every scroll, by wheel or by keys.
  more() {
    const grid = this.ui?.content.querySelector('.pg-grid'), note = this.ui?.content.querySelector('.pg-below'); if (!grid || !note) return;
    const g = grid.getBoundingClientRect(), tiles = [...grid.querySelectorAll('.pg-item')].map(t => t.getBoundingClientRect());
    // (a tile counts as in view when at least half of it shows)
    const above = tiles.filter(t => t.top + t.height / 2 < g.top).length, below = tiles.filter(t => t.bottom - t.height / 2 > g.bottom).length;
    note.textContent = [above && `${above} above`, below && `${below} below`].filter(Boolean).join(' · ');
    note.hidden = !(above || below);
    grid.toggleAttribute('data-more', below > 0);
    grid.toggleAttribute('data-less', above > 0);
  }
  render() {
    const {content} = this.parts();
    this.layout();
    if (this.enlarged) { this.renderEnlarged(); this.fitRoom(); return; }
    const scroller = content.querySelector('.pg-grid'), top = scroller?.scrollTop || 0;
    const making = this.items.filter(i => i.pictures[0]?.state === 'making').length;
    const none = this.items.filter(i => i.pictures[0]?.state === 'none').length;
    const meta = [making && `${making} being made`, none && `${none} without a picture`].filter(Boolean).join(' · ');
    content.dataset.view = 'grid';
    const head = `<header class="pg-head"><h2 class="pg-title">${plural(this.items.length, 'reference')}</h2>${meta ? `<p class="pg-meta">${esc(meta)}</p>` : ''}<p class="pg-meta pg-below" hidden></p></header>`;
    // Tiles keep their element (and loaded picture) while what they show is the same.
    const old = new Map([...content.querySelectorAll('.pg-item')].map(el => [el.dataset.sig, el]));
    content.innerHTML = `${head}<ul class="pg-grid" role="list" aria-label="References">${this.items.map(i => old.has(sig(i)) ? `<li data-keep="${esc(sig(i))}"></li>` : this.tileHTML(i)).join('')}</ul>`;
    for (const slot of content.querySelectorAll('li[data-keep]')) slot.replaceWith(old.get(slot.dataset.keep));
    this.syncTabStop();
    const grid = content.querySelector('.pg-grid'); grid.scrollTop = top;
    grid.addEventListener('scroll', () => this.more(), {passive: true});
    for (const img of grid.querySelectorAll('img')) if (!img.complete) img.addEventListener('load', () => this.more(), {once: true});
    requestAnimationFrame(() => this.fitRoom());
  }
  tileHTML(i) {
    const crop = i.pictures.find(p => p.role === 'crop') || {state: 'none'}, m = this.mode.marks.get(i.markId);
    // The level first, then the item it was found in (a chip says only the level: "box", then "box · releases").
    const label = i.label || m?.label || 'Reference', name = m?.where && !m.place && !m.targets?.[0]?.whole ? `${label} · ${m.where}` : label;
    let face, meta, said;
    if (crop.state === 'ready') { face = `<img src="${esc(crop.url)}" alt="" decoding="async" loading="lazy" draggable="false">`; meta = size(crop); said = `picture ${size(crop)}`; }
    else if (crop.state === 'making') { face = '<span class="pg-state">Being made</span>'; meta = 'Being made'; said = 'picture being made'; }
    else { face = `<span class="pg-state pg-why">${esc(sentence(crop.reason) || 'No picture.')}</span>`; meta = 'No picture'; said = `no picture: ${sentence(crop.reason)}`; }
    return `<li class="pg-item" data-sig="${esc(sig(i))}" data-mark-id="${esc(i.markId)}" data-state="${crop.state}">
      <button type="button" class="pg-tile" tabindex="-1" data-mark-id="${esc(i.markId)}" aria-keyshortcuts="Enter Space Backspace Delete" aria-label="${esc(`${i.n}: ${name}, ${said}`)}">
        <span class="pg-face" data-height="sunken">${face}<b class="pointing-n">${i.n}</b></span>
        <span class="pg-name">${esc(name)}</span><span class="pg-size">${esc(meta)}</span>
      </button>
      <button type="button" class="tk-btn tk-icon pg-remove" tabindex="-1" data-remove="${esc(i.markId)}" aria-label="${esc(`Remove ${i.n}`)}" data-tip="Remove this reference">${ICON.remove}</button>
    </li>`;
  }
  renderEnlarged() {
    const {content} = this.ui, k = this.items.findIndex(i => i.markId === this.enlarged), i = this.items[k];
    if (!i) { this.enlarged = null; return this.render(); }
    content.dataset.view = 'one';
    const m = this.mode.marks.get(i.markId), label = i.label || m?.label || 'Reference', name = m?.where && !m.place && !m.targets?.[0]?.whole ? `${label} · ${m.where}` : label;
    const crop = i.pictures.find(p => p.role === 'crop') || {state: 'none'}, ctx = i.pictures.find(p => p.role === 'context');
    const figure = (p, title) => {
      if (p?.state === 'ready') return `<figure class="pg-fig"><span class="pg-frame" data-height="sunken"><img src="${esc(p.url)}" alt="${esc(`${title} for ${i.n}`)}" draggable="false"></span><figcaption>${title} <span>${esc(size(p))}</span></figcaption></figure>`;
      const said = p?.state === 'making' ? 'Being made' : (sentence(p?.reason) || 'No picture.');
      return `<figure class="pg-fig"><span class="pg-frame pg-empty" data-height="sunken"><span class="pg-state${p?.state === 'making' ? '' : ' pg-why'}">${esc(said)}</span></span><figcaption>${title}</figcaption></figure>`;
    };
    const here = this.mode.reader ? '' : `<button type="button" class="tk-btn pg-show" data-show="${esc(i.markId)}" data-tip="Close the gallery and bring this reference into view on the board">Show on board</button>`;
    content.innerHTML = `<header class="pg-head pg-head-one">
        <b class="pointing-n">${i.n}</b><h2 class="pg-title">${esc(name)}</h2><p class="pg-meta">${k + 1} of ${this.items.length}</p>
        <span class="pg-keys">
          <button type="button" class="tk-btn tk-icon" data-step="-1" aria-label="Previous reference" aria-keyshortcuts="ArrowLeft" data-tip="Previous"${k ? '' : ' aria-disabled="true"'}>${ICON.prev}</button>
          <button type="button" class="tk-btn tk-icon" data-step="1" aria-label="Next reference" aria-keyshortcuts="ArrowRight" data-tip="Next"${k < this.items.length - 1 ? '' : ' aria-disabled="true"'}>${ICON.next}</button>
          ${here}
          <button type="button" class="tk-btn pg-remove-one" data-remove="${esc(i.markId)}" aria-keyshortcuts="Backspace Delete">Remove</button>
          <button type="button" class="tk-btn tk-icon pg-back" data-back aria-label="All references" aria-keyshortcuts="Escape" data-tip="All references">${ICON.back}</button>
        </span>
      </header>
      <div class="pg-one${ctx ? '' : ' pg-one-alone'}" tabindex="-1" aria-label="${esc(`${i.n}: ${name}`)}">${figure(crop, 'Picture')}${ctx ? figure(ctx, 'Where it sits') : ''}</div>`;
  }

  // ---------- acting ----------
  tileOf(id) { return this.ui?.content.querySelector(`.pg-tile[data-mark-id="${CSS.escape(id)}"]`); }
  focusedId() { return document.activeElement?.closest?.('.pg-tile')?.dataset.markId || (this.enlarged ?? null); }
  syncTabStop() {
    for (const t of this.ui.content.querySelectorAll('.pg-tile')) t.tabIndex = t.dataset.markId === this.current ? 0 : -1;
  }
  focusCurrent() {
    if (!this.isOpen) return;
    if (this.enlarged) { this.ui.content.querySelector('.pg-one')?.focus({preventScroll: true}); return; }
    const t = this.tileOf(this.current) || this.ui.content.querySelector('.pg-tile');
    if (t) { t.focus({preventScroll: true}); t.scrollIntoView({block: 'nearest'}); requestAnimationFrame(() => this.more()); }
  }
  enlarge(id) {
    this.enlarged = id; this.current = id; this.pick(id); this.mode.stepTarget = id; this.mode.schedule?.();
    this.render();
    this.ui.content.querySelector('.pg-one')?.focus({preventScroll: true});
  }
  back() {
    const id = this.enlarged; this.enlarged = null;
    this.render(); this.current = id; this.syncTabStop(); this.focusCurrent();
  }
  step(d) {
    const k = this.items.findIndex(i => i.markId === this.enlarged), next = this.items[k + d];
    if (next) this.enlarge(next.markId);
  }
  // The reference goes from the draft as if its chip were deleted in the composer (⌘Z there brings it back).
  remove(id) {
    const field = this.mode.field, chip = field.querySelector(`.pointing-chip[data-mark="${CSS.escape(id)}"]`);
    if (!chip) return;
    const k = this.items.findIndex(i => i.markId === id), neighbour = this.items[k + 1] || this.items[k - 1];
    this.after = neighbour?.markId ?? null;
    this.refocus = this.ui.content.contains(document.activeElement);
    const caret = this.mode.caretNow?.() || null, s = getSelection();
    field.focus({preventScroll: true});
    const r = document.createRange(); r.setStartBefore(chip);
    const next = chip.nextSibling;
    if (next?.nodeType === Node.TEXT_NODE && /^[  ]/.test(next.data)) r.setEnd(next, 1); else r.setEndAfter(chip);
    s.removeAllRanges(); s.addRange(r);
    document.execCommand('delete');
    if (caret && field.contains(caret.startContainer)) { s.removeAllRanges(); s.addRange(caret); this.mode.caret = caret.cloneRange(); }
    // (Focus comes back to the gallery in update(), once the draft's next pass has the list without it.)
    this.mode.announce?.(`Reference ${this.items[k]?.n ?? ''} removed. ${/Mac|iPhone|iPad/.test(navigator.platform) ? '⌘Z' : 'Ctrl+Z'} in the message brings it back.`);
  }
  // Close, and bring the reference into view on the board with its mark lit (until the next typing or reference).
  show(id) {
    const m = this.mode.marks.get(id);
    this.shown = true; this.pick(id);
    this.close({focus: true});
    if (m && !this.mode.reader) this.mode.reveal(m, {centre: true});
  }
  pick(id) {
    if (this.picked === id) return;
    this.picked = id;
    this.mode.pickMark?.(id);
  }

  clicked(e) {
    const t = e.target;
    const rm = t.closest('[data-remove]'); if (rm) { this.remove(rm.dataset.remove); return; }
    const step = t.closest('[data-step]'); if (step) { if (step.getAttribute('aria-disabled') !== 'true') this.step(Number(step.dataset.step)); return; }
    if (t.closest('[data-back]')) { this.back(); return; }
    const show = t.closest('[data-show]'); if (show) { this.show(show.dataset.show); return; }
    const tile = t.closest('.pg-tile'); if (tile) this.enlarge(tile.dataset.markId);
  }
  keydown(e) {
    if (e.isComposing) return;
    const plain = !e.altKey && !e.ctrlKey && !e.metaKey;
    if (this.enlarged) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.back(); return; }
      if (!plain) return;
      if (e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); this.step(e.key === 'ArrowLeft' ? -1 : 1); return; }
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(this.enlarged); return; }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.back(); return; }
    } else {
      const tile = e.target.closest('.pg-tile');
      if (tile && plain) {
        const ids = this.items.map(i => i.markId), k = ids.indexOf(tile.dataset.markId), c = this.cols || 1;
        const to = {ArrowLeft: k - 1, ArrowRight: k + 1, ArrowUp: k - c, ArrowDown: k + c, Home: 0, End: ids.length - 1}[e.key];
        if (to !== undefined) { e.preventDefault(); if (to >= 0 && to < ids.length) { this.current = ids[to]; this.syncTabStop(); this.focusCurrent(); } return; }
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.enlarge(tile.dataset.markId); return; }
        if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(tile.dataset.markId); return; }
      }
    }
    // Typing goes on in the composer (the gallery stays open).
    if (plain && e.key.length === 1 && e.key !== ' ' && !e.target.closest('input,textarea')) this.mode.focusField();
  }
}

// What a tile shows: when this changes, the tile is drawn again.
function sig(i) {
  const c = i.pictures.find(p => p.role === 'crop') || {};
  return JSON.stringify([i.markId, i.n, i.label, c.state, c.url || '', c.reason || '']);
}
