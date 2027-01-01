import type { Store } from '../sim/loadout';

/**
 * The shapes of what hangs under the jet, in metres: nose at -z, half widths to the side. The 3D models and the
 * outlines on the weapons page and the arming screen are made from the same numbers.
 */
export interface Form {
  long: number; r: number; /** Radius of the tip: small is pointed, large is blunt. */ nose: number;
  /** Sets of four fins: where the root starts, how long it is, how far the tip is from the middle, and how far back along the root the tip starts. */
  fins: [z: number, deep: number, span: number, sweep?: number][];
  /** How much longer than usual the nose is. */ slim?: number;
  /** A tail that gets thinner, as on a bomb: how long, and the radius at its end. */ tail?: [long: number, r: number];
}
export const FORMS: Record<Exclude<Store, 'ir' | 'ffar'>, Form> = {
  rdr: { long: 3.65, r: 0.09, nose: 0.012, fins: [[1.515, 0.29, 0.35, 0.77]], slim: 2.6 },
  ag: { long: 2.5, r: 0.16, nose: 0.1, fins: [[-0.2, 1.35, 0.36]] },
  arm: { long: 4.1, r: 0.14, nose: 0.01, fins: [[-0.35, 0.65, 0.5], [1.55, 0.45, 0.33]] },
  gbu: { long: 3.1, r: 0.15, nose: 0.05, fins: [[-1.35, 0.3, 0.3], [0.95, 0.55, 0.42]] },
  sdb: { long: 1.8, r: 0.1, nose: 0.02, fins: [[0.65, 0.22, 0.19]], slim: 1.8, tail: [0.4, 0.05] },
  mk: { long: 2.2, r: 0.15, nose: 0.03, fins: [[0.75, 0.34, 0.26]], slim: 1.5, tail: [0.7, 0.07] },
  asm: { long: 4.3, r: 0.25, nose: 0.06, fins: [[0.2, 0.7, 0.7], [1.6, 0.4, 0.45]] },
};
/**
 * The two air ducts of the radar missile, after photos of the real one: long boxes low on each side, 45 degrees below level.
 * `rows` from front to back: how far the outer face is from the middle of the missile, and half the width of the duct.
 * The mouth is cut at a slant, from `lip` beside the body back to the first row at the outer face. `cut` is the bevel
 * along the outer edges, `root` where the inner side is hidden in the body, `fin` where the lower fins stand on the duct.
 */
export const DUCT = { lip: -0.095, root: 0.05, cut: 0.012, fin: 0.135, rows: [[0.06, 0.2, 0.06], [1.195, 0.2, 0.06], [1.52, 0.165, 0.055], [1.815, 0.14, 0.05]] as [z: number, out: number, half: number][] };
/** One rocket in flight, with its fins folded out. Before that it sits in a pod of 19. */
export const ROCKET: Form = { long: 1.4, r: 0.035, nose: 0.004, fins: [[0.5, 0.19, 0.13]], slim: 2 };
/** The rocket pod from front to back: a flat face full of tubes, and a tail that gets a little thinner. */
export const LAUNCHER: [z: number, r: number][] = [[-0.83, 0], [-0.83, 0.18], [-0.79, 0.2], [0.6, 0.2], [0.83, 0.16], [0.83, 0]];
/** How far apart the two bombs side by side on a rack are from its middle. */
export const APART: Partial<Record<Store, number>> = { sdb: 0.16, mk: 0.2 };

