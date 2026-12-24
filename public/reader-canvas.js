// The opened Tinka's canvas: the content window is a sheet on a plane that pans and
// zooms like a board. ⌘/Ctrl-scroll and pinch zoom the sheet about the pointer; the
// page and Tinka's own chrome never zoom. Explicit Fit scales to fill the stage (even past 100%):
// Fit width (the window's width in sight, from its top; pan or scroll for the rest) or Fit
// page (the whole window in sight). Pages and documents default to Fit width; images and
// other fixed-size media open at the fit their shape calls for (`shapeFit`), while initial/
// resting open (`rest()`) remains capped at 100% so small or narrow media do not blow up.
// Either fit can be chosen (`fit(mode)`), and `toggleFit` switches to the fit not in use. Back returns to the
// view before that fit. − / + stop on either fit as they pass it (`stepZoom`), and a scroll
// gesture over fixed-size content keeps to its main direction (`steadyWheel`).
// Canvas zoom magnifies a fixed-size window; it never reflows it (Window and Type size do).
// Fill (HTML's default) is the other view: the window is the whole stage, so the page lays
// out at the real available size as it does standalone, and zoom there is the browser's own
// ⌘+ / ⌘−: the page lays out at the stage's size divided by the zoom and is drawn at that
// zoom from the top left, so it still covers exactly the stage, reflows (its media queries
// see the smaller width), and scrolls natively to every edge. Fit leaves Fill for the
// saved-size surface; Fill returns at 100%. While Point and type is on inside it (`locked`), zoom magnifies the
// layout the page has instead, so what the user has pointed at stays where it was.
//
// Zooming out stops at a floor (`floorRule`). A fresh zoom-out from the floor (− presses, wheel notches or a pinch,
// shown by the leave band) goes back to the board the item lives on (onLeave; canvas.js lands on its card), as pinching
// in on a fitted photo returns to the grid in Photos. Expanded, the window fills the stage, past 100% if need be, and
// the floor is a wall: zooming out stops there and never leaves (ui-sdk.md § Zoom floor).
import {clampZoom, sameView, wheelZoomFactor, wheelSource, zoomOutGate, LEAVE_RATIO, GESTURE_GAP} from './canvas-zoom.js';

