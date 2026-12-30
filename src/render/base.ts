import { PLACE } from '../sim/parking';
import { CARS, CARS_Z, JETS, LORRIES, STATION_LORRIES } from '../sim/structures';
import * as THREE from 'three';
import { FIELD, hash2, region } from '../sim/terrain';
import { home } from '../sim/nation';
import { Gripen } from './gripen';
import { cab, chassis, hatch, lamp, wheels } from './kit';
import { type P, type Paint, Shape, placed } from './shape';

/** The home airfield and the power station. Both are invented; sizes are typical ones. */
const WALL = 0xb9b3a4, CONCRETE = 0x9c9a92, STEEL = 0x7c8791, DARK = 0x2a2f34, ROOF = 0x47505a, GLASS = 0x2c4450, FRAME = 0x59636a, WHITE = 0xe9e4d4, RED = 0xb0402f, YELLOW = 0xd8b34a, OLIVE = 0x55603f, RAIL = 0xaeb6ba;
const roofOf = (hex: number) => region.winter ? 0xdfe4ec : hex;

/** A plain house: walls with rows of framed windows, doors, a flat roof with its edge, and machines on top. */
function office(b: Shape, x: number, z: number, w: number, d: number, y0: number, high: number, floors: number, wall: Paint, { units = 2, door = true, base = 1 } = {}) {
  b.box(x, z, w, y0 - base, y0 + high, d, wall, roofOf(ROOF), 0);
  b.box(x, z, w + 0.12, y0 - base, y0 + 0.5, d + 0.12, 0x7f7a6e, undefined, 0);
  const top = y0 + high, h = high / floors;
  // The edge of the roof
  for (const s of [-1, 1]) { b.box(x + s * w, z, 0.18, top - 0.25, top + 0.55, d + 0.18, FRAME, undefined, 0); b.box(x, z + s * d, w, top - 0.25, top + 0.55, 0.18, FRAME, undefined, 0); }
  for (let f = 0; f < floors; f++) {
    const lo = y0 + f * h + h * 0.36, hi = y0 + f * h + h * 0.78;
    for (const s of [-1, 1]) {
      const nx = Math.max(1, Math.round(w * 2 / 3.4)), nz = Math.max(1, Math.round(d * 2 / 3.4)), X = x + s * (w + 0.05), Z = z + s * (d + 0.05);
      b.panes([x - w, Z], [x + w, Z], lo - 0.12, hi + 0.12, nx, WHITE, 0.62); b.panes([x - w, Z + s * 0.04], [x + w, Z + s * 0.04], lo, hi, nx, GLASS, 0.55); b.panes([x - w, Z + s * 0.07], [x + w, Z + s * 0.07], lo, hi, nx, WHITE, 0.03);
      b.panes([X, z - d], [X, z + d], lo - 0.12, hi + 0.12, nz, WHITE, 0.62); b.panes([X + s * 0.04, z - d], [X + s * 0.04, z + d], lo, hi, nz, GLASS, 0.55); b.panes([X + s * 0.07, z - d], [X + s * 0.07, z + d], lo, hi, nz, WHITE, 0.03);
    }
  }
  if (door) { b.box(x - w - 0.1, z, 0.1, y0, y0 + 2.5, 1.1, DARK, undefined, 0); b.box(x - w - 1.1, z, 1.2, y0 + 2.8, y0 + 3.0, 2.1, FRAME); for (const s of [-1, 1]) b.rod([x - w - 2.1, y0, z + s * 1.9], [x - w - 2.1, y0 + 2.8, z + s * 1.9], 0.07, FRAME, 6); b.box(x - w - 1, z, 1, y0 - 0.1, y0 + 0.18, 1.8, CONCRETE); }
  for (let k = 0; k < units; k++) { const ux = x - w * 0.55 + (k + 0.5) * w * 1.1 / units, uz = z + (k % 2 ? 0.35 : -0.35) * d; b.box(ux, uz, 1.3, top, top + 1.3, 0.9, 0xa9b0b3); b.drum('y', [ux, top + 1.3, uz], 0, 0.14, 0.6, DARK, 14); for (let j = 0; j < 4; j++) b.box(ux, uz - 0.92, 1.05, top + 0.25 + j * 0.24, top + 0.37 + j * 0.24, 0.02, DARK, undefined, 0); }
}
/** A lorry for the airfield, facing -z before it is turned. */
export function lorry(b: Shape, x: number, y: number, z: number, turn: number, what: 'fuel' | 'fire' | 'cargo') {
  b.through(placed(x, y, z, 0, turn), () => {
    const hue = what === 'fire' ? RED : what === 'fuel' ? 0xc9c6b8 : OLIVE;
    chassis(b, 0, -3.4, 3.8, [-2.5, 2.3], 1.05, DARK); wheels(b, 1.05, 0, 0.52, [-2.5, 2.3], RAIL); cab(b, 1.2, 1.1, -3.7, 2, 1.6, hue, what === 'fire' ? WHITE : DARK);
    if (what === 'fuel') { b.skin([[-1.3, 1.0, 2.75, 1.35, 2.4], [-1.15, 1.18, 2.95, 1.2, 2.4], [3.65, 1.18, 2.95, 1.2, 2.4], [3.8, 1.0, 2.75, 1.35, 2.4]], hue, { sides: 20, steps: 1 }); for (const q of [-0.3, 1.2, 2.7]) hatch(b, 0, 2.93, q, 0.26, FRAME); for (const s of [-1, 1]) b.box(s * 1.19, 1.2, 0.02, 1.95, 2.2, 2.2, YELLOW, undefined, 0); b.railing([[-0.5, 2.95, -1], [-0.5, 2.95, 3.5]], 0.7, 1.1, FRAME); }
    else if (what === 'fire') { b.box(0, 1.2, 1.2, 1.1, 2.9, 2.5, RED); for (const s of [-1, 1]) { for (const q of [-0.4, 1.1, 2.6]) { b.box(s * 1.2, q, 0.03, 1.4, 2.6, 0.62, 0xb9c0c4); for (let k = 0; k < 6; k++) b.box(s * 1.235, q, 0.01, 1.48 + k * 0.19, 1.52 + k * 0.19, 0.6, FRAME, undefined, 0); } b.box(s * 1.21, 1.2, 0.02, 1.16, 1.32, 2.5, WHITE, undefined, 0); } b.box(0, -2.4, 0.8, 2.7, 2.9, 0.16, 0x3a6fd0); b.rod([0, 2.95, 0.2], [0, 3.25, -1.6], 0.09, WHITE, 8); for (const s of [-0.25, 0.25]) b.rod([s, 3, 0.4], [s, 3, 3.6], 0.04, RAIL, 5); for (let k = 0; k < 9; k++) b.rod([-0.25, 3, 0.6 + k * 0.35], [0.25, 3, 0.6 + k * 0.35], 0.03, RAIL, 4); }
    else { b.box(0, 1.25, 1.2, 1.1, 1.25, 2.5, DARK); for (const s of [-1, 1]) b.box(s * 1.18, 1.25, 0.04, 1.25, 1.8, 2.5, OLIVE); for (let k = 0; k < 3; k++) b.box(0, -0.4 + k * 1.6, 0.85, 1.25, 2.05 + (k % 2) * 0.3, 0.6, k % 2 ? 0x7b6a48 : 0x86744f); }
  });
}

