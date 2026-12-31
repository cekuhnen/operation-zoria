import * as THREE from 'three';
import { own, release } from './release';
import { develop, settle } from './film';
import { solid } from './light';
import { Stuff, type Table as Kinds, dress, matter } from './matter';
import { type P, Shape, type Surface, placed } from './shape';
import { type Free } from './table';

const STEEL = 0x7c8791, DARK = 0x24292d, FRAME = 0x59636a, WHITE = 0xe4e1d6, PALE = 0xb39462, GREEN = 0x65776d, INNER = 0x4d5b54, SUIT = 0x5f6a4b, VEST = 0x3b4337, STRAP = 0x23282a, BLUE = 0x2f6fc4, YELLOW = 0xf2cf3a;
/** One locker: half its width, its depth, and where its door begins and ends. */
export const BOX = { half: 0.29, deep: 0.5, low: 0.14, high: 2.02 }, PITCH = 0.6, COUNT = 6, SHELF = 1.62, RAIL = 1.5;
const FAR = 12, OPEN = 2.05, WALL = -BOX.deep - 0.03;
/** Where each locker stands along the wall. */
export const standsAt = (i: number) => (i - (COUNT - 1) / 2) * PITCH;
const smooth = (a: number, b: number, t: number) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** What the flying kit is made of, by its colours. */
export const KIT: Kinds = { cloth: [SUIT, 0x566144, 0x5a6548, 0x4c563d, VEST, 0x465041, 0x30372d, STRAP, 0x3b4433, 0x8fa9b8, 0xb8c6cb], vinyl: [0x2c2a28, 0x1d1c1b], rubber: [0x16181a, 0x1b1d1f, 0x333d3d, 0x262e2e, 0x3f4a4a], metal: [STEEL, 0x9aa3a6, 0x7b8488], gloss: [WHITE, 0x51636e, 0x3a4953, 0x202b34, 0x171f26] };
/** The changing room of the alert building round the lockers: painted blocks, a floor that is easy to wash, and a long bench. */
function room() {
  const b = new Stuff(), row = COUNT * PITCH / 2, RIM = 1.16;
  b.of('lino', () => b.quad([-6, 0, WALL], [-6, 0, FAR], [6, 0, FAR], [6, 0, WALL], 0x656d6e));
  b.of('block', () => { for (const [lo, hi, hue] of [[0.1, RIM - 0.02, 0x647a74], [RIM - 0.02, RIM + 0.02, 0x2f3d38], [RIM + 0.02, 3.2, 0xd9d9d2]] as const) { b.quad([-6, lo, WALL], [6, lo, WALL], [6, hi, WALL], [-6, hi, WALL], hue); for (const x of [-6, FAR]) b.quad([x, lo, FAR], [x, lo, WALL], [x, hi, WALL], [x, hi, FAR], hue); b.quad([-6, lo, FAR], [6, lo, FAR], [6, hi, FAR], [-6, hi, FAR], hue); } });
  b.of('rubber', () => b.box(0, WALL + 0.006, 6, 0, 0.1, 0.006, 0x2a2e2d, undefined, 0)); b.of('concrete', () => b.quad([-6, 3.2, WALL], [6, 3.2, WALL], [6, 3.2, FAR], [-6, 3.2, FAR], 0xaaa99f));
  // Conduit to a lamp switch, and a drain in the floor, for boots that come in from the snow
  b.of('metal', () => { for (const x of [-2.02, 2.02]) b.rod([x, 1.3, WALL + 0.013], [x, 3.2, WALL + 0.013], 0.01, 0xa2a9ab, 10); b.box(0.4, 0.55, 0.16, 0, 0.003, 0.16, 0x9aa1a3, undefined, 0); }); b.of('rubber', () => { for (let k = 0; k < 8; k++) b.box(0.4, 0.42 + k * 0.037, 0.13, 0.003, 0.0036, 0.008, 0x15181a, undefined, 0); }); b.of('plastic', () => { for (const x of [-2.02, 2.02]) b.box(x, WALL + 0.012, 0.042, 1.16, 1.3, 0.012, 0xe6e3d8, undefined, 0.004); });
  b.become('enamel');
  // Plinth and sloping tops, so that nobody leaves things up there
  b.box(0, WALL + BOX.deep / 2, row - 0.01, 0, 0.1, BOX.deep / 2 - 0.03, DARK, undefined, 0);
  for (let i = 0; i < COUNT; i++) {
    const x = standsAt(i), h = BOX.half, t = 0.008, back = -BOX.deep;
    for (const s of [-1, 1]) b.box(x + s * h, back / 2, t, 0.1, BOX.high + 0.04, BOX.deep / 2, GREEN, undefined, 0);
    b.box(x, back + 0.004, h, 0.1, BOX.high + 0.04, 0.004, INNER, undefined, 0); b.box(x, back / 2, h, 0.1, 0.125, BOX.deep / 2, INNER, undefined, 0);
    b.box(x, back / 2, h, BOX.high + 0.02, BOX.high + 0.04, BOX.deep / 2, GREEN, undefined, 0);
    b.quad([x - h - t, BOX.high + 0.04, 0], [x + h + t, BOX.high + 0.04, 0], [x + h + t, BOX.high + 0.3, back], [x - h - t, BOX.high + 0.3, back], 0x6c7f74);
    b.box(x, back / 2 - 0.02, h - t, SHELF - 0.012, SHELF, BOX.deep / 2 - 0.03, INNER, 0x5c6b63, 0); b.box(x, -0.045, h - t, SHELF - 0.03, SHELF, 0.006, GREEN, undefined, 0);
    b.rod([x - h, RAIL, back / 2], [x + h, RAIL, back / 2], 0.011, STEEL, 12);
  }
  for (const s of [-1, 1]) b.quad([s * (row - 0.002), BOX.high + 0.04, 0], [s * (row - 0.002), BOX.high + 0.3, -BOX.deep], [s * (row - 0.002), BOX.high + 0.04, -BOX.deep], [s * (row - 0.002), BOX.high + 0.04, 0], GREEN);
  // The bench in front, of three slats on steel feet
  for (const z of [0.95, 1.07, 1.19]) b.of('wood', () => b.box(0, z, 1.75, 0.42, 0.455, 0.052, 0x8a6a45, 0x93734c, 0.008));
  for (const x of [-1.5, 0, 1.5]) { for (const z of [0.93, 1.21]) b.rod([x, 0, z], [x, 0.42, z], 0.016, FRAME, 10); b.box(x, 1.07, 0.02, 0.4, 0.42, 0.17, FRAME, undefined, 0); b.rod([x, 0.12, 0.93], [x, 0.12, 1.21], 0.011, FRAME, 8); }
  // Pipes along the wall and a radiator at each end of the row
  for (const s of [-1, 1]) {
    const x = s * (row + 0.75); for (let k = 0; k < 9; k++) b.box(x - 0.32 + k * 0.08, WALL + 0.07, 0.032, 0.16, 0.78, 0.05, WHITE, undefined, 0.012);
    for (const y of [0.24, 0.7]) b.rod([x - 0.36, y, WALL + 0.07], [x + 0.36, y, WALL + 0.07], 0.018, WHITE, 8); b.rod([x + s * 0.36, 0.24, WALL + 0.07], [s * 6, 0.24, WALL + 0.07], 0.014, WHITE, 8);
    // Hooks on a steel rail above it
    b.box(x, WALL + 0.02, 0.5, 1.62, 1.74, 0.012, 0x59636a); for (let k = 0; k < 4; k++) { const q = x - 0.36 + k * 0.24; b.rod([q, 1.68, WALL + 0.03], [q, 1.66, WALL + 0.1], 0.008, DARK, 8); b.rod([q, 1.66, WALL + 0.1], [q, 1.7, WALL + 0.115], 0.008, DARK, 8); }
  }
  return solid(b.mesh());
}