// Initial/resting fit never magnifies past 100%; explicit Fit width / Fit page may scale higher.
export const READER_FIT_MAX_ZOOM = 1;
// Leaving is the same gate as a board's (canvas-zoom.js zoomOutGate): the leave band shows it building (onLeaveProgress).
export {LEAVE_RATIO, GESTURE_GAP};
// The opening fit for images and other fixed-size media, by shape ("width first"): Fit width,
// unless Fit page would show it at WIDTH_FIRST (75%) or more of Fit width's scale, when little
// is gained by cropping, so it fits whole. Content no wider than the stage (a phone screenshot,
// an icon) fits whole, unless it is page-like and tall: at least TALL_ASPECT times as tall as
// wide (taller than any phone screen) and Fit page under TALL_SCALE of Fit width's scale; then
// Fit width (at most 100%, from the top). Neither fit passes 100%. So a 2344 × 4833 or
// 2344 × 6441 rendered page opens at its width from the top (61% in a 1440-wide stage), as do
// a portrait photo (cropped) and a 1000 × 6000 page in a wider stage (100%); landscape photos,
// slides, wide diagrams and phone screenshots show whole.
export const WIDTH_FIRST = .75, TALL_ASPECT = 2.5, TALL_SCALE = .5;
export function shapeFit(room, width, height) {
  if (![room?.width, room?.height, width, height].every(n => Number.isFinite(n) && n > 0)) return 'page';
  const byWidth = Math.min(READER_FIT_MAX_ZOOM, room.width / width), byPage = Math.min(byWidth, room.height / height);
  if (width <= room.width) return height >= TALL_ASPECT * width && byPage < TALL_SCALE * byWidth ? 'width' : 'page';
  return byPage < WIDTH_FIRST * byWidth ? 'width' : 'page';
}
// A scroll gesture keeps to its main direction until it pauses this long, unless the content
// is more than STEADY_WIDE times as wide as the stage, where sideways matters as much.
export const STEADY_PAUSE = 200, STEADY_WIDE = 1.5;
// − / + step by this factor, stopping on Fit width or Fit page when a step would pass one.
export const ZOOM_STEP = 1.25;
// A filled page zooms over the browser's own page-zoom range (25%–500%): its layout size is the
// stage divided by the zoom, so the range also bounds how large a page Tinka asks it to lay out.
export const FILL_MIN_ZOOM = .25, FILL_MAX_ZOOM = 5;
export const clampFillZoom = value => Math.max(FILL_MIN_ZOOM, Math.min(FILL_MAX_ZOOM, value));
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Whether wheel movement (dx, dy) over `target` would scroll something in Tinka's content:
// an overflowing scroll box or a scrolling page, in `target`'s frame or any frame around it up
// to `top`. Being at the end of a scroll does not count, so a document never pans the canvas.
// With `further`, a scroller counts only while it can still move that way, so a magnified window
// whose page is already at its top (or end) lets the canvas carry on, as nested scrollers chain.
const SCROLLS = /^(auto|scroll|overlay)$/;
// Whether a scroller with these extents can move along (dx, dy): at all, or (further) from where it is.
function canMove(dx, dy, {left, top, width, height, scrollWidth, scrollHeight}, further) {
  const y = dy && scrollHeight > height + 1 && (!further || (dy > 0 ? top + height < scrollHeight - 1 : top > 0));
  const x = dx && scrollWidth > width + 1 && (!further || (dx > 0 ? left + width < scrollWidth - 1 : left > 0));
  return !!(x || y);
}
function viewportScrolls(doc, dx, dy, further) {
  const win = doc.defaultView, root = doc.documentElement, body = doc.body;
  if (!win || !root) return false;
  const rs = win.getComputedStyle(root), bs = body ? win.getComputedStyle(body) : null;
  // The page's own overflow comes from the root, or from the body when the root leaves it visible.
  const ox = rs.overflowX !== 'visible' ? rs.overflowX : bs?.overflowX || 'visible';
  const oy = rs.overflowY !== 'visible' ? rs.overflowY : bs?.overflowY || 'visible';
  const el = doc.scrollingElement || root, open = value => value !== 'hidden' && value !== 'clip';
  const extent = { left: el.scrollLeft, top: el.scrollTop, width: win.innerWidth, height: win.innerHeight, scrollWidth: el.scrollWidth, scrollHeight: el.scrollHeight };
  return canMove(open(ox) ? dx : 0, open(oy) ? dy : 0, extent, further);
}
export function contentScrolls(target, dx, dy, top = window, { further = false } = {}) {
  let node = target?.nodeType === 1 ? target : target?.parentElement;
  try {
    while (node) {
      const doc = node.ownerDocument, win = doc.defaultView;
      if (!win || win === top) return false;
      const rs = win.getComputedStyle(doc.documentElement), rootVisible = rs.overflowX === 'visible' && rs.overflowY === 'visible';
      for (let el = node; el && el !== doc.documentElement; el = el.parentElement) {
        if (el === doc.body && rootVisible) continue; // the body's overflow is the page's (below)
        const style = win.getComputedStyle(el);
        const extent = { left: el.scrollLeft, top: el.scrollTop, width: el.clientWidth, height: el.clientHeight, scrollWidth: el.scrollWidth, scrollHeight: el.scrollHeight };
        if (canMove(SCROLLS.test(style.overflowX) ? dx : 0, SCROLLS.test(style.overflowY) ? dy : 0, extent, further)) return true;
      }
      if (viewportScrolls(doc, dx, dy, further)) return true;
      node = win.frameElement;
    }
  } catch { return true; } // a frame we cannot read keeps its own wheel
  return false;
}

// The stage's pattern offset changes on every pan frame and only the stage's own background reads it: registered as
// non-inherited, a pan restyles the stage alone instead of everything in the opened item (see canvas.js).
for (const name of ['--reader-pattern-x', '--reader-pattern-y']) {
  try { CSS.registerProperty({ name, syntax: '*', inherits: false }); } catch {}
}

