import * as THREE from 'three';
import { SHELTER } from '../sim/shelter';
import { region } from '../sim/terrain';
import { solid } from './light';
import { type P, Shape, placed } from './shape';
import { storeMesh } from './stores';
import type { Store } from '../sim/loadout';

const CONCRETE = 0x8d8b84, STEEL = 0x7c8791, DARK = 0x24292d, FRAME = 0x59636a, YELLOW = 0xd8b34a, RED = 0xa63c2e, OLIVE = 0x55603f, WHITE = 0xe4e1d6;
const CLAD = [0x66736a, 0x616e66, 0x6b786e];
/** What a shelter measures inside. The jet stands at the middle with its nose towards -z. */
export interface Inside { wide: number; high: number; door: { wide: number; high: number }; }
export const OURS: Inside = { wide: SHELTER.wide, high: SHELTER.high, door: SHELTER.door };
export const FRONT = -SHELTER.front, BACK = -SHELTER.back;
/** Where the rows of lamps hang, from the tail of the jet to its nose. */
export const ROWS = [6, 2, -2, -6, -10];
type Arc = (t: number) => [number, number];
const over = ({ wide, high }: Inside): Arc => t => { const a = Math.PI * t; return [-Math.cos(a) * wide, Math.sin(a) ** 0.75 * high]; };

/** An upright wall under an arch, with a square opening for the door, or without one. `ahead`: you see it from the front. A wall that faces the wrong way gets striped shadows. */
function gable(b: Shape, arc: Arc, n: number, z: number, door: { wide: number; high: number } | null, hue: (k: number) => number, ahead = false) {
  const wide = door?.wide ?? 0;
  for (let k = 0; k < n; k++) {
    const [x0, y0] = arc(k / n), [x1, y1] = arc((k + 1) / n), y = (x: number) => y0 + (y1 - y0) * (x - x0) / (x1 - x0), stops = [x0, ...[-wide, wide].filter(q => q > x0 && q < x1), x1];
    for (let i = 1; i < stops.length; i++) { const a = stops[i - 1], c = stops[i], foot = door && Math.abs(a + c) / 2 < wide ? door.high : 0; if (c - a > 1e-6) { const q: [P, P, P, P] = [[a, foot, z], [c, foot, z], [c, Math.max(foot, y(c)), z], [a, Math.max(foot, y(a)), z]]; if (ahead) q.reverse(); b.quad(...q, hue(k)); } }
  }
}
function stripes(b: Shape, at: (u: number, v: number) => P, long: number) { for (let k = 0; k < Math.round(long / 0.3); k++) { const u = k * 0.3, hue = k % 2 ? DARK : YELLOW; b.quad(at(u, 0), at(u + 0.3, 0), at(u + 0.45, 1), at(u + 0.15, 1), hue); } }

