import type { Building } from '../sim/structures';
import { GUN, type Hole } from '../sim/weapons';
import * as THREE from 'three';
import type { FlareShow } from '../sim/flareSmoke';
import { Flares } from './flares';
import { type Smoke, Streaks } from './streaks';
import type { Shown, Wisp } from '../sim/vapour';
import { BANDS, Wisps, veil } from './wisps';
import { Cones } from './cone';
import { PLUME } from '../sim/armed';
import { hash2 } from '../sim/terrain';
import type { Scar } from '../sim/scars';
import { type Bang, Fire, type Put, type Surface, explosion, gunshot, shellburst, splash, impact, launchCloud, strike } from './fire';
import { type P, Shape, placed } from './shape';
import type { Breakup, Chunk, Fragile } from '../sim/breakup';
import { type Cut, Remains, cutUp } from './dronePieces';

const SKIN = 0x5d6266, EDGE = 0x3f4448, PLAIN = SKIN, FIN = EDGE, FOAM = 0xd9d2bd, TAPE = 0x8a5a3a, BLACK = 0x2b2f33, DARK = 0x1d2023, WHITE = 0xd5d8d6, BAND = 0xc9a33a;

/**
 * Delta-wing attack drone, modelled by hand from published size: 3.5 m long, 2.5 m
 * span, upright fins on the wingtips and a pusher propeller at the back. The jet version carries an
 * engine with an intake on its back instead. The decoy is smaller, of bare pale foam with taped joints.
 */
