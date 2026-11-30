// Round 4 snapping: the structure of a picture of a screen (pointing-snap-layout.js) and the rule that picks a level
// from a gesture (pointing-snap-tree.js), on a plain sample page rendered to PNG (tests/fixtures/pointing/, made by
// make-screen.mjs). Gestures are made as a hand makes them: a marquee a little outside the thing, a loop with room
// round it, a click off centre, an underline a little below the words. Zoom is screen px per picture px: 0.25 is a
// desktop screenshot card a few hundred px wide on a board (the reviewer's usual view), 0.5 zoomed in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readPng, downsample} from './helpers/png.mjs';
import {analyse, analysisSize} from '../public/pointing-snap-layout.js';
import {linkTree, pick, pickPoint, pickUnderline, ladder, describeTake, outlineOf, F_MIN} from '../public/pointing-snap-tree.js';

const dir = new URL('./fixtures/pointing/', import.meta.url);
const img = readPng(new URL('screen.png', dir));
const truth = JSON.parse(readFileSync(new URL('screen.json', dir), 'utf8'));
const size = analysisSize(img.width, img.height);
const small = downsample(img, size.scale);
const found = analyse(small.data, small.width, small.height, {scale: size.scale});
const root = {id: 'root', level: 'item', x: 0, y: 0, w: img.width, h: img.height, parent: null};
const tree = linkTree([root, ...found.nodes.map(n => ({...n, parent: n.parent ?? 'root'}))]);

const B = ([x, y, w, h]) => ({x, y, w, h});
const iou = (a, b) => { const ix = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)), iy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)), i = ix * iy; return i / (a.w * a.h + b.w * b.h - i); };
// a marquee `m` screen px outside a box (uneven, as a hand draws it)
const marquee = (b, z, m = 10) => ({kind: 'rect', x: b.x - m / z, y: b.y - (m * .6) / z, w: b.w + (m * 1.7) / z, h: b.h + (m * 1.4) / z});
// a loop round a box: an ellipse with room, wobbling a little
const loop = (b, z, m = 12) => ({kind: 'path', points: Array.from({length: 64}, (_, i) => { const t = i / 64 * Math.PI * 2, wob = 1 + .03 * Math.sin(5 * t); return [b.x + b.w / 2 + (b.w / 2 * 1.1 + m / z) * Math.cos(t) * wob, b.y + b.h / 2 + (b.h / 2 * 1.15 + m / z) * Math.sin(t) * wob]; })});
// a loop that follows strips (text on several lines): round each strip, as a staircase
const stairs = (rs, z, m = 8) => { const r = [], l = []; for (const s of rs) { r.push([s.x + s.w + m / z, s.y - m / z], [s.x + s.w + m / z, s.y + s.h + m / z]); l.push([s.x - m / z, s.y - m / z], [s.x - m / z, s.y + s.h + m / z]); } return {kind: 'path', points: [...r, ...l.reverse()]}; };
const area = b => b.w * b.h;

test('a picture of a screen: cards, a button and a field are boxes; a paragraph is a block of its lines and words', () => {
  assert.equal(found.photo, false);
  const boxes = found.nodes.filter(n => n.level === 'box');
  for (const id of ['card', 'card2', 'btn', 'field']) assert.ok(boxes.some(b => iou(b, B(truth[id])) > 0.85), `${id} found as a box`);
  const para = found.nodes.find(n => n.level === 'block' && iou(n, B(truth.para)) > 0.8);
  assert.ok(para, 'the paragraph is one block');
  const lines = found.nodes.filter(n => n.level === 'line' && n.parent === para.id);
  assert.equal(lines.length, truth.paraLines.length, 'with its lines');
  assert.ok(found.nodes.filter(n => n.level === 'word' && lines.some(l => l.id === n.parent)).length >= 30, 'and its words');
  const card = boxes.find(b => iou(b, B(truth.card)) > 0.85), btn = boxes.find(b => iou(b, B(truth.btn)) > 0.85);
  assert.equal(btn.parent, card.id, 'the button sits in the card');
});

