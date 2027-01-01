import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { Standing, landingGear } from './standing';
import { type P, Shape, camouflage } from './shape';
import { storeMesh } from './stores';

const UPPER = 0x5f8797, PATCH = 0x47707f, PALE = 0x7fa1ab, LOWER = 0x9fc0cb, NOSE = 0xd2d6d4, DARK = 0x15181c, METAL = 0x4a4744, GLASS = 0x33434a, JOINT = 0x3e5f6c;
const WOOD = 0xa98a5c, PLANK = 0x8d7248;

/**
 * Su-34, modelled by hand from published dimensions: 23.3 m long, 14.7 m span, 6.1 m high on its wheels. A broad flat nose with a sharp
 * edge, two seats side by side, small foreplanes, two engines, two upright fins and a long thick tail boom. Details between the known
 * dimensions are estimated by eye. No unit markings.
 */
export class Su34 extends Standing {
  private readonly load = new THREE.Group();
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor() {
    const b = new Shape(), top = camouflage([UPPER, PATCH, PALE, UPPER], 2.8), under = LOWER, bombs: THREE.Object3D[] = [];
    // The flat nose: wide and low, with an edge that runs back into the foreplanes
    b.skin([[-11.7, 0.08, -0.2, -0.32, 2], [-11.2, 0.42, -0.06, -0.48, 1.7], [-10.3, 0.78, 0.12, -0.66, 1.6], [-9.2, 1.04, 0.34, -0.84, 1.7]], NOSE, { sides: 32 });
    const hull = b.skin([[-9.2, 1.04, 0.34, -0.84, 1.7], [-8, 1.22, 0.62, -0.98, 1.9], [-6.2, 1.3, 0.82, -1.06, 2.2], [-4, 1.28, 0.86, -1.02, 2.5], [-1, 1.2, 0.8, -0.8, 2.7], [3, 1.02, 0.64, -0.62, 2.5], [6.6, 0.66, 0.42, -0.52, 2.2]], [top, under], { sides: 36, steps: 5 });
    for (const z of [-9.18, -7.9, -4.6, -2.6, -0.6, 1.6, 3.8]) b.patch(hull, z, z + 0.035, 0, 1, JOINT, { nv: 36 });
    // Thick boom between the engines, with a radar that looks back
    b.skin([[4, 0.6, 0.62, -0.5, 2.3], [7.5, 0.48, 0.5, -0.5, 2.2], [10.2, 0.4, 0.34, -0.46, 2], [11, 0.32, 0.24, -0.38, 2], [11.55, 0.1, 0.02, -0.18, 2]], q => q[2] > 10.4 ? NOSE : q[1] > 0 ? UPPER : under, { sides: 22 });
    // Hump behind the cockpit
    b.skin([[-5.2, 0.7, 1.15, 0.5, 2.5], [-3.5, 0.72, 1.3, 0.5, 2.5], [-1, 0.6, 1.2, 0.5, 2.4], [3, 0.4, 0.9, 0.4, 2.2], [5.5, 0.24, 0.68, 0.3, 2.2]], top, { sides: 22 });
    // Two seats side by side: a wide windscreen with a bar down the middle
    const hood = b.skin([[-8.45, 0.3, 0.62, 0.4, 2.3], [-7.7, 0.76, 1.05, 0.4, 2.4], [-6.8, 0.88, 1.38, 0.4, 2.5], [-5.9, 0.84, 1.42, 0.4, 2.5], [-4.9, 0.7, 1.22, 0.5, 2.5]], GLASS, { sides: 34 });
    for (const z of [-7.1, -6.1]) b.patch(hood, z, z + 0.1, 0, 0.5, PATCH, { nv: 18, lift: 0.015 });
    b.patch(hood, -8.3, -5.6, 0.243, 0.257, PATCH, { nu: 12, lift: 0.015 });
    b.patch(hood, -5.7, -4.95, 0, 0.5, top, { nu: 4, nv: 20, lift: 0.014 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z], E = p(1.42, -0.72, 0);
      // Raked intakes and the engine housings behind them
      b.through(([x, y, z]) => [x, y, z < -1 ? z + (-0.4 - y) * 0.42 * Math.min(1, -1 - z) : z], () => {
        const duct = b.skin([[-2.6, 0.5, -0.38, -1.62, 9], [-1.8, 0.55, -0.32, -1.68, 8], [0.4, 0.64, -0.18, -1.68, 5], [3.4, 0.7, 0, -1.56, 3.2], [6, 0.68, -0.02, -1.46, 2.4], [8.2, 0.58, -0.16, -1.3, 2]], [top, under], { sides: 28, x: E[0], front: false });
        b.skin([[-2.6, 0.46, -0.42, -1.58, 9], [-1.2, 0.42, -0.55, -1.52, 7], [0.6, 0.2, -0.7, -1.3, 3]], 0x1d2125, { sides: 28, x: E[0], front: false, inside: true });
        for (const z of [-1.5, 0.6, 2.8, 5, 6.8]) b.patch(duct, z, z + 0.035, 0.45, 1.05, JOINT, { nv: 18 });
      });
      b.lathe('z', E, [[8.1, 0.58], [8.5, 0.6, METAL], [9.6, 0.45]], 0x6a665f, 26);
      b.lathe('z', E, [[9.6, 0.45], [8.9, 0.4, 0x181614], [8.6, 0]], 0x2b2826, 22);
      for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; b.rod([E[0] + Math.cos(a) * 0.605, E[1] + Math.sin(a) * 0.605, 8.5], [E[0] + Math.cos(a) * 0.455, E[1] + Math.sin(a) * 0.455, 9.58], 0.012, DARK, 3); }
      // The edge of the nose, the strake, and the wing
      b.foil([p(0.95, -0.05, -9.6), p(0.95, -0.05, 5)], [p(1.62, 0.1, -5.2), p(1.62, 0.1, 5)], [0.06, 0.28], [top, under], { chord: 16, span: 2 });
      b.foil([p(1.62, 0.1, -5.2), p(1.62, 0.1, 5)], [p(2.3, 0.02, -1.6), p(2.3, 0.02, 5)], [0.28, 0.22], [top, under], { chord: 14, span: 2 });
      const wing = b.foil([p(2.3, 0.02, -1.4), p(2.3, 0.02, 4.9)], [p(7.2, -0.05, 3.2), p(7.2, -0.05, 4.9)], [0.22, 0.06], [top, under], { chord: 14, span: 9 });
      for (const f of [wing.top, wing.bottom]) {
        for (const v of [0.03, 0.34, 0.64, 0.95]) b.patch(f, 0.02, 1, v, v + 0.008, JOINT, { nu: 10 });
        for (const u of [0.1, 0.76]) b.patch(f, u, u + 0.01, 0.02, 0.97, JOINT, { nv: 8 });
      }
      // Foreplanes on the strakes
      b.foil([p(1.45, 0.16, -5.5), p(1.45, 0.16, -3.6)], [p(3.15, 0.2, -4.0), p(3.15, 0.2, -3.15)], [0.07, 0.03], [top, under], { chord: 8, span: 3 });
      // Pod at the wingtip with its lamp
      b.skin([[1.9, 0.03, 0, -0.1], [2.5, 0.09, 0.06, -0.16], [4.9, 0.09, 0.06, -0.16], [5.4, 0.03, 0, -0.1]], METAL, { sides: 12, steps: 2, x: s * 7.3 });
      b.drum('x', p(7.4, -0.05, 3.4), -0.05, 0.05, 0.06, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // The fairing that carries the fin and the tailplane
      b.foil([p(1.5, -0.12, 3.8), p(1.5, -0.12, 9.3)], [p(2.6, -0.25, 4.6), p(2.6, -0.25, 9.1)], [0.24, 0.14], [top, under], { chord: 10, span: 2 });
      const tail = b.foil([p(2.5, -0.32, 6.3), p(2.5, -0.32, 9.4)], [p(4.95, -0.38, 8.7), p(4.95, -0.38, 9.9)], [0.1, 0.035], [top, under], { chord: 8, span: 5 });
      for (const f of [tail.top, tail.bottom]) b.patch(f, 0.08, 0.95, 0.5, 0.515, JOINT, { nu: 6 });
      const fin = b.foil([p(2.3, -0.1, 4), p(2.3, -0.1, 8.3)], [p(2.42, 3.55, 7.1), p(2.42, 3.55, 9)], [0.12, 0.045], camouflage([PATCH, UPPER, PATCH], 2.2), { up: [s, 0, 0], chord: 11, span: 7 });
      for (const f of [fin.top, fin.bottom]) { for (const v of [0.3, 0.62]) b.patch(f, 0, 1, v, v + 0.01, JOINT, { nu: 8 }); b.patch(f, 0.72, 0.732, 0.1, 0.88, JOINT, { nv: 6 }); b.patch(f, 0, 1, 0.9, 1, NOSE, { nu: 8 }); }
      const star = (n: number): P => { const r = n % 2 ? 0.2 : 0.5, a = n * Math.PI / 5; return p(2.5, 1.7 + Math.cos(a) * r, 7 + Math.sin(a) * r); };
      for (let n = 0; n < 10; n++) b.tri(p(2.5, 1.7, 7), star(n), star(n + 1), 0xb5332c);
      // Pylons, and the bombs that hang there until they are dropped
      for (const [x, z] of [[3.1, 0.6], [4.5, 1.7]]) {
        b.foil([p(x, -0.06, z), p(x, -0.06, z + 2)], [p(x, -0.45, z + 0.2), p(x, -0.45, z + 1.8)], [0.07, 0.06], PATCH, { up: [1, 0, 0], span: 1, chord: 6 });
        const bomb = storeMesh('gbu');
        bomb.position.set(s * x, -0.657, z + 1);
        bomb.scale.setScalar(1.15);
        bombs.push(bomb);
      }
    }
    super(b, landingGear({ y: -2.4, nose: { x: 0, z: -7.2, top: -0.9, r: 0.36, twin: 0.24 }, main: { x: 2.15, z: 1.5, top: -0.6, r: 0.5, tandem: 0.62 } }), 1.05);
    this.load.add(...bombs);
    this.damage = enemyDamage('su34', [this.body], { hung: bombs });
    this.group.add(this.load, this.damage.group);
  }

