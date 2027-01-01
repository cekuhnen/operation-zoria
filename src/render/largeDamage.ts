import type * as THREE from 'three';
import { Airframe, CARGOJET, GLOBALEYE, HELO, HIND, type Part, type Plan, TP84 } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import { type Bone, type Hurt, INSIDE, JetDamage, type Look, METAL, type Mix, PRIMER, STAIN, type Tear, rag } from './jetDamage';
import { type P, Shape } from './shape';

/** How many metres a place lies inside something, or outside of it if negative. */
type Inside = (x: number, y: number, z: number) => number;
/** Metal that is gone altogether. `band`: how far on both sides of its edge the skin is cut finer. */
interface Cut { part: Part; from: 1 | 2 | 'lost'; name: string; d: Inside; band: number }
/** A station of a wing: how far out, its height, its front and its rear edge. Of a fin: its height, 0, and the edges. */
type Station = [out: number, y: number, lead: number, trail: number];
/** Something bitten out of an edge between two places along a wing or fin. `c`: how far from the front it begins, as a part of the chord. */
type Bite = [from: 1 | 2, a: number, b: number, c: number, edge: 'rear' | 'front'];
type Oval = [x: number, y: number, wide: number, high: number];

/** Where a transport or helicopter comes apart. Wings are given on the right. The nose points to -z. */
interface Craft {
  plan: Plan; fine: number; rough: number;
  /** How ragged the edges are, and how far soot reaches from them, in metres. */
  edge: number; reach: number;
  /** `root`: here it breaks off, and everything further out in `zone` goes with it. `holes`: right through it. `tip`: lost once the wing has failed. `ribs`: where its inside can be seen. */
  wing: { rows: Station[]; root: number; zone(X: number, y: number, z: number): boolean; holes: [from: 1 | 2, X: number, c: number, r: number][]; bites: Bite[]; tip?: number; ribs: [from: number, to: number, step: number] };
  fin: { rows: Station[]; bites: Bite[]; top?: number };
  /** Where the tail breaks off, and what can be seen inside then. */
  stern: { z: number; end: Oval };
  nose?: { z: number; plate: Oval; chip: [at: P, r: number] };
  /** Engines and the soot on them, which begins and is darkest here. */
  engines: { part: Part; from: 1 | 2; at: [x: number, y: number]; r: number; soot: [number, number] }[];
  tears: [part: Part, from: 1 | 2, at: P, r: P][];
  /** What only this type loses. */
  more?: Cut[];
  bones?(): Bone[];
}
export type Large = 'tp84' | 'globaleye' | 'cargojet' | 'gunship' | 'hind' | 'helo';

const OUT = -99;
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Inside => (x, y, z) => Math.min(x - x0, x1 - x, y - y0, y1 - y, z - z0, z1 - z);
/** The blades of a tail rotor, but for the stubs at its hub. They turn, and break off clean. */
const blades = (x: number, y: number, z: number, reach: number): Cut => ({ part: 'tail', from: 2, name: 'blades', band: 0, d: (a, b, c) => { const r = Math.hypot(b - y, c - z); return Math.min(0.09 - Math.abs(a - x), r - 0.42, reach + 0.1 - r); } });

