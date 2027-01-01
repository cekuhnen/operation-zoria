import * as THREE from 'three';
import { release } from './release';
import { Outdoors } from './outdoors';
import { LIT } from './airbase';
import { casement } from './casement';
import { Coffee, FLOOR } from './coffee';
import { halls } from './halls';
import { develop, echo } from './film';
import { home } from '../sim/nation';
import { EXITS, OUT, TAXIWAY } from '../sim/parking';
import { SHELTER, SHELTERS } from '../sim/shelter';
import { FIELD } from '../sim/terrain';
import { Gripen } from './gripen';
import { BOX, KIT, gear, helmet } from './locker';
import { solid } from './light';
import { type Kind, Stuff, dress, matter } from './matter';
import { type P, type Shape, type Surface, placed } from './shape';
import { NEUTRAL } from './surfaces';
import { type Framing, type Free, frame, look } from './table';
import { type Pen, FONT, sheet } from './sheet';
import { CUT, TUBE, trainer } from './trainer';

const SHELL = 0x4a5140, DARK = 0x24282b, STEEL = 0x8a949b, OLIVE = 0x4e5839, WHITE = 0xdedbcf, LOCKER = 0x6f7c78, UPPER = 0xd9d9d2, DADO = 0x647a74, NAVY = 0x27364a, RED = 0xa8281c, BLUE = 0x2f6fc4, YELLOW = 0xe2b71f;
/** An alert building on the base: blockwork in two colours under a cast roof with its pipes and ducts in the open. */
const WALL = -4.2, SIDE = 5.2, ROOF = 3.05, NEAR = 6.5, RAIL = 1.16, DEEP = 0.34, DOOR = { half: 0.46, high: 2.08 };
const PANE = { left: -0.95, right: 1.25, low: 1.1, high: 2.3 };
const LEFT_DOOR = -4.0, RIGHT_DOOR = 2.0, LAMPS: [number, number][] = [[-2.3, -1.5], [1.5, -1.5], [-2.3, 1.9], [1.5, 1.9]];
/** The simulator: where it stands and which way it looks. Seen from the room it stays clear of the door to operations. */
const SIM = { x: 2.88, z: -2.05, turn: -0.98 };
const SET = { x: -1.6, y: 1.72, wide: 0.86, high: 0.49, z: WALL + 0.17 };

/** The manual: a tablet in a rugged case that leans back on its stand. `glass` is its screen, seen from the foot of the case. */
const TABLET = { x: -1.36, y: 0.742, z: -0.98, turn: 0.42, wide: 0.33, high: 0.226, thick: 0.024, lean: 0.36, front: 0.075, glass: { wide: 0.296, low: 0.02, high: 0.213 } };

/** The mug that still steams. */
const MUG = { x: -0.96, z: -1.28 };

/** What you can choose in the room. */
export type Spot = 'pilots' | 'europe' | 'school' | 'film' | 'help' | 'manual' | 'window';
export const SPOTS: Spot[] = ['pilots', 'europe', 'school', 'film', 'help', 'manual', 'window'];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };

/** Walls, floor, roof, and all that never moves. */
function room() {
  const b = new Stuff(), glow = new Stuff(), of = (k: Kind, draw: () => void) => b.of(k, draw), doors = [LEFT_DOOR, RIGHT_DOOR];
  of('lino', () => { b.quad([-SIDE, 0, WALL], [-SIDE, 0, NEAR], [SIDE, 0, NEAR], [SIDE, 0, WALL], 0x656d6e); });
  // The way out to the jets, marked on the floor, and the edge that stays clear before the door
  of('paint', () => { const y = 0.0015, line = (x0: number, z0: number, x1: number, z1: number) => b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], 0xc29a24); line(RIGHT_DOOR - 0.52, WALL + 0.05, RIGHT_DOOR - 0.46, NEAR); line(RIGHT_DOOR + 0.46, WALL + 0.05, RIGHT_DOOR + 0.52, WALL + 1.0); line(RIGHT_DOOR - 0.46, WALL + 0.94, RIGHT_DOOR + 0.46, WALL + 1.0); });
  of('concrete', () => { b.quad([-SIDE, ROOF, WALL], [SIDE, ROOF, WALL], [SIDE, ROOF, NEAR], [-SIDE, ROOF, NEAR], 0xaaa99f); for (const z of [-2.6, 0.6, 3.8]) b.box(0, z, SIDE, ROOF - 0.2, ROOF, 0.14, 0xa3a299, undefined, 0.012); });
  // Painted blocks: a tough green below, pale above, a dark line between
  const wall = (x0: number, x1: number, y0: number, y1: number) => { for (const [lo, hi, hue] of [[0.1, RAIL - 0.02, DADO], [RAIL - 0.02, RAIL + 0.02, 0x2f3d38], [RAIL + 0.02, ROOF, UPPER]] as const) { const a = Math.max(lo, y0), c = Math.min(hi, y1); if (c > a) b.quad([x0, a, WALL], [x1, a, WALL], [x1, c, WALL], [x0, c, WALL], hue); } };
  of('block', () => {
    wall(-SIDE, LEFT_DOOR - DOOR.half, 0, ROOF); wall(LEFT_DOOR + DOOR.half, PANE.left, 0, ROOF); wall(PANE.right, RIGHT_DOOR - DOOR.half, 0, ROOF); wall(RIGHT_DOOR + DOOR.half, SIDE, 0, ROOF);
    for (const x of doors) wall(x - DOOR.half, x + DOOR.half, DOOR.high, ROOF); wall(PANE.left, PANE.right, 0, PANE.low); wall(PANE.left, PANE.right, PANE.high, ROOF);
    for (const x of [-SIDE, SIDE]) for (const [lo, hi, hue] of [[0, RAIL - 0.02, DADO], [RAIL - 0.02, RAIL + 0.02, 0x2f3d38], [RAIL + 0.02, ROOF, UPPER]] as const) b.quad([x, lo, NEAR], [x, lo, WALL], [x, hi, WALL], [x, hi, NEAR], hue);
    b.quad([-SIDE, 0, NEAR], [SIDE, 0, NEAR], [SIDE, ROOF, NEAR], [-SIDE, ROOF, NEAR], UPPER);
  });
  // A rubber skirting, its joints a little apart
  of('rubber', () => { for (const [x0, x1] of [[-SIDE, LEFT_DOOR - DOOR.half - 0.05], [LEFT_DOOR + DOOR.half + 0.05, RIGHT_DOOR - DOOR.half - 0.05], [RIGHT_DOOR + DOOR.half + 0.05, SIDE]]) b.box((x0 + x1) / 2, WALL + 0.006, (x1 - x0) / 2, 0, 0.1, 0.006, 0x2a2e2d, undefined, 0); });
  // The window in a thick wall: cast reveal, a housing for the blackout blind, and film against splinters
  const mid = (PANE.left + PANE.right) / 2, half = (PANE.right - PANE.left) / 2, back = WALL - DEEP;
  of('concrete', () => {
    for (const x of [PANE.left, PANE.right]) b.quad([x, PANE.low, back], [x, PANE.low, WALL], [x, PANE.high, WALL], [x, PANE.high, back], 0xb9b7aa); b.quad([PANE.left, PANE.high, back], [PANE.left, PANE.high, WALL], [PANE.right, PANE.high, WALL], [PANE.right, PANE.high, back], 0xb9b7aa); b.quad([PANE.left, PANE.low, back], [PANE.left, PANE.low, WALL], [PANE.right, PANE.low, WALL], [PANE.right, PANE.low, back], 0xb9b7aa);
    for (const [x0, x1, y0, y1] of [[-SIDE, PANE.left, 0, ROOF], [PANE.right, SIDE, 0, ROOF], [PANE.left, PANE.right, 0, PANE.low], [PANE.left, PANE.right, PANE.high, ROOF]]) if (x0 > -SIDE && x1 < SIDE) b.quad([x0, y0, back], [x1, y0, back], [x1, y1, back], [x0, y1, back], 0x8a897f);
  });
  casement(b, glow, { ...PANE, z: back + 0.05 });
  of('enamel', () => {
    b.box(mid, WALL + 0.05, half + 0.09, PANE.high + 0.02, PANE.high + 0.15, 0.05, 0x5b6663, undefined, 0.01);
    // The edge of the sill: a board before the wall, wider than the opening, and a thin lip that lies on the concrete between its sides. Neither may share a face with the wall.
    b.box(mid, WALL + 0.04, half + 0.05, PANE.low - 0.035, PANE.low + 0.005, 0.04, 0x5b6663, undefined, 0); b.box(mid, WALL - 0.02, half - 0.001, PANE.low + 0.001, PANE.low + 0.005, 0.02, 0x5b6663, undefined, 0);
    // Under it a flat radiator with its valve and two pipes
    b.box(mid, WALL + 0.11, 0.8, 0.2, 0.78, 0.02, WHITE, undefined, 0.008); b.box(mid, WALL + 0.06, 0.8, 0.2, 0.78, 0.012, WHITE, undefined, 0); for (let k = 0; k < 40; k++) b.box(mid - 0.76 + k * 0.039, WALL + 0.131, 0.012, 0.24, 0.74, 0.004, 0xd2cfc3, undefined, 0); for (let k = 0; k < 32; k++) b.box(mid - 0.775 + k * 0.05, WALL + 0.085, 0.004, 0.77, 0.785, 0.03, 0xb9b7ad, undefined, 0);
    for (const x of [0.86, 0.92]) b.rod([mid + x, 0, WALL + 0.09], [mid + x, x < 0.9 ? 0.26 : 0.7, WALL + 0.09], 0.011, WHITE, 10); b.rod([mid + 0.8, 0.26, WALL + 0.09], [mid + 0.86, 0.26, WALL + 0.09], 0.011, WHITE, 10); b.rod([mid + 0.8, 0.7, WALL + 0.09], [mid + 0.92, 0.7, WALL + 0.09], 0.011, WHITE, 10); b.drum('x', [mid + 0.92, 0.7, WALL + 0.09], 0, 0.06, 0.022, WHITE, 18);
  });
  // Steel door frames; what lies behind them is a part of its own
  for (const x of doors) {
    of('enamel', () => { for (const q of [-1, 1]) b.box(x + q * (DOOR.half + 0.025), WALL + 0.005, 0.03, 0, DOOR.high + 0.05, 0.035, 0x3f4b48, undefined, 0.006); b.box(x, WALL + 0.005, DOOR.half + 0.055, DOOR.high, DOOR.high + 0.055, 0.035, 0x3f4b48, undefined, 0.006); });
  }
  services(b, glow); fittings(b, glow); furniture(b, glow);
  const lit = (s: Stuff) => { const m = s.mesh(true); (m.material as THREE.MeshBasicMaterial).color.setScalar(2.6); return m; }, g = new THREE.Group(); g.add(solid(b.mesh()), lit(glow), halls({ z: WALL, deep: DEEP, half: DOOR.half, high: DOOR.high, rail: RAIL }, LEFT_DOOR, RIGHT_DOOR)); return g;
}

