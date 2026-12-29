import * as THREE from 'three';
import type { Store } from '../sim/loadout';
import { missileMesh } from './arms';
import { APART, FORMS, type Form, LAUNCHER, ROCKET, noseOf, rootOf, tailOf } from './forms';
import { type P, type Row, Shape } from './shape';

const WHITE = 0xd5d8d6, GREY = 0x9aa3a8, OLIVE = 0x5d6547, DARK = 0x2a2e31, BAND = 0xc9a33a, GLASS = 0x26343a;

/** A body with a pointed or blunt nose and one or two sets of fins. */
function body(b: Shape, f: Form, hex: number, x = 0, y = 0, turn = Math.PI / 4) {
  const { long, r, nose, fins, tail } = f, h = long / 2, steel = 0x8b9195, dark = nose > r * 0.4 ? GLASS : DARK;
  const front = noseOf(f), back = tailOf(f), collar = front.pop()!, end = back.pop()!, root = rootOf(f);
  b.lathe('z', [x, y, 0], [[...front.shift()!, dark], ...front, [...collar, steel], [collar[0] + 0.03, r + 0.003, hex], [-h * 0.45, r, BAND], [-h * 0.45 + 0.09, r, hex],
    [h * 0.2, r, steel], [h * 0.2 + 0.02, r + 0.003], [h * 0.2 + 0.04, r, hex], ...back, [...end, DARK], ...(tail ? [[h, 0]] : [[h - 0.02, r * 0.5], [h - r, r * 0.35], [h - r, 0]]) as [number, number][]], dark, 18);
  // Lugs that hold it, a cable cover along the belly
  for (const z of [-0.36, 0.36]) b.box(x, z, 0.022, y + r - 0.01, y + r + 0.03, 0.05, steel);
  b.box(x, tail ? 0 : h * 0.1, r * 0.16, y - r - 0.012, y - r + 0.02, h * (tail ? 0.3 : 0.5), steel);
  for (const [z, deep, span] of fins) for (let k = 0; k < 4; k++) {
    const a = turn + k * Math.PI / 2, at = (q: number, s: number): P => [x + Math.cos(a) * q, y + Math.sin(a) * q, s];
    b.foil([at(root, z), at(root, z + deep)], [at(span, z + deep * 0.45), at(span, z + deep)], [0.013, 0.007], hex, { up: [-Math.sin(a), Math.cos(a), 0], chord: 5, span: 1 });
  }
}
/** Generic weapons of the real sizes, made up for this game. A rack counts as one store. */
const BUILD: Record<Store, () => THREE.Mesh> = {
  ir: missileMesh,
  rdr: () => {
    const b = new Shape();
    body(b, FORMS.rdr, WHITE);
    // Two air intakes for its engine
    for (const s of [-1, 1]) { const rows: Row[] = [[-0.1, 0.04, -0.055, -0.15, 5, 0], [0.05, 0.05, -0.05, -0.16, 5, 0], [1.4, 0.045, -0.055, -0.15, 4, 0], [1.62, 0.01, -0.08, -0.12, 2, -s * 0.03]]; b.skin(rows, GREY, { sides: 12, steps: 2, x: s * 0.13 }); b.box(s * 0.13, -0.1, 0.028, -0.14, -0.065, 0.006, DARK); }
    return b.mesh();
  },
  ag: () => { const b = new Shape(); body(b, FORMS.ag, WHITE); return b.mesh(); },
  arm: () => { const b = new Shape(); body(b, FORMS.arm, WHITE); return b.mesh(); },
  gbu: () => { const b = new Shape(); body(b, FORMS.gbu, OLIVE); b.ring(0, 0, -1.6, 0.05, -1.5, 0.09, GLASS); return b.mesh(); },
  sdb: () => {
    const b = new Shape();
    for (const y of [-0.02, -0.3]) for (const s of [-1, 1]) body(b, FORMS.sdb, GREY, s * APART.sdb!, y);
    // The rack that carries all four
    b.box(0, 0, 0.07, -0.2, 0.14, 0.75, 0x5b646c); for (const z of [-0.4, 0.4]) for (const q of [-0.06, -0.34]) b.box(0, z, 0.2, q, q + 0.05, 0.04, DARK);
    return b.mesh();
  },
  mk: () => { const b = new Shape(); for (const s of [-1, 1]) body(b, FORMS.mk, OLIVE, s * APART.mk!, -0.05); b.box(0, 0, 0.06, -0.02, 0.14, 0.6, 0x5b646c); for (const z of [-0.36, 0.36]) b.box(0, z, 0.2, 0.09, 0.13, 0.04, DARK); return b.mesh(); },
  ffar: () => {
    const b = new Shape();
    b.lathe('z', [0, 0, 0], LAUNCHER, OLIVE, 24);
    // The mouths of the 19 tubes, front and back, and the lugs that hold the pod
    for (const [n, r] of [[1, 0], [6, 0.075], [12, 0.148]]) for (let k = 0; k < n; k++) { const a = k * 2 * Math.PI / n; for (const z of [-0.83, 0.83]) if (z < 0 || r < 0.1) b.drum('z', [Math.cos(a) * r, Math.sin(a) * r, z], -0.004, 0.004, 0.03, DARK, 10); }
    for (const z of [-0.36, 0.36]) b.box(0, z, 0.022, 0.19, 0.24, 0.05, 0x8b9195);
    return b.mesh();
  },
  asm: () => { const b = new Shape(); body(b, FORMS.asm, GREY); return b.mesh(); },
};
export const storeMesh = (w: Store) => BUILD[w]();
/** One of them in flight, off its rack. */
export function singleMesh(w: Store) {
  const b = new Shape();
  if (w === 'sdb') {
    body(b, FORMS.sdb, GREY);
    for (const s of [-1, 1]) b.quad([0, 0.11, -0.25], [s * 0.7, 0.11, 0.35], [s * 0.7, 0.11, 0.5], [0, 0.11, 0.05], WHITE);
    return b.mesh();
  }
  if (w === 'ffar') { body(b, ROCKET, WHITE); return b.mesh(); }
  if (w === 'mk') { body(b, FORMS.mk, OLIVE); return b.mesh(); }
  return storeMesh(w);
}
