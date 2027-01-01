import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import type { JetDamage } from './jetDamage';
import { largeDamage } from './largeDamage';
import { hatch, lamp } from './kit';
import { type P, type Paint, Shape, curve, placed } from './shape';

const HULL = 0x6d7880, HULL2 = 0x5c666e, DECK = 0x4c5358, HOUSE = 0x8b959b, DARK = 0x23282c, RED = 0x6e3a33, GLASS = 0x26343a, FOAM = 0xc9d8dc, BLACK = 0x1b1e21, ORANGE = 0xd9773a, WHITE = 0xdfe4e4, RAIL = 0xaeb6ba, YELLOW = 0xd8b34a, WIRE = 0x3a3f42;

type Deck = (z: number) => { w: number; y: number };
/** Hull from the bow at -Z: rows of [z, half width at the deck, half width at the water, deck height]. Returns the edge of the deck. */
function hull(b: Shape, rows: [number, number, number, number][], y: number, light = HULL, dark = HULL2, line = 0xc3c9c9): Deck {
  const at = curve(rows), z0 = rows[0][0], z1 = rows[rows.length - 1][0], long = z1 - z0, n = Math.min(64, Math.max(20, Math.round(long / 2.4)));
  // More stations near the bow, where the shape turns fastest
  const zs = Array.from({ length: n + 1 }, (_, i) => z0 + long * (i / n) ** 1.25);
  const ring = (z: number, s: number): P[] => {
    const [w, q, h] = at(z), wall = (t: number): P => [s * (q + (w - q) * (t < 0.6 ? t * 0.72 : 0.432 + (t - 0.6) * 1.42)), y + 0.95 + (h - 0.95) * t, z];
    return [[s * q * 0.35, y - 4, z], [s * q * 0.86, y - 3.2, z], [s * q, y - 1.2, z], [s * q, y + 0.6, z], [s * q, y + 0.95, z], wall(0.33), wall(0.66), wall(1)];
  };
  const hues = [RED, RED, RED, line], sheets = [light, light, dark];
  for (let i = 1; i < zs.length; i++) for (const s of [-1, 1]) {
    const a = ring(zs[i - 1], s), c = ring(zs[i], s);
    for (let k = 1; k < a.length; k++) { const hue = hues[k - 1] ?? sheets[(Math.floor(i / 3) * 5 + k * 7) % 3]; if (s > 0) b.quad(a[k - 1], a[k], c[k], c[k - 1], hue); else b.quad(a[k - 1], c[k - 1], c[k], a[k], hue); }
    // A low wall around the deck
    const d0 = a[7], d1 = c[7]; b.quad(d0, [d0[0], d0[1] + 0.22, d0[2]], [d1[0], d1[1] + 0.22, d1[2]], d1, dark);
    if (s > 0) b.quad([-d0[0], d0[1], d0[2]], [-d1[0], d1[1], d1[2]], d1, d0, i % 4 ? DECK : 0x485054);
  }
  const l = ring(z1, -1), r = ring(z1, 1);
  for (let k = 1; k < l.length; k++) b.quad(l[k - 1], r[k - 1], r[k], l[k], k < 4 ? RED : dark);
  return z => { const [w, , h] = at(z); return { w, y: y + h }; };
}
/** Rails along both edges of the deck. */
function rails(b: Shape, deck: Deck, z0: number, z1: number, every = 2.2, high = 1.1) {
  const n = Math.max(2, Math.round((z1 - z0) / 5));
  for (const s of [-1, 1]) b.railing(Array.from({ length: n + 1 }, (_, i): P => { const z = z0 + (z1 - z0) * i / n, d = deck(z); return [s * (d.w - 0.12), d.y + 0.1, z]; }), high, every, RAIL);
}
/** A deckhouse: walls, a ledge at every floor, rows of windows, doors and a railed roof. */
function house(b: Shape, x: number, z: number, w: number, y0: number, y1: number, d: number, floors: number, wall: Paint, roof: number, { glass = GLASS, rail = true, gap = 2.2, front = true } = {}) {
  b.box(x, z, w, y0, y1, d, wall, roof);
  const h = (y1 - y0) / floors;
  for (let f = 0; f < floors; f++) {
    const y = y0 + f * h, a = y + h * 0.5, c = y + h * 0.76, o = 0.03;
    if (f) b.box(x, z, w + 0.16, y - 0.07, y + 0.05, d + 0.16, RAIL, RAIL, 0);
    for (const s of [-1, 1]) {
      b.panes([x + s * (w + o), z - d + 0.5], [x + s * (w + o), z + d - 0.5], a, c, Math.max(1, Math.round(d * 2 / gap)), glass, 0.42);
      if (front) b.panes([x - w + 0.5, z + s * (d + o)], [x + w - 0.5, z + s * (d + o)], a, c, Math.max(1, Math.round(w * 2 / gap)), glass, 0.42);
    }
    b.box(x + w + 0.02, z + d * 0.35, 0.03, y + 0.1, y + Math.min(2.1, h * 0.8), 0.42, DARK, DARK, 0); b.box(x - w - 0.02, z - d * 0.35, 0.03, y + 0.1, y + Math.min(2.1, h * 0.8), 0.42, DARK, DARK, 0);
  }
  if (rail) b.railing([[x - w, y1, z - d], [x + w, y1, z - d], [x + w, y1, z + d], [x - w, y1, z + d], [x - w, y1, z - d]], 1.1, 2, RAIL);
}
/** A bridge front: a band of tall panes, wrapped around the corners. */
function lookout(b: Shape, x: number, z: number, w: number, d: number, y0: number, y1: number, n: number) {
  b.panes([x - w - 0.03, z - d - 0.04], [x + w + 0.03, z - d - 0.04], y0, y1, n, GLASS, 0.86);
  for (const s of [-1, 1]) b.panes([x + s * (w + 0.04), z - d], [x + s * (w + 0.04), z + d * 0.6], y0, y1, Math.max(2, Math.round(d * 1.1)), GLASS, 0.8);
}
/** A covered lifeboat hanging from its two arms. */
function lifeboat(b: Shape, x: number, y: number, z: number, long = 6) {
  const h = long / 2, s = Math.sign(x) || 1;
  b.skin([[z - h, 0.1, y + 0.5, y + 0.1, 2.4], [z - h * 0.6, 0.95, y + 1.3, y - 0.8, 2.4], [z + h * 0.6, 0.95, y + 1.3, y - 0.8, 2.4], [z + h, 0.2, y + 0.6, y - 0.1, 2.4]], [ORANGE, 0xc9632c], { sides: 14, steps: 3, x });
  for (const e of [-0.55, 0.55]) { b.rod([x - s * 1.3, y - 1.2, z + e * h], [x - s * 1.1, y + 2, z + e * h], 0.12, WHITE, 6); b.rod([x - s * 1.1, y + 2, z + e * h], [x, y + 2.1, z + e * h], 0.1, WHITE, 6); b.rod([x, y + 2.1, z + e * h], [x, y + 1.2, z + e * h], 0.03, WIRE, 4); }
  for (const e of [-0.4, 0, 0.4]) b.box(x + s * 0.88, z + e * h, 0.05, y + 0.5, y + 0.8, 0.22, GLASS);
}
/** A ship's radar: a bar on its motor. */
function scanner(b: Shape, x: number, y: number, z: number, w = 1.4) { b.drum('y', [x, y, z], 0, 0.4, 0.2, WHITE, 10); b.box(x, z, w, y + 0.42, y + 0.66, 0.12, WHITE, RAIL); }
const dome = (b: Shape, x: number, y: number, z: number, r: number, hex = WHITE) => b.lathe('y', [x, y, z], [[0, r * 0.7], [r * 0.25, r * 0.95], [r * 0.7, r], [r * 1.2, r * 0.82], [r * 1.55, r * 0.45], [r * 1.68, 0]], hex, 18);
/** Winches, bollards and anchor gear on a foredeck or stern. */
function mooring(b: Shape, y: number, z: number, w: number, k = 1) {
  for (const s of [-1, 1]) {
    b.drum('x', [s * w * 0.34, y + 0.7 * k, z], -0.7 * k, 0.7 * k, 0.45 * k, 0x59636a, 14, DARK); for (const e of [-0.75, 0.75]) b.drum('x', [s * w * 0.34 + e * k, y + 0.7 * k, z], -0.05, 0.05, 0.62 * k, DARK, 14); b.box(s * w * 0.34, z, 0.9 * k, y, y + 0.3 * k, 0.6 * k, DARK);
    for (const e of [-0.3, 0.3]) { b.drum('y', [s * w * 0.78, y, z + 2.2 * k + e * k], 0, 0.6 * k, 0.16 * k, DARK, 10); b.drum('y', [s * w * 0.78, y, z + 2.2 * k + e * k], 0.6 * k, 0.68 * k, 0.21 * k, DARK, 10); }
  }
}
/** Anchor at the bow, with its pocket. */
function anchors(b: Shape, deck: Deck, z: number, drop: number, k = 1) { const d = deck(z); for (const s of [-1, 1]) b.through(placed(s * (d.w * 0.93), d.y - drop, z, 0, -s * 0.35, -s * 0.12), () => { b.drum('x', [0, 0, 0], -0.1, 0.12, 0.6 * k, DARK, 14); b.box(s * 0.25, 0, 0.12, -1.2 * k, 0.4 * k, 0.12 * k, 0x33383b); b.box(s * 0.25, 0, 0.14, -1.4 * k, -1.05 * k, 0.75 * k, 0x33383b); }); }
/** A deck crane: column, cab, lattice arm and its wire. */
function crane(b: Shape, x: number, y: number, z: number, high: number, arm: number, k = 1) {
  b.lathe('y', [x, y, z], [[0, 1.15 * k], [high * 0.12, 0.9 * k], [high * 0.8, 0.8 * k], [high * 0.82, 1.2 * k], [high * 0.86, 1.2 * k], [high * 0.86, 0]], YELLOW, 16);
  b.box(x, z, 1.0 * k, y + high * 0.86, y + high, 1.2 * k, YELLOW, 0xbd9a3a); b.box(x + 1.05 * k, z - 0.5 * k, 0.45 * k, y + high * 0.86, y + high * 0.99, 0.7 * k, WHITE); b.box(x + 1.05 * k, z - 1.22 * k, 0.4 * k, y + high * 0.89, y + high * 0.97, 0.03, GLASS);
  const top = y + high * 0.94;
  b.through(placed(x, top, z - 1.1 * k, -Math.PI / 2), () => b.lattice([0, 0, 0], arm, 0.5 * k, 0.2 * k, Math.round(arm / 1.6), 0.09 * k, YELLOW));
  b.rod([x, y + high, z + 0.8 * k], [x, y + high * 1.16, z], 0.12 * k, YELLOW, 6); b.rod([x, y + high, z - 0.8 * k], [x, y + high * 1.16, z], 0.12 * k, YELLOW, 6);
  for (const e of [-0.2, 0.2]) b.rod([x + e, y + high * 1.16, z], [x + e, top, z - arm - 0.8 * k], 0.035, WIRE, 4); b.rod([x, top, z - arm - 0.8 * k], [x, top - high * 0.35, z - arm - 0.8 * k], 0.035, WIRE, 4); b.box(x, z - arm - 0.8 * k, 0.25 * k, top - high * 0.35 - 0.6 * k, top - high * 0.35, 0.25 * k, DARK);
}
/** A gun in a faceted turret. */
function gun(b: Shape, x: number, y: number, z: number, k: number, hex = HOUSE) {
  b.drum('y', [x, y, z], 0, 0.35 * k, 1.9 * k, HULL2, 24);
  b.through(placed(x, y + 0.35 * k, z), () => {
    const lo: [number, number][] = [[-1.5, 1.7], [-1.75, 0.4], [-0.9, -2.2], [0.9, -2.2], [1.75, 0.4], [1.5, 1.7]], p = (i: number, up: number): P => { const [u, v] = lo[(i + 6) % 6], s = up ? 0.62 : 1; return [u * k * s, up * k, (v * s + (up ? 0.25 : 0)) * k]; };
    for (let i = 0; i < 6; i++) { b.quad(p(i, 0), p(i, 2.2), p(i + 1, 2.2), p(i + 1, 0), hex); if (i > 1) b.tri(p(0, 2.2), p(i - 1, 2.2), p(i, 2.2), hex); }
    b.lathe('z', [0, 1.05 * k, 0], [[-7.4 * k, 0.07 * k, DARK], [-7.4 * k, 0.14 * k], [-4.5 * k, 0.17 * k], [-4.5 * k, 0.24 * k, HULL2], [-2.2 * k, 0.3 * k], [-1.2 * k, 0.45 * k]], DARK, 12); b.box(0.5 * k, -1.62 * k, 0.16 * k, 1.25 * k, 1.6 * k, 0.05, GLASS);
  });
}
/** A close-in gun: drum, barrels and the white dome of its radar. */
function closeIn(b: Shape, x: number, y: number, z: number, face: number) { b.through(placed(x, y, z, 0, face), () => { b.drum('y', [0, 0, 0], 0, 0.7, 0.8, HULL2, 18); b.box(0, 0.1, 0.65, 0.7, 1.7, 0.7, HOUSE); b.lathe('z', [0, 1.1, 0], [[-2.4, 0.06, DARK], [-2.4, 0.16], [-0.6, 0.2]], DARK, 10); dome(b, 0, 1.7, 0.2, 0.55); }); }
/** A life ring on a wall that faces sideways. */
const ring = (b: Shape, x: number, y: number, z: number) => { for (let k = 0; k < 12; k++) { const p = (n: number, r: number): P => [x, y + Math.cos(n * Math.PI / 6) * r, z + Math.sin(n * Math.PI / 6) * r]; b.quad(p(k, 0.22), p(k + 1, 0.22), p(k + 1, 0.4), p(k, 0.4), k % 3 ? ORANGE : WHITE); } };

