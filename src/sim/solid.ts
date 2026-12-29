import { type Vec3, v3 } from './math';

/** One simple piece of something large. `at` and `half` run to the right, up and ahead. A `round` one is an upright cylinder, `half[0]` is its radius. */
export interface Block { at: [number, number, number]; half: [number, number, number]; round?: boolean;
  /** Its exact faces, if it is no plain block: nine numbers for each triangle. `at` and `half` are the box around them. */ faces?: number[] }
/** The true outline of something too long, tall or thin for a ball around its middle. */
export interface Solid { blocks: Block[]; heading: number; /** Its parts lie this much closer to the middle than they really do, lengthwise. */ squeeze?: number }
/** Where a path meets something: the share of the way there, and the way the wall faces. */
export interface Meeting { k: number; normal: Vec3 }

/** From the world to what `heading` sees: right, up, ahead. */
export function turned(p: Vec3, heading: number): Vec3 { const s = Math.sin(heading), c = Math.cos(heading); return v3(p.x * c + p.z * s, p.y, p.x * s - p.z * c); }
/** And back. */
export function unturned(p: Vec3, heading: number): Vec3 { const s = Math.sin(heading), c = Math.cos(heading); return v3(p.x * c + p.z * s, p.y, p.x * s - p.z * c); }

function box(a: number[], d: number[], { at, half }: Block): { k: number; n: number[] } | null {
  let near = -Infinity, far = Infinity, axis = 0;
  for (let i = 0; i < 3; i++) {
    const o = a[i] - at[i];
    if (Math.abs(d[i]) < 1e-9) { if (Math.abs(o) > half[i]) return null; continue; }
    const p = (-half[i] - o) / d[i], q = (half[i] - o) / d[i], lo = Math.min(p, q);
    if (lo > near) { near = lo; axis = i; }
    far = Math.min(far, Math.max(p, q));
  }
  if (near > far || far < 0 || near > 1) return null;
  const n = [0, 0, 0]; n[axis] = -Math.sign(d[axis]);
  return { k: Math.max(0, near), n };
}
function cylinder(a: number[], d: number[], { at, half }: Block): { k: number; n: number[] } | null {
  const x = a[0] - at[0], z = a[2] - at[2], y = a[1] - at[1], q = d[0] ** 2 + d[2] ** 2, b = x * d[0] + z * d[2], c = x * x + z * z - half[0] ** 2;
  let near = -Infinity, far = Infinity, side = true;
  if (q < 1e-9) { if (c > 0) return null; } else { const r = b * b - q * c; if (r < 0) return null; near = (-b - Math.sqrt(r)) / q; far = (-b + Math.sqrt(r)) / q; }
  if (Math.abs(d[1]) < 1e-9) { if (Math.abs(y) > half[1]) return null; } else {
    const p = (-half[1] - y) / d[1], e = (half[1] - y) / d[1], lo = Math.min(p, e);
    if (lo > near) { near = lo; side = false; }
    far = Math.min(far, Math.max(p, e));
  }
  if (near > far || far < 0 || near > 1) return null;
  const k = Math.max(0, near);
  return { k, n: side ? [(x + d[0] * k) / half[0], 0, (z + d[2] * k) / half[0]] : [0, -Math.sign(d[1]), 0] };
}
function shell(a: number[], d: number[], b: Block): { k: number; n: number[] } | null {
  if (!box(a, d, b)) return null;
  const f = b.faces!;
  let best = Infinity, n: number[] = [];
  for (let i = 0; i < f.length; i += 9) {
    const ux = f[i + 3] - f[i], uy = f[i + 4] - f[i + 1], uz = f[i + 5] - f[i + 2], vx = f[i + 6] - f[i], vy = f[i + 7] - f[i + 1], vz = f[i + 8] - f[i + 2];
    const px = d[1] * vz - d[2] * vy, py = d[2] * vx - d[0] * vz, pz = d[0] * vy - d[1] * vx, det = ux * px + uy * py + uz * pz;
    if (Math.abs(det) < 1e-9) continue;
    const tx = a[0] - f[i], ty = a[1] - f[i + 1], tz = a[2] - f[i + 2], u = (tx * px + ty * py + tz * pz) / det;
    if (u < 0 || u > 1) continue;
    const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det, k = (vx * qx + vy * qy + vz * qz) / det;
    if (v < 0 || u + v > 1 || k < 0 || k > 1 || k >= best) continue;
    best = k;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz) * (nx * d[0] + ny * d[1] + nz * d[2] > 0 ? -1 : 1);
    n = [nx / l, ny / l, nz / l];
  }
  return best < Infinity ? { k: best, n } : null;
}
/** Triangles in the world as one block, seen from `pos` by what `heading` sees. */
export function faced(world: number[], pos: Vec3, heading: number): Block {
  const faces: number[] = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < world.length; i += 3) {
    const p = turned(v3(world[i] - pos.x, world[i + 1] - pos.y, world[i + 2] - pos.z), heading);
    [p.x, p.y, p.z].forEach((q, k) => { faces.push(q); lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); });
  }
  const of = (f: (k: number) => number) => [f(0), f(1), f(2)] as [number, number, number];
  return { at: of(k => (lo[k] + hi[k]) / 2), half: of(k => (hi[k] - lo[k]) / 2 + 0.01), faces };
}
/** The first wall on the way from one point to another, both seen from the middle of the thing. */
export function meet(from: Vec3, to: Vec3, s: Solid): Meeting | null {
  const p = turned(from, s.heading), q = turned(to, s.heading), a = [p.x, p.y, p.z], d = [q.x - p.x, q.y - p.y, q.z - p.z];
  let best: { k: number; n: number[] } | null = null;
  for (const b of s.blocks) { const m = (b.faces ? shell : b.round ? cylinder : box)(a, d, b); if (m && (!best || m.k < best.k)) best = m; }
  return best && { k: best.k, normal: unturned(v3(...best.n as [number, number, number]), s.heading) };
}
/** Level distance from a point to the outline, seen from the middle of the thing. Nothing inside. */
export function beside(p: Vec3, s: Solid): number {
  const q = turned(p, s.heading);
  return Math.min(...s.blocks.map(({ at, half, round }) => {
    const x = Math.abs(q.x - at[0]), z = Math.abs(q.z - at[2]);
    return Math.max(0, round ? Math.hypot(x, z) - half[0] : Math.hypot(Math.max(0, x - half[0]), Math.max(0, z - half[2])));
  }));
}

