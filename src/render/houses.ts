import * as THREE from 'three';
import { groundHeight, region, type Region } from '../sim/terrain';

type P = [number, number, number];
/** A wall to put things on: along it to the right as seen from outside, up, and out from it. */
type Face = (u: number, y: number, out: number) => P;
type Roofing = 'slate' | 'tile' | 'metal' | 'snow';
export type Home = 'house' | 'big' | 'shed' | 'barn';
/** Half width, height of the walls and half length of each kind, before the small differences in size. */
export const SIZES: Record<Home, [number, number, number]> = { house: [4.4, 5, 6], big: [9, 6.5, 15], shed: [2.6, 2.6, 3.4], barn: [5.5, 5, 11] };
/** How far away the small parts of houses are still drawn, in metres. Beyond this they are smaller than a pixel or two. */
export const CLOSE = 1200;
/** Within this distance they have all their parts. */
const FINE = 520;
const CELL = 250, VARIANTS = 3;

/** What sets the houses of each place apart. The shapes are typical ones, not records of single houses. */
interface Look {
  frames: number[]; doors: number[]; plinth: number; roofing: Roofing; chimney: number; eaves: number;
  /** Boards up the corners of wooden houses, in this colour. */
  corners?: number; shutters?: number[]; /** Wooden boards in the gables. */ gable?: number; /** Colour of porches and balconies. */ wood: number;
  /** What the three kinds of house have in front. */
  front: ('porch' | 'veranda' | 'balcony' | 'dormer')[];
  /** Blocks of flats with balconies. */ flats?: boolean;
}
const LOOKS: Record<Region['id'], Look> = {
  // Painted boards with white trim, small covered steps, dark roofs
  lofoten: { frames: [0xf1efe6], doors: [0x2f4a5c, 0x7a2f2a, 0x35503f], plinth: 0x85868a, roofing: 'slate', chimney: 0x8a4a3c, eaves: 0.45, corners: 0xf1efe6, wood: 0xf1efe6, front: ['porch', 'balcony', 'dormer'] },
  // Limestone and plaster, clay tiles, shutters and doors in quiet colours
  gotland: { frames: [0xf1ecdf, 0x5d7468, 0x6d4a38], doors: [0x4f6d5c, 0x5a6f86, 0x7a4a36], plinth: 0x9d9684, roofing: 'tile', chimney: 0xded6c4, eaves: 0.25, shutters: [0x5d7468, 0x6d4a38], wood: 0xe6dfcf, front: ['dormer', 'porch', 'porch'] },
  // Low plastered houses with blue window frames, glazed verandas and sheet metal roofs
  odesa: { frames: [0x3f74a8, 0xefe9dc, 0x4a8a86], doors: [0x3a6796, 0x6d4a34, 0x3f7a6c], plinth: 0x7d7468, roofing: 'metal', chimney: 0xb7a58c, eaves: 0.5, wood: 0x8fb0c4, front: ['veranda', 'porch', 'veranda'], flats: true },
  // Timber with green or white trim, brick chimneys, tiles
  baltic: { frames: [0xf1ecdf, 0xf1ecdf, 0x6a4a36], doors: [0x3f6350, 0x6d3f30, 0x4c5f70], plinth: 0x807a70, roofing: 'tile', chimney: 0x9a5442, eaves: 0.4, shutters: [0x4d7058, 0x6d3f30], wood: 0x7c5f47, front: ['veranda', 'dormer', 'porch'], flats: true },
  // Whitewashed or brick, painted window frames and shutters, corrugated roofs
  border: { frames: [0x3f74a8, 0xf1ecdf, 0x4c7a58], doors: [0x3a6796, 0x6d4a34, 0x4c6b48], plinth: 0x77706a, roofing: 'metal', chimney: 0xa9654f, eaves: 0.5, shutters: [0x3f74a8, 0x4c7a58], wood: 0x7f97a4, front: ['veranda', 'porch', 'veranda'], flats: true },
  // Red and ochre boards with white corners, thick snow on top
  lapland: { frames: [0xf4f3ee], doors: [0xe9e6dc, 0x35503f, 0x6d4a34], plinth: 0x74777c, roofing: 'snow', chimney: 0x8a5548, eaves: 0.55, corners: 0xf4f3ee, wood: 0xf0eee6, front: ['porch', 'veranda', 'porch'] },
  // Plaster below and dark boards in the gable, wooden balconies, bright metal roofs
  carpathians: { frames: [0xf1ecdf, 0x6d4a34, 0x3f74a8], doors: [0x6d4a34, 0x3a6796, 0x4c6b48], plinth: 0x77706a, roofing: 'metal', chimney: 0xa9654f, eaves: 0.7, gable: 0x7a5a3e, wood: 0x7a5a3e, front: ['balcony', 'veranda', 'porch'], flats: true },
};
const GLASS = 0x2c3946, CURTAIN = 0x76858c, METAL = 0x8c9296;
const shade = (hex: number, k: number) => ((Math.min(255, (hex >> 16) * k) & 255) << 16) | ((Math.min(255, (hex >> 8 & 255) * k) & 255) << 8) | (Math.min(255, (hex & 255) * k) & 255);

