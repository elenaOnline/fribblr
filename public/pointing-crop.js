// Client-side pictures for pointing marks (team/pointing/CONTRACT.md § Crops, round4/ATTACHMENTS.md). Two honest
// sources of real pixels in the page:
//
// 1. An image item's own file, decoded here and cut at its natural resolution: exact pixels, sharper than the screen.
//    Only same-origin files (an item's file under /resources/); a remote picture taints the canvas and gives null.
//    For a part of a picture there are two: `cleanPicture`, the part itself with nothing drawn on it, and
//    `contextPicture`, the picture around it, scaled down, with the part's boundary drawn.
// 2. TabCapture: the browser's capture of this tab (getDisplayMedia with preferCurrentTab), kept for later use.
//
// Pictures are Blobs (PNG, else JPEG for a photo too heavy as PNG), encoded off the main thread (canvas.toBlob), so
// making them never holds up typing. A caller sends null as crop: null with a cropNote, never a substitute picture.

export const PICTURE = {
  maxSide: 2000,      // a clean picture's long side (the file's own pixels up to this; past it, scaled down)
  minSide: 256,       // a tiny part is enlarged with hard edges to this, so it stays readable
  maxBytes: 2 * 1024 * 1024,  // the server's bound on any stored picture (lib/pointing-files.mjs)
  contextSide: 1024,  // a context view's long side
  contextBytes: 640 * 1024,
  tall: 2,            // a picture longer than this many times its width (a full-page screenshot) gets a window as context
};
const VECTOR = /\.svgz?(?:$|[?#])|^data:image\/svg/i;

// Decoded pictures, by URL: the last few, since a dozen marks on one screenshot decode it once.
const decoded = new Map();
export function loadPicture(url) {
  const key = new URL(url, location.href).href;
  if (decoded.has(key)) { const hit = decoded.get(key); decoded.delete(key); decoded.set(key, hit); return hit; }
  const img = new Image(); img.decoding = 'async'; img.src = key;
  const ready = img.decode().then(() => (img.naturalWidth > 0 ? img : null), () => null);
  decoded.set(key, ready);
  while (decoded.size > 3) decoded.delete(decoded.keys().next().value);
  return ready;
}

// Where a card's picture is on screen: `toFile(clientX, clientY)` gives that point in the file's own pixels (`nw` x `nh`,
// the file's natural size, which may be larger than the card's preview or its small copy, drawn-cards.js), `visible` the part of the file the card shows
// (object-fit cover clips it). Null when the card has no decoded picture.
export function cardPictureFrame(card, file) {
  const img = card?.querySelector?.('.workspace-card-preview img:not(.workspace-page-picture)');
  if (!img || !(img.naturalWidth > 0) || !file?.naturalWidth) return null;
  const shown = img.getBoundingClientRect(), iw = img.naturalWidth, ih = img.naturalHeight;
  // Only the same picture: a preview with another shape is not this file.
  if (Math.abs(file.naturalWidth / file.naturalHeight - iw / ih) > 0.02 * (iw / ih)) return null;
  const fit = getComputedStyle(img).objectFit || 'fill';
  let cw = shown.width, ch = shown.height;
  if (fit === 'contain' || fit === 'scale-down' || fit === 'cover') {
    const s = (fit === 'cover' ? Math.max : Math.min)(shown.width / iw, shown.height / ih);
    const k = fit === 'scale-down' ? Math.min(1, s) : s; cw = iw * k; ch = ih * k;
  } else if (fit === 'none') { cw = iw; ch = ih; }
  const content = {x: shown.left + (shown.width - cw) / 2, y: shown.top + (shown.height - ch) / 2, w: cw, h: ch};
  const nw = file.naturalWidth, nh = file.naturalHeight, kx = nw / content.w, ky = nh / content.h;
  const toFile = (x, y) => [(x - content.x) * kx, (y - content.y) * ky];
  const [vx0, vy0] = toFile(Math.max(content.x, shown.left), Math.max(content.y, shown.top));
  const [vx1, vy1] = toFile(Math.min(content.x + content.w, shown.right), Math.min(content.y + content.h, shown.bottom));
  return {nw, nh, toFile, visible: {x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0}, screenScale: content.w / nw, vector: VECTOR.test(file.currentSrc || file.src)};
}

// A canvas as a Blob within `maxBytes`: PNG keeps a screenshot crisp; a photo too heavy as PNG goes as JPEG; past that,
// smaller. Returns {blob, type, width, height, scaled} or null.
async function encode(canvas, maxBytes) {
  const blob = (type, q) => new Promise(r => canvas.toBlob(b => r(b), type, q));
  for (let tries = 0; tries < 4; tries++) {
    let out = await blob('image/png');
    for (const q of [0.92, 0.85, 0.75]) { if (out && out.size <= maxBytes) break; out = await blob('image/jpeg', q); }
    if (out && out.size <= maxBytes) return {blob: out, type: out.type, width: canvas.width, height: canvas.height, scaled: tries > 0};
    // Still too heavy: three quarters the size, and again.
    const next = document.createElement('canvas');
    next.width = Math.max(1, Math.round(canvas.width * 0.75)); next.height = Math.max(1, Math.round(canvas.height * 0.75));
    next.getContext('2d').drawImage(canvas, 0, 0, next.width, next.height); canvas = next;
  }
  return null;
}
const rounded = r => ({x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h)});

// The part `rect` (file px) of the decoded picture `pic`, nothing drawn on it, at the file's own resolution: scaled down
// only past `PICTURE.maxSide`, enlarged with hard edges when tiny, a vector drawn at twice its size on screen
// (`screenSide`, device px of its long side as the reviewer saw it). Returns {blob, type, width, height, from, pixels}:
// `pixels` the part, in the file's pixels, and the file's size.
export async function cleanPicture(pic, rect, {vector = false, screenSide = 0, keep = null} = {}) {
  const nw = pic.naturalWidth, nh = pic.naturalHeight;
  const x0 = Math.max(0, Math.floor(rect.x)), y0 = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(nw, Math.ceil(rect.x + rect.w)), y1 = Math.min(nh, Math.ceil(rect.y + rect.h));
  const sw = x1 - x0, sh = y1 - y0; if (sw < 1 || sh < 1) return null;
  const long = Math.max(sw, sh);
  let k = Math.min(1, PICTURE.maxSide / long);
  if (vector) k = Math.min(PICTURE.maxSide / long, Math.max(1, 2 * screenSide / long));
  else if (long < PICTURE.minSide) k = Math.min(8, PICTURE.minSide / long);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * k)); canvas.height = Math.max(1, Math.round(sh * k));
  const g = canvas.getContext('2d');
  if (!vector && k > 1) g.imageSmoothingEnabled = false;
  try { g.drawImage(pic, x0, y0, sw, sh, 0, 0, canvas.width, canvas.height); } catch { return null; }
  // `keep`: the parts (file px) an outline of several rings names; everything else is made transparent, so the picture
  // holds what was pointed at and not the neighbours its rectangle cuts through.
  if (keep?.length) {
    const kx = canvas.width / sw, ky = canvas.height / sh, pad = 2;
    g.globalCompositeOperation = 'destination-in'; g.beginPath();
    for (const r of keep) g.rect((r.x - x0 - pad) * kx, (r.y - y0 - pad) * ky, (r.w + 2 * pad) * kx, (r.h + 2 * pad) * ky);
    g.fill(); g.globalCompositeOperation = 'source-over';
  }
  let out; try { out = await encode(canvas, PICTURE.maxBytes); } catch { return null; } // a cross-origin picture taints the canvas
  if (!out) return null;
  const how = out.width === sw && out.height === sh ? 'at its own resolution'
    : vector ? `drawn at ${(out.width / sw).toFixed(1)}× (a vector picture)` : out.width > sw ? `enlarged ${(out.width / sw).toFixed(1)}× with hard edges (a small part)` : `scaled down to ${out.width}×${out.height} (its long side is capped at ${PICTURE.maxSide} px)`;
  return {...out, pixels: {x: x0, y: y0, w: sw, h: sh, width: nw, height: nh},
    from: `pixels x ${x0}–${x1}, y ${y0}–${y1} of the ${nw}×${nh} px image file, ${how}${out.type === 'image/jpeg' ? ', JPEG (as PNG it was over 2 MB)' : ''}; nothing drawn on it${keep?.length ? `; only the ${keep.length} outlined parts are kept, the rest of that rectangle is transparent` : ''}`};
}