/** White water along the hull and behind, lying just above the sea. */
function wake(length: number, width: number, y: number, /** Length of the trail, as a share of what a ship leaves. */ far = 1) {
  const b = new Shape(), n = -length / 2;
  for (const s of [-1, 1]) {
    b.quad([0, y, n - Math.min(3, length / 10)], [s * width * 0.75, y, n + length * 0.3], [s * width * 1.5, y, n + length * 0.8], [s * width * 0.9, y, n + length * 0.5], FOAM);
    b.quad([s * width * 0.6, y, length / 2 - Math.min(4, length / 4)], [s * width * 1.05, y, length / 2 + 25 * far], [s * width * 1.3, y, length / 2 + 110 * far], [s * width * 0.95, y, length / 2 + 70 * far], FOAM);
  }
  b.quad([-width * 0.5, y, length / 2 - Math.min(3, length / 4)], [width * 0.5, y, length / 2 - Math.min(3, length / 4)], [width * 0.25, y, length / 2 + 60 * far], [-width * 0.25, y, length / 2 + 60 * far], FOAM);
  return b.mesh();
}

/** Ships and a submarine made up for this game, not copies of one real class. The origin is the aiming point. */
export class Ship {
  readonly group = new THREE.Group();
  private body: THREE.Mesh;
  private wake: THREE.Mesh | null = null;
  private turning: THREE.Mesh | null = null;
  constructor(what: 'landing' | 'warship' | 'submarine' | 'boat' | 'missileboat' | 'freighter' | 'silent' | 'ferry' | 'trawler' | 'tanker') {
    const b = new Shape();
    const box = b.box.bind(b);
    if (what === 'landing') {
      // 96 m: blunt bow doors, long open deck, bridge far aft
      const y = -6, deck = hull(b, [[-48, 2.5, 1, 9], [-42, 6.5, 4.5, 8.5], [-32, 7.6, 7, 7], [40, 7.6, 7.2, 7], [48, 6.8, 6, 7]], y);
      b.quad([-2.4, y + 9, -48.1], [2.4, y + 9, -48.1], [1, y + 1, -48.1], [-1, y + 1, -48.1], DARK);
      for (const s of [-1, 1]) { b.quad([s * 0.08, y + 8.8, -48.16], [s * 2.25, y + 8.8, -48.16], [s * 0.95, y + 1.2, -48.16], [s * 0.08, y + 1.2, -48.16], HULL); for (const h of [2.6, 4.8, 7]) b.box(s * (0.5 + h * 0.06), -48.2, 0.45 + h * 0.07, y + h, y + h + 0.16, 0.05, HULL2); }
      rails(b, deck, -44, 47); anchors(b, deck, -43, 2.2); mooring(b, deck(-41).y, -41, 5); mooring(b, y + 7, 43.5, 5.5);
      // Vehicle deck with its hatch, coamings and lashed lorries
      box(0, -6, 4.2, y + 7, y + 7.5, 24, DARK, 0x3b4145); for (let z = -28; z <= 16; z += 2.75) box(0, z, 4.1, y + 7.5, y + 7.56, 0.06, HULL2, HULL2, 0); for (const s of [-1, 1]) for (let z = -28; z <= 17; z += 3) box(s * 4.35, z, 0.12, y + 7, y + 7.7, 0.1, HULL2);
      for (const [i, z] of [-24, -14, -4, 6].entries()) {
        const g = i % 2 ? 0x55603f : 0x4d583a;
        box(0, z, 1.3, y + 8.2, y + 8.5, 3.2, 0x30352a); box(0, z + 0.95, 1.4, y + 8.5, y + 9.0, 2.2, g); box(0, z - 2.15, 1.35, y + 8.4, y + 10.1, 0.95, g, 0x434c33); b.panes([-1.2, z - 3.13], [1.2, z - 3.13], y + 9.35, y + 9.9, 2, GLASS, 0.9);
        b.skin([[z - 1.1, 1.36, y + 10.2, y + 8.9, 4], [z + 1, 1.38, y + 10.35, y + 8.9, 4], [z + 3.1, 1.36, y + 10.2, y + 8.9, 4]], i % 2 ? 0x6b6a4a : 0x5c5f40, { sides: 14, steps: 2 });
        for (const s of [-1, 1]) for (const e of [-2.2, 0.9, 2.3]) { b.drum('x', [s * 1.2, y + 8.05, z + e], -0.2, 0.2, 0.55, BLACK, 14, 0x434c33); b.rod([s * 1.4, y + 8.6, z + e], [s * 2.6, y + 7.55, z + e + 0.8], 0.03, WIRE, 4); }
      }
      house(b, 0, 29, 6.4, y + 7, y + 13, 10, 2, HOUSE, DECK); house(b, 0, 26, 5, y + 13, y + 17, 6, 1, HOUSE, DECK, { front: false }); lookout(b, 0, 26, 5, 6, y + 14.6, y + 16, 9);
      for (const s of [-1, 1]) { box(s * 6, 21.5, 1.2, y + 14.2, y + 15.4, 1.1, HOUSE); lifeboat(b, s * 6.9, y + 14.2, 33, 6); closeIn(b, s * 4.4, y + 13, 36.4, Math.PI); ring(b, s * 6.5, y + 9, 23); }
      // Funnel with grilles and two pipes, mast with yards, rocket launchers ahead of the bridge
      b.skin([[32.4, 1.5, y + 19, y + 13, 4], [33.4, 1.85, y + 19, y + 13, 5], [36.8, 1.8, y + 18.6, y + 13, 5], [37.6, 1.4, y + 18.2, y + 13, 4]], HULL2, { sides: 20, steps: 2 }); for (const s of [-1, 1]) { b.drum('y', [s * 0.7, y + 18.4, 35], 0, 1.3, 0.42, DARK, 14); for (let k = 0; k < 5; k++) box(s * 1.84, 35, 0.04, y + 14.5 + k * 0.5, y + 14.75 + k * 0.5, 1, DARK); }
      b.lattice([0, y + 17, 27], 9, 0.8, 0.25, 6, 0.08, HULL2); scanner(b, 0, y + 23.1, 26, 1.9); box(0, 26.2, 0.6, y + 22.9, y + 23.1, 0.9, HULL2); b.rod([-2.6, y + 24.5, 27], [2.6, y + 24.5, 27], 0.05, DARK, 5); for (const s of [-1, 1]) { b.rod([s * 2.4, y + 24.5, 27], [s * 2.4, y + 26, 27], 0.03, DARK, 4); dome(b, s * 3.4, y + 17, 29, 0.7); }
      for (const s of [-1, 1]) b.through(placed(s * 4.6, y + 8.4, 14.6, 0.5), () => { box(0, 0, 0.9, 0, 0.9, 1.1, HULL2); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) b.drum('z', [-0.68 + i * 0.34, 0.26 + j * 0.38, -1.15], -0.12, 0, 0.13, DARK, 8); });
      gun(b, 0, deck(-36).y, -35.5, 0.62);
      crane(b, 5.4, y + 7, -32, 6, 8, 0.45);
      this.wake = wake(96, 9, y + 0.35);
    } else if (what === 'warship') {
      // 124 m: raked bow, gun, block of launch tubes, stepped mast with a turning radar
      const y = -7, deck = hull(b, [[-62, 0.3, 0.1, 10.5], [-50, 4.2, 2, 9.6], [-34, 6.9, 5, 8.6], [-10, 7.6, 6.8, 8], [38, 7.4, 6.8, 7.6], [62, 6.2, 5.5, 6]], y);
      rails(b, deck, -60, 61); anchors(b, deck, -53, 2.4); mooring(b, deck(-51).y, -51, 3.4, 0.8); mooring(b, deck(41).y, 38.4, 5, 0.7);
      b.quad([-0.1, deck(-48).y + 0.02, -48], [0.1, deck(-48).y + 0.02, -48], [5, deck(-44.5).y + 0.9, -44.5], [-5, deck(-44.5).y + 0.9, -44.5], HULL2);
      gun(b, 0, deck(-38).y, -37.5, 1.1);
      // Launch cells, each with its lid
      box(0, -27, 3, y + 8.4, y + 9.8, 5, HULL2, DARK); for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) { box(-2.1 + i * 1.4, -31.2 + j * 1.2, 0.58, y + 9.8, y + 9.92, 0.5, 0x9aa3a8, 0x8d969b); b.rod([-2.5 + i * 1.4, y + 9.95, -31.55 + j * 1.2], [-1.7 + i * 1.4, y + 9.95, -31.55 + j * 1.2], 0.04, DARK, 4); }
      // Superstructure with walls that lean in, flat radar faces and the bridge
      const lean = (x: number, z: number, w0: number, w1: number, y0: number, y1: number, d0: number, d1: number, n: number) => { const p = (u: number, v: number, t: number): P => [x + u * (w0 + (w1 - w0) * t), y0 + (y1 - y0) * t, z + v * (d0 + (d1 - d0) * t)]; const c: [number, number][] = [[-0.6, -1], [0.6, -1], [1, -0.7], [1, 0.8], [0.8, 1], [-0.8, 1], [-1, 0.8], [-1, -0.7]]; for (let k = 0; k < 8; k++) { const [a, e] = [c[k], c[(k + 1) % 8]]; for (let i = 0; i < n; i++) b.quad(p(...e, i / n), p(...a, i / n), p(...a, (i + 1) / n), p(...e, (i + 1) / n), i % 2 ? HOUSE : 0x859096); } for (let k = 2; k < 8; k++) b.tri(p(...c[0], 1), p(...c[k], 1), p(...c[k - 1], 1), DECK); };
      lean(0, -10, 6.9, 5.9, y + 7.9, y + 14, 9.4, 8.6, 2); lean(0, -12, 5, 4.3, y + 14, y + 17.5, 5.7, 5, 1);
      for (let k = 0; k < 9; k++) { const x = -2.6 + k * 0.65; b.quad([x - 0.27, y + 15.5, -17.52], [x + 0.27, y + 15.5, -17.52], [x + 0.27, y + 16.7, -17.28], [x - 0.27, y + 16.7, -17.28], GLASS); } for (const s of [-1, 1]) { b.panes([s * 4.86, -14.5], [s * 4.86, -9.5], y + 15.5, y + 16.7, 6, GLASS, 0.8); b.panes([s * 6.75, -15], [s * 6.75, -3], y + 10.6, y + 11.2, 7, GLASS, 0.3); b.through(placed(s * 4.4, y + 11.2, -18.2, 0, s * 0.62, 0), () => { b.lathe('z', [0, 0, 0], [[-0.3, 0, 0x9aa3a8], [-0.3, 1.5, DARK], [-0.2, 1.7], [0.6, 1.7]], DARK, 8); }); }
      b.railing([[-5.8, y + 14, -18], [-5.8, y + 14, -2], [5.8, y + 14, -2], [5.8, y + 14, -18]], 1.1, 2, RAIL);
      lean(0, -9, 2.1, 1.1, y + 17.5, y + 26, 2.1, 1.1, 4); lean(0, -9, 1.1, 0.6, y + 26, y + 32, 1.1, 0.6, 3); for (const [h, w] of [[21.5, 3.4], [25, 2.8], [28.4, 2.2]]) { b.box(0, -9, w, y + h, y + h + 0.18, 0.7, HULL2, HULL2, 0); for (const s of [-1, 1]) { b.rod([s * w * 0.95, y + h, -9], [s * w * 0.95, y + h + 1.9, -9], 0.05, DARK, 5); b.box(s * w * 0.6, -9.4, 0.25, y + h + 0.2, y + h + 0.7, 0.25, WHITE); } }
      scanner(b, 0, y + 22.8, -11.6, 1.5); box(0, -11.2, 0.5, y + 22.6, y + 22.8, 0.8, HULL2); for (const s of [-1, 1]) { dome(b, s * 3.4, y + 17.5, -7.6, 0.8); dome(b, s * 5, y + 14, -4, 0.95); b.rod([s * 1.2, y + 26, -9], [s * 4, y + 17.4, -7.4], 0.03, WIRE, 4); }
      // Slanted missile canisters amidships, boats, funnel
      for (const s of [-1, 1]) for (let k = 0; k < 4; k++) b.through(placed(0, y + 9 + (k % 2) * 1.05, 1.4 + Math.floor(k / 2) * 1.15, 0, s * Math.PI / 2, 0), () => b.through(placed(0, 0, -2.6, 0.28), () => { b.drum('z', [0, 0, 0], -2.6, 2.6, 0.47, 0x7c878d, 14, DARK); for (const z of [-1.6, 0, 1.6]) b.drum('z', [0, 0, z], -0.07, 0.07, 0.53, HULL2, 14); }));
      lean(0, 9.6, 3.3, 2.7, y + 7.9, y + 16, 4.4, 3.5, 3); box(0, 9.6, 2.3, y + 16, y + 16.7, 2.9, DARK); for (const e of [-1.3, 1.3]) b.drum('y', [0, y + 16.6, 9.6 + e], 0, 0.8, 0.8, BLACK, 16); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) box(s * 3.06, 9.6, 0.05, y + 10.4 + k * 0.45, y + 10.62 + k * 0.45, 2.2, DARK);
      for (const s of [-1, 1]) { b.skin([[11, 0.1, y + 10.2, y + 9.6, 2.5], [12.6, 0.95, y + 10.3, y + 9, 2.5], [16.6, 0.95, y + 10.1, y + 9, 2.5]], 0x3a4247, { sides: 14, steps: 2, x: s * 5.6 }); box(s * 5.6, 15, 0.45, y + 10.1, y + 10.9, 0.6, DARK); for (const z of [12, 15.8]) { b.rod([s * 4.2, y + 8, z], [s * 4.5, y + 12.4, z], 0.12, HOUSE, 6); b.rod([s * 4.5, y + 12.4, z], [s * 5.7, y + 12.2, z], 0.1, HOUSE, 6); } for (let k = 0; k < 5; k++) b.drum('z', [s * 6.6, y + 8.7, 20], -0.9, 0.9, 0.36, WHITE, 12); }
      // Hangar with its roller door, close-in guns on the roof, helicopter deck with circle and net
      house(b, 0, 28, 5.6, y + 7.8, y + 13.6, 10, 2, HOUSE, DECK, { front: false, gap: 4 }); box(0, 38.03, 3.4, y + 7.8, y + 12.6, 0.04, 0x737d83); for (let k = 0; k < 9; k++) box(0, 38.09, 3.4, y + 8.2 + k * 0.5, y + 8.26 + k * 0.5, 0.02, HULL2, HULL2, 0);
      closeIn(b, 0, y + 13.6, 34.5, Math.PI); dome(b, 0, y + 13.6, 22, 1.3); for (const s of [-1, 1]) { dome(b, s * 3.6, y + 13.6, 25, 0.7); b.lattice([s * 3.6, y + 13.6, 30], 3.4, 0.3, 0.15, 3, 0.04, HULL2); }
      const pad = (z: number) => deck(z).y + 0.05, spot = (a: number, r: number): P => [Math.sin(a) * r, pad(50 + Math.cos(a) * r), 50 + Math.cos(a) * r];
      for (let k = 0; k < 32; k++) b.quad(spot(k * Math.PI / 16, 3.7), spot((k + 1) * Math.PI / 16, 3.7), spot((k + 1) * Math.PI / 16, 4), spot(k * Math.PI / 16, 4), WHITE);
      for (const s of [-1, 1]) { b.quad([s * 1.1, pad(48.2), 48.2], [s * 1.4, pad(48.2), 48.2], [s * 1.4, pad(51.8), 51.8], [s * 1.1, pad(51.8), 51.8], WHITE); b.quad([s * 5.5, pad(40), 40], [s * 5.7, pad(40), 40], [s * 5.5, pad(60), 60], [s * 5.3, pad(60), 60], WHITE); for (let z = 41; z < 60; z += 2.6) b.quad([s * deck(z).w, pad(z), z], [s * deck(z + 2.4).w, pad(z + 2.4), z + 2.4], [s * (deck(z + 2.4).w + 1.1), pad(z + 2.4) + 0.25, z + 2.4], [s * (deck(z).w + 1.1), pad(z) + 0.25, z], HULL2); } b.quad([-1.1, pad(49.85), 49.85], [1.1, pad(49.85), 49.85], [1.1, pad(50.15), 50.15], [-1.1, pad(50.15), 50.15], WHITE);
      const t = new Shape();
      t.box(0, 0, 3.4, -0.9, 0.9, 0.12, DARK); for (let k = 0; k < 13; k++) t.box(-3.24 + k * 0.54, -0.16, 0.2, -0.82, 0.82, 0.04, k % 2 ? 0x59636a : HULL2); for (const h of [-0.6, 0.6]) t.rod([-3.3, h, 0.22], [3.3, h, 0.22], 0.07, HULL2, 6); for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) t.box(x, 0.2, 0.06, -0.85, 0.85, 0.1, HULL2); t.box(0, 0.35, 0.7, -0.6, 0.5, 0.25, HULL2); t.drum('y', [0, 0, 0.1], -1.5, -0.8, 0.4, HULL2, 14); t.box(0, -0.05, 2.2, 0.95, 1.15, 0.05, WHITE);
      this.turning = t.mesh();
      this.turning.position.set(0, y + 33, -9);
      this.wake = wake(124, 9.5, y + 0.35);
    } else if (what === 'boat' || what === 'missileboat') {
      // 7 m: low dark hull with a sharp bow, a covered deck, a small mast with a camera
      const y = -0.9, top = 0x3a4247, low = 0x262c30;
      const at = curve([[-3.6, 0.03, 1.18, 0.75], [-2.9, 0.42, 1.14, 0.3], [-2, 0.78, 1.08, 0.0], [-0.6, 0.98, 1.0, -0.18], [1.4, 1.0, 0.94, -0.2], [3.3, 0.94, 0.9, -0.2]]), n = 26;
      // Hard chine: sides fall to a spray rail, then the bottom runs to the keel
      const rib = (i: number, s: number): P[] => { const z = -3.6 + 6.9 * i / n, [w, h, k] = at(z), c = k + (h - k) * 0.42; return [[0, y + k, z], [s * w * 0.84, y + c, z], [s * w * 0.92, y + c + 0.03, z], [s * w, y + h - 0.08, z], [s * w * 0.94, y + h, z], [0, y + h + 0.07, z]]; };
      for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const a = rib(i, s), c = rib(i + 1, s); for (let k = 1; k < 6; k++) b.quad(a[k - 1], a[k], c[k], c[k - 1], k === 1 ? low : k === 2 ? 0x596268 : k === 3 ? top : k === 4 ? 0x1f2427 : i % 5 ? 0x333b40 : 0x2b3236); }
      for (const s of [-1, 1]) { const e = rib(n, s); for (let k = 2; k < 6; k++) b.tri(e[0], e[k - 1], e[k], low); }
      // Deck covers, vents, cleats, warhead hatch in the bow, camera mast and antennas
      b.skin([[-1.15, 0.12, y + 1.1, y + 0.9, 3], [-0.7, 0.5, y + 1.32, y + 0.9, 4], [1.5, 0.55, y + 1.32, y + 0.9, 4], [2.0, 0.45, y + 1.12, y + 0.85, 4]], [0x2e3539, top], { sides: 18, steps: 3 }); for (const z of [0, 0.75]) box(0, z, 0.4, y + 1.31, y + 1.35, 0.3, 0x3f484d, 0x353d42); for (const s of [-1, 1]) for (let k = 0; k < 4; k++) box(s * 0.545, 0.2 + k * 0.16, 0.015, y + 1.08, y + 1.25, 0.05, BLACK);
      b.lathe('y', [0, y + 1.16, -2.2], [[0, 0.3], [0.03, 0.3], [0.05, 0.25], [0.05, 0]], 0x50595e, 16); for (const s of [-1, 1]) for (const z of [-2.6, -1.4, 2.9]) box(s * 0.55, z, 0.03, y + 1.04, y + 1.12, 0.09, 0x8b9195);
      box(0, -0.9, 0.09, y + 1.1, y + 1.95, 0.09, DARK); for (const s of [-1, 1]) b.rod([s * 0.3, y + 1.1, -0.5], [0, y + 1.85, -0.9], 0.025, DARK, 5); b.lathe('y', [0, y + 1.95, -0.9], [[0, 0.17, DARK], [0.08, 0.2], [0.24, 0.2], [0.34, 0.12], [0.37, 0]], DARK, 16); b.drum('z', [0, y + 2.12, -1.1], -0.03, 0.02, 0.09, GLASS, 12); b.lathe('y', [0, y + 1.34, 1.15], [[0, 0.2], [0.05, 0.2], [0.13, 0.12], [0.15, 0]], WHITE, 16);
      for (const s of [-1, 1]) b.rod([s * 0.42, y + 1.3, 1.6], [s * 0.42, y + 2.5, 1.75], 0.012, DARK, 4, 0.006);
      // Water jet at the stern
      box(0, 3.35, 0.5, y + 0.5, y + 1.0, 0.12, BLACK); b.lathe('z', [0, y + 0.42, 3.3], [[0, 0.22], [0.3, 0.17], [0.28, 0.13], [0.05, 0.13], [0.05, 0]], 0x59636a, 14); for (const s of [-1, 1]) b.rod([s * 0.3, y + 0.55, 3.35], [s * 0.12, y + 0.45, 3.58], 0.025, 0x8b9195, 5);
      if (what === 'missileboat') {
        // Two missiles side by side on a raised rail, pale enough to tell it apart
        box(0, 1.2, 0.5, y + 1.3, y + 1.42, 0.3, DARK); box(0, 1.2, 0.09, y + 1.4, y + 1.85, 0.12, DARK); box(0, 1.2, 0.48, y + 1.82, y + 1.88, 0.1, DARK);
        for (const s of [-1, 1]) { const E: P = [s * 0.38, y + 2, 0.9]; box(s * 0.38, 1, 0.04, y + 1.86, y + 1.92, 1.2, DARK); b.lathe('z', E, [[-1.55, 0, GLASS], [-1.5, 0.06], [-1.4, 0.09, 0xc9cfd2], [-1.3, 0.1], [-0.5, 0.1, 0xc9a33a], [-0.4, 0.1, 0xc9cfd2], [1.45, 0.1, DARK], [1.5, 0.07], [1.45, 0]], 0xc9cfd2, 14); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), m = Math.sin(a), q = (r: number, z: number): P => [E[0] + c * r, E[1] + m * r, E[2] + z]; b.foil([q(0.09, 0.95), q(0.09, 1.42)], [q(0.27, 1.15), q(0.27, 1.42)], [0.012, 0.007], 0xc9cfd2, { up: [-m, c, 0], chord: 4, span: 1 }); b.foil([q(0.09, -1.1), q(0.09, -0.85)], [q(0.19, -0.98), q(0.19, -0.85)], [0.01, 0.006], 0x9aa3a8, { up: [-m, c, 0], chord: 4, span: 1 }); } }
      }
      // Its foam and spray are drawn by Wakes: they stay where the boat left them.
    } else if (what === 'freighter' || what === 'silent') {
      // 140 m: long flat deck with hatches and two cranes, white bridge aft
      const y = 0, deck = hull(b, [[-70, 0.6, 0.2, 13], [-62, 6, 3, 12], [-48, 10.5, 9, 10.5], [52, 10.5, 10, 10], [66, 9.5, 8, 10], [70, 8.5, 6.5, 10]], y, 0x2f5a7a, 0x294f6c);
      rails(b, deck, -68, 69, 2.8); anchors(b, deck, -61, 3.4, 1.4); mooring(b, deck(-58).y, -58, 6, 1.2); mooring(b, y + 10, 65, 7, 1.1);
      b.lattice([0, deck(-64).y, -64], 8, 0.6, 0.2, 5, 0.07, WHITE); lamp(b, 0, deck(-64).y + 8, -64, 0.25);
      for (const [i, z] of [-42, -24, -6, 12, 30].entries()) {
        box(0, z, 7.2, y + 10, y + 11.3, 7, 0x8a6a4a); for (const s of [-1, 1]) for (let k = 0; k < 9; k++) box(s * 7.28, z - 6.4 + k * 1.6, 0.1, y + 10, y + 11.2, 0.08, 0x765a3e);
        for (let k = 0; k < 6; k++) { box(0, z - 5.8 + k * 2.32, 7.3, y + 11.3, y + 11.72, 1.1, 0xa07c57, (i + k) % 3 ? 0xa07c57 : 0x96734f); for (const x of [-4.8, -1.6, 1.6, 4.8]) box(x, z - 5.8 + k * 2.32, 0.07, y + 11.72, y + 11.8, 1.0, 0x8a6a4a, undefined, 0); }
        for (const s of [-1, 1]) { b.lathe('y', [s * 8.9, y + 10, z - 8.4], [[0, 0.35], [1.3, 0.35], [1.4, 0.6], [1.7, 0.6], [1.8, 0]], WHITE, 12); hatch(b, s * 8.8, y + 10, z + 3, 0.5, 0x59636a); }
      }
      for (const z of [-33, 3]) crane(b, 0, y + 10, z, 14.5, 14, 1.15);
      house(b, 0, 55, 9.4, y + 10, y + 22, 7, 4, WHITE, 0x5f7f6c); house(b, 0, 53, 9.0, y + 22, y + 25.5, 4, 1, WHITE, 0x5f7f6c, { front: false }); lookout(b, 0, 53, 9.0, 4, y + 23.2, y + 24.6, 16);
      for (const s of [-1, 1]) { box(s * 9.9, 51.4, 1.0, y + 22, y + 23.1, 1.6, WHITE, 0x5f7f6c); b.rod([s * 10.3, y + 18.9, 51.4], [s * 10.3, y + 22, 51.4], 0.14, WHITE, 6); lifeboat(b, s * 10.6, y + 15.4, 57, 7); ring(b, s * 9.46, y + 12.4, 50); for (let k = 0; k < 4; k++) { const h = y + 10 + k * 3; b.quad([s * 9.7, h, 61.2 - (k % 2) * 3], [s * 10.3, h, 61.2 - (k % 2) * 3], [s * 10.3, h + 3, 58.2 + (k % 2) * 3], [s * 9.7, h + 3, 58.2 + (k % 2) * 3], RAIL); } }
      b.skin([[57.4, 1.5, y + 30, y + 22, 4], [58.4, 2, y + 30, y + 22, 5], [61.6, 2, y + 29.6, y + 22, 5], [62.6, 1.5, y + 29.2, y + 22, 4]], 0x2f5a7a, { sides: 20, steps: 2 }); for (const s of [-1, 1]) { b.drum('y', [s * 0.8, y + 29.4, 60], 0, 1.4, 0.4, DARK, 12); box(s * 2.02, 60, 0.03, y + 26, y + 27.6, 1.7, WHITE); for (let k = 0; k < 4; k++) box(s * 2.02, 60, 0.04, y + 23.4 + k * 0.5, y + 23.65 + k * 0.5, 1.2, DARK); }
      b.lattice([0, y + 25.5, 52], 7, 0.6, 0.2, 5, 0.07, WHITE); scanner(b, 0, y + 32.5, 52, 1.8); scanner(b, 0, y + 28.8, 50.9, 1.3); box(0, 51.2, 0.3, y + 28.6, y + 28.8, 0.8, WHITE); for (const s of [-1, 1]) { b.rod([-0, y + 30.6, 52], [s * 2.6, y + 30.6, 52], 0.06, WHITE, 5); dome(b, s * 5, y + 25.5, 54, 0.75); b.rod([s * 7, y + 25.5, 55.5], [s * 7, y + 30, 55.7], 0.04, WHITE, 4); }
      // The stern: a name in white letters and the home port below it, or a large smear of fresh paint over both.
      if (what === 'silent') {
        box(-0.4, 70.08, 5.4, y + 6.4, y + 8.8, 0.06, WHITE); box(0.8, 70.1, 3.4, y + 5.2, y + 6.6, 0.08, WHITE); box(-3.6, 70.1, 0.5, y + 4.4, y + 6.5, 0.07, WHITE); box(3.1, 70.1, 0.35, y + 4, y + 5.4, 0.07, WHITE);
        // One anchor is down: the chain runs from the bow into the water ahead of the wake.
        const a: P = [4.1, y + 9.7, -65.5], c: P = [15, y - 1, -73.5], link = (t: number): P => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - Math.sin(t * Math.PI) * 0.8, a[2] + (c[2] - a[2]) * t];
        for (let k = 0; k < 22; k++) { const p = link(k / 22), q = link((k + 1) / 22), o = k % 2 ? 0.28 : 0, u = k % 2 ? 0 : 0.28; for (const s of [-1, 1]) b.rod([p[0] + o * s, p[1] + u * s, p[2]], [q[0] + o * s, q[1] + u * s, q[2]], 0.13, k % 2 ? 0x3a2a1e : 0x4a3526, 5); }
        b.quad([12, y + 0.35, -75], [17, y + 0.35, -74], [21, y + 0.35, -56], [15, y + 0.35, -58], FOAM);
      } else {
        for (let k = 0; k < 6; k++) box(-4 + k * 1.6, 70.08, 0.55, y + 6.9, y + 8.4, 0.06, WHITE);
        for (let k = 0; k < 4; k++) box(-1.8 + k * 1.2, 70.08, 0.35, y + 5.4, y + 6.2, 0.06, WHITE);
      }
      this.wake = wake(140, 11, y + 0.3);
    } else if (what === 'tanker') {
      // 170 m: long low red deck with pipes along the middle, white bridge far aft
      const y = 0, deck = hull(b, [[-85, 0.8, 0.3, 11], [-76, 8, 4.5, 9.5], [-62, 13, 11.5, 8], [64, 13, 12.4, 7.5], [79, 11.5, 9.5, 7.5], [85, 10, 7.5, 7.5]], y, 0x3a3f44, 0x33383c);
      rails(b, deck, -83, 84, 3); anchors(b, deck, -75, 3.2, 1.5); mooring(b, deck(-73).y, -73, 7, 1.3); mooring(b, y + 7.5, 80, 8, 1.2);
      const red = 0x86443a, pipe = 0xa9aeb0; box(0, -6, 12.4, y + 7.5, y + 7.9, 58, 0x7a3b32, red);
      // Pipes lengthwise on their supports, branches to every tank, a raised walkway, valves and tank lids
      for (const x of [-2.4, -1.5, -0.6, 0.6, 1.5, 2.4]) b.rod([x, y + 8.8, -60], [x, y + 8.8, 44], Math.abs(x) === 1.5 ? 0.38 : 0.26, pipe, 10); for (let z = -58; z < 44; z += 6) box(0, z, 3, y + 7.9, y + 8.5, 0.15, 0x7a3b32);
      b.box(4, -8, 0.6, y + 9.8, y + 9.95, 52, 0x6d7478, undefined, 0); for (const x of [3.4, 4.6]) b.railing([[x, y + 9.95, -60], [x, y + 9.95, 44]], 1.1, 3, RAIL); for (let z = -58; z < 44; z += 7.2) for (const x of [3.5, 4.5]) b.rod([x, y + 7.9, z], [x, y + 9.8, z], 0.08, 0x6d7478, 5);
      for (const z of [-44, -20, 4, 28]) { for (const e of [-0.7, 0.7]) b.rod([-10, y + 8.5, z + e], [10, y + 8.5, z + e], 0.24, pipe, 10); for (const s of [-1, 1]) { b.rod([s * 10, y + 8.5, z - 0.7], [s * 10, y + 7.9, z - 0.7], 0.24, pipe, 8); for (const x of [6, 8.6]) { b.drum('x', [s * x, y + 8.5, z + 0.7], -0.12, 0.12, 0.42, 0x5f676c, 12); b.lathe('y', [s * x, y + 9.3, z + 0.7], [[0, 0.32], [0.06, 0.32]], 0xb5332c, 12); b.rod([s * x, y + 8.6, z + 0.7], [s * x, y + 9.35, z + 0.7], 0.05, 0x5f676c, 5); } hatch(b, s * 7.4, y + 7.9, z + 9, 0.8, 0x6b352c); hatch(b, s * 10.4, y + 7.9, z + 14, 0.5, 0x6b352c); b.rod([s * 9, y + 7.9, z + 5], [s * 9, y + 10.8, z + 5], 0.12, pipe, 6); b.drum('y', [s * 9, y + 10.8, z + 5], 0, 0.4, 0.25, 0xb5332c, 10); } }
      // Loading station with drip trays, hose crane, foam monitors, foremast
      for (const s of [-1, 1]) { box(s * 11, -12, 1, y + 7.9, y + 8.4, 5, 0x5f676c, DARK); for (let k = 0; k < 5; k++) { b.rod([s * 3, y + 9.3, -15.6 + k * 1.8], [s * 11.2, y + 9.3, -15.6 + k * 1.8], 0.3, pipe, 10); b.drum('x', [s * 11.3, y + 9.3, -15.6 + k * 1.8], -0.1, 0.1, 0.5, 0x5f676c, 12); } for (const z of [-34, 16]) { b.rod([s * 6, y + 7.9, z], [s * 6, y + 11.5, z], 0.14, 0xb5332c, 6); b.rod([s * 6, y + 11.5, z], [s * 6.9, y + 12.2, z - 0.6], 0.16, 0xb5332c, 8); } }
      crane(b, 0, y + 7.9, -12, 11.5, 11, 0.85); b.lattice([0, deck(-78).y, -78], 9, 0.6, 0.2, 5, 0.07, WHITE); lamp(b, 0, deck(-78).y + 9, -78, 0.25);
      house(b, 0, 68, 10.4, y + 7.5, y + 21, 7, 4, WHITE, 0x5f7f6c); house(b, 0, 65, 10.2, y + 21, y + 24.5, 3.6, 1, WHITE, 0x5f7f6c, { front: false }); lookout(b, 0, 65, 10.2, 3.6, y + 22.2, y + 23.6, 18);
      for (const s of [-1, 1]) { box(s * 11.6, 63.4, 1.6, y + 21, y + 22.2, 1.5, WHITE, 0x5f7f6c); b.rod([s * 12.6, y + 17, 63.4], [s * 12.6, y + 21, 63.4], 0.15, WHITE, 6); lifeboat(b, s * 11.8, y + 13, 70, 7.5); ring(b, s * 10.46, y + 10, 63); }
      b.lattice([0, y + 24.5, 65], 8, 0.6, 0.2, 5, 0.07, WHITE); scanner(b, 0, y + 32.5, 65, 2); scanner(b, 0, y + 28.6, 63.8, 1.4); box(0, 64.2, 0.3, y + 28.4, y + 28.6, 0.8, WHITE); for (const s of [-1, 1]) { dome(b, s * 6, y + 24.5, 66, 0.9); b.rod([0, y + 30, 65], [s * 2.8, y + 30, 65], 0.06, WHITE, 5); }
      b.skin([[73.4, 1.8, y + 26, y + 9, 4], [74.6, 2.4, y + 26, y + 9, 5], [77.6, 2.4, y + 25.6, y + 9, 5], [78.8, 1.8, y + 25, y + 9, 4]], 0x3a3f44, { sides: 22, steps: 2 }); for (const s of [-1, 1]) { box(s * 2.42, 76, 0.03, y + 21, y + 23.6, 1.9, ORANGE); b.drum('y', [s * 1, y + 25.2, 76], 0, 1.8, 0.5, DARK, 14); for (let k = 0; k < 5; k++) box(s * 2.42, 76, 0.04, y + 13 + k * 0.6, y + 13.3 + k * 0.6, 1.4, DARK); }
      this.wake = wake(170, 13.5, y + 0.3);
    } else if (what === 'trawler') {
      // 26 m: high bow, wheelhouse forward, a frame for the nets aft
      const y = 0, deck = hull(b, [[-13, 0.3, 0.1, 4.6], [-10, 2.6, 1.4, 4], [-5, 3.7, 3, 3.1], [9, 3.7, 3.3, 2.5], [13, 3.2, 2.6, 2.6]], y, 0x2f6b57, 0x295e4c, WHITE);
      rails(b, deck, -12.4, 9, 1.3, 1); anchors(b, deck, -10.6, 1, 0.5); mooring(b, deck(-8.6).y, -8.6, 2.4, 0.45); for (const s of [-1, 1]) for (const z of [-7, -3, 1, 5, 9]) b.lathe('x', [s * (deck(z).w + 0.08), deck(z).y - 0.6, z], [[-0.12, 0.2], [-0.1, 0.38], [0.1, 0.38], [0.12, 0.2]], BLACK, 12);
      house(b, 0, -3.5, 2.5, y + 3, y + 6.4, 2.6, 1, WHITE, 0x5f7f6c, { gap: 1.5 }); box(0, -3.9, 2.1, y + 6.4, y + 8, 1.8, WHITE, 0x2f6b57); lookout(b, 0, -3.9, 2.1, 1.8, y + 6.85, y + 7.7, 5); b.panes([-1.8, -2.05], [1.8, -2.05], y + 6.9, y + 7.6, 3, GLASS); box(0, -3.9, 2.3, y + 7.98, y + 8.12, 2.05, 0x2f6b57);
      for (const s of [-1, 1]) { ring(b, s * 2.54, y + 5, -4.6); lamp(b, s * 1.7, y + 8.3, -5.6, 0.14); b.drum('z', [s * 2.0, y + 6.9, -1.6], -0.45, 0.45, 0.3, WHITE, 12); }
      b.rod([0, y + 8, -2.6], [0, y + 12.4, -2.6], 0.12, 0xb9c0c4, 8); scanner(b, 0, y + 9.9, -3.2, 0.8); b.rod([0, y + 9.8, -3.2], [0, y + 9.8, -2.6], 0.06, WHITE, 5); b.rod([-1.4, y + 11, -2.6], [1.4, y + 11, -2.6], 0.05, 0xb9c0c4, 5); dome(b, 0.9, y + 8.1, -3, 0.28); for (const s of [-1, 1]) { b.rod([s * 1.2, y + 8.1, -4.4], [s * 1.3, y + 11.2, -4.2], 0.02, WHITE, 4); b.rod([0, y + 12.2, -2.6], [s * 2.4, y + 7.3, 10.4], 0.025, WIRE, 4); } b.rod([0, y + 12.2, -2.6], [0, y + 4.7, -12.6], 0.025, WIRE, 4);
      b.rod([1.5, y + 6.4, -1.4], [1.5, y + 9.2, -1.4], 0.18, DARK, 10); b.rod([1.5, y + 9.2, -1.4], [1.5, y + 9.4, -1.1], 0.18, DARK, 10);
      // Boom, winch drums full of net, sorting table, fish boxes, gantry with blocks and trawl doors
      b.rod([0, y + 5.6, -1], [0, y + 8.4, 6.8], 0.13, ORANGE, 8); b.rod([0, y + 11.8, -2.6], [0, y + 8.4, 6.8], 0.025, WIRE, 4); b.rod([0, y + 8.4, 6.8], [0, y + 5, 6.8], 0.025, WIRE, 4); box(0, 6.8, 0.12, y + 4.7, y + 5, 0.12, DARK);
      for (const s of [-1, 1]) { b.lathe('x', [s * 1.25, y + 3.4, 1.4], [[-0.95, 0, DARK], [-0.95, 0.75], [-0.88, 0.75, 0x2e6a86], [-0.88, 0.55], [0, 0.62], [0.88, 0.55, DARK], [0.88, 0.75], [0.95, 0.75], [0.95, 0]], DARK, 18); box(s * 1.25, 1.4, 0.95, y + 2.6, y + 2.85, 0.5, DARK); }
      b.lathe('x', [0, y + 4, 8.3], [[-2.2, 0, DARK], [-2.2, 1.05], [-2.1, 1.05, 0x2e6a86], [-2.1, 0.75], [-1, 0.9], [0, 0.78], [1, 0.92], [2.1, 0.75, DARK], [2.1, 1.05], [2.2, 1.05], [2.2, 0]], 0x2e6a86, 20);
      for (let k = 0; k < 8; k++) box(-2.2 + (k % 4) * 0.75, 4.3 + Math.floor(k / 4) * 0.6, 0.34, y + 2.6, y + 3 + (k % 3) * 0.32, 0.26, k % 2 ? 0xd9ab3f : 0x3f7fa3); box(2.2, 4.6, 0.7, y + 3.1, y + 3.25, 0.9, 0xb9c0c4); for (const e of [-0.7, 0.7]) b.rod([2.2, y + 2.5, 4.6 + e], [2.2, y + 3.1, 4.6 + e], 0.05, 0xb9c0c4, 5);
      for (const s of [-1, 1]) { box(s * 2.6, 10.8, 0.2, y + 2.5, y + 7, 0.2, ORANGE); b.rod([s * 2.6, y + 6.8, 10.8], [s * 2.6, y + 2.8, 8.6], 0.09, ORANGE, 6); b.through(placed(s * 2.75, y + 3.4, 12.9, 0.12), () => { box(0, 0, 0.7, -0.4, 1.7, 0.08, 0x59636a); for (const h of [0, 0.6, 1.2]) box(0, 0.09, 0.7, h, h + 0.1, 0.05, 0x6e3a33); }); b.drum('x', [s * 1.6, y + 6.8, 10.8], -0.08, 0.08, 0.28, DARK, 12); b.rod([s * 1.6, y + 6.6, 10.8], [s * 2.75, y + 5.1, 12.8], 0.025, WIRE, 4); } box(0, 10.8, 2.9, y + 7, y + 7.35, 0.22, ORANGE); b.lattice([0, y + 7.35, 10.8], 1.8, 0.2, 0.12, 2, 0.03, ORANGE);
      this.wake = wake(26, 3.8, y + 0.3);
    } else if (what === 'ferry') {
      // 118 m: high white sides over a blue hull, a row of windows, a yellow funnel
      const y = 0, deck = hull(b, [[-59, 0.8, 0.2, 13], [-51, 6.5, 3.5, 11.5], [-38, 10, 8, 10], [50, 10, 9.4, 9.5], [59, 9.4, 8, 9.5]], y, 0x2b5d8c, 0x264f78, WHITE), blue = 0x2b5d8c, floor = 0x5c7a72;
      rails(b, deck, -57.5, -38); rails(b, deck, 54, 58.6); anchors(b, deck, -52, 3, 1.1); mooring(b, deck(-49).y, -49, 5, 1); mooring(b, y + 9.5, 55.2, 7, 0.9);
      house(b, 0, 8, 9.9, y + 9.6, y + 16.5, 46, 2, WHITE, floor, { gap: 1.9 }); house(b, 0, 8, 8.6, y + 16.5, y + 20, 38, 1, WHITE, floor, { gap: 1.7 });
      for (const s of [-1, 1]) {
        // Broad stripe, a long glazed lounge, boats in recesses, stairs aft
        b.quad([s * 9.95, y + 12.7, -36], [s * 9.95, y + 12.7, 52], [s * 9.95, y + 13.0, 52], [s * 9.95, y + 13.0, -32], blue); b.panes([s * 9.96, -36], [s * 9.96, -14], y + 14.1, y + 15.8, 14, GLASS, 0.88);
        for (const z of [-14, 0, 14]) lifeboat(b, s * 9.9, y + 18.2, z, 8); for (let k = 0; k < 6; k++) b.drum('z', [s * 9.2, y + 17.1, 27 + k * 2], -0.75, 0.75, 0.38, WHITE, 12); for (const z of [-34, 24, 44]) ring(b, s * 9.97, y + 11.1, z);
        for (let k = 0; k < 7; k++) box(s * 5, 47.6 + k * 0.28, 0.8, y + 16.5, y + 19.9 - k * 0.48, 0.14, RAIL, undefined, 0);
        box(s * 9.6, -27.6, 1.4, y + 20, y + 21.2, 1.8, WHITE, floor); b.rod([s * 10.4, y + 17, -27.6], [s * 10.4, y + 20, -27.6], 0.14, WHITE, 6);
      }
      house(b, 0, -26, 9.2, y + 20, y + 23.5, 4, 1, WHITE, floor, { front: false }); lookout(b, 0, -26, 9.2, 4, y + 21.2, y + 22.7, 17);
      // Funnel with a blue band, vents, sun deck with benches, mast and domes, stern gate
      b.skin([[25.6, 2, y + 28, y + 20, 4], [27.2, 2.6, y + 28, y + 20, 5], [32.8, 2.6, y + 27.4, y + 20, 5], [34.4, 1.9, y + 26.8, y + 20, 4]], 0xe0b23c, { sides: 22, steps: 2 }); for (const s of [-1, 1]) { box(s * 2.62, 30, 0.03, y + 23.6, y + 25.4, 2.7, blue); for (const z of [28.6, 31.4]) b.drum('y', [s * 0.9, y + 27, z], 0, 1.6, 0.42, DARK, 14); for (let k = 0; k < 4; k++) box(s * 2.63, 30, 0.03, y + 20.8 + k * 0.5, y + 21.05 + k * 0.5, 1.8, DARK); }
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const z = 2 + i * 3; box(s * 4, z, 1.4, y + 20.4, y + 20.5, 0.25, 0x9a7650); box(s * 4, z + 0.27, 1.4, y + 20.5, y + 20.95, 0.04, 0x9a7650); } for (const [x, z] of [[-3, -14], [3, -14], [0, -8], [-4, 40], [4, 40]]) { box(x, z, 1.1, y + 20, y + 21.4, 1.3, RAIL); for (let k = 0; k < 4; k++) box(x, z - 1.31, 0.9, y + 20.3 + k * 0.25, y + 20.42 + k * 0.25, 0.02, DARK, undefined, 0); }
      b.lattice([0, y + 23.5, -25], 7.5, 0.7, 0.25, 5, 0.07, WHITE); scanner(b, 0, y + 31, -25, 1.8); scanner(b, 0, y + 27.2, -26.2, 1.3); box(0, -25.9, 0.3, y + 27, y + 27.2, 0.8, WHITE); for (const s of [-1, 1]) { dome(b, s * 5, y + 23.5, -24.5, 0.9); b.rod([0, y + 29.4, -25], [s * 2.6, y + 29.4, -25], 0.06, WHITE, 5); }
      box(0, 59.04, 6.4, y + 2.2, y + 8.4, 0.05, 0x9aa3a8); for (let k = 0; k < 7; k++) box(-5.4 + k * 1.8, 59.12, 0.12, y + 2.3, y + 8.3, 0.05, 0x7f898f); for (const s of [-1, 1]) for (let k = 0; k < 6; k++) b.quad([s * (6.3 + k * 0.2), y + 2.6 + k, 59.13], [s * (6.5 + k * 0.2), y + 2.6 + k, 59.13], [s * (6.5 + k * 0.2), y + 3.1 + k, 59.13], [s * (6.3 + k * 0.2), y + 3.1 + k, 59.13], 0xe0b23c);
      this.wake = wake(118, 10.5, y + 0.3);
    } else {
      // 72 m: round black hull, tall sail and an upright rudder
      const y = -3, sail = 0x25292d, seam = 0x101214;
      const body = b.skin([[-36, 0.3, y + 0.0, y - 1.2, 2], [-35, 1.7, y + 1.2, y - 2.6, 2], [-32.5, 2.8, y + 2.1, y - 3.7, 2], [-26, 3.7, y + 2.7, y - 4.6, 2.1], [18, 3.7, y + 2.7, y - 4.6, 2.1], [29, 2, y + 1.2, y - 3, 2], [35, 0.5, y - 0.5, y - 1.5, 2], [36, 0.2, y - 0.8, y - 1.2, 2]], BLACK, { sides: 32, steps: 6 });
      for (let z = -30; z < 30; z += 4.3) b.patch(body, z, z + 0.09, 0, 0.5, seam, { nv: 16, lift: 0.03 }); for (const v of [0.12, 0.375]) b.patch(body, -30, 24, v, v + 0.004, seam, { nu: 20, lift: 0.03 });
      // Openings along the flanks, sonar panels, deck walk with hatches and cleats
      for (const v of [0.1, 0.39]) for (let k = 0; k < 24; k++) b.patch(body, -24 + k * 1.75, -23.2 + k * 1.75, v, v + 0.012, 0x0c0d0f, { lift: 0.035 }); for (const v of [0.02, 0.44]) for (const z of [-17, -1, 13]) b.patch(body, z, z + 5, v, v + 0.05, 0x24282c, { nu: 3, nv: 2, lift: 0.05 });
      for (const z of [-22, 5, 14]) { hatch(b, 0, y + 2.7, z, 0.62, 0x2b3034); for (let k = 0; k < 12; k++) { const p = (n: number, r: number): P => [Math.cos(n * Math.PI / 6) * r, y + 2.74, z + Math.sin(n * Math.PI / 6) * r]; b.quad(p(k, 0.95), p(k + 1, 0.95), p(k + 1, 1.05), p(k, 1.05), WHITE); } } b.railing([[0, y + 2.65, -26], [0, y + 2.65, -13]], 0.9, 1.6, 0x4b5257); b.railing([[0, y + 2.65, 1], [0, y + 2.65, 20]], 0.9, 1.6, 0x4b5257); for (const s of [-1, 1]) for (const z of [-27, -14, 8, 21]) box(s * 1.1, z, 0.08, y + 2.35, y + 2.65, 0.3, 0x3a4045);
      // The sail with its windows, open bridge, planes and everything that can be raised from it
      const tower = b.foil([[0, y + 1.8, -12.6], [0, y + 1.8, 0.9]], [[0, y + 8.95, -12], [0, y + 8.95, -0.4]], [1.2, 1.02], sail, { up: [1, 0, 0], chord: 18, span: 8 }); for (const f of [tower.top, tower.bottom]) { for (const v of [0.25, 0.55, 0.96]) b.patch(f, 0.02, 0.98, v, v + 0.012, seam, { nu: 14, lift: 0.02 }); for (let k = 0; k < 4; k++) b.patch(f, 0.012 + k * 0.03, 0.034 + k * 0.03, 0.82, 0.9, GLASS, { lift: 0.03 }); b.frame(f, 0.5, 0.58, 0.14, 0.42, 0.006, 0.01, seam); }
      box(0, -9.9, 0.55, y + 8.9, y + 9.0, 0.7, BLACK); for (const [z, h, r, cap] of [[-8, 4, 0.14, 0.2], [-7, 3.2, 0.12, 0.17], [-5.5, 2.8, 0.1, 0.24], [-4.3, 2.1, 0.2, 0.2]]) { b.drum('y', [0, y + 8.95, z], 0, h, r, 0x5c666e, 12); b.lathe('y', [0, y + 8.95 + h, z], [[0, cap], [0.4, cap], [0.55, cap * 0.5], [0.58, 0]], DARK, 12); } box(0, -8.13, 0.09, y + 13.05, y + 13.25, 0.08, GLASS); box(0, -4.3, 0.75, y + 11.3, y + 11.55, 0.12, DARK); b.rod([0.4, y + 8.9, -2.6], [0.4, y + 12, -2.4], 0.03, DARK, 4);
      for (const s of [-1, 1]) { b.foil([[s * 0.9, y + 6.4, -9.1], [s * 0.9, y + 6.4, -5.5]], [[s * 3.8, y + 6.4, -8], [s * 3.8, y + 6.4, -6]], [0.22, 0.1], sail, { chord: 10, span: 3 }); b.foil([[s * 0.4, y - 1, 29], [s * 0.4, y - 1, 34]], [[s * 3.9, y - 1, 31.2], [s * 3.9, y - 1, 34]], [0.25, 0.1], sail, { chord: 10, span: 3 }); }
      for (const [h0, h1] of [[y - 0.6, y + 5], [y - 1.4, y - 5]]) b.foil([[0, h0, 29], [0, h0, 34.8]], [[0, h1, 31.2], [0, h1, 34.6]], [0.28, 0.14], sail, { up: [1, 0, 0], chord: 10, span: 4 });
      // White draught marks on the rudder; seven curved blades behind it
      for (const s of [-1, 1]) for (let k = 0; k < 6; k++) box(s * 0.3, 33.4, 0.012, y + 0.8 + k * 0.6, y + 1.05 + k * 0.6, 0.18, WHITE, undefined, 0);
      b.lathe('z', [0, y - 1, 35.6], [[0, 0.45], [0.9, 0.35], [1.5, 0]], 0x8a6d3c, 14); for (let k = 0; k < 7; k++) { const at = (r: number, e: number): P => { const a = k * Math.PI * 2 / 7 + r * 0.22 + e * 0.2; return [Math.cos(a) * r, y - 1 + Math.sin(a) * r, 36.1 + e * 0.35]; }; for (const [r0, r1] of [[0.35, 1], [1, 1.7], [1.7, 2.2]]) b.quad(at(r0, -1), at(r1, -1), at(r1, 1), at(r0, 1), 0x8a6d3c); }
      this.wake = wake(72, 5, y + 0.35);
    }
    this.body = b.mesh();
    this.group.add(this.body);
    if (this.turning) this.group.add(this.turning);
    if (this.wake) this.group.add(this.wake);
  }
  /** `level` is 1 for something afloat and under way; a wreck or a stopped ship has no wake. */
  update(time: number, dead = false, still = false) {
    for (const m of [this.body, this.turning]) if (m) (m.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x4a4542 : 0xffffff);
    if (this.turning && !dead) this.turning.rotation.y = time * 1.7;
    if (this.wake) this.wake.visible = !dead && !still;
    if (this.wake?.visible) {
      // The hull pitches and rolls, the trail stays flat on the sea.
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(this.group.quaternion);
      this.wake.quaternion.copy(this.group.quaternion).invert().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-f.x, -f.z)));
    }
  }
}

