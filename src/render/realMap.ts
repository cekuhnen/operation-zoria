import * as THREE from 'three';
import { type Block, faced } from '../sim/solid';
import { type Building, type Home, badly } from '../sim/structures';
import { groundHeight, hash2, region } from '../sim/terrain';
import { windowColor } from './sky';
import { solid } from './light';
import { type Built, CloseHouses, type Dwelling, type Home as Kind, SIZES } from './houses';
import type { Waters } from './waters';

/** Made by tools/build-map.mjs from OpenStreetMap. Metres, or decimetres where noted. */
export interface MapData {
  credit: string; date: string;
  /** [rank, x, z, x, z, ...]: 0 main, 1 secondary, 2 minor road, 3 railway */
  roads: number[][]; bridges: number[][];
  town: { name: string; x: number; z: number; reach: number; range: number };
  /** [kind, height dm, colour or -1, x dm, z dm, ...] */
  buildings: number[][];
  streets: number[][];
  /** [closed, x dm, z dm, ...] */
  piers: number[][];
  /** [name, size 0 to 2, x, z] */
  places: [string, number, number, number][];
  /** An old town wall: [x dm, z dm, ...] */
  walls?: number[][];
  /** The line between two countries: [x, z, ...] */
  frontier?: number[][];
}
type Tri = (p: number[], hex: number) => void;
type V = [number, number, number];
export const HOUSE = 0, BIG = 1, SMALL = 2, CHURCH = 3, BARN = 4, LANDMARK = 5, TWIN = 6, CATHEDRAL_VISBY = 7;
/** Modelled by hand: Odesa's opera house and cathedral; Riga's St Peter's, cathedral, academy tower and library. */
export const OPERA = 8, SOBOR = 9, ST_PETER = 10, DOM = 11, ACADEMY = 12, LIBRARY = 13;

const DEG = 180 / Math.PI;
/** Roads close by are drawn this many metres above the ground, so that they do not flicker. */
export const ROAD_LIFT = 0.7;
const TILE = 10000, STEP = 50, HALF = 100000, CHUNK = 2500, CHUNKS = 80, NEAR = 8000, FAR = 32000;
const ASPHALT = [0xb9b4aa, 0xa8a398, 0x9c9684, 0x574c46], CONCRETE = 0xb4b0a6, WOOD = 0x7c6650, QUAY = 0x85837c;
/** Typical local colours; the real colour of most buildings is not recorded. */
const STYLES = {
  lofoten: { walls: [0xe4e0d4, 0xa83a32, 0xe4e0d4, 0xc9973b, 0xb9bfc0, 0xa83a32, 0xe4e0d4, 0x8d5a3c], roofs: [0x3a3a42, 0x4b4648, 0x5a4a44], sheds: [0xa83a32, 0x8d5a3c], big: [0xb9bfc0, 0xcfc8b8, 0x9aa3a8, 0xa9654f] },
  gotland: { walls: [0xe8e2d2, 0xd9c9a4, 0xe8e2d2, 0xc9a45c, 0xa8503c, 0xdcd6c8, 0xe3d7b8, 0xb98a5c], roofs: [0xa4553c, 0x9a4c38, 0x4b4648], sheds: [0xa83a32, 0x8d5a3c], big: [0xcfc8b8, 0xb9bfc0, 0xd6cba8, 0xa9654f] },
  odesa: { walls: [0xe0cfa0, 0xe3d9c2, 0xd8c08c, 0xcfcac0, 0xe6dfcf, 0xd9b98c, 0xc8c2a4, 0xc9a98a], roofs: [0x7d5a48, 0x6b6d72, 0x8a5f4a], sheds: [0x9c8f78, 0x8a7a66], big: [0xd8c9a0, 0xc9c2b2, 0xb8b4ac, 0xd6cfbd] },
  baltic: { walls: [0xe0d6bc, 0xc9a45c, 0xb98a5c, 0xd9cdb0, 0xa8655a, 0xc7cbb8, 0xe4ddcc, 0x9a8a72], roofs: [0x8f4c3a, 0x5a5552, 0x7a4436], sheds: [0x8d6a4a, 0x7c6650], big: [0xcfc8b8, 0xb9b4a8, 0xa9654f, 0xd6cfbd] },
  border: { walls: [0xe6dfcf, 0xd9cdb0, 0xcfcac0, 0xb98a68, 0xdcc9a6, 0xa8655a, 0xc8c2a4, 0xe0cfa0], roofs: [0x6b6d72, 0x7a4436, 0x7d7a74, 0x8a5f4a], sheds: [0x8a7a66, 0x9c9488], big: [0xc9c2b2, 0xb8b4ac, 0xa9654f, 0xd6cfbd] },
  // Snow on every roof
  lapland: { walls: [0xa83a32, 0xe4e0d4, 0xc9973b, 0x8d5a3c, 0xa83a32, 0xb9bfc0, 0xd9cdb0, 0x7c6650], roofs: [0xdfe4ec, 0xd3daea, 0xe6e9f2], sheds: [0xa83a32, 0x7c6650], big: [0xcfc8b8, 0xb9bfc0, 0xa9654f, 0xc9b98a] },
  carpathians: { walls: [0xe3d9c2, 0xd9cdb0, 0xcfcac0, 0xe6dfcf, 0xb98a68, 0xc8c2a4, 0xdcc9a6, 0xa9a59c], roofs: [0x7a4436, 0x6b6d72, 0x8c5a44], sheds: [0x8a7a66, 0x9c9488], big: [0xc9c2b2, 0xb8b4ac, 0xb08570, 0xd6cfbd] },
};
const style = () => STYLES[region.id];
/** Lofoten Cathedral in Kabelvag, and the Svolvaergeita pinnacle: modelled by hand. */
const CATHEDRAL = { wall: 0xd8b45c }, GEITA = { x: -469, z: 45038, top: 356 };

interface Bridge { rank: number; p: number[][]; length: number }
/** Road pieces are nine numbers each: rank, then x, z and sideways direction at both ends. */
interface Bucket { pieces: number[]; bridges: Bridge[] }
interface Chunk { state: string; mesh: THREE.Group | null; x: number; z: number }

const quad = (tri: Tri, a: V, b: V, c: V, d: V, hex: number) => { tri([...a, ...b, ...c], hex); tri([...a, ...c, ...d], hex); };
const shade = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k).getHex();