export class DroneModel {
  readonly group = new THREE.Group();
  private prop: THREE.Mesh | null = null;
  private body: THREE.Mesh;
  private remains: Remains;
  constructor(readonly what: 'drone' | 'decoy' | 'jet' = 'drone') {
    const b = new Shape(), fake = what === 'decoy', SKIN = fake ? FOAM : what === 'jet' ? BLACK : PLAIN, EDGE = fake ? TAPE : FIN;
    const JOINT = fake ? 0xb9b19a : what === 'jet' ? 0x43484c : 0x474c50, paint: [number, number] = [SKIN, fake ? 0xc9c1ab : EDGE];
    const hull = b.skin([[-1.75, 0.015, 0.015, -0.015, 2], [-1.66, 0.08, 0.075, -0.075, 2], [-1.4, 0.17, 0.17, -0.16, 2], [-0.4, 0.24, 0.24, -0.2, 2.2], [1.1, 0.23, 0.24, -0.2, 2.2], [1.6, 0.15, 0.18, -0.14, 2]], paint, { sides: 20, steps: 5 });
    for (const z of [-1.38, -0.75, 0.1, 0.95]) b.patch(hull, z, z + 0.014, 0, 1, JOINT, { nv: 20, lift: 0.005 });
    // Warhead hatch, filler caps, and the satellite antenna on its back
    b.frame(hull, -1.2, -0.85, 0.17, 0.33, 0.012, 0.01, JOINT, 3, 4); b.frame(hull, 0.3, 0.75, 0.18, 0.32, 0.012, 0.01, JOINT, 3, 4);
    if (what !== 'jet') b.lathe('y', [0, 0.235, -0.15], [[0, 0.075], [0.025, 0.07], [0.032, 0]], fake ? TAPE : DARK, 14);
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const wing = b.foil([p(0.08, 0, -1.22), p(0.08, 0, 1.18)], [p(1.2, 0, 0.83), p(1.2, 0, 1.24)], [0.1, 0.03], paint, { part: [0, 0.89], part2: [0, 0.68], chord: 10, span: 6 });
      // Control flaps along the back edge, each with its little drive
      for (const [x0, x1] of [[0.2, 0.68], [0.71, 1.18]] as const) { const t = (x: number) => 0.1 - 0.07 * (x - 0.08) / 1.12; b.foil([p(x0, 0, 1.2), p(x0, 0, 1.45)], [p(x1, 0, 1.24), p(x1, 0, 1.45)], [t(x0), t(x1)], paint, { part: [0.9, 1], part2: [0.75, 1], chord: 3, span: 2 }); b.box(s * (x0 + 0.2), 1.12, 0.018, -0.07, -0.02, 0.06, DARK); }
      for (const f of [wing.top, wing.bottom]) { if (!fake) for (const v of [0.3, 0.62]) b.patch(f, 0.02, 1, v, v + 0.012, JOINT, { nu: 8, lift: 0.005 }); b.patch(f, 0.55, 0.565, 0.1, 1, JOINT, { nv: 5, lift: 0.005 }); }
      const fin = b.foil([p(1.23, -0.28, 0.95), p(1.23, -0.28, 1.6)], [p(1.23, 0.32, 1.1), p(1.23, 0.32, 1.6)], [0.02, 0.016], EDGE, { up: [s, 0, 0], chord: 6, span: 3 });
      if (!fake) for (const f of [fin.top, fin.bottom]) b.patch(f, 0.7, 0.72, 0.05, 0.95, JOINT, { lift: 0.004 });
    }
    if (what === 'jet') {
      // Small jet on its back: an open lip with a compressor behind, a waist band and a dark tail pipe
      const E: P = [0, 0.42, 0];
      b.lathe('z', E, [[-0.1, 0.12, WHITE], [-0.12, 0.14], [-0.06, 0.165], [0.1, 0.175, PLAIN], [0.5, 0.18, DARK], [0.54, 0.183], [0.58, 0.18, PLAIN], [1.2, 0.17, DARK], [1.6, 0.1], [1.58, 0.085], [1.35, 0.1], [1.35, 0]], WHITE, 22);
      b.lathe('z', E, [[-0.1, 0.12], [0.08, 0.115], [0.08, 0]], DARK, 18); b.lathe('z', E, [[-0.04, 0], [0.02, 0.035], [0.08, 0.05]], WHITE, 12);
      for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6, c = Math.cos(a), n = Math.sin(a); b.quad([c * 0.04, 0.42 + n * 0.04, 0.05], [c * 0.115, 0.42 + n * 0.115, 0.05], [Math.cos(a + 0.25) * 0.115, 0.42 + Math.sin(a + 0.25) * 0.115, 0.07], [Math.cos(a + 0.4) * 0.04, 0.42 + Math.sin(a + 0.4) * 0.04, 0.07], 0x8b9195); }
      b.foil([[0, 0.18, 0.1], [0, 0.18, 1.15]], [[0, 0.28, 0.2], [0, 0.28, 1.1]], [0.05, 0.04], FIN, { up: [1, 0, 0], span: 1 });
    } else {
      // Petrol engine with four cylinders, cooling ribs, exhaust stubs and the propeller shaft
      b.lathe('z', [0, 0.02, 0], [[1.5, 0.1], [1.56, 0.12], [1.64, 0.1], [1.66, 0.05], [1.72, 0.04], [1.75, 0]], DARK, 16);
      for (const s of [-1, 1]) for (const y of [-0.03, 0.09]) { b.lathe('x', [0, y, 1.56], (Array.from({ length: 9 }, (_, k) => [s * (0.1 + k * 0.016), k % 2 ? 0.034 : 0.044]) as [number, number][]).concat([[s * 0.24, 0]]), 0x74797c, 10); b.rod([s * 0.18, y - 0.03, 1.56], [s * 0.2, y - 0.1, 1.66], 0.014, 0x6b4a3a, 6); }
    }
    // Dark tape along the wing joints of the decoy, easy to see from above and below.
    if (fake) for (const s of [-1, 1]) for (const y of [-1, 1]) for (let k = 0; k < 8; k++) { const t = (n: number, x: number): P => { const z = -0.24 + n * 0.2125 + (x - 0.62) * 1.83 * (1 - n / 8); return [s * x, y * (0.02 + 0.055 * Math.sin(Math.PI * Math.min(1, (n + 0.6) / 8)) ** 0.7), z]; }; b.quad(t(k, 0.62), t(k, 0.74), t(k + 1, 0.74), t(k + 1, 0.62), TAPE); }
    this.body = b.mesh();
    this.group.add(this.body);
    this.remains = new Remains(this.group, this.body, () => piecesOf(what));
    if (fake) this.group.scale.setScalar(0.85);
    if (what === 'jet') return;
    const s = new Shape();
    for (const e of [-1, 1]) {
      const at = ([r, w, t]: number[], q: number): P => [e * r, e * q * w * Math.cos(t), q * w * Math.sin(t)], rows = [[0.03, 0.025, 0.9], [0.14, 0.045, 0.7], [0.28, 0.042, 0.45], [0.38, 0.03, 0.32], [0.4, 0.012, 0.3]];
      for (let i = 1; i < rows.length; i++) s.quad(at(rows[i - 1], -1), at(rows[i], -1), at(rows[i], 1), at(rows[i - 1], 1), fake ? 0xa98a5a : DARK);
    }
    s.drum('z', [0, 0, 0], -0.03, 0.03, 0.045, 0x74797c, 12);
    this.prop = s.mesh();
    this.prop.position.set(0, 0.02, 1.7);
    this.group.add(this.prop);
  }
  /** Show it without what has been torn off. */
  tear(torn?: readonly Chunk[]) {
    this.remains.tear(torn);
    if (this.prop) this.prop.visible = !torn?.includes('prop') && !torn?.includes('engine');
  }
  /** `still`: its engine has stopped, and the propeller with it. */
  update(time: number, _dead?: boolean, still?: boolean) { if (this.prop && !still) this.prop.rotation.z = time * 60; }
  /** Its pieces, cut from this one. */
  cut() { return cutUp(this.body.geometry, this.what, this.prop); }
  size() { this.group.updateMatrixWorld(true); return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}

