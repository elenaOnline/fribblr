// The zoom, as the few things that counter it need it: controls and dates that keep their
// screen size, and grab areas. The values are set on those elements alone (calm.css
// registers them as not inherited), so a zoom step never restyles every card.
// What nobody can see, the grab areas, follows once the zoom rests.
// Slabs are the exception: every card's side and hairline read the zoom, so they never get thinner than a
// screen pixel far out (depth.css). They follow in steps (setSlabZoom).
const REST = 120;
const USERS = [
  ['--canvas-zoom', '.whiteboard-port,.whiteboard-port::after,:is(.workspace-endpoint,.workspace-bend),:is(.workspace-endpoint,.workspace-bend)::after,.whiteboard-sticker-rotation,.whiteboard-sticker-rotation svg,.whiteboard-line-label'],
  ['--canvas-zoom', '.workspace-card,.workspace-card-edge,.workspace-decoration-resize,.whiteboard-line-hit', true],
  ['--chrome-scale', '.workspace-select-dot,.workspace-tile-more,.workspace-tile-toolbar,.workspace-preview-launch span,.age-tag,.comment-pin'],
  ['--age-scale', '.age-tag'],
  ['--marks-zoom', '#world .pointing-marks'],
];
const rules = [], shown = new Map();
let timer = 0;
const write = (rule, text) => { if (rule.text !== text) { rule.text = text; rule.style.setProperty(rule.name, text); } };
export function setViewScale(name, value) {
  if (!rules.length) {
    const sheet = new CSSStyleSheet();
    for (const [key, users, later = false] of USERS) rules.push({ name: key, later, style: sheet.cssRules[sheet.insertRule(`${users}{${key}:1}`, sheet.cssRules.length)].style });
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  }
  const text = String(value), first = !shown.has(name);
  if (shown.get(name) === text) return;
  shown.set(name, text);
  let waits = false;
  for (const rule of rules) if (rule.name === name) { if (rule.later && !first) waits = true; else write(rule, text); }
  if (waits) { clearTimeout(timer); timer = setTimeout(() => { for (const rule of rules) if (rule.later) write(rule, shown.get(rule.name)); }, REST); }
}

// The zoom the slabs on #viewport are drawn for. Their lengths are floors in screen pixels, so a value a little below the
// real zoom only draws a hairline a little heavier: while the zoom moves it is written again only when the zoom has left
// the step it was drawn for (one restyle of the cards in a quarter of the way, not one a frame), and exactly once it
// rests. Close in, where no floor holds, the lengths stay the same and no card is restyled at all.
const STEP = 1.25;
let slab = null, slabTimer = 0;
export function setSlabZoom(el, zoom) {
  if (zoom === slab) { clearTimeout(slabTimer); return; }
  const put = value => { slab = value; el.style.setProperty('--slab-zoom', String(value)); };
  if (slab === null) { put(zoom); return; }
  if (zoom < slab || zoom > slab * STEP) put(zoom < slab ? zoom / STEP : zoom);
  clearTimeout(slabTimer); slabTimer = setTimeout(() => { if (slab !== zoom) put(zoom); }, REST);
}
