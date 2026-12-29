import * as THREE from 'three';
import { PLAN, FIELD_LEVELS } from '../sim/airfield';
import { groundHeight, hash2 } from '../sim/terrain';
import { TOWER_AIM } from '../sim/solid';
import { type P, Shape, placed } from './shape';

const TARMAC = [0x474a4e, 0x4a4d51, 0x44474b], SLAB = [0x7d7c75, 0x82817a, 0x787770, 0x86857d], WHITE = 0xc9ccc6, OLIVE = 0x5a6442, STEEL = 0x7e8485, SOIL = 0x6f6446, DARK = 0x2a2d2b, CONCRETE = 0x8f8c82;
export interface Place { x: number; z: number; /** Radians clockwise from north, along the runway. */ lie: number }
/** How high the pavement lies above the ground that is drawn. */
export const PAVED = 0.6;

/** Tanks behind earth walls. The origin is 3 m above the ground. */
export class FuelStore {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh;
  constructor() {
    const b = new Shape(), y = -3;
    for (const x of [-9, 0, 9]) {
      b.lathe('x', [x, y + 1.9, 0], [[-3.6, 0], [-3.4, 0.9], [-3, 1.35], [3, 1.35], [3.4, 0.9], [3.6, 0]], x ? 0x8d9391 : 0x9a9f9b, 20);
      for (const e of [-2, 2]) b.box(x + e, 0, 0.18, y - 1, y + 0.9, 1.1, CONCRETE);
      b.drum('y', [x, y, 0], 3.2, 3.5, 0.3, STEEL, 12); b.rod([x, y + 0.6, 1.2], [x, y + 0.6, 4], 0.09, STEEL, 6);
    }
    b.rod([-9, y + 0.6, 4], [9, y + 0.6, 4], 0.11, STEEL, 6); b.box(4.5, 4.4, 0.7, y - 1, y + 1.3, 0.5, OLIVE);
    // Earth walls on three sides
    const wall = (x0: number, z0: number, x1: number, z1: number) => { const l = Math.hypot(x1 - x0, z1 - z0) / 2; b.through(placed((x0 + x1) / 2, y, (z0 + z1) / 2, 0, Math.atan2(x1 - x0, z1 - z0)), () => { for (const s of [-1, 1]) b.quad([s * 2.2, -1.2, -l], [s * 0.5, 1.9, -l], [s * 0.5, 1.9, l], [s * 2.2, -1.2, l], 0x6d7a45); b.quad([-0.5, 1.9, -l], [-0.5, 1.9, l], [0.5, 1.9, l], [0.5, 1.9, -l], 0x77844c); for (const e of [-1, 1]) b.quad([-2.2, -1.2, e * l], [2.2, -1.2, e * l], [0.5, 1.9, e * l], [-0.5, 1.9, e * l], SOIL); }); };
    wall(-16, -6, 16, -6); wall(-16, -7, -16, 8); wall(16, -7, 16, 8);
    this.mesh = b.mesh();
    this.group.add(this.mesh);
  }
  update(_time: number, dead = false) { (this.mesh.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x2f2a26 : 0xffffff); this.mesh.scale.y = dead ? 0.7 : 1; this.mesh.position.y = dead ? -0.9 : 0; }
}

