import { readFileSync } from 'node:fs';

type Spot = readonly [number, number];
/** Metres to the nearest mapped house of a region. */
export function houses(id = 'border') {
  const file = readFileSync(`public/terrain/${id}-houses.bin`), h = new Uint32Array(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const map = JSON.parse(readFileSync(`public/terrain/${id}-map.json`, 'utf8')) as { buildings?: number[][] };
  return ([x, z]: Spot) => { let m = Infinity; for (let j = 0; j < h.length; j += 2) m = Math.min(m, Math.hypot((h[j] & 0x3ffff) - 1e5 - x, (h[j + 1] & 0x3ffff) - 1e5 - z)); for (const q of map.buildings ?? []) m = Math.min(m, Math.hypot(q[3] / 10 - x, q[4] / 10 - z)); return m; };
}
let frontier: number[][] | null = null;
/** How often the straight line from the airfield in Ukraine crosses the border: odd means Russia. */
export function abroad([x, z]: Spot) {
  frontier ??= (JSON.parse(readFileSync('public/terrain/border-map.json', 'utf8')) as { frontier: number[][] }).frontier;
  let n = 0;
  for (const l of frontier) for (let i = 0; i + 3 < l.length; i += 2) {
    const [ax, az, bx, bz] = l.slice(i, i + 4), d = (bz - az) * x - (bx - ax) * z;
    if (!d) continue;
    const t = (ax * (bz - az) - az * (bx - ax)) / d, u = Math.abs(bx - ax) > Math.abs(bz - az) ? (t * x - ax) / (bx - ax) : (t * z - az) / (bz - az);
    if (t > 0 && t < 1 && u >= 0 && u < 1) n++;
  }
  return n;
}