/** A generic long-range cruise missile, 7.5 m long: a slim body, small folding wings, a tail and an engine pod below. */
export class CruiseModel {
  readonly group = new THREE.Group();
  constructor() {
    const b = new Shape();
    const hull = b.skin([[-3.75, 0.04, 0.015, -0.055, 2], [-3.55, 0.17, 0.12, -0.15, 2], [-3.1, 0.31, 0.24, -0.26, 2.2], [-2.2, 0.38, 0.32, -0.32, 2.4], [2.4, 0.38, 0.32, -0.32, 2.4], [3.5, 0.2, 0.26, -0.1, 2]], [SKIN, EDGE], { sides: 24, steps: 5 });
    for (const z of [-3.1, -2.2, -0.9, 0.7, 2.0, 2.9]) b.patch(hull, z, z + 0.022, 0, 1, 0x474c50, { nv: 24, lift: 0.007 });
    for (const v of [0.02, 0.475]) b.patch(hull, -2.9, 3, v, v + 0.005, 0x474c50, { nu: 12, lift: 0.007 });
    b.frame(hull, -1.9, -1.2, 0.18, 0.32, 0.02, 0.008, 0x474c50, 3, 4); b.frame(hull, 1, 1.7, 0.18, 0.32, 0.02, 0.008, 0x474c50, 3, 4);
    // Camera window under the nose, lifting lugs on the back, slots for the folded wings
    b.patch(hull, -2.75, -2.5, 0.72, 0.78, DARK, { nv: 3 }); for (const z of [-0.6, 0.4]) b.box(0, z, 0.04, 0.3, 0.37, 0.07, DARK);
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      const wing = b.foil([p(0.3, 0.02, -0.35), p(0.3, 0.02, 0.42)], [p(1.6, 0.02, 0.2), p(1.6, 0.02, 0.6)], [0.045, 0.02], EDGE, { chord: 8 });
      b.patch(wing.top, 0.7, 0.72, 0.1, 0.95, SKIN, { nv: 3, lift: 0.005 }); b.box(s * 0.4, 0.05, 0.08, -0.04, 0.08, 0.42, SKIN);
      b.foil([p(0.2, 0.05, 2.65), p(0.2, 0.05, 3.5)], [p(0.95, 0.05, 3.1), p(0.95, 0.05, 3.6)], [0.04, 0.018], EDGE, { chord: 7, span: 2 });
    }
    b.foil([[0, 0.2, 2.55], [0, 0.2, 3.5]], [[0, 0.95, 3.1], [0, 0.95, 3.6]], [0.04, 0.018], EDGE, { up: [1, 0, 0], chord: 7, span: 2 });
    b.lathe('z', [0, -0.55, 0], [[1.5, 0.13, WHITE], [1.48, 0.15], [1.54, 0.18], [1.7, 0.2, 0x474c50], [1.74, 0.205, SKIN], [2.5, 0.19, DARK], [2.9, 0.12], [2.88, 0.1], [2.7, 0.11], [2.7, 0]], WHITE, 20);
    b.lathe('z', [0, -0.55, 0], [[1.5, 0.13], [1.68, 0.12], [1.68, 0]], DARK, 18);
    b.foil([[0, -0.3, 1.6], [0, -0.3, 2.7]], [[0, -0.42, 1.7], [0, -0.42, 2.6]], [0.05, 0.05], EDGE, { up: [1, 0, 0], span: 1 });
    this.body = b.mesh();
    this.group.add(this.body);
    this.remains = new Remains(this.group, this.body, () => piecesOf('cruise'));
  }
  private body: THREE.Mesh;
  private remains: Remains;
  /** Show it without what has been torn off. */
  tear(torn?: readonly Chunk[]) { this.remains.tear(torn); }
  /** Its pieces, cut from this one. */
  cut() { return cutUp(this.body.geometry, 'cruise', null); }
  size() { return new THREE.Box3().setFromObject(this.group).getSize(new THREE.Vector3()); }
}

const CUTS = new Map<Fragile, Map<Chunk, Cut>>();
/** What a drone or cruise missile comes apart into. Cut once, then shared. */
export function piecesOf(kind: Fragile): Map<Chunk, Cut> {
  let c = CUTS.get(kind);
  if (!c) CUTS.set(kind, c = (kind === 'cruise' ? new CruiseModel() : new DroneModel(kind)).cut());
  return c;
}