/** Everything in the shelter that never moves. */
export function room(m: Inside = OURS, chocks = true) {
  const b = new Shape(), n = 28, { wide: WIDE, door: DOOR } = m, arch = over(m), clad = (k: number) => CLAD[(k + 1) % 3];
  // The floor ends in the doorway: the ground outside begins there at the same height, and two surfaces in one place flicker.
  for (let i = 0; i < 7; i++) for (let j = 0; j < 13; j++) { const x = -WIDE + i * WIDE * 2 / 7, z = FRONT + j * 2.7, to = Math.min(z + 2.67, BACK), w = WIDE / 7 - 0.015; b.quad([x, 0, z], [x, 0, to], [x + 2 * w, 0, to], [x + 2 * w, 0, z], [0x77766f, 0x7b7a73, 0x73726c][(i * 5 + j * 3) % 3]); }
  b.quad([-WIDE, -0.02, FRONT], [-WIDE, -0.02, BACK], [WIDE, -0.02, BACK], [WIDE, -0.02, FRONT], 0x55544f);
  // Lines for the wheels, and the outline nobody walks into while the engine runs
  b.quad([-0.08, 0.006, FRONT], [-0.08, 0.006, BACK], [0.08, 0.006, BACK], [0.08, 0.006, FRONT], YELLOW);
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) { const z = -9 + k * 1.6; b.quad([s * 5.2 - 0.06, 0.006, z], [s * 5.2 - 0.06, 0.006, z + 0.9], [s * 5.2 + 0.06, 0.006, z + 0.9], [s * 5.2 + 0.06, 0.006, z], WHITE); }
  // Old stains under the engine and the wheels
  for (const [x, z, r] of [[0.3, 4.6, 0.7], [-0.5, 5.6, 0.45], [1.5, 1.7, 0.35], [-1.4, 0.9, 0.3], [0.2, -3.6, 0.3]]) for (let k = 0; k < 12; k++) { const p = (q: number): P => { const a = q * Math.PI / 6, w = r * (0.8 + 0.25 * Math.sin(q % 12 * 2.4 + x * 9)); return [x + Math.cos(a) * w, 0.004, z + Math.sin(a) * w]; }; b.tri([x, 0.004, z], p(k + 1), p(k), 0x5f5e58); }
  // Ribbed steel arch with frames
  for (let k = 0; k < n; k++) {
    const [x0, y0] = arch(k / n), [x1, y1] = arch((k + 1) / n), l = Math.hypot(x0 + x1, y0 + y1) / 2, ix = -(x0 + x1) / 2 / l * 0.07, iy = -(y0 + y1) / 2 / l * 0.07, mx = (x0 + x1) / 2 + ix, my = (y0 + y1) / 2 + iy;
    b.quad([x0, y0, FRONT], [mx, my, FRONT], [mx, my, BACK], [x0, y0, BACK], CLAD[k % 3]); b.quad([mx, my, FRONT], [x1, y1, FRONT], [x1, y1, BACK], [mx, my, BACK], CLAD[k % 3]);
    for (let z = -22.5; z < BACK; z += 3) b.rod([x0 * 0.985, y0 * 0.985, z], [x1 * 0.985, y1 * 0.985, z], 0.09, FRAME, 6);
  }
  for (const t of [0.24, 0.38, 0.62, 0.76]) { const [x, y] = arch(t); b.rod([x * 0.975, y * 0.975, FRONT], [x * 0.975, y * 0.975, BACK], 0.05, FRAME, 6); }
  for (const s of [-1, 1]) b.box(s * (WIDE - 0.15), (FRONT + BACK) / 2, 0.25, 0, 0.9, (BACK - FRONT) / 2, CONCRETE, undefined, 0);
  // The wall with the doorway: hazard stripes round it.
  const end = () => {
    gable(b, arch, n, BACK, DOOR, clad);
    for (const s of [-1, 1]) { b.box(s * (DOOR.wide + 0.2), BACK - 0.05, 0.24, 0, DOOR.high + 0.45, 0.12, DARK, undefined, 0); stripes(b, (u, v) => [s * (DOOR.wide + v * 0.36 + 0.02), u, BACK - 0.19], DOOR.high); }
    b.box(0, BACK - 0.05, DOOR.wide + 0.44, DOOR.high, DOOR.high + 0.45, 0.12, DARK, undefined, 0); stripes(b, (u, v) => [u - DOOR.wide, DOOR.high + 0.04 + v * 0.36, BACK - 0.19], DOOR.wide * 2 - 0.3);
  };
  // The back is shut: upright ribs, a small steel door, and behind the engine two leaves over the way out for its blast
  gable(b, arch, n, BACK, null, clad);
  for (let x = -8; x <= 8; x += 2) { const y = m.high * (1 - (x / WIDE) ** 2) ** 0.375; b.box(x, BACK - 0.08, 0.07, 0, y - 0.05, 0.08, FRAME, undefined, 0); }
  b.box(0, BACK - 0.2, 2.75, 0.55, 4.75, 0.06, DARK, undefined, 0);
  for (const s of [-1, 1]) { for (let k = 0; k < 9; k++) b.box(s * 1.3, BACK - 0.3, 1.24, 0.7 + k * 0.44, 1.08 + k * 0.44, 0.05, k % 2 ? STEEL : 0x74808a, undefined, 0); for (const y of [1.2, 4.1]) b.rod([s * 2.6, y - 0.2, BACK - 0.36], [s * 2.6, y + 0.2, BACK - 0.36], 0.07, FRAME, 8); b.box(s * 0.12, BACK - 0.4, 0.04, 2.2, 3, 0.05, YELLOW); }
  stripes(b, (u, v) => [u - 2.7, 4.8 + v * 0.3, BACK - 0.24], 5.4); for (let k = 0; k < 7; k++) b.box(0, BACK - 0.27, 2.6 - k * 0.12, 0.05 + k * 0.07, 0.12 + k * 0.07, 0.1 + (6 - k) * 0.05, CONCRETE, undefined, 0);
  b.box(-4.6, BACK - 0.14, 0.5, 0, 2.1, 0.05, 0x4f5b54, undefined, 0); b.box(-4.23, BACK - 0.21, 0.05, 0.95, 1.08, 0.04, STEEL); b.box(-4.6, BACK - 0.2, 0.3, 2.25, 2.45, 0.03, 0x3f8f5a, undefined, 0);
  b.through(placed(0, 0, FRONT + BACK, 0, Math.PI), end);
  // Cable trays
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) { const y = 1.5 + k * 0.09; b.rod([s * (WIDE - 0.6), y, FRONT], [s * (WIDE - 0.6), y, BACK], 0.022, k ? DARK : RED, 5); }
    // Weapons waiting on a rack
    for (const z of [5.6, 7.6]) for (const q of [6.6, 7.7]) { b.rod([s * q, 0, z], [s * q, 1.75, z], 0.04, FRAME, 6); for (const h of [0.55, 1.15]) b.rod([s * 6.5, h, z], [s * 7.8, h, z], 0.03, FRAME, 6); }
  }
  // Tool cabinets on the right wall, a workbench, a board with papers, fire extinguishers
  for (const [x, z, hue] of [[7.5, 2.2, RED], [7.5, 0.9, 0x3d5a73]] as const) { b.box(x, z, 0.35, 0.12, 1.25, 0.55, hue); for (let k = 0; k < 6; k++) { b.box(x - 0.36, z, 0.012, 0.22 + k * 0.17, 0.35 + k * 0.17, 0.5, hue, undefined, 0); b.box(x - 0.39, z, 0.012, 0.3 + k * 0.17, 0.32 + k * 0.17, 0.3, STEEL, undefined, 0); } for (const q of [-0.45, 0.45]) b.drum('x', [x, 0.07, z + q], -0.25, 0.25, 0.07, DARK, 10); }
  b.box(7.2, 9.9, 1.1, 0.85, 0.95, 0.4, 0x8a6f48); for (const q of [6.3, 8.1]) b.box(q, 9.9, 0.05, 0, 0.85, 0.35, FRAME); b.box(7.1, 9.95, 0.25, 0.95, 1.2, 0.18, 0x3d5a73); b.box(7.7, 9.9, 0.12, 0.95, 1.12, 0.12, YELLOW);
  b.box(7.1, 10.4, 0.8, 1.6, 2.5, 0.03, 0x7a6243, undefined, 0); for (let k = 0; k < 7; k++) b.box(6.55 + (k % 4) * 0.36, 10.36, 0.13, 1.68 + (k > 3 ? 0.44 : 0), 2.02 + (k > 3 ? 0.42 : 0), 0.01, [WHITE, 0xcfd8dc, 0xe5d9a8][k % 3], undefined, 0);
  for (const x of [-6.35, 6.0]) { b.lathe('y', [x, 0, 10.1], [[0.05, 0], [0.05, 0.11], [0.62, 0.11], [0.7, 0.05, DARK], [0.78, 0.05], [0.78, 0]], RED, 14); b.box(x, 10.38, 0.16, 1.3, 1.62, 0.02, RED, undefined, 0); }
  // Lamps under the roof, chocks, crates
  for (const x of [-3.6, 3.6]) for (let z = -10; z < 10; z += 4) { const y = 6.05; b.box(x, z, 0.16, y, y + 0.12, 0.95, FRAME, undefined, 0); for (const q of [-0.8, 0.8]) b.rod([x, y + 0.1, z + q], [x, y + 0.75, z + q], 0.012, DARK, 4); }
  if (chocks) for (const s of [-1, 1]) for (const q of [-0.47, 0.47]) b.box(s * 1.42, 1.3 + q, 0.2, 0, 0.17, 0.09, YELLOW);
  for (const [x, z, y] of [[-7.4, 8.9, 0], [-6.7, 9.2, 0], [-7.2, 9, 0.56]]) b.box(x, z, 0.33, y, y + 0.55, 0.42, OLIVE);
  const g = new THREE.Group(), rows: THREE.Mesh[] = [];
  for (const z of ROWS) { const glow = new Shape(); for (const x of [-3.6, 3.6]) glow.box(x, z, 0.12, 6.03, 6.05, 0.9, 0xfff3d8, undefined, 0); rows.push(glow.mesh(true)); }
  g.add(solid(b.mesh()), ...rows); g.userData.rows = rows;
  for (const [w, x, h, z] of [['ir', 7.0, 0.72, 6.6], ['rdr', 7.4, 1.35, 6.6], ['ag', -7.0, 0.72, 6.6], ['gbu', -7.3, 1.42, 6.6]] as [Store, number, number, number][]) { const m = solid(storeMesh(w)); m.position.set(x, h, z); g.add(m); }
  return g;
}