/** A block from one height to another, `ahead` of the middle. */
export const block = (right: number, ahead: number, w: number, l: number, y0: number, y1: number): Block => ({ at: [right, (y0 + y1) / 2, ahead], half: [w, (y1 - y0) / 2, l] });
export const drum = (right: number, ahead: number, r: number, y0: number, y1: number): Block => ({ at: [right, (y0 + y1) / 2, ahead], half: [r, (y1 - y0) / 2, r], round: true });
const lifted = (blocks: Block[], by: number): Block[] => blocks.map(b => ({ ...b, at: [b.at[0], b.at[1] + by, b.at[2]] }));

/** Ships as they are drawn, in metres above the water. The bow is narrower than the rest. */
const HULLS = {
  landing: [block(0, 0, 7.4, 40, -2, 7.2), block(0, 44, 5, 5, -2, 8.6), block(0, -44, 6.8, 4, -2, 7), block(0, -29, 6.4, 10, 7, 13), block(0, -26, 5, 6, 13, 17), block(0, -35, 1.9, 2.7, 13, 19)],
  warship: [block(0, -12, 7.2, 50, -2, 8), block(0, 48, 4, 13, -2, 9.4), block(0, 10, 6.4, 9.4, 8, 14), block(0, 12, 4.7, 5.7, 14, 17.5), block(0, 9, 1.4, 1.4, 17.5, 30), block(0, -9.6, 3.1, 4, 8, 16.7), block(0, -28, 5.6, 10, 8, 13.6)],
  freighter: [block(0, -10, 10.2, 59, -2, 10), block(0, 59, 5.5, 10, -2, 12), block(0, 6, 7.3, 44, 10, 11.7), block(0, -55, 9.4, 7, 10, 22), block(0, -53, 9, 4, 22, 25.5), block(0, -60, 2, 2.6, 22, 30)],
  ferry: [block(0, -10, 9.8, 49, -2, 10), block(0, 49, 5, 10, -2, 12), block(0, -5, 9, 40, 10, 18)],
};
export type Hull = keyof typeof HULLS;
/** The outline of a ship whose middle lies `up` metres above the water. A ship's parts are kept close to its middle, so hits are moved there. */
export function hull(what: Hull, heading: number, up: number): Solid { return { blocks: lifted(HULLS[what], -up), heading, squeeze: 0.25 }; }
/** An airfield's control tower: a low house, a shaft, and the glass cab on top. */
export const TOWER_AIM = 13.5;
export const watchtower = (heading: number, up = TOWER_AIM): Solid => ({ heading, blocks: lifted([block(0, 0, 7, 5, -1, 6), block(0, 0, 3, 3, 6, 13), drum(0, 0, 4, 13, 16)], -up) });
