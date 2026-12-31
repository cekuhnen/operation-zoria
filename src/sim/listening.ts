import type { Vec3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';

/** A place on the map. */
export interface Spot { x: number; z: number }
/** Everywhere something may be: a convex outline, corners in order. */
export type Shape = Spot[];

/** What the warning receiver hears: how far, how wrong a direction may be, and how wide it is drawn and trusted. Always wider than the error, so the outline never loses the radar. */
export const EARS = { range: 45000, error: 1.5 * Math.PI / 180, half: 2.5 * Math.PI / 180 };

export const ring = (at: Spot, reach: number, corners = 24): Shape => {
  // Corners outside the circle, so that the sides do not cut it.
  const r = reach / Math.cos(Math.PI / corners);
  return Array.from({ length: corners }, (_, i) => { const a = i * 2 * Math.PI / corners; return { x: at.x + Math.cos(a) * r, z: at.z + Math.sin(a) * r }; });
};
export const surface = (s: Shape) => Math.abs(s.reduce((n, p, i) => { const q = s[(i + 1) % s.length]; return n + p.x * q.z - q.x * p.z; }, 0)) / 2;
/** The middle of the outline. */
export function middle(s: Shape): Spot {
  let a = 0, x = 0, z = 0; const o = s[0];
  // Measured from one corner, or small outlines far from the origin lose their digits.
  for (let i = 1; i < s.length - 1; i++) { const p = s[i], q = s[i + 1], k = (p.x - o.x) * (q.z - o.z) - (q.x - o.x) * (p.z - o.z); a += k; x += k * (p.x + q.x - 2 * o.x) / 3; z += k * (p.z + q.z - 2 * o.z) / 3; }
  if (Math.abs(a) < 1) return { x: s.reduce((n, p) => n + p.x, 0) / s.length, z: s.reduce((n, p) => n + p.z, 0) / s.length };
  return { x: o.x + x / a, z: o.z + z / a };
}
/** How far the furthest corner is from there. */
export const reachOf = (s: Shape, at = middle(s)) => Math.max(...s.map(p => Math.hypot(p.x - at.x, p.z - at.z)));
/** Is this place inside? */
export function holds(s: Shape, p: Spot) {
  let left = false, right = false;
  s.forEach((a, i) => { const b = s[(i + 1) % s.length], k = (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x); if (k > 1e-3) left = true; if (k < -1e-3) right = true; });
  return !(left && right);
}
/** Keep the part on one side of a line through `at`: where (p - at) times `n` is not negative. */
function cut(s: Shape, at: Spot, n: Spot): Shape {
  const side = (p: Spot) => (p.x - at.x) * n.x + (p.z - at.z) * n.z, out: Shape = [];
  s.forEach((p, i) => {
    const q = s[(i + 1) % s.length], a = side(p), b = side(q);
    if (a >= 0) out.push(p);
    if (a >= 0 !== b >= 0) { const t = a / (a - b); out.push({ x: p.x + (q.x - p.x) * t, z: p.z + (q.z - p.z) * t }); }
  });
  return out;
}
/** What is left once something was heard from here in this direction (radians, 0 is north). Null if nothing would be. */
export function narrowed(s: Shape, from: Spot, bearing: number, half = EARS.half): Shape | null {
  const n = (a: number, k: number) => ({ x: Math.cos(a) * k, z: Math.sin(a) * k });
  const left = cut(s, from, n(bearing - half, 1)), both = left.length ? cut(left, from, n(bearing + half, -1)) : [];
  return both.length > 2 ? both : null;
}
/** One more look at a radar that sends: the direction as the receiver has it, and what is left of everywhere it may have been. `own` keeps the errors of several radars apart. */
export function overheard(base: Shape, from: Spot, to: Spot, time: number, own: number): { bearing: number; shape: Shape } {
  const bearing = Math.atan2(to.x - from.x, from.z - to.z) + EARS.error * Math.sin(time * 0.09 + own * 2.1), less = narrowed(base, from, bearing);
  // Tiny gains are left out, or the outline would get more corners with every look.
  return { bearing, shape: less && surface(less) < surface(base) * 0.98 ? less : base };
}
/** What a radar on the ground is doing, as the receiver tells from its signal: looking round, following you, or guiding a missile at you. */
export type Mode = 'SEARCH' | 'TRACK' | 'LAUNCH';
/** A direction in which the receiver hears something now, in radians, 0 is north. With a `mode` it also has a name for the displays. `placed`: its place is known, so the map needs no beam. */
export interface Bearing { id: number; name: string; angle: number; half: number; mode?: Mode; placed?: boolean }
/** Everywhere it may be after driving `by` metres in any direction. */
export function grown(s: Shape, by: number): Shape {
  if (by < 1) return s;
  const all = s.flatMap(p => ring(p, by, 12)).sort((a, b) => a.x - b.x || a.z - b.z), hull: Shape = [];
  // One way round along the bottom, and back along the top.
  for (const l of [all, [...all].reverse()]) {
    const from = hull.length;
    for (const p of l) {
      while (hull.length >= from + 2) { const a = hull[hull.length - 2], b = hull[hull.length - 1]; if ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x) > 0) break; hull.pop(); }
      hull.push(p);
    }
    hull.pop();
  }
  return hull;
}