for (const z of [0.25, 0.5]) {
  test(`a loop round a sentence takes the sentence's words across its lines, not a word (zoom ${z})`, () => {
    const words = tree.nodes.filter(n => n.level === 'word' && n.y > truth.para[1] - 4 && n.y < truth.para[1] + truth.para[3]).sort((a, b) => a.order - b.order);
    // "The second sentence starts here and runs on … of the column.": the last 4 words of line 1 and the first 15 of line 2
    const lineOf = w => w.up, l1 = words.filter(w => lineOf(w) === lineOf(words[0])), l2 = words.filter(w => lineOf(w) !== lineOf(words[0]) && w.order > l1.at(-1).order);
    assert.ok(l1.length >= 14, 'the first line has its words');
    const meant = [...l1.slice(-4), ...l2.filter(w => lineOf(w) === lineOf(l2[0])).slice(0, 15)];
    const strips = [...new Set(meant.map(lineOf))].map(l => { const on = meant.filter(w => lineOf(w) === l); return {x: on[0].x, y: l.y, w: on.at(-1).x + on.at(-1).w - on[0].x, h: l.h}; });
    const got = pick(tree, stairs(strips, z, 5), {zoom: z}); // round small text a hand keeps close (Fitts)
    assert.ok(!got.raw, 'it snaps');
    assert.equal(got.members.length, 19, `took ${describeTake(got)}`);
    assert.equal(got.kind, 'range');
    assert.match(describeTake(got), /words on 2 lines/);
    assert.equal(outlineOf(got, tree).rings.length, 2, 'outlined line by line');
  });

  test(`a loop round two lines of a paragraph takes those two lines (zoom ${z})`, () => {
    const lines = truth.paraLines.slice(0, 2).map(B);
    const got = pick(tree, loop({x: lines[0].x, y: lines[0].y, w: Math.max(...lines.map(l => l.w)), h: lines[1].y + lines[1].h - lines[0].y}, z, z < 0.3 ? 4 : 8), {zoom: z}); // closer round small text (Fitts)
    assert.ok(!got.raw);
    assert.equal(describeTake(got), '2 lines of text');
  });

  test(`nested boxes by the gesture's size: round the button, the button; round the card, the card; round the picture, all of it (zoom ${z})`, () => {
    const btn = pick(tree, marquee(B(truth.btn), z), {zoom: z});
    assert.ok(iou(btn.box, B(truth.btn)) > 0.85, `button: ${describeTake(btn)}`);
    const card = pick(tree, marquee(B(truth.card), z, 14), {zoom: z});
    assert.ok(iou(card.box, B(truth.card)) > 0.85, `card: ${describeTake(card)}`);
    const cardLoop = pick(tree, loop(B(truth.card), z), {zoom: z});
    assert.ok(iou(cardLoop.box, B(truth.card)) > 0.85, 'a loop round the card too');
    const all = pick(tree, marquee(root, z, 12), {zoom: z});
    assert.equal(all.node, root, 'round the whole picture: the whole item, not the logo');
  });

  test(`an inner thing wins whenever the gesture is plainly about it, however big it is in its card (zoom ${z})`, () => {
    // the field is most of the card's width: round 2's 60 % rule would have taken the card
    const field = pick(tree, loop(B(truth.field), z, 10), {zoom: z});
    assert.ok(iou(field.box, B(truth.field)) > 0.85, describeTake(field));
  });
}

test('a click takes the smallest thing under it: in text, its paragraph; on a button, the button', () => {
  const p = truth.paraLines[1];
  const para = pickPoint(tree, {x: p[0] + p[2] * 0.4, y: p[1] + p[3] / 2}, {zoom: 0.25, root});
  assert.equal(describeTake(para), 'paragraph');
  const b = truth.btn, btn = pickPoint(tree, {x: b[0] + b[2] * 0.6, y: b[1] + b[3] * 0.5}, {zoom: 0.25, root});
  assert.ok(iou(btn.box, B(b)) > 0.85, `the button, not its label: ${describeTake(btn)}`);
  const f = truth.field, fld = pickPoint(tree, {x: f[0] + f[2] * 0.7, y: f[1] + f[3] * 0.5}, {zoom: 0.25, root});
  assert.ok(iou(fld.box, B(f)) > 0.85, 'a field');
});

