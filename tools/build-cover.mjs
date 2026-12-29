// Turns OpenStreetMap extracts (Overpass JSON) into the game's land cover: for every 25 m square
// one byte with what grows there, then one byte with the distance to the next border, in steps of 3 m.
// Usage: node tools/build-cover.mjs <folder with wood*.json, farm*.json and open*.json> <region> [- or check picture] [folder with ESA WorldCover tiles]
// Where OpenStreetMap says nothing, the satellite map of ESA WorldCover fills in, if its folder is given.
// Run build-terrain and build-map first: heights and houses decide what goes where nothing is mapped.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { openCover } from './worldcover.mjs';
import { metresPerDegree, metresPerDegreeExact } from './dem.mjs';

const REGIONS = {
  lofoten: { lat: 68.65, lon: 14.6, scale: metresPerDegreeExact },
  gotland: { lat: 57.7233, lon: 18.475, scale: metresPerDegreeExact },
  carpathians: { lat: 48.748, lon: 24.436, scale: metresPerDegree, keepOut: [[12000, 6000, 450, 450]] },
  odesa: { lat: 46.5541, lon: 30.4677, scale: metresPerDegreeExact, keepOut: [[5000, 13000, 450, 450]] },
  baltic: { lat: 57.2898, lon: 24.6849, scale: metresPerDegreeExact },
  border: { lat: 50.9185, lon: 34.0747, scale: metresPerDegreeExact },
  lapland: { lat: 67.759, lon: 26.6527, scale: metresPerDegreeExact },
};
const [dir, id] = process.argv.slice(2), R = REGIONS[id];
if (!dir || !R) throw new Error(`Usage: node tools/build-cover.mjs <folder> <${Object.keys(REGIONS).join('|')}>`);
const m = R.scale(R.lat), N = 8000, CELL = 25, HALF = 100000;
// The same numbers as in src/render/cover.ts: kind * 32 + shade.
const REST = 0, WOOD = 1, FIELD = 2, MEADOW = 3, SCRUB = 4, WET = 5, ROCK = 6, code = (kind, shade = 0) => kind * 32 + shade;
const TOWN = 1, SHORE = 2, LEAF = 0, NEEDLE = 1, MIXED = 2, ORCHARD = 1, HEATH = 2, ICE = 1;

const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), mix = (a, b, k) => a + (b - a) * k;
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
};
const grid = (() => { const b = readFileSync(new URL(`../public/terrain/${id}.bin`, import.meta.url)); return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); })();
const height = (x, z) => {
  const u = Math.min(1279.999, Math.max(0, x / 156.25 + 640)), v = Math.min(1279.999, Math.max(0, z / 156.25 + 640)), i = Math.floor(u), j = Math.floor(v), a = j * 1281 + i, f = u - i, g = v - j;
  return ((grid[a] * (1 - f) + grid[a + 1] * f) * (1 - g) + (grid[a + 1281] * (1 - f) + grid[a + 1282] * f) * g) / 10;
};
/** Over a wide area, so that fields and meadows do not change from square to square. */
const slope = (x, z) => Math.hypot(height(x + 350, z) - height(x - 350, z), height(x, z + 350) - height(x, z - 350)) / 700;

const line = g => g.map(q => [(q.lon - R.lon) * m.lon, (R.lat - q.lat) * m.lat]);
// Pieces that meet share the very same point. Some pieces are under a metre long, so "close" is not enough.
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
/** Join the pieces of an outline into closed rings. Pieces are looked up by their end points, since some woods have thousands. */
function rings(parts) {
  const out = [], ends = new Map(), used = new Set(), key = q => `${q[0]},${q[1]}`;
  for (const p of parts) for (const q of [p[0], p.at(-1)]) { const k = key(q); if (!ends.has(k)) ends.set(k, []); ends.get(k).push(p); }
  for (const first of parts) {
    if (used.has(first) || first.length < 2) continue;
    used.add(first);
    const ring = [...first];
    while (!same(ring[0], ring.at(-1))) {
      const next = (ends.get(key(ring.at(-1))) ?? []).find(p => !used.has(p));
      if (!next) break;
      used.add(next);
      const p = same(next[0], ring.at(-1)) ? next : [...next].reverse();
      for (let i = 1; i < p.length; i++) ring.push(p[i]);
    }
    if (!same(ring[0], ring.at(-1))) open++; else if (ring.length > 3) out.push(ring);
  }
  return out;
}
const signed = p => { let n = 0; for (let i = 1; i < p.length; i++) n += p[i - 1][0] * p[i][1] - p[i][0] * p[i - 1][1]; return n / 2; };

