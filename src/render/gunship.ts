import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { PARTS } from '../sim/border';
import { Armour, HEIGHTS } from './armour';
import type { JetDamage } from './jetDamage';
import { largeDamage } from './largeDamage';
import { type P, Shape, camouflage, placed } from './shape';

const GREEN = 0x555f4a, DARK = 0x3d4538, BELLY = 0x7d8a8c, GLASS = 0x263236, BLACK = 0x191b1a, METAL = 0x70766f, JOINT = 0x333a30, BLADE = 0x2c302e, TIP = 0xc9a13a;
const CAMO = camouflage([DARK, GREEN, GREEN, 0x6b6c52], 3.2);
/** Metres from the middle of the rotor head to the blade tips, and how high the two rotors turn above the aiming point. */
export const ROTORS = { reach: 7.25, low: 2.15, high: 3.35 };

/**
 * An attack helicopter with two rotors above each other and no tail rotor, two seats side by side, stub wings and a gun on its right side.
 * Modelled by hand for this game after how such helicopters look in general. No markings. Its nose is towards -z.
 */
export class Gunship {
  readonly group = new THREE.Group();
  private readonly rotors: THREE.Mesh[] = [];
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  constructor() {
    const b = new Shape();
    // Body: a blunt nose, a wide cabin, then a long tapering tail with a flat keel
    const hull = b.skin([[-7.1, 0.12, -0.35, -0.6, 2.2], [-6.7, 0.5, -0.02, -0.95, 2.6], [-5.8, 0.78, 0.3, -1.2, 2.8], [-4.6, 0.95, 0.95, -1.3, 3], [-3.6, 1.0, 1.28, -1.3, 3.2], [-2.2, 1.0, 1.3, -1.3, 3.4], [1.2, 0.95, 1.15, -1.2, 3.2], [3, 0.62, 0.95, -0.75, 2.8], [5.2, 0.36, 0.8, -0.2, 2.4], [7.3, 0.2, 0.7, 0.12, 2.2]], [CAMO, BELLY], { sides: 32, steps: 5 });
    for (const z of [-5.9, -3.1, -1.4, 0.4, 1.9, 3.4, 4.9]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 28 });
    // Flat armoured panes with a post in the middle, side doors with their own windows
    for (const [v0, v1] of [[0.13, 0.243], [0.257, 0.37]]) b.patch(hull, -5.55, -4.35, v0, v1, GLASS, { nu: 6, nv: 5, lift: 0.02 });
    for (const v of [0.035, 0.375]) { b.patch(hull, -5.05, -4.2, v, v + 0.09, GLASS, { nu: 4, nv: 4, lift: 0.02 }); b.patch(hull, -4.1, -3.35, v, v + 0.09, GLASS, { nu: 3, nv: 4, lift: 0.02 }); }
    for (const v of [-0.08, 0.46]) b.frame(hull, -5.0, -3.25, v, v + 0.12, 0.04, 0.008, JOINT, 4, 4);
    // Round sight under the chin, another in the nose, a short probe
    b.lathe('y', [0, 0, -5.9], [[-1.62, 0, GLASS], [-1.6, 0.16], [-1.45, 0.3, DARK], [-1.15, 0.3]], DARK, 18); b.lathe('z', [0, -0.42, 0], [[-7.32, 0, GLASS], [-7.28, 0.14], [-7.05, 0.2, DARK], [-6.7, 0.2]], DARK, 16); b.rod([0.35, -0.2, -6.7], [0.35, -0.2, -7.9], 0.03, METAL, 6);
    // Two engines on the shoulders with domed dust filters in front and exhausts turned outwards
    for (const s of [-1, 1]) {
      b.skin([[-2.9, 0.22, 1.35, 0.85], [-2.4, 0.42, 1.62, 0.72, 2.8], [0.6, 0.42, 1.62, 0.72, 2.8], [1.7, 0.25, 1.4, 0.85]], CAMO, { sides: 20, steps: 3, x: s * 0.98 });
      b.lathe('z', [s * 0.98, 1.17, 0], [[-3.35, 0, METAL], [-3.28, 0.2], [-3.05, 0.34, DARK], [-2.75, 0.36], [-2.6, 0.24, BLACK]], METAL, 18);
      b.through(placed(s * 1.2, 1.18, 1.1, 0, s * 0.55), () => b.lathe('z', [0, 0, 0], [[-0.4, 0.27, DARK], [0.75, 0.27, 0x4b4641], [0.75, 0.21, BLACK], [0.1, 0.18], [0.1, 0]], DARK, 16));
      // Stub wing with a rocket pod, tubes for guided missiles and a pod at the tip
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      b.foil([p(0.8, 0.12, -0.75), p(0.8, 0.12, 0.75)], [p(3.55, -0.02, -0.5), p(3.55, -0.02, 0.5)], [0.16, 0.1], [CAMO, BELLY], { chord: 8, span: 3 });
      b.rod(p(1.7, 0.05, 0), p(1.7, -0.35, 0), 0.07, DARK, 6); b.lathe('z', p(1.7, -0.62, 0), [[-1.15, 0, BLACK], [-1.15, 0.24, GREEN], [0.95, 0.24, DARK], [1.2, 0.1], [1.2, 0]], GREEN, 18);
      for (let k = 0; k < 7; k++) { const a = k * 1.047, r = k < 6 ? 0.15 : 0; b.drum('z', p(1.7 + Math.cos(a) * r, -0.62 + Math.sin(a) * r, -1.16), -0.01, 0.01, 0.05, BLACK, 8); }
      b.rod(p(2.7, 0, 0), p(2.7, -0.3, 0), 0.07, DARK, 6); for (const [x, y] of [[-0.24, -0.42], [0, -0.42], [0.24, -0.42], [-0.24, -0.66], [0, -0.66], [0.24, -0.66]]) b.lathe('z', p(2.7 + x, y, 0), [[-1.05, 0, BLACK], [-1.05, 0.085, DARK], [1.0, 0.085, METAL], [1.0, 0]], DARK, 10);
      b.lathe('z', p(3.65, -0.02, 0), [[-0.85, 0, DARK], [-0.7, 0.12], [0.6, 0.14, GREEN], [0.8, 0.09, BLACK], [0.8, 0]], GREEN, 12);
      // Tailplane with upright end plates, main wheels on short legs
      b.foil([p(0.15, 0.42, 5.2), p(0.15, 0.42, 6.3)], [p(1.95, 0.42, 5.45), p(1.95, 0.42, 6.25)], [0.08, 0.05], [CAMO, BELLY], { chord: 8, span: 2 }); b.foil([p(1.95, -0.3, 5.75), p(1.95, -0.3, 6.6)], [p(1.95, 1.25, 5.35), p(1.95, 1.25, 6.05)], [0.04, 0.03], CAMO, { up: [1, 0, 0], chord: 6, span: 2 });
      b.rod(p(0.75, -1.0, 0.75), p(1.15, -1.75, 0.85), 0.07, METAL, 8); b.lathe('x', p(1.25, -1.78, 0.85), [[-0.13, 0, METAL], [-0.13, 0.16, BLACK], [-0.14, 0.3], [-0.08, 0.38], [0.08, 0.38], [0.14, 0.3], [0.13, 0.16, METAL], [0.13, 0]], BLACK, 18);
    }
    b.rod([0, -0.95, -4.7], [0, -1.8, -4.85], 0.06, METAL, 8); for (const x of [-0.13, 0.13]) b.lathe('x', [x, -1.88, -4.85], [[-0.05, 0, METAL], [-0.05, 0.24, BLACK], [0.05, 0.24], [0.05, 0]], BLACK, 16);
    // Broad fin, and the gun along the right side
    b.foil([[0, 0.5, 5.9], [0, 0.5, 7.45]], [[0, 2.35, 6.9], [0, 2.35, 7.75]], [0.12, 0.06], CAMO, { up: [1, 0, 0], chord: 8, span: 4 }); b.foil([[0, 0.3, 6.1], [0, 0.3, 7.2]], [[0, -0.55, 6.5], [0, -0.55, 7.1]], [0.08, 0.05], CAMO, { up: [1, 0, 0], chord: 6, span: 2 });
    b.box(1.12, -1.3, 0.2, -0.95, -0.45, 0.75, DARK); b.lathe('z', [1.12, -0.7, 0], [[-4.6, 0.03, BLACK], [-4.6, 0.075], [-4.3, 0.075], [-4.3, 0.045], [-2.6, 0.055, METAL], [-2.6, 0.1, DARK], [-2, 0.12]], BLACK, 12);
    // Gearbox fairing and the mast between the rotors
    b.skin([[-1.9, 0.2, 1.4, 1.1], [-1.2, 0.5, 1.75, 1.05, 2.8], [0.9, 0.5, 1.75, 1.05, 2.8], [2.6, 0.2, 1.3, 0.95]], CAMO, { sides: 20 });
    b.lathe('y', [0, 0, 0], [[1.7, 0.42, DARK], [1.95, 0.24, METAL], [2.1, 0.17], [ROTORS.high, 0.15], [ROTORS.high + 0.3, 0.1], [ROTORS.high + 0.32, 0]], METAL, 14);
    const body = b.mesh();
    this.damage = largeDamage('gunship', [body]);
    this.group.add(body, this.damage.group);
    for (const [i, y] of [ROTORS.low, ROTORS.high].entries()) {
      const r = new Shape();
      r.lathe('y', [0, 0, 0], [[-0.16, 0.24], [0, 0.32], [0.14, 0.24], [0.16, 0]], METAL, 14);
      for (let k = 0; k < 3; k++) {
        const a = k * Math.PI * 2 / 3, c = Math.cos(a), n = Math.sin(a), droop = (u: number) => -0.006 * u * u, p = (u: number, v: number, up = 0): P => [c * u - n * v, up + droop(u), n * u + c * v];
        r.rod(p(0.2, 0), p(1.1, 0), 0.075, METAL, 8);
        for (const [u0, u1, w0, w1, o0, o1, hue] of [[1, 1.7, 0.12, 0.26, 0, 0, BLADE], [1.7, 6.4, 0.26, 0.26, 0, 0, BLADE], [6.4, 6.8, 0.26, 0.24, 0, 0.05, TIP], [6.8, ROTORS.reach, 0.24, 0.1, 0.05, 0.32, BLADE]]) for (const h of [0, 0.045]) r.quad(p(u0, -w0 + o0, h), p(u1, -w1 + o1, h), p(u1, w1 + o1), p(u0, w0 + o0), hue);
      }
      const m = r.mesh(); (m.material as THREE.Material).side = THREE.DoubleSide; m.position.set(0, y, 0); this.rotors[i] = m; this.group.add(m);
    }
  }
  /** The two rotors turn against each other. */
  update(time: number) { this.rotors[0].rotation.y = time * 29; this.rotors[1].rotation.y = -time * 29; }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}

