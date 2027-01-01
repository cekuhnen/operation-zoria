import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import type { JetDamage } from './jetDamage';
import { largeDamage } from './largeDamage';
import { type P, Shape, camouflage } from './shape';

const UPPER = 0x8f999e, PATCH = 0x808b91, PALE = 0x9ba4a8, LOWER = 0xa7b0b4, JOINT = 0x68737a, GAP = 0x4c565c, DARK = 0x1b1f23, PROP = 0x2c3034, GLASS = 0x26343d, NOSE = 0x3b4146, BLUE = 0x1f5fa8, YELLOW = 0xf0c93a, STRAP = 0xc9b98a;

/**
 * Tp 84 Hercules, the Swedish C-130H, modelled by hand from published dimensions: 29.8 m long, 40.4 m span, 16 m tailplane, propellers 4.1 m across.
 * High straight wing, four turboprops, tanks between the engines, and a tail that sweeps up over the cargo ramp.
 * Details between the known dimensions are estimated by eye. Plain grey, with a small Swedish flag on the fin and no unit markings.
 */
export class Tp84 {
  readonly group = new THREE.Group();
  private props: THREE.Mesh[] = [];
  /** How far the propellers on the left and on the right have turned. Those of dead engines stand still. */
  private turned = [0, 0];
  private stopped = [false, false];
  private last = 0;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); this.stopped = [f?.state('engine') === 2, f?.state('engine2') === 2]; }

  constructor() {
    const b = new Shape(), top = camouflage([UPPER, PATCH, UPPER, PALE], 5), under = LOWER;
    const hull = b.skin([[-14.9, 0.05, -0.75, -0.95, 2], [-14.5, 0.75, -0.2, -1.5, 2], [-13.4, 1.4, 0.45, -1.95, 2], [-12, 1.85, 1.35, -2.15, 2.1], [-10.4, 2.1, 2.1, -2.25, 2.2], [-8.8, 2.16, 2.25, -2.28, 2.2], [3.2, 2.16, 2.25, -2.28, 2.2], [6, 2.05, 2.25, -1.55, 2.2], [9, 1.6, 2.2, -0.35, 2.2], [12, 0.95, 2.05, 0.75, 2.1], [14.2, 0.4, 1.8, 1.25, 2], [14.9, 0.08, 1.6, 1.4, 2]], [top, under], { sides: 40, steps: 5 });
    for (const z of [-13.35, -10.6, -8.4, -6.1, -3.9, 2.4, 4.8, 7.2, 9.6, 11.8]) b.patch(hull, z, z + 0.05, 0, 1, JOINT, { nv: 40 });
    for (const v of [0.07, 0.43, 0.6, 0.9]) b.patch(hull, -13, 12, v, v + 0.003, JOINT, { nu: 34 });
    // Dark radar nose
    b.patch(hull, -14.88, -13.4, 0, 1, NOSE, { nu: 6, nv: 40, lift: 0.02 });
    // The many windows of the flight deck, in two rows that wrap round the front
    for (let k = 0; k < 9; k++) b.patch(hull, -12.35, -11.55, 0.07 + k * 0.04, 0.102 + k * 0.04, GLASS, { nu: 3, nv: 2, lift: 0.025 });
    for (const v of [0.035, 0.075, 0.395, 0.435]) b.patch(hull, -12.75, -12.4, v, v + 0.03, GLASS, { nu: 2, nv: 2, lift: 0.025 });
    for (const v of [0.02, 0.45]) b.patch(hull, -11.4, -10.75, v, v + 0.04, GLASS, { nu: 2, nv: 2, lift: 0.025 });
    // Crew door, doors for parachutists, round windows
    b.frame(hull, -10.3, -9.4, 0.5, 0.63, 0.05, 0.005, GAP, 2, 6);
    for (const s of [0, 1]) {
      b.frame(hull, 3.4, 4.5, s ? 0.44 : 0.93, s ? 0.57 : 1.06, 0.05, 0.005, GAP, 2, 6);
      for (const z of [-7.6, -4.6, 1.6, 3.85]) b.patch(hull, z, z + 0.32, s ? 0.462 : 0.018, s ? 0.482 : 0.038, GLASS, { nv: 2, lift: 0.02 });
    }
    // Cargo ramp and the door above it
    b.frame(hull, 3.7, 6.9, 0.64, 0.86, 0.07, 0.006, GAP, 6, 8); b.frame(hull, 6.95, 11.2, 0.65, 0.85, 0.07, 0.008, GAP, 6, 8);
    // Aerials along the back and the belly
    for (const [z, y, h] of [[-9, 2.22, 0.45], [6.4, 2.22, 0.4], [-7.4, -2.26, -0.4], [-1.5, -2.26, -0.35]]) b.foil([[0, y, z], [0, y, z + 0.6]], [[0, y + h, z + 0.35], [0, y + h, z + 0.65]], [0.04, 0.02], DARK, { up: [1, 0, 0], chord: 4, span: 1 });
    // The wing lies across the top of the body in one piece
    b.skin([[-4.6, 0.3, 2.35, 2, 2.6], [-3.6, 1.75, 2.75, 1.7, 2.8], [-1, 1.95, 2.85, 1.7, 2.8], [1.6, 1.6, 2.6, 1.7, 2.8], [3.4, 0.3, 2.3, 2, 2.6]], top, { sides: 28 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const rise = (x: number) => 2.3 + x * 0.035;
      // A straight middle part, then an outer part that narrows at the back
      const parts: [number, number, number][] = [[0.6, -3.6, 1.35], [11.4, -3.45, 1.1], [20.2, -2.75, -0.25]];
      for (let i = 1; i < 3; i++) {
        const [x0, f0, r0] = parts[i - 1], [x1, f1, r1] = parts[i];
        const w = b.foil([p(x0, rise(x0), f0), p(x0, rise(x0), r0)], [p(x1, rise(x1), f1), p(x1, rise(x1), r1)], [(r0 - f0) * 0.08, (r1 - f1) * 0.065], [top, under], { chord: 12, span: 9 });
        for (const g of [w.top, w.bottom]) {
          for (const v of [0.2, 0.42, 0.63, 0.84]) b.patch(g, 0.02, 1, v, v + 0.004, JOINT, { nu: 10 });
          b.patch(g, 0.14, 0.148, 0, 1, JOINT, { nv: 9 }); b.patch(g, 0.73, 0.742, 0.03, 0.97, GAP, { nv: 9 });
          for (const v of [0.03, 0.97]) b.patch(g, 0.73, 1, v, v + 0.006, GAP, { nu: 3 });
        }
      }
      b.skin([[-2.8, 0.03, rise(20.2) + 0.05, rise(20.2) - 0.05, 2], [-2, 0.14, rise(20.2) + 0.13, rise(20.2) - 0.13, 2], [-0.3, 0.05, rise(20.2) + 0.05, rise(20.2) - 0.05, 2]], UPPER, { sides: 10, x: s * 20.1 });
      b.drum('x', p(20.15, rise(20.2), -2.3), -0.1, 0.1, 0.09, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Four engines, slim and hung in front of the wing, with the air intake under the propeller
      for (const x of [4.95, 10.15]) {
        const X = s * x, y = rise(x) - 0.12;
        const pod = b.skin([[-6.3, 0.38, y + 0.38, y - 0.42, 2], [-5.7, 0.52, y + 0.5, y - 0.85, 2.3], [-4.4, 0.6, y + 0.55, y - 0.98, 2.4], [-2, 0.6, y + 0.5, y - 0.95, 2.4], [0.4, 0.45, y + 0.2, y - 0.8, 2.3], [2.1, 0.24, y - 0.2, y - 0.66, 2]], [top, under], { sides: 24, x: X });
        for (const z of [-5.65, -4.5, -3.2]) b.patch(pod, z, z + 0.045, 0, 1, JOINT, { nv: 24 });
        b.skin([[-6.28, 0.26, y - 0.4, y - 0.8, 3], [-5.6, 0.34, y - 0.4, y - 0.92, 3], [-4.6, 0.2, y - 0.5, y - 0.9, 2.4]], PATCH, { sides: 16, x: X });
        b.skin([[-6.31, 0.2, y - 0.46, y - 0.75, 3], [-6.27, 0.2, y - 0.46, y - 0.75, 3]], DARK, { sides: 14, x: X, steps: 1 });
        b.lathe('z', [X, y - 0.43, 2.0], [[-0.1, 0.24], [0.35, 0.25, DARK], [0.3, 0.19], [0, 0]], 0x5a5550, 14);
        this.propeller(X, y, -6.55);
      }
      // Tank between the engines
      b.foil([p(7.55, 2.4, -2.9), p(7.55, 2.4, 0.4)], [p(7.55, 1.35, -2.7), p(7.55, 1.35, 0.2)], [0.13, 0.1], PATCH, { up: [1, 0, 0], chord: 8, span: 1 });
      const tank = b.skin([[-5.6, 0.03, 0.93, 0.87, 2], [-4.6, 0.46, 1.36, 0.44, 2], [-3, 0.62, 1.52, 0.28, 2], [0.4, 0.62, 1.52, 0.28, 2], [2.4, 0.34, 1.24, 0.56, 2], [3.5, 0.03, 0.93, 0.87, 2]], [UPPER, under], { sides: 22, x: s * 7.55 });
      for (const z of [-3.6, -0.9, 1.2]) b.patch(tank, z, z + 0.04, 0, 1, JOINT, { nv: 22 });
      // The long bulge that holds the main wheels, with its door
      const wheels = b.skin([[-4.9, 0.05, -1.2, -1.4, 2.4], [-3.8, 0.55, -0.55, -2.3, 2.6], [-2, 0.72, -0.4, -2.45, 3], [2, 0.72, -0.4, -2.45, 3], [4, 0.5, -0.7, -2.2, 2.6], [5.6, 0.05, -1.2, -1.4, 2.4]], [top, under], { sides: 24, x: s * 1.85 });
      b.frame(wheels, -1.9, 1.9, s > 0 ? 0.72 : 0.6, s > 0 ? 0.9 : 0.78, 0.05, 0.008, GAP, 4, 5);
      const tail = b.foil([p(0.35, 1.75, 9.4), p(0.35, 1.75, 13.9)], [p(8.02, 1.9, 11.1), p(8.02, 1.9, 13.6)], [0.27, 0.12], [top, under], { chord: 10, span: 6 });
      for (const f of [tail.top, tail.bottom]) { b.patch(f, 0.66, 0.672, 0.05, 0.97, GAP, { nv: 6 }); for (const v of [0.35, 0.7]) b.patch(f, 0.03, 1, v, v + 0.006, JOINT, { nu: 8 }); }
      // The flag, small, on both sides of the fin, with its pole side towards the nose
      const flag = (y0: number, y1: number, z0: number, z1: number, hex: number, out: number) => b.quad(p(out, y0, z0), p(out, y0, z1), p(out, y1, z1), p(out, y1, z0), hex);
      flag(5.6, 6.6, 12.1, 13.7, BLUE, 0.3);
      flag(6, 6.2, 12.1, 13.7, YELLOW, 0.312); flag(5.6, 6.6, 12.6, 12.8, YELLOW, 0.312);
    }
    // Tall fin with its long root in front, and the rudder
    b.foil([[0, 2.0, 6.2], [0, 1.9, 10.5]], [[0, 3.6, 10.4], [0, 3.6, 11.2]], [0.16, 0.1], top, { up: [1, 0, 0], chord: 8, span: 3 });
    const fin = b.foil([[0, 1.7, 9.2], [0, 1.7, 14.6]], [[0, 8.35, 12.2], [0, 8.35, 14.7]], [0.3, 0.13], top, { up: [1, 0, 0], chord: 12, span: 9 });
    for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.7, 0.71, 0.06, 0.97, GAP, { nv: 9 }); for (const v of [0.3, 0.55, 0.8]) b.patch(f, 0.03, 1, v, v + 0.006, JOINT, { nu: 9 }); }
    const body = b.mesh();
    this.damage = largeDamage('tp84', [body, ...this.props]);
    this.group.add(body, this.damage.group);
  }

  private propeller(x: number, y: number, z: number) {
    const s = new Shape();
    // Four broad blades, twisted, square at the ends, with yellow tips
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), rows: [number, number, number][] = [[0.3, 0.12, 1.1], [0.7, 0.22, 0.9], [1.3, 0.25, 0.6], [1.9, 0.24, 0.42], [2.05, 0.23, 0.38]];
      const at = ([r, w, pitch]: [number, number, number], e: number): P => { const q = e * w * Math.cos(pitch); return [c * r - n * q, n * r + c * q, e * w * Math.sin(pitch)]; };
      for (let i = 1; i < rows.length; i++) s.quad(at(rows[i - 1], -1), at(rows[i], -1), at(rows[i], 1), at(rows[i - 1], 1), i > 3 ? 0xc9a33a : PROP);
    }
    s.lathe('z', [0, 0, 0], [[-0.6, 0], [-0.5, 0.13], [-0.2, 0.28], [0.25, 0.37]], PATCH, 18);
    const mesh = s.mesh();
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.props.push(mesh);
  }
  update(time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last)); this.last = time;
    this.stopped.forEach((still, k) => { if (!still) this.turned[k] += dt * 21; });
    for (const p of this.props) p.rotation.z = this.turned[p.position.x < 0 ? 0 : 1];
  }
  /** Without the propellers, for checking against the real aircraft. */
  size() { return new THREE.Box3().setFromObject(this.group.children.find(c => c instanceof THREE.Mesh && !this.props.includes(c))!).getSize(new THREE.Vector3()); }
}

