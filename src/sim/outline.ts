import { type Part, type Plan, TU95, inside } from './airframe';
import { axes } from './flight';
import { type Quat, type Vec3, dot, len, norm, v3 } from './math';

type P3 = [right: number, up: number, ahead: number];
/** One piece of an aircraft with flat faces that bulges nowhere inwards. A point is inside if it lies behind every face. */
interface Piece { part: Part; faces: { n: Vec3; d: number }[] }
/** Where a path first meets the outline, seen from the middle of the aircraft: the share of the way there, the place, and the way the skin faces. All as the aircraft itself sees it. */
export interface Touch { k: number; at: Vec3; normal: Vec3 }
/** The true outline of an aircraft that turns and banks. */
export interface Outline { /** How it lies in the air now. */ att(): Quat; pieces: Piece[]; /** Nothing sticks out further than this. */ far: number;
  /** Places on it that are worth aiming at, as the aircraft itself sees them. A radar missile picks up its echo from one of them. */ spots: Place[];
  /** Where its engines blow out their heat. */ heat: Place[] }
export interface Place { part: Part; at: Vec3 }

/** Rounds are drawn as thin lines but judged a hand's width generously. */
const ROOM = 0.25;
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

function piece(part: Part, corners: P3[], sides: number[][]): Piece {
  const p = corners.map(c => v3(...c)), mid = v3(p.reduce((n, q) => n + q.x, 0) / p.length, p.reduce((n, q) => n + q.y, 0) / p.length, p.reduce((n, q) => n + q.z, 0) / p.length);
  return { part, faces: sides.map(s => {
    const [a, b, c] = s.map(i => p[i]), u = sub(b, a), v = sub(c, a);
    let n = norm(v3(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x));
    if (dot(n, sub(mid, a)) > 0) n = v3(-n.x, -n.y, -n.z);
    // A twisted face bends a little: take its outermost corner.
    return { n, d: Math.max(...s.map(i => dot(n, p[i]))) + ROOM };
  }) };
}
const ROUND = 10;
/** A round body between two places along the aircraft, each with its middle and radius. */
function tube(part: Part, right: number, a: [ahead: number, up: number, r: number], b: [ahead: number, up: number, r: number]): Piece {
  const ring = ([z, y, r]: [number, number, number]) => Array.from({ length: ROUND }, (_, k): P3 => { const t = k / ROUND * Math.PI * 2; return [right + Math.cos(t) * r, y + Math.sin(t) * r, z]; });
  const all = Array.from({ length: ROUND }, (_, k) => k);
  return piece(part, [...ring(a), ...ring(b)], [all, all.map(k => k + ROUND), ...all.map(k => [k, (k + 1) % ROUND, ROUND + (k + 1) % ROUND, ROUND + k])]);
}
/** A wing or fin between two edges, each given by its front, its length and half its thickness. It is thickest a third of the way back. `flat`: it lies level, or else it stands up. */
function plate(part: Part, a: { at: P3; long: number; thick: number }, b: { at: P3; long: number; thick: number }, flat = true): Piece {
  const edge = ({ at: [x, y, z], long, thick }: typeof a): P3[] => { const m = z - long / 3; return [[x, y, z], flat ? [x, y + thick, m] : [x + thick, y, m], [x, y, z - long], flat ? [x, y - thick, m] : [x - thick, y, m]]; };
  const p = piece(part, [...edge(a), ...edge(b)], [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]);
  // The faces meet at such a sharp angle that a little room between them would reach metres beyond the edges.
  for (const [k, l, way] of [[0, 0, 1], [a.long, b.long, -1]]) {
    const x = b.at[0] - a.at[0], y = b.at[1] - a.at[1], z = b.at[2] - l - a.at[2] + k, n0 = norm(flat ? v3(-z, 0, x) : v3(0, -z, y)), n = n0.z * way < 0 ? v3(-n0.x, -n0.y, -n0.z) : n0;
    p.faces.push({ n, d: dot(n, v3(a.at[0], a.at[1], a.at[2] - k)) + ROOM });
  }
  return p;
}

