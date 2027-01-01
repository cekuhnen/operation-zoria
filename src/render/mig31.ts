import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { enemyDamage } from './enemyDamage';
import type { JetDamage } from './jetDamage';
import { Afterburner } from './afterburner';
import { type Pair, both } from './hinged';
import { type P, Shape, camouflage } from './shape';
import type { Stick } from './surfaces';

const UPPER = 0x8f9aa1, PATCH = 0x828d95, LOWER = 0xa3adb2, DARK = 0x15181c, METAL = 0x4f4b47, GLASS = 0x2b3a44, NOSE = 0x5d666c, RED = 0xb5332c, JOINT = 0x66717a, WHITE = 0xd5d8d6, TYRE = 0x1b1d1f;
/** Height of its middle above the ground when it stands on its wheels. */
export const MIG31_STAND = 2.65;

/** An R-33 with its middle at `c`, nose forward. */
export function longMissile(c: P = [0, 0, 0]) {
  const m = new Shape(), r = 0.19;
  m.lathe('z', c, [[-2.07, 0], [-1.8, 0.09], [-1.4, 0.16], [-1.1, r, WHITE], [1.9, r, DARK], [2.07, 0.15], [2.07, 0]], 0xb9bdbc, 16);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, x = Math.cos(a), y = Math.sin(a), at = (q: number, w: number): P => [c[0] + x * q, c[1] + y * q, c[2] + w], up: P = [-y, x, 0];
    m.foil([at(r - 0.01, 0), at(r - 0.01, 1.5)], [at(0.42, 0.9), at(0.42, 1.5)], [0.014, 0.008], WHITE, { up, chord: 5, span: 1 });
    m.foil([at(r - 0.01, 1.62), at(r - 0.01, 2)], [at(0.46, 1.78), at(0.46, 2)], [0.012, 0.008], 0x8b9195, { up, chord: 4, span: 1 });
  }
  return m.mesh();
}

/**
 * MiG-31, modelled by hand from published dimensions: 22.7 m long with its probe, 13.5 m across. Two seats one behind the other,
 * large raked intakes, a high wing, two fins and two very large engines. Details between the known dimensions are estimated by eye.
 * Four long-range missiles lie under the belly unless it is `empty`. A plain red star, no unit markings.
 */
