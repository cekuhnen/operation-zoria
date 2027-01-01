import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import type { JetDamage } from './jetDamage';
import { largeDamage } from './largeDamage';
import { type P, Shape } from './shape';

/** Place along the hull, and height or turn. */
type P2 = [number, number];

const UPPER = 0xa0a3a2, LOWER = 0x9a9d9c, PLANK = 0xa2a5a4, JOINT = 0x8e9190, GAP = 0x5b605f, DARK = 0x1b1f23, GLASS = 0x222f37, METAL = 0xc4c8ca, EDGE = 0x6d7376, LIGHT = 0xe9ebe8, BLUE = 0x1f5fa8, YELLOW = 0xf0c93a;

/**
 * Saab GlobalEye, S 106 in the Swedish Air Force, modelled by hand on the airframe it is built from, the Bombardier Global 6500: 30.3 m long, 28.7 m span.
 * Places and sizes were worked out from photographs of the real one, taken from both sides, from below and from above, with the span as the scale.
 * What makes it a radar plane: the long narrow box ("ski-box") with the 10 m antenna on open legs above its back, tilted a little nose down, a radome for the sea radar
 * under the wing root, a camera under the front, fins on the tailplane and strakes under the tail. One warm grey all over. No unit markings, only the flag.
 */
export class GlobalEye {
  readonly group = new THREE.Group();
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor() {
    const b = new Shape();
    // A slim nose that droops, with the windscreen where the top line climbs
    const hull = b.skin([[-14.6, 0.04, -0.66, -0.76, 2], [-14.45, 0.16, -0.5, -0.88, 2], [-14.15, 0.32, -0.27, -1.01, 2], [-13.75, 0.56, 0.01, -1.15, 2], [-13.3, 0.8, 0.24, -1.25, 2], [-12.9, 0.98, 0.42, -1.31, 2], [-12.6, 1.07, 0.57, -1.34, 2], [-12.3, 1.15, 0.77, -1.36, 2.05], [-11.85, 1.24, 1.06, -1.38, 2.1], [-11.4, 1.3, 1.25, -1.38, 2.1], [-10.9, 1.33, 1.33, -1.38, 2.1], [-10.2, 1.34, 1.35, -1.38, 2.1], [3, 1.34, 1.35, -1.36, 2.1], [6, 1.2, 1.3, -1.02, 2.1], [8.6, 0.82, 1.06, -0.55, 2], [10.6, 0.42, 0.66, -0.26, 2], [11.5, 0.2, 0.34, -0.12, 2], [11.85, 0.05, 0.14, 0.04, 2]], [UPPER, LOWER], { sides: 40, steps: 3 });
    for (const z of [-13.75, -11.1, -9.2, -5.4, -2.2, 1, 3.6, 6.4, 9]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 40, lift: 0.006 });
    // Windscreen: two panes in front, on each side of a narrow post, and one beside each pilot. Corners as place along the hull and height.
    const turn = (z: number, y: number) => { let a = -0.1, c = 0.242; for (let k = 0; k < 24; k++) { const m = (a + c) / 2; if (hull(z, m)[1] < y) a = m; else c = m; } return a; };
    const pane = (corners: P2[], mirror: boolean) => {
      const at = (s: number, h: number): P => { const [z, y] = [0, 1].map(k => (corners[0][k] * (1 - s) + corners[1][k] * s) * (1 - h) + (corners[3][k] * (1 - s) + corners[2][k] * s) * h), v = turn(z, y); return hull(z, mirror ? 0.5 - v : v, 0.014); };
      for (let i = 0; i < 8; i++) for (let k = 0; k < 6; k++) b.quad(at(i / 8, k / 6), at(i / 8, (k + 1) / 6), at((i + 1) / 8, (k + 1) / 6), at((i + 1) / 8, k / 6), GLASS);
    };
    for (const mirror of [false, true]) {
      pane([[-12.86, 0.46], [-12.36, 0.36], [-12.06, 0.75], [-12.36, 0.8]], mirror);
      pane([[-12.28, 0.35], [-11.2, 0.3], [-11.24, 0.69], [-11.98, 0.74]], mirror);
      b.patch(hull, -11.55, -11.47, mirror ? 0.255 : 0.236, mirror ? 0.264 : 0.245, LIGHT, { lift: 0.02 });
    }
    // Cabin windows and doors with round corners: three windows on the left behind the door, nine on the right, one of them in the emergency exit
    const window = (z: number, v: number) => { for (let k = -4; k < 4; k++) { const w = 0.125 * (1 - Math.abs((k + 0.5) / 4) ** 4) ** 0.25; b.patch(hull, z - w, z + w, v + k * 0.0062, v + (k + 1) * 0.0062, GLASS, { lift: 0.014 }); } };
    const door = (z0: number, z1: number, v0: number, v1: number) => {
      const round = 0.16, path: P2[] = [], turnV = round / 8.6;
      for (const [z, v, a] of [[z1 - round, v1 - turnV, 0], [z0 + round, v1 - turnV, 1], [z0 + round, v0 + turnV, 2], [z1 - round, v0 + turnV, 3]]) for (let k = 0; k < 6; k++) { const w = (a + k / 5) * Math.PI / 2; path.push([z + Math.cos(w) * round, v + Math.sin(w) * turnV]); }
      const mid = [(z0 + z1) / 2, (v0 + v1) / 2], to = (q: P2, d: number): P => hull(q[0] - Math.sign(q[0] - mid[0]) * Math.min(d, Math.abs(q[0] - mid[0])), q[1] - Math.sign(q[1] - mid[1]) * Math.min(d / 8.6, Math.abs(q[1] - mid[1])), 0.012);
      path.forEach((q, i) => { const n = path[(i + 1) % path.length], steps = Math.max(1, Math.round(Math.abs(n[1] - q[1]) / 0.03)); for (let k = 0; k < steps; k++) { const m = (f: number): P2 => [q[0] + (n[0] - q[0]) * f, q[1] + (n[1] - q[1]) * f], c = m(k / steps), d = m((k + 1) / steps); b.quad(to(c, 0), to(d, 0), to(d, 0.045), to(c, 0.045), LIGHT); } });
    };
    for (const z of [-8.85, -8.03, -7.23]) window(z, 0.476);
    for (const z of [-8.85, -8.03, -7.23, -5.6, -4.79, -3.95, -3.2, -2.32, -1.43]) window(z, 0.024);
    door(-10.48, -9.58, 0.366, 0.64); door(-2.7, -1.94, -0.046, 0.084);
    // Exhaust of the small engine in the tail
    b.lathe('x', [0.3, 0.12, 11.15], [[-0.04, 0.12, DARK], [0.045, 0.12, DARK], [0.045, 0]], DARK, 14);