const tones = new Map<number, P>(), paint = new THREE.Color();
const tone = (hex: number) => { let t = tones.get(hex); if (!t) { paint.setHex(hex); tones.set(hex, t = [paint.r * 65535, paint.g * 65535, paint.b * 65535]); } return t; };
let pos = new Float32Array(1 << 18), nor = new Int16Array(1 << 18), col = new Uint16Array(1 << 18);
/** Collects flat faces. All sheets share one store that grows as needed, so only one may be filled at a time. */
class Sheet {
  private n = 0;
  /** Leaves out what is too fine to see from half a kilometre: bars, shutters, posts, seams. */
  constructor(readonly light = false) {}
  warp: ((p: P) => P) | null = null;
  get empty() { return this.n === 0; }
  /** Corners run anticlockwise as seen from outside. */
  quad(a: P, b: P, c: P, d: P, hex: number) { this.tri(a, b, c, hex); this.tri(a, c, d, hex); }
  tri(a: P, b: P, c: P, hex: number) {
    if (this.warp) { a = this.warp(a); b = this.warp(b); c = this.warp(c); }
    if (this.n + 9 > pos.length) {
      const p = new Float32Array(pos.length * 2), q = new Int16Array(pos.length * 2), r = new Uint16Array(pos.length * 2);
      p.set(pos); q.set(nor); r.set(col); pos = p; nor = q; col = r;
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 32767 / (Math.hypot(x, y, z) || 1), t = tone(hex);
    for (const p of [a, b, c]) {
      const n = this.n;
      pos[n] = p[0]; pos[n + 1] = p[1]; pos[n + 2] = p[2]; nor[n] = x * l; nor[n + 1] = y * l; nor[n + 2] = z * l; col[n] = t[0]; col[n + 1] = t[1]; col[n + 2] = t[2];
      this.n += 3;
    }
  }
  /** A flat field on a wall. */
  rect(f: Face, u0: number, u1: number, y0: number, y1: number, out: number, hex: number) { this.quad(f(u0, y0, out), f(u1, y0, out), f(u1, y1, out), f(u0, y1, out), hex); }
  /** A block standing out from a wall: front, sides and top. */
  bar(f: Face, u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, hex: number, top = hex) {
    this.rect(f, u0, u1, y0, y1, o1, hex);
    this.quad(f(u1, y0, o1), f(u1, y0, o0), f(u1, y1, o0), f(u1, y1, o1), hex); this.quad(f(u0, y0, o0), f(u0, y0, o1), f(u0, y1, o1), f(u0, y1, o0), hex);
    this.quad(f(u0, y1, o1), f(u1, y1, o1), f(u1, y1, o0), f(u0, y1, o0), top);
  }
  /** A free-standing block. */
  block(x: number, z: number, w: number, d: number, y0: number, y1: number, hex: number, top = hex) {
    const f: Face = (u, y, o) => [x + u, y, z + o];
    this.bar(f, -w, w, y0, y1, -d, d, hex, top); this.quad(f(w, y0, -d), f(-w, y0, -d), f(-w, y1, -d), f(w, y1, -d), hex);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos.slice(0, this.n), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(0, this.n), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(col.slice(0, this.n), 3, true));
    return g;
  }
}