/** Turns every face of a rounded-out shape away from a point inside it. Faces that look inwards would get striped shadows. */
const outward = (tri: Tri, x: number, y: number, z: number): Tri => (p, hex) => {
  const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
  const out = (ay * bz - az * by) * (p[0] + p[3] + p[6] - 3 * x) + (az * bx - ax * bz) * (p[1] + p[4] + p[7] - 3 * y) + (ax * by - ay * bx) * (p[2] + p[5] + p[8] - 3 * z);
  tri(out < 0 ? [...p.slice(0, 3), ...p.slice(6, 9), ...p.slice(3, 6)] : p, hex);
};
/** A small gabled building with its long side along `angle` degrees (0 is north to south). */
export function gabled(tri: Tri, x: number, y: number, z: number, angle: number, w: number, h: number, d: number, wall: number, roof: number, pitch = 0.75, foot = 1.5) {
  const a = angle * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
  const P = (u: number, up: number, v: number): V => [x + u * w * c + v * d * s, y + up, z - u * w * s + v * d * c];
  const top = h + w * pitch;
  tri = outward(tri, x, y + h * 0.5, z);
  for (const e of [-1, 1]) {
    quad(tri, P(e, -foot, -1), P(e, h, -1), P(e, h, 1), P(e, -foot, 1), wall);
    quad(tri, P(-1, -foot, e), P(1, -foot, e), P(1, h, e), P(-1, h, e), wall);
    tri([...P(-1, h, e), ...P(1, h, e), ...P(0, top, e)], wall);
    quad(tri, P(e, h, -1), P(0, top, -1), P(0, top, 1), P(e, h, 1), roof);
  }
}
function church(tri: Tri, x: number, y: number, z: number, angle: number, k = 1, wall = 0xe9e4d8) {
  const a = angle * Math.PI / 180, dx = Math.sin(a), dz = Math.cos(a), at = (v: number): [number, number] => [x + dx * v * k, z + dz * v * k];
  if (region.war) {
    // Cross-shaped, with one large dome and two small ones
    gabled(tri, x, y, z, angle, 4.5 * k, 7 * k, 11 * k, wall, 0x4d7a62, 0.6);
    gabled(tri, x, y, z, angle + 90, 4 * k, 6.5 * k, 8 * k, wall, 0x4d7a62, 0.6);
    gabled(tri, x, y, z, angle, 2.8 * k, 12 * k, 2.8 * k, wall, 0x4d7a62, 0);
    dome(tri, x, y + 12 * k, z, 3.6 * k);
    for (const v of [-9, 9]) { const [tx, tz] = at(v); gabled(tri, tx, y, tz, angle, 1.5 * k, 10 * k, 1.5 * k, wall, 0x4d7a62, 0); dome(tri, tx, y + 10 * k, tz, 1.9 * k); }
    return;
  }
  if (region.id === 'gotland' || region.id === 'baltic') wall = 0xe9e2cf;
  const top = region.winter ? 0xdfe4ec : STYLES.lofoten.roofs[0];
  gabled(tri, x, y, z, angle, 5 * k, 7 * k, 11 * k, wall, region.id === 'gotland' || region.id === 'baltic' ? 0x8a4a38 : top, 1.1);
  const [tx, tz] = at(12);
  gabled(tri, tx, y, tz, angle, 2.6 * k, 14 * k, 2.6 * k, wall, top, 0);
  spire(tri, tx, y + 14 * k, tz, 2.9 * k, 11 * k, STYLES.lofoten.roofs[0]);
}
/** An onion-like dome with a point on top. */
function dome(tri: Tri, x: number, y: number, z: number, r: number, hex = 0xd9ab3f) {
  tri = outward(tri, x, y + r * 0.7, z);
  const rings: [number, number][] = [[0.75, 0], [1, 0.55], [0.75, 1.15], [0.2, 1.7], [0.05, 2.7]];
  for (let i = 1; i < rings.length; i++) for (let s = 0; s < 6; s++) {
    const P = ([q, up]: [number, number], n: number): V => [x + Math.cos(n * Math.PI / 3) * q * r, y + up * r, z + Math.sin(n * Math.PI / 3) * q * r];
    quad(tri, P(rings[i - 1], s), P(rings[i - 1], s + 1), P(rings[i], s + 1), P(rings[i], s), i > 3 ? 0x8a6d2c : hex);
  }
}
function spire(tri: Tri, x: number, y: number, z: number, r: number, h: number, hex: number) {
  tri = outward(tri, x, y + h * 0.2, z);
  const c = [[-r, -r], [r, -r], [r, r], [-r, r]];
  for (let i = 0; i < 4; i++) { const [p, q] = [c[i], c[(i + 1) % 4]]; tri([x + p[0], y, z + p[1], x, y + h, z, x + q[0], y, z + q[1]], hex); }
}
/** Ground to stand on: low shores and quays sit a little above the sea. */
const stand = (x: number, z: number) => Math.max(groundHeight(x, z), 1.6);

const homeOf = (kind: number): Kind => kind === BIG ? 'big' : kind === SMALL ? 'shed' : kind === BARN ? 'barn' : 'house';
/** Small differences between houses, from one number between 0 and 1. */
const spread = (v: number) => 0.9 + (v * 31 % 1) * 0.3, roofOf = (v: number) => Math.floor(v * 97) % 3;

const chunkOf = (x: number, z: number) => Math.min(CHUNKS - 1, Math.max(0, Math.floor((z + HALF) / CHUNK))) * CHUNKS + Math.min(CHUNKS - 1, Math.max(0, Math.floor((x + HALF) / CHUNK)));

export class RealMap {
  private buckets = new Map<string, Bucket>();
  private town: THREE.Group | null = null;
  /** Buildings sorted by 2.5 km square; square c holds order[first[c]] up to order[first[c + 1]]. */
  private order: Uint32Array;
  private first = new Uint32Array(CHUNKS * CHUNKS + 1);
  /** One bit for every 50 m square that has a building. */
  private used = new Uint8Array(4001 * 4001 / 8 + 1);
  private chunks = new Map<number, Chunk>();
  private close = new CloseHouses(style().roofs, (x, z, size) => this.homes(x, z, size), () => this.data.buildings.map(b => [b[3] / 10, b[4] / 10]), i => this.state.get(-1 - i) === 2 ? null : measure(this.data.buildings[i]));
  /** Houses that were hit: 1 is blackened, 2 has fallen down. Buildings of the detailed town count down from -1. */
  private state = new Map<number, 1 | 2>();
  private streets = new Map<string, number[]>();
  readonly mainRoads: number[][];
  readonly railways: number[][];

  constructor(readonly data: MapData, private packed: Uint32Array, readonly waters: Waters | null = null) {
    const lines = [...data.roads, ...data.bridges];
    this.mainRoads = lines.filter(r => r[0] === 0);
    this.railways = lines.filter(r => r[0] === 3);
    for (const [rank, ...r] of data.roads) for (const q of ribbon(r)) this.bucket((q[0] + q[4]) / 2, (q[1] + q[5]) / 2).pieces.push(rank, ...q);
    for (const [rank, ...r] of data.bridges) {
      const p: number[][] = [];
      for (let i = 0; i < r.length; i += 2) p.push([r[i], r[i + 1]]);
      const length = p.slice(1).reduce((n, q, i) => n + Math.hypot(q[0] - p[i][0], q[1] - p[i][1]), 0), m = p[p.length >> 1];
      this.bucket(m[0], m[1]).bridges.push({ rank, p, length });
    }
    const n = this.count, at = new Uint16Array(n), next = this.first;
    for (let i = 0; i < n; i++) {
      const x = this.x(i), z = this.z(i), bit = Math.round((x + HALF) / 50) + Math.round((z + HALF) / 50) * 4001;
      this.used[bit >> 3] |= 1 << (bit & 7);
      next[(at[i] = chunkOf(x, z)) + 1]++;
    }
    for (let c = 1; c < next.length; c++) next[c] += next[c - 1];
    const fill = next.slice();
    this.order = new Uint32Array(n);
    for (let i = 0; i < n; i++) this.order[fill[at[i]]++] = i;
  }
  get count() { return this.packed.length / 2; }
  x(i: number) { return (this.packed[i * 2] & 0x3ffff) - HALF; }
  z(i: number) { return (this.packed[i * 2 + 1] & 0x3ffff) - HALF; }
  /** Kind of building, plus 8 when the detailed town also has it. */
  code(i: number) { return this.packed[i * 2] >>> 18; }
  angle(i: number) { return this.packed[i * 2 + 1] >>> 18; }