/** Metres of height for one unit of a ground layer. */
const THIN = 0.2;
/** Paint, slabs and lamps on the ground. */
function pavement(b: Shape, y: number) {
  // `up` puts the layers in order; they lie so thin that wheels stand on them, not in them.
  const slab = (x: number, z: number, w: number, d: number, up: number, hex: number) => { const h = y + up * THIN; b.quad([x - w, h, z - d], [x - w, h, z + d], [x + w, h, z + d], [x + w, h, z - d], hex); };
  const W = FIELD.halfWidth, L = FIELD.halfLength, tone = (hexes: number[], x: number, z: number) => hexes[Math.floor(hash2(Math.round(x), Math.round(z)) * hexes.length)];
  // Runway in poured strips, no two quite alike, and the rubber of many landings
  for (let i = 0; i < 40; i++) for (let j = 0; j < 4; j++) slab(-W + W / 4 + j * W / 2, -L + L / 40 + i * L / 20, W / 4, L / 40, 0.25, tone([0x3c3f47, 0x3f4249, 0x393c44, 0x3c3f47], j * 31 + 7, i * 17));
  for (const e of [-1, 1]) for (let k = 0; k < 22; k++) { const v = hash2(k + 3, e + 9), s = k % 2 ? 1 : -1; slab(s * (2.2 + v * 3.4), e * (L - 250 - v * 190 - k * 6), 0.28, 30 + v * 45, 0.32, 0x2c2e34); }
  slab(170, 500, 11, 700, 0.25, 0x4a4d55); slab(95, 1150, 75, 11, 0.25, 0x4a4d55); slab(95, -150, 75, 11, 0.25, 0x4a4d55);
  // Apron of square slabs with dark joints, service road
  slab(260, 500, 80, 260, 0.2, 0x43464d);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 26; j++) slab(190 + i * 20, 250 + j * 20, 9.85, 9.85, 0.27, tone([0x565962, 0x595c65, 0x53565f, 0x5b5e66], i * 13, j * 29));
  slab(300, 205, 118, 7, 0.24, 0x4d5057); slab(348, 470, 8, 272, 0.24, 0x50535b);
  // Runway marks: centre line, edges, thresholds, numbers, touchdown blocks
  for (let z = -L + 220; z < L - 200; z += 70) slab(0, z, 0.7, 17, 0.5, WHITE);
  for (const s of [-1, 1]) slab(s * (W - 1.2), 0, 0.45, L - 12, 0.42, WHITE);
  for (const e of [-1, 1]) {
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) slab(s * (3 + i * 4), e * (L - 30), 1.1, 18, 0.5, WHITE);
    for (const s of [-1, 1]) { slab(s * 9, e * (L - 320), 3, 26, 0.5, WHITE); for (const [k, n] of [[170, 3], [470, 2], [620, 1]]) for (let i = 0; i < n; i++) slab(s * (7 + i * 3), e * (L - k), 0.9, 11, 0.5, WHITE); }
    // 18 at one end, 36 at the other, seven bars to a figure
    const bars: Record<string, number[]> = { 1: [2, 5], 8: [0, 1, 2, 3, 4, 5, 6], 3: [0, 2, 3, 5, 6], 6: [0, 1, 3, 4, 5, 6] };
    [...(e < 0 ? '18' : '36')].forEach((c, i) => { for (const k of bars[c]) { const [u, v, w, d] = [[0, 6, 1.6, 0.6], [-1.9, 3, 0.5, 3], [1.9, 3, 0.5, 3], [0, 0, 1.6, 0.6], [-1.9, -3, 0.5, 3], [1.9, -3, 0.5, 3], [0, -6, 1.6, 0.6]][k]; slab(-e * ((i ? 3.6 : -3.6) + u) * -1, e * (L - 75) - e * v, w, d, 0.5, WHITE); } });
    // Four lamps beside the runway that show the way down
    for (let i = 0; i < 4; i++) { const x = -(W + 14 + i * 5), z = e * (L - 300); b.box(x, z, 1, y + 0.3, y + 1, 0.7, 0xd9773a); for (const s of [-0.5, 0.5]) b.drum('z', [x + s, y + 0.65, z + e * 0.72], -0.05, 0.05, 0.22, i < 2 ? RED : WHITE, 10); }
    for (let x = -W; x <= W; x += 6) b.lathe('y', [x, y, e * (L + 6)], [[0, 0.45, DARK], [0.25, 0.4, 0x6fe3a1], [0.7, 0.3], [0.85, 0]], DARK, 8);
  }
  for (let z = -L; z <= L; z += 100) for (const s of [-1, 1]) b.lathe('y', [s * (W + 3), y, z], [[0, 0.45, DARK], [0.3, 0.35, 0xffd27a], [0.85, 0.28], [1, 0]], DARK, 8);
  // Yellow lines to follow on the ground, stop bars, parking places
  const YEL = 0xc9a33a; slab(170, 500, 0.25, 700, 0.36, YEL); for (const z of [1150, -150]) { slab(95, z, 75, 0.25, 0.36, YEL); for (const k of [0, 1.2]) slab(48 + k * 2, z, 0.3, 10, 0.38, YEL); }
  for (let k = 0; k < 7; k++) { const z = 290 + k * 70; slab(250, z, 80, 0.2, 0.36, YEL); slab(322, z, 0.3, 3, 0.37, YEL); for (const s of [-1, 1]) slab(300, z + s * 12, 24, 0.15, 0.36, WHITE); } slab(206, 500, 0.2, 235, 0.36, YEL);
  for (const z of [242, 758]) slab(260, z, 78, 0.3, 0.36, RED);
}
/** A wide arched hangar with its doors towards the apron (-x). `open` is how far they stand apart. */
function hangar(b: Shape, x: number, y: number, z: number, open: number, n: number) {
  const W = 34, D = 40, spring = 6, rise = 15, sides = 28, metal = [0x7c8791, 0x76818b, 0x818c96], arc = (k: number, r = 1): [number, number] => { const a = Math.PI * k / sides; return [-Math.cos(a) * D * r, y + spring + Math.sin(a) * rise * r]; };
  // Roof in ribbed sheets, with skylights and arched beams that stand proud
  for (let k = 0; k < sides; k++) for (let i = 0; i < 12; i++) {
    const [z0, h0] = arc(k), [z1, h1] = arc(k + 1), a = x - W + i * W / 6, c = a + W / 6, light = i % 3 === 1 && (k === 9 || k === 18);
    b.quad([a, h0, z + z0], [c, h0, z + z0], [c, h1, z + z1], [a, h1, z + z1], light ? 0xa9c0c8 : region.winter && k > 5 && k < 22 ? 0xdfe4ec : metal[(i + k * 2) % 3]);
  }
  for (let i = 0; i <= 6; i++) for (let k = 0; k < sides; k++) { const [z0, h0] = arc(k, 1.012), [z1, h1] = arc(k + 1, 1.012), X = x - W + i * W / 3; b.quad([X - 0.3, h0, z + z0], [X + 0.3, h0, z + z0], [X + 0.3, h1, z + z1], [X - 0.3, h1, z + z1], ROOF); }
  for (const s of [-1, 1]) { b.box(x, z + s * D, W, y - 1, y + spring + 0.2, 0.5, CONCRETE, undefined, 0); for (let i = 0; i <= 6; i++) b.box(x - W + i * W / 3, z + s * (D + 0.7), 0.45, y - 1, y + spring + 0.6, 0.4, 0x8a8880); b.panes([x - W + 3, z + s * (D + 0.54)], [x + W - 3, z + s * (D + 0.54)], y + 3.6, y + 5.1, 14, GLASS, 0.75); }
  // Gable walls: clad above the doors, closed behind
  for (const [X, out] of [[x - W, -1], [x + W, 1]]) {
    const cut = out < 0 ? y + 8.6 : y - 1;
    for (let k = 0; k < sides; k++) { const [z0, h0] = arc(k), [z1, h1] = arc(k + 1); b.quad([X, cut, z + z0], [X, Math.max(cut, h0), z + z0], [X, Math.max(cut, h1), z + z1], [X, cut, z + z1], metal[k % 3]); }
    for (let k = 1; k < sides; k++) { const [q, h] = arc(k); if (h > cut + 0.5) b.box(X + out * 0.06, z + q, 0.08, cut, h, 0.09, ROOF, undefined, 0); }
    b.box(X + out * 0.1, z, 0.1, y + 14.5, y + 17.5, 5.2, GLASS, undefined, 0); for (let k = -3; k <= 3; k++) b.box(X + out * 0.22, z + k * 1.7, 0.04, y + 14.5, y + 17.5, 0.09, WHITE, undefined, 0);
  }
  // Doors in leaves on two rails, with windows, cross ribs and hazard stripes; a dark hall behind
  const X = x - W; b.box(X - 0.7, z, 0.6, y + 8.2, y + 8.9, D, FRAME); b.box(X - 0.6, z, 0.9, y - 0.2, y + 0.32, D, 0x6b6e74, undefined, 0);
  b.quad([X + 5, y, z - D + 1], [X + 5, y, z + D - 1], [X + 5, y + 8.6, z + D - 1], [X + 5, y + 8.6, z - D + 1], 0x15181b); b.quad([X, y + 0.33, z - D + 1], [X, y + 0.33, z + D - 1], [X + 5, y + 0.33, z + D - 1], [X + 5, y + 0.33, z - D + 1], 0x3a3d42);
  const leaf = (D - 3) / 3;
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const mid = z + s * Math.min(D - 2 - leaf / 2, leaf * (k + 0.5) + open * (3 - k) / 3 * leaf * 1.6), q = X - 0.35 - k * 0.32;
      b.box(q, mid, 0.13, y + 0.3, y + 8.2, leaf / 2 - 0.05, k % 2 ? 0x6f7f74 : 0x67766c, undefined, 0); for (let j = 0; j < 5; j++) b.box(q - 0.17, mid - leaf / 2 + (j + 0.5) * leaf / 5, 0.05, y + 0.3, y + 8.2, 0.09, FRAME, undefined, 0); for (const h of [2.8, 5.4]) b.box(q - 0.17, mid, 0.05, y + h, y + h + 0.16, leaf / 2 - 0.1, FRAME, undefined, 0);
      b.panes([q - 0.16, mid - leaf / 2 + 0.3], [q - 0.16, mid + leaf / 2 - 0.3], y + 5.8, y + 7.4, 5, GLASS, 0.8);
    }
    b.box(X - 0.5, z + s * (D - 0.6), 0.8, y - 1, y + 8.9, 0.75, CONCRETE); for (let k = 0; k < 6; k++) b.box(X - 1.32, z + s * (D - 0.6), 0.03, y + k * 0.5, y + 0.25 + k * 0.5, 0.75, YELLOW, undefined, 0);
  }
  // The number over the door, floodlight, roof fans, workshop alongside, extinguishers and steps
  for (let i = 0; i <= n; i++) b.box(X - 0.12, z - n * 0.7 + i * 1.4, 0.06, y + 10.2, y + 13, 0.42, WHITE, undefined, 0);
  b.rod([X - 0.4, y + 8.9, z], [X - 4, y + 8.6, z], 0.1, FRAME, 6); b.box(X - 4, z, 0.5, y + 8.0, y + 8.4, 0.9, DARK); b.box(X - 4, z, 0.4, y + 7.95, y + 8.0, 0.75, 0xffe3b0, undefined, 0);
  for (let k = 0; k < 4; k++) { const q = x - 24 + k * 16; b.lathe('y', [q, y + spring + rise - 0.2, z], [[0, 0.7], [1, 0.7, DARK], [1.1, 1.15, 0xa9b0b3], [1.4, 1.1], [1.75, 0.3], [1.8, 0]], 0xa9b0b3, 14); }
  office(b, x + 8, z + D + 5.2, 16, 4, y, 4.2, 1, WALL, { units: 1, door: false });
}
function tower(b: Shape, x: number, y: number, z: number) {
  const ring = (n: number, r: number, h: number): P => [x + Math.sin((n + 0.5) * Math.PI / 4) * r, y + h, z + Math.cos((n + 0.5) * Math.PI / 4) * r];
  office(b, x, z, 11, 9, y, 7.5, 2, 0xcfcabd, { units: 0 });
  // Eight-sided shaft with fins at its corners, stair windows and bands
  for (let k = 0; k < 8; k++) {
    for (let f = 0; f < 5; f++) { const h0 = 7.5 + f * 3.6, h1 = h0 + 3.6; b.quad(ring(k, 5, h0), ring(k + 1, 5, h0), ring(k + 1, 5, h1), ring(k, 5, h1), f % 2 ? 0xc6c1b3 : 0xcfcabd); const m = (t: number, h: number): P => { const a = ring(k, 5.06, h), c = ring(k + 1, 5.06, h); return [a[0] + (c[0] - a[0]) * t, a[1], a[2] + (c[2] - a[2]) * t]; }; if (k % 2 === 0) b.quad(m(0.36, h0 + 0.9), m(0.64, h0 + 0.9), m(0.64, h1 - 0.7), m(0.36, h1 - 0.7), GLASS); }
    b.rod(ring(k, 5.05, 7.5), ring(k, 5.05, 25.6), 0.28, 0xb3ae9f, 6);
    // Flared neck, gallery with rails
    b.quad(ring(k, 5, 25.5), ring(k + 1, 5, 25.5), ring(k + 1, 8.2, 28), ring(k, 8.2, 28), 0xb3ae9f); b.quad(ring(k, 8.2, 28), ring(k + 1, 8.2, 28), ring(k + 1, 8.2, 28.7), ring(k, 8.2, 28.7), 0xc25b3f); b.quad(ring(k, 8.2, 28.7), ring(k + 1, 8.2, 28.7), ring(k + 1, 5.6, 28.7), ring(k, 5.6, 28.7), CONCRETE);
    b.railing([ring(k, 8.05, 28.7), ring(k + 1, 8.05, 28.7)], 1.15, 1.5, RAIL, 0.05);
    // Glass cab that leans outwards, posts, sunshade, sloped roof
    b.quad(ring(k, 5.6, 28.7), ring(k + 1, 5.6, 28.7), ring(k + 1, 5.75, 29.7), ring(k, 5.75, 29.7), 0xcfcabd); b.quad(ring(k, 5.75, 29.7), ring(k + 1, 5.75, 29.7), ring(k + 1, 6.6, 32.6), ring(k, 6.6, 32.6), 0x3f6473);
    b.rod(ring(k, 5.78, 29.7), ring(k, 6.63, 32.6), 0.13, WHITE, 6); for (const t of [0.34, 0.67]) { const q = (r: number, h: number): P => { const a = ring(k, r, h), c = ring(k + 1, r, h); return [a[0] + (c[0] - a[0]) * t, a[1], a[2] + (c[2] - a[2]) * t]; }; b.rod(q(5.78, 29.7), q(6.63, 32.6), 0.06, WHITE, 5); }
    b.quad(ring(k, 7.3, 32.6), ring(k, 7.3, 33.2), ring(k + 1, 7.3, 33.2), ring(k + 1, 7.3, 32.6), WHITE); b.quad(ring(k, 7.3, 32.6), ring(k + 1, 7.3, 32.6), ring(k + 1, 6.5, 32.6), ring(k, 6.5, 32.6), WHITE); b.tri(ring(k, 7.3, 33.2), ring(k + 1, 7.3, 33.2), [x, y + 34, z], roofOf(0xc25b3f));
  }
  b.lattice([x, y + 33.8, z], 2.2, 0.35, 0.2, 2, 0.05, WHITE); b.lathe('y', [x, y + 36, z], [[0, 0.25, RED], [0.45, 0.22], [0.6, 0]], RED, 12);
  for (const [dx, dz, h] of [[3, 2, 4], [-3, 2.4, 3.2], [2.4, -3, 3.6], [-2.6, -2.8, 2.6]]) { b.rod([x + dx, y + 33.4, z + dz], [x + dx, y + 33.4 + h, z + dz], 0.05, WHITE, 5); b.drum('y', [x + dx, y + 33.4 + h, z + dz], -0.8, 0, 0.09, WHITE, 6); }
  b.lathe('y', [x - 1.6, y + 33.7, z], [[0, 0.55], [0.5, 0.75], [1, 0.55], [1.2, 0]], WHITE, 14);
}
/** Fuel tanks inside a wall, joined by pipes. */
function fuel(b: Shape, x: number, y: number, z: number) {
  for (const s of [-1, 1]) { b.box(x + s * 21, z, 0.35, y - 1, y + 1.3, 13, CONCRETE, undefined, 0); b.box(x, z + s * 13, 21, y - 1, y + 1.3, 0.35, CONCRETE, undefined, 0); }
  for (const k of [-1, 0, 1]) {
    const X = x + k * 13.5, h = 8.5;
    b.lathe('y', [X, y, z], [[0, 5.4, 0xc9cac4], [2.8, 5.4, 0x9a9c98], [2.85, 5.46], [2.95, 5.46, 0xd1d2cc], [3, 5.4], [5.7, 5.4, 0x9a9c98], [5.75, 5.46], [5.85, 5.46, 0xc9cac4], [5.9, 5.4], [h, 5.4, roofOf(0xb9bab5)], [h + 0.9, 1.2], [h + 1, 0]], 0xc9cac4, 32);
    b.railing(Array.from({ length: 17 }, (_, i): P => [X + Math.cos(i * Math.PI / 8) * 5.2, y + h, z + Math.sin(i * Math.PI / 8) * 5.2]), 1.1, 2, RAIL, 0.045);
    // Stairs that wind up the side
    for (let i = 0; i < 26; i++) { const a = i * 0.075 + 0.4, q = (r: number, t: number): P => [X + Math.cos(t) * r, y + 0.3 + i * h / 26, z + Math.sin(t) * r]; b.quad(q(5.45, a), q(6.3, a), q(6.3, a + 0.08), q(5.45, a + 0.08), FRAME); if (i % 3 === 0) b.rod(q(6.3, a), [q(6.3, a)[0], y + 1.4 + i * h / 26, q(6.3, a)[2]], 0.035, RAIL, 4); }
    b.box(X, z - 5.45, 0.9, y + 4, y + 5.6, 0.06, RED, undefined, 0); b.rod([X, y + 0.8, z + 5.2], [X, y + 0.8, z + 10], 0.22, YELLOW, 10); b.lathe('z', [X, y + 0.8, z + 7.5], [[-0.12, 0.22], [-0.1, 0.42], [0.1, 0.42], [0.12, 0.22]], FRAME, 12); b.rod([X, y + 0.9, z + 7.5], [X, y + 1.6, z + 7.5], 0.05, FRAME, 5); b.lathe('y', [X, y + 1.6, z + 7.5], [[0, 0.32], [0.06, 0.32]], RED, 12);
  }
  b.rod([x - 13.5, y + 0.8, z + 10], [x + 18, y + 0.8, z + 10], 0.22, YELLOW, 10); b.box(x + 18, z + 10, 1.4, y, y + 2.2, 1.1, 0x5f7f6c);
}
/** A radar on its tower: white ball, or a turning net seen at rest. */
function radarTower(b: Shape, x: number, y: number, z: number) {
  b.lattice([x, y - 0.5, z], 14.5, 3, 2.4, 5, 0.16, STEEL); b.box(x, z, 3.4, y + 14, y + 14.5, 3.4, FRAME); b.railing([[x - 3.4, y + 14.5, z - 3.4], [x + 3.4, y + 14.5, z - 3.4], [x + 3.4, y + 14.5, z + 3.4], [x - 3.4, y + 14.5, z + 3.4], [x - 3.4, y + 14.5, z - 3.4]], 1.1, 1.7, RAIL, 0.045);
  // A dome of faceted panels
  const n = 20, r = 3.6; for (let i = 0; i < 9; i++) for (let k = 0; k < n; k++) { const p = (a: number, c: number): P => { const t = -0.9 + a * (Math.PI / 2 + 0.9) / 9; return [x + Math.cos(t) * r * Math.cos(c * Math.PI * 2 / n), y + 17.4 + Math.sin(t) * r, z - Math.cos(t) * r * Math.sin(c * Math.PI * 2 / n)]; }; b.quad(p(i, k), p(i, k + 1), p(i + 1, k + 1), p(i + 1, k), (i + k) % 2 ? 0xe4e6e4 : 0xdadddb); }
  for (const s of [-0.3, 0.3]) b.rod([x + 3.1, y, z + s], [x + 2.6, y + 14.5, z + s], 0.05, RAIL, 5); for (let k = 0; k < 28; k++) b.rod([x + 3.1 - k * 0.0178, y + 0.5 + k * 0.5, z - 0.3], [x + 3.1 - k * 0.0178, y + 0.5 + k * 0.5, z + 0.3], 0.035, RAIL, 4);
  office(b, x - 9, z, 4, 3, y, 3.4, 1, WALL, { units: 1, door: false });
}
/** A shelter of concrete under earth and grass, with a sliding steel door. */
function shelter(b: Shape, x: number, y: number, z: number) {
  const n = 18, W = 13, green = region.winter ? [0xdfe4ec, 0xd3daea] : [0x5d7440, 0x546b3f, 0x66753f], arc = (k: number, r: number, h: number): [number, number] => { const a = Math.PI * k / n; return [-Math.cos(a) * r, y + Math.sin(a) ** 0.8 * h]; };
  for (let k = 0; k < n; k++) {
    const p = (i: number, X: number, r: number, h: number): P => { const [q, up] = arc(i, r, h); return [X, up - 0.3, z + q]; };
    for (let i = 0; i < 6; i++) b.quad(p(k, x - W + i * W / 3, 15 - i * 0.2, 9.6 - i * 0.25), p(k, x - W + (i + 1) * W / 3, 14.8 - i * 0.2, 9.35 - i * 0.25), p(k + 1, x - W + (i + 1) * W / 3, 14.8 - i * 0.2, 9.35 - i * 0.25), p(k + 1, x - W + i * W / 3, 15 - i * 0.2, 9.6 - i * 0.25), green[(k * 3 + i * 5) % green.length]);
    b.quad(p(k, x + W, 13.8, 8.1), p(k, x + W + 8, 9, 0.2), p(k + 1, x + W + 8, 9, 0.2), p(k + 1, x + W, 13.8, 8.1), green[k % green.length]);
    b.quad(p(k, x - W, 15, 9.6), p(k + 1, x - W, 15, 9.6), p(k + 1, x - W - 0.4, 10.4, 7), p(k, x - W - 0.4, 10.4, 7), CONCRETE); b.quad(p(k, x - W - 0.4, 10.4, 7), p(k + 1, x - W - 0.4, 10.4, 7), p(k + 1, x - W + 1.4, 10.2, 6.8), p(k, x - W + 1.4, 10.2, 6.8), 0x7f7d76);
    b.quad([x - W + 1.4, y - 0.3, p(k, 0, 10.2, 6.8)[2]], p(k, x - W + 1.4, 10.2, 6.8), p(k + 1, x - W + 1.4, 10.2, 6.8), [x - W + 1.4, y - 0.3, p(k + 1, 0, 10.2, 6.8)[2]], k % 2 ? 0x5d6a5c : 0x586557);
  }
  for (let k = -4; k <= 4; k++) b.box(x - W + 1.3, z + k * 2, 0.1, y, y + 6.4 * Math.sqrt(Math.max(0.05, 1 - (k * 2 / 10.4) ** 2)), 0.12, FRAME, undefined, 0); b.box(x - W + 1.2, z, 0.12, y, y + 2.3, 0.6, DARK, undefined, 0); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.box(x - W - 0.45, z + s * 11.6, 0.05, y + k * 0.6, y + 0.3 + k * 0.6, 0.6, YELLOW, undefined, 0);
  b.quad([x - W - 40, y + 0.26 * THIN, z - 6], [x - W - 40, y + 0.26 * THIN, z + 6], [x - W + 1.4, y + 0.26 * THIN, z + 9], [x - W + 1.4, y + 0.26 * THIN, z - 9], 0x565962); b.lathe('y', [x + 4, y + 8.4, z + 2], [[0, 0.5], [1.4, 0.5, DARK], [1.5, 0.8], [1.8, 0.7], [1.9, 0]], CONCRETE, 12);
}
function windsock(b: Shape, x: number, y: number, z: number) {
  b.lathe('y', [x, y, z], [[0, 0.5, CONCRETE], [0.3, 0.5, WHITE], [0.3, 0.14], [7.5, 0.08], [7.6, 0]], WHITE, 10);
  b.through(placed(x, y + 7.2, z, 0.18, 2.4), () => b.lathe('z', [0, 0, 0], [[0.1, 0.62, 0xe0692f], [0.95, 0.56, WHITE], [1.8, 0.5, 0xe0692f], [2.65, 0.43, WHITE], [3.5, 0.36, 0xe0692f], [4.3, 0.3]], WHITE, 14));
}

