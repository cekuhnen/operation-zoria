// Turns OpenStreetMap extracts (Overpass JSON) into the game's map file, and corrects
// the shoreline in the height grid where real roads and buildings stand.
// Usage: node tools/build-map.mjs <folder with the extracts> <region>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { metresPerDegree, metresPerDegreeExact } from './dem.mjs';

const REGIONS = {
  lofoten: { lat: 68.65, lon: 14.6, scale: metresPerDegreeExact, sea: true, roads: ['roads.json'], houses: /^centres\d\.json$/, town: ['svolvaer.json', 'relations.json'], keepOut: [[0, 0, 800, 2700]],
    detail: { name: 'Svolvær', x: -1301, z: 46402, reach: 6500, range: 20000 } },
  gotland: { lat: 57.7233, lon: 18.475, scale: metresPerDegreeExact, sea: true, roads: ['roads.json', 'roads2.json'], houses: /^houses\d\.csv$/, town: ['visby.json', 'visbyrel.json'], avoid: ['avoid.json', 'avoid2.json'], keepOut: [[0, 0, 800, 2700]],
    detail: { name: 'Visby', x: -10900, z: 10100, reach: 5400, range: 20000 } },
  carpathians: { lat: 48.748, lon: 24.436, scale: metresPerDegree, sea: false, english: true, tall: true, roads: ['roads00.json', 'roads01.json', 'roads10.json', 'roads11.json'], rail: 'rail.json', houses: /^houses\d\d\.csv$/, town: ['city.json', 'cityrel.json'], avoid: ['avoid.json'],
    // The invented airfield and power station keep their own ground.
    keepOut: [[0, 0, 800, 2700], [12000, 6000, 450, 450]], detail: { name: 'Ivano-Frankivsk', x: 20110, z: -19350, reach: 5400, range: 20000 } },
  odesa: { lat: 46.5541, lon: 30.4677, scale: metresPerDegreeExact, sea: true, english: true, tall: true, roads: ['roads00.json', 'roads01.json', 'roads10.json', 'roads11.json'], rail: 'rail.json', houses: /^houses\d\d\.csv$/, town: ['city.json', 'cityrel.json'], avoid: ['avoid.json'],
    keepOut: [[0, 0, 800, 2700], [5000, 13000, 450, 450]], detail: { name: 'Odesa', x: 20314, z: 7959, reach: 5400, range: 20000 } },
  baltic: { lat: 57.2898, lon: 24.6849, scale: metresPerDegreeExact, sea: true, tall: true, roads: ['roads00.json', 'roads01.json', 'roads10.json', 'roads11.json'], rail: 'rail.json', houses: /^houses\d\d\.csv$/, town: ['city.json', 'cityrel.json'], avoid: ['avoid.json'],
    keepOut: [[0, 0, 800, 2700]], detail: { name: 'Riga', x: -34967, z: 37886, reach: 5400, range: 20000 } },
  border: { lat: 50.9185, lon: 34.0747, scale: metresPerDegreeExact, sea: false, english: true, tall: true, roads: ['roads00.json', 'roads01.json', 'roads10.json', 'roads11.json'], rail: 'rail.json', houses: /^houses\d\d\.csv$/, town: ['city.json', 'cityrel.json'], avoid: ['avoid.json'], frontier: 'border.json',
    keepOut: [[0, 0, 800, 2700]], detail: { name: 'Sumy', x: 50820, z: 1201, reach: 5400, range: 20000 } },
  lapland: { lat: 67.759, lon: 26.6527, scale: metresPerDegreeExact, sea: false, roads: ['roads00.json', 'roads01.json', 'roads10.json', 'roads11.json'], rail: 'rail.json', houses: /^houses\d\d\.csv$/, town: ['city.json', 'cityrel.json'], avoid: ['avoid.json'],
    keepOut: [[0, 0, 800, 2700]], detail: { name: 'Sodankylä', x: -2649, z: 38256, reach: 5400, range: 20000 } },
};
/** Landmarks modelled by hand in the game, by their Wikidata number or name. */
const SIGHTS = { Q195513: 8, Q2299324: 9, 'Svētā Pētera baznīca': 10, 'Rīgas Doms': 11, 'Latvijas Zinātņu akadēmija': 12, 'Latvijas Nacionālā bibliotēka': 13 };
/** Broadcasting towers are left out like other sensitive sites. */
const UNSHOWN = new Set(['Q13668706', 'Q830319', 'Q15219228']);
const [dir, id] = process.argv.slice(2), R = REGIONS[id];
if (!dir || !R) throw new Error('Usage: node tools/build-map.mjs <folder> <'+Object.keys(REGIONS).join('|')+'>');
const m = R.scale(R.lat), read = f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'));
const X = lon => (lon - R.lon) * m.lon, Z = lat => (R.lat - lat) * m.lat, EDGE = 99900;

