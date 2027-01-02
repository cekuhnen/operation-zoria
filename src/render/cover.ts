import * as THREE from 'three';
import { NIGHT } from '../sim/longNight';
import { SITES } from '../sim/strike';
import { STATION, type Region, beside, groundHeight, hash2, region } from '../sim/terrain';
import { type Reach, FineTrees, type Grove, resize, shadowOf, sortOf } from './fineTrees';
import type { Gap } from './clearings';
import { GROUND, GROUND_HEAD } from './ground';
import { sunlit } from './light';
import type { RealMap } from './realMap';
import { PALETTE } from './style';

/** Made by tools/build-cover.mjs from OpenStreetMap: for every 25 m square one byte with kind * 32 + shade, then one with the distance to the next border. */
export const REST = 0, WOOD = 1, FIELD = 2, MEADOW = 3, SCRUB = 4, WET = 5, ROCK = 6;
export const NEEDLE = 1;
const SIDE = 8000, CELL = 25, EDGE_STEP = 3, HALF = 100000;

/** Typical colours of each kind of land; the map records what grows where, not how it looks. */
const COLOURS: Record<Region['id'], { wood: number[]; fields: number[]; meadow: number; scrub: number[]; wet: number; rock: number[]; town: number; shore: number }> = {
  carpathians: { wood: [0x4f6236, 0x34503c, 0x42593a], fields: PALETTE.fields, meadow: 0x7f8a52, scrub: [0x6b7444, 0x6f7a42, 0x7d7548], wet: 0x667a58, rock: [PALETTE.rock[0], PALETTE.snow[0]], town: PALETTE.town[1], shore: PALETTE.shore },
  lofoten: { wood: [0x4a6438, 0x2f4a3a, 0x3f5a38], fields: [0x7d8f4c, 0x6f8746, 0x8a9550, 0x758a4a], meadow: 0x687d45, scrub: [0x62713f, 0x62713f, 0x7a6f48], wet: 0x77754c, rock: [PALETTE.rock[0], PALETTE.snow[1]], town: PALETTE.town[1], shore: PALETTE.shore },
  gotland: { wood: [0x54693c, 0x3f5a40, 0x48603e], fields: PALETTE.fields, meadow: 0x87905a, scrub: [0x72794c, 0x6f7a42, 0x8a8558], wet: 0x6d7f5e, rock: [0xa8a390, PALETTE.snow[0]], town: PALETTE.town[1], shore: PALETTE.limestone },
  odesa: { wood: [0x55683a, 0x3f5a40, 0x4c6038], fields: [0xa3934f, 0x8f9a55, 0xb29c58, 0x7d6a45, 0x96904e, 0x6f8246], meadow: 0x97935c, scrub: [0x7d7f4c, 0x7a8748, 0x8a8558], wet: 0x747f56, rock: [0xb8ac88, PALETTE.snow[0]], town: 0x77725e, shore: 0xc0b48e },
  baltic: { wood: [0x4d663a, 0x37523c, 0x435c3a], fields: [0x8a9550, 0x6f8246, 0xa39a56, 0x5f7a42, 0x7d7348, 0x7a8f4c], meadow: 0x7a8a50, scrub: [0x68763f, 0x6f7a42, 0x7d7a50], wet: 0x747a50, rock: [0xc2b898, PALETTE.snow[0]], town: PALETTE.town[1], shore: 0xc2b898 },
  border: { wood: [0x55693a, 0x37523c, 0x48603a], fields: [0xb09c54, 0x8f9a50, 0x6b5a42, 0xa8a058, 0x74863f, 0x5c4e3c], meadow: 0x84904f, scrub: [0x6f7a42, 0x7a8748, 0x7d7a50], wet: 0x6f7d52, rock: [0xb8ac88, PALETTE.snow[0]], town: 0x7b7763, shore: 0xb3a884 },
  // Winter: snow lies on everything but the darkest woods.
  lapland: { wood: [0x8a9296, 0x5f7070, 0x747f82], fields: [0xe2e6ee, 0xdadfe9, 0xe6e9f0], meadow: 0xdde2eb, scrub: [0xb9c0c6, 0xc4cad0, 0xd0d5dd], wet: 0xced5df, rock: [0xc3cad8, PALETTE.snow[0]], town: 0xb9bdc4, shore: 0xced5df },
};
/** 256 colours as red, green, blue, and whether the map has a say here at all. */
export function palette(id: Region['id']) {
  const c = COLOURS[id], out = new Uint8Array(1024);
  const put = (i: number, hex: number, k = 1, on = 255) => { [hex >> 16 & 255, hex >> 8 & 255, hex & 255].forEach((v, n) => { out[i * 4 + n] = Math.min(255, v * k); }); out[i * 4 + 3] = on; };
  for (let s = 0; s < 32; s++) {
    // Without a say the ground keeps its colour by height; this one only shows where far squares blend.
    put(s, s === 1 ? c.town : s === 2 ? c.shore : c.meadow, 1, s === 1 || s === 2 ? 255 : 0);
    put(WOOD * 32 + s, c.wood[Math.min(s, 2)]);
    put(FIELD * 32 + s, c.fields[s % c.fields.length], 0.9 + hash2(s, 3) * 0.2);
    put(MEADOW * 32 + s, c.meadow);
    put(SCRUB * 32 + s, c.scrub[Math.min(s, 2)]);
    put(WET * 32 + s, c.wet);
    put(ROCK * 32 + s, c.rock[Math.min(s, 1)]);
    put(7 * 32 + s, c.meadow);
  }
  return out;
}