/** Short-range heat seeker: 2.94 m long, 127 mm across. Drawn slightly thick so it reads at 480x270. */
export function missileMesh() {
  const b = new Shape(), r = 0.09;
  // Glass seeker, steel collar, guidance section, warhead band, motor
  b.lathe('z', [0, 0, 0], [[-1.47, 0, DARK], [-1.455, 0.035], [-1.42, 0.06], [-1.36, 0.076, 0x8b9195], [-1.3, r, WHITE], [-0.98, r, 0x9aa1a5], [-0.96, r + 0.003], [-0.94, r, WHITE], [-0.6, r, BAND], [-0.5, r, WHITE], [-0.1, r, 0x9aa1a5], [-0.08, r + 0.003], [-0.06, r, WHITE], [0.95, r, 0x7a4a3a], [1.0, r, WHITE], [1.44, r, DARK], [1.47, 0.08], [1.46, 0.055], [1.3, 0.03], [1.3, 0]], DARK, 18);
  for (const z of [-0.35, 0.2, 0.85]) b.box(0, z, 0.02, r - 0.01, r + 0.028, 0.035, 0x8b9195);
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), at = (q: number, z: number): P => [c * q, n * q, z], up: P = [-n, c, 0];
    b.foil([at(r - 0.01, -1.22), at(r - 0.01, -1.02)], [at(0.2, -1.1), at(0.2, -1.02)], [0.007, 0.004], 0x8b9195, { up, chord: 4, span: 1 });
    b.foil([at(r - 0.01, -0.3), at(r - 0.01, 1)], [at(0.22, 0.1), at(0.22, 1)], [0.01, 0.006], WHITE, { up, chord: 6, span: 1 });
    b.foil([at(r - 0.01, 1.08), at(r - 0.01, 1.45)], [at(0.24, 1.25), at(0.24, 1.45)], [0.009, 0.005], WHITE, { up, chord: 5, span: 1 });
    b.drum('z', at(0.235, 1.43), -0.03, 0.03, 0.014, 0x8b9195, 6);
  }
  return b.mesh();
}

/** A round parachute, 9 m across, with a pilot 8 m below it. */
export function chuteMesh() {
  let b = new Shape(); const rows: [number, number][] = [[2.6, 0.25], [2.52, 0.9], [2.2, 2], [1.75, 2.9], [1.2, 3.6], [0.6, 4.15], [0, 4.5], [-0.35, 4.42]], n = 24;
  const at = (k: number, [y, r]: [number, number]): P => [Math.cos(k * 2 * Math.PI / n) * r, y, Math.sin(k * 2 * Math.PI / n) * r];
  for (let i = 1; i < rows.length; i++) for (let k = 0; k < n; k++) b.quad(at(k, rows[i - 1]), at(k + 1, rows[i - 1]), at(k + 1, rows[i]), at(k, rows[i]), (k >> 1) % 2 ? 0xe8763a : 0xf1efe6);
  for (let k = 0; k < n; k += 2) { const [x, y, z] = at(k, rows[7]); b.quad([x, y, z], [x * 0.99, y, z * 0.99 + 0.06], [0.05, -7.6, 0.05], [0, -7.6, 0], 0xd5d8d6); }
  const sail = b.mesh(), g = new THREE.Group(); b = new Shape();
  // The pilot: helmet, harness, arms up on the lines, legs hanging, a dinghy pack below the seat
  const suit = 0x4c5a3c, boot = 0x25282a;
  b.lathe('y', [0, -7.42, 0], [[-0.17, 0.08], [-0.08, 0.14], [0.02, 0.15], [0.11, 0.1], [0.15, 0]], 0xe4e6e2, 14); b.box(0, -0.12, 0.09, -7.5, -7.4, 0.03, boot);
  b.through(placed(0, -8, 0), () => { b.box(0, 0, 0.21, -0.12, 0.42, 0.13, suit); b.box(0, 0.16, 0.17, -0.1, 0.36, 0.06, 0x7a6a48); for (const s of [-1, 1]) { b.rod([s * 0.2, 0.36, 0], [s * 0.34, 0.6, -0.05], 0.06, suit, 8); b.rod([s * 0.34, 0.6, -0.05], [s * 0.16, 0.9, 0], 0.05, suit, 8); b.rod([s * 0.1, -0.1, 0], [s * 0.13, -0.5, -0.12], 0.085, suit, 8); b.rod([s * 0.13, -0.5, -0.12], [s * 0.13, -0.92, 0.02], 0.065, suit, 8); b.box(s * 0.13, -0.03, 0.06, -1.02, -0.9, 0.13, boot); b.rod([s * 0.09, 0.42, 0], [s * 0.05, 0.95, 0], 0.012, 0xd5d8d6, 4); } });
  g.add(sail, b.mesh());
  return g;
}

