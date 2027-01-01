import * as THREE from 'three';
import { tallOf } from '../sim/border';
import { WARMTH, heated, sparks } from './closeUp';
import { type P, Shape, camouflage, placed } from './shape';

export type Earthwork = 'bunker' | 'fullbunker' | 'bay' | 'fullbay' | 'crane' | 'shelters' | 'post' | 'camp';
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

/** A camouflage net of ragged strips: `high` gives its height at a place, and a few of its squares are torn out. */
function netting(b: Shape, w: number, l: number, high: (x: number, z: number) => number, holes: number, cell = 0.75) {
  const nx = Math.round(w * 2 / cell), nz = Math.round(l * 2 / cell), hues = [NET, 0x5d6a42, 0x44512f, 0x6b6a45];
  const p = (i: number, j: number): P => { const x = -w + i / nx * w * 2, z = -l + j / nz * l * 2, k = (i === 0 || i === nx ? 0.25 * Math.sin(j * 2.3) : 0), m = (j === 0 || j === nz ? 0.25 * Math.sin(i * 1.9) : 0); return [x + k, high(x, z), z + m]; };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    if ((i * 7 + j * 5 + (i * j) % 3) % 11 < holes) continue;
    const hue = pick(hues, i >> 1, j >> 1);
    b.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), hue); b.quad(p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j), 0x3a4529);
  }
}
/** A bay for ammunition: earth pushed up on three sides, open towards -z, beside the trees. Full: stacks under a net on poles. Empty: bare ground, a few pallets, and the net lying in a heap. */
function bay(b: Shape, y: number, full: boolean) {
  // One wall bent round the place. It gets lower towards its two ends, and grass has not grown on it yet.
  const line: [number, number][] = [[-6.2, -6.5], [-6.9, -2], [-6.8, 2.5], [-5.4, 6.2], [0, 7.4], [5.5, 6.1], [6.9, 2.4], [6.8, -2.2], [6.1, -6.6]], n = 40, rows: P[][] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n * (line.length - 1), k = Math.min(line.length - 2, Math.floor(t)), f = t - k, x = line[k][0] + (line[k + 1][0] - line[k][0]) * f, z = line[k][1] + (line[k + 1][1] - line[k][1]) * f, l = Math.hypot(x, z), end = Math.min(1, Math.min(i, n - i) / 5), h = (1.9 + 0.22 * Math.sin(i * 1.7) + 0.12 * Math.sin(i * 3.1)) * (0.25 + 0.75 * end);
    rows.push([[2.3, -1], [1.5, 0.5], [0.55, 0.96], [-0.35, 0.97], [-1, 0.45], [-1.5, -0.12]].map(([o, q], m): P => { const s = o * (0.6 + 0.4 * end) + 0.16 * Math.sin(i * 2.1 + m); return [x + x / l * s, y + (q < 0 ? q : h * q), z + z / l * s]; }));
  }
  for (let i = 0; i < n; i++) for (let m = 0; m < 5; m++) b.quad(rows[i][m], rows[i][m + 1], rows[i + 1][m + 1], rows[i + 1][m], m < 1 ? pick(GRASS, i, m) : pick(SOIL, i, m));
  // The floor, trodden out through the mouth with a ragged edge. Outside, the dirt track takes over.
  const edge = (k: number): P => { const a = k / 30 * Math.PI * 2, r = 1 + 0.07 * Math.sin(k * 2.7) + 0.05 * Math.sin(k * 5.3), c = Math.cos(a); return [Math.sin(a) * 6.1 * r, y + 0.1, -2.2 - c * (c > 0 ? 8.6 : 8) * r]; };
  for (let k = 0; k < 30; k++) b.tri([0, y + 0.12, -2.2], edge(k + 1), edge(k), pick([0x7d6c4e, 0x84734f, 0x786749], k, 1));
  const pallet = (x: number, z: number, turn: number, up = 0) => b.through(placed(x, y + 0.12 + up, z, 0, turn), () => { for (const s of [-0.5, 0, 0.5]) b.box(s, 0, 0.06, 0, 0.1, 0.6, 0x6d5a3c, undefined, 0); for (let k = 0; k < 5; k++) b.box(0, -0.5 + k * 0.25, 0.6, 0.1, 0.14, 0.09, 0x8f7850, undefined, 0); });
  if (!full) {
    pallet(-3.4, 2.6, 0.3); pallet(-3.3, 2.7, 0.5, 0.15); pallet(2.6, 0.4, -0.4); pallet(0.4, 4, 1.1);
    for (const [x, z, a] of [[3.6, 3.8, 0.4], [-2, -3, 1.3]]) b.through(placed(x, y + 0.12, z, 0, a), () => b.box(0, 0, 0.45, 0, 0.05, 0.9, CRATE, CRATE, 0));
    // What was the net, with its poles beside it
    b.through(placed(3, 0, 2.2, 0, 0.3), () => netting(b, 2.4, 2.9, (x, z) => y + 0.2 + Math.max(0, 0.75 - 0.05 * (x * x + z * z)) + 0.16 * Math.sin(x * 3.1 + z * 2.2), 0, 0.6));
    for (const k of [0, 1, 2]) b.rod([-4.4 + k * 0.25, y + 0.2, -3.5 + k * 0.3], [-4.9 + k * 0.5, y + 0.22, 0.5], 0.05, 0x5f5238, 6);
    return;
  }
  // Long crates with bombs and rockets on the left, pallets of shells standing on end on the right, and a stack waiting in the open
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) for (let k = 0; k < 3 - ((i + j) % 2); k++) { const x = -3.6 + i * 1.7, z = -1.6 + j * 3.9; b.box(x, z, 0.68, y + 0.2 + k * 0.62, y + 0.74 + k * 0.62, 1.75, (i + j + k) % 3 ? 0x5c6645 : CRATE); for (const q of [-1.1, 1.1]) b.box(x, z + q, 0.71, y + 0.2 + k * 0.62, y + 0.76 + k * 0.62, 0.07, DARK, undefined, 0); }
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = 1.1 + i * 1.5, z = -3 + j * 1.75; pallet(x, z, 0); for (let u = 0; u < 3; u++) for (let v = 0; v < 3; v++) b.lathe('y', [x - 0.38 + u * 0.38, y + 0.26, z - 0.38 + v * 0.38], [[0, 0.078], [0.5, 0.078, 0x6a6f4a], [0.72, 0.045], [0.84, 0]], 0x5b6040, 7); }
  crates(b, -4.6, -8.8, y + 0.1, 2, 2, 2); crates(b, 3.9, -9.4, y + 0.1, 2, 1, 3);
  // Poles of different heights carry the net; it hangs between them and is pegged down behind the walls
  const poles: [number, number, number][] = [[-5, -5, 3], [0, -5.4, 3.5], [5, -4.8, 3.1], [-5.2, 0.6, 3.4], [0, 0.8, 4], [5.1, 0.4, 3.3], [-4, 5, 3], [0.3, 5.6, 3.3], [4.2, 5, 2.9]];
  for (const [x, z, h] of poles) b.rod([x, y, z], [x, y + h, z], 0.055, 0x5f5238, 6);
  netting(b, 7.6, 7.6, (x, z) => { let s = 0, t = 0; for (const [px, pz, h] of poles) { const d = (x - px) ** 2 + (z - pz) ** 2 + 0.3, w = 1 / (d * d); s += w * (h - Math.min(0.55, Math.sqrt(d) * 0.16)); t += w; } const out = Math.max(0, Math.max(Math.abs(x), z < 0 ? 0 : z) - 5.9); return y + s / t - out * 0.85; }, 2);
}
/** A lorry with a loading crane on its back, a load on the hook. */
function crane(b: Shape, y: number) {
  for (const s of [-1, 1]) for (const q of [-2.7, 1.1, 2.5]) b.lathe('x', [s * 1, y + 0.5, q], [[-0.17, 0, DARK], [-0.17, 0.28, BLACK], [-0.2, 0.42], [-0.14, 0.5], [0.14, 0.5], [0.2, 0.42], [0.17, 0.28, DARK], [0.17, 0]], BLACK, 16);
  b.box(0, 0, 0.5, y + 0.6, y + 0.85, 3.7, BLACK); b.box(0, -2.9, 1.18, y + 0.75, y + 2.4, 0.85, GREEN, DARK, 0.2); b.box(0, -3.75, 0.95, y + 1.5, y + 2.15, 0.03, 0x2d3a3c); b.box(0, 1.3, 1.2, y + 0.95, y + 1.1, 2.4, DARK);
  for (const s of [-1, 1]) { b.box(s * 1.2, -2.9, 0.02, y + 1.5, y + 2.1, 0.45, 0x2d3a3c); b.box(s * 1.18, 1.3, 0.04, y + 1.1, y + 1.55, 2.4, GREEN, undefined, 0); b.rod([s * 1.1, y + 0.8, -1.4], [s * 2.1, y + 0.05, -1.4], 0.08, STEEL); b.drum('y', [s * 2.1, y, -1.4], 0, 0.08, 0.25, STEEL, 10); }
  b.drum('y', [0, y, -1.4], 0.9, 2.5, 0.28, 0x8a7a3a, 12); b.rod([0, y + 2.4, -1.4], [1.9, y + 5, 0.4], 0.16, 0x8a7a3a, 8); b.rod([1.9, y + 5, 0.4], [4.6, y + 4.7, 2.2], 0.11, 0x8a7a3a, 8); b.rod([0.3, y + 1.9, -1.1], [1.3, y + 4, -0.2], 0.07, STEEL, 6);
  b.rod([4.6, y + 4.7, 2.2], [4.6, y + 2.3, 2.2], 0.025, BLACK, 4); b.box(4.6, 2.2, 0.55, y + 1.7, y + 2.3, 1, CRATE); crates(b, 4, 4.6, y + 0.1, 2, 1, 2); crates(b, -0.4, 1.4, y + 1.1, 1, 1, 1);
}
/** Where the crew lives: two tents under the trees, firewood, a water trailer. */
function shelters(b: Shape, y: number) {
  tent(b, -3.4, -1, y, 0.25); tent(b, 3.6, 0.6, y, -0.2); worn(b, 0, -5, 4.5, 2, y + 0.1, 0x7d6c4e);
  b.drum('z', [-0.2, y + 1.3, -6.5], -1.2, 1.2, 0.6, GREEN, 16); for (const s of [-1, 1]) b.drum('x', [-0.2 + s * 0.75, y + 0.45, -6.5], -0.1, 0.1, 0.45, BLACK, 14); b.rod([-0.2, y + 0.7, -7.6], [-0.2, y + 0.35, -9.2], 0.05, STEEL);
  for (let k = 0; k < 9; k++) b.rod([6.6, y + 0.15 + (k % 3) * 0.24, -5.6 + Math.floor(k / 3) * 0.27], [8.1, y + 0.15 + (k % 3) * 0.24, -5.6 + Math.floor(k / 3) * 0.27], 0.12, 0x6d5a3c, 7);
}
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
/** A net on poles over one vehicle, open towards -z and pegged down on the other sides. */
function roof(b: Shape, x: number, z: number, y: number, w: number, l: number, high: number) {
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.rod([x + s * w * 0.75, y - 0.4, z + q * l * 0.75], [x + s * w * 0.75, y + high - 0.25, z + q * l * 0.75], 0.055, 0x5f5238, 6);
  b.through(placed(x, 0, z), () => netting(b, w, l, (u, v) => { const out = Math.max(0, Math.abs(u) / w - 0.72, v / l - 0.72) / 0.28; return y + high + 0.22 * Math.sin(u * 1.3 + v * 0.8 + x) - 0.35 * Math.cos(u / w * 3) - out * (high - 0.9) * 0.9; }, 2));
}
/** Trodden ground with a ragged edge. */
function trodden(b: Shape, y: number, w: number, l: number, z0: number) {
  const edge = (k: number): P => { const a = k / 32 * Math.PI * 2, r = 1 + 0.07 * Math.sin(k * 2.7) + 0.05 * Math.sin(k * 5.3); return [Math.sin(a) * w * r, y + 0.1, z0 - Math.cos(a) * l * r]; };
  for (let k = 0; k < 32; k++) b.tri([0, y + 0.12, z0], edge(k + 1), edge(k), pick([0x7d6c4e, 0x84734f, 0x786749], k, 1));
}
/** A command post in the field: radio vans backed into the trees under nets, a tent between them, aerials among the trees, a generator, cables on the ground. It opens towards -z. */
function post(b: Shape, y: number, warm = b, hot = b) {
  trodden(b, y, 11, 5, -2);
  van(warm, -9, 1, y, 0.06); van(warm, 9, 1.4, y, -0.08);
  // Radiators of the engines that charge the batteries
  for (const [x, z, turn] of [[-9, 1, 0.06], [9, 1.4, -0.08]]) hot.through(placed(x, y, z, 0, turn), () => { hot.box(0, -3.66, 0.7, 0.85, 1.45, 0.05, BLACK, BLACK, 0); hot.box(0, -2.75, 0.5, 2.4, 2.44, 0.5, DARK, DARK, 0); });
  tent(b, 0, 2.2, y, 0.03, 4);
  roof(b, -9, 1, y, 3.9, 5.4, 4.3); roof(b, 9, 1.4, y, 3.9, 5.4, 4.2); roof(b, 0, 2.2, y, 3.9, 5.2, 3.9);
  aerial(b, -4.6, 8.5, y, 15, 3); aerial(b, 5, 9.5, y, 13, 2); aerial(b, 14, 6, y, 11, 1);
  // The generator on its trailer, and what it feeds
  hot.box(-14.6, 2, 0.95, y + 0.6, y + 1.9, 1.5, GREEN, DARK); for (const s of [-1, 1]) b.drum('x', [-14.6 + s, y + 0.42, 2], -0.12, 0.12, 0.42, BLACK, 14); hot.rod([-15, y + 1.9, 2.6], [-15, y + 2.6, 2.6], 0.07, BLACK, 8);
  for (const [p, q] of [[[-13.6, 2], [-10.3, 2]], [[-7.8, 3], [-2.4, 3]], [[7.8, 3], [2.4, 3]], [[-4.6, 8.5], [-8, 4.6]], [[5, 9.5], [8, 5]], [[14, 6], [10.3, 3.4]]]) b.rod([p[0], y + 0.15, p[1]], [q[0], y + 0.5, q[1]], 0.045, BLACK, 5);
  crates(b, 3.6, -3.4, y + 0.1, 2, 1, 2);
}
/** The same place after they have left: nets on the ground, poles, a tent without a roof, wheel marks. */
function camp(b: Shape, y: number) {
  trodden(b, y, 9, 4.5, -1.5);
  for (const [x, z, a] of [[-9, 1, 0.3], [8, 2.5, -0.5]]) b.through(placed(x, 0, z, 0, a), () => netting(b, 2.9, 3.4, (u, v) => y + 0.22 + Math.max(0, 0.7 - 0.045 * (u * u + v * v)) + 0.16 * Math.sin(u * 3.1 + v * 2.2), 1, 0.6));
  for (const s of [-1, 1]) for (const q of [-1, 1]) b.rod([s * 2.2, y, 2.4 + q * 3.2], [s * 2.2, y + 1.4 + (s > 0 ? 0 : 0.5), 2.4 + q * 3.2], 0.05, 0x5f5238, 6);
  for (const k of [0, 1, 2]) b.rod([4.4 + k * 0.25, y + 0.2, -2.5 + k * 0.3], [4.9 + k * 0.5, y + 0.22, 1.5], 0.05, 0x5f5238, 6);
  crates(b, -2, -1.6, y + 0.1, 1, 1, 1);
}