let parked: THREE.Group | null = null;
/** Two jets of the squadron on the apron, wheels down. Made once and used again in every region. */
function squadron() {
  if (!parked) {
    parked = new THREE.Group();
    for (const [x, z, turn] of JETS) { const j = new Gripen(); j.update(1, false, 0); j.group.position.set(x, 2.45, z); j.group.rotation.y = turn; parked.add(j.group); j.group.userData.jet = j; }
    parked.userData.keep = true;
  }
  for (const g of parked.children) (g.userData.jet as Gripen).wear(home());
  parked.position.y = FIELD.elevation;
  return parked;
}
const CHARRED = new THREE.MeshLambertMaterial({ color: 0x2b2724, vertexColors: true, side: THREE.DoubleSide });
/** Which of the parked jets have burnt out: black, collapsed and lying on the ground. */
export function burnJets(burnt: boolean[]) {
  (parked?.children ?? []).forEach((g, i) => {
    const now = !!burnt[i];
    if (!!g.userData.burnt === now) return;
    g.userData.burnt = now;
    (g.userData.jet as Gripen).update(now ? 0 : 1, false, 0);
    g.scale.y = now ? 0.6 : 1; g.position.y = now ? 0.75 : 2.45; g.rotation.z = now ? 0.05 : 0;
    g.traverse(c => { if (!(c instanceof THREE.Mesh)) return; if (now) { c.userData.own = c.material; c.material = CHARRED; } else if (c.userData.own) { c.material = c.userData.own; c.userData.own = null; } });
  });
}
const LAMPS = { go: 0x59e08a, slow: 0xffb43c, stop: 0xff4a3a } as const;
/** Three lamps on a post at the end of your place, one above the other as at a crossing, and high enough to stand clear of the marks on the head-up display. */
function stopLamps(y: number) {
  const group = new THREE.Group(), post = new Shape(), { lamps: x, z } = PLACE;
  post.box(x, z, 0.6, y, y + 0.4, 0.6, CONCRETE); post.rod([x, y, z], [x, y + 4.9, z], 0.11, STEEL, 8); post.box(x, z, 0.16, y + 4.7, y + 9, 0.8, DARK);
  group.add(post.mesh());
  group.userData.bulbs = (['stop', 'slow', 'go'] as const).map((k, i) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 14).scale(0.25, 1, 1), new THREE.MeshBasicMaterial()); m.position.set(x - 0.17, y + 8.2 - i * 1.35, z); m.name = k; group.add(m); return m; });
  group.name = 'stop lamps';
  return group;
}
/** Light one of them, or none. */
export function signal(field: THREE.Object3D, on: keyof typeof LAMPS | null) {
  for (const m of (field.getObjectByName('stop lamps')?.userData.bulbs ?? []) as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]) m.material.color.setHex(m.name === on ? LAMPS[on] : 0x14181a);
}

