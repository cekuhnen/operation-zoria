import { heightSample, region } from '../sim/terrain';

/** Made by tools/build-water.mjs from OpenStreetMap, in metres. */
export interface WaterData {
  credit: string; date: string;
  /** [width, x, z, x, z, ...], in the direction of the stream. */
  rivers: number[][];
  /** Lakes and wide rivers. `rings`: points in the shore and in each island; `t`: three point numbers for each triangle. */
  lakes: { rings: number[]; p: number[]; t: number[] }[];
}
type Tri = (p: number[], hex: number) => void;
type P = [number, number];
const TILE = 10000, HALF = 100000, COLOR = 0x3f7088, ICE = 0xb4c6d6;
/** Rivers this long, or this wide, are drawn far away and on the maps. */
const MAIN = { length: 30000, width: 40 };

const lengthOf = (r: number[]) => { let n = 0; for (let i = 3; i < r.length; i += 2) n += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); return n; };

/** Keep the part of a convex shape where a*x + b*z <= c. */
function clip(p: P[], a: number, b: number, c: number): P[] {
  const out: P[] = [];
  for (let i = 0; i < p.length; i++) {
    const q = p[i], r = p[(i + 1) % p.length], d = a * q[0] + b * q[1] - c, e = a * r[0] + b * r[1] - c;
    if (d <= 0) out.push(q);
    if (d < 0 !== e < 0 && d !== e && d !== 0 && e !== 0) { const k = d / (d - e); out.push([q[0] + (r[0] - q[0]) * k, q[1] + (r[1] - q[1]) * k]); }
  }
  return out;
}
/**
 * Lay a convex shape exactly on the ground as one terrain tile shows it, by cutting it along the tile's own
 * triangles. That way no hill pokes through the water and no water hangs in the air.
 */
export function drape(shape: P[], ox: number, oz: number, cell: number, lift: number, tri: Tri, hex = COLOR) {
  const xs = shape.map(q => q[0]), zs = shape.map(q => q[1]), n = Math.round(TILE / cell);
  const first = (v: number[], o: number) => Math.max(0, Math.floor((Math.min(...v) - o) / cell)), last = (v: number[], o: number) => Math.min(n - 1, Math.floor((Math.max(...v) - o) / cell));
  for (let i = first(xs, ox); i <= last(xs, ox); i++) {
    const x0 = ox + i * cell, column = clip(clip(shape, -1, 0, -x0), 1, 0, x0 + cell);
    if (column.length < 3) continue;
    for (let j = first(zs, oz); j <= last(zs, oz); j++) {
      const z0 = oz + j * cell, square = clip(clip(column, 0, -1, -z0), 0, 1, z0 + cell);
      if (square.length < 3) continue;
      const c = x0 + z0 + cell, a = heightSample(x0, z0), b = heightSample(x0 + cell, z0), d = heightSample(x0, z0 + cell), e = heightSample(x0 + cell, z0 + cell);
      for (const s of [1, -1]) {
        // Sea level is drawn already.
        if (Math.max(b, d, s > 0 ? a : e) <= 0) continue;
        const p = clip(square, s, s, s * c);
        const y = ([x, z]: P) => { const u = (x - x0) / cell, v = (z - z0) / cell; return lift + (s > 0 ? a + (b - a) * u + (d - a) * v : e + (d - e) * (1 - u) + (b - e) * (1 - v)); };
        for (let k = 2; k < p.length; k++) tri([p[0][0], y(p[0]), p[0][1], p[k - 1][0], y(p[k - 1]), p[k - 1][1], p[k][0], y(p[k]), p[k][1]], hex);
      }
    }
  }
}