/** A sleeve of cloth along a line of places, each with its half width and half depth. Folds run round it and along it. */
function cloth(rows: [x: number, y: number, z: number, wide: number, deep: number][], folds: number, seed: number): Surface {
  const at = (u: number, k: number) => { const q = Math.min(rows.length - 1.0001, Math.max(0, u * (rows.length - 1))), i = Math.floor(q), f = q - i, t = f * f * (3 - 2 * f); return rows[i][k] + (rows[i + 1][k] - rows[i][k]) * (k > 2 ? t : f); };
  return (u, v, lift = 0) => {
    const a = v * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    const long = 0.05 * Math.sin(a * 5 + seed + 2.2 * Math.sin(u * 5 + seed)) + 0.025 * Math.sin(a * 11 - u * 7 + seed * 2), round = 0.045 * Math.sin(u * folds + 1.8 * Math.sin(a * 2 + seed) + seed) * (0.6 + 0.4 * Math.sin(a * 3 + u * 9));
    const k = 1 + long + round, w = at(u, 3) * k + lift, d = at(u, 4) * k + lift;
    return [at(u, 0) + c * w, at(u, 1), at(u, 2) + s * d];
  };
}

/** Helmet and mask on the shelf. It looks to +z; its middle is at the ear. */
export function helmet(b: Shape, gloss: Shape) {
  // The shell as a ball: `u` from the crown to the lower edge, `v` round it with 0.25 in front.
  const R: P = [0.128, 0.142, 0.156], low = Math.PI * 0.69;
  const ball: Surface = (u, v, lift = 0) => { const p = u * low, a = v * Math.PI * 2, s = Math.sin(p), c = Math.sin(a), jaw = 1 - 0.1 * smooth(0.6, 1, u); return [Math.cos(a) * s * (R[0] + lift) * jaw, Math.cos(p) * (R[1] + lift), c * s * (R[2] + lift) * jaw - (c < 0 ? 0.012 * u * c : 0)]; };
  const edge = 0.145, brow = 0.5;
  b.patch(ball, 0.001, brow, 0, 1, WHITE, { nu: 14, nv: 48, lift: 0 }); b.patch(ball, brow, 1, 0.25 + edge, 1.25 - edge, WHITE, { nu: 12, nv: 36, lift: 0 });
  // Lining and the rubber edge round the opening
  b.patch(ball, 0.3, 1, 0, 1, 0x1b1d1f, { nu: 8, nv: 32, lift: -0.02 });
  const rim: P[] = []; for (let k = 0; k <= 16; k++) rim.push(ball(brow, 0.25 - edge + 2 * edge * k / 16, -0.004)); const down = (s: number) => Array.from({ length: 8 }, (_, k) => ball(brow + (1 - brow) * (k + 1) / 8, 0.25 + s * edge, -0.004)), nape = Array.from({ length: 25 }, (_, k) => ball(1, 0.25 + edge + (1 - 2 * edge) * k / 24, -0.004));
  for (const line of [rim, [rim[0], ...down(-1)], [rim[16], ...down(1)], nape]) for (let k = 1; k < line.length; k++) b.rod(line[k - 1], line[k], 0.0065, 0x1b1d1f, 8);
  // The visor, down, in its frame, with a housing over the brow and a pivot on each side
  gloss.patch(ball, 0.43, 0.79, 0.25 - 0.17, 0.25 + 0.17, ([x, y]) => { const h = (y - 0.03) / 0.06 + x * 1.5; return h > 0.55 ? 0x51636e : h > 0.42 ? 0x3a4953 : h > -0.2 ? 0x202b34 : 0x171f26; }, { nu: 24, nv: 40, lift: 0.011 });
  b.patch(ball, 0.25, 0.44, 0.25 - 0.18, 0.25 + 0.18, 0x9aa3a6, { nu: 8, nv: 26, lift: 0.017 }); for (const u of [0.25, 0.44]) b.patch((k, v, l) => ball(u, v, l! * k), 0, 1, 0.25 - 0.18, 0.25 + 0.18, 0x7b8488, { nv: 26, lift: 0.017 });
  for (const s of [-1, 1]) {
    const x = s * 0.127; b.drum('x', [x, -0.005, 0.03], s > 0 ? -0.01 : -0.022, s > 0 ? 0.022 : 0.01, 0.026, 0x7b8488, 24, 0x9aa3a6); b.drum('x', [x + s * 0.022, -0.005, 0.03], -0.003, 0.003, 0.009, DARK, 14);
  }
  // Two bands over the crown from front to back
  for (const [s, hue] of [[-1, BLUE], [1, YELLOW]] as const) { const strip = (t: number, side: number): P => { const x = s * 0.011 + (side - 0.5) * 0.02, p = t * Math.PI, k = Math.sqrt(1 - (x / 0.129) ** 2); return [x, Math.sin(p) * 0.1432 * k, -Math.cos(p) * 0.1572 * k - 0.004]; }; for (let k = 0; k < 18; k++) { const t0 = 0.12 + k / 18 * 0.48, t1 = 0.12 + (k + 1) / 18 * 0.48; b.quad(strip(t0, 0), strip(t0, 1), strip(t1, 1), strip(t1, 0), hue); } }
  // Oxygen mask: a rubber cup with a valve and a ribbed hose that hangs over the edge of the shelf
  b.through(placed(0, -0.075, 0.128, 0.22), () => {
    b.skin([[-0.05, 0.062, 0.058, -0.056, 2.4], [-0.02, 0.06, 0.056, -0.054, 2.4], [0.014, 0.046, 0.04, -0.05, 2.3], [0.038, 0.03, 0.022, -0.043, 2.2], [0.05, 0.016, 0.006, -0.034, 2]], 0x3f4a4a, { sides: 28, steps: 4 });
    b.drum('z', [0, -0.012, 0.04], 0, 0.02, 0.02, DARK, 22, 0x59636a); for (const s of [-1, 1]) { b.drum('x', [s * 0.05, 0.004, 0.01], -0.012, 0.012, 0.013, DARK, 16, FRAME); b.rod([s * 0.056, 0.018, -0.02], [s * 0.112, 0.036, -0.075], 0.006, STRAP, 8); b.rod([s * 0.056, -0.018, -0.02], [s * 0.106, -0.01, -0.09], 0.006, STRAP, 8); }
  });
  const hose = new THREE.CatmullRomCurve3([[0, -0.105, 0.17], [0.012, -0.128, 0.2], [0.035, -0.15, 0.225], [0.05, -0.21, 0.232], [0.056, -0.29, 0.226], [0.05, -0.37, 0.222]].map(p => new THREE.Vector3(...p as P))), pts = hose.getPoints(76);
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1].toArray() as P, c = pts[k].toArray() as P; b.rod(a, c, k % 2 ? 0.0135 : 0.0108, k % 2 ? 0x333d3d : 0x262e2e, 14); }
  const end = pts[pts.length - 1]; b.drum('y', [end.x, end.y, end.z], -0.035, 0.004, 0.0165, STEEL, 18, DARK);
}