/** How old a memory is, as the displays write it. */
export const ago = (m: { age: number; live: boolean }) => m.live ? 'NOW' : `${Math.floor(m.age / 60)}:${String(Math.floor(m.age % 60)).padStart(2, '0')} AGO`;
const WINDS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** The direction from one place to another in words. */
export const wind = (from: Spot, to: Spot) => WINDS[(Math.round(Math.atan2(to.x - from.x, from.z - to.z) / (Math.PI / 4)) + 8) % 8];

/** A radar as you believe it to be, and how the crew's view is judged from there. */
export interface Watcher { pos: Vec3; /** How far wrong the place may be. */ reach: number }
/** Metres between two points of the shading, how many are worked out for each picture, steps of your height, and the furthest a place may be wrong to be of use. */
export const COVER = { cell: 250, budget: 350, step: 40, rough: 1200 };
/** Ground on which the radars you know of would not see you at your present height above it. Worked out bit by bit, so that no picture waits for it. */
export class Cover {
  readonly n: number;
  /** 0 out of their reach or not known, 1 hidden, 2 in view. */
  cells: Uint8Array;
  /** Rises when `cells` is a new, finished picture. */
  version = 0;
  private next: Uint8Array;
  private at = 0;
  private busy = '';
  private shown = '';
  private eyes: { from: Vec3[]; pos: Vec3 }[] = [];
  private height = 0;
  constructor(readonly corner: Spot, readonly size: number, /** How the crews see: metres, the lowest angle, and the height above the ground from which they see you everywhere. */ readonly sight: { see: number; angle: number; low: number; mast: number }) {
    this.n = Math.ceil(size / COVER.cell);
    this.cells = new Uint8Array(this.n * this.n); this.next = new Uint8Array(this.n * this.n);
  }
  /** Would one of them see you there? */
  judge(x: number, z: number, height: number, eyes = this.eyes) {
    const p = { x, y: groundHeight(x, z) + height, z }, { see, angle, low } = this.sight; let near = false;
    for (const e of eyes) {
      if (Math.hypot(x - e.pos.x, z - e.pos.z) > see) continue;
      near = true;
      for (const f of e.from) if ((height > low || (p.y - f.y) / Math.hypot(x - f.x, p.y - f.y, z - f.z) > Math.sin(angle)) && clearLine(f, p)) return 2;
    }
    return near ? 1 : 0;
  }
  /** Call for every picture of the game. */
  step(list: Watcher[], height: number, budget = COVER.budget) {
    const band = Math.max(1, Math.round(height / COVER.step)) * COVER.step, use = list.filter(w => w.reach <= COVER.rough);
    const key = use.length ? [band, ...use.map(w => [w.pos.x, w.pos.z, w.reach].map(v => Math.round(v / 100)).join())].join(' ') : '';
    if (!key) { if (this.shown) { this.cells = new Uint8Array(this.cells.length); this.version++; } this.shown = this.busy = ''; return; }
    // A picture once begun is finished, or it would never be while something keeps changing.
    if (!this.busy) {
      if (key === this.shown) return;
      this.busy = key; this.at = 0; this.height = band;
      this.eyes = use.map(w => ({ pos: w.pos, from: [[0, 0], ...(w.reach > 100 ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [])].map(([a, b]) => { const x = w.pos.x + a * w.reach * 0.6, z = w.pos.z + b * w.reach * 0.6; return { x, y: groundHeight(x, z) + this.sight.mast, z }; }) }));
    }
    for (const end = Math.min(this.next.length, this.at + budget); this.at < end; this.at++) this.next[this.at] = this.judge(this.corner.x + (this.at % this.n + 0.5) * COVER.cell, this.corner.z + (Math.floor(this.at / this.n) + 0.5) * COVER.cell, this.height);
    if (this.at < this.next.length) return;
    [this.cells, this.next] = [this.next, this.cells];
    this.shown = this.busy; this.busy = ''; this.version++;
  }
}