/** Real rivers and lakes, laid on the landscape. They are only drawn: the ground under them stays as surveyed. */
export class Waters {
  /** Shapes for each terrain tile: lake triangles, and river pieces as [width, main, x, z, sideways x, z, and the same for the end]. */
  private tiles = new Map<string, { lakes: P[][]; pieces: number[][] }>();
  /** One bit for every 50 m square with water, so that no tree stands in it. */
  private bits = new Uint8Array(4001 * 4001 / 8 + 1);
  readonly mainRivers: number[][];
  private drawn: { rivers: Path2D; lakes: Path2D } | null = null;
  /** Lines and shores for the maps. */
  get paths() { return this.drawn ??= waterPaths(this); }
  constructor(readonly data: WaterData) {
    this.mainRivers = data.rivers.filter(r => r[0] >= MAIN.width || lengthOf(r) > MAIN.length);
    const main = new Set(this.mainRivers);
    for (const l of data.lakes) for (let i = 0; i < l.t.length; i += 3) {
      const t = [0, 1, 2].map(k => [l.p[l.t[i + k] * 2], l.p[l.t[i + k] * 2 + 1]] as P);
      this.each(t, 0, s => s.lakes.push(t));
      this.mark(t);
    }
    for (const r of data.rivers) {
      const p: P[] = [];
      for (let i = 1; i < r.length; i += 2) p.push([r[i], r[i + 1]]);
      const side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
      for (let i = 1; i < p.length; i++) {
        const q = [r[0], main.has(r) ? 1 : 0, ...p[i - 1], ...side[i - 1], ...p[i], ...side[i]];
        this.each([p[i - 1], p[i]], 60, s => s.pieces.push(q));
        const n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 25);
        for (let k = 0; k <= n; k++) this.set(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n);
      }
    }
  }
  /** Every tile that a shape touches, with some room for its width. */
  private each(p: P[], room: number, put: (s: { lakes: P[][]; pieces: number[][] }) => void) {
    const xs = p.map(q => q[0]), zs = p.map(q => q[1]);
    for (let i = Math.floor((Math.min(...xs) - room) / TILE); i <= Math.floor((Math.max(...xs) + room) / TILE); i++) for (let j = Math.floor((Math.min(...zs) - room) / TILE); j <= Math.floor((Math.max(...zs) + room) / TILE); j++) {
      const key = `${i},${j}`;
      let s = this.tiles.get(key);
      if (!s) this.tiles.set(key, s = { lakes: [], pieces: [] });
      put(s);
    }
  }
  private set(x: number, z: number) {
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return;
    const bit = Math.round((x + HALF) / 50) + Math.round((z + HALF) / 50) * 4001;
    this.bits[bit >> 3] |= 1 << (bit & 7);
  }
  private mark([a, b, c]: P[]) {
    const lo = Math.min(a[1], b[1], c[1]), hi = Math.max(a[1], b[1], c[1]);
    for (const q of [a, b, c]) this.set(...q);
    for (let z = Math.ceil(lo / 25) * 25; z <= hi; z += 25) {
      let x0 = Infinity, x1 = -Infinity;
      for (const [p, q] of [[a, b], [b, c], [c, a]]) if (p[1] !== q[1] && z >= Math.min(p[1], q[1]) && z <= Math.max(p[1], q[1])) { const x = p[0] + (q[0] - p[0]) * (z - p[1]) / (q[1] - p[1]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      for (let x = x0; x <= x1; x += 25) this.set(x, z);
    }
  }
  /** Water at or very near a point. */
  wet(x: number, z: number) {
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return false;
    const bit = Math.round((x + HALF) / 50) + Math.round((z + HALF) / 50) * 4001;
    return (this.bits[bit >> 3] >> (bit & 7) & 1) === 1;
  }
  /** Exactly here, on a lake or a river at its real width? Slower than `wet`. */
  at(x: number, z: number) {
    const s = this.tiles.get(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`);
    if (!s) return false;
    const side = (a: P, b: P) => (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
    return s.lakes.some(([a, b, c]) => { const u = side(a, b), v = side(b, c), w = side(c, a); return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0); })
      || s.pieces.some(([width, , X0, Z0, , , X1, Z1]) => { const dx = X1 - X0, dz = Z1 - Z0, k = Math.min(1, Math.max(0, ((x - X0) * dx + (z - Z0) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - X0 - dx * k, z - Z0 - dz * k) <= width / 2; });
  }
  /** Add one terrain tile's water, in the tile's own coordinates. Rivers get wider far away, or they would vanish. */
  fill(tx: number, tz: number, lod: number, cell: number, tri: Tri) {
    const s = this.tiles.get(`${tx},${tz}`);
    if (!s) return;
    const ox = tx * TILE, oz = tz * TILE, lift = [0.35, 1.6, 5][lod], least = [0, 26, 60][lod], hex = region.winter ? ICE : COLOR;
    const local: Tri = (p, hex) => tri([p[0] - ox, p[1], p[2] - oz, p[3] - ox, p[4], p[5] - oz, p[6] - ox, p[7], p[8] - oz], hex);
    for (const t of s.lakes) drape(t, ox, oz, cell, lift, local, hex);
    for (const [width, main, x, z, sx, sz, X, Z, SX, SZ] of s.pieces) {
      if (lod === 2 && !main) continue;
      const w = Math.max(width, least) / 2;
      // Two triangles, because a piece in a sharp bend is not always a convex shape.
      const a: P = [x - sx * w, z - sz * w], b: P = [x + sx * w, z + sz * w], c: P = [X + SX * w, Z + SZ * w], d: P = [X - SX * w, Z - SZ * w];
      drape([a, b, c], ox, oz, cell, lift, local, hex); drape([a, c, d], ox, oz, cell, lift, local, hex);
    }
  }
}

/** Lines and shores for the maps: main rivers, and lakes that are not just dots there. */
function waterPaths(w: Waters) {
  const rivers = new Path2D(), lakes = new Path2D();
  for (const [, ...r] of w.mainRivers) for (let i = 0; i < r.length; i += 2) if (i) rivers.lineTo(r[i], r[i + 1]); else rivers.moveTo(r[i], r[i + 1]);
  for (const { rings, p } of w.data.lakes) {
    let least = Infinity, most = -Infinity, at = 0;
    for (let i = 0; i < p.length; i += 2) { least = Math.min(least, p[i] + p[i + 1], p[i] - p[i + 1]); most = Math.max(most, p[i] + p[i + 1], p[i] - p[i + 1]); }
    if (most - least < 600) continue;
    for (const n of rings) { for (let i = 0; i < n; i++, at += 2) if (i) lakes.lineTo(p[at], p[at + 1]); else lakes.moveTo(p[at], p[at + 1]); lakes.closePath(); }
  }
  return { rivers, lakes };
}