const HEAD = /* glsl */`
  varying vec2 vPlace; varying float vGround;
  uniform sampler2D coverNear, coverEdge, coverFar, coverColours;
  float coverHash(vec2 p) { p = mod(p, 1021.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float coverNoise(vec2 p) {
    vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f);
    return mix(mix(coverHash(i), coverHash(i + vec2(1, 0)), f.x), mix(coverHash(i + vec2(0, 1)), coverHash(i + 1.0), f.x), f.y);
  }
${GROUND_HEAD}
  vec3 landCover(vec3 base) {
    vec2 g = (vPlace + ${HALF}.0) / ${CELL}.0, a = dFdx(vPlace), b = dFdy(vPlace);
    // How many metres one pixel covers
    float foot = max(length(a), length(b));
    vec4 wide = texture2D(coverFar, g / ${SIDE}.0);
    vec3 far = mix(base, wide.rgb, wide.a);
    if (foot > 80.0) return far;
    // Each of the four squares around knows how far its border is. Blending those distances gives back the true, straight border.
    ivec2 at = ivec2(floor(g - 0.5)); vec2 f = fract(g - 0.5);
    int codes[4]; float w[4]; bool plain = true;
    for (int n = 0; n < 4; n++) {
      ivec2 o = ivec2(n & 1, n >> 1), t = clamp(at + o, ivec2(0), ivec2(${SIDE - 1}));
      codes[n] = int(texelFetch(coverNear, t, 0).r * 255.0 + 0.5);
      w[n] = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) * (texelFetch(coverEdge, t, 0).r * ${255 * EDGE_STEP}.0 + 0.5);
      if (codes[n] != codes[0]) plain = false;
    }
    int first = codes[0], second = codes[0]; float most = 1000.0, next = 0.0;
    if (!plain) {
      most = -1000.0; next = -1000.0;
      for (int n = 0; n < 4; n++) {
        float sum = 0.0;
        for (int m = 0; m < 4; m++) sum += codes[m] == codes[n] ? w[m] : -w[m];
        if (codes[n] == first) most = max(most, sum);
        else if (sum > most) { second = first; next = most; first = codes[n]; most = sum; }
        else if (sum > next) { second = codes[n]; next = sum; }
      }
    }
    vec4 p = texelFetch(coverColours, ivec2(first, 0), 0), q = texelFetch(coverColours, ivec2(second, 0), 0);
    vec3 c = mix(base, p.rgb, p.a);
    landKind = floor(float(first) / 32.0); landShade = float(first) - landKind * 32.0; landNear = 1.0 - smoothstep(35.0, 80.0, foot);
    float kind = landKind, other = floor(float(second) / 32.0), fine = 1.0 - smoothstep(4.0, 14.0, foot);
    // Tree crowns, and a little unevenness everywhere else
    c *= 1.0 + fine * (kind == 1.0 ? 0.34 : 0.1) * (coverNoise(vPlace / (kind == 1.0 ? 9.0 : 31.0)) - 0.5);
    if (kind == 1.0) c *= 1.0 + 0.3 * (coverNoise(vPlace / 70.0) - 0.5);
    if (!plain) {
      float edge = (most - next) * 0.5;
      // A strip of grass and bushes between two plots
      if ((kind == 2.0 || other == 2.0) && kind != 1.0 && kind != 0.0) c = mix(c, vec3(0.085, 0.115, 0.045), 0.75 * (1.0 - smoothstep(2.0, 2.0 + max(1.5, foot), edge)) * (1.0 - smoothstep(6.0, 18.0, foot)));
      else c = mix(mix(base, q.rgb, q.a), c, clamp(0.5 + edge / max(foot, 0.5), 0.5, 1.0));
    }
    return mix(c, far, smoothstep(35.0, 80.0, foot));
  }`;

