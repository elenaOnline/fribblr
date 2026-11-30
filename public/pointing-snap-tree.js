// Pointing mode: which thing a gesture means (round 4). No DOM here (tests import it).
//
// Every source supplies a tree of things, computed once off the pointer's path: a picture's words, lines, paragraphs
// and boxes (pointing-snap-layout.js), a page's elements, lines and sentences (pointing-snap-dom.js), and on the board
// the card itself as the root. This file picks one of them for a gesture, by one rule for every tool and every kind of
// content:
//
//   A drag takes the thing (or the run of things side by side) whose outline is most like what was drawn: the gesture
//   is compared with the gesture a person would draw round each candidate (its box with a little room, or the ellipse
//   round that box for a loop). The best match wins when it is a good match; otherwise the drawn shape stands.
//   A click takes the smallest thing under the pointer, as a paragraph or a control, never a lone word.
//   An underline with the wand takes the line of text above it, or the part it ran under.
//
// So the size and shape of the gesture choose the level: a loop round three lines of a paragraph takes those lines, a
// box round a card takes the card, a box round a button inside the card takes the button. Nothing has to cover a
// given share of the card any more (round 2's 80 % / 60 % rule is gone): the card is just the parent of what is in it.
//
// A node: {id, level, x, y, w, h, parent (id or null)} in the gesture's units, plus whatever the source keeps on it
// (`el`, `label`). Levels, small to large: word, line, sentence, block, control, box, row, picture, element, section
// (a document's heading and what follows it), item.
// `pick` answers {kind: 'node' | 'union' | 'range', node?, members, box, rects, fit, level} or {raw: true, best}.

export const F_MIN = 0.5;        // below this best match, the drawn shape stands
export const TIE = 0.05;         // matches closer than this are a tie
export const MARGIN = 8;         // the room a person leaves round a thing they circle, screen px
export const TIGHT = 3;          // or drawn tight to its edge (round a button or a card's border), screen px
const UNION_COST = 0.97;         // a run of things must match a little better than one thing
const RECALL = 0.75;             // a thing less than this much inside the gesture is marked down (the gesture cut it)
const TEXT = new Set(['word', 'line', 'sentence', 'block']);

const area = b => Math.max(0, b.w) * Math.max(0, b.h);
export const unionBox = bs => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const b of bs) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h); } return {x: x0, y: y0, w: x1 - x0, h: y1 - y0}; };
const grow = (b, m) => ({x: b.x - m, y: b.y - m, w: b.w + 2 * m, h: b.h + 2 * m});
const holds = (o, c, t = 0) => c.x >= o.x - t && c.y >= o.y - t && c.x + c.w <= o.x + o.w + t && c.y + c.h <= o.y + o.h + t;

/** Links a flat node list into a tree: `kids` (node objects, in order), `up`, and reading order for words. */
export function linkTree(nodes) {
  const byId = new Map();
  for (const n of nodes) { byId.set(n.id, n); n.kids = []; n.up = null; }
  for (const n of nodes) { const p = n.parent != null ? byId.get(n.parent) : null; if (p && p !== n) { n.up = p; p.kids.push(n); } }
  let k = 0; for (const n of nodes) if (n.level === 'word') n.order = k++;
  return {nodes, byId, roots: nodes.filter(n => !n.up)};
}

// ---------------------------------------------------------------- the gesture as a mask

/**
 * The gesture rasterised over its bounding box (≤ `cells` a side), with row prefix sums: how much of it lies in a box,
 * an ellipse or a union of boxes costs one pass over its rows. Gestures: {kind: 'rect', x, y, w, h} · {kind: 'path',
 * points} (a closed loop) · {kind: 'area', box, contains(x, y)} (the wand's area).
 */
