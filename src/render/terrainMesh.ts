import { NIGHT } from '../sim/longNight';
import { SITES } from '../sim/strike';
import * as THREE from 'three';
import type { Vec3 } from '../sim/math';
import { CELL, FIELD, STATION, beside, groundHeight, hash2, heightSample, noise, onRunway, region } from '../sim/terrain';
import { type Cover, REST, ROCK } from './cover';
import type { Surface } from './fire';
import { layGround } from './ground';
import type { RealMap } from './realMap';
import { PALETTE } from './style';

const TILE = 10000, RANGE = 6;
const LODS = [{ until: 13000, cells: 64 }, { until: 32000, cells: 32 }, { until: Infinity, cells: 16 }];
/** With soft light the full shape stays up to 32 km. Roads and rivers still get simpler where they did. */
const WIDE = [64, 64, 32];
interface Tile { mesh: THREE.Mesh | null; lod: number; wide: boolean }

/** Terrain tiles around the camera, rebuilt a few per frame as detail changes. */
export class TerrainMesh {
  readonly group = new THREE.Group();
  private tiles = new Map<string, Tile>();
  private material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

  /** `water` draws open lakes and rivers. */
  constructor(private water: THREE.Material) {}
  /** Real roads and buildings, where this region has them. */
  map: RealMap | null = null;
  /** What really grows there, where this region has it. Without it, woods and fields are placed by rule. */
  cover: Cover | null = null;
  /** Soft light, a finer surface and the full shape further out. Off in the retro picture. */
  wide = false;
  /** Make the maps that the soft light needs. */
  lay() { layGround(estimate, (x, z) => (noise(x / 640, z / 640) + noise(x / 210 + 50, z / 210)) / 2); }

  /** `spot` is a place seen through the target camera: its ground is always shown in full detail. */
  update(cam: Vec3, budget = 2, spot: Vec3 | null = null) {
    const sx = spot && Math.floor(spot.x / TILE), sz = spot && Math.floor(spot.z / TILE);
    this.map?.update(this.group, this.material, cam, budget);
    this.cover?.update(this.group, cam, budget);
    const cx = Math.floor(cam.x / TILE), cz = Math.floor(cam.z / TILE);
    const jobs: { key: string; tx: number; tz: number; lod: number; d: number }[] = [];
    for (let tx = cx - RANGE; tx <= cx + RANGE; tx++) for (let tz = cz - RANGE; tz <= cz + RANGE; tz++) {
      const key = `${tx},${tz}`, tile = this.tiles.get(key);
      const d = Math.hypot((tx + 0.5) * TILE - cam.x, (tz + 0.5) * TILE - cam.z);
      let lod = LODS.findIndex(l => d < l.until);
      // Hysteresis: keep the finer mesh a little longer to avoid flip-flopping.
      if (tile && tile.lod < lod && d < LODS[tile.lod].until + 1500) lod = tile.lod;
      if (this.map?.fine(tx, tz, cam) || (tx === sx && tz === sz)) lod = 0;
      if (!tile || tile.lod !== lod || tile.wide !== this.wide) jobs.push({ key, tx, tz, lod, d });
    }
    jobs.sort((a, b) => a.d - b.d);
    for (const j of jobs.slice(0, budget)) {
      this.drop(j.key);
      const geometry = build(j.tx, j.tz, j.lod, this.map, this.cover, this.wide);
      const mesh = geometry ? new THREE.Mesh(geometry, [this.cover?.material ?? this.material, this.water]) : null;
      // The ground catches shadows; its own come from the map of the mountains.
      if (mesh) { mesh.receiveShadow = true; this.group.add(mesh); }
      this.tiles.set(j.key, { mesh, lod: j.lod, wide: this.wide });
    }
    for (const [key, tile] of this.tiles) {
      const [tx, tz] = key.split(',').map(Number);
      if (Math.max(Math.abs(tx - cx), Math.abs(tz - cz)) > RANGE + 1) { this.drop(key); this.tiles.delete(key); }
      else tile.mesh?.position.set(tx * TILE - cam.x, -cam.y, tz * TILE - cam.z);
    }
  }
  /** What a round strikes at a point: whatever is drawn there. */
  surface(x: number, z: number): Surface {
    const y = groundHeight(x, z);
    if (y <= 0) return 'water';
    // Lakes and rivers are frozen in winter.
    if (this.map?.waters?.at(x, z)) return region.winter ? 'snow' : 'water';
    if (onRunway(x, z)) return 'rock';
    const kind = this.cover?.kind(x, z) ?? REST;
    if (region.winter) return 'snow';
    if (kind !== REST) return kind !== ROCK ? 'earth' : this.cover!.shade(x, z) ? 'snow' : 'rock';
    const a = groundHeight(x + CELL, z), b = groundHeight(x, z + CELL), hex = estimate(x, z, y, (Math.max(y, a, b) - Math.min(y, a, b)) / CELL, 0.5);
    return PALETTE.snow.includes(hex) ? 'snow' : PALETTE.rock.includes(hex) ? 'rock' : 'earth';
  }
  /** Forget every tile, for when the region changes. */
  clear() { this.map?.dispose(); this.map = null; this.cover?.dispose(this.group); this.cover = null; for (const key of [...this.tiles.keys()]) this.drop(key); this.tiles.clear(); }
  private drop(key: string) {
    const mesh = this.tiles.get(key)?.mesh;
    if (mesh) { this.group.remove(mesh); mesh.geometry.dispose(); }
  }
}

