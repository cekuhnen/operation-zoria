import * as THREE from 'three';
import { tallOf } from '../sim/border';
import { hatch, lamp, stowage, wheels } from './kit';
import { type P, Shape, camouflage, placed } from './shape';

export type Rolling = 'locomotive' | 'boxcar' | 'tankcar' | 'flatcar' | 'dummycar' | 'flakcar' | 'pantsircar' | 'launchcar' | 'sheetcar' | 'emptycar';
const OLIVE = 0x4d5a3c, DARK = 0x343a2f, BLACK = 0x1d1e1b, STEEL = 0x74787a, RUST = 0x6d4a38, BROWN = 0x6a4335, OCHRE = 0xb08a3e, GLASS = 0x2d3a3c, TANK = 0x6f7472, PLANK = 0x8a7350, FRESH = 0xa98c5e, SAND = 0x8d8461, GREEN = 0x5a6442;
const PAINT = camouflage([0x454e35, GREEN, GREEN, 0x74734a], 1.5);
const HEIGHT: Record<Rolling, number> = { locomotive: tallOf('engine'), boxcar: tallOf('boxcar'), tankcar: tallOf('tankcar'), flatcar: tallOf('flatcar'), dummycar: tallOf('dummy'), flakcar: tallOf('flakcar'), pantsircar: tallOf('pantsir'), launchcar: tallOf('launchcar'), sheetcar: tallOf('sheetcar'), emptycar: tallOf('emptycar') };

/** A bogie: wheels on their axles, side frames with springs and axle boxes. */
function bogie(b: Shape, y: number, z: number, axles: number[], r = 0.475) {
  for (const a of axles) {
    b.rod([-0.76, y + r, z + a], [0.76, y + r, z + a], 0.08, STEEL, 8);
    for (const s of [-1, 1]) { b.lathe('x', [s * 0.76, y + r, z + a], [[-0.07, 0, STEEL], [-0.07, r * 0.8, RUST], [-0.07, r, STEEL], [0.07, r + 0.02], [0.07, r * 0.8, RUST], [0.05, 0]], STEEL, 18); b.box(s * 0.98, z + a, 0.1, y + r - 0.15, y + r + 0.17, 0.17, BLACK); }
  }
  const long = Math.max(...axles) + 0.6;
  for (const s of [-1, 1]) {
    b.box(s * 0.98, z, 0.07, y + r + 0.16, y + r + 0.36, long, BLACK);
    for (const q of axles.slice(1).map((a, i) => (a + axles[i]) / 2)) for (const k of [-0.16, 0.16]) b.drum('y', [s * 1.0, 0, z + q + k], y + 0.24, y + r + 0.18, 0.09, STEEL, 8);
  }
  b.box(0, z, 0.95, y + r + 0.12, y + r + 0.34, 0.22, BLACK);
}
/** Frame with a coupler at each end. */
function frame(b: Shape, y: number, half: number, hex = DARK) {
  for (const s of [-1, 1]) b.box(s * 1.38, 0, 0.07, y + 0.98, y + 1.26, half, hex);
  b.box(0, 0, 0.24, y + 0.9, y + 1.2, half, BLACK);
  for (const e of [-1, 1]) {
    b.box(0, e * half, 1.45, y + 0.96, y + 1.26, 0.09, hex);
    b.box(0, e * (half + 0.32), 0.12, y + 0.93, y + 1.17, 0.3, BLACK); b.box(e * 0.06, e * (half + 0.62), 0.17, y + 0.9, y + 1.2, 0.12, STEEL);
    b.rod([0.4, y + 1.0, e * (half + 0.06)], [0.32, y + 0.72, e * (half + 0.4)], 0.035, BLACK, 6);
    for (const s of [-1, 1]) b.box(s * 1.32, e * (half - 0.35), 0.12, y + 0.42, y + 0.47, 0.18, STEEL);
  }
}
const ladder = (b: Shape, x: number, z: number, y0: number, y1: number) => { for (const k of [-0.18, 0.18]) b.rod([x, y0, z + k], [x, y1, z + k], 0.02, STEEL, 5); for (let y = y0 + 0.15; y < y1; y += 0.32) b.rod([x, y, z - 0.18], [x, y, z + 0.18], 0.015, STEEL, 5); };