export function gestureMask(g, cells = 160) {
  let x0, y0, x1, y1;
  if (g.kind === 'rect') { x0 = g.x; y0 = g.y; x1 = g.x + g.w; y1 = g.y + g.h; }
  else if (g.kind === 'area') { x0 = g.box.x; y0 = g.box.y; x1 = g.box.x + g.box.w; y1 = g.box.y + g.box.h; }
  else { x0 = y0 = Infinity; x1 = y1 = -Infinity; for (const [x, y] of g.points) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  const cell = Math.max(1e-6, Math.max(x1 - x0, y1 - y0) / cells), nx = Math.max(1, Math.ceil((x1 - x0) / cell)), ny = Math.max(1, Math.ceil((y1 - y0) / cell));
  const m = new Uint8Array(nx * ny);
  if (g.kind === 'rect') m.fill(1);
  else if (g.kind === 'area') { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) m[j * nx + i] = g.contains(x0 + (i + .5) * cell, y0 + (j + .5) * cell) ? 1 : 0; }
  else {
    const P = g.points, xs = [];
    for (let j = 0; j < ny; j++) {
      const y = y0 + (j + .5) * cell; xs.length = 0;
      for (let a = 0, b = P.length - 1; a < P.length; b = a++) { const [xa, ya] = P[a], [xb, yb] = P[b]; if ((ya > y) !== (yb > y)) xs.push(xa + (y - ya) / (yb - ya) * (xb - xa)); }
      xs.sort((p, q) => p - q);
      for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) / cell - .5)); i <= Math.min(nx - 1, Math.floor((xs[k + 1] - x0) / cell - .5)); i++) m[j * nx + i] = 1;
    }
  }
  const row = new Float64Array(ny * (nx + 1)); let total = 0;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { row[j * (nx + 1) + i + 1] = row[j * (nx + 1) + i] + m[j * nx + i]; total += m[j * nx + i]; }
  // cells of row j between fractional columns a and b
  const span = (j, a, b) => {
    a = Math.max(0, Math.min(nx, a)); b = Math.max(0, Math.min(nx, b)); if (b <= a) return 0;
    const R = j * (nx + 1), at = t => { const i = Math.floor(t); return row[R + Math.min(nx, i)] + (i < nx ? (t - i) * m[j * nx + i] : 0); };
    return at(b) - at(a);
  };
  const c2 = cell * cell;
  const rowsOf = (ya, yb) => [Math.max(0, Math.floor((ya - y0) / cell - .5)), Math.min(ny - 1, Math.ceil((yb - y0) / cell - .5))];
  const inRect = r => {
    if (g.kind === 'rect') { const ix = Math.min(x1, r.x + r.w) - Math.max(x0, r.x), iy = Math.min(y1, r.y + r.h) - Math.max(y0, r.y); return ix > 0 && iy > 0 ? ix * iy : 0; }
    let s = 0; const [ja, jb] = rowsOf(r.y, r.y + r.h);
    for (let j = ja; j <= jb; j++) { const y = y0 + (j + .5) * cell; if (y < r.y || y > r.y + r.h) continue; s += span(j, (r.x - x0) / cell, (r.x + r.w - x0) / cell); }
    return s * c2;
  };
  const inEllipse = (cx, cy, rx, ry) => {
    let s = 0; const [ja, jb] = rowsOf(cy - ry, cy + ry);
    for (let j = ja; j <= jb; j++) { const y = y0 + (j + .5) * cell, t = 1 - ((y - cy) / ry) ** 2; if (t <= 0) continue; const hw = rx * Math.sqrt(t); s += span(j, (cx - hw - x0) / cell, (cx + hw - x0) / cell); }
    return s * c2;
  };
  // a union of boxes: per row, the merged x-intervals of the boxes that cross it. Returns [|G ∩ U|, |U|].
  const inRects = rs => {
    const u = unionBox(rs), [ja, jb] = [Math.floor((u.y - y0) / cell), Math.ceil((u.y + u.h - y0) / cell)];
    let s = 0, U = 0;
    for (let j = ja; j <= jb; j++) {
      const y = y0 + (j + .5) * cell, iv = [];
      for (const r of rs) if (y >= r.y && y <= r.y + r.h) iv.push([r.x, r.x + r.w]);
      if (!iv.length) continue;
      iv.sort((a, b) => a[0] - b[0]);
      let [a, b] = iv[0];
      const flush = () => { U += (b - a) * cell; if (j >= 0 && j < ny) s += span(j, (a - x0) / cell, (b - x0) / cell) * c2; };
      for (const [p, q] of iv.slice(1)) { if (p <= b) b = Math.max(b, q); else { flush(); a = p; b = q; } }
      flush();
    }
    return [s, U];
  };
  return {area: g.kind === 'rect' ? (x1 - x0) * (y1 - y0) : total * c2, box: {x: x0, y: y0, w: x1 - x0, h: y1 - y0}, inRect, inEllipse, inRects};
}

