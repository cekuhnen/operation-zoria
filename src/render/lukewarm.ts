import * as THREE from 'three';
import type { Warm } from '../sim/command';
import { WARMTH, heated, sparks } from './closeUp';
import { type P, Shape, placed } from './shape';

const STONE = [0x8b877c, 0x7c786d, 0x99958a, 0x6f6c62], MOSS = 0x6c7549, HIDE = 0x7a5a3a, PALE = 0x9a7d58, HORN = 0x5a4a38, RUST = 0x5d4030, ASH = 0x2b2826, SOOT = 0x1d1b1a;

/** A boulder with flat breaks, sunk into the ground. */
function boulder(b: Shape, x: number, z: number, r: number, seed: number) {
  const n = 9, rings = 5, at = (i: number, k: number): P => { const a = i / n * Math.PI * 2, q = k / rings * Math.PI * 0.5, rough = 1 + 0.17 * Math.sin(i % n * 2.7 + seed + k * 1.9) + 0.1 * Math.sin(i % n * 5.1 + k * 3.3 + seed * 2); return [x + Math.sin(a) * Math.cos(q) * r * rough, -0.25 * r + Math.sin(q) * r * 0.95 * (k === rings ? 1 : rough), z + Math.cos(a) * Math.cos(q) * r * rough * 0.8]; };
  for (let k = 0; k < rings; k++) for (let i = 0; i < n; i++) { const hue = k >= 3 && (i + seed) % 3 === 0 ? MOSS : STONE[(i * 3 + k * 5 + seed) % 4]; b.tri(at(i, k), at(i + 1, k), at(i + 1, k + 1), hue); b.tri(at(i, k), at(i + 1, k + 1), at(i, k + 1), hue); }
}
/** A red deer, looking towards -z. `down`: the head, 0 raised to 1 grazing. */
function deer(b: Shape, x: number, z: number, turn: number, size: number, down: number, antlers: boolean) {
  b.through(p => placed(x, 0, z, 0, turn)([p[0] * size, p[1] * size, p[2] * size]), () => {
    b.lathe('z', [0, 1.08, 0], [[-0.78, 0, HIDE], [-0.72, 0.17], [-0.5, 0.27], [-0.1, 0.28], [0.35, 0.27], [0.68, 0.24], [0.84, 0.13, PALE], [0.9, 0]], HIDE, 10);
    const head: P = [0, 1.75 - down * 1.35, -1.12 - down * 0.15];
    b.rod([0, 1.18, -0.6], head, 0.17, HIDE, 8, 0.09);
    b.rod(head, [0, head[1] - 0.14, head[2] - 0.36], 0.1, HIDE, 8, 0.05);
    for (const s of [-1, 1]) {
      b.rod([s * 0.06, head[1] + 0.06, head[2]], [s * 0.22, head[1] + 0.16, head[2] + 0.04], 0.04, PALE, 5, 0.01);
      for (const [q, k] of [[-0.55, 0.05], [0.6, -0.05]]) { b.rod([s * 0.14, 0.98, q], [s * 0.13, 0.5, q + k], 0.085, HIDE, 6, 0.045); b.rod([s * 0.13, 0.5, q + k], [s * 0.13, 0, q], 0.042, HORN, 6, 0.035); }
      if (antlers) { const t = (a: number, c: number, d: number): P => [s * a, head[1] + c, head[2] + d]; b.rod(t(0.05, 0.08, 0), t(0.3, 0.5, 0.18), 0.025, HORN, 5); b.rod(t(0.3, 0.5, 0.18), t(0.36, 0.9, 0.05), 0.02, HORN, 5, 0.01); b.rod(t(0.14, 0.24, 0.07), t(0.2, 0.4, -0.2), 0.016, HORN, 4, 0.008); b.rod(t(0.3, 0.5, 0.18), t(0.44, 0.72, 0.3), 0.016, HORN, 4, 0.008); }
    }
  });
}
/** What a fire left of an army lorry: rims without tyres, a frame, and a cab without glass or doors. */
function burnt(b: Shape, warm: Shape) {
  b.through(placed(0, 0, 0, 0.03, 0), () => {
    for (const s of [-1, 1]) for (const q of [-2.6, 1, 2.4]) if (s > 0 || q < 2) warm.drum('x', [s, 0.24, q], -0.13, 0.13, 0.27, RUST, 14);
    for (const s of [-1, 1]) b.box(s * 0.42, 0, 0.07, 0.35, 0.58, 3.6, ASH);
    for (const q of [-3.2, -1.2, 0.6, 2.2, 3.5]) b.box(0, q, 0.5, 0.4, 0.5, 0.07, RUST);
    // The cab: posts, a sagging roof, the back wall and the dashboard
    for (const s of [-1, 1]) { b.rod([s * 1.1, 0.6, -3.5], [s * 1.0, 2.15, -3.1], 0.06, RUST, 5); b.rod([s * 1.1, 0.6, -2], [s * 1.05, 2.25, -2], 0.06, RUST, 5); b.box(s * 1.13, -3.2, 0.03, 0.5, 1.25, 0.4, RUST); }
    b.quad([-1.05, 2.15, -3.15], [-1.05, 2.28, -1.95], [0, 1.95, -2], [0, 1.9, -3.1], SOOT); b.quad([0, 1.9, -3.1], [0, 1.95, -2], [1.05, 2.28, -1.95], [1.05, 2.15, -3.15], RUST);
    b.box(0, -1.97, 1.08, 0.6, 2.1, 0.03, SOOT); b.box(0, -3.55, 1.05, 0.6, 1.3, 0.05, RUST); warm.box(0, -3, 0.45, 0.45, 1.05, 0.5, ASH);
    // Hoops of the cover, one of them down, and what is left of the floor
    for (const [q, lean] of [[-0.9, 0], [0.9, 0.25], [2.9, 0.9]]) { const top = (x: number): P => [x, 1 + 1.55 * Math.cos(lean), q + 1.55 * Math.sin(lean)]; for (const s of [-1, 1]) b.rod([s * 1.15, 0.95, q], top(s * 1.05), 0.035, RUST, 5); b.rod(top(-1.05), top(1.05), 0.035, RUST, 5); }
    warm.box(0.2, 0.9, 0.9, 0.6, 0.72, 1.6, SOOT);
  });
  for (let k = 0; k < 22; k++) { const a = (t: number): P => { const q = t / 22 * Math.PI * 2, r = 1 + 0.1 * Math.sin(t * 2.3); return [Math.sin(q) * 2.6 * r, 0.06, Math.cos(q) * 5 * r]; }; b.tri([0, 0.08, 0], a((k + 1) % 22), a(k), k % 3 ? SOOT : ASH); }
}

/** Things along the woods that are warm without being a camp. The origin is on the ground. */
export class Lukewarm {
  readonly group = new THREE.Group();
  constructor(what: Warm) {
    const b = new Shape(), warm = new Shape();
    if (what === 'rock') { boulder(b, 0, 0, 2.6, 1); boulder(b, 3.1, 0.9, 1.5, 4); boulder(b, -2.6, 1.8, 1.2, 7); this.group.add(heated(b, WARMTH.warm), sparks([[0, 2.9, 0]], 0x8a8a8a)); }
    else if (what === 'deer') { deer(b, 0, 0, 0.5, 1, 0, true); deer(b, 2.8, 1.6, -0.9, 0.88, 1, false); deer(b, -2.4, 2.2, 1.9, 0.86, 0.9, false); deer(b, 1.2, 4, 2.8, 0.84, 0, false); this.group.add(heated(b, 0xa8a8a8), sparks([[0, 1.6, 0], [2.8, 1.5, 1.6], [-2.4, 1.5, 2.2]], 0xb8b8b8)); }
    else { burnt(b, warm); this.group.add(heated(b, WARMTH.mild), heated(warm, 0x8c8c8c), sparks([[0, 2.5, -2.8]], 0xa8a8a8)); }
  }
}