// Real military, energy and airport sites are left out: nothing inside them is drawn.
const zones = new Map();
if (R.avoid) for (const e of R.avoid.flatMap(f => read(f).elements)) {
  const parts = (e.type === 'way' ? [e.geometry] : (e.members ?? []).filter(k => k.role !== 'inner' && k.geometry).map(k => k.geometry)).filter(Boolean).map(g => g.map(q => [X(q.lon), Z(q.lat)]));
  const rings = [];
  while (parts.length) {
    let ring = parts.pop();
    for (let k = 0; k < parts.length; k++) {
      const end = ring[ring.length - 1], p = parts[k], hit = Math.hypot(p[0][0] - end[0], p[0][1] - end[1]) < 1 ? p : Math.hypot(p.at(-1)[0] - end[0], p.at(-1)[1] - end[1]) < 1 ? [...p].reverse() : null;
      if (hit) { ring = [...ring, ...hit.slice(1)]; parts.splice(k, 1); k = -1; }
    }
    if (ring.length > 3) rings.push(ring);
  }
  for (const ring of rings) {
    const xs = ring.map(q => q[0]), zs = ring.map(q => q[1]);
    for (let a = Math.floor(Math.min(...xs) / 1000); a <= Math.floor(Math.max(...xs) / 1000); a++) for (let b = Math.floor(Math.min(...zs) / 1000); b <= Math.floor(Math.max(...zs) / 1000); b++) { const k = `${a},${b}`; if (!zones.has(k)) zones.set(k, []); zones.get(k).push(ring); }
  }
}
let kept = 0;
const inZone = (x, z) => (zones.get(`${Math.floor(x / 1000)},${Math.floor(z / 1000)}`) ?? []).some(p => {
  let hit = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit;
  return hit;
});
const ok = (x, z) => Math.abs(x) < EDGE && Math.abs(z) < EDGE && !R.keepOut.some(([a, b, w, d]) => Math.abs(x - a) < w && Math.abs(z - b) < d) && !(inZone(x, z) && ++kept);

/** Drop points that lie within `tol` metres of a straight line. */
function simplify(p, tol) {
  if (p.length < 3) return p;
  const [ax, az] = p[0], [bx, bz] = p[p.length - 1], l = Math.hypot(bx - ax, bz - az);
  let far = 0, at = 0;
  for (let i = 1; i < p.length - 1; i++) {
    const d = l > 0.01 ? Math.abs((p[i][0] - ax) * (bz - az) - (p[i][1] - az) * (bx - ax)) / l : Math.hypot(p[i][0] - ax, p[i][1] - az);
    if (d > far) { far = d; at = i; }
  }
  return far <= tol ? [p[0], p[p.length - 1]] : [...simplify(p.slice(0, at + 1), tol).slice(0, -1), ...simplify(p.slice(at), tol)];
}
const line = way => way.geometry.map(g => [X(g.lon), Z(g.lat)]);
/** Names without an English form are written in Latin letters. */
const LATIN = Object.fromEntries('а a б b в v г g ґ g д d е e ё yo є ye ж zh з z и i і i ї yi й y к k л l м m н n о o п p р r с s т t у u ф f х kh ц ts ч ch ш sh щ shch ы y э e ю yu я ya'.split(' ').reduce((l, q, i, a) => i % 2 ? l : [...l, [q, a[i + 1]]], []));
const latin = name => name.replace(/[Ѐ-ӿ]/g, q => { const low = q.toLowerCase(), t = LATIN[low] ?? ''; return q === low ? t : t.charAt(0).toUpperCase() + t.slice(1); });
const flat = (p, k = 1) => p.flatMap(([x, z]) => [Math.round(x * k), Math.round(z * k)]);