function locomotive(b: Shape, y: number) {
  frame(b, y, 8.2);
  bogie(b, y, -4.9, [-1.85, 0, 1.85], 0.525); bogie(b, y, 4.9, [-1.85, 0, 1.85], 0.525);
  // Fuel tank and air tanks between the bogies
  b.skin([[-1.7, 1.2, y + 1.0, y + 0.38, 5], [1.7, 1.2, y + 1.0, y + 0.38, 5]], DARK, { sides: 20 });
  // One long body with a cab at each end, a pale band, and a rounded roof
  b.skin([[-8.35, 1.2, y + 3.1, y + 1.25, 7], [-8.1, 1.46, y + 3.75, y + 1.22, 7], [-7.2, 1.52, y + 4.25, y + 1.2, 6], [7.2, 1.52, y + 4.25, y + 1.2, 6], [8.1, 1.46, y + 3.75, y + 1.22, 7], [8.35, 1.2, y + 3.1, y + 1.25, 7]], ([, h, z]) => h > y + 4.0 ? DARK : h > y + 1.75 && h < y + 2.12 ? OCHRE : Math.abs(z) > 7.9 && h < y + 1.75 ? 0x8a3a2c : OLIVE, { sides: 40, steps: 5 });
  for (const e of [-1, 1]) {
    for (const s of [-1, 1]) { b.through(placed(s * 0.62, y + 3.18, e * 8.3, e * -0.36), () => b.box(0, 0, 0.5, -0.32, 0.34, 0.03, GLASS, GLASS, 0)); lamp(b, s * 1.02, y + 1.5, e * 8.36, 0.13); b.box(s * 1.51, e * 6.95, 0.025, y + 2.75, y + 3.45, 0.42, GLASS); b.box(s * 1.51, e * 5.95, 0.02, y + 1.3, y + 3.35, 0.36, DARK); ladder(b, s * 1.5, e * 5.95, y + 0.5, y + 1.3); b.rod([s * 1.58, y + 1.5, e * 5.5], [s * 1.58, y + 3.2, e * 5.5], 0.02, STEEL, 5); }
    b.drum('z', [0, y + 3.95, 0], e * 7.72 - 0.2, e * 7.72 + 0.2, 0.2, STEEL, 14);
  }
  // Engine room: grilles along the sides, two fans and the exhaust on the roof
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z = -4 + i * 1.6; b.box(s * 1.52, z, 0.02, y + 2.35, y + 3.35, 0.6, DARK); for (let k = 0; k < 6; k++) b.box(s * 1.545, z, 0.015, y + 2.42 + k * 0.155, y + 2.48 + k * 0.155, 0.55, BLACK); }
  for (const z of [2.2, 4.4]) { b.lathe('y', [0, y, z], [[4.2, 0.85, DARK], [4.42, 0.85], [4.42, 0.75, BLACK], [4.36, 0.7], [4.36, 0]], DARK, 24); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4; b.rod([Math.cos(a) * 0.76, y + 4.43, z + Math.sin(a) * 0.76], [-Math.cos(a) * 0.76, y + 4.43, z - Math.sin(a) * 0.76], 0.018, STEEL, 4); } }
  b.box(0, -1.2, 0.45, y + 4.2, y + 4.5, 0.75, BLACK); b.box(0, -3.6, 0.8, y + 4.2, y + 4.36, 1.1, DARK); for (const s of [-1, 1]) b.rod([s * 0.95, y + 4.36, -5], [s * 0.95, y + 4.36, 6], 0.02, STEEL, 5);
}
function boxcar(b: Shape, y: number) {
  frame(b, y, 6.7); bogie(b, y, -4.6, [-0.92, 0.92]); bogie(b, y, 4.6, [-0.92, 0.92]);
  b.skin([[-6.65, 1.5, y + 4.35, y + 1.25, 9], [6.65, 1.5, y + 4.35, y + 1.25, 9]], ([, h]) => h > y + 4.1 ? 0x5a5a55 : BROWN, { sides: 36, steps: 14 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) { const z = -6.4 + i * 1.164; if (Math.abs(z) > 1.4) b.box(s * 1.52, z, 0.05, y + 1.3, y + 4.05, 0.045, 0x5a382c); }
    b.box(s * 1.55, 0.1, 0.05, y + 1.35, y + 3.95, 1.25, 0x74503f); for (const z of [-0.9, 0.1, 1.1]) b.box(s * 1.61, z, 0.025, y + 1.4, y + 3.9, 0.04, 0x5a382c); b.box(s * 1.6, 0.4, 0.04, y + 3.95, y + 4.05, 2.4, STEEL); b.rod([s * 1.66, y + 2.3, -1], [s * 1.66, y + 2.9, -1], 0.03, STEEL, 6);
    for (const z of [-4.2, 4.2]) b.box(s * 1.53, z, 0.03, y + 3.35, y + 3.75, 0.4, DARK);
  }
  ladder(b, 1.6, 6.3, y + 0.7, y + 4.3); ladder(b, -1.6, -6.3, y + 0.7, y + 4.3);
  b.box(0, 0, 0.3, y + 4.36, y + 4.42, 6.4, 0x6d6d66);
}
function tankcar(b: Shape, y: number) {
  frame(b, y, 5.9); bogie(b, y, -4, [-0.92, 0.92]); bogie(b, y, 4, [-0.92, 0.92]);
  b.lathe('z', [0, y + 2.85, 0], [[-5.75, 0], [-5.65, 0.7], [-5.35, 1.2], [-4.9, 1.46], [4.9, 1.46], [5.35, 1.2], [5.65, 0.7], [5.75, 0]], TANK, 32);
  // A dark streak where fuel has run down below the dome
  b.lathe('z', [0, y + 2.85, 0], [[-0.65, 1.46, 0x3c3d3a], [-0.65, 1.475], [0.65, 1.475], [0.65, 1.46]], 0x3c3d3a, 32);
  for (const z of [-3.6, -1.8, 1.8, 3.6]) b.lathe('z', [0, y + 2.85, z], [[-0.07, 1.46, BLACK], [-0.07, 1.5], [0.07, 1.5], [0.07, 1.46]], BLACK, 32);
  b.lathe('y', [0, y, 0], [[4.2, 0.62, TANK], [4.62, 0.62], [4.7, 0.45, DARK], [4.72, 0]], TANK, 20); b.box(0.1, 0, 0.3, y + 4.7, y + 4.78, 0.05, STEEL);
  b.box(0, -1.5, 0.5, y + 4.32, y + 4.37, 0.8, STEEL); b.box(0, 1.5, 0.5, y + 4.32, y + 4.37, 0.8, STEEL);
  for (const s of [-1, 1]) { ladder(b, s * 1.52, 0.9, y + 1.1, y + 4.3); for (const z of [-4, 4]) b.box(s * 0.85, z, 0.12, y + 1.2, y + 1.75, 0.4, DARK); }
}
function deck(b: Shape, y: number, paint = PLANK) {
  frame(b, y, 6.7); bogie(b, y, -4.6, [-0.92, 0.92]); bogie(b, y, 4.6, [-0.92, 0.92]);
  for (let i = 0; i < 27; i++) b.box(0, -6.5 + i * 0.5, 1.45, y + 1.26, y + 1.34, 0.235, i % 3 ? paint : 0x776244, undefined, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) b.box(s * 1.48, -5.9 + i * 1.69, 0.05, y + 1.05, y + 1.4, 0.05, STEEL);
}
/** A tank tied down for the journey, its gun over the back. A wooden one has flat sides, no wheels and fresh planks underneath. */
function cargo(b: Shape, y: number, wooden: boolean) {
  const d = y + 1.34, hue = wooden ? camouflage([0x59633f, 0x6a7248, 0x59633f, 0x857f58], 2.2) : PAINT;
  if (wooden) {
    for (const s of [-1, 1]) b.box(s * 1.2, 0, 0.26, d + 0.1, d + 0.85, 3, 0x3f443a, 0x3f443a, 0);
    b.box(0, 0, 1.0, d + 0.45, d + 1.25, 3.1, hue, hue, 0); b.box(0, 0.2, 1.05, d + 1.25, d + 1.85, 1.35, hue, hue, 0);
    b.rod([0, d + 1.55, 1.5], [0, d + 1.6, 5.6], 0.11, FRESH, 7);
    // The timber that holds it together
    for (const z of [-2.6, -0.8, 1, 2.7]) b.box(0, z, 1.42, d, d + 0.1, 0.08, FRESH, FRESH, 0);
    for (const s of [-1, 1]) { b.rod([s * 0.95, d + 0.1, -3.05], [s * 0.95, d + 1.2, -3.13], 0.05, FRESH, 4); b.rod([s * 0.9, d, 4.6], [s * 0.05, d + 1.5, 4.6], 0.05, FRESH, 4); }
    return;
  }
  for (const s of [-1, 1]) {
    // Tracks around six wheels
    b.skin([[-3.35, 0.27, d + 0.8, d + 0.42, 4, s * 1.17], [-2.7, 0.27, d + 0.92, d + 0.02, 4, s * 1.17], [2.7, 0.27, d + 0.92, d + 0.02, 4, s * 1.17], [3.35, 0.27, d + 0.8, d + 0.42, 4, s * 1.17]], BLACK, { sides: 12, steps: 3 });
    for (let k = 0; k < 6; k++) b.drum('x', [s * 1.45, d + 0.38, -2.35 + k * 0.94], -0.04, 0.06, 0.33, GREEN, 14);
    b.box(s * 1.2, 0, 0.32, d + 0.94, d + 1.0, 3.3, DARK); stowage(b, s * 1.2, d + 1.0, 1.4, GREEN);
    for (const e of [-1, 1]) { b.rod([s * 1.4, d, e * 5.2], [s * 0.7, d + 0.8, e * 3.2], 0.03, STEEL, 5); b.box(s * 1.17, e * 3.35, 0.25, d, d + 0.26, 0.18, PLANK); }
  }
  b.skin([[-3.3, 0.95, d + 0.85, d + 0.55, 6], [-2.2, 1.02, d + 1.18, d + 0.32, 6], [3.1, 1.02, d + 1.18, d + 0.32, 6], [3.3, 0.95, d + 1.05, d + 0.6, 6]], PAINT, { sides: 24 });
  b.skin([[-1.7, 0.75, d + 1.6, d + 1.18, 3], [-0.8, 1.35, d + 1.82, d + 1.14, 3], [0.6, 1.4, d + 1.86, d + 1.14, 3], [1.6, 0.8, d + 1.66, d + 1.18, 3]], PAINT, { sides: 24 });
  hatch(b, 0.5, d + 1.82, 0, 0.28, DARK, 5); hatch(b, -0.5, d + 1.82, 0.1, 0.26, DARK);
  b.rod([0, d + 1.48, 1.5], [0, d + 1.62, 6.0], 0.075, DARK, 10); b.rod([0, d + 1.53, 3.2], [0, d + 1.56, 4.0], 0.12, DARK, 10);
}
const SHEET = camouflage([0x4a5138, 0x565d42, 0x565d42, 0x66644a], 2.4);
/** Ropes over a sheet and down to the edge of the wagon. */
const ropes = (b: Shape, d: number, at: [z: number, half: number, top: number][]) => { for (const [z, w, h] of at) { b.rod([-w * 0.72, h + 0.03, z], [w * 0.72, h + 0.03, z], 0.025, 0x9a8f6c, 5); for (const s of [-1, 1]) b.rod([s * w * 0.72, h + 0.03, z], [s * 1.42, d + 0.02, z + 0.25], 0.025, 0x9a8f6c, 5); } };
/** A missile launcher under a sheet: one long body with a high cab in front, eight large wheels below the edge, and the nose of the missile showing at the back. */
function launchcar(b: Shape, y: number) {
  deck(b, y);
  const d = y + 1.34;
  wheels(b, 1.1, d, 0.68, [-4.1, -2.4, 1.6, 3.3], GREEN);
  b.box(0, -0.3, 0.85, d + 0.6, d + 0.95, 5.2, BLACK);
  b.skin([[-6.1, 1.2, d + 1.9, d + 0.85, 7], [-5.9, 1.34, d + 2.5, d + 0.8, 7], [-4.2, 1.36, d + 2.62, d + 0.8, 7], [-3.7, 1.36, d + 2.3, d + 0.8, 7], [4.6, 1.36, d + 2.35, d + 0.8, 6], [5.3, 1.25, d + 2.2, d + 0.95, 6]], SHEET, { sides: 32, steps: 5 });
  // The missile lies along the roof: a long ridge under the sheet, its tip in the open.
  b.skin([[-3.6, 0.3, d + 2.5, d + 2.0, 3], [-3.0, 0.5, d + 2.86, d + 1.9, 3], [4.9, 0.5, d + 2.88, d + 1.9, 3]], SHEET, { sides: 20 });
  b.lathe('z', [0, d + 2.35, 0], [[4.8, 0.44, 0x7c8068], [5.4, 0.4, 0x7c8068], [6.0, 0.2, 0x7c8068], [6.3, 0, DARK]], 0x7c8068, 20);
  ropes(b, d, [[-5, 1.36, d + 2.58], [-1.6, 1.36, d + 2.86], [1, 1.36, d + 2.86], [3.8, 1.36, d + 2.86]]);
}
/** Two ordinary lorries under one sheet: a hollow between them, and small wheels. */
function sheetcar(b: Shape, y: number) {
  deck(b, y);
  const d = y + 1.34;
  for (const m of [-3.2, 3.1]) {
    wheels(b, 1.0, d, 0.5, [m - 1.8, m + 1.5], DARK);
    b.skin([[m - 2.85, 1.1, d + 1.5, d + 0.6, 7], [m - 2.6, 1.2, d + 2.35, d + 0.55, 7], [m - 1.3, 1.22, d + 2.4, d + 0.55, 7], [m - 1.0, 1.26, d + 2.75, d + 0.55, 7], [m + 2.4, 1.26, d + 2.75, d + 0.55, 7], [m + 2.7, 1.15, d + 2.4, d + 0.7, 7]], SHEET, { sides: 30, steps: 4 });
  }
  // The sheet hangs down between them.
  b.skin([[-0.7, 1.2, d + 2.2, d + 0.6, 6], [0, 1.15, d + 1.55, d + 0.6, 6], [0.4, 1.18, d + 1.9, d + 0.6, 6]], SHEET, { sides: 24 });
  ropes(b, d, [[-5.2, 1.22, d + 2.38], [-2.4, 1.26, d + 2.75], [1.4, 1.22, d + 2.38], [4.2, 1.26, d + 2.75]]);
}
/** An open wagon with nothing on it but a few planks and rusty stakes. */
function emptycar(b: Shape, y: number) {
  deck(b, y, 0x7a7060);
  const d = y + 1.34;
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) b.rod([s * 1.42, d, -5.6 + i * 2.24], [s * 1.42, d + 1.0, -5.6 + i * 2.24], 0.05, RUST, 5);
  for (const [x, z, a] of [[-0.5, -2, 1.4], [0.4, 1.8, 1.9], [0.1, 4.2, 1.1]]) b.box(x, z, 0.14, d, d + 0.06, a, FRESH, FRESH, 0);
}
function flakcar(b: Shape, t: Shape, y: number) {
  deck(b, y);
  const d = y + 1.34;
  for (const s of [-1, 1]) for (let r = 0; r < 4; r++) for (let k = 0; k < 14; k++) b.box(s * (1.22 - r * 0.02), -5.8 + k * 0.88 + (r % 2) * 0.4, 0.2, d + r * 0.21, d + r * 0.21 + 0.2, 0.41, (r + k) % 3 ? 0x8a8060 : 0x9a8f6c, undefined, 0.06);
  for (const e of [-1, 1]) { for (let r = 0; r < 4; r++) for (let k = 0; k < 3; k++) b.box(-0.7 + k * 0.7, e * 6.2, 0.33, d + r * 0.21, d + r * 0.21 + 0.2, 0.2, (r + k) % 2 ? 0x8a8060 : 0x9a8f6c, undefined, 0.06); b.box(0, e * 4.2, 0.55, d, d + 0.7, 0.5, 0x5c6645, SAND); }
  b.drum('y', [0, 0, 0], d, d + 0.35, 0.85, DARK, 20);
  // The mounting turns: shield, seat, two long barrels
  t.box(0, 0, 0.55, -0.55, 0.05, 0.6, GREEN, DARK); t.box(0, -0.7, 0.95, -0.35, 0.75, 0.05, PAINT);
  for (const s of [-1, 1]) { const a: P = [s * 0.35, 0.3, -0.4], c: P = [s * 0.35, 1.9, -3.3]; t.rod(a, c, 0.055, BLACK, 10); t.rod([a[0], a[1] - 0.14, a[2] + 0.3], [a[0], a[1] + 0.4, a[2] - 0.75], 0.13, DARK, 10); t.rod([c[0], c[1] - 0.12, c[2] + 0.22], [c[0], c[1] + 0.04, c[2] - 0.08], 0.09, BLACK, 10); t.box(s * 0.78, 0.1, 0.17, 0.05, 0.5, 0.32, SAND); }
  t.box(0, 0.75, 0.22, -0.2, -0.12, 0.2, BLACK);
}

