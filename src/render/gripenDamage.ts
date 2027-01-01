import { GRIPEN } from '../sim/airframe';
import type { Part } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import type * as THREE from 'three';
import { type Bone, type Hurt, INSIDE, JetDamage, type Look, METAL, type Mix, PRIMER, STAIN, type Tear, clamp, gash, rag } from './jetDamage';
import { type P, Shape, type Surface } from './shape';

/** Behind this the tail comes off when the back breaks, and outside this a wing does. */
const STERN = 3.7, ROOT = 1.75;
const TEARS: Tear[] = [
  { part: 'electrics', from: 1, at: [0.62, -0.35, -4.75], r: [0.26, 0.24, 0.42], stain: 'soot' }, { part: 'electrics', from: 2, at: [-0.64, -0.22, -4.55], r: [0.26, 0.28, 0.5], stain: 'soot' },
  { part: 'fuselage', from: 1, at: [-1.18, -0.3, -0.7], r: [0.3, 0.3, 0.46], stain: 'soot' }, { part: 'fuselage', from: 2, at: [1.18, -0.4, -0.45], r: [0.3, 0.36, 0.7], stain: 'soot' }, { part: 'fuselage', from: 2, at: [-0.55, 0.42, -1.5], r: [0.32, 0.3, 0.6], stain: 'soot' },
  { part: 'fuel', from: 1, at: [0.6, 0.4, 0.9], r: [0.3, 0.3, 0.42], stain: 'fuel' }, { part: 'fuel', from: 2, at: [-0.6, 0.4, 0.6], r: [0.34, 0.3, 0.75], stain: 'fuel' },
  { part: 'hydraulics', from: 1, at: [0.1, -1.15, 2.7], r: [0.4, 0.3, 0.4], stain: 'oil' }, { part: 'hydraulics', from: 2, at: [-0.8, -0.72, 3.45], r: [0.34, 0.3, 0.42], stain: 'oil' },
  { part: 'engine', from: 1, at: [-0.58, 0.02, 5.0], r: [0.3, 0.26, 0.4], stain: 'soot' }, { part: 'engine', from: 2, at: [0.6, -0.12, 4.85], r: [0.32, 0.34, 0.6], stain: 'soot' },
];
/** Height of the middle of the wing this far out, and where the fin's rudder begins at this height. */
const flat = (X: number) => -0.1 - (X - 0.85) * 0.036, hinge = (y: number) => 4.49 + (y - 0.36) * 0.235;
const inWing = (X: number, y: number, z: number) => X > 1.27 && z > -0.95 && Math.abs(y - flat(X)) < 0.17;
const inFin = (X: number, y: number, z: number) => X < 0.17 && y > 0.74 && z > 1.6;