/** A window: frame, glass and, close to people's eyes, its bars. */
function window(q: Sheet, f: Face, u: number, y0: number, y1: number, half: number, frame: number, glass = GLASS, bars = true, shutters?: number) {
  q.rect(f, u - half - 0.12, u + half + 0.12, y0 - 0.12, y1 + 0.12, 0.05, frame); q.rect(f, u - half, u + half, y0, y1, 0.08, glass);
  if (q.light) return;
  if (bars) { q.rect(f, u - 0.035, u + 0.035, y0, y1, 0.1, frame); const m = y0 + (y1 - y0) * 0.62; q.rect(f, u - half, u + half, m - 0.03, m + 0.03, 0.1, frame); }
  if (shutters !== undefined) for (const s of [-1, 1]) { const c = u + s * (half + 0.42); q.rect(f, c - 0.26, c + 0.26, y0 - 0.08, y1 + 0.08, 0.07, shutters); }
}
function door(q: Sheet, f: Face, u: number, hex: number, frame: number, wide = 0.5, high = 2.15) {
  q.rect(f, u - wide - 0.13, u + wide + 0.13, 0, high + 0.35, 0.09, frame); q.rect(f, u - wide, u + wide, 0.2, high + 0.2, 0.11, hex);
  if (!q.light) q.rect(f, u - wide * 0.55, u + wide * 0.55, high * 0.62, high * 0.92, 0.13, GLASS);
}
/** Two slopes that reach out over the walls, with boards along their edges and the marks of their covering. */
function roof(q: Sheet, w: number, h: number, rise: number, d: number, eaves: number, hex: number, trim: number, roofing: Roofing) {
  const slope = rise / w, snow = roofing === 'snow', up = snow ? 0.3 : 0.12, thick = snow ? 0.36 : 0.2, D = d + eaves;
  for (const s of [-1, 1]) {
    const p = (t: number, z: number, lift: number): P => [s * (w + eaves) * (1 - t), h - eaves * slope + up + (rise + eaves * slope) * t + lift, s * z];
    const strip = (t0: number, t1: number, z0: number, z1: number, lift: number, c: number) => q.quad(p(t0, z1, lift), p(t0, z0, lift), p(t1, z0, lift), p(t1, z1, lift), c);
    strip(0, 1, -D, D, 0, hex);
    q.quad(p(0, D, -thick), p(0, -D, -thick), p(0, -D, 0), p(0, D, 0), snow ? hex : trim);
    for (const e of [-1, 1]) { const a = p(0, e * D, -thick), b = p(1, e * D, -thick), c = p(1, e * D, 0), g = p(0, e * D, 0); if (e > 0) q.quad(b, a, g, c, snow ? hex : trim); else q.quad(a, b, c, g, snow ? hex : trim); }
    if (q.light) continue;
    if (roofing === 'metal') { const n = Math.max(3, Math.round(D * 2 / 1.3)); for (let k = 1; k < n; k++) { const z = -D + k * D * 2 / n; strip(0, 1, z - 0.045, z + 0.045, 0.04, shade(hex, 1.22)); } }
    else if (!snow) { const n = Math.max(4, Math.round(w * 1.5)); for (let k = 1; k < n; k++) strip(k / n, k / n + 0.05 / n * 3, -D, D, 0.025, shade(hex, roofing === 'tile' ? 0.78 : 0.86)); }
    strip(0.965, 1, -D, D, 0.05, shade(hex, snow ? 0.97 : 0.7));
  }
}
function chimney(q: Sheet, x: number, z: number, foot: number, top: number, hex: number, snow: boolean) {
  q.block(x, z, 0.32, 0.42, foot, top, hex);
  if (q.light) return;
  q.block(x, z, 0.4, 0.5, top, top + 0.14, shade(hex, 0.7)); q.block(x, z, 0.2, 0.28, top + 0.14, top + (snow ? 0.32 : 0.2), snow ? 0xe6eaf2 : 0x22201f);
}
/** What people add in front of their houses. `f` is the wall, `h` its height. */
function porch(q: Sheet, f: Face, u: number, look: Look, cover: number, hue: number, frame: number) {
  if (!q.light) for (const s of [-1, 1]) q.bar(f, u + s * 1.05 - 0.07, u + s * 1.05 + 0.07, 0, 2.6, 1.25, 1.39, look.wood);
  q.bar(f, u - 1.2, u + 1.2, -1, 0.18, 0, 1.45, look.plinth); q.bar(f, u - 0.8, u + 0.8, -1, 0, 1.45, 1.85, look.plinth);
  q.quad(f(u - 1.35, 2.62, 1.6), f(u + 1.35, 2.62, 1.6), f(u + 1.35, 3.12, 0), f(u - 1.35, 3.12, 0), cover); q.rect(f, u - 1.35, u + 1.35, 2.45, 2.63, 1.6, look.roofing === 'snow' ? cover : look.wood);
  door(q, f, u, hue, frame);
}
function veranda(q: Sheet, f: Face, u: number, look: Look, cover: number, hue: number, frame: number) {
  q.bar(f, u - 2.2, u + 2.2, -1.5, 0.9, 0, 1.9, look.wood); q.bar(f, u - 2.2, u + 2.2, 0.9, 2.55, 0, 1.9, frame);
  for (let k = 0; k < 5; k++) if (k !== 2) q.rect(f, u - 2.05 + k * 0.84, u - 1.35 + k * 0.84, 1, 2.35, 1.95, k % 2 ? GLASS : CURTAIN);
  for (const s of [-1, 1]) { const side: Face = (a, y, o) => f(u + s * (2.2 + o), y, 0.95 - s * a); for (const a of [-0.45, 0.45]) q.rect(side, a - 0.36, a + 0.36, 1, 2.35, 0.04, GLASS); }
  q.rect(f, u - 0.42, u + 0.42, 0.05, 2.3, 1.95, hue); q.rect(f, u - 0.25, u + 0.25, 1.35, 2.1, 1.97, GLASS); q.bar(f, u - 0.8, u + 0.8, -1.5, 0.05, 1.9, 2.4, look.plinth);
  q.quad(f(u - 2.45, 2.5, 2.2), f(u + 2.45, 2.5, 2.2), f(u + 2.45, 3.05, 0), f(u - 2.45, 3.05, 0), cover); q.rect(f, u - 2.45, u + 2.45, 2.32, 2.52, 2.2, frame);
}
function balcony(q: Sheet, f: Face, u: number, y: number, half: number, hex: number, frame: number) {
  q.bar(f, u - half, u + half, y - 0.16, y, 0, 1.25, shade(hex, 0.8));
  q.rect(f, u - half, u + half, y + 0.9, y + 1.02, 1.25, hex); if (!q.light) for (let k = 0; k <= 8; k++) { const c = u - half + 0.06 + k * (half * 2 - 0.12) / 8; q.rect(f, c - 0.05, c + 0.05, y, y + 0.95, 1.24, hex); }
  for (const s of [-1, 1]) { const side: Face = (a, h, o) => f(u + s * (half + o), h, 0.62 - s * a); q.rect(side, -0.62, 0.62, y + 0.9, y + 1.02, 0, hex); q.rect(side, -0.62, 0.62, y + 0.35, y + 0.45, 0, hex); }
  q.rect(f, u - 0.58, u + 0.58, y, y + 2.15, 0.05, frame); q.rect(f, u - 0.46, u + 0.46, y + 0.15, y + 2.03, 0.08, GLASS);
}
function dormer(q: Sheet, f: Face, u: number, h: number, look: Look, cover: number, frame: number) {
  q.bar(f, u - 1.05, u + 1.05, h + 0.2, h + 2.0, -3, -0.7, look.corners ?? look.wood); window(q, (a, y, o) => f(a, y, o - 0.7), u, h + 0.75, h + 1.65, 0.6, frame);
  q.bar(f, u - 1.3, u + 1.3, h + 2.0, h + 2.2, -3.2, -0.4, look.roofing === 'snow' ? cover : look.corners ?? look.wood, cover);
}

