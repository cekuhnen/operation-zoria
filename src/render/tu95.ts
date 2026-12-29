import * as THREE from 'three';
import type { Airframe, Part } from '../sim/airframe';
import { type P, type Paint, Shape } from './shape';
import { Tu95Damage } from './tu95Damage';

const METAL = 0xa7afb5, SHADE = 0x8a9299, DARK = 0x23272c, PROP = 0x33373c, RED = 0xb5332c, JOINT = 0x7f888f, BARE = 0xb9c0c5, GLASS = 0x2b3a44;

/**
 * Tu-95MS, modelled by hand from published dimensions: 46.2 m long without its
 * refuelling probe, 50.1 m span, wings swept 35 degrees, four turboprops with
 * contra-rotating propellers. Engine spacing and tail size are estimated by eye.
 */
export class Tu95 {
  readonly group = new THREE.Group();
  private props: { mesh: THREE.Mesh; turn: number; part: Part; still: boolean }[] = [];
  private turret = new THREE.Group();
  private wire: THREE.Mesh;
  private damage: Tu95Damage;

  constructor() {
    const b = new Shape();
    // Bare metal: every sheet has a slightly different sheen
    const sheets: Paint = ([x, y, z]) => { const v = Math.sin(Math.floor(z / 1.7) * 12.9 + Math.floor(Math.atan2(y, x) * 2.2) * 78.2 + Math.floor(x / 2.5) * 3.7) * 43758.5; return [METAL, 0xa1a9af, 0xacb4ba][Math.floor((v - Math.floor(v)) * 3)]; };
    const hull = b.skin([[-22, 0.05, 0.05, -0.05, 2], [-21.6, 0.7, 0.7, -0.7, 2], [-20, 1.2, 1.2, -1.2, 2], [-17.5, 1.45, 1.45, -1.45, 2], [-10, 1.45, 1.45, -1.45, 2], [-4, 1.45, 1.45, -1.45, 2], [4, 1.45, 1.45, -1.45, 2], [12, 1.45, 1.45, -1.45, 2], [18, 1.1, 1.15, -1.05, 2], [23, 0.6, 0.75, -0.45, 2], [24.2, 0.1, 0.4, 0.1, 2]], sheets, { sides: 32, steps: 6 });
    for (let z = -20; z < 22; z += 2.1) b.patch(hull, z, z + 0.05, 0, 1, JOINT, { nv: 32 });
    for (const v of [0.08, 0.42, 0.62, 0.88]) b.patch(hull, -19, 21, v, v + 0.003, JOINT, { nu: 30 });
    // Radar bulge under the nose, with a paler cover
    const chin = b.skin([[-21.5, 0.2, -0.5, -0.9, 2], [-20.6, 0.85, -0.4, -1.6, 2], [-19, 1.02, -0.4, -1.9, 2], [-17.2, 0.9, -0.5, -1.8, 2], [-15.4, 0.2, -1, -1.5, 2]], SHADE, { sides: 24 });
    b.patch(chin, -18.6, -18.54, 0.5, 1, JOINT, { nv: 16 });
    // Glazed nose, stepped flight deck with its windows
    for (let k = 0; k < 9; k++) b.patch(hull, -21.45, -20.75, 0.03 + k * 0.05, 0.07 + k * 0.05, GLASS, { nu: 2, nv: 2, lift: 0.02 });
    const deck = b.skin([[-19.6, 0.35, 1.2, 0.6, 2.4], [-18.7, 0.85, 1.72, 0.6, 2.6], [-17.3, 0.92, 1.8, 0.6, 2.6], [-15.4, 0.4, 1.48, 0.8, 2.4]], METAL, { sides: 24 });
    for (let k = 0; k < 7; k++) b.patch(deck, -19.2, -18.68, 0.08 + k * 0.05, 0.12 + k * 0.05, GLASS, { nu: 2, nv: 2, lift: 0.02 });
    for (const v of [0.06, 0.41]) for (const z of [-18.5, -17.95]) b.patch(deck, z, z + 0.42, v, v + 0.05, GLASS, { nv: 2, lift: 0.02 });
    for (const v of [0.02, 0.47]) for (const z of [-16.6, -15.7, 14.5, 15.4]) b.patch(hull, z, z + 0.35, v, v + 0.03, GLASS, { nv: 2, lift: 0.02 });
    // Bomb bay doors, antennas, aerial wire and the domes along the back and belly
    b.frame(hull, -4.5, 4, 0.68, 0.82, 0.08, 0.008, 0x5d656b, 10, 6); b.patch(hull, -4.5, 4, 0.748, 0.752, 0x5d656b, { nu: 10 });
    for (const [z, y, h] of [[-13.5, 1.42, 0.6], [-9.5, 1.42, 0.45], [9.5, 1.42, 0.5], [-11.5, -1.42, -0.55], [7.8, -1.42, -0.5]]) b.foil([[0, y, z], [0, y, z + 0.8]], [[0, y + h, z + 0.45], [0, y + h, z + 0.85]], [0.04, 0.02], DARK, { up: [1, 0, 0], chord: 4, span: 1 });
    const wire = new Shape(); wire.rod([0, 2.0, -13], [0, 7.2, 20.6], 0.018, DARK, 3); this.wire = wire.mesh();
    b.lathe('y', [0, 1.4, -7], [[0, 0.5], [0.18, 0.42], [0.28, 0.2], [0.3, 0]], GLASS, 18); b.skin([[9.5, 0.15, -1.3, -1.5, 2], [11, 0.65, -1, -2.05, 2], [13.5, 0.6, -0.9, -2, 2], [15, 0.1, -1, -1.35, 2]], SHADE, { sides: 18 });
    // Tail position: windows, turret and two guns
    b.skin([[21.9, 0.45, 1.05, 0.3, 3], [23, 0.52, 1.12, 0.2, 3], [23.9, 0.42, 0.95, 0.25, 3]], METAL, { sides: 16, steps: 2 });
    const gun = new Shape();
    for (const s of [-1, 1]) { b.box(s * 0.5, 23.2, 0.03, 0.55, 0.9, 0.28, GLASS); gun.rod([s * 0.12, -0.03, 0.2], [s * 0.12, -0.06, 0.78], 0.035, DARK, 8); }
    b.box(0, 23.88, 0.26, 0.55, 0.88, 0.03, GLASS); gun.lathe('z', [0, 0, 0], [[0, 0.4], [0.4, 0.32], [0.55, 0]], SHADE, 16);
    this.turret.position.set(0, 0.08, 23.4); this.turret.add(gun.mesh());

    const lead = (x: number) => -6.6 + (x - 1.3) * 0.74, drop = (x: number) => 0.35 - x * 0.045;
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const wing: [number, number][] = [[1.0, 8.95], [12.6, 5.8], [25.05, 3]];
      for (let i = 1; i < wing.length; i++) {
        const [x0, c0] = wing[i - 1], [x1, c1] = wing[i];
        const f = b.foil([p(x0, drop(x0), lead(x0)), p(x0, drop(x0), lead(x0) + c0)], [p(x1, drop(x1), lead(x1)), p(x1, drop(x1), lead(x1) + c1)], [c0 * 0.06, c1 * 0.055], [sheets, SHADE], { chord: 12, span: 10 });
        for (const g of [f.top, f.bottom]) {
          for (const v of [0.17, 0.34, 0.5, 0.67, 0.84]) b.patch(g, 0.02, 1, v, v + 0.004, JOINT, { nu: 10 });
          for (const u of [0.14, 0.45]) b.patch(g, u, u + 0.008, 0, 1, JOINT, { nv: 10 });
          // Gaps of the flaps and ailerons
          b.patch(g, 0.72, 0.732, 0.06, 0.97, 0x4f575d, { nv: 10 }); for (const v of [0.06, 0.5, 0.97]) b.patch(g, 0.72, 1, v, v + 0.006, 0x4f575d, { nu: 3 });
        }
        // Low fences that keep the air flowing straight
        for (const v of i === 1 ? [0.72] : [0.2, 0.55]) { const q = (u: number, l: number) => f.top(u, v, l); for (let k = 0; k < 6; k++) b.quad(q(0.04 + k * 0.12, 0), q(0.16 + k * 0.12, 0), q(0.16 + k * 0.12, 0.22), q(0.04 + k * 0.12, 0.22), SHADE); }
      }
      b.drum('x', p(25.0, drop(25), lead(25) + 0.9), -0.06, 0.06, 0.09, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      for (const [x, tail] of [[6.4, 9.6], [13, 5]] as const) {
        const z = lead(x), y = drop(x) - 0.15, X = s * x;
        const pod = b.skin([[z - 4.05, 0.42, y + 0.42, y - 0.42, 2], [z - 3.4, 0.7, y + 0.7, y - 0.78, 2], [z - 1.5, 0.84, y + 0.82, y - 1.05, 2.2], [z + 1.5, 0.84, y + 0.8, y - 1.05, 2.2], [z + tail * 0.6, 0.66, y + 0.55, y - 0.85, 2.2], [z + tail, 0.1, y + 0.05, y - 0.2, 2]], [sheets, SHADE], { sides: 22, x: X });
        for (const d of [-3.4, -2.2, -0.9, 0.9]) b.patch(pod, z + d, z + d + 0.045, 0, 1, JOINT, { nv: 22 });
        // Oil cooler scoop, exhausts with soot behind them
        b.skin([[z - 3.75, 0.36, y - 0.62, y - 1.02, 4], [z - 2.6, 0.42, y - 0.6, y - 1.18, 3], [z - 0.8, 0.1, y - 0.7, y - 1.05, 2]], SHADE, { sides: 16, x: X }); b.box(X, z - 3.76, 0.3, y - 0.97, y - 0.67, 0.01, DARK);
        for (const e of [-1, 1]) { b.through(q => [q[0], q[1], q[2]], () => b.lathe('z', [X + e * 0.8, y + 0.12, z - 0.6], [[-0.5, 0.05], [-0.1, 0.2], [0.35, 0.21, DARK], [0.3, 0.16], [0, 0]], 0x5a5550, 12)); b.patch(pod, z + 0.1, z + 2.2, e > 0 ? 0 : 0.44, e > 0 ? 0.06 : 0.5, 0x6d6f70, { nu: 5, nv: 2, lift: 0.015 }); }
        // Bright collar behind each of the two propellers
        b.lathe('z', [X, y, z], [[-4.75, 0.36], [-4.35, 0.41]], BARE, 20);
        for (const [dz, turn] of [[-4.95, 1], [-4.2, -1]]) this.addPropeller(X, y, z + dz, turn, s < 0 ? x < 10 ? 'engine2' : 'engine' : x < 10 ? 'engine3' : 'engine4');
      }
      const tail = b.foil([p(0.5, 0.45, 17.1), p(0.5, 0.45, 21.7)], [p(7.35, 0.6, 21.6), p(7.35, 0.6, 23.5)], [0.24, 0.1], [sheets, SHADE], { chord: 10, span: 6 });
      for (const f of [tail.top, tail.bottom]) { b.patch(f, 0.68, 0.69, 0.05, 0.97, 0x4f575d, { nv: 6 }); for (const v of [0.35, 0.68]) b.patch(f, 0.03, 1, v, v + 0.006, JOINT, { nu: 8 }); }
      // Plain red star on the fin; no unit markings or numbers
      const star = (n: number): P => { const r = n % 2 ? 0.36 : 0.9, a = n * Math.PI / 5; return p(0.27, 4.6 + Math.cos(a) * r, 19.6 + Math.sin(a) * r); };
      for (let n = 0; n < 10; n++) b.tri(p(0.27, 4.6, 19.6), star(n), star(n + 1), RED);
    }
    const fin = b.foil([[0, 1.0, 13.1], [0, 0.85, 21.8]], [[0, 7.5, 20.6], [0, 7.5, 23.2]], [0.34, 0.12], sheets, { up: [1, 0, 0], chord: 12, span: 8 });
    for (const f of [fin.top, fin.bottom]) { b.patch(f, 0.7, 0.71, 0.08, 0.96, 0x4f575d, { nv: 8 }); for (const v of [0.3, 0.55, 0.8]) b.patch(f, 0.02, 1, v, v + 0.007, JOINT, { nu: 8 }); }
    b.skin([[20.4, 0.02, 7.55, 7.45], [21, 0.16, 7.66, 7.36], [23, 0.14, 7.64, 7.38], [23.3, 0.03, 7.54, 7.46]], SHADE, { sides: 12, steps: 3 });
    const body = b.mesh();
    this.damage = new Tu95Damage(body);
    this.group.add(body, this.damage.group, this.turret, this.wire);

    const probe = new Shape();
    probe.lathe('z', [0, 1.1, 0], [[-25, 0], [-24.9, 0.06, SHADE], [-24.6, 0.05], [-21.5, 0.09], [-18.6, 0.16], [-17.5, 0.05]], DARK, 12);
    this.group.add(probe.mesh());
  }