/** What really grows on the ground: forests, fields, meadows, bogs and bare rock. */
export class Cover {
  private bare = new Uint8Array(SIDE * SIDE / 8);
  readonly codes: Uint8Array<ArrayBuffer>;
  private near: THREE.DataTexture;
  private edge: THREE.DataTexture;
  private far: THREE.DataTexture;
  private colours: THREE.DataTexture;
  private place = { value: new THREE.Vector2() };
  readonly material: THREE.MeshLambertMaterial;
  /** The large trees, which you see from far away, and the smaller ones between them, which end sooner. */
  private trees: Trees;
  private small: Trees;
  private fine = new FineTrees(!!region.winter, BLOCK, LARGE);

  constructor(file: Uint8Array<ArrayBuffer>, private map: RealMap | null) {
    if (file.length !== SIDE * SIDE * 2) throw new Error('The land cover file is missing or damaged');
    const colours = palette(region.id);
    const codes = this.codes = file.subarray(0, SIDE * SIDE);
    this.edge = new THREE.DataTexture(file.subarray(SIDE * SIDE), SIDE, SIDE, THREE.RedFormat);
    this.near = new THREE.DataTexture(codes, SIDE, SIDE, THREE.RedFormat);
    this.colours = new THREE.DataTexture(colours, 256, 1);
    this.colours.colorSpace = THREE.SRGBColorSpace;
    this.far = new THREE.DataTexture(blend(codes, colours), SIDE / 2, SIDE / 2);
    this.far.colorSpace = THREE.SRGBColorSpace;
    this.far.generateMipmaps = true;
    this.far.minFilter = THREE.LinearMipmapLinearFilter; this.far.magFilter = THREE.LinearFilter;
    this.far.anisotropy = 8;
    for (const t of [this.near, this.edge, this.colours, this.far]) t.needsUpdate = true;
    this.material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    this.material.onBeforeCompile = s => {
      sunlit(s);
      Object.assign(s.uniforms, { coverNear: { value: this.near }, coverEdge: { value: this.edge }, coverFar: { value: this.far }, coverColours: { value: this.colours }, coverEye: this.place }, GROUND);
      s.vertexShader = `attribute float ground; varying vec2 vPlace; varying float vGround; uniform vec2 coverEye;\n${s.vertexShader}`
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n vGround = ground; vPlace = (modelMatrix * vec4(position, 1.0)).xz + coverEye;');
      s.fragmentShader = `${HEAD}\n${s.fragmentShader}`.replace('#include <color_fragment>', '#include <color_fragment>\n vec3 land = landCover(groundOn > 0.5 ? groundTint() : diffuseColor.rgb); if (groundOn > 0.5) land = groundWork(land); if (vGround > 0.5) diffuseColor.rgb = land;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n if (groundOn > 0.5 && vGround > 0.5) normal = normalize((viewMatrix * vec4(groundUp, 0.0)).xyz);');
    };
    // No trees on roads and railways
    for (const [, ...r] of map ? [...map.data.roads, ...map.data.bridges] : []) for (let i = 2; i < r.length; i += 2) {
      const n = Math.max(1, Math.ceil(Math.hypot(r[i] - r[i - 2], r[i + 1] - r[i - 1]) / 12));
      for (let k = 0; k <= n; k++) { const at = this.index(r[i - 2] + (r[i] - r[i - 2]) * k / n, r[i - 1] + (r[i + 1] - r[i - 1]) * k / n); if (at >= 0) this.bare[at >> 3] |= 1 << (at & 7); }
    }
    this.trees = new Trees(this, map, LARGE, 'large'); this.small = new Trees(this, map, SMALL, 'small');
  }
  private index(x: number, z: number) {
    const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL);
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE ? -1 : j * SIDE + i;
  }
  /** Kind of land at a point: WOOD, FIELD and so on. */
  kind(x: number, z: number) { const i = this.index(x, z); return i < 0 ? REST : this.codes[i] >> 5; }
  shade(x: number, z: number) { const i = this.index(x, z); return i < 0 ? 0 : this.codes[i] & 31; }
  onRoad(x: number, z: number) { const i = this.index(x, z); return i >= 0 && (this.bare[i >> 3] >> (i & 7) & 1) === 1; }
  update(group: THREE.Group, cam: { x: number; y: number; z: number }, budget: number) {
    this.place.value.set(cam.x, cam.z); this.small.update(group, cam, budget); this.trees.update(group, cam, budget);
    this.fine.update(group, [...this.trees.groves(), ...this.small.groves()], this.trees.version + this.small.version, cam);
  }
  /** Grow finer trees near the camera, or let them go back to simple ones. */
  refine(wanted: boolean, dt: number) { this.fine.ease(wanted, dt); }
  /** Trees within these circles are gone. */
  fell(gaps: Gap[]) { for (const t of [this.trees, this.small, this.grown]) t?.fell(gaps); this.gaps = gaps; }
  /** The trees inside a circle, but none within `gaps`: what a blast there brings down. Only the rows it touches are worked out. */
  within(at: Gap, gaps: readonly Gap[]): Planted[] {
    const out: Planted[] = [], { x, z, r } = at;
    for (let i = Math.floor((x - r) / BLOCK); i <= Math.floor((x + r) / BLOCK); i++) for (let j = Math.floor((z - r) / BLOCK); j <= Math.floor((z + r) / BLOCK); j++) {
      // A tree may stand up to 8 m from the middle of its square.
      const from = Math.max(0, Math.floor((z - r - j * BLOCK) / CELL)), to = Math.min(ROWS, Math.floor((z + r - j * BLOCK) / CELL) + 1);
      for (const t of plant(this, this.map, i, j, from, to)) if (Math.hypot(t[0] - x, t[2] - z) < r && !gaps.some(g => (!g.young || t[6]) && Math.hypot(t[0] - g.x, t[2] - g.z) < g.r)) out.push(t);
    }
    return out;
  }
  private gaps: Gap[] = [];
  private grown: Trees | null = null;
  /** Woods around a far place, for the target camera alone. Nobody else sees them, so they stay hidden. */
  readonly distant = new THREE.Group();
  grove(group: THREE.Group, cam: { x: number; y: number; z: number }, at: { x: number; z: number } | null) {
    // Near you, the trees are there already.
    if (!at || Math.hypot(at.x - cam.x, at.z - cam.z) < SMALL.full) { this.grown?.dispose(this.distant); this.grown = null; return; }
    if (!this.grown) { this.grown = new Trees(this, this.map, GROVE, 'all'); this.grown.fell(this.gaps); this.distant.visible = false; group.add(this.distant); }
    this.grown.update(this.distant, cam, 1, at);
  }
  dispose(group: THREE.Group) { this.grown?.dispose(this.distant); group.remove(this.distant); for (const t of [this.trees, this.small, this.fine]) t.dispose(group); for (const t of [this.near, this.edge, this.far, this.colours, this.material]) t.dispose(); }
}

