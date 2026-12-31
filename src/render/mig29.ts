import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { missileMesh } from './arms';
import { type P, Shape, camouflage } from './shape';
import { storeMesh } from './stores';

const LIGHT = 0xa7b1b6, PATCH = 0x7f8c93, DARKER = 0x68767e, LOWER = 0xb4c0c6, NOSE = 0xc9cdca, DARK = 0x15181c, METAL = 0x4b4744, GLASS = 0x51625f, JOINT = 0x5e6b72, BLUE = 0x2f6fc0, YELLOW = 0xf0c93a, RED = 0xb5332c;

/**
 * MiG-29, modelled by hand from published dimensions: 17.3 m long, 11.4 m span, 4.7 m high. Two engines far apart below a broad flat
 * body, two fins, no canards. Details between the known dimensions are estimated by eye. Grey, with a small blue and yellow flash on
 * the fins and no unit markings. It carries two radar hunters and two heat seekers. A Russian one is darker, has a plain red star, and carries four heat seekers.
 */
export class Mig29 {
  readonly group = new THREE.Group();
  constructor(russian = false) {
    const hung: THREE.Object3D[] = [], b = new Shape(), top = camouflage(russian ? [0x7d8a86, 0x5f6e68, 0x7d8a86, 0x55625f] : [LIGHT, PATCH, LIGHT, DARKER], 2.1), under = LOWER;
    b.rod([0, -0.1, -9.1], [0, -0.1, -8.2], 0.02, DARK, 6, 0.04);
    b.skin([[-8.3, 0.03, -0.08, -0.14, 2], [-7.8, 0.22, 0.12, -0.34, 2], [-6.9, 0.44, 0.34, -0.58, 2]], NOSE, { sides: 24 });
    const hull = b.skin([[-6.9, 0.44, 0.34, -0.58, 2], [-5.6, 0.56, 0.52, -0.68, 2.1], [-4, 0.64, 0.62, -0.66, 2.2], [-2, 0.86, 0.6, -0.5, 2.4], [1.5, 1.1, 0.5, -0.4, 2.5], [4.6, 0.8, 0.36, -0.34, 2.3], [6.8, 0.3, 0.2, -0.24, 2]], [top, under], { sides: 28, steps: 5 });
    for (const z of [-6.85, -5.3, -3.2, -1.2, 0.8, 2.8, 4.4]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 28 });
    // The searcher's ball to the right of the windscreen
    b.lathe('z', [0.1, 0.44, -6.05], [[-0.15, 0], [-0.1, 0.1], [0, 0.15], [0.12, 0.12, METAL], [0.35, 0]], GLASS, 14);
    b.skin([[-3.4, 0.34, 0.95, 0.4], [-2, 0.42, 0.98, 0.4], [0.5, 0.34, 0.82, 0.3], [3.4, 0.16, 0.52, 0.2]], top, { sides: 18 });
    const g = new Shape(), glass = g.skin([[-6, 0.05, 0.46, 0.3, 2.2], [-5.6, 0.3, 0.82, 0.3, 2.2], [-4.9, 0.42, 1.12, 0.35, 2.2], [-4.2, 0.41, 1.12, 0.4, 2.3], [-3.35, 0.32, 0.92, 0.45, 2.4]], 0x6d7f78, { sides: 24 });
    b.patch(glass, -5.25, -5.17, 0, 0.5, PATCH, { nv: 16 });
    b.skin([[-4.75, 0.05, 0.7, 0.4], [-4.55, 0.2, 0.78, 0.4], [-4.3, 0.16, 0.72, 0.4]], 0x3f4a3a, { sides: 12, steps: 2 });
    b.skin([[-4.72, 0.03, 0.9, 0.82], [-4.6, 0.13, 1.0, 0.74], [-4.4, 0.12, 1.0, 0.74], [-4.3, 0.03, 0.88, 0.8]], 0xd5d8d6, { sides: 12, steps: 2 });
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z], E = p(1.08, -0.5, 0);
      // Sloping intakes under the long strakes
      b.through(([x, y, z]) => [x, y, z < -0.6 ? z + (-0.3 - y) * 0.5 * Math.min(1, -0.6 - z) : z], () => {
        const duct = b.skin([[-2.7, 0.38, -0.12, -1.02, 8], [-1.8, 0.43, -0.08, -1.08, 7], [0.5, 0.5, 0, -1.06, 4], [3, 0.54, 0.06, -1, 2.8], [6, 0.48, 0, -0.94, 2]], [top, under], { sides: 24, x: E[0], front: false });
        b.skin([[-2.7, 0.35, -0.15, -0.99, 8], [-1.4, 0.32, -0.25, -0.95, 6], [0, 0.1, -0.4, -0.7, 3]], 0x1d2125, { sides: 24, x: E[0], front: false, inside: true });
        for (const z of [-1.5, 0.4, 2.2, 4]) b.patch(duct, z, z + 0.03, 0.45, 1.05, JOINT, { nv: 16 });
      });
      b.lathe('z', E, [[5.9, 0.48], [6.4, 0.5, METAL], [7.3, 0.38]], 0x6a665f, 24);
      b.lathe('z', E, [[7.3, 0.38], [6.7, 0.32, 0x181614], [6.5, 0]], 0x2b2826, 20);
      for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; b.rod([E[0] + Math.cos(a) * 0.505, E[1] + Math.sin(a) * 0.505, 6.4], [E[0] + Math.cos(a) * 0.385, E[1] + Math.sin(a) * 0.385, 7.28], 0.011, DARK, 3); }
      b.foil([p(0.45, 0.12, -5), p(0.45, 0.12, 3.4)], [p(1.05, 0.12, -3.2), p(1.05, 0.12, 3.4)], [0.05, 0.24], [top, under], { chord: 14, span: 2 });
      b.foil([p(1.05, 0.12, -3.2), p(1.05, 0.12, 3.4)], [p(1.75, 0.08, -0.9), p(1.75, 0.08, 3.4)], [0.24, 0.17], [top, under], { chord: 12, span: 2 });
      const wing = b.foil([p(1.75, 0.08, -0.7), p(1.75, 0.08, 3.4)], [p(5.68, -0.1, 2.55), p(5.68, -0.1, 3.72)], [0.17, 0.05], [top, under], { chord: 12, span: 7 });
      for (const f of [wing.top, wing.bottom]) { for (const v of [0.35, 0.68]) b.patch(f, 0.02, 1, v, v + 0.009, JOINT, { nu: 8 }); for (const u of [0.1, 0.76]) b.patch(f, u, u + 0.012, 0.02, 0.97, JOINT, { nv: 6 }); }
      b.drum('x', p(5.68, -0.1, 2.9), -0.04, 0.04, 0.05, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Fairing outside the engine, tailplane and fin
      b.foil([p(1.2, -0.1, 2.6), p(1.2, -0.1, 7)], [p(1.95, -0.16, 3.2), p(1.95, -0.16, 6.8)], [0.2, 0.12], [top, under], { chord: 9, span: 2 });
      const tail = b.foil([p(1.75, -0.2, 4.7), p(1.75, -0.2, 7.2)], [p(3.85, -0.26, 6.7), p(3.85, -0.26, 7.7)], [0.08, 0.03], [top, under], { chord: 8, span: 4 });
      b.patch(tail.top, 0.05, 0.95, 0.5, 0.514, JOINT, { nu: 6 });
      const up: P = [s * 0.99, -0.1, 0], fin = b.foil([p(1.72, 0, 2.7), p(1.72, 0, 6.1)], [p(2.02, 2.62, 5.4), p(2.02, 2.62, 6.75)], [0.1, 0.035], camouflage(russian ? [0x5f6e68, 0x7d8a86, 0x5f6e68] : [PATCH, LIGHT, PATCH], 1.8), { up, chord: 10, span: 6 });
      for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.72, 0.732, 0.1, 0.9, JOINT, { nv: 6 }); b.patch(f, 0, 1, 0.9, 1, NOSE, { nu: 7 }); }
      if (russian) {
        // On the outside of the fin, which leans outwards
        const star = (n: number): P => { const r = n % 2 ? 0.16 : 0.4, a = n * Math.PI / 5, y = 1.35 + Math.cos(a) * r; return p(1.72 + y * 0.115 + 0.1, y, 5.3 + Math.sin(a) * r); }, mid = p(1.72 + 1.35 * 0.115 + 0.1, 1.35, 5.3);
        for (let n = 0; n < 10; n++) { b.tri(mid, star(n), star(n + 1), RED); b.tri(mid, star(n + 1), star(n), RED); }
      } else { b.patch(fin.top, 0.25, 0.62, 0.62, 0.72, BLUE, { nu: 3, lift: 0.015 }); b.patch(fin.top, 0.25, 0.62, 0.52, 0.62, YELLOW, { nu: 3, lift: 0.015 }); }
      // A radar hunter and a heat seeker under each wing, or two heat seekers
      for (const [x, z, long] of [[2.7, 0.6, 1.7], [4.1, 1.7, 1.1]]) b.foil([p(x, -0.03, z), p(x, -0.03, z + long)], [p(x, -0.36, z + 0.15), p(x, -0.36, z + long - 0.1)], [0.05, 0.045], PATCH, { up: [1, 0, 0], span: 1, chord: 6 });
      const hunter = russian ? missileMesh() : storeMesh('arm'), seeker = missileMesh();
      hunter.position.set(s * 2.7, -0.52, 1.2); seeker.position.set(s * 4.1, -0.48, 2.2);
      this.group.add(hunter, seeker); hung.push(hunter, seeker);
    }
    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.42; m.depthWrite = false;
    this.body = b.mesh();
    this.damage = enemyDamage('mig29', [this.body], { hung, paint: russian ? 'red' : '' });
    this.group.add(this.body, pane, this.damage.group);
  }
  private body: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