const color = new THREE.Color();
const pick = (list: number[], r: number) => list[Math.floor(r * list.length)];

/** Beech and spruce cover the slopes up to the tree line; flat land is mostly farmed. */
const forested = (x: number, z: number, y: number, slope: number) =>
  y < 1480 + noise(x / 900, z / 900) * 160 && slope < 1.1 && (slope > 0.15 || noise(x / 2300 + 9, z / 2300) > 0.68);

/** Pine woods on Gotland, placed by rule like all other woods. */
const pines = (x: number, z: number) => noise(x / 1900 + 9, z / 1900) + noise(x / 600, z / 600 + 30) * 0.3 > 0.66;

/** Ground colour at a point, estimated from height and slope. The land cover map is painted over it. */
function estimate(x: number, z: number, y: number, slope: number, r: number) {
  if (region.id === 'lofoten') {
    return y < 3 ? PALETTE.shore : slope > 0.85 ? pick(PALETTE.rock, r)
      : y > 520 + r * 180 ? pick(PALETTE.snow, r) : y > 330 || slope > 0.55 ? pick(PALETTE.rock, r)
      : y > 110 ? pick(PALETTE.heath, r) : pick(PALETTE.grass, r);
  }
  if (region.winter) return y > 420 + r * 60 ? pick(PALETTE.snow, r) : pines(x, z) ? 0x66776f : pick(PALETTE.snow, r);
  if (region.id === 'gotland' || region.id === 'baltic') {
    // Low limestone island: pale shores, pine woods and farmland in between
    if (y < 2.5) return PALETTE.limestone;
    if (pines(x, z)) return pick(PALETTE.pinewood, r);
    return pick(PALETTE.fields, hash2(Math.floor((x + 310) / 520), Math.floor((z + 205) / 360)));
  }
  if (forested(x, z, y, slope)) return pick(y > 950 ? PALETTE.spruce : PALETTE.beech, r);
  if (y > 1300) return slope > 0.9 ? pick(PALETTE.rock, r) : pick(PALETTE.meadow, r);
  // The offset keeps field borders off the tile borders, where they would line up into one long straight seam.
  return pick(PALETTE.fields, hash2(Math.floor((x + 310) / 620), Math.floor((z + 205) / 410)));
}

