import { type P, type Row, Shape } from './shape';
import { SENSOR as S } from './forms';

const BODY = 0x4c5a68, SEAM = 0x2b333b, DARK = 0x15181c, STEEL = 0xa9b0b4, GRILLE = 0x7d868c, PYLON = 0xa4adb3, EDGE = 0x6b757e, WHITE = 0xd9dcda, RED = 0xb0362c, YELLOW = 0xd8b34a;
/** The pale window of the heat camera, and the blue one of the day camera and the laser. */
const HEAT = 0xc9c6a4, DAY = 0x24459c;

/** Where the middle of the pod hangs on the jet: on its own pylon under the right air intake. */
export const POD_SEAT = { x: 0.95, y: -1.36, z: -1.46 };
/** How high above the middle of the pod its pylon ends, a little inside the skin of the air intake. */
const ROOT = 0.45;

const unit = ([x, y, z]: P): P => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** The two windows, as in use: which way each one looks, its radius, its colour, and how much of its width is left where the sides are cut straight. */
const WINDOWS: { way: P; r: number; hue: number; cut: number }[] = [{ way: unit([0.28, 0.24, -1]), r: 0.08, hue: HEAT, cut: 1 }, { way: unit([-0.05, -0.6, -1]), r: 0.072, hue: DAY, cut: 0.84 }];

/**
 * The AN/AAQ-28 Litening, after photos of it on a Gripen, an F-16, an A-10 and an F/A-18: 2.20 m long and 406 mm thick. From front
 * to back: a ball as thick as the pod that nods between two cheeks, the part that rolls with it and is cut away below, the body with
 * its latches, and the cooler, with a scoop on the right side and grilles in the flat back. Its middle is at 0, its nose at -z.
 */
