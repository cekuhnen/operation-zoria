import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import type { JetDamage } from './jetDamage';
import { largeDamage } from './largeDamage';
import { type P, Shape, camouflage, placed } from './shape';

const GREEN = 0x5b6650, OLIVE = 0x7b7a58, DARK = 0x3c4437, BELLY = 0x8fa3ab, GLASS = 0x2a3b42, BLACK = 0x191b1a, METAL = 0x767b75, JOINT = 0x39402f, BLADE = 0x2c302e, TIP = 0xc9a13a;
const CAMO = camouflage([GREEN, OLIVE, GREEN, DARK], 3.8);
/** Metres from the middle of the rotor head to the blade tips, how high it turns above the aiming point, and the same for the tail rotor and where that sits. */
export const HIND_ROTORS = { reach: 8.65, high: 2.35, tail: 1.95, at: [-0.42, 2.45, 9.15] as P };

/**
 * One of our own Mi-24s: two bubble canopies one behind the other and stepped, a cabin with doors, drooping stub wings, one rotor with five blades and a tail
 * rotor on a swept fin. Modelled by hand for this game after how the type looks in general. No markings. Its nose is towards -z.
 */
export class Hind {
  readonly group = new THREE.Group();
  private readonly rotor: THREE.Mesh;
  private readonly tail: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  constructor() {
    const b = new Shape();
    // Body: a slim nose under the front seat, a deep cabin, then a thin round tail that rises a little
    const hull = b.skin([[-7.9, 0.1, -0.62, -0.8, 2.2], [-7.5, 0.4, -0.35, -1.12, 2.4], [-6.6, 0.58, -0.1, -1.32, 2.6], [-5.2, 0.68, 0.12, -1.42, 2.8], [-3.9, 0.8, 0.6, -1.45, 3], [-2.8, 0.88, 1.0, -1.45, 3.2], [1.2, 0.86, 1.02, -1.4, 3.2], [2.8, 0.66, 0.92, -0.98, 2.8], [4.4, 0.44, 0.84, -0.3, 2.4], [7.2, 0.3, 0.78, 0.06, 2.2], [8.7, 0.2, 0.8, 0.32, 2.2]], [CAMO, BELLY], { sides: 32, steps: 5 });
    for (const z of [-5.0, -2.75, -1.25, 0.35, 1.7, 3.1, 4.6, 6.2]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 28 });
    // The two bubbles, the rear one higher, each with a flat armoured pane in front and a dark frame round its foot
    for (const [z, y, w, h, l] of [[-6.05, -0.18, 0.5, 0.86, 0.92], [-4.2, 0.36, 0.52, 0.92, 0.98]] as const) {
      b.skin([[z - l, 0.06, y + 0.12, y - 0.1, 2.2], [z - l * 0.72, w * 0.72, y + h * 0.62, y - 0.18, 2.4], [z - l * 0.2, w * 0.98, y + h, y - 0.24, 2.3], [z + l * 0.45, w, y + h * 0.96, y - 0.24, 2.3], [z + l, w * 0.7, y + h * 0.66, y - 0.2, 2.4]], GLASS, { sides: 24, steps: 4 });
      b.quad([-w * 0.42, y + h * 0.28, z - l * 0.96], [w * 0.42, y + h * 0.28, z - l * 0.96], [w * 0.42, y + h * 0.86, z - l * 0.52], [-w * 0.42, y + h * 0.86, z - l * 0.52], 0x3b5059);
      for (const x of [-w * 0.44, w * 0.44]) b.rod([x, y + h * 0.26, z - l * 0.97], [x, y + h * 0.88, z - l * 0.5], 0.028, DARK, 6);
      b.rod([-w * 0.46, y + h * 0.88, z - l * 0.5], [w * 0.46, y + h * 0.88, z - l * 0.5], 0.028, DARK, 6);
      for (const s of [-1, 1]) b.rod([s * w * 0.86, y + 0.02, z - l * 0.62], [s * w * 1.0, y + 0.02, z + l * 0.7], 0.035, DARK, 6);
      b.rod([0, y + h + 0.005, z - l * 0.12], [0, y + h * 0.9, z + l * 0.62], 0.025, DARK, 6);
    }
    // Under the nose: the gun in its turret, the sight on the right, the guiding aerial on the left, and a long probe
    b.lathe('y', [0, 0, -6.9], [[-1.72, 0, DARK], [-1.68, 0.2], [-1.45, 0.29], [-1.1, 0.3]], DARK, 18);
    for (const [x, y] of [[-0.05, -1.5], [0.05, -1.5], [-0.05, -1.6], [0.05, -1.6]]) b.rod([x, y, -7.0], [x, y, -8.15], 0.022, BLACK, 6);
    b.skin([[-6.9, 0.05, -1.24, -1.4], [-6.6, 0.17, -1.12, -1.62, 2.8], [-5.5, 0.17, -1.12, -1.62, 2.8], [-5.1, 0.06, -1.2, -1.45]], DARK, { sides: 14, steps: 3, x: 0.42 });
    b.lathe('z', [-0.45, -1.38, 0], [[-6.85, 0, METAL], [-6.75, 0.13], [-6.5, 0.17, DARK], [-5.8, 0.15], [-5.5, 0]], DARK, 14);
    b.rod([0.42, 0.0, -6.8], [0.52, 0.1, -8.9], 0.026, METAL, 6);
    // Cabin doors with their row of windows
    for (const v of [-0.07, 0.45]) { b.frame(hull, -2.7, -1.3, v, v + 0.12, 0.04, 0.008, JOINT, 4, 4); for (const z of [-2.55, -1.95, -1.1, -0.5, 0.1]) b.patch(hull, z, z + 0.42, v + 0.055, v + 0.1, GLASS, { nv: 3, lift: 0.02 }); }
    // Two engines side by side in front of the rotor, with round dust filters, and exhausts to the sides
    b.skin([[-3.35, 0.4, 1.35, 0.9, 2.4], [-2.8, 0.82, 1.78, 0.86, 3], [-0.4, 0.84, 1.86, 0.86, 3], [1.4, 0.62, 1.68, 0.86, 2.8], [3.4, 0.2, 1.1, 0.78, 2.4]], CAMO, { sides: 24, steps: 4 });
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      b.lathe('z', p(0.43, 1.36, 0), [[-4.0, 0, METAL], [-3.93, 0.2], [-3.72, 0.35, DARK], [-3.4, 0.39], [-3.2, 0.3, BLACK]], METAL, 18);
      b.through(placed(s * 0.72, 1.36, -0.5, 0, s * 1.15), () => b.lathe('z', [0, 0, 0], [[-0.35, 0.25, DARK], [0.55, 0.27, 0x4b4641], [0.55, 0.21, BLACK], [0, 0.18], [0, 0]], DARK, 16));
      // The stub wing droops. Under it a rocket pod and a fuel-like pod, at its tip an upright plate with two missile tubes
      b.foil([p(0.78, 0.42, -0.85), p(0.78, 0.42, 1.0)], [p(3.2, -0.42, -0.45), p(3.2, -0.42, 0.6)], [0.16, 0.1], [CAMO, BELLY], { chord: 8, span: 3 });
      for (const [x, y] of [[1.55, 0.13], [2.45, -0.18]] as const) {
        b.rod(p(x, y, 0.05), p(x, y - 0.38, 0.05), 0.07, DARK, 6);
        b.lathe('z', p(x, y - 0.66, 0.05), [[-1.0, 0, BLACK], [-1.0, 0.26, GREEN], [0.7, 0.26, DARK], [1.15, 0.12], [1.15, 0]], GREEN, 18);
        for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, r = k < 8 ? 0.17 : 0; b.drum('z', p(x + Math.cos(a) * r, y - 0.66 + Math.sin(a) * r, -0.96), -0.01, 0.01, 0.045, BLACK, 8); }
      }
      b.foil([p(3.2, -0.3, -0.5), p(3.2, -0.3, 0.6)], [p(3.24, -1.05, -0.35), p(3.24, -1.05, 0.5)], [0.05, 0.04], DARK, { up: [1, 0, 0], chord: 6, span: 2 });
      for (const x of [3.07, 3.38]) b.lathe('z', p(x, -1.08, 0.05), [[-0.95, 0, METAL], [-0.95, 0.09, GREEN], [0.95, 0.09, DARK], [0.95, 0]], GREEN, 10);
      // Main wheels stand on bent legs behind the wings. They stay out: these ones land in fields.
      b.rod(p(0.7, -0.95, 1.3), p(1.35, -1.55, 1.45), 0.07, METAL, 8); b.rod(p(0.6, -1.25, 0.9), p(1.35, -1.55, 1.45), 0.045, METAL, 6);
      b.lathe('x', p(1.45, -1.57, 1.45), [[-0.12, 0, METAL], [-0.12, 0.17, BLACK], [-0.14, 0.31], [-0.08, 0.38], [0.08, 0.38], [0.14, 0.31], [0.12, 0.17, METAL], [0.12, 0]], BLACK, 18);
      // Tailplane
      b.foil([p(0.16, 0.6, 6.7), p(0.16, 0.6, 7.75)], [p(1.6, 0.56, 7.0), p(1.6, 0.56, 7.7)], [0.08, 0.05], [CAMO, BELLY], { chord: 8, span: 2 });
    }
    b.rod([0, -1.2, -5.0], [0, -1.7, -5.15], 0.06, METAL, 8); for (const x of [-0.13, 0.13]) b.lathe('x', [x, -1.72, -5.15], [[-0.05, 0, METAL], [-0.05, 0.23, BLACK], [0.05, 0.23], [0.05, 0]], BLACK, 16);
    // Swept fin with the gearbox of the tail rotor, tail bumper
    b.foil([[0, 0.6, 7.3], [0, 0.6, 8.9]], [[0, 2.75, 8.85], [0, 2.75, 9.65]], [0.14, 0.08], CAMO, { up: [1, 0, 0], chord: 8, span: 4 });
    b.drum('x', [0, HIND_ROTORS.at[1], HIND_ROTORS.at[2]], HIND_ROTORS.at[0], 0.12, 0.16, DARK, 14); b.rod([0, 0.35, 8.0], [0, -0.45, 8.7], 0.035, METAL, 6);
    // Gearbox and mast
    b.lathe('y', [0, 0, 0], [[1.7, 0.45, DARK], [1.95, 0.26, METAL], [2.05, 0.17], [HIND_ROTORS.high, 0.15]], METAL, 16);
    const body = b.mesh();
    this.group.add(body);
    const r = new Shape(), t = new Shape();
    r.lathe('y', [0, 0, 0], [[-0.18, 0.28], [0, 0.4], [0.14, 0.3], [0.3, 0.14], [0.32, 0]], METAL, 18);
    const blade = (s: Shape, at: (u: number, v: number, up?: number) => P, rows: [number, number, number, number, number][]) => { for (const [u0, u1, w0, w1, hue] of rows) for (const h of [0, 0.045]) s.quad(at(u0, -w0, h), at(u1, -w1, h), at(u1, w1), at(u0, w0), hue); };
    for (let k = 0; k < 5; k++) {
      const a = k * Math.PI * 2 / 5, c = Math.cos(a), n = Math.sin(a), droop = (u: number) => -0.005 * u * u, p = (u: number, v: number, up = 0): P => [c * u - n * v, up + droop(u), n * u + c * v];
      r.rod(p(0.25, 0), p(1.3, 0), 0.08, METAL, 8);
      blade(r, p, [[1.2, 2.0, 0.13, 0.29, BLADE], [2.0, 8.05, 0.29, 0.29, BLADE], [8.05, 8.4, 0.29, 0.29, TIP], [8.4, HIND_ROTORS.reach, 0.29, 0.24, BLADE]]);
    }
    for (let k = 0; k < 3; k++) {
      const a = k * Math.PI * 2 / 3, c = Math.cos(a), n = Math.sin(a);
      blade(t, (u, v, up = 0) => [up + v * 0.25, c * u - n * v, n * u + c * v], [[0.15, 0.45, 0.06, 0.14, METAL], [0.45, 1.65, 0.14, 0.14, BLADE], [1.65, HIND_ROTORS.tail, 0.14, 0.12, TIP]]);
    }
    t.drum('x', [0, 0, 0], -0.1, 0.1, 0.15, METAL, 12);
    this.rotor = r.mesh(); this.tail = t.mesh();
    for (const m of [this.rotor, this.tail]) (m.material as THREE.Material).side = THREE.DoubleSide;
    this.rotor.position.set(0, HIND_ROTORS.high, 0); this.tail.position.set(...HIND_ROTORS.at);
    this.damage = largeDamage('hind', [body, this.tail]);
    this.group.add(this.rotor, this.tail, this.damage.group);
  }
  update(time: number) { this.rotor.rotation.y = -time * 25; this.tail.rotation.x = time * 70; }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}
