import * as THREE from 'three';
import { hash2 } from '../sim/terrain';
import type { P } from './shape';

/** Always the same row of numbers from 0 to 1, so that a wood looks the same on every visit. */
export function dice(seed: number) { let n = 0; return () => hash2(++n * 7 + seed * 131, seed * 17 + n * 3); }
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

/** A picture painted once by `draw`. Without a screen, as in the tests, it stays empty. */
export function painted(size: number, draw: (g: CanvasRenderingContext2D, c: HTMLCanvasElement) => void): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d')!, c); return new THREE.CanvasTexture(c);
}

const CELL = 512;
/**
 * Four pictures side by side, painted once: a spruce bough, a tuft of pine needles, a spray of leaves and bare twigs.
 * Red is how light a place is, green says wood instead of green, blue where snow stays.
 */
const boughs = () => { const t = painted(CELL * 2, g => {
  const r = dice(5); g.lineCap = 'round';
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, l: number, wood = 0, snow = 0) => { g.strokeStyle = `rgb(${l * 255 | 0},${wood * 255 | 0},${snow * 255 | 0})`; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  const cell = (k: number, draw: () => void) => { g.save(); g.beginPath(); g.rect(k % 2 * CELL + 3, (k >> 1) * CELL + 3, CELL - 6, CELL - 6); g.clip(); g.translate(k % 2 * CELL, (k >> 1) * CELL); draw(); g.restore(); };
  // A twig set all round with needles
  const twig = (x: number, y: number, a: number, long: number, needle: number, light: number) => {
    const n = Math.max(3, long / 2.6), dx = Math.cos(a), dy = Math.sin(a);
    line(x, y, x + dx * long, y + dy * long, 2.2, 0.42, 0.8);
    for (let k = 0; k < n; k++) { const t = k / n, px = x + dx * long * t, py = y + dy * long * t; for (const s of [-1, 1]) { const q = a + s * (0.62 + r() * 0.35), l = needle * (1.05 - 0.45 * t) * (0.75 + r() * 0.5); line(px, py, px + Math.cos(q) * l, py + Math.sin(q) * l, 1.9, light * (0.55 + r() * 0.5) + t * 0.13, 0, r() < 0.55 ? 1 : 0); } }
  };
  cell(0, () => {
    // The bough runs from the trunk on the left to its tip on the right; its twigs lean forward and get shorter. Gaps between them let the sky through.
    for (const pass of [0, 1]) for (let k = 0; k < 11; k++) for (const s of [-1, 1]) {
      const t = (k + 0.3 + r() * 0.5) / 11, x = 14 + t * 420, reach = ((1 - t) ** 0.7 * 195 + 34) * (0.62 + r() * 0.55), a = s * (0.98 - t * 0.4 + (r() - 0.5) * 0.36), light = pass ? 0.74 : 0.4;
      twig(x, 256, a, reach, 17, light); if (reach > 80) for (const q of [0.38, 0.68]) for (const w of [-1, 1]) if (r() < 0.75) twig(x + Math.cos(a) * reach * q, 256 + Math.sin(a) * reach * q, a + w * (0.6 + r() * 0.3), reach * (0.36 - q * 0.16), 14, light + 0.06);
    }
    line(0, 256, 455, 256, 6, 0.4, 1); twig(420, 256, 0, 74, 17, 0.8);
  });
  cell(1, () => {
    // Bundles of long needles at the ends of small twigs
    for (let k = 0; k < 17; k++) { const a = k * 2.4 + r() * 0.5, d = k ? 60 + 140 * Math.sqrt(k / 17) * (0.75 + r() * 0.35) : 0, x = 256 + Math.cos(a) * d, y = 256 + Math.sin(a) * d * 0.9; line(256, 280, x, y, 4, 0.4, 1); const tilt = Math.atan2(y - 300, x - 256); for (let n = 0; n < 64; n++) { const q = tilt + (r() - 0.5) * 3.6, l = 26 + r() * 30, lit = 0.36 + r() * 0.36 - Math.sin(q) * 0.22; line(x, y, x + Math.cos(q) * l, y + Math.sin(q) * l, 2.6, lit, 0, Math.sin(q) < -0.1 && r() < 0.8 ? 1 : 0); } }
  });
  cell(2, () => {
    // Leaves in small sprays, with air between the sprays
    const sprays = Array.from({ length: 21 }, (_, k) => { const a = k * 2.4 + r(), d = Math.sqrt((k + 0.4) / 21) * 205; return [256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 0.42 + r() * 0.4] as const; });
    for (const [x, y] of sprays) line(256, 270, x, y, 2.5, 0.35, 1);
    for (const [sx, sy, light] of sprays) for (let k = 0; k < 15; k++) { const a = r() * 6.283, d = Math.sqrt(r()) * 40, x = sx + Math.cos(a) * d, y = sy + Math.sin(a) * d, l = 11 + r() * 8, q = r() * 6.283, lit = Math.min(1, light + r() * 0.2 - (y - sy) * 0.004 + k * 0.006); g.fillStyle = `rgb(${lit * 255 | 0},0,0)`; g.beginPath(); g.moveTo(x - Math.cos(q) * l, y - Math.sin(q) * l); g.quadraticCurveTo(x - Math.sin(q) * l * 0.85, y + Math.cos(q) * l * 0.85, x + Math.cos(q) * l, y + Math.sin(q) * l); g.quadraticCurveTo(x + Math.sin(q) * l * 0.85, y - Math.cos(q) * l * 0.85, x - Math.cos(q) * l, y - Math.sin(q) * l); g.fill(); }
  });
  cell(3, () => { const grow = (x: number, y: number, a: number, l: number, w: number) => { if (l < 14) return; const u = x + Math.cos(a) * l, v = y + Math.sin(a) * l; line(x, y, u, v, w, 0.55, 1); line(x, y - w * 0.4, u, v - w * 0.4, w * 0.45, 0.9, 1, 1); for (const s of [-1, 1]) grow(u, v, a + s * (0.22 + r() * 0.4), l * (0.62 + r() * 0.2), Math.max(1.7, w * 0.66)); if (r() < 0.6) grow((x + u) / 2, (y + v) / 2, a + (r() - 0.5) * 1.8, l * 0.6, Math.max(1.6, w * 0.5)); }; for (let k = 0; k < 4; k++) grow(10, 256, (k - 1.5) * 0.33, 125, 6); });
}); t.premultiplyAlpha = true; t.anisotropy = 4; return t; };
let picture: THREE.Texture | null = null;
export const atlas = () => picture ??= boughs();

