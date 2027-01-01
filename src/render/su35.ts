import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { Afterburner } from './afterburner';
import { Hinged, type Pair, both } from './hinged';
import { type P, Shape, camouflage, placed } from './shape';
import { missileMesh } from './arms';
import { landingGear, settle } from './standing';
import { NEUTRAL, type Surfaces, moveSurfaces } from './surfaces';

const UPPER = 0x55687a, PATCH = 0x3c4c5c, LOWER = 0x93a5b3, DARK = 0x15181c, METAL = 0x4a4744, GLASS = 0x3a4a44, NOSE = 0xb9bdbc, RED = 0xb5332c, JOINT = 0x3f4f5d, WHITE = 0xd5d8d6;

/**
 * Su-35S, modelled by hand from published dimensions: 21.9 m long, 15.3 m span,
 * twin fins, two engines, no canards. Sweep and tail shape are estimated by eye.
 */
export class Su35 {
  readonly group = new THREE.Group();
  /** Moving parts: slats, flaperons, all-moving tailplanes and twin rudders. */
  readonly parts: { slat: Pair; flap: Pair; tail: Pair; rudder: Pair };
  private body = new THREE.Group();
  private flame: Afterburner;
  private angles: Surfaces = NEUTRAL;

  constructor() {
    const hung: THREE.Object3D[] = [], hang = (at: P) => { const m = missileMesh(); m.position.set(...at); this.body.add(m); hung.push(m); };
    const b = new Shape(), top = camouflage([UPPER, PATCH, 0x627689, UPPER], 2.6), under = LOWER;
    b.skin([[-11.4, 0.015, -0.285, -0.315, 2], [-11.05, 0.03, -0.27, -0.33, 2], [-11, 0.1, -0.2, -0.42, 2], [-10.4, 0.36, 0.05, -0.68, 2], [-9, 0.62, 0.36, -0.95, 2]], NOSE, { sides: 28 });
    const hull = b.skin([[-9, 0.62, 0.36, -0.95, 2], [-7.2, 0.8, 0.62, -1.05, 2.2], [-4.5, 0.98, 0.75, -1, 2.4], [-1, 1.15, 0.72, -0.75, 2.6], [4, 0.95, 0.48, -0.6, 2.4], [7.5, 0.48, 0.18, -0.5, 2.2], [9.9, 0.24, 0.02, -0.42, 2], [10.5, 0.14, -0.08, -0.32, 2]], [top, under], { sides: 32, steps: 6 });
    for (const z of [-8.98, -7.6, -5.4, -3.2, -0.8, 1.6, 4.2, 6.4, 8.6]) b.patch(hull, z, z + 0.035, 0, 1, JOINT, { nv: 32 });
    for (const v of [0.05, 0.44]) { b.patch(hull, -8.8, -1.5, v, v + 0.003, JOINT, { nu: 16 }); b.frame(hull, -8.4, -7.7, v, v + 0.06, 0.03, 0.004, JOINT, 3, 3); b.frame(hull, -6.9, -5.9, v - 0.07, v, 0.03, 0.004, JOINT, 3, 3); }
    // Gun port on the right, and the searcher's ball ahead of the windscreen
    b.patch(hull, -7.1, -5.8, 0.075, 0.1, DARK, { nu: 5, lift: 0.016 }); b.rod([0.74, 0.02, -7.5], [0.84, 0.06, -6.6], 0.035, METAL, 8);
    b.lathe('z', [0.16, 0.46, -8.55], [[-0.17, 0], [-0.13, 0.1], [0, 0.17], [0.13, 0.14, METAL], [0.4, 0]], GLASS, 16);
    for (const [x, y] of [[0.3, -0.6], [-0.3, -0.6]]) b.rod([x, y, -9.6], [x * 2, y, -9.75], 0.016, METAL, 5);
    // Hump behind the cockpit, running down into the long tail boom
    const spine = b.skin([[-4.7, 0.36, 0.95, 0.4], [-3.4, 0.46, 1.08, 0.4], [-1.5, 0.46, 1.02, 0.4], [1.5, 0.38, 0.84, 0.3], [4.6, 0.2, 0.5, 0.2]], top, { sides: 20 });
    for (const z of [-3.6, -1.8, 0.2, 2]) b.patch(spine, z, z + 0.03, 0.02, 0.48, JOINT, { nv: 10 });
    for (const x of [-0.26, 0.26]) for (let k = 0; k < 5; k++) b.patch(spine, -2.9 + k * 0.16, -2.8 + k * 0.16, x < 0 ? 0.33 : 0.11, x < 0 ? 0.39 : 0.17, DARK, { nv: 2 });
    b.foil([[0, 1.02, -2.4], [0, 1.02, -1.9]], [[0, 1.4, -2.05], [0, 1.4, -1.85]], [0.02, 0.01], PATCH, { up: [1, 0, 0], chord: 4, span: 1 });
    b.drum('z', [0, -0.2, 10.44], 0, 0.06, 0.12, DARK, 14);

    // Canopy with frame, seat and pilot
    const g = new Shape(), glass = g.skin([[-8.35, 0.05, 0.5, 0.35, 2.2], [-7.9, 0.3, 0.86, 0.3, 2.2], [-7.2, 0.45, 1.2, 0.35, 2.2], [-6.4, 0.48, 1.29, 0.45, 2.2], [-5.4, 0.42, 1.14, 0.5, 2.3], [-4.55, 0.33, 0.92, 0.5, 2.4]], 0x6d7f78, { sides: 28 });
    for (const z of [-7.42, -4.8]) b.patch(glass, z, z + 0.08, -0.02, 0.52, PATCH, { nv: 18 });
    for (const v of [-0.01, 0.49]) b.patch(glass, -8.25, -4.6, v, v + 0.02, PATCH, { nu: 14 });
    b.patch(hull, -8.0, -4.7, 0.18, 0.32, 0x1f2428, { nu: 8, nv: 6, lift: 0.025 });
    b.through(placed(0, 0.35, -6.0, -0.25), () => { b.box(0, 0, 0.22, 0, 0.6, 0.08, DARK); b.box(0, -0.02, 0.15, 0.55, 0.76, 0.1, METAL); });
    b.skin([[-6.6, 0.05, 0.75, 0.5], [-6.4, 0.2, 0.86, 0.45], [-6.2, 0.21, 0.84, 0.45], [-6.05, 0.1, 0.75, 0.5]], 0x3f4a3a, { sides: 14, steps: 2 });
    b.skin([[-6.56, 0.03, 1.0, 0.93], [-6.5, 0.1, 1.07, 0.86], [-6.38, 0.125, 1.12, 0.84], [-6.26, 0.1, 1.08, 0.86], [-6.2, 0.02, 0.98, 0.94]], q => q[2] < -6.44 ? 0x15181c : WHITE, { sides: 14, steps: 2 });
    b.skin([[-7.95, 0.14, 0.62, 0.4], [-7.5, 0.34, 0.76, 0.4], [-7.3, 0.36, 0.76, 0.4]], 0x23282c, { sides: 12, steps: 2 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Engine nacelles: raked square intakes with a ramp inside, turning round towards the nozzles
      const E = p(1.55, -0.8, 0);
      b.through(([x, y, z]) => [x, y, z < -1 ? z + (-0.45 - y) * 0.42 * Math.min(1, -1 - z) : z], () => {
        const duct = b.skin([[-2.75, 0.5, -0.42, -1.68, 9], [-2, 0.55, -0.36, -1.74, 8], [0, 0.64, -0.22, -1.74, 5], [3, 0.7, -0.02, -1.62, 3.2], [5.5, 0.7, -0.02, -1.54, 2.4], [7.9, 0.6, -0.2, -1.4, 2]], [top, under], { sides: 28, x: s * 1.55, front: false });
        b.skin([[-2.75, 0.46, -0.46, -1.64, 9], [-1.4, 0.42, -0.6, -1.6, 7], [0.4, 0.38, -0.6, -1.45, 3]], 0x1d2125, { sides: 28, x: s * 1.55, front: false, inside: true });
        for (let k = 0; k < 28; k++) b.patch((u, v) => { const a = duct(-2.75, v); return u ? [s * 1.55 + (a[0] - s * 1.55) * 0.92, -1.05 + (a[1] + 1.05) * 0.935, -2.751] : a; }, 0, 1, k / 28, (k + 1) / 28, METAL);
        for (const z of [-1.7, 0.2, 2.2, 4.2, 6.2]) b.patch(duct, z, z + 0.035, 0.45, 1.05, JOINT, { nv: 18 });
        for (const v of [0.58, 0.88]) b.frame(duct, 1, 3.4, v, v + 0.06, 0.035, 0.005, JOINT, 6, 3);
        for (let k = 0; k < 6; k++) b.patch(duct, -1.4 + k * 0.14, -1.32 + k * 0.14, 0.7, 0.8, DARK, { nv: 3 });
      });
      // Nozzles that can swivel: overlapping petals and a dark inside
      b.lathe('z', E, [[7.8, 0.6], [8.05, 0.63, 0x5e5a55], [8.4, 0.62, METAL]], 0x6a665f, 28);
      const n = 22;
      for (let k = 0; k < n; k++) {
        const q = (t: number, r: number, z: number): P => { const a = (k + t) / n * Math.PI * 2; return [E[0] + Math.cos(a) * r, E[1] + Math.sin(a) * r, z]; };
        b.quad(q(0.04, 0.62, 8.4), q(0.96, 0.62, 8.4), q(0.96, 0.57, 9), q(0.04, 0.57, 9), k % 2 ? METAL : 0x57534e); b.quad(q(0.04, 0.57, 9), q(0.96, 0.57, 9), q(0.9, 0.455, 9.5), q(0.1, 0.455, 9.5), k % 2 ? 0x55514c : 0x45413d);
        b.quad(q(-0.06, 0.6, 8.42), q(0.06, 0.6, 8.42), q(0.1, 0.44, 9.49), q(-0.1, 0.44, 9.49), DARK); b.quad(q(0, 0.44, 9.48), q(1, 0.44, 9.48), q(1, 0.52, 8.7), q(0, 0.52, 8.7), k % 2 ? 0x2b2826 : 0x37322f);
      }
      b.lathe('z', E, [[8.7, 0.52], [8, 0.42, 0x181614], [8, 0]], 0x2b2826, 20); b.lathe('z', E, [[8.2, 0.24], [8.12, 0.28], [8.05, 0.24]], METAL, 16);
      // The body widens smoothly into the wing: strake, centre and outer panels
      b.foil([p(0.55, 0.12, -7.3), p(0.55, 0.12, 5)], [p(1.35, 0.12, -4.2), p(1.35, 0.12, 5)], [0.1, 0.3], [top, under], { chord: 16, span: 2 });
      b.foil([p(1.35, 0.12, -4.2), p(1.35, 0.12, 5)], [p(2.3, 0, -1.3), p(2.3, 0, 5)], [0.3, 0.22], [top, under], { chord: 14, span: 3 });
      const wing = b.foil([p(2.3, 0, -0.9), p(2.3, 0, 3.95)], [p(5.6, -0.03, 2.13), p(5.6, -0.03, 3.95)], [0.22, 0.12], [top, under], { part: [0.063, 0.833], part2: [0.12, 0.64], chord: 10, span: 7 });
      const tip = b.foil([p(5.6, -0.03, 2.13), p(5.6, -0.03, 4.95)], [p(7.5, -0.05, 3.8), p(7.5, -0.05, 5)], [0.12, 0.055], [top, under], { part: [0.12, 1], part2: [0.25, 1], chord: 8, span: 4 });
      for (const f of [wing.top, wing.bottom]) { for (const v of [0.02, 0.33, 0.64, 0.98]) b.patch(f, 0, 1, v, v + 0.01, JOINT, { nu: 10 }); for (const u of [0.08, 0.48, 0.93]) b.patch(f, u, u + 0.012, 0, 1, JOINT, { nv: 7 }); b.frame(f, 0.2, 0.42, 0.4, 0.58, 0.012, 0.01, JOINT); }
      for (const f of [tip.top, tip.bottom]) { b.patch(f, 0, 1, 0.5, 0.515, JOINT, { nu: 8 }); b.patch(f, 0.5, 0.515, 0, 1, JOINT, { nv: 4 }); }
      // Flat fairing beside each engine that carries fin and tailplane
      b.foil([p(1.5, -0.15, 3.6), p(1.5, -0.15, 9.2)], [p(2.62, -0.28, 4.4), p(2.62, -0.28, 9.0)], [0.24, 0.14], [top, under], { chord: 10, span: 2 });
      b.skin([[8.4, 0.12, -0.12, -0.42], [9.1, 0.1, -0.18, -0.4], [9.6, 0.03, -0.26, -0.32]], PATCH, { sides: 12, steps: 2, x: s * 2.5 });
      // Pods at the wingtips
      const pod = b.skin([[2.7, 0.015, -0.035, -0.065], [3.1, 0.055, 0.02, -0.12], [5.4, 0.055, 0.02, -0.12], [5.7, 0.02, -0.03, -0.07]], METAL, { sides: 14, steps: 3, x: s * 7.592 });
      for (const z of [3.3, 5.1]) b.patch(pod, z, z + 0.12, 0, 1, z < 4 ? WHITE : DARK, { nv: 14, lift: 0.004 });
      b.drum('x', p(7.5, -0.05, 4), -0.05, 0.05, 0.05, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Pylons with heat seekers under the outer wing, longer ones further in
      for (const [x, z, long] of [[6.55, 3.4, 1], [5.5, 2.7, 1], [4.2, 1.6, 1.3], [3.1, 0.7, 1.3]] as const) {
        b.foil([p(x, -0.08, z), p(x, -0.08, z + 1.5)], [p(x, -0.42, z + 0.2), p(x, -0.42, z + 1.4)], [0.06, 0.05], PATCH, { up: [1, 0, 0], span: 1, chord: 6 });
        if (long === 1) hang(p(x, -0.538, z + 0.75)); else b.box(s * x, z + 0.8, 0.05, -0.52, -0.4, 0.8, METAL);
      }
      // Fin, with a gap at the back for the rudder
      const lean: P = [s, 0, 0];
      b.foil([p(2.35, -0.2, 3.7), p(2.35, -0.2, 8.05)], [p(2.367, 0.3, 4.27), p(2.367, 0.3, 8.11)], [0.12, 0.11], PATCH, { up: lean, span: 1, part2: [0, 1] });
      const fin = b.foil([p(2.367, 0.3, 4.27), p(2.367, 0.3, 7.23)], [p(2.475, 2.9, 6.65), p(2.475, 2.9, 8.03)], [0.11, 0.06], camouflage([PATCH, PATCH, UPPER], 2.2), { up: lean, part: [0, 0.77], part2: [0, 0.63], chord: 10, span: 6 });
      b.foil([p(2.475, 2.92, 6.67), p(2.475, 2.92, 8.83)], [p(2.5, 3.5, 7.2), p(2.5, 3.5, 9)], [0.06, 0.035], NOSE, { up: lean, span: 2 });
      for (const f of [fin.top, fin.bottom]) { for (const v of [0.28, 0.56, 0.82]) b.patch(f, 0, 1, v, v + 0.012, JOINT, { nu: 8 }); b.patch(f, 0.55, 0.562, 0, 1, JOINT, { nv: 6 }); }
      b.lathe('z', p(2.49, 3.1, 8.9), [[0, 0.06], [0.14, 0.05], [0.18, 0]], DARK, 10);
      // Plain red star; no unit markings or numbers
      const star = (n: number): P => { const r = n % 2 ? 0.2 : 0.5, a = n * Math.PI / 5; return p(2.55, 1.6 + Math.cos(a) * r, 6.72 + Math.sin(a) * r); };
      for (let n = 0; n < 10; n++) b.tri(p(2.55, 1.6, 6.72), star(n), star(n + 1), RED);
    }
    this.parts = {
      slat: both([2.3, 0, -0.9], [7.5, -0.05, 3.8], (q, p) => {
        q.foil([p(2.3, 0, -1.3), p(2.3, 0, -0.9)], [p(5.58, -0.031, 1.73), p(5.58, -0.031, 2.13)], [0.22, 0.12], [UPPER, LOWER], { part: [0, 0.063], part2: [0, 0.12], chord: 6 });
        q.foil([p(5.62, -0.031, 1.76), p(5.62, -0.031, 2.16)], [p(7.5, -0.05, 3.4), p(7.5, -0.05, 3.8)], [0.12, 0.055], [UPPER, LOWER], { part: [0, 0.12], part2: [0, 0.25], chord: 6 });
      }),
      flap: both([2.3, 0, 3.95], [5.6, -0.03, 3.95], (q, p) => {
        const f = q.foil([p(2.33, 0, 3.97), p(2.33, 0, 5)], [p(5.57, -0.03, 3.97), p(5.57, -0.03, 4.94)], [0.22, 0.12], [PATCH, LOWER], { part: [0.833, 1], part2: [0.64, 1], chord: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.09, 0, 1, METAL, { nv: 4 }); for (const v of [0.33, 0.66]) q.patch(g, 0.1, 1, v, v + 0.01, JOINT, { nu: 3 }); }
      }),
      tail: both([2.4, -0.35, 7.9], [4.95, -0.4, 8.5], (q, p) => {
        const f = q.foil([p(2.55, -0.35, 5.95), p(2.4, -0.35, 9)], [p(4.95, -0.4, 8.5), p(4.95, -0.4, 9.7)], [0.1, 0.035], [camouflage([UPPER, PATCH], 1.8), LOWER], { chord: 8, span: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0.08, 0.95, 0.5, 0.515, JOINT, { nu: 6 }); q.patch(g, 0.7, 0.715, 0.05, 0.95, JOINT, { nv: 4 }); }
        q.drum('x', p(2.5, -0.35, 7.9), p(-0.25, 0, 0)[0], p(0.1, 0, 0)[0], 0.12, METAL, 12);
      }),
      rudder: ([-1, 1] as const).map(s => new Hinged([s * 2.367, 0.3, 7.25], [s * 2.475, 2.9, 8.05], q => {
        const f = q.foil([[s * 2.367, 0.32, 7.27], [s * 2.367, 0.32, 8.11]], [[s * 2.475, 2.88, 8.06], [s * 2.475, 2.88, 8.83]], [0.11, 0.06], UPPER, { up: [s, 0, 0], part: [0.77, 1], part2: [0.63, 1], chord: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.1, 0, 1, METAL, { nv: 4 }); q.patch(g, 0.1, 1, 0.5, 0.512, JOINT, { nu: 3 }); }
      })) as Pair,
    };
    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.42; m.depthWrite = false;
    const shell = b.mesh(), moving = Object.values(this.parts).flat().map(h => h.mesh);
    this.flame = new Afterburner([[-1.55, -0.8, 9.48], [1.55, -0.8, 9.48]], 0.43);
    this.damage = enemyDamage('su35', [shell, ...moving], { hung, flame: this.flame });
    this.body.add(shell, pane, ...moving, this.damage.group);
    this.gear = landingGear({ y: -2.4, nose: { x: 0, z: -5.4, top: -0.9, r: 0.34, twin: 0.2 }, main: { x: 2.15, z: 1.2, top: -0.5, r: 0.5 } }).mesh();
    this.gear.visible = false;
    this.group.add(this.body, this.flame.group, this.gear);
  }
  private gear: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe, burnt = false) { this.damage.show(f, burnt); }
  /** On the ground it stands on its wheels, or lies there burnt. */
  update(_time: number, dead = false, _still = false, _empty = false, wheels = false) { settle(this.body, this.gear, wheels, dead, 1.7); }

  /** Swing the moving parts towards these angles, and light the afterburners. */
  steer(want: Surfaces, burning: boolean, time: number, dt: number) {
    const a = this.angles = moveSurfaces(this.angles, want, dt), t = this.parts;
    for (const i of [0, 1] as const) {
      t.slat[i].turn(-a.slat);
      t.flap[i].turn(a.outer[i]);
      t.tail[i].turn(a.canard[i]);
      // It has no separate air brake: both rudders swing outwards instead.
      t.rudder[i].turn(a.rudder + (i ? a.brake : -a.brake));
    }
    this.flame.update(burning, time);
  }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