/** The Tu-95 as it is drawn in `render/tu95.ts`. */
const front = (x: number) => 6.6 - (x - 1.3) * 0.74, droop = (x: number) => 0.35 - x * 0.045;
const PIECES: Piece[] = [
  tube('fuselage', 0, [21.9, 0, 0.35], [20, 0, 1.2]), tube('fuselage', 0, [20, 0, 1.2], [17.5, 0, 1.45]), tube('fuselage', 0, [17.5, 0, 1.45], [-12, 0, 1.45]), tube('fuselage', 0, [-12, 0, 1.45], [-21.9, 0.1, 0.75]),
  // The flight deck stands up above the rest, the radar bulges out below.
  tube('electrics', 0, [19.4, 0.9, 0.5], [15.4, 0.95, 0.85]), tube('radar', 0, [20.9, -0.9, 0.5], [15.6, -1, 0.85]),
  tube('guns', 0, [-21.9, 0.3, 0.8], [-24.2, 0.25, 0.4]),
  ...([[-1, 'left', 'engine', 'engine2'], [1, 'right', 'engine4', 'engine3']] as const).flatMap(([s, wing, outer, inner]): Piece[] => {
    const at = (x: number, long: number, thick: number) => ({ at: [s * x, droop(x), front(x)] as P3, long, thick });
    const pod = (part: Part, x: number, back: number) => { const y = droop(x) - 0.2, z = front(x); return [tube(part, s * x, [z + 4.7, y, 0.45], [z + 1.5, y, 0.9]), tube(part, s * x, [z + 1.5, y, 0.9], [z - back * 0.6, y, 0.72]), tube(part, s * x, [z - back * 0.6, y, 0.72], [z - back, y, 0.15])]; };
    return [plate(wing, at(1, 8.95, 0.54), at(12.6, 5.8, 0.32)), plate(wing, at(12.6, 5.8, 0.35), at(25.05, 3, 0.165)), ...pod(inner, 6.4, 9.6), ...pod(outer, 13, 5),
      plate('tail', { at: [s * 0.5, 0.45, -17.1], long: 4.6, thick: 0.24 }, { at: [s * 7.35, 0.6, -21.6], long: 1.9, thick: 0.1 })];
  }),
  plate('tail', { at: [0, 0.9, -13.1], long: 8.7, thick: 0.34 }, { at: [0, 7.6, -20.6], long: 2.6, thick: 0.14 }, false),
];
/** What the gun help can go for on it, whichever of them you point at: along the body, the fin, both wings and every engine. */
const SPOTS: Outline['spots'] = ([['fuselage', 0, 0, 0], ['fuselage', 0, 0, 10], ['fuselage', 0, 0, -11], ['radar', 0, -0.6, 18], ['tail', 0, 4, -19.5], ['guns', 0, 0.2, -23], ['left', -19, -0.5, -8.7], ['right', 19, -0.5, -8.7], ['engine', -13, -0.4, -1], ['engine2', -6.4, -0.1, 2], ['engine3', 6.4, -0.1, 2], ['engine4', 13, -0.4, -1]] as [Part, number, number, number][]).map(([part, x, y, z]) => ({ part, at: v3(x, y, z) }));
/** The exhausts of its engines, a little behind the middle of each. */
export const EXHAUSTS: Place[] = TU95.filter(s => s.part.startsWith('engine')).map(s => ({ part: s.part, at: v3(s.at[0], s.at[1], s.at[2] - 1.5) }));
/** `att`: how the bomber lies in the air when it is asked. */
export const bearOutline = (att: () => Quat): Outline => ({ att, pieces: PIECES, far: 28, spots: SPOTS, heat: EXHAUSTS });
/** Metres from a place to the nearest skin, less than nothing inside. Beside a sharp edge it is a little less than the true distance. `p` as the aircraft sees it. */
export const clearance = (p: Vec3, pieces: Outline['pieces'] = PIECES) => Math.min(...pieces.map(q => Math.max(...q.faces.map(f => dot(f.n, p) - f.d + ROOM))));