type Line = [z: number, x: number][];
/** Radius along the nose and along the tail. Between them the body is a plain tube. */
export const noseOf = ({ long, r, nose, slim = 1 }: Form): Line => [[0, 0], [nose * 0.3, nose * 0.8 + 0.004], [r * 0.9 * slim, nose + (r - nose) * 0.62], [r * 1.7 * slim, nose + (r - nose) * 0.9], [r * 2.4 * slim, r]].map(([z, x]) => [z - long / 2, x]);
export const tailOf = ({ long, r, tail }: Form): Line => (tail ? [[tail[0], r], [tail[0] * 0.7, r * 0.9], [0, tail[1]]] : [[r * 2, r], [r * 0.7, r * 0.9], [0, r * 0.7]]).map(([z, x]) => [long / 2 - z, x]);
/** How far from the middle the fins are joined on, a little inside the skin. */
export const rootOf = ({ r, tail }: Form) => tail ? tail[1] * 0.9 : r * 0.85;
/** Fins stand in an X, so from above they look shorter than they are. */
const X = Math.SQRT1_2;
const fin = (root: number, z0: number, z1: number, tip: number, t0: number, t1 = z1): Line => [[z0, root * X], [t0, tip * X], [t1, tip * X], [z1, root * X]];
/** The outer edge of a duct from above. */
const ducts = (): Line => {
  const { lip, root, cut, rows } = DUCT, [z, out, half] = rows[0];
  return [[lip, (root + half) * X], [z - (z - lip) * cut / (out - root), (out - cut + half) * X], ...rows.slice(1).map(([at, o, h]): [number, number] => [at, (o - cut + h) * X])];
};
/** The parts of one weapon seen from above, each as its right-hand edge from front to back. */
function edges(w: Store): Line[] {
  if (w === 'ir') return [
    [[-1.47, 0], [-1.455, 0.035], [-1.42, 0.06], [-1.36, 0.076], [-1.3, 0.09], [1.44, 0.09], [1.47, 0.08]],
    fin(0.08, -1.22, -1.02, 0.2, -1.1), fin(0.08, -0.3, 1, 0.22, 0.1), fin(0.08, 1.08, 1.45, 0.24, 1.25),
  ];
  if (w === 'ffar') return [LAUNCHER];
  const f = FORMS[w];
  return [
    [...noseOf(f), ...tailOf(f)],
    ...f.fins.map(([z, deep, span, sweep = 0.45]) => fin(rootOf(f), z, z + deep, span, z + deep * sweep)),
    // The air ducts of the radar missile with the fins on them, and the ring round the eye of the guided bomb
    ...(w === 'rdr' ? [ducts(), ...f.fins.map(([z, deep, span, sweep = 0.45]) => fin(DUCT.fin, z, z + deep, span, z + deep * sweep))] : w === 'gbu' ? [[[-1.6, 0.05], [-1.5, 0.09]] as Line] : []),
  ];
}
/** Half the width of one part at this place; just before it where it jumps, if `before`. */
function reach(l: Line, z: number, before: boolean) {
  const on = (a: number, b: number) => before ? z > a && z <= b : z >= a && z < b, i = l.findIndex((p, k) => k > 0 && on(l[k - 1][0], p[0]));
  if (i < 0) return 0;
  const [a, b] = [l[i - 1], l[i]];
  return a[1] + (b[1] - a[1]) * (z - a[0]) / (b[0] - a[0]);
}
/** The right-hand edge of the whole weapon: the outermost of its parts at every place. */
export function edge(w: Store): Line {
  const parts = edges(w), legs = parts.flatMap(l => l.slice(1).map((b, i) => [l[i], b])), cuts = parts.flatMap(l => l.map(p => p[0]));
  for (const [a, b] of legs) for (const [c, d] of legs) {
    // Where two edges cross
    const m = (b[1] - a[1]) / (b[0] - a[0]), n = (d[1] - c[1]) / (d[0] - c[0]), z = (c[1] - a[1] + m * a[0] - n * c[0]) / (m - n);
    if (z > Math.max(a[0], c[0]) && z < Math.min(b[0], d[0])) cuts.push(z);
  }
  const most = (z: number, before: boolean) => Math.max(...parts.map(l => reach(l, z, before))), out: Line = [];
  for (const z of [...new Set(cuts)].sort((a, b) => a - b)) for (const x of [most(z, true), most(z, false)]) {
    const last = out.at(-1);
    if (!last || last[0] !== z || Math.abs(last[1] - x) > 1e-6) out.push([z, x]);
  }
  return out;
}

/** Room between two stations under the wing, for half a weapon. */
const ROOM = 0.53;
export interface Outline { /** SVG path of one weapon, nose up, in metres. */ path: string; /** Where each one on the station hangs, from the left. */ at: number[]; /** Length. */ long: number }
/** Real missiles are so slim that they would be a line on a small screen, so all are drawn up to `WIDE` times as wide. */
const WIDE = 1.8;
const draw = (l: Line, wide: number) => {
  const n = (v: number) => +v.toFixed(3), side = (s: number, p: Line) => p.map(([z, x]) => `${n(x * wide * s)} ${n(z)}`);
  return `M${[...side(1, l), ...side(-1, [...l].reverse())].join('L')}Z`;
};
function outline(w: Store): Outline {
  const l = edge(w), apart = APART[w] ?? 0, wide = Math.min(WIDE, ROOM / (apart + Math.max(...l.map(p => p[1]))));
  return { path: draw(l, wide), at: apart ? [-apart * wide, apart * wide] : [0], long: l.at(-1)![0] - l[0][0] };
}
export const OUTLINES = Object.fromEntries((['ir', 'rdr', 'ag', 'arm', 'gbu', 'sdb', 'mk', 'asm', 'ffar'] as Store[]).map(w => [w, outline(w)])) as Record<Store, Outline>;
/**
 * The sensor pod, an AN/AAQ-28 Litening, 2.20 m long and 406 mm thick, in metres from its middle. `ball`: its turning head. `joint`: where
 * the front part rolls. `body`: place along it and radius behind that. `scoop`: the air inlet on the right side, from `z0` to the back,
 * half its height and how far out it stands. `lugs`: where the pylon holds it.
 */
export const SENSOR = {
  r: 0.203, ball: { z: -0.897, r: 0.203 }, joint: -0.42,
  body: [[-0.42, 0.203], [0.7, 0.203], [0.86, 0.2], [1, 0.188], [1.1, 0.165]] as [z: number, r: number][],
  scoop: { z0: 0.72, half: 0.125, out: 0.28 }, lugs: [-0.26, 0.24],
};
/** The sensor pod from above, with the scoop on its right side. */
export const POD = (() => {
  const { r, ball, body, scoop } = SENSOR, n = (v: number) => +v.toFixed(3), end = body.at(-1)![0];
  const nose: Line = Array.from({ length: 7 }, (_, k) => { const a = k / 6 * Math.PI / 2; return [ball.z - Math.cos(a) * ball.r, Math.sin(a) * r]; });
  const right: Line = [...nose, [scoop.z0, r], [scoop.z0, scoop.out], [end, scoop.out - 0.025]], left: Line = [...nose, ...body.slice(1)];
  return `M${[...right.map(([z, x]) => `${n(x * WIDE)} ${n(z)}`), ...left.reverse().map(([z, x]) => `${n(-x * WIDE)} ${n(z)}`)].join('L')}Z`;
})();
