import * as THREE from 'three';

export type P = [number, number, number];
/** One colour, or a colour for each place on the model. */
export type Paint = number | ((p: P) => number);
/** A point on a curved surface, raised by `lift` metres. */
export type Surface = (u: number, v: number, lift?: number) => P;
/** Where along the body, half width, top, bottom, squareness (2 is an ellipse, 6 nearly a box), sideways shift. */
export type Row = [z: number, w: number, top: number, bottom: number, square?: number, x?: number];
type Edge = [front: P, back: P];
/** An opening in a skin: from and to along z, and from and to in turns, on whole sides of the skin. */
export type Hole = [z0: number, z1: number, v0: number, v1: number];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Half the thickness of a wing along its chord, 1 at the thickest place. */
const profile = (f: number) => Math.max(0, 10 * (0.2969 * Math.sqrt(f) - 0.126 * f - 0.3516 * f * f + 0.2843 * f ** 3 - 0.1036 * f ** 4));
/** Faces that meet at less than this angle look like one curved surface. */
const CREASE = Math.cos(38 * Math.PI / 180);

/** Slopes for a curve through the rows that never swings past them, so that sizes stay as given. */
function slopes(t: number[], v: number[]) {
  const d = v.slice(1).map((q, i) => (q - v[i]) / (t[i + 1] - t[i]));
  return v.map((_, i) => i === 0 ? d[0] : i === v.length - 1 ? d[i - 1] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
}
/** A smooth curve through rows of numbers; the first number of each row is the place along it. */
export function curve(rows: number[][]) {
  const t = rows.map(r => r[0]), n = Math.max(...rows.map(r => r.length)), cols = Array.from({ length: n - 1 }, (_, k) => rows.map(r => r[k + 1])), m = cols.map(c => slopes(t, c));
  return (at: number) => {
    let i = 0;
    while (i < t.length - 2 && at > t[i + 1]) i++;
    const h = t[i + 1] - t[i], s = Math.min(1, Math.max(0, (at - t[i]) / h)), s2 = s * s, s3 = s2 * s;
    return cols.map((c, k) => (2 * s3 - 3 * s2 + 1) * c[i] + (s3 - 2 * s2 + s) * h * m[k][i] + (3 * s2 - 2 * s3) * c[i + 1] + (s3 - s2) * h * m[k][i + 1]);
  };
}
/** Move and turn a part. Angles in radians. */
export function placed(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z), v = new THREE.Vector3();
  return (p: P): P => { v.set(...p).applyMatrix4(m); return [v.x, v.y, v.z]; };
}
/** Soft patches of several colours, for painted vehicles. */
export const camouflage = (colors: number[], size: number): Paint => ([x, y, z]) => {
  const v = Math.sin(x / size * 2.1 + Math.sin(z / size * 1.3) * 1.7) + Math.sin(z / size * 1.9 + y / size * 1.4 + Math.sin(x / size) * 1.3);
  return colors[Math.min(colors.length - 1, Math.max(0, Math.floor((v + 1.6) / 3.2 * colors.length)))];
};