/** A Pantsir tied down on a flat wagon: an eight-wheeled lorry with its cab in front, and behind it the turret, whose middle is `TOWER` along the wagon. */
const TOWER = 1.75;
function pantsircar(b: Shape, t: Shape, y: number) {
  deck(b, y);
  const d = y + 1.34;
  wheels(b, 1.02, d, 0.6, [-3.75, -2.1, 2.05, 3.5], GREEN);
  for (const s of [-1, 1]) { b.box(s * 0.45, -0.1, 0.1, d + 0.75, d + 1.05, 5.1, BLACK); b.box(s * 1.05, 0, 0.22, d + 0.5, d + 1.1, 0.95, DARK); for (const z of [-3.75, -2.1, 2.05, 3.5]) b.box(s * 1.08, z, 0.24, d + 1.26, d + 1.32, 0.72, DARK); for (const e of [-1, 1]) b.rod([s * 1.4, d, e * 5.9], [s * 0.6, d + 0.9, e * 4.7], 0.03, STEEL, 5); }
  // Cab over the front axle: upright, with a wide two-part windscreen
  b.skin([[-5.2, 1.22, d + 1.75, d + 0.72, 7], [-5.08, 1.25, d + 2.1, d + 0.7, 7], [-4.72, 1.25, d + 2.95, d + 0.9, 7], [-3.25, 1.25, d + 2.98, d + 1.1, 7], [-3.18, 1.2, d + 2.9, d + 1.1, 7]], PAINT, { sides: 28 });
  for (const s of [-1, 1]) { b.through(placed(s * 0.58, d + 2.42, -4.96, -0.4), () => b.box(0, 0, 0.5, -0.34, 0.34, 0.025, GLASS, GLASS, 0)); b.box(s * 1.255, -4.2, 0.015, d + 2.05, d + 2.7, 0.4, GLASS, GLASS, 0); lamp(b, s * 0.98, d + 1.05, -5.2, 0.12); b.rod([s * 1.25, d + 2.65, -4.85], [s * 1.5, d + 2.55, -5.0], 0.02, BLACK, 5); b.box(s * 1.52, -5.0, 0.07, d + 2.05, d + 2.55, 0.04, BLACK); }
  b.box(0, -5.25, 1.2, d + 0.55, d + 0.85, 0.1, BLACK); b.box(0, -5.2, 0.55, d + 1.15, d + 1.55, 0.03, BLACK);
  // Generator and control cabin behind the cab, then the low bed under the turret
  b.box(0, -2.05, 1.24, d + 1.15, d + 2.75, 0.95, PAINT); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) b.box(s * 1.25, -2.05, 0.015, d + 1.75 + k * 0.15, d + 1.82 + k * 0.15, 0.6, BLACK, BLACK, 0);
  b.box(0, 1.9, 1.24, d + 1.1, d + 1.5, 2.95, PAINT); for (const s of [-1, 1]) for (const z of [-0.6, 4.4]) { b.box(s * 1.12, z, 0.12, d + 0.25, d + 1.2, 0.12, DARK); b.box(s * 1.12, z, 0.24, d, d + 0.06, 0.24, STEEL); }
  b.drum('y', [0, 0, TOWER], d + 1.5, d + 1.68, 1.05, DARK, 24);

  // The turret looks along -z. Its own zero is on the ring.
  t.skin([[-1.05, 0.5, 0.95, 0.1, 6], [-0.7, 0.66, 1.3, 0.02, 6], [0.85, 0.7, 1.35, 0.02, 6], [1.25, 0.6, 1.1, 0.12, 6]], PAINT, { sides: 24 });
  hatch(t, 0.28, 1.33, 0.35, 0.24, DARK);
  // Tracking radar in front, a round face on a short neck, and the camera ball beside it
  t.rod([0, 1.0, -0.7], [0, 1.5, -0.95], 0.16, DARK, 10); t.lathe('z', [0, 1.55, -1.0], [[-0.24, 0, 0x8b9083], [-0.24, 0.5, 0x8b9083], [-0.16, 0.56, GREEN], [0.1, 0.5], [0.22, 0.2, DARK], [0.22, 0]], GREEN, 24);
  t.box(0.62, -0.85, 0.15, 1.3, 1.62, 0.16, DARK); t.drum('z', [0.62, 1.47, -1.02], -0.03, 0.03, 0.09, GLASS, 12);
  // Search radar at the back: a flat slab that leans a little, on its mast
  t.rod([0, 1.2, 0.95], [0, 2.1, 0.95], 0.13, DARK, 10); t.through(placed(0, 2.55, 0.95, 0.12), () => { t.box(0, 0, 0.92, -0.42, 0.42, 0.11, GREEN, DARK); for (let k = 0; k < 7; k++) t.box(0, -0.125, 0.86, -0.34 + k * 0.105, -0.29 + k * 0.105, 0.015, 0x8b9083, 0x8b9083, 0); });
  for (const s of [-1, 1]) {
    // Arms, two guns close to the body, and outside them six tubes in two rows, all raised a little
    t.box(s * 0.92, 0.1, 0.3, 0.5, 0.95, 0.4, DARK);
    t.through(placed(s * 1.45, 0.78, 0.1, 0.2), () => {
      for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) { const x = (k - 1) * 0.235, h = 0.02 + r * 0.245; t.drum('z', [x, h, 0], -1.65, 1.55, 0.105, GREEN, 12, BLACK); for (const z of [-1.5, -0.5, 0.55, 1.4]) t.drum('z', [x, h, z], -0.03, 0.03, 0.12, DARK, 12); }
      t.box(0, 0, 0.36, -0.16, -0.1, 1.1, DARK); t.box(0, 0.2, 0.37, 0.13, 0.16, 0.09, DARK);
    });
    t.through(placed(s * 0.95, 0.5, 0, 0.2), () => {
      t.box(0, 0.25, 0.17, -0.2, 0.16, 0.85, PAINT, DARK);
      for (const k of [-0.08, 0.08]) { t.rod([k, -0.03, -0.5], [k, -0.03, -2.75], 0.034, BLACK, 8); t.rod([k, -0.03, -0.55], [k, -0.03, -1.2], 0.06, DARK, 8); t.drum('z', [k, -0.03, -2.75], -0.16, 0.05, 0.052, BLACK, 8); }
    });
  }
}