/** What runs under the roof: an air duct, a tray with cables, pipes, and the lamps. */
function services(b: Stuff, glow: Stuff) {
  b.of('metal', () => {
    const z = -3.3, y = 2.885, r = 0.125; b.drum('x', [0, y, z], -SIDE, SIDE, r, 0xb4babb, 40); for (let x = -4.9; x < SIDE; x += 1.24) { b.lathe('x', [x, y, z], [[-0.012, r], [-0.01, r + 0.013], [0.01, r + 0.013], [0.012, r]], 0xa2a9ab, 40); b.rod([x + 0.3, y, z - r - 0.006], [x + 0.3, ROOF, z - r - 0.006], 0.004, 0x8b9294, 6); b.rod([x + 0.3, y, z + r + 0.006], [x + 0.3, ROOF, z + r + 0.006], 0.004, 0x8b9294, 6); b.lathe('x', [x + 0.3, y, z], [[-0.01, r + 0.002], [-0.01, r + 0.006], [0.01, r + 0.006], [0.01, r + 0.002]], 0x8b9294, 40); }
    // The tray for the cables, on brackets
    const t = -2.86; for (const q of [-1, 1]) b.box(0, t + q * 0.11, SIDE, 2.8, 2.85, 0.002, 0x9aa1a3, undefined, 0); for (let x = -5.1; x < SIDE; x += 0.15) b.box(x, t, 0.012, 2.8, 2.804, 0.11, 0x9aa1a3, undefined, 0); for (let x = -4.4; x < SIDE; x += 1.24) for (const q of [-1, 1]) b.rod([x, 2.8, t + q * 0.115], [x, ROOF, t + q * 0.115], 0.004, 0x8b9294, 6);
    // Conduit down the wall to the switches, the telephone and the lamps of the alert board
    for (const [x, low] of [[1.395, 1.62], [2.62, 1.3], [-3.42, 1.3], [0.85, 2.78], [SET.x, SET.y + 0.3]]) { b.rod([x, low, WALL + 0.013], [x, 2.62, WALL + 0.013], 0.01, 0xa2a9ab, 10); for (let k = low + 0.12; k < 2.6; k += 0.5) b.box(x, WALL + 0.012, 0.022, k, k + 0.014, 0.013, 0x8b9294, undefined, 0); }
  });
  b.of('rubber', () => { for (let k = 0; k < 9; k++) { const z = -2.94 + k * 0.02, at = (i: number): P => { const x = -5.2 + i * 0.26; return [x, 2.816 + 0.008 * (k % 3) + 0.004 * Math.sin(x * 2.1 + k), z + 0.008 * Math.sin(x * 1.3 + k * 1.9)]; }; for (let i = 0; i < 40; i++) b.rod(at(i), at(i + 1), 0.007 + (k * 5 % 3) * 0.0015, [0x1f2224, 0x1f2224, 0x35506b, 0x6b6f70, 0x1f2224, 0x8a4a22][k % 6], 7); } });
  b.of('enamel', () => {
    b.rod([-SIDE, 2.9, -0.7], [SIDE, 2.9, -0.7], 0.022, 0x8e2a20, 14); for (const x of [-3.2, 0, 3.2]) { b.rod([x, 2.9, -0.7], [x, ROOF, -0.7], 0.006, STEEL, 6); b.lathe('y', [x + 0.4, 2.8, -0.7], [[0, 0.02], [0.004, 0.02], [0.008, 0.006], [0.05, 0.012], [0.08, 0.014]], 0xb09a5a, 14); }
    for (const [x, z] of LAMPS) { b.box(x, z, 0.76, 2.76, 2.82, 0.075, 0xe3e2da, undefined, 0.006); for (const q of [-0.6, 0.6]) b.rod([x + q, 2.82, z], [x + q, ROOF, z], 0.005, STEEL, 6); for (const q of [-1, 1]) b.box(x + q * 0.755, z, 0.008, 2.7, 2.79, 0.075, 0xd2d1c9, undefined, 0); }
    // Smoke detector
    b.lathe('y', [-0.4, 2.98, 0.2], [[0, 0], [0, 0.03], [0.02, 0.05], [0.07, 0.055]], WHITE, 24);
  });
  for (const [x, z] of LAMPS) for (const q of [-0.035, 0.035]) glow.drum('x', [x, 2.742, z + q], -0.735, 0.735, 0.0135, 0xfffaf0, 12);
}

/** What hangs on the wall because somebody needs it there. */
function fittings(b: Stuff, glow: Stuff) {
  // The notice board in its aluminium frame
  b.of('metal', () => { for (const q of [-1, 1]) { b.box(-2.75 + q * 0.545, WALL + 0.017, 0.014, 1.29, 2.11, 0.017, 0xaeb4b5, undefined, 0.004); b.box(-2.75, WALL + 0.017, 0.559, 1.7 + q * 0.398 - 0.014, 1.7 + q * 0.398 + 0.014, 0.017, 0xaeb4b5, undefined, 0.004); } }); b.of('cloth', () => b.box(-2.75, WALL + 0.006, 0.54, 1.3, 2.1, 0.006, 0x8f7450, undefined, 0));
  // A flat screen on a swivel arm
  const { x, y, wide, high, z } = SET; b.of('plastic', () => { b.box(x, z - 0.022, wide / 2 + 0.012, y - high / 2 - 0.022, y + high / 2 + 0.012, 0.02, 0x16181a, undefined, 0.005); b.box(x, z - 0.05, wide * 0.32, y - 0.17, y + 0.12, 0.02, 0x1b1e20, undefined, 0.008); }); b.of('enamel', () => { b.box(x, WALL + 0.008, 0.09, y - 0.13, y + 0.13, 0.008, DARK, undefined, 0.003); b.box(x, WALL + 0.06, 0.03, y - 0.05, y + 0.05, 0.05, DARK, undefined, 0.006); }); glow.box(x + wide * 0.44, z - 0.001, 0.004, y - high / 2 - 0.016, y - high / 2 - 0.012, 0.0006, 0xc23a28, undefined, 0);
  // The direct line from the control centre: a red telephone without a dial, its cord hanging
  b.of('plastic', () => {
    const X = 1.395, Y = 1.3, Z = WALL; b.box(X, Z + 0.028, 0.085, Y, Y + 0.25, 0.028, RED, undefined, 0.012); b.box(X, Z + 0.06, 0.05, Y + 0.03, Y + 0.12, 0.004, 0x7f1d14, undefined, 0.003); for (const q of [0.045, 0.205]) b.box(X, Z + 0.075, 0.03, Y + q - 0.012, Y + q + 0.012, 0.02, 0x7f1d14, undefined, 0.006);
    b.through(placed(X, Y + 0.13, Z + 0.1), () => { b.skin([[-0.1, 0.02, 0.016, -0.012], [-0.05, 0.017, 0.02, -0.004], [0.05, 0.017, 0.02, -0.004], [0.1, 0.02, 0.016, -0.012]].map(r => [...r, 3]) as [number, number, number, number, number][], RED, { sides: 20 }); });
    b.through(placed(X, Y + 0.125, Z + 0.098, Math.PI / 2), () => { for (const q of [-1, 1]) b.drum('y', [0, q * 0.09, 0], -0.001, 0.001, 0.001, RED); }); for (const q of [-1, 1]) b.box(X, Z + 0.093, 0.027, Y + 0.125 + q * 0.085 - 0.027, Y + 0.125 + q * 0.085 + 0.027, 0.018, RED, undefined, 0.012); b.box(X, Z + 0.108, 0.017, Y + 0.04, Y + 0.21, 0.013, RED, undefined, 0.01);
    let from: P = [X - 0.03, Y + 0.02, Z + 0.09]; for (let k = 1; k <= 180; k++) { const t = k / 180, a = k * 0.75, to: P = [X - 0.03 - 0.04 * Math.sin(t * Math.PI) + Math.cos(a) * 0.007, Y + 0.02 - 0.34 * Math.sin(t * Math.PI) ** 0.8 * (1 - 0.12 * t), Z + 0.09 - 0.05 * t + Math.sin(a) * 0.007]; b.rod(from, to, 0.0024, 0x7f1d14, 5); from = to; }
  });
  // Above the door to the jets: a horn and a red lamp in a cage
  b.of('enamel', () => {
    b.box(RIGHT_DOOR - 0.2, WALL + 0.04, 0.1, 2.44, 2.62, 0.04, 0x8f9896, undefined, 0.008); for (let k = 0; k < 6; k++) b.box(RIGHT_DOOR - 0.2, WALL + 0.081, 0.075, 2.465 + k * 0.023, 2.475 + k * 0.023, 0.001, DARK, undefined, 0);
    b.drum('z', [RIGHT_DOOR + 0.18, 2.53, WALL], 0, 0.03, 0.07, 0x59636a, 28); for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI; for (let i = 0; i < 10; i++) { const p = (t: number): P => [RIGHT_DOOR + 0.18 + Math.cos(a) * 0.062 * Math.cos(t * Math.PI), 2.53 + Math.sin(a) * 0.062 * Math.cos(t * Math.PI), WALL + 0.03 + 0.1 * Math.sin(t * Math.PI)]; b.rod(p(i / 10), p((i + 1) / 10), 0.003, STEEL, 6); } }
    // The sounder over the other door, light switches, and sockets
    b.box(LEFT_DOOR, WALL + 0.045, 0.13, 2.46, 2.66, 0.045, 0xb9bbb2, undefined, 0.01); for (let i = 0; i < 9; i++) for (let j = 0; j < 6; j++) b.box(LEFT_DOOR - 0.09 + i * 0.0225, WALL + 0.0912, 0.004, 2.5 + j * 0.022, 2.508 + j * 0.022, 0.0008, DARK, undefined, 0);
  });
  b.of('gloss', () => b.lathe('z', [RIGHT_DOOR + 0.18, 2.53, WALL + 0.03], [[0, 0.045], [0.05, 0.043], [0.075, 0.028], [0.083, 0]], 0x7e140c, 26));
  b.of('plastic', () => { for (const [q, h] of [[2.62, 1.14], [-3.42, 1.14]]) { b.box(q, WALL + 0.012, 0.042, h, h + 0.15, 0.012, 0xe6e3d8, undefined, 0.004); for (const e of [0.022, 0.082]) b.box(q, WALL + 0.026, 0.026, h + e, h + e + 0.045, 0.004, 0xf0ede3, undefined, 0.002); } for (const q of [-1.02, -2.05]) { b.box(q, WALL + 0.01, 0.075, 0.3, 0.38, 0.01, 0xe6e3d8, undefined, 0.004); for (const e of [-0.036, 0.036]) b.drum('z', [q + e, 0.34, WALL + 0.02], 0, 0.002, 0.021, 0xbdbab0, 20); } });
  b.of('enamel', () => { for (const q of [-0.42, 0.72]) b.box(q, WALL + 0.0225, 0.445, 2.49, 2.71, 0.0225, 0x2a2f30, undefined, 0.005); });
  // Fire extinguisher on its bracket beside the window
  const ex = -1.02 + 0.0, ez = WALL + 0.1; b.of('enamel', () => { b.lathe('y', [ex, 0.52, ez], [[0, 0], [0, 0.064], [0.02, 0.07], [0.4, 0.07], [0.45, 0.05], [0.47, 0.022], [0.5, 0.022, 0x9a9c98], [0.51, 0]], RED, 34); b.box(ex, ez + 0.0, 0.01, 1.03, 1.05, 0.05, DARK, undefined, 0.003); b.box(ex, ez + 0.02, 0.01, 1.07, 1.085, 0.065, DARK, undefined, 0.003); b.lathe('y', [ex, 0.62, ez], [[0, 0.0715], [0.17, 0.0715]], 0xd9d6c9, 34); }); b.of('rubber', () => { let f: P = [ex + 0.02, 1.03, ez + 0.02]; for (let k = 1; k <= 20; k++) { const t = k / 20, to: P = [ex + 0.02 + 0.085 * Math.sin(t * Math.PI * 0.62), 1.03 - 0.4 * t ** 1.6, ez + 0.03]; b.rod(f, to, 0.009, 0x1a1c1e, 10); f = to; } });
}