function build(tx: number, tz: number, lod: number, map: RealMap | null, cover: Cover | null, wide: boolean) {
  const cells = wide ? WIDE[lod] : LODS[lod].cells;
  const size = TILE / cells, ox = tx * TILE, oz = tz * TILE, n = cells + 1;
  const h = new Float32Array(n * n);
  let top = -1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    top = Math.max(top, h[j * n + i] = heightSample(ox + i * size, oz + j * size));
  }
  if (top <= 0) return null;
  const pos: number[] = [], col: number[] = [], land: number[] = [];
  const paint = (p: number[], hex: number, own: number) => {
    pos.push(...p); color.setHex(hex); land.push(own, own, own);
    for (let k = 0; k < 3; k++) col.push(color.r, color.g, color.b);
  };
  /** Bare ground takes its colour from the land cover map; everything standing on it keeps its own. */
  const soil = (p: number[], hex: number) => paint(p, hex, 1), tri = (p: number[], hex: number) => paint(p, hex, 0);
  const face = (i0: number, j0: number, i1: number, j1: number, i2: number, j2: number) => {
    const a = h[j0 * n + i0], b = h[j1 * n + i1], c = h[j2 * n + i2];
    if (Math.max(a, b, c) <= 0) return;
    const mean = (a + b + c) / 3, slope = (Math.max(a, b, c) - Math.min(a, b, c)) / size;
    const r = hash2(tx * 977 + i0 * 3 + i1, tz * 991 + j0 * 3 + j2);
    const cx = ox + (i0 + i1 + i2) / 3 * size, cz = oz + (j0 + j1 + j2) / 3 * size;
    // Low ground with buildings on it is town, not beach.
    const hex = !cover && (mean < 6 || !region.sea) && map?.builtUp(cx, cz) ? pick(PALETTE.town, r) : estimate(cx, cz, mean, slope, r);
    soil([i0 * size, a, j0 * size, i1 * size, b, j1 * size, i2 * size, c, j2 * size], hex);
  };
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    face(i, j, i, j + 1, i + 1, j);
    face(i + 1, j, i, j + 1, i + 1, j + 1);
  }
  // Skirts hide the cracks between neighbouring detail levels.
  for (let k = 0; k < cells; k++) for (const [a, b] of [
    [[k, 0], [k + 1, 0]], [[k, cells], [k + 1, cells]], [[0, k], [0, k + 1]], [[cells, k], [cells, k + 1]],
  ]) {
    const ha = h[a[1] * n + a[0]], hb = h[b[1] * n + b[0]];
    if (Math.max(ha, hb) <= 0) continue;
    const drop = size * 0.25, A = [a[0] * size, ha, a[1] * size], B = [b[0] * size, hb, b[1] * size];
    soil([...A, ...B, A[0], ha - drop, A[2]], PALETTE.rock[0]);
    soil([...B, B[0], hb - drop, B[2], A[0], ha - drop, A[2]], PALETTE.rock[0]);
  }
  // Open water is drawn by its own material, so it goes last. Ice is ground like any other.
  const wet: number[] = [];
  map?.fill(tx, tz, lod, size, tri, region.winter ? tri : p => { wet.push(...p); });
  // Where the land cover is known, the trees are planted with it.
  if (lod === 0 && !cover) scatter(tx, tz, tri, map);
  const dry = pos.length / 3;
  for (let i = 0; i < wet.length; i += 9) tri(wet.slice(i, i + 9), 0);
  const g = new THREE.BufferGeometry();
  g.addGroup(0, dry, 0);
  if (wet.length) g.addGroup(dry, wet.length / 3, 1);
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (cover) g.setAttribute('ground', new THREE.BufferAttribute(new Uint8Array(land), 1));
  g.computeVertexNormals();
  return g;
}

/** Pines and cabins: small known sizes that make speed and height readable. */
function scatter(tx: number, tz: number, tri: (p: number[], hex: number) => void, map: RealMap | null) {
  const coast = region.id === 'lofoten', gotland = ['gotland', 'baltic', 'lapland'].includes(region.id), tries = coast ? 900 : 3200;
  for (let k = 0; k < tries; k++) {
    const x = hash2(tx * 7919 + k, tz * 104729) * TILE, z = hash2(tx * 104729, tz * 7919 + k) * TILE;
    const wx = tx * TILE + x, wz = tz * TILE + z;
    if (Math.abs(wx) < 420 && Math.abs(wz) < 2300) continue;
    if (region.station && Math.hypot(wx - STATION.x, wz - STATION.z) < 450) continue;
    if (region.id === 'carpathians' && ( SITES.some(t => Math.hypot(wx - t.main[0], wz - t.main[1]) < 700 || Math.hypot(wx - t.second[0], wz - t.second[1]) < 320))) continue;
    if (region.id === 'lapland' && (Math.hypot(wx - NIGHT.station.x, wz - NIGHT.station.z) < 130 || beside(wx, wz))) continue;
    const y = groundHeight(wx, wz);
    const slope = Math.hypot(groundHeight(wx + 80, wz) - y, groundHeight(wx, wz + 80) - y) / 80;
    if (gotland && y < 3) continue;
    const wood = gotland ? pines(wx, wz) : !coast && forested(wx, wz, y, slope);
    if (coast ? y < 3 || y > 230 || slope > 0.7 : !wood && k % 7) continue;
    if (map?.occupied(wx, wz) || map?.waters?.wet(wx, wz)) continue;
    // Houses gather in loose villages on low ground.
    if (coast ? !map && k % 4 === 0 && y < 40 : !wood) {
      if (map) continue;
      if (!coast && (y > 900 || noise(wx / 1500, wz / 1500 + 40) < 0.6)) continue;
      box(tri, x, y - 1, z, 7, 6, 11, PALETTE.cabins[k % 3], PALETTE.roof);
    } else {
      const s = 6, t = y + 13 + (k % 5) * 2, b = y - 1;
      const c = [[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]];
      for (let e = 0; e < 4; e++) {
        const p = c[e], q = c[(e + 1) % 4];
        tri([p[0], b, p[1], x, t, z, q[0], b, q[1]], coast || gotland || y > 950 ? PALETTE.pine : PALETTE.beechTree);
      }
    }
  }
}