    // The radar: a long box, only 40 cm wide and highest at the back. Its front has a small nose with air slots above it and a raked chin below.
    const over = (z: number) => 3.16 + (z + 2.1) * 0.075, side: [number, number][] = [[-6.9, 0.48], [-7.2, 0.36], [-7.28, 0.27], [-7.24, 0.09], [-7.06, 0], [-6.86, -0.44], [-6.6, -0.53], [-6.2, -0.53], [-5.75, -0.46], [-1.35, -0.46], [-0.95, -0.55], [-0.35, -0.55], [0.35, -0.46], [2.4, -0.46], [2.72, -0.34], [2.9, -0.12], [2.9, 0.32], [2.72, 0.48]];
    const loop = side.map(([z, h]) => new THREE.Vector2(z, over(z) + h)), inner = loop.map((q, i) => {
      const a = loop[(i + loop.length - 1) % loop.length], c = loop[(i + 1) % loop.length], n1 = new THREE.Vector2(q.y - a.y, a.x - q.x).normalize(), n2 = new THREE.Vector2(c.y - q.y, q.x - c.x).normalize(), n = n1.add(n2).normalize();
      return q.clone().addScaledVector(n, -0.03);
    });
    const rims: [number, THREE.Vector2[]][] = [[-0.2, inner], [-0.17, loop], [0.17, loop], [0.2, inner]];
    for (let r = 1; r < rims.length; r++) for (let i = 0; i < loop.length; i++) { const n = (i + 1) % loop.length, [x0, a] = rims[r - 1], [x1, c] = rims[r]; b.quad([x0, a[i].y, a[i].x], [x0, a[n].y, a[n].x], [x1, c[n].y, c[n].x], [x1, c[i].y, c[i].x], PLANK); }
    for (const [i, k, l] of THREE.ShapeUtils.triangulateShape(inner, [])) for (const x of [-0.2, 0.2]) { const p = (q: THREE.Vector2): P => [x, q.y, q.x]; if (x > 0) b.tri(p(inner[i]), p(inner[k]), p(inner[l]), PLANK); else b.tri(p(inner[i]), p(inner[l]), p(inner[k]), PLANK); }
    for (const x of [-0.126, -0.042, 0.042, 0.126]) b.quad([x - 0.027, over(-7.13) + 0.396, -7.13], [x + 0.027, over(-7.13) + 0.396, -7.13], [x + 0.027, over(-6.96) + 0.464, -6.96], [x - 0.027, over(-6.96) + 0.464, -6.96], DARK);
    b.quad([-0.13, over(-7.28) + 0.25, -7.29], [0.13, over(-7.28) + 0.25, -7.29], [0.13, over(-7.24) + 0.11, -7.255], [-0.13, over(-7.24) + 0.11, -7.255], DARK);
    b.quad([-0.1, over(2.9) - 0.05, 2.915], [0.1, over(2.9) - 0.05, 2.915], [0.1, over(2.9) + 0.25, 2.915], [-0.1, over(2.9) + 0.25, 2.915], DARK);
    for (const z of [-5.7, 2.35]) for (const x of [-0.206, 0.206]) b.quad([x, over(z) - 0.42, z], [x, over(z) - 0.42, z + 0.03], [x, over(z) + 0.44, z + 0.03], [x, over(z) + 0.44, z], JOINT);
    // Its legs: a pair in front with a brace to the back, and a pair behind the middle, each on a long low blister on the shoulder of the hull. You see through between them.
    for (const z of [-6.42, -0.55]) for (const s of [-1, 1]) {
      const under = over(z) - 0.5;
      b.skin([[z - 1.2, 0.1, 1.1, 0.9, 2], [z - 0.75, 0.3, 1.22, 0.78, 2], [z, 0.38, 1.275, 0.7, 2], [z + 0.75, 0.3, 1.22, 0.78, 2], [z + 1.2, 0.1, 1.1, 0.9, 2]], UPPER, { sides: 28, x: s * 0.62 });
      b.foil([[s * 0.68, 1.15, z - 0.14], [s * 0.68, 1.15, z + 0.16]], [[s * 0.13, under, z - 0.11], [s * 0.13, under, z + 0.13]], [0.07, 0.06], PLANK, { up: [0.94, s * 0.33, 0], chord: 8, span: 1 });
    }
    b.rod([0, 1.28, -4.86], [0, over(-6.15) - 0.5, -6.15], 0.085, PLANK, 10); b.rod([0, 1.28, -6.75], [0, over(-6.7) - 0.48, -6.7], 0.045, PLANK, 6);

