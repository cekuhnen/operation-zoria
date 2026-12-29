// Reads ESA WorldCover 2021 map tiles (3 by 3 degrees, 10 m, GeoTIFF), named like N66E024.tif in one folder.
// https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N66E024_Map.tif
import { closeSync, openSync, readSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

function openTile(file) {
  const fd = openSync(file, 'r'), read = (at, n) => { const b = Buffer.alloc(n); readSync(fd, b, 0, n, at); return b; };
  const start = read(0, 8);
  if (start.toString('latin1', 0, 2) !== 'II' || start.readUInt16LE(2) !== 42) throw new Error(`${file}: unsupported TIFF`);
  // The second picture in the file is the same map at half the size: about 20 m a point, which is enough.
  const pages = [];
  for (let at = start.readUInt32LE(4); at && pages.length < 2;) {
    const n = read(at, 2).readUInt16LE(), b = read(at + 2, n * 12 + 4), tags = {};
    for (let i = 0; i < n; i++) {
      const e = i * 12, type = b.readUInt16LE(e + 2), count = b.readUInt32LE(e + 4), size = { 3: 2, 4: 4 }[type];
      if (!size) continue;
      const v = count * size > 4 ? read(b.readUInt32LE(e + 8), count * size) : b.subarray(e + 8, e + 12);
      tags[b.readUInt16LE(e)] = Array.from({ length: count }, (_, k) => type === 3 ? v.readUInt16LE(k * 2) : v.readUInt32LE(k * 4));
    }
    pages.push(tags); at = b.readUInt32LE(n * 12);
  }
  const t = pages[1], [w] = t[256], [h] = t[257], [tw] = t[322], [th] = t[323], across = Math.ceil(w / tw), parts = new Map();
  if (w !== 18000 || h !== 18000 || t[258][0] !== 8 || ![8, 32946].includes(t[259][0]) || (t[317]?.[0] ?? 1) !== 1) throw new Error(`${file}: unsupported encoding`);
  return { close: () => closeSync(fd), at(x, y) {
    const k = Math.floor(y / th) * across + Math.floor(x / tw);
    if (!parts.has(k)) parts.set(k, t[325][k] ? inflateSync(read(t[324][k], t[325][k])) : null);
    return parts.get(k)?.[(y % th) * tw + x % tw] ?? 0;
  } };
}
/** Returns kind(lat, lon): 10 trees, 20 shrubs, 30 grass, 40 crops, 50 buildings, 60 bare, 70 snow, 80 water, 90 wetland, 100 moss. */
export function openCover(dir) {
  const tiles = new Map();
  return (lat, lon) => {
    const la = Math.floor(lat / 3) * 3, lo = Math.floor(lon / 3) * 3, key = `N${la}E${String(lo).padStart(3, '0')}`;
    if (!tiles.has(key)) tiles.set(key, openTile(`${dir}/${key}.tif`));
    return tiles.get(key).at(Math.min(17999, Math.floor((lon - lo) * 6000)), Math.min(17999, Math.floor((la + 3 - lat) * 6000)));
  };
}