/** Half a leaf. Together they are wider than the opening, so no daylight comes past the edges. */
const LEAF = (SHELTER.door.wide + 0.8) / 4;
/** The doors: two leaves to each side on two rails, which slide behind each other. Each has its outside, and its inside that the lamps light. */
export class Doors {
  readonly group = new THREE.Group();
  readonly insides: THREE.Mesh[] = [];
  private leaves: { part: THREE.Group; shut: number; way: number }[] = [];
  constructor(shut = 0) {
    const { wide, high } = SHELTER.door, half = LEAF;
    for (const s of [-1, 1]) for (const k of [0, 1]) {
      const part = new THREE.Group(); part.position.z = FRONT - SHELTER.thick - 0.18 - k * 0.32;
      part.add(leaf(new Shape(), half, high, k, -1).mesh()); const inside = leaf(new Shape(), half, high, k, 1).mesh(); part.add(inside); this.insides.push(inside);
      this.leaves.push({ part, shut: s * half * (k ? 3 : 1), way: s * (k ? wide - 2 * half : wide) }); this.group.add(part);
    }
    this.open(shut);
  }
  /** From 0, shut, to 1. */
  open(k: number) { for (const l of this.leaves) l.part.position.x = l.shut + l.way * k; }
}
/** One side of a leaf, `side` -1 the outside: a frame, a sheet with cross ribs, and wheels on the rail. */
function leaf(b: Shape, half: number, high: number, k: number, side: number) {
  const z = side * 0.06, out = side * 0.05;
  b.box(0, z, half + 0.03, 0.06, high + 0.4, 0.05, k ? 0x6f7f74 : 0x67766c, undefined, 0);
  for (const q of [-1, 0, 1]) b.box(q * (half - 0.08), z + out, 0.07, 0.06, high + 0.4, 0.05, FRAME, undefined, 0);
  for (const y of [0.1, 1.45, 2.8, 4.15, high - 0.02]) b.box(0, z + out, half, y, y + 0.13, 0.05, FRAME, undefined, 0);
  if (side < 0) for (let i = 0; i < 6; i++) b.box(-half + (i + 0.5) * half / 3, z + out * 2.1, half / 6 - 0.02, 0.35, 0.75, 0.01, i % 2 ? DARK : YELLOW, undefined, 0);
  for (const q of [-0.7, 0.7]) b.drum('z', [q * half, 0.08, z], -0.05, 0.05, 0.08, DARK, 10);
  return b;
}

