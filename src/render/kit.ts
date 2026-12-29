import { type P, type Paint, Shape, placed } from './shape';

/** Parts that many vehicles share: wheels, tracks, cabs, hatches and the kit that crews hang on the outside. */
const RUBBER = 0x1c1d1b, STEEL = 0x6d7268, DARK = 0x23261f, GLASS = 0x24343a, LAMP = 0xe8e2c4, WOOD = 0x7b6a48, RED = 0x9c3a2c;
const at = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A flat plate cut into fields, so that camouflage can run across it. */
export function plate(b: Shape, p: [P, P, P, P], paint: Paint, n = 1, m = 1) {
  if (typeof paint === 'number') n = m = 1;
  const q = (u: number, v: number) => at(at(p[0], p[1], u), at(p[3], p[2], u), v);
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.quad(q(i / n, j / m), q((i + 1) / n, j / m), q((i + 1) / n, (j + 1) / m), q(i / n, (j + 1) / m), paint);
}
/** A hull seen from the side as front to back points, with sloped ends: z, bottom and top. */
export function hull(b: Shape, w: number, side: [z: number, low: number, high: number][], paint: Paint, top: Paint, under = DARK) {
  for (let i = 1; i < side.length; i++) {
    const [z0, l0, h0] = side[i - 1], [z1, l1, h1] = side[i], n = Math.max(1, Math.round(Math.hypot(z1 - z0, h1 - h0) / 0.42));
    for (const s of [-1, 1]) plate(b, [[s * w, l0, z0], [s * w, l1, z1], [s * w, h1, z1], [s * w, h0, z0]], paint, n, 3);
    plate(b, [[-w, h0, z0], [-w, h1, z1], [w, h1, z1], [w, h0, z0]], top, n, 6);
    b.quad([-w, l0, z0], [w, l0, z0], [w, l1, z1], [-w, l1, z1], under);
  }
  for (const [z, l, h] of [side[0], side[side.length - 1]]) plate(b, [[-w, l, z], [w, l, z], [w, h, z], [-w, h, z]], paint, 6, 2);
}
/** A wheel across the vehicle, standing on `y`: a profiled tyre `2w` wide, a dished rim and its nuts. */
export function wheel(b: Shape, x: number, y: number, z: number, r: number, w: number, rim: number, n = 20) {
  const c: P = [x, y + r * Math.cos(Math.PI / n), z];
  b.lathe('x', c, [[-w * 0.6, 0, rim], [-w * 0.6, r * 0.5, rim], [-w, r * 0.6, RUBBER], [-w, r * 0.86], [-w * 0.7, r], [w * 0.7, r], [w, r * 0.86], [w, r * 0.6, rim], [w * 0.6, r * 0.5], [w * 0.6, 0]], RUBBER, n);
  // Tread blocks
  for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, d = 0.09, p = (t: number, q: number, X: number): P => [x + X, c[1] + Math.cos(t) * q, z + Math.sin(t) * q]; for (const s of [-1, 1]) b.quad(p(a - d, r * 0.97, s * w), p(a + d, r * 0.97, s * w), p(a + d, r * 0.84, s * w * 1.03), p(a - d, r * 0.84, s * w * 1.03), 0x2a2b28); }
  const s = Math.sign(x) || 1;
  b.drum('x', c, s > 0 ? w * 0.55 : -w * 0.95, s > 0 ? w * 0.95 : -w * 0.55, r * 0.2, STEEL, 10);
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; b.drum('x', [x, c[1] + Math.cos(a) * r * 0.34, z + Math.sin(a) * r * 0.34], s > 0 ? w * 0.6 : -w * 0.72, s > 0 ? w * 0.72 : -w * 0.6, r * 0.055, STEEL, 5); }
}
export const wheels = (b: Shape, x: number, y: number, r: number, zs: number[], rim: number, w = 0.2) => { for (const s of [-1, 1]) for (const z of zs) wheel(b, s * x, y, z, r, w, rim); };