// Saved viewports use 40–10000; decoded images may be larger. Bound layout work
// without changing their aspect ratio, and reject nonfinite/untrusted dimensions.
export function resourceSize(width, height) {
  if (![width, height].every(n => Number.isFinite(n) && n > 0)) return null;
  const scale = Math.min(1, 16384 / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export class ReaderCanvas {
  constructor(stage, plane, sheet, { onChange = () => {}, onBack = () => {}, onLeave = () => {}, onLeaveProgress = () => {}, reserveBottom = () => 0, coverBottom = () => 0, reserveRight = () => 0, onLeaveFill = () => {}, onReturnFill = () => {} } = {}) {
    Object.assign(this, { stage, plane, sheet, onChange, onBack, onLeave, reserveBottom, coverBottom, reserveRight, onLeaveFill, onReturnFill });
    this.view = { zoom: 1, x: 0, y: 0 };
    this.fitted = true;
    // The view is the floor's (whole item in sight, or a filled page at 100%), so it follows the stage as a fit does.
    this.floored = false;
    this.expanded = false;
    this.gate = zoomOutGate({ onProgress: onLeaveProgress });
    this.fitMaxZoom = READER_FIT_MAX_ZOOM;
    this.fill = false;
    // The zoom a filled page is laid out at: the view's own, except while `locked`.
    this.layoutZoom = 1;
    // The kind's rule: 'width' always opens at the window's width (pages, documents); 'page'
    // opens at the fit its shape calls for (images, PDFs, video; shapeFit).
    this.fitMode = 'page';
    // A fit the person chose (pill, % menu, F, ⇧1, ⇧2) for this Tinka, else null: the default.
    this.fitChoice = null;
    // The direction the current scroll gesture keeps to ('x' or 'y'), and when it last moved.
    this.wheelAxis = null;
    this.wheelAt = 0;
    this.backView = null;
    this.glide = 0;
    this.pointers = new Map();
    this.pan = null;
    this.pinch = null;
    this.shield = document.createElement('div');
    this.shield.className = 'reader-pan-shield';
    this.shield.hidden = true;
    this.shield.setAttribute('aria-hidden', 'true');
    stage.append(this.shield);
    this.bind();
  }
  // Native controls float over the resource; the surface owns the complete stage. fribblr: the resource is the
  // reader's slab, its side drawn below its box (depth.css), so the stage keeps a strip under it for the side, but
  // only when the strip costs no scale: content that fits at a zoom in the whole stage fits at that zoom here, and a
  // document fitted to the stage owns all of it, as upstream. Otherwise the side runs off the stage's bottom edge.
  // fribblr: `coverBottom()` is the stage's foot under something that floats over it (pointing's composer). It changes
  // neither the fits nor a filled page's size, so nothing moves as it comes or grows; the view can go up by it, so nothing
  // to point at stays under it, and the floor shows the whole window above it.
  insets() {
    const base = this.ownInsets(), cover = this.cover();
    return cover > base.bottom ? { ...base, bottom: cover } : base;
  }
  cover() { return Math.max(0, Math.ceil(this.coverBottom?.() || 0)); }
  ownInsets() {
    const none = { top: 0, right: 0, left: 0, bottom: 0 };
    // Expanded, the window fills the stage above the zoom pill (reserveBottom: the pill and its gap), so the pill never
    // covers a corner of it; the slab's side, a few pixels, runs under the pill.
    if (this.expanded) return { ...none, bottom: Math.max(0, Math.ceil(this.reserveBottom?.() || 0)) };
    // Filled, the insets are those of the saved size Fit would show.
    const saved = this.fill || (this.sheet.dataset?.size || 'fit') === 'fit';
    if ((saved && !this.resourceSize) || typeof getComputedStyle !== 'function') return none;
    const css = getComputedStyle(this.sheet);
    const strip = Math.ceil((parseFloat(css.getPropertyValue('--depth-slab')) || 0) + (parseFloat(css.getPropertyValue('--depth-edge-low')) || 0) + 1);   // and its hairline contour
    const { width, height } = this.area(), { width: w, height: h } = saved ? this.resourceSize : this.fixedSize();
    const zoom = room => Math.min(READER_FIT_MAX_ZOOM, width / w, room / h);
    return zoom(height - strip) < zoom(height) ? none : { ...none, bottom: strip };
  }
  setResourceSize(width, height) {
    const size = resourceSize(width, height);
    if (this.resourceSize?.width === size?.width && this.resourceSize?.height === size?.height) return;
    this.resourceSize = size;
    this.dropBack();
    // A late image load must not reset a view the person has already zoomed or panned.
    this.resize();
  }
  area() { return { width: this.stage.clientWidth, height: this.stage.clientHeight }; }
  // Fill: the window takes the whole stage (less a side panel floating over its right edge).
  setFill(on) { this.fill = !!on; this.layoutZoom = 1; this.dropBack(); }
  // Point and type inside the item (pointing-mode.js): zooming out stops at the floor, and a filled page keeps its
  // layout while it zooms. Leaving it gives back the view the item had, unless another item or version came since.
  get locked() { return !!this.locked_; }
  set locked(on) {
    if (this.locked === !!on) return;
    if (on) { this.unlocked = this.saveView(); if (this.floored && !this.expanded && !this.fill) this.fitted = this.floored = false; if (this.fill) this.layoutZoom = clampFillZoom(this.view.zoom); }
    this.locked_ = !!on;
    if (!on) { const before = this.unlocked; this.unlocked = null; if (before?.expanded === this.expanded) this.restoreView(before); }
  }
  // A filled page is pinned to the stage's top left and scrolls itself. While locked it can be magnified, and its foot
  // brought up from under what covers the stage's.
  pinned(zoom = this.view.zoom) { return this.fill && !(this.locked && (zoom > (this.layoutZoom || 1) * (1 + 1e-3) || this.cover() > 0)); }
  // The stage room a filled window covers on screen, whatever its zoom.
  fillArea() {
    const { width, height } = this.area(), right = Math.max(0, Math.round(this.reserveRight?.() || 0));
    return { width: Math.max(240, Math.floor(width - right)), height: Math.max(200, height) };
  }
  // Its layout size: that room divided by the zoom, as ⌘+ / ⌘− give a page a smaller or larger viewport.
  fillSize() {
    const { width, height } = this.fillArea(), zoom = clampFillZoom((this.locked ? this.layoutZoom : this.view?.zoom) || 1);
    return { width: Math.max(1, Math.round(width / zoom)), height: Math.max(1, Math.round(height / zoom)) };
  }
  // Fit acts on the saved-size surface, so it leaves Fill first.
  leaveFill() { if (!this.fill) return false; this.onLeaveFill(); this.fill = false; return true; }
  // Fit uses authored resource dimensions, or the responsive stage for documents.
  fitSize() {
    if (this.fill) return this.fillSize();
    if (this.resourceSize) return this.resourceSize;
    const { width, height } = this.area(), i = this.ownInsets();
    return { width: Math.max(240, Math.floor(width - i.left - i.right)), height: Math.max(200, Math.floor(height - i.top - i.bottom)) };
  }
  syncFitSize() {
    const { width, height } = this.fitSize();
    this.stage.style.setProperty('--reader-fit-w', `${width}px`);
    this.stage.style.setProperty('--reader-fit-h', `${height}px`);
  }
  // The stage room a fitted window has; `i`: the insets it keeps to (the fits take no account of a cover).
  fitRoom(i = this.ownInsets()) {
    const { width, height } = this.area();
    return { width: width - i.left - i.right, height: height - i.top - i.bottom };
  }
  // The fixed size the fits frame: the window, or while filled the saved size Fit returns to.
  fixedSize() {
    if (this.fill && this.resourceSize) return this.resourceSize;
    return { width: Math.max(1, this.sheet.offsetWidth), height: Math.max(1, this.sheet.offsetHeight) };
  }
  // The sizes every fit and the floor follow from, measured again only when the stage, the window or the mode changes.
  // While apply() tells its listener, the last measure stands: reading after writing would force layout every frame.
  measure() {
    if (this.applying && this.measured) return this.measured;
    const { width, height } = this.area(), dataset = this.sheet.dataset;
    const own = this.fill && this.resourceSize ? '' : `${this.sheet.offsetWidth} ${this.sheet.offsetHeight}`;
    const key = `${width} ${height} ${this.cover()} ${own} ${this.expanded} ${this.fill} ${this.fitMode} ${dataset?.size} ${this.resourceSize?.width} ${this.resourceSize?.height}`;
    if (this.measured?.key === key) return this.measured;
    const room = this.fitRoom(), { width: w, height: h } = this.fixedSize(), byWidth = room.width / w;
    const page = height => clampZoom(Math.min(byWidth, height / h)), zooms = { width: clampZoom(byWidth), page: page(room.height) };
    // The whole window in sight, above a cover too.
    const whole = this.cover() ? page(this.fitRoom(this.insets()).height) : zooms.page;
    return this.measured = { key, zooms, whole, opens: this.fitMode === 'width' ? 'width' : shapeFit(room, w, h) };
  }
  // The fit a Tinka opens at: the kind's rule, and for media its shape.
  defaultFit() { return this.measure().opens; }
  // The fit to show: the person's choice, else the default.
  currentFit() { return this.fitChoice || this.defaultFit(); }
  // A new Tinka or version starts from its kind's default fit.
  setFitMode(mode) { this.fitMode = mode === 'width' ? 'width' : 'page'; this.fitChoice = null; this.fitMaxZoom = READER_FIT_MAX_ZOOM; this.floored = false; this.unlocked = null; }
  // The zoom each explicit fit gives the fixed size (bounded only by the canvas range).
  fitZooms() { return this.measure().zooms; }
  // Whether both fits give the same zoom (something that fits either way).
  sameFits() { const z = this.fitZooms(); return Math.abs(z.width - z.page) < 1e-4; }
  // The fit the view shows now: an explicit fit's zoom (or a fit's zoom reached another way,
  // − / + or the slider); null while filled, when capped at 100% on open, or at any other zoom.
  fitInUse() {
    if (this.fill) return null;
    const z = this.fitZooms(), near = value => Math.abs(this.view.zoom - value) < 1e-3;
    if (near(z.width) && near(z.page)) return this.currentFit();
    return near(z.width) ? 'width' : near(z.page) ? 'page' : null;
  }
  // Whether the item shows as a fit does: a fit is in use, or it is at the size it opens at (its fit, never past 100%).
  atFit() {
    if (this.fill) return false;
    return !!this.fitInUse() || Math.abs(this.view.zoom - Math.min(this.fitZooms()[this.defaultFit()], READER_FIT_MAX_ZOOM)) < 1e-3;
  }
  // The pill and F: in a fit, switch to the other one; otherwise go back to the fit to show.
  toggleFit() {
    const used = this.fitInUse();
    if (!used) return this.fit(this.fitChoice);
    const to = this.sameFits() ? used : used === 'width' ? 'page' : 'width';
    return this.fit(to === this.defaultFit() ? null : to);
  }

  // ---- The floor: where zooming out stops, and from where a fresh zoom-out goes back to the board ----
  // THE RULE, all of it: the lowest zoom a zoom-out (−, wheel, pinch) reaches.
  // - A filled page: 100%, the page at the stage's own size (while locked, the layout it was locked at).
  // - Expanded: the whole item filling the stage, past 100% if need be.
  // - Everything else: the whole item in sight, at most 100%. A document sized to the stage scrolls itself, so its
  //   opening fit is already that.
  floorRule() {
    if (this.fill) return this.locked ? this.layoutZoom : 1;
    return this.expanded ? this.fitZooms().page : Math.min(READER_FIT_MAX_ZOOM, this.measure().whole);
  }
  // The lowest zoom the % menu (its slider and rows) offers: the floor, but a filled page can be chosen smaller, laid
  // out wider than the stage. From there zooming in goes back up, and a zoom-out goes to the board like any from the floor.
  lowest() { return this.fill && !this.expanded && !this.locked ? FILL_MIN_ZOOM : this.floorRule(); }
  floorZoom() { return this.floorRule(); }
  atFloor() { return this.view.zoom <= this.floorRule() * (1 + 1e-3); }
  // The same, from the floor measured at the last apply(): no reads, for code that runs after the view was written.
  atLastFloor() { return this.view.zoom <= (this.floor ?? this.floorRule()) * (1 + 1e-3); }
  // Centred at the floor; it stays there as the stage changes (while locked it keeps the zoom instead: resize()).
  toFloor() {
    this.stopGlide(); this.fitted = this.floored = !this.keeps();
    const zoom = this.floorRule();
    if (this.fill) { this.view = { zoom, x: 0, y: 0 }; this.syncFitSize(); }
    else { this.syncFitSize(); this.view = this.centred(this.floorRule()); }
    this.apply();
  }
  centred(zoom) {
    const i = this.expanded ? this.ownInsets() : this.insets(), room = this.fitRoom(i), { width: w, height: h } = this.fixedSize();
    return { zoom, x: Math.round(i.left + (room.width - w * zoom) / 2), y: Math.round(i.top + (room.height - h * zoom) / 2) };
  }
  setExpanded(on) {
    if (this.expanded === !!on) return;
    this.expanded = !!on;
    this.stage.dataset.expanded = String(this.expanded);
    this.gate.reset();
    this.dropBack();
    this.rest();
  }

  // − (dir < 0) / + (dir > 0): a ZOOM_STEP step, stopping on Fit width or Fit page (or a filled page's 100%) if it
  // passes one. Returns what zoomBy returns.
  stepZoom(dir, { repeat = false } = {}) { return this.zoomBy(dir > 0 ? ZOOM_STEP : 1 / ZOOM_STEP, undefined, undefined, { repeat }); }
  stepTarget(factor) {
    const zoom = this.view.zoom, next = zoom * factor, up = factor > 1, z = this.fill ? null : this.fitZooms();
    const stops = (z ? [z.width, z.page] : [1]).filter(s => up ? s > zoom * 1.001 && s < next * .999 : s < zoom * .999 && s > next * 1.001);
    return stops.length ? up ? Math.min(...stops) : Math.max(...stops) : next;
  }
  fittedView({ maxZoom = Infinity } = {}) {
    if (this.fill) return { zoom: this.floorRule(), x: 0, y: 0 };
    const i = this.ownInsets(), room = this.fitRoom(i);
    const { width: w, height: h } = this.fixedSize();
    const byWidth = this.currentFit() === 'width';
    const zoom = clampZoom(Math.min(maxZoom, room.width / w, byWidth ? Infinity : room.height / h));
    // A page taller than the view starts at its top; anything that fits is centered.
    const y = byWidth && h * zoom > room.height ? i.top : Math.round(i.top + (room.height - h * zoom) / 2);
    return { zoom, x: Math.round(i.left + (room.width - w * zoom) / 2), y };
  }
  clamp({ zoom, x, y }) {
    // A filled window is pinned to the stage's top left at any zoom; the page scrolls itself.
    if (this.fill && this.pinned(zoom)) return { zoom: clampFillZoom(zoom), x: 0, y: 0 };
    // Centred and bounded above the strip the slab's side stands in. Under a cover it may also stand higher: centred
    // above it, or its foot brought up to it. Nothing moves it there but the person (and the floor).
    const { width, height: stage } = this.area(), own = this.fill ? 0 : this.ownInsets?.().bottom ?? 0, cover = this.cover();
    const w = this.sheet.offsetWidth * zoom, h = this.sheet.offsetHeight * zoom;
    const lowest = room => h <= room ? (room - h) / 2 : room - h, room = stage - own;
    const top = h <= room ? lowest(room) : 0, low = cover > own ? Math.min(lowest(room), lowest(stage - cover)) : lowest(room);
    return { zoom, x: w <= width ? this.fill ? 0 : (width - w) / 2 : Math.min(0, Math.max(width - w, x)), y: Math.min(top, Math.max(low, y)) };
  }
  apply({ measured = false } = {}) {
    // Measured before anything is written, so onChange can read it without forcing style and layout mid-frame.
    if (!measured) this.measure();
    this.applying = true;
    try {
      this.floor = this.floorRule();
      this.view = this.clamp(this.view);
      const { zoom, x, y } = this.view;
      this.plane.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${zoom})`;
      // The zoom, for depth.css: the sheet's side keeps its strength on screen when zoomed out, as on a board.
      this.stage.style.setProperty('--canvas-zoom', String(zoom));
      // The board's background values: a 22-unit step (110 major) that fades out towards 25%.
      let step = 22 * zoom;
      while (step < 9) step *= 2;
      this.stage.style.setProperty('--reader-pattern-step', `${step}px`);
      this.stage.style.setProperty('--reader-pattern-fade', String(Math.max(0, Math.min(1, (zoom - .25) / .75)) ** 1.5));
      this.stage.style.setProperty('--reader-pattern-x', `${Math.round(x)}px`);
      this.stage.style.setProperty('--reader-pattern-y', `${Math.round(y)}px`);
      this.stage.dataset.fitted = String(this.fitted);
      // fribblr: a document fitted to the stage, or a filled page, fills it edge to edge, its side off the bottom
      // (reader.css reads this).
      if (this.sheet.dataset) this.sheet.dataset.flush = String(this.fill || ((this.sheet.dataset.size || 'fit') === 'fit' && !this.resourceSize));
      this.onChange(this.view);
    } finally { this.applying = false; }
  }
  stopGlide() { cancelAnimationFrame(this.glide); this.glide = 0; }
  // Any view change of your own ends Back.
  dropBack() { if (this.backView) { this.backView = null; this.onBack(false); } }
  // The resting view, without remembering where you were (opening, resizing, a new window size).
  // Auto-open stays capped at 100%; an active explicit fit refits uncapped on stage resize.
  // A filled page rests at 100% (its layout size follows the zoom, so set that first). Expanded, everything rests at
  // the expanded size, its floor.
  rest({ maxZoom = READER_FIT_MAX_ZOOM } = {}) {
    if (this.expanded && !this.fill) { this.fitMaxZoom = Infinity; this.toFloor(); return; }
    this.stopGlide(); this.fitted = true; this.floored = false; this.fitMaxZoom = maxZoom;
    if (this.fill) { this.layoutZoom = 1; this.view = { zoom: 1, x: 0, y: 0 }; }
    this.syncFitSize(); this.view = this.fittedView({ maxZoom }); this.apply();
  }
  isFitted() { return sameView(this.view, this.fittedView()); }
  // The view as it stands, to return to as it was (`locked` gives it back when the user leaves Point and type): the fit in use
  // refits to the stage as it is then; any other view returns to its own zoom and place.
  saveView() { return { view: { ...this.view }, fitted: this.fitted, floored: this.floored, fitChoice: this.fitChoice, fitMaxZoom: this.fitMaxZoom, fill: this.fill, expanded: this.expanded }; }
  restoreView(saved) {
    if (!saved || saved.fill !== this.fill) return false;
    this.stopGlide(); this.dropBack();
    Object.assign(this, { fitted: saved.fitted, floored: saved.floored, fitChoice: saved.fitChoice, fitMaxZoom: saved.fitMaxZoom });
    if (this.fill) this.layoutZoom = saved.view.zoom;
    if (this.fill || !this.fitted) this.view = { ...saved.view };
    this.resize();
    return true;
  }
  // Fit to `mode` ('width' or 'page'), kept while this Tinka stays open; with none, the default.
  // Explicit fits scale past 100% (clamped only to the canvas zoom bounds).
  fit(mode = null) {
    this.stopGlide();
    this.fitChoice = mode === 'width' || mode === 'page' ? mode : null;
    // From Fill, Back returns to the filled page at the zoom it had.
    const filled = this.fill && { fill: true, zoom: this.locked ? this.layoutZoom : this.view.zoom };
    const before = this.leaveFill() ? filled : { ...this.view };
    this.fitMaxZoom = Infinity;
    this.syncFitSize();
    const target = this.fittedView();
    this.floored = false;
    if (!before.fill && sameView(before, target)) { this.fitted = true; this.apply(); return false; }
    this.backView = before;
    this.fitted = true;
    this.view = target;
    this.apply();
    this.onBack(true);
    return true;
  }
  back() {
    if (!this.backView) return false;
    const to = this.backView;
    this.backView = null;
    this.onBack(false);
    if (to.fill) { this.onReturnFill(); this.zoomTo(to.zoom); return true; }
    this.fitted = false; this.floored = false;
    this.glideTo(to);
    return true;
  }
  glideTo(to) {
    this.stopGlide();
    if (reduced()) { this.view = { ...to }; this.apply(); return; }
    const from = { ...this.view }, start = performance.now();
    const frame = now => {
      const t = Math.min(1, (now - start) / 320), e = 1 - (1 - t) ** 3;
      this.view = { zoom: from.zoom + (to.zoom - from.zoom) * e, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      this.apply();
      this.glide = t < 1 ? requestAnimationFrame(frame) : 0;
    };
    this.glide = requestAnimationFrame(frame);
  }
  // Zoom to `zoom` keeping the stage point (sx, sy) still, as chosen by name (0, the % menu): never below lowest(), and
  // at the floor the whole item centred. A filled page instead lays out again at the new zoom (⌘+ / ⌘−) and keeps its
  // own scroll position.
  zoomTo(zoom, sx = this.stage.clientWidth / 2, sy = this.stage.clientHeight / 2) {
    this.stopGlide(); this.dropBack();
    if (this.fill && !this.locked) {
      const z = clampFillZoom(Math.max(zoom, this.lowest()));
      if (Math.abs(z - this.view.zoom) < 1e-4) return;
      this.measure();
      this.fitted = this.floored = Math.abs(z - 1) < 1e-4;
      this.view = { zoom: z, x: 0, y: 0 };
      this.syncFitSize();
      this.apply({ measured: true });
      return;
    }
    const { zoom: z0, x, y } = this.view, z = this.fill ? Math.min(FILL_MAX_ZOOM, zoom) : clampZoom(zoom);
    if (z <= this.floorRule() * (1 + 1e-3)) { this.toFloor(); return; }
    this.fitted = this.floored = false;
    this.view = { zoom: z, x: sx - (sx - x) * z / z0, y: sy - (sy - y) * z / z0 };
    this.apply();
  }
  // Zoom by `factor` about the stage point (sx, sy). `source` is 'step' (a key, a button; it stops on the fits), 'notch'
  // (a mouse-wheel click) or 'wheel' / 'pinch' (a gesture); `repeat` marks a held key. Returns 'zoomed', 'held' (at the
  // floor: nothing zoomed, the leave band may have moved) or 'leave' (onLeave has been called).
  zoomBy(factor, sx, sy, { source = 'step', repeat = false } = {}) {
    const step = source === 'step';
    if (!(factor < 1)) {
      const rest = this.gate?.back(factor, { source }) ?? factor;
      if (!(rest > 1)) return 'held';
      this.zoomTo(step ? this.stepTarget(rest) : this.view.zoom * rest, sx, sy);
      return 'zoomed';
    }
    // Expanded, or pointing inside it (pointing-mode.js sets `locked`), zooming out stops at the floor and never leaves.
    const verdict = this.gate?.out(factor, { above: !this.atFloor(), source, repeat, locked: this.expanded || this.locked }) ?? 'zoom';
    if (verdict === 'zoom') {
      this.zoomTo(Math.max(this.floorRule(), step ? this.stepTarget(factor) : this.view.zoom * factor), sx, sy);
      if (this.atLastFloor()) this.gate?.reachedFloor();
      return 'zoomed';
    }
    if (verdict === 'held') return 'held';
    this.pointers.clear(); this.pinch = null; this.pan = null;
    this.stage.classList.remove('panning');
    this.onLeave(source);
    return 'leave';
  }
  // A zoom step about a point given in this document's client coordinates.
  zoomAtClient(factor, clientX, clientY, options = { source: 'pinch' }) {
    const r = this.stage.getBoundingClientRect();
    const sx = Math.max(0, Math.min(r.width, clientX - r.left)), sy = Math.max(0, Math.min(r.height, clientY - r.top));
    return this.zoomBy(factor, sx, sy, options);
  }
  // Part of the window is out of view, on any side: there is something to pan to, and the arrow keys pan. ← and → step
  // to another item while it is all in view, or at one of its fits (atFit): canvas.js, ui-sdk.md § Shortcut map. A
  // filled page scrolls itself.
  overflows() {
    if (this.pinned()) return false;
    const { width } = this.area(), height = this.area().height - (this.insets?.().bottom ?? 0), zoom = this.view.zoom;
    return this.sheet.offsetWidth * zoom > width + 1 || this.sheet.offsetHeight * zoom > height + 1;
  }
  panBy(dx, dy) {
    if ((!dx && !dy) || this.pinned()) return;
    this.stopGlide(); this.dropBack();
    this.fitted = this.floored = false;
    this.view = { ...this.view, x: this.view.x + dx, y: this.view.y + dy };
    this.apply();
  }
  // Whether panning by (dx, dy) would move the view (the window overflows the stage that way).
  canPan(dx, dy) {
    if (this.pinned()) return false;
    const to = this.clamp({ ...this.view, x: this.view.x + dx, y: this.view.y + dy }), now = this.clamp(this.view);
    return Math.abs(to.x - now.x) >= .5 || Math.abs(to.y - now.y) >= .5;
  }
  // While locked, a view at the floor keeps its zoom as the cover grows and shrinks: the message must not resize what it
  // is about. (Expanded, the floor takes no account of the cover, and a filled page's never does.)
  keeps() { return this.locked && !this.expanded && !this.fill; }
  // A filled page keeps its zoom while the stage changes; a fitted view fits again, and one at the floor stays there (as
  // does one the floor has risen past).
  resize() {
    if (this.keeps() && !this.fitted) { this.syncFitSize(); this.apply(); }
    else if (this.fill) { this.syncFitSize(); this.apply(); }
    else if (this.fitted && !this.floored) this.rest({ maxZoom: this.fitMaxZoom ?? READER_FIT_MAX_ZOOM });
    else { this.syncFitSize(); if ((this.fitted && this.floored) || this.atFloor()) this.toFloor(); else this.apply(); }
  }
  // Holding Space over the stage lets a drag anywhere pan, even when the sheet fills it.
  setSpacePan(on) { this.shield.hidden = !on; this.stage.classList.toggle('space-pan', !!on); }
  background(target) { return target === this.stage || target === this.plane || target === this.shield; }
  // A wheel event's movement in pixels; Shift-scroll moves sideways.
  wheelDelta(event) {
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.stage.clientHeight : 1;
    let dx = event.deltaX * unit, dy = event.deltaY * unit;
    if (event.shiftKey && !dx) [dx, dy] = [dy, 0];
    return { dx, dy };
  }
  // A scroll that pans fixed-size content keeps to the gesture's main direction (so reading down
  // a page never drifts sideways) until it pauses STEADY_PAUSE ms. Shift-scroll, dragging and
  // content more than STEADY_WIDE times the stage's width still go sideways.
  steadyWheel(dx, dy, event, now = performance.now()) {
    if (event?.shiftKey || this.pinned() || this.sheet.offsetWidth * this.view.zoom >= STEADY_WIDE * this.area().width) return { dx, dy };
    if (!this.wheelAxis || now - this.wheelAt > STEADY_PAUSE) this.wheelAxis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    this.wheelAt = now;
    return this.wheelAxis === 'y' ? { dx: 0, dy } : { dx, dy: 0 };
  }
  // Pan by a wheel event's movement, steadied.
  wheelPan(dx, dy, event) {
    const steady = this.steadyWheel(dx, dy, event);
    this.panBy(-steady.dx, -steady.dy);
  }
  bind() {
    const stage = this.stage;
    stage.addEventListener('wheel', event => {
      if (event.ctrlKey || event.metaKey) { event.preventDefault(); this.zoomAtClient(wheelZoomFactor(event), event.clientX, event.clientY, { source: wheelSource(event) }); return; }
      // The window's own edge and padding pan too; wheel over content is handled where it lands.
      if (!this.background(event.target) && event.target !== this.sheet) return;
      event.preventDefault();
      const { dx, dy } = this.wheelDelta(event);
      this.wheelPan(dx, dy, event);
    }, { passive: false });
    stage.addEventListener('pointerdown', event => {
      if (!this.background(event.target) || (event.pointerType === 'mouse' && event.button !== 0)) return;
      this.stopGlide();
      this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (this.pointers.size === 1) this.pan = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
      else if (this.pointers.size === 2) {
        const [a, b] = [...this.pointers.values()];
        this.pinch = { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
        this.pan = null;
      }
    });
    stage.addEventListener('pointermove', event => {
      const point = this.pointers.get(event.pointerId);
      if (!point) return;
      const last = { ...point };
      point.x = event.clientX; point.y = event.clientY;
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        // Each move zooms by its own change in spread, so a pinch held at the floor counts only what the fingers did.
        const distance = Math.hypot(a.x - b.x, a.y - b.y) || 1, ratio = distance / this.pinch.distance;
        this.pinch.distance = distance;
        this.zoomAtClient(ratio, (a.x + b.x) / 2, (a.y + b.y) / 2, { source: 'pinch' });
        return;
      }
      if (!this.pan || this.pan.id !== event.pointerId) return;
      if (!this.pan.active && Math.hypot(event.clientX - this.pan.x, event.clientY - this.pan.y) > 4) {
        this.pan.active = true; stage.classList.add('panning');
        try { stage.setPointerCapture(event.pointerId); } catch {}
      }
      if (this.pan.active) this.panBy(event.clientX - last.x, event.clientY - last.y);
    });
    const end = event => {
      if (!this.pointers.delete(event.pointerId)) return;
      if (this.pointers.size < 2) { if (this.pinch) this.gate.end(); this.pinch = null; }  // fingers up: the band goes
      if (!this.pointers.size) { this.pan = null; stage.classList.remove('panning'); }
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    let gestureScale = 1;
    stage.addEventListener('gesturestart', event => { event.preventDefault(); gestureScale = 1; });
    stage.addEventListener('gesturechange', event => {
      event.preventDefault();
      const scale = event.scale > 0 ? event.scale : 1;
      this.zoomAtClient(scale / gestureScale, event.clientX, event.clientY, { source: 'pinch' });
      gestureScale = scale;
    });
    stage.addEventListener('gestureend', () => this.gate.end());
  }
}