/** A shelter from outside: concrete front, earth and grass over the arch, and a slope behind. Turned west like the jet in it. The earth can go into a shape of its own. */
export function mound(b: Shape, x: number, y: number, z: number, number: number, turn = Math.PI / 2, soil = b) {
  const green = region.winter ? [0xdfe4ec, 0xd3daea] : [0x5d7440, 0x546b3f, 0x66753f], n = 18, f = FRONT - SHELTER.thick, back = BACK + 1.4, { wide, high } = SHELTER.door;
  const arc = (r: number, h: number): Arc => t => { const a = Math.PI * t; return [-Math.cos(a) * r, Math.sin(a) ** 0.8 * h]; }, face = arc(15, 9.8), at = placed(x, y, z, 0, turn);
  soil.through(at, () => {
    for (let k = 0; k < n; k++) {
      const p = (i: number, z: number, r: number, h: number): P => { const [q, up] = arc(r, h)(i / n); return [q, up - 0.2, z]; }, L = (back - f) / 8;
      for (let i = 0; i < 8; i++) { const r = (j: number) => 15.4 - j * 0.1, h = (j: number) => 10.1 - j * 0.1; soil.quad(p(k, f + 0.5 + i * L, r(i), h(i)), p(k, f + 0.5 + (i + 1) * L, r(i + 1), h(i + 1)), p(k + 1, f + 0.5 + (i + 1) * L, r(i + 1), h(i + 1)), p(k + 1, f + 0.5 + i * L, r(i), h(i)), green[(k * 3 + i * 5) % green.length]); }
      soil.quad(p(k, back + 0.5, 14.6, 9.3), p(k, back + 8, 9, 0.2), p(k + 1, back + 8, 9, 0.2), p(k + 1, back + 0.5, 14.6, 9.3), green[k % green.length]);
    }
  });
  b.through(at, () => {
    // The thick edge of the concrete stands out of the earth
    for (let k = 0; k < n; k++) {
      const [x0, y0] = face(k / n), [x1, y1] = face((k + 1) / n), g = 1.045; b.quad([x0 * g, y0 * g, f + 0.9], [x1 * g, y1 * g, f + 0.9], [x1 * g, y1 * g, f], [x0 * g, y0 * g, f], 0x7f7d76); b.quad([x0 * g, y0 * g, f], [x1 * g, y1 * g, f], [x1, y1, f], [x0, y0, f], 0x9a978e);
    }
    gable(b, face, n, f, SHELTER.door, () => CONCRETE, true);
    for (const s of [-1, 1]) {
      { const q: [P, P, P, P] = [[s * wide, 0, f], [s * wide, 0, FRONT], [s * wide, high, FRONT], [s * wide, high, f]]; if (s < 0) q.reverse(); b.quad(...q, 0x7f7d76); }
      for (let k = 0; k < 5; k++) b.box(s * 11.6, f - 0.05, 0.45, k * 0.7, 0.35 + k * 0.7, 0.05, YELLOW, undefined, 0);
      b.box(s * 11.6, f - 0.3, 0.12, 0, high + 0.7, 0.3, FRAME, undefined, 0);
    }
    b.quad([-wide, high, f], [wide, high, f], [wide, high, FRONT], [-wide, high, FRONT], 0x7f7d76);
    // Rails above and in the ground, a lamp, and as many bars as its number
    b.box(0, f - 0.36, 11.6, high + 0.14, high + 0.6, 0.36, FRAME); b.box(0, f - 0.36, 11.6, 0.02, 0.06, 0.3, 0x55585c, undefined, 0);
    for (let i = 0; i < number; i++) b.box((i - (number - 1) / 2) * 0.7, f - 0.05, 0.16, high + 1.1, high + 2.4, 0.05, WHITE, undefined, 0);
    for (const s of [-1, 1]) { b.rod([s * 4, high + 1.5, f], [s * 4, high + 1.7, f - 1], 0.05, FRAME, 5); b.box(s * 4, f - 1.1, 0.35, high + 1.55, high + 1.7, 0.2, DARK); }
    b.lathe('y', [2, 8.7, 3], [[0, 0.5], [1.4, 0.5, DARK], [1.5, 0.8], [1.8, 0.7], [1.9, 0]], CONCRETE, 12);
  });
}