/** Everything that turns a plain block with a roof into one kind of house, in metres around its middle. Walls keep their own colour underneath. */
export function dress(kind: Home, variant: number, cover: number, light = false, look = LOOKS[region.id]) {
  const q = new Sheet(light), [w, h, d] = SIZES[kind], rise = h * 0.6, frame = look.frames[variant % look.frames.length], hue = look.doors[variant % look.doors.length], shutter = look.shutters?.[variant % 3];
  const side = (s: number): Face => (u, y, o) => [s * (w + o), y, -s * u], gable = (e: number): Face => (u, y, o) => [e * u, y, e * (d + o)];
  const faces: [Face, number][] = [[side(1), d], [side(-1), d], [gable(1), w], [gable(-1), w]], snow = look.roofing === 'snow';
  roof(q, w, h, rise, d, kind === 'shed' ? look.eaves * 0.5 : look.eaves, cover, look.corners ?? shade(look.wood, 0.9), kind === 'shed' && !snow ? 'slate' : look.roofing);
  for (const [f, half] of faces) {
    q.rect(f, -half - 0.03, half + 0.03, -h * 0.4, 0.45, 0.03, look.plinth);
    if (look.corners !== undefined) for (const s of [-1, 1]) q.rect(f, s > 0 ? half - 0.2 : -half - 0.05, s > 0 ? half + 0.05 : 0.2 - half, 0.45, h, 0.045, look.corners);
  }
  if (look.gable !== undefined && kind !== 'big') for (const e of [-1, 1]) {
    const f = gable(e); q.tri(f(-w, h, 0.04), f(w, h, 0.04), f(0, h + rise, 0.04), look.gable);
    if (!light) for (let k = 1; k < 8; k++) { const u = -w + k * w / 4, top = h + rise * (1 - Math.abs(u) / w); q.rect(f, u - 0.04, u + 0.04, h, top, 0.05, shade(look.gable, 0.75)); }
  }
  if (kind === 'house') {
    const extra = look.front[variant % 3], front = side(1), glass = (k: number) => (k * 7 + variant) % 5 === 0 ? CURTAIN : GLASS;
    let k = 0;
    for (const s of [1, -1]) for (const [y0, y1] of [[0.95, 2.25], [3.2, 4.35]]) for (const u of [-4.2, -1.5, 1.5, 4.2]) {
      // Room for the door or what stands before it
      if (s > 0 && y0 < 1 && Math.abs(u) < 2.4) continue;
      window(q, side(s), u, y0, y1, 0.5, frame, glass(k++), true, y0 < 1 ? shutter : undefined);
    }
    for (const e of [-1, 1]) {
      const f = gable(e);
      for (const u of [-2.2, 2.2]) window(q, f, u, 0.95, 2.25, 0.55, frame, glass(k++), true, shutter);
      if (extra === 'balcony' && e > 0) balcony(q, f, 0, 3.1, 2.3, look.wood, frame); else for (const u of [-1.7, 1.7]) window(q, f, u, 3.2, 4.35, 0.45, frame, glass(k++));
      window(q, f, 0, h + 0.55, h + 1.5, 0.35, frame);
    }
    if (extra === 'veranda') veranda(q, front, 0, look, cover, hue, frame); else porch(q, front, 0, look, cover, hue, frame);
    if (extra === 'dormer') for (const u of [-2.4, 2.4]) dormer(q, front, u, h, look, cover, frame);
    chimney(q, -1.1, variant === 1 ? 3.2 : -2.4, h + rise * 0.6, h + rise + 0.9, look.chimney, snow);
  } else if (kind === 'big') {
    for (const [f, half] of faces) { const n = Math.floor(half * 2 / 2.9); for (const [y0, y1] of [[1, 2.5], [4.1, 5.5]]) for (let k = 0; k < n; k++) { const u = (k - (n - 1) / 2) * 2.9; window(q, f, u, y0, y1, 0.7, frame, (k * 5 + y0) % 4 < 1 ? CURTAIN : GLASS, false); } }
    for (const e of [-1, 1]) { const f = gable(e); window(q, f, 0, h + 0.8, h + 2.2, 0.7, frame); }
    const f = side(1); q.bar(f, -1.7, 1.7, -1.5, 0.15, 0, 1.6, look.plinth); door(q, f, 0, hue, frame, 0.9, 2.4); q.bar(f, -1.9, 1.9, 2.9, 3.1, 0, 1.9, look.wood, cover);
    for (const z of [-9, 0, 9]) chimney(q, z ? 1.6 : -1.6, z, h + rise * 0.6, h + rise + 0.8, look.chimney, snow);
    for (const s of [-1, 1]) for (const z of [-5, 5]) q.block(s * 5.2, z, 0.5, 0.5, h + rise * 0.3, h + rise * 0.42 + 1, METAL);
  } else if (kind === 'shed') {
    door(q, gable(1), -0.9, hue, frame, 0.55, 1.9); window(q, gable(1), 1.1, 1, 1.9, 0.4, frame);
    for (const s of [-1, 1]) window(q, side(s), 0.6, 1, 1.9, 0.45, frame);
    // Firewood under the eaves
    const f = side(-1); q.bar(f, -2.8, -0.6, -0.5, 1.2, 0, 0.45, 0x8d6f4e, 0x6d5338); for (const y of [0.15, 0.5, 0.85]) q.rect(f, -2.75, -0.65, y, y + 0.08, 0.47, 0x5c452f);
  } else {
    const trim = look.corners ?? shade(look.wood, 1.1);
    for (const e of [-1, 1]) {
      const f = gable(e);
      q.rect(f, -2.3, 2.3, 0, 3.7, 0.05, trim); for (const s of [-1, 1]) { q.rect(f, s > 0 ? 0.05 : -2.1, s > 0 ? 2.1 : -0.05, 0.1, 3.5, 0.08, shade(hue, 0.9)); for (const y of [0.35, 1.75, 3.1]) q.rect(f, s > 0 ? 0.05 : -2.1, s > 0 ? 2.1 : -0.05, y, y + 0.16, 0.1, trim); }
      q.rect(f, -0.85, 0.85, h + 0.2, h + 1.7, 0.06, trim); q.rect(f, -0.7, 0.7, h + 0.35, h + 1.55, 0.09, shade(hue, 0.8));
    }
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) window(q, side(s), -8.5 + k * 3.4, 2, 2.9, 0.55, frame, GLASS, false);
    for (const z of [-6, 0, 6]) q.block(0, z, 0.5, 0.7, h + rise - 0.2, h + rise + 0.8, METAL, cover);
  }
  return q.geometry();
}