export function podMesh() {
  const p = new Shape(), { r, ball } = S;
  const skin = (rows: readonly (readonly [number, number])[], o = {}) => p.skin(rows.map(([z, q]): Row => [z, q, q, -q, 2]), BODY, { sides: 32, steps: 3, ...o });

  // The ball, flat where the windows sit
  const at = (a: number, b: number): P => {
    const way: P = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), -Math.cos(a)];
    let d = ball.r;
    for (const w of WINDOWS) { const c = way[0] * w.way[0] + way[1] * w.way[1] + way[2] * w.way[2]; if (c > 0) d = Math.min(d, (Math.sqrt(ball.r ** 2 - w.r ** 2) - 0.003) / c); }
    return [way[0] * d, way[1] * d, ball.z + way[2] * d];
  };
  const A = 18, B = 32, ends = Math.PI * 0.72;
  for (let i = 0; i < A; i++) for (let k = 0; k < B; k++) { const [a, b, c, d] = [i, i + 1, k, k + 1].map((n, q) => q < 2 ? n / A * ends : n / B * Math.PI * 2); p.quad(at(a, c), at(a, d), at(b, d), at(b, c), BODY); }
  for (const w of WINDOWS) {
    const side = unit(cross([0, 1, 0], w.way)), up = cross(w.way, side), deep = Math.sqrt(ball.r ** 2 - w.r ** 2), n = 28;
    const on = (k: number, f: number, lift: number): P => { const q = k / n * Math.PI * 2, e = Math.min(1, w.cut / Math.max(1e-6, Math.abs(Math.cos(q)))) * w.r * f, c = Math.cos(q) * e, s = Math.sin(q) * e, d = deep + lift; return [0, 1, 2].map(i => w.way[i] * d + side[i] * c + up[i] * s + (i === 2 ? ball.z : 0)) as P; };
    for (let k = 0; k < n; k++) { p.tri(on(0, 0, 0), on(k, 0.9, 0), on(k + 1, 0.9, 0), w.hue); p.quad(on(k, 0.9, 0), on(k, 1, 0), on(k + 1, 1, 0), on(k + 1, 0.9, 0), SEAM); }
  }

  // The part that rolls. Its belly rises towards the ball, which stands out below it.
  const roll = p.skin([[-0.86, r, r, -0.14, 2], [-0.72, r, r, -0.14, 2], [-0.52, r, r, -0.197, 2], [S.joint, r, r, -r, 2]], BODY, { sides: 32, steps: 4, front: false, back: false });
  p.patch(roll, -0.861, -0.854, -0.02, 0.52, SEAM, { nv: 20, lift: 0.001 });
  // The cheeks that hold the ball: plates with a round end, which follow the ball forward of its axle
  for (const s of [-1, 1]) for (const [half, out, hue] of [[0.119, 0.002, SEAM], [0.113, 0.004, BODY]] as const) {
    const cheek = (u: number, v: number): P => { const y = v * half, z0 = -0.5 + half - 0.113, z = z0 + (ball.z - Math.sqrt(half * half - y * y) - z0) * u, over = Math.max(0, ball.z - z); return [s * Math.sqrt((r + out) ** 2 - y * y - over * over), y, z]; };
    p.patch(cheek, 0, 1, -1, 1, hue, { nu: 9, nv: 12 });
  }
  const label = (s: number, z: number, y: number, w: number, h: number, hue: number, lift = 0.0065) => { const q = (a: number, b: number): P => [s * Math.sqrt((r + lift) ** 2 - b * b), b, a]; p.patch(q, z - w, z + w, y - h, y + h, hue, { nv: 2 }); };
  for (const s of [-1, 1]) { label(s, -0.74, 0.01, 0.032, 0.036, WHITE); label(s, -0.74, 0.03, 0.028, 0.012, RED, 0.008); label(s, -0.6, 0.02, 0.028, 0.02, WHITE); }

  // The body, with the ring where the front rolls, seams, and four latches in a row above and below on each side
  const body = skin(S.body, { front: false });
  for (const [z, w] of [[S.joint, 0.012], [-0.27, 0.005], [S.scoop.z0 - 0.04, 0.005]]) p.patch(body, z, z + w, 0, 1, SEAM, { nv: 32, lift: 0.0015 });
  for (const v of [0.11, 0.39, 0.61, 0.89]) for (let k = 0; k < 4; k++) { const z = -0.17 + k * 0.24; p.patch(body, z, z + 0.022, v - 0.045, v + 0.045, SEAM, { nv: 4, lift: 0.0015 }); p.patch(body, z - 0.012, z + 0.034, v - 0.02, v + 0.022, STEEL, { nv: 2, lift: 0.005 }); }
  for (const s of [-1, 1]) { label(s, -0.33, -0.095, 0.045, 0.008, YELLOW, 0.003); label(s, -0.33, -0.12, 0.008, 0.02, YELLOW, 0.003); }

  // The cooler: a scoop on the right side with an open mouth, and grilles behind it and behind the body
  const { z0, half, out } = S.scoop, x = out / 2 + 0.02, w = out - x, end = S.body.at(-1)![0];
  const scoop = p.skin([[z0, w, half, -half, 5, x], [end, w - 0.015, half - 0.01, 0.01 - half, 5, x - 0.01]], BODY, { sides: 28, steps: 2, front: false });
  p.skin([[z0, w - 0.01, half - 0.01, 0.01 - half, 5, x], [z0 + 0.09, w - 0.014, half - 0.014, 0.014 - half, 5, x]], DARK, { sides: 28, steps: 1, front: false, inside: true });
  p.patch((k, v) => { const a = scoop(z0, v), b: P = [x + (a[0] - x) * (1 - 0.01 / w), a[1] * (1 - 0.01 / half), z0]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z0]; }, 0, 1, 0, 1, EDGE, { nv: 28 });
  const grille = (gx: number, gw: number, gh: number) => {
    const plate = (a: number, b: number, c: number, d: number, lift: number, hue: number) => p.quad([a, c, end + lift], [b, c, end + lift], [b, d, end + lift], [a, d, end + lift], hue);
    plate(gx - gw, gx + gw, -gh, gh, 0.002, DARK);
    for (let k = 1; k < 8; k++) { const y = -gh + k * gh / 4; plate(gx - gw, gx + gw, y - 0.004, y + 0.004, 0.004, GRILLE); }
    for (let k = 1; k < 4; k++) { const q = gx - gw + k * gw / 2; plate(q - 0.002, q + 0.002, -gh, gh, 0.005, GRILLE); }
  };
  grille(-0.035, 0.07, 0.085); grille(out - 0.095, 0.05, half - 0.035);

  // The pylon: it reaches further forward below than above, and two lugs hold the pod
  const low = r + 0.035, rim: [z: number, w: number][] = [[0, 0.004], [0.14, 0.032], [0.34, 0.052], [0.82, 0.052], [1, 0.02]];
  const edge = (i: number, s: number, top: boolean): P => { const [f, q] = rim[i], front = top ? -0.6 : -0.74; return [s * q, top ? ROOT : low, front + (0.8 - front) * f]; };
  for (let i = 1; i < rim.length; i++) { for (const s of [-1, 1]) p.quad(edge(i - 1, s, false), edge(i, s, false), edge(i, s, true), edge(i - 1, s, true), PYLON); p.quad(edge(i - 1, -1, false), edge(i - 1, 1, false), edge(i, 1, false), edge(i, -1, false), PYLON); }
  const last = rim.length - 1; p.quad(edge(last, -1, false), edge(last, 1, false), edge(last, 1, true), edge(last, -1, true), PYLON);
  for (const s of [-1, 1]) for (const z of [-0.3, 0.42]) p.box(s * 0.053, z, 0.001, low + 0.01, ROOT, 0.003, EDGE, undefined, 0);
  for (const z of S.lugs) { p.box(0, z, 0.03, r - 0.02, low + 0.01, 0.045, DARK, undefined, 0); for (const s of [-1, 1]) p.rod([s * 0.03, low + 0.02, z], [s * 0.075, r - 0.018, z], 0.009, STEEL, 8); }

  const m = p.mesh();
  m.position.set(POD_SEAT.x, POD_SEAT.y, POD_SEAT.z);
  m.visible = false;
  return m;
}