/** Is the metal gone altogether here, so that you see through? */
export function torn(x: number, y: number, z: number, h: Hurt): boolean {
  const X = Math.abs(x), side: Part = x < 0 ? 'left' : 'right', seed = x < 0 ? 1 : 2;
  if (h.lost === 'fuselage' && (z > STERN + rag(Math.atan2(y + 0.35, x), 0, 5) * 0.9 && X < 1.02 || inFin(X, y, z))) return true;
  // A lost wing takes its pylons and the rail at its tip along.
  if (h.lost === side && (X > ROOT + rag(z, 0, seed) * 0.6 && y < 0.1 || X > 1.7 && y < -0.24) && z > -0.95) return true;
  if (inWing(X, y, z)) {
    const s = h.state(side); if (!s) return false;
    const n = rag(X, z, seed), away = Math.hypot((X - 2.4) / (s === 2 ? 0.44 : 0.24), (z - 2.35) / (s === 2 ? 0.62 : 0.34));
    if (away < 1 + n * 0.7) return true;
    // The rail at the tip stays, because a missile may hang on it.
    if (s === 1) return X > 3.35 + n * 0.3 && X < 4.05 && z > 3.5 + n * 0.4;
    return X > 2.72 + n * 0.3 && X < 4.05 && z > 3.12 + n * 0.45 || X > 3.22 + n * 0.25 && X < 3.86 + n * 0.25 && z < 2.45 + n * 0.5;
  }
  if (inFin(X, y, z)) {
    const s = h.state('tail'); if (!s) return false;
    const n = rag(y, z, 3), rudder = z > hinge(y) + 0.02;
    return s === 2 ? y > 1.48 + n * 0.3 || rudder && y > 0.8 : rudder && y > 1.05 + n * 0.3 && y < 1.68;
  }
  if (z < -6.9) { const s = h.state('radar'), n = rag(Math.atan2(y + 0.45, x), z, 4, 0.5); return s === 2 && z < -7.02 + n * 0.45 || s === 1 && z < -7.3 + n * 0.3 && x + (y + 0.45) * 0.6 > -0.02 + n * 0.1; }
  return false;
}
/** How deep inside a tear of the skin this is: 0 at its edge and outside, 1 in its middle. */
export const open = (x: number, y: number, z: number, h: Hurt) => gash(TEARS, x, y, z, h);
function grime(x: number, y: number, z: number, h: Hurt, mix: Mix) {
  const X = Math.abs(x);
  // Behind the holes in a wing and along its torn edges
  if (inWing(X, y, z)) { const s = h.state(x < 0 ? 'left' : 'right'); if (s) mix((1 - Math.abs(X - 2.4) / (s === 2 ? 0.75 : 0.42) + rag(X, z * 0.3, 8, 0.12) * 0.6) * clamp((z - 1.5) / 0.7) * 1.1, STAIN.soot.tone); if (s === 2) mix((X - 2.7) * 0.7 * clamp(1 + rag(X, z, 9) * 1.6), STAIN.soot.tone); }
  const engine = h.state('engine');
  if (engine && z > 3.9 && X < 1.05 && y < 0.8) mix((z - 3.9) / 1.6 * (engine === 2 ? 1.25 : 0.75) * (1 + rag(Math.atan2(y + 0.35, x), z * 0.2, 10, 0.14) * 1.4), STAIN.soot.tone);
  if (h.state('tail') && inFin(X, y, z)) mix((y - 1.0) * 0.8 * (1 + rag(y, z * 0.4, 11, 0.12) * 1.6), STAIN.soot.tone);
  if (h.state('radar') && z < -6.2) mix((-6.2 - z) * 0.9 * (1 + rag(Math.atan2(y + 0.45, x), z, 12)), STAIN.soot.tone);
}
function weak(x: number, y: number, z: number) { const X = Math.abs(x); return inWing(X, y, z) && X > 1.4 || inFin(X, y, z) || z < -6.6 || X < 1.05 && z > 3.2 && z < 4.2; }
function about(x: number, y: number, z: number) {
  const X = Math.abs(x), out: Part[] = [];
  if (X > 1.15 && z > -1) out.push(x < 0 ? 'left' : 'right');
  if (X < 0.25 && y > 0.6 && z > 1.3) out.push('tail', 'fuselage');
  if (X < 1.1 && z > 3) out.push('engine', 'fuselage');
  if (z < -6) out.push('radar');
  return out;
}
const pieceOf = (x: number, y: number, z: number, h: Hurt) => {
  const X = Math.abs(x), side = x < 0 ? 'left' : 'right';
  if (h.lost === 'fuselage' && z > 1.4 && X < 1.05) return 'stern';
  if (X > 1.2 && z > -0.95) return h.lost === side ? side : `${side}${z > 3.05 ? 'flap' : X > 3.1 ? 'edge' : 'skin'}`;
  return z < -6 ? 'nose' : z > hinge(y) ? 'rudder' : 'fin';
};