test('an underline takes the line of text above it; under part of it, those words', () => {
  const l = truth.paraLines[0], y = l[1] + l[3] + 6;
  const whole = pickUnderline(tree, Array.from({length: 30}, (_, i) => [l[0] - 10 + i * (l[2] + 20) / 29, y + Math.sin(i) * 2]), {zoom: 0.5, width: 112});
  assert.equal(describeTake(whole), 'line of text');
  const part = pickUnderline(tree, Array.from({length: 12}, (_, i) => [l[0] + i * (l[2] * 0.3) / 11, y]), {zoom: 0.5, width: 112});
  assert.equal(part.level === 'word' || part.kind === 'union' || part.kind === 'range', true);
  assert.ok(part.members.length >= 3 && part.members.length <= 6, `${part.members.length} words`);
});

test('nothing there, or two halves of two things: the drawn shape stands', () => {
  // empty ground below the paragraphs
  const empty = pick(tree, {kind: 'rect', x: 120, y: 700, w: 500, h: 250}, {zoom: 0.25});
  assert.ok(empty.raw);
  // the lower half of one card and the upper half of the next
  const c1 = B(truth.card), c2 = B(truth.card2);
  const across = pick(tree, {kind: 'rect', x: c1.x - 10, y: c1.y + c1.h * 0.55, w: c1.w + 20, h: c2.y + c2.h * 0.45 - c1.y - c1.h * 0.55}, {zoom: 0.25});
  assert.ok(across.raw || across.fit < F_MIN + 0.1, `fit ${across.fit?.toFixed(2)} ${describeTake(across)}`);
});

test('a photo (no flat ground, no text) has no tree: what is drawn stands', () => {
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const w = 400, h = 300, data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = 90 + 120 * rnd(); data[i * 4] = v; data[i * 4 + 1] = v * 0.8 + 30 * rnd(); data[i * 4 + 2] = 60 + 50 * rnd(); data[i * 4 + 3] = 255; }
  assert.equal(analyse(data, w, h).photo, true);
});

test('stepping: from the button one level larger is the card, then the whole picture; smaller from the card is in it', () => {
  const z = 0.25, g = marquee(B(truth.btn), z), btn = pick(tree, g, {zoom: z});
  const rungs = ladder(tree, g, btn, {zoom: z, loop: false});
  const at = rungs.indexOf(btn);
  assert.ok(at >= 0);
  const out = rungs.slice(at + 1);
  assert.ok(out.some(r => iou(r.box, B(truth.card)) > 0.85), 'the card is a step out');
  assert.equal(out.at(-1).node, root, 'the last step out is the whole picture');
  for (let i = 1; i < rungs.length; i++) assert.ok(area(rungs[i].box) >= area(rungs[i - 1].box), 'smallest first');
});

// Round 5 (the reviewer's findings on pictures of screens).
test('a marquee drawn tight round a bordered button takes the button, though its label with room is the same size', () => {
  // A button 116 x 56 px with a one-word label 64 x 22 px centred in it, seen at 0.4 screen px per picture px: the label
  // with 8 screen px of room (20 px here) is about the button's size, and only the tight reading tells them apart.
  const nodes = [{id: 'r', level: 'item', x: 0, y: 0, w: 2000, h: 1200, parent: null},
    {id: 'btn', level: 'box', x: 1808, y: 796, w: 116, h: 56, parent: 'r'},
    {id: 'b', level: 'block', x: 1836, y: 814, w: 64, h: 22, parent: 'btn', lines: 1},
    {id: 'l', level: 'line', x: 1836, y: 814, w: 64, h: 22, parent: 'b'},
    {id: 'w', level: 'word', x: 1836, y: 814, w: 64, h: 22, parent: 'l'}];
  const t = linkTree(nodes), z = 0.4;
  const tight = pick(t, {kind: 'rect', x: 1808 - 2 / z, y: 796 - 2 / z, w: 116 + 4 / z, h: 56 + 4 / z}, {zoom: z});
  assert.equal(tight.node?.id, 'btn', describeTake(tight));
  // the label circled with room, well inside the button's edge, is still the label
  const label = pick(t, {kind: 'rect', x: 1836 - 6 / z, y: 814 - 5 / z, w: 64 + 12 / z, h: 22 + 10 / z}, {zoom: z});
  assert.notEqual(label.node?.id, 'btn', `the label: ${describeTake(label)}`);
  assert.equal(describeTake(label), 'word', 'a one-word line is named a word');
});

