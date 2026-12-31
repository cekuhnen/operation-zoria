import * as THREE from 'three';
import { type P, Shape } from './shape';

const UPPER = 0xa1a4a0, LOWER = 0x9b9e9a, PLANK = 0xa3a6a2, JOINT = 0x858985, GAP = 0x5b605f, DARK = 0x1b1f23, GLASS = 0x222f37, NOSE = 0x959894, METAL = 0xc4c8ca, LIGHT = 0xe9ebe8, BLUE = 0x1f5fa8, YELLOW = 0xf0c93a;

/**
 * Saab GlobalEye, S 106 in the Swedish Air Force, modelled by hand on the airframe it is built from, the Bombardier Global 6500: 30.3 m long, 28.7 m span.
 * Places and sizes were worked out from two photographs on Saab's own page, taken from the left front and the right rear, with the span as the scale.
 * What makes it a radar plane: the long box ("ski-box") with the 10 m antenna on open legs above its back, tilted a little nose down, a radome for the sea radar
 * that runs into the wing root, a camera under the front, fins on the tailplane and strakes under the tail. One warm grey all over. No unit markings, only the flag.
 */
export class GlobalEye {
  readonly group = new THREE.Group();

  constructor() {
    const b = new Shape();
    const hull = b.skin([[-14.6, 0.04, -0.58, -0.68, 2], [-14.2, 0.42, -0.2, -0.98, 2], [-13.2, 0.88, 0.42, -1.24, 2], [-12.1, 1.14, 1, -1.35, 2.1], [-11, 1.29, 1.29, -1.38, 2.1], [-9.6, 1.34, 1.35, -1.38, 2.1], [3, 1.34, 1.35, -1.36, 2.1], [6, 1.2, 1.3, -1.02, 2.1], [8.6, 0.82, 1.06, -0.55, 2], [10.6, 0.42, 0.66, -0.26, 2], [11.5, 0.2, 0.34, -0.12, 2], [11.85, 0.05, 0.14, 0.04, 2]], [UPPER, LOWER], { sides: 36 });
    for (const z of [-11.2, -8.9, -5.4, -2.2, 1, 3.6, 6.4, 9]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 36, lift: 0.006 });
    b.patch(hull, -14.58, -13.7, 0, 1, NOSE, { nu: 5, nv: 32, lift: 0.01 });
    // Windscreen: two panes in front and a longer one on each side
    for (const v of [0.156, 0.256]) b.patch(hull, -13.02, -12.18, v, v + 0.088, GLASS, { nu: 5, nv: 5, lift: 0.02 });
    for (const v of [0.055, 0.363]) b.patch(hull, -12.42, -11.2, v, v + 0.082, GLASS, { nu: 5, nv: 4, lift: 0.02 });
    // Cabin windows: three on the left behind the door, nine on the right, one of them in the emergency exit
    for (const z of [-8.85, -8.03, -7.23]) b.patch(hull, z - 0.14, z + 0.14, 0.45, 0.5, GLASS, { nv: 3, lift: 0.015 });
    for (const z of [-8.85, -8.03, -7.23, -5.6, -4.79, -3.95, -3.2, -2.32, -1.43]) b.patch(hull, z - 0.14, z + 0.14, 0, 0.05, GLASS, { nv: 3, lift: 0.015 });
    b.frame(hull, -10.5, -9.6, 0.36, 0.627, 0.045, 0.006, LIGHT, 2, 8); b.frame(hull, -2.68, -1.96, -0.046, 0.082, 0.045, 0.006, LIGHT, 2, 6);
    // Exhaust of the small engine in the tail
    b.lathe('x', [0.3, 0.12, 11.15], [[-0.04, 0.12, DARK], [0.045, 0.12, DARK], [0.045, 0]], DARK, 14);

    // The radar: a long box, highest at the back, with a blunt front and a step at the rear end
    const TILT = 0.072, over = (z: number) => 3.12 + (z + 2.1) * TILT;
    const row = (z: number, w: number, h: number, e: number): [number, number, number, number, number] => [z, w, over(z) + h, over(z) - h, e];
    const plank = b.skin([row(-7.3, 0.25, 0.3, 5), row(-7, 0.38, 0.45, 7), row(-6.6, 0.42, 0.47, 9), row(-6, 0.42, 0.47, 9), row(1.9, 0.42, 0.47, 9), row(2.5, 0.42, 0.47, 9), row(2.85, 0.4, 0.44, 7), row(3.1, 0.33, 0.33, 5)], PLANK, { sides: 32, steps: 3 });
    b.patch(plank, -7.301, -7.3, 0, 1, DARK, { nv: 4 }); b.box(0, -7.3, 0.15, over(-7.3) - 0.06, over(-7.3) + 0.2, 0.02, DARK); b.box(0, 3.11, 0.2, over(3.1) - 0.1, over(3.1) + 0.2, 0.02, DARK);
    for (const z of [-6.7, 2.45]) b.patch(plank, z, z + 0.03, 0, 1, JOINT, { nv: 32, lift: 0.006 });
    // Its legs: a pair in front with a brace to the back, and a pair behind the middle. You see through between them.
    for (const [z, y] of [[-6.64, 1.2], [-0.76, 1.2]]) {
      const under = over(z) - 0.44;
      b.skin([[z - 1.05, 0.12, 1.34, 1.1, 2], [z - 0.7, 0.62, 1.37, 0.7, 2], [z, 0.96, 1.4, 0.3, 2], [z + 0.7, 0.62, 1.37, 0.7, 2], [z + 1.05, 0.12, 1.34, 1.1, 2]], UPPER, { sides: 28 });
      b.skin([[z - 0.75, 0.05, under + 0.1, under - 0.02, 2.4], [z - 0.3, 0.32, under + 0.1, under - 0.1, 3], [z + 0.3, 0.32, under + 0.1, under - 0.1, 3], [z + 0.75, 0.05, under + 0.1, under - 0.02, 2.4]], PLANK, { sides: 16 });
      for (const s of [-1, 1]) b.foil([[s * 0.64, y, z - 0.17], [s * 0.64, y, z + 0.17]], [[s * 0.26, under, z - 0.14], [s * 0.26, under, z + 0.14]], [0.085, 0.075], PLANK, { up: [0.95, s * 0.3, 0], chord: 8, span: 1 });
    }
    b.rod([0, 1.3, -4.95], [0, over(-6.3) - 0.44, -6.3], 0.075, PLANK, 8); b.rod([0, 1.3, -6.75], [0, over(-6.75) - 0.44, -6.75], 0.05, PLANK, 6);