// How close the gesture is to the one a person would draw round a candidate: the IoU of the gesture with the
// candidate's box grown by m (its line strips, for text on several lines), and for a loop also with the ellipse round
// that grown box (semi-axes w/√2, h/√2: the smallest ellipse of that shape that holds it).
function likeness(G, c, loop, m) {
  const R = grow(c.box, m);
  let best;
  // a loop can follow text's lines; a box cannot (round a sentence that starts mid-line it is the lines' box)
  if (loop && c.rects && c.rects.length > 1) { const [i, U] = G.inRects(c.rects.map(r => grow(r, m))); best = i / (G.area + U - i); }
  else { const i = G.inRect(R); best = i / (G.area + area(R) - i); }
  if (loop) for (const k of [Math.SQRT2, 1.15]) {
    // the ellipse through the grown box's corners, and the flatter one a hand draws round a long thing (it cuts the
    // corners a little)
    const rx = R.w / 2 * k, ry = R.h / 2 * k, i = G.inEllipse(c.box.x + c.box.w / 2, c.box.y + c.box.h / 2, rx, ry);
    best = Math.max(best, i / (G.area + Math.PI * rx * ry - i));
  }
  return best;
}

// ---------------------------------------------------------------- drags

/**
 * The thing a drag means. `g`: rect | path | area (gestureMask's kinds); `zoom`: screen px per unit; `loop`: whether
 * the gesture is a loop (lasso, the wand's loop) rather than a box (marquee). `within`: only these nodes' descendants
 * (stepping in). `floor`: the match below which the drawn shape stands.
 */