test('names say what the outline is: a row of one-line texts is not paragraphs, a one-word line is a word', () => {
  const nodes = [{id: 'r', level: 'item', x: 0, y: 0, w: 1000, h: 400, parent: null}];
  ['Tour', 'Privacy', 'Support', 'Press'].forEach((w, i) => {
    nodes.push({id: `b${i}`, level: 'block', x: 100 + i * 120, y: 40, w: 80, h: 20, parent: 'r', lines: 1});
    nodes.push({id: `l${i}`, level: 'line', x: 100 + i * 120, y: 40, w: 80, h: 20, parent: `b${i}`});
    nodes.push({id: `w${i}`, level: 'word', x: 100 + i * 120, y: 40, w: 80, h: 20, parent: `l${i}`});
  });
  const t = linkTree(nodes);
  const nav = pick(t, {kind: 'rect', x: 90, y: 30, w: 470, h: 40}, {zoom: 1});
  assert.equal(describeTake(nav), '4 words');
});

test('a list of cards cut into strips (header, body, footer): each card is one box, nothing spans two; a loop takes the card, a tight marquee the low-contrast button', () => {
  // tests/fixtures/pointing/cards.html, rendered by make-cards.mjs: a page of rounded cards on a light ground, as in a
  // picture of a website, and a low-contrast rounded "reset" key beside a field.
  const pic = readPng(new URL('cards.png', dir)), truth = JSON.parse(readFileSync(new URL('cards.json', dir), 'utf8'));
  const sz = analysisSize(pic.width, pic.height), sm = downsample(pic, sz.scale);
  const got = analyse(sm.data, sm.width, sm.height, {scale: sz.scale});
  const boxes = got.nodes.filter(n => n.level === 'box');
  for (const id of ['c1', 'c2', 'c3', 'c4']) assert.ok(boxes.some(b => iou(b, B(truth[id])) > 0.9), `card ${id} is one box`);
  const c1 = B(truth.c1), c3 = B(truth.c3);
  assert.deepEqual(boxes.filter(b => b.y < c1.y + c1.h - 20 && b.y + b.h > c3.y + 20 && b.w < 0.6 * pic.width).map(b => [b.x, b.y, b.w, b.h]), [], 'nothing spans the gap between stacked cards');
  const t = linkTree([{id: 'root', level: 'item', x: 0, y: 0, w: pic.width, h: pic.height, parent: null}, ...got.nodes.map(n => ({...n, parent: n.parent ?? 'root'}))]);
  for (const z of [0.25, 0.4]) {
    const card = pick(t, loop(c1, z), {zoom: z});
    assert.equal(card.kind, 'node', `one thing, not ${describeTake(card)}`);
    assert.ok(iou(card.box, c1) > 0.9, `the card at ${z}: ${[card.box.x, card.box.y, card.box.w, card.box.h]}`);
    const r = B(truth.reset), key = pick(t, {kind: 'rect', x: r.x - 2 / z, y: r.y - 2 / z, w: r.w + 4 / z, h: r.h + 4 / z}, {zoom: z});
    assert.ok(iou(key.box, r) > 0.8, `the reset key at ${z}: ${describeTake(key)} ${[key.box.x, key.box.y, key.box.w, key.box.h]}`);
  }
});

