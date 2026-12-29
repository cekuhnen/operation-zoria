import { CELL, heightSample } from '../sim/terrain';

/** The map has two points for every one of the height grid, so its triangles lie inside those of the land. */
export const SHORE = { side: 2561, half: 1280, cell: CELL / 2, /** Metres of land it reaches into. */ inland: 200, /** Farther out counts as open sea. */ reach: 1200 };

/**
 * Metres from each point to the visible coast, where the land triangles dip under the water: above zero at sea, below
 * on land. In tenths of a metre, with `inland` added so that none is negative. Lagoons and river mouths are drawn on the
 * land: where `wet` says so, the edge of the land is no coast. Land far from any coast counts as open sea, as nobody sees it.
 */
export function shoreMap(height: (x: number, z: number) => number = heightSample, wet: (x: number, z: number) => boolean = () => false) {
  const { side: N, half: H, cell, inland, reach } = SHORE, M = (N + 1) / 2, B = (M - 1) / 2, h = new Float32Array(M * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) h[j * M + i] = height((i - B) * CELL, (j - B) * CELL);
  // Distances in steps of this map, without a sign for now
  const d = new Float32Array(N * N).fill(1e6), near = 3;
  const cut = new Float32Array(4);
  const triangle = (ax: number, ay: number, a: number, bx: number, by: number, b: number, cx: number, cy: number, c: number) => {
    let n = 0;
    const edge = (px: number, py: number, p: number, qx: number, qy: number, q: number) => { if (p > 0 !== q > 0) { const t = p / (p - q); cut[n++] = px + (qx - px) * t; cut[n++] = py + (qy - py) * t; } };
    edge(ax, ay, a, bx, by, b); edge(bx, by, b, cx, cy, c); edge(cx, cy, c, ax, ay, a);
    if (n < 4) return;
    // A little way in from the edge, on the side of the highest corner
    const [px, py] = a >= b && a >= c ? [ax, ay] : b >= c ? [bx, by] : [cx, cy], mx = (cut[0] + cut[2]) / 2, my = (cut[1] + cut[3]) / 2, far = 30 / cell / (Math.hypot(px - mx, py - my) || 1);
    if (wet((mx + (px - mx) * far - H) * cell, (my + (py - my) * far - H) * cell)) return;
    const [x0, y0, x1, y1] = cut, ex = x1 - x0, ey = y1 - y0, l = ex * ex + ey * ey || 1;
    const i1 = Math.min(N - 1, Math.floor(Math.max(x0, x1)) + near), j1 = Math.min(N - 1, Math.floor(Math.max(y0, y1)) + near);
    for (let j = Math.max(0, Math.ceil(Math.min(y0, y1)) - near); j <= j1; j++) for (let i = Math.max(0, Math.ceil(Math.min(x0, x1)) - near); i <= i1; i++) {
      const t = Math.max(0, Math.min(1, ((i - x0) * ex + (j - y0) * ey) / l)), dx = i - x0 - ex * t, dy = j - y0 - ey * t, s = Math.sqrt(dx * dx + dy * dy), k = j * N + i;
      if (s < d[k]) d[k] = s;
    }
  };
  // The same two triangles in each square as the land has
  for (let j = 0; j < M - 1; j++) for (let i = 0; i < M - 1; i++) {
    const k = j * M + i, a = h[k], b = h[k + 1], c = h[k + M], e = h[k + M + 1], wet = +(a <= 0) + +(b <= 0) + +(c <= 0) + +(e <= 0);
    if (!wet || wet === 4) continue;
    const x = i * 2, y = j * 2;
    triangle(x, y, a, x, y + 2, c, x + 2, y, b); triangle(x + 2, y, b, x, y + 2, c, x + 2, y + 2, e);
  }
  // Pass the distances on, down and then up. A knight's step keeps the lines round.
  const D = Math.SQRT2, K = Math.sqrt(5);
  for (const way of [1, -1]) {
    const from = way > 0 ? 2 : N - 3, r = N * way;
    for (let j = from; j >= 2 && j < N - 2; j += way) for (let i = from; i >= 2 && i < N - 2; i += way) {
      const k = j * N + i; let v = d[k];
      if (v < near) continue;
      v = Math.min(v, d[k - way] + 1, d[k - r] + 1, d[k - r - 1] + D, d[k - r + 1] + D, d[k - r - 2] + K, d[k - r + 2] + K, d[k - 2 * r - 1] + K, d[k - 2 * r + 1] + K);
      d[k] = v;
    }
  }
  const out = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    // Halfway along an edge of the land, its height is the mean of both ends.
    const u = i >> 1, v = j >> 1, k = v * M + u, y = i & 1 ? j & 1 ? (h[k + 1] + h[k + M]) / 2 : (h[k] + h[k + 1]) / 2 : j & 1 ? (h[k] + h[k + M]) / 2 : h[k];
    const m = d[j * N + i] * cell;
    out[j * N + i] = Math.round((y > 0 && m < inland ? inland - m : inland + Math.min(m, reach)) * 10);
  }
  return out;
}