  private addPropeller(x: number, y: number, z: number, turn: number, part: Part) {
    const s = new Shape();
    // Four blades, twisted and rounded, with yellow tips, around a pointed or a flat hub
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), rows: [number, number, number][] = [[0.28, 0.1, 1.1], [0.7, 0.19, 0.9], [1.5, 0.24, 0.6], [2.3, 0.22, 0.42], [2.62, 0.2, 0.36], [2.8, 0.09, 0.34]];
      const at = ([r, w, pitch]: [number, number, number], e: number): P => { const q = e * w * Math.cos(pitch); return [c * r - n * q, n * r + c * q, e * w * Math.sin(pitch) * turn]; };
      for (let i = 1; i < rows.length; i++) s.quad(at(rows[i - 1], -1), at(rows[i], -1), at(rows[i], 1), at(rows[i - 1], 1), i > 3 ? 0xc9a33a : PROP);
    }
    if (turn > 0) s.lathe('z', [0, 0, 0], [[-0.95, 0], [-0.85, 0.12], [-0.45, 0.28], [0.18, 0.36]], BARE, 18); else s.drum('z', [0, 0, 0], -0.16, 0.16, 0.38, BARE, 18);
    const mesh = s.mesh();
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.props.push({ mesh, turn, part, still: false });
  }

  /** What has just come off it. */
  get shed() { return this.damage.shed; }

  update(time: number) { for (const p of this.props) p.mesh.rotation.z = p.still ? 0.4 * p.turn : time * 23 * p.turn; }

  /** Show what has been hit. Without anything it is whole again. */
  hurt(f?: Airframe) {
    if (!this.damage.show(f)) return;
    for (const p of this.props) p.still = f?.state(p.part) === 2;
    // Without power the guns hang down and to one side.
    const dead = f?.state('guns') === 2;
    this.turret.rotation.set(dead ? 0.62 : 0, dead ? 0.4 : 0, dead ? 0.3 : 0);
    // They go with the tail when that breaks off.
    this.turret.visible = f?.lost !== 'fuselage';
    this.wire.visible = f?.state('tail') !== 2 && this.turret.visible;
  }

  /** Airframe size without propellers or probe, for checking against the real aircraft. */
  size() { return new THREE.Box3().setFromObject(this.group.children.find(c => !this.props.some(p => p.mesh === c))!).getSize(new THREE.Vector3()); }
}