let open = 0;
const shapes = [], seen = new Set(), dates = [];
for (const kind of ['open', 'farm', 'wood']) for (const f of readdirSync(dir).filter(n => new RegExp(`^${kind}\\d+\\.json$`).test(n))) {
  const j = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
  dates.push(j.osm3s.timestamp_osm_base.slice(0, 10));
  for (const e of j.elements) {
    if (seen.has(e.type + e.id)) continue;
    seen.add(e.type + e.id);
    const t = e.tags ?? {}, parts = e.type === 'way' ? [line(e.geometry)] : e.members.filter(k => k.type === 'way' && k.geometry).map(k => line(k.geometry));
    const wood = t.landuse === 'forest' || t.natural === 'wood', what = wood ? [WOOD, { needleleaved: NEEDLE, broadleaved: LEAF, mixed: MIXED }[t.leaf_type] ?? -1]
      : t.landuse === 'farmland' ? [FIELD, 0] : t.landuse === 'orchard' || t.landuse === 'vineyard' ? [SCRUB, ORCHARD] : t.landuse === 'meadow' || t.natural === 'grassland' || t.natural === 'fell' ? [MEADOW, 0]
      : t.natural === 'scrub' ? [SCRUB, 0] : t.natural === 'heath' ? [SCRUB, HEATH] : t.natural === 'wetland' ? [WET, 0] : t.natural === 'glacier' ? [ROCK, ICE] : t.natural ? [ROCK, 0] : null;
    if (!what) continue;
    // Outer and inner lines together: a point is inside when it crosses an odd number of them.
    const r = rings(parts);
    // A few forests in Lapland are mapped as whole squares of land. There the satellite sees more.
    if (id === 'lapland' && process.argv[5] && wood && !t.leaf_type && r.some(p => Math.abs(signed(p)) > 3e7)) continue;
    if (r.length) shapes.push({ id: e.id, what, r, size: Math.max(...r.map(p => Math.abs(signed(p)))) });
  }
}
// Small shapes lie on top of large ones, and wet ground never covers a wood.
shapes.sort((a, b) => (b.what[0] === WET) - (a.what[0] === WET) || b.size - a.size);

