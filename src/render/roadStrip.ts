import type { Strip } from '../sim/terrain';
import { hash2 } from '../sim/terrain';
import { BAYS, BAY_LORRIES } from '../sim/structures';
import { lorry } from './base';
import { type P, Shape, placed } from './shape';

const TAR = [0x3f4247, 0x43464b, 0x3c3f44, 0x46494e], PAINT = 0xd6d8d2, SNOW = 0xc9d2d8, GRAVEL = 0x6d6b66, NET = [0x4c573a, 0x586343, 0x434d35, 0x7d8478], CANVAS = 0x5b6347, DARK = 0x25282a, STEEL = 0x7e8485, ORANGE = 0xd8692f;

/**
 * The stretch of road on which jets land: wider pavement than the road around it, a turning place at each end, and the few lorries and
 * tents that are all it takes. The origin is the middle of the strip at the height of the pavement, and -z points along it.
 */
export function buildRoadBase(o: Strip) {
  const b = new Shape(), W = o.halfWidth, L = o.long, H = o.halfLength;
  const slab = (x0: number, x1: number, z0: number, z1: number, y: number, hex: number) => b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], hex);
  // Pavement in pieces, no two quite alike, and a bank of cleared snow down to the ground on each side
  for (let i = 0; i < 100; i++) for (let j = 0; j < 4; j++) slab(-W + j * W / 2, -W + (j + 1) * W / 2, -L + i * L / 50, -L + (i + 1) * L / 50, 0, TAR[Math.floor(hash2(i * 3, j + 11) * 4)]);
  for (const s of [-1, 1]) for (let i = 0; i < 100; i++) {
    const z0 = -L + i * L / 50, z1 = z0 + L / 50, e = s * W, g = s * (W + 5), t = s * (W + 9), d = s * (W + 16), h = 0.35 + hash2(i, s + 5) * 0.5, k = 0.35 + hash2(i + 1, s + 5) * 0.5;
    const strip = (x0: number, a0: number, a1: number, x1: number, c0: number, c1: number, hex: number) => { const q: [P, P, P, P] = [[x0, a0, z0], [x0, a1, z1], [x1, c1, z1], [x1, c0, z0]]; if (s > 0) b.quad(...q, hex); else b.quad(q[3], q[2], q[1], q[0], hex); };
    strip(e, -0.02, -0.02, g, -0.05, -0.05, GRAVEL); strip(g, -0.05, -0.05, t, h, k, SNOW); strip(t, h, k, d, -1.6, -1.6, SNOW);
  }
  // Paint: centre line, edges, thresholds and the place to touch down
  for (let z = -H + 90; z < H - 80; z += 50) slab(-0.35, 0.35, z - 11, z + 11, 0.03, PAINT);
  for (const s of [-1, 1]) slab(s * (W - 0.9) - 0.2, s * (W - 0.9) + 0.2, -H, H, 0.025, PAINT);
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) slab(s * (3 + k * 3.6) - 0.9, s * (3 + k * 3.6) + 0.9, e * (H - 22) - 14, e * (H - 22) + 14, 0.03, PAINT); slab(s * 7 - 1.6, s * 7 + 1.6, e * (H - 300) - 20, e * (H - 300) + 20, 0.03, PAINT); }
    for (let k = 0; k < 12; k++) { const x = (k % 2 ? 1 : -1) * (1.6 + hash2(k, e + 4) * 2.4), z = e * (H - 280 - hash2(k, 9) * 150); slab(x - 0.2, x + 0.2, z - 26, z + 26, 0.015, 0x2b2d31); }
    // Cones where the usable part ends
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) b.lathe('y', [s * (W + 1.5), 0, e * (H + k * 12)], [[0, 0.32], [0.45, 0.17, PAINT], [0.65, 0.1, ORANGE], [0.95, 0.03]], ORANGE, 8);
  }
  // Two bays beside the road where jets are loaded, under nets, with lorries and tents
  for (const [z, s] of BAYS) {
    const x = s * (W + 17);
    b.box(x, z, 17, -3, 0.01, 34, SNOW, TAR[1], 0);
    b.through(placed(s * (W + 27), 0, z, 0, s > 0 ? 0 : Math.PI), () => {
      for (const [lx, lz, turn, what] of BAY_LORRIES) lorry(b, lx, 0, lz, turn, what);
      // Weapon trolleys
      for (const q of [4, 9]) { b.box(-6, q, 0.7, 0.5, 0.75, 1.6, STEEL); for (const e of [-0.45, 0, 0.45]) b.drum('z', [-6 + e, 0.95, q], -1.5, 1.5, 0.1, 0xb9bcb8, 8); for (const e of [-1, 1]) for (const f of [-1, 1]) b.drum('x', [-6 + e * 0.75, 0.32, q + f], -0.08, 0.08, 0.32, DARK, 10); }
      // Camouflage net over poles
      const cols = 6, rows = 9, at = (i: number, j: number): P => { const edge = i === 0 || i === cols || j === 0 || j === rows; return [-5 + i * 2.4, edge ? 1.1 + hash2(i, j) * 0.6 : 4.3 + ((i + j) % 2 ? 0.9 : 0) + hash2(i, j + 3) * 0.4, -26 + j * 2.8]; };
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const c = NET[Math.floor(hash2(i * 7, j * 5) * 4)]; b.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), c); b.quad(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), at(i, j), 0x343b2c); }
      for (let i = 1; i < cols; i += 2) for (let j = 1; j < rows; j += 2) { const [px, py, pz] = at(i, j); b.rod([px, 0, pz], [px, py, pz], 0.05, STEEL, 5); }
      // Two tents with snow on their roofs
      for (const q of [27, 36]) { const w = 3, d = 3.6, x0 = 4; for (const e of [-1, 1]) { b.quad([x0 + e * w, -0.5, q - d], [x0 + e * w, -0.5, q + d], [x0 + e * w, 1.8, q + d], [x0 + e * w, 1.8, q - d], CANVAS); b.quad([x0 + e * w, -0.5, q + d], [x0 + e * w, -0.5, q - d], [x0 + e * w, 1.8, q - d], [x0 + e * w, 1.8, q + d], CANVAS); b.quad([x0 + e * (w + 0.3), 1.7, q - d], [x0 + e * (w + 0.3), 1.7, q + d], [x0, 3.3, q + d], [x0, 3.3, q - d], SNOW); b.quad([x0, 3.3, q - d], [x0, 3.3, q + d], [x0 + e * (w + 0.3), 1.7, q + d], [x0 + e * (w + 0.3), 1.7, q - d], SNOW); const f: [P, P, P, P] = [[x0 - w, -0.5, q + e * d], [x0 + w, -0.5, q + e * d], [x0 + w, 1.8, q + e * d], [x0 - w, 1.8, q + e * d]]; b.quad(f[0], f[1], f[2], f[3], CANVAS); b.quad(f[3], f[2], f[1], f[0], CANVAS); b.tri(f[3], f[2], [x0, 3.3, q + e * d], CANVAS); b.tri(f[2], f[3], [x0, 3.3, q + e * d], CANVAS); } }
    });
  }
  // Lamps along the edge, and a windsock
  for (let z = -H; z <= H; z += 100) for (const s of [-1, 1]) b.lathe('y', [s * (W + 2), -0.02, z], [[0, 0.2, DARK], [0.25, 0.16, 0xffe2a0], [0.4, 0]], DARK, 6);
  b.rod([W + 13, -1, 200], [W + 13, 6, 200], 0.07, STEEL, 6);
  b.through(placed(W + 13, 5.8, 200, 0.18, 1.2), () => b.lathe('z', [0, 0, 0], [[0.1, 0.55, ORANGE], [1, 0.48, PAINT], [1.9, 0.42, ORANGE], [2.8, 0.35, PAINT], [3.6, 0.3]], PAINT, 12));
  const mesh = b.mesh();
  mesh.position.set(o.x, o.elevation, o.z);
  mesh.rotation.y = -o.lie;
  mesh.name = 'road base';
  return mesh;
}