/** What hangs in every pilot's locker. */
export function gear() {
  const b = new Shape(), gloss = new Shape(), z = -BOX.deep / 2;
  b.through(placed(-0.02, SHELF + 0.112, z + 0.04, 0, 0.3), () => gloss.through(placed(-0.02, SHELF + 0.112, z + 0.04, 0, 0.3), () => helmet(b, gloss)));
  // Hanger
  b.rod([0, RAIL + 0.012, z], [0, RAIL - 0.05, z], 0.003, STEEL, 8); for (const s of [-1, 1]) b.rod([0, RAIL - 0.05, z], [s * 0.18, RAIL - 0.105, z], 0.009, PALE, 10, 0.012);
  b.through(placed(0, 0, z, 0, 0.16), () => {
    // The overall: collar, body, legs and sleeves
    const body = cloth([[0, 1.445, 0, 0.055, 0.045], [0, 1.425, 0, 0.085, 0.056], [0, 1.395, 0, 0.17, 0.066], [0, 1.33, 0, 0.196, 0.08], [0, 1.2, 0, 0.187, 0.088], [0, 1.05, 0, 0.172, 0.078], [0, 0.96, 0, 0.162, 0.07], [0, 0.86, 0, 0.176, 0.08], [0, 0.76, 0, 0.178, 0.078]], 34, 1.3);
    b.patch(body, 0, 1, 0, 1, SUIT, { nu: 64, nv: 56, lift: 0 });
    const collar: Surface = (u, v, l = 0) => { const a = (0.31 + v * 0.88) * Math.PI * 2, r = 0.058 + u * 0.018 + l; return [Math.cos(a) * r, 1.435 + 0.045 * Math.sin(u * Math.PI * 0.62), Math.sin(a) * r * 0.85 + 0.004]; }; b.patch(collar, 0, 1, 0, 1, 0x566144, { nu: 6, nv: 30, lift: 0 });
    for (const s of [-1, 1]) {
      const leg = cloth([[s * 0.09, 0.8, 0, 0.09, 0.075], [s * 0.092, 0.72, 0.002, 0.088, 0.07], [s * 0.093, 0.62, 0.006, 0.081, 0.06], [s * 0.093, 0.52, 0.004, 0.074, 0.05], [s * 0.092, 0.43, 0, 0.07, 0.042]], 26, 2.1 + s);
      b.patch(leg, 0, 1, 0, 1, SUIT, { nu: 40, nv: 40, lift: 0 });
      const arm = cloth([[s * 0.165, 1.38, 0, 0.035, 0.045], [s * 0.2, 1.33, 0.004, 0.047, 0.056], [s * 0.219, 1.2, 0.012, 0.045, 0.052], [s * 0.226, 1.06, 0.02, 0.041, 0.046], [s * 0.226, 0.92, 0.03, 0.038, 0.041], [s * 0.224, 0.82, 0.036, 0.034, 0.036]], 30, 4.4 + s * 1.7);
      b.patch(arm, 0, 1, 0, 1, SUIT, { nu: 44, nv: 28, lift: 0 }); b.patch(arm, 0.95, 1, 0, 1, 0x4c563d, { nu: 2, nv: 28, lift: 0.004 });
      // Pockets on the thighs, with flaps and zips; one for maps with a clear front
      b.patch(leg, 0.12, 0.44, 0.13, 0.37, s > 0 ? 0x566144 : 0x5a6548, { nu: 12, nv: 12, lift: 0.007 }); b.patch(leg, 0.1, 0.17, 0.12, 0.38, 0x4c563d, { nu: 3, nv: 12, lift: 0.011 }); b.patch(leg, 0.6, 0.85, 0.15, 0.36, 0x566144, { nu: 8, nv: 10, lift: 0.006 }); b.patch(leg, 0.6, 0.617, 0.15, 0.36, STRAP, { nv: 10, lift: 0.0085 });
      // The flags of the two homes on the shoulders
      if (s > 0) { b.patch(arm, 0.17, 0.215, 0.13, 0.35, BLUE, { nu: 3, nv: 8, lift: 0.004 }); b.patch(arm, 0.215, 0.26, 0.13, 0.35, YELLOW, { nu: 3, nv: 8, lift: 0.004 }); }
      else { b.patch(arm, 0.17, 0.26, 0.13, 0.35, BLUE, { nu: 5, nv: 8, lift: 0.004 }); b.patch(arm, 0.205, 0.225, 0.13, 0.35, YELLOW, { nu: 2, nv: 8, lift: 0.0055 }); b.patch(arm, 0.17, 0.26, 0.255, 0.285, YELLOW, { nu: 5, nv: 2, lift: 0.0055 }); }
    }
    // The zip down the middle, and the life vest over the chest: two fat collars, a belt, pouches and a red toggle
    b.patch(body, 0.04, 0.97, 0.243, 0.257, 0x3b4433, { nu: 48, lift: 0.004 }); b.patch(body, 0.04, 0.97, 0.2485, 0.2515, 0xa9a48f, { nu: 48, lift: 0.0055 });
    for (const s of [-1, 1]) {
      const pad = (t: number): P => { const y = 1.435 - t * 0.31, x = s * (0.068 + 0.035 * Math.sin(Math.min(1, t * 1.5) * Math.PI / 2)); return [x, y, 0.048 + 0.047 * Math.sin(Math.min(1, t * 2.2) * Math.PI / 2)]; };
      const vest: Surface = (u, v, l = 0) => { const [x, y, d] = pad(u), a = v * Math.PI * 2, r = 0.034 * Math.min(1, Math.sin(Math.min(1, Math.max(0.001, u)) * Math.PI) ** 0.35 + 0.02) * (1 + 0.05 * Math.sin(u * 38 + s)) + l; return [x + Math.cos(a) * r, y, d + Math.sin(a) * r * 0.62]; };
      b.patch(vest, 0, 1, 0, 1, VEST, { nu: 40, nv: 22, lift: 0 }); for (const u of [0.24, 0.52, 0.8]) b.patch(vest, u, u + 0.035, 0, 0.5, STRAP, { nu: 2, nv: 14, lift: 0.003 });
      b.box(s * 0.108, 0.098, 0.044, 1.0, 1.075, 0.018, VEST, 0x465041, 0.008); b.box(s * 0.108, 0.117, 0.044, 1.052, 1.08, 0.004, 0x30372d, undefined, 0); b.drum('z', [s * 0.108, 1.061, 0.12], 0, 0.004, 0.006, STEEL, 12);
    }
    b.patch(body, 0.545, 0.6, 0, 1, STRAP, { nu: 3, nv: 48, lift: 0.009 }); b.box(0, 0.094, 0.03, 1.083, 1.123, 0.007, DARK, FRAME, 0.004); b.box(0, 0.103, 0.017, 1.093, 1.113, 0.003, STEEL, undefined, 0);
    b.rod([-0.075, 1.17, 0.112], [-0.072, 1.12, 0.122], 0.004, 0xc9452f, 8); b.box(-0.072, 0.123, 0.013, 1.094, 1.122, 0.005, 0xc9452f, undefined, 0.003);
  });
  // Flying boots, toes towards you, laced, with thick soles
  for (const s of [-1, 1]) b.through(placed(0.075 + s * 0.068, 0.125, z + 0.03 - s * 0.015, 0, -0.5 + s * 0.07), () => {
    b.skin([[-0.075, 0.03, 0.026, 0], [-0.05, 0.043, 0.026, 0], [0.04, 0.044, 0.026, 0], [0.11, 0.05, 0.026, 0], [0.16, 0.042, 0.027, 0.003], [0.185, 0.02, 0.026, 0.008]].map(r => [...r, 3.4]) as [number, number, number, number, number][], 0x16181a, { sides: 24, steps: 4 });
    b.skin([[-0.073, 0.02, 0.07, 0.024], [-0.05, 0.039, 0.1, 0.022], [0, 0.041, 0.115, 0.022], [0.05, 0.042, 0.098, 0.022], [0.1, 0.046, 0.078, 0.022], [0.15, 0.039, 0.066, 0.022], [0.178, 0.015, 0.045, 0.024]], 0x2c2a28, { sides: 24, steps: 5 });
    const shaft = cloth([[0, 0.05, -0.02, 0.041, 0.055], [0, 0.11, -0.022, 0.041, 0.056], [0, 0.17, -0.025, 0.045, 0.053], [0, 0.225, -0.025, 0.049, 0.054]], 13, s * 2); b.patch(shaft, 0, 1, 0, 1, 0x2c2a28, { nu: 14, nv: 28, lift: 0 }); b.patch(shaft, 0.94, 1, 0, 1, 0x1d1c1b, { nv: 28, lift: 0.003 });
    for (let k = 0; k < 6; k++) { const y = 0.1 + k * 0.021, f = 0.034 - k * 0.0012; b.rod([-0.019, y, f], [0.019, y + 0.013, f], 0.0022, 0x6d6a60, 6); b.rod([0.019, y, f], [-0.019, y + 0.013, f], 0.0022, 0x6d6a60, 6); }
  });
  // Folded towel and a tin mug beside the helmet
  b.box(0.185, z - 0.03, 0.062, SHELF, SHELF + 0.035, 0.12, 0x8fa9b8, undefined, 0.012); b.box(0.185, z - 0.03, 0.06, SHELF + 0.036, SHELF + 0.07, 0.118, 0xb8c6cb, undefined, 0.012);
  b.lathe('y', [0.19, SHELF + 0.071, z + 0.02], [[0, 0], [0, 0.036], [0.075, 0.038, 0x2f4a5c], [0.077, 0.036], [0.01, 0.034, 0x9fb0b8], [0.01, 0]], 0x3d6076, 24);
  const g = new THREE.Group(), glass = new THREE.Mesh(gloss.geometry(), new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x2c363c, shininess: 9, side: THREE.DoubleSide }));
  g.add(solid(b.mesh()), glass); return g;
}

