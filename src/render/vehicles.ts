import * as THREE from 'three';
import { cab, chassis, hatch, hook, lamp, plate, shovel, smokes, stowage, tracks, wheels, whip } from './kit';
import { type P, Shape, camouflage, placed } from './shape';

const GREEN = 0x55603f, DARKER = 0x434c33, SAND = 0x8a8258, BLACK = 0x1c1e1a, GLASS = 0x2d3a3c, METAL = 0x6d7268, CRATE = 0x7b6a48, NET = 0x4c5a3a, EARTH = [0x6a5d42, 0x77704a, 0x70664a];
const CAMO = camouflage([DARKER, GREEN, GREEN, 0x6d6c48], 1.5);

/** A heavy lorry with three axles. */
function truck(b: Shape, y: number) {
  chassis(b, y, -4.2, 4.8, [-3.2, 1.4, 3.2], 1.08, DARKER);
  wheels(b, 1.1, y, 0.56, [-3.2, 1.4, 3.2], DARKER);
  cab(b, 1.25, y + 1.2, -4.4, 2.15, 1.72, CAMO, DARKER);
  b.box(0, 1.3, 1.25, y + 1.22, y + 1.4, 3.5, DARKER, GREEN);
  // Behind the cab: spare wheel, exhaust with its guard, air tanks
  b.lathe('z', [0.55, y + 2.0, -2.05], [[-0.12, 0, DARKER], [-0.12, 0.3, BLACK], [-0.15, 0.36], [-0.1, 0.55], [0.1, 0.55], [0.15, 0.36], [0.12, 0]], BLACK, 18);
  b.rod([-1.05, y + 1.3, -2.1], [-1.05, y + 3.1, -2.1], 0.07, METAL, 10); b.rod([-1.05, y + 3.1, -2.1], [-1.05, y + 3.2, -1.95], 0.07, BLACK, 10); b.box(-1.05, -2.1, 0.12, y + 1.5, y + 2.6, 0.12, DARKER);
  for (const z of [-0.6, -0.1]) b.drum('z', [-0.75, y + 0.6, z], -0.2, 0.2, 0.1, METAL, 10);
}

/**
 * Simple military vehicles made up for this game, not copies of one real type.
 * The origin is the aiming point, `tall` metres above the ground. Wrecks turn black.
 */