// Roads. Tunnels are left out; bridges that continue each other are joined.
const RANK = { motorway: 0, trunk: 0, primary: 0, secondary: 1, tertiary: 1, unclassified: 2 }, rankOf = t => t.railway ? 3 : RANK[t.highway];
const isBridge = t => !!t.bridge && t.bridge !== 'no';
const roads = [], bridges = [];
const roadIds = new Set();
for (const f of [...R.roads, ...(R.rail ? [R.rail] : [])]) for (const w of read(f).elements) {
  const t = w.tags;
  if (roadIds.has(w.id)) continue;
  roadIds.add(w.id);
  if ((t.tunnel && t.tunnel !== 'no') || t.area === 'yes') continue;
  if (isBridge(t)) { if (!line(w).some(q => inZone(...q))) bridges.push({ rank: rankOf(t), name: t['bridge:name'] ?? t.name ?? '', p: line(w) }); continue; }
  let run = [];
  const end = () => { if (run.length > 1) roads.push({ rank: rankOf(t), p: simplify(run, 3) }); run = []; };
  for (const q of line(w)) if (ok(...q)) run.push(q); else end();
  end();
}
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.5;
for (let i = 0; i < bridges.length; i++) for (let j = i + 1; j < bridges.length; j++) {
  if ((bridges[i].rank === 3) !== (bridges[j].rank === 3)) continue;
  const a = bridges[i].p, b = bridges[j].p, A = a[a.length - 1], B = b[b.length - 1];
  const joined = same(A, b[0]) ? [...a, ...b.slice(1)] : same(A, B) ? [...a, ...[...b].reverse().slice(1)] : same(a[0], B) ? [...b, ...a.slice(1)] : same(a[0], b[0]) ? [...[...b].reverse(), ...a.slice(1)] : null;
  if (joined) { bridges[i].p = joined; bridges[i].rank = Math.min(bridges[i].rank, bridges[j].rank); bridges.splice(j, 1); j = i; }
}
const length = p => p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0);

// Buildings everywhere: position, direction of the nearest road, and a rough kind.
const BIG = new Set(['industrial', 'warehouse', 'retail', 'commercial', 'school', 'hospital', 'apartments', 'hotel', 'public', 'civic', 'office', 'hangar', 'supermarket', 'sports_hall', 'kindergarten', 'dormitory', 'university', 'college']);
const SMALL = new Set(['garage', 'garages', 'shed', 'boathouse', 'hut', 'carport', 'roof', 'greenhouse', 'outbuilding', 'toilets', 'service', 'kiosk', 'storage_tank', 'silo']);
const kindOf = t => ['church', 'chapel', 'cathedral'].includes(t.building) ? 3 : BIG.has(t.building) ? 1 : SMALL.has(t.building) ? 2 : ['barn', 'farm_auxiliary', 'cowshed', 'stable', 'sty'].includes(t.building) ? 4 : 0;
const grid = new Map(), GRID = 200, cellOf = (x, z) => `${Math.floor(x / GRID)},${Math.floor(z / GRID)}`;
const addSegments = p => { for (let i = 1; i < p.length; i++) { const [a, b] = [p[i - 1], p[i]], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 100) || 1; for (let k = 0; k <= n; k++) { const c = cellOf(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n); if (!grid.has(c)) grid.set(c, new Set()); grid.get(c).add([a, b]); } } };
for (const r of roads) if (r.rank < 3) addSegments(r.p);
const town = [...read(R.town[0]).elements.filter(e => e.type === 'way'), ...read(R.town[1]).elements];
const HIDDEN = new Set(['no', 'ruins', 'military', 'bunker', 'transformer_tower', 'collapsed', 'destroyed', 'construction']);
const streets = town.filter(w => w.type === 'way' && w.tags.highway && /^(residential|living_street|service|pedestrian)$/.test(w.tags.highway) && !(w.tags.tunnel > '') && !/parking_aisle|driveway/.test(w.tags.service ?? '')).map(w => simplify(line(w), 1.5));
for (const s of streets) addSegments(s);
function direction(x, z) {
  let best = 150, angle = Math.floor(Math.abs(Math.sin(x * 12.9 + z * 78.2)) * 180);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const [a, b] of grid.get(cellOf(x + i * GRID, z + j * GRID)) ?? []) {
    const dx = b[0] - a[0], dz = b[1] - a[1], u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
    const d = Math.hypot(x - a[0] - dx * u, z - a[1] - dz * u);
    if (d < best) { best = d; angle = (Math.round(Math.atan2(dx, dz) * 180 / Math.PI) + 180) % 180; }
  }
  return angle;
}
const detailed = new Set(town.filter(e => e.tags?.building).map(e => `${e.type}${e.id}`));
const seen = new Set(), houses = [];
const house = (id, lat, lon, building) => {
  if (seen.has(id) || HIDDEN.has(building)) return;
  seen.add(id);
  const x = X(lon), z = Z(lat);
  if (ok(x, z)) houses.push([Math.round(x), Math.round(z), direction(x, z), kindOf({ building }) + (detailed.has(`way${id}`) ? 8 : 0)]);
};
for (const f of readdirSync(dir).filter(f => R.houses.test(f)).sort()) {
  if (f.endsWith('.csv')) for (const row of readFileSync(`${dir}/${f}`, 'utf8').split('\n')) { const [i, la, lo, b] = row.split(','); if (b) house(+i, +la, +lo, b); }
  else for (const e of read(f).elements) if (e.center) house(e.id, e.center.lat, e.center.lon, e.tags.building);
}