export function pick(tree, g, {zoom = 1, loop = g.kind !== 'rect', within = null, floor = F_MIN, margin = MARGIN, below = Infinity} = {}) {
  const G = gestureMask(g), m = margin / zoom, mt = Math.min(margin, TIGHT) / zoom, gb = G.box;
  const near = n => n.x < gb.x + gb.w + m && n.x + n.w > gb.x - m && n.y < gb.y + gb.h + m && n.y + n.h > gb.y - m;
  const live = [];
  for (const n of tree.nodes) if (near(n) && area(n) > 0 && (!within || inside(n, within))) live.push(n);
  // How much of a thing lies inside the gesture: of its box, or for text on several lines, of its lines (a paragraph
  // whose last line is short is the shape of its lines, not of its box).
  const r = new Map();
  for (const n of live) { const rs = stripsOfNode(n); r.set(n, rs ? Math.min(1, rs.reduce((s, q) => s + G.inRect(q), 0) / Math.max(1e-9, rs.reduce((s, q) => s + area(q), 0))) : Math.min(1, G.inRect(n) / area(n))); }
  const same = (a, b) => Math.abs(a.x - b.x) <= 2 / zoom && Math.abs(a.y - b.y) <= 2 / zoom && Math.abs(a.x + a.w - b.x - b.w) <= 2 / zoom && Math.abs(a.y + a.h - b.y - b.h) <= 2 / zoom;
  const cands = [];
  for (const n of live) {
    if (r.get(n) < 0.5) continue;
    // a thing the size of its parent is that parent (a card and its own fill, a button and its one label): one candidate
    if (n.up && same(n, n.up) && (!within || inside(n.up, within))) continue;
    cands.push({kind: 'node', node: n, members: [n], box: n, r: r.get(n), level: n.level, rects: stripsOfNode(n)});
  }
  // Runs of siblings: the children of one node, of one level, that the gesture took (each at least half inside, or each
  // nearly wholly inside: the two readings of its edge).
  const parents = new Set();
  for (const n of live) if (n.up && r.get(n) >= 0.5) parents.add(n.up);
  for (const p of parents) {
    const byLevel = new Map();
    for (const k of p.kids) (byLevel.get(k.level) || byLevel.set(k.level, []).get(k.level)).push(k);
    for (const [level, kids] of byLevel) for (const cut of [0.5, 0.85]) {
      const mem = kids.filter(k => (r.get(k) ?? 0) >= cut);
      // (all of them is the parent only when they fill it: four links in a wide header are a row of their own)
      if (mem.length < 2 || (mem.length === kids.length && kids.length === p.kids.length && boxIou(unionBox(mem), p) > 0.85)) continue;
      cands.push({kind: 'union', parent: p, members: mem, box: unionBox(mem), r: recallOf(mem, r), level, rects: level === 'line' ? mem : null});
    }
  }
  // Text runs: the words of one block the gesture took, first to last in reading order, across its lines (a sentence
  // in a picture, where nothing says where sentences end).
  for (const cut of [0.5, 0.85]) {
    const byBlock = new Map();
    for (const n of live) if (n.level === 'word' && r.get(n) >= cut) { let b = n.up; if (b?.level === 'line') b = b.up; if (b) (byBlock.get(b) || byBlock.set(b, []).get(b)).push(n); }
    for (const [b, ws] of byBlock) {
      const all = wordsOf(b); ws.sort((p, q) => p.order - q.order);
      const run = all.filter(w => w.order >= ws[0].order && w.order <= ws.at(-1).order);
      const lines = new Set(run.map(w => w.up));
      if (lines.size < 2 || run.length >= all.length) continue;
      cands.push({kind: 'range', parent: b, members: run, box: unionBox(run), r: recallOf(run, r), level: 'range', rects: stripsOf(run)});
    }
  }
  // Either gesture a person draws round a thing counts, the one with room or the one tight to its edge: at a board's
  // zoom a button is a few screen px larger than its label, so "round the label with room" and "tight round the button"
  // are the same size, and only the tight reading tells the button apart.
  // (`below`: only things smaller than that, when stepping in: a smaller part is never the same size or larger)
  if (below < Infinity) for (let i = cands.length - 1; i >= 0; i--) if (area(cands[i].box) >= below) cands.splice(i, 1);
  for (const c of cands) c.fit = Math.max(likeness(G, c, loop, m), likeness(G, c, loop, mt)) * (c.kind === 'node' ? 1 : UNION_COST) * Math.min(1, c.r / RECALL);
  cands.sort((a, b) => b.fit - a.fit);
  const best = cands[0];
  if (!best || best.fit < floor) return {raw: true, best: best || null, cands};
  // A tie: of the things the gesture holds (each at least RECALL inside) the larger (a button over its label, two lines
  // over one), else the one more wholly inside the gesture; one thing over a run of things that covers the same.
  const tied = cands.filter(c => best.fit - c.fit <= TIE), held = c => c.r >= RECALL;
  const alike = (a, b) => boxIou(a.box, b.box) > 0.85;
  // `whole`: every thing taken lies (nearly) wholly inside the gesture, so a run never takes a neighbour the gesture
  // only clipped when an equally good reading leaves it out.
  const whole = c => c.kind === 'node' || c.members.every(m => (r.get(m) ?? 0) >= 0.85);
  tied.sort((a, b) => (alike(a, b) && (a.kind === 'node') !== (b.kind === 'node') ? (a.kind === 'node' ? -1 : 1) : 0) || (held(b) - held(a)) || (whole(b) - whole(a)) || (held(a) && held(b) ? area(b.box) - area(a.box) : b.r - a.r));
  return {...tied[0], cands};
}
// A text node's line strips (a sentence's own, a paragraph's lines), or null for one line or a box.
function stripsOfNode(n) {
  if (n.rects?.length > 1) return n.rects;
  if (n.level === 'block' && n.kids) { const ls = n.kids.filter(k => k.level === 'line'); if (ls.length > 1) return ls; }
  return null;
}
const boxIou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = ix * iy; return i / Math.max(1e-9, area(a) + area(b) - i); };
const recallOf = (ms, r) => { let a = 0, s = 0; for (const n of ms) { a += area(n); s += r.get(n) * area(n); } return a ? s / a : 0; };
const inside = (n, within) => { for (let p = n.up; p; p = p.up) if (within.has(p)) return true; return false; };
function wordsOf(n) { const out = []; const walk = x => { if (x.level === 'word') out.push(x); else for (const k of x.kids) if (k.level !== 'sentence') walk(k); }; walk(n); return out.sort((a, b) => a.order - b.order); }
// The line strips of a run of words: one box per line, from its first word to its last.
export function stripsOf(words) {
  const by = new Map(); for (const w of words) (by.get(w.up) || by.set(w.up, []).get(w.up)).push(w);
  return [...by.values()].map(unionBox);
}