/** Sharp words on a small plate. */
function plate(wide: number, high: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const canvas = document.createElement('canvas'), k = 2400; canvas.width = Math.round(wide * k); canvas.height = Math.round(high * k);
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, high), new THREE.MeshStandardMaterial({ roughness: 0.9, map }));
  const redo = (p = paint) => { p(canvas.getContext('2d')!, canvas.width, canvas.height); map.needsUpdate = true; };
  redo(); return { m, redo };
}
const FONT = '"DejaVu Sans Mono", Menlo, Consolas, monospace';
/** The strip with a pilot's name in its little frame. Without a name it is empty. */
const tag = (name: string) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = name ? '#efe9d6' : '#8d978f'; c.fillRect(0, 0, w, h);
  let size = h * 0.56; c.font = `bold ${size}px ${FONT}`; const wide = c.measureText(name).width; if (wide > w * 0.9) { size *= w * 0.9 / wide; c.font = `bold ${size}px ${FONT}`; }
  c.fillStyle = '#1d2a26'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, w / 2, h * 0.53);
};
/** A card on the inside of the door: one pencil stroke for each mission flown to its end, crossed off in fives. */
const tally = (done: number) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = '#ece5cf'; c.fillRect(0, 0, w, h); c.fillStyle = '#6b4a1c'; c.font = `bold ${h * 0.085}px ${FONT}`; c.textAlign = 'center'; c.fillText('MISSIONS', w / 2, h * 0.125); c.fillRect(w * 0.08, h * 0.16, w * 0.84, 2);
  c.strokeStyle = '#2b3440'; c.lineCap = 'round'; const most = 100, show = Math.min(most, done), col = w * 0.84 / 4, row = h * 0.76 / 5; c.lineWidth = w * 0.011;
  for (let k = 0; k < show; k++) {
    const g = Math.floor(k / 5), x = w * 0.1 + g % 4 * col, y = h * 0.22 + Math.floor(g / 4) * row, q = k % 5, lean = Math.sin(k * 12.9) * w * 0.006; c.beginPath();
    if (q < 4) { c.moveTo(x + q * col * 0.18 + lean, y); c.lineTo(x + q * col * 0.18 - lean, y + row * 0.68); } else { c.moveTo(x - col * 0.08, y + row * 0.55); c.lineTo(x + col * 0.64, y + row * 0.1); } c.stroke();
  }
};
/** A postcard of home: a red cottage by the water, or a white house with sunflowers. */
const card = (north: boolean) => (c: CanvasRenderingContext2D, w: number, h: number) => {
  c.fillStyle = '#f3efe2'; c.fillRect(0, 0, w, h); const m = w * 0.04; c.save(); c.beginPath(); c.rect(m, m, w - 2 * m, h - 2 * m); c.clip();
  const sky = c.createLinearGradient(0, 0, 0, h * 0.6); sky.addColorStop(0, north ? '#7fa9c9' : '#6fa6d8'); sky.addColorStop(1, '#e9dcc0'); c.fillStyle = sky; c.fillRect(0, 0, w, h);
  const hills = (y: number, a: number, hue: string, s: number) => { c.fillStyle = hue; c.beginPath(); c.moveTo(0, h); for (let k = 0; k <= 30; k++) c.lineTo(w * k / 30, y + a * (Math.sin(k * 0.5 + s) + 0.5 * Math.sin(k * 1.3 + s * 2))); c.lineTo(w, h); c.fill(); };
  if (north) { hills(h * 0.4, h * 0.05, '#5f7f7d', 1); hills(h * 0.5, h * 0.025, '#38584a', 3); c.fillStyle = '#4f7f98'; c.fillRect(0, h * 0.58, w, h * 0.2); c.fillStyle = '#cfe0e6'; for (let k = 0; k < 9; k++) c.fillRect(w * (0.08 + k * 0.1), h * (0.61 + (k * 5 % 4) * 0.035), w * 0.05, 2); hills(h * 0.78, h * 0.02, '#6f8a4c', 5); } else { hills(h * 0.52, h * 0.025, '#7f9b58', 2); hills(h * 0.62, h * 0.015, '#d8b23c', 4); }
  const x = w * 0.56, y = h * (north ? 0.8 : 0.72), a = w * 0.24, t = h * 0.17;
  c.fillStyle = north ? '#9c3427' : '#f1ede0'; c.fillRect(x, y - t, a, t); c.fillStyle = north ? '#3a3f42' : '#b08a4a'; c.beginPath(); c.moveTo(x - a * 0.1, y - t); c.lineTo(x + a * 0.5, y - t * 1.85); c.lineTo(x + a * 1.1, y - t); c.fill();
  c.fillStyle = north ? '#f3efe2' : '#3f77a8'; for (const q of [0.12, 0.66]) c.fillRect(x + a * q, y - t * 0.72, a * 0.2, t * 0.34); c.fillRect(x + a * 0.41, y - t * 0.62, a * 0.17, t * 0.62);
  if (!north) for (let k = 0; k < 34; k++) { const q = w * ((k * 37 % 100) / 100), r = h * (0.78 + (k * 53 % 20) / 100), s = w * 0.017 * (0.7 + r / h * 0.5); c.strokeStyle = '#4b6b2c'; c.lineWidth = 2; c.beginPath(); c.moveTo(q, r); c.lineTo(q, r + h * 0.12); c.stroke(); c.fillStyle = '#efb92c'; c.beginPath(); c.arc(q, r, s, 0, 7); c.fill(); c.fillStyle = '#4a2f16'; c.beginPath(); c.arc(q, r, s * 0.45, 0, 7); c.fill(); }
  c.restore();
};