/** Runway, markings, lights and the buildings of the base. The buildings are a child of their own, so they can be left out from far away. */
export function buildAirfield() {
  const y = FIELD.elevation, ground = new Shape(), b = new Shape();
  pavement(ground, y);
  for (let i = 0; i < 4; i++) hangar(b, 390, y, 320 + i * 120, [0.75, 0, 0.45, 0][i], i);
  tower(b, 300, y, 150);
  office(b, 345, 90, 22, 11, y, 8.4, 2, WALL, { units: 4 }); office(b, 395, 95, 12, 16, y, 11.6, 3, 0xc4b79a, { units: 3 });
  // Fire station: three tall doors, one engine outside
  b.box(232, 150, 20, y - 1, y + 7, 10, 0xa65b45, roofOf(ROOF), 0); b.box(232, 150, 20.3, y + 6.6, y + 7.5, 10.3, WHITE, undefined, 0); b.box(248, 143, 2.6, y, y + 13, 2.6, 0xa65b45, roofOf(ROOF), 0); b.panes([245.4, 140.35], [250.6, 140.35], y + 9.5, y + 11.8, 2, GLASS, 0.6);
  for (let k = 0; k < 3; k++) { const x = 218.5 + k * 11; b.box(x, 160.1, 4, y, y + 5, 0.1, k === 1 ? DARK : 0xd9d5c8, undefined, 0); if (k !== 1) for (let j = 0; j < 6; j++) b.box(x, 160.22, 4, y + 0.7 + j * 0.75, y + 0.76 + j * 0.75, 0.03, FRAME, undefined, 0); b.panes([x - 3.8, 160.27], [x + 3.8, 160.27], y + 3.4, y + 4.1, k === 1 ? 0 : 5, GLASS, 0.75); }
  for (const [x, z, turn, what] of LORRIES) lorry(b, x, y, z, turn, what);
  fuel(b, 398, y, 170); radarTower(b, 405, y, 40); for (const z of [860, 930, 1000]) shelter(b, 235, y, z); windsock(b, 62, y, 1040); windsock(b, 62, y, -1040);
  // Everyday things around the apron: lorries, trolleys, ladders, blast walls, light masts
  for (const [x, z] of [[308, 352], [308, 422], [330, 560], [334, 566]]) { b.box(x, z, 0.9, y + 0.7, y + 1.8, 1.4, YELLOW); for (const s of [-1, 1]) for (const q of [-0.9, 0.9]) b.drum('x', [x + s * 0.85, y + 0.62, z + q], -0.1, 0.1, 0.33, DARK, 12); b.rod([x, y + 0.7, z - 1.4], [x, y + 0.7, z - 2.6], 0.05, FRAME, 5); for (let k = 0; k < 4; k++) b.box(x + 0.91, z, 0.01, y + 0.95 + k * 0.18, y + 1.03 + k * 0.18, 0.9, DARK, undefined, 0); }
  for (const z of [395, 465, 535, 605, 675]) { b.through(placed(322, y, z), () => { for (let k = 0; k < 5; k++) { b.box(0, -7.2 + k * 3.6, 0.35, 0, 2.6, 1.75, k % 2 ? 0x8f8d86 : CONCRETE); b.box(0, -7.2 + k * 3.6, 0.9, 0, 0.5, 1.75, 0x85837c); } }); }
  for (const z of [262, 535, 738]) { const x = 184; b.lathe('y', [x, y, z], [[0, 0.7, CONCRETE], [0.6, 0.7, STEEL], [0.6, 0.3], [19, 0.16]], STEEL, 12); b.box(x, z, 0.5, y + 19, y + 19.3, 2.2, FRAME); for (let k = 0; k < 4; k++) lamp(b, x + 0.4, y + 19.7, z - 1.6 + k * 1.05, 0.45); }
  for (const [x, z] of CARS.map(x => [x, CARS_Z])) { b.box(x, z, 0.95, y + 0.35, y + 0.95, 2.2, [0x7a2f2a, 0x2f5a7a, 0xb9c0c4][(x + z) % 3]); b.box(x, z + 0.2, 0.82, y + 0.95, y + 1.5, 1.2, GLASS, [0x7a2f2a, 0x2f5a7a, 0xb9c0c4][(x + z) % 3]); for (const s of [-1, 1]) for (const q of [-1.35, 1.35]) b.drum('x', [x + s * 0.85, y + 0.33, z + q], -0.1, 0.1, 0.33, DARK, 12); }
  b.quad([322, y + 0.24 * THIN, 52], [322, y + 0.24 * THIN, 72], [372, y + 0.24 * THIN, 72], [372, y + 0.24 * THIN, 52], 0x4d5057);
  // Fence along the landward side
  for (let z = 20; z < 800; z += 4) { b.rod([431, y - 0.5, z], [431, y + 2.4, z], 0.05, RAIL, 4); b.rod([431, y + 2.4, z], [431.4, y + 2.8, z], 0.04, RAIL, 3); } for (const h of [0.2, 0.7, 1.2, 1.7, 2.2]) b.quad([431, y + h, 20], [431, y + h, 800], [431, y + h + 0.05, 800], [431, y + h + 0.05, 20], RAIL);
  const group = new THREE.Group(), buildings = b.mesh();
  group.add(ground.mesh(), buildings, squadron());
  group.userData.near = [buildings, group.children[2]];
  group.add(stopLamps(y));
  return group;
}

