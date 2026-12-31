import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { missileMesh } from './arms';
import { type P, Shape, camouflage } from './shape';
import { storeMesh } from './stores';

const DARK = 0x15181c, METAL = 0x5a554d, GLASS = 0x2b3a40, BLUE = 0x2f6fc0, YELLOW = 0xf0c93a, RED = 0xb5332c;
/** Upper colours, belly, seams and frames: brown and green over pale blue for the Russian ones, greys for ours. */
const PAINT = {
  red: { top: [0x7c7350, 0x54603f, 0x8a7c58, 0x4f4a37], under: 0x8fb0bf, joint: 0x3f3d2e, frame: 0x59603f },
  own: { top: [0x98a3a6, 0x78868c, 0xb2babb, 0x8b979b], under: 0xb7c4ca, joint: 0x5f6b71, frame: 0x74828a },
};

/**
 * Su-25, modelled by hand from published dimensions: 15.5 m long with its probe, 14.4 m across, 4.8 m high on its wheels. A blunt nose with a flat window for
 * the laser, a narrow armoured cockpit, a long and almost straight wing high on the body with a pod at each tip, an engine on each side, one fin, and five pylons
 * under each wing. Details between the known dimensions are estimated by eye. No unit markings.
 */
export class Su25 {
  readonly group = new THREE.Group();
  private readonly load = new THREE.Group();
  private readonly body: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor(russian = false) {
    const hung: THREE.Object3D[] = [], c = russian ? PAINT.red : PAINT.own, b = new Shape(), top = camouflage(c.top, 2.3), under = c.under, JOINT = c.joint;
    // The nose: blunt, cut off slanting for the laser window, with a long probe on its right and a short one on its left
    b.skin([[-7.05, 0.2, 0.02, -0.38, 2.6], [-6.8, 0.34, 0.16, -0.52, 2.5], [-6.2, 0.47, 0.32, -0.66, 2.4], [-5.5, 0.54, 0.42, -0.76, 2.4]], [top, under], { sides: 28 });
    b.quad([-0.15, -0.32, -7.07], [0.15, -0.32, -7.07], [0.15, -0.04, -7.06], [-0.15, -0.04, -7.06], 0x5b3f52);
    b.rod([0.26, 0.02, -8.08], [0.26, 0.02, -6.6], 0.022, METAL, 6, 0.04); b.rod([-0.26, 0.02, -7.75], [-0.26, 0.02, -6.6], 0.02, METAL, 6, 0.035);
    for (const e of [-1, 1]) b.foil([[0.26, 0.02, -7.7], [0.26, 0.02, -7.5]], [[0.26 + e * 0.16, 0.02, -7.62], [0.26 + e * 0.16, 0.02, -7.48]], [0.015, 0.01], METAL, { chord: 3, span: 1 });
    // A body with flat sides that gets slimmer towards the tail
    const hull = b.skin([[-5.5, 0.54, 0.42, -0.76, 2.4], [-4.2, 0.6, 0.52, -0.84, 2.8], [-2.6, 0.62, 0.62, -0.84, 3], [0, 0.62, 0.66, -0.78, 3], [2.4, 0.56, 0.6, -0.6, 2.7], [4.6, 0.42, 0.5, -0.36, 2.4], [6.4, 0.26, 0.42, -0.12, 2.2], [7.1, 0.12, 0.34, 0.04, 2]], [top, under], { sides: 32, steps: 6 });
    for (const z of [-5.45, -4.4, -2.7, -0.9, 0.9, 2.7, 4.3, 5.6]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 32 });
    // The cockpit: a flat thick windscreen, a small hood, and armour behind the seat that runs into a high spine
    const hood = b.skin([[-5.35, 0.2, 0.5, 0.3, 2.4], [-4.75, 0.36, 0.96, 0.3, 2.5], [-4.1, 0.39, 1.1, 0.35, 2.5], [-3.5, 0.37, 1.06, 0.4, 2.5]], GLASS, { sides: 26 });
    for (const z of [-4.78, -3.62]) b.patch(hood, z, z + 0.1, 0, 0.5, c.frame, { nv: 16, lift: 0.014 });
    for (const v of [0.13, 0.36]) b.patch(hood, -5.3, -4.72, v, v + 0.018, c.frame, { nu: 8, lift: 0.014 });
    b.skin([[-3.55, 0.38, 1.08, 0.4, 2.6], [-2.9, 0.38, 1.04, 0.4, 2.6], [-1, 0.32, 0.94, 0.4, 2.5], [2, 0.24, 0.8, 0.4, 2.4], [4.4, 0.15, 0.62, 0.35, 2.2]], top, { sides: 20 });
    b.box(0, -4.0, 0.03, 1.1, 1.2, 0.16, c.frame, c.frame, 0);
    // The cannon under the left side of the nose
    b.rod([-0.3, -0.72, -6.35], [-0.3, -0.72, -4.9], 0.05, DARK, 8); b.rod([-0.2, -0.74, -6.3], [-0.2, -0.74, -4.9], 0.05, DARK, 8);

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z], E = p(1.04, -0.12, 0);
      // Engine housing beside the body, with an oval intake cut slightly slanting
      const pod = b.skin([[-3.3, 0.36, 0.36, -0.58, 2.5], [-2.7, 0.43, 0.42, -0.64, 2.5], [-0.5, 0.5, 0.45, -0.68, 2.5], [2, 0.47, 0.4, -0.6, 2.3], [3.9, 0.36, 0.26, -0.44, 2.1]], [top, under], { sides: 26, x: s * 1.04, front: false });
      b.skin([[-3.3, 0.33, 0.33, -0.55, 2.5], [-2.3, 0.3, 0.25, -0.5, 2.4], [-1.2, 0.05, 0, -0.2, 2]], 0x1a1d20, { sides: 24, x: s * 1.04, front: false, inside: true });
      for (const z of [-2.5, -1.1, 0.5, 2.1, 3.2]) b.patch(pod, z, z + 0.03, 0, 1, JOINT, { nv: 26 });
      b.lathe('z', E, [[3.85, 0.35], [4.15, 0.33, METAL], [4.45, 0.27]], 0x6a665f, 22);
      b.lathe('z', E, [[4.45, 0.27], [4, 0.24, 0x181614], [3.8, 0]], 0x2b2826, 18);
      // The shoulder: it closes the groove between body and engine, and carries the wing
      b.skin([[-3.1, 0.03, 0.33, 0.3, 2], [-2.3, 0.15, 0.41, 0.3, 2.2], [-1.2, 0.24, 0.52, 0.3, 2.5], [1, 0.25, 0.55, 0.2, 2.6], [2.3, 0.15, 0.44, 0.1, 2.4], [3.7, 0.04, 0.26, 0.12, 2.2]], top, { sides: 22, x: s * 0.72 });
      // The wing: it starts inside the body and passes through the top of the engine housing. Hardly swept, hanging down a little towards the tips
      const wing = b.foil([p(0.45, 0.47, -2.225), p(0.45, 0.47, 1.255)], [p(6.95, 0.3, 0.05), p(6.95, 0.3, 1.2)], [0.19, 0.07], [top, under], { chord: 14, span: 12 });
      // A step in the front edge half way out
      b.foil([p(3.9, 0.38, -1.28), p(3.9, 0.38, 0.6)], [p(6.95, 0.302, -0.12), p(6.95, 0.302, 0.6)], [0.13, 0.065], [top, under], { chord: 10, span: 6 });
      for (const f of [wing.top, wing.bottom]) {
        for (const v of [0.18, 0.4, 0.65, 0.95]) b.patch(f, 0.02, 1, v, v + 0.006, JOINT, { nu: 10 });
        for (const [a, z] of [[0.18, 0.6], [0.6, 0.97]]) b.patch(f, 0.7, 0.71, a, z, JOINT, { nv: 8 });
        b.patch(f, 0.12, 0.128, 0.18, 0.97, JOINT, { nv: 9 });
      }
      // The pod at the tip that opens as an air brake, and its lamp
      b.skin([[-0.75, 0.04, 0.34, 0.24, 2], [-0.35, 0.13, 0.44, 0.13, 2.2], [1.2, 0.14, 0.44, 0.1, 2.3], [1.75, 0.05, 0.32, 0.2, 2]], [top, under], { sides: 16, x: s * 7.04 });
      b.drum('x', p(7.17, 0.3, -0.1), -0.05, 0.05, 0.05, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Tailplanes on the body, tilted up slightly
      const tail = b.foil([p(0.28, 0.32, 4.85), p(0.28, 0.32, 6.55)], [p(2.32, 0.5, 5.75), p(2.32, 0.5, 6.6)], [0.07, 0.03], [top, under], { chord: 10, span: 5 });
      for (const f of [tail.top, tail.bottom]) b.patch(f, 0.66, 0.672, 0.05, 0.95, JOINT, { nv: 6 });
      // Flare dispensers on the engine housings
      for (const z of [2.3, 2.75]) b.box(s * 1.04, z, 0.14, 0.36, 0.43, 0.17, DARK, DARK, 0);
      // Five pylons: bombs on the inner ones, a heat seeker on the outermost
      for (const [n, x] of [1.95, 2.95, 3.95, 4.95, 5.85].entries()) {
        const y = 0.47 - (x - 0.45) * 0.026, z = -1.35 + (x - 1.95) * 0.32, small = n === 4;
        b.foil([p(x, y - 0.06, z), p(x, y - 0.06, z + (small ? 1.1 : 1.6))], [p(x, y - (small ? 0.34 : 0.44), z - 0.1), p(x, y - (small ? 0.34 : 0.44), z + (small ? 0.9 : 1.35))], [0.07, 0.06], c.frame, { up: [1, 0, 0], span: 1, chord: 6 });
        if (small) { const m = missileMesh(); m.position.set(s * x, y - 0.44, z + 0.45); m.scale.setScalar(0.9); this.group.add(m); hung.push(m); }
        else if (n === 1 || n === 2) { const bomb = storeMesh('mk'); bomb.position.set(s * x, y - 0.63, z + 0.65); this.load.add(bomb); hung.push(bomb); }
      }
    }
    // One tall fin with its rudder, and the warning receiver below it
    const fin = b.foil([[0, 0.45, 3.75], [0, 0.45, 6.75]], [[0, 3.05, 5.85], [0, 3.05, 7.05]], [0.13, 0.05], top, { up: [1, 0, 0], chord: 12, span: 8 });
    for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.7, 0.71, 0.08, 0.92, JOINT, { nv: 7 }); for (const v of [0.35, 0.93]) b.patch(f, 0.03, 1, v, v + 0.008, JOINT, { nu: 8 }); }
    // A red star, or our blue and yellow, painted on both sides of the fin
    for (const side of [fin.top, fin.bottom]) {
      const on = (y: number, z: number): P => { const v = (y - 0.45) / 2.6, front = 3.75 + 2.1 * v, back = 6.75 + 0.3 * v; return side((z - front) / (back - front), v, 0.01); };
      const face = (p: P, q: P, r: P, color: number) => { b.tri(p, q, r, color); b.tri(p, r, q, color); };
      if (russian) {
        const star = (k: number) => { const r = k % 2 ? 0.15 : 0.38, a = k * Math.PI / 5; return on(1.85 + Math.cos(a) * r, 5.75 + Math.sin(a) * r); };
        for (let k = 0; k < 10; k++) face(on(1.85, 5.75), star(k), star(k + 1), RED);
      } else for (const [y, z, color] of [[1.75, 5.35, YELLOW], [1.97, 5.4, BLUE]]) for (let k = 0; k < 6; k++) {
        const n = z + k * 0.135, m = n + 0.135, up = y + 0.22;
        face(on(y, n), on(y, m), on(up, m + 0.05), color); face(on(y, n), on(up, m + 0.05), on(up, n + 0.05), color);
      }
    }
    b.skin([[6.6, 0.13, 0.42, 0.06, 2.2], [7.3, 0.1, 0.34, 0.1, 2], [7.45, 0.03, 0.26, 0.18, 2]], c.frame, { sides: 14, steps: 2 });
    this.body = b.mesh();
    this.damage = enemyDamage('su25', [this.body], { hung, paint: russian ? 'red' : '' });
    this.group.add(this.body, this.load, this.damage.group);
  }

  update(_time: number, _dead?: boolean, _still?: boolean, empty = false) { this.load.visible = !empty; }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