// ---------------------------------------------------------------- a click

/**
 * A click: the smallest thing under the point. Text answers as its paragraph or heading (a word is one step in); a box
 * that holds only that text, closely (a button, a chip, a field), answers for it; a box nearly the size of the whole
 * (`root`) is the whole. Null when nothing is under the point.
 */
export function pickPoint(tree, p, {zoom = 1, root = null} = {}) {
  const slop = 3 / zoom;
  let best = null;
  for (const n of tree.nodes) if (n !== root && p.x >= n.x - slop && p.x <= n.x + n.w + slop && p.y >= n.y - slop && p.y <= n.y + n.h + slop && (!best || area(n) < area(best))) best = n;
  if (!best) return null;
  let n = best;
  while ((n.level === 'word' || n.level === 'line' || n.level === 'sentence') && n.up) n = n.up;
  n = boxOfText(n);
  if (root && area(n) >= 0.9 * area(root)) return null;
  return {kind: 'node', node: n, members: [n], box: n, fit: 1, level: n.level};
}
// A text block whose box holds nothing else and fits it closely is that box (a button and its label are one thing).
// So is a box whose text is one row (a field with its label and its placeholder, a button with an icon): a control.
function boxOfText(n) {
  const up = n.up;
  if (!TEXT.has(n.level) || !up || TEXT.has(up.level) || up.level === 'item' || up.level === 'section') return n;
  if (up.kids.length === 1 && area(up) <= 4 * area(n)) return up;
  const oneRow = up.kids.every(k => k.y < n.y + n.h && k.y + k.h > n.y && k.h <= 1.6 * n.h && (!TEXT.has(k.level) || linesIn(k) <= 1));
  return oneRow && linesIn(n) <= 1 && up.h <= 4 * n.h ? up : n;
}
const linesIn = n => n.level === 'line' ? 1 : n.level === 'block' ? (n.kids.filter(k => k.level === 'line').length || n.lines || 1) : 1;

// ---------------------------------------------------------------- the wand's underline

/**
 * A wand stroke under text: each stretch of the stroke's centre line underlines the line of text whose bottom is just
 * above it (within `reach`). The lines it ran under at least half the length of are taken whole; the first and last
 * may be taken from or to the word the stroke started or ended under. One line of a one-line block is the block, and a
 * box round it is the box. Null when the stroke underlines nothing (it is a sweep or a loop).
 */