export class Mig31 {
  readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly load: THREE.Object3D[] = [];
  private readonly gear: THREE.Mesh;
  private readonly flame: Afterburner;
  private readonly tail: Pair;
  private angle: [number, number] = [0, 0];
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }

  constructor() {
    const b = new Shape(), top = camouflage([UPPER, PATCH, UPPER, UPPER], 3.4), under = LOWER;
    // Probe, large radar nose, then a slab-sided body
    b.rod([0, -0.12, -11.35], [0, -0.12, -10.2], 0.025, DARK, 8, 0.05);
    b.skin([[-10.3, 0.03, -0.09, -0.15, 2], [-9.8, 0.26, 0.12, -0.38, 2], [-8.9, 0.52, 0.36, -0.66, 2], [-7.9, 0.68, 0.5, -0.86, 2.1]], NOSE, { sides: 28 });
    const hull = b.skin([[-7.9, 0.68, 0.5, -0.86, 2.1], [-6.4, 0.8, 0.62, -0.98, 2.4], [-4, 0.9, 0.74, -1.05, 3], [-1, 1.1, 0.8, -1.08, 3.6], [3, 1.2, 0.78, -1.05, 3.6], [6.5, 1.15, 0.7, -0.95, 3.4], [9.6, 0.95, 0.5, -0.75, 3]], [top, under], { sides: 32, steps: 6 });
    for (const z of [-7.86, -6.2, -4.4, -2.2, 0.4, 2.8, 5.2, 7.4]) b.patch(hull, z, z + 0.035, 0, 1, JOINT, { nv: 32 });
    for (const v of [0.05, 0.44]) b.patch(hull, -7.7, -4.4, v, v + 0.003, JOINT, { nu: 12 });
    // Low canopy over two seats: a clear front, and behind it a metal roof with small windows
    const hood = b.skin([[-7.6, 0.1, 0.56, 0.4, 2.2], [-6.9, 0.4, 0.98, 0.4, 2.3], [-6, 0.47, 1.22, 0.4, 2.4], [-4.8, 0.48, 1.25, 0.4, 2.5], [-3.6, 0.46, 1.16, 0.4, 2.6]], GLASS, { sides: 28 });
    for (const z of [-6.95, -5.75, -4.35]) b.patch(hood, z, z + 0.09, 0, 0.5, PATCH, { nv: 16, lift: 0.015 });
    b.patch(hood, -5.7, -4.35, 0.14, 0.36, top, { nu: 4, nv: 8, lift: 0.012 }); b.patch(hood, -4.3, -3.6, 0, 0.5, top, { nu: 3, nv: 16, lift: 0.012 });
    // Broad spine down to the brake parachute between the fins
    const spine = b.skin([[-3.9, 0.45, 1.16, 0.4, 2.6], [-1.5, 0.5, 1.16, 0.4, 2.6], [3, 0.42, 1.08, 0.4, 2.5], [7, 0.3, 0.92, 0.35, 2.3], [10.2, 0.16, 0.66, 0.34, 2]], top, { sides: 20 });
    for (const z of [-2.4, 0, 2.4, 4.8]) b.patch(spine, z, z + 0.03, 0.02, 0.48, JOINT, { nv: 10 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Intakes like slanted boxes, the upper lip well ahead of the lower one, running back into the engines
      b.through(([x, y, z]) => [x, y, z < -1 ? z - (y + 0.95) * 0.75 * Math.min(1, (-1 - z) / 2) : z], () => {
        const duct = b.skin([[-4, 0.55, 0.6, -1.02, 12], [-2.6, 0.6, 0.66, -1.1, 9], [0, 0.72, 0.7, -1.14, 6], [4, 0.82, 0.68, -1.12, 4], [7.5, 0.86, 0.66, -1.08, 2.8], [9.7, 0.82, 0.6, -1.02, 2.1]], [top, under], { sides: 28, x: s * 1.32, front: false });
        b.skin([[-4, 0.5, 0.55, -0.97, 12], [-2.4, 0.46, 0.45, -0.9, 8], [-0.6, 0.3, 0.2, -0.6, 3]], 0x1d2125, { sides: 28, x: s * 1.32, front: false, inside: true });
        for (const z of [-2.6, -0.4, 1.8, 4, 6.2, 8.4]) b.patch(duct, z, z + 0.035, 0, 1, JOINT, { nv: 28 });
        for (const v of [0.94, 0.56]) b.frame(duct, 1.2, 3.2, v, v + 0.05, 0.035, 0.005, JOINT, 5, 3);
        for (let k = 0; k < 6; k++) b.patch(duct, -1.6 + k * 0.15, -1.52 + k * 0.15, 0.2, 0.3, DARK, { nv: 3 });
      });
      // Two very wide nozzles close together
      const E = p(0.98, -0.2, 0);
      b.lathe('z', E, [[9.3, 0.84], [9.9, 0.86, 0x5e5a55], [10.3, 0.84, METAL]], 0x6f6a63, 28);
      const n = 20;
      for (let k = 0; k < n; k++) {
        const q = (t: number, r: number, z: number): P => { const a = (k + t) / n * Math.PI * 2; return [E[0] + Math.cos(a) * r, E[1] + Math.sin(a) * r, z]; };
        b.quad(q(0.03, 0.84, 10.3), q(0.97, 0.84, 10.3), q(0.95, 0.74, 11.3), q(0.05, 0.74, 11.3), k % 2 ? METAL : 0x57534e);
        b.quad(q(0, 0.72, 11.28), q(1, 0.72, 11.28), q(1, 0.72, 10.2), q(0, 0.72, 10.2), k % 2 ? 0x2b2826 : 0x37322f);
      }
      b.lathe('z', E, [[10.2, 0.72], [9.2, 0.6, 0x181614], [9.2, 0]], 0x2b2826, 22);
      // High wing with a slight droop, and a small extension ahead of its root
      b.foil([p(1.75, 0.5, -3.4), p(1.75, 0.5, -0.4)], [p(2.5, 0.48, -1.1), p(2.5, 0.48, -0.2)], [0.05, 0.06], [top, under], { chord: 6, span: 2 });
      const wing = b.foil([p(1.7, 0.52, -1.75), p(1.7, 0.52, 4.7)], [p(6.73, 0.17, 2.75), p(6.73, 0.17, 5.05)], [0.18, 0.06], [top, under], { chord: 12, span: 8 });
      for (const f of [wing.top, wing.bottom]) {
        for (const v of [0.24, 0.52, 0.8]) b.patch(f, 0, 1, v, v + 0.006, JOINT, { nu: 10 });
        for (const u of [0.1, 0.76]) b.patch(f, u, u + 0.008, 0.1, 0.98, JOINT, { nv: 8 });
      }
      // A low fence on the upper side
      b.foil([p(4.05, 0.42, 0.7), p(4.05, 0.42, 3.4)], [p(4.05, 0.62, 1.1), p(4.05, 0.62, 3.3)], [0.02, 0.015], PATCH, { up: [1, 0, 0], chord: 5, span: 1 });
      b.drum('x', p(6.72, 0.17, 3.6), -0.05, 0.05, 0.06, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Pylon under the wing
      b.foil([p(3.6, 0.3, 0.9), p(3.6, 0.3, 3.2)], [p(3.6, -0.12, 1.2), p(3.6, -0.12, 3)], [0.07, 0.05], PATCH, { up: [1, 0, 0], span: 1, chord: 6 });
      // Fins that lean outwards a little, and one below each
      const lean: P = [s, 0, 0], fin = b.foil([p(1.72, 0.55, 4.3), p(1.72, 0.55, 9.6)], [p(2.15, 3.5, 8.4), p(2.15, 3.5, 10.2)], [0.15, 0.06], top, { up: lean, chord: 10, span: 7 });
      for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.76, 0.77, 0.1, 0.72, JOINT, { nv: 6 }); for (const v of [0.12, 0.45, 0.86]) b.patch(f, 0.03, 1, v, v + 0.008, JOINT, { nu: 8 }); }
      b.foil([p(1.75, -0.85, 6.6), p(1.75, -0.85, 9.2)], [p(2.05, -1.65, 7.9), p(2.05, -1.65, 9.1)], [0.06, 0.03], PATCH, { up: lean, chord: 6, span: 2 });
      const star = (k: number): P => { const r = k % 2 ? 0.2 : 0.5, a = k * Math.PI / 5; return p(2.1, 2 + Math.cos(a) * r, 8.1 + Math.sin(a) * r); };
      for (let k = 0; k < 10; k++) b.tri(p(2.1, 2, 8.1), star(k), star(k + 1), RED);
    }
    this.tail = both([1.85, -0.35, 9.3], [4.4, -0.42, 9.9], (q, p) => {
      const f = q.foil([p(1.85, -0.35, 7.3), p(1.85, -0.35, 10.6)], [p(4.4, -0.42, 9.8), p(4.4, -0.42, 11.1)], [0.11, 0.04], [top, LOWER], { chord: 8, span: 5 });
      for (const g of [f.top, f.bottom]) q.patch(g, 0.05, 0.95, 0.5, 0.51, JOINT, { nu: 6 });
    });

    // Two pairs of long-range missiles, half sunk into the belly: 4.15 m long, 38 cm thick
    for (const z of [-2.1, 2.7]) for (const s of [-1, 1]) this.load.push(longMissile([s * 0.5, -1.2, z]));
    // Wheels: one leg with two under the nose, and two in a row, set apart, under each side
    const g = new Shape(), wheel = (x: number, z: number, r: number, w: number) => { g.drum('x', [x, r - MIG31_STAND, z], -w, w, r, TYRE, 18, 0x9aa1a5); };
    g.rod([0, -0.9, -5.2], [0, 0.35 - MIG31_STAND, -5.4], 0.09, 0xb9bdbc, 8);
    for (const s of [-1, 1]) {
      wheel(s * 0.24, -5.4, 0.35, 0.12);
      g.rod([s * 1.75, -0.8, 2.2], [s * 1.95, 0.48 - MIG31_STAND, 2.3], 0.13, 0xb9bdbc, 8); g.rod([s * 1.95, 0.48 - MIG31_STAND, 1.7], [s * 1.95, 0.48 - MIG31_STAND, 2.9], 0.09, METAL, 8);
      wheel(s * 1.8, 1.72, 0.48, 0.14); wheel(s * 2.1, 2.88, 0.48, 0.14);
      g.quad([s * 1.35, -1.05, 1.2], [s * 1.35, -1.05, 3.4], [s * 1.2, -1.75, 3.3], [s * 1.2, -1.75, 1.3], LOWER);
      g.quad([s * 0.42, -0.95, -6], [s * 0.42, -0.95, -4.6], [s * 0.5, -1.4, -4.7], [s * 0.5, -1.4, -5.9], LOWER);
    }
    this.gear = g.mesh(); this.flame = new Afterburner([[-0.98, -0.2, 11.28], [0.98, -0.2, 11.28]], 0.7);
    this.gear.visible = false;
    const shell = b.mesh(), moving = this.tail.map(h => h.mesh);
    this.damage = enemyDamage('mig31', [shell, ...moving], { flame: this.flame });
    this.body.add(shell, ...moving, this.damage.group);
    this.group.add(this.body, ...this.load, this.gear, this.flame.group);
  }

  update(_time: number, _dead?: boolean, _still?: boolean, empty = false, wheels = false, left = 4) { this.load.forEach((m, i) => { m.visible = !empty && i < left; }); this.gear.visible = wheels; }
  /** It steers with its whole tailplanes: together for pitch, against each other for roll. */
  steer(c: Stick, burning: boolean, time: number, dt: number) {
    const most = 1.6 * dt;
    for (const i of [0, 1] as const) {
      const want = -0.3 * c.pitch - 0.13 * (i ? 1 : -1) * c.roll;
      this.angle[i] += Math.min(most, Math.max(-most, want - this.angle[i]));
      this.tail[i].turn(this.angle[i]);
    }
    this.flame.update(burning, time);
  }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