export const CRAFT: Record<Large, Craft> = {
  tp84: {
    plan: TP84, fine: 0.34, rough: 0.8, edge: 0.7, reach: 1.3,
    wing: {
      rows: [[0.6, 2.32, -3.6, 1.35], [11.4, 2.7, -3.45, 1.1], [20.2, 3.01, -2.75, -0.25]], root: 3.2, zone: (_, __, z) => z < 7.5,
      holes: [[1, 13.4, 0.42, 0.55], [2, 13.5, 0.45, 1.05]], bites: [[1, 14.6, 16.2, 0.74, 'rear'], [2, 11.9, 16.8, 0.72, 'rear'], [2, 15.4, 17, 0.2, 'front']], tip: 18.2, ribs: [12, 18.9, 0.8],
    },
    fin: { rows: [[1.7, 0, 9.2, 14.6], [8.35, 0, 12.2, 14.7]], bites: [[1, 4, 5.3, 0.71, 'rear'], [2, 2.9, 5.4, 0.71, 'rear']], top: 6.9 },
    stern: { z: 6.5, end: [0, 0.42, 1.95, 1.75] }, nose: { z: -13.5, plate: [0, -0.75, 1.3, 1.14], chip: [[0.5, -0.5, -14.5], 0.75] },
    engines: [['engine', -1] as const, ['engine2', 1] as const].flatMap(([part, s]) => [{ part, from: 1 as const, at: [s * 10.15, 2.4] as [number, number], r: 0.75, soot: [-5.6, -1] as [number, number] }, { part, from: 2 as const, at: [s * 4.95, 2.2] as [number, number], r: 0.75, soot: [-5.6, -1] as [number, number] }]),
    tears: [
      ['electrics', 1, [2.05, -0.3, -10.9], [0.4, 0.5, 0.6]], ['electrics', 2, [-2.08, 0.2, -9], [0.4, 0.75, 0.95]], ['fuselage', 1, [2.14, 0.5, -3], [0.4, 0.55, 0.75]], ['fuselage', 2, [-2.14, 0.2, -5.6], [0.45, 0.85, 1.25]], ['fuselage', 2, [0.5, -2.27, -6], [0.8, 0.4, 1.2]],
      ['fuel', 1, [0.9, 2.72, -0.9], [0.6, 0.4, 0.7]], ['fuel', 2, [-0.9, 2.72, -1.5], [0.8, 0.4, 1.1]], ['hydraulics', 1, [2.08, 0.5, 5.2], [0.4, 0.5, 0.65]], ['hydraulics', 2, [-2.08, 0.5, 4.9], [0.45, 0.75, 1]],
      ['engine', 1, [-10.72, 2.3, -3.9], [0.35, 0.4, 0.65]], ['engine', 2, [-4.95, 2.8, -4.9], [0.5, 0.4, 0.8]], ['engine', 2, [-10.15, 2.97, -4.9], [0.45, 0.35, 0.7]],
      ['engine2', 1, [10.72, 2.3, -3.9], [0.35, 0.4, 0.65]], ['engine2', 2, [4.95, 2.8, -4.9], [0.5, 0.4, 0.8]], ['engine2', 2, [10.15, 2.97, -4.9], [0.45, 0.35, 0.7]],
    ],
    more: [{ part: 'tail', from: 2, name: 'tailplane', band: 0.5, d: box(-99, -5.6, 1, 3, 8, 16) }],
  },
  globaleye: {
    plan: GLOBALEYE, fine: 0.32, rough: 0.7, edge: 0.55, reach: 1.1,
    wing: {
      rows: [[0.9, -1.06, -4.6, 3.2], [4.9, -0.77, -1.2, 3.15], [13.7, -0.15, 5, 6.55]], root: 2.3, zone: (X, _, z) => z < 8 && (X > 3.9 || z < 3.5),
      holes: [[1, 7.6, 0.42, 0.45], [2, 7.5, 0.45, 0.85]], bites: [[1, 8.8, 10, 0.72, 'rear'], [2, 6.2, 10.4, 0.7, 'rear']], tip: 12, ribs: [6.3, 12.5, 0.6],
    },
    fin: { rows: [[2.05, 0, 7.6, 11.75], [4.1, 0, 9.65, 13.3], [5.1, 0, 12, 13.85]], bites: [[1, 2.5, 3.5, 0.72, 'rear'], [2, 2.2, 3.7, 0.7, 'rear']], top: 4.5 },
    stern: { z: 9.5, end: [0, 0.26, 0.64, 0.6] },
    engines: [{ part: 'engine', from: 1, at: [-2.46, 0.4], r: 0.9, soot: [5.4, 8.6] }, { part: 'engine2', from: 1, at: [2.46, 0.4], r: 0.9, soot: [5.4, 8.6] }],
    tears: [
      ['radar', 1, [0.2, 3.1, -3], [0.2, 0.3, 0.6]], ['radar', 2, [-0.2, 2.98, -4.4], [0.2, 0.36, 0.9]], ['electrics', 1, [1.33, -0.5, -9.9], [0.35, 0.4, 0.5]], ['electrics', 2, [-1.33, -0.5, -8.4], [0.35, 0.5, 0.8]],
      ['fuselage', 1, [1.32, 0.35, 1.9], [0.35, 0.45, 0.6]], ['fuselage', 2, [-1.32, 0.3, 1], [0.4, 0.65, 1]], ['fuselage', 2, [0.3, 1.34, 1.9], [0.5, 0.3, 0.7]],
      ['fuel', 1, [0.7, -1.8, 1.5], [0.5, 0.35, 0.65]], ['fuel', 2, [-0.5, -1.82, 0.9], [0.65, 0.35, 0.95]], ['hydraulics', 1, [0.35, -1.06, 6], [0.4, 0.3, 0.55]], ['hydraulics', 2, [-0.3, 1.3, 5], [0.5, 0.35, 0.8]],
      ['engine', 1, [-3.3, 0.5, 5.4], [0.3, 0.4, 0.55]], ['engine', 2, [-2.5, 1.27, 6], [0.5, 0.35, 0.85]], ['engine2', 1, [3.3, 0.5, 5.4], [0.3, 0.4, 0.55]], ['engine2', 2, [2.5, 1.27, 6], [0.5, 0.35, 0.85]],
    ],
    more: [
      // The rear end of the long radar reaches out behind its legs.
      { part: 'radar', from: 2, name: 'antenna', band: 0.5, d: box(-0.5, 0.5, 2.3, 4.4, 1, 4.4) },
      { part: 'tail', from: 2, name: 'tailplane', band: 0.5, d: box(-99, -3.1, 3.4, 4.6, 10, 18) },
    ],
    bones() {
      const b = new Shape(), y = (z: number) => 3.16 + (z + 2.1) * 0.075;
      for (const up of [-0.28, 0.02, 0.32]) b.rod([0, y(-0.5) + up, -0.5], [0, y(1.5) + up, 1.5 + 0.3 * hash2(up * 100 + 60, 4)], 0.05, PRIMER, 6);
      for (let z = -0.3; z < 1.4; z += 0.3) b.quad([0, y(z) - 0.4, z], [0, y(z) - 0.4, z + 0.05], [0, y(z) + 0.42, z + 0.05], [0, y(z) + 0.42, z], METAL);
      b.quad([-0.17, y(0.55) - 0.42, 0.55], [0.17, y(0.55) - 0.42, 0.55], [0.17, y(0.55) + 0.45, 0.55], [-0.17, y(0.55) + 0.45, 0.55], INSIDE);
      return [{ mesh: b.mesh(), seen: h => h.state('radar') === 2 }];
    },
  },
  cargojet: {
    plan: CARGOJET, fine: 0.45, rough: 1.1, edge: 0.9, reach: 1.7,
    wing: {
      rows: [[1.8, -1.66, -8, 4.6], [7.6, -1.05, -3.8, 4.1], [23.8, 0.65, 8.1, 10.4]], root: 3.4, zone: (_, __, z) => z < 14,
      holes: [[1, 13.6, 0.42, 0.75], [2, 13.5, 0.45, 1.4]], bites: [[1, 15.4, 17.6, 0.71, 'rear'], [2, 11.4, 18, 0.7, 'rear']], tip: 20.8, ribs: [11.6, 21.6, 0.95],
    },
    fin: { rows: [[2, 0, 18, 26.6], [10.6, 0, 25.4, 28.5]], bites: [[1, 5, 6.8, 0.71, 'rear'], [2, 3.6, 7, 0.7, 'rear']], top: 8.6 },
    stern: { z: 13.2, end: [0, 0.28, 2.25, 2.2] }, nose: { z: -25, plate: [0, -0.67, 1.24, 1.08], chip: [[0.7, -0.4, -25.7], 0.85] },
    engines: [{ part: 'engine', from: 1, at: [-7.9, -2.75], r: 1.5, soot: [-7.4, -2.6] }, { part: 'engine2', from: 1, at: [7.9, -2.75], r: 1.5, soot: [-7.4, -2.6] }],
    tears: [
      ['electrics', 1, [2.46, -0.3, -19], [0.5, 0.6, 0.8]], ['electrics', 2, [-2.48, -0.3, -18.4], [0.5, 0.95, 1.25]], ['fuselage', 1, [2.5, 0.8, -3], [0.5, 0.7, 1]], ['fuselage', 2, [-2.5, 0.7, -4], [0.5, 1.1, 1.6]], ['fuselage', 2, [0.9, 2.6, 3], [0.9, 0.5, 1.3]],
      ['fuel', 1, [1.1, -3.05, -0.6], [0.8, 0.4, 1]], ['fuel', 2, [-1.1, -3.05, -1.4], [1.1, 0.4, 1.5]], ['hydraulics', 1, [2.44, -0.4, 11.4], [0.5, 0.6, 0.9]], ['hydraulics', 2, [-2.44, -0.3, 10.9], [0.5, 0.95, 1.3]],
      ['engine', 1, [-9.2, -2.4, -6.3], [0.5, 0.6, 0.9]], ['engine', 2, [-7.2, -4, -5.8], [0.8, 0.5, 1.3]], ['engine2', 1, [9.2, -2.4, -6.3], [0.5, 0.6, 0.9]], ['engine2', 2, [7.2, -4, -5.8], [0.8, 0.5, 1.3]],
    ],
    more: [{ part: 'tail', from: 2, name: 'tailplane', band: 0.7, d: box(-99, -6.2, 1, 3.5, 19, 30) }],
  },
  gunship: {
    plan: HELO, fine: 0.13, rough: 0.4, edge: 0.24, reach: 0.6,
    wing: {
      rows: [[0.8, 0.12, -0.75, 0.75], [3.55, -0.02, -0.5, 0.5]], root: 1.33,
      // The gun along the right side stays.
      zone: (X, y, z) => Math.abs(z) < 1.4 && y > -1.05 && y < 0.45 && !(X < 1.36 && y < -0.3),
      holes: [], bites: [[1, 2, 2.5, 0.6, 'rear'], [2, 1.95, 2.85, 0.5, 'rear'], [2, 2.1, 2.6, 0.25, 'front']], tip: 3.15, ribs: [1.9, 3.3, 0.24],
    },
    fin: { rows: [[0.5, 0, 5.9, 7.45], [2.35, 0, 6.9, 7.75]], bites: [[1, 1.05, 1.6, 0.58, 'rear'], [2, 0.8, 1.5, 0.55, 'rear']], top: 1.75 },
    stern: { z: 3.5, end: [0, 0.16, 0.5, 0.7] },
    engines: [-1, 1].map(s => ({ part: 'engine' as const, from: 1 as const, at: [s * 1.05, 1.17] as [number, number], r: 0.62, soot: [-1.2, 1.7] as [number, number] })),
    tears: [
      ['electrics', 1, [0.86, -0.6, -5.3], [0.22, 0.25, 0.38]], ['electrics', 2, [-0.88, -0.6, -5.1], [0.24, 0.35, 0.52]], ['fuselage', 1, [-0.99, -0.2, -2.5], [0.24, 0.32, 0.45]], ['fuselage', 2, [0.99, 0.2, -2.4], [0.24, 0.42, 0.65]],
      ['fuel', 1, [-0.93, -0.5, 1.2], [0.24, 0.25, 0.38]], ['fuel', 2, [0.93, -0.5, 1.3], [0.24, 0.38, 0.58]], ['engine', 1, [-1, 1.6, -0.9], [0.28, 0.24, 0.42]], ['engine', 2, [1, 1.6, -1], [0.34, 0.24, 0.6]], ['engine', 2, [-1.39, 1.17, -1.3], [0.2, 0.3, 0.5]],
    ],
    more: [{ part: 'tail', from: 2, name: 'tailplane', band: 0.2, d: box(-9, -0.95, -0.6, 1.5, 5, 7) }],
  },
  hind: {
    plan: HIND, fine: 0.13, rough: 0.4, edge: 0.24, reach: 0.6,
    wing: {
      rows: [[0.78, 0.42, -0.85, 1], [3.2, -0.42, -0.45, 0.6]], root: 1.16, zone: (X, y, z) => Math.abs(z) < 1.45 && y > -1.35 && y < 0.7 && !(X < 1.8 && y < -0.85),
      holes: [], bites: [[1, 1.85, 2.3, 0.6, 'rear'], [2, 1.7, 2.6, 0.5, 'rear'], [2, 1.85, 2.3, 0.25, 'front']], tip: 2.85, ribs: [1.65, 3, 0.24],
    },
    fin: { rows: [[0.6, 0, 7.3, 8.9], [2.75, 0, 8.85, 9.65]], bites: [[1, 1.2, 1.75, 0.58, 'rear'], [2, 1, 1.8, 0.55, 'rear'], [2, 1.5, 2.1, 0.25, 'front']] },
    stern: { z: 4.6, end: [0, 0.29, 0.38, 0.48] },
    engines: [-1, 1].map(s => ({ part: 'engine' as const, from: 1 as const, at: [s * 0.5, 1.36] as [number, number], r: 0.85, soot: [-2, 1.6] as [number, number] })),
    tears: [
      ['electrics', 1, [0.62, -0.5, -6], [0.2, 0.24, 0.36]], ['electrics', 2, [-0.64, -0.5, -5.7], [0.22, 0.32, 0.5]], ['fuselage', 1, [-0.88, -0.5, -3.2], [0.22, 0.3, 0.42]], ['fuselage', 2, [0.88, -0.5, -2.3], [0.22, 0.42, 0.65]],
      ['fuel', 1, [-0.84, -0.3, 1.5], [0.22, 0.25, 0.38]], ['fuel', 2, [0.82, -0.3, 1.7], [0.22, 0.38, 0.58]], ['engine', 1, [-0.45, 1.8, -1.6], [0.28, 0.24, 0.42]], ['engine', 2, [0.42, 1.8, -1.6], [0.36, 0.24, 0.62]], ['engine', 2, [-0.84, 1.3, -2], [0.2, 0.3, 0.5]],
    ],
    more: [blades(-0.42, 2.45, 9.15, 1.95), { part: 'tail', from: 2, name: 'tailplane', band: 0.2, d: box(-9, -0.8, 0.2, 1, 6.2, 8.2) }],
  },
  helo: {
    plan: HELO, fine: 0.14, rough: 0.4, edge: 0.24, reach: 0.6,
    // It has no wings. What sits on its flanks goes instead: the float with the wheel, and the torpedo.
    wing: { rows: [[1.25, -0.9, -0.4, 1.2], [1.8, -0.9, -0.4, 1.2]], root: 1.34, zone: (_, y, z) => z > -1.6 && z < 2.5 && y < -0.1, holes: [], bites: [], ribs: [1.25, 1.7, 0.2] },
    fin: { rows: [[0.7, 0, 7.9, 9.35], [3, 0, 9.15, 10.05]], bites: [[1, 1.4, 2, 0.58, 'rear'], [2, 1.2, 2, 0.55, 'rear'], [2, 1.7, 2.3, 0.25, 'front']] },
    stern: { z: 4.9, end: [0, 0.48, 0.5, 0.64] },
    engines: [-1, 1].map(s => ({ part: 'engine' as const, from: 1 as const, at: [s * 0.62, 1.72] as [number, number], r: 0.6, soot: [-1.6, 0.9] as [number, number] })),
    tears: [
      ['electrics', 1, [1.1, -0.5, -5.6], [0.28, 0.26, 0.4]], ['electrics', 2, [-1.15, -0.5, -5.3], [0.28, 0.36, 0.55]], ['fuselage', 1, [-1.28, -0.8, -2.5], [0.24, 0.32, 0.45]], ['fuselage', 2, [1.28, -0.7, -2.5], [0.24, 0.45, 0.68]],
      ['fuel', 1, [-1.22, -0.1, 2], [0.28, 0.28, 0.42]], ['fuel', 2, [1.22, -0.1, 2], [0.28, 0.42, 0.62]], ['engine', 1, [-0.55, 2.1, 0.5], [0.3, 0.26, 0.42]], ['engine', 2, [0.5, 2.12, -1.6], [0.36, 0.26, 0.6]], ['engine', 2, [-0.95, 1.72, -1.5], [0.2, 0.3, 0.5]],
      ['left', 1, [-1.8, -1.25, 0.2], [0.24, 0.24, 0.4]], ['left', 2, [-1.8, -1.2, -0.1], [0.24, 0.3, 0.5]], ['right', 1, [1.8, -1.25, 0.2], [0.24, 0.24, 0.4]], ['right', 2, [1.8, -1.2, -0.1], [0.24, 0.3, 0.5]],
    ],
    more: [blades(0.25, 2.7, 9.6, 1.5), { part: 'tail', from: 2, name: 'tailplane', band: 0.2, d: box(-9, -0.85, 0.5, 1.6, 7.9, 9.6) }, ...([['left', -1], ['right', 1]] as const).map(([part, s]): Cut => ({ part, from: 2, name: 'float', band: 0.25, d: (x, y, z) => x * s < 1.34 || y > -0.1 || z > 2.5 ? OUT : z - 0.95 })), ...([['left', -1], ['right', 1]] as const).map(([part, s]): Cut => ({ part, from: 'lost', name: '', band: 0, d: (x, y, z) => Math.min(x * s - 1.12, -1.15 - y, z + 1.6, 2.5 - z) }))],
  },
};