/** Table, chairs, the document safe, coffee, and flying kit that is laid out so that it can be put on in a minute. */
function furniture(b: Stuff, glow: Stuff) {
  const tube = (points: P[], r = 0.011, hue = 0x3b4144) => { const l = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), false, 'catmullrom', 0.12).getPoints(points.length * 9); for (let k = 1; k < l.length; k++) b.rod(l[k - 1].toArray() as P, l[k].toArray() as P, r, hue, 9); };
  const pad = (w: number, d: number, high: number, sink: number): Surface => (u, v, l = 0) => { const a = v * Math.PI * 2, r = Math.sin(Math.min(1, u) * Math.PI / 2), c = Math.cos(a), s = Math.sin(a), e = 0.3, px = Math.sign(c) * Math.abs(c) ** e, pz = Math.sign(s) * Math.abs(s) ** e; return [px * w * r, (high + l) * Math.max(0, 1 - r ** 10) ** 0.5 - sink * Math.exp(-3 * r * r), pz * d * r]; };
  /** A stacking chair of bent tube with a seat and a back of worn vinyl. It looks to +z. */
  const chair = (x: number, z: number, turn: number, more?: () => void) => b.through(placed(x, 0, z, 0, turn), () => {
    b.of('enamel', () => { for (const s of [-1, 1]) { tube([[s * 0.21, 0.86, -0.27], [s * 0.21, 0.62, -0.235], [s * 0.21, 0.44, -0.2], [s * 0.215, 0.43, 0.16], [s * 0.225, 0.4, 0.205], [s * 0.235, 0.012, 0.24]]); tube([[s * 0.21, 0.435, -0.12], [s * 0.235, 0.012, -0.29]]); b.rod([s * 0.235, 0, 0.24], [s * 0.235, 0.025, 0.24], 0.015, 0x1b1d1f, 12); b.rod([s * 0.235, 0, -0.29], [s * 0.235, 0.025, -0.29], 0.015, 0x1b1d1f, 12); } b.rod([-0.21, 0.42, 0.12], [0.21, 0.42, 0.12], 0.009, 0x3b4144, 8); b.rod([-0.21, 0.42, -0.14], [0.21, 0.42, -0.14], 0.009, 0x3b4144, 8); });
    b.of('vinyl', () => { b.through(placed(0, 0.44, 0.01), () => { b.patch(pad(0.225, 0.215, 0.05, 0.012), 0, 1, 0, 1, NAVY, { nu: 16, nv: 60, lift: 0 }); }); b.through(placed(0, 0.71, -0.236, Math.PI / 2 - 0.14), () => { b.patch(pad(0.215, 0.15, 0.035, 0.008), 0, 1, 0, 1, NAVY, { nu: 14, nv: 60, lift: 0 }); }); });
    b.of('plastic', () => { b.box(0, 0.01, 0.222, 0.425, 0.442, 0.212, 0x1d2124, undefined, 0.004); b.through(placed(0, 0.71, -0.24, -0.14), () => b.box(0, 0, 0.212, -0.147, 0.147, 0.006, 0x1d2124, undefined, 0.004)); }); more?.();
  });
  chair(-2.72, -1.5, 1.35); chair(-2.62, -0.62, 1.95); chair(-0.42, -0.72, -1.95);
  // The jacket of whoever has the watch hangs over the back of the last one.
  chair(-0.3, -1.62, -1.2, () => b.of('cloth', () => {
    const cloth: Surface = (u, v, l = 0) => {
      const k = (u - 0.42) * 0.95, x = (v - 0.5) * (0.47 + 0.16 * Math.abs(k)), r = 0.036, over = r * Math.PI, wave = 0.016 * Math.sin(v * 21 + u * 4) * Math.min(1, Math.abs(k) * 3) + 0.007 * Math.sin(v * 47 + u * 11), top = 0.905 - 0.03 * Math.abs(v - 0.5) ** 2 * 4;
      const [z, y] = Math.abs(k) < over / 2 ? [Math.sin(k / r) * (r + l), top - r + Math.cos(k / r) * (r + l)] : [Math.sign(k) * (r + l + wave + (Math.abs(k) - over / 2) * (k > 0 ? 0.02 : 0.1)), top - r - (Math.abs(k) - over / 2)]; return [x, y, -0.268 + z + (0.86 - y) * 0.1];
    };
    b.patch(cloth, 0, 1, 0, 1, OLIVE, { nu: 60, nv: 50, lift: 0.004 }); b.patch(cloth, 0, 0.05, 0, 1, 0x3a4230, { nu: 3, nv: 50, lift: 0.009 }); b.patch(cloth, 0.38, 0.47, 0.28, 0.72, 0x3a4230, { nu: 8, nv: 20, lift: 0.014 }); b.patch(cloth, 0.16, 0.24, 0.1, 0.26, BLUE, { nu: 4, nv: 8, lift: 0.0085 }); b.patch(cloth, 0.16, 0.2, 0.1, 0.26, YELLOW, { nu: 3, nv: 8, lift: 0.0105 });
  }));
  // The table: grey laminate with a dark edge on a steel frame, and on it the work of the watch
  const tx = -1.55, tz = -1.1, top = 0.742; b.of('plastic', () => { b.box(tx, tz, 0.72, top - 0.026, top, 0.42, 0x9ba19a, undefined, 0.004); b.box(tx, tz, 0.7215, top - 0.024, top - 0.003, 0.4215, DARK, undefined, 0); });
  b.of('enamel', () => { for (const s of [-1, 1]) for (const q of [-1, 1]) { b.box(tx + s * 0.66, tz + q * 0.36, 0.018, 0.02, top - 0.026, 0.018, 0x3b4144, undefined, 0.003); b.drum('y', [tx + s * 0.66, 0, tz + q * 0.36], 0, 0.02, 0.022, 0x1b1d1f, 14); } for (const q of [-1, 1]) b.box(tx, tz + q * 0.36, 0.64, top - 0.07, top - 0.03, 0.012, 0x3b4144, undefined, 0.002); for (const s of [-1, 1]) b.box(tx + s * 0.66, tz, 0.012, top - 0.07, top - 0.03, 0.34, 0x3b4144, undefined, 0.002); });
  b.of('enamel', () => { b.lathe('y', [MUG.x, top, MUG.z], [[0, 0], [0, 0.039], [0.08, 0.041, 0x27404f], [0.083, 0.04], [0.08, 0.037, 0xd4d2c6], [0.066, 0.036, 0x22140c], [0.065, 0]], 0x35566b, 28); for (let k = 0; k < 8; k++) { const a = (t: number): P => [MUG.x + 0.041 + Math.sin(t / 8 * Math.PI) * 0.026, top + 0.016 + t * 0.0062, MUG.z]; b.rod(a(k), a(k + 1), 0.0045, 0x35566b, 8); } b.lathe('y', [-2.1, top, -1.32], [[0, 0], [0, 0.039], [0.08, 0.041, 0x27404f], [0.083, 0.04], [0.08, 0.037, 0xd4d2c6], [0.02, 0.036, 0x3a281a], [0.019, 0]], 0xd8d5c9, 28); });
  // Log book, knee board with its strap, pencils, and a radio in its stand
  b.through(placed(-2.03, top, -0.9, 0, 0.24), () => { b.of('vinyl', () => b.box(0, 0, 0.115, 0, 0.004, 0.155, 0x23382e, undefined, 0)); b.of('paper', () => { b.box(-0.055, 0, 0.052, 0.004, 0.014, 0.146, 0xe6e1cf, undefined, 0.002); b.box(0.055, 0, 0.052, 0.004, 0.012, 0.146, 0xe6e1cf, undefined, 0.002); for (let k = 0; k < 14; k++) for (const [q, h] of [[-0.055, 0.0142], [0.055, 0.0122]]) b.box(q - (k * 7 % 5) * 0.002, -0.125 + k * 0.019, 0.042 - (k * 7 % 5) * 0.003, h, h + 0.0003, 0.0011, 0x4b586b, undefined, 0); }); b.of('plastic', () => b.rod([0.02, 0.018, 0.05], [0.09, 0.016, -0.06], 0.0042, 0x1d2f4a, 10)); });
  b.through(placed(-0.99, top, -0.87, 0, -0.35), () => { b.of('metal', () => { b.box(0, 0, 0.07, 0, 0.004, 0.11, 0x7f8788, undefined, 0); b.box(0, -0.098, 0.035, 0.004, 0.016, 0.01, 0xaab0b1, undefined, 0.003); }); b.of('paper', () => { b.box(0, 0.006, 0.062, 0.004, 0.0065, 0.095, 0xe9e5d6, undefined, 0); for (let k = 0; k < 9; k++) b.box(-0.01, -0.065 + k * 0.018, 0.045, 0.0066, 0.0069, 0.001, 0x55585a, undefined, 0); }); b.of('cloth', () => b.box(0.11, 0.0, 0.05, 0, 0.004, 0.016, 0x2f3530, undefined, 0)); });
  b.of('plastic', () => { const rx = -1.68, rz = -1.4; b.box(rx, rz, 0.04, top, top + 0.03, 0.035, 0x1d2022, undefined, 0.006); b.box(rx, rz, 0.027, top + 0.02, top + 0.15, 0.018, 0x262a2c, undefined, 0.006); b.rod([rx + 0.014, top + 0.15, rz], [rx + 0.014, top + 0.29, rz], 0.005, 0x17191a, 10); b.drum('y', [rx - 0.012, top + 0.15, rz], 0, 0.014, 0.007, 0x17191a, 14); for (let k = 0; k < 5; k++) b.box(rx, rz + 0.0185, 0.018, top + 0.05 + k * 0.009, top + 0.053 + k * 0.009, 0.0008, 0x0f1112, undefined, 0); }); glow.drum('y', [-1.7, top + 0.03, -1.375], 0, 0.002, 0.003, 0x58d38a, 10);
  // The tablet with the pilot manual: a hard shell, rubber on its corners, a frame round the glass, and a steel stand behind
  b.through(placed(TABLET.x, TABLET.y, TABLET.z, 0, TABLET.turn), () => {
    const { wide, high, thick, lean, front, glass } = TABLET, w = wide / 2, lift = thick * Math.sin(lean), far = front - 0.15 * Math.sin(lean) - 0.085;
    b.through(placed(0, lift, front, -lean), () => {
      b.of('plastic', () => { b.box(0, -thick / 2, w, 0, high, thick / 2, SHELL, undefined, 0.004); for (const s of [-1, 1]) b.box(s * (glass.wide / 2 + 0.0012), 0.0008, 0.0012, glass.low - 0.0024, glass.high + 0.0024, 0.0016, 0x111416, undefined, 0); for (const y of [glass.low - 0.0024, glass.high]) b.box(0, 0.0008, glass.wide / 2, y, y + 0.0024, 0.0016, 0x111416, undefined, 0); });
      b.of('rubber', () => { for (const s of [-1, 1]) for (const top of [0, 1]) { const y = top ? high : 0, q = top ? -1 : 1, edge = (a: number, c: number): [number, number] => [Math.min(y + q * a, y + q * c), Math.max(y + q * a, y + q * c)]; b.box(s * (w - 0.004), -thick / 2, 0.008, ...edge(-0.004, 0.046), thick / 2 + 0.004, 0x1b1e1f, undefined, 0.003); b.box(s * (w - 0.021), -thick / 2, 0.025, ...edge(-0.004, 0.0055), thick / 2 + 0.004, 0x1b1e1f, undefined, 0.003); }
        for (const s of [-1, 1]) for (const top of [0, 1]) for (let k = 0; k < 5; k++) { const y = 0.014 + k * 0.006, at = top ? high - y : y; b.box(s * (w - 0.004), 0.0045, 0.0055, at - 0.0012, at + 0.0012, 0.0012, 0x2b2f31, undefined, 0.0006); }
        for (let k = 0; k < 4; k++) b.box(-0.03 + k * 0.02, 0.0012, 0.0062, 0.0062, 0.0128, 0.0014, 0x15181a, undefined, 0.0008); });
      b.of('metal', () => { for (const s of [-1, 1]) for (const y of [0.066, high - 0.066]) b.drum('z', [s * (w - 0.0075), y, 0], 0, 0.0014, 0.0032, 0x7f8686, 18); });
      b.of('plastic', () => { for (const s of [-1, 1]) for (const y of [0.066, high - 0.066]) b.box(s * (w - 0.0075), 0.0015, 0.0022, y - 0.0004, y + 0.0004, 0.0002, 0x24282b, undefined, 0); });
    });
    b.of('metal', () => { const y = lift + 0.15 * Math.cos(lean), z = front - 0.15 * Math.sin(lean) - thick; for (const s of [-1, 1]) b.rod([s * 0.06, y, z], [s * 0.06, 0.003, far - thick], 0.003, 0x8b9294, 10); b.rod([-0.06, 0.003, far - thick], [0.06, 0.003, far - thick], 0.003, 0x8b9294, 10); });
  });
  // A steel safe for the secret books under the screen: two doors, a combination lock and a lever, binders on top
  const sx = SET.x, sz = WALL + 0.24; b.of('enamel', () => { b.box(sx, sz, 0.43, 0.04, 1.06, 0.21, LOCKER, undefined, 0.006); b.box(sx, sz, 0.41, 0, 0.04, 0.19, DARK, undefined, 0); for (const s of [-1, 1]) { b.box(sx + s * 0.212, sz + 0.214, 0.206, 0.07, 1.03, 0.008, 0x76847f, undefined, 0.004); for (const y of [0.2, 0.86]) b.drum('y', [sx + s * 0.424, y, sz + 0.216], 0, 0.07, 0.009, 0x5f6a67, 12); } }); b.of('metal', () => { b.lathe('z', [sx + 0.08, 0.66, sz + 0.222], [[0, 0.036], [0.006, 0.036], [0.01, 0.026], [0.032, 0.024], [0.036, 0]], 0xa9afb0, 34); b.box(sx + 0.08, sz + 0.232, 0.013, 0.48, 0.58, 0.01, 0xa9afb0, undefined, 0.004); b.rod([sx + 0.08, 0.53, sz + 0.24], [sx + 0.08, 0.53, sz + 0.27], 0.009, 0xa9afb0, 12); b.box(sx + 0.05, sz + 0.27, 0.05, 0.518, 0.542, 0.008, 0xa9afb0, undefined, 0.005); });
  b.of('plastic', () => { for (let k = 0; k < 6; k++) { const x = sx - 0.36 + k * 0.074; b.box(x, sz - 0.02, 0.034, 1.06, 1.38, 0.14, [NAVY, NAVY, 0x7f1d14, 0x33403a, 0x33403a, NAVY][k], undefined, 0.003); b.box(x, sz + 0.1205, 0.024, 1.22, 1.33, 0.0008, 0xe6e1cf, undefined, 0); b.drum('z', [x, 1.12, sz + 0.12], 0, 0.0016, 0.012, DARK, 14); } });
  // A steel cupboard with coffee that never gets cold
  const cx = 0.78, cz = WALL + 0.36; b.of('enamel', () => { b.box(cx, cz, 0.4, 0.08, 0.82, 0.2, LOCKER, undefined, 0.005); b.box(cx, cz, 0.39, 0, 0.08, 0.17, DARK, undefined, 0); for (const s of [-1, 1]) { b.box(cx + s * 0.198, cz + 0.204, 0.192, 0.1, 0.64, 0.007, 0x76847f, undefined, 0.003); b.box(cx + s * 0.03, cz + 0.216, 0.006, 0.42, 0.54, 0.008, STEEL, undefined, 0.002); } b.box(cx, cz + 0.204, 0.39, 0.66, 0.8, 0.007, 0x76847f, undefined, 0.003); b.box(cx, cz + 0.217, 0.07, 0.73, 0.742, 0.008, STEEL, undefined, 0.002); }); b.of('metal', () => b.box(cx, cz, 0.415, 0.82, 0.845, 0.215, 0xaab0b1, undefined, 0.004));
  b.through(placed(cx - 0.16, 0.845, cz - 0.02), () => { b.of('plastic', () => { b.box(0, 0.02, 0.1, 0, 0.035, 0.14, 0x1d2022, undefined, 0.006); b.box(0, -0.08, 0.1, 0.03, 0.35, 0.045, 0x1d2022, undefined, 0.006); b.box(0, 0.01, 0.1, 0.235, 0.37, 0.135, 0x25292b, undefined, 0.012); b.rod([0, 0.17, 0.08], [0, 0.16, 0.135], 0.009, 0x1d2022, 10); b.rod([0, 0.16, 0.135], [0, 0.07, 0.128], 0.009, 0x1d2022, 10); }); b.of('metal', () => b.box(0, 0.146, 0.09, 0.25, 0.3, 0.001, 0xb4babb, undefined, 0)); b.of('gloss', () => b.lathe('y', [0, 0.037, 0.045], [[0, 0], [0, 0.058], [0.05, 0.07], [0.08, 0.066], [0.1, 0.064, 0x6c7678], [0.145, 0.044, 0x1d2022], [0.158, 0.046], [0.162, 0]], 0x1c0f08, 30)); }); glow.box(cx - 0.09, cz + 0.127, 0.006, 0.99 + 0.12, 0.997 + 0.12, 0.001, 0xff6a2a, undefined, 0);
  b.of('enamel', () => { for (const [dx, dz, hue, h] of [[0.06, 0.05, 0xd8d5c9, 0], [0.06, 0.05, 0xd8d5c9, 0.05], [0.17, 0.08, 0x35566b, 0], [0.16, -0.06, 0xd8d5c9, 0], [0.27, 0.0, 0x35566b, 0]] as const) { b.lathe('y', [cx + dx, 0.845 + h, cz + dz], [[0, 0], [0, 0.037], [0.08, 0.04, 0x27404f], [0.082, 0.039], [0.078, 0.036, 0xcfccc0], [0.01, 0.035], [0.01, 0]], hue, 26); for (let k = 0; k < 6; k++) { const a = (t: number): P => [cx + dx + 0.039 + Math.sin(t / 6 * Math.PI) * 0.024, 0.86 + h + t * 0.0085, cz + dz + 0.002 * t]; b.rod(a(k), a(k + 1), 0.0042, hue, 7); } } });
  // Under the notice board a steel bench: a helmet on its bag, boots, and a packed case with straps
  const bx = -2.72, bz = WALL + 0.24; b.of('wood', () => { for (let k = 0; k < 4; k++) b.box(bx, bz - 0.135 + k * 0.09, 0.62, 0.43, 0.455, 0.04, 0x8a6a45, undefined, 0.005); }); b.of('enamel', () => { for (const s of [-0.48, 0.48]) { for (const q of [-0.15, 0.15]) b.box(bx + s, bz + q, 0.015, 0, 0.43, 0.015, 0x3b4144, undefined, 0.002); b.box(bx + s, bz, 0.015, 0.4, 0.43, 0.16, 0x3b4144, undefined, 0.002); b.box(bx + s, bz, 0.012, 0.1, 0.124, 0.15, 0x3b4144, undefined, 0.002); } for (const q of [-0.1, 0.02, 0.12]) b.rod([bx - 0.48, 0.112, bz + q], [bx + 0.48, 0.112, bz + q], 0.008, 0x3b4144, 8); });
  b.of('cloth', () => {
    const bag: Surface = (u, v, l = 0) => { const a = v * Math.PI * 2, t = u * Math.PI, e = 0.62, c = Math.cos(a), s = Math.sin(a), sag = 1 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7 + u * 8); const y = -Math.cos(t), r = Math.sin(t) ** 0.55; return [Math.sign(c) * Math.abs(c) ** e * r * (0.24 * sag + l), Math.max(-0.12, (y * 0.135) + 0.012 * Math.sin(a * 2 + u * 5)), Math.sign(s) * Math.abs(s) ** e * r * (0.14 * sag + l)]; };
    b.through(placed(bx + 0.3, 0.576, bz + 0.0, 0, 0.1), () => { b.patch(bag, 0, 1, 0, 1, 0x424b35, { nu: 34, nv: 60, lift: 0 }); for (const x of [-0.11, 0.11]) for (let k = 0; k < 20; k++) { const at = (t: number): P => { const a = -0.25 + t * 1.5, c = Math.cos(a * Math.PI), s = Math.sin(a * Math.PI); return [x, Math.max(-0.118, s * 0.145), c * 0.158]; }; b.rod(at(k / 20), at((k + 1) / 20), 0.008, 0x23281f, 6); } });
  });
  const boots = (x: number, z: number, turn: number) => { for (const s of [-1, 1]) b.through(placed(x + s * 0.07, 0, z - s * 0.012, 0, turn + s * 0.06), () => { b.of('rubber', () => b.skin([[-0.11, 0.034, 0.03, 0], [-0.06, 0.044, 0.03, 0], [0.06, 0.046, 0.03, 0], [0.14, 0.046, 0.031, 0.002], [0.185, 0.022, 0.032, 0.01]].map(r => [...r, 3.2]) as [number, number, number, number, number][], 0x17191a, { sides: 28, steps: 4 })); b.of('vinyl', () => { b.skin([[-0.105, 0.026, 0.09, 0.028], [-0.06, 0.041, 0.13, 0.026], [0, 0.042, 0.13, 0.026], [0.05, 0.042, 0.105, 0.026], [0.11, 0.045, 0.084, 0.026], [0.17, 0.024, 0.058, 0.028]], 0x25211e, { sides: 28, steps: 5 }); const shaft: Surface = (u, v, l = 0) => { const a = v * Math.PI * 2, k = 1 + 0.025 * Math.sin(u * 24 + a) + 0.02 * Math.sin(a * 3 + u * 6); return [Math.cos(a) * (0.043 + 0.008 * u + l) * k, 0.08 + u * 0.2, -0.038 - 0.008 * u + Math.sin(a) * (0.056 + l) * k]; }; b.patch(shaft, 0, 1, 0, 1, 0x25211e, { nu: 20, nv: 34, lift: 0 }); b.patch(shaft, 0.93, 1, 0, 1, 0x17181a, { nu: 2, nv: 34, lift: 0.004 }); }); b.of('cloth', () => { for (let k = 0; k < 8; k++) { const y = 0.115 + k * 0.021, f = 0.024 - k * 0.001; b.rod([-0.018, y, f], [0.018, y + 0.012, f], 0.0022, 0x6d6a60, 6); b.rod([0.018, y, f], [-0.018, y + 0.012, f], 0.0022, 0x6d6a60, 6); } }); }); };
  boots(bx - 0.16, bz + 0.26, 0.25);
  // An open steel frame by the door, where a whole set of flying kit hangs ready
  const kx = 2.92, kz = WALL + 0.03; b.of('enamel', () => { for (const s of [-1, 1]) for (const q of [0.02, 0.46]) b.box(kx + s * 0.29, kz + q, 0.014, 0, 1.98, 0.014, 0x3b4144, undefined, 0.002); for (const y of [0.11, 1.608, 1.97]) for (const q of [0.02, 0.46]) b.box(kx, kz + q, 0.29, y - 0.012, y, 0.012, 0x3b4144, undefined, 0.002); b.box(kx, kz + 0.24, 0.29, 0.105, 0.125, 0.22, 0x59636a, undefined, 0); b.box(kx, kz + 0.24, 0.29, 1.6, 1.62, 0.22, 0x59636a, undefined, 0); b.rod([kx - 0.29, 1.512, kz + 0.25], [kx + 0.29, 1.512, kz + 0.25], 0.011, STEEL, 12); });
}