const SOIL = [0x6a5d42, 0x77704a, 0x5f5339], TURF = [0x6b7a42, 0x76824a, 0x637240], NET = 0x59633f;
/** A tank or carrier in a pit: earth thrown up on three sides, only the upper part to be seen, a net on poles over the back. */
export class Dug {
  readonly group = new THREE.Group();
  private readonly inside: Armour;
  private readonly net: THREE.Mesh;
  constructor(what: 'tank' | 'apc') {
    this.inside = new Armour(what);
    // The model stands on its own aiming point; here that lies lower, as the ground does under it.
    const deep = 0.75, ground = -PARTS[what === 'tank' ? 'dugtank' : 'dugapc'].tall, b = new Shape(), n = new Shape();
    this.inside.group.position.y = ground - deep + HEIGHTS[what];
    // The bank is open at the back, towards +z, where the vehicle drove in.
    const line = Array.from({ length: 25 }, (_, i) => { const a = -Math.PI * 0.5 - (i / 24 - 0.5) * Math.PI * 1.45, wave = 1 + 0.06 * Math.sin(i * 2.3); return [Math.cos(a) * 3.1 * wave, Math.sin(a) * 4.7 * wave] as const; });
    const rows: [out: number, up: number][] = [[0.92, -0.4], [1, 0.75], [1.22, 0.9], [1.75, -0.6]];
    for (let i = 1; i < line.length; i++) for (let k = 1; k < rows.length; k++) {
      const at = (j: number, [out, up]: [number, number]): P => { const end = Math.min(1, Math.min(j, 24 - j) / 3); return [line[j][0] * out, ground + (up > 0 ? up * end + 0.05 * Math.sin(j * 1.7 + out * 9) : up), line[j][1] * out]; };
      b.quad(at(i - 1, rows[k - 1]), at(i - 1, rows[k]), at(i, rows[k]), at(i, rows[k - 1]), k === 3 ? TURF[(i * 5) % 3] : SOIL[(i + k) % 3]);
    }
    for (const s of [-1, 1]) b.quad([s * 1.45 - 0.35, ground + 0.06, 3], [s * 1.45 - 0.35, ground + 0.06, 9.5], [s * 1.45 + 0.35, ground + 0.06, 9.5], [s * 1.45 + 0.35, ground + 0.06, 3], SOIL[2]);
    const top = (x: number, z: number): P => [x, ground + 2.55 - 0.1 * x * x + 0.16 * Math.sin(z * 2.1 + x), z];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) if ((i * 3 + j * 5) % 7) n.quad(top(-2.7 + i * 0.9, 1.2 + j * 0.75), top(-2.7 + i * 0.9, 1.95 + j * 0.75), top(-1.8 + i * 0.9, 1.95 + j * 0.75), top(-1.8 + i * 0.9, 1.2 + j * 0.75), (i + j) % 3 ? NET : 0x707048);
    for (const x of [-2.6, 2.6]) for (const z of [1.3, 4.8]) b.rod([x, ground - 0.2, z], [x, ground + 1.95, z], 0.04, 0x6f5a3e, 5);
    this.net = n.mesh(); (this.net.material as THREE.Material).side = THREE.DoubleSide;
    const bank = b.mesh(); (bank.material as THREE.Material).side = THREE.DoubleSide;
    this.group.add(bank, this.net, this.inside.group);
  }
  update(time: number, dead = false) { this.inside.update(time, dead, true); this.net.visible = !dead; }
}
