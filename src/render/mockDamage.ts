import type * as THREE from 'three';
import { PARKED, type Part } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import { type Hurt, JetDamage, type Look, STAIN, clamp, rag } from './jetDamage';
import { type P, Shape } from './shape';

const BATTEN = 0x8d7248;
/** How wide its boards are, and where its wings and its tail break off. */
const BOARD = 0.42, ROOT = 1.55, STERN = 4.6;
/** Boards run along the body and out along the wing. Each one splinters at a place of its own, from 0 to 1. */
const board = (across: number, seed: number) => hash2(Math.floor(across / BOARD) + 300, seed * 17 + 5);
const inWing = (X: number, y: number, z: number) => X > 1.35 && y > -0.2 && y < 0.15 && z > -5 && z < 5.2;
const inFin = (X: number, y: number, z: number) => X > 2.15 && X < 2.45 && y > 0.1 && z > 4.3;
/** The sheets of the body and the box of the cockpit. */
const inBody = (X: number, y: number) => X < (y > -0.2 && y < 0.15 ? 1.05 : 1.35) && y > -0.8;

/** Plywood breaks board by board, with splinters at the ends, and there is nothing inside but battens. */
function torn(x: number, y: number, z: number, h: Hurt): boolean {
  const X = Math.abs(x), side: Part = x < 0 ? 'left' : 'right', seed = x < 0 ? 1 : 2, chip = rag(x, z, 3, 0.09) * 0.3;
  const middle = h.state('warhead'), rear = h.state('engine'), front = h.state('electrics');
  if (h.state('warhead') === 2 && h.lost === null && h.state('engine') > 0 && z > STERN + board(x, 7) * 0.9 + chip && !inWing(X, y, z)) return true;
  if (h.lost === side && X > ROOT + board(z, seed) * 0.8 + chip && y < 0.3 && z < 5.2) return true;
  if (inFin(X, y, z)) return rear > 0 && y > (rear === 2 ? 0.9 : x < 0 ? 2.1 : 2.9) + board(z, seed + 4) * 0.9 + chip;
  if (inWing(X, y, z)) {
    const s = h.state(side), b = board(z, seed + 8); if (!s || z < -3) return false;
    return s === 2 ? X > 3.1 + b * 2.4 + chip || b > 0.6 && X > 2 + b + chip : b > 0.55 && X > 2.6 + b + chip && X < 4.4 + b * 0.8 + chip;
  }
  if (!inBody(X, y)) return false;
  const b = board(x + 20, 11), gap = (s: number, from: number, to: number) => s > 0 && b > (s === 2 ? 0.3 : 0.62) && z > from + b * 0.8 + chip && z < to - b * 0.9 + chip;
  return gap(middle, -2.6, 2.4) || gap(rear, 5, 9.6) || gap(front, -9.8, -4.9);
}
const look: Look = {
  plan: PARKED, tears: [], fine: 0.32, rough: 0.9, torn,
  grime(x, y, z, h, mix) {
    const X = Math.abs(x), at = (p: Part, a: number, reach: number) => { const s = h.state(p); if (s) mix((1 - Math.abs(z - a) / reach + rag(x, z, 9, 0.3) * 0.7) * (s === 2 ? 1.1 : 0.7), STAIN.soot.tone); };
    if (X < 1.5) { at('warhead', 0, 3.6); at('engine', 7.2, 3.4); at('electrics', -7, 3); return; }
    if (inFin(X, y, z)) { at('engine', 7.2, 3.6); return; }
    const s = h.state(x < 0 ? 'left' : 'right'); if (s && z < 5.2) mix((1 - Math.abs(X - 3.4) / (s === 2 ? 2.6 : 1.5) + rag(X, z, 8, 0.3) * 0.7) * 0.9 * clamp(s), STAIN.soot.tone);
  },
  weak: (x, y, z) => { const X = Math.abs(x); return inWing(X, y, z) && z > -3.2 || inFin(X, y, z) || inBody(X, y) || z > STERN - 0.3; },
  about: (x, _, z) => { const X = Math.abs(x), parts: Part[] = []; if (X > 1.2) parts.push(x < 0 ? 'left' : 'right'); if (X < 1.7 || z > 4) parts.push('warhead', 'engine'); if (X < 1.7) parts.push('electrics'); return parts; },
  piece: (x, y, z, h) => {
    const X = Math.abs(x), side = x < 0 ? 'left' : 'right';
    if (h.lost === side && X > ROOT && z < 5.2) return side;
    if (inFin(X, y, z)) return `${side}fin`;
    return X > 1.35 && z < 5.2 ? `${side}${Math.floor(z / BOARD)}` : z > STERN ? 'stern' : `board${Math.floor((x + 20) / BOARD)}${z < -4 ? 'front' : ''}`;
  },
  stern: [0, 0, STERN], root: [ROOT, 0, 1],
  bones() {
    const body = new Shape(), on = (b: Shape, from: P, to: P) => b.rod(from, to, 0.045, BATTEN, 4);
    for (const z of [-8, -5.5, -3, -1, 1, 3]) { on(body, [-1, 0.48, z], [1, 0.48, z]); for (const x of [-0.8, 0.8]) on(body, [x, -0.7, z], [x, 0.5, z]); }
    for (const x of [-0.55, 0.55]) on(body, [x, 0.42, -8.5], [x, 0.42, 4.2]);
    const wing = (s: number) => { const b = new Shape(); for (const [z, far] of [[0.4, 3.4], [2.1, 5], [4.2, 5.6]]) on(b, [s * 1.1, -0.02, z], [s * far, -0.02, z + 0.1]); return b.mesh(); };
    return [{ mesh: body.mesh(), seen: h => (['warhead', 'engine', 'electrics'] as const).some(p => h.state(p) > 0) }, ...(['left', 'right'] as const).map((p, i) => ({ mesh: wing(i ? 1 : -1), seen: (h: Hurt) => h.state(p) > 0 && h.lost !== p }))];
  },
};
/** What hits have done to a jet of planks and plywood. */
export const mockDamage = (body: THREE.Mesh) => new JetDamage('mocksu34', look, [body]);