/** A building of the detailed town, as measured for its walls and roof. */
export interface Built {
  p: number[][]; h: number; y: number; low: number; pitched: boolean; rand: number; roof: number; lid: number; size: number; shed: boolean; plain: boolean;
  box: { x: number; z: number; w: number; d: number; angle: number; area: number };
}
/** The same for a building on its real outline. */
function furnish(q: Sheet, m: Built, look: Look) {
  const { p, h, y, box: b } = m, tall = h > 11, r = (k: number) => m.rand * k % 1, frame = look.frames[Math.floor(r(53) * look.frames.length)], hue = look.doors[Math.floor(r(71) * look.doors.length)], shutter = h < 7 ? look.shutters?.[Math.floor(r(37) * 4)] : undefined;
  let turn = 0, longest = 0, main = 0;
  p.forEach((a, i) => { const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); turn += a[0] * c[1] - c[0] * a[1]; if (l > longest) { longest = l; main = i; } });
  const floors = Math.max(1, Math.floor((h + 0.3) / 2.9)), storey = h / floors, side = Math.sign(turn), step = tall ? 3 : 2.8;
  p.forEach((a, i) => {
    const c = p[(i + 1) % p.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (l < 0.4) return;
    const nx = (c[1] - a[1]) / l * side, nz = -(c[0] - a[0]) / l * side, mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, half = l / 2;
    const f: Face = (u, up, o) => [mx + nz * u + nx * o, y + up, mz - nx * u + nz * o];
    q.rect(f, -half - 0.03, half + 0.03, m.low - y, 0.45, 0.03, look.plinth);
    if (look.corners !== undefined && h < 9 && l > 1.5) for (const s of [-1, 1]) q.rect(f, s > 0 ? half - 0.18 : -half - 0.04, s > 0 ? half + 0.04 : 0.18 - half, 0.45, h, 0.045, look.corners);
    // A moulding under a flat roof in the old streets, a low wall around the roof of a tall block
    if (!m.pitched && l > 1) { if (tall) q.bar(f, -half, half, h - 0.1, h + 0.7, -0.3, 0.06, shade(m.lid, 1.1)); else q.bar(f, -half, half, h - 0.4, h + 0.2, 0, m.shed ? 0.15 : 0.4, shade(look.plinth, 1.35), shade(m.lid, 0.9)); }
    const n = m.shed ? (l > 3.5 && i !== main ? 1 : 0) : Math.floor((l - 0.7) / step);
    for (let k = 0; k < n; k++) {
      const u = (k - (n - 1) / 2) * step;
      for (let e = 0; e < floors; e++) {
        const y0 = e * storey + 0.95, y1 = Math.min(y0 + 1.45, (e + 1) * storey - 0.35), glass = ((k * 13 + e * 7 + i * 5 + Math.floor(m.rand * 97)) % 5) ? GLASS : CURTAIN;
        if (y1 - y0 < 0.5) continue;
        if (tall) { q.rect(f, u - 0.85, u + 0.85, y0, y1, 0.06, glass); if (look.flats && e > 0 && l > 14 && k % 4 === 1) { q.bar(f, u - 1.4, u + 1.4, y0 - 1.0, y0 + 0.15, 0, 1.1, shade(look.plinth, 1.4)); } }
        else window(q, f, u, y0, y1, 0.52, frame, glass, h < 7, e === 0 ? shutter : undefined);
      }
    }
    if (i === main && l > 2 && h > 2.4) { door(q, f, 0, hue, frame, m.shed ? 0.6 : tall ? 0.9 : 0.5, Math.min(2.15, h - 0.6)); if (!m.shed) { q.bar(f, -1.2, 1.2, 2.65, 2.8, 0, 1.1, tall ? METAL : look.wood, m.roof); q.bar(f, -1, 1, -0.6, 0.15, 0, 0.9, look.plinth); } }
  });
  const a = b.angle * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), snow = look.roofing === 'snow';
  q.warp = ([u, up, v]) => [b.x + u * c + v * s, y + up, b.z - u * s + v * c];
  if (m.pitched) {
    const rise = b.w * 0.65, eaves = Math.min(look.eaves, b.w * 0.12);
    roof(q, b.w, h, rise, b.d, eaves, m.roof, look.corners ?? shade(look.wood, 0.9), look.roofing);
    if (!m.shed && b.w > 2.5) {
      chimney(q, -b.w * 0.25, (r(29) - 0.5) * b.d, h + rise * 0.6, h + rise + 0.8, look.chimney, snow);
      for (const e of [-1, 1]) {
        const f: Face = (u, up, o) => [e * u, up, e * (b.d + o)];
        if (look.gable !== undefined) q.tri(f(-b.w, h, 0.04), f(b.w, h, 0.04), f(0, h + rise, 0.04), look.gable);
        if (rise > 1.9) window(q, f, 0, h + 0.35, h + 1.25, 0.35, frame);
      }
    }
  } else if (!m.shed && m.size / b.area > 0.6 && b.w > 3) {
    // Stairs, lift gear and air vents on top
    const n = tall ? Math.min(4, 1 + Math.floor(b.d / 15)) : 1;
    for (let k = 0; k < n; k++) { const v = (k - (n - 1) / 2) * b.d * 1.6 / n; if (tall) q.block(0, v, Math.min(2.2, b.w * 0.4), 2, h, h + 2.4, shade(look.plinth, 1.4), m.lid); else chimney(q, b.w * 0.3, b.d * (r(29) - 0.5), h, h + 1.3, look.chimney, snow); q.block(-b.w * 0.45, v + b.d * 0.2 / n, 0.5, 0.8, h, h + 1, METAL); }
  }
  q.warp = null;
}