/** A steel door with a wired pane, a lever, a kick plate and a closer. It turns on its left edge. */
function leaf(sign: string) {
  const b = new Stuff(), w = DOOR.half * 2 - 0.02, h = DOOR.high - 0.012, x = w / 2, [gx, gw, g0, g1] = [w - 0.27, 0.13, 1.18, 1.78], hue = 0x6d7a76;
  b.of('enamel', () => {
    b.box((gx - gw) / 2, 0, (gx - gw) / 2, 0.008, h, 0.022, hue, undefined, 0.003); b.box((gx + gw + w) / 2, 0, (w - gx - gw) / 2, 0.008, h, 0.022, hue, undefined, 0.003); b.box(gx, 0, gw, 0.008, g0, 0.022, hue, undefined, 0); b.box(gx, 0, gw, g1, h, 0.022, hue, undefined, 0);
    for (const s of [-1, 1]) { b.box(gx + s * gw, 0, 0.014, g0 - 0.014, g1 + 0.014, 0.027, 0x4d5856, undefined, 0.003); b.box(gx, 0, gw, s < 0 ? g0 - 0.014 : g1 - 0.014, s < 0 ? g0 + 0.014 : g1 + 0.014, 0.027, 0x4d5856, undefined, 0.003); }
    b.box(0.2, 0.05, 0.13, h - 0.13, h - 0.07, 0.027, 0x8f9896, undefined, 0.006); for (const y of [0.25, 1.0, 1.8]) b.drum('y', [-0.004, y, 0.02], 0, 0.1, 0.011, 0x59636a, 14);
  });
  b.of('metal', () => { b.box(x, 0.0232, x - 0.03, 0.03, 0.27, 0.001, 0x9da4a5, undefined, 0); b.box(w - 0.065, 0.026, 0.024, 0.92, 1.12, 0.004, 0xa9afb0, undefined, 0.002); b.rod([w - 0.065, 1.05, 0.03], [w - 0.065, 1.05, 0.075], 0.01, 0xa9afb0, 14); b.rod([w - 0.065, 1.05, 0.075], [w - 0.19, 1.05, 0.075], 0.0095, 0xa9afb0, 14); b.drum('z', [w - 0.065, 0.965, 0.03], 0, 0.004, 0.012, 0x7d8486, 18); b.rod([0.32, h - 0.09, 0.08], [0.55, h + 0.012, 0.045], 0.006, 0x8b9294, 8); });
  const g = new THREE.Group(); g.add(solid(b.mesh()));
  const pane = sheet(gw * 2, g1 - g0, 256, false, (c, W, H) => { c.fillStyle = '#c9d6d2'; c.fillRect(0, 0, W, H); c.strokeStyle = '#59636a'; c.lineWidth = 1.6; for (let k = -40; k < 60; k++) { c.beginPath(); c.moveTo(k * 24, 0); c.lineTo(k * 24 + H, H); c.moveTo(k * 24, H); c.lineTo(k * 24 + H, 0); c.stroke(); } }, 0.12);
  pane.m.position.set(gx, (g0 + g1) / 2, 0); pane.m.material.transparent = true; pane.m.material.opacity = 0.5; pane.m.castShadow = false;
  const name = sheet(0.24, 0.075, 512, false, (c, W, H) => { c.fillStyle = '#e4e1d6'; c.fillRect(0, 0, W, H); c.strokeStyle = '#24282b'; c.lineWidth = 6; c.strokeRect(8, 8, W - 16, H - 16); c.fillStyle = '#24282b'; c.font = `bold ${H * 0.52}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(sign, W / 2, H * 0.53); }); name.m.position.set(0.22, 1.56, 0.0245);
  g.add(pane.m, name.m); return g;
}

/** The morning star of the squadron, over a wing. */
const crest = (c: Pen, w: number, h: number) => {
  const r = w / 2; c.fillStyle = '#c9a548'; c.beginPath(); c.arc(r, r, r, 0, 7); c.fill(); c.fillStyle = '#1f3d55'; c.beginPath(); c.arc(r, r, r * 0.92, 0, 7); c.fill();
  c.save(); c.beginPath(); c.arc(r, r, r * 0.92, 0, 7); c.clip(); c.fillStyle = '#e8dfc4'; for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { c.beginPath(); c.moveTo(r + s * r * 0.06, h * (0.66 + k * 0.05)); c.lineTo(r + s * r * (0.86 - k * 0.13), h * (0.52 + k * 0.075)); c.lineTo(r + s * r * (0.72 - k * 0.12), h * (0.585 + k * 0.075)); c.lineTo(r + s * r * 0.06, h * (0.7 + k * 0.05)); c.fill(); } c.restore();
  c.fillStyle = '#ffd35a'; c.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8 - Math.PI / 2, q = r * (k % 2 ? 0.1 : k % 4 ? 0.24 : 0.42); c.lineTo(r + Math.cos(a) * q, h * 0.37 + Math.sin(a) * q); } c.fill();
};
/** Blocks of small print, as it looks from across a room. */
const print = (c: Pen, x: number, y: number, wide: number, rows: number, step: number, seed = 1) => { for (let k = 0; k < rows; k++) { let at = x; const end = x + wide * (k % 5 === 4 ? 0.45 : 0.86 + 0.14 * ((k * 7 + seed) % 5) / 5); for (let n = 0; at < end; n++) { const l = step * (0.5 + ((n * 13 + k * 7 + seed * 5) % 9) * 0.22); c.fillRect(at, y + k * step, Math.min(l, end - at), step * 0.4); at += l + step * 0.4; } } };
/** The start page of the manual, as the tablet shows it until you pick it up: chapters on the left, the jet beside them. */
const start = (c: Pen, w: number, h: number) => {
  c.fillStyle = '#0d1719'; c.fillRect(0, 0, w, h); c.fillStyle = '#132326'; c.fillRect(0, 0, w * 0.24, h);
  for (let k = 0; k < 8; k++) { c.fillStyle = k ? '#1c3236' : '#ffb84d'; c.fillRect(w * 0.02, h * (0.06 + k * 0.105), w * 0.2, h * 0.08); c.fillStyle = k ? '#a9b8ae' : '#10201c'; c.fillRect(w * 0.035, h * (0.09 + k * 0.105), w * (0.08 + (k * 5 % 4) * 0.022), h * 0.02); }
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#ffb84d'; c.font = `bold ${h * 0.15}px ${FONT}`; c.fillText('PILOT', w * 0.62, h * 0.17); c.fillText('MANUAL', w * 0.62, h * 0.33);
  side(c, w * 0.32, h * 0.66, w * 0.6, '#8fb3ac'); c.fillStyle = '#8ff0c4'; c.font = `bold ${h * 0.075}px ${FONT}`; c.fillText('JAS 39 E', w * 0.62, h * 0.87);
};
/** The front of its case after years on the flight line: paint gone along the edges, scratches, grime, and a strip of tape with its number. */
const worn = (c: Pen, w: number, h: number) => {
  const any = (k: number) => { const q = Math.sin(k * 127.1 + 11.7) * 43758.5453; return q - Math.floor(q); };
  c.fillStyle = '#4a5140'; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 2600; k++) { c.fillStyle = k % 2 ? '#0000000f' : '#ffffff0b'; c.fillRect(any(k) * w, any(k + 0.3) * h, 2 + any(k + 0.6) * 9, 2 + any(k + 0.8) * 5); }
  // The paint is rubbed thin along the edges, and chipped to the bare shell in a few places
  for (let k = 0; k < 1500; k++) { const along = any(k + 1000), deep = any(k + 2000) ** 4 * h * 0.03, r = 0.8 + any(k + 3000) ** 3 * 4, flat = k % 4 < 2, [x, y] = [[along * w, deep], [along * w, h - deep], [deep, along * h], [w - deep, along * h]][k % 4], thin = Math.sin(along * 23 + k % 4) + Math.sin(along * 61); if (thin < 0.1) continue; c.fillStyle = k % 9 ? '#7d836c70' : '#a3a69690'; c.beginPath(); c.ellipse(x, y, r * (flat ? 2.6 : 0.8), r * (flat ? 0.8 : 2.6), 0, 0, 7); c.fill(); }
  const dirt = c.createLinearGradient(0, h * 0.86, 0, h); dirt.addColorStop(0, '#1a181000'); dirt.addColorStop(1, '#1a181060'); c.fillStyle = dirt; c.fillRect(0, h * 0.86, w, h * 0.14);
  for (let k = 0; k < 130; k++) { const x = any(k + 4000) * w, y = any(k + 5000) * h, a = any(k + 6000) * 3.2, l = 10 + any(k + 7000) ** 2 * 90; c.strokeStyle = k % 3 ? '#a4a89648' : '#15181570'; c.lineWidth = 0.8 + any(k + 8000) * 1.6; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.save(); c.translate(w * 0.76, h * 0.967); c.rotate(-0.012); c.fillStyle = '#d8d2b8'; c.fillRect(-w * 0.075, -h * 0.019, w * 0.15, h * 0.038); c.fillStyle = '#6b644a40'; c.fillRect(-w * 0.075, h * 0.011, w * 0.15, h * 0.008); c.fillStyle = '#23282a'; c.font = `bold ${h * 0.028}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('ALERT 07', 0, h * 0.002); c.restore();
};
/** What a squadron pins up: the taxi chart of the airfield in the middle, large, and round it a weather chart, the roster, orders, and a photograph. */
const notes = (c: Pen, w: number, h: number) => {
  c.fillStyle = '#8f7450'; c.fillRect(0, 0, w, h); for (let k = 0; k < 9000; k++) { c.fillStyle = ['#6f5637', '#a88b62', '#7c623f', '#b59a72'][k % 4] + '70'; c.fillRect((k * 7919) % w, (k * 104729 + k * k * 31) % h, 1.5 + k % 3, 1.5 + k % 2); }
  const card = (x: number, y: number, a: number, b: number, turn: number, hue: string, draw: (W: number, H: number) => void, pins = ['#a8281c']) => { const W = a * w, H = b * h; c.save(); c.translate(x * w, y * h); c.rotate(turn); c.shadowColor = '#0009'; c.shadowBlur = 9; c.shadowOffsetX = 3; c.shadowOffsetY = 5; c.fillStyle = hue; c.fillRect(0, 0, W, H); c.shadowColor = 'transparent'; const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ffffff18'); g.addColorStop(1, '#0000001c'); c.fillStyle = g; c.fillRect(0, 0, W, H); draw(W, H); pins.forEach((p, k) => { const X = W * (k + 1) / (pins.length + 1), Y = H * 0.025 + 5; c.fillStyle = '#0006'; c.beginPath(); c.arc(X + 3, Y + 4, 7, 0, 7); c.fill(); c.fillStyle = p; c.beginPath(); c.arc(X, Y, 7, 0, 7); c.fill(); c.fillStyle = '#fff9'; c.beginPath(); c.arc(X - 2, Y - 2, 2, 0, 7); c.fill(); }); c.restore(); };
  const write = (t: string, x: number, y: number, size: number, hue = '#23282a', align: CanvasTextAlign = 'left') => { c.fillStyle = hue; c.font = `bold ${size}px ${FONT}`; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(t, x, y); };
  // The taxi chart of this airfield, from the places that are really there. North is up; it is drawn wider than it is, and the runway goes on past the top
  card(0.335, 0.05, 0.345, 0.88, -0.006, '#ece8da', (W, H) => {
    const INK = '#23282a', PAVE = '#a9adaa', X = (x: number) => W * (0.2 + x * 0.00163), Y = (z: number) => H * (0.28 + z * 0.000455), top = H * 0.165, foot = H * 0.935;
    const block = (x: number, z: number, a: number, b: number, hue: string) => { c.fillStyle = hue; c.fillRect(X(x - a), Y(z - b), X(x + a) - X(x - a), Y(z + b) - Y(z - b)); };
    write('TAXI CHART', W * 0.07, H * 0.085, H * 0.042); write('NOT TO SCALE', W * 0.07, H * 0.124, H * 0.02, '#5d6462'); c.fillStyle = INK; c.fillRect(W * 0.07, H * 0.145, W * 0.86, 3);
    c.save(); c.beginPath(); c.rect(W * 0.05, top, W * 0.9, foot - top); c.clip(); c.fillStyle = '#cfd6bf'; c.fillRect(W * 0.05, top, W * 0.9, foot - top);
    // Taxiway with its lines to the runway, the apron, and the ground before each shelter
    block(TAXIWAY, 500, 13, 700, PAVE); for (const z of EXITS) block(95, z, 75, 16, PAVE); block(290, 490, 120, 250, PAVE); for (const z of SHELTERS) block(205, z, 40, 13, PAVE);
    block(0, 0, FIELD.halfWidth + 6, FIELD.halfLength, '#3d4344'); c.strokeStyle = '#f2efe4'; c.lineWidth = 3; c.setLineDash([16, 12]); c.beginPath(); c.moveTo(X(0), top); c.lineTo(X(0), Y(1270)); c.stroke(); c.setLineDash([]); write('36', X(0), Y(1325), H * 0.027, '#f2efe4', 'center');
    // Hangars, tower and fuel, and the three shelters with their numbers
    for (let k = 0; k < 4; k++) block(390, 320 + k * 120, 34, 38, '#4f5a5c'); block(300, 150, 16, 20, '#a8281c'); block(398, 170, 19, 14, '#4f5a5c');
    write('TOWER', X(300), Y(85), H * 0.026, INK, 'center'); write('FUEL', X(398), Y(85), H * 0.026, INK, 'center'); write('HANGARS', X(278), Y(500), H * 0.026, INK, 'center');
    SHELTERS.forEach((z, k) => { block(262, z, 24, 29, '#5c6b48'); write(`${k + 1}`, X(262), Y(z), H * 0.025, '#f2efe4', 'center'); }); write('SHELTERS', X(300), Y(SHELTERS[1]), H * 0.026);
    // Somebody has marked the way out of shelter 3 in blue: along the taxiway to the bars, where you call the tower
    c.strokeStyle = c.fillStyle = '#1f4f8a'; c.lineWidth = 5; c.lineJoin = 'round'; c.beginPath(); for (const [x, z] of [[232, SHELTER.z], [TAXIWAY, SHELTER.z], [TAXIWAY, OUT.line], [OUT.hold + 16, OUT.line]]) c.lineTo(X(x), Y(z)); c.stroke(); c.beginPath(); c.moveTo(X(OUT.hold + 6), Y(OUT.line)); c.lineTo(X(OUT.hold + 26), Y(OUT.line) - 10); c.lineTo(X(OUT.hold + 26), Y(OUT.line) + 10); c.fill();
    c.fillStyle = '#a8281c'; c.fillRect(X(OUT.hold) - 5, Y(OUT.line - 24), 5, Y(48) - Y(0)); write('HOLD, CALL TOWER', X(OUT.hold - 14), Y(OUT.line + 62), H * 0.026, '#a8281c');
    c.fillStyle = INK; c.beginPath(); c.moveTo(W * 0.1, H * 0.185); c.lineTo(W * 0.125, H * 0.235); c.lineTo(W * 0.1, H * 0.224); c.lineTo(W * 0.075, H * 0.235); c.fill(); write('N', W * 0.1, H * 0.255, H * 0.026, INK, 'center');
    c.restore(); c.strokeStyle = INK; c.lineWidth = 2; c.strokeRect(W * 0.05, top, W * 0.9, foot - top);
  }, ['#27364a', '#27364a']);
  // Weather: pressure lines over the coast of Norway
  card(0.035, 0.06, 0.265, 0.4, 0.012, '#e4e6df', (W, H) => {
    c.save(); c.beginPath(); c.rect(W * 0.05, H * 0.12, W * 0.9, H * 0.8); c.clip(); c.fillStyle = '#c7d6da'; c.fillRect(0, 0, W, H); c.fillStyle = '#d6d2b8'; c.strokeStyle = '#5d665f'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(W, H * 0.05); for (const [x, y] of [[0.86, 0.12], [0.74, 0.2], [0.66, 0.31], [0.52, 0.42], [0.46, 0.55], [0.38, 0.62], [0.36, 0.74], [0.43, 0.82], [0.5, 0.78], [0.55, 0.88], [0.62, 0.84], [0.63, 0.68], [0.7, 0.56], [0.8, 0.44], [0.82, 0.54], [0.74, 0.66], [0.78, 0.76], [1, 0.72]]) c.lineTo(x * W, y * H); c.fill(); c.stroke();
    c.strokeStyle = '#34506b'; c.lineWidth = 1.6; for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse(W * 0.2, H * 0.36, W * (0.07 + k * 0.085), H * (0.06 + k * 0.08), 0.5 + k * 0.05, 0, 7); c.stroke(); } write('L', W * 0.2, H * 0.36, H * 0.11, '#a8281c', 'center'); write('H', W * 0.85, H * 0.8, H * 0.11, '#1f4f8a', 'center');
    c.strokeStyle = c.fillStyle = '#1f4f8a'; c.lineWidth = 3; c.beginPath(); c.arc(W * 0.02, H * 0.72, W * 0.46, -0.95, 0.15); c.stroke(); for (let k = 0; k < 6; k++) { const a = -0.88 + k * 0.18; c.beginPath(); c.arc(W * 0.02 + Math.cos(a) * W * 0.47, H * 0.72 + Math.sin(a) * W * 0.47, W * 0.022, 0, 7); c.fill(); } c.restore(); write('WEATHER 12Z', W * 0.05, H * 0.07, H * 0.055);
  });
  // The roster of the week
  card(0.045, 0.51, 0.26, 0.42, -0.018, '#ebe7da', (W, H) => {
    write('ALERT ROSTER', W * 0.06, H * 0.12, H * 0.062); c.strokeStyle = '#4b5254'; c.lineWidth = 1.4; for (let k = 0; k <= 8; k++) { c.beginPath(); c.moveTo(W * 0.06, H * (0.19 + k * 0.09)); c.lineTo(W * 0.94, H * (0.19 + k * 0.09)); c.stroke(); } for (const x of [0.06, 0.28, 0.5, 0.72, 0.94]) { c.beginPath(); c.moveTo(W * x, H * 0.19); c.lineTo(W * x, H * 0.91); c.stroke(); }
    ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'].forEach((d, k) => { write(d, W * 0.1, H * (0.327 + k * 0.09), H * 0.045); for (let n = 0; n < 3; n++) { if ((k + n * 2) % 5 === 1) { c.fillStyle = '#d8a83a90'; c.fillRect(W * (0.285 + n * 0.22), H * (0.285 + k * 0.09), W * 0.21, H * 0.08); } c.strokeStyle = '#2b4470'; c.lineWidth = 2; c.beginPath(); for (let t = 0; t < 12; t++) c.lineTo(W * (0.31 + n * 0.22 + t * 0.012), H * (0.33 + k * 0.09 + 0.014 * Math.sin(t * 1.9 + k * 3 + n * 5))); c.stroke(); } });
  });
  // Your jet over the hills, and standing orders with a stamp
  card(0.72, 0.06, 0.24, 0.32, 0.022, '#efede6', (W, H) => { const g = c.createLinearGradient(0, H * 0.06, 0, H * 0.94); g.addColorStop(0, '#6d8ba6'); g.addColorStop(0.55, '#c3cdd2'); g.addColorStop(0.56, '#7d8b92'); g.addColorStop(1, '#4e5d5e'); c.fillStyle = g; c.fillRect(W * 0.05, H * 0.06, W * 0.9, H * 0.88); c.fillStyle = '#dfe5e8'; c.beginPath(); c.moveTo(W * 0.05, H * 0.62); for (let k = 0; k <= 30; k++) c.lineTo(W * (0.05 + k * 0.03), H * (0.56 - 0.07 * Math.abs(Math.sin(k * 0.9)) - 0.03 * Math.sin(k * 2.3))); c.lineTo(W * 0.95, H * 0.66); c.fill(); side(c, W * 0.14, H * 0.44, W * 0.7, '#2c3438'); });
  card(0.725, 0.45, 0.235, 0.48, -0.012, '#e9e4d2', (W, H) => { c.fillStyle = '#a8281c'; c.fillRect(W * 0.08, H * 0.075, W * 0.84, H * 0.012); write('STANDING', W * 0.08, H * 0.135, H * 0.052); write('ORDERS', W * 0.08, H * 0.195, H * 0.052); c.fillStyle = '#4e5254'; print(c, W * 0.08, H * 0.27, W * 0.84, 9, H * 0.036, 3); print(c, W * 0.08, H * 0.63, W * 0.84, 5, H * 0.036, 8); c.save(); c.translate(W * 0.66, H * 0.87); c.rotate(-0.22); c.strokeStyle = '#2b4470b0'; c.lineWidth = 3; c.strokeRect(-W * 0.24, -H * 0.045, W * 0.48, H * 0.09); write('VALID', 0, 0, H * 0.055, '#2b4470b0', 'center'); c.restore(); }, ['#c9a227']);
};
/** The jet from the side, nose to the left, `l` long. */
function side(c: Pen, x: number, y: number, l: number, hue: string) {
  c.fillStyle = hue; c.beginPath(); [[0, 0.012], [0.09, -0.008], [0.16, -0.022], [0.2, -0.052], [0.25, -0.066], [0.31, -0.06], [0.36, -0.042], [0.6, -0.044], [0.68, -0.052], [0.79, -0.17], [0.89, -0.175], [0.88, -0.05], [0.94, -0.034], [1, -0.022], [1, 0.02], [0.93, 0.03], [0.7, 0.042], [0.4, 0.046], [0.3, 0.05], [0.22, 0.034], [0.08, 0.026]].forEach(([a, b]) => c.lineTo(x + a * l, y + b * l)); c.fill();
  c.fillStyle = '#0005'; c.beginPath(); c.moveTo(x + 0.42 * l, y + 0.006 * l); c.lineTo(x + 0.9 * l, y + 0.014 * l); c.lineTo(x + 0.86 * l, y + 0.026 * l); c.lineTo(x + 0.5 * l, y + 0.02 * l); c.fill(); c.fillStyle = '#ffffff30'; c.beginPath(); c.ellipse(x + 0.25 * l, y - 0.05 * l, 0.045 * l, 0.01 * l, -0.05, 0, 7); c.fill();
}
/** The opening film runs on the screen: the sun comes up behind the jet. */
const dawn = (c: Pen, w: number, h: number) => {
  const g = c.createLinearGradient(0, 0, 0, h * 0.72); g.addColorStop(0, '#131f38'); g.addColorStop(0.45, '#4b4a66'); g.addColorStop(0.8, '#c97b58'); g.addColorStop(1, '#ffd08a'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const s = c.createRadialGradient(w * 0.66, h * 0.62, 0, w * 0.66, h * 0.62, h * 0.7); s.addColorStop(0, '#fff3cf'); s.addColorStop(0.07, '#ffe0a0e0'); s.addColorStop(0.3, '#ffb06650'); s.addColorStop(1, '#ffb06600'); c.fillStyle = s; c.fillRect(0, 0, w, h);
  for (let k = 0; k < 7; k++) { c.fillStyle = `rgba(${60 + k * 14},${46 + k * 9},70,0.22)`; c.beginPath(); c.ellipse(w * ((k * 37 % 100) / 100), h * (0.2 + k * 0.055), w * (0.24 + (k % 3) * 0.09), h * 0.012, 0, 0, 7); c.fill(); }
  for (let r = 0; r < 4; r++) { c.fillStyle = ['#8a6a70', '#5f5265', '#3b3c50', '#1c2230'][r]; c.beginPath(); c.moveTo(0, h); for (let k = 0; k <= 120; k++) { const x = k / 120, y = 0.6 + r * 0.07 - (0.075 - r * 0.01) * Math.abs(Math.sin(x * (6 + r * 2.4) + r * 2.1)) - 0.022 * Math.abs(Math.sin(x * 23 + r)) - 0.008 * Math.sin(x * 71 + r * 3); c.lineTo(x * w, y * h); } c.lineTo(w, h); c.fill(); }
  c.save(); c.translate(w * 0.17, h * 0.4); c.rotate(-0.07); side(c, 0, 0, w * 0.5, '#0d1119'); c.restore(); const f = c.createRadialGradient(w * 0.685, h * 0.345, 0, w * 0.685, h * 0.345, h * 0.075); f.addColorStop(0, '#fff2d0'); f.addColorStop(0.3, '#ffb45ab0'); f.addColorStop(1, '#ff8a3000'); c.fillStyle = f; c.fillRect(w * 0.6, h * 0.24, w * 0.2, h * 0.2);
  c.fillStyle = '#05070b'; c.fillRect(0, 0, w, h * 0.06); c.fillRect(0, h * 0.94, w, h * 0.06);
};
/** What the simulator shows while nobody sits in it: a horizon of green lines, and a target that drifts through the sight. */
function demo(c: Pen, w: number, h: number, t: number) {
  c.fillStyle = '#04120d'; c.fillRect(0, 0, w, h); const roll = Math.sin(t * 0.5) * 0.16, up = h * (0.56 + 0.04 * Math.sin(t * 0.37)); c.save(); c.translate(w / 2, up); c.rotate(roll); c.strokeStyle = '#2fae7c'; c.lineWidth = 3;
  c.beginPath(); c.moveTo(-w, 0); c.lineTo(w, 0); for (let k = 0; k < 9; k++) { const y = h * 0.62 / (1 + (8 - k + 1 - t * 0.9 % 1) * 0.85); c.moveTo(-w, y); c.lineTo(w, y); } for (let k = -9; k <= 9; k++) { c.moveTo(k * w * 0.028, 0); c.lineTo(k * w * 0.3, h * 0.75); } c.stroke();
  c.fillStyle = '#04120d'; c.strokeStyle = '#8ff0c4'; for (const [x, a, b] of [[-0.62, 0.3, 0.14], [-0.3, 0.2, 0.09], [0.34, 0.34, 0.17], [0.72, 0.25, 0.11]]) { c.beginPath(); c.moveTo((x - a / 2) * w, 0); c.lineTo((x - a * 0.1) * w, -b * h); c.lineTo((x + a * 0.08) * w, -b * h * 0.72); c.lineTo((x + a * 0.2) * w, -b * h * 0.86); c.lineTo((x + a / 2) * w, 0); c.fill(); c.stroke(); } c.restore();
  const x = w * (0.5 + 0.16 * Math.sin(t * 0.8)), y = h * (0.33 + 0.07 * Math.sin(t * 1.1)), s = h * 0.05; c.strokeStyle = c.fillStyle = '#ffb84d'; c.lineWidth = 4; c.strokeRect(x - s, y - s, s * 2, s * 2); c.beginPath(); c.moveTo(x - s * 0.6, y + s * 0.2); c.lineTo(x, y - s * 0.3); c.lineTo(x + s * 0.6, y + s * 0.2); c.lineTo(x, y); c.fill();
  c.strokeStyle = '#8ff0c4'; c.beginPath(); c.arc(w / 2, h * 0.38, h * 0.11, 0, 7); c.moveTo(w / 2 - h * 0.2, h * 0.38); c.lineTo(w / 2 - h * 0.05, h * 0.38); c.moveTo(w / 2 + h * 0.05, h * 0.38); c.lineTo(w / 2 + h * 0.2, h * 0.38); c.stroke();
  if (t % 1.6 < 1.1) { c.fillStyle = '#ffb84d'; c.font = `bold ${h * 0.085}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('READY', w / 2, h * 0.9); }
  c.fillStyle = '#0003'; for (let k = 0; k < h; k += 5) c.fillRect(0, k, w, 2);
}

/** Where the view outside stands behind the window. */
const YARD = { x: 0.6, y: -0.78, z: 6 };
/**
 * The two wings of the building on both sides of the window, seen from outside: the doors lead into them. The one with the lockers reaches farther out;
 * the one with operations is a passage beside the window that turns away behind the wall, so the tower stays in view.
 */
function wings(b: Shape) {
  const wall = 0x59645c, rib = 0x65716a, foot = 0x6c6a64, edge = 0x4d5856, back = WALL - DEEP, low = YARD.y - 0.2, top = ROOF + 0.35, long = 14;
  b.through(([x, y, z]) => [YARD.x - x, y - YARD.y, YARD.z - z], () => {
    for (const [s, inner, out] of [[-1, LEFT_DOOR + 0.7 + 0.1, 1.9], [1, RIGHT_DOOR - 0.7 + 0.06, 1.3]] as const) {
      const mid = inner + s * long / 2, z = back - out / 2;
      b.box(mid, z, long / 2, low, top, out / 2, wall, undefined, 0); b.box(mid, z, long / 2 + 0.02, low, YARD.y + 0.55, out / 2 + 0.02, foot, undefined, 0);
      // Clad in ribbed steel
      for (let k = 0; k < Math.floor(out / 0.18); k++) b.box(inner - s * 0.012, back - 0.09 - k * 0.18, 0.014, YARD.y + 0.55, top, 0.045, rib, undefined, 0.004);
      for (let k = 0; k < 24; k++) b.box(inner + s * (0.09 + k * 0.18), back - out - 0.012, 0.045, YARD.y + 0.55, top, 0.014, rib, undefined, 0.004);
      // The edge of the roof stands out a little, with snow on it, and a pipe brings the water down at the corner
      b.box(mid, z, long / 2 + 0.09, top, top + 0.16, out / 2 + 0.09, edge, undefined, 0); b.box(mid, z, long / 2 + 0.05, top + 0.16, top + 0.3, out / 2 + 0.05, 0xdfe4ec, undefined, 0.05);
      const p = inner - s * 0.05, c = back - out + 0.12; b.rod([p, YARD.y, c], [p, top, c], 0.035, edge, 10); for (const y of [0.2, 1.4, 2.6]) b.box(p, c, 0.045, y, y + 0.03, 0.045, 0x2f3638, undefined, 0);
      // A lamp on the wall, and the pipe with its cable
      const q = back - out * 0.45, h = s < 0 ? 2.5 : 2.02; b.box(inner - s * 0.04, q, 0.035, h, h + 0.22, 0.07, edge, undefined, 0.005); b.box(inner - s * 0.09, q, 0.03, h + 0.02, h + 0.19, 0.05, LIT, undefined, 0); b.rod([inner - s * 0.045, h + 0.2, q], [inner - s * 0.045, top, q], 0.012, 0x8a949b, 8);
    }
    // Fresh air for the passage to operations: a grille with slats
    { const x = RIGHT_DOOR - 0.64, z = back - 0.72; b.box(x - 0.03, z, 0.03, 1.12, 1.52, 0.24, edge, undefined, 0.006); for (let k = 0; k < 7; k++) b.box(x - 0.068, z, 0.012, 1.155 + k * 0.05, 1.18 + k * 0.05, 0.21, 0x7d8984, undefined, 0.003); }
    // Light in the window of the lockers
    const x = LEFT_DOOR + 0.8, z = back - 1.0; b.box(x + 0.012, z, 0.012, 1.18, 2.12, 0.42, edge, undefined, 0); b.box(x + 0.026, z, 0.006, 1.24, 2.06, 0.36, LIT, undefined, 0); b.box(x + 0.036, z, 0.008, 1.24, 2.06, 0.018, edge, undefined, 0); b.box(x + 0.05, z, 0.05, 1.12, 1.17, 0.46, foot, undefined, 0);
  });
}

/** Where each thing is, as the corners of a box round it. */
/** Standing at the window: eyes this high and this far from the glass, what the picture takes in from top to bottom, and how far you step aside to look along the wall. */
const STAND = { high: -FLOOR, off: 0.7, tall: 43 * Math.PI / 180, aside: 0.95, near: 0.2 };
const BOXES: Record<Exclude<Spot, 'school' | 'manual'>, [P, P]> = {
  pilots: [[LEFT_DOOR - 0.55, 0, WALL], [LEFT_DOOR + 0.55, 2.17, WALL + 0.06]], europe: [[RIGHT_DOOR - 0.55, 0, WALL], [RIGHT_DOOR + 0.55, 2.17, WALL + 0.06]],
  film: [[SET.x - SET.wide / 2, SET.y - SET.high / 2 - 0.02, SET.z], [SET.x + SET.wide / 2, SET.y + SET.high / 2, SET.z]], help: [[-3.31, 1.28, WALL + 0.04], [-2.19, 2.12, WALL + 0.04]],
  // Nobody tells you: whoever goes to the coffee maker finds the window.
  window: [[0.5, 0.83, WALL + 0.2], [0.74, 1.24, WALL + 0.5]],
};
const EYE: P = [-0.3, 1.5, 0.6];
/** Plain light that starts the room's own light off, and then goes. */
const SEED = 1.1;
export interface Rect { x0: number; y0: number; x1: number; y1: number }

/** The squadron's ready room, from which every other place is reached. Whoever sat here has just gone: the mug still steams. */
export class ReadyRoom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 16 / 9, 0.05, 400);
  private sim = new THREE.Group(); private tablet = new THREE.Group(); private jet = new Gripen();
  private doors = { pilots: leaf('A 03  KIT'), europe: leaf('A 04  OPS') }; private swing = { pilots: 0, europe: 0 };
  private tube = sheet(TUBE.wide, TUBE.high - TUBE.low, 768, true, (c, w, h) => demo(c, w, h, 0.6)); private set = sheet(SET.wide, SET.high, 1024, true, dawn);
  private halo = new THREE.PointLight(0x9affd0, 0, 2.2, 1.8); private steam: THREE.Sprite[] = [];
  private walls: THREE.Vector3[]; private corners: Record<Spot, THREE.Vector3[]>;
  private yard = new THREE.Scene(); private seed = new THREE.HemisphereLight(0xf3efe4, 0x8c8a80, SEED); private sky = new THREE.Mesh(new THREE.PlaneGeometry(PANE.right - PANE.left, PANE.high - PANE.low), new THREE.MeshBasicMaterial({ color: 0xd9b4b0 })); private lit = false; private was = -1; private stir = 0;
  private glazing = new THREE.Mesh(new THREE.PlaneGeometry(PANE.right - PANE.left, PANE.high - PANE.low), new THREE.MeshStandardMaterial({ color: 0x8fa3a0, roughness: 0.04, transparent: true, opacity: 0.1, depthWrite: false })); private halls: THREE.Object3D | undefined;
  private time = 0; private drawn = 0; private seen: Framing | null = null; private from: Framing | null = null; private walk = 1; private at: Spot | null = null;
  /** You, at the window. Made when you first go there. */
  private coffee: Coffee | null = null; private puff!: THREE.Texture; private stood = '';
  /** Motion off. */
  still = false;
  /** What the hand or the keyboard points at. */
  over: Spot | null = null;
  /** The window is small: the tablet comes so near that its case is out of the picture. */
  close = false;
  /** The simulator calls for new players. */
  calling = false;

  /** Give back all memory. The room is built anew for the next visit. */
  dispose() { release(this.scene, this.yard); }
  /** The graphics chip has lost its memory, as an iPad's does at times: the light and the shadows drawn once are gone, so draw them again. */
  relight() { this.lit = false; }
  /** `light`: for phones and tablets. The shadows of the four lamps then take 32 MB instead of 128. */
  constructor(light = false) {
    this.sim.position.set(SIM.x, 0, SIM.z); this.sim.rotation.y = SIM.turn; this.tube.m.position.set(0, (TUBE.low + TUBE.high) / 2, TUBE.z + 0.012);
    this.halo.position.set(0, (TUBE.low + TUBE.high) / 2, TUBE.z + 0.5); this.sim.add(trainer(), this.tube.m, this.halo);
    this.set.m.position.set(SET.x, SET.y, SET.z + 0.0005);
    const board = sheet(1.05, 0.77, 1400, false, notes); board.m.position.set(-2.75, 1.7, WALL + 0.046); const badge = sheet(0.46, 0.46, 512, false, crest); (badge.m as THREE.Mesh).geometry = new THREE.CircleGeometry(0.2, 64); badge.m.position.set(-2.75, 2.5, WALL + 0.012);
    // Two clocks, and the lamps that show how soon the jets must be in the air
    const clocks = sheet(0.86, 0.19, 1024, true, (c, w, h) => { c.fillStyle = '#0c0e0f'; c.fillRect(0, 0, w, h); for (const [k, t, n] of [[0, '17:42', 'LOCAL'], [1, '15:42', 'ZULU']] as const) { c.fillStyle = '#b9bdb8'; c.font = `bold ${h * 0.17}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(n, w * (0.25 + k * 0.5), h * 0.17); c.fillStyle = '#ff4a30'; c.font = `bold ${h * 0.6}px ${FONT}`; c.fillText(t, w * (0.25 + k * 0.5), h * 0.62); } }); clocks.m.position.set(-0.42, 2.6, WALL + 0.046);
    const state = sheet(0.86, 0.19, 1024, true, (c, w, h) => { c.fillStyle = '#0c0e0f'; c.fillRect(0, 0, w, h); ['15 MIN', '5 MIN', '2 MIN', 'SCRAMBLE'].forEach((t, k) => { const x = w * [0.015, 0.265, 0.48, 0.695][k], q = w * [0.24, 0.205, 0.205, 0.29][k]; c.fillStyle = k === 0 ? '#5fe08a' : k === 3 ? '#3a1410' : '#262a26'; c.fillRect(x, h * 0.16, q, h * 0.68); c.fillStyle = k === 0 ? '#0c2415' : k === 3 ? '#8c4a40' : '#6d736c'; c.font = `bold ${h * 0.215}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x + q / 2, h * 0.51); }); }); state.m.position.set(0.72, 2.6, WALL + 0.046);
    for (const [k, x] of [['pilots', LEFT_DOOR], ['europe', RIGHT_DOOR]] as const) { this.doors[k].position.set(x - DOOR.half + 0.01, 0, WALL + 0.02); this.scene.add(this.doors[k]); }
    // Snow outside, and your jet waiting in the evening light before its shelter. It has its own light, so it is a scene of its own.
    const view = new Outdoors('evening', { fresh: true, base: true, own: wings, jet: { x: -2.4, z: 69, yaw: 2.15 - Math.PI }, home: { x: -7.5, z: 113, turn: 0.32 } }); view.rotation.y = Math.PI; view.position.set(YARD.x, YARD.y, YARD.z); this.jet.update(1, false, 0); this.jet.steer(NEUTRAL, 10); this.jet.manned = false; this.jet.group.position.set(3, 1.62, -63); this.jet.group.rotation.y = 2.15;
    const low = new THREE.DirectionalLight(0xffc9a0, 1.7); low.position.set(-30, 14, 10); this.yard.add(view, solid(this.jet.group), low, new THREE.HemisphereLight(0xe6d6e2, 0xaab4c6, 1.5));
    const puff = document.createElement('canvas'); puff.width = puff.height = 64; const c = puff.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#ffffff50'); g.addColorStop(1, '#ffffff00'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); const map = this.puff = new THREE.CanvasTexture(puff);
    for (let k = 0; k < 5; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false })); this.steam.push(s); this.scene.add(s); }
    for (const [x, z] of LAMPS) {
      const l = new THREE.SpotLight(0xfff9f2, z < 0 ? 9.5 : 8.5, 0, 1.42, 0.4, 1); l.position.set(x, 2.68, z); l.target.position.set(x, 0, z - 0.25); l.castShadow = true; l.shadow.mapSize.setScalar(light ? 1024 : 2048); l.shadow.camera.near = 0.15; l.shadow.camera.far = 11; l.shadow.radius = 5; l.shadow.normalBias = 0.012; l.shadow.bias = -0.0006; this.scene.add(l, l.target);
    }
    const kit = gear(); kit.position.set(2.92, -0.0, WALL + 0.03 + BOX.deep); const lid = new Stuff(); lid.through(placed(-3.06, 0.455 + 0.135, WALL + 0.25, 0, 0.3), () => lid.of('gloss', () => helmet(lid, lid)));
    const stuff = matter({ low: [-SIDE, 0, WALL], high: [SIDE, ROOF, NEAR], eye: EYE });
    // A flying chart on the table, folded open at the coast
    const chart = sheet(0.62, 0.46, 1400, false, (c, w, h) => {
      c.fillStyle = '#c4d3d2'; c.fillRect(0, 0, w, h); const land = (dx: number, hue: string) => { c.fillStyle = hue; c.beginPath(); c.moveTo(w, 0); for (let k = 0; k <= 160; k++) { const t = k / 160; c.lineTo(w * (0.58 + dx - 0.34 * t + 0.045 * Math.sin(t * 17) + 0.022 * Math.sin(t * 53 + 1) + 0.01 * Math.sin(t * 131)), h * t); } c.lineTo(w, h); c.fill(); }; land(-0.012, '#a9bfc0'); land(0, '#d9d5b4'); land(0.13, '#cdbf93'); land(0.24, '#b9a274');
      c.strokeStyle = '#51606080'; c.lineWidth = 1.5; for (let k = 1; k < 8; k++) { c.strokeRect(w * k / 8, -2, 0, h + 4); c.strokeRect(-2, h * k / 6, w + 4, 0); } c.strokeStyle = '#8a2f6a'; c.lineWidth = 3; for (const [x, y, q] of [[0.46, 0.4, 0.1], [0.3, 0.72, 0.075]]) { c.beginPath(); c.arc(w * x, h * y, w * q, 0, 7); c.stroke(); c.strokeRect(w * x - 9, h * y - 9, 18, 18); }
      c.strokeStyle = '#1d2f4a'; c.lineWidth = 4; c.beginPath(); for (const [x, y] of [[0.46, 0.4], [0.2, 0.28], [0.12, 0.52], [0.3, 0.72]]) c.lineTo(w * x, h * y); c.stroke(); c.fillStyle = '#3a4444'; for (let k = 0; k < 26; k++) c.fillRect(w * ((k * 37 % 90) / 100 + 0.04), h * ((k * 53 % 88) / 100 + 0.05), 26 + k * 7 % 34, 5); c.fillStyle = '#0000000c'; for (const x of [0.25, 0.5, 0.75]) { c.fillRect(w * x, 0, w * 0.125, h); c.fillStyle = '#ffffff14'; }
    }); chart.m.material.color.setScalar(0.55); chart.m.rotation.set(-Math.PI / 2, 0, -0.1); chart.m.position.set(-1.62, 0.7434, -1.03);
    const { glass: pane } = TABLET, lit = sheet(pane.wide, pane.high - pane.low, 1024, true, start), shell = sheet(TABLET.wide - 0.01, TABLET.high - 0.01, 2048, false, worn, 0.7), stand = new THREE.Group(); lit.m.position.set(0, (pane.low + pane.high) / 2, 0.0012); shell.m.position.set(0, TABLET.high / 2, 0.0004);
    this.tablet.position.set(0, TABLET.thick * Math.sin(TABLET.lean), TABLET.front); this.tablet.rotation.x = -TABLET.lean; this.tablet.add(shell.m, lit.m); stand.add(this.tablet); stand.position.set(TABLET.x, TABLET.y, TABLET.z); stand.rotation.y = TABLET.turn;
    // While the room lights itself, the evening sky stands in the window.
    this.sky.position.set((PANE.left + PANE.right) / 2, (PANE.low + PANE.high) / 2, WALL - DEEP + 0.02); const glass = this.glazing; glass.position.copy(this.sky.position); glass.position.z += 0.02;
    this.scene.add(room(), this.sim, this.set.m, board.m, badge.m, clocks.m, state.m, chart.m, stand, kit, solid(lid.mesh()), this.sky, glass, this.seed); dress(this.scene, stuff, KIT, 'enamel');
    this.halls = this.scene.getObjectByName('halls'); this.sim.updateMatrixWorld(true); stand.updateMatrixWorld(true);
    this.walls = [-4.62, 5.15].flatMap(x => [0.12, 2.98].map(y => V(x, y, WALL)));
    const box = ([a, b]: [P, P]) => [a[0], b[0]].flatMap(x => [a[1], b[1]].flatMap(y => [a[2], b[2]].map(z => V(x, y, z)))), inTablet = (a: P, b: P) => box([a, b]).map(p => p.applyMatrix4(this.tablet.matrixWorld)), inSim = (a: P, b: P) => box([a, b]).map(p => p.applyMatrix4(this.sim.matrixWorld));
    this.corners = { pilots: box(BOXES.pilots), europe: box(BOXES.europe), film: box(BOXES.film), help: box(BOXES.help), window: box(BOXES.window), manual: inTablet([-TABLET.wide / 2, 0, -TABLET.thick], [TABLET.wide / 2, TABLET.high, 0.004]), school: [...inSim([-0.66, TUBE.low, TUBE.z - 0.05], [0.66, TUBE.high + 0.08, TUBE.z]), ...inSim([-0.47, 0.05, CUT], [0.47, 1, CUT])] };
  }
  /** The glass of the simulator: its four corners. */
  private glass() { const { wide, low, high, z } = TUBE; return [-1, 1].flatMap(s => [low, high].map(y => V(s * wide / 2, y, z + 0.012).applyMatrix4(this.sim.matrixWorld))); }
  /** The glass of the tablet: its four corners. */
  private page() { const { wide, low, high } = TABLET.glass; return [-1, 1].flatMap(s => [low, high].map(y => V(s * wide / 2, y, 0.0012).applyMatrix4(this.tablet.matrixWorld))); }
  private framing(at: Spot | null, free: Free): Framing {
    const wide = frame(V(-0.35, 1.62, 5.4), V(-0.1, 1.5, WALL), this.walls, { ...free, bottom: 0.86 }, 0.99, 0.99); if (!at) return wide; if (at === 'window') return this.outlook();
    if (at === 'school') { const y = (TUBE.low + TUBE.high) / 2, eye = V(0, y, 0.5), to = V(0, y, TUBE.z); return frame(eye.applyMatrix4(this.sim.matrixWorld), to.applyMatrix4(this.sim.matrixWorld), this.glass(), free, 0.93, 0.9); }
    const to = this.corners[at].reduce((s, p) => s.add(p), V(0, 0, 0)).divideScalar(8);
    // The camera stops square before the tablet, so that its page lies flat on the glass. In a small window only the glass counts. `frame` measures with a slightly narrower lens, so 1.03 still leaves a margin.
    if (at === 'manual') { const y = (TABLET.glass.low + TABLET.glass.high) / 2, m = this.tablet.matrixWorld; return frame(V(0, y, 0.95).applyMatrix4(m), V(0, y, 0).applyMatrix4(m), this.close ? this.page() : this.corners.manual, free, 1.03, 1.03); }
    // The paper with the preferences hangs on the right, and the board stays in view beside it.
    if (at === 'help') return frame(to.clone().add(V(-to.x * 0.12, 0.12, 2.6)), to, this.corners.help, { ...free, right: free.left + (free.right - free.left) * this.beside }, 0.88, 0.8);
    // From the left you look through the door along the hallway.
    if (at === 'europe') return frame(V(0.75, 1.6, -1.75), V(2.75, 1.25, WALL - 0.75), this.corners.europe, free, 0.9, 0.95);
    return { ...frame(to.clone().add(V(-to.x * 0.12, 0.12, at === 'film' ? 2.6 : 3.6)), to, this.corners[at], free, 0.8, 0.8), x: wide.x, y: wide.y };
  }
  /** Where you look at the window: turned to the left and up in radians, and leaning to the right, up and back in metres. */
  gaze = { yaw: 0, pitch: 0, x: 0, y: 0, z: 0 };
  /** How far you look down at yourself, from 0 to 1. */
  private down = 0;
  /** At the window. To look along the wall you step to the other side and nearer to the glass, as anybody would. */
  private outlook(): Framing {
    const { yaw, pitch, x, y, z } = this.gaze, side = Math.sin(yaw), glass = WALL - DEEP + 0.09, mid = (PANE.left + PANE.right) / 2, reach = (PANE.right - PANE.left) / 2 - 0.2;
    // Whoever looks down stands still, a little back from the wall.
    const down = this.down = ease((-pitch - 0.1) / 0.45), free = 1 - down;
    const at = V(mid + Math.max(-reach, Math.min(reach, (side * STAND.aside + x) * free)), Math.max(PANE.low + 0.22, Math.min(PANE.high - 0.25, STAND.high + y * free)), Math.max(glass + STAND.near, glass + STAND.off + 0.1 * down + (z - 0.45 * side * side) * free));
    // The camera's own lens is narrow; a picture larger than the full one makes it wide.
    const k = Math.tan(this.camera.fov * Math.PI / 360) / Math.tan(STAND.tall / 2);
    return { at, to: V(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(6).add(at), k, x: (k - 1) / 2, y: (k - 1) / 2 };
  }
  /** How much of the picture is left of the paper with the preferences. */
  beside = 0.46;
  /** Walk to something, or back into the room. */
  go(at: Spot | null, now = false) { if (this.at === at && !now) return; this.from = now || this.still ? null : this.seen; this.at = at; this.walk = this.from ? 0 : 1; }
  /** The camera has arrived. */
  get there() { return this.walk >= 1; }
  private rect(points: THREE.Vector3[], c: THREE.Camera): Rect { const q = points.map(p => p.clone().project(c)), xs = q.map(p => (p.x + 1) / 2), ys = q.map(p => (1 - p.y) / 2); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; }
  /** Where the things are in the picture, from 0 to 1. */
  spots() { return SPOTS.map(k => this.rect(this.corners[k], this.camera)); }
  /** Where the glass of the simulator or of the tablet will be once you are there. */
  screen(free: Free, of: 'school' | 'manual' = 'school') { const c = this.camera.clone(); look(c, this.framing(of, free)); c.updateMatrixWorld(); return this.rect(of === 'school' ? this.glass() : this.page(), c); }

  draw(r: THREE.WebGLRenderer, dt: number, free: Free) {
    this.time += dt; this.walk = Math.min(1, this.walk + dt / (this.at === 'window' ? 1 : 0.6)); this.jet.wear(home());
    const goal = this.framing(this.at, free), t = ease(this.walk), a = this.from, mix = (p: number, q: number) => p + (q - p) * t;
    const f = this.seen = a && t < 1 ? { at: a.at.clone().lerp(goal.at, t), to: a.to.clone().lerp(goal.to, t), k: mix(a.k, goal.k), x: mix(a.x, goal.x), y: mix(a.y, goal.y) } : goal;
    look(this.camera, f, this.still || this.at === 'school' || this.at === 'manual' || this.at === 'window' ? 0 : this.time);
    for (const k of ['pilots', 'europe'] as const) { const to = +(this.over === k || this.at === k); this.swing[k] = this.still ? to : this.swing[k] + (to - this.swing[k]) * (1 - Math.exp(-dt * 7)); this.doors[k].rotation.y = this.swing[k] * (this.at === k ? 1.35 : 0.95); }
    const clock = this.still ? 0.6 : this.time; if (!this.still && this.time - this.drawn > 0.066) { this.drawn = this.time; demo(this.tube.c, this.tube.w, this.tube.h, clock); this.tube.map.needsUpdate = true; }
    this.halo.intensity = (this.over === 'school' ? 0.9 : 0.4) + (this.calling && !this.still ? 0.3 * Math.sin(this.time * 3) : 0);
    this.steam.forEach((s, k) => { const q = (clock * 0.22 + k / 5) % 1; s.position.set(MUG.x + 0.02 * Math.sin(q * 6 + k), 0.84 + q * 0.26, MUG.z); s.scale.setScalar(0.04 + q * 0.1); s.material.opacity = 0.35 * Math.sin(q * Math.PI); });
    // The room lights itself once: twice over, so that the light has gone from wall to wall.
    if (!this.lit) { this.lit = true; this.sky.visible = this.glazing.visible = true; if (this.halls) this.halls.visible = true; const eye = V(...EYE); this.seed.intensity = SEED; echo(r, this.scene, eye, 1); this.seed.intensity = 0; echo(r, this.scene, eye, 1.45); this.sky.visible = false; this.stir = 2; }
    // From the window you would see the passages from behind, and the lamps of the room shining in the glass.
    const out = this.at === 'window' && this.walk > 0.6; if (this.halls) this.halls.visible = !out; this.glazing.visible = !out;
    // Your own body is only there while you could see it. It turns with you, but less than your head.
    if (this.at === 'window' && !this.coffee) { this.coffee = new Coffee(this.puff); this.scene.add(this.coffee.group); }
    if (this.coffee) {
      const on = out && this.walk >= 1 && this.down > 0, c = this.coffee, g = c.group; g.visible = on;
      if (on) { g.position.copy(this.camera.position); g.rotation.y = this.gaze.yaw * 0.35; c.update(clock); }
      const place = on ? `${c.here} ${g.position.x.toFixed(2)} ${g.position.z.toFixed(2)} ${g.rotation.y.toFixed(2)}` : ''; if (place !== this.stood) { this.stood = place; this.stir = 2; }
    }
    // Shadows are drawn again only while a door or your body moves.
    const moving = this.swing.pilots + this.swing.europe * 3; if (Math.abs(moving - this.was) > 1e-4) { this.was = moving; this.stir = 2; }
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = this.stir-- > 0; develop(r, [this.yard, this.scene], this.camera); r.shadowMap.autoUpdate = auto;
  }
}