/** Where the path goes in and out of a piece, in the units of `d`. */
function cut(a: Vec3, d: Vec3, p: Piece): { k: number; out: number; n: Vec3 } | null {
  let near = -Infinity, far = Infinity, n = v3();
  for (const f of p.faces) {
    const h = f.d - dot(f.n, a), v = dot(f.n, d);
    if (Math.abs(v) < 1e-9) { if (h < 0) return null; continue; }
    const k = h / v;
    if (v < 0) { if (k > near) { near = k; n = f.n; } } else if (k < far) far = k;
    if (near > far) return null;
  }
  return { k: near, out: far, n };
}

/** The first skin on the way from one point to another, both in the world, seen from the middle of the aircraft. */
export function touch(from: Vec3, to: Vec3, o: Outline): Touch | null {
  // Most rounds are nowhere near it.
  const way = sub(to, from), long = len(way), back = Math.max(0, Math.min(1, -dot(from, way) / (long * long || 1)));
  if (len(v3(from.x + way.x * back, from.y + way.y * back, from.z + way.z * back)) > o.far) return null;
  const att = o.att(), a = inside(att, from), d = inside(att, way);
  let best: { k: number; n: Vec3 } | null = null;
  for (const p of o.pieces) { const c = cut(a, d, p); if (c && c.out >= 0 && c.k <= 1 && (!best || c.k < best.k)) best = c; }
  if (!best) return null;
  const k = Math.max(0, best.k);
  return { k, at: v3(a.x + d.x * k, a.y + d.y * k, a.z + d.z * k), normal: best.n };
}

/** A direction or offset as the aircraft sees it, back in the world. */
export function outside(att: Quat, p: Vec3): Vec3 { const { right, up, fwd } = axes(att); return v3(right.x * p.x + up.x * p.y + fwd.x * p.z, right.y * p.x + up.y * p.y + fwd.y * p.z, right.z * p.x + up.z * p.y + fwd.z * p.z); }

/** What lies in the body behind the skin. */
const INNER: Plan = TU95.filter(s => ['radar', 'electrics', 'fuel', 'hydraulics'].includes(s.part));
/** A shell bursts just behind the skin: how far on its fragments still do harm, in metres. */
const DEEP = 6;
/** The parts a round goes through, in this order, and where it enters. `off` is any point of its path, `dir` its way, both as the aircraft sees them. `spent`: parts with nothing left to break stop nothing. `back`: it starts this many metres before `off`; a fragment starts right there. */
export function through(off: Vec3, dir: Vec3, spent: (p: Part) => boolean = () => false, back = 100): { parts: Part[]; at: Vec3; normal: Vec3 } | null {
  const d = norm(dir), a = v3(off.x - d.x * back, off.y - d.y * back, off.z - d.z * back);
  const met = PIECES.flatMap(p => { const c = cut(a, d, p); return c && c.out >= 0 ? [{ part: p.part, k: c.k, n: c.n }] : []; }).sort((p, q) => p.k - q.k), skin = met[0];
  if (!skin) return null;
  for (const s of INNER) {
    const to = v3(s.at[0] - a.x, s.at[1] - a.y, s.at[2] - a.z), along = dot(to, d), miss = len(v3(to.x - d.x * along, to.y - d.y * along, to.z - d.z * along));
    // It counts as met where the body around it is, so what is inside is hit before the body itself.
    if (miss < s.r) { const body = met.find(m => m.part === 'fuselage' && m.k <= along), k = along - Math.sqrt(s.r * s.r - miss * miss); if (body && k - body.k < DEEP) met.push({ part: s.part, k: Math.min(k, body.k - 1e-3), n: skin.n }); }
  }
  met.sort((p, q) => p.k - q.k);
  const live = met.filter(m => !spent(m.part)), parts = [...new Set(live.filter(m => m.k - live[0].k < DEEP).map(m => m.part))];
  return { parts, at: v3(a.x + d.x * skin.k, a.y + d.y * skin.k, a.z + d.z * skin.k), normal: skin.n };
}
