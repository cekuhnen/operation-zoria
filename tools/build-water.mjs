// Turns OpenStreetMap extracts (Overpass JSON) into the game's rivers and lakes.
// Usage: node tools/build-water.mjs <folder with rivers*.json and lakes*.json> <region>
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { ShapeUtils, Vector2 } from 'three';
import { metresPerDegree, metresPerDegreeExact } from './dem.mjs';

const REGIONS = {
  lofoten: { lat: 68.65, lon: 14.6, scale: metresPerDegreeExact, least: 30000 },
  gotland: { lat: 57.7233, lon: 18.475, scale: metresPerDegreeExact, least: 15000 },
  carpathians: { lat: 48.748, lon: 24.436, scale: metresPerDegree, least: 15000, keepOut: [[12000, 6000, 450, 450]] },
  odesa: { lat: 46.5541, lon: 30.4677, scale: metresPerDegreeExact, least: 15000, sink: true, keepOut: [[5000, 13000, 450, 450]] },
  baltic: { lat: 57.2898, lon: 24.6849, scale: metresPerDegreeExact, least: 20000, sink: true },
  border: { lat: 50.9185, lon: 34.0747, scale: metresPerDegreeExact, least: 15000 },
  lapland: { lat: 67.759, lon: 26.6527, scale: metresPerDegreeExact, least: 40000 },
};
const [dir, id] = process.argv.slice(2), R = REGIONS[id];
if (!dir || !R) throw new Error(`Usage: node tools/build-water.mjs <folder> <${Object.keys(REGIONS).join('|')}>`);
const m = R.scale(R.lat), EDGE = 99900, files = kind => readdirSync(dir).filter(f => new RegExp(`^${kind}\\d+\\.json$`).test(f)).map(f => JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')));
const line = g => g.map(q => [(q.lon - R.lon) * m.lon, (R.lat - q.lat) * m.lat]);
// The levelled airfield and the invented power station keep their own ground.
const dry = [[0, 0, 800, 2700], ...(R.keepOut ?? [])], blocked = (x, z) => Math.abs(x) >= EDGE || Math.abs(z) >= EDGE || dry.some(([a, b, w, d]) => Math.abs(x - a) < w && Math.abs(z - b) < d);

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
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1;
/** Join the pieces of an outline into closed rings. */
function rings(parts) {
  const out = [], left = parts.filter(p => p.length > 1);
  while (left.length) {
    let ring = left.pop();
    for (let k = 0; k < left.length && !same(ring[0], ring.at(-1)); k++) {
      const p = left[k], next = same(p[0], ring.at(-1)) ? p : same(p.at(-1), ring.at(-1)) ? [...p].reverse() : null;
      if (next) { ring = [...ring, ...next.slice(1)]; left.splice(k, 1); k = -1; }
    }
    if (ring.length > 3 && same(ring[0], ring.at(-1))) out.push(ring);
  }
  return out;
}
const signed = p => p.reduce((n, q, i) => { const r = p[(i + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
const inside = (x, z, p) => { let hit = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) hit = !hit; return hit; };
const ease = p => { const h = p.length >> 1, q = [...simplify(p.slice(0, h + 1), 4).slice(0, -1), ...simplify(p.slice(h), 4).slice(0, -1)]; return q; };

const lakes = [], seen = new Set();
let open = 0, area = 0;
for (const f of files('lakes')) for (const e of f.elements) {
  if (seen.has(e.type + e.id)) continue;
  seen.add(e.type + e.id);
  const t = e.tags ?? {};
  if (/^(wastewater|basin|pool|harbour|fishpond)$/.test(t.water ?? '') || t.intermittent === 'yes') continue;
  const of = role => rings(e.type === 'way' ? role === 'outer' ? [line(e.geometry)] : [] : e.members.filter(k => k.geometry && (role === 'inner') === (k.role === 'inner')).map(k => line(k.geometry)));
  const outer = of('outer'), inner = of('inner');
  if (!outer.length) open++;
  for (const o of outer) {
    const size = Math.abs(signed(o));
    if (size < R.least || o.every(q => blocked(...q))) continue;
    const ring = ease(o), holes = inner.filter(h => Math.abs(signed(h)) > 1500 && inside(...h[0], o)).map(ease).filter(h => h.length > 2);
    if (ring.length < 3) continue;
    const V = p => p.map(q => new Vector2(...q)), all = [...ring, ...holes.flat()], faces = ShapeUtils.triangulateShape(V(ring), holes.map(V));
    const p = all.map(q => q.map(Math.round)), tris = faces.filter(f => !f.every(i => blocked(...p[i])) && !f.some(i => dry.some(([a, b, w, d]) => Math.abs(p[i][0] - a) < w && Math.abs(p[i][1] - b) < d)));
    if (!tris.length) continue;
    area += size;
    lakes.push({ rings: [ring.length, ...holes.map(h => h.length)], p: p.flat(), t: tris.flat() });
  }
}

// Wide rivers and lakes at sea level: a height point well inside one belongs to the sea, whatever the coarse height data says.
let sunk = 0;
if (R.sink) {
  const file = new URL(`../public/terrain/${id}.bin`, import.meta.url), buf = readFileSync(file), h = new Int16Array(buf.buffer, buf.byteOffset, buf.length / 2), C = 156.25, S = 1281;
  const hits = new Uint8Array(S * S), spots = [[0, 0], [60, 0], [-60, 0], [0, 60], [0, -60]];
  for (const l of lakes) for (let k = 0; k < l.t.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map(n => [l.p[l.t[k + n] * 2], l.p[l.t[k + n] * 2 + 1]]), x = [a[0], b[0], c[0]], z = [a[1], b[1], c[1]];
    const side = (p, q, u, v) => (q[0] - p[0]) * (v - p[1]) - (q[1] - p[1]) * (u - p[0]);
    for (let j = Math.max(0, Math.floor((Math.min(...z) - 60) / C) + 640); j <= Math.min(S - 1, Math.ceil((Math.max(...z) + 60) / C) + 640); j++) for (let i = Math.max(0, Math.floor((Math.min(...x) - 60) / C) + 640); i <= Math.min(S - 1, Math.ceil((Math.max(...x) + 60) / C) + 640); i++) {
      if (h[j * S + i] >= 40) continue;
      spots.forEach(([dx, dz], n) => { const u = (i - 640) * C + dx, v = (j - 640) * C + dz, q = [side(a, b, u, v), side(b, c, u, v), side(c, a, u, v)]; if (q.every(d => d >= 0) || q.every(d => d <= 0)) hits[j * S + i] |= 1 << n; });
    }
  }
  hits.forEach((v, k) => { if (v === 31 && h[k] >= 0) { h[k] = -40; sunk++; } });
  writeFileSync(file, Buffer.from(h.buffer, h.byteOffset, h.byteLength));
}

// Rivers as lines. Neighbouring pieces are joined, so that the drawn bands have no gaps.
const lines = new Map();
for (const f of files('rivers')) for (const w of f.elements) {
  const t = w.tags ?? {};
  if (lines.has(w.id) || (t.tunnel && t.tunnel !== 'no') || t.intermittent === 'yes' || (t.waterway === 'canal' && !(parseFloat(t.width) >= 8))) continue;
  lines.set(w.id, { name: t.name ?? '', width: Math.min(200, Math.max(8, parseFloat(t.width) || 14)), p: line(w.geometry) });
}
const starts = new Map(), key = q => `${Math.round(q[0])},${Math.round(q[1])}`;
for (const r of lines.values()) { const k = key(r.p[0]); if (!starts.has(k)) starts.set(k, []); starts.get(k).push(r); }
const used = new Set(), rivers = [], ends = new Set([...lines.values()].map(r => `${key(r.p.at(-1))} ${r.name}`));
const follow = first => {
  let p = first.p; used.add(first);
  for (let r = first; ;) {
    r = (starts.get(key(p.at(-1))) ?? []).find(q => !used.has(q) && q.name === first.name && q.width === first.width);
    if (!r) break;
    used.add(r); p = [...p, ...r.p.slice(1)];
  }
  let run = [];
  const end = () => { if (run.length > 1) rivers.push([first.width, ...simplify(run, 5).flat().map(Math.round)]); run = []; };
  for (const q of p) if (blocked(...q)) end(); else run.push(q);
  end();
};
for (const r of lines.values()) if (!used.has(r) && !ends.has(`${key(r.p[0])} ${r.name}`)) follow(r);
for (const r of lines.values()) if (!used.has(r)) follow(r);

const date = files('rivers')[0].osm3s.timestamp_osm_base.slice(0, 10), text = JSON.stringify({ credit: '© OpenStreetMap contributors, ODbL 1.0', date, rivers, lakes });
writeFileSync(new URL(`../public/terrain/${id}-water.json`, import.meta.url), text);
console.log(id, { MB: (text.length / 1e6).toFixed(2), rivers: rivers.length, points: rivers.reduce((n, r) => n + (r.length - 1) / 2, 0), km: Math.round(rivers.reduce((n, r) => { for (let i = 3; i < r.length; i += 2) n += Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]); return n; }, 0) / 1000), lakes: lakes.length, triangles: lakes.reduce((n, l) => n + l.t.length / 3, 0), km2: Math.round(area / 1e6), sunk, open });