export function pickUnderline(tree, pts, {zoom = 1, width = 24} = {}) {
  const lines = tree.nodes.filter(n => n.level === 'line' || (n.level === 'block' && !n.kids.some(k => k.level === 'line')));
  if (!lines.length || pts.length < 2) return null;
  const tol = 4 / zoom, half = width / 2;
  const under = new Map(); let used = 0, total = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay); total += len;
    if (Math.abs(by - ay) > Math.abs(bx - ax)) continue; // a stretch going down between lines underlines nothing
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    let best = null, bd = Infinity;
    for (const l of lines) {
      if (mx < l.x - tol || mx > l.x + l.w + tol) continue;
      const below = my - (l.y + l.h), reach = Math.max(0.6 * half, 0.9 * l.h);
      if (my < l.y + l.h * 0.55 || below > reach) continue;
      if (below < bd) { bd = below; best = l; }
    }
    if (!best) continue;
    used += len;
    const u = under.get(best) || under.set(best, [Infinity, -Infinity]).get(best);
    u[0] = Math.min(u[0], ax, bx); u[1] = Math.max(u[1], ax, bx);
  }
  if (!under.size || used < 0.5 * total) return null;
  // the lines, in reading order; each with the words under the stroke
  const taken = [...under.entries()].sort((a, b) => a[0].y - b[0].y || a[0].x - b[0].x);
  const words = [];
  let whole = true;
  for (const [l, [x0, x1]] of taken) {
    const ws = l.kids.filter(k => k.level === 'word');
    if (!ws.length) { words.push(l); continue; }
    const inW = ws.filter(w => w.x + w.w / 2 >= x0 - tol && w.x + w.w / 2 <= x1 + tol);
    const cover = inW.reduce((s, w) => s + w.w, 0) / ws.reduce((s, w) => s + w.w, 0);
    if (cover < 0.8) whole = false;
    words.push(...(cover >= 0.8 ? ws : inW));
  }
  const ls = taken.map(([l]) => l);
  if (whole) {
    const block = ls[0].up;
    if (ls.length === 1) { const n = ls[0].up && ls[0].up.kids.filter(k => k.level === 'line').length === 1 ? boxOfText(ls[0].up) : ls[0]; return {kind: 'node', node: n, members: [n], box: n, fit: 1, level: n.level}; }
    if (block && ls.every(l => l.up === block)) {
      const all = block.kids.filter(k => k.level === 'line');
      if (all.length === ls.length) { const n = boxOfText(block); return {kind: 'node', node: n, members: [n], box: n, fit: 1, level: n.level}; }
      return {kind: 'union', parent: block, members: ls, box: unionBox(ls), rects: ls, fit: 1, level: 'line'};
    }
    return {kind: 'union', parent: null, members: ls, box: unionBox(ls), rects: ls, fit: 1, level: 'line'};
  }
  const ws = words.filter(w => w.level === 'word');
  if (!ws.length) return null;
  return ws.length === 1 ? {kind: 'node', node: ws[0], members: ws, box: ws[0], fit: 1, level: 'word'}
    : {kind: 'range', parent: ws[0].up?.up || null, members: ws, box: unionBox(ws), rects: stripsOf(ws), fit: 1, level: 'range'};
}

// ---------------------------------------------------------------- stepping a level out or in

/**
 * The ladder of a reference, smallest first: what it took, the things inside it the gesture is most like (in), and the
 * things round it (out), up to the root. Each rung is a pick answer, and each is smaller than the one above it (one
 * ladder for every reference, however it was made: a smaller part is never larger). `answer` is what was picked (or
 * the best below the floor when the drawn shape stood). Out of a run of siblings is their parent; in from a thing is
 * the best match among the smaller things inside it; in from a click is the smaller thing under the clicked point (a
 * paragraph's line, then its word). The mode places the drawn shape among the rungs by its size.
 */