function box(tri: (p: number[], hex: number) => void, x: number, y: number, z: number, w: number, h: number, d: number, wall: number, roof: number) {
  const quad = (a: number[], b: number[], c: number[], e: number[], hex: number) => { tri([...a, ...b, ...c], hex); tri([...a, ...c, ...e], hex); };
  const P = (sx: number, sy: number, sz: number) => [x + sx * w, y + sy, z + sz * d];
  quad(P(-1, 0, -1), P(-1, h, -1), P(-1, h, 1), P(-1, 0, 1), wall);
  quad(P(1, 0, -1), P(1, h, -1), P(1, h, 1), P(1, 0, 1), wall);
  for (const s of [-1, 1]) {
    quad(P(-1, 0, s), P(1, 0, s), P(1, h, s), P(-1, h, s), wall);
    tri([...P(-1, h, s), ...P(1, h, s), ...P(0, h * 1.8, s)], wall);
    quad(P(s, h, -1), P(0, h * 1.8, -1), P(0, h * 1.8, 1), P(s, h, 1), roof);
  }
}

/** Lights of the airfield at night or under cloud: white edges, green and red ends, blue taxiways, and a line that leads in. */
export function airfieldLamps(): number[] {
  const out: number[] = [], y = FIELD.elevation + 1.5, W = FIELD.halfWidth, L = FIELD.halfLength, put = (x: number, z: number, c: [number, number, number], size: number, up = 0) => out.push(x, y + up, z, ...c, size);
  for (let z = -L; z <= L; z += 50) for (const s of [-1, 1]) put(s * (W + 3), z, [1, 0.88, 0.62], 2.4);
  for (const e of [-1, 1]) {
    for (let x = -W; x <= W; x += 4) put(x, e * (L + 6), [0.2, 1, 0.45], 2.6);
    // Never under the ground where the approach crosses a rise.
    for (let i = 1; i <= 15; i++) for (const s of i === 5 || i === 10 ? [-4, -3, -2, -1, 0, 1, 2, 3, 4] : [-1, 0, 1]) { const x = s * 4, z = e * (L + 6 + i * 55); put(x, z, [1, 0.95, 0.85], 2.8, Math.max(0, groundHeight(x, z) + 1.5 - y)); }
  }
  for (let z = -200; z <= 1200; z += 60) for (const s of [-1, 1]) put(170 + s * 13, z, [0.25, 0.45, 1], 1.3);
  for (let i = 0; i < 4; i++) put(352, 320 + i * 120, [1, 0.75, 0.42], 5, 8);
  put(300, 150, [1, 0.3, 0.2], 3, 36);
  if (region.road) {
    const o = region.road, sin = Math.sin(o.lie), cos = Math.cos(o.lie), lamp = (a: number, r: number, c: [number, number, number], size: number) => { const x = o.x + a * sin + r * cos, z = o.z - a * cos + r * sin; put(x, z, c, size, Math.max(o.elevation, groundHeight(x, z)) + 1.5 - y); };
    for (let a = -o.halfLength; a <= o.halfLength; a += 50) for (const e of [-1, 1]) lamp(a, e * (o.halfWidth + 2), [1, 0.88, 0.62], 2.2);
    for (const e of [-1, 1]) { for (let r = -o.halfWidth; r <= o.halfWidth; r += 4) lamp(e * (o.halfLength + 6), r, [0.2, 1, 0.45], 2.4); for (let i = 1; i <= 8; i++) for (const r of [-3, 3]) lamp(e * (o.halfLength + 6 + i * 60), r, [1, 0.95, 0.85], 2.4); }
  }
  return out;
}