/** Tracks of single links around a drive wheel, an idler, road wheels and return rollers. */
export function tracks(b: Shape, x: number, y: number, long: number, count: number, rim: number, w = 0.27) {
  const path: [number, number][] = [], r = 0.4, e = long - 0.4, up = y + 0.6, arc = (z: number, a0: number, a1: number) => { for (let k = 0; k <= 9; k++) { const a = (a0 + (a1 - a0) * k / 9) * Math.PI / 180; path.push([z + Math.cos(a) * r, up + Math.sin(a) * r]); } };
  path.push([-long + 0.85, y], [long - 0.85, y]);
  arc(e, -50, 90);
  path.push([0, up + r - 0.05]);
  arc(-e, 90, 230);
  // Walk along the loop and lay a link every 15 cm
  const loop = [...path, path[0]], links: { z: number; h: number; dz: number; dh: number }[] = [];
  let left = 0;
  for (let i = 1; i < loop.length; i++) {
    const [z0, h0] = loop[i - 1], [z1, h1] = loop[i], l = Math.hypot(z1 - z0, h1 - h0);
    for (; left < l; left += 0.15) links.push({ z: z0 + (z1 - z0) * left / l, h: h0 + (h1 - h0) * left / l, dz: (z1 - z0) / l, dh: (h1 - h0) / l });
    left -= l;
  }
  for (const s of [-1, 1]) {
    const X = s * x;
    for (const { z, h, dz, dh } of links) {
      // Going round this way, inwards is to the left of the direction of travel.
      const p = (u: number, t: number, q: number): P => [X + q * w, Math.max(y, h + dh * u + dz * t), z + dz * u - dh * t];
      b.quad(p(0, 0, -1), p(0.125, 0, -1), p(0.125, 0, 1), p(0, 0, 1), 0x33342e); b.quad(p(0, 0.055, -1), p(0.125, 0.055, -1), p(0.125, 0.055, 1), p(0, 0.055, 1), RUBBER);
      for (const q of [-1, 1]) b.quad(p(0, 0, q), p(0.125, 0, q), p(0.125, 0.055, q), p(0, 0.055, q), 0x3c3d36);
      b.quad(p(0.05, 0.055, 0), p(0.1, 0.055, 0), p(0.09, 0.12, 0), p(0.06, 0.12, 0), STEEL);
    }
    const disc = (z: number, h: number, q: number, n: number, holes: number) => {
      b.lathe('x', [X, h, z], [[-w * 0.8, 0, rim], [-w * 0.8, q * 0.8, RUBBER], [-w * 0.8, q], [-0.05, q], [-0.04, q * 0.8], [0.04, q * 0.8], [0.05, q], [w * 0.8, q], [w * 0.8, q * 0.8, rim], [w * 0.55, q * 0.62], [w * 0.55, q * 0.3], [w * 0.95, q * 0.24], [w * 0.95, 0]], rim, n);
      for (let k = 0; k < holes; k++) { const a = k / holes * Math.PI * 2; b.drum('x', [X, h + Math.cos(a) * q * 0.46, z + Math.sin(a) * q * 0.46], s * w * 0.56 - 0.01, s * w * 0.56 + 0.015, q * 0.09, DARK, 6); }
    };
    for (let k = 0; k < count; k++) disc(-long + 1.05 + k * (2 * long - 2.1) / (count - 1), y + 0.4, 0.335, 20, 6);
    for (const z of [-e, e]) disc(z, up, 0.33, 18, 8);
    // Teeth of the drive wheel at the back
    for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, c = Math.cos(a), n = Math.sin(a); b.quad([X + s * w * 0.6, up + c * 0.33 - n * 0.05, e + n * 0.33 + c * 0.05], [X + s * w * 0.6, up + c * 0.33 + n * 0.05, e + n * 0.33 - c * 0.05], [X + s * w * 0.6, up + c * 0.4, e + n * 0.4], [X + s * w * 0.6, up + c * 0.4, e + n * 0.4], STEEL); }
    for (const z of [-long * 0.42, 0, long * 0.42]) b.drum('x', [X, up + r - 0.17, z], -w * 0.6, w * 0.6, 0.085, rim, 10);
  }
}
/** A round hatch with hinge, handle and vision blocks around it. */
export function hatch(b: Shape, x: number, y: number, z: number, r: number, hex: number, blocks = 0) {
  b.lathe('y', [x, y, z], [[0, r * 1.12], [0.05, r * 1.1], [0.06, r], [0.1, r * 0.92], [0.11, 0]], hex, 18);
  b.box(x, z + r, r * 0.4, y, y + 0.12, 0.04, STEEL); b.rod([x - r * 0.3, y + 0.14, z - r * 0.4], [x + r * 0.3, y + 0.14, z - r * 0.4], 0.012, STEEL, 5);
  for (let k = 0; k < blocks; k++) { const a = Math.PI + (k - (blocks - 1) / 2) * 0.62; b.through(placed(x + Math.sin(a) * r * 1.25, y, z + Math.cos(a) * r * 1.25, 0, a), () => { b.box(0, 0, 0.07, 0, 0.11, 0.05, hex); b.box(0, 0.052, 0.055, 0.035, 0.09, 0.004, GLASS); }); }
}
export function lamp(b: Shape, x: number, y: number, z: number, r = 0.09) { b.lathe('z', [x, y, z], [[-0.07, 0, LAMP], [-0.05, r * 0.85, STEEL], [-0.06, r], [0.03, r], [0.08, r * 0.4], [0.08, 0]], LAMP, 12); }
export const whip = (b: Shape, x: number, y: number, z: number, h: number) => { b.drum('y', [x, y, z], 0, 0.12, 0.035, DARK, 8); b.rod([x, y + 0.1, z], [x, y + h, z + h * 0.12], 0.012, DARK, 4, 0.005); };
/** Smoke launchers: a fan of short tubes. */
export function smokes(b: Shape, x: number, y: number, z: number, n: number, hex: number) { const s = Math.sign(x) || 1; for (let k = 0; k < n; k++) b.through(placed(x + s * k * 0.015, y + (k % 2) * 0.13, z + Math.floor(k / 2) * 0.13, 0.45, -s * (0.5 + k * 0.1)), () => b.lathe('z', [0, 0, 0], [[-0.2, 0, DARK], [-0.2, 0.04, hex], [-0.2, 0.05], [0.05, 0.05], [0.05, 0]], hex, 8)); }
/** Boxes, cans, a rolled tarpaulin and tools along a rail. */
export function stowage(b: Shape, x: number, y: number, z: number, hex: number, turn = 0) {
  b.through(placed(x, y, z, 0, turn), () => {
    b.box(-0.5, 0, 0.24, 0, 0.26, 0.15, hex); b.box(-0.5, -0.155, 0.04, 0.12, 0.18, 0.01, STEEL);
    for (const k of [0, 1]) { b.box(k * 0.2, 0, 0.08, 0, 0.36, 0.13, 0x4a5336); b.rod([k * 0.2 - 0.04, 0.4, 0], [k * 0.2 + 0.04, 0.4, 0], 0.012, STEEL, 5); }
    b.rod([0.35, 0.12, 0], [1.05, 0.12, 0], 0.11, 0x6f6b4c, 10); for (const k of [0.5, 0.9]) b.rod([k - 0.02, 0.12, 0], [k + 0.02, 0.12, 0], 0.118, DARK, 10);
  });
}
export function shovel(b: Shape, a: P, c: P) { b.rod(a, c, 0.018, WOOD, 6); const d = at(a, c, 1.18); b.rod(c, d, 0.05, STEEL, 4, 0.075); }
export const hook = (b: Shape, x: number, y: number, z: number) => { b.box(x, z, 0.05, y - 0.06, y + 0.06, 0.06, STEEL); b.lathe('x', [x, y, z + Math.sign(z) * 0.1], [[-0.015, 0.035], [-0.015, 0.065], [0.015, 0.065], [0.015, 0.035]], RED, 10); };