  update(time: number, dead = false, still = false, empty = false, wheels = false) {
    super.update(time, dead, still, empty, wheels);
    this.load.visible = !empty && !dead;
  }
}

/** A decoy of planks and painted plywood: the right outline from far above, but flat sides, no glass, no wheels and no bombs. It stands on trestles. */
export class MockSu34 extends Standing {
  constructor() {
    const b = new Shape(), skin = camouflage([UPPER, PATCH, PALE], 3.4), side = 0x6f95a2, y0 = -0.75, y1 = 0.55;
    /** A flat sheet cut to an outline, x and z, seen from above. */
    const sheet = (line: [number, number][], low: number, high: number) => {
      const [cx, cz] = [line.reduce((n, q) => n + q[0], 0) / line.length, line.reduce((n, q) => n + q[1], 0) / line.length];
      line.forEach((q, i) => { const r = line[(i + 1) % line.length]; b.tri([cx, high, cz], [q[0], high, q[1]], [r[0], high, r[1]], (skin as (p: P) => number)([(q[0] + r[0] + cx) / 3, high, (q[1] + r[1] + cz) / 3])); b.tri([cx, low, cz], [r[0], low, r[1]], [q[0], low, q[1]], WOOD); b.quad([q[0], low, q[1]], [q[0], high, q[1]], [r[0], high, r[1]], [r[0], low, r[1]], side); });
    };
    sheet([[-0.4, -11.6], [0.4, -11.6], [1.1, -9.2], [1.3, -6], [1.2, -1], [1, 4], [0.5, 9], [0.3, 11.4], [-0.3, 11.4], [-0.5, 9], [-1, 4], [-1.2, -1], [-1.3, -6], [-1.1, -9.2]], y0, y1);
    // A box for the cockpit, with painted windows
    b.box(0, -6.7, 0.85, y1, 1.35, 1.7, PATCH, PATCH, 0); b.quad([-0.8, 0.65, -8.41], [0.8, 0.65, -8.41], [0.8, 1.25, -8.41], [-0.8, 1.25, -8.41], 0x222a2e);
    for (const s of [-1, 1]) {
      const f = (l: [number, number][]) => (s > 0 ? l : [...l].reverse()).map(([x, z]) => [s * x, z] as [number, number]);
      sheet(f([[1.1, -5.4], [2.3, -1.5], [7.2, 3.1], [7.2, 4.9], [1.1, 4.9]]), -0.12, 0.08); sheet(f([[1.2, -5.5], [3.1, -4], [3.1, -3.1], [1.2, -3.5]]), 0.1, 0.2); sheet(f([[1.9, 5.6], [2.5, 6.3], [4.9, 8.7], [4.9, 9.9], [1.9, 9.2]]), -0.42, -0.3);
      b.box(s * 1.45, 3, 0.62, -1.45, -0.1, 5.7, side, side, 0); b.quad([s * 1.45 - 0.5, -1.35, -2.71], [s * 1.45 + 0.5, -1.35, -2.71], [s * 1.45 + 0.5, -0.25, -2.71], [s * 1.45 - 0.5, -0.25, -2.71], 0x20262a);
      // Fins: one sheet of plywood each, with its props
      for (const x of [2.25, 2.35]) { const q: P[] = [[s * x, -0.1, 4], [s * x, 3.5, 7.1], [s * x, 3.5, 9], [s * x, -0.1, 8.3]]; b.quad(q[0], q[1], q[2], q[3], x < 2.3 ? WOOD : PATCH); b.quad(q[3], q[2], q[1], q[0], x < 2.3 ? WOOD : PATCH); }
      b.rod([s * 1.3, 0.5, 6.5], [s * 2.2, 2, 6.9], 0.05, PLANK, 5);
      // Trestles
      for (const z of [-6.5, 1.5, 7]) { for (const e of [-0.45, 0.45]) b.rod([s * 0.9, y0 - 0.1, z], [s * 1.5, -2.42, z + e], 0.07, WOOD, 4); b.rod([s * 1.35, -1.9, z - 0.35], [s * 1.35, -1.9, z + 0.35], 0.05, PLANK, 4); }
      for (const e of [-0.4, 0.4]) b.rod([s * 5.4, -0.15, 3.4], [s * 5.6, -2.42, 3.4 + e], 0.06, WOOD, 4);
    }
    for (const z of [-6.5, 1.5, 7]) b.box(0, z, 1.3, y0 - 0.18, y0, 0.1, PLANK, PLANK, 0);
    // Seams between the sheets
    for (const z of [-8.6, -6.2, -3.8, -1.4, 1, 3.4]) b.box(0, z, 1.0, y1, y1 + 0.02, 0.03, JOINT, JOINT, 0);
    super(b, null, 1.6);
  }
}
