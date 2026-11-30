// A small PNG reader for tests (8-bit RGB or RGBA, not interlaced): enough for fixtures this repo renders itself.
import {readFileSync} from 'node:fs';
import {inflateSync} from 'node:zlib';

export function readPng(file) {
  const buf = readFileSync(file);
  let p = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), kind = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    if (kind === 'IHDR') { w = data.readUInt32BE(0); h = data.readUInt32BE(4); if (data[8] !== 8 || data[12] !== 0) throw new Error('only 8-bit, non-interlaced PNG'); type = data[9]; }
    else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    p += 12 + len;
  }
  const bpp = type === 6 ? 4 : type === 2 ? 3 : 0; if (!bpp) throw new Error('only RGB or RGBA PNG');
  const raw = inflateSync(Buffer.concat(idat)), stride = w * bpp, out = new Uint8ClampedArray(w * h * 4), prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], row = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = row[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) { const o = (y * w + x) * 4; out[o] = cur[x * bpp]; out[o + 1] = cur[x * bpp + 1]; out[o + 2] = cur[x * bpp + 2]; out[o + 3] = bpp === 4 ? cur[x * bpp + 3] : 255; }
    prev.set(cur);
  }
  return {width: w, height: h, data: out};
}

/** Box-filter downsample to scale s (as a browser's high-quality resize does, near enough). */
export function downsample({width: W, height: H, data}, s) {
  const w = Math.round(W * s), h = Math.round(H * s), out = new Uint8ClampedArray(w * h * 4), f = 1 / s;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const y0 = Math.floor(y * f), y1 = Math.max(y0 + 1, Math.min(H, Math.floor((y + 1) * f))), x0 = Math.floor(x * f), x1 = Math.max(x0 + 1, Math.min(W, Math.floor((x + 1) * f)));
    const acc = [0, 0, 0, 0]; let n = 0;
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const j = (yy * W + xx) * 4; for (let c = 0; c < 4; c++) acc[c] += data[j + c]; n++; }
    const o = (y * w + x) * 4; for (let c = 0; c < 4; c++) out[o + c] = acc[c] / n;
  }
  return {width: w, height: h, data: out};
}
