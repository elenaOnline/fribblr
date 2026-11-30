// A draft's attachments (team/pointing/round4/ATTACHMENTS.md): every reference's pictures, made when the reference is
// made, stored on the server through their own small requests, and named (never carried) by the message that sends
// them. A picture never travels inside a workspace operation.
//
//   a part (or all) of an image item, on a card or in the opened picture: made here from the image file itself,
//     `crop` = the part at the file's own resolution with nothing drawn on it,
//     `context` = the picture around it, scaled down, with the part's boundary drawn (none for a whole picture);
//   anything else (a page, a document, a drawing, empty board): rendered by the server (1–3 s, a headless browser),
//     batched after the reviewer pauses, `crop` = exactly the area named, `context` = the view with the mark drawn.
//
// Nothing here holds up typing or sending: pictures are encoded off the main thread (canvas.toBlob) one at a time, and
// a send uses what is ready, waits briefly for what is being made, and leaves the rest to the server's own render.
//
// The gallery's interface (mode.attachments):
//   list()            -> [{markId, n, label, kind, pictures: [{role, state, url, width, height, bytes, type, from, reason}]}]
//                        in the draft's order; kind 'image' | 'render'; state 'making' | 'ready' | 'none'
//   refresh(markId)   -> Promise: makes that reference's pictures again
//   subscribe(fn)     -> unsubscribe; fn(list()) after every change (also a 'pointing-attachments' event on the bar)
//   settled()         -> Promise: resolves when nothing is being made
import {loadPicture, cardPictureFrame, cleanPicture, contextPicture, boundaryPainter} from './pointing-crop.js';
import {resourceURL} from './workspace.js';

const RENDER_PAUSE = 1500;      // ms after the last change before the server renders the waiting references
const SEND_WAIT = 20000;        // ms a send waits at most for pictures being made (it never holds up the composer)
const PICTURE_UPLOAD = '/api/pointing/drafts';

const plain = error => {
  const said = String(error?.message || error || '').trim().replace(/\.$/, '');
  return /failed to fetch|networkerror|load failed|network request failed/i.test(said) || error?.name === 'TypeError' ? 'the app is not answering' : said || 'it could not be saved';
};

export class Attachments {
  constructor(mode) {
    this.mode = mode;
    this.entries = new Map();      // mark id -> {key, kind, crop, context, gen, mark}
    this.listeners = new Set();
    this.work = Promise.resolve(); // pictures made in the browser, one at a time
    this.renderTimer = 0; this.rendering = null;
    this.passTimer = 0;
  }

