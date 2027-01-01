import type * as THREE from 'three';
import { F16, F35, MIG29, MIG31, type Part, type Plan, SU24, SU25, SU34, SU35, SU57 } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import type { Afterburner } from './afterburner';
import { type Bone, type Hurt, INSIDE, JetDamage, type Look, METAL, type Mix, PRIMER, STAIN, type Tear, clamp, rag } from './jetDamage';
import { type P, Shape } from './shape';

type Two = [number, number];
/** An upright oval across the body: its middle, half its width and half its height. */
type Oval = [x: number, y: number, wide: number, high: number];
/** Where the parts of one jet lie on its model, on the right half. The nose points to -z. Pairs go from the root of a wing or fin to its tip. */
interface Shapes {
  plan: Plan;
  /** How fine the skin is cut where it may tear, in metres. Small jets need it finer. */
  fine?: number;
  /** Where the radome begins and ends, and the plate behind it. */
  nose: { from: number; to: number; plate: Oval };
  /** `skin`: further out than this the skin can tear. `root`: here a lost wing breaks off. */
  wing: { x: Two; y: Two; lead: Two; trail: Two; skin: number; root: number };
  fin: { x: Two; y: Two; lead: Two; trail: Two };
  /** Where the tail breaks off, how far out that reaches, and what can be seen inside then. */
  stern: { z: number; wide: number; ends: Oval[] };
  /** The right engine, or the only one, in the middle: its middle, how wide its housing is, and where the soot on it begins and is darkest. */
  engine: { x: number; y: number; r: number; soot: Two };
  /** Tears of the skin: the middle, the reach, and what runs out. Those of the engine are on the right, and the left one gets its own; a single engine has only these. */
  tears: [part: Exclude<Part, 'engine2'>, from: 1 | 2, at: P, r: P][];
}
/** Every jet but the Gripen, which has its own account. The F-16 and the F-35 are on our side. */
export type Enemy = 'su35' | 'su57' | 'mig29' | 'mig31' | 'su34' | 'su25' | 'su24' | 'f16' | 'f35';