export class Vehicle {
  readonly group = new THREE.Group();
  private turning: THREE.Mesh | null = null;
  private meshes: THREE.Mesh[] = [];
  constructor(what: 'launcher' | 'radar' | 'gun' | 'depot' | 'truck') {
    const b = new Shape(), t = new Shape();
    if (what === 'launcher') {
      const y = -2;
      truck(b, y);
      // A rack of five drone boxes, tilted up to the rear, on two rams. The noses wait in the open ends.
      for (const s of [-1, 1]) { b.rod([s * 0.8, y + 1.4, 1.2], [s * 0.8, y + 2.95, 2.2], 0.09, METAL, 10); b.rod([s * 0.8, y + 2.0, 1.6], [s * 0.8, y + 3.3, 2.45], 0.055, 0xb9c0c4, 10); }
      b.through(placed(0, y + 1.52, -2, -0.337), () => {
        b.box(0, 3.5, 1.36, -0.02, 0.1, 3.5, DARKER);
        for (let k = 0; k < 5; k++) {
          const x = -1.1 + k * 0.55, hue = k % 2 ? GREEN : SAND;
          plate(b, [[x - 0.255, 1.5, 0], [x - 0.255, 1.5, 7], [x + 0.255, 1.5, 7], [x + 0.255, 1.5, 0]], camouflage([hue, DARKER, hue], 1.2), 14, 1);
          for (const s of [-1, 1]) b.quad([x + s * 0.255, 0.1, 0], [x + s * 0.255, 0.1, 7], [x + s * 0.255, 1.5, 7], [x + s * 0.255, 1.5, 0], hue);
          b.quad([x - 0.255, 0.1, 0], [x + 0.255, 0.1, 0], [x + 0.255, 1.5, 0], [x - 0.255, 1.5, 0], DARKER); b.quad([x - 0.24, 0.12, 6.6], [x + 0.24, 0.12, 6.6], [x + 0.24, 1.48, 6.6], [x - 0.24, 1.48, 6.6], BLACK);
          b.lathe('z', [x, 0.8, 6.1], [[0, 0.2], [0.35, 0.17], [0.6, 0.09], [0.72, 0]], 0x5d6266, 14);
          for (const q of [0.13, 1.47]) b.box(x, 6.98, 0.27, q - 0.03, q + 0.03, 0.03, METAL);
        }
        for (const z of [0.3, 1.7, 3.1, 4.5, 5.9]) { b.box(0, z, 1.4, 1.49, 1.55, 0.05, DARKER); for (const s of [-1, 1]) b.box(s * 1.38, z, 0.03, 0.05, 1.55, 0.05, DARKER); }
        for (const s of [-1, 1]) { b.rod([s * 1.42, 0.3, 0.4], [s * 1.42, 1.2, 2.9], 0.02, METAL, 4); b.rod([s * 1.42, 1.2, 3.3], [s * 1.42, 0.3, 5.8], 0.02, METAL, 4); }
      });
      for (const s of [-1, 1]) b.box(s * 1.3, 4.2, 0.1, y + 0.35, y + 1.25, 0.1, METAL);
    } else if (what === 'truck') {
      // The new launcher travels folded flat under a net.
      truck(b, -2);
      b.box(0, 1.6, 1.2, -0.6, 0.55, 3.0, DARKER);
      const n = 14, m = 7, h = (i: number, j: number) => { const u = j / m * 2 - 1; return Math.abs(u) > 0.99 ? -0.5 : 0.78 + Math.sin(i * 1.9 + j) * 0.09 + (Math.abs(u) > 0.6 ? -0.12 : 0); };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = (a: number, c: number): P => [(c / m * 2 - 1) * (1.36 + Math.sin(a * 2.3) * 0.04), h(a, c), -1.55 + a * 6.3 / n]; b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), (i * 3 + j * 5) % 4 === 0 ? SAND : (i + j) % 2 ? NET : DARKER); }
      for (const z of [-0.9, 1.6, 4]) { b.rod([-1.4, -0.45, z], [-1.3, 0.85, z], 0.02, CRATE, 4); b.rod([1.4, -0.45, z], [1.3, 0.85, z], 0.02, CRATE, 4); b.rod([-1.3, 0.87, z], [1.3, 0.87, z], 0.02, CRATE, 4); }
    } else if (what === 'radar') {
      truck(b, -3);
      // Equipment cabin with doors, cooling grilles and a ladder; the mast stands in it
      b.box(0, 1.6, 1.15, -1.6, -0.3, 2, CAMO, DARKER);
      for (const s of [-1, 1]) { for (const z of [0.6, 1.9]) { b.box(s * 1.16, z, 0.015, -1.5, -0.45, 0.42, DARKER); b.box(s * 1.18, z + 0.3, 0.015, -1.0, -0.92, 0.06, METAL); } for (let k = 0; k < 6; k++) b.box(s * 1.16, 3.05, 0.02, -1.35 + k * 0.14, -1.28 + k * 0.14, 0.3, BLACK); }
      for (const s of [-0.18, 0.18]) b.rod([s - 0.7, -2.2, 3.72], [s - 0.7, -0.2, 3.62], 0.02, METAL, 5); for (let k = 0; k < 6; k++) b.rod([-0.88, -2.1 + k * 0.32, 3.7], [-0.52, -2.1 + k * 0.32, 3.7], 0.016, METAL, 5);
      b.box(0.55, 2.8, 0.35, -0.3, -0.02, 0.4, METAL); whip(b, -0.9, -0.3, 0.1, 2.2); whip(b, 0.9, -0.3, 3.3, 1.6);
      b.lattice([0, -0.3, 1.6], 1.75, 0.3, 0.2, 3, 0.035, METAL); b.drum('y', [0, 0, 1.6], 1.4, 1.62, 0.32, DARKER, 16);
      for (const s of [-1, 1]) for (const z of [-1.2, 4.3]) { b.rod([s * 1.1, -1.75, z], [s * 1.75, -2.0, z], 0.05, METAL, 6); b.rod([s * 1.75, -2.0, z], [s * 1.75, -2.93, z], 0.045, METAL, 6); b.drum('y', [s * 1.75, 0, z], -2.98, -2.92, 0.2, DARKER, 12); }
      // The antenna: a slightly curved face of rows, stiffened at the back, with its feed arm
      const bend = (x: number) => -0.16 * (x / 2.1) ** 2;
      for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) { const x0 = -2.1 + i * 0.35, y0 = -0.8 + j * 0.23, p = (x: number, y: number, o: number): P => [x, y, -0.1 + bend(x) + o]; t.quad(p(x0 + 0.02, y0 + 0.02, 0), p(x0 + 0.33, y0 + 0.02, 0), p(x0 + 0.33, y0 + 0.21, 0), p(x0 + 0.02, y0 + 0.21, 0), (i + j) % 2 ? SAND : 0x7d764f); t.quad(p(x0, y0, 0.05), p(x0 + 0.35, y0, 0.05), p(x0 + 0.35, y0 + 0.23, 0.05), p(x0, y0 + 0.23, 0.05), DARKER); }
      for (const h of [-0.8, 0, 0.8]) for (let i = 0; i < 12; i++) { const x0 = -2.1 + i * 0.35; t.rod([x0, h, 0.02 + bend(x0)], [x0 + 0.35, h, 0.02 + bend(x0 + 0.35)], 0.035, METAL, 5); }
      for (const x of [-2.1, -1.05, 0, 1.05, 2.1]) t.rod([x, -0.8, 0.02 + bend(x)], [x, 0.8, 0.02 + bend(x)], 0.035, METAL, 5);
      for (const s of [-1, 1]) t.rod([s * 1.6, 0, -0.05], [s * 0.2, -0.1, 0.45], 0.03, METAL, 5); t.box(0, 0.35, 0.45, -0.42, 0.4, 0.28, METAL, DARKER); t.drum('y', [0, 0, 0.1], -0.7, -0.4, 0.2, DARKER, 14);
      t.rod([0, -0.4, -0.05], [0, -0.55, -0.95], 0.03, METAL, 5); t.box(0, -0.98, 0.22, -0.62, -0.46, 0.06, DARKER); t.box(0, 0, 1.0, 0.86, 1.02, 0.05, SAND);
      // Two launch tubes beside the vehicle, each on its own stand
      for (const s of [-1, 1]) b.through(placed(s * 2.2, -1.6, 1, -0.54), () => {
        b.lathe('z', [0, 0, 0], [[-2.1, 0, BLACK], [-2.1, 0.32, SAND], [-2.1, 0.37], [-1.95, 0.37], [-1.95, 0.34], [0, 0.34, DARKER], [0, 0.37], [0.1, 0.37], [0.1, 0.34, SAND], [2.6, 0.34], [2.6, 0.38, DARKER], [2.8, 0.38], [2.82, 0]], SAND, 18);
        for (const z of [-1.2, 1.4]) b.lathe('z', [0, 0, z], [[-0.05, 0.34], [-0.05, 0.39], [0.05, 0.39], [0.05, 0.34]], METAL, 18);
      });
      for (const s of [-1, 1]) { b.rod([s * 2.2, -1.3, 1.6], [s * 2.2, -2.95, 1.9], 0.08, METAL, 8); b.rod([s * 2.2, -2.3, 0.2], [s * 2.2, -2.95, 0.2], 0.08, METAL, 8); b.box(s * 2.2, 1, 0.4, -3, -2.92, 1.3, DARKER); }
    } else if (what === 'gun') {
      tracks(b, 1.35, -1.5, 3, 6, DARKER, 0.25);
      b.box(0, 0, 1.08, -1.15, -0.45, 2.7, DARKER);
      plate(b, [[-1.6, -0.5, -2.9], [-1.6, -0.1, -2.1], [1.6, -0.1, -2.1], [1.6, -0.5, -2.9]], CAMO, 3, 8); b.box(0, 0.35, 1.62, -0.5, -0.1, 2.45, CAMO, DARKER); b.quad([-1.6, -0.5, -2.9], [1.6, -0.5, -2.9], [1.1, -1.1, -2.6], [-1.1, -1.1, -2.6], GREEN);
      for (let k = 0; k < 5; k++) b.box(0, 1.65 + k * 0.2, 0.8, -0.1, -0.05, 0.05, BLACK);
      for (const s of [-1, 1]) { lamp(b, s * 1.25, -0.22, -2.62); hook(b, s * 0.7, -0.75, -2.8); hook(b, s * 0.7, -0.75, 2.72); b.box(s * 1.42, 1.2, 0.2, -0.1, 0.16, 0.7, GREEN, DARKER); } stowage(b, 0, -0.45, 2.95, GREEN, Math.PI); hatch(b, 0.6, -0.1, -1.65, 0.25, DARKER);
      // Turret with bevelled cheeks, twin barrels with flash hiders and feed boxes, a small tracking radar
      t.box(0, 0.3, 1, -0.62, 0.6, 1.2, camouflage([SAND, GREEN, SAND], 1), GREEN, 0.2); t.drum('y', [0, 0, 0.1], -0.68, -0.55, 1.05, DARKER, 24);
      hatch(t, 0.45, 0.58, 0.6, 0.26, DARKER, 5); hatch(t, -0.45, 0.58, 0.6, 0.26, DARKER); smokes(t, 1.0, 0.1, -0.3, 4, GREEN); smokes(t, -1.0, 0.1, -0.3, 4, GREEN); whip(t, -0.8, 0.6, 1.2, 2); stowage(t, 0, -0.35, 1.7, SAND, Math.PI);
      for (const s of [-1, 1]) {
        const a: P = [s * 0.75, 0.12, -0.66], c: P = [s * 0.75, 1.7, -3.4], q = (k: number): P => [a[0], a[1] + (c[1] - a[1]) * k, a[2] + (c[2] - a[2]) * k];
        t.rod(q(-0.05), q(0.3), 0.13, DARKER, 12); t.rod(q(0.28), q(0.93), 0.06, BLACK, 10, 0.045); t.rod(q(0.93), c, 0.075, BLACK, 10, 0.085); for (const k of [0.45, 0.62, 0.78]) t.rod(q(k), q(k + 0.015), 0.075, METAL, 10);
        t.box(s * 1.05, 0, 0.16, -0.3, 0.35, 0.5, DARKER); t.box(s * 0.75, -0.55, 0.16, -0.05, 0.35, 0.25, DARKER);
      }
      t.box(0, 1.35, 0.12, 0.6, 0.95, 0.12, METAL); t.lathe('z', [0, 1.2, 1.35], [[-0.22, 0.48], [-0.1, 0.42], [0, 0.25], [0.05, 0]], SAND, 20); t.rod([0, 1.2, 1.35], [0, 1.2, 1.02], 0.025, METAL, 6); t.box(0, -0.92, 0.2, 0.25, 0.5, 0.06, GLASS);
    } else {
      // Earth walls around stacked crates, half under netting
      const lump = (x: number, z: number) => Math.sin(x * 1.7 + z * 0.9) * 0.18 + Math.sin(z * 2.3 - x) * 0.14;
      const bank = (x0: number, z0: number, x1: number, z1: number) => {
        const long = Math.hypot(x1 - x0, z1 - z0), n = Math.round(long / 1.3), dx = (x1 - x0) / long, dz = (z1 - z0) / long, rows: [number, number][] = [[-2.6, -4.1], [-1.5, -2.1], [-0.6, -0.7], [0.6, -0.65], [1.5, -2.2], [2.6, -4.1]];
        const p = (i: number, [o, h]: [number, number]): P => { const end = i === 0 || i === n ? -1.2 : 0, x = x0 + dx * long * i / n - dz * o, z = z0 + dz * long * i / n + dx * o; return [x + lump(x, z), h + (h > -3 ? lump(z, x) * 1.6 + end : 0), z + lump(z, x)]; };
        for (let i = 0; i < n; i++) for (let k = 1; k < rows.length; k++) b.quad(p(i, rows[k - 1]), p(i, rows[k]), p(i + 1, rows[k]), p(i + 1, rows[k - 1]), EARTH[(i * 7 + k * 3) % 3]);
        for (const i of [0, n]) for (let k = 2; k < rows.length; k++) b.tri(p(i, rows[0]), p(i, rows[k - 1]), p(i, rows[k]), EARTH[k % 3]);
      };
      bank(-13, 13, -13, -13); bank(-13, -13, 13, -13); bank(13, -13, 13, 13);
      // Sandbags along the inside of the back wall
      for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) b.through(placed(-9 + k * 1.35 + (r % 2) * 0.6, -3.85 + r * 0.3, -10.1 + r * 0.06, 0, Math.sin(k * 5 + r) * 0.1), () => b.skin([[-0.28, 0.4, 0.05, -0.05, 3], [-0.12, 0.62, 0.16, -0.15, 3], [0.12, 0.62, 0.16, -0.15, 3], [0.28, 0.4, 0.05, -0.05, 3]], (r + k) % 3 ? 0x8a7d5c : 0x7d7152, { sides: 8, steps: 1 }));
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        // Each stack: long crates on pallets with battens and rope handles
        const x = -7.5 + i * 5, z = -6 + j * 6, floors = 3 + (i + j) % 2;
        for (const e of [-1.2, 0, 1.2]) b.box(x, z + e, 1.95, -4, -3.85, 0.1, 0x5f5238);
        for (let f = 0; f < floors; f++) for (const s of [-1, 0, 1]) { const y = -3.85 + f * 0.78, off = Math.sin(f * 3 + s + i) * 0.05; b.box(x + s * 1.28 + off, z, 0.6, y, y + 0.74, 2.1, f % 2 ? CRATE : i < 2 ? 0x5c6645 : 0x86744f); for (const e of [-1.5, 1.5]) b.box(x + s * 1.28 + off, z + e, 0.63, y - 0.01, y + 0.76, 0.07, 0x5f5238); for (const e of [-1, 1]) b.rod([x + s * 1.28 + off - 0.2, y + 0.45, z + e * 2.13], [x + s * 1.28 + off + 0.2, y + 0.45, z + e * 2.13], 0.03, 0xb7a77c, 5); }
      }
      // A camouflage net on poles over the left half
      const h = (x: number, z: number) => 0.6 + Math.sin(x * 0.9) * 0.28 + Math.sin(z * 0.8 + 1) * 0.28 - (Math.abs(x + 5) > 5.6 ? 1.3 : 0) - (Math.abs(z) > 9 ? 1.3 : 0);
      for (let i = 0; i < 10; i++) for (let j = 0; j < 16; j++) { const p = (a: number, c: number): P => { const x = -11.5 + a * 1.3, z = -10.4 + c * 1.3; return [x, h(x, z), z]; }; if ((i * 5 + j * 3) % 7) b.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), (i + j * 2) % 3 ? NET : (i * j) % 2 ? 0x5d6a42 : SAND); }
      for (const x of [-10.2, -5, 0]) for (const z of [-7.8, 0, 7.8]) b.rod([x, -4, z], [x, h(x, z), z], 0.07, 0x5f5238, 6);
      // Fuel drums, a tent and a generator
      for (let k = 0; k < 9; k++) { const x = 9.6 + (k % 3) * 0.72, z = 8.5 + Math.floor(k / 3) * 0.72; b.lathe('y', [x, -4, z], [[0, 0.3], [0.3, 0.3], [0.32, 0.32], [0.34, 0.3], [0.62, 0.3], [0.64, 0.32], [0.66, 0.3], [0.95, 0.3], [0.95, 0.27], [0.92, 0]], k % 4 ? 0x4f5b3a : 0x8a4a34, 14); }
      for (const s of [-1, 1]) { plate(b, [[5 + s * 2.2, -3.1, 9.2], [5 + s * 2.2, -3.1, 13], [5, -1.4, 13], [5, -1.4, 9.2]], camouflage([NET, 0x5d6a42], 1), 6, 3); b.quad([5 + s * 2.2, -4, 9.2], [5 + s * 2.2, -4, 13], [5 + s * 2.2, -3.1, 13], [5 + s * 2.2, -3.1, 9.2], NET); for (const z of [9.2, 13]) { b.tri([5 + s * 2.2, -3.1, z], [5, -3.1, z], [5, -1.4, z], NET); b.quad([5 + s * 2.2, -4, z], [5 + s * 0.4, -4, z], [5 + s * 0.4, -3.1, z], [5 + s * 2.2, -3.1, z], NET); } }
      b.box(0.5, 11, 0.9, -3.8, -2.7, 0.6, GREEN, DARKER); for (const s of [-1, 1]) b.drum('x', [0.5 + s * 0.95, -3.7, 11.2], -0.08, 0.08, 0.3, BLACK, 14); shovel(b, [2, -4, 10.5], [2.1, -2.8, 10.2]);
    }
    const body = b.mesh();
    this.meshes.push(body);
    this.group.add(body);
    if (what === 'radar' || what === 'gun') {
      this.turning = t.mesh();
      this.turning.position.set(0, what === 'radar' ? 2 : 0.5, what === 'radar' ? 1.6 : 0);
      this.meshes.push(this.turning);
      this.group.add(this.turning);
      this.spin = what === 'radar' ? 1.8 : 0;
    }
  }
  private spin = 0;
  update(time: number, dead = false) {
    for (const m of this.meshes) (m.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x3a3532 : 0xffffff);
    if (this.turning && !dead) this.turning.rotation.y = this.spin ? time * this.spin : Math.sin(time * 0.4) * 1.5;
    if (this.turning && dead) this.turning.rotation.x = 0.5; else if (this.turning) this.turning.rotation.x = 0;
  }
}