/** Fields larger than this get estimated plots, along the longest side of the real outline. */
const LARGE = 500000, PLOT = [240, 720];
const direction = p => { let l = 0, a = [1, 0]; for (let i = 1; i < p.length; i++) { const x = p[i][0] - p[i - 1][0], z = p[i][1] - p[i - 1][1], d = Math.hypot(x, z); if (d > l) { l = d; a = [x / d, z / d]; } } return a; };
const plot = (x, z, [c, s], seed) => { const u = x * c + z * s, v = z * c - x * s, row = Math.floor(v / PLOT[0]), at = Math.floor((u + hash(row, seed) * PLOT[1]) / PLOT[1]); return Math.floor(hash(row * 7919 + seed, at) * 32); };
/** Metres to the edge of the estimated plot. */
const plotEdge = (x, z, [c, s], seed) => { const u = x * c + z * s, v = z * c - x * s, row = Math.floor(v / PLOT[0]), a = v - row * PLOT[0], b = ((u + hash(row, seed) * PLOT[1]) % PLOT[1] + PLOT[1]) % PLOT[1]; return Math.min(a, PLOT[0] - a, b, PLOT[1] - b); };
const leaf = (x, z) => id === 'gotland' ? NEEDLE : id === 'lapland' ? height(x, z) + noise(x / 400, z / 400) * 80 > 400 ? LEAF : NEEDLE : id === 'lofoten' || id === 'odesa' ? LEAF : id === 'border' ? noise(x / 900, z / 900) > 0.62 ? NEEDLE : noise(x / 900 + 40, z / 900) > 0.6 ? MIXED : LEAF : id === 'baltic' ? noise(x / 700, z / 700) > 0.62 ? LEAF : noise(x / 700 + 40, z / 700) > 0.5 ? NEEDLE : MIXED : height(x, z) + noise(x / 400, z / 400) * 300 > 1080 ? NEEDLE : height(x, z) > 700 ? MIXED : LEAF;
/** `owner`: which shape a square belongs to, counted from 1. A higher number lies on top. */
const map = new Uint8Array(N * N), owner = new Uint32Array(N * N);
for (const [n, shape] of shapes.entries()) {
  const { id: num, what: [kind, shade], r, size } = shape;
  const seed = num % 1000003, whole = Math.floor(hash(seed, 5) * 32), turn = kind === FIELD && size > LARGE ? direction(r.reduce((a, b) => Math.abs(signed(a)) > Math.abs(signed(b)) ? a : b)) : null;
  Object.assign(shape, { seed, turn });
  // Where each row of squares crosses the outline
  const rows = new Map();
  for (const p of r) for (let i = 1; i < p.length; i++) {
    let [a, b] = [p[i - 1], p[i]];
    if (a[1] === b[1]) continue;
    if (a[1] > b[1]) [a, b] = [b, a];
    const from = Math.max(0, Math.ceil((a[1] + HALF) / CELL - 0.5)), to = Math.min(N - 1, Math.ceil((b[1] + HALF) / CELL - 0.5) - 1);
    for (let j = from; j <= to; j++) { const z = (j + 0.5) * CELL - HALF; let row = rows.get(j); if (!row) rows.set(j, row = []); row.push(a[0] + (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1])); }
  }
  for (const [j, row] of rows) {
    row.sort((a, b) => a - b);
    const z = (j + 0.5) * CELL - HALF;
    for (let k = 1; k < row.length; k += 2) {
      const from = Math.max(0, Math.ceil((row[k - 1] + HALF) / CELL - 0.5)), to = Math.min(N - 1, Math.ceil((row[k] + HALF) / CELL - 0.5) - 1);
      for (let i = from; i <= to; i++) {
        const x = (i + 0.5) * CELL - HALF;
        let s = shade;
        if (kind === FIELD) s = turn ? plot(x, z, turn, seed) : whole;
        // Leaf type is often missing. Then height decides in the Carpathians; Gotland's and Lapland's woods are mostly pine and spruce, Lofoten's mostly birch, Latvia's mixed.
        else if (kind === WOOD && shade < 0) s = leaf(x, z);
        map[j * N + i] = code(kind, s); owner[j * N + i] = n + 1;
      }
    }
  }
}