/** A listening buoy: orange float with a thin mast. */
export function buoyMesh() {
  const b = new Shape();
  const pale = 0xe9e4d4;
  b.lathe('y', [0, 0, 0], [[-0.6, 0, DARK], [-0.55, 0.5], [-0.4, 0.74, ORANGE], [-0.3, 0.8], [0.0, 0.8, pale], [0.35, 0.8, ORANGE], [0.6, 0.8], [0.7, 0.74], [0.95, 0.42], [1.15, 0.16], [1.2, 0]], ORANGE, 24);
  b.lathe('y', [0, 0.12, 0], [[-0.06, 0.8], [0, 0.88], [0.06, 0.8]], BLACK, 24);
  for (let k = 0; k < 4; k++) { const c = Math.cos(k * Math.PI / 2), n = Math.sin(k * Math.PI / 2); b.rod([c * 0.72, 0.7, n * 0.72], [c * 0.14, 2, n * 0.14], 0.03, DARK, 5); b.drum('y', [c * 0.62, 0.72, n * 0.62], 0, 0.1, 0.07, 0x8b9195, 8); }
  b.rod([0, 1.1, 0], [0, 3.3, 0], 0.05, DARK, 8); b.lathe('y', [0, 2.0, 0], [[-0.05, 0.16], [0.05, 0.16], [0.05, 0]], DARK, 12); b.lathe('y', [0, 3.3, 0], [[0, 0.09, 0xf0d27a], [0.16, 0.09], [0.24, 0.05], [0.26, 0]], 0xf0d27a, 12); b.rod([0.1, 2, 0], [0.14, 3.6, 0], 0.012, DARK, 4);
  b.box(0.25, 0, 0.2, 1.95, 1.99, 0.28, 0x2b3f63); b.box(-0.25, 0, 0.2, 1.95, 1.99, 0.28, 0x2b3f63);
  return b.mesh();
}
/** A warning charge: a stubby drum with fins, 1.9 m long. */
export function chargeMesh() {
  const b = new Shape(), r = 0.2;
  b.lathe('z', [0, 0, 0], [[-0.95, 0, 0x8b9195], [-0.93, 0.07, 0x50575c], [-0.85, 0.15], [-0.75, r, 0x6b7378], [-0.4, r, 0xd9ab3f], [-0.4, r + 0.006], [-0.28, r + 0.006, 0x6b7378], [-0.28, r], [0.1, r, 0x50575c], [0.11, r + 0.008], [0.15, r + 0.008, 0x6b7378], [0.16, r], [0.6, r, 0x50575c], [0.95, 0.08], [0.95, 0]], 0x6b7378, 20);
  for (const z of [-0.18, 0.28]) b.box(0, z, 0.03, r - 0.01, r + 0.05, 0.05, 0x8b9195);
  for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), at = (q: number, z: number): P => [c * q, n * q, z]; b.foil([at(0.1, 0.5), at(0.1, 0.95)], [at(0.34, 0.65), at(0.34, 0.95)], [0.012, 0.008], 0x50575c, { up: [-n, c, 0], chord: 5, span: 1 }); }
  for (let k = 0; k < 16; k++) { const p = (n: number, z: number): P => [Math.cos(n * Math.PI / 8) * 0.34, Math.sin(n * Math.PI / 8) * 0.34, z]; b.quad(p(k, 0.78), p(k + 1, 0.78), p(k + 1, 0.95), p(k, 0.95), 0x50575c); }
  return b.mesh();
}

