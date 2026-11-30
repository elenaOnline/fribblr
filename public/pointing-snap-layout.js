// Pointing mode: the structure of a picture of a screen, found from its pixels (round 4; team/pointing/round4/
// design-pixels.md has the evidence). No DOM here: the pixel source's worker runs it once per picture, and tests import it.
//
//   analyse(rgba, w, h, {scale}) -> {w, h, ground, noise, photo, nodes: [{id, level, x, y, w, h, parent, conf}]}
//
// `rgba` is the picture already brought to the analysis size (`analysisSize`); coordinates in the answer are in that
// size's pixels times 1 / scale, i.e. pixels of the picture's file.
//
// Levels: 'word' ⊂ 'line' ⊂ 'block' (text: a paragraph, a heading, a label); 'box' (a card, panel, button, field: a
// closed flat region, or a rectangle assembled from straight edges); 'row' (a strip between two rules); 'picture'
// (a photo or illustration inside the screen). Boxes nest by containment; a block's parent is the smallest box round it.
//
// The methods are the classic ones of document layout analysis and UI element detection, without a model:
//  1. CIELAB colour differences between neighbours (ΔE: what a person sees as a boundary, symmetric in light and dark).
//  2. A noise level from the quietest tiles, and thresholds relative to it (as Canny's are): faint 1 px borders of
//     flat UI are 2–4 ΔE, which a fixed threshold misses.
//  3. Straight edge runs (run-length coding of the edge map, as in form and table line detection): a step across the
//     run with flat ground on both sides along it, which a border or a fill edge has and text does not.
//  4. Closed regions: flood fill of flat pixels (region growing); rectangular ones bounded by straight edges are boxes.
//  5. Rectangles assembled from straight edges (a dashed border, a badge over a corner, a rounded corner).
//  6. Rows between rules (lists, tables, settings).
//  7. Glyphs: connected components of the ink mask; 8. lines and words by grouping glyphs (Docstrum-style), words by a
//     1-D two-means of the gaps; 9. blocks by stacking lines, split into paragraphs at projection-profile valleys.
// 10. Pictures inside the picture: big dense non-glyph components. 11. Clean-up: duplicates, background lattices
//     (graph paper, pixel grids), and a laminar family (boxes nest or are apart). 12. The tree, by containment.

const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }
const fLab = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;

const DISPLAY = 28;               // analysis px: a line at least this tall is display type (a heading), whose letters touch
export const MAX_AREA = 4_000_000; // analysis pixels at most (a 1000 x 4000 page); taller pictures are analysed smaller

/**
 * The size a picture is analysed at: text must stay at least ~7 px tall, so retina screenshots (≥ 1400 px wide) are
 * halved (to CSS pixels), narrower ones kept; nothing above MAX_AREA pixels.
 */
export function analysisSize(W, H) {
  let s = W >= 1400 ? 0.5 : 1;
  if (W * H * s * s > MAX_AREA) s = Math.sqrt(MAX_AREA / (W * H));
  if (Math.max(W, H) * s > 8000) s = 8000 / Math.max(W, H);
  return {scale: s, w: Math.max(1, Math.round(W * s)), h: Math.max(1, Math.round(H * s))};
}