const near = new Uint8Array(4002 * 4002), houses = new Uint32Array(readFileSync(new URL(`../public/terrain/${id}-houses.bin`, import.meta.url)).buffer.slice(0));
for (let i = 0; i < houses.length; i += 2) near[Math.floor((houses[i] & 0x3ffff) / 50) + 1 + (Math.floor((houses[i + 1] & 0x3ffff) / 50) + 1) * 4002] = 1;
const builtUp = (i, j) => { let n = 0; const a = (i >> 1) + 1, b = (j >> 1) + 1; for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) n += near[a + u + (b + v) * 4002] ?? 0; return n > 2; };
// The levelled airfield and the invented power station keep open ground.
const clear = [[0, 0, 420, 2300], ...(R.keepOut ?? [])], count = {};
// Narrow gaps between two plots belong to the lower one, so that both meet at a real border.
const gaps = [];
for (let j = 3; j < N - 3; j++) for (let i = 3; i < N - 3; i++) {
  const k = j * N + i;
  if (owner[k] || builtUp(i, j)) continue;
  let best = 0;
  for (const step of [1, N, N + 1, N - 1]) {
    const a = owner[k - step] ? k - step : owner[k - 2 * step] ? k - 2 * step : 0, b = owner[k + step] ? k + step : owner[k + 2 * step] ? k + 2 * step : 0;
    if (!a || !b || owner[a] === owner[b] || (map[a] >> 5 !== FIELD && map[b] >> 5 !== FIELD)) continue;
    const low = owner[a] < owner[b] ? a : b;
    if (!best || owner[low] < owner[best]) best = low;
  }
  if (best) gaps.push(k, best);
}
const filled = gaps.map((k, n) => n % 2 ? [map[k], owner[k]] : null);
for (let n = 0; n < gaps.length; n += 2) [map[gaps[n]], owner[gaps[n]]] = filled[n + 1];
/** The satellite map, evened out: each square takes the most common kind among itself and its neighbours. */
const seenFromSpace = (() => {
  if (!process.argv[5]) return null;
  const kind = openCover(process.argv[5]), raw = new Uint8Array(N * N), even = new Uint8Array(N * N), n = new Uint8Array(256);
  for (let j = 0; j < N; j++) { const la = R.lat - ((j + 0.5) * CELL - HALF) / m.lat; for (let i = 0; i < N; i++) raw[j * N + i] = kind(la, R.lon + ((i + 0.5) * CELL - HALF) / m.lon); }
  for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
    const k = j * N + i; let best = raw[k];
    n.fill(0); n[best] = 1;
    for (const s of [0, 1, -1, N, -N, N + 1, N - 1, 1 - N, -N - 1]) if (++n[raw[k + s]] > n[best]) best = raw[k + s];
    even[k] = best;
  }
  return even;
})();
const fromSpace = (what, x, z) => what === 10 ? code(WOOD, leaf(x, z)) : what === 20 ? code(SCRUB) : what === 40 ? code(FIELD, plot(x, z, [0.8, 0.6], 77)) : what === 90 ? code(WET) : what === 100 ? code(SCRUB, HEATH) : what === 60 ? code(ROCK) : code(MEADOW);
let land = 0, known = 0;
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, y = height(x, z), k = j * N + i;
  if (y <= 0) { map[k] = 0; continue; }
  land++; known += owner[k] ? 1 : 0;
  if (clear.some(([a, b, w, d]) => Math.abs(x - a) < w && Math.abs(z - b) < d)) map[k] = code(MEADOW);
  else if (!owner[k]) {
    // Nothing recorded here: towns by their houses, the rest by height and slope.
    if (builtUp(i, j)) map[k] = code(REST, TOWN);
    else if (id !== 'carpathians' && id !== 'lapland' && id !== 'border' && y < 2.5) map[k] = code(REST, SHORE);
    else if (seenFromSpace) map[k] = fromSpace(seenFromSpace[k], x, z);
    else if (id === 'baltic') map[k] = noise(x / 1500, z / 1500 + 70) > 0.42 ? code(FIELD, plot(x, z, [0.8, 0.6], 77)) : code(MEADOW);
    else if (id === 'gotland' || id === 'lapland') map[k] = code(MEADOW);
    // The steppe around Odesa is farmed nearly everywhere.
    else if (id === 'odesa') map[k] = slope(x, z) < 0.05 ? code(FIELD, plot(x, z, [0.94, 0.34], 77)) : code(MEADOW);
    else if (id === 'carpathians' && y < 1300) map[k] = slope(x, z) < 0.08 + noise(x / 900, z / 900) * 0.03 && y < 700 ? code(FIELD, plot(x, z, [0.94, 0.34], 77)) : code(MEADOW);
  }
  const c = map[k] >> 5; count[c] = (count[c] ?? 0) + 1;
}

