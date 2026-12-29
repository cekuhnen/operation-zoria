import * as THREE from 'three';
import { tallOf } from '../sim/border';
import { type P, Shape, camouflage, placed } from './shape';

export type Earthwork = 'bunker' | 'fullbunker' | 'post' | 'camp';
const GRASS = [0x6b7a42, 0x76824a, 0x637240, 0x808a50], SOIL = [0x6a5d42, 0x77704a, 0x5f5339], CONCRETE = 0x9c998e, SHADE = 0x77756c, BLACK = 0x191a18, DOOR = 0x5b6248, STEEL = 0x74787a, CRATE = 0x7b6a48, GREEN = 0x5a6442, DARK = 0x454e35, NET = 0x4c5a3a, CANVAS = 0x6b6a4a, TRACK = 0x8b7a58;
const lump = (x: number, z: number) => Math.sin(x * 0.7 + z * 0.4) * 0.16 + Math.sin(z * 0.9 - x * 0.35) * 0.14;
const pick = (list: number[], i: number, j: number) => list[Math.abs(i * 7 + j * 3 + (i * j) % 5) % list.length];

/** A grassy mound: half sizes at the foot, height, and how flat its top is. It reaches below the ground, which is never quite level. */
function mound(b: Shape, y: number, w: number, l: number, high: number, flat: number, n = 18, z0 = 0, /** It is cut off here by a wall. */ front = -Infinity) {
  const at = (i: number, j: number): P => { const u = i / n * 2 - 1, v = j / n * 2 - 1, r = Math.max(Math.abs(u), Math.abs(v)), k = Math.min(1, (1 - r) / (1 - flat)), x = u * w, z = z0 + v * l; return [x + lump(z, x) * k, y - 1.6 * (r >= 1 ? 1 : 0) + high * k * k * (3 - 2 * k) + lump(x, z) * k, Math.max(front, z)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), pick(GRASS, i, j));
}
/** A patch of worn ground, laid just above the grass. */
const worn = (b: Shape, x: number, z: number, w: number, d: number, y: number, hex = TRACK) => b.quad([x - w, y, z - d], [x - w, y, z + d], [x + w, y, z + d], [x + w, y, z - d], hex);
function crates(b: Shape, x: number, z: number, y: number, n: number, m: number, high: number) {
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) for (let k = 0; k < high - ((i + j) % 2); k++) b.box(x + i * 1.15, z + j * 1.9, 0.52, y + k * 0.62, y + k * 0.62 + 0.58, 0.88, (i + j + k) % 3 ? CRATE : 0x5c6645);
}

/** Earth over a concrete vault, with a front wall towards -z. A full one is shut, with crates outside; an empty one stands open. */
function bunker(b: Shape, y: number, full: boolean) {
  mound(b, y, 11, 13, 5.8, 0.42, 18, 1.5, -8.4);
  // Front wall with sloping wing walls
  b.box(0, -8.6, 5.2, y - 1.5, y + 5.2, 0.4, CONCRETE, SHADE);
  for (const s of [-1, 1]) {
    b.through(placed(s * 7.4, 0, -9.9, 0, s * 0.5), () => { const q = (x: number, h: number, z: number): P => [x, y + h, z]; const o = s * 2.4; b.quad(q(-o, -1.5, -0.3), q(o, -1.5, -0.3), q(o, 1.2, -0.3), q(-o, 5, -0.3), CONCRETE); b.quad(q(o, -1.5, -0.3), q(-o, -1.5, -0.3), q(-o, 5, -0.3), q(o, 1.2, -0.3), CONCRETE); b.quad(q(-o, 5, -0.3), q(o, 1.2, -0.3), q(o, 1.2, 0.3), q(-o, 5, 0.3), SHADE); b.quad(q(-o, 5, 0.3), q(o, 1.2, 0.3), q(o, 1.2, -0.3), q(-o, 5, -0.3), SHADE); });
  }
  b.box(0, -9.02, 3.1, y, y + 4.1, 0.05, SHADE, SHADE, 0);
  if (full) {
    for (const s of [-1, 1]) { b.box(s * 1.42, -9.12, 1.38, y + 0.1, y + 3.8, 0.08, DOOR, DOOR, 0.02); for (const h of [0.8, 1.9, 3]) b.box(s * 1.42, -9.23, 1.3, y + h, y + h + 0.14, 0.04, DARK); b.rod([s * 0.25, y + 1.6, -9.3], [s * 0.25, y + 2.3, -9.3], 0.04, STEEL, 6); }
    crates(b, -6.8, -13.4, y, 3, 2, 3); crates(b, 4.2, -13.8, y, 2, 2, 2);
  } else {
    // Doors folded back against the wall, dark inside, a drift of leaves on the threshold
    b.box(0, -9.1, 2.75, y + 0.05, y + 3.8, 0.02, BLACK, BLACK, 0);
    for (const s of [-1, 1]) b.through(placed(s * 2.9, 0, -9.1, 0, s * 1.15), () => { b.box(s * 1.35, 0, 1.35, y + 0.1, y + 3.8, 0.07, RUSTY, RUSTY, 0.02); for (const h of [0.8, 1.9, 3]) b.box(s * 1.35, -0.1, 1.28, y + h, y + h + 0.14, 0.03, DARK); });
    b.box(0.6, -9.6, 1.6, y - 0.1, y + 0.12, 0.5, SOIL[0]);
  }
  worn(b, 0, -14, 4.6, 5, y + 0.12); for (const x of [-1.1, 1.1]) worn(b, x, -20, 0.35, 5.5, y + 0.14, 0x74664a);
  for (const x of [-2.5, 2.5]) b.lathe('y', [x, y, 3], [[5.4, 0.28, SHADE], [6.5, 0.28], [6.5, 0.42], [6.75, 0.36], [6.8, 0]], SHADE, 12);
}
const RUSTY = 0x6e5a44;