/** How much there is to a tree: 0 for one seen from an aircraft, 1 for the back of a wood, 2 for close by. */
export type Care = 0 | 1 | 2;
/** Collects the parts of one tree. */
export class Growth {
  p: number[] = []; n: number[] = []; t: number[] = []; h: number[] = []; s: number[] = [];
  /** `kind` 0 is bark, 1 is needles or leaves, 2 a solid mass of them, seen from the air; `open` how much of the sky reaches this place. */
  point(p: THREE.Vector3, n: THREE.Vector3, u: number, v: number, hue: P, kind: number, open: number) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.t.push(u, v); this.h.push(...hue); this.s.push(kind, open); }
  quad(q: THREE.Vector3[], n: THREE.Vector3[], uv: [number, number][], cell: number, hue: P, kind: number, open: number[]) {
    for (const k of [0, 1, 2, 0, 2, 3]) this.point(q[k], n[k], (cell % 2 + 0.008 + uv[k][0] * 0.984) / 2, 1 - ((cell >> 1) + 0.008 + uv[k][1] * 0.984) / 2, hue, kind, open[k]);
  }
  /** A round stem or limb through points with a thickness. */
  stem(line: [THREE.Vector3, number][], hue: (t: number) => P, sides = 7, open = 0.6) {
    const rings = line.map(([c, r], i) => { const d = line[Math.min(line.length - 1, i + 1)][0].clone().sub(line[Math.max(0, i - 1)][0]).normalize(), a = (Math.abs(d.y) > 0.9 ? V(1, 0, 0) : UP.clone()).cross(d).normalize(), b = d.clone().cross(a); return Array.from({ length: sides + 1 }, (_, k) => { const w = k / sides * Math.PI * 2, n = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)); return { n, p: c.clone().addScaledVector(n, r) }; }); });
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) { const a = rings[i - 1][k], b = rings[i - 1][k + 1], c = rings[i][k + 1], d = rings[i][k]; this.quad([a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n], [[0, 0], [1, 0], [1, 1], [0, 1]], 0, hue(i / rings.length), 0, [open, open, open, open]); }
  }
  face(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, hue: P, open: number[]) { const n = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); [a, b, c].forEach((p, k) => this.point(p, n, 0, 0, hue, 2, open[k])); }
  geometry() {
    const g = new THREE.BufferGeometry(); for (const [k, v, n] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.t, 2], ['hue', this.h, 3], ['stuff', this.s, 2]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n));
    return g;
  }
}
const tone = (hex: number): P => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const SPRUCE_BARK = tone(0x5a4a3e), PINE_FOOT = tone(0x5b4c42), PINE_TOP = tone(0xa8683f), GREY_BARK = tone(0x6a6258), BIRCH = tone(0xcfcbc2);