/** A door with its slots, handle and name. It turns on its left edge. */
class Door {
  readonly hinge = new THREE.Group();
  private name = plate(0.25, 0.05, tag('')); private count = plate(0.26, 0.3, tally(0));
  private said = ''; private done = 0;
  swing = 0;
  constructor(i: number, shape: THREE.Mesh) {
    this.hinge.position.set(standsAt(i) - BOX.half + 0.012, 0, 0.004); this.hinge.add(shape.clone());
    this.name.m.position.set(BOX.half - 0.012, 1.78, 0.0245); this.count.m.position.set(0.29, 1.43, -0.02); this.count.m.rotation.y = Math.PI; this.count.m.rotation.z = 0.025;
    const home = plate(0.24, 0.17, card(i % 2 === 0)); home.m.position.set(0.27, 1.14, -0.02); home.m.rotation.set(0, Math.PI, -0.04);
    this.hinge.add(this.name.m, this.count.m, home.m); solid(this.hinge);
  }
  show(name: string, done: number) { if (name !== this.said) this.name.redo(tag(this.said = name)); if (done !== this.done) this.count.redo(tally(this.done = done)); }
  turn(k: number) { this.swing = k; this.hinge.rotation.y = -OPEN * smooth(0, 1, k); }
}
function leaf() {
  const b = new Shape(), w = BOX.half * 2 - 0.02, { low, high } = BOX;
  // A folded sheet: face, turned edges, and a stiffening strip behind
  b.box(w / 2, 0.01, w / 2, low, high, 0.007, GREEN, undefined, 0.0); for (const x of [0.006, w - 0.006]) b.box(x, 0, 0.006, low, high, 0.017, GREEN, undefined, 0); for (const y of [low, high - 0.012]) b.box(w / 2, 0, w / 2, y, y + 0.012, 0.017, GREEN, undefined, 0);
  for (const y0 of [0.26, 1.86]) for (let k = 0; k < 5; k++) { const y = y0 + k * 0.026; b.quad([w * 0.3, y, 0.0185], [w * 0.7, y, 0.0185], [w * 0.7, y + 0.012, 0.028], [w * 0.3, y + 0.012, 0.028], 0x6f8277); b.quad([w * 0.3, y - 0.008, 0.0178], [w * 0.7, y - 0.008, 0.0178], [w * 0.7, y, 0.0178], [w * 0.3, y, 0.0178], 0x1c211f); }
  b.box(w / 2, 0.019, 0.137, 1.744, 1.816, 0.003, STEEL, undefined, 0); b.box(w / 2, 0.0215, 0.127, 1.754, 1.806, 0.002, DARK, undefined, 0);
  b.box(w - 0.055, 0.02, 0.019, 1.0, 1.16, 0.004, STEEL, undefined, 0.002); b.rod([w - 0.055, 1.12, 0.022], [w - 0.055, 1.12, 0.045], 0.008, STEEL, 12); b.box(w - 0.055, 0.048, 0.009, 1.03, 1.135, 0.005, 0x9aa3a6, undefined, 0.003); b.drum('z', [w - 0.055, 1.02, 0.024], 0, 0.002, 0.005, DARK, 12);
  for (const y of [0.35, 1.08, 1.82]) b.drum('y', [0, y, 0.014], -0.045, 0.045, 0.008, STEEL, 12);
  return b.mesh();
}