/** Collects coloured triangles for hand-built models. */
export class Shape {
  private pos: number[] = [];
  private col: number[] = [];
  private warp: ((p: P) => P) | null = null;
  private tones = new Map<number, [number, number, number]>();
  get triangles() { return this.pos.length / 9; }
  /** Everything drawn inside `draw` is moved by `warp` first. */
  through(warp: (p: P) => P, draw: () => void) {
    const old = this.warp;
    this.warp = old ? p => old(warp(p)) : warp;
    draw();
    this.warp = old;
  }
  tri(a: P, b: P, c: P, hex: number) {
    if (this.warp) { a = this.warp(a); b = this.warp(b); c = this.warp(c); }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    // Nothing to see: a triangle squeezed to a line, as at the tip of a cone
    if (Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) < 1e-9) return;
    this.pos.push(...a, ...b, ...c);
    let k = this.tones.get(hex);
    if (!k) { const q = new THREE.Color(hex); this.tones.set(hex, k = [q.r, q.g, q.b]); }
    this.col.push(...k, ...k, ...k);
  }
  quad(a: P, b: P, c: P, d: P, paint: Paint) {
    const hex = typeof paint === 'number' ? paint : paint([(a[0] + b[0] + c[0] + d[0]) / 4, (a[1] + b[1] + c[1] + d[1]) / 4, (a[2] + b[2] + c[2] + d[2]) / 4]);
    this.tri(a, b, c, hex); this.tri(a, c, d, hex);
  }
  loft(sections: [number, number, number, number][], top: number, bottom: number, x = 0) {
    const ring = ([z, w, t, b]: [number, number, number, number]): P[] => {
      const m = (t + b) / 2;
      return [[x - w, m, z], [x - w * 0.6, t, z], [x + w * 0.6, t, z], [x + w, m, z], [x + w * 0.6, b, z], [x - w * 0.6, b, z]];
    };
    for (let i = 1; i < sections.length; i++) {
      const a = ring(sections[i - 1]), b = ring(sections[i]);
      for (let k = 0; k < 6; k++) { const n = (k + 1) % 6; this.quad(a[k], a[n], b[n], b[k], k < 3 ? top : bottom); }
    }
    const e = ring(sections[sections.length - 1]);
    for (let k = 1; k < 5; k++) this.tri(e[0], e[k], e[k + 1], bottom);
  }
  /** An open ring or cone along z. */
  ring(x: number, y: number, z0: number, r0: number, z1: number, r1: number, hex: number, n = 16) { this.lathe('z', [x, y, 0], [[z0, r0], [z1, r1]], hex, n); }

  /**
   * A smooth body along z through the given rows. The surface it returns takes the place along z, and the
   * way round in turns: 0 is the right side, 0.25 the top, 0.5 the left, 0.75 the belly.
   */
  skin(rows: Row[], paint: Paint | [top: Paint, bottom: Paint], { sides = 24, steps = 4, x = 0, front = true, back = true, inside = false, holes = [] as Hole[] } = {}): Surface {
    const at = curve(rows.map(([z, w, t, b, e = 2.4, dx = 0]) => [z, w, t, b, e, dx]));
    const surface: Surface = (z, v, lift = 0) => {
      const [w, t, b, e, dx] = at(z), a = v * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), h = Math.max(1e-4, (t - b) / 2), W = Math.max(1e-4, w);
      const px = Math.sign(c) * Math.abs(c) ** (2 / e), py = Math.sign(s) * Math.abs(s) ** (2 / e);
      let nx = Math.sign(px) * Math.abs(px) ** (e - 1) / W, ny = Math.sign(py) * Math.abs(py) ** (e - 1) / h;
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      return [x + dx + px * W + nx * lift, (t + b) / 2 + py * h + ny * lift, z];
    };
    const [up, down] = Array.isArray(paint) ? paint : [paint, paint], zs: number[] = [];
    for (let i = 1; i < rows.length; i++) for (let k = i === 1 ? 0 : 1; k <= steps; k++) zs.push(lerp(rows[i - 1][0], rows[i][0], k / steps));
    for (const z of holes.flatMap(h => [h[0], h[1]])) if (!zs.some(q => Math.abs(q - z) < 1e-6)) zs.push(z);
    zs.sort((a, b) => a - b);
    const open = (z: number, v: number) => holes.some(([z0, z1, v0, v1]) => z > z0 && z < z1 && (v - v0 + 2) % 1 < v1 - v0);
    const rings = zs.map(z => Array.from({ length: sides }, (_, k) => surface(z, k / sides)));
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) {
      if (open((zs[i - 1] + zs[i]) / 2, (k + 0.5) / sides)) continue;
      const n = (k + 1) % sides, [a, b] = [rings[i - 1], rings[i]], hue = k < sides / 2 ? up : down;
      if (inside) this.quad(b[k], b[n], a[n], a[k], hue); else this.quad(a[k], a[n], b[n], b[k], hue);
    }
    for (const [shut, ring, turn] of [[front, rings[0], true], [back, rings[rings.length - 1], false]] as const) if (shut) for (let k = 1; k < sides - 1; k++) {
      const hue = typeof down === 'number' ? down : down(ring[k]);
      if (turn) this.tri(ring[0], ring[k + 1], ring[k], hue); else this.tri(ring[0], ring[k], ring[k + 1], hue);
    }
    return surface;
  }

  /**
   * A wing, fin or flap with real thickness between two edges, each given as front and back point. `thick` is half
   * the thickness at each edge, `part` the share of the whole chord this piece covers, so that a slat, a wing
   * and a flap fit together. The surfaces take the way back and the way out, both from 0 to 1.
   */
  foil(a: Edge, b: Edge, thick: [number, number], paint: Paint | [top: Paint, bottom: Paint], { part = [0, 1], part2 = part, up = [0, 1, 0], chord = 8, span = 4, ends = true }: { part?: [number, number]; part2?: [number, number]; up?: P; chord?: number; span?: number; ends?: boolean } = {}): { top: Surface; bottom: Surface } {
    const side = (s: number): Surface => (u, v, lift = 0) => {
      const p = mix(mix(a[0], a[1], u), mix(b[0], b[1], u), v), h = s * (lerp(thick[0] * profile(lerp(part[0], part[1], u)), thick[1] * profile(lerp(part2[0], part2[1], u)), v) + lift);
      return [p[0] + up[0] * h, p[1] + up[1] * h, p[2] + up[2] * h];
    };
    const top = side(1), bottom = side(-1), [over, under] = Array.isArray(paint) ? paint : [paint, paint];
    // More steps where the front edge curves
    const us = Array.from({ length: chord + 1 }, (_, i) => part[0] < 0.02 ? (i / chord) ** 1.9 : i / chord);
    for (let j = 0; j < span; j++) {
      const v0 = j / span, v1 = (j + 1) / span;
      for (let i = 0; i < chord; i++) {
        const u0 = us[i], u1 = us[i + 1];
        this.quad(top(u0, v0), top(u1, v0), top(u1, v1), top(u0, v1), over);
        this.quad(bottom(u0, v1), bottom(u1, v1), bottom(u1, v0), bottom(u0, v0), under);
      }
      for (const u of [0, 1]) this.quad(top(u, v0), top(u, v1), bottom(u, v1), bottom(u, v0), under);
    }
    if (ends) for (const v of [0, 1]) for (let i = 0; i < chord; i++) this.quad(top(us[i], v), top(us[i + 1], v), bottom(us[i + 1], v), bottom(us[i], v), over);
    return { top, bottom };
  }

  /** A turned part around an axis: rows of place along the axis, radius, and a colour that holds from there on. */
  lathe(axis: 'x' | 'y' | 'z', [x, y, z]: P, rows: [at: number, r: number, hex?: number][], hex: number, n = 16) {
    const p = (k: number, [at, r]: [number, number, number?]): P => {
      const a = (k + 0.5) / n * Math.PI * 2, c = Math.cos(a) * r, s = Math.sin(a) * r;
      return axis === 'z' ? [x + c, y + s, z + at] : axis === 'y' ? [x + s, y + at, z + c] : [x + at, y + c, z + s];
    };
    let hue = hex;
    for (let i = 1; i < rows.length; i++) {
      hue = rows[i - 1][2] ?? hue;
      for (let k = 0; k < n; k++) this.quad(p(k, rows[i - 1]), p(k + 1, rows[i - 1]), p(k + 1, rows[i]), p(k, rows[i]), hue);
    }
  }
  /** A closed drum. */
  drum(axis: 'x' | 'y' | 'z', at: P, from: number, to: number, r: number, hex: number, n = 16, lid = hex) { this.lathe(axis, at, [[from, 0, lid], [from, r, hex], [to, r, lid], [to, 0]], hex, n); }
  /** A round bar from one point to another. */
  rod(a: P, b: P, r: number, hex: number, n = 6, r2 = r) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s);
    const p = (o: P, k: number, q: number): P => { const w = k / n * Math.PI * 2, c = Math.cos(w) * q, e = Math.sin(w) * q; return [o[0] + s.x * c + t.x * e, o[1] + s.y * c + t.y * e, o[2] + s.z * c + t.z * e]; };
    for (let k = 0; k < n; k++) { this.quad(p(a, k, r), p(a, k + 1, r), p(b, k + 1, r2), p(b, k, r2), hex); this.tri(a, p(a, k + 1, r), p(a, k, r), hex); this.tri(b, p(b, k, r2), p(b, k + 1, r2), hex); }
  }
  /** Box from its centre, half width, bottom, top and half length, with worked edges where they are large enough to see. */
  box(x: number, z: number, w: number, y0: number, y1: number, d: number, side: Paint, top: Paint = side, bevel = Math.min(0.14, 0.16 * Math.min(w, d, y1 - y0))) {
    if (bevel < 0.012) {
      const p = (sx: number, y: number, sz: number): P => [x + sx * w, y, z + sz * d];
      for (const s of [-1, 1]) { this.quad(p(s, y0, -s), p(s, y1, -s), p(s, y1, s), p(s, y0, s), side); this.quad(p(s, y0, s), p(s, y1, s), p(-s, y1, s), p(-s, y0, s), side); }
      this.quad(p(1, y1, 1), p(1, y1, -1), p(-1, y1, -1), p(-1, y1, 1), top); this.quad(p(1, y0, -1), p(1, y0, 1), p(-1, y0, 1), p(-1, y0, -1), side);
      return;
    }
    const ring = (y: number, i: number): P[] => { const W = w - i, D = d - i, c = bevel; return [[W, D - c], [W - c, D], [c - W, D], [-W, D - c], [-W, c - D], [c - W, -D], [W - c, -D], [W, c - D]].map(([a, b]) => [x + a, y, z + b]); };
    const rings = [ring(y0, 0), ring(y1 - bevel, 0), ring(y1, bevel)];
    for (let i = 1; i < 3; i++) for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; this.quad(rings[i - 1][n], rings[i - 1][k], rings[i][k], rings[i][n], i === 1 ? side : top); }
    for (const [r, hue, flip] of [[rings[2], top, true], [rings[0], side, false]] as const) { const c = typeof hue === 'number' ? hue : hue(r[0]); for (let k = 1; k < 7; k++) if (flip) this.tri(r[0], r[k + 1], r[k], c); else this.tri(r[0], r[k], r[k + 1], c); }
  }
  /** A piece of plate, a painted field or a thin joint lying on a curved surface. */
  patch(on: Surface, u0: number, u1: number, v0: number, v1: number, paint: Paint, { lift = 0.012, nu = 1, nv = 1 } = {}) {
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const a = lerp(u0, u1, i / nu), b = lerp(u0, u1, (i + 1) / nu), c = lerp(v0, v1, j / nv), d = lerp(v0, v1, (j + 1) / nv);
      this.quad(on(a, c, lift), on(a, d, lift), on(b, d, lift), on(b, c, lift), paint);
    }
  }
  /** The outline of a hatch or panel on a curved surface, `w` wide in u and `t` wide in v. */
  frame(on: Surface, u0: number, u1: number, v0: number, v1: number, w: number, t: number, hex: number, nu = 2, nv = 2) {
    for (const u of [u0, u1 - w]) this.patch(on, u, u + w, v0, v1, hex, { nv });
    for (const v of [v0, v1 - t]) this.patch(on, u0, u1, v, v + t, hex, { nu });
  }
  /** Upright panes in a row, on the line from a to b (x and z). Put the line just in front of the wall. */
  panes(a: [number, number], b: [number, number], y0: number, y1: number, n: number, hex: Paint, fill = 0.7) {
    for (let k = 0; k < n; k++) {
      const s = (k + 0.5 - fill / 2) / n, e = (k + 0.5 + fill / 2) / n, p = (t: number, y: number): P => [lerp(a[0], b[0], t), y, lerp(a[1], b[1], t)];
      this.quad(p(s, y0), p(e, y0), p(e, y1), p(s, y1), hex);
    }
  }
  /** Posts with two bars, along a line on a deck or roof. */
  railing(line: P[], high: number, every: number, hex: number, thin = 0.035) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i], long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(long / every)), dx = (b[0] - a[0]) / (long || 1) * thin, dz = (b[2] - a[2]) / (long || 1) * thin;
      for (const h of [0.5, 1]) this.quad([a[0], a[1] + high * h - thin, a[2]], [b[0], b[1] + high * h - thin, b[2]], [b[0], b[1] + high * h + thin, b[2]], [a[0], a[1] + high * h + thin, a[2]], hex);
      for (let k = 0; k <= n; k++) { const [x, y, z] = mix(a, b, k / n); this.quad([x - dx, y, z - dz], [x + dx, y, z + dz], [x + dx, y + high, z + dz], [x - dx, y + high, z - dz], hex); }
    }
  }
  /** A square mast of four legs with crossed bars. */
  lattice([x, y, z]: P, high: number, w0: number, w1: number, floors: number, r: number, hex: number) {
    const c = (k: number, t: number): P => { const w = lerp(w0, w1, t), q = k & 3; return [x + (q === 0 || q === 3 ? -w : w), y + high * t, z + (q < 2 ? -w : w)]; };
    for (let k = 0; k < 4; k++) {
      this.rod(c(k, 0), c(k, 1), r, hex, 4);
      for (let f = 0; f < floors; f++) { const t0 = f / floors, t1 = (f + 1) / floors; this.rod(c(k, t0), c(k + 1, t1), r * 0.6, hex, 3); this.rod(c(k, t1), c(k + 1, t1), r * 0.6, hex, 3); }
    }
  }

  /** Smooth over gentle bends, sharp over edges. */
  private normals() {
    const p = this.pos, faces = p.length / 9, face = new Float32Array(faces * 3), size = new Float32Array(faces), out = new Float32Array(p.length), at = new Map<string, number[]>();
    for (let f = 0; f < faces; f++) {
      const o = f * 9, ux = p[o + 3] - p[o], uy = p[o + 4] - p[o + 1], uz = p[o + 5] - p[o + 2], vx = p[o + 6] - p[o], vy = p[o + 7] - p[o + 1], vz = p[o + 8] - p[o + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      face[f * 3] = x; face[f * 3 + 1] = y; face[f * 3 + 2] = z; size[f] = Math.hypot(x, y, z) || 1;
      for (let c = f * 3; c < f * 3 + 3; c++) { const key = `${Math.round(p[c * 3] * 2000)},${Math.round(p[c * 3 + 1] * 2000)},${Math.round(p[c * 3 + 2] * 2000)}`, l = at.get(key); if (l) l.push(c); else at.set(key, [c]); }
    }
    for (const corners of at.values()) for (const c of corners) {
      const f = Math.floor(c / 3), X = face[f * 3], Y = face[f * 3 + 1], Z = face[f * 3 + 2];
      let x = 0, y = 0, z = 0;
      for (const d of corners) {
        const g = Math.floor(d / 3), a = face[g * 3], b = face[g * 3 + 1], e = face[g * 3 + 2];
        if ((X * a + Y * b + Z * e) / size[f] / size[g] > CREASE) { x += a; y += b; z += e; }
      }
      const l = Math.hypot(x, y, z) || 1;
      out[c * 3] = x / l; out[c * 3 + 1] = y / l; out[c * 3 + 2] = z / l;
    }
    return out;
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.normals(), 3));
    return g;
  }
  mesh(glow = false) {
    return new THREE.Mesh(this.geometry(), glow ? new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })
      : new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  }
}