    // Under the belly: the camera in its fairing, then the radome of the sea radar, which runs into the fairing where the low wing goes through
    b.skin([[-10.75, 0.05, -1.3, -1.4, 2], [-10.3, 0.4, -1.1, -1.78, 2], [-9.6, 0.55, -1, -1.94, 2.1], [-8.9, 0.42, -1.1, -1.78, 2], [-8.3, 0.05, -1.3, -1.4, 2]], [UPPER, LOWER], { sides: 24 });
    b.lathe('y', [0, -1.62, -10.05], [[0, 0.24, GAP], [-0.2, 0.24, DARK], [-0.36, 0.15], [-0.42, 0]], GAP, 18);
    b.skin([[-7.3, 0.1, -1.2, -1.42, 2], [-6.6, 0.75, -0.95, -1.98, 2.1], [-5.6, 1.12, -0.7, -2.3, 2.2], [-4.6, 1.3, -0.55, -2.38, 2.3], [-3.4, 1.48, -0.45, -2.2, 2.6], [-2.2, 1.6, -0.42, -1.94, 2.8], [0.5, 1.62, -0.42, -1.82, 3], [2.8, 1.35, -0.5, -1.64, 2.8], [5, 0.2, -0.9, -1.15, 2.4]], [UPPER, LOWER], { sides: 32 });
    // Aerials: white blades along the back and under the belly, and the flat dome of the satellite link
    for (const z of [-7.75, -3, 1.1, 2.6, 4.45]) b.foil([[0, 1.3, z - 0.18], [0, 1.3, z + 0.22]], [[0, 1.66, z + 0.14], [0, 1.66, z + 0.34]], [0.035, 0.02], LIGHT, { up: [1, 0, 0], chord: 5, span: 1 });
    for (const [z, y] of [[-11.7, -1.32], [-11.2, -1.34], [5.2, -1.02]]) b.foil([[0, y, z - 0.14], [0, y, z + 0.18]], [[0, y - 0.36, z + 0.06], [0, y - 0.36, z + 0.26]], [0.035, 0.02], LIGHT, { up: [1, 0, 0], chord: 4, span: 1 });
    b.skin([[-10.5, 0.1, 1.33, 1.2, 2], [-10.2, 0.4, 1.45, 1.1, 2.4], [-9.3, 0.4, 1.47, 1.1, 2.4], [-9, 0.1, 1.38, 1.2, 2]], [LIGHT, UPPER], { sides: 18 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const rise = (x: number) => -1.12 + x * 0.071;
      // Swept wing with a kink where the inner part gets deeper
      const parts: [number, number, number][] = [[0.9, -4.3, 3.2], [4.9, -1.2, 3.15], [13.7, 5, 6.55]];
      for (let i = 1; i < 3; i++) {
        const [x0, f0, r0] = parts[i - 1], [x1, f1, r1] = parts[i];
        const w = b.foil([p(x0, rise(x0), f0), p(x0, rise(x0), r0)], [p(x1, rise(x1), f1), p(x1, rise(x1), r1)], [(r0 - f0) * 0.058, (r1 - f1) * 0.05], [UPPER, LOWER], { chord: 12, span: 8 });
        for (const g of [w.top, w.bottom]) {
          b.patch(g, 0.12, 0.126, 0, 1, JOINT, { nv: 8, lift: 0.006 }); b.patch(g, 0.74, 0.748, 0.04, 0.96, GAP, { nv: 8, lift: 0.006 });
          for (const v of [0.32, 0.66]) b.patch(g, 0.03, 1, v, v + 0.004, JOINT, { nu: 10, lift: 0.006 });
          b.patch(g, 0, 0.06, 0, 1, METAL, { nu: 3, nv: 8, lift: 0.006 });
        }
      }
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
    this.group.add(b.mesh());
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
    this.group.add(b.mesh());
  }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}