  // ---------- the gallery's interface ----------
  list() {
    const order = this.mode.chips().map(c => c.dataset.mark);
    return order.map(id => this.entries.get(id) && this.view(id)).filter(Boolean);
  }
  view(id) {
    const e = this.entries.get(id), m = e.mark;
    const pictures = ['crop', 'context'].map(role => e[role] && {role, ...pick(e[role])}).filter(Boolean);
    return {markId: id, n: m.n, label: m.label, kind: e.kind, pictures};
  }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  refresh(id) {
    const e = this.entries.get(id); if (!e) return Promise.resolve();
    this.discard(e); this.entries.delete(id);
    this.pass(true);
    return this.settled();
  }
  async settled(ms = 60000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      const busy = [...this.entries.values()].flatMap(e => [e.job, e.renderJob]).filter(Boolean);
      if (!busy.length && !this.renderTimer && !this.rendering && !this.passTimer) return;
      // (Always through a timer: a settled promise alone would never let the timers above run.)
      await Promise.race([busy.length ? Promise.allSettled(busy) : new Promise(() => {}), new Promise(r => setTimeout(r, 200))]);
      await new Promise(r => setTimeout(r));
    }
  }
  changed() {
    clearTimeout(this.changeTimer);
    this.changeTimer = setTimeout(() => {
      const list = this.list();
      for (const fn of this.listeners) { try { fn(list); } catch {} }
      this.mode.bar?.dispatchEvent(new CustomEvent('pointing-attachments', {detail: list}));
    }, 0);
  }

  // ---------- keeping up with the draft ----------
  // The draft may have changed (a mark made, moved to its snapped outline, deleted, a message sent or given back).
  touch() { if (!this.passTimer) this.passTimer = setTimeout(() => { this.passTimer = 0; this.pass(); }, 60); }
  live() {
    const marks = new Map();
    for (const chip of this.mode.chips()) { const m = this.mode.marks.get(chip.dataset.mark); if (m) marks.set(m.id, m); }
    return marks;
  }
  held() {
    const ids = new Set(this.mode.marks.keys());   // deleted chips' marks too: Undo can bring them back
    for (const job of this.mode.outbox) for (const id of job.draft.marks.keys()) ids.add(id);
    return ids;
  }
  pass(now = false) {
    const live = this.live();
    for (const [id, m] of live) {
      const e = this.entries.get(id), key = keyOf(m);
      if (e && e.key === key) {
        e.mark = m;
        // A render that was left to a send that did not go (or failed to reach the server): made now after all.
        if (e.kind === 'render' && e.crop?.later && !e.waiting && !e.renderJob) { e.crop = {state: 'making'}; e.waiting = true; this.renderSoon(); }
        continue;
      }
      if (e) this.discard(e);
      this.start(m, key);
    }
    // Pictures of marks no longer in the draft (nor sending, nor able to come back by Undo): gone from the server too.
    const held = this.held();
    for (const [id, e] of this.entries) if (!live.has(id) && !held.has(id)) { this.discard(e); this.entries.delete(id); }
    if (now && this.waitingRenders().length) { clearTimeout(this.renderTimer); this.renderTimer = 0; this.renderSoon(0); }
    this.changed();
  }
  start(m, key) {
    const kind = this.kindOf(m), e = {key, kind, mark: m, gen: (this.entries.get(m.id)?.gen || 0) + 1, crop: {state: 'making'}};
    this.entries.set(m.id, e);
    if (kind === 'image') e.job = this.work = this.work.then(() => this.makeImage(e)).catch(() => {}).finally(() => { if (this.entries.get(m.id) === e) e.job = null; this.changed(); });
    else { e.waiting = true; this.renderSoon(); }
  }
  // Pictures the browser can make itself: a part of an image item on this board's card, or of the opened picture.
  kindOf(m) {
    if (m.place?.kind === 'item') return m.picture ? 'image' : 'render';
    const t = m.targets.length === 1 && m.targets[0].kind === 'placement' && m.targets[0].itemKind === 'image' ? m.targets[0] : null;
    return t && m.boardId === this.mode.board.snapshot?.id ? 'image' : 'render';
  }
  discard(e) {
    e.gone = true;
    for (const role of ['crop', 'context']) if (e[role]?.draft) this.drop(e[role].draft);
  }
  drop(draft) {
    fetch(`${PICTURE_UPLOAD}/${encodeURIComponent(draft)}`, {method: 'DELETE', headers: {'x-tinka-workspace': this.mode.board.client.config.workspaceId}}).catch(() => {});
  }
  async upload(blob) {
    const r = await fetch(PICTURE_UPLOAD, {method: 'POST', headers: {'Content-Type': blob.type, 'x-tinka-workspace': this.mode.board.client.config.workspaceId}, body: blob});
    let d = {}; try { d = await r.json(); } catch {}
    if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);
    return d;
  }

  // ---------- pictures made here, from the image file ----------
  async makeImage(e) {
    if (e.gone) return;
    const m = e.mark, made = await this.imageParts(m).catch(() => null);
    if (e.gone) return;
    if (!made) {
      // No picture here (the card is gone, or the picture is not this app's own file): the server renders the board.
      e.kind = 'render'; e.crop = {state: 'making'}; e.waiting = true; this.renderSoon(); return;
    }
    for (const [role, pic] of Object.entries(made)) {
      if (!pic) continue;
      try {
        const saved = await this.upload(pic.blob);
        if (e.gone) { this.drop(saved.id); return; }
        e[role] = {state: 'ready', draft: saved.id, url: saved.url, width: saved.width, height: saved.height, bytes: saved.bytes, type: saved.type, from: pic.from, ...(pic.pixels ? {pixels: pic.pixels} : {}), blob: pic.blob};
      } catch (error) {
        // Kept to try again at send; the gallery says why.
        e[role] = {state: 'none', reason: 'The picture could not be saved. Sending will try again.', detail: plain(error), blob: pic.blob, from: pic.from, ...(pic.pixels ? {pixels: pic.pixels} : {}), width: pic.width, height: pic.height};
      }
      this.changed();
    }
  }
  // {crop, context} Blobs for an image mark, or null when the browser cannot make them.
  async imageParts(m) {
    const mode = this.mode, red = mode.tones()[0];
    if (m.place?.kind === 'item') {
      const pic = await loadPicture(m.picture); if (!pic) return null;
      const s = m.snap?.shape || m.shape, b = boundsOf(s, pic);
      const vector = /\.svgz?(?:$|[?#])/i.test(m.picture);
      const crop = await cleanPicture(pic, b, {vector, screenSide: Math.max(b.w, b.h) * 2, keep: keptParts(m.snap && s)});
      if (!crop) return null;
      const area = m.tool === 'wand' ? (ctx, toCtx, k) => mode.cropSwath(ctx, toCtx, k, {shape: s}) : null;
      const context = await contextPicture(pic, b, boundaryPainter(s, {red, area, spot: m.shape.kind === 'point' ? m.shape : null}));
      return {crop: {...crop, from: `the opened image's own file, cut in the browser: ${crop.from}`}, context};
    }
    const t = m.targets[0], snap = mode.board.snapshot;
    const card = mode.world.querySelector(`.workspace-card[data-placement="${CSS.escape(t.id)}"]`);
    const p = snap.placements.find(x => x.id === t.id), item = p && snap.items?.[p.itemId];
    const file = item?.content?.kind === 'image' ? resourceURL(item.content.resource) : null;
    if (!card || !file) return null;
    const pic = await loadPicture(file); if (!pic || !card.isConnected) return null;
    const frame = cardPictureFrame(card, pic); if (!frame) return null;
    // The part named, in the file's pixels: the target's region (fractions of the card's box), within what the card shows.
    const box = card.getBoundingClientRect(), r = t.whole ? {x: 0, y: 0, w: 1, h: 1} : t.region;
    const [ax, ay] = frame.toFile(box.left + r.x * box.width, box.top + r.y * box.height);
    const [bx, by] = frame.toFile(box.left + (r.x + r.w) * box.width, box.top + (r.y + r.h) * box.height);
    const v = frame.visible, x0 = Math.max(ax, v.x), y0 = Math.max(ay, v.y), x1 = Math.min(bx, v.x + v.w), y1 = Math.min(by, v.y + v.h);
    if (x1 - x0 < 1 || y1 - y0 < 1) return null;
    const part = {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
    // The mark's outline in the file's pixels: board -> screen (the board's view now) -> file.
    const view = mode.view(), toScreen = (x, y) => [view.left + (x + view.ox) * view.zoom, view.top + (y + view.oy) * view.zoom];
    const toFile = (x, y) => frame.toFile(...toScreen(x, y)), k = view.zoom / frame.screenScale;
    const s = t.whole ? null : mapShape(m.snap?.shape || m.shape, toFile, k);
    const crop = await cleanPicture(pic, part, {vector: frame.vector, screenSide: Math.max(r.w * box.width, r.h * box.height) * (devicePixelRatio || 1), keep: keptParts(m.snap && s)});
    if (!crop) return null;
    let context = null;
    if (!t.whole) {
      const area = m.tool === 'wand' ? (ctx, toCtx, kk) => mode.cropSwath(ctx, toCtx, kk, {shape: s}) : null;
      context = await contextPicture(pic, part, boundaryPainter(s, {red, area}));
    }
    return {crop: {...crop, from: `the image item's own file, cut in the browser: ${crop.from}`}, context};
  }

  // ---------- pictures the server renders ----------
  waitingRenders() { return [...this.entries.values()].filter(e => e.kind === 'render' && e.waiting && !e.gone); }
  // After the reviewer pauses: the board may still be changing under a fresh mark (a snap settling, a card moving).
  renderSoon(delay = RENDER_PAUSE) {
    clearTimeout(this.renderTimer);
    this.renderTimer = setTimeout(() => { this.renderTimer = 0; this.renderNow(); }, delay);
  }
  renderNow() {
    if (this.rendering) { this.renderAgain = true; return this.rendering; }
    const batch = this.waitingRenders();
    if (!batch.length) return null;
    for (const e of batch) e.waiting = false;
    const marks = batch.map((e, i) => wireMark(e.mark, i + 1));
    const appearance = document.documentElement.dataset.appearance === 'dark' ? 'dark' : 'light';
    const job = (async () => {
      try {
        const r = await fetch('/api/pointing/renders', {method: 'POST', headers: {'Content-Type': 'application/json', 'x-tinka-workspace': this.mode.board.client.config.workspaceId}, body: JSON.stringify({appearance, marks})});
        let d = {}; try { d = await r.json(); } catch {}
        if (!r.ok) throw new Error(d.error || `the server answered ${r.status}`);
        for (const [i, e] of batch.entries()) {
          const got = d.pictures?.find(p => p.n === i + 1);
          if (e.gone || this.entries.get(e.mark.id) !== e) { for (const role of ['crop', 'context']) if (got?.[role]?.draft) this.drop(got[role].draft); continue; }
          if (!got || got.note) { e.crop = {state: 'none', reason: plainNote(got?.note)}; e.context = null; continue; }
          for (const role of ['crop', 'context']) e[role] = got[role] ? {state: 'ready', ...got[role]} : null;
        }
      } catch (error) {
        // Not made now: the send asks the server to render them then.
        for (const e of batch) if (!e.gone) e.crop = {state: 'none', reason: 'Not made yet. Sending will try again.', detail: plain(error), later: true};
      } finally {
        this.rendering = null; this.changed();
        if (this.renderAgain) { this.renderAgain = false; this.renderSoon(0); }
      }
    })();
    for (const e of batch) e.renderJob = job.finally(() => { e.renderJob = null; });
    this.rendering = job;
    this.changed();
    return job;
  }

  // ---------- sending ----------
  // What a message's marks name: n -> {crop: {draft, from, pixels?}, context?}. Pictures being made are waited for (at
  // most SEND_WAIT); a picture that failed to upload is tried once more; render marks not yet made are left to the
  // server's render at send. `failed` lists the marks whose own picture could not be saved.
  async forSend(job) {
    const marks = job.operation.pointing.marks, ids = job.ids;
    for (const id of ids) if (!this.entries.has(id)) { const m = job.draft.marks.get(id); if (m) this.start(m, keyOf(m)); }
    const deadline = Date.now() + SEND_WAIT;
    // Renders that have not started: the server renders them with the message itself (and, if it comes back, here).
    for (const id of ids) { const e = this.entries.get(id); if (e?.kind === 'render' && e.waiting) { e.waiting = false; e.crop = {state: 'none', reason: 'Made when you send.', later: true}; } }
    for (;;) {
      const busy = ids.map(id => this.entries.get(id)).flatMap(e => [e?.job, e?.renderJob]).filter(Boolean);
      if (!busy.length || Date.now() > deadline) break;
      await Promise.race([Promise.allSettled(busy), new Promise(r => setTimeout(r, Math.max(0, deadline - Date.now())))]);
    }
    const out = new Map(), failed = [];
    for (const [i, mark] of marks.entries()) {
      const e = this.entries.get(ids[i]); if (!e) continue;
      for (const role of ['crop', 'context']) {
        const pic = e[role];
        if (pic?.state === 'none' && pic.blob) {
          try { const saved = await this.upload(pic.blob); Object.assign(pic, {state: 'ready', draft: saved.id, url: saved.url, bytes: saved.bytes, type: saved.type, width: saved.width, height: saved.height, reason: undefined}); }
          catch { if (role === 'crop') failed.push(mark.n); }
        }
      }
      if (e.crop?.state !== 'ready') continue;
      const named = {crop: named1(e.crop)};
      if (e.context?.state === 'ready') named.context = named1(e.context);
      out.set(mark.n, named);
    }
    this.changed();
    return {pictures: out, failed};
  }
  // The server no longer has some of a message's pictures (a draft kept past a day, say): those are made again.
  async remake(job) {
    for (const id of job.ids) {
      const e = this.entries.get(id); if (!e) continue;
      for (const role of ['crop', 'context']) {
        const pic = e[role]; if (!pic?.draft) continue;
        const r = await fetch(`${PICTURE_UPLOAD}/${encodeURIComponent(pic.draft)}`, {method: 'HEAD'}).catch(() => null);
        if (r?.ok) continue;
        if (pic.blob) { pic.state = 'none'; pic.draft = null; continue; }   // uploaded again at send
        this.entries.delete(id); break;                                     // made again from the start
      }
    }
  }
  // Sent: the server has moved the pictures into the thread; nothing more to delete here.
  sent(job) { for (const id of job.ids) { const e = this.entries.get(id); if (e) { e.gone = true; this.entries.delete(id); } } this.changed(); }
}

function named1(pic) { return {draft: pic.draft, ...(pic.from ? {from: String(pic.from).slice(0, 800)} : {}), ...(pic.pixels ? {pixels: pic.pixels} : {})}; }
function pick(pic) {
  const {state, url, width, height, bytes, type, from, reason} = pic;
  return {state, ...(url ? {url} : {}), ...(width ? {width, height} : {}), ...(bytes ? {bytes} : {}), ...(type ? {type} : {}), ...(from ? {from} : {}), ...(reason ? {reason} : {})};
}
// The server's note for a mark it could not picture, as the reviewer reads it.
function plainNote(note) { return String(note || 'No picture could be made for this reference.').replace(/^No crop: /, ''); }
// What a mark's pictures depend on: where it is, what it names, what was drawn.
function keyOf(m) {
  return JSON.stringify([m.boardId, m.place || null, m.shape, m.snap || null, m.tool, m.targets.map(t => [t.kind, t.id, t.whole, t.region || null])]);
}
// A mark as the server's validator takes it (lib/feedback.mjs, the same fields a send carries).
export function wireMark(m, n) {
  return {n, tool: m.tool, ...(m.via ? {via: m.via} : {}), at: m.at, end: m.end, boardId: m.boardId, ...(m.place ? {place: m.place} : {}), shape: m.shape, ...(m.snap ? {snap: m.snap} : {}), targets: m.targets, crop: null};
}
// The parts a snapped outline of several rings names (the lines of a sentence over two lines, each line's own strip):
// the picture keeps only those and the rest of the rectangle round them is transparent. Null for one outline.
function keptParts(s) {
  if (!s || s.kind !== 'path' || !(s.rings?.length > 1)) return null;
  return s.rings.map(r => { const xs = r.map(p => p[0]), ys = r.map(p => p[1]); return {x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys)}; });
}
// A shape's box in a picture's pixels; a point names the whole picture.
function boundsOf(s, pic) {
  if (s.kind === 'point') return {x: 0, y: 0, w: pic.naturalWidth, h: pic.naturalHeight};
  if (s.kind === 'rect') return {x: s.x, y: s.y, w: s.w, h: s.h};
  const pts = s.rings?.length ? s.rings.flat() : s.points, r = s.kind === 'swath' ? s.width / 2 : 0;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); }
  return {x: x0, y: y0, w: x1 - x0, h: y1 - y0};
}
// A shape carried through `map` (board units -> file px); `k` file px per board unit, for a swath's width.
function mapShape(s, map, k) {
  const pts = list => list.map(([x, y]) => map(x, y));
  if (s.kind === 'rect') { const [x, y] = map(s.x, s.y), [x1, y1] = map(s.x + s.w, s.y + s.h); return {kind: 'rect', x, y, w: x1 - x, h: y1 - y}; }
  if (s.kind === 'point') { const [x, y] = map(s.x, s.y); return {kind: 'point', x, y}; }
  if (s.kind === 'swath') return {kind: 'swath', width: s.width * k, points: pts(s.points)};
  return {kind: 'path', points: pts(s.points), ...(s.rings?.length ? {rings: s.rings.map(pts)} : {})};
}