/** You, after pulling the handle: strapped into the seat at first, then below a parachute that fills. The origin is the seat, or the boots once you hang. */
export class EjectedModel {
  readonly group = new THREE.Group();
  private readonly seat = seatMesh();
  private readonly hang = chuteMesh();
  private down: number | null = null;
  constructor() { this.hang.position.y = 9.02; this.group.add(this.seat, this.hang); }
  /** `open`: how far the parachute is open, 0 to 1. Once you are on the ground (`still`) it sinks beside you. */
  update(time: number, _dead?: boolean, still = false, _empty?: boolean, _wheels?: boolean, open = 0) {
    this.seat.visible = open <= 0; this.hang.visible = open > 0;
    this.down = still ? this.down ?? time : null;
    const sail = this.hang.children[0], sunk = this.down === null ? 0 : Math.min(1, (time - this.down) / 2.6), wide = (0.12 + 0.88 * open) * (1 + sunk * 0.15);
    sail.scale.set(wide, 1 - sunk * 0.93, wide); sail.position.set(0, -8.9 * sunk * 0.93, 6 * sunk);
  }
}
/** The ejection seat with the pilot in it. Knees up, arms pulled in, chin down, as the straps hold a body that is thrown out into the wind. */
function seatMesh() {
  const b = new Shape(), dark = 0x33393a, steel = 0x7b858a, suit = 0x4c5a3c, strap = 0xa89663, boot = 0x25282a;
  // Pan, back, two beams, the box with the parachute behind the head, and the rocket under the seat
  b.box(0, 0.02, 0.44, -0.2, -0.02, 0.44, dark); b.box(0, 0.27, 0.42, -0.1, 0.68, 0.07, dark);
  for (const s of [-1, 1]) { b.box(s * 0.13, 0.34, 0.05, -0.2, 0.98, 0.07, steel); b.box(s * 0.235, 0.06, 0.025, -0.14, 0.12, 0.36, dark); b.drum('z', [s * 0.12, -0.24, 0.02], -0.18, 0.2, 0.045, steel, 12); }
  b.box(0, 0.27, 0.36, 0.7, 0.98, 0.16, 0x465041);
  // Body: hips, chest and shoulders in one skin, laid along the back of the seat
  b.through(([x, y, z]) => [x, -z, y + 0.06], () => b.skin([[-0.72, 0.07, 0.06, -0.07], [-0.64, 0.17, 0.1, -0.1], [-0.52, 0.225, 0.13, -0.13], [-0.36, 0.205, 0.12, -0.16], [-0.18, 0.17, 0.12, -0.14], [-0.04, 0.185, 0.13, -0.15], [0.02, 0.12, 0.1, -0.1]], suit, { sides: 18, steps: 4 }));
  for (const s of [-1, 1]) {
    // Thigh, shin and boot; then upper arm, forearm and glove on the handle between the legs
    b.rod([s * 0.1, 0.05, 0.02], [s * 0.13, 0.14, -0.42], 0.088, suit, 14, 0.066); b.lathe('y', [s * 0.13, 0.14, -0.42], [[-0.065, 0], [-0.045, 0.048], [0, 0.066], [0.045, 0.048], [0.065, 0]], suit, 14);
    b.rod([s * 0.13, 0.14, -0.42], [s * 0.12, -0.28, -0.36], 0.064, suit, 14, 0.046); b.rod([s * 0.12, -0.26, -0.36], [s * 0.12, -0.38, -0.36], 0.052, boot, 12); b.box(s * 0.12, -0.42, 0.095, -0.42, -0.35, 0.27, boot);
    b.lathe('y', [s * 0.225, 0.55, 0.07], [[-0.07, 0], [-0.05, 0.055], [0, 0.075], [0.05, 0.055], [0.07, 0]], suit, 14);
    b.rod([s * 0.225, 0.55, 0.07], [s * 0.25, 0.28, -0.04], 0.062, suit, 12, 0.05); b.rod([s * 0.25, 0.28, -0.04], [s * 0.05, 0.17, -0.24], 0.05, suit, 12, 0.036); b.rod([s * 0.06, 0.175, -0.23], [s * 0.02, 0.14, -0.29], 0.042, boot, 10, 0.034);
    // Harness over the shoulders
    b.rod([s * 0.1, 0.64, 0.12], [s * 0.085, 0.42, -0.115], 0.022, strap, 6); b.rod([s * 0.085, 0.42, -0.115], [s * 0.03, 0.14, -0.1], 0.022, strap, 6);
  }
  b.rod([-0.04, 0.1, -0.29], [0.04, 0.1, -0.29], 0.013, 0xe2b71f, 8);
  // Neck, helmet with its dark visor, mask and hose
  b.rod([0, 0.62, 0.07], [0, 0.72, 0.05], 0.058, suit, 12);
  b.skin([[-0.14, 0.03, 0.86, 0.78], [-0.115, 0.085, 0.92, 0.72], [-0.03, 0.128, 0.97, 0.69], [0.07, 0.122, 0.95, 0.7], [0.13, 0.03, 0.86, 0.78]], p => p[2] < -0.06 ? p[1] > 0.8 ? 0x181c22 : 0x34393c : 0xe4e6e2, { sides: 20, steps: 4 });
  b.rod([0, 0.76, -0.13], [0.05, 0.5, -0.12], 0.019, boot, 8);
  return b.mesh();
}

