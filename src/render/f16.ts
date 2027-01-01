import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { missileMesh } from './arms';
import { type P, Shape, camouflage } from './shape';
import { storeMesh } from './stores';

const UPPER = 0x7d878d, PATCH = 0x6b757b, LOWER = 0x9aa4a9, NOSE = 0x5f676c, DARK = 0x15181c, METAL = 0x4b4744, JOINT = 0x58626a, BLUE = 0x2f6fc0, YELLOW = 0xf0c93a;

/**
 * F-16, modelled by hand from published dimensions: 15 m long, 10 m span with its missiles, 4.9 m high. One engine with its intake under
 * the cockpit, one fin, a clear canopy without a frame in front. Details between the known dimensions are estimated by eye. Two greys,
 * with a small blue and yellow flash on the fin and no unit markings.
 */
export class F16 {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  constructor() {
    const hung: THREE.Object3D[] = [], b = new Shape(), top = camouflage([UPPER, UPPER, PATCH], 3), under = LOWER;
    b.rod([0, -0.05, -8.1], [0, -0.05, -7.3], 0.018, DARK, 6, 0.035);
    b.skin([[-7.4, 0.03, -0.02, -0.08, 2], [-6.8, 0.24, 0.16, -0.3, 2], [-5.8, 0.42, 0.34, -0.5, 2]], NOSE, { sides: 24 });
    const hull = b.skin([[-5.8, 0.42, 0.34, -0.5, 2], [-4.4, 0.56, 0.5, -0.6, 2.1], [-2.6, 0.72, 0.62, -0.62, 2.2], [-0.5, 0.86, 0.66, -0.72, 2.3], [2.5, 0.86, 0.62, -0.74, 2.2], [4.8, 0.7, 0.56, -0.66, 2.1], [6.2, 0.58, 0.48, -0.6, 2]], [top, under], { sides: 30, steps: 5, back: false });
    for (const z of [-5.75, -4.2, -2, 0, 1.8, 3.6, 5]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 30 });
    // The wide mouth under the body, and the bulge that leads back from it
    const mouth = b.skin([[-3.35, 0.62, -0.56, -1.22, 3], [-2.4, 0.66, -0.5, -1.26, 3], [0, 0.64, -0.4, -1.16, 2.8], [2.6, 0.5, -0.4, -0.98, 2.5], [4.6, 0.3, -0.4, -0.78, 2.2]], under, { sides: 26, front: false });
    b.skin([[-3.35, 0.58, -0.6, -1.18, 3], [-2.2, 0.5, -0.6, -1.1, 3], [-1, 0.1, -0.7, -0.9, 2.4]], 0x1d2125, { sides: 24, front: false, inside: true });
    for (const z of [-2.3, -0.6, 1.2]) b.patch(mouth, z, z + 0.03, 0.5, 1, JOINT, { nv: 16 });
    b.skin([[-2.7, 0.4, 0.9, 0.4], [-1, 0.42, 0.94, 0.4], [2, 0.3, 0.84, 0.4], [4, 0.2, 0.74, 0.4]], top, { sides: 18 });
    const g = new Shape(), glass = g.skin([[-5.5, 0.05, 0.42, 0.3, 2.1], [-4.9, 0.32, 0.82, 0.3, 2.1], [-4.1, 0.44, 1.14, 0.35, 2.1], [-3.4, 0.45, 1.16, 0.4, 2.2], [-2.6, 0.38, 0.96, 0.45, 2.3]], 0x7a6d4a, { sides: 24 });
    b.patch(glass, -3.25, -3.17, 0, 0.5, PATCH, { nv: 16 });
    b.skin([[-4.15, 0.05, 0.74, 0.4], [-3.95, 0.2, 0.82, 0.4], [-3.7, 0.16, 0.76, 0.4]], 0x3f4a3a, { sides: 12, steps: 2 });
    b.skin([[-4.1, 0.03, 0.94, 0.86], [-3.98, 0.13, 1.05, 0.78], [-3.78, 0.12, 1.04, 0.78], [-3.68, 0.03, 0.92, 0.84]], 0x8d9498, { sides: 12, steps: 2 });
    b.lathe('z', [0, -0.05, 0], [[6.1, 0.57], [6.6, 0.56, METAL], [7.4, 0.44]], 0x6a665f, 28);
    b.lathe('z', [0, -0.05, 0], [[7.4, 0.44], [6.8, 0.38, 0x181614], [6.6, 0]], 0x2b2826, 22);
    for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2; b.rod([Math.cos(a) * 0.565, -0.05 + Math.sin(a) * 0.565, 6.6], [Math.cos(a) * 0.445, -0.05 + Math.sin(a) * 0.445, 7.38], 0.011, DARK, 3); }
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Strake, wing, and the flat shelf that carries the tailplane
      b.foil([p(0.45, 0.02, -4.4), p(0.45, 0.02, 2.4)], [p(1.15, 0, -1.5), p(1.15, 0, 2.4)], [0.04, 0.1], [top, under], { chord: 14, span: 3 });
      const wing = b.foil([p(1.1, 0, -1.7), p(1.1, 0, 2.5)], [p(4.72, 0, 1.35), p(4.72, 0, 2.5)], [0.11, 0.035], [top, under], { chord: 12, span: 7 });
      for (const f of [wing.top, wing.bottom]) { for (const v of [0.35, 0.7]) b.patch(f, 0.02, 1, v, v + 0.009, JOINT, { nu: 8 }); for (const u of [0.1, 0.77]) b.patch(f, u, u + 0.012, 0.02, 0.97, JOINT, { nv: 6 }); }
      b.foil([p(0.6, -0.02, 2.2), p(0.6, -0.02, 6.6)], [p(1.15, -0.04, 2.5), p(1.15, -0.04, 6.4)], [0.16, 0.08], [top, under], { chord: 8, span: 2 });
      const tail = b.foil([p(1.1, -0.05, 4.4), p(1.1, -0.05, 6.8)], [p(2.8, -0.35, 6.1), p(2.8, -0.35, 7.05)], [0.06, 0.025], [top, under], { chord: 8, span: 4 });
      b.patch(tail.top, 0.05, 0.95, 0.5, 0.514, JOINT, { nu: 6 });
      b.foil([p(0.55, -0.55, 3.3), p(0.55, -0.55, 4.9)], [p(0.95, -1.25, 3.9), p(0.95, -1.25, 4.9)], [0.04, 0.02], PATCH, { up: [s, 0, 0], chord: 5, span: 2 });
      // Heat seekers at the wingtips, radar missiles under the wings
      b.box(s * 4.79, 1.9, 0.05, -0.05, 0.05, 1.25, METAL, METAL, 0);
      b.foil([p(2.9, -0.02, 0.6), p(2.9, -0.02, 2.2)], [p(2.9, -0.36, 0.75), p(2.9, -0.36, 2.1)], [0.05, 0.045], PATCH, { up: [1, 0, 0], span: 1, chord: 6 });
      const near = missileMesh(), far = storeMesh('rdr');
      near.position.set(s * 4.93, 0, 1.8); far.position.set(s * 2.9, -0.49, 1.4);
      this.group.add(near, far); hung.push(near, far);
      b.drum('x', p(4.72, 0.02, 1.55), -0.04, 0.04, 0.045, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
    }
    b.foil([[0, 0.6, 1.2], [0, 0.6, 6.4]], [[0, 0.95, 2.7], [0, 0.95, 6.3]], [0.16, 0.12], top, { up: [1, 0, 0], chord: 9, span: 2 });
    const fin = b.foil([[0, 0.9, 2.9], [0, 0.9, 5.9]], [[0, 3.35, 5.4], [0, 3.35, 6.75]], [0.11, 0.04], top, { up: [1, 0, 0], chord: 11, span: 6 });
    for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.74, 0.752, 0.05, 0.9, JOINT, { nv: 6 }); b.patch(f, 0.2, 0.62, 0.64, 0.74, BLUE, { nu: 3, lift: 0.015 }); b.patch(f, 0.2, 0.62, 0.54, 0.64, YELLOW, { nu: 3, lift: 0.015 }); }
    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.5; m.depthWrite = false;
    this.body = b.mesh();
    this.damage = enemyDamage('f16', [this.body], { hung });
    this.group.add(this.body, pane, this.damage.group);
  }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