export const SHAPES: Record<Enemy, Shapes> = {
  su35: {
    plan: SU35, nose: { from: -9, to: -11, plate: [0, -0.3, 0.6, 0.63] },
    wing: { x: [2.3, 7.5], y: [0, -0.05], lead: [-1.3, 3.4], trail: [5, 5], skin: 2.72, root: 2.9 }, fin: { x: [2.35, 2.5], y: [-0.2, 3.5], lead: [3.7, 7.2], trail: [8.9, 9] },
    stern: { z: 5.5, wide: 5.2, ends: [[1.55, -0.78, 0.66, 0.7], [-1.55, -0.78, 0.66, 0.7], [0, -0.09, 0.74, 0.44]] }, engine: { x: 1.55, y: -0.8, r: 0.72, soot: [5.4, 8.4] },
    tears: [
      ['electrics', 1, [0.9, -0.4, -6], [0.3, 0.28, 0.5]], ['electrics', 2, [-0.92, -0.45, -5.6], [0.3, 0.34, 0.65]], ['fuselage', 1, [-0.4, 0.85, -1.2], [0.36, 0.34, 0.5]], ['fuselage', 2, [0, -0.92, -3], [0.5, 0.3, 0.7]], ['fuselage', 2, [2.15, -0.95, 0.2], [0.3, 0.38, 0.75]],
      ['fuel', 1, [0.75, 0.5, 1.2], [0.34, 0.3, 0.46]], ['fuel', 2, [-0.75, 0.5, 1.6], [0.38, 0.32, 0.85]], ['hydraulics', 1, [0.5, 0.42, 4.1], [0.32, 0.3, 0.42]], ['hydraulics', 2, [-0.5, 0.4, 4.3], [0.34, 0.3, 0.55]],
      ['engine', 1, [2.2, -0.95, 6.3], [0.3, 0.34, 0.5]], ['engine', 2, [1.55, -1.5, 6], [0.45, 0.32, 0.85]],
    ],
  },
  su57: {
    plan: SU57, nose: { from: -8.1, to: -10.05, plate: [0, 0, 0.48, 0.41] },
    wing: { x: [3.05, 7.05], y: [0, -0.11], lead: [0.15, 4.95], trail: [6.75, 5.9], skin: 3.3, root: 3.4 }, fin: { x: [2.5, 3.5], y: [0.02, 2.1], lead: [3.3, 4.9], trail: [6.45, 5.5] },
    stern: { z: 5.8, wide: 5.15, ends: [[1.5, -0.05, 0.6, 0.62], [-1.5, -0.05, 0.6, 0.62], [0, -0.1, 0.92, 0.48]] }, engine: { x: 1.5, y: -0.04, r: 0.68, soot: [5, 7.6] },
    tears: [
      ['electrics', 1, [0.84, 0, -5.9], [0.3, 0.28, 0.5]], ['electrics', 2, [-0.88, -0.05, -5.4], [0.3, 0.32, 0.62]], ['fuselage', 1, [-0.4, 1.02, -2.2], [0.36, 0.3, 0.5]], ['fuselage', 2, [0, -0.78, -3.4], [0.5, 0.3, 0.7]], ['fuselage', 2, [1.52, -1.42, 1], [0.42, 0.3, 0.75]],
      ['fuel', 1, [0.75, 0.68, 1.6], [0.36, 0.3, 0.46]], ['fuel', 2, [-0.75, 0.66, 2], [0.4, 0.32, 0.85]], ['hydraulics', 1, [0.5, 0.44, 4.6], [0.32, 0.3, 0.42]], ['hydraulics', 2, [-0.5, 0.42, 4.8], [0.34, 0.3, 0.55]],
      ['engine', 1, [1.5, 0.6, 5.9], [0.34, 0.3, 0.5]], ['engine', 2, [1.5, -0.68, 5.7], [0.45, 0.32, 0.85]],
    ],
  },
  mig29: {
    plan: MIG29, fine: 0.17, nose: { from: -6.9, to: -8.3, plate: [0, -0.12, 0.43, 0.45] },
    wing: { x: [1.75, 5.68], y: [0.08, -0.1], lead: [-0.7, 2.55], trail: [3.4, 3.72], skin: 2.12, root: 2.25 }, fin: { x: [1.72, 2.02], y: [0, 2.62], lead: [2.7, 5.4], trail: [6.1, 6.75] },
    stern: { z: 4.6, wide: 4.1, ends: [[1.08, -0.48, 0.48, 0.48], [-1.08, -0.48, 0.48, 0.48], [0, 0.01, 0.78, 0.32]] }, engine: { x: 1.08, y: -0.5, r: 0.54, soot: [4.2, 6.5] },
    tears: [
      ['electrics', 1, [0.57, -0.15, -4.9], [0.24, 0.26, 0.42]], ['electrics', 2, [-0.6, -0.2, -4.5], [0.25, 0.3, 0.52]], ['fuselage', 1, [-0.62, 0.52, -1.2], [0.32, 0.3, 0.44]], ['fuselage', 2, [0, -0.5, -2.1], [0.4, 0.28, 0.6]], ['fuselage', 2, [1.56, -0.6, 0], [0.26, 0.32, 0.6]],
      ['fuel', 1, [0.68, 0.43, 1.2], [0.3, 0.26, 0.4]], ['fuel', 2, [-0.68, 0.43, 1.5], [0.32, 0.28, 0.72]], ['hydraulics', 1, [0.42, 0.36, 3.5], [0.28, 0.26, 0.38]], ['hydraulics', 2, [-0.42, 0.36, 3.7], [0.3, 0.26, 0.5]],
      ['engine', 1, [1.55, -0.66, 4.9], [0.24, 0.28, 0.44]], ['engine', 2, [1.08, -0.98, 4.6], [0.38, 0.28, 0.7]],
    ],
  },
  mig31: {
    plan: MIG31, nose: { from: -7.9, to: -10.3, plate: [0, -0.18, 0.66, 0.66] },
    wing: { x: [1.7, 6.73], y: [0.52, 0.17], lead: [-1.75, 2.75], trail: [4.7, 5.05], skin: 2.42, root: 2.6 }, fin: { x: [1.72, 2.15], y: [0.55, 3.5], lead: [4.3, 8.4], trail: [9.6, 10.2] },
    stern: { z: 6.3, wide: 4.6, ends: [[1.32, -0.22, 0.8, 0.83], [-1.32, -0.22, 0.8, 0.83], [0, -0.12, 1.05, 0.76]] }, engine: { x: 1.15, y: -0.2, r: 1.05, soot: [6, 10.2] },
    tears: [
      ['electrics', 1, [0.82, -0.3, -6], [0.28, 0.32, 0.5]], ['electrics', 2, [-0.85, -0.35, -5.7], [0.28, 0.36, 0.6]], ['fuselage', 1, [-0.35, 1.09, -1], [0.36, 0.3, 0.5]], ['fuselage', 2, [-0.95, -1.13, 0.5], [0.45, 0.3, 0.7]], ['fuselage', 2, [2.07, -0.3, 1], [0.3, 0.42, 0.8]],
      ['fuel', 1, [0.85, 0.72, 1.6], [0.36, 0.3, 0.5]], ['fuel', 2, [-0.85, 0.72, 1.9], [0.38, 0.32, 0.9]], ['hydraulics', 1, [0.75, 0.66, 5], [0.32, 0.3, 0.44]], ['hydraulics', 2, [-0.75, 0.66, 5.2], [0.34, 0.3, 0.6]],
      ['engine', 1, [2.16, -0.3, 7.2], [0.28, 0.38, 0.58]], ['engine', 2, [1.2, -1.07, 6.6], [0.48, 0.32, 0.9]],
    ],
  },
  su34: {
    plan: SU34, nose: { from: -9.2, to: -11.7, plate: [0, -0.25, 1, 0.55] },
    wing: { x: [2.3, 7.2], y: [0.02, -0.05], lead: [-1.4, 3.2], trail: [4.9, 4.9], skin: 2.72, root: 2.85 }, fin: { x: [2.3, 2.42], y: [-0.1, 3.55], lead: [4, 7.1], trail: [8.3, 9] },
    stern: { z: 5.7, wide: 5.1, ends: [[1.42, -0.74, 0.65, 0.68], [-1.42, -0.74, 0.65, 0.68], [0, 0, 0.74, 0.46]] }, engine: { x: 1.42, y: -0.72, r: 0.72, soot: [5.4, 8.5] },
    tears: [
      ['electrics', 1, [1.2, -0.5, -6.2], [0.3, 0.32, 0.55]], ['electrics', 2, [-1.22, -0.45, -5.8], [0.3, 0.36, 0.65]], ['fuselage', 1, [-0.35, 1.22, -2.5], [0.36, 0.3, 0.5]], ['fuselage', 2, [0, -0.93, -2.6], [0.5, 0.3, 0.7]], ['fuselage', 2, [2.05, -0.95, 0.6], [0.3, 0.38, 0.75]],
      ['fuel', 1, [0.8, 0.57, 1], [0.34, 0.3, 0.46]], ['fuel', 2, [-0.8, 0.57, 1.4], [0.38, 0.32, 0.85]], ['hydraulics', 1, [0.55, 0.51, 4], [0.32, 0.3, 0.42]], ['hydraulics', 2, [-0.55, 0.51, 4.2], [0.34, 0.3, 0.55]],
      ['engine', 1, [2.05, -0.95, 6.3], [0.3, 0.34, 0.5]], ['engine', 2, [1.42, -1.46, 6], [0.45, 0.32, 0.85]],
    ],
  },
  su25: {
    plan: SU25, fine: 0.17, nose: { from: -6.4, to: -7.05, plate: [0, -0.17, 0.44, 0.46] },
    wing: { x: [0.45, 6.95], y: [0.47, 0.3], lead: [-2.225, -0.12], trail: [1.255, 1.2], skin: 1.7, root: 1.8 }, fin: { x: [0, 0], y: [0.45, 3.05], lead: [3.75, 5.85], trail: [6.75, 7.05] },
    stern: { z: 4.7, wide: 2.5, ends: [[0, 0.07, 0.41, 0.41]] }, engine: { x: 1.04, y: -0.12, r: 0.52, soot: [1.6, 4] },
    tears: [
      ['electrics', 1, [0.56, -0.2, -4.9], [0.24, 0.28, 0.42]], ['electrics', 2, [-0.58, -0.22, -4.4], [0.25, 0.32, 0.52]], ['fuselage', 1, [-0.2, 0.92, -1.6], [0.3, 0.3, 0.45]], ['fuselage', 2, [0, -0.81, -1.5], [0.4, 0.28, 0.6]], ['fuselage', 2, [0.2, 0.75, 1.9], [0.28, 0.32, 0.55]],
      ['fuel', 1, [0.42, 0.62, 0.3], [0.28, 0.26, 0.4]], ['fuel', 2, [-0.42, 0.62, 0.6], [0.3, 0.28, 0.7]], ['hydraulics', 1, [0.2, -0.38, 3.9], [0.3, 0.26, 0.4]], ['hydraulics', 2, [-0.4, 0.08, 4.1], [0.24, 0.3, 0.5]],
      ['engine', 1, [1.52, -0.2, 1.8], [0.24, 0.3, 0.46]], ['engine', 2, [1.04, -0.62, 1.4], [0.38, 0.28, 0.7]],
    ],
  },
  su24: {
    plan: SU24, nose: { from: -7.9, to: -10.5, plate: [0, -0.15, 0.78, 0.72] },
    wing: { x: [2.9, 7.1], y: [0.4, 0.28], lead: [0.5, 4.7], trail: [3.75, 6.4], skin: 3.05, root: 3.15 }, fin: { x: [0, 0], y: [0.7, 4.35], lead: [3.9, 8.6], trail: [9.6, 10.6] },
    stern: { z: 6.8, wide: 4.5, ends: [[0, -0.07, 1.18, 0.74]] }, engine: { x: 0.62, y: -0.08, r: 0.82, soot: [6.6, 9.3] },
    tears: [
      ['electrics', 1, [0.98, -0.2, -6], [0.3, 0.32, 0.5]], ['electrics', 2, [-1, -0.25, -5.6], [0.3, 0.36, 0.6]], ['fuselage', 1, [-0.25, 1.12, -1], [0.36, 0.3, 0.5]], ['fuselage', 2, [0, -0.98, -0.5], [0.5, 0.3, 0.7]], ['fuselage', 2, [1.94, -0.2, 0.2], [0.28, 0.38, 0.75]],
      ['fuel', 1, [0.75, 0.82, 2], [0.36, 0.3, 0.46]], ['fuel', 2, [-0.75, 0.82, 2.4], [0.38, 0.32, 0.85]], ['hydraulics', 1, [0.7, 0.74, 5.4], [0.32, 0.3, 0.42]], ['hydraulics', 2, [-0.7, -0.88, 5.6], [0.36, 0.3, 0.6]],
      ['engine', 1, [1.15, -0.45, 7.8], [0.28, 0.3, 0.5]], ['engine', 2, [0.6, 0.6, 7.6], [0.42, 0.3, 0.8]],
    ],
  },
  f16: {
    plan: F16, fine: 0.16, nose: { from: -5.8, to: -7.4, plate: [0, -0.08, 0.41, 0.41] },
    wing: { x: [1.1, 4.72], y: [0, 0], lead: [-1.7, 1.35], trail: [2.5, 2.5], skin: 1.42, root: 1.5 }, fin: { x: [0, 0], y: [0.9, 3.35], lead: [2.9, 5.4], trail: [5.9, 6.75] },
    stern: { z: 3.9, wide: 2.95, ends: [[0, -0.05, 0.74, 0.58], [0, -0.66, 0.38, 0.2]] }, engine: { x: 0, y: -0.05, r: 0.62, soot: [4.4, 6.8] },
    tears: [
      ['electrics', 1, [0.54, -0.22, -4.4], [0.24, 0.24, 0.4]], ['electrics', 2, [-0.57, -0.25, -4.1], [0.25, 0.28, 0.5]], ['fuselage', 1, [-0.3, 0.87, -1], [0.3, 0.3, 0.42]], ['fuselage', 2, [0, -1.23, -1.6], [0.4, 0.26, 0.6]], ['fuselage', 2, [0.65, -0.85, -0.9], [0.24, 0.3, 0.6]],
      ['fuel', 1, [0.6, 0.49, 0.8], [0.28, 0.26, 0.4]], ['fuel', 2, [-0.6, 0.49, 1], [0.3, 0.28, 0.7]], ['hydraulics', 1, [0.6, 0.41, 3], [0.26, 0.26, 0.38]], ['hydraulics', 2, [-0.6, 0.41, 3.1], [0.28, 0.26, 0.5]],
      ['engine', 1, [0.5, 0.37, 5.1], [0.26, 0.26, 0.42]], ['engine', 2, [-0.3, -0.6, 5.2], [0.4, 0.26, 0.65]],
    ],
  },
  f35: {
    plan: F35, fine: 0.17, nose: { from: -6.7, to: -7.85, plate: [0, -0.16, 0.37, 0.29] },
    wing: { x: [1.9, 5.35], y: [0.08, 0], lead: [-2.05, 0.78], trail: [3.75, 2.3], skin: 2.15, root: 2.25 }, fin: { x: [1.15, 2.1], y: [0.3, 2.55], lead: [2.75, 5.05], trail: [5.75, 6.4] },
    stern: { z: 4.3, wide: 3.55, ends: [[0, -0.13, 1.02, 0.72], [1.2, -0.03, 0.26, 0.32], [-1.2, -0.03, 0.26, 0.32]] }, engine: { x: 0, y: -0.13, r: 0.7, soot: [4.6, 6.6] },
    tears: [
      ['electrics', 1, [0.8, -0.3, -5.1], [0.26, 0.26, 0.42]], ['electrics', 2, [-0.86, -0.32, -4.9], [0.27, 0.3, 0.5]], ['fuselage', 1, [-0.35, 1.04, -1.4], [0.34, 0.3, 0.46]], ['fuselage', 2, [0, -1.05, -0.6], [0.45, 0.28, 0.65]], ['fuselage', 2, [1.77, -0.4, -0.3], [0.26, 0.34, 0.65]],
      ['fuel', 1, [0.85, 0.74, 0.9], [0.3, 0.26, 0.42]], ['fuel', 2, [-0.85, 0.74, 1.2], [0.34, 0.28, 0.75]], ['hydraulics', 1, [0.4, -0.97, 3], [0.32, 0.26, 0.4]], ['hydraulics', 2, [-0.7, 0.61, 3.2], [0.32, 0.28, 0.5]],
      ['engine', 1, [0.55, 0.45, 5.2], [0.3, 0.26, 0.42]], ['engine', 2, [-0.35, -0.79, 5.3], [0.42, 0.28, 0.7]],
    ],
  },
};
const RUNS: Partial<Record<Part, Tear['stain']>> = { fuel: 'fuel', hydraulics: 'oil' };
const at = ([a, b]: Two, t: number) => a + (b - a) * t;