export interface Effects {
  tracers: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number }; /** Seconds since it left the muzzle: its streak is no longer than that. */ age: number }[];
  /** The mouth of your cannon while it fires. */
  muzzle?: { x: number; y: number; z: number; ahead: { x: number; y: number; z: number } } | null;
  /** Rounds fired at you, in another colour. */
  incoming: Effects['tracers'];
  /** Burning flares, and the smoke they leave. */
  flares: FlareShow;
  /** Behind damaged aircraft: dark smoke, or flames that turn into smoke. Leaking fuel is one of the trails. */
  puffs: { pos: { x: number; y: number; z: number }; age: number; kind: 'smoke' | 'fuel' | 'fire'; from: string }[];
  trails: Wisp[][];
  /** Anti-ship missiles: a flame while the booster is lit, its white smoke, then a thin exhaust. */
  plumes: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number }; lit: boolean; trail: { pos: { x: number; y: number; z: number }; age: number; life?: number; faint?: boolean }[] }[];
  /** Rockets and missiles: a flame while the motor burns, and soft smoke that spreads. `yours`: you look along it as you aim, so it must not hide the target. */
  rockets: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number }; lit: boolean; smoke: Smoke; yours: boolean; /** Where it left the ground, and how long ago. */ from?: { x: number; y: number; z: number }; age: number; trail: { pos: { x: number; y: number; z: number }; age: number; far?: number; life?: number; faint?: boolean }[] }[];
  blasts: Bang[];
  /** Tanks and carriers that have just fired. */
  gunshots?: Parameters<typeof gunshot>[0][];
  /** Where cannon rounds have just struck. */
  impacts: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number }; age: number; metal?: boolean; stone?: boolean; drift?: { x: number; y: number; z: number }; scale?: number }[];
  /** Where damaged buildings and wrecks smoke. */
  fires: { x: number; y: number; z: number; size: number; /** 1 burns with open flames, 0 only smokes. */ heat?: number; /** How dense the smoke is. */ solid?: number; /** 2 is white, as of a signal. */ tone?: number; /** Keeps its puffs apart from others, whatever else is burning. */ seed?: number }[];
  /** Drones and cruise missiles that have just come apart. */
  breakups?: readonly Breakup[];
  /** Craters, burnt ground and crashed aircraft. */
  scars: readonly Scar[];
  /** What rounds left in walls, and the buildings around with their damage. */
  holes: readonly Hole[];
  buildings: readonly Building[];
}

const NO_FLARES: FlareShow = { stars: [], smoke: [], late: 0 };
/** Tracers, flares, water, fire and smoke. */
export class EffectsMesh {
  readonly group = new THREE.Group();
  private tracers = lines(400, 0xffe08a, false);
  private incoming = lines(200, 0xff6a4d, false);
  private sparks = lines(600, 0xffc76a, false);
  readonly fire = new Fire();
  private streaks = new Streaks(this.fire.uniforms);
  private wisps = new Wisps(this.fire.uniforms);
  private flares = new Flares(this.fire.uniforms);
  private cones = new Cones(this.fire.uniforms);
  /** Trails high up have their own store, so they never crowd out the others. */
  private high = new Wisps(this.fire.uniforms);
  /** So does the smoke of the cannon: a long burst draws many lines. */
  private gun = new Wisps(this.fire.uniforms);
  /** Thinner lines for the smooth picture. */
  thin = false;
  /** What each round struck, looked up once. */
  private struck = new WeakMap<object, Surface>();
  constructor(private surface: (x: number, z: number) => Surface = () => 'earth') {
    this.group.add(this.tracers, this.incoming, this.sparks, this.streaks.mesh, this.high.mesh, this.gun.mesh, this.wisps.mesh, this.cones.mesh, this.fire.mesh, this.flares.group);
  }