/** Four squares become one coloured point, for the view from far away. */
export function blend(codes: Uint8Array, colours: Uint8Array, side = SIDE) {
  const n = side / 2, out = new Uint8Array(n * n * 4);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) {
    const k = (j * side + i) * 2, a = codes[k] * 4, b = codes[k + 1] * 4, c = codes[k + side] * 4, d = codes[k + side + 1] * 4;
    for (let v = 0; v < 4; v++) out[o + v] = (colours[a + v] + colours[b + v] + colours[c + v] + colours[d + v]) >> 2;
  }
  return out;
}

const BLOCK = 1000;
/** Metres up to which every tree has its full size, and where the last one ends. Each ends at a distance of its own in between, so that woods thin out and show no line. */
export const LARGE: Reach = { full: 3200, end: 5000 }, SMALL: Reach = { full: 1800, end: 3000 };
/** Rows of a block that are planted with each picture, and how far around a clearing you see under the trees. */
const STRIDE = 8, LOOK = 24;
/** How far around the spot of the target camera trees are planted. */
const GROVE: Reach = { full: 900, end: 900 };
const clearOf = (x: number, z: number) => (!region.station || Math.hypot(x - STATION.x, z - STATION.z) > 450) && (region.id !== 'carpathians' || SITES.every(t => Math.hypot(x - t.main[0], z - t.main[1]) > 700 && Math.hypot(x - t.second[0], z - t.second[1]) > 320))
  // The radar station in Lapland stands in a clearing, always: the ground is the same in every mission.
  && (region.id !== 'lapland' || Math.hypot(x - NIGHT.station.x, z - NIGHT.station.z) > 130)
  && !beside(x, z);