/** The control tower of an enemy airfield. The origin is the glass cab. Rounds wreck the cab; a bomb brings all of it down. */
export class Watchtower {
  readonly group = new THREE.Group();
  private readonly foot: THREE.Mesh;
  private readonly cab: THREE.Mesh;
  private readonly wrecked: THREE.Mesh;
  private readonly heap: THREE.Mesh;
  constructor() {
    const y = -TOWER_AIM, foot = new Shape(), cab = new Shape(), bones = new Shape(), heap = new Shape(), rnd = (i: number, k: number) => hash2(i * 7 + 3, k * 13 + 5), SOOT = 0x2b2724;
    foot.box(0, 0, 7, y - 1, y + 6, 5, 0xa8a596, 0x6c6a62); foot.box(0, 0, 3, y + 6, y + 13, 3, 0xb0ad9e);
    for (const e of [-1, 1]) foot.panes([-5.5, e * 5.05], [5.5, e * 5.05], y + 2, y + 3.6, 7, 0x2d383c);
    for (const h of [7.4, 9.8]) for (const e of [-1, 1]) foot.panes([-2, e * 3.04], [2, e * 3.04], y + h, y + h + 1.1, 2, 0x2d383c);
    const slab = [[-0.4, 0], [-0.4, 4.4], [0, 4.4], [0, 0]] as [number, number][];
    foot.lathe('y', [0, y + 13, 0], slab, 0x8f8c82, 16);
    // Glass between posts, a flat roof that stands out, aerials
    cab.lathe('y', [0, y + 13, 0], [[0, 3.5], [0.8, 3.6, 0x39474c], [2.6, 4.1, 0x6c6a62], [2.6, 4.7], [2.95, 4.7], [3.1, 0]], 0xb0ad9e, 16);
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, s = Math.sin(a), c = Math.cos(a); cab.rod([s * 3.65, y + 13.8, c * 3.65], [s * 4.15, y + 15.6, c * 4.15], 0.1, 0xd9d6cb, 6); }
    cab.rod([0, y + 16, 0], [0, y + 22, 0], 0.08, STEEL, 5); cab.rod([1.6, y + 16, 1], [1.6, y + 19, 1], 0.05, STEEL, 5);
    // Without its glass: burnt posts, the roof fallen in on one side, a parapet full of gaps
    for (let k = 0; k < 16; k++) { const p = (n: number, r: number, h: number): P => [Math.sin(n * Math.PI / 8) * r, y + 13 + h, Math.cos(n * Math.PI / 8) * r], h = 0.15 + 0.75 * rnd(k, 1); bones.quad(p(k, 3.5, 0), p(k + 1, 3.5, 0), p(k + 1, 3.55, 0.15 + 0.75 * rnd(k + 1, 1)), p(k, 3.55, h), k % 3 ? SOOT : 0x5d5850); if (k % 2 && rnd(k, 2) > 0.25) bones.rod(p(k, 3.6, 0), p(k, 3.7 + rnd(k, 3) * 0.7, 1 + rnd(k, 4) * 1.6), 0.1, SOOT, 6); }
    bones.through(placed(0.7, y + 14.3, 0.3, 0.3, 0.4, -0.34), () => bones.lathe('y', [0, 0, 0], [[-0.15, 0], [-0.15, 4.3], [0.15, 4.3], [0.2, 0]], 0x39342f, 11)); bones.rod([1, y + 14.6, 0], [4.8, y + 13.6, 3.4], 0.08, STEEL, 5);
    for (let i = 0; i < 26; i++) { const a = rnd(i, 5) * 6.28, r = 7.6 + rnd(i, 6) * 5, w = 0.2 + rnd(i, 7) * 0.5; bones.box(Math.sin(a) * r, Math.cos(a) * r, w, y - 0.3, y + w, w * 0.8, i % 3 ? 0x7d7a70 : SOOT); }
    // After a bomb: broken walls around a mound of rubble
    for (const [x, z, w, d, h] of [[-6.6, 0, 0.4, 5, 3.4], [6.6, -1.5, 0.4, 3.4, 2], [-2, 4.7, 5, 0.35, 2.6], [3, -4.7, 3.8, 0.35, 1.5]]) heap.box(x, z, w, y - 1, y + h, d, 0x6f6b62, SOOT);
    for (let i = 0; i < 90; i++) { const a = rnd(i, 8) * 6.28, r = 9 * rnd(i, 9) ** 0.7, w = 0.4 + rnd(i, 10) * 1.3, top = Math.max(0.3, 3.4 * (1 - r / 9)) * (0.6 + 0.5 * rnd(i, 11)); heap.through(placed(Math.sin(a) * r, y + top - w * 0.4, Math.cos(a) * r, rnd(i, 12) * 0.7, a, rnd(i, 13) * 0.7), () => heap.box(0, 0, w, -0.5 - top * 0.4, w * 0.5, w * 0.7, [0x7d7a70, 0x67635a, 0x4a4640, SOOT][i % 4])); }
    this.foot = foot.mesh(); this.cab = cab.mesh(); this.wrecked = bones.mesh(); this.heap = heap.mesh();
    this.group.add(this.foot, this.cab, this.wrecked, this.heap);
    this.update(0);
  }
  /** `down`: a bomb has brought it down, not only wrecked the cab. */
  update(_time: number, dead = false, _still = false, _empty = false, _wheels = false, _left?: number, down = false) {
    this.foot.visible = !(dead && down); this.cab.visible = !dead; this.wrecked.visible = dead && !down; this.heap.visible = dead && down;
    (this.foot.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0xa39a90 : 0xffffff);
  }
}