/** An invented power station: two cooling towers, a turbine hall and two chimneys. */
export function buildStation() {
  const b = new Shape(), group = new THREE.Group();
  const box = (x: number, z: number, w: number, y0: number, y1: number, d: number, wall: Paint, roof: Paint = wall) => b.box(x, z, w, y0, y1, d, wall, roof, 0);
  // Yard on foundations that reach into any slope
  box(5, 25, 135, -12, 0.35, 122, 0x6d6a60, 0x6a6c68); for (const [x, z, w, d] of [[-45, 0, 4, 120], [45, 78, 90, 4], [82, 0, 4, 80]]) b.quad([x - w, 0.45, z - d], [x - w, 0.45, z + d], [x + w, 0.45, z + d], [x + w, 0.45, z - d], 0x4d5057);
  // Cooling towers: a curved shell with fine ribs, standing on slanted legs over a basin
  for (const z of [-55, 45]) {
    const n = 48, r = (h: number) => 26 * Math.sqrt(1 + ((h - 66) / (h > 66 ? 62 : 54)) ** 2), at = (k: number, h: number, o = 0): P => { const a = k / n * Math.PI * 2; return [-95 + Math.sin(a) * (r(h) + o), h, z + Math.cos(a) * (r(h) + o)]; }, hs = [8, 16, 26, 36, 46, 56, 66, 75, 84, 92];
    for (let k = 0; k < n; k++) {
      for (let i = 1; i < hs.length; i++) { b.quad(at(k, hs[i - 1]), at(k + 1, hs[i - 1]), at(k + 1, hs[i]), at(k, hs[i]), [0xaeaaa0, 0xb2aea4, 0xaaa69c][(k * 5 + i * 3) % 3]); if (i > 5) b.quad(at(k + 1, hs[i - 1], -0.8), at(k, hs[i - 1], -0.8), at(k, hs[i], -0.8), at(k + 1, hs[i], -0.8), 0x8d8a82); if (k % 2 === 0) b.quad(at(k - 0.06, hs[i - 1], 0.25), at(k + 0.06, hs[i - 1], 0.25), at(k + 0.06, hs[i], 0.25), at(k - 0.06, hs[i], 0.25), 0x9d9a92); }
      b.quad(at(k, 92), at(k + 1, 92), at(k + 1, 92, -0.8), at(k, 92, -0.8), 0x9d9a92); for (const [h0, h1] of [[82, 85.5], [88.5, 92]]) b.quad(at(k, h0, 0.12), at(k + 1, h0, 0.12), at(k + 1, h1, 0.12), at(k, h1, 0.12), k % 4 < 2 ? 0xb0503c : 0xd9d5c8);
      const foot = (q: number): P => { const a = q / n * Math.PI * 2; return [-95 + Math.sin(a) * 41, 0, z + Math.cos(a) * 41]; }; if (k % 2) { b.rod(foot(k), at(k - 1, 8.1), 0.45, 0x8f8c84, 6); b.rod(foot(k), at(k + 1, 8.1), 0.45, 0x8f8c84, 6); }
      b.quad(foot(k), foot(k + 1), [foot(k + 1)[0], 1.6, foot(k + 1)[2]], [foot(k)[0], 1.6, foot(k)[2]], 0x8f8c84);
    }
    b.lathe('y', [-95, 0, z], [[-12, 41.5, 0x85827a], [1.2, 41.5, 0x3d5a60], [1.25, 0]], 0x85827a, 40);
    for (let k = 0; k < 40; k++) { const h = 9 + k * 2.05; b.rod(at(12, h, 0.35), at(12, h + 2.05, 0.35), 0.12, FRAME, 4); }
  }
  // Turbine hall: cladding in bays, tall window strips, gates, roof lights and vents
  const clad: Paint = ([x, , z]) => [0x8d8f93, 0x878a8f, 0x93959a][Math.abs(Math.round(x / 9) * 7 + Math.round(z / 9) * 5) % 3];
  const hall = (x: number, z: number, w: number, h: number, d: number, wall: Paint, roof: number, trim: number) => {
    const nx = Math.round(w / 9), nz = Math.round(d / 9);
    for (const s of [-1, 1]) { for (let i = 0; i < nz; i++) { const z0 = z - d / 2 + i * d / nz, z1 = z0 + d / nz, X = x + s * w / 2; b.quad([X, -3, s > 0 ? z1 : z0], [X, -3, s > 0 ? z0 : z1], [X, h, s > 0 ? z0 : z1], [X, h, s > 0 ? z1 : z0], wall); box(X, z0, 0.35, -3, h, 0.4, trim); b.panes([X + s * 0.06, z0 + 1.2], [X + s * 0.06, z1 - 1.2], h * 0.34, h * 0.78, 3, 0x46606b, 0.82); for (const t of [0.45, 0.56, 0.67]) box(X + s * 0.08, (z0 + z1) / 2, 0.05, h * t, h * t + 0.25, (z1 - z0) / 2 - 1.1, trim); }
      for (let i = 0; i < nx; i++) { const x0 = x - w / 2 + i * w / nx, x1 = x0 + w / nx, Z = z + s * d / 2; b.quad([s > 0 ? x0 : x1, -3, Z], [s > 0 ? x1 : x0, -3, Z], [s > 0 ? x1 : x0, h, Z], [s > 0 ? x0 : x1, h, Z], wall); box(x0, Z, 0.4, -3, h, 0.35, trim); b.panes([x0 + 1, Z + s * 0.06], [x1 - 1, Z + s * 0.06], h * 0.5, h * 0.82, 3, 0x46606b, 0.8); }
      box(x + s * w / 2, z, 0.5, h - 1, h + 1.2, d / 2 + 0.5, trim); box(x, z + s * d / 2, w / 2, h - 1, h + 1.2, 0.5, trim); }
    b.quad([x - w / 2, h, z - d / 2], [x - w / 2, h, z + d / 2], [x + w / 2, h, z + d / 2], [x + w / 2, h, z - d / 2], roof);
  };
  hall(25, 0, 46, 38, 130, clad, 0x565d66, 0x6b6e74); hall(62, 0, 28, 24, 110, 0x7b6a5c, 0x474d55, 0x655649);
  for (let k = 0; k < 7; k++) { const z = -54 + k * 18; box(25, z, 16, 38, 40, 3, 0x7b7f85, 0x9fb4bd); for (const x of [8, 42]) b.lathe('y', [x, 38, z + 8], [[0, 1.3, 0xa9b0b3], [2, 1.3, DARK], [2.1, 1.9, 0xa9b0b3], [2.7, 1.8], [3.2, 0]], 0xa9b0b3, 14); }
  for (let k = 0; k < 5; k++) { box(62, -44 + k * 22, 5, 24, 27.5, 4, 0x8a8f93, 0x6b6e74); b.drum('y', [62, 27.5, -44 + k * 22], 0, 0.6, 2.6, DARK, 18); }
  for (const z of [-40, 0, 40]) { box(76.2, z, 0.2, 0.3, 8, 4, 0x5f7f6c); for (let k = 0; k < 7; k++) box(76.45, z, 0.05, 1.2 + k, 1.3 + k, 4, FRAME); lamp(b, 76.6, 9, z, 0.4); }
  // Flue ducts to the chimneys, filter houses on legs
  for (const z of [-30, 30]) {
    box(83.5, z, 6.5, 8, 19, 9, 0x8f9498, 0x6f757a); for (const [x, q] of [[78, -8], [89, -8], [78, 8], [89, 8]]) box(x, z + q, 0.5, -3, 8, 0.5, FRAME); for (const q of [-5, 0, 5]) b.quad([80, 8, z + q - 2.2], [87, 8, z + q - 2.2], [84, 4, z + q], [83, 4, z + q], 0x7b8084);
    b.railing([[77, 19, z - 9], [90, 19, z - 9], [90, 19, z + 9], [77, 19, z + 9], [77, 19, z - 9]], 1.2, 2.6, YELLOW, 0.05);
    const bands: [number, number, number?][] = [[-12, 6.2, 0xc9c3b6]]; for (let k = 0; k < 10; k++) bands.push([k * 10, 6 - k * 0.2, k > 4 ? (k % 2 ? 0xb0503c : 0xd9d5c8) : 0xc9c3b6]); bands.push([100, 4, DARK], [100, 3.3], [90, 3.2], [90, 0]); b.lathe('y', [95, 0, z], bands, 0xc9c3b6, 28);
    for (const h of [58, 94]) { b.lathe('y', [95, h, z], [[0, 4.6], [0.1, 6.4], [0.3, 6.4], [0.3, 4.6]], FRAME, 24); b.railing(Array.from({ length: 17 }, (_, i): P => [95 + Math.cos(i * Math.PI / 8) * 6.2, h + 0.3, z + Math.sin(i * Math.PI / 8) * 6.2]), 1.2, 2.5, RAIL, 0.05); for (let k = 0; k < 4; k++) b.drum('y', [95 + Math.cos(k * Math.PI / 2) * 6.3, h + 1.5, z + Math.sin(k * Math.PI / 2) * 6.3], 0, 0.7, 0.3, RED, 8); }
    for (let k = 0; k < 47; k++) { const h = 1 + k * 2, r = 6.3 - h * 0.02; b.rod([95 + r, h, z], [95 + r - 0.04, h + 2, z], 0.09, FRAME, 4); }
  }
  // Transformers with fins, bushings and oil tanks between fire walls
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    const x = -20 + i * 24, z = 95 + j * 18; box(x, z, 5.5, 0.35, 0.8, 4.6, 0x8f8c84); b.box(x, z, 3.4, 0.8, 5.4, 2.1, 0x6f7b84, 0x7f8b94); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) b.box(x - 2.8 + k * 0.7, z + s * 2.75, 0.07, 1.4, 4.9, 0.6, 0x626e77, undefined, 0);
    b.drum('x', [x, 6.9, z + 1.2], -2.4, 2.4, 0.65, 0x7f8b94, 16); for (const s of [-1.6, 1.6]) box(x + s, z + 1.2, 0.12, 5.4, 6.4, 0.12, FRAME);
    for (const s of [-2.2, 0, 2.2]) { b.lathe('y', [x + s, 5.4, z - 0.8], [[0, 0.32, 0x8a5a44], ...Array.from({ length: 10 }, (_, k): [number, number] => [0.2 + k * 0.28, k % 2 ? 0.2 : 0.36]), [3.1, 0.1]], 0x8a5a44, 12); }
    if (i < 3) box(x + 12, z, 0.35, 0.35, 7.6, 5.6, CONCRETE);
  }
  // Switchyard gantries and the first pylons, with sagging wires
  const wire = (a: P, c: P, sag: number) => { for (let k = 0; k < 8; k++) { const p = (t: number): P => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (c[2] - a[2]) * t]; b.rod(p(k / 8), p((k + 1) / 8), 0.06, DARK, 3); } };
  for (const z of [86, 122, 140]) { for (const x of [-30, 16, 62]) b.lattice([x, 0, z], 15, 1, 0.6, 6, 0.12, STEEL); b.through(placed(-30, 15, z, 0, 0, -Math.PI / 2), () => b.lattice([0, 0, 0], 92, 0.7, 0.7, 26, 0.1, STEEL)); }
  for (let k = 0; k < 9; k++) { const x = -25 + k * 10.2; for (const [z0, z1] of [[86, 122], [122, 140]]) wire([x, 13.6, z0], [x, 13.6, z1], 1.2); for (const z of [86, 140]) b.lathe('y', [x, 13.6, z], Array.from({ length: 8 }, (_, i): [number, number] => [i * 0.18, i % 2 ? 0.12 : 0.26]), 0x5f7f6c, 8); }
  for (const x of [-32, 72]) { b.lattice([x, 0, 134], 34, 3.4, 0.7, 9, 0.18, STEEL); for (const h of [22, 27, 32]) { const w = h === 27 ? 9 : 6.5; for (const s of [-1, 1]) { b.rod([x, 0 + h + 1.4, 134], [x + s * w, h, 134], 0.14, STEEL, 5); b.rod([x, h, 134], [x + s * w, h, 134], 0.14, STEEL, 5); b.lathe('y', [x + s * w, h - 2, 134], Array.from({ length: 10 }, (_, i): [number, number] => [i * 0.2, i % 2 ? 0.12 : 0.28]), 0x5f7f6c, 8); } } }
  // Offices, water tanks, pipe bridge, coal store with its conveyor
  office(b, -20, -78, 17, 8, 0.35, 11, 3, WALL, { units: 3 }); office(b, -14, 62, 8, 6, 0.35, 7, 2, 0xa65b45, { units: 1 });
  for (const [x, z] of [[-30, -45], [-30, -28]]) { b.lathe('y', [x, 0.3, z], [[0, 6.5, 0xc9cac4], [4, 6.5, 0x9a9c98], [4.2, 6.6, 0xc9cac4], [4.3, 6.5], [11, 6.5, 0xb9bab5], [12.4, 1], [12.5, 0]], 0xc9cac4, 32); b.railing(Array.from({ length: 17 }, (_, i): P => [x + Math.cos(i * Math.PI / 8) * 6.3, 11.3, z + Math.sin(i * Math.PI / 8) * 6.3]), 1.1, 2.5, RAIL, 0.05); }
  for (const h of [9, 10.4]) for (const q of [-1, 0, 1]) b.rod([-56, h, 5 + q * 1.1], [2, h, 5 + q * 1.1], 0.42, q ? 0xa9aeb0 : 0x5f7f6c, 10); for (const x of [-52, -36, -20, -6]) { for (const q of [-2, 2]) box(x, 5 + q, 0.25, 0, 11.2, 0.25, FRAME); for (const h of [8.4, 9.8]) box(x, 5, 0.25, h, h + 0.3, 2.2, FRAME); }
  b.lathe('y', [50, 0.3, -80], [[0, 15], [4, 10.5], [8, 5], [10, 1], [10.2, 0]], 0x25272a, 22); b.rod([50, 13, -80], [32, 34, -62], 1.5, 0x8f9498, 8); for (const t of [0.05, 0.4, 0.75]) box(50 - 18 * t, -80 + 18 * t, 0.4, 0, 12 + 21 * t, 0.4, FRAME);
  for (const [x, z, turn, what] of STATION_LORRIES) lorry(b, x, 0.45, z, turn, what);
  group.add(b.mesh());
  return group;
}