/** An engine and wagons made up for this game after common types, without markings. They run towards -z. The origin is the aiming point. */
export class Freight {
  readonly group = new THREE.Group();
  private meshes: THREE.Mesh[] = [];
  private turning: THREE.Mesh | null = null;
  constructor(what: Rolling) {
    const b = new Shape(), t = new Shape(), y = -HEIGHT[what];
    if (what === 'locomotive') locomotive(b, y); else if (what === 'boxcar') boxcar(b, y); else if (what === 'tankcar') tankcar(b, y); else if (what === 'flakcar') flakcar(b, t, y); else if (what === 'pantsircar') pantsircar(b, t, y); else if (what === 'launchcar') launchcar(b, y); else if (what === 'sheetcar') sheetcar(b, y); else if (what === 'emptycar') emptycar(b, y);
    else { deck(b, y); cargo(b, y, what === 'dummycar'); }
    this.meshes.push(b.mesh());
    if (what === 'flakcar') { this.turning = t.mesh(); this.turning.position.y = y + 2.3; this.meshes.push(this.turning); }
    if (what === 'pantsircar') { this.turning = t.mesh(); this.turning.position.set(0, y + 1.34 + 1.68, TOWER); this.meshes.push(this.turning); }
    this.group.add(...this.meshes);
  }
  update(time: number, dead = false) {
    for (const m of this.meshes) (m.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x3a3532 : 0xffffff);
    // Burnt out, it leans on its springs.
    this.meshes[0].rotation.z = dead ? 0.09 : 0;
    if (this.turning) { this.turning.rotation.y = dead ? 0.7 : Math.sin(time * 0.35) * 1.6; this.turning.rotation.x = dead ? -0.35 : 0; }
  }
}
