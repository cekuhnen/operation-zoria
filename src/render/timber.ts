import type { Scar } from '../sim/scars';
import { groundHeight, hash2 } from '../sim/terrain';
import { swept } from './clearings';
import type { Planted } from './cover';
import { type P, Shape } from './shape';

const CHAR = [0x15120f, 0x1f1a16, 0x2a231d], BARK = [0x6a5640, 0x78654e, 0x574632], BREAK = 0xb9966a;
const SIDES = 5;

/**
 * What a bomb or a crash leaves of the trees around it: burnt stumps close by, and further out broken stumps with their trunks beside them. A blast
 * throws them outwards, an aircraft mostly the way it was going. `holes`: the craters and wrecks there, in which nothing is left. Null if no tree stood there.
 */
export function timber(s: Scar, trees: readonly Planted[], holes: readonly Scar[] = [s]): Shape | null {
  const b = new Shape();
  /** A rough round log between two points, with the colour of each end and of its sides. */
  const log = (from: P, to: P, r0: number, r1: number, side: (k: number) => number, end: number) => {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], l = Math.hypot(d[0], d[1], d[2]), flat = Math.hypot(d[0], d[2]);
    // Two directions across the log: one level, one as upright as it can be.
    const u: P = flat > 1e-3 * l ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0], v: P = [(d[1] * u[2] - d[2] * u[1]) / l, (d[2] * u[0] - d[0] * u[2]) / l, (d[0] * u[1] - d[1] * u[0]) / l];
    const ring = (c: P, r: number) => Array.from({ length: SIDES }, (_, k): P => { const a = k / SIDES * Math.PI * 2, p = Math.cos(a) * r, q = Math.sin(a) * r; return [c[0] + u[0] * p + v[0] * q, c[1] + u[1] * p + v[1] * q, c[2] + u[2] * p + v[2] * q]; });
    const A = ring(from, r0), B = ring(to, r1);
    for (let k = 0; k < SIDES; k++) { const n = (k + 1) % SIDES; b.quad(A[k], B[k], B[n], A[n], side(k)); }
    for (let k = 1; k < SIDES - 1; k++) { b.tri(A[0], A[k], A[k + 1], end); b.tri(B[0], B[k + 1], B[k], end); }
  };
  for (const [x, , z, needles, v, , young] of trees) {
    if (holes.some(h => Math.hypot(x - h.pos.x, z - h.pos.z) < swept(h) * 1.15)) continue;
    const rnd = (k: number) => hash2(Math.round(x * 8) + k * 131, Math.round(z * 8) + k * 17), far = Math.hypot(x - s.pos.x, z - s.pos.z), crash = s.what === 'wreck', close = far < s.size * (crash ? 0.8 : 2.1);
    const thick = (young ? 0.55 : 0.9) * (0.85 + v * 0.3), tall = (needles ? 22 : 17) * (young ? 0.6 + v * 0.35 : 0.75 + v * 0.55), at = (px: number, pz: number, up: number): P => [px - s.pos.x, groundHeight(px, pz) - s.pos.y + up, pz - s.pos.z];
    const pick = (list: number[], k: number) => list[Math.floor(rnd(k) * list.length)];
    // Burnt black close to the hole, splintered further out.
    const stump = close ? 2 + rnd(1) * 3.2 : 0.8 + rnd(1) * 1.4, lean = (rnd(2) - 0.3) * 0.25 * stump, ox = (x - s.pos.x) / (far || 1), oz = (z - s.pos.z) / (far || 1);
    log(at(x, z, -0.5), at(x + ox * lean, z + oz * lean, stump), thick * 1.25, thick * 0.85, k => close ? CHAR[k % 3] : k % 2 ? pick(BARK, k) : CHAR[1], close ? CHAR[2] : BREAK);
    if (close) continue;
    // The trunk lies pointing that way, more or less, broken off short of its top.
    const on = crash ? 1.2 : 0, way = Math.atan2(ox + Math.sin(s.way) * on, oz - Math.cos(s.way) * on) + (rnd(3) - 0.5) * 1.1, long = tall * (0.5 + rnd(4) * 0.25), dx = Math.sin(way), dz = Math.cos(way), start = 0.8 + rnd(5) * 1.5;
    const bx = x + dx * start, bz = z + dz * start, ex = bx + dx * long, ez = bz + dz * long;
    if (holes.some(h => { const t = Math.min(1, Math.max(0, ((h.pos.x - bx) * dx + (h.pos.z - bz) * dz) / long)); return Math.hypot(bx + dx * long * t - h.pos.x, bz + dz * long * t - h.pos.z) < swept(h); })) continue;
    // Some hang on their stump with the thick end, the rest lie flat.
    const a = at(bx, bz, rnd(6) < 0.35 ? stump * 0.9 : thick * 0.7), e = at(ex, ez, thick * 0.35), bark = BARK[Math.floor(rnd(7) * 3)];
    log(a, e, thick, thick * 0.45, k => rnd(10 + k) < 0.3 ? CHAR[k % 3] : bark, BREAK);
    // Stubs of branches on the upper half
    for (let k = 0; k < (young ? 2 : 4); k++) {
      const t = 0.45 + 0.13 * k + rnd(20 + k) * 0.06, turn = (k % 2 ? 1 : -1) * (0.6 + rnd(30 + k) * 0.5), q: P = [a[0] + (e[0] - a[0]) * t, a[1] + (e[1] - a[1]) * t, a[2] + (e[2] - a[2]) * t], l = (1.6 + rnd(40 + k) * 2) * (young ? 0.7 : 1);
      const tip: P = [q[0] + Math.sin(way + turn) * l, q[1] + l * (0.25 + rnd(50 + k) * 0.5), q[2] + Math.cos(way + turn) * l], w = thick * 0.28, side: P = [Math.cos(way + turn) * w, 0, -Math.sin(way + turn) * w];
      const p: P[] = [[q[0] - side[0], q[1], q[2] - side[2]], [q[0] + side[0], q[1], q[2] + side[2]]], hue = CHAR[k % 3];
      b.tri(p[0], p[1], tip, hue); b.tri(p[1], p[0], tip, hue); b.tri([q[0], q[1] - w, q[2]], [q[0], q[1] + w, q[2]], tip, hue); b.tri([q[0], q[1] + w, q[2]], [q[0], q[1] - w, q[2]], tip, hue);
    }
  }
  return b.triangles ? b : null;
}