/** A pallet with its load strapped down, under one large round parachute that lies flat once it has landed. The origin is the bottom of the pallet. */
export class Pallet {
  readonly group = new THREE.Group();
  private readonly canopy: THREE.Mesh;
  private readonly fallen: THREE.Mesh;

  constructor() {
    const b = new Shape(), net = 0x5d6847;
    b.box(0, 0, 1.12, 0, 0.12, 1.38, 0xb4bac0);
    b.box(0, 0.62, 0.95, 0.12, 1.45, 0.6, net); b.box(0, -0.62, 0.95, 0.12, 1.15, 0.6, 0x7b6a4a);
    for (const z of [-0.85, -0.35, 0.35, 0.85]) { const h = z > 0 ? 1.47 : 1.17; b.box(0, z, 0.97, 0.12, h, 0.04, STRAP); }
    this.group.add(b.mesh());
    const c = new Shape(), n = 24, rows: [number, number][] = [[13.6, 0.4], [13.4, 1.6], [12.8, 3], [11.8, 4.2], [10.6, 4.9], [9.6, 5]];
    const at = (k: number, [y, r]: [number, number]): P => [Math.cos(k * 2 * Math.PI / n) * r, y, Math.sin(k * 2 * Math.PI / n) * r];
    for (let i = 1; i < rows.length; i++) for (let k = 0; k < n; k++) c.quad(at(k, rows[i - 1]), at(k + 1, rows[i - 1]), at(k + 1, rows[i]), at(k, rows[i]), k % 6 ? 0xd8d6c4 : 0xc4c2ae);
    for (let k = 0; k < n; k += 2) { const [x, y, z] = at(k, rows[5]); c.quad([x, y, z], [x * 0.99, y, z * 0.99 + 0.06], [0.05, 1.5, 0.05], [0, 1.5, 0], 0xd5d8d6); }
    this.canopy = c.mesh();
    const f = new Shape();
    f.lathe('y', [3.8, 0, 2.2], [[0.05, 3.6], [0.35, 2.4], [0.25, 1.2], [0.55, 0]], 0xd8d6c4, 13);
    this.fallen = f.mesh();
    this.group.add(this.canopy, this.fallen);
  }
  update(_time: number, _dead?: boolean, still = false) { this.canopy.visible = !still; this.fallen.visible = still; }
}