    // Under the belly: the camera ball at the front of its fairing
    b.skin([[-10.75, 0.08, -1.25, -1.4, 2], [-10.4, 0.4, -1.1, -1.7, 2], [-10.1, 0.46, -1.05, -1.88, 2.1], [-9.65, 0.45, -1.05, -1.96, 2.1], [-9, 0.32, -1.1, -1.8, 2], [-8.2, 0.05, -1.3, -1.4, 2]], [UPPER, LOWER], { sides: 24 });
    b.lathe('x', [0, -1.76, -10.24], [[-0.21, 0], [-0.205, 0.07, GAP], [-0.19, 0.1, JOINT], [-0.13, 0.17], [0, 0.215], [0.13, 0.17], [0.19, 0.1, GAP], [0.205, 0.07], [0.21, 0]], JOINT, 18); b.drum('z', [0, -1.78, 0], -10.425, -10.3, 0.08, DARK, 14);
    // Two shapes that meet in a crease: the radome of the sea radar along the middle, and the fairing where the low wing goes through
    b.skin([[-7.2, 0.1, -1.2, -1.42, 2], [-6.75, 0.62, -1.08, -1.8, 2.1], [-6.2, 0.95, -1, -2.2, 2.2], [-5.4, 1.14, -0.95, -2.42, 2.2], [-4.6, 1.18, -0.95, -2.46, 2.2], [-3.6, 1.12, -0.95, -2.3, 2.2], [-2.4, 0.95, -1, -2.08, 2.2], [-1, 0.65, -1.1, -1.88, 2.1], [0.2, 0.1, -1.4, -1.65, 2]], [UPPER, LOWER], { sides: 32 });
    b.skin([[-6.9, 0.6, -0.95, -1.25, 2], [-6.2, 1.1, -0.82, -1.45, 2.4], [-5.2, 1.4, -0.62, -1.62, 2.8], [-4.2, 1.54, -0.48, -1.74, 3], [-2.2, 1.6, -0.42, -1.82, 3], [0.5, 1.62, -0.42, -1.82, 3], [2.8, 1.35, -0.5, -1.64, 2.8], [5, 0.2, -0.9, -1.15, 2.4]], [UPPER, LOWER], { sides: 32 });
    // Aerials: white blades and flat discs along the back, a blade under the nose, and the square white antenna of the satellite link on its base
    for (const z of [-7, -3, 1.2, 2.75, 4.45]) b.foil([[0, 1.3, z - 0.18], [0, 1.3, z + 0.12]], [[0, 1.68, z + 0.12], [0, 1.68, z + 0.32]], [0.035, 0.02], LIGHT, { up: [1, 0, 0], chord: 5, span: 1 });
    for (const z of [-7.75, -1.95]) b.drum('y', [0, 1.33, z], 0, 0.045, 0.15, LIGHT, 16);
    b.foil([[0, -1.34, -11.9], [0, -1.34, -11.56]], [[0, -1.72, -11.62], [0, -1.72, -11.42]], [0.035, 0.02], LIGHT, { up: [1, 0, 0], chord: 4, span: 1 });
    b.foil([[0, -1.02, 5.06], [0, -1.02, 5.38]], [[0, -1.38, 5.26], [0, -1.38, 5.46]], [0.035, 0.02], LIGHT, { up: [1, 0, 0], chord: 4, span: 1 });
    b.skin([[-10.45, 0.2, 1.33, 1.1, 4], [-10.25, 0.37, 1.41, 1.05, 5], [-9.25, 0.37, 1.41, 1.05, 5], [-9, 0.24, 1.34, 1.1, 4]], [PLANK, UPPER], { sides: 24 });
    b.box(0, -9.78, 0.24, 1.38, 1.445, 0.42, LIGHT);

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const rise = (x: number) => -1.12 + x * 0.071;
      // Swept wing with a kink where the inner part gets deeper
      const parts: [number, number, number][] = [[0.9, -4.6, 3.2], [4.9, -1.2, 3.15], [13.7, 5, 6.55]];
      for (let i = 1; i < 3; i++) {
        const [x0, f0, r0] = parts[i - 1], [x1, f1, r1] = parts[i];
        const w = b.foil([p(x0, rise(x0), f0), p(x0, rise(x0), r0)], [p(x1, rise(x1), f1), p(x1, rise(x1), r1)], [(r0 - f0) * 0.058, (r1 - f1) * 0.05], [UPPER, LOWER], { chord: 12, span: 8 });
        for (const g of [w.top, w.bottom]) {
          b.patch(g, 0.12, 0.126, 0, 1, JOINT, { nv: 8, lift: 0.006 }); b.patch(g, 0.74, 0.748, 0.04, 0.96, GAP, { nv: 8, lift: 0.006 });
          for (const v of [0.32, 0.66]) b.patch(g, 0.03, 1, v, v + 0.004, JOINT, { nu: 10, lift: 0.006 });
          b.patch(g, 0, 0.06, 0, 1, EDGE, { nu: 3, nv: 8, lift: 0.006 });
        }
      }
      // Landing lights in the front edge at the root
      for (const x of [1.72, 1.9, 2.08]) b.lathe('z', [s * x, rise(x), -4.6 + (x - 0.9) * 0.85], [[-0.05, 0], [-0.03, 0.05], [0.05, 0.07]], LIGHT, 10);
      // Fairings of the flap rails under the wing
      for (const [x, z, l] of [[3.4, 2.5, 1.3], [6.2, 2.9, 1.15], [8.9, 3.9, 1]]) b.skin([[z - l, 0.02, rise(x) - 0.08, rise(x) - 0.14, 2], [z - l * 0.3, 0.13, rise(x) - 0.02, rise(x) - 0.36, 2.2], [z + l * 0.7, 0.02, rise(x) - 0.03, rise(x) - 0.12, 2]], LOWER, { sides: 10, x: s * x, steps: 3 });
      // Winglet, with a slim pod at its foot
      const foot = rise(13.7);
      b.foil([p(13.7, foot, 5.1), p(13.7, foot, 6.55)], [p(14.33, foot + 1.48, 6.62), p(14.33, foot + 1.48, 7.06)], [0.07, 0.035], UPPER, { up: [1, 0, 0], chord: 8, span: 3 });
      b.skin([[4.35, 0.02, foot + 0.02, foot - 0.04, 2], [5, 0.09, foot + 0.07, foot - 0.1, 2], [6.7, 0.08, foot + 0.06, foot - 0.09, 2], [7.3, 0.02, foot + 0.02, foot - 0.03, 2]], UPPER, { sides: 12, x: s * 13.68 });
      // Engines on the sides of the rear body, level with its upper half
      const X = s * 2.46, Y = 0.42;
      b.foil([p(0.95, 0.42, 5), p(0.95, 0.42, 8.3)], [p(1.95, 0.42, 4.8), p(1.95, 0.42, 8.1)], [0.17, 0.15], UPPER, { chord: 8, span: 2 });
      const pod = b.skin([[3.8, 0.73, Y + 0.75, Y - 0.71, 2], [4.3, 0.84, Y + 0.86, Y - 0.86, 2], [5.9, 0.86, Y + 0.86, Y - 0.9, 2], [7.7, 0.74, Y + 0.68, Y - 0.8, 2], [9.2, 0.47, Y + 0.32, Y - 0.6, 2]], [UPPER, LOWER], { sides: 28, x: X, front: false, back: false });
      for (const z of [4.75, 7.3]) b.patch(pod, z, z + 0.03, 0, 1, JOINT, { nv: 28, lift: 0.006 });
      b.patch(pod, 3.8, 4.2, 0, 1, METAL, { nu: 4, nv: 28, lift: 0.014 });
      b.lathe('z', [X, Y + 0.02, 0], [[3.8, 0.73, METAL], [3.93, 0.65, METAL], [4, 0.63, DARK], [4.6, 0.61, DARK], [4.6, 0]], METAL, 28);
      b.lathe('z', [X, Y + 0.02, 0], [[4.6, 0.24], [4.25, 0.12], [4.15, 0]], METAL, 14);
      b.lathe('z', [X, Y - 0.14, 0], [[9.2, 0.47, GAP], [8.8, 0.4, DARK], [8.8, 0]], DARK, 20);
      // Strakes under the tail: large flat plates
      b.foil([p(0.62, -0.95, 5.8), p(0.42, -0.42, 8.65)], [p(1.08, -2.02, 6.16), p(1.0, -1.5, 8.45)], [0.05, 0.035], LOWER, { up: [0.9, 0.43, 0], chord: 6, span: 2 });
      // Tailplane, below the top of the fin and sloping down a little, with an upright fin above and below it
      const level = (x: number) => 4.12 - x * 0.05, front = (x: number) => 10.15 + x * 0.94, rear = (x: number) => 13.3 + x * 0.48;
      const tail = b.foil([p(0, level(0), front(0)), p(0, level(0), rear(0))], [p(5, level(5), front(5)), p(5, level(5), rear(5))], [0.15, 0.04], [UPPER, LOWER], { chord: 10, span: 6 });
      for (const f of [tail.top, tail.bottom]) { b.patch(f, 0.7, 0.712, 0.08, 0.97, GAP, { nv: 6, lift: 0.006 }); b.patch(f, 0, 0.05, 0.05, 1, METAL, { nu: 2, nv: 6, lift: 0.006 }); }
      b.foil([p(2.1, level(2.1), 12.35), p(2.1, level(2.1), 13.4)], [p(2.14, 5.5, 13.05), p(2.14, 5.5, 13.5)], [0.05, 0.03], UPPER, { up: [1, 0, 0], chord: 8, span: 2 });
      b.foil([p(2.1, level(2.1), 12.45), p(2.1, level(2.1), 13.35)], [p(2.1, 2.45, 12.9), p(2.1, 2.45, 13.32)], [0.05, 0.03], LOWER, { up: [1, 0, 0], chord: 8, span: 2 });
      const flag = (y0: number, y1: number, z0: number, z1: number, hex: number, out: number) => b.quad(p(out, y0, z0), p(out, y0, z1), p(out, y1, z1), p(out, y1, z0), hex);
      flag(2.5, 3.15, 9.75, 10.79, BLUE, 0.255); flag(2.76, 2.89, 9.75, 10.79, YELLOW, 0.275); flag(2.5, 3.15, 10.06, 10.19, YELLOW, 0.275);
    }
    // Fin: a long rounded root, a swept middle part, and above the tailplane a deep cap with a round front corner
    b.lathe('z', [0.42, 1.26, 0], [[5.1, 0.13, GAP], [5.25, 0.14, UPPER], [6.1, 0.03]], UPPER, 12);
    const line: [number, number, number][] = [[0.9, 5, 10.95], [1.28, 5.45, 11.2], [1.5, 6.3, 11.35], [1.75, 7.02, 11.53], [2.05, 7.6, 11.75], [4.1, 9.65, 13.3], [4.6, 10.3, 13.78], [4.88, 10.85, 13.82], [5.05, 11.5, 13.85], [5.1, 12, 13.85]];
    for (let i = 1; i < line.length; i++) {
      const [y0, f0, r0] = line[i - 1], [y1, f1, r1] = line[i], last = i === line.length - 1;
      const f = b.foil([[0, y0, f0], [0, y0, r0]], [[0, y1, f1], [0, y1, r1]], [last ? 0.16 : 0.23, last ? 0.06 : i === line.length - 2 ? 0.16 : 0.23], UPPER, { up: [1, 0, 0], chord: 14, span: i === 5 ? 6 : 2, ends: last });
      if (i === 5) for (const g of [f.top, f.bottom]) { b.patch(g, 0.72, 0.73, 0.02, 0.95, GAP, { nv: 5, lift: 0.006 }); b.patch(g, 0, 0.03, 0.1, 0.95, LIGHT, { nu: 2, nv: 5, lift: 0.006 }); }
    }
    const body = b.mesh();
    this.damage = largeDamage('globaleye', [body]);
    this.group.add(body, this.damage.group);
  }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}

