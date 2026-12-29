// Minimal reader for Copernicus DEM tiles (tiled GeoTIFF, 32-bit float, deflate).
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

function readTiff(file) {
  const b = readFileSync(file);
  if (b.toString('latin1', 0, 2) !== 'II' || b.readUInt16LE(2) !== 42) throw new Error(`${file}: unsupported TIFF`);
  const at = b.readUInt32LE(4), tags = {}, size = { 3: 2, 4: 4, 12: 8 };
  for (let i = 0; i < b.readUInt16LE(at); i++) {
    const e = at + 2 + i * 12, type = b.readUInt16LE(e + 2), n = b.readUInt32LE(e + 4);
    if (!size[type]) continue;
    const p = n * size[type] > 4 ? b.readUInt32LE(e + 8) : e + 8;
    tags[b.readUInt16LE(e)] = Array.from({ length: n }, (_, k) =>
      type === 3 ? b.readUInt16LE(p + k * 2) : type === 4 ? b.readUInt32LE(p + k * 4) : b.readDoubleLE(p + k * 8));
  }
  const [w] = tags[256], [h] = tags[257], predictor = tags[317]?.[0] ?? 1;
  const tw = tags[322]?.[0] ?? w, th = tags[323]?.[0] ?? tags[278][0], offs = tags[324] ?? tags[273], lens = tags[325] ?? tags[279];
  if (tags[258][0] !== 32 || ![8, 32946].includes(tags[259][0]) || ![1, 3].includes(predictor)) throw new Error(`${file}: unsupported encoding`);
  const out = new Float32Array(w * h), across = Math.ceil(w / tw), px = Buffer.alloc(4);
  offs.forEach((o, t) => {
    const raw = inflateSync(b.subarray(o, o + lens[t])), x0 = (t % across) * tw, y0 = Math.floor(t / across) * th, row = tw * 4;
    for (let y = 0; y < th && y0 + y < h; y++) {
      const r = raw.subarray(y * row, (y + 1) * row);
      if (predictor === 3) for (let i = 1; i < row; i++) r[i] = (r[i] + r[i - 1]) & 255;
      for (let x = 0; x < tw && x0 + x < w; x++) {
        // Predictor 3 stores each row as four byte planes, most significant first.
        if (predictor === 3) { for (let k = 0; k < 4; k++) px[k] = r[x + tw * k]; out[(y0 + y) * w + x0 + x] = px.readFloatBE(0); }
        else out[(y0 + y) * w + x0 + x] = r.readFloatLE(x * 4);
      }
    }
  });
  return { w, h, data: out };
}

/** Copernicus thins out columns towards the poles; rows stay at 1200 per degree. */
const columns = lat => lat < 50 ? 1200 : lat < 60 ? 800 : lat < 70 ? 600 : 400;

/**
 * Returns height(lat, lon) in metres, interpolated between samples. Copernicus has no
 * tile where a whole square is sea: fetch-tiles.sh marks those with an empty .sea file,
 * so a tile that merely failed to download is still reported.
 */
export function openDem(dir) {
  const tiles = new Map(), N = 1200;
  const tile = (la, lo) => {
    const key = `${la},${lo}`;
    if (!tiles.has(key)) {
      const f = `${dir}/Copernicus_DSM_COG_30_N${la}_00_E${String(lo).padStart(3, '0')}_00_DEM`;
      if (existsSync(f + '.tif')) {
        const t = readTiff(f + '.tif');
        if (t.w !== columns(la) || t.h !== N) throw new Error(`${f}: unexpected size ${t.w}x${t.h}`);
        tiles.set(key, t);
      } else if (existsSync(f + '.sea')) tiles.set(key, null);
      else throw new Error(`Missing tile ${f}.tif`);
    }
    return tiles.get(key);
  };
  const row = (i, lon) => { // rows count south from 90N
    const la = 89 - Math.floor(i / N), W = columns(la), c = lon * W, j = Math.floor(c);
    const at = k => { const t = tile(la, Math.floor(k / W)); return t ? t.data[(i % N) * W + k % W] : 0; };
    return at(j) + (at(j + 1) - at(j)) * (c - j);
  };
  return (lat, lon) => {
    const r = (90 - lat) * N, i = Math.floor(r), a = row(i, lon);
    return a + (row(i + 1, lon) - a) * (r - i);
  };
}
export const metresPerDegree = lat => ({ lat: 111200, lon: 111320 * Math.cos(lat * Math.PI / 180) });
/** Closer to the true shape of the Earth; worth having at high latitudes. */
export const metresPerDegreeExact = lat => {
  const p = lat * Math.PI / 180;
  return { lat: 111132.9 - 559.8 * Math.cos(2 * p) + 1.2 * Math.cos(4 * p), lon: 111412.8 * Math.cos(p) - 93.5 * Math.cos(3 * p) };
};
