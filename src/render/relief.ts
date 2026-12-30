import * as THREE from 'three';
import { own } from './release';
import { hash2 } from '../sim/terrain';
import { CHAINS, LAKES, LAND, project, unproject } from '../screens/europe';
import { solid } from './light';
import { Shape } from './shape';

/** Points across the picture, and how many of them lie between two points of the model. */
const N = 768, STEP = 3, M = N / STEP;
/** Metres: the size of the relief, how far the coast stands out from the sea, the Alps from the coast, and the width of the frame. */
export const RELIEF = { size: 4.4, coast: 0.03, high: 0.2, rim: 0.135 };
const soft = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Even noise from 0 to 1. */
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = soft(x - i), v = soft(y - j), a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function blur(a: Float32Array, r: number, times = 2) {
  const b = new Float32Array(a.length), at = (i: number) => Math.min(N - 1, Math.max(0, i));
  for (let n = 0; n < times; n++) for (const [from, to, one, line] of [[a, b, 1, N], [b, a, N, 1]] as const) for (let j = 0; j < N; j++) {
    let sum = 0; for (let k = -r; k <= r; k++) sum += from[j * line + at(k) * one];
    for (let i = 0; i < N; i++) { to[j * line + i * one] = sum / (2 * r + 1); sum += from[j * line + at(i + r + 1) * one] - from[j * line + at(i - r) * one]; }
  }
  return a;
}
/** Which points are land. The simple outline is roughened a little, so that no coast is a straight line. */
function shores() {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const c = canvas.getContext('2d', { willReadFrequently: true })!;
  const fill = (rings: [number, number][][], hue: string) => {
    c.fillStyle = hue; c.beginPath();
    for (const ring of rings) {
      const p = ring.map(project), rough = Math.min(1, ring.length / 12);
      p.forEach((a, i) => {
        const b = p[(i + 1) % p.length], far = Math.hypot(b[0] - a[0], b[1] - a[1]), n = far > 0.5 ? 1 : Math.max(1, Math.round(far * N / 3));
        for (let k = 0; k < n; k++) {
          const t = k / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t, push = Math.sin(Math.PI * t) ** 0.5 * rough * ((noise(x * 95, y * 95) - 0.5) * 0.011 + (noise(x * 260 + 9, y * 260) - 0.5) * 0.006), nx = (b[1] - a[1]) / (far || 1), ny = (a[0] - b[0]) / (far || 1);
          if (i || k) c.lineTo((x + nx * push) * N, (y + ny * push) * N); else c.moveTo(x * N, y * N);
        }
      });
      c.closePath();
    }
    c.fill();
  };
  // One ring at a time, for where two overlap they must not cancel each other.
  for (const ring of LAND) fill([ring], '#fff'); fill(LAKES, '#000');
  const d = c.getImageData(0, 0, N, N).data, out = new Float32Array(N * N); for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}