/** Ribs, spars and what else lies below the skin. */
function bones(hull: Surface): Bone[] {
  const wing = (s: number) => {
    const b = new Shape(), at = (X: number, z: number, up = 0): P => [s * X, flat(X) + up, z];
    for (const [z0, z1, r] of [[1.75, 2.72, 0.03], [2.7, 2.98, 0.028]]) b.rod(at(1.6, z0), at(3.95, z1), r, PRIMER, 6, 0.018);
    for (let X = 1.9; X < 3.9; X += 0.24) { const z0 = Math.max(1.5, 1.85 + (X - 3.15) * 1.18), z1 = 3.2 + 0.1 * hash2(Math.round(X * 50), 3); b.quad(at(X, z0, 0.026), at(X, z1, 0.02), at(X, z1, -0.02), at(X, z0, -0.026), PRIMER); }
    return b.mesh();
  }, stub = (s: number) => {
    const b = new Shape(), at = (X: number, z: number, up = 0): P => [s * X, flat(X) + up, z];
    for (const z of [0.9, 1.9, 2.8]) b.rod(at(1.4, z), at(1.95 + 0.25 * hash2(z * 10, 5), z + 0.06, -0.05), 0.04, PRIMER, 6, 0.012);
    b.quad(at(1.6, 0.1, 0.08), at(1.6, 3.3, 0.03), at(1.6, 3.3, -0.03), at(1.6, 0.1, -0.08), INSIDE);
    return b.mesh();
  };
  const fin = new Shape(), nose = new Shape(), stern = new Shape();
  for (const [z, r] of [[3.75, 0.022], [4.35, 0.02]]) fin.rod([0, 0.9, z - 0.35], [0, 1.68, z + 0.05], r, PRIMER, 5, 0.01);
  for (const y of [1.0, 1.25, 1.5]) fin.quad([0.012, y, hinge(y) - 0.3], [0.012, y, hinge(y) + 0.14], [-0.012, y, hinge(y) + 0.14], [-0.012, y, hinge(y) - 0.3], PRIMER);
  const wall = (b: Shape, z: number, lift: number, hex: number) => { const mid: P = [0, (hull(z, 0.25)[1] + hull(z, 0.75)[1]) / 2, z]; for (let k = 0; k < 32; k++) b.tri(mid, hull(z, k / 32, lift), hull(z, (k + 1) / 32, lift), hex); return mid; };
  // Behind the radome: the plate of the radar on its mount
  const [, y] = wall(nose, -6.84, -0.01, INSIDE);
  nose.lathe('z', [0, y, 0], [[-7.0, 0], [-6.99, 0.21], [-6.95, 0.225, METAL], [-6.92, 0.1], [-6.84, 0.1]], PRIMER, 20);
  // Where the back has broken: darkness, a frame, and the pipes that led to the engine
  const [, m] = wall(stern, STERN - 0.3, -0.03, INSIDE);
  for (let k = 0; k < 32; k++) stern.quad(hull(STERN - 0.28, k / 32, -0.03), hull(STERN - 0.28, (k + 1) / 32, -0.03), hull(STERN - 0.28, (k + 1) / 32, -0.12), hull(STERN - 0.28, k / 32, -0.12), PRIMER);
  stern.lathe('z', [0, m, 0], [[STERN - 0.29, 0.46], [STERN - 0.05, 0.44, METAL], [STERN - 0.05, 0.36, INSIDE], [STERN - 0.25, 0]], METAL, 20);
  for (const [a, r] of [[0.8, 0.62], [2.2, 0.64], [4.1, 0.6]]) stern.rod([Math.cos(a) * r, m + Math.sin(a) * r * 0.8, STERN - 0.3], [Math.cos(a) * r * 1.05, m + Math.sin(a) * r * 0.76, STERN + 0.12], 0.025, METAL, 5, 0.015);
  const flank = (p: 'left' | 'right', s: number): Bone[] => [{ mesh: wing(s), seen: h => h.state(p) > 0 && h.lost !== p }, { mesh: stub(s), seen: h => h.lost === p }];
  return [...flank('left', -1), ...flank('right', 1), { mesh: fin.mesh(), seen: h => h.state('tail') > 0 && h.lost !== 'fuselage' }, { mesh: nose.mesh(), seen: h => h.state('radar') > 0 }, { mesh: stern.mesh(), seen: h => h.lost === 'fuselage' }];
}

/** What hits have done to a Gripen, as seen from outside. */
export class GripenDamage extends JetDamage {
  constructor(meshes: THREE.Mesh[], hull: Surface) {
    const look: Look = { plan: GRIPEN, tears: TEARS, fine: 0.125, rough: 0.34, torn, grime, weak, about, piece: pieceOf, stern: [0, 0, STERN], root: [ROOT, -0.15, 1.6], bones: () => bones(hull) };
    super('gripen', look, meshes);
  }
}