/**
 * The runway, taxiway, apron and buildings of an invented airfield, laid over the ground there. Metres along the runway from its
 * middle, and to the side, as in the simulation.
 */
export function buildField(o: Place) {
  const b = new Shape(), s = Math.sin(o.lie), c = Math.cos(o.lie), base = groundHeight(o.x, o.z), { long, wide, taxi, apron } = PLAN;
  const at = (a: number, r: number, up: number): P => { const x = a * s + r * c, z = -a * c + r * s; return [x, groundHeight(o.x + x, o.z + z) - base + up, z]; };
  /** Paved ground in pieces small enough to follow the slope. */
  const pave = (a0: number, a1: number, r0: number, r1: number, tones: number[], up = PAVED, size = 15) => {
    const n = Math.max(1, Math.ceil((a1 - a0) / size)), m = Math.max(1, Math.ceil((r1 - r0) / size)), A = (i: number) => a0 + (a1 - a0) * i / n, R = (j: number) => r0 + (r1 - r0) * j / m;
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) b.quad(at(A(i), R(j), up), at(A(i), R(j + 1), up), at(A(i + 1), R(j + 1), up), at(A(i + 1), R(j), up), tones[Math.floor(hash2(i + a0, j + r0) * tones.length)]);
  };
  const half = long / 2, side = wide / 2, row = Math.max(...Object.values(FIELD_LEVELS).map(l => l.parked + l.mock)) * apron.gap / 2 + 20;
  pave(-half, half, -side, side, TARMAC); pave(-half, half, taxi - 9, taxi + 9, TARMAC);
  for (const a of [-half + 15, 0, half - 15]) pave(a - 11, a + 11, side, taxi - 9, TARMAC);
  pave(-row, row, apron.side - apron.deep / 2 - 14, apron.side + apron.deep / 2, SLAB); pave(-60, 60, taxi + 9, apron.side - apron.deep / 2 - 14, TARMAC);
  // Paint: centre line, thresholds, edges, a line to each parking place
  const mark = PAVED + 0.12;
  for (let a = -half + 120; a < half - 120; a += 60) pave(a, a + 30, -0.5, 0.5, [WHITE], mark);
  for (const e of [-1, 1]) { for (let k = 0; k < 4; k++) for (const w of [-1, 1]) { const r = w * (4 + k * 4.5); pave(Math.min(e * (half - 12), e * (half - 42)), Math.max(e * (half - 12), e * (half - 42)), r - 1, r + 1, [WHITE], mark); } pave(-half, half, e * (side - 1.2) - 0.4, e * (side - 1.2) + 0.4, [WHITE], mark, 30); }
  pave(-half, half, taxi - 0.2, taxi + 0.2, [0xb9983c], mark, 30);
  // Tyre marks where they touch down
  for (const e of [-1, 1]) for (let k = 0; k < 14; k++) { const a = e * (half - 260 - hash2(k, e + 4) * 160), r = (k % 2 ? 1 : -1) * (2 + hash2(k, 9) * 3); pave(a - 28, a + 28, r - 0.25, r + 0.25, [0x33353a], PAVED + 0.06, 28); }
  /** Draw something in its own frame, at a place on the field: -z looks towards the runway. */
  const stand = (a: number, r: number, draw: () => void, turn = 0, up = 0) => { const [x, y, z] = at(a, r, up); b.through(placed(x, y, z, 0, -(o.lie - Math.PI / 2) + turn), draw); };
  // Two arched shelters, sheds, blast walls, and lorries that serve the jets
  for (const a of [-row - 60, row + 60]) stand(a, apron.side + 20, () => {
    const n = 12, q = (k: number, z: number, r = 1): P => [-Math.cos(Math.PI * k / n) * 13 * r, Math.sin(Math.PI * k / n) * 8.5 * r - 0.3, z];
    for (let k = 0; k < n; k++) { for (let i = 0; i < 6; i++) b.quad(q(k, -14 + i * 5), q(k + 1, -14 + i * 5), q(k + 1, -9 + i * 5), q(k, -9 + i * 5), (k + i) % 3 ? 0x6b7550 : 0x747e58); b.quad(q(k, -14), q(k + 1, -14), q(k + 1, -14, 0.88), q(k, -14, 0.88), CONCRETE); b.quad(q(k, -14, 0.88), q(k + 1, -14, 0.88), q(k + 1, 16, 0.88), q(k, 16, 0.88), 0x3b3d38); b.tri([0, -0.3, 16], q(k, 16), q(k + 1, 16), 0x5d6547); }
  });
  // The control tower is a target of its own: see `Watchtower`.
  for (const [a, r, w, d] of PLAN.sheds) stand(a, r, () => { b.box(0, 0, w, -1.5, 4.2, d, 0x96907c, 0x6b5a4a, 0); for (const e of [-1, 1]) b.quad([e * (w + 0.6), 4.1, -d - 0.6], [e * (w + 0.6), 4.1, d + 0.6], [0, 6.6, d + 0.6], [0, 6.6, -d - 0.6], 0x74604c); for (const e of [-1, 1]) b.tri([-w, 4.2, e * d], [w, 4.2, e * d], [0, 6.6, e * d], 0x96907c); });
  // One lorry waits behind the apron for each second place
  for (let k = -3; k < 3; k++) stand(k * apron.gap + 34, apron.side + 34, () => {
    b.box(0, -3.1, 1.2, 0.5, 2.6, 1, OLIVE, 0x4f5a3a); b.quad([-1.05, 1.6, -4.12], [1.05, 1.6, -4.12], [1.05, 2.4, -4.12], [-1.05, 2.4, -4.12], 0x232b2e);
    b.box(0, 0.9, 1.15, 0.7, 1, 3, DARK); b.lathe('z', [0, 1.9, 0], [[-1.8, 0], [-1.8, 1.05], [3.7, 1.05], [3.7, 0]], 0x6b7358, 16);
    for (const z of [-3, 1.4, 2.8]) for (const e of [-1, 1]) b.drum('x', [e * 1.1, 0.5, z], -0.16, 0.16, 0.5, 0x1c1d1f, 14);
  }, k * 0.4, PAVED);
  // Lamps along the runway
  for (let a = -half; a <= half; a += 100) for (const e of [-1, 1]) { const [x, y, z] = at(a, e * (side + 2), PAVED); b.lathe('y', [x, y, z], [[0, 0.3, DARK], [0.3, 0.25, 0xffe2a0], [0.6, 0]], DARK, 6); }
  const mesh = b.mesh(), group = new THREE.Group();
  (mesh.material as THREE.Material).polygonOffset = true; (mesh.material as THREE.Material).polygonOffsetFactor = -1; (mesh.material as THREE.Material).polygonOffsetUnits = -1;
  group.add(mesh);
  group.userData.base = base;
  return group;
}
/** No tree stands on the airfield. */
export const cleared = (o: Place) => { const s = Math.sin(o.lie), c = Math.cos(o.lie); return Array.from({ length: 13 }, (_, i) => (i - 6) * 170).flatMap(a => [[a, 0, 130], [a, 190, 190]].map(([a, r, w]) => ({ x: o.x + a * s + r * c, z: o.z - a * c + r * s, r: w }))); };
