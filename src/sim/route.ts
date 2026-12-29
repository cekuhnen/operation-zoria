import { type Vec3, clamp, lerp, v3 } from './math';
import { groundHeight, heightSample } from './terrain';

export interface Spot { x: number; z: number }
const CELL = 300, ROOM = 6000, NEAR = 5, STEP = 150;
const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

/** The way from one place to another that stays low: along real valleys, and straight where the land or sea is flat. */
export function valley(from: Spot, to: Spot): Spot[] {
  const x0 = Math.min(from.x, to.x) - ROOM, z0 = Math.min(from.z, to.z) - ROOM;
  const nx = Math.ceil((Math.abs(from.x - to.x) + ROOM * 2) / CELL) + 1, nz = Math.ceil((Math.abs(from.z - to.z) + ROOM * 2) / CELL) + 1, n = nx * nz;
  const h = new Float32Array(n), row = new Float32Array(n), cost = new Float32Array(n);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = Math.max(0, heightSample(x0 + i * CELL, z0 + j * CELL));
  // The lowest ground nearby, first along the rows and then along the columns.
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let low = Infinity; for (let k = Math.max(0, i - NEAR); k <= Math.min(nx - 1, i + NEAR); k++) low = Math.min(low, h[j * nx + k]); row[j * nx + i] = low; }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { let low = Infinity; for (let k = Math.max(0, j - NEAR); k <= Math.min(nz - 1, j + NEAR); k++) low = Math.min(low, row[k * nx + i]); cost[j * nx + i] = 1 + Math.min(6, (h[j * nx + i] - low) / 25); }

  const at = (p: Spot) => Math.round((p.z - z0) / CELL) * nx + Math.round((p.x - x0) / CELL), a = at(from), b = at(to);
  const far = (k: number) => Math.hypot(k % nx - b % nx, Math.floor(k / nx) - Math.floor(b / nx));
  const best = new Float32Array(n).fill(Infinity), back = new Int32Array(n).fill(-1), done = new Uint8Array(n), heap: [number, number][] = [];
  const push = (k: number, c: number) => {
    let i = heap.push([c, k]) - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) { let m = i; for (const k of [i * 2 + 1, i * 2 + 2]) if (k < heap.length && heap[k][0] < heap[m][0]) m = k; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
    }
    return top[1];
  };
  best[a] = 0; push(a, far(a));
  while (heap.length) {
    const k = pop();
    if (k === b) break;
    if (done[k]) continue;
    done[k] = 1;
    const i = k % nx, j = Math.floor(k / nx);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if ((!di && !dj) || i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= nz) continue;
      const m = k + dj * nx + di, c = best[k] + Math.hypot(di, dj) * (cost[k] + cost[m]) / 2;
      if (c < best[m]) { best[m] = c; back[m] = k; push(m, c + far(m)); }
    }
  }
  const out: Spot[] = [];
  for (let k = back[b]; k >= 0 && k !== a; k = back[k]) out.push({ x: x0 + (k % nx) * CELL, z: z0 + Math.floor(k / nx) * CELL });
  return [{ x: from.x, z: from.z }, ...out.reverse(), { x: to.x, z: to.z }];
}

/** Points at even distances along a line. */
function even(p: Spot[]): Spot[] {
  const out = [p[0]];
  let left = STEP;
  for (let i = 1; i < p.length; i++) {
    const l = flat(p[i - 1], p[i]);
    let d = left;
    for (; d < l; d += STEP) out.push({ x: lerp(p[i - 1].x, p[i].x, d / l), z: lerp(p[i - 1].z, p[i].z, d / l) });
    left = d - l;
  }
  out.push(p.at(-1)!);
  return out;
}
/** Round off the corners: each point becomes the average of the line this far to both sides. */
function rounded(p: Spot[], reach: number): Spot[] {
  let line = even(p);
  for (let pass = 0; pass < 2; pass++) line = line.map((_, i) => {
    const n = Math.min(Math.round(reach / STEP), i, line.length - 1 - i);
    let x = 0, z = 0;
    for (let k = i - n; k <= i + n; k++) { x += line[k].x; z += line[k].z; }
    return { x: x / (2 * n + 1), z: z / (2 * n + 1) };
  });
  return even(line);
}

export interface Shape { /** Metres above the ground. */ height: number; /** How far to each side corners are rounded. */ round: number; /** Steepest climb or dive, metres per metre. */ slope: number; /** Beside the middle of the route. */ side?: number; /** Only the last part of the route, in metres. */ last?: number }
/** A smooth low path over the ground, worked out once, so that following it costs nothing. */
export class Route {
  private p: Vec3[] = [];
  readonly length: number;
  private step: number;
  constructor(way: Spot[], o: Shape) {
    let line = rounded(way, o.round);
    if (o.last) line = line.slice(-Math.ceil(o.last / STEP) - 1);
    const n = line.length, side = o.side ?? 0;
    line = line.map((q, i) => {
      const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = flat(a, b) || 1, k = side * Math.min(1, (n - 1 - i) * STEP / 2500);
      return { x: q.x - (b.z - a.z) / l * k, z: q.z + (b.x - a.x) / l * k };
    });
    // The highest ground right under the path and a little beside it, never crossed steeper than the aircraft can.
    const y = line.map((q, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)]; return o.height + Math.max(...[[q.x, q.z], [q.x + 60, q.z], [q.x - 60, q.z], [q.x, q.z + 60], [q.x, q.z - 60], [(q.x + a.x) / 2, (q.z + a.z) / 2], [(q.x + b.x) / 2, (q.z + b.z) / 2]].map(([x, z]) => groundHeight(x, z))); });
    for (let i = 1; i < n; i++) y[i] = Math.max(y[i], y[i - 1] - o.slope * STEP);
    for (let i = n - 2; i >= 0; i--) y[i] = Math.max(y[i], y[i + 1] - o.slope * STEP);
    this.p = line.map((q, i) => v3(q.x, i > 0 && i < n - 1 ? Math.max(y[i], (y[i - 1] + y[i] * 2 + y[i + 1]) / 4) : y[i], q.z));
    this.length = this.p.slice(1).reduce((d, q, i) => d + flat(q, this.p[i]), 0);
    this.step = this.length / (n - 1);
  }
  /** Where the path is after so many metres, and which way it goes there. */
  at(along: number): { pos: Vec3; dir: Vec3 } {
    const mix = (d: number) => {
      const u = clamp(d / this.step, 0, this.p.length - 1), i = Math.min(Math.floor(u), this.p.length - 2), t = u - i, a = this.p[i], b = this.p[i + 1];
      return v3(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
    };
    const pos = mix(along), a = mix(along - 60), b = mix(along + 60), l = flat(a, b) || 1;
    return { pos, dir: v3((b.x - a.x) / l, (b.y - a.y) / l, (b.z - a.z) / l) };
  }
}