  update(fx: Effects | null, eye: THREE.Vector3, shipVel: { x: number; y: number; z: number }, time: number, vapour?: Shown, /** Smoke of what is drawn elsewhere. */ more?: (put: Put) => void) {
    this.fire.begin();
    this.streaks.begin();
    this.wisps.begin();
    this.high.begin();
    this.gun.begin();
    const put = this.fire.put, hot: number[] = [], spark = (...p: number[]) => { hot.push(...p); };
    const seg: number[] = [], enemy: number[] = [], least = this.thin ? 0.0007 : 0.0016;
    for (const l of vapour?.lines ?? []) this.wisps.line(l, BANDS.tips, eye, least);
    for (const l of vapour?.high ?? []) this.high.line(l, BANDS.high, eye, least);
    for (const l of vapour?.gun ?? []) this.gun.line(l, BANDS.gun, eye, least);
    for (const v of vapour?.veils ?? []) if (Math.hypot(v.pos.x - eye.x, v.pos.y - eye.y, v.pos.z - eye.z) < 3000) veil(v, eye, time, put);
    this.cones.update(vapour?.cones ?? [], eye, time);
    if (fx) {
      for (const [list, out] of [[fx.tracers, seg], [fx.incoming, enemy]] as const) for (const t of list) {
        const x = t.pos.x - eye.x, y = t.pos.y - eye.y, z = t.pos.z - eye.z, k = Math.min(0.022, t.age);
        out.push(x, y, z, x - (t.vel.x - shipVel.x) * k, y - (t.vel.y - shipVel.y) * k, z - (t.vel.z - shipVel.z) * k);
      }
      // A short flame at the muzzle, another one for every round
      if (fx.muzzle) {
        const { x, y, z, ahead } = fx.muzzle, beat = time * GUN.perSecond % 1, long = 0.9 - beat * 0.5;
        for (let k = 0; k < 7; k++) { const t = k / 6, d = 0.05 + t * long; put(x + ahead.x * d - eye.x, y + ahead.y * d - eye.y, z + ahead.z * d - eye.z, 0.07 + 0.13 * Math.sin(Math.PI * (0.2 + t * 0.75)), 1.7 - t * 0.7 - beat * 0.4, 0.75 * (1 - beat * 0.6), (k * 0.31 + time * 3) % 1, 1); }
      }
      for (const t of fx.trails) this.wisps.line(t, BANDS.fuel, eye, least);
      for (const b of fx.blasts) {
        const x = b.pos.x - eye.x, y = b.pos.y - eye.y, z = b.pos.z - eye.z;
        if (b.shell) { shellburst(b, eye, put, spark); continue; }
        // Keep a distant blast a few pixels wide, so a long shot still shows a result. What others do to each other far away stays small.
        const size = Math.min(b.size * (b.most ?? Infinity), Math.max(b.size, Math.hypot(x, y, z) * 0.009));
        if (b.water) { splash(b, eye, size, put); continue; }
        explosion(b, eye, size, put, spark);
      }
      for (const g of fx.gunshots ?? []) gunshot(g, eye, put);
      const before = new Map<string, Effects['puffs'][number]>();
      for (const p of fx.puffs) {
        if (p.kind === 'fuel') continue;
        // Close behind the aircraft the gaps are filled, so it looks like one plume. It starts small and spreads.
        const q = before.get(p.from), n = !q || p.age > 1.6 ? 1 : p.age < 0.12 ? 9 : p.age < 0.6 ? 4 : 2;
        before.set(p.from, p);
        for (let k = 0; k < n; k++) {
          const t = k / n, mix = (a: number, b: number) => a + (b - a) * t, age = q ? mix(p.age, q.age) : p.age, at = q ?? p, fiery = p.kind === 'fire';
          const odd = (p.pos.x * 0.37 + p.pos.z * 0.61 + k * 0.29) % 1, r = ((fiery ? 0.7 : 0.4) + 2.6 * age / (1 + age * 0.35)) * (0.7 + 0.6 * Math.abs(odd));
          put(mix(p.pos.x, at.pos.x) - eye.x, mix(p.pos.y, at.pos.y) - eye.y + age * 0.8, mix(p.pos.z, at.pos.z) - eye.z, r, fiery ? 1.25 - age * 3 : 0, Math.min(1, (PLUME - age) / 4) * (n > 1 ? 0.6 : 0.85), Math.abs(odd), 0.05);
        }
      }
      for (const p of fx.plumes) this.plume(p, eye, time);
      for (const r of fx.rockets) { if (r.from) launchCloud({ pos: r.from, age: r.age, size: r.smoke.cloud ?? 1 }, eye, put); this.streaks.rocket(r, eye, time, put); }
      fx.fires.forEach((fire, i) => {
        // Flames at the foot, then smoke that rises, spreads and leans with the wind
        const x = fire.x - eye.x, y = fire.y - eye.y, z = fire.z - eye.z, mark = fire.seed !== undefined, seed = fire.seed ?? i, heat = fire.heat ?? 1;
        // Smoke is what leads you back to a crash, so far away it is drawn up to three times as large. A tall column also rises at a believable speed.
        const s = fire.size * (mark ? Math.min(3, Math.max(1, Math.hypot(x, y, z) / 4000)) : 1), pace = mark ? 0.04 : 0.07;
        for (let k = 0; k < 22; k++) {
          const at = time * pace + k / 22, t = (at % 1) * 10, odd = hash2(k * 5 + seed, Math.floor(at));
          put(x + t * 9 * s + (odd - 0.5) * 6 * s, y + t * 19 * s, z + Math.sin(k * 9) * 5 * s, (6 + t * 2.6) * s, (0.8 - t * 0.75) * heat, Math.min(1, (10 - t) / 5) * 0.85 * (fire.solid ?? 1), odd, fire.tone ?? 0.06 + 0.12 * (1 - heat));
        }
      });
      for (const b of fx.impacts) {
        if (b.drift) { strike(b, b.drift, eye, put, spark); continue; }
        let on = this.struck.get(b);
        if (!on) this.struck.set(b, on = b.metal ? 'metal' : b.stone ? 'wall' : this.surface(b.pos.x, b.pos.z));
        impact(b, on, eye, put, spark);
      }
    }
    more?.(put);
    this.flares.update(fx?.flares ?? NO_FLARES, eye, time, least);
    const w = this.thin ? 0.0011 : 0.0019;
    strips(this.tracers, seg, w);
    strips(this.incoming, enemy, w);
    strips(this.sparks, hot, w * 0.8);
    this.streaks.end();
    this.wisps.end();
    this.high.end();
    this.gun.end();
    this.fire.end();
  }
  private plume(m: Effects['plumes'][number], eye: THREE.Vector3, time: number) {
    const put = this.fire.put, x = m.pos.x - eye.x, y = m.pos.y - eye.y, z = m.pos.z - eye.z;
    m.trail.forEach((p, i) => {
      // The last piece reaches up to the missile, unless that is gone.
      const q = m.trail[i + 1] ?? (m.lit ? { pos: m.pos, age: 0 } : null), n = q ? p.faint ? 2 : 5 : 1;
      for (let k = 0; k < n; k++) {
        const t = k / n, mix = (a: number, b: number) => a + (b - a) * t, at = q ?? p, age = mix(p.age, at.age), left = 1 - age / (p.life ?? 3), odd = hash2(Math.round(p.pos.x + p.pos.z) + k, k);
        const X = mix(p.pos.x, at.pos.x) - eye.x, Y = mix(p.pos.y, at.pos.y) - eye.y, Z = mix(p.pos.z, at.pos.z) - eye.z, far = Math.hypot(X, Y, Z);
        // Never thinner than a line on the screen, or it is lost from afar.
        if (p.faint) put(X, Y, Z, Math.max(0.5 + age * 1.2, far * 0.0016), 0, 0.35 * left, odd, 1.6);
        // From behind you look along the smoke, so it is thin at first and lets the flame through.
        else put(X, Y + age * 0.3, Z, Math.max((1 + 3.4 * age / (1 + age * 0.3)) * (0.8 + odd * 0.4), far * 0.0022), 0, Math.min(1, left * 1.6) * Math.min(1, 0.08 + age * 1.6) * 0.6, odd, 1.8);
      }
    });
    if (!m.lit) return;
    const v = Math.hypot(m.vel.x, m.vel.y, m.vel.z) || 1, far = Math.hypot(x, y, z);
    for (let k = 0; k < 8; k++) {
      const back = 2.6 + k * (1.3 + 0.25 * Math.sin(time * 47 + k)), r = Math.max(1 - k * 0.07, far * (0.0075 - k * 0.0006));
      put(x - m.vel.x / v * back, y - m.vel.y / v * back, z - m.vel.z / v * back, r, 1.05 - k * 0.08, 1, (k * 0.31 + time * 3) % 1, 1);
    }
  }
}
/** Lines as flat strips that always face the camera, because plain lines are only ever one pixel wide. */
function lines(max: number, hex: number, fog: boolean) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 18), 3).setUsage(THREE.DynamicDrawUsage));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: hex, fog, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}
/** Two points per line, seen from the origin. `width` is half the thickness as an angle. */
function strips(mesh: THREE.Mesh, v: number[], width: number) {
  const a = mesh.geometry.getAttribute('position') as THREE.BufferAttribute, out = a.array, n = Math.min(v.length / 6, out.length / 18);
  for (let i = 0; i < n; i++) {
    const k = i * 6, [x, y, z, X, Y, Z] = [v[k], v[k + 1], v[k + 2], v[k + 3], v[k + 4], v[k + 5]];
    // Sideways is square to both the line and the view.
    const sx = y * Z - z * Y, sy = z * X - x * Z, sz = x * Y - y * X;
    const l = Math.hypot(sx, sy, sz) || 1, p = Math.hypot(x, y, z) * width / l, q = Math.hypot(X, Y, Z) * width / l;
    const c = [x + sx * p, y + sy * p, z + sz * p, x - sx * p, y - sy * p, z - sz * p, X - sx * q, Y - sy * q, Z - sz * q, X + sx * q, Y + sy * q, Z + sz * q];
    const o = i * 18;
    for (let e = 0; e < 9; e++) out[o + e] = c[e];
    for (let e = 0; e < 3; e++) { out[o + 9 + e] = c[e]; out[o + 12 + e] = c[6 + e]; out[o + 15 + e] = c[9 + e]; }
  }
  if (n) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 18); a.needsUpdate = true; }
  mesh.geometry.setDrawRange(0, n * 6);
}
