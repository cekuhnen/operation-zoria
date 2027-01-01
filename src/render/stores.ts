import * as THREE from 'three';
import type { Store } from '../sim/loadout';
import { missileMesh } from './arms';
import { APART, DUCT, FORMS, type Form, LAUNCHER, ROCKET, noseOf, rootOf, tailOf } from './forms';
import { type P, Shape } from './shape';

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
  for (const [z, deep, span, sweep = 0.45] of fins) for (let k = 0; k < 4; k++) {
    const a = turn + k * Math.PI / 2, at = (q: number, s: number): P => [x + Math.cos(a) * q, y + Math.sin(a) * q, s];
    b.foil([at(root, z), at(root, z + deep)], [at(span, z + deep * sweep), at(span, z + deep)], [0.013, 0.007], hex, { up: [-Math.sin(a), Math.cos(a), 0], chord: 5, span: 1 });
  }
}
/** The long-range radar missile, after photos of a Meteor: a slim body with a long nose, and two boxy air ducts below that feed its engine. */
function meteor() {
  const b = new Shape(), f = FORMS.rdr, { r } = f, h = f.long / 2, skin = 0xb9bebf, steel = 0x8b9195, brown = 0x7a5436, seam = 0x7d8588;
  // A long, evenly curved nose, in finer steps than the outline on the displays
  const joint = noseOf(f).at(-1)![0], nose = [0, 0.02, 0.06, 0.13, 0.22, 0.34, 0.48, 0.64, 0.82].map((t): [number, number] => [-h + (h + joint) * t, r * (1 - (1 - t) ** 1.9)]);
  const band = (z: number, hex: number, wide = 0.018): [number, number, number][] => [[z, r, hex], [z + wide, r, skin]];
  b.lathe('z', [0, 0, 0], [[...nose[0], steel], [...nose[1], WHITE], ...nose.slice(2), ...band(joint, seam, 0.008), ...band(-0.59, BAND, 0.022), ...band(0.09, brown), ...band(0.68, brown),
    [h - 0.02, r, steel], [h, r * 0.9, DARK], [h - 0.02, r * 0.78], [h - 0.16, r * 0.5], [h - 0.16, 0]], skin, 24);
  // Dark windows of its aerials behind the nose, two on each side
  const round = (z: number, v: number, lift = 0): P => [Math.cos(v) * (r + lift), Math.sin(v) * (r + lift), z];
  for (const v of [0.68, -0.6, Math.PI - 0.68, Math.PI + 0.6]) b.patch(round, -0.94, -0.77, v - 0.15, v + 0.15, DARK, { lift: 0.002, nv: 3 });
  // The hooks that hold it, and a low plate further back
  for (const z of [-0.08, 0.567]) b.box(0, z, 0.02, r - 0.01, r + 0.04, 0.03, steel);
  b.box(0, 1.41, 0.022, r - 0.01, r + 0.012, 0.045, steel);
  // Cable cover along the belly, from behind the nose to between the ducts
  b.loft([[-0.76, 0.02, -r + 0.02, -r], [-0.67, 0.034, -r + 0.02, -r - 0.017], [0.3, 0.034, -r + 0.02, -r - 0.017], [0.4, 0.02, -r + 0.02, -r]], skin, skin);
  for (const a of [-Math.PI / 4, -Math.PI * 3 / 4]) {
    const c = Math.cos(a), s = Math.sin(a), { lip, root, cut, rows } = DUCT;
    // Once round the duct: q outwards from the missile, t across; `thin` moves it inwards by the thickness of the wall
    const ring = ([z, out, half]: [number, number, number], slant = false, thin = 0, deep = 0): P[] => {
      const o = out - thin, w = half - thin;
      return ([[root, -w], [o - cut, -w], [o, cut - w], [o, w - cut], [o - cut, w], [root, w]] as const).map(([q, t]) => [c * q - s * t, s * q + c * t, (slant ? lip + (z - lip) * (q - root) / (out - root) : z) + deep]);
    };
    const wall = (from: P[], to: P[], hex: number) => { for (let k = 0; k < 5; k++) b.quad(from[k], from[k + 1], to[k + 1], to[k], hex); };
    const lid = (p: P[], hex: number) => { for (let k = 1; k < 5; k++) b.tri(p[0], p[k], p[k + 1], hex); };
    const mouth = ring(rows[0], true), inner = ring(rows[0], true, 0.008), all = [mouth, ring([0.2, rows[0][1], rows[0][2]]), ...rows.slice(1).map(q => ring(q))];
    for (let i = 1; i < all.length; i++) wall(all[i - 1], all[i], skin);
    lid(all.at(-1)!, steel);
    // The open mouth: a thin lip, and darkness behind it
    const end = ring(rows[0], true, 0.008, 0.16);
    wall(inner, mouth, steel); wall(end, inner, DARK); lid(end, DARK);
  }
  // Four tail fins; the lower two stand on the ducts
  for (const [z, deep, span, sweep = 0.45] of f.fins) for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2, from = k < 2 ? rootOf(f) : DUCT.fin, at = (q: number, s: number): P => [Math.cos(a) * q, Math.sin(a) * q, s];
    b.foil([at(from, z), at(from, z + deep)], [at(span, z + deep * sweep), at(span, z + deep)], [0.013, 0.007], skin, { up: [-Math.sin(a), Math.cos(a), 0], chord: 5, span: 1 });
  }
  return b.mesh();
}
/** Generic weapons of the real sizes, made up for this game. A rack counts as one store. */
const BUILD: Record<Store, () => THREE.Mesh> = {
  ir: missileMesh,
  rdr: meteor,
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