// The detailed town: real outlines, in decimetres.
const metres = s => { const n = parseFloat(String(s ?? '').replace(',', '.')); return n > 0 && n < 150 ? n : 0; };
const NAMED = { red: 0xa83a32, white: 0xe4e0d4, yellow: 0xc9973b, brown: 0x6d4c37, grey: 0x8a8d8f, gray: 0x8a8d8f, black: 0x33343a, green: 0x5d7a5a, blue: 0x4d6c8c };
const area = p => Math.abs(p.reduce((n, q, i) => { const r = p[(i + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
const buildings = [];
let measured = 0;
for (const e of town) {
  const t = e.tags ?? {};
  if (!t.building || HIDDEN.has(t.building) || UNSHOWN.has(t.wikidata)) continue;
  const rings = e.type === 'way' ? [line(e)] : e.members.filter(k => k.role === 'outer' && k.geometry).map(line);
  for (const ring of rings) {
    if (ring.length < 4 || !same(ring[0], ring[ring.length - 1])) continue;
    const p = simplify([...ring.slice(0, Math.floor(ring.length / 2) + 1)], 0.4).slice(0, -1).concat(simplify(ring.slice(Math.floor(ring.length / 2)), 0.4).slice(0, -1)), size = area(p), kind = t.name === 'Ратуша' ? 5 : t.wikidata === 'Q3087789' ? 6 : t.name === 'Sankta Maria domkyrka' ? 7 : SIGHTS[t.wikidata] ?? SIGHTS[t.name] ?? kindOf(t);
    if (p.length < 3 || size < (R.tall ? 20 : 12) || t.power || p.some(q => inZone(...q)) || inZone(p.reduce((n, q) => n + q[0], 0) / p.length, p.reduce((n, q) => n + q[1], 0) / p.length)) continue;
    const known = metres(t.height) || (metres(t['building:levels']) * 3 + (metres(t['building:levels']) ? 1.5 : 0));
    if (known) measured++;
    const guess = t.building === 'apartments' && R.tall ? (size > 400 ? 15 : 9) : kind === 3 ? 9 : kind === 2 ? 3 : kind === 1 ? (size > 1500 ? 9 : 8) : size > 700 ? 9 : size > 250 ? 7 : 5.5;
    const hex = /^#[0-9a-f]{6}$/i.test(t['building:colour'] ?? '') ? parseInt(t['building:colour'].slice(1), 16) : NAMED[t['building:colour']] ?? -1;
    buildings.push([kind, Math.round((known || guess) * 10), hex, ...flat(p, 10)]);
  }
}
const piers = town.filter(w => w.type === 'way' && w.tags.man_made && w.tags.man_made !== 'breakwater').map(w => ({ closed: same(line(w)[0], line(w).at(-1)), p: simplify(line(w), 0.5) })).filter(w => w.p.length > 1);

// An old town wall, where there is one, on its real line.
const walls = town.filter(w => w.type === 'way' && w.tags.barrier === 'city_wall' && !w.tags.building).map(w => simplify(line(w), 0.8)).filter(p => length(p) > 8);

const PLACE = { city: 0, town: 0, village: 1, hamlet: 2 };
const places = read('places.json').elements.filter(e => e.tags.name && e.tags.place in PLACE && ok(X(e.lon), Z(e.lat)))
  .map(e => [R.english ? latin(e.tags['name:en'] ?? e.tags.name) : e.tags.name, PLACE[e.tags.place], Math.round(X(e.lon)), Math.round(Z(e.lat))]).sort((a, b) => a[1] - b[1]);

// Shore: a grid point with a real road or building beside it is land, whatever the coarse height data says.
let raised = 0;
if (R.sea) {
const file = new URL(`../public/terrain/${id}.bin`, import.meta.url), buf = readFileSync(file), h = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2);
const CELL = 156.25, SIDE = 1281;
const touch = (x, z) => {
  const i = Math.round(x / CELL) + 640, j = Math.round(z / CELL) + 640;
  if (i < 0 || j < 0 || i >= SIDE || j >= SIDE || Math.hypot((i - 640) * CELL - x, (j - 640) * CELL - z) > 70 || h[j * SIDE + i] >= 25) return;
  h[j * SIDE + i] = 25; raised++;
};
for (const [x, z] of houses) touch(x, z);
for (const { p } of roads) for (let i = 1; i < p.length; i++) { const n = Math.ceil(Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) / 40) || 1; for (let k = 0; k <= n; k++) touch(p[i - 1][0] + (p[i][0] - p[i - 1][0]) * k / n, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k / n); }
writeFileSync(file, Buffer.from(h.buffer, h.byteOffset, h.byteLength));
}

// Eight bytes a house: x, z to the metre, kind, and direction.
const packed = new Uint32Array(houses.length * 2);
houses.forEach(([x, z, angle, kind], i) => { packed[i * 2] = (x + 100000) | kind << 18; packed[i * 2 + 1] = (z + 100000) | angle << 18; });
writeFileSync(new URL(`../public/terrain/${id}-houses.bin`, import.meta.url), Buffer.from(packed.buffer));

const out = { credit: '© OpenStreetMap contributors, ODbL 1.0', date: read(R.roads[0]).osm3s.timestamp_osm_base.slice(0, 10),
  roads: roads.map(r => [r.rank, ...flat(r.p)]), bridges: bridges.filter(b => b.p.every(q => ok(...q))).map(b => [b.rank, ...flat(simplify(b.p, 2))]),
  town: R.detail, buildings, streets: streets.map(p => flat(p)), piers: piers.map(w => [w.closed ? 1 : 0, ...flat(w.p, 10)]), places, ...(walls.length ? { walls: walls.map(p => flat(p, 10)) } : {}), ...(R.frontier ? { frontier: read(R.frontier).elements.map(e => flat(simplify(line(e), 25))) } : {}) };
const text = JSON.stringify(out);
writeFileSync(new URL(`../public/terrain/${id}-map.json`, import.meta.url), text);
console.log({ rail: Math.round(roads.filter(r => r.rank === 3).reduce((n, r) => n + length(r.p), 0) / 1000), leftOut: kept, MB: (text.length / 1e6).toFixed(2), roads: roads.length, points: roads.reduce((n, r) => n + r.p.length, 0), km: Math.round(roads.reduce((n, r) => n + length(r.p), 0) / 1000), bridges: out.bridges.length,
  houses: houses.length, churches: houses.filter(q => (q[3] & 7) === 3).length, buildings: buildings.length, measured, streets: streets.length, piers: piers.length, places: places.length, walls: Math.round(walls.reduce((n, p) => n + length(p), 0)), raised });
console.log('longest bridges', bridges.map(b => [b.name, Math.round(length(b.p))]).sort((a, b) => b[1] - a[1]).slice(0, 8).join(' | '));