/** One plain house: where it stands and which parts suit it. */
export interface Dwelling { x: number; y: number; z: number; angle: number; size: number; kind: Home; roof: number; variant: number }
interface Pool { mesh: THREE.InstancedMesh; room: number }

/**
 * The small parts of the houses around you: eaves, windows, doors, chimneys, porches. They are laid over the plain houses, which
 * stay as they are, so nothing jumps when you come closer or leave.
 */
export class CloseHouses {
  private group = new THREE.Group();
  private pools = new Map<string, Pool>();
  private shapes = new Map<string, THREE.BufferGeometry>();
  private squares = new Map<string, Map<string, Float64Array>>();
  private town = new Map<string, THREE.Mesh | null>();
  private streets: Map<string, number[]> | null = null;
  private shown = '';
  /** Squares of the town that must be made again. */
  private stale = new Set<string>();
  private ox = 0; private oz = 0;
  /** `homes` lists the houses in a square, `at` gives the middle of each building of the town and `built` its measures. */
  constructor(private roofs: number[], private homes: (x: number, z: number, size: number) => Dwelling[], private at: () => [number, number][], private built: (i: number) => Built | null) {}

  update(parent: THREE.Group, material: THREE.Material, cam: { x: number; y: number; z: number }, budget: number) {
    if (this.group.parent !== parent) parent.add(this.group);
    const up = cam.y - Math.max(0, groundHeight(cam.x, cam.z)), reach = Math.sqrt(Math.max(0, CLOSE ** 2 - up ** 2));
    this.group.visible = reach > 100;
    if (!this.group.visible) return;
    const ci = Math.floor(cam.x / CELL), cj = Math.floor(cam.z / CELL), n = Math.ceil(reach / CELL), near: { i: number; j: number; d: number }[] = [];
    for (let i = ci - n; i <= ci + n; i++) for (let j = cj - n; j <= cj + n; j++) { const d = Math.hypot(i - ci, j - cj) * CELL; if (d <= reach + CELL / 2) near.push({ i, j, d }); }
    const key = `${ci},${cj},${near.length}`;
    if (key !== this.shown) { this.shown = key; this.fill(near, ci * CELL, cj * CELL, material); }
    // The town is made square by square, nearest first
    this.streets ??= this.sort();
    let left = budget === Infinity ? Infinity : 1;
    near.sort((a, b) => a.d - b.d);
    for (const { i, j } of near) {
      const k = `${i},${j}`, list = this.streets.get(k);
      if (!list || (this.town.has(k) && !this.stale.has(k))) continue;
      if (left-- <= 0) break;
      const q = new Sheet();
      for (const e of list) { const m = this.built(e); if (m && !m.plain) { m.p = m.p.map(([x, z]) => [x - i * CELL, z - j * CELL]); m.box = { ...m.box, x: m.box.x - i * CELL, z: m.box.z - j * CELL }; furnish(q, m, LOOKS[region.id]); } }
      const mesh = q.empty ? null : new THREE.Mesh(q.geometry(), material);
      if (mesh) { mesh.receiveShadow = true; this.group.add(mesh); }
      const old = this.town.get(k);
      old?.removeFromParent(); old?.geometry.dispose(); this.stale.delete(k);
      this.town.set(k, mesh);
    }
    for (const [k, mesh] of this.town) {
      const [i, j] = k.split(',').map(Number), d = Math.hypot(i - ci, j - cj) * CELL;
      if (d > CLOSE + CELL * 2) { mesh?.removeFromParent(); mesh?.geometry.dispose(); this.town.delete(k); }
      else if (mesh) { mesh.visible = d <= reach + CELL / 2; mesh.position.set(i * CELL - cam.x, -cam.y, j * CELL - cam.z); }
    }
    for (const { mesh } of this.pools.values()) mesh.position.set(this.ox - cam.x, -cam.y, this.oz - cam.z);
  }
  /** A house here has fallen down, or stands again. */
  changed(x: number, z: number, town: boolean) {
    const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;
    if (town) { if (this.town.has(k)) this.stale.add(k); } else { this.squares.delete(k); this.shown = ''; }
  }
  private sort() {
    const out = new Map<string, number[]>();
    this.at().forEach(([x, z], n) => { const k = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, l = out.get(k); if (l) l.push(n); else out.set(k, [n]); });
    return out;
  }
  private square(i: number, j: number) {
    const k = `${i},${j}`, old = this.squares.get(k);
    if (old) return old;
    const lists = new Map<string, number[]>();
    for (const h of this.homes(i * CELL, j * CELL, CELL)) {
      const key = `${h.kind},${h.kind === 'house' ? h.variant % VARIANTS : 0},${h.roof}`, a = h.angle * Math.PI / 180;
      let l = lists.get(key);
      if (!l) lists.set(key, l = []);
      l.push(h.x, h.y, h.z, Math.sin(a) * h.size, Math.cos(a) * h.size);
    }
    const made = new Map([...lists].map(([key, l]) => [key, new Float64Array(l)]));
    this.squares.set(k, made);
    return made;
  }
  /** Gather the copies from all squares in reach. Places are kept near zero, where the graphics card counts finely. */
  private fill(near: { i: number; j: number; d: number }[], ox: number, oz: number, material: THREE.Material) {
    this.ox = ox; this.oz = oz;
    const lists = new Map<string, Float64Array[]>(), wanted = new Set<string>();
    for (const { i, j, d } of near) { wanted.add(`${i},${j}`); for (const [shape, l] of this.square(i, j)) { const key = d > FINE ? `${shape},light` : shape; const q = lists.get(key); if (q) q.push(l); else lists.set(key, [l]); } }
    for (const k of this.squares.keys()) if (!wanted.has(k)) this.squares.delete(k);
    for (const [key, pool] of this.pools) if (!lists.has(key)) pool.mesh.visible = false;
    for (const [key, parts] of lists) {
      const count = parts.reduce((s, l) => s + l.length / 5, 0);
      let pool = this.pools.get(key);
      if (!pool || pool.room < count) {
        if (pool) { pool.mesh.removeFromParent(); pool.mesh.dispose(); }
        const room = 2 ** Math.ceil(Math.log2(Math.max(32, count))), mesh = new THREE.InstancedMesh(this.shape(key), material, room);
        // White, so that the parts keep their own colours in the shader that tints the plain houses
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3).fill(1), 3);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false; mesh.receiveShadow = true;
        this.group.add(mesh);
        this.pools.set(key, pool = { mesh, room });
      }
      const m = pool.mesh.instanceMatrix.array;
      let o = 0;
      for (const l of parts) for (let e = 0; e < l.length; e += 5, o += 16) {
        const s = l[e + 3], c = l[e + 4];
        m[o] = c; m[o + 1] = 0; m[o + 2] = -s; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0; m[o + 8] = s; m[o + 9] = 0; m[o + 10] = c; m[o + 11] = 0;
        m[o + 12] = l[e] - ox; m[o + 13] = l[e + 1]; m[o + 14] = l[e + 2] - oz; m[o + 15] = 1;
      }
      pool.mesh.count = count; pool.mesh.visible = true;
      pool.mesh.instanceMatrix.clearUpdateRanges(); pool.mesh.instanceMatrix.addUpdateRange(0, count * 16); pool.mesh.instanceMatrix.needsUpdate = true;
    }
  }
  private shape(key: string) {
    let g = this.shapes.get(key);
    if (!g) { const [kind, variant, roof, light] = key.split(','); this.shapes.set(key, g = dress(kind as Home, +variant, this.roofs[+roof], !!light)); }
    return g;
  }
  dispose() {
    this.group.removeFromParent();
    for (const { mesh } of this.pools.values()) mesh.dispose();
    for (const g of this.shapes.values()) g.dispose();
    for (const m of this.town.values()) m?.geometry.dispose();
    this.group.clear(); this.pools.clear(); this.shapes.clear(); this.town.clear(); this.squares.clear(); this.shown = '';
  }
}