export function ladder(tree, g, answer, {zoom = 1, loop = g.kind !== 'rect', max = 8} = {}) {
  if (!answer || answer.raw) return [];
  const rungs = [answer];
  const key = a => `${a.kind}:${a.members.map(n => n.id).join(',')}`;
  const seen = new Set([key(answer)]);
  // in: the best match among the descendants that are smaller, again and again
  let cur = answer;
  for (let k = 0; k < max && g.kind !== 'point'; k++) {
    const within = new Set(cur.members);
    const got = pick(tree, g, {zoom, loop, within, floor: 0, below: 0.97 * area(cur.box)});
    const next = got.raw ? got.best : got;
    if (!next || seen.has(key(next)) || area(next.box) >= area(cur.box) - 1e-9) break;
    seen.add(key(next)); rungs.unshift(next); cur = next;
  }
  // in from a click: what lies under the clicked point inside it, each smaller than the last
  if (g.kind === 'point' && Number.isFinite(g.x)) {
    const slop = 3 / zoom, at = n => g.x >= n.x - slop && g.x <= n.x + n.w + slop && g.y >= n.y - slop && g.y <= n.y + n.h + slop;
    // (one thing per level: the one the point is in, else the nearest within the slop, so a click between two words
    // takes the word it is nearer)
    const dist = n => Math.hypot(Math.max(0, n.x - g.x, g.x - n.x - n.w), Math.max(0, n.y - g.y, g.y - n.y - n.h));
    const byLevel = new Map(), walk = n => { for (const k of n.kids || []) { if (at(k) && area(k) > 0 && k.level !== 'sentence') { const o = byLevel.get(k.level); if (!o || dist(k) < dist(o) || (dist(k) === dist(o) && area(k) < area(o))) byLevel.set(k.level, k); } walk(k); } };
    for (const m of answer.members) walk(m);
    const under = [...byLevel.values()].sort((p, q) => area(q) - area(p));
    let last = area(answer.box);
    for (const n of under) {
      if (area(n) >= 0.97 * last || rungs.length >= max) continue;
      const a = {kind: 'node', node: n, members: [n], box: n, fit: 0, level: n.level};
      if (seen.has(key(a))) continue;
      seen.add(key(a)); rungs.unshift(a); last = area(n);
    }
  }
  // out: the parent, and its parent, while each is larger than the last
  let p = answer.kind === 'node' ? answer.node.up : answer.parent || commonUp(answer.members);
  let last = answer.box;
  while (p && rungs.length < max) {
    if (area(p) > area(last) * 1.02 || !holds(last, p, 0.5)) {
      const a = {kind: 'node', node: p, members: [p], box: p, fit: 0, level: p.level};
      if (!seen.has(key(a))) { seen.add(key(a)); rungs.push(a); last = p; }
    }
    p = p.up;
  }
  return rungs;
}
function commonUp(ns) {
  if (!ns.length) return null;
  const chain = []; for (let p = ns[0].up; p; p = p.up) chain.push(p);
  return chain.find(p => ns.every(n => { for (let q = n.up; q; q = q.up) if (q === p) return true; return false; })) || null;
}

// ---------------------------------------------------------------- words for what was taken

const NOUN = {word: ['word', 'words'], line: ['line of text', 'lines of text'], sentence: ['sentence', 'sentences'], block: ['paragraph', 'paragraphs'],
  box: ['box', 'boxes'], row: ['row', 'rows'], picture: ['image', 'images'], control: ['control', 'controls'], element: ['element', 'elements'], section: ['section', 'sections'], item: ['whole item', 'whole items']};
