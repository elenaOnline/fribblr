// The pixel snap source's worker (pointing-snap-pixels.js): decodes same-origin pictures once and answers proposals
// off the main thread, so pixel work never sits on the pointer's path.
import {PixelPicture, proposePixels, decodePicture} from './pointing-snap-pixels.js';
import {analyse, analysisSize} from './pointing-snap-layout.js';

const pictures = new Map(); // url -> Promise<PixelPicture>

function load(url) {
  if (!pictures.has(url)) {
    const job = decodePicture(url).then(d => new PixelPicture(d.data, d.w, d.h, d.nw, d.nh));
    job.catch(() => pictures.delete(url));
    pictures.set(url, job);
    // keep the last few pictures only (each is ~1.3× its RGBA at ≤ 1600 px a side)
    while (pictures.size > 12) pictures.delete(pictures.keys().next().value);
  }
  return pictures.get(url);
}

// A picture's structure (pointing-snap-layout.js), decoded straight to the analysis size: once per picture.
async function structure(url) {
  const blob = await (await fetch(url, {cache: 'force-cache'})).blob();
  const bmp = await createImageBitmap(blob), nw = bmp.width, nh = bmp.height, {scale, w, h} = analysisSize(nw, nh);
  const c = new OffscreenCanvas(w, h), g = c.getContext('2d', {willReadFrequently: true});
  g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h); bmp.close?.();
  const data = g.getImageData(0, 0, w, h).data;
  return {nw, nh, ...analyse(data, w, h, {scale})};
}

self.onmessage = async e => {
  const {id, type, url} = e.data;
  try {
    if (type === 'prepare') { const t = performance.now(); const pic = await load(url); self.postMessage({id, result: {nw: pic.nw, nh: pic.nh, bytes: pic.bytes(), ms: performance.now() - t}}); }
    else if (type === 'adopt') { const pic = new PixelPicture(e.data.data, e.data.w, e.data.h, e.data.nw, e.data.nh); pictures.set(url, Promise.resolve(pic)); self.postMessage({id, result: {nw: pic.nw, nh: pic.nh, bytes: pic.bytes(), ms: 0}}); }
    else if (type === 'propose') { const pic = await load(url); const t = performance.now(); const result = proposePixels(pic, e.data.kind, e.data.geometry, {threshold: e.data.threshold}); if (result) result.ms = Math.round((performance.now() - t) * 10) / 10; self.postMessage({id, result}); }
    else if (type === 'structure') { const t = performance.now(); const r = await structure(url); r.ms = Math.round(performance.now() - t); self.postMessage({id, result: r}); }
    else if (type === 'structure-of') { const {data, w, h, nw, nh, scale} = e.data; const t = performance.now(); const r = {nw, nh, ...analyse(data, w, h, {scale})}; r.ms = Math.round(performance.now() - t); self.postMessage({id, result: r}); }
    else if (type === 'forget') { pictures.delete(url); self.postMessage({id, result: true}); }
  } catch (err) { self.postMessage({id, error: String(err?.message || err)}); }
};