/** Heights from 0 to about 1. */
function mountains() {
  const h = new Float32Array(N * N), degree = 111.2 / 4350;
  for (const { high, wide, line } of CHAINS) {
    const p = line.map(project), w = wide * degree * 1.25;
    for (let s = 1; s < p.length; s++) {
      const [ax, ay] = p[s - 1], [bx, by] = p[s], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, lo = (q: number) => Math.max(0, Math.floor((q - w) * N)), hi = (q: number) => Math.min(N - 1, Math.ceil((q + w) * N));
      for (let j = lo(Math.min(ay, by)); j <= hi(Math.max(ay, by)); j++) for (let i = lo(Math.min(ax, bx)); i <= hi(Math.max(ax, bx)); i++) {
        const x = i / N, y = j / N, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / l)), q = Math.hypot(x - ax - dx * t, y - ay - dy * t) / w;
        if (q < 1) h[j * N + i] = Math.max(h[j * N + i], high * (1 - q) ** 1.35);
      }
    }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i / N, y = j / N, big = h[k];
    // Crests and valleys: folded noise, stronger where the chain is high
    let ridge = 0; if (big > 0.01) for (let o = 0, f = 42, a = 0.55; o < 3; o++, f *= 2.1, a *= 0.5) ridge += a * (1 - Math.abs(2 * noise(x * f + o * 7, y * f) - 1));
    h[k] = big * (0.32 + 0.95 * ridge) + 0.035 * noise(x * 26, y * 26) + 0.02 * noise(x * 70, y * 70);
  }
  return blur(h, 1, 1);
}
const mix = (a: number[], b: number[], t: number) => { const k = Math.min(1, Math.max(0, t)); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const rgb = (hex: number) => [hex >> 16, hex >> 8 & 255, hex & 255];
/** Paint from south to north. */
const GROUND: [number, number[]][] = [[31, rgb(0xcfb98a)], [36, rgb(0xb9a872)], [41, rgb(0x9da067)], [46, rgb(0x86995c)], [54, rgb(0x708f58)], [61, rgb(0x5d7f55)], [66, rgb(0x6f8567)], [70, rgb(0x9aa08c)]];
const ROCK = rgb(0x93806a), SNOW = rgb(0xf0f0ea), SAND = rgb(0xd9cfa8), DEEP = [rgb(0x2f6074), rgb(0x37697c), rgb(0x427788), rgb(0x518797)];

/** Europe as a relief model on a wall, `RELIEF.size` metres wide, its middle at 0. It is a picture for choosing a region, not survey data, and shows no borders. */
export function europe() {
  const land = shores(), high = mountains(), edge = blur(Float32Array.from(land), 1, 1), shelf = blur(Float32Array.from(land), 11);
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const c = canvas.getContext('2d')!, d = c.createImageData(N, N), up = (i: number, j: number) => { const k = Math.min(N - 1, Math.max(0, j)) * N + Math.min(N - 1, Math.max(0, i)); return edge[k] * (0.12 + high[k]); };
  // Latitude bends only slowly, so every eighth point is enough.
  const L = N / 8 + 1, lat = Float32Array.from({ length: L * L }, (_, k) => unproject((k % L) * 8 / N, Math.floor(k / L) * 8 / N)[1]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = i / N, y = j / N, grain = noise(x * 190, y * 190);
    const s = shelf[k], sea = mix(DEEP[Math.min(3, Math.floor(s * 9))], [255, 255, 255], (grain - 0.5) * 0.03);
    let colour = sea;
    if (edge[k] > 0.02) {
      const north = lat[(j >> 3) * L + (i >> 3)] + (noise(x * 18, y * 18) - 0.5) * 5, found = GROUND.findIndex(([l]) => l > north), n = found < 0 ? GROUND.length - 1 : Math.max(1, found), [l0, a] = GROUND[n - 1], [l1, b] = GROUND[n], h = high[k];
      let on = mix(a, b, (north - l0) / (l1 - l0));
      on = on.map(q => q * (0.9 + 0.2 * grain)); on = mix(on, ROCK, (h - 0.17) * 3.2); on = mix(on, SNOW, (h - (north > 60 ? 0.36 : 0.52) + (grain - 0.5) * 0.12) * 5);
      on = mix(SAND, on, (edge[k] - 0.55) * 2.6);
      // A little shade in the paint itself, finer than the model's own shape
      const slope = (up(i + 1, j) - up(i - 1, j) + up(i, j + 1) - up(i, j - 1)) * 2.2; on = on.map(q => q * Math.min(1.22, Math.max(0.68, 1 + slope)));
      colour = mix(sea, on, (edge[k] - 0.25) * 3);
    }
    for (let q = 0; q < 3; q++) d.data[k * 4 + q] = colour[q]; d.data[k * 4 + 3] = 255;
  }
  c.putImageData(d, 0, 0);
  c.strokeStyle = '#ffffff20'; c.lineWidth = 1;
  const line = (p: [number, number][]) => { c.beginPath(); p.forEach((q, i) => { const [x, y] = project(q); if (i) c.lineTo(x * N, y * N); else c.moveTo(x * N, y * N); }); c.stroke(); };
  for (let a = 30; a <= 80; a += 10) line(Array.from({ length: 60 }, (_, i) => [-45 + i * 2.2, a])); for (let a = -40; a <= 70; a += 10) line(Array.from({ length: 30 }, (_, i) => [a, 25 + i * 2]));
  const g = new THREE.PlaneGeometry(RELIEF.size, RELIEF.size, M - 1, M - 1), p = g.getAttribute('position') as THREE.BufferAttribute;
  const height = (i: number, j: number) => { const k = j * N + i; return soft(edge[k]) * (RELIEF.coast + high[k] * RELIEF.high * soft(Math.min(i, j, N - 1 - i, N - 1 - j) / 34)); };
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) p.setZ(j * M + i, height(Math.round(i * (N - 1) / (M - 1)), Math.round(j * (N - 1) / (M - 1))));
  g.computeVertexNormals();
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const mesh = solid(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.85 })));
  /** Where a place lies on the model. */
  const spot = (at: [number, number]) => { const [u, v] = project(at); return new THREE.Vector3((u - 0.5) * RELIEF.size, (0.5 - v) * RELIEF.size, height(Math.round(u * (N - 1)), Math.round(v * (N - 1)))); };
  return { mesh, spot };
}
/** The frame round it, in the same place: a steel angle bolted to the wall, and inside it a margin with letters and numbers to name a square by. */
export function rim() {
  const b = new Shape(), h = RELIEF.size / 2, out = h + RELIEF.rim, lip = 0.016, steel = 0x59636a, bolt = 0x7c8791;
  for (const s of [-1, 1]) { b.box(s * (out - lip), -0.025, lip, -out, out, 0.075, steel, undefined, 0.004); b.box(0, -0.025, out - lip * 2, s > 0 ? out - lip * 2 : -out, s > 0 ? out : lip * 2 - out, 0.075, steel, undefined, 0.004); }
  // Plates over the corners
  for (const x of [-1, 1]) for (const y of [-1, 1]) { const q = out - 0.075; b.box(x * q, 0.053, 0.075, y * q - 0.075, y * q + 0.075, 0.004, steel, undefined, 0.003); for (const [i, j] of [[1, 1], [1, -1], [-1, 1]]) b.drum('z', [x * (q + i * 0.043), y * (q + j * 0.043), 0.057], 0, 0.009, 0.013, bolt, 6); }
  const N = 2048, canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const c = canvas.getContext('2d')!, edge = RELIEF.rim / (out * 2) * N, cell = (N - edge * 2) / 8, mid = (edge + lip * 2 / (out * 2) * N) / 2;
  c.fillStyle = '#2b3335'; c.fillRect(0, 0, N, N); c.clearRect(edge, edge, N - edge * 2, N - edge * 2);
  c.strokeStyle = c.fillStyle = '#d5d3c4'; c.lineWidth = 3; c.strokeRect(edge - 3, edge - 3, N - edge * 2 + 6, N - edge * 2 + 6); c.font = 'bold 34px Menlo, Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let k = 0; k < 8; k++) for (const far of [false, true]) {
    const at = edge + (k + 0.5) * cell, side = far ? N - mid : mid; c.fillText('ABCDEFGH'[k], at, side); c.fillText(String(k + 1), side, at);
    if (k) { const line = edge + k * cell - 1.5, from = far ? N - edge : edge - 24; c.fillRect(line, from, 3, 24); c.fillRect(from, line, 24, 3); }
  }
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const margin = solid(new THREE.Mesh(new THREE.PlaneGeometry(out * 2, out * 2), new THREE.MeshStandardMaterial({ map, roughness: 0.7, alphaTest: 0.5 })), false); margin.position.z = 0.012;
  const g = new THREE.Group(); g.add(solid(b.mesh()), margin); return g;
}