test('a button drawn with a gradient and a shadow is a box, named box (not word); a window of a title bar and a body is one box; a price and its note are a line of text', () => {
  // tests/fixtures/pointing/controls.html, rendered by make-controls.mjs: a pill button with a gradient fill and a soft
  // shadow, a light one beside it, a price with its note, and a window made of a title bar and a body.
  const pic = readPng(new URL('controls.png', dir)), truth = JSON.parse(readFileSync(new URL('controls.json', dir), 'utf8'));
  const sz = analysisSize(pic.width, pic.height), sm = downsample(pic, sz.scale);
  const got = analyse(sm.data, sm.width, sm.height, {scale: sz.scale});
  const t = linkTree([{id: 'root', level: 'item', x: 0, y: 0, w: pic.width, h: pic.height, parent: null}, ...got.nodes.map(n => ({...n, parent: n.parent ?? 'root'}))]);
  for (const z of [0.25, 0.4]) {
    for (const id of ['buy', 'ghost']) {
      const b = B(truth[id]), m = pick(t, marquee(b, z, 6), {zoom: z}), l = pick(t, loop(b, z), {zoom: z});
      for (const [how, a] of [['marquee', m], ['loop', l]]) {
        assert.ok(!a.raw && iou(a.box, b) > 0.75, `${id} ${how} at ${z}: ${describeTake(a)} ${[a.box?.x, a.box?.y, a.box?.w, a.box?.h]}`);
        assert.equal(describeTake(a), 'box', `${id} ${how} at ${z} is named for its outline`);
      }
    }
    const w = B(truth.win), win = pick(t, marquee(w, z), {zoom: z});
    assert.ok(iou(win.box, w) > 0.85, `window at ${z}: ${describeTake(win)}`);
    assert.equal(describeTake(win), 'box', `the window at ${z}`);
    const p = B(truth.price), price = pick(t, loop(p, z), {zoom: z});
    assert.ok(iou(price.box, p) > 0.6, `price at ${z}: ${describeTake(price)}`);
    assert.equal(describeTake(price), 'line of text', `the price at ${z}`);
  }
});

test('words under one line are "N words", never "on 1 lines"', () => {
  const nodes = [{id: 'r', level: 'item', x: 0, y: 0, w: 1000, h: 400, parent: null}, {id: 'b', level: 'block', x: 100, y: 40, w: 600, h: 60, parent: 'r', lines: 2},
    {id: 'l1', level: 'line', x: 100, y: 40, w: 600, h: 20, parent: 'b'}, {id: 'l2', level: 'line', x: 100, y: 70, w: 600, h: 20, parent: 'b'}];
  for (let i = 0; i < 6; i++) { nodes.push({id: `a${i}`, level: 'word', x: 100 + i * 100, y: 40, w: 80, h: 20, parent: 'l1'}); nodes.push({id: `c${i}`, level: 'word', x: 100 + i * 100, y: 70, w: 80, h: 20, parent: 'l2'}); }
  const tr = linkTree(nodes), ws = tr.nodes.filter(n => /^a[1-4]$/.test(n.id));
  assert.equal(describeTake({kind: 'range', members: ws, box: ws[0], level: 'range'}), '4 words');
});