// Distance from the middle of each square to the border that shows there. Of two shapes the upper one's outline shows.
const STEP = 3, edge = new Float32Array(N * N).fill(99), around = [1, -1, N, -N, N + 1, N - 1, -N + 1, -N - 1];
const shows = (k, s) => {
  const mine = owner[k];
  for (const step of around) { const o = owner[k + step]; if (o !== mine && map[k + step] !== map[k] && Math.max(o, mine) === s) return true; }
  return false;
};
for (const [n, { r }] of shapes.entries()) for (const p of r) for (let q = 1; q < p.length; q++) {
  const [ax, az] = p[q - 1], [bx, bz] = p[q], dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, low = v => Math.max(1, Math.floor((v - 45 + HALF) / CELL)), high = v => Math.min(N - 2, Math.floor((v + 45 + HALF) / CELL));
  for (let j = low(Math.min(az, bz)); j <= high(Math.max(az, bz)); j++) for (let i = low(Math.min(ax, bx)); i <= high(Math.max(ax, bx)); i++) {
    const x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l)), d = Math.hypot(x - ax - dx * t, z - az - dz * t), k = j * N + i;
    if (d < 45 && d < edge[k] && shows(k, n + 1)) edge[k] = d;
  }
}
const out = new Uint8Array(N * N * 2).fill(15, N * N);
out.set(map);
for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) {
  const k = j * N + i;
  let d = edge[k];
  for (const step of around) if (map[k + step] !== map[k] && owner[k + step] === owner[k]) {
    const s = shapes[owner[k] - 1], x = (i + 0.5) * CELL - HALF, z = (j + 0.5) * CELL - HALF, both = map[k] >> 5 === FIELD && map[k + step] >> 5 === FIELD;
    d = Math.min(d, !both ? CELL / 2 : s ? s.turn ? plotEdge(x, z, s.turn, s.seed) : CELL / 2 : plotEdge(x, z, seenFromSpace ? [0.8, 0.6] : [0.94, 0.34], 77));
  }
  if (d > 45 && around.some(step => map[k + step] !== map[k])) d = CELL / 2;
  out[N * N + k] = Math.min(15, Math.round(d / STEP));
}

const packed = gzipSync(out, { level: 9 });
writeFileSync(new URL(`../public/terrain/${id}-cover.bin`, import.meta.url), packed);
const names = ['rest', 'wood', 'field', 'meadow', 'scrub', 'wetland', 'rock'];
console.log(id, dates.sort()[0], { MB: (packed.length / 1e6).toFixed(2), shapes: shapes.length, openLines: open, landMapped: `${(known / land * 100).toFixed(0)}%`, ...Object.fromEntries(Object.entries(count).map(([k, n]) => [names[k], `${(n / land * 100).toFixed(1)}%`])) });
if (process.argv[4] && process.argv[4] !== '-') { // A small picture for checking
  const K = 8, W = N / K, colours = [[190, 180, 160], [40, 90, 50], [200, 190, 90], [150, 180, 110], [130, 130, 70], [90, 140, 140], [130, 130, 140]], rgb = Buffer.alloc(W * W * 3);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const c = map[j * K * N + i * K], q = c >> 5 ? colours[c >> 5].map(v => v * (0.8 + (c & 31) / 80)) : height((i + 0.5) * K * CELL - HALF, (j + 0.5) * K * CELL - HALF) > 0 ? [[170, 165, 150], [220, 90, 80], [230, 220, 190]][c] : [40, 70, 110]; for (let k = 0; k < 3; k++) rgb[(j * W + i) * 3 + k] = Math.min(255, q[k]); }
  writeFileSync(process.argv[4], Buffer.concat([Buffer.from(`P6 ${W} ${W} 255\n`), rgb]));
}