const WHITE = 0xe3e5e4, BELLY = 0xb9bfc2, SEAM = 0xc0c4c5, NAVY = 0x2f4a5f, WING = 0xaab2b6;
/**
 * A civil cargo jet with two engines, of the size of a Boeing 767-300F: 54.9 m long, 47.6 m span. Without cabin windows, and with a large cargo door on the left.
 * The colours belong to no real airline. Two or three fighters find room to hide below it.
 */
export class CargoJet {
  readonly group = new THREE.Group();
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor() {
    const b = new Shape();
    const hull = b.skin([[-26.4, 0.05, -0.75, -0.9, 2], [-25.8, 0.85, 0, -1.55, 2], [-24.2, 1.65, 1.05, -2.1, 2], [-22, 2.25, 2.15, -2.45, 2.05], [-19.5, 2.5, 2.65, -2.62, 2.1], [-17, 2.52, 2.7, -2.66, 2.1], [10, 2.52, 2.7, -2.66, 2.1], [17, 2.1, 2.62, -1.6, 2.1], [23, 1.15, 2.35, 0.25, 2], [27, 0.42, 1.9, 1.1, 2], [28.3, 0.05, 1.6, 1.45, 2]], [WHITE, BELLY], { sides: 40 });
    for (const z of [-21, -14, -7.5, -1, 5.5, 12, 18]) b.patch(hull, z, z + 0.05, 0, 1, SEAM, { nv: 40 });
    b.patch(hull, -23.6, 20, 0.005, 0.02, NAVY, { nu: 34, lift: 0.015 }); b.patch(hull, -23.6, 20, 0.48, 0.495, NAVY, { nu: 34, lift: 0.015 });
    for (let k = 0; k < 4; k++) b.patch(hull, -24.1 + Math.abs(k - 1.5) * 0.15, -23.2 + Math.abs(k - 1.5) * 0.25, 0.125 + k * 0.064, 0.183 + k * 0.064, GLASS, { nu: 4, nv: 4, lift: 0.025 });
    b.frame(hull, -16.4, -13, 0.34, 0.5, 0.07, 0.004, GAP, 3, 6);
    b.skin([[-9, 0.3, -1.9, -2.6, 2.4], [-6, 2.5, -1.2, -3.05, 2.8], [1, 2.8, -1, -3.15, 3], [7, 2.4, -1.2, -2.95, 2.8], [10.5, 0.3, -1.8, -2.4, 2.4]], [WHITE, BELLY], { sides: 28 });
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z], rise = (x: number) => -1.85 + x * 0.105;
      const parts: [number, number, number][] = [[1.8, -8, 4.6], [7.6, -3.8, 4.1], [23.8, 8.1, 10.4]];
      for (let i = 1; i < 3; i++) {
        const [x0, f0, r0] = parts[i - 1], [x1, f1, r1] = parts[i];
        const w = b.foil([p(x0, rise(x0), f0), p(x0, rise(x0), r0)], [p(x1, rise(x1), f1), p(x1, rise(x1), r1)], [(r0 - f0) * 0.06, (r1 - f1) * 0.05], [WING, BELLY], { chord: 12, span: 8 });
        for (const g of [w.top, w.bottom]) { b.patch(g, 0.72, 0.73, 0.03, 0.97, GAP, { nv: 8 }); b.patch(g, 0, 0.05, 0, 1, METAL, { nu: 2, nv: 8, lift: 0.01 }); }
      }
      const X = s * 7.9, Y = -2.75;
      b.foil([p(7.9, rise(7.9) - 0.1, -4.4), p(7.9, rise(7.9) - 0.1, 0.8)], [p(7.9, Y + 0.9, -6.6), p(7.9, Y + 0.7, -1.4)], [0.2, 0.2], BELLY, { up: [1, 0, 0], chord: 8, span: 2 });
      b.skin([[-8.7, 1.25, Y + 1.25, Y - 1.25, 2], [-8, 1.42, Y + 1.42, Y - 1.42, 2], [-5.8, 1.42, Y + 1.42, Y - 1.42, 2], [-3.6, 1.08, Y + 1.08, Y - 1.08, 2], [-2, 0.62, Y + 0.62, Y - 0.62, 2]], WHITE, { sides: 26, x: X, front: false });
      b.lathe('z', [X, Y, 0], [[-8, 1.36, METAL], [-8.7, 1.25, METAL], [-8.5, 1.15, DARK], [-7.4, 1.13, DARK], [-7.4, 0]], METAL, 26);
      b.lathe('z', [X, Y, 0], [[-7.4, 0.42], [-8, 0.2], [-8.15, 0]], METAL, 14);
      b.foil([p(0.5, 1.5, 20.6), p(0.5, 1.5, 26.4)], [p(9.3, 2.35, 25.6), p(9.3, 2.35, 27.9)], [0.3, 0.12], [WING, BELLY], { chord: 10, span: 6 });
    }
    b.foil([[0, 2.3, 14.8], [0, 2.3, 20]], [[0, 4, 19.4], [0, 4, 20.4]], [0.16, 0.1], WHITE, { up: [1, 0, 0], chord: 8, span: 2 });
    b.foil([[0, 2, 18], [0, 1.9, 26.6]], [[0, 10.6, 25.4], [0, 10.6, 28.5]], [0.42, 0.16], NAVY, { up: [1, 0, 0], chord: 12, span: 9 });
    const body = b.mesh();
    this.damage = largeDamage('cargojet', [body]);
    this.group.add(body, this.damage.group);
  }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}