/** Bunkers, hidden bays, the command post and the camps it has left, made up for this game. The origin is the aiming point. */
export class Earthworks {
  readonly group = new THREE.Group();
  private meshes: THREE.Mesh[];
  constructor(what: Earthwork) {
    const b = new Shape(), warm = new Shape(), hot = new Shape(), y = -(what === 'crane' || what === 'shelters' ? 0 : tallOf(what === 'fullbunker' ? 'bunker' : what === 'fullbay' ? 'bay' : what));
    if (what === 'post') post(b, y, warm, hot); else if (what === 'camp') camp(b, y); else if (what === 'crane') crane(b, y); else if (what === 'shelters') shelters(b, y); else if (what === 'bay' || what === 'fullbay') bay(b, y, what === 'fullbay'); else bunker(b, y, what === 'fullbunker');
    // Nets and a deserted camp are as cool as the trees around them. The rest looks the way machines usually do.
    this.meshes = what === 'post' ? [heated(b, WARMTH.cool), heated(warm, WARMTH.warm), heated(hot, WARMTH.hot)] : [what === 'camp' ? heated(b, WARMTH.cool) : b.mesh()];
    this.group.add(...this.meshes);
    if (what === 'post') this.group.add(sparks([[-14.6, y + 2.1, 0.2], [-8.8, y + 1.3, -3]], 0xf4f4f4));
  }
  update(_time: number, dead = false) {
    for (const m of this.meshes) {
      (m.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x3a3532 : 0xffffff);
      // What is left of it has fallen in.
      m.scale.y = dead ? 0.35 : 1;
    }
  }
}