/** The tree of a picture's RGBA at the analysis size; `scale` (analysis px per file px) maps the answer back. */
export function analyse(rgba, w, h, {scale = 1, debug = null} = {}) {
  const n = w * h;
  // 1. ΔE to the right (dx) and lower (dy) neighbour, and grad = the largest ΔE to any of the 4 neighbours. Lab is
  //    made one row ahead and not kept (two rows at a time), and the differences are stored as ΔE x 100 in 16 bits.
  const dx = new Uint16Array(n), dy = new Uint16Array(n);
  const rowLab = y => {
    const L = new Float32Array(w), A = new Float32Array(w), B = new Float32Array(w);
    for (let x = 0, j = y * w * 4; x < w; x++, j += 4) {
      const al = rgba[j + 3] / 255;
      const r = LIN[rgba[j]] * al + 1 - al, g = LIN[rgba[j + 1]] * al + 1 - al, b = LIN[rgba[j + 2]] * al + 1 - al;
      const X = fLab((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = fLab(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = fLab((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883);
      L[x] = 116 * Y - 16; A[x] = 500 * (X - Y); B[x] = 200 * (Y - Z);
    }
    return [L, A, B];
  };
  const q = v => Math.min(65535, Math.round(v * 100));
  let cur = rowLab(0);
  for (let y = 0; y < h; y++) {
    const next = y < h - 1 ? rowLab(y + 1) : null, [L, A, B] = cur;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x < w - 1) { const a = L[x] - L[x + 1], b = A[x] - A[x + 1], c = B[x] - B[x + 1]; dx[i] = q(Math.sqrt(a * a + b * b + c * c)); }
      if (next) { const a = L[x] - next[0][x], b = A[x] - next[1][x], c = B[x] - next[2][x]; dy[i] = q(Math.sqrt(a * a + b * b + c * c)); }
    }
    cur = next;
  }
  const grad = new Uint16Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    grad[i] = Math.max(dx[i], dy[i], x > 0 ? dx[i - 1] : 0, y > 0 ? dy[i - w] : 0);
  }
  // 2. Noise: the 25th percentile of the mean grad over 16 x 16 tiles (screenshots 0–0.15 ΔE, photos 1.5–5).
  const tiles = [];
  for (let ty = 0; ty + 16 <= h; ty += 16) for (let tx = 0; tx + 16 <= w; tx += 16) {
    let sum = 0; for (let y = ty; y < ty + 16; y++) for (let x = tx; x < tx + 16; x++) sum += grad[y * w + x];
    tiles.push(sum / 256 / 100);
  }
  tiles.sort((a, b) => a - b);
  const noise = tiles.length ? tiles[Math.floor(tiles.length * 0.25)] : 0;
  // Flat ground (a step of at most 1.5 ΔE), with an integral image: the flat share of any rectangle in four lookups.
  const W1 = w + 1, flatI = new Int32Array(W1 * (h + 1));
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += grad[y * w + x] <= 150 ? 1 : 0; flatI[(y + 1) * W1 + x + 1] = flatI[y * W1 + x + 1] + row; } }
  const flatIn = (x0, y0, x1, y1) => { x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1)); if (x1 <= x0 || y1 <= y0) return [0, 0]; return [flatI[y1 * W1 + x1] - flatI[y0 * W1 + x1] - flatI[y1 * W1 + x0] + flatI[y0 * W1 + x0], (x1 - x0) * (y1 - y0)]; };
  const ringFlat = (x0, y0, x1, y1, m) => { const [a, A] = flatIn(x0 - m, y0 - m, x1 + m, y1 + m), [b, B] = flatIn(x0, y0, x1, y1); return (A - B) > 0 ? (a - b) / (A - B) : 0; };
  const all = flatIn(0, 0, w, h), ground = all[1] ? all[0] / all[1] : 0;
  const tEdge = Math.max(1.0, 3 * noise) * 100, tInk = Math.max(6, 5 * noise) * 100, tMask = Math.max(300, tEdge);

  // 3. Straight edge runs: along x, the step across (dy) above tEdge while both sides are flat along the run; gaps of
  //    up to GAP px are bridged (dashed borders, antialiasing). Likewise along y.
  const GAP = 6, MINRUN = 14, hRuns = [], vRuns = [];
  for (let y = 0; y < h - 1; y++) {
    let start = -1, last = -1, sum = 0, cnt = 0;
    const end = () => { if (start >= 0 && last - start + 1 >= MINRUN) hRuns.push({y, x0: start, x1: last, c: sum / cnt / 100}); };
    for (let x = 1; x < w; x++) {
      const i = y * w + x;
      if (dy[i] > tEdge && dx[i - 1] < tEdge && dx[i - 1 + w] < tEdge) { if (start < 0 || x - last > GAP) { end(); start = x; sum = 0; cnt = 0; } last = x; sum += dy[i]; cnt++; }
    }
    end();
  }
  for (let x = 0; x < w - 1; x++) {
    let start = -1, last = -1, sum = 0, cnt = 0;
    const end = () => { if (start >= 0 && last - start + 1 >= MINRUN) vRuns.push({x, y0: start, y1: last, c: sum / cnt / 100}); };
    for (let y = 1; y < h; y++) {
      const i = y * w + x;
      if (dx[i] > tEdge && dy[i - w] < tEdge && dy[i - w + 1] < tEdge) { if (start < 0 || y - last > GAP) { end(); start = y; sum = 0; cnt = 0; } last = y; sum += dx[i]; cnt++; }
    }
    end();
  }
  // Parallel neighbours merge (a 1 px line has an edge on each side; a soft shadow several).
  const mergeRuns = (runs, pos, a, b) => {
    runs.sort((p, q) => p[pos] - q[pos] || p[a] - q[a]);
    const out = [];
    for (const r of runs) {
      let m = null;
      for (let k = out.length - 1; k >= 0 && r[pos] - out[k][pos] <= 3; k--) if (Math.abs(out[k][a] - r[a]) <= 4 && Math.abs(out[k][b] - r[b]) <= 4) { m = out[k]; break; }
      if (m) { m.c = Math.max(m.c, r.c); m.pos2 = r[pos]; } else out.push({...r, pos2: r[pos]});
    }
    return out;
  };
  const H1 = mergeRuns(hRuns, 'y', 'x0', 'x1'), V1 = mergeRuns(vRuns, 'x', 'y0', 'y1');
  // Straight-edge coverage: how much of a stretch of column x (or row y) lies on a run, within ±2 px, in two lookups.
  const vPre = new Uint16Array(w * (h + 1)), hPre = new Uint16Array(h * (w + 1));
  {
    const mark = new Uint8Array(n);
    for (const v of V1) for (let y = v.y0; y <= v.y1; y++) for (let d = -2; d <= 2; d++) { const x = v.x + d; if (x >= 0 && x < w) mark[y * w + x] = 1; }
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) vPre[x * (h + 1) + y + 1] = vPre[x * (h + 1) + y] + mark[y * w + x];
    mark.fill(0);
    for (const r of H1) for (let x = r.x0; x <= r.x1; x++) for (let d = -2; d <= 2; d++) { const y = r.y + d; if (y >= 0 && y < h) mark[y * w + x] = 1; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) hPre[y * (w + 1) + x + 1] = hPre[y * (w + 1) + x] + mark[y * w + x];
  }
  const vCov = (x, ya, yb) => { x = Math.round(x); ya = Math.max(0, Math.round(ya)); yb = Math.min(h - 1, Math.round(yb)); if (x < 0 || x >= w || yb < ya) return 0; return (vPre[x * (h + 1) + yb + 1] - vPre[x * (h + 1) + ya]) / (yb - ya + 1); };
  // The longest stretch of a vertical line (± 1 px) with no edge on it.
  const gapV = (x, ya, yb) => { let run = 0, most = 0; for (let y = Math.round(ya); y <= Math.round(yb); y++) { if (vCov(x - 1, y, y) + vCov(x, y, y) + vCov(x + 1, y, y) > 0) run = 0; else most = Math.max(most, ++run); } return most; };
  const hCov = (y, xa, xb) => { y = Math.round(y); xa = Math.max(0, Math.round(xa)); xb = Math.min(w - 1, Math.round(xb)); if (y < 0 || y >= h || xb < xa) return 0; return (hPre[y * (w + 1) + xb + 1] - hPre[y * (w + 1) + xa]) / (xb - xa + 1); };

  // 4. Closed regions: 4-connected flat pixels (grad <= tEdge). The inside of a bordered card, a filled button, a
  //    field, a coloured band is one region, with holes where its text is.
  const lab = new Int32Array(n).fill(-1), stack = new Int32Array(n), regs = [];
  for (let i0 = 0; i0 < n; i0++) {
    if (lab[i0] >= 0 || grad[i0] > tEdge) continue;
    const id = regs.length; let sp = 0; stack[sp++] = i0; lab[i0] = id;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0;
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i / w) | 0; area++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (x > 0 && lab[i - 1] < 0 && grad[i - 1] <= tEdge) { lab[i - 1] = id; stack[sp++] = i - 1; }
      if (x < w - 1 && lab[i + 1] < 0 && grad[i + 1] <= tEdge) { lab[i + 1] = id; stack[sp++] = i + 1; }
      if (y > 0 && lab[i - w] < 0 && grad[i - w] <= tEdge) { lab[i - w] = id; stack[sp++] = i - w; }
      if (y < h - 1 && lab[i + w] < 0 && grad[i + w] <= tEdge) { lab[i + w] = id; stack[sp++] = i + w; }
    }
    regs.push({id, x0, y0, x1, y1, area});
  }
  // How rectangular each region's silhouette is (row spans and column spans: a scanline fill that ignores holes).
  const big = new Map();
  for (const r of regs) if ((r.x1 - r.x0 + 1) >= 10 && (r.y1 - r.y0 + 1) >= 8 && r.area >= 80) {
    r.rowL = new Int32Array(r.y1 - r.y0 + 1).fill(w); r.rowR = new Int32Array(r.y1 - r.y0 + 1).fill(-1);
    r.colT = new Int32Array(r.x1 - r.x0 + 1).fill(h); r.colB = new Int32Array(r.x1 - r.x0 + 1).fill(-1);
    big.set(r.id, r);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const id = lab[y * w + x]; if (id < 0) continue; const r = big.get(id); if (!r) continue;
    const yy = y - r.y0, xx = x - r.x0;
    if (x < r.rowL[yy]) r.rowL[yy] = x; if (x > r.rowR[yy]) r.rowR[yy] = x;
    if (y < r.colT[xx]) r.colT[xx] = y; if (y > r.colB[xx]) r.colB[xx] = y;
  }
  const boxes = [];
  for (const r of big.values()) {
    const bw = r.x1 - r.x0 + 1, bh = r.y1 - r.y0 + 1, A = bw * bh;
    let rs = 0, cs = 0;
    for (let k = 0; k < r.rowL.length; k++) if (r.rowR[k] >= 0) rs += r.rowR[k] - r.rowL[k] + 1;
    for (let k = 0; k < r.colT.length; k++) if (r.colB[k] >= 0) cs += r.colB[k] - r.colT[k] + 1;
    r.rowL = r.rowR = r.colT = r.colB = null;
    const rect = Math.min(rs, cs) / A;
    if (bw >= 0.97 * w && bh >= 0.97 * h) continue; // the whole picture's ground is the root, not a box
    if (rect < 0.86) continue;
    // Its sides must be straight edges for at least 40 % of the perimeter (wavy decoration and soft blobs are not boxes).
    const straight = (bw * (hCov(r.y0 - 1, r.x0, r.x1) + hCov(r.y1 + 1, r.x0, r.x1)) + bh * (vCov(r.x0 - 1, r.y0, r.y1) + vCov(r.x1 + 1, r.y0, r.y1))) / (2 * (bw + bh));
    if (straight < 0.4) continue;
    boxes.push({kind: 'box', x: r.x0 - 1, y: r.y0 - 1, w: bw + 2, h: bh + 2, conf: Math.min(1, (rect - 0.8) / 0.18)});
  }

  // 5. Rectangles from straight edges: a top and a bottom run with matching ends, and sides near those ends (within a
  //    corner's radius). A short pill with round ends is taken on its top and bottom alone.
  const Hs = H1.filter(r => r.x1 - r.x0 >= 20), byKey = new Map();
  for (const r of Hs) { const k = (r.x0 >> 3) + ',' + (r.x1 >> 3); (byKey.get(k) || byKey.set(k, []).get(k)).push(r); }
  const rects = [];
  for (const top of Hs) {
    const cands = [];
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of byKey.get(((top.x0 >> 3) + a) + ',' + ((top.x1 >> 3) + b)) || []) cands.push(r);
    cands.sort((p, q) => p.y - q.y);
    for (const bot of cands) {
      if (bot.y <= top.y + 10) continue;
      if (Math.abs(bot.x0 - top.x0) > 4 || Math.abs(bot.x1 - top.x1) > 4) continue;
      const ya = top.y + 2, yb = bot.y - 1; if (yb - ya < 6) continue;
      const rmax = Math.min(28, (yb - ya) / 2 + 2);
      let L = 0, Lx = top.x0, R = 0, Rx = top.x1;
      for (let d = 0; d <= rmax; d++) {
        const sl = vCov(top.x0 - d, ya + d * 0.6, (yb - d * 0.6) | 0); if (sl > L) { L = sl; Lx = top.x0 - d; }
        const sr = vCov(top.x1 + d, ya + d * 0.6, (yb - d * 0.6) | 0); if (sr > R) { R = sr; Rx = top.x1 + d; }
        if (L > 0.9 && R > 0.9) break;
      }
      const pill = (yb - ya) <= 60 && L < 0.3 && R < 0.3;
      if (!pill && (L < 0.6 || R < 0.6)) continue;
      // A side with a stretch of no edge at all is two boxes' sides with a gap between them (the bottom of one card
      // and the top of the next, stacked): not one box. Corners (up to a radius) may be open.
      if (!pill) { const room = Math.min(28, (yb - ya) / 4), most = Math.max(8, 0.1 * (yb - ya)); if (gapV(Lx, ya + room, yb - room) > most || gapV(Rx, ya + room, yb - room) > most) continue; }
      if (!pill) { const qq = Math.max(4, (yb - ya) * 0.2 | 0); const ends = [vCov(Lx, ya, ya + qq), vCov(Lx, yb - qq, yb), vCov(Rx, ya, ya + qq), vCov(Rx, yb - qq, yb)]; if (Math.min(...ends) < 0.4 && (yb - ya) > 30) continue; }
      top.used = bot.used = true;
      const px0 = Math.max(0, top.x0 - (yb - ya) / 2), px1 = Math.min(w - 1, top.x1 + (yb - ya) / 2);
      rects.push({kind: 'box', x: pill ? px0 : Lx, y: top.y, w: (pill ? px1 - px0 : Rx - Lx) + 1, h: bot.y - top.y + 1, conf: pill ? 0.55 : Math.min(1, (L + R) / 2)});
      // The nearest bottom is a strip of it when the box is cut by rules of its own width (a card's header, body and
      // footer): the box round them all goes on to the last bottom its sides reach unbroken (they never cross the gap
      // between two stacked boxes).
      if (!pill) {
        let far = null;
        for (const b2 of cands) {
          if (b2.y <= bot.y + 10 || Math.abs(b2.x0 - top.x0) > 4 || Math.abs(b2.x1 - top.x1) > 4) continue;
          const y2 = b2.y - 1, room = Math.min(10, (y2 - ya) / 4), most = 6;
          if (gapV(Lx, ya + room, y2 - room) > most || gapV(Rx, ya + room, y2 - room) > most || vCov(Lx, ya, y2) < 0.85 || vCov(Rx, ya, y2) < 0.85) break;
          far = b2;
        }
        if (far) rects.push({kind: 'box', x: Lx, y: top.y, w: Rx - Lx + 1, h: far.y - top.y + 1, conf: Math.min(1, (L + R) / 2) * 0.95});
      }
      break; // the nearest matching bottom (and the box round its strips): never one spanning two stacked boxes
    }
  }

  // 6. Rows between rules: thin rules with the same ends, consecutive, never cutting a box found above.
  const rules = H1.filter(r => r.x1 - r.x0 >= Math.max(120, 0.18 * w) && r.pos2 - r.y >= 1 && r.pos2 - r.y <= 3 && !r.used).sort((a, b) => a.y - b.y);
  const bands = [];
  for (let i = 0; i < rules.length; i++) for (let j = i + 1; j < rules.length; j++) {
    const a = rules[i], b = rules[j];
    if (b.y - a.y < 14) continue;
    if (Math.abs(a.x0 - b.x0) > 6 || Math.abs(a.x1 - b.x1) > 6) continue;
    if (b.y - a.y > 0.6 * h) break;
    const band = {kind: 'row', x: Math.min(a.x0, b.x0), y: a.y + 1, w: Math.max(a.x1, b.x1) - Math.min(a.x0, b.x0) + 1, h: b.y - a.y - 1, conf: 0.7};
    const cuts = r => r.x < band.x + band.w && r.x + r.w > band.x && ((r.y < band.y && r.y + r.h > band.y + 2) || (r.y < band.y + band.h - 2 && r.y + r.h > band.y + band.h));
    if (rects.some(cuts)) break;
    bands.push(band);
    break;
  }

  // 7. Glyphs: 8-connected components of the ink mask (grad > tMask) with some strong ink (grad > tInk). The label
  //    buffer of step 4 is reused.
  const clab = lab; clab.fill(-1);
  const comps = [];
  for (let i0 = 0; i0 < n; i0++) {
    if (grad[i0] <= tMask || clab[i0] >= 0) continue;
    const id = comps.length; let sp = 0; stack[sp++] = i0; clab[i0] = id;
    let x0 = w, y0 = h, x1 = 0, y1 = 0, area = 0, strong = 0, peak = 0;
    while (sp) {
      const i = stack[--sp], x = i % w, y = (i / w) | 0; area++; const g = grad[i]; if (g > tInk) strong++; if (g > peak) peak = g;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (let ddy = -1; ddy <= 1; ddy++) for (let ddx = -1; ddx <= 1; ddx++) {
        const xx = x + ddx, yy = y + ddy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx; if (grad[j] > tMask && clab[j] < 0) { clab[j] = id; stack[sp++] = j; }
      }
    }
    comps.push({x0, y0, x1, y1, area, strong, peak: peak / 100, w: x1 - x0 + 1, h: y1 - y0 + 1});
  }
  const glyphs = [], blobs = [], frames = [], found = [...boxes, ...rects];
  const frameOf = c => found.find(b => Math.abs(b.x - c.x0) <= 4 && Math.abs(b.y - c.y0) <= 4 && Math.abs(b.x + b.w - 1 - c.x1) <= 4 && Math.abs(b.y + b.h - 1 - c.y1) <= 4);
  // A component that is mostly empty inside and encloses other ink (two or more components wholly inside its box, as
  // the letters of a label are) is a frame drawn round them, not a letter: the outline of a button, a pill or a window
  // whose fill is a gradient or a shadow, so the flood fill of step 4 and the straight sides of step 5 miss it. It is a
  // box (a connected component holding others is a frame: the rule of table and form detection).
  const sortedX = comps.map((c, k) => k).sort((a, b) => comps[a].x0 - comps[b].x0);
  const encloses = c => {
    let k = 0, lo = 0, hi = sortedX.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (comps[sortedX[mid]].x0 <= c.x0) lo = mid + 1; else hi = mid; }
    for (let i = lo; i < sortedX.length; i++) {
      const o = comps[sortedX[i]]; if (o.x0 >= c.x1) break;
      if (o !== c && o.strong >= 2 && o.x1 < c.x1 && o.y0 > c.y0 && o.y1 < c.y1 && o.w * o.h < 0.5 * c.w * c.h && ++k >= 2) return true;
    }
    return false;
  };
  // A frame is an outline: a line across its middle meets its ink only at its two sides (and maybe an inner edge or
  // two). Display type whose letters touch is one component too, and its letters' counters (the holes of e, a, o) are
  // components inside it, so it "encloses" others as a frame does; but a line across a word's middle crosses every
  // stroke of every letter. So a component the size of a line of type is a frame only when it is thin across its
  // middle, both ways (the run count of a scan line, as in table-border detection); a larger one is no letter anyway.
  const MAXH = 70;
  const thin = c => {
    const id = comps.indexOf(c), med = a => [...a].sort((p, q) => p - q)[a.length >> 1] || 0, rows = [], cols = [];
    for (let y = Math.round(c.y0 + 0.3 * c.h); y <= c.y0 + 0.7 * c.h; y++) { let k = 0, on = false; for (let x = c.x0; x <= c.x1; x++) { const v = clab[y * w + x] === id; if (v && !on) k++; on = v; } rows.push(k); }
    for (let x = Math.round(c.x0 + 0.3 * c.w); x <= c.x0 + 0.7 * c.w; x++) { let k = 0, on = false; for (let y = c.y0; y <= c.y1; y++) { const v = clab[y * w + x] === id; if (v && !on) k++; on = v; } cols.push(k); }
    return med(rows) <= 4 && med(cols) <= 4;
  };
  const typeSized = c => c.h <= MAXH && c.w <= 12 * Math.max(c.h, 8);
  for (const c of comps) {
    if (c.strong < 2) continue;
    const own = c.w >= 10 && c.h >= 10 ? frameOf(c) : null;
    if (c.w >= 24 && c.h >= 14 && c.area / (c.w * c.h) < 0.45 && encloses(c) && (!typeSized(c) || thin(c))) {
      // (the outline of a box found by its fill or its sides: that box, now known to be closed; else a box of its own)
      if (own) own.frame = true; else frames.push({kind: 'box', x: c.x0, y: c.y0, w: c.w, h: c.h, conf: 0.6, frame: true});
      continue;
    }
    if (own) continue; // a box's own outline (a bordered button), not a glyph
    if ((c.w > 40 && c.h <= 3) || (c.h > 40 && c.w <= 3)) continue; // a thin line
    if (c.h <= MAXH && c.w <= 12 * Math.max(c.h, 8)) {
      if (c.w > 4 * MAXH && c.area / (c.w * c.h) < 0.2) continue; // a frame drawn as one component
      glyphs.push(c);
    } else blobs.push(c);
  }

  // A component wholly inside a larger glyph's box is part of that glyph (the counter of a heavy letter, a mark inside
  // an icon), not a letter of its own: a heading's e and a would otherwise be words of a line of their own.
  {
    const byX = glyphs.map((g, k) => k).sort((a, b) => glyphs[a].x0 - glyphs[b].x0), inner = new Set();
    for (let i = 0; i < byX.length; i++) {
      const G = glyphs[byX[i]];
      if (G.w * G.h < 200) continue;
      for (let j = i + 1; j < byX.length; j++) {
        const g = glyphs[byX[j]]; if (g.x0 > G.x1) break;
        if (g !== G && g.x1 < G.x1 && g.y0 > G.y0 && g.y1 < G.y1 && g.w * g.h * 2 <= G.w * G.h) inner.add(g);
      }
    }
    if (inner.size) { const kept = glyphs.filter(g => !inner.has(g)); glyphs.length = 0; glyphs.push(...kept); }
  }
  // 8. Lines: glyphs side by side (vertical overlap ≥ 50 % of the smaller, similar heights, a gap under about a glyph).
  const par = Int32Array.from(glyphs.keys()), find = a => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const grid = new Map(), CELL = 32;
  glyphs.forEach((g, k) => { for (let cy = g.y0 / CELL | 0; cy <= (g.y1 / CELL | 0); cy++) for (let cx = g.x0 / CELL | 0; cx <= ((g.x1 + 40) / CELL | 0); cx++) { const key = cy * 100000 + cx; (grid.get(key) || grid.set(key, []).get(key)).push(k); } });
  for (const list of grid.values()) for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
    const g = glyphs[list[a]], o = glyphs[list[b]];
    const ov = Math.min(g.y1, o.y1) - Math.max(g.y0, o.y0) + 1; if (ov < 0.5 * Math.min(g.h, o.h)) continue;
    const hmax = Math.max(g.h, o.h), hmin = Math.min(g.h, o.h);
    if (hmax > 2.6 * hmin && hmin > 4) continue;
    const gap = Math.max(o.x0 - g.x1, g.x0 - o.x1) - 1;
    if (gap > Math.max(4, 1.1 * hmin, 0.45 * hmax)) continue;
    par[find(list[a])] = find(list[b]);
  }
  const lineMap = new Map();
  glyphs.forEach((g, k) => { const r = find(k); (lineMap.get(r) || lineMap.set(r, []).get(r)).push(g); });
  const lines = [];
  for (const gs of lineMap.values()) {
    gs.sort((a, b) => a.x0 - b.x0);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const g of gs) { if (g.x0 < x0) x0 = g.x0; if (g.x1 > x1) x1 = g.x1; if (g.y0 < y0) y0 = g.y0; if (g.y1 > y1) y1 = g.y1; }
    const lh = y1 - y0 + 1;
    if (lh < 5 || (x1 - x0 + 1) < 6) continue;
    if (gs.length === 1 && (x1 - x0 + 1) < 1.2 * lh && lh < 10) continue;
    // Words: a gap is a word space above a threshold found by a 1-D two-means of the line's gaps when the two groups
    // are clearly apart, else 0.3 of the line's height (CSS word spaces are 0.25–0.33 em).
    const gaps = []; let reach = gs[0].x1;
    for (let k = 1; k < gs.length; k++) { gaps.push(gs[k].x0 - reach - 1); reach = Math.max(reach, gs[k].x1); }
    let thr = Math.max(2, 0.3 * lh);
    const widths = gs.map(g => g.x1 - g.x0 + 1).sort((a, b) => a - b);
    const heights = gs.map(g => g.y1 - g.y0 + 1).sort((a, b) => a - b);
    // Letters that touch (heavy display type, small type with the mask's 1 px reach) make each component a whole word:
    // then every gap of the line is a word space, even when it has only one ("Release notes").
    if (gaps.length === 1 && widths[0] >= 1.3 * lh && gaps[0] >= 1) thr = Math.max(0.5, 0.5 * gaps[0]);
    if (gaps.length >= 2) {
      const sorted = [...gaps].sort((a, b) => a - b), pre = [0]; for (const v of sorted) pre.push(pre.at(-1) + v);
      let best = null, bestV = -1;
      for (let k = 1; k < sorted.length; k++) {
        const ma = pre[k] / k, mb = (pre.at(-1) - pre[k]) / (sorted.length - k), v = k * (sorted.length - k) * (mb - ma) ** 2;
        if (v > bestV && mb > ma) { bestV = v; best = [ma, mb, (sorted[k - 1] + sorted[k]) / 2]; }
      }
      if (best && best[1] >= 2 && best[1] >= 1.8 * best[0] + 1.5 && best[1] <= lh) thr = Math.max(1, Math.min(thr, best[2]));
      // Letters that touch (small type, the mask's 1 px reach) make each component a whole word: then every gap of a
      // line is a word space, and they are all alike, so the two-means finds no split.
      else {
        const med = sorted[sorted.length >> 1];
        if (widths[widths.length >> 1] >= 1.3 * lh && med >= 1) thr = Math.max(0.5, 0.5 * med);
      }
      // Letters that touch (most components a word or several letters wide): the gaps inside a word are slivers, so a
      // tight word space ("Snapglass privacy", half the next one) is a word space too, beside a wide one. The two-means
      // above would put it with the slivers.
      if (heights[heights.length >> 1] >= DISPLAY && widths[widths.length >> 1] >= 1.3 * lh) thr = Math.max(1, Math.min(thr, 0.06 * lh));
    }
    const words = []; let cw = null;
    for (const g of gs) {
      if (cw && g.x0 - cw.x1 - 1 <= thr) { cw.x1 = Math.max(cw.x1, g.x1); cw.y0 = Math.min(cw.y0, g.y0); cw.y1 = Math.max(cw.y1, g.y1); }
      else { cw = {x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1}; words.push(cw); }
    }
    // Text sits on flat ground (photo texture does not), and type is drawn with crisp strokes.
    const ring = ringFlat(x0, y0, x1 + 1, y1 + 1, Math.max(2, 0.3 * lh));
    if (ring < 0.5) continue;
    const peaks = gs.map(g => g.peak).sort((a, b) => a - b);
    if (peaks[peaks.length >> 1] < 10) continue;
    lines.push({x0, x1, y0, y1, lh, words, ground: ring});
  }

  // 9. Blocks: lines stacked close (gap ≤ 0.9 line height), of one type size, aligned or overlapping, with no rule
  //    between; then split into paragraphs where a gap is clearly wider than the block's usual one.
  const ruleBetween = (a, b) => H1.some(r => r.y > a.y1 && r.y < b.y0 && r.x0 <= Math.max(a.x0, b.x0) + 4 && r.x1 >= Math.min(a.x1, b.x1) - 4);
  lines.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
  const lp = Int32Array.from(lines.keys()), lf = a => { while (lp[a] !== a) a = lp[a] = lp[lp[a]]; return a; };
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    const a = lines[i], b = lines[j];
    const gap = b.y0 - a.y1 - 1;
    if (gap > 1.2 * Math.max(a.lh, b.lh)) { if (b.y0 - a.y1 > 200) break; continue; }
    if (gap < -0.3 * Math.min(a.lh, b.lh)) continue;
    if (Math.max(a.lh, b.lh) / Math.min(a.lh, b.lh) > 1.25) continue;
    if (gap > 0.9 * Math.min(a.lh, b.lh) + 2) continue;
    const ov = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
    const leftAligned = Math.abs(a.x0 - b.x0) <= Math.max(4, 0.5 * a.lh);
    if (!(leftAligned || ov > 0.5 * Math.min(a.x1 - a.x0, b.x1 - b.x0))) continue;
    if (ruleBetween(a, b)) continue;
    lp[lf(i)] = lf(j);
  }
  const blockMap = new Map(); lines.forEach((l, k) => { const r = lf(k); (blockMap.get(r) || blockMap.set(r, []).get(r)).push(l); });
  const groups = [];
  for (const ls of blockMap.values()) {
    ls.sort((a, b) => a.y0 - b.y0);
    const gaps = ls.slice(1).map((l, k) => l.y0 - ls[k].y1), med = gaps.length ? [...gaps].sort((a, b) => a - b)[gaps.length >> 1] : 0;
    let cur = [ls[0]];
    for (let k = 1; k < ls.length; k++) { if (gaps.length >= 2 && gaps[k - 1] > 1.5 * med + 2) { groups.push(cur); cur = []; } cur.push(ls[k]); }
    groups.push(cur);
  }
  const blocks = groups.map(ls => ({lines: ls, x0: Math.min(...ls.map(l => l.x0)), x1: Math.max(...ls.map(l => l.x1)), y0: Math.min(...ls.map(l => l.y0)), y1: Math.max(...ls.map(l => l.y1))}));
  blocks.sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);

  // 10. Pictures inside the picture: big dense components that are not glyphs.
  const pics = [];
  for (const b of blobs) { const dens = b.area / (b.w * b.h); if (b.w >= 40 && b.h >= 40 && dens >= 0.35) pics.push({kind: 'picture', x: b.x0, y: b.y0, w: b.w, h: b.h, conf: Math.min(1, dens)}); }

  // 11. Clean-up. Duplicates (IoU > 0.88) are one box; a box must separate flat fills; ≥ 6 empty boxes of one size are a
  //     background lattice; boxes that cross cannot both be real (keep the one with more straight perimeter).
  const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), I = ix * iy; return I / (a.w * a.h + b.w * b.h - I); };
  const boxList = [];
  for (const b of [...rects, ...boxes, ...frames, ...bands, ...pics]) {
    if (b.w < 12 || b.h < 8) continue;
    if (b.kind === 'box' && !b.frame) {
      const o = ringFlat(b.x, b.y, b.x + b.w, b.y + b.h, 3), i = ringFlat(b.x + 4, b.y + 4, b.x + b.w - 4, b.y + b.h - 4, 3), g = Math.max(o, i);
      if (g < 0.5) continue;
      b.conf = b.conf * Math.min(1, g / 0.8);
    }
    const dup = boxList.find(o => iou(o, b) > 0.88);
    if (dup) { if (b.frame && !dup.frame) Object.assign(dup, {kind: 'box', x: b.x, y: b.y, w: b.w, h: b.h, frame: true}); dup.conf = Math.max(dup.conf, b.conf); continue; }
    boxList.push(b);
  }
  const inkIn = b => glyphs.some(g => g.x0 >= b.x && g.y0 >= b.y && g.x1 <= b.x + b.w && g.y1 <= b.y + b.h);
  const bySize = new Map();
  for (const b of boxList) if (b.kind === 'box') { const k = Math.round(b.w / 3) + 'x' + Math.round(b.h / 3); (bySize.get(k) || bySize.set(k, []).get(k)).push(b); }
  for (const list of bySize.values()) if (list.length >= 6) { const empty = list.filter(b => !inkIn(b)); if (empty.length >= 6) for (const b of empty) b.drop = true; }
  const crosses = (a, b) => {
    const t = 3; if (!(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > t && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > t)) return false;
    const inA = b.x >= a.x - t && b.y >= a.y - t && b.x + b.w <= a.x + a.w + t && b.y + b.h <= a.y + a.h + t;
    const inB = a.x >= b.x - t && a.y >= b.y - t && a.x + a.w <= b.x + b.w + t && a.y + a.h <= b.y + b.h + t;
    return !inA && !inB;
  };
  for (const b of boxList) b.straight = (b.w * (hCov(b.y, b.x, b.x + b.w) + hCov(b.y + b.h - 1, b.x, b.x + b.w)) + b.h * (vCov(b.x, b.y, b.y + b.h) + vCov(b.x + b.w - 1, b.y, b.y + b.h))) / (2 * (b.w + b.h));
  // A closed outline round text is a box by construction (even with round ends): it is kept first, and a box found on
  // its edges that crosses it (a pill's guessed ends) gives way.
  const kept = [];
  for (const b of boxList.filter(b => !b.drop).sort((p, q) => (!!q.frame - !!p.frame) || (Math.round(q.straight * 10) - Math.round(p.straight * 10)) || (p.w * p.h - q.w * q.h))) {
    if (b.kind !== 'picture' && kept.some(k => crosses(k, b))) continue;
    kept.push(b);
  }

  // 12. The tree, in the file's pixels: boxes (largest first), then blocks with their lines and words in reading order.
  const S = 1 / scale, nodes = [];
  const add = o => { o.id = nodes.length; nodes.push(o); return o; };
  const r1 = v => Math.round(v * 10) / 10;
  kept.sort((a, b) => b.w * b.h - a.w * a.h);
  for (const b of kept) add({level: b.kind, x: r1(b.x * S), y: r1(b.y * S), w: r1(b.w * S), h: r1(b.h * S), parent: null, conf: Math.round(b.conf * 100) / 100});
  for (const bl of blocks) {
    const B = add({level: 'block', x: r1(bl.x0 * S), y: r1(bl.y0 * S), w: r1((bl.x1 - bl.x0 + 1) * S), h: r1((bl.y1 - bl.y0 + 1) * S), parent: null, conf: 0.8, lines: bl.lines.length});
    for (const l of bl.lines) {
      const Ln = add({level: 'line', x: r1(l.x0 * S), y: r1(l.y0 * S), w: r1((l.x1 - l.x0 + 1) * S), h: r1((l.y1 - l.y0 + 1) * S), parent: B.id, conf: Math.round(Math.min(1, l.ground) * 100) / 100});
      for (const wd of l.words) add({level: 'word', x: r1(wd.x0 * S), y: r1(wd.y0 * S), w: r1((wd.x1 - wd.x0 + 1) * S), h: r1((wd.y1 - wd.y0 + 1) * S), parent: Ln.id, conf: 0.8});
    }
  }
  // Parents of boxes and blocks: the smallest box that holds them (2 px of slack).
  const holds = (o, c, tol) => c.x >= o.x - tol && c.y >= o.y - tol && c.x + c.w <= o.x + o.w + tol && c.y + c.h <= o.y + o.h + tol;
  const boxNodes = nodes.filter(o => o.level === 'box' || o.level === 'row' || o.level === 'picture');
  for (const o of nodes) {
    if (o.parent != null) continue;
    let best = null;
    for (const b of boxNodes) if (b !== o && b.w * b.h > o.w * o.h * 1.02 && holds(b, o, 2 * S) && (!best || b.w * b.h < best.w * best.h)) best = b;
    o.parent = best ? best.id : null;
  }
  // A picture of a screen is mostly flat ground; a photo hardly any. A photo's tree is not used (pointing-snap-pixels.js).
  // A picture with almost no text is not a screen either (a gradient's banding makes straight-edged "boxes").
  const photo = ground < 0.35 || lines.length < 3;
  if (debug) Object.assign(debug, {rects, boxes, frames, bands, kept, boxList, comps});
  return {w, h, scale, ground: Math.round(ground * 100) / 100, noise: Math.round(noise * 100) / 100, photo, nodes};
}