test('display type is text, never boxes: a heavy one-line heading whose letters touch is a line of its words (a tight word space too), and stepping smaller from it gives a whole word', () => {
  // tests/fixtures/pointing/headings.html, rendered by make-headings.mjs: hero headings set heavy and tight, so each
  // word's letters touch (one component, with its letters' counters inside it), over a soft gradient, a chip and text.
  const pic = readPng(new URL('headings.png', dir)), truth = JSON.parse(readFileSync(new URL('headings.json', dir), 'utf8'));
  const sz = analysisSize(pic.width, pic.height), sm = downsample(pic, sz.scale);
  const got = analyse(sm.data, sm.width, sm.height, {scale: sz.scale});
  const t = linkTree([{id: 'root', level: 'item', x: 0, y: 0, w: pic.width, h: pic.height, parent: null}, ...got.nodes.map(n => ({...n, parent: n.parent ?? 'root'}))]);
  const inside = (n, b) => n.x >= b.x - 10 && n.y >= b.y - 10 && n.x + n.w <= b.x + b.w + 10 && n.y + n.h <= b.y + b.h + 10;
  for (const [id, wid] of [['h1text', 'h1words'], ['h2text', 'h2words'], ['h3text', 'h3words']]) {
    const h = B(truth[id]);
    assert.deepEqual(got.nodes.filter(n => n.level === 'box' && iou(n, h) > 0.02).map(n => [n.x, n.y, n.w, n.h]), [], `no box in or over the heading ${id}`);
    const words = got.nodes.filter(n => n.level === 'word' && inside(n, h));
    assert.equal(words.length, truth[wid].length, `${id}: one word per word (${words.map(w => [w.x, w.w]).join(' ')})`);
    for (const z of [0.25, 0.4]) for (const [how, g] of [['loop', loop(h, z)], ['marquee', marquee(h, z)]]) {
      const a = pick(t, g, {zoom: z});
      assert.ok(!a.raw && iou(a.box, h) > 0.75, `${id} ${how} at ${z}: ${describeTake(a)}`);
      assert.equal(describeTake(a), 'line of text', `${id} ${how} at ${z} is named as text`);
      const rungs = ladder(t, g, a, {zoom: z}), i = rungs.indexOf(a), down = rungs[i - 1];
      assert.ok(down, `${id} ${how} at ${z}: a smaller part below the heading`);
      assert.match(describeTake(down), /^(word|\d+ words)$/, `${id} ${how} at ${z}: one step smaller is words, not ${describeTake(down)}`);
      // (a word's box from the page holds its line's height; the found one its ink: compared along the line)
      const along = w => (Math.min(down.box.x + down.box.w, w[0] + w[2]) - Math.max(down.box.x, w[0])) / (Math.max(down.box.x + down.box.w, w[0] + w[2]) - Math.min(down.box.x, w[0]));
      assert.ok(truth[wid].some(w => along(w) > 0.9), `${id} ${how} at ${z}: a whole word ${[down.box.x, down.box.w]}`);
    }
  }
  // the chips are still boxes (an outline round a label is a frame)
  assert.ok(got.nodes.some(n => n.level === 'box' && iou(n, B(truth.chip)) > 0.8), 'the chip is a box');
});

test('one ladder for a click too: from the clicked paragraph each step smaller takes the line under the point, then its word, and never anything larger', () => {
  const pic = readPng(new URL('headings.png', dir)), truth = JSON.parse(readFileSync(new URL('headings.json', dir), 'utf8'));
  const sz = analysisSize(pic.width, pic.height), sm = downsample(pic, sz.scale);
  const got = analyse(sm.data, sm.width, sm.height, {scale: sz.scale});
  const root = {id: 'root', level: 'item', x: 0, y: 0, w: pic.width, h: pic.height, parent: null};
  const t = linkTree([root, ...got.nodes.map(n => ({...n, parent: n.parent ?? 'root'}))]);
  const p = B(truth.para), at = {kind: 'point', x: p.x + 0.4 * p.w, y: p.y + 0.2 * p.h};
  const a = pickPoint(t, at, {zoom: 0.25, root: t.byId.get('root')});
  assert.equal(describeTake(a), 'paragraph');
  const rungs = ladder(t, at, a, {zoom: 0.25}), i = rungs.indexOf(a);
  assert.deepEqual(rungs.slice(0, i).map(describeTake), ['word', 'line of text'], 'in: the word under the point, then its line');
  for (let k = 1; k < rungs.length; k++) assert.ok(rungs[k].box.w * rungs[k].box.h > rungs[k - 1].box.w * rungs[k - 1].box.h, `rung ${k} is larger than rung ${k - 1}`);
  const word = rungs[0];
  assert.ok(at.x >= word.box.x && at.x <= word.box.x + word.box.w && at.y >= word.box.y && at.y <= word.box.y + word.box.h, 'the word is the one clicked');
});