/** What a pick took, in plain words: "paragraph", "3 lines of text", "words on 2 lines", "box", "4 boxes". */
// The name says what the outline is: a paragraph of one line is a line of text, a line of one word is a word, and
// several one-line blocks side by side are a line of text (a price and its note) or short texts in a row (a nav).
export function describeTake(a) {
  if (!a || a.raw) return 'as drawn';
  if (a.kind === 'range') { const k = new Set(a.members.map(w => w.up)).size, n = a.members.length; return k > 1 ? `${n} words on ${k} lines` : n === 1 ? 'word' : `${n} words`; }
  const n = a.members.length, noun = NOUN[a.level] || ['part', 'parts'];
  // Boxes that meet edge to edge and fill the rectangle round them (a window's title bar and its body) are outlined as
  // one rectangle, and are one box.
  if (a.kind === 'union' && a.level === 'box' && n > 1 && a.members.reduce((s, m) => s + area(m), 0) >= 0.95 * area(unionBox(a.members))) return 'box';
  if (TEXT.has(a.level) && a.level !== 'word' && a.level !== 'sentence') {
    const ms = a.members, one = ms.every(m => linesOf(m) <= 1);
    if (n === 1 && one) return wordsIn(ms[0]) === 1 ? 'word' : 'line of text';
    if (one && ms.every(m => wordsIn(m) === 1)) return `${n} words`;
    // Texts side by side close enough to read as one line (a price and its note, a label and its value) are a line of
    // text; spread out (a nav), they are short texts in a row.
    if (one) return !sideBySide(ms) ? `${n} lines of text` : oneLine(ms) ? 'line of text' : `${n} short texts in a row`;
  }
  return n === 1 ? noun[0] : `${n} ${noun[1]}`;
}
const linesOf = m => m.level === 'line' ? 1 : m.level === 'block' ? (m.kids?.filter(k => k.level === 'line').length || m.lines || 1) : 1;
// Words in a line or a one-line block (0 when the source does not say: then it is not taken for one word).
const wordsIn = m => { const ws = m.level === 'line' ? m.kids?.filter(k => k.level === 'word') : m.kids?.flatMap(k => k.level === 'line' ? k.kids.filter(w => w.level === 'word') : k.level === 'word' ? [k] : []); return ws?.length || 0; };
const oneLine = ms => { const s = [...ms].sort((p, q) => p.x - q.x), h = Math.max(...ms.map(m => m.h)); return s.every((m, i) => !i || m.x - (s[i - 1].x + s[i - 1].w) <= 1.5 * h); };
const sideBySide = ms => { const c = ms.map(m => m.y + m.h / 2), h = Math.max(...ms.map(m => m.h)); return Math.max(...c) - Math.min(...c) < h * 0.6; };

/**
 * How an answer is outlined: one box, or (several things with something else between them, or text on several lines)
 * one ring per thing or per line, so the outline covers only what it names.
 */
export function outlineOf(a, tree) {
  if (a.kind === 'node') return a.node.rects?.length > 1 ? ringsShape(a.node.rects) : {kind: 'rect', ...pickBox(a.box)};
  if (a.kind === 'range') {
    const rs = (a.rects || stripsOf(a.members));
    if (rs.length === 1) return {kind: 'rect', ...pickBox(rs[0])};
    return ringsShape(rs);
  }
  const u = unionBox(a.members), inMembers = new Set(a.members);
  // a tight box when nothing it does not name lies inside it (adjacent chips, a row's cells)
  const stranger = tree.nodes.some(n => !inMembers.has(n) && !a.members.some(m => isUnder(n, m) || isUnder(m, n)) && area(n) > 0 && overlaps(n, u) && !holds(n, u, 0.5));
  return stranger ? ringsShape(a.members) : {kind: 'rect', ...pickBox(u)};
}
const pickBox = b => ({x: b.x, y: b.y, w: b.w, h: b.h});
const isUnder = (n, m) => { for (let p = n.up; p; p = p.up) if (p === m) return true; return false; };
const overlaps = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0;
function ringsShape(rs) {
  if (rs.length > 12) return {kind: 'rect', ...pickBox(unionBox(rs))}; // more than a record holds: one box round them
  const rings = rs.slice(0, 12).map(r => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]);
  return rings.length === 1 ? {kind: 'rect', ...pickBox(rs[0])} : {kind: 'path', points: rings[0], rings};
}