/** Plain light from all sides, before the room lights itself and most of it goes. */
const ALL = 1.35;
const EYE: P = [0, 1.5, 1.4];
export interface Owner { name: string; done: number }
/** The changing room with a locker for every pilot. Yours stands open; the log lies beside it on paper. */
export class LockerRoom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(33, 16 / 9, 0.1, 30);
  private doors: Door[] = []; private gear: THREE.Object3D[] = [];
  private mine = -1; private x = 0; private back = 0; private time = 0; private all = new THREE.HemisphereLight(0xf6f4ee, 0x85857f, ALL); private lit = false;
  /** Motion off. */
  still = false;
  /** Give back all memory. The room is built anew for the next visit. */
  dispose() { release(this.scene); }
  constructor() {
    this.scene.background = new THREE.Color(0x14120e);
    const lamp = new THREE.SpotLight(0xffe9cc, 3.3, 0, 0.85, 0.7, 0), fill = new THREE.SpotLight(0xbfd4e6, 1.1, 0, 0.9, 0.9, 0);
    lamp.position.set(1.5, 3.3, 3.3); lamp.target.position.set(0, 1, -0.3); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 9; lamp.shadow.normalBias = 0.008; lamp.shadow.bias = -0.0004;
    fill.position.set(-4, 2.2, 3); fill.target.position.set(0, 1, 0);
    const shape = leaf(), all = gear();
    for (let i = 0; i < COUNT; i++) { const d = new Door(i, shape), g = i ? all.clone() : all; g.position.x = standsAt(i); this.doors.push(d); this.gear.push(g); this.scene.add(d.hinge, g); }
    lamp.color.setHex(0xfff6ea); fill.color.setHex(0xdfe8ee);
    // A long lamp under the roof, for its shine on the doors
    const tube = new Shape(); for (const x of [-1.6, 1.6]) tube.box(x, 1.6, 0.75, 2.95, 3.0, 0.08, 0xffffff, undefined, 0); const glow = tube.mesh(true); (glow.material as THREE.MeshBasicMaterial).color.setScalar(3);
    this.scene.add(room(), lamp, lamp.target, fill, fill.target, glow, this.all); dress(this.scene, matter({ low: [-6, 0, WALL], high: [6, 3.2, FAR], eye: EYE }), KIT, 'enamel');
  }
  /** Whose lockers these are, and which one is yours; -1 if nobody has been chosen. */
  show(owners: Owner[], mine: number) {
    const first = !this.time;
    this.doors.forEach((d, i) => { d.show(owners[i]?.name ?? '', owners[i]?.done ?? 0); });
    this.mine = mine;
    if (first || this.still) { this.x = this.goal; this.back = +(mine < 0); }
  }
  /** Start with every door shut, so that yours opens as you arrive. */
  arrive() { for (const d of this.doors) d.turn(this.still && d === this.doors[this.mine] ? 1 : 0); this.x = this.goal; this.back = +(this.mine < 0); }
  private get goal() { return this.mine < 0 ? 0 : standsAt(this.mine); }
  /** The graphics chip has lost its memory: draw the light and the shadows of the room again. */
  relight() { this.lit = false; }
  draw(r: THREE.WebGLRenderer, dt: number, free: Free) {
    this.time += dt;
    const ease = this.still ? 1 : 1 - Math.exp(-dt * 5), t = this.still ? 0 : this.time;
    this.x += (this.goal - this.x) * ease; this.back += (+(this.mine < 0) - this.back) * ease;
    this.doors.forEach((d, i) => { const to = +(i === this.mine); if (d.swing !== to) d.turn(this.still ? to : to > d.swing ? Math.min(1, d.swing + dt / 0.9) : Math.max(0, d.swing - dt / 0.5)); this.gear[i].visible = d.swing > 0; });
    // The whole locker with its open door fits beside the paper.
    const c = this.camera, room = (free.right - free.left), need = 1.5 + this.back * 1.6, tall = 2 * Math.tan(c.fov * Math.PI / 360), far = Math.max(2.45 / (tall * 0.94), need / (tall * 16 / 9 * room));
    c.position.set(this.x + 0.14 + 0.03 * Math.sin(t * 0.23), 1.5 + 0.012 * Math.sin(t * 0.37), far); c.lookAt(this.x - 0.13 * (1 - this.back), 1.17, -0.1);
    c.setViewOffset(1920, 1080, (0.5 - (free.left + free.right) / 2) * 1920, 0, 1920, 1080); c.updateMatrixWorld();
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = true;
    if (!this.lit) { this.lit = true; this.all.intensity = ALL; settle(r, this.scene, new THREE.Vector3(...EYE), this.all, 0.3, 1); }
    develop(r, this.scene, c); r.shadowMap.autoUpdate = auto;
  }
}