/** The paving from the doors down to the taxiway. It belongs to the ground, and faces up like all of it: from below it would get striped shadows. */
export function apron(b: Shape, x: number, y: number, z: number, thin: number) {
  const f = FRONT - SHELTER.thick;
  b.through(placed(x, y, z, 0, Math.PI / 2), () => {
    const h = 0.26 * thin, line = 0.36 * thin, far = f - 41; b.quad([-12, h, FRONT], [12, h, FRONT], [7, h, far], [-7, h, far], 0x565962); b.quad([-0.22, line, FRONT], [0.22, line, FRONT], [0.22, line, far - 11], [-0.22, line, far - 11], 0xc9a33a);
  });
}

/** Light a mesh by the lamps of the shelter once and for all: it looks the same at noon and at night, and costs the world outside no lamps. */
function bake(m: THREE.Mesh, at = new THREE.Vector3()) {
  const g = m.geometry, p = g.getAttribute('position'), n = g.getAttribute('normal'), c = g.getAttribute('color'), v = new THREE.Vector3(), w = new THREE.Vector3(), l = new THREE.Vector3();
  m.updateMatrix();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrix).add(at); w.fromBufferAttribute(n, i).transformDirection(m.matrix);
    let light = 0.2;
    for (const z of [-18, -14, ...ROWS]) for (const x of [-3.6, 3.6]) { l.set(x, 5.9, z).sub(v); const d = l.lengthSq(); light += 3.1 * (0.25 + 0.75 * Math.abs(l.normalize().dot(w))) / (d + 9); }
    c.setXYZ(i, c.getX(i) * light, c.getY(i) * light * 0.96, c.getZ(i) * light * 0.86);
  }
  (m.material as THREE.Material).dispose(); m.material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
}
const LAMPS = { go: 0x59e08a, slow: 0xffb43c, stop: 0xff4a3a } as const;
let hall: THREE.Group | null = null;
/** The room behind the doors, lit once and shown in all three shelters. */
function inside() {
  if (!hall) { hall = room(OURS, false); for (const o of hall.children) if ((o as THREE.Mesh).material instanceof THREE.MeshLambertMaterial) bake(o as THREE.Mesh); }
  const g = new THREE.Group(); for (const o of hall.children) g.add(o.clone()); return g;
}
/** A shelter on the airfield: its doors, and behind them the same room in which your jet is armed. */
export class Hangar {
  readonly group = new THREE.Group();
  private doors = new Doors();
  private hall = inside();
  private bulbs: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = [];
  constructor() {
    for (const m of this.doors.insides) bake(m, m.parent!.position);
    // Three lamps side by side on the back wall, over the blast door, which tell you when to stop
    {
      const box = new Shape(); box.box(0, BACK - 0.35, 1.5, 5.45, 6.35, 0.12, DARK, undefined, 0); this.hall.add(box.mesh());
      for (const [i, k] of (['go', 'slow', 'stop'] as const).entries()) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 12).scale(1, 1, 0.3), new THREE.MeshBasicMaterial({ fog: false })); m.position.set((1 - i) * 0.95, 5.9, BACK - 0.48); m.name = k; this.hall.add(m); this.bulbs.push(m); }
    }
    this.group.add(solid(this.doors.group), this.hall); this.group.rotation.y = Math.PI / 2; this.group.name = 'shelter';
  }
  /** `seen`: you are in it, or can look in. */
  update(door: number, seen: boolean) { this.doors.open(door); this.hall.visible = seen; }
  signal(on: keyof typeof LAMPS | null) { for (const m of this.bulbs) m.material.color.setHex(m.name === on ? LAMPS[on] : 0x14181a); }
}