/** The cab of a military lorry: from its front at `z`, `long` metres deep, standing on `y`. */
export function cab(b: Shape, w: number, y: number, z: number, long: number, high: number, paint: Paint, trim: number) {
  const m = z + long, waist = y + high * 0.52, top = y + high, lean = 0.22;
  hull(b, w, [[z, y, waist - 0.05], [z + 0.06, y, waist], [z + 0.06 + lean, y, top - 0.08], [z + 0.3 + lean, y, top], [m - 0.08, y, top], [m, y, top - 0.06]], paint, paint);
  const front = (x: number, t: number, out = 0.025): P => [x, waist + (top - 0.08 - waist) * t, z + 0.06 + lean * t - out];
  // Windscreen in two panes, wipers, sun visor
  for (const s of [-1, 1]) { b.quad(front(s * 0.05, 0.14), front(s * (w - 0.1), 0.14), front(s * (w - 0.14), 0.88), front(s * 0.05, 0.88), GLASS); b.rod(front(s * 0.4, 0.12, 0.04), front(s * 0.62, 0.62, 0.04), 0.01, DARK, 4); }
  b.quad([-w + 0.05, top - 0.03, z + lean], [w - 0.05, top - 0.03, z + lean], [w - 0.05, top - 0.12, z + lean - 0.24], [-w + 0.05, top - 0.12, z + lean - 0.24], trim);
  // Radiator slats, lamps behind bars, bumper with steps and hooks
  for (let k = 0; k < 6; k++) b.box(0, z - 0.01, w * 0.5, y + 0.22 + k * 0.1, y + 0.27 + k * 0.1, 0.025, DARK);
  b.box(0, z - 0.1, w + 0.03, y - 0.16, y + 0.1, 0.1, trim);
  for (const s of [-1, 1]) {
    lamp(b, s * w * 0.76, y + 0.36, z - 0.02, 0.12); b.box(s * w * 0.76, z - 0.03, 0.05, y + 0.54, y + 0.6, 0.03, 0xd08a35);
    for (const k of [-0.06, 0.06]) b.rod([s * w * 0.76 + k, y + 0.22, z - 0.1], [s * w * 0.76 + k, y + 0.5, z - 0.1], 0.01, STEEL, 4);
    hook(b, s * w * 0.45, y - 0.03, z - 0.2);
    // Side window, door joint, handle, step and mirror
    const X = s * (w + 0.012), d0 = z + 0.42, d1 = m - 0.18;
    b.quad([X, waist + 0.06, d0 + 0.04], [X, waist + 0.06, d1 - 0.06], [X, top - 0.14, d1 - 0.06], [X, top - 0.14, d0 + 0.12], GLASS);
    for (const [z0, y0, z1, y1] of [[d0, y + 0.1, d0, top - 0.08], [d1, y + 0.1, d1, top - 0.08], [d0, y + 0.1, d1, y + 0.1], [d0, top - 0.08, d1, top - 0.08]]) b.rod([X, y0, z0], [X, y1, z1], 0.011, DARK, 3);
    b.box(X, d1 - 0.16, 0.02, waist - 0.12, waist - 0.08, 0.07, STEEL); b.box(s * (w + 0.02), (d0 + d1) / 2, 0.09, y - 0.18, y - 0.14, 0.24, STEEL);
    b.rod([s * w, top - 0.25, z + 0.25], [s * (w + 0.26), top - 0.3, z + 0.12], 0.014, DARK, 5); b.box(s * (w + 0.27), z + 0.12, 0.09, top - 0.66, top - 0.28, 0.025, DARK);
  }
  hatch(b, w * 0.4, top - 0.02, m - 0.45, 0.24, trim);
}
/** Frame, axles, tanks and springs below a lorry, from z0 to z1. */
export function chassis(b: Shape, y: number, z0: number, z1: number, axles: number[], track: number, hex: number) {
  const mid = (z0 + z1) / 2, half = (z1 - z0) / 2;
  for (const s of [-1, 1]) { b.box(s * 0.42, mid, 0.06, y + 0.72, y + 0.98, half, DARK); for (const z of axles) { b.box(s * 0.62, z, 0.05, y + 0.62, y + 0.7, 0.42, STEEL); b.box(s * track, z, 0.25, y + 1.17, y + 1.21, 0.68, DARK); } }
  for (const z of axles) { b.rod([-track, y + 0.55, z], [track, y + 0.55, z], 0.06, DARK, 8); b.lathe('x', [0, y + 0.55, z], [[-0.2, 0.05], [-0.1, 0.17], [0.1, 0.17], [0.2, 0.05]], DARK, 12); }
  for (let z = z0 + 0.5; z < z1; z += 1.3) b.box(0, z, 0.42, y + 0.76, y + 0.92, 0.05, DARK);
  b.drum('z', [track - 0.12, y + 0.72, (axles[0] + axles[1]) / 2], -0.6, 0.6, 0.27, hex, 16, STEEL); b.box(-track + 0.12, (axles[0] + axles[1]) / 2, 0.26, y + 0.45, y + 0.95, 0.5, hex);
  b.box(0, z1, track + 0.1, y + 0.66, y + 0.8, 0.05, DARK); for (const s of [-1, 1]) { b.box(s * (track - 0.05), z1 + 0.05, 0.1, y + 0.67, y + 0.78, 0.02, RED); hook(b, s * 0.4, y + 0.72, z1 + 0.05); }
}