/** A spruce, 10 m high: boughs in rings that sag near the ground and reach up near the top. */
function spruce(seed: number, slim: number, care: Care) {
  const fine = care === 2, b = new Growth(), r = dice(seed), rings = [18, 17, 33][care], parts = fine ? 3 : 1; if (!care) tiers(b, seed, 2.3 * slim * 0.44, 7, 5, 0.4); b.stem([[V(0, -0.3, 0), 0.19], [V(0, 0.4, 0), 0.15], [V(0.04, 5, 0), 0.085], [V(0, 10, 0), 0.012]], () => SPRUCE_BARK, 7, 0.4);
  for (let k = 0; k < rings; k++) {
    const t = (k + r() * 0.5) / rings, y = 0.55 + t * 9.15, reach = (2.3 * slim * (1 - t) ** 0.78 + 0.18) * (0.72 + r() * 0.42), n = Math.round(fine ? 7 - t * 2.5 : 5 - t), turn = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const a = turn + (i + (r() - 0.5) * 0.7) / n * 6.283, rise = (r() - 0.5) * 0.24, l = reach * (0.6 + r() * 0.62), out = V(Math.cos(a), 0, Math.sin(a)), side = V(-out.z, 0, out.x), sag = 0.62 - t * 1.1 + (r() - 0.5) * 0.22, wide = l * 0.42 + 0.12, fold = 0.35 + r() * 0.75;
      const mid = (q: number) => out.clone().multiplyScalar(q * l).setY(y + rise - l * (sag * q - 0.24 * q * q * q)), edge = (q: number, s: number) => mid(q).addScaledVector(side, s * wide).add(V(0, -wide * fold, 0)), shine = (q: number, s: number) => out.clone().multiplyScalar(0.35 + q * 0.45).addScaledVector(side, s * 0.4).add(V(0, 0.75, 0)).normalize();
      for (let j = 0; j < parts; j++) for (const s of [-1, 1]) { const q0 = j / parts, q1 = (j + 1) / parts, o0 = 0.22 + 0.78 * q0 ** 1.2, o1 = 0.22 + 0.78 * q1 ** 1.2, e = 0.5 + s * 0.5; b.quad([mid(q0), mid(q1), edge(q1, s), edge(q0, s)], [shine(q0, 0), shine(q1, 0), shine(q1, s), shine(q0, s)], [[q0, 0.5], [q1, 0.5], [q1, e], [q0, e]], 0, [0.92 + r() * 0.16, 1, 0.94], 1, [o0, o1, o1 * 0.9, o0 * 0.8]); }
    }
  }
  // The leading shoot
  for (const a of [0, 1.05, 2.1]) { const s = V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.2); b.quad([V(0, 9.2, 0).sub(s), V(0, 10.35, 0).sub(s), V(0, 10.35, 0).add(s), V(0, 9.2, 0).add(s)], [UP, UP, UP, UP], [[0.62, 0.36], [1, 0.36], [1, 0.64], [0.62, 0.64]], 0, [1, 1, 1], 1, [0.9, 1, 1, 0.9]); }
  return b.geometry();
}
/** The body of a spruce as rings of solid boughs that hang over each other, with points sticking out. `light` is how light its green is. */
export function tiers(b: Growth, seed: number, wide: number, count: number, sides: number, light: number) {
  const n = dice(seed + 400), reach = Array.from({ length: count * sides }, () => [0.8 + 0.36 * n(), (n() - 0.5) * 0.36]), hue: P = [light, light, light];
  for (let t = 0; t < count; t++) {
    const foot = 0.6 + t / count * 8.6, top = V(0, Math.min(10, foot + 17 / count), 0), l = wide * (1 - t / count) ** 0.85 + 0.12, turn = t * 2.4, round = (q: number, d: number, y: number) => { const a = (q + turn) / sides * Math.PI * 2; return V(Math.sin(a) * d, y, Math.cos(a) * d); }, tip = (s: number) => { const [far, up] = reach[t * sides + s % sides]; return round(s, l * far, foot - l * 0.12 + up); };
    for (let s = 0; s < sides; s++) { const dent = round(s + 0.5, l * 0.6, foot + l * 0.22); b.face(tip(s), dent, top, hue, [0.95, 0.5, 1]); b.face(dent, tip(s + 1), top, hue, [0.5, 0.95, 1]); }
  }
}
/** Cards crossing each other, that together look like a round tuft from every side. */
export function tuft(b: Growth, at: THREE.Vector3, size: number, cell: number, r: () => number, heart: THREE.Vector3, wide: number, cards = 3) {
  const turn = r() * 3.14, out = at.clone().sub(heart), open = Math.min(1, 0.3 + 0.75 * out.length() / wide) * (0.8 + 0.2 * Math.min(1, Math.max(0, 0.5 + out.y / wide)));
  for (let k = 0; k < cards; k++) {
    const flat = k === cards - 1, a = turn + k * 1.6, x = flat ? V(Math.cos(a), 0.15, Math.sin(a)) : V(Math.cos(a), (r() - 0.5) * 0.5, Math.sin(a)), y = flat ? V(-Math.sin(a), 0.25, Math.cos(a)) : V((r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5); x.normalize().multiplyScalar(size); y.normalize().multiplyScalar(size * 0.85);
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => at.clone().addScaledVector(x, u).addScaledVector(y, v)), n = q.map(p => p.clone().sub(heart).normalize().add(V(0, 0.45, 0)).normalize()), o = [open * 0.72, open * 0.72, open, open]; b.quad(q, n, [[0, 1], [1, 1], [1, 0], [0, 0]], cell, [0.93 + r() * 0.14, 1, 0.93 + r() * 0.1], 1, o);
  }
}
/** A Scots pine, 10 m high: a long bare stem, red towards the top, under a loose crown. */
function pine(seed: number, care: Care) {
  const fine = care === 2, b = new Growth(), r = dice(seed), lean = (r() - 0.5) * 0.7, stem = (y: number) => V(lean * (y / 10) ** 2 + 0.12 * Math.sin(y * 0.7 + seed), y, 0.1 * Math.sin(y * 0.5)), heart = stem(7.4), hue = (t: number): P => [0, 1, 2].map(k => PINE_FOOT[k] + (PINE_TOP[k] - PINE_FOOT[k]) * Math.min(1, Math.max(0, t * 1.9 - 0.5))) as P;
  b.stem([-0.3, 0.5, 2, 3.5, 5, 6.5, 8, 9.4].map((y, k) => [stem(y), [0.24, 0.185, 0.165, 0.15, 0.13, 0.1, 0.07, 0.025][k]]), hue, care ? 8 : 5, 0.75);
  if (care) for (let k = 0; k < 4; k++) { const y = 2.6 + k * 0.7, a = r() * 6.28; b.stem([[stem(y), 0.03], [stem(y).add(V(Math.cos(a) * 0.7, -0.1, Math.sin(a) * 0.7)), 0.008]], () => PINE_FOOT, 4, 0.6); }
  const limbs = fine ? 21 : 13;
  for (let k = 0; k < limbs; k++) { const t = k / (limbs - 1), y = 5.1 + t * 4.3, a = k * 2.4 + r() * 0.8, l = (0.55 + 1.75 * Math.sin(Math.min(1, 0.25 + (1 - t) * 1.05) * 1.7)) * (0.7 + r() * 0.5), from = stem(y), tip = from.clone().add(V(Math.cos(a) * l, l * (0.12 + t * 0.35), Math.sin(a) * l)), bend = from.clone().lerp(tip, 0.55).add(V(0, -0.12, 0)); b.stem([[from, 0.055 * (1.2 - t)], [bend, 0.034], [tip, 0.012]], () => PINE_TOP, care ? 5 : 3, 0.6); tuft(b, tip, (care ? 0.72 : 0.95) + r() * 0.3, 1, r, heart, 2.7); for (let j = 0; j < [1, 2, 4][care]; j++) tuft(b, bend.clone().lerp(tip, -0.2 + r() * 1.1).add(V((r() - 0.5) * 1.3, 0.1 + r() * 0.45, (r() - 0.5) * 1.3)), (care ? 0.6 : 0.85) + r() * 0.3, 1, r, heart, 2.7); }
  tuft(b, stem(9.6), 0.6, 1, r, heart, 2.7); return b.geometry();
}
/** A broad-leaved tree, 10 m high, or a birch; `bare` in winter. */
function leafy(seed: number, birch: boolean, bare: boolean, care: Care) {
  const fine = care === 2, b = new Growth(), r = dice(seed), bark = birch ? BIRCH : GREY_BARK, heart = V(0, birch ? 6 : 5.9, 0), wide = birch ? 2.2 : 3, fork = birch ? 9 : 3.4, stem = (y: number) => V(0.18 * Math.sin(y * 0.45 + seed), y, 0.14 * Math.cos(y * 0.6 + seed) - 0.14), tips: THREE.Vector3[] = [];
  b.stem([-0.3, 0.5, 2, 3.5, 5.2, 7, fork > 5 ? 9.4 : 8].map((y, k) => [stem(y), [0.27, 0.2, 0.17, 0.145, 0.1, 0.06, 0.015][k] * (birch ? 0.75 : 1)]), t => t > 0.75 ? tone(birch ? 0x7a6a60 : 0x6a6258) : bark, care ? 8 : 5, 0.7);
  const limbs = birch ? 17 : 14;
  for (let k = 0; k < limbs; k++) { const t = k / limbs, y = 2.3 + t * (birch ? 6 : 4.8), a = k * 2.4 + r(), l = wide * Math.sin(Math.min(1, 0.3 + (1 - t) * 0.85) * 1.75) * (0.7 + r() * 0.4), from = stem(y), tip = from.clone().add(V(Math.cos(a) * l, l * (0.35 + t * 0.8), Math.sin(a) * l)), bend = from.clone().lerp(tip, 0.5).add(V(0, 0.18, 0)); b.stem([[from, 0.07 * (1.2 - t) * (birch ? 0.6 : 1)], [bend, 0.035 * (birch ? 0.7 : 1)], [tip, 0.01]], () => tone(birch ? 0x74665c : 0x645c52), care ? 5 : 3, 0.65); tips.push(tip, bend.clone().lerp(tip, 0.4)); }
  tips.push(stem(fork > 5 ? 9.2 : 8.2));
  if (bare) for (const p of tips) for (let k = 0; k < (fine ? 4 : 2); k++) { const a = r() * 6.28, d = V(Math.cos(a), 0.5 + r() * 0.8, Math.sin(a)).normalize(), s = d.clone().cross(UP).normalize().multiplyScalar(0.6), l = 1.5 + r() * 0.6, q = [p.clone().sub(s), p.clone().addScaledVector(d, l).sub(s), p.clone().addScaledVector(d, l).add(s), p.clone().add(s)]; b.quad(q, [UP, UP, UP, UP], [[0, 0], [1, 0], [1, 1], [0, 1]], 3, [1, 1, 1], 1, [0.8, 1, 1, 0.8]); }
  else for (const p of tips) for (let k = 0; k < [1, 3, 6][care]; k++) tuft(b, p.clone().add(V((r() - 0.5) * 1.9, (r() - 0.5) * 1.5, (r() - 0.5) * 1.9)), (birch ? 0.62 : 0.8) * (care ? 1 : 1.45) + r() * 0.3, 2, r, heart, wide * 1.1);
  return b.geometry();
}
/** Undergrowth at the edge of a wood, 2 m high. */
function shrub(seed: number, bare: boolean) {
  const b = new Growth(), r = dice(seed), heart = V(0, 0.5, 0);
  for (let k = 0; k < (bare ? 13 : 12); k++) { const a = k * 2.4, d = Math.sqrt(r()) * 1.1, p = V(Math.cos(a) * d, 0.35 + r() * 1.1 * (1.2 - d * 0.6), Math.sin(a) * d); if (!bare) tuft(b, p, 0.5 + r() * 0.25, 2, r, heart, 1.3); else { const w = V(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4).normalize(), s = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.55), f = V(Math.cos(a) * d * 0.5, -0.05, Math.sin(a) * d * 0.5), l = 1.4 + r() * 0.8; b.quad([f.clone().sub(s), f.clone().addScaledVector(w, l).sub(s), f.clone().addScaledVector(w, l).add(s), f.clone().add(s)], [UP, UP, UP, UP], [[0, 0], [1, 0], [1, 1], [0, 1]], 3, [1, 1, 1], 1, [0.6, 1, 1, 0.6]); } }
  return b.geometry();
}

export type Tree = 'spruce' | 'pine' | 'leaf' | 'birch' | 'bare' | 'shrub' | 'twigs';
const grown = new Map<string, THREE.BufferGeometry>();
/** A tree is drawn once and then stands in many places. It is kept, because every window shows the same kinds. */
export function tree(kind: Tree, form: number, care: Care) {
  const key = `${kind} ${form} ${care}`; let g = grown.get(key);
  if (!g) grown.set(key, g = kind === 'spruce' ? spruce(11 + form, [1, 0.74, 0.88][form], care) : kind === 'pine' ? pine(31 + form, care) : kind === 'shrub' || kind === 'twigs' ? shrub(71 + form, kind === 'twigs') : leafy(51 + form, kind !== 'leaf', kind === 'bare', care));
  return g;
}
