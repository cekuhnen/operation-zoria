import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { CruiseModel } from './arms';
import { type P, Shape, camouflage } from './shape';

const UPPER = 0xa9b4bb, PATCH = 0x8796a1, PALE = 0xc3cbcf, LOWER = 0xb9c6cf, DARK = 0x15181c, METAL = 0x55504a, NOSE = 0xd6d8d3, JOINT = 0x73808a, GLASS = 0x2b3a44, BLUE = 0x2f6fc0, YELLOW = 0xf0c93a;

/**
 * Su-24M, modelled by hand from published dimensions: 22.5 m long and 10.4 to 17.6 m across, because its wings swing.
 * Here they stand at 45 degrees, as in fast cruise. Two seats side by side, flat intakes beside the cockpit, one fin.
 * Details between the known dimensions are estimated by eye. Pale grey, with a small blue and yellow flash and no unit markings.
 */
export class Su24 {
  readonly group = new THREE.Group();
  private readonly load = new THREE.Group();
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor() {
    const b = new Shape(), top = camouflage([UPPER, PATCH, PALE, UPPER], 1.7), under = LOWER;
    // Long pointed radar nose with its probe, then a broad flat body
    b.rod([0, -0.12, -11.6], [0, -0.12, -10.4], 0.03, DARK, 8, 0.06);
    b.skin([[-10.5, 0.03, -0.1, -0.16, 2], [-9.9, 0.24, 0.1, -0.38, 2], [-8.8, 0.58, 0.42, -0.72, 2], [-7.9, 0.8, 0.6, -0.9, 2.1]], NOSE, { sides: 28 });
    const hull = b.skin([[-7.9, 0.8, 0.6, -0.9, 2.1], [-6.4, 0.98, 0.78, -1, 2.4], [-4, 1.12, 0.86, -1, 3], [-1, 1.25, 0.86, -0.98, 3.6], [3, 1.3, 0.82, -0.96, 3.6], [6.5, 1.25, 0.72, -0.86, 3.2], [9.2, 1.02, 0.52, -0.68, 2.8]], [top, under], { sides: 36, steps: 6 });
    for (const z of [-7.85, -6.6, -3.4, -1.6, 0.4, 2.4, 4.4, 6.4, 8.2]) b.patch(hull, z, z + 0.035, 0, 1, JOINT, { nv: 36 });
    for (const v of [0.1, 0.39]) b.patch(hull, -7.6, 8.8, v, v + 0.003, JOINT, { nu: 24 });
    // Spine from the canopy to the fin
    b.skin([[-4.2, 0.55, 1.15, 0.5, 2.6], [-2, 0.42, 1.2, 0.5, 2.6], [3, 0.32, 1.12, 0.5, 2.4], [6, 0.2, 0.95, 0.5, 2.2]], top, { sides: 20 });
    // Wide canopy over two seats, with a bar down the middle and two helmets
    const hood = b.skin([[-7.5, 0.3, 0.72, 0.45, 2.4], [-6.7, 0.72, 1.12, 0.4, 2.5], [-5.6, 0.82, 1.4, 0.4, 2.6], [-4.6, 0.74, 1.34, 0.4, 2.6], [-3.9, 0.5, 1.15, 0.5, 2.6]], GLASS, { sides: 32 });
    for (const z of [-6.72, -5.5, -4.3]) b.patch(hood, z, z + 0.09, 0, 0.5, PATCH, { nv: 18, lift: 0.015 });
    b.patch(hood, -7.4, -4, 0.243, 0.257, PATCH, { nu: 14, lift: 0.015 });
    b.patch(hood, -4.6, -3.95, 0, 0.5, top, { nu: 3, nv: 18, lift: 0.012 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Upright, flat intakes that stand a little off the body, with a dark duct
      const duct = b.skin([[-4.3, 0.36, 0.5, -0.78, 8], [-3, 0.42, 0.56, -0.86, 7], [-0.5, 0.5, 0.6, -0.92, 5], [3, 0.5, 0.5, -0.9, 4], [6, 0.3, 0.3, -0.7, 3]], [top, under], { sides: 26, x: s * 1.45, front: false });
      b.skin([[-4.3, 0.33, 0.47, -0.75, 8], [-3, 0.3, 0.4, -0.7, 6], [-1.6, 0.05, 0.1, -0.3, 3]], 0x1d2125, { sides: 26, x: s * 1.45, front: false, inside: true });
      for (const z of [-3.4, -1.8, 0, 2, 4]) b.patch(duct, z, z + 0.035, 0, 1, JOINT, { nv: 26 });
      b.foil([p(1.09, 0.45, -4.6), p(1.09, 0.45, -3.4)], [p(1.09, -0.75, -4.6), p(1.09, -0.75, -3.4)], [0.03, 0.03], PATCH, { up: [1, 0, 0], chord: 4, span: 1 });
      // The fixed root of the wing, swept far back, and the outer wing that swings
      const root = b.foil([p(1.5, 0.42, -2.6), p(1.5, 0.42, 4.2)], [p(3.0, 0.4, 0.7), p(3.0, 0.4, 3.9)], [0.3, 0.24], [top, under], { chord: 12, span: 3 });
      const wing = b.foil([p(2.9, 0.4, 0.5), p(2.9, 0.4, 3.75)], [p(7.1, 0.28, 4.7), p(7.1, 0.28, 6.4)], [0.21, 0.09], [top, under], { chord: 12, span: 8 });
      for (const f of [wing.top, wing.bottom]) {
        for (const v of [0.05, 0.37, 0.68]) b.patch(f, 0.02, 1, v, v + 0.006, JOINT, { nu: 9 });
        b.patch(f, 0.12, 0.128, 0.02, 0.98, JOINT, { nv: 8 }); b.patch(f, 0.7, 0.71, 0.04, 0.97, 0x4f5a62, { nv: 8 });
      }
      b.patch(root.top, 0.3, 0.31, 0, 1, JOINT, { nv: 3 });
      b.drum('x', p(7.1, 0.28, 5.3), -0.05, 0.05, 0.06, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Pylon under the fixed part of the wing
      b.foil([p(2.75, 0.25, 0.7), p(2.75, 0.25, 3.3)], [p(2.75, -0.42, 1), p(2.75, -0.42, 3)], [0.09, 0.07], PATCH, { up: [1, 0, 0], span: 1, chord: 8 });
      // Tailplanes that move as a whole, almost as wide as the swept wing
      const tail = b.foil([p(1.15, -0.05, 6.1), p(1.15, -0.05, 9.8)], [p(4.2, -0.12, 9.3), p(4.2, -0.12, 10.7)], [0.13, 0.05], [top, under], { chord: 10, span: 5 });
      for (const f of [tail.top, tail.bottom]) b.patch(f, 0.05, 0.95, 0.45, 0.458, JOINT, { nu: 7 });
      // Two small fins below
      b.foil([p(1.05, -0.6, 5.6), p(1.05, -0.6, 8.2)], [p(1.45, -1.5, 6.9), p(1.45, -1.5, 8.1)], [0.06, 0.03], PATCH, { up: [s, 0, 0], chord: 6, span: 2 });
      // Nozzles side by side
      const E = p(0.58, -0.08, 0);
      b.lathe('z', E, [[8.6, 0.6], [9.3, 0.58, METAL], [10.1, 0.47]], 0x7a766e, 26);
      b.lathe('z', E, [[10.1, 0.47], [9.5, 0.4, 0x181614], [9.2, 0]], 0x2b2826, 22);
      for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; b.rod([E[0] + Math.cos(a) * 0.585, E[1] + Math.sin(a) * 0.585, 9.32], [E[0] + Math.cos(a) * 0.475, E[1] + Math.sin(a) * 0.475, 10.08], 0.012, DARK, 3); }
      // The flash on the fin
      b.quad(p(0.17, 2.5, 7.75), p(0.17, 2.5, 8.75), p(0.17, 2.78, 8.85), p(0.17, 2.78, 7.95), YELLOW);
      b.quad(p(0.17, 2.78, 7.95), p(0.17, 2.78, 8.85), p(0.17, 3.06, 8.95), p(0.17, 3.06, 8.15), BLUE);
      // One cruise missile under each wing root
      const missile = new CruiseModel().group;
      missile.position.set(s * 2.75, -0.8, 1.9);
      missile.scale.setScalar(0.75);
      this.load.add(missile);
    }
    const fin = b.foil([[0, 0.7, 3.9], [0, 0.7, 9.6]], [[0, 4.35, 8.6], [0, 4.35, 10.6]], [0.28, 0.1], top, { up: [1, 0, 0], chord: 12, span: 8 });
    for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.74, 0.75, 0.12, 0.9, 0x4f5a62, { nv: 7 }); for (const v of [0.3, 0.9]) b.patch(f, 0.03, 1, v, v + 0.007, JOINT, { nu: 8 }); }
    b.skin([[9.1, 0.04, 1.35, 1.15, 2], [9.7, 0.2, 1.5, 0.95, 2.2], [10.6, 0.17, 1.42, 1, 2.2], [10.8, 0.05, 1.3, 1.1, 2]], PATCH, { sides: 14, steps: 3 });
    const body = b.mesh();
    this.damage = enemyDamage('su24', [body]);
    this.group.add(body, this.load, this.damage.group);
  }

  update(_time: number, _dead?: boolean, _still?: boolean, empty = false) { this.load.visible = !empty; }
  size() { return new THREE.Box3().setFromObject(this.group.children[0]).getSize(new THREE.Vector3()); }
}