// The picture around a part: the whole picture, or for a very tall one (a full-page screenshot) a window round the part
// about 1.5 times as tall as the picture is wide, scaled to `PICTURE.contextSide`, with `paint(ctx, toCtx, k)` drawing
// the part's boundary (`toCtx(x, y)` file px to the view's px, `k` view px per file px). Null when the context would
// say nothing (the part is all of the picture).
export async function contextPicture(pic, part, paint) {
  const nw = pic.naturalWidth, nh = pic.naturalHeight;
  if (part.w >= nw * 0.98 && part.h >= nh * 0.98) return null;
  let frame = {x: 0, y: 0, w: nw, h: nh};
  const window = (side, along, at, size) => { const span = Math.min(along, Math.max(side * 1.5, size * 1.6)); const start = Math.max(0, Math.min(along - span, at - span / 2)); return [start, span]; };
  if (nh > nw * PICTURE.tall) { const [y, h] = window(nw, nh, part.y + part.h / 2, part.h); frame = {x: 0, y, w: nw, h}; }
  else if (nw > nh * PICTURE.tall) { const [x, w] = window(nh, nw, part.x + part.w / 2, part.w); frame = {x, y: 0, w, h: nh}; }
  const k = Math.min(1, PICTURE.contextSide / Math.max(frame.w, frame.h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(frame.w * k)); canvas.height = Math.max(1, Math.round(frame.h * k));
  const g = canvas.getContext('2d');
  try { g.drawImage(pic, frame.x, frame.y, frame.w, frame.h, 0, 0, canvas.width, canvas.height); } catch { return null; }
  try { paint(g, (x, y) => [(x - frame.x) * k, (y - frame.y) * k], k); } catch {}
  let out; try { out = await encode(canvas, PICTURE.contextBytes); } catch { return null; }
  if (!out) return null;
  const whole = frame.w === nw && frame.h === nh;
  return {...out, frame: rounded(frame),
    from: `${whole ? `the whole ${nw}×${nh} px image` : `the part of the ${nw}×${nh} px image round it (x ${Math.round(frame.x)}–${Math.round(frame.x + frame.w)}, y ${Math.round(frame.y)}–${Math.round(frame.y + frame.h)})`}${out.width < frame.w ? `, scaled down to ${out.width}×${out.height}` : ''}, with the part outlined in red`};
}

// The boundary of a part, drawn for a context view: an outline in the reviewer's red (`red`), a line wide enough to
// see at the view's size; a spot clicked as a dot; the wand's area through `area(ctx, toCtx, k)` when given.
export function boundaryPainter(shape, {red = '#B33830', area = null, spot = null} = {}) {
  return (g, toCtx, k) => {
    const line = Math.max(2, Math.round(Math.max(g.canvas.width, g.canvas.height) / 360));
    g.strokeStyle = red; g.fillStyle = red; g.lineWidth = line; g.lineJoin = 'round';
    if (area) { try { area(g, toCtx, k); } catch {} }
    const ring = pts => { g.beginPath(); pts.forEach(([x, y], i) => { const [a, b] = toCtx(x, y); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.stroke(); };
    if (shape?.kind === 'rect') { const [a, b] = toCtx(shape.x, shape.y), [c, d] = toCtx(shape.x + shape.w, shape.y + shape.h); g.strokeRect(a - line / 2, b - line / 2, c - a + line, d - b + line); }
    else if (shape?.kind === 'path') for (const r of shape.rings?.length ? shape.rings : [shape.points]) ring(r);
    else if (shape?.kind === 'swath' && !area) { g.globalAlpha = 0.35; g.lineWidth = Math.max(line, shape.width * k); g.lineCap = 'round'; g.beginPath(); shape.points.forEach(([x, y], i) => { const [a, b] = toCtx(x, y); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); g.globalAlpha = 1; }
    const dot = spot || (shape?.kind === 'point' ? shape : null);
    if (dot) { const [a, b] = toCtx(dot.x, dot.y); g.beginPath(); g.arc(a, b, 3 * line, 0, Math.PI * 2); g.fill(); }
  };
}

// One capture of this tab for the length of the mode. start() must run inside
// the user's gesture that enters the mode (getDisplayMedia needs transient
// activation). grab(rect) returns the pixels of `rect` (CSS px of this page's
// viewport) from the newest frame.
export class TabCapture {
  constructor() { this.stream = null; this.video = null; this.onended = null; }
  static supported() { return !!navigator.mediaDevices?.getDisplayMedia; }
  get live() { return !!this.stream?.getVideoTracks().some(t => t.readyState === 'live'); }
  async start() {
    if (this.live) return true;
    const controller = typeof CaptureController === 'function' ? new CaptureController() : null;
    this.stream = await navigator.mediaDevices.getDisplayMedia({
      // Without a size, Chromium fits frames to the screen's size (800×600 in a
      // headless browser); ask for the tab's own device pixels.
      video: {displaySurface: 'browser', frameRate: {ideal: 15, max: 30},
        width: {ideal: Math.round(Math.max(screen.width, innerWidth) * devicePixelRatio)}, height: {ideal: Math.round(Math.max(screen.height, innerHeight) * devicePixelRatio)}},
      audio: false,
      preferCurrentTab: true,        // Chromium: offer only this tab, no picker list
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
      monitorTypeSurfaces: 'exclude',
      ...(controller ? {controller} : {}),
    });
    try { controller?.setFocusBehavior?.('no-focus-change'); } catch {}
    const track = this.stream.getVideoTracks()[0];
    track.addEventListener('ended', () => { this.stream = null; this.onended?.(); });
    // Only this tab: if the user picked a window or screen (Safari, Firefox), the
    // frame is not the page and a crop by page coordinates would be wrong.
    const surface = track.getSettings().displaySurface;
    if (surface && surface !== 'browser') { this.stop(); throw new Error(`Captured a ${surface}, not this tab.`); }
    this.video = Object.assign(document.createElement('video'), {muted: true, playsInline: true});
    this.video.srcObject = this.stream;
    await this.video.play();
    for (let i = 0; i < 40 && !this.video.videoWidth; i++) await new Promise(r => setTimeout(r, 50));
    return true;
  }
  // Waits for a frame newer than now, so an overlay hidden just before is gone.
  // Tab capture sends frames only when the page repaints, so a still page may
  // send none: wait at most `ms`, then use the newest frame there is (it is
  // still what the tab shows, since nothing has repainted).
  fresh(ms = 250) {
    const v = this.video;
    const late = new Promise(r => setTimeout(r, ms));
    if (!v?.requestVideoFrameCallback) return late;
    return Promise.race([new Promise(r => v.requestVideoFrameCallback(() => r())), late]);
  }
  async grab(rect, {fresh = true, maxSide = PICTURE.maxSide} = {}) {
    if (!this.live || !this.video) return null;
    if (fresh) await this.fresh();
    const v = this.video, fw = v.videoWidth, fh = v.videoHeight;
    if (!fw || !fh) return null;
    // The frame is the tab's viewport, scaled uniformly (device pixels, or less
    // when the browser fits it to a size limit). If its shape is not the
    // viewport's, the frame is of something else (an emulated or resized
    // window): refuse rather than crop the wrong place.
    const kx = fw / innerWidth, ky = kx;
    if (Math.abs(fh - innerHeight * kx) > Math.max(4, 2 * kx)) return null;
    const sx = Math.max(0, rect.x * kx), sy = Math.max(0, rect.y * ky);
    const sw = Math.min(fw - sx, rect.w * kx), sh = Math.min(fh - sy, rect.h * ky);
    if (sw < 1 || sh < 1) return null;
    const k = Math.min(1, maxSide / Math.max(sw, sh));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(sw * k); canvas.height = Math.round(sh * k);
    canvas.getContext('2d').drawImage(v, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    return {dataUrl: canvas.toDataURL('image/png'), width: canvas.width, height: canvas.height,
      from: `tab capture, ${fw}×${fh} frame at ${(kx).toFixed(2)} px per CSS px`};
  }
  stop() { for (const t of this.stream?.getTracks() || []) t.stop(); this.stream = null; if (this.video) this.video.srcObject = null; }
}
