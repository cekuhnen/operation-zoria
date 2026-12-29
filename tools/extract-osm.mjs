// Cuts one region out of country files from download.geofabrik.de (.osm.pbf) and writes the extracts
// that build-map, build-water and build-cover read, in the same form as Overpass answers.
// Usage: node tools/extract-osm.mjs <new folder> <lat> <lon> <town lat> <town lon> <date> <file.osm.pbf> [more files]
import { closeSync, mkdirSync, openSync, readSync, statSync, writeFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const [dir, ...rest] = process.argv.slice(2), [lat, lon, townLat, townLon] = rest.slice(0, 4).map(Number), date = rest[4], files = rest.slice(5);
if (!files.length) throw new Error('Usage: node tools/extract-osm.mjs <folder> <lat> <lon> <town lat> <town lon> <date> <file.osm.pbf> ...');
const A = 99.9 / 111.2, B = 99.9 / (111.32 * Math.cos(lat * Math.PI / 180)), BOX = [lat - A, lon - B, lat + A, lon + B];
const a = 5 / 111.2, b = 5 / (111.32 * Math.cos(townLat * Math.PI / 180)), TOWN = [townLat - a, townLon - b, townLat + a, townLon + b];
const within = (box, la, lo) => la >= box[0] && la <= box[2] && lo >= box[1] && lo <= box[3];

/** Reads the simple binary format these files use: numbered fields holding numbers or bytes. */
class Reader {
  constructor(b, p = 0, end = b.length) { this.b = b; this.p = p; this.end = end; }
  int() { let r = 0, k = 1, c; do { c = this.b[this.p++]; r += (c & 127) * k; k *= 128; } while (c > 127); return r; }
  signed() { const v = this.int(); return v % 2 ? -(v + 1) / 2 : v / 2; }
  /** Calls `f` with the field number and either a number or a reader over its bytes. */
  fields(f) { while (this.p < this.end) { const t = this.int(), wire = t & 7, n = t >>> 3; if (wire === 0) f(n, this.int()); else if (wire === 2) { const l = this.int(), s = this.p; this.p += l; f(n, new Reader(this.b, s, s + l)); } else if (wire === 5) this.p += 4; else if (wire === 1) this.p += 8; else throw new Error('damaged file'); } }
  ints() { const out = []; while (this.p < this.end) out.push(this.int()); return out; }
  deltas() { const out = []; let v = 0; while (this.p < this.end) out.push(v += this.signed()); return out; }
  text() { return Buffer.from(this.b.buffer, this.b.byteOffset + this.p, this.end - this.p).toString('utf8'); }
}
/** Every data block of a file. */
function* blocks(file) {
  const fd = openSync(file, 'r'), size = statSync(file).size;
  const read = (at, n) => { const b = Buffer.allocUnsafe(n); for (let k = 0; k < n;) { const got = readSync(fd, b, k, n - k, at + k); if (!got) throw new Error(`${file} ends too early`); k += got; } return b; };
  for (let at = 0; at < size;) {
    const n = read(at, 4).readUInt32BE(), head = read(at + 4, n); let type = '', length = 0;
    new Reader(head).fields((f, v) => { if (f === 1) type = v.text(); else if (f === 3) length = v; });
    at += 4 + n;
    if (type === 'OSMData') { let raw = null; new Reader(read(at, length)).fields((f, v) => { if (f === 1) raw = v.b.subarray(v.p, v.end); else if (f === 3) raw = inflateSync(v.b.subarray(v.p, v.end)); }); yield raw; }
    at += length;
  }
  closeSync(fd);
}
/** Calls node(id, lat, lon, tags), way(id, refs, tags) and relation(id, members, tags). `tags` is a function, to save work. */
function scan(file, on) {
  for (const raw of blocks(file)) {
    let table = null, step = 100, dLat = 0, dLon = 0; const groups = [];
    new Reader(raw).fields((f, v) => { if (f === 1) table = v; else if (f === 2) groups.push(v); else if (f === 17) step = v; else if (f === 19) dLat = v; else if (f === 20) dLon = v; });
    let words = null;
    const word = i => { if (!words) { words = []; table.fields((f, v) => { if (f === 1) words.push(v); }); } const w = words[i]; return typeof w === 'string' ? w : words[i] = w.text(); };
    const pairs = (keys, values) => () => Object.fromEntries((keys ?? []).map((k, i) => [word(k), word(values[i])]));
    for (const g of groups) g.fields((f, v) => {
      if (f === 2 && on.node) {
        let ids, las, los, kv = [];
        v.fields((n, q) => { if (n === 1) ids = q.deltas(); else if (n === 8) las = q.deltas(); else if (n === 9) los = q.deltas(); else if (n === 10) kv = q.ints(); });
        for (let i = 0, k = 0; i < ids.length; i++) {
          const from = k; while (kv[k]) k += 2; const to = k++;
          on.node(ids[i], (dLat + step * las[i]) * 1e-9, (dLon + step * los[i]) * 1e-9, to > from ? () => { const t = {}; for (let j = from; j < to; j += 2) t[word(kv[j])] = word(kv[j + 1]); return t; } : null);
        }
      } else if ((f === 3 && on.way) || (f === 4 && on.relation)) {
        let id = 0, keys, values, refs, roles, types;
        v.fields((n, q) => { if (n === 1) id = q; else if (n === 2) keys = q.ints(); else if (n === 3) values = q.ints(); else if (n === 8) f === 3 ? refs = q.deltas() : roles = q.ints(); else if (n === 9 && f === 4) refs = q.deltas(); else if (n === 10 && f === 4) types = q.ints(); });
        if (f === 3) on.way(id, refs ?? [], pairs(keys, values)); else on.relation(id, (refs ?? []).map((ref, i) => ({ ref, type: ['node', 'way', 'relation'][types[i]], role: roles[i] })), pairs(keys, values), word);
      }
    });
  }
}

// Which extract each thing belongs to
const is = (v, list) => v !== undefined && list.split('|').includes(v);
const wood = t => t.landuse === 'forest' || t.natural === 'wood', farm = t => is(t.landuse, 'farmland|orchard|vineyard');
const open = t => t.landuse === 'meadow' || is(t.natural, 'grassland|scrub|heath|fell|wetland|bare_rock|scree|beach|sand');
const road = t => is(t.highway, 'motorway|trunk|primary|secondary|tertiary|unclassified');
const avoid = t => t.landuse === 'military' || t.military !== undefined || is(t.power, 'plant|substation') || t.aeroway === 'aerodrome' || is(t.landuse, 'harbour|port') || t.industrial === 'port';
const lake = t => t.natural === 'water' || t.waterway === 'riverbank', street = t => is(t.highway, 'residential|living_street|pedestrian|service') && !t.service;
/** The outlines of countries, by relation. A line that belongs to two of them is a border. */
const countries = new Map();
const ways = new Map(), kept = new Map(), relations = new Map(), places = [], members = new Set();
let ids = new Float64Array(1 << 22), las = new Float32Array(0), n = 0;
// Nodes come sorted by number, which allows a quick search later.
const NODES = files.map(() => null);
const find = (list, id) => { let lo = 0, hi = list.n - 1; while (lo <= hi) { const m = (lo + hi) >> 1, v = list.ids[m]; if (v === id) return m; if (v < id) lo = m + 1; else hi = m - 1; } return -1; };
const PAD = 0.02, WIDE = [BOX[0] - PAD, BOX[1] - PAD, BOX[2] + PAD, BOX[3] + PAD], extra = new Map();
const at = id => { for (const l of NODES) if (l) { const k = find(l, id); if (k >= 0) return [l.at[k * 2], l.at[k * 2 + 1]]; } return extra.get(id); };
for (const [i, file] of files.entries()) {
  ids = new Float64Array(1 << 22); let pos = new Float64Array(1 << 23); n = 0;
  scan(file, {
    node(id, la, lo, tags) {
      if (!within(WIDE, la, lo)) return;
      if (n === ids.length) { const a = new Float64Array(n * 2), b = new Float64Array(n * 4); a.set(ids); b.set(pos); ids = a; pos = b; }
      ids[n] = id; pos[n * 2] = la; pos[n * 2 + 1] = lo; n++;
      if (tags && within(BOX, la, lo)) { const t = tags(); if (is(t.place, 'city|town|village|hamlet')) places.push({ type: 'node', id, lat: la, lon: lo, tags: t }); }
    },
    way(id, refs, tags) {
      if (!NODES[i]) NODES[i] = { ids, at: pos, n };
      if (kept.has(id) || !refs.some(r => find(NODES[i], r) >= 0)) return;
      const t = tags();
      ways.set(id, refs);
      if (t.building || road(t) || street(t) || t.railway || t.waterway || lake(t) || wood(t) || farm(t) || open(t) || avoid(t) || t.man_made || t.barrier === 'city_wall') kept.set(id, t);
    },
    relation(id, list, tags, word) {
      if (relations.has(id) || !list.some(m => m.type === 'way' && ways.has(m.ref))) return;
      const t = tags();
      if (t.boundary === 'administrative' && t.admin_level === '2') { const set = countries.get(id) ?? new Set(); for (const m of list) if (m.type === 'way') set.add(m.ref); countries.set(id, set); return; }
      const area = t.type === 'multipolygon';
      if (!(lake(t) || t.building || avoid(t) || (area && (wood(t) || farm(t) || open(t))))) return;
      const m = list.filter(m => m.type === 'way').map(m => ({ type: 'way', ref: m.ref, role: word(m.role) }));
      relations.set(id, { t, m }); for (const q of m) if (!ways.has(q.ref)) members.add(q.ref);
    },
  });
  console.log(file, 'nodes', n, 'ways', ways.size, 'relations', relations.size);
}
// Large woods and lakes reach over the edge: fetch what is missing, so that every outline closes.
if (members.size) for (const file of files) scan(file, { way(id, refs) { if (members.has(id)) ways.set(id, refs); } });
const wanted = new Set(), need = refs => { for (const r of refs ?? []) if (!at(r)) wanted.add(r); };
for (const id of kept.keys()) need(ways.get(id));
for (const { m } of relations.values()) for (const q of m) need(ways.get(q.ref));
if (wanted.size) for (const file of files) scan(file, { node(id, la, lo) { if (wanted.has(id)) extra.set(id, [la, lo]); } });
console.log('outside the edge:', members.size, 'ways,', wanted.size, 'nodes,', extra.size, 'found');

mkdirSync(dir, { recursive: true });
const shape = id => (ways.get(id) ?? []).map(at).filter(Boolean).map(([la, lo]) => ({ lat: +la.toFixed(7), lon: +lo.toFixed(7) }));
const save = (name, elements) => { writeFileSync(`${dir}/${name}.json`, `{"osm3s":{"timestamp_osm_base":"${date}T00:00:00Z"},"elements":[${elements.map(e => JSON.stringify(e)).join(',\n')}]}`); return elements.length; };
const touches = (box, g) => g.some(q => within(box, q.lat, q.lon)), out = {};
const lists = Object.fromEntries('border rail avoid city cityrel roads rivers lakes wood farm open'.split(' ').map(k => [k, []])), houses = [];
const metres = g => { let l = 0; for (let i = 1; i < g.length; i++) l += Math.hypot((g[i].lat - g[i - 1].lat) * 111200, (g[i].lon - g[i - 1].lon) * 111320 * Math.cos(lat * Math.PI / 180)); return l; };
for (const [id, t] of kept) {
  const geometry = shape(id), e = { type: 'way', id, tags: t, geometry };
  if (geometry.length < 2 || !touches(BOX, geometry)) continue;
  if (is(t.railway, 'rail|narrow_gauge') && !t.service) lists.rail.push(e);
  if (avoid(t)) lists.avoid.push(e);
  if (road(t)) lists.roads.push(e);
  if (is(t.waterway, 'river|canal')) lists.rivers.push(e);
  if (lake(t) && metres(geometry) > 500) lists.lakes.push(e);
  if (wood(t)) lists.wood.push(e); else if (farm(t)) lists.farm.push(e); else if (open(t)) lists.open.push(e);
  if ((t.building || street(t) || is(t.man_made, 'pier|quay') || t.barrier === 'city_wall') && touches(TOWN, geometry)) lists.city.push(e);
  if (t.building) { const la = geometry.map(q => q.lat), lo = geometry.map(q => q.lon); houses.push([id, ((Math.min(...la) + Math.max(...la)) / 2).toFixed(6), ((Math.min(...lo) + Math.max(...lo)) / 2).toFixed(6), t.building.replace(/[,\n]/g, ' ')].join()); }
}
for (const [id, { t, m }] of relations) {
  const e = { type: 'relation', id, tags: t, members: m.map(q => ({ ...q, geometry: shape(q.ref) })).filter(q => q.geometry.length > 1) };
  if (!e.members.some(q => touches(BOX, q.geometry))) continue;
  if (avoid(t)) lists.avoid.push(e);
  if (lake(t)) lists.lakes.push(e);
  if (wood(t)) lists.wood.push(e); else if (farm(t)) lists.farm.push(e); else if (open(t)) lists.open.push(e);
  if (t.building && e.members.some(q => touches(TOWN, q.geometry))) lists.cityrel.push(e);
}
const sides = [...countries.values()];
for (const id of new Set(sides.flatMap((a, i) => sides.slice(i + 1).flatMap(b => [...a].filter(w => b.has(w)))))) { const geometry = shape(id); if (geometry.length > 1 && touches(BOX, geometry)) lists.border.push({ type: 'way', id, tags: {}, geometry }); }
out.places = save('places', places);
for (const [k, list] of Object.entries(lists)) {
  // Long lists go into several files, because one text must not get too large.
  const parts = /^(roads|rivers|lakes|wood|farm|open)$/.test(k) ? ['00', '01', '10', '11'] : [''], size = Math.ceil(list.length / parts.length);
  out[k] = parts.reduce((n, p, i) => n + save(k + p, list.slice(i * size, (i + 1) * size)), 0);
}
writeFileSync(`${dir}/houses00.csv`, houses.join('\n'));
console.log(dir, { ...out, houses: houses.length });