/** How such a jet comes apart. */
export function lookOf(s: Shapes): Look {
  const { nose, wing, fin, stern, engine } = s, twin = fin.x[0] > 0, single = engine.x === 0, belly = nose.plate[1], wide = wing.x[1] - wing.skin, size = clamp(wide / 4.8, 0.7, 1);
  const tears = s.tears.flatMap(([part, from, m, r]): Tear[] => { const t: Tear = { part, from, at: m, r, stain: RUNS[part] ?? 'soot' }; return part === 'engine' && !single ? [{ ...t, at: [-m[0], m[1], m[2]] }, { ...t, part: 'engine2' }] : [t]; });
  /** How far out along the wing from where it can tear, its height and its edges there. */
  const out = (X: number) => (X - wing.skin) / wide, chord = (X: number) => { const t = (X - wing.x[0]) / (wing.x[1] - wing.x[0]); return { y: at(wing.y, t), lead: at(wing.lead, t), trail: at(wing.trail, t) }; };
  const inWing = (X: number, y: number, z: number) => { if (X < wing.skin || X > wing.x[1] - 0.06) return false; const c = chord(X); return y > c.y - 0.17 && y < c.y + 0.28 && z > c.lead - 0.5 && z < c.trail + 0.2; };
  /** The wing with all that hangs on it. */
  const near = (X: number, y: number, z: number) => { if (X < wing.root - 0.4) return false; const c = chord(Math.min(X, wing.x[1])), tip = X > wing.x[1] - 0.2 ? 1.5 : 0; return y < c.y + 0.4 && y > c.y - 0.8 && z > c.lead - 0.6 - tip && z < c.trail + 0.45 + tip; };
  /** The strip of skin along which a lost wing broke off. */
  const broken = (X: number, y: number, z: number) => { const c = chord(X); return X > wing.root - 0.75 && X < wing.root + 0.6 && Math.abs(y - c.y) < 0.2 && z > c.lead - 0.5 && z < c.trail + 0.2; };
  const slope = (y: number) => { const t = (y - fin.y[0]) / (fin.y[1] - fin.y[0]); return { t, x: at(fin.x, t), lead: at(fin.lead, t), trail: at(fin.trail, t) }; };
  const inFin = (X: number, y: number, z: number) => { if (y < fin.y[0] + 0.5) return false; const f = slope(y); return Math.abs(X - f.x) < 0.24 && z > f.lead - 0.3 && z < f.trail + 0.5; };
  const aft = (X: number, z: number) => X < stern.wide && z > stern.z - 0.6;

  const torn = (x: number, y: number, z: number, h: Hurt): boolean => {
    const X = Math.abs(x), left = x < 0, side: Part = left ? 'left' : 'right', seed = left ? 1 : 2;
    const tail = inFin(X, y, z);
    if (h.lost === 'fuselage' && (X < stern.wide && z > stern.z + rag(Math.atan2(y - belly, x) * 1.5, 0, 5, 0.4) * 0.9 || tail)) return true;
    if (tail) {
      const st = h.state('tail'); if (!st) return false;
      const f = slope(y), c = (z - f.lead) / (f.trail - f.lead), n = rag(y, z, 3 + seed, 0.26), rudder = c > 0.77 + n * 0.05;
      // With two fins, one is hit worse than the other.
      if (st === 1) return (left || !twin) && rudder && f.t > 0.3 + n * 0.12 && f.t < 0.58 + n * 0.1;
      return left || !twin ? f.t > 0.52 + n * 0.14 || rudder && f.t > 0.2 : rudder && f.t > 0.42 + n * 0.12 && f.t < 0.78 + n * 0.1;
    }
    if (h.lost === side && near(X, y, z)) { const under = y < chord(Math.min(X, wing.x[1])).y - 0.15; return X > wing.root + (under ? -0.12 : rag(z, 0, seed, 0.3) * 0.7); }
    if (inWing(X, y, z)) {
      const st = h.state(side); if (!st) return false;
      const e = chord(X), t = out(X), c = (z - e.lead) / (e.trail - e.lead), n = rag(X, z, seed, 0.26), mid = chord(wing.skin + wide * 0.3), big = size * (st === 2 ? 1 : 0.55);
      if (Math.hypot((X - wing.skin - wide * 0.3) / (0.62 * big), (z - at([mid.lead, mid.trail], 0.5)) / (0.8 * big)) < 1 + n * 0.8) return true;
      // The tip stays, because a pod or a rail sits on it.
      if (st === 1) return t > 0.5 + n * 0.1 && t < 0.7 + n * 0.1 && c > 0.79 + n * 0.12;
      return t > 0.4 + n * 0.1 && t < 0.88 + n * 0.06 && c > 0.68 + n * 0.16 || t > 0.56 + n * 0.1 && t < 0.76 + n * 0.1 && c < 0.27 + n * 0.2;
    }
    if (z < nose.from) {
      const st = h.state('radar'), long = nose.from - nose.to, n = rag(Math.atan2(y - belly, x), z, 4, 0.5);
      return st === 2 && z < nose.from - 0.14 + n * 0.5 * Math.min(1, long) || st === 1 && z < nose.from - long * 0.3 + n * 0.4 && x + (y - belly) * 0.6 > n * 0.14;
    }
    return false;
  };
  const grime = (x: number, y: number, z: number, h: Hurt, mix: Mix) => {
    const X = Math.abs(x), soot = STAIN.soot.tone, side: Part = x < 0 ? 'left' : 'right';
    // Around a break the metal is burnt, inside as well as outside.
    if (h.lost === side && broken(X, y, z)) mix((X - wing.root + 0.75) * 1.5 * (1 + rag(z, X, 14) * 0.8), soot);
    if (h.lost === 'fuselage' && X < stern.wide) mix((z - stern.z + 0.9) * 0.9 * (1 + rag(Math.atan2(y - belly, x), z, 15)), soot);
    if (inFin(X, y, z)) { const st = h.state('tail'); if (st) mix((slope(y).t - 0.16) * (twin && x > 0 ? 0.9 : 1.6) * (1 + rag(y, z * 0.4, 11, 0.16) * 1.6), soot); return; }
    if (inWing(X, y, z)) {
      const st = h.state(x < 0 ? 'left' : 'right'), e = chord(X), c = (z - e.lead) / (e.trail - e.lead);
      if (st) mix((1 - Math.abs(X - wing.skin - wide * 0.3) / (size * (st === 2 ? 1.05 : 0.6)) + rag(X, z * 0.3, 8, 0.16) * 0.6) * clamp((c - 0.34) * 4) * 1.1, soot);
      if (st === 2) mix((out(X) - 0.36) * 1.6 * clamp(1 + rag(X, z, 9) * 1.6), soot);
      return;
    }
    const st = h.state(single || x < 0 ? 'engine' : 'engine2'), [from, to] = engine.soot;
    if (st && z > from && Math.hypot(X - engine.x, y - engine.y) < engine.r * 1.3) mix((z - from) / (to - from) * (st === 2 ? 1.3 : 0.8) * (1 + rag(Math.atan2(y - engine.y, X - engine.x), z * 0.2, 10, 0.16) * 1.4), soot);
    if (z < nose.from + 0.9 && h.state('radar')) mix((nose.from + 0.9 - z) * 0.9 * (1 + rag(Math.atan2(y - belly, x), z, 12)), soot);
  };
  const weak = (x: number, y: number, z: number) => { const X = Math.abs(x); return inWing(X, y, z) || broken(X, y, z) || inFin(X, y, z) || z < nose.from + 0.1 || X < stern.wide && Math.abs(z - stern.z) < 0.55; };
  const about = (x: number, y: number, z: number) => {
    const X = Math.abs(x), parts: Part[] = [];
    if (X > wing.root - 1) parts.push(x < 0 ? 'left' : 'right');
    if (y > fin.y[0] + 0.3 && z > fin.lead[0] - 0.6) parts.push('tail', 'fuselage');
    if (aft(X, z)) parts.push('fuselage');
    if (z > engine.soot[0] - 0.2) parts.push(single || x < 0 ? 'engine' : 'engine2', ...(X < 0.2 && !single ? ['engine', 'engine2'] as const : []));
    if (z < nose.from + 1.1) parts.push('radar');
    return parts;
  };
  const piece = (x: number, y: number, z: number, h: Hurt) => {
    const X = Math.abs(x), side = x < 0 ? 'left' : 'right';
    if (h.lost === 'fuselage' && (aft(X, z) || inFin(X, y, z))) return 'stern';
    if (inFin(X, y, z)) { const f = slope(y); return `${side}${(z - f.lead) / (f.trail - f.lead) > 0.76 ? 'rudder' : 'fin'}`; }
    if (z < nose.from) return 'nose';
    if (h.lost === side) return side;
    const e = chord(X), c = (z - e.lead) / (e.trail - e.lead);
    return `${side}${c > 0.64 ? 'flap' : out(X) > 0.5 ? 'edge' : 'skin'}`;
  };

  /** Spars and ribs inside a wing, seen through its holes. They stay thinner than the wing. */
  const frame = (sign: number) => {
    const b = new Shape(), on = (X: number, c: number, up = 0): P => { const e = chord(X); return [sign * X, e.y + up, at([e.lead, e.trail], c)]; }, end = wing.skin + wide * 0.86;
    for (const [c, r] of [[0.3, 0.032], [0.6, 0.03]]) b.rod(on(wing.skin - 0.1, c), on(end, c), r, PRIMER, 6, 0.014);
    for (let X = wing.skin + 0.12, k = 0; X < end; X += 0.34, k++) { const c = 0.72 + 0.08 * hash2(k + 40, 3); b.quad(on(X, 0.2, 0.026), on(X, c, 0.018), on(X, c, -0.018), on(X, 0.2, -0.026), PRIMER); }
    return b.mesh();
  };
  const stub = (sign: number) => {
    const b = new Shape(), on = (X: number, c: number, up = 0): P => { const e = chord(X); return [sign * X, e.y + up, at([e.lead, e.trail], c)]; }, X = wing.root - 0.4;
    b.quad(on(X, 0.1, 0.05), on(X, 0.9, 0.03), on(X, 0.9, -0.03), on(X, 0.1, -0.05), INSIDE);
    for (const c of [0.25, 0.45, 0.65]) b.rod(on(X - 0.1, c), on(wing.root + 0.15 + 0.3 * hash2(c * 100, 5), c + 0.01, -0.05), 0.045, PRIMER, 6, 0.014);
    return b.mesh();
  };
  const bones = (): Bone[] => {
    const mast = new Shape(), plate = new Shape(), wall = new Shape(), y = (t: number) => at(fin.y, t);
    for (const sign of twin ? [-1, 1] : [1]) {
      const on = (t: number, c: number, side = 0): P => { const f = slope(y(t)); return [sign * f.x + side, y(t), at([f.lead, f.trail], c)]; }, top = sign < 0 || !twin ? 0.6 : 0.5;
      for (const c of [0.35, 0.62]) mast.rod(on(0.12, c), on(top, c), 0.026, PRIMER, 5, 0.012);
      for (const t of [0.26, 0.36, 0.46, 0.54]) mast.quad(on(t, 0.5, 0.014), on(t, 0.84, 0.01), on(t, 0.84, -0.01), on(t, 0.5, -0.014), PRIMER);
    }
    const oval = (b: Shape, [x, m, w, h]: Oval, z: number, hex: number) => { const q = (k: number, r = 1, back = 0): P => { const a = k / 28 * Math.PI * 2; return [x + Math.cos(a) * w * r, m + Math.sin(a) * h * r, z + back]; }; for (let k = 0; k < 28; k++) { b.tri([x, m, z], q(k), q(k + 1), hex); b.quad(q(k, 1, 0.02), q(k + 1, 1, 0.02), q(k + 1, 0.86, 0.02), q(k, 0.86, 0.02), PRIMER); } };
    // Behind the radome: the plate of the radar on its mount
    const [, m, w, h] = nose.plate, r = Math.min(w, h) * 0.66;
    oval(plate, [0, m, w * 0.97, h * 0.97], nose.from + 0.02, INSIDE);
    plate.lathe('z', [0, m, nose.from], [[-0.24, 0], [-0.23, r * 0.94], [-0.18, r, METAL], [-0.14, r * 0.4], [0, r * 0.4]], PRIMER, 22);
    // Where the back has broken: darkness, frames, and the pipes that led to the engines
    for (const [k, o] of stern.ends.entries()) {
      oval(wall, o, stern.z - 0.42, INSIDE);
      for (const a of [0.7, 2.3, 4.2]) wall.rod([o[0] + Math.cos(a) * o[2] * 0.7, o[1] + Math.sin(a) * o[3] * 0.7, stern.z - 0.42], [o[0] + Math.cos(a) * o[2] * 0.76, o[1] + Math.sin(a) * o[3] * 0.7, stern.z + 0.1 * hash2(k * 9, a * 10)], 0.028, METAL, 5, 0.016);
    }
    const flank = (p: 'left' | 'right', sign: number): Bone[] => [{ mesh: frame(sign), seen: q => q.state(p) > 0 && q.lost !== p }, { mesh: stub(sign), seen: q => q.lost === p }];
    return [...flank('left', -1), ...flank('right', 1), { mesh: mast.mesh(), seen: q => q.state('tail') > 0 && q.lost !== 'fuselage' }, { mesh: plate.mesh(), seen: q => q.state('radar') > 0 }, { mesh: wall.mesh(), seen: q => q.lost === 'fuselage' }];
  };
  const root = chord(wing.root);
  return { plan: s.plan, tears, fine: s.fine ?? 0.21, rough: 0.6, torn, grime, weak, about, piece, bones, stern: [0, belly, stern.z], root: [wing.root, root.y, at([root.lead, root.trail], 0.5)] };
}

const LOOKS = new Map<Enemy, Look>();
/** What hits have done to a jet of this type, theirs or ours. `paint`: another name for each set of colours. */
export function enemyDamage(kind: Enemy, meshes: THREE.Mesh[], { hung, flame, paint = '' }: { hung?: THREE.Object3D[]; flame?: Afterburner; paint?: string } = {}) {
  let look = LOOKS.get(kind);
  if (!look) LOOKS.set(kind, look = lookOf(SHAPES[kind]));
  return new JetDamage(kind + paint, look, meshes, hung, flame);
}