export const CALM = { side: 321, half: 160, cell: 625 };
/**
 * How calm the sea is at each point, 0 to 255: lagoons and river mouths that are level with the sea. Their mapped outlines
 * and the coast of the height data differ by some hundred metres, so a point counts as calm when a mapped lake is close and
 * land shelters it on most sides. The open sea and the fjords stay as they are.
 */
export function calmMap(lakes: { p: number[]; t: number[] }[], height: (x: number, z: number) => number = heightSample) {
  const { side: N, half: H, cell } = CALM, out = new Uint8Array(N * N), near = new Uint8Array(N * N), land = new Uint8Array(N * N), room = 3, rays = 24, far = 20;
  const each = (i: number, j: number, r: number, put: (k: number) => void) => { for (let v = Math.max(0, j - r); v <= Math.min(N - 1, j + r); v++) for (let u = Math.max(0, i - r); u <= Math.min(N - 1, i + r); u++) put(v * N + u); };
  let any = false;
  // A pond beside a fjord does not calm the fjord.
  const lagoon = ({ p, t }: { p: number[]; t: number[] }) => {
    let level = 0;
    for (let k = 0; k < t.length; k += 3) {
      const [a, b, c] = [t[k] * 2, t[k + 1] * 2, t[k + 2] * 2];
      if (height((p[a] + p[b] + p[c]) / 3, (p[a + 1] + p[b + 1] + p[c + 1]) / 3) <= 0) level += Math.abs((p[b] - p[a]) * (p[c + 1] - p[a + 1]) - (p[c] - p[a]) * (p[b + 1] - p[a + 1])) / 2;
    }
    return level > 4e6;
  };
  for (const { p, t } of lakes.filter(lagoon)) for (let k = 0; k < t.length; k += 3) {
    const [a, b, c] = [0, 1, 2].map(o => [p[t[k + o] * 2], p[t[k + o] * 2 + 1]]), n = Math.ceil(Math.max(Math.hypot(b[0] - a[0], b[1] - a[1]), Math.hypot(c[0] - a[0], c[1] - a[1])) / cell) + 1;
    for (let u = 0; u <= n; u++) for (let v = 0; v <= n - u; v++) {
      const x = a[0] + (b[0] - a[0]) * u / n + (c[0] - a[0]) * v / n, z = a[1] + (b[1] - a[1]) * u / n + (c[1] - a[1]) * v / n, i = Math.round(x / cell) + H, j = Math.round(z / cell) + H;
      if (i < 0 || j < 0 || i >= N || j >= N || near[j * N + i] || height(x, z) > 0) continue;
      near[j * N + i] = 1; any = true;
    }
  }
  if (!any) return out;
  const close = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (near[j * N + i]) each(i, j, room, k => { close[k] = 1; });
    // Spits are narrow: look at every point of the height grid.
    for (let v = 0; v < 4 && !land[j * N + i]; v++) for (let u = 0; u < 4; u++) if (height((i - H + (u - 1.5) / 4) * cell, (j - H + (v - 1.5) / 4) * cell) > 0) { land[j * N + i] = 1; break; }
  }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!close[j * N + i]) continue;
    let shut = 0;
    for (let r = 0; r < rays; r++) {
      const dx = Math.sin(r / rays * 2 * Math.PI), dz = Math.cos(r / rays * 2 * Math.PI);
      for (let s = 0; s <= far; s++) {
        const u = Math.round(i + dx * s), v = Math.round(j + dz * s);
        // Nobody knows what lies beyond the edge.
        if (u < 0 || v < 0 || u >= N || v >= N || land[v * N + u]) { shut++; break; }
      }
    }
    const k = Math.min(1, Math.max(0, (shut / rays - 0.6) / 0.25));
    out[j * N + i] = Math.round(255 * k * k * (3 - 2 * k));
  }
  // Soft edges. Land has no say, or the water would get rougher towards the shore.
  const soft = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    let sum = 0, n = 0, all = 0, m = 0;
    each(i, j, 1, k => { all += out[k]; m++; if (!land[k]) { sum += out[k]; n++; } });
    soft[j * N + i] = Math.round(n ? sum / n : all / m);
  }
  return soft;
}