  private bucket(x: number, z: number) {
    const key = `${Math.floor(x / TILE)},${Math.floor(z / TILE)}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, b = { pieces: [], bridges: [] });
    return b;
  }

  /** True where at least three of the nine 50 m squares around a point have buildings. */
  builtUp(x: number, z: number) {
    let n = 0;
    for (const i of [-50, 0, 50]) for (const j of [-50, 0, 50]) if (this.occupied(x + i, z + j)) n++;
    return n > 2;
  }
  /** Buildings near a point, so invented trees keep out of gardens. */
  occupied(x: number, z: number) {
    if (Math.abs(x) > HALF || Math.abs(z) > HALF) return false;
    const bit = Math.round((x + HALF) / 50) + Math.round((z + HALF) / 50) * 4001;
    return (this.used[bit >> 3] >> (bit & 7) & 1) === 1;
  }

  private nearTown(cam: { x: number; z: number }) { const t = this.data.town; return Math.hypot(cam.x - t.x, cam.z - t.z) < t.range; }
  /** True for terrain that must be drawn finely because the detailed town stands on it. */
  fine(tx: number, tz: number, cam: { x: number; z: number }) {
    const t = this.data.town;
    return this.nearTown(cam) && Math.abs((tx + 0.5) * TILE - t.x) < TILE / 2 + t.reach && Math.abs((tz + 0.5) * TILE - t.z) < TILE / 2 + t.reach;
  }

  /** Add one terrain tile's water, roads, railways and bridges, laid on the surface that tile shows. `cell` is its grid size. */
  /** `wet` takes the lakes and rivers, `tri` everything else. */
  fill(tx: number, tz: number, lod: number, cell: number, tri: Tri, wet = tri) {
    this.waters?.fill(tx, tz, lod, cell, wet);
    const b = this.buckets.get(`${tx},${tz}`);
    if (!b) return;
    const ox = tx * TILE, oz = tz * TILE, local: Tri = (p, hex) => tri(p.map((v, i) => i % 3 === 0 ? v - ox : i % 3 === 2 ? v - oz : v), hex);
    const width = [[14, 10, 7, 7], [30, 20, 0, 16], [48, 0, 0, 0]][lod], lift = [ROAD_LIFT, 3, 9][lod], surface = (x: number, z: number) => Math.max(groundHeight(x, z, cell), 1.2) + lift;
    for (let i = 0; i < b.pieces.length; i += 9) {
      const rank = b.pieces[i], w = width[rank] / 2;
      if (w) strip(local, b.pieces.slice(i + 1, i + 9), w, surface, ASPHALT[rank]);
    }
    for (const r of b.bridges) if (lod < 2 || r.length > 250) bridge(local, r, lod);
  }

  /** Everything built: single houses close by, one block per group further out, and the detailed town. */
  update(group: THREE.Group, material: THREE.Material, cam: { x: number; y: number; z: number }, budget: number) {
    const inTown = this.nearTown(cam), t = this.data.town, jobs: { c: number; x: number; z: number; d: number; state: string }[] = [];
    const reach = Math.ceil(FAR / CHUNK), ci = Math.floor((cam.x + HALF) / CHUNK), cj = Math.floor((cam.z + HALF) / CHUNK);
    for (let j = Math.max(0, cj - reach); j <= Math.min(CHUNKS - 1, cj + reach); j++) for (let i = Math.max(0, ci - reach); i <= Math.min(CHUNKS - 1, ci + reach); i++) {
      const c = j * CHUNKS + i;
      if (this.first[c] === this.first[c + 1]) continue;
      const x = i * CHUNK - HALF, z = j * CHUNK - HALF, d = Math.hypot(x + CHUNK / 2 - cam.x, z + CHUNK / 2 - cam.z), old = this.chunks.get(c);
      if (d > FAR) continue;
      const near = d < NEAR || (d < NEAR + 700 && !!old?.state.replace('old', '').startsWith('n'));
      const town = inTown && Math.abs(x + CHUNK / 2 - t.x) < t.reach + CHUNK && Math.abs(z + CHUNK / 2 - t.z) < t.reach + CHUNK, state = (near ? 'n' : 'f') + (town ? 't' : '');
      if (old?.state !== state) jobs.push({ c, x, z, d, state });
    }
    jobs.sort((a, b) => a.d - b.d);
    for (const { c, x, z, state } of jobs.slice(0, budget)) {
      this.drop(c);
      const mesh = state[0] === 'n' ? this.houses(c, x, z, material) : this.blocks(c, x, z, material, state === 'ft');
      if (mesh) group.add(solid(mesh, state[0] === 'n'));
      this.chunks.set(c, { state, mesh, x, z });
    }
    for (const [c, k] of this.chunks) {
      if (Math.hypot(k.x + CHUNK / 2 - cam.x, k.z + CHUNK / 2 - cam.z) > FAR + 1500) { this.drop(c); this.chunks.delete(c); }
      else k.mesh?.position.set(k.x - cam.x, -cam.y, k.z - cam.z);
    }
    this.close.update(group, material, cam, budget);
    // The town is made on the first call, while the region loads, so flying near it never stutters.
    const fresh = !this.town;
    if (!this.town) { this.town = buildTown(this.data, material); group.add(solid(this.town)); }
    this.town.visible = inTown || fresh;
    this.town.position.set(t.x - cam.x, -cam.y, t.z - cam.z);
    for (const m of this.town.children as THREE.Mesh[]) {
      // Draw everything once whatever the view, so the graphics card has it before take-off.
      m.frustumCulled = !fresh;
      const d = Math.hypot(t.x + m.userData.x - cam.x, t.z + m.userData.z - cam.z);
      m.visible = fresh || m.userData.large || d < 6500;
    }
  }
  private drop(c: number) {
    const mesh = this.chunks.get(c)?.mesh;
    if (!mesh) return;
    mesh.removeFromParent();
    for (const m of mesh.children as THREE.Mesh[]) if (m instanceof THREE.InstancedMesh) m.dispose(); else m.geometry.dispose();
  }
  dispose() {
    this.close.dispose();
    for (const c of this.chunks.keys()) this.drop(c);
    this.chunks.clear();
    this.town?.removeFromParent();
    for (const m of (this.town?.children ?? []) as THREE.Mesh[]) m.geometry.dispose();
    this.town = null;
  }

  /** The real houses in a square, with the same faces as they are drawn with. */
  near(x0: number, z0: number, size: number): Home[] {
    const out: Home[] = [], c = chunkOf(x0, z0), inside = (x: number, z: number) => x >= x0 && x < x0 + size && z >= z0 && z < z0 + size;
    const put = (key: number, name: string, x: number, y: number, z: number, angle: number, w: number, h: number, d: number, tall: number, draw: (tri: Tri) => void) => {
      const pos = { x, y, z }, heading = -angle / DEG;
      let blocks: Block[] | null = null;
      out.push({ key, name, pos, heading, wide: Math.hypot(w, d) + 2, tall, round: Math.min(0.08, Math.max(0.0015, 10 / (4 * w * d * h))), get blocks() { if (!blocks) { const f: number[] = []; draw(p => { for (const v of p) f.push(v); }); blocks = [faced(f, pos, heading)]; } return blocks; } });
    };
    if (Math.abs(x0 + size / 2) < HALF && Math.abs(z0 + size / 2) < HALF) for (let i0 = c, k = this.first[c]; k < this.first[i0 + 1]; k++) {
      const i = this.order[k], x = this.x(i), z = this.z(i), kind = this.code(i);
      if (kind > 7 || !inside(x, z)) continue;
      const y = stand(x, z), angle = this.angle(i);
      if (kind === CHURCH) { put(i, 'church', x, y, z, angle, 9, 8, 15, 28, tri => church(tri, x, y, z, angle)); continue; }
      const what = homeOf(kind), [w, h, d] = SIZES[what], k1 = spread(hash2(x, z));
      put(i, what === 'big' ? 'large building' : what, x, y, z, angle, w * k1, h, d * k1, h * 1.6, tri => gabled(tri, x, y, z, angle, w * k1, h, d * k1, 0, 0, 0.6 * h / (w * k1), 0.4 * h));
    }
    if (!this.streets.size) this.data.buildings.forEach(([, , , x, z], n) => { const key = `${Math.floor(x / 10 / size)},${Math.floor(z / 10 / size)}`, l = this.streets.get(key); if (l) l.push(n); else this.streets.set(key, [n]); });
    for (const n of this.streets.get(`${Math.floor(x0 / size)},${Math.floor(z0 / size)}`) ?? []) {
      const b = this.data.buildings[n], m = measure(b), { x, z, w, d, angle } = m.box;
      put(-1 - n, NAMES[b[0]] ?? (m.shed ? 'shed' : m.h > 11 || m.size > 350 ? 'large building' : 'house'), x, m.y, z, angle, w, m.h, d, m.plain ? 130 : m.h + 7, tri => raise(tri, b, m, () => this.largest));
    }
    return out;
  }
  private get largest() { return this.most ??= largestChurch(this.data); }
  private most: number | null = null;
  /** Show which houses have been hit. Those that fell are left out: their ruins are drawn elsewhere, or made from the town's own walls. */
  hurt(list: readonly Building[]) {
    const now = new Map<number, 1 | 2>();
    for (const b of list) if (b.home !== undefined && badly(b)) now.set(b.home, b.since === null ? 1 : 2);
    if (!now.size && !this.state.size) return;
    const was = this.state;
    this.state = now;
    for (const key of new Set([...was.keys(), ...now.keys()])) {
      if (was.get(key) === now.get(key)) continue;
      if (key < 0) { const b = this.data.buildings[-1 - key]; this.close.changed(b[3] / 10, b[4] / 10, true); continue; }
      const chunk = this.chunks.get(chunkOf(this.x(key), this.z(key)));
      if (chunk && !chunk.state.startsWith('old')) chunk.state = `old${chunk.state}`;
      this.close.changed(this.x(key), this.z(key), false);
    }
  }
  /** The meshes of the detailed town that a building at this place can be part of. */
  walls(x: number, z: number) {
    const t = this.data.town;
    return ((this.town?.children ?? []) as THREE.Mesh[]).filter(m => Math.abs(t.x + m.userData.x - x) < 626 && Math.abs(t.z + m.userData.z - z) < 626).map(mesh => ({ mesh, at: { x: t.x, y: 0, z: t.z } }));
  }
  /** The plain houses in a small square, with what the parts laid over them need to know. */
  private homes(x0: number, z0: number, size: number) {
    const out: Dwelling[] = [], c = chunkOf(x0, z0);
    if (Math.abs(x0 + size / 2) > HALF || Math.abs(z0 + size / 2) > HALF) return out;
    for (let k = this.first[c]; k < this.first[c + 1]; k++) {
      const i = this.order[k], x = this.x(i), z = this.z(i);
      if (x < x0 || x >= x0 + size || z < z0 || z >= z0 + size) continue;
      const kind = this.code(i);
      if (kind > 7 || kind === CHURCH || this.state.get(i) === 2) continue;
      const v = hash2(x, z);
      out.push({ x, y: stand(x, z), z, angle: this.angle(i), size: spread(v), kind: homeOf(kind), roof: roofOf(v), variant: Math.floor(v * 193) });
    }
    return out;
  }
  /** Every house in a square, as copies of one shape per roof colour. */
  private houses(c: number, ox: number, oz: number, material: THREE.Material) {
    const s = style(), groups = s.roofs.map(() => ({ m: [] as number[], c: [] as number[] })), extra = new Builder(ox, oz);
    for (let k = this.first[c]; k < this.first[c + 1]; k++) {
      const i = this.order[k], kind = this.code(i);
      if (kind > 7 || this.state.get(i) === 2) continue;
      const x = this.x(i), z = this.z(i), y = stand(x, z), angle = this.angle(i), v = hash2(x, z), size = spread(v);
      if (kind === CHURCH) { church(extra.tri, x, y, z, angle); continue; }
      const [w, h, d] = SIZES[homeOf(kind)];
      const wall = kind === BIG ? s.big[Math.floor(v * 4)] : kind === SMALL ? s.sheds[v < 0.6 ? 0 : 1] : kind === BARN ? s.sheds[0] : s.walls[Math.floor(v * 8)];
      const g = groups[roofOf(v)];
      place(g.m, x - ox, y, z - oz, angle, w * size, h, d * size);
      tint(g.c, this.state.has(i) ? shade(wall, 0.3) : wall);
    }
    const out = new THREE.Group();
    groups.forEach((g, i) => { if (g.m.length) out.add(copies(unit(s.roofs[i]), material, g.m, g.c)); });
    if (extra.size) out.add(new THREE.Mesh(extra.geometry(), material));
    return out;
  }
  /** One block for each group of buildings in a 200 m square, for the middle distance. */
  private blocks(c: number, ox: number, oz: number, material: THREE.Material, skipTown: boolean) {
    const cells = new Map<number, number[]>();
    for (let k = this.first[c]; k < this.first[c + 1]; k++) {
      const i = this.order[k];
      if (skipTown && this.code(i) > 7) continue;
      const x = this.x(i) - ox, z = this.z(i) - oz, key = Math.floor(x / 200) * 16 + Math.floor(z / 200), q = cells.get(key);
      if (q) { q[0] += x; q[1] += z; q[3]++; } else cells.set(key, [x, z, this.angle(i), 1]);
    }
    const s = style(), m: number[] = [], col: number[] = [];
    for (const [sx, sz, angle, n] of cells.values()) {
      if (n < 3) continue;
      const x = sx / n, z = sz / n, y = Math.max(groundHeight(x + ox, z + oz), groundHeight(x + ox, z + oz, 312.5), 1.6);
      place(m, x, y, z, angle, Math.min(26, 9 + n), 7, Math.min(44, 14 + n * 1.5));
      tint(col, s.walls[Math.floor(hash2(Math.round(x + ox), Math.round(z + oz)) * 8)]);
    }
    if (!m.length) return null;
    const out = new THREE.Group();
    out.add(copies(unit(s.roofs[0]), material, m, col));
    return out;
  }

  /**
   * Lit windows on real buildings and lamps along the detailed town's streets, seven numbers each: place, colour, size.
   * In wartime Ukraine most windows stay dark.
   */
  lamps(): Float32Array {
    const out: number[] = [], share = region.war ? 0.12 : 0.55, put = (x: number, y: number, z: number, c: readonly number[], size: number) => out.push(x, y, z, c[0], c[1], c[2], size);
    for (let i = 0; i < this.count; i++) {
      const x = this.x(i), z = this.z(i), v = hash2(x + 11, z + 5);
      if (this.code(i) % 8 === SMALL || v > share) continue;
      put(x, stand(x, z) + 3, z, windowColor(x, z), 2 + (v * 97 % 1) * 2);
    }
    const every = region.war ? 4 : 1;
    let n = 0;
    for (const r of this.data.streets) for (const q of ribbon(r)) if (n++ % every === 0) put(q[0] + q[2] * 4, stand(q[0], q[1]) + 6, q[1] + q[3] * 4, [1, 0.62, 0.25], 3.4);
    return new Float32Array(out);
  }

  /** The nearest named place, for the line at the foot of the screen. */
  nearest(x: number, z: number) {
    let best: string | null = null, d = 1;
    for (const [name, size, px, pz] of this.data.places) { const n = Math.hypot(px - x, pz - z) / [3500, 1800, 900][size]; if (n < d) { d = n; best = name; } }
    return best;
  }
}

/** Position, turn and size of one copy: half width, height, half length. */
function place(m: number[], x: number, y: number, z: number, angle: number, w: number, h: number, d: number) {
  const a = angle * Math.PI / 180, s = Math.sin(a), c = Math.cos(a);
  m.push(w * c, 0, -w * s, 0, 0, h, 0, 0, d * s, 0, d * c, 0, x, y, z, 1);
}
const paint = new THREE.Color();
const tint = (c: number[], hex: number) => { paint.setHex(hex); c.push(paint.r, paint.g, paint.b); };
function copies(shape: THREE.BufferGeometry, material: THREE.Material, m: number[], c: number[]) {
  const mesh = new THREE.InstancedMesh(shape, material, 0);
  mesh.count = c.length / 3;
  mesh.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(m), 16);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(c), 3);
  mesh.computeBoundingSphere();
  return mesh;
}
/** A gabled house one unit in size. The wall takes the copy's colour; the roof keeps most of its own. */
const units = new Map<number, THREE.BufferGeometry>();
function unit(roof: number) {
  let g = units.get(roof);
  if (!g) {
    const b = new Builder(0, 0);
    gabled(b.tri, 0, 0, 0, 0, 1, 1, 1, 0xffffff, roof, 0.6, 0.4);
    units.set(roof, g = b.geometry());
  }
  return g;
}

/** Collects coloured triangles around an origin, in a compact form. */
class Builder {
  private pos: number[] = [];
  private col: number[] = [];
  private color = new THREE.Color();
  constructor(private ox: number, private oz: number) {}
  get size() { return this.pos.length / 9; }
  tri: Tri = (p, hex) => {
    this.color.setHex(hex);
    for (let i = 0; i < 9; i += 3) { this.pos.push(p[i] - this.ox, p[i + 1], p[i + 2] - this.oz); this.col.push(this.color.r * 65535, this.color.g * 65535, this.color.b * 65535); }
  };
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint16Array(this.col), 3, true));
    g.computeVertexNormals();
    return g;
  }
}

/** Cut a line into short pieces: x, z and sideways direction at both ends of each. */
function ribbon(r: number[]) {
  const p: number[][] = [];
  for (let i = 0; i < r.length; i += 2) {
    if (i) {
      const dx = r[i] - r[i - 2], dz = r[i + 1] - r[i - 1], n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / STEP));
      for (let k = 1; k <= n; k++) p.push([r[i - 2] + dx * k / n, r[i - 1] + dz * k / n]);
    } else p.push([r[0], r[1]]);
  }
  const side = p.map((_, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  return p.slice(1).map((b, i) => [...p[i], ...side[i], ...b, ...side[i + 1]]);
}
function strip(tri: Tri, q: number[], w: number, y: (x: number, z: number) => number, hex: number) {
  const P = (i: number, s: number): V => { const x = q[i] + q[i + 2] * s * w, z = q[i + 1] + q[i + 3] * s * w; return [x, y(x, z), z]; };
  quad(tri, P(0, -1), P(0, 1), P(4, 1), P(4, -1), hex);
}

/** Bridges rise in the middle, as the real ones do to let ships through. */
export const bridgeRise = (length: number) => length < 120 ? 0 : Math.min(30, length * 0.05);
function bridge(tri: Tri, { rank, p, length }: Bridge, lod: number) {
  const pieces = ribbon(p.flat()), a = p[0], b = p[p.length - 1], ya = stand(a[0], a[1]) + 0.8, yb = stand(b[0], b[1]) + 0.8, rise = region.sea ? bridgeRise(length) : 0;
  const deck = (t: number) => {
    const q = pieces[Math.min(pieces.length - 1, Math.floor(t * pieces.length))];
    return Math.max(ya + (yb - ya) * t + Math.sin(Math.PI * t) ** 1.3 * rise, groundHeight(q[0], q[1]) + 1);
  };
  const w = [[6, 5, 4, 3], [12, 10, 6, 7], [20, 16, 16, 12]][lod][rank], every = Math.max(1, Math.round(80 / STEP));
  pieces.forEach((q, i) => {
    const y0 = deck(i / pieces.length), y1 = deck((i + 1) / pieces.length), y = (x: number, z: number) => Math.hypot(x - q[0], z - q[1]) <= w + 0.01 ? y0 : y1;
    strip(tri, q, w, y, ASPHALT[rank]);
    for (const s of [-1, 1]) {
      const A: V = [q[0] + q[2] * s * w, y0 + 1, q[1] + q[3] * s * w], B: V = [q[4] + q[6] * s * w, y1 + 1, q[5] + q[7] * s * w];
      quad(tri, A, B, [B[0], y1 - 2.5, B[2]], [A[0], y0 - 2.5, A[2]], CONCRETE);
    }
    if (length > 100 && i && i % every === 0) {
      const foot = groundHeight(q[0], q[1]) - 3, X = q[2] * w * 0.6, Z = q[3] * w * 0.6, U = q[3] * 1.5, W = -q[2] * 1.5;
      for (const s of [-1, 1]) quad(tri, [q[0] - X + U * s, foot, q[1] - Z + W * s], [q[0] + X + U * s, foot, q[1] + Z + W * s], [q[0] + X + U * s, y0 - 2, q[1] + Z + W * s], [q[0] - X + U * s, y0 - 2, q[1] - Z + W * s], CONCRETE);
    }
  });
}

/** Smallest rectangle around an outline, turned to its longest side. */
export function box(p: number[][]) {
  let best = { area: Infinity, angle: 0, x: 0, z: 0, w: 0, d: 0 };
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 1) return;
    const s = (b[0] - a[0]) / l, c = (b[1] - a[1]) / l, v = p.map(q => q[0] * s + q[1] * c), u = p.map(q => q[0] * c - q[1] * s);
    const v0 = Math.min(...v), v1 = Math.max(...v), u0 = Math.min(...u), u1 = Math.max(...u), area = (v1 - v0) * (u1 - u0);
    if (area >= best.area - 0.01) return;
    const vm = (v0 + v1) / 2, um = (u0 + u1) / 2;
    best = { area, angle: Math.atan2(s, c) * 180 / Math.PI, x: vm * s + um * c, z: vm * c - um * s, w: (u1 - u0) / 2, d: (v1 - v0) / 2 };
  });
  return best.w > best.d ? { ...best, w: best.d, d: best.w, angle: best.angle + 90 } : best;
}

/**
 * Every building of the detailed town on its real outline, with streets and piers, in squares
 * of 1.25 km. Large buildings are kept apart, because only those are drawn from far away.
 */
/** Size, place, height and roof of one building of the detailed town. */
function measure([kind, dm, , ...r]: number[]): Built {
  const p: number[][] = [];
  for (let i = 0; i < r.length; i += 2) p.push([r[i] / 10, r[i + 1] / 10]);
  const b = box(p);
  if (area(p) > 0) p.reverse();
  const rand = hash2(Math.round(b.x), Math.round(b.z)), ground = groundHeight(b.x, b.z), y = stand(b.x, b.z), h = dm / 10, size = Math.abs(area(p));
  const low = ground < 1.6 ? -2 : Math.min(...p.map(q => stand(q[0], q[1]))) - 0.5;
  return { p, box: b, rand, y, h, size, low, shed: kind === SMALL || h < 2.8, plain: kind === LANDMARK || kind >= TWIN || (kind === CHURCH && b.area > 120),
    // Only plain, narrow outlines get a pitched roof; the rest are flat.
    pitched: kind !== BIG && h < 10 && b.w < 9 && size / b.area > 0.72, roof: style().roofs[roofOf(rand)], lid: shade(region.winter ? 0xdfe4ec : region.war ? 0x8a8076 : 0x7a7d82, 0.8 + rand * 0.4) };
}
const cap = (tri: Tri, p: number[][], y: number, hex: number) => { for (const t of THREE.ShapeUtils.triangulateShape(p.map(q => new THREE.Vector2(q[0], q[1])), [])) tri((area(t.map(i => p[i])) > 0 ? [...t].reverse() : t).flatMap(i => [p[i][0], y, p[i][1]]), hex); };
/** Names of what is not a plain house. */
const NAMES: Record<number, string> = { [CHURCH]: 'church', [BARN]: 'barn', [LANDMARK]: 'town hall', [TWIN]: 'cathedral', [CATHEDRAL_VISBY]: 'cathedral', [OPERA]: 'opera house', [SOBOR]: 'cathedral', [ST_PETER]: 'church', [DOM]: 'cathedral', [ACADEMY]: 'academy', [LIBRARY]: 'library' };
const largestChurch = (data: MapData) => data.buildings.filter(b => b[0] === CHURCH).map(b => measure(b).box).reduce((a, b) => Math.max(a, b.area), 0);
/** The walls and roof of one building of the detailed town. */
function raise(tri: Tri, building: number[], m: Built, largest: () => number) {
  const s = style(), [kind, , tint] = building, { p, box: b, rand, y, h, low, pitched, roof, lid } = m, ground = groundHeight(b.x, b.z);
  if (kind === LANDMARK) { townHall(tri, b.x, y, b.z); return; }
  if (kind === CATHEDRAL_VISBY) { visbyCathedral(tri, b.x, y, b.z, b.angle, b.w, b.d); return; }
  if (kind >= OPERA) { SIGHTS[kind](tri, b.x, y, b.z, b.angle, b.w, b.d); return; }
  if (kind === TWIN) { twinTowers(tri, b.x, y, b.z, b.angle, b.w, b.d); return; }
  if (kind === CHURCH && b.area > 120) { church(tri, b.x, y, b.z, b.angle, Math.min(2.1, b.d / 12), region.id === 'lofoten' && b.area === largest() ? CATHEDRAL.wall : undefined); return; }
  const wall = tint >= 0 ? tint : kind === BIG ? s.big[Math.floor(rand * 4)] : kind === SMALL || ground < 1.6 ? [...s.sheds, s.sheds[0], s.walls[3]][Math.floor(rand * 4)] : s.walls[Math.floor(rand * 8)];
  p.forEach((a, i) => { const c = p[(i + 1) % p.length]; quad(tri, [a[0], low, a[1]], [c[0], low, c[1]], [c[0], y + h, c[1]], [a[0], y + h, a[1]], wall); });
  if (pitched) {
    const a = b.angle * Math.PI / 180, sn = Math.sin(a), c = Math.cos(a), top = y + h + b.w * 0.65, P = (u: number, up: number, v: number): V => [b.x + u * b.w * c + v * b.d * sn, up, b.z - u * b.w * sn + v * b.d * c];
    const face = outward(tri, b.x, y + h, b.z);
    for (const e of [-1, 1]) { quad(face, P(e, y + h, -1), P(0, top, -1), P(0, top, 1), P(e, y + h, 1), roof); face([...P(-1, y + h, e), ...P(1, y + h, e), ...P(0, top, e)], wall); }
  } else cap(tri, p, y + h, lid);
}
export function buildTown(data: MapData, material: THREE.Material) {
  const T = data.town, builders = new Map<string, Builder>();
  const pick = (x: number, z: number, large: boolean) => {
    const key = `${Math.floor((x - T.x) / 1250)},${Math.floor((z - T.z) / 1250)},${large ? 1 : 0}`;
    let b = builders.get(key);
    if (!b) builders.set(key, b = new Builder(T.x, T.z));
    return b.tri;
  };
  const points = (r: number[]) => { const p: number[][] = []; for (let i = 0; i < r.length; i += 2) p.push([r[i] / 10, r[i + 1] / 10]); return p; };
  let most: number | null = null;
  const largest = () => most ??= largestChurch(data);
  for (const building of data.buildings) {
    const m = measure(building), kind = building[0];
    raise(pick(m.box.x, m.box.z, m.size > 350 || m.h > 11 || kind === CHURCH || kind >= TWIN), building, m, largest);
  }
  for (const r of data.streets) for (const q of ribbon(r)) strip(pick(q[0], q[1], false), q, 2.6, (x, z) => Math.max(groundHeight(x, z), 1.2) + 0.6, ASPHALT[2]);
  for (const [closed, ...r] of data.piers) {
    const p = points(r), tri = pick(p[0][0], p[0][1], false);
    if (closed && p.length > 3) { const ring = p.slice(0, -1); cap(tri, ring, 1.7, QUAY); ring.forEach((a, i) => { const c = ring[(i + 1) % ring.length]; quad(tri, [a[0], -2, a[1]], [c[0], -2, c[1]], [c[0], 1.7, c[1]], [a[0], 1.7, a[1]], QUAY); }); }
    else for (const q of ribbon(p.flat())) strip(tri, q, 1.8, () => 1.5, WOOD);
  }
  if (region.id === 'lofoten') {
    // Svolvaergeita: a rock pillar with two horns above the town
    const tri = pick(GEITA.x, GEITA.z, true), foot = groundHeight(GEITA.x, GEITA.z) - 15, top = Math.max(GEITA.top, foot + 55), at = (k: number, r: number, y: number): V => [GEITA.x + Math.cos(k * 1.257) * r, y, GEITA.z + Math.sin(k * 1.257) * r * 0.7];
    for (let k = 0; k < 5; k++) quad(tri, at(k, 34, foot), at(k + 1, 34, foot), at(k + 1, 11, top - 14), at(k, 11, top - 14), [0x5f6474, 0x6b7080, 0x555a6b][k % 3]);
    for (const [e, h] of [[-1, 0], [1, -3]]) spire(tri, GEITA.x + e * 6, top - 16, GEITA.z, 5.5, 16 + h, 0x6b7080);
  }
  // The old town wall: its line is real, its height and the spacing of its towers are estimated.
  let since = 0;
  for (const r of data.walls ?? []) for (const q of ribbon(points(r).flat())) {
    const tri = pick(q[0], q[1], true), dx = q[4] - q[0], dz = q[5] - q[1], l = Math.hypot(dx, dz) || 1, nx = dz / l * 1.1, nz = -dx / l * 1.1, y0 = stand(q[0], q[1]), y1 = stand(q[4], q[5]);
    const at = (e: 0 | 1, s: number, up: number): V => [(e ? q[4] : q[0]) + nx * s, (e ? y1 : y0) + up, (e ? q[5] : q[1]) + nz * s];
    for (const s of [-1, 1]) quad(tri, at(0, s, -2), at(1, s, -2), at(1, s, 8.5), at(0, s, 8.5), s > 0 ? 0xb3a88e : 0xa2977f);
    quad(tri, at(0, -1, 8.5), at(1, -1, 8.5), at(1, 1, 8.5), at(0, 1, 8.5), 0x8d846f);
    since += l;
    if (since > 95) { since = 0; gabled(tri, q[4], y1, q[5], Math.atan2(dx, dz) * DEG, 3.4, 16, 3.4, 0xb8ad93, 0x8d846f, 0, 2); }
  }
  const group = new THREE.Group();
  for (const [key, b] of builders) {
    const [i, j, large] = key.split(',').map(Number), mesh = new THREE.Mesh(b.geometry(), material);
    mesh.userData = { x: (i + 0.5) * 1250, z: (j + 0.5) * 1250, large: large === 1 };
    group.add(mesh);
  }
  return group;
}
/** A straight or tapering tower with any number of sides. */
function shaft(tri: Tri, x: number, y: number, z: number, r: number, h: number, hex: number, r2 = r, sides = 8, lid = hex, turn = 0) {
  tri = outward(tri, x, y + h * 0.4, z);
  const P = (n: number, q: number, up: number): V => [x + Math.sin((n + 0.5) / sides * Math.PI * 2 + turn) * q, y + up, z + Math.cos((n + 0.5) / sides * Math.PI * 2 + turn) * q];
  for (let n = 0; n < sides; n++) { quad(tri, P(n, r, 0), P(n + 1, r, 0), P(n + 1, r2, h), P(n, r2, h), hex); if (r2 > 0.1) tri([...P(n, r2, h), ...P(n + 1, r2, h), x, y + h, z], lid); }
}
/** From the known shape and height of each building, simplified. */
const SIGHTS: Record<number, (tri: Tri, x: number, y: number, z: number, angle: number, w: number, d: number) => void> = {
  // The rounded front of the theatre faces the park; the stage house stands behind it.
  [OPERA](tri, x, y, z, angle, w, d) {
    const a = angle / DEG, at = (v: number): [number, number] => [x + v * Math.sin(a), z + v * Math.cos(a)], wall = 0xe4d3a8, roof = 0x5f6f70;
    gabled(tri, x, y, z, angle, w * 0.8, 17, d * 0.86, wall, roof, 0.15);
    const [hx, hz] = at(d * 0.25), [sx, sz] = at(-d * 0.45);
    shaft(tri, hx, y, hz, w * 0.95, 14, wall, w * 0.95, 14, 0xb9a57c); shaft(tri, hx, y + 14, hz, w * 0.72, 9, wall, w * 0.7, 14, roof); shaft(tri, hx, y + 23, hz, w * 0.72, 8, roof, w * 0.2, 14);
    gabled(tri, sx, y, sz, angle, w * 0.5, 27, d * 0.26, wall, roof, 0.4);
  },
  [SOBOR](tri, x, y, z, angle, w, d) {
    const west = Math.sin(angle / DEG) > 0 ? -1 : 1, a = angle / DEG, at = (u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)], wall = 0xeeeae0, roof = 0x6f7c84;
    gabled(tri, x, y, z, angle, w * 0.62, 18, d * 0.9, wall, roof, 0.3);
    const [cx, cz] = at(0, -west * d * 0.3), [tx, tz] = at(0, west * d * 0.78);
    gabled(tri, cx, y, cz, angle + 90, w * 0.45, 18, w * 0.95, wall, roof, 0.3);
    shaft(tri, cx, y + 18, cz, 8, 12, wall, 8, 10); dome(tri, cx, y + 30, cz, 8.5, roof);
    gabled(tri, tx, y, tz, angle, 6, 30, 6, wall, roof, 0); gabled(tri, tx, y + 30, tz, angle, 4.6, 16, 4.6, wall, roof, 0, 0);
    shaft(tri, tx, y + 46, tz, 3.4, 8, wall); dome(tri, tx, y + 54, tz, 3.8, 0xd9ab3f); spire(tri, tx, y + 62, tz, 0.5, 10, 0xd9ab3f);
  },
  // 123 m: three open galleries, each under its own dark cap
  [ST_PETER](tri, x, y, z, angle, w, d) {
    const west = Math.sin(angle / DEG) > 0 ? -1 : 1, a = angle / DEG, tx = x + west * d * 0.86 * Math.sin(a), tz = z + west * d * 0.86 * Math.cos(a), brick = 0xa0573f, dark = 0x3c4a45;
    gabled(tri, x, y, z, angle, w * 0.9, 14, d * 0.92, brick, 0x8f4c3a, 0.35); gabled(tri, x, y, z, angle, w * 0.45, 24, d * 0.9, brick, 0x8f4c3a, 1);
    gabled(tri, tx, y, tz, angle, 7.5, 45, 7.5, brick, dark, 0);
    let up = y + 45;
    for (const [r, wall, cap] of [[6.6, 9, 9], [5, 8, 8], [3.4, 7, 7]] as const) { shaft(tri, tx, up, tz, r, wall, dark, r); shaft(tri, tx, up + wall, tz, r * 1.12, cap, 0x4c5d55, r * 0.6); up += wall + cap; }
    shaft(tri, tx, up, tz, 2, 30, dark, 0.1);
  },
  // Riga's cathedral, 90 m: a square brick tower under a stepped, rounded cap
  [DOM](tri, x, y, z, angle, w, d) {
    const west = Math.sin(angle / DEG) > 0 ? -1 : 1, a = angle / DEG, tx = x + west * d * 0.62 * Math.sin(a), tz = z + west * d * 0.62 * Math.cos(a), brick = 0xa65f45, dark = 0x3f4a48;
    gabled(tri, x, y, z, angle, Math.min(w * 0.6, 14), 20, d * 0.8, brick, 0x8f4c3a, 1); gabled(tri, x, y, z, angle + 90, 9, 20, Math.min(w * 0.75, 20), brick, 0x8f4c3a, 1);
    gabled(tri, tx, y, tz, angle, 8, 46, 8, brick, dark, 0); shaft(tri, tx, y + 46, tz, 8.4, 9, dark, 5); shaft(tri, tx, y + 55, tz, 4.6, 8, dark); dome(tri, tx, y + 63, tz, 5, dark); spire(tri, tx, y + 74, tz, 0.8, 16, dark);
  },
  // The Academy of Sciences, 108 m, in steps
  [ACADEMY](tri, x, y, z, angle, w, d) {
    const wall = 0xb79f80, trim = 0xa58b6c;
    gabled(tri, x, y, z, angle, Math.min(w, 34), 26, Math.min(d, 38), wall, trim, 0); gabled(tri, x, y, z, angle, 15, 58, 15, wall, trim, 0); gabled(tri, x, y, z, angle, 11, 74, 11, wall, trim, 0); gabled(tri, x, y, z, angle, 7.5, 86, 7.5, wall, trim, 0);
    for (const u of [-1, 1]) for (const v of [-1, 1]) shaft(tri, x + u * 11, y + 58, z + v * 11, 1.5, 10, trim, 0.1, 4);
    shaft(tri, x, y + 86, z, 2.2, 22, trim, 0.2, 6);
  },
  // The National Library: a hill of glass, 68 m high, steep on one side
  [LIBRARY](tri, x, y, z, angle, w, d) {
    tri = outward(tri, x, y + 15, z);
    const a = angle / DEG, P = (u: number, up: number, v: number): V => [x + u * w * Math.cos(a) + v * d * Math.sin(a), y + up, z - u * w * Math.sin(a) + v * d * Math.cos(a)], glass = 0x93a5ad, light = 0xb4c3c8, line = [[-1, 8], [-0.25, 60], [0, 68], [0.12, 60], [1, 12]] as const;
    for (let i = 1; i < line.length; i++) { const [v, h] = line[i - 1], [V1, h1] = line[i]; quad(tri, P(-0.9, h, v), P(0.9, h, v), P(0.9, h1, V1), P(-0.9, h1, V1), i % 2 ? light : glass); for (const e of [-0.9, 0.9]) quad(tri, P(e, -1, v), P(e, -1, V1), P(e, h1, V1), P(e, h, v), glass); }
    for (const [v, h] of [line[0], line[4]]) quad(tri, P(-0.9, -1, v), P(0.9, -1, v), P(0.9, h, v), P(-0.9, h, v), glass);
  },
};
/** Visby's cathedral: a tall roof, one broad tower in the west and two slim ones in the east, all with dark wooden caps. */
function visbyCathedral(tri: Tri, x: number, y: number, z: number, angle: number, w: number, d: number) {
  const wall = 0xe6dfcc, dark = 0x2f3236, west = Math.sin(angle / DEG) > 0 ? -1 : 1, a = angle / DEG;
  const at = (u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
  gabled(tri, x, y, z, angle, w * 0.72, 13, d * 0.82, wall, 0x8a4a38, 1);
  const tower = (u: number, v: number, r: number, h: number) => { const [tx, tz] = at(u, v); gabled(tri, tx, y, tz, angle, r, h, r, wall, dark, 0); dome(tri, tx, y + h, tz, r * 1.05, dark); };
  tower(0, west * d * 0.84, 4.6, 32);
  for (const e of [-1, 1]) tower(e * w * 0.5, -west * d * 0.5, 2.5, 30);
}
/** Ivano-Frankivsk's Cathedral of the Holy Resurrection: a long nave with two towers at its western end. */
function twinTowers(tri: Tri, x: number, y: number, z: number, angle: number, w: number, d: number) {
  const wall = 0xe6dcc0, roof = 0x4d7a62, west = Math.sin(angle / DEG) > 0 ? -1 : 1, a = angle / DEG;
  const at = (u: number, v: number): [number, number] => [x + u * Math.cos(a) + v * Math.sin(a), z - u * Math.sin(a) + v * Math.cos(a)];
  gabled(tri, x, y, z, angle, w * 0.72, 15, d, wall, roof, 0.7);
  gabled(tri, x, y, z, angle + 90, d * 0.25, 14, w, wall, roof, 0.7);
  for (const e of [-1, 1]) {
    const [tx, tz] = at(e * (w - 3.6), west * (d - 3.6));
    gabled(tri, tx, y, tz, angle, 3.6, 26, 3.6, wall, roof, 0);
    dome(tri, tx, y + 26, tz, 3.2, roof);
  }
}
/** Ivano-Frankivsk's town hall: a star-shaped block with a tall stepped tower and a gold dome, 49.5 m high. */
function townHall(tri: Tri, x: number, y: number, z: number) {
  const wall = 0xd8c9a4, trim = 0xb9a57c;
  for (const a of [0, 45, 90, 135]) gabled(tri, x, y, z, a, 6, 10, 13, wall, 0x7a7d82, 0);
  gabled(tri, x, y, z, 0, 7.5, 18, 7.5, wall, trim, 0);
  gabled(tri, x, y, z, 45, 5.5, 32, 5.5, wall, trim, 0);
  gabled(tri, x, y, z, 0, 4, 38, 4, trim, trim, 0);
  dome(tri, x, y + 38, z, 4.2);
}
const area = (p: number[][]) => p.reduce((n, q, i) => { const r = p[(i + 1) % p.length]; return n + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