/** x, height of the ground, z, needles or not, and a number from 0 to 1 for variety. `inner`: wood on every side, so nobody sees what is under the crown. `young`: one of the smaller trees that close the gaps. */
export type Planted = [x: number, y: number, z: number, needles: boolean, v: number, inner: boolean, young: boolean];
const ROWS = BLOCK / CELL;
/** Around each small tree no road may run this close. */
const BESIDE = [[11, 0], [-11, 0], [0, 11], [0, -11], [8, 8], [-8, 8], [8, -8], [-8, -8]];
/** Smaller trees beside the large one on each square of wood. Far in the north the woods are more open. */
const YOUNG: Partial<Record<Region['id'], number>> = { lapland: 2 }, USUAL = 3;
type Part = 'all' | 'large' | 'small';
/** Where trees stand in one block, or in some of its 40 rows, and only the large or the small ones if you like. */
export function plant(cover: Pick<Cover, 'kind' | 'shade' | 'onRoad'>, map: Pick<RealMap, 'occupied' | 'waters'> | null, bx: number, bz: number, from = 0, to = ROWS, part: Part = 'all') {
  const out: Planted[] = [], young = YOUNG[region.id] ?? USUAL;
  const room = (x: number, z: number) => !map?.occupied(x, z) && !map?.waters?.wet(x, z) && clearOf(x, z);
  for (let j = from; j < to; j++) for (let i = 0; i < ROWS; i++) {
    const cx = bx * BLOCK + (i + 0.5) * CELL, cz = bz * BLOCK + (j + 0.5) * CELL;
    const kind = cover.kind(cx, cz), a = Math.round(cx / CELL - 0.5), b = Math.round(cz / CELL - 0.5), r = hash2(a, b);
    // A few single trees stand in the open too, but never near the runway.
    if (kind !== WOOD && (r > (kind === MEADOW ? 0.006 : kind === FIELD ? 0.0015 : 0) || region.id === 'lofoten' || (Math.abs(cx) < 440 && Math.abs(cz) < 2320))) continue;
    if (part === 'small' && kind !== WOOD || cover.onRoad(cx, cz)) continue;
    const s = cover.shade(cx, cz), x = cx + (hash2(a + 7, b) - 0.5) * 16, z = cz + (hash2(a, b + 7) - 0.5) * 16;
    let inner = kind === WOOD;
    for (let n = 0; n < 9 && inner; n++) { const qx = cx + (n % 3 - 1) * CELL, qz = cz + (Math.floor(n / 3) - 1) * CELL; inner = cover.kind(qx, qz) === WOOD && !cover.onRoad(qx, qz); }
    if (part !== 'small' && room(x, z)) { const y = groundHeight(x, z); if (y >= 1) out.push([x, y, z, kind !== WOOD ? region.id === 'gotland' || !!region.winter : s === NEEDLE || (s === 2 && r > 0.5), hash2(b, a), inner, false]); }
    if (kind !== WOOD || part === 'large') continue;
    // One smaller tree in each quarter of the square where the large one does not stand.
    const taken = +(x > cx) + 2 * +(z > cz);
    for (let q = 0, n = 0; q < 4 && n < young; q++) {
      if (q === taken) continue;
      const u = hash2(a * 4 + q, b + 4001), v = hash2(a + 4001, b * 4 + q), tx = cx + (q & 1 ? 6.25 : -6.25) + (u - 0.5) * 6, tz = cz + (q & 2 ? 6.25 : -6.25) + (v - 0.5) * 6;
      n++;
      // A road or a railway keeps its view, and nothing on it drives through a tree.
      if (BESIDE.some(([ox, oz]) => cover.onRoad(tx + ox, tz + oz)) || !room(tx, tz)) continue;
      const y = groundHeight(tx, tz); if (y >= 1) out.push([tx, y, tz, s === NEEDLE || (s === 2 && (u * 17) % 1 > 0.5), (u * 31 + v) % 1, inner, true]);
    }
  }
  return out;
}