/** A mast with three guy ropes and short cross arms. */
function aerial(b: Shape, x: number, z: number, y: number, h: number, arms: number) {
  b.rod([x, y, z], [x, y + h, z], 0.07, STEEL, 7, 0.04); b.drum('y', [x, y, z], 0, 0.25, 0.3, DARK, 10);
  for (let k = 0; k < 3; k++) { const a = k * 2.1 + x; b.rod([x, y + h * 0.7, z], [x + Math.sin(a) * h * 0.38, y, z + Math.cos(a) * h * 0.38], 0.015, STEEL, 4); }
  for (let k = 0; k < arms; k++) { const q = y + h - 0.3 - k * 0.7; b.rod([x - 0.9, q, z], [x + 0.9, q, z], 0.025, STEEL, 5); b.rod([x, q, z - 0.6], [x, q, z + 0.6], 0.025, STEEL, 5); }
}
function tent(b: Shape, x: number, z: number, y: number, turn: number, long = 3.6) {
  const c = camouflage([CANVAS, NET, 0x5d6a42], 1.6);
  b.through(placed(x, y, z, 0, turn), () => {
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z0 = -long + i * long / 3, z1 = z0 + long / 3, sag = (q: number) => 2.9 - 0.12 * Math.sin((q + long) / long * Math.PI * 1.5) ** 2; b.quad([s * 2.3, 1.3, z0], [s * 2.3, 1.3, z1], [0, sag(z1), z1], [0, sag(z0), z0], c); b.quad([0, sag(z0), z0], [0, sag(z1), z1], [s * 2.3, 1.3, z1], [s * 2.3, 1.3, z0], c); b.box(s * 2.3, (z0 + z1) / 2, 0.03, -0.6, 1.3, long / 6, NET, NET, 0); }
    for (const e of [-1, 1]) { b.quad([-2.3, -0.6, e * long], [2.3, -0.6, e * long], [2.3, 1.3, e * long], [-2.3, 1.3, e * long], CANVAS); b.quad([2.3, -0.6, e * long], [-2.3, -0.6, e * long], [-2.3, 1.3, e * long], [2.3, 1.3, e * long], CANVAS); b.tri([-2.3, 1.3, e * long], [2.3, 1.3, e * long], [0, 2.9, e * long], CANVAS); b.tri([2.3, 1.3, e * long], [-2.3, 1.3, e * long], [0, 2.9, e * long], CANVAS); b.box(0, e * (long + 0.02), 0.5, 0, 1.9, 0.02, BLACK, BLACK, 0); }
  });
}
/** A lorry with a radio cabin. */
function van(b: Shape, x: number, z: number, y: number, turn: number) {
  const c = camouflage([DARK, GREEN, GREEN, 0x74734a], 1.5);
  b.through(placed(x, y, z, 0, turn), () => {
    for (const s of [-1, 1]) for (const q of [-2.6, 1, 2.4]) b.lathe('x', [s * 1.0, 0.5, q], [[-0.17, 0, DARK], [-0.17, 0.28, BLACK], [-0.2, 0.42], [-0.14, 0.5], [0.14, 0.5], [0.2, 0.42], [0.17, 0.28, DARK], [0.17, 0]], BLACK, 16);
    b.box(0, 0, 0.5, 0.6, 0.85, 3.6, BLACK); b.box(0, 1.1, 1.22, 0.95, 3.0, 2.4, c, DARK); b.box(0, -2.75, 1.18, 0.75, 2.4, 0.85, c, DARK, 0.2); b.box(0, -3.6, 0.95, 1.55, 2.2, 0.03, 0x2d3a3c);
    for (const s of [-1, 1]) { b.box(s * 1.2, -2.8, 0.02, 1.55, 2.15, 0.45, 0x2d3a3c); b.box(s * 1.23, 0.6, 0.02, 1.9, 2.4, 0.3, BLACK); } b.rod([0.8, 3, 2.8], [0.8, 6.4, 2.9], 0.02, STEEL, 5); b.box(-0.4, 2.2, 0.4, 3, 3.3, 0.5, STEEL);
  });
}
/** The buried post: a low mound, a ramp down to a steel door, air shafts, many aerials, cables on the ground. */
function post(b: Shape, y: number) {
  mound(b, y, 9.5, 9.5, 2.3, 0.35, 16, 3);
  for (const s of [-1, 1]) b.box(s * 2.1, -8.2, 0.25, y - 1, y + 1.6, 3.6, CONCRETE, SHADE);
  worn(b, 0, -9.5, 1.85, 2.6, y + 0.12, SOIL[0]); b.box(0, -5.2, 2.2, y - 0.8, y + 2.3, 0.3, CONCRETE, SHADE); b.box(0, -5.55, 1.3, y - 0.5, y + 1.75, 0.06, BLACK, BLACK, 0); b.box(0, -5.63, 0.9, y - 0.5, y + 1.6, 0.05, DOOR);
  for (const [x, z] of [[-3.5, 2], [3.2, 5], [0.5, 7]]) b.lathe('y', [x, y, z], [[1.6, 0.24, SHADE], [3.1, 0.24], [3.1, 0.4], [3.35, 0.34], [3.4, 0]], SHADE, 12);
  aerial(b, -7.5, 9, y, 14, 3); aerial(b, 7.5, 10, y, 12, 2); aerial(b, 12, -1, y, 10, 1); aerial(b, -13, 1, y, 11, 2); aerial(b, 2, 14, y, 9, 1);
  van(b, 13, -9, y, 0.5); van(b, -13, -8, y, -0.4);
  // The generator on its trailer, and what it feeds
  b.box(-14, 8, 1, y + 0.6, y + 2, 1.7, GREEN, DARK); for (const s of [-1, 1]) b.drum('x', [-14 + s * 1.05, y + 0.45, 8], -0.12, 0.12, 0.45, BLACK, 14); b.rod([-14.5, y + 2, 8.6], [-14.5, y + 2.7, 8.6], 0.08, BLACK, 8);
  for (const [a, c] of [[[-13, 7], [-3, 4]], [[-7.5, 9], [-3, 4]], [[7.5, 10], [3, 5]], [[12, -1], [4, 1]], [[13, -7], [2, -5]], [[-13, -6], [-2, -5]]]) b.rod([a[0], y + 0.12, a[1]], [c[0], y + 1.2, c[1]], 0.05, BLACK, 5);
  // Netting over the ramp
  for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) { const p = (u: number, v: number): P => { const x = -4.2 + u * 1.4, z = -13 + v * 1.3; return [x, y + 3.2 + Math.sin(x * 0.9 + z) * 0.25 - (Math.abs(x) > 3.6 ? 1 : 0), z]; }; if ((i * 5 + j * 3) % 7) { b.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), (i + j) % 3 ? NET : 0x5d6a42); b.quad(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j), NET); } }
  for (const x of [-2.8, 2.8]) for (const z of [-12.6, -5.5]) b.rod([x, y - 0.5, z], [x, y + 3.2, z], 0.06, 0x5f5238, 6);
}
function camp(b: Shape, y: number) {
  tent(b, -6, -3, y, 0.2); tent(b, 1.5, -5, y, -0.1); tent(b, 6, 5, y, 1.4, 4.5);
  aerial(b, -4, 7, y, 11, 2); van(b, 11, -7, y, 0.6); van(b, -12, 6, y, -0.7);
  crates(b, -1, 5, y, 2, 1, 2); worn(b, 0, 0, 3, 2.2, y + 0.1); worn(b, 3, -11, 0.4, 5, y + 0.1);
}

/** Bunkers, the buried command post and camps, made up for this game. The origin is the aiming point. */
export class Earthworks {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  constructor(what: Earthwork) {
    const b = new Shape(), y = -tallOf(what === 'post' ? 'post' : what === 'camp' ? 'camp' : 'bunker');
    if (what === 'post') post(b, y); else if (what === 'camp') camp(b, y); else bunker(b, y, what === 'fullbunker');
    this.mesh = b.mesh();
    this.group.add(this.mesh);
  }
  update(_time: number, dead = false) {
    (this.mesh.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x3a3532 : 0xffffff);
    // What is left of it has fallen in.
    this.mesh.scale.y = dead ? 0.35 : 1;
  }
}