const RUNS: Partial<Record<Part, Tear['stain']>> = { fuel: 'fuel', hydraulics: 'oil' };
const SIDES = [['left', -1], ['right', 1]] as const;

/** How such an aircraft comes apart. */
export function lookOf(s: Craft): Look {
  const { wing, fin, stern, nose, edge, reach } = s, rag3 = (x: number, y: number, z: number, seed: number) => rag(x + y * 0.8, z + y * 0.6, seed, Math.max(0.18, edge * 0.5)) * edge;
  /** A wing or fin at this place along it. */
  const station = (rows: Station[], out: number) => { let i = 1; while (i < rows.length - 1 && out > rows[i][0]) i++; const a = rows[i - 1], b = rows[i], t = (out - a[0]) / (b[0] - a[0]), at = (k: 1 | 2 | 3) => a[k] + (b[k] - a[k]) * t; return { y: at(1), lead: at(2), trail: at(3) }; };
  /** Further away than this nothing is sooty. */
  const far = reach * 1.5, thick = Math.max(0.2, edge * 0.75), band = Math.max(0.2, edge * 0.8), ends = wing.rows[wing.rows.length - 1][0], high = fin.rows[fin.rows.length - 1][0];
  const bite = (rows: Station[], [, a, b, c, side]: Bite, out: number, z: number) => { if (out < a - far || out > b + far) return OUT; const e = station(rows, out), line = e.lead + (e.trail - e.lead) * c; return Math.min(out - a, b - out, side === 'rear' ? z - line : line - z); };
  const cuts: Cut[] = [{ part: 'fuselage', from: 'lost', name: 'stern', band: band * 1.6, d: (_, __, z) => z - stern.z }];
  for (const [part, sign] of SIDES) {
    /** Only what belongs to the wing itself, not to what hangs on it. */
    const sheet = (d: (X: number, z: number) => number): Inside => (x, y, z) => { const X = x * sign; return X < wing.rows[0][0] || X > ends + 0.05 || Math.abs(y - station(wing.rows, X).y) > thick ? OUT : d(X, z); };
    cuts.push({ part, from: 'lost', name: '', band: band * 1.4, d: (x, y, z) => {
      const X = x * sign; if (X < wing.root - far || !wing.zone(X, y, z)) return OUT;
      // Beside the break only what was close to the wing is burnt, not the whole flank.
      const e = station(wing.rows, Math.max(wing.rows[0][0], Math.min(ends, X))), off = Math.max(0, Math.abs(y - e.y) - thick, e.lead - z, z - e.trail);
      return X < wing.root ? X - wing.root - off : X - wing.root;
    } });
    wing.holes.forEach(([from, X0, c, r], k) => { const e = station(wing.rows, X0), z0 = e.lead + (e.trail - e.lead) * c; cuts.push({ part, from, name: `skin${k}`, band, d: sheet((X, z) => r - Math.hypot(X - X0, z - z0)) }); });
    wing.bites.forEach((q, k) => cuts.push({ part, from: q[0], name: `flap${k}`, band, d: sheet((X, z) => bite(wing.rows, q, X, z)) }));
    // The tip takes its light and its winglet with it.
    if (wing.tip) cuts.push({ part, from: 2, name: 'tip', band, d: (x, y, z) => { const X = x * sign; return X > wing.tip! - far && wing.zone(X, y, z) ? X - wing.tip! : OUT; } });
  }
  const upright = (d: (y: number, z: number) => number): Inside => (x, y, z) => Math.abs(x) > thick || y < fin.rows[0][0] + 0.2 || y > high + 0.05 || z < station(fin.rows, y).lead - thick * 1.5 ? OUT : d(y, z);
  fin.bites.forEach((q, k) => cuts.push({ part: 'tail', from: q[0], name: `rudder${k}`, band, d: upright((y, z) => bite(fin.rows, q, y, z)) }));
  if (fin.top) cuts.push({ part: 'tail', from: 2, name: 'fin', band, d: upright(y => y - fin.top!) });
  if (nose) cuts.push({ part: 'radar', from: 2, name: 'nose', band, d: (_, __, z) => nose.z - z }, { part: 'radar', from: 1, name: 'chip', band, d: (x, y, z) => z > nose.z ? OUT : nose.chip[1] - Math.hypot(x - nose.chip[0][0], y - nose.chip[0][1], z - nose.chip[0][2]) });
  cuts.push(...s.more ?? []);

  const open = (c: Cut, h: Hurt) => c.from === 'lost' ? h.lost === c.part : h.state(c.part) >= c.from;
  /** The cuts that are open, each with its number. They are asked for at every corner of the skin, so they are kept; an aircraft itself can change in between. */
  const kept = new WeakMap<Hurt, [number, Cut][]>(), opened = (h: Hurt) => {
    let list = kept.get(h);
    if (!list) { list = [...cuts.entries()].filter(([, c]) => open(c, h)); if (!(h instanceof Airframe)) kept.set(h, list); }
    return list;
  };
  const cut = (x: number, y: number, z: number, h: Hurt) => opened(h).find(([k, c]) => { const d = c.d(x, y, z); return c.band ? d > -edge && d + rag3(x, y, z, k) > 0 : d > 0; })?.[1];
  const grime = (x: number, y: number, z: number, h: Hurt, mix: Mix) => {
    const soot = STAIN.soot.tone;
    for (const [k, c] of opened(h)) {
      if (!c.band) continue;
      const d = c.d(x, y, z); if (d < -reach * 1.3) continue;
      // Burnt along the edge, and streaked by the wind.
      mix((1.15 + d / reach) * (1 + rag(x + y * 0.8, z * 0.35, 20 + k, edge * 0.5) * 1.3), soot);
    }
    for (const e of s.engines) {
      const st = h.state(e.part); if (st < e.from || z < e.soot[0]) continue;
      // Behind the exhaust it thins out.
      const past = Math.max(0, 1 - Math.max(0, z - e.soot[1]) / (e.r * 2.2));
      if (past && Math.hypot(x - e.at[0], y - e.at[1]) < e.r * 1.35) mix(Math.min(1, (z - e.soot[0]) / (e.soot[1] - e.soot[0])) * past * (st === 2 ? 1.35 : 0.8) * (1 + rag(Math.atan2(y - e.at[1], x - e.at[0]) * e.r, z * 0.2, 10, 0.2 * e.r + 0.06) * 1.4), soot);
    }
  };

  const oval = (b: Shape, [x, m, w, h]: Oval, z: number) => {
    const q = (k: number, r = 1, back = 0): P => { const a = k / 32 * Math.PI * 2; return [x + Math.cos(a) * w * r, m + Math.sin(a) * h * r, z + back]; };
    for (let k = 0; k < 32; k++) { b.tri([x, m, z], q(k), q(k + 1), INSIDE); b.quad(q(k, 1, 0.02), q(k + 1, 1, 0.02), q(k + 1, 0.88, 0.02), q(k, 0.88, 0.02), PRIMER); }
  };
  /** Spars and ribs inside a wing, and where it broke off. They stay thinner than the wing. */
  const inner = (sign: number) => {
    const frame = new Shape(), stub = new Shape(), [from, to, step] = wing.ribs, r = s.fine * 0.16, flat = s.fine * 0.11;
    const on = (X: number, c: number, up = 0): P => { const e = station(wing.rows, X); return [sign * X, e.y + up, e.lead + (e.trail - e.lead) * c]; };
    for (const c of [0.28, 0.6]) frame.rod(on(from, c), on(to - c * step, c), r, PRIMER, 6, r * 0.6);
    for (let X = from + step / 2, k = 0; X < to - step; X += step, k++) { const c = 0.72 + 0.09 * hash2(k + 40, 3); frame.quad(on(X, 0.2, flat), on(X, c, flat), on(X, c, -flat), on(X, 0.2, -flat), PRIMER); }
    const X = wing.root - edge;
    stub.quad(on(X, 0.1, flat * 2), on(X, 0.9, flat), on(X, 0.9, -flat), on(X, 0.1, -flat * 2), INSIDE);
    for (const c of [0.25, 0.45, 0.65]) stub.rod(on(X - edge / 2, c), on(wing.root + edge * (0.3 + hash2(c * 100, 5)), c + 0.01, -r), r * 1.3, PRIMER, 6, r * 0.5);
    return [frame.mesh(), stub.mesh()];
  };
  const bones = (): Bone[] => {
    const wall = new Shape(), mast = new Shape(), [x, m, w, h] = stern.end, low = fin.rows[0][0], top = (fin.top ?? high) - 0.1, r = s.fine * 0.14;
    oval(wall, stern.end, stern.z - edge * 1.1);
    for (const a of [0.7, 2.3, 3.6, 4.9]) wall.rod([x + Math.cos(a) * w * 0.72, m + Math.sin(a) * h * 0.72, stern.z - edge * 1.1], [x + Math.cos(a) * w * 0.78, m + Math.sin(a) * h * 0.72, stern.z + edge * 0.4 * hash2(a * 10, 6)], s.fine * 0.16, METAL, 5, s.fine * 0.1);
    const on = (y: number, c: number): P => { const e = station(fin.rows, y); return [0, y, e.lead + (e.trail - e.lead) * c]; };
    for (const c of [0.35, 0.62]) mast.rod(on(low + 0.3, c), on(Math.min(high, top + (fin.top ? edge : 0)), c), r, PRIMER, 5, r * 0.5);
    for (let y = low + 0.4; y < top; y += (high - low) / 9) mast.rod(on(y, 0.5), on(y, 0.85), r * 0.7, PRIMER, 4, r * 0.4);
    const list: Bone[] = SIDES.flatMap(([part, sign]) => { const [frame, stub] = inner(sign); return [{ mesh: frame, seen: (q: Hurt) => q.state(part) > 0 && q.lost !== part }, { mesh: stub, seen: (q: Hurt) => q.lost === part }]; });
    list.push({ mesh: wall.mesh(), seen: q => q.lost === 'fuselage' }, { mesh: mast.mesh(), seen: q => q.state('tail') > 0 && q.lost !== 'fuselage' });
    if (nose) {
      const plate = new Shape(), dish = Math.min(nose.plate[2], nose.plate[3]) * 0.66; oval(plate, nose.plate, nose.z + edge * 0.6);
      plate.lathe('z', [0, nose.plate[1], nose.z + edge * 0.6], [[-0.5, 0], [-0.48, dish * 0.94], [-0.4, dish, METAL], [-0.34, dish * 0.4], [0, dish * 0.4]], PRIMER, 24);
      list.push({ mesh: plate.mesh(), seen: q => q.state('radar') > 0 });
    }
    return [...list, ...s.bones?.() ?? []];
  };
  const root = station(wing.rows, wing.root);
  return {
    plan: s.plan, fine: s.fine, rough: s.rough, bones, grime, stern: [0, stern.end[1], stern.z], root: [wing.root, root.y, (root.lead + root.trail) / 2],
    tears: s.tears.map(([part, from, at, r]) => ({ part, from, at, r, stain: RUNS[part] ?? 'soot' })),
    torn: (x, y, z, h) => !!cut(x, y, z, h),
    weak: (x, y, z) => cuts.some(c => c.band > 0 && Math.abs(c.d(x, y, z)) < c.band),
    about: (x, y, z) => [...cuts.filter(c => c.d(x, y, z) > -(c.band && reach * 1.3) - s.rough).map(c => c.part), ...s.engines.filter(e => z > e.soot[0] - s.rough && Math.hypot(x - e.at[0], y - e.at[1]) < e.r * 1.35 + s.rough).map(e => e.part)],
    piece: (x, y, z, h) => { const c = cut(x, y, z, h); return c ? c.part + c.name : ''; },
  };
}

const LOOKS = new Map<Large, Look>();
/** What hits have done to a transport or helicopter. `meshes`: its body first, then whatever turns on it. */
export function largeDamage(kind: Large, meshes: THREE.Mesh[]) {
  let look = LOOKS.get(kind);
  if (!look) LOOKS.set(kind, look = lookOf(CRAFT[kind]));
  return new JetDamage(kind, look, meshes);
}