/** Real woods as single trees around the camera. They grow out of the ground far away, so none pops up. */
class Trees {
  private blocks = new Map<string, Grove & { list: Planted[] }>();
  /** Counts how often blocks have come, gone or changed. */
  version = 0;
  private shadow: THREE.Material;
  private material = new THREE.MeshLambertMaterial({ flatShading: true });
  private shapes = [crown(), cone(), top()];
  /** The block being planted, a few rows with each picture, because a whole one would take too long. */
  private job: { x: number; z: number; row: number; list: Planted[] } | null = null;
  private gaps: Gap[] = [];
  /** Blocks that must be planted again. The old trees stand until the new ones are ready. */
  private stale = new Set<string>();
  /** Around a far place, for the camera, trees keep their full size up to the end, and throw no shadows. */
  constructor(private cover: Cover, private map: RealMap | null, private reach: Reach, private part: Part) {
    this.shadow = shadowOf('far', reach);
    this.material.onBeforeCompile = s => { sunlit(s); if (part !== 'all') resize(s, 'far', reach); };
    this.material.customProgramCacheKey = () => `${part} trees to ${reach.end}`;
  }
  groves(): Iterable<Grove> { return this.blocks.values(); }
  fell(gaps: Gap[]) {
    const same = (a: Gap, b: Gap) => a.x === b.x && a.z === b.z && a.r === b.r && a.young === b.young;
    for (const g of [...gaps.filter(a => !this.gaps.some(b => same(a, b))), ...this.gaps.filter(a => !gaps.some(b => same(a, b)))])
      for (let i = Math.floor((g.x - g.r) / BLOCK); i <= Math.floor((g.x + g.r) / BLOCK); i++) for (let j = Math.floor((g.z - g.r) / BLOCK); j <= Math.floor((g.z + g.r) / BLOCK); j++) if (this.blocks.has(`${i},${j}`)) this.stale.add(`${i},${j}`);
    this.gaps = gaps;
  }
  /** `cam` is where you are, `at` the middle of the trees if that is somewhere else. */
  update(group: THREE.Group, cam: { x: number; y: number; z: number }, budget: number, at: { x: number; z: number } = cam) {
    for (const key of this.stale) { this.stale.delete(key); const b = this.blocks.get(key); if (b) { this.drop(group, b); this.build(group, b.x, b.z, b.list); break; } }
    const reach = this.reach.end, far = at !== cam, cx = Math.floor(at.x / BLOCK), cz = Math.floor(at.z / BLOCK), r = Math.ceil(reach / BLOCK), away = (bx: number, bz: number) => Math.hypot(Math.max(bx * BLOCK - at.x, 0, at.x - (bx + 1) * BLOCK), Math.max(bz * BLOCK - at.z, 0, at.z - (bz + 1) * BLOCK));
    const jobs: [number, number, number][] = [];
    // High up no tree is near enough to be seen.
    if (far || cam.y - groundHeight(cam.x, cam.z) < reach + 600) for (let i = cx - r; i <= cx + r; i++) for (let j = cz - r; j <= cz + r; j++) if (!this.blocks.has(`${i},${j}`)) { const d = away(i, j); if (d < reach) jobs.push([d, i, j]); }
    jobs.sort((a, b) => a[0] - b[0]);
    // Whatever is half planted comes first, unless you have left.
    if (this.job && away(this.job.x, this.job.z) >= reach) this.job = null;
    for (let left = budget * STRIDE; left > 0;) {
      if (!this.job) { const next = jobs.shift(); if (!next) break; if (this.blocks.has(`${next[1]},${next[2]}`)) continue; this.job = { x: next[1], z: next[2], row: 0, list: [] }; }
      const k = this.job, to = Math.min(ROWS, k.row + left);
      // The last step makes the meshes, which is work enough for one picture.
      if (k.row === ROWS) { this.job = null; this.build(group, k.x, k.z, k.list); if (budget < Infinity) break; continue; }
      for (const t of plant(this.cover, this.map, k.x, k.z, k.row, to, this.part)) k.list.push(t);
      left -= to - k.row; k.row = to;
    }
    for (const [key, b] of this.blocks) {
      if (away(b.x, b.z) > reach + 400) { this.drop(group, b); this.blocks.delete(key); }
      else for (const m of b.meshes) {
        m.position.set(b.x * BLOCK - cam.x, -cam.y, b.z * BLOCK - cam.z);
        // All trees beyond the end have no size, and the graphics chip need not work that out.
        if (!far) { const { center: c, radius } = m.boundingSphere!; m.visible = Math.hypot(c.x + m.position.x, c.y + m.position.y, c.z + m.position.z) - radius < reach; }
      }
    }
  }
  private build(group: THREE.Group, x: number, z: number, trees: Planted[]) {
    const gaps = this.gaps.filter(g => g.x > x * BLOCK - g.r - LOOK && g.x < (x + 1) * BLOCK + g.r + LOOK && g.z > z * BLOCK - g.r - LOOK && g.z < (z + 1) * BLOCK + g.r + LOOK);
    const by = (t: Planted, more: number) => gaps.some(g => (more || !g.young || t[6]) && Math.hypot(t[0] - g.x, t[2] - g.z) < g.r + more);
    const all = gaps.length ? trees.filter(t => !by(t, 0)) : trees, shape = (t: Planted) => t[3] ? 1 : t[5] && !by(t, LOOK) ? 2 : 0, of = all.map(shape), meshes: THREE.InstancedMesh[] = [], kinds: Uint8Array[] = [];
    const colour = new THREE.Color(), needles = region.winter ? 0x74868a : PALETTE.pine, hues = region.winter ? [0x9a9fa3, 0xaeb3b8, 0x8a8f92] : region.id === 'carpathians' ? [PALETTE.beechTree, 0x6f6a30, 0x4f5f30] : [0x4f6b38, 0x5d7440, 0x456035];
    this.shapes.forEach((shape, n) => {
      const list = all.filter((_, i) => of[i] === n);
      if (!list.length) return;
      const mesh = new THREE.InstancedMesh(shape, this.material, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      list.forEach(([tx, y, tz, , v, , young], i) => {
        const size = young ? 0.6 + v * 0.35 : 0.75 + v * 0.55, wide = size * (0.9 + (v * 7 % 1) * 0.35) * (young ? 1.3 : 1);
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(tx - x * BLOCK, y - 0.8, tz - z * BLOCK), q.setFromAxisAngle(up, v * 50), new THREE.Vector3(wide, size, wide)));
        mesh.setColorAt(i, colour.setHex(n === 1 ? needles : hues[Math.floor(v * 31) % 3]).multiplyScalar(0.85 + (v * 13 % 1) * 0.35));
      });
      mesh.computeBoundingSphere();
      mesh.castShadow = mesh.receiveShadow = this.part !== 'all'; mesh.customDepthMaterial = this.shadow;
      group.add(mesh); meshes.push(mesh); kinds.push(Uint8Array.from(list, t => sortOf(region.id, n === 1, t[4])));
    });
    this.blocks.set(`${x},${z}`, { x, z, meshes, kinds, list: trees }); this.version++;
  }
  private drop(group: THREE.Group, b: Grove) { this.version++; for (const m of b.meshes) { group.remove(m); m.dispose(); } }
  dispose(group: THREE.Group) { for (const b of this.blocks.values()) this.drop(group, b); this.blocks.clear(); this.material.dispose(); this.shadow.dispose(); for (const s of this.shapes) s.dispose(); }
}
function solid(rings: [number, number][], sides: number) {
  const pos: number[] = [], P = (k: number, s: number) => { const a = s / sides * Math.PI * 2, [r, y] = rings[k]; return [Math.sin(a) * r, y, Math.cos(a) * r]; };
  for (let k = 1; k < rings.length; k++) for (let s = 0; s < sides; s++) {
    if (rings[k - 1][0]) pos.push(...P(k - 1, s), ...P(k - 1, s + 1), ...P(k, s));
    if (rings[k][0]) pos.push(...P(k - 1, s + 1), ...P(k, s + 1), ...P(k, s));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
/** A round broad-leaved crown on nothing: the trunk is hidden from the air. */
const crown = () => solid([[2.2, 0], [6.8, 8], [0, 17]], 5);
/** The same crown inside a wood, without what nobody sees. */
const top = () => solid([[6.8, 8], [0, 17]], 5);
const cone = () => solid([[4.6, 0], [0, 22]], 5);