/** A navy helicopter, generic: grey body, side floats for the wheels, four blades and a tail rotor. */
export class Helicopter {
  readonly group = new THREE.Group();
  private rotor: THREE.Mesh;
  private tail: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  constructor() {
    const b = new Shape();
    const JOINT = 0x6f7a80, hull = b.skin([[-7, 0.2, -0.6, -1.0, 2], [-6.6, 0.7, 0.0, -1.35, 2.2], [-6, 1.02, 0.55, -1.52, 2.4], [-4.6, 1.25, 1.3, -1.7, 2.8], [-2, 1.28, 1.42, -1.7, 3.2], [2, 1.25, 1.4, -1.6, 3], [4.5, 0.62, 1.22, -0.35, 2.4], [7, 0.36, 1.14, 0.25, 2], [9.2, 0.22, 1.05, 0.55, 2]], [HOUSE, HULL2], { sides: 28, steps: 5 });
    for (const z of [-4.9, -2.6, -0.4, 1.8, 3.6, 5.4, 7.2]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 28 });
    // Cockpit glass in separate panes, chin windows, cabin windows, sliding doors on both sides
    for (const [v0, v1] of [[0.02, 0.1], [0.115, 0.245], [0.255, 0.385], [0.4, 0.48]]) b.patch(hull, -6.35, -4.95, v0, v1, GLASS, { nu: 6, nv: 5, lift: 0.02 }); for (const v of [0.6, 0.82]) b.patch(hull, -6.45, -5.9, v, v + 0.07, GLASS, { nu: 3, nv: 3, lift: 0.02 });
    for (const v of [-0.06, 0.45]) { b.frame(hull, -3.4, -1.5, v, v + 0.11, 0.04, 0.008, DARK, 4, 4); for (const z of [-3.05, -2.2, -0.6, 0.6]) b.patch(hull, z, z + 0.55, v + 0.05, v + 0.095, GLASS, { nv: 2, lift: 0.025 }); b.patch(hull, 2.6, 3.2, v + 0.03, v + 0.06, ORANGE, { nu: 2 }); }
    // Engines with round intakes and exhausts, gearbox fairing, rotor head
    b.skin([[-2.9, 0.3, 1.7, 1.2], [-2.2, 0.78, 2.14, 1.2, 3], [1.2, 0.74, 2.14, 1.2, 3], [2.4, 0.5, 1.8, 1.1], [3.6, 0.15, 1.35, 1.0]], HULL, { sides: 20 }); for (const s of [-1, 1]) { b.lathe('z', [s * 0.62, 1.72, -2.3], [[-0.5, 0.2, HULL2], [-0.55, 0.26], [-0.4, 0.32], [1.4, 0.34], [2.6, 0.27, 0x5a5550], [3.2, 0.24], [3.15, 0.18, BLACK], [2.8, 0]], HULL, 18); b.lathe('z', [s * 0.62, 1.72, -2.3], [[-0.5, 0.2], [-0.2, 0.18], [-0.2, 0]], BLACK, 16); for (let k = 0; k < 5; k++) b.box(s * 0.97, -1.3 + k * 0.22, 0.02, 1.55, 1.9, 0.06, DARK); }
    b.lathe('y', [0, 0, -0.6], [[2.1, 0.45, HULL], [2.2, 0.3, DARK], [2.65, 0.16], [2.75, 0.16]], HULL, 16);
    // Swept fin, tailplanes, tail rotor gearbox, skid
    b.foil([[0, 0.7, 7.9], [0, 0.7, 9.35]], [[0, 3, 9.15], [0, 3, 10.05]], [0.13, 0.07], HOUSE, { up: [1, 0, 0], chord: 8, span: 4 }); b.drum('x', [0, 2.7, 9.6], -0.14, 0.24, 0.17, HULL2, 12); b.rod([0, 0.6, 8.6], [0, 0.1, 9.3], 0.04, DARK, 6);
    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      b.foil([p(0.2, 1, 8.1), p(0.2, 1, 9.1)], [p(1.7, 1, 8.5), p(1.7, 1, 9.15)], [0.07, 0.04], HOUSE, { chord: 8, span: 2 }); b.foil([p(1.7, 0.7, 8.4), p(1.7, 0.7, 9.2)], [p(1.7, 1.45, 8.65), p(1.7, 1.45, 9.2)], [0.03, 0.02], HULL2, { up: [1, 0, 0], chord: 5, span: 1 });
      // Floats with the wheels in them, search light, hoist, torpedo
      b.skin([[-1.1, 0.05, -1.15, -1.3], [-0.4, 0.32, -0.9, -1.62, 2.6], [1.4, 0.32, -0.9, -1.62, 2.6], [2.2, 0.06, -1.1, -1.3]], HULL2, { sides: 14, steps: 3, x: s * 1.5 }); b.lathe('x', p(1.5, -1.62, 0.6), [[-0.12, 0, 0x8b9195], [-0.12, 0.14, BLACK], [-0.14, 0.24], [-0.08, 0.32], [0.08, 0.32], [0.14, 0.24], [0.12, 0.14], [0.12, 0]], BLACK, 18); b.box(s * 1.35, 0.3, 0.12, -1.0, -0.6, 0.8, HULL2);
      b.lathe('z', p(1.62, -0.45, 0.4), [[-1.3, 0, 0x50575c], [-1.25, 0.12], [-1.1, 0.165, 0xb9c0c4], [0.8, 0.165, DARK], [1.2, 0.07], [1.2, 0]], 0xb9c0c4, 14); b.box(s * 1.45, 0.3, 0.12, -0.35, -0.2, 0.3, DARK);
    }
    lamp(b, 0, -1.5, -5.4, 0.16); b.drum('y', [0, -2.02, -1.8], 0, 0.35, 0.72, WHITE, 24); b.rod([1.25, 1.35, -2.6], [1.75, 1.45, -2.6], 0.08, 0xd9ab3f, 8); b.drum('z', [1.75, 1.35, -2.6], -0.2, 0.2, 0.12, DARK, 10); for (const s of [-1, 1]) b.lathe('x', [s * 0.18, -1.95, -4.9], [[-0.07, 0, BLACK], [-0.07, 0.22], [0.07, 0.22], [0.07, 0]], BLACK, 14); b.rod([0, -1.5, -4.8], [0, -1.95, -4.9], 0.06, 0x8b9195, 8); b.rod([-0.25, -1.95, -4.9], [0.25, -1.95, -4.9], 0.04, 0x8b9195, 6);
    const r = new Shape(), t = new Shape();
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, c = Math.cos(a), n = Math.sin(a), p = (u: number, v: number, up = 0): P => [c * u - n * v, up, n * u + c * v];
      // Blades droop a little and end in a swept tip
      const droop = (u: number) => -0.012 * u * u * 0.35;
      r.rod(p(0.12, 0), p(0.95, 0), 0.07, 0x5c666e, 8); r.rod(p(0.45, 0.2), p(0.9, 0.16), 0.03, 0x8b9195, 5);
      for (const [u0, u1, w0, w1, o0, o1] of [[0.9, 1.6, 0.13, 0.25, 0, 0], [1.6, 4.2, 0.25, 0.25, 0, 0], [4.2, 7.2, 0.25, 0.25, 0, 0], [7.2, 8, 0.25, 0.14, 0, 0.14]]) for (const h of [0, 0.045]) r.quad(p(u0, -w0 + o0, droop(u0) + h), p(u1, -w1 + o1, droop(u1) + h), p(u1, w1 + o1, droop(u1)), p(u0, w0 + o0, droop(u0)), u0 > 7 ? 0xd9ab3f : DARK);
      const q = (u: number, v: number): P => [v * 0.4, c * u - n * v, n * u + c * v]; t.quad(q(0.12, -0.05), q(0.4, -0.11), q(0.4, 0.11), q(0.12, 0.05), DARK); t.quad(q(0.4, -0.11), q(1.3, -0.11), q(1.3, 0.11), q(0.4, 0.11), DARK); t.quad(q(1.3, -0.11), q(1.5, -0.08), q(1.5, 0.08), q(1.3, 0.11), 0xb5332c);
    }
    r.lathe('y', [0, 0, 0], [[-0.15, 0.2], [0, 0.26], [0.12, 0.2], [0.2, 0.08], [0.22, 0]], 0x5c666e, 16); t.drum('x', [0, 0, 0], -0.08, 0.1, 0.13, 0x5c666e, 12);
    this.rotor = r.mesh(); this.rotor.position.set(0, 2.75, -0.6);
    this.tail = t.mesh(); this.tail.position.set(0.25, 2.7, 9.6);
    const body = b.mesh();
    this.damage = largeDamage('helo', [body, this.tail]);
    this.group.add(body, this.rotor, this.tail, this.damage.group);
  }
  update(time: number) { this.rotor.rotation.y = time * 27; this.tail.rotation.x = time * 60; }
}
