import * as THREE from 'three';
import { CROSSINGS, SPAN } from '../sim/bridge';
import { type P, Shape, camouflage, placed } from './shape';

export type Crossing = 'bridge' | 'longbridge';
const GREEN = 0x5a6442, DARK = 0x3f4732, STEEL = 0x74787a, TREAD = 0x575c52, RUB = 0x25282a, EARTH = 0x8b7a58, ROPE = 0x8a7f66;
/** Metres of the shorter and the longer bridge, ramps included. */
const wides = CROSSINGS.map(c => c.wide), LONG: Record<Crossing, number> = { bridge: Math.max(...wides.filter(w => w <= 60)) + SPAN.bank * 2, longbridge: Math.max(...wides) + SPAN.bank * 2 };

/** One float with its piece of the road: a flat hull across the river, both ends sloping up out of the water. The deck is at height 0. */
function float(b: Shape, long: number, i: number) {
  const paint = camouflage([GREEN, GREEN, DARK, 0x666b48], 2.2), l = long / 2 - 0.06, row: [number, number][] = [[-4.6, -0.28], [-3.5, -1.55], [3.5, -1.55], [4.6, -0.28]];
  for (const s of [-1, 1]) {
    for (let k = 1; k < row.length; k++) b.quad([row[k - 1][0], row[k - 1][1], -l], [row[k][0], row[k][1], -l], [row[k][0], row[k][1], l], [row[k - 1][0], row[k - 1][1], l], DARK);
    const side: P[] = [[-4.6, -0.28, s * l], [-3.5, -1.55, s * l], [3.5, -1.55, s * l], [4.6, -0.28, s * l]];
    if (s > 0) b.quad(side[0], side[1], side[2], side[3], paint); else b.quad(side[3], side[2], side[1], side[0], paint);
  }
  b.box(0, 0, 4.6, -0.3, -0.08, l, paint, TREAD, 0.03);
  // Two tracks with ribs across them, and a kerb on both sides
  for (const s of [-1, 1]) {
    b.box(s * 1.55, 0, 1.05, -0.08, 0, l, TREAD, i % 2 ? 0x5f6459 : 0x646a5d, 0.02);
    for (let z = -l + 0.5; z < l; z += 0.9) b.box(s * 1.55, z, 1.0, 0, 0.04, 0.05, STEEL);
    b.box(s * 2.85, 0, 0.09, -0.08, 0.24, l, GREEN); b.box(s * 4.1, l - 0.5, 0.12, -0.08, 0.3, 0.12, STEEL); b.box(s * 4.1, -l + 0.5, 0.12, -0.08, 0.3, 0.12, STEEL);
  }
  // Locks between two floats
  for (const x of [-3.6, 0, 3.6]) b.box(x, l + 0.05, 0.22, -0.4, -0.02, 0.1, STEEL);
}
/** A small boat that holds the bridge against the stream. */
function pusher(b: Shape, x: number, z: number, turn: number) {
  b.through(placed(x, -1.05, z, 0, turn), () => {
    b.skin([[-3.6, 0.5, 0.75, -0.1, 3], [-2.4, 1.15, 0.7, -0.45, 3.4], [2.6, 1.2, 0.6, -0.45, 3.6], [3.4, 1.05, 0.55, -0.3, 3.6]], [GREEN, DARK], { sides: 18, steps: 2 });
    b.box(0, -0.3, 0.8, 0.6, 1.75, 0.75, GREEN, DARK); b.box(0, -1.07, 0.66, 1.1, 1.62, 0.03, 0x2d3a3c); for (const s of [-1, 1]) b.box(s * 0.82, -0.3, 0.02, 1.1, 1.6, 0.5, 0x2d3a3c);
    b.box(0, 2, 0.7, 0.5, 0.95, 0.7, DARK); for (const s of [-1, 1]) b.drum('z', [s * 0.6, 0.35, -3.6], -0.15, 0.1, 0.22, RUB, 10);
  });
}
/** The way up to the bridge: a ramp and worn earth on the bank. `s` is the end of the bridge. */
function ramp(b: Shape, end: number, s: number) {
  const z = (m: number) => s * (end - m), q = (x: number, y: number, m: number): P => [x, y, z(m)], top = SPAN.bank - 1, drop = -SPAN.deck;
  const flat = (x0: number, x1: number, a: number, ya: number, c: number, yc: number, hex: number) => { const p = [q(x0, ya, a), q(x1, ya, a), q(x1, yc, c), q(x0, yc, c)] as const; if (s > 0) b.quad(p[3], p[0], p[1], p[2], hex); else b.quad(p[2], p[1], p[0], p[3], hex); };
  for (const x of [-1.55, 1.55]) { flat(x - 1.05, x + 1.05, 2, drop + 0.12, top, 0, TREAD); for (let m = 2.6; m < top; m += 1) b.box(x, z(m), 1.0, drop + 0.12 + (m - 2) / (top - 2) * (-drop - 0.12), drop + 0.17 + (m - 2) / (top - 2) * (-drop - 0.12), 0.05, STEEL); }
  for (const x of [-2.75, 2.75]) flat(x - 0.12, x + 0.12, 2, drop + 0.3, top, 0.2, GREEN);
  b.box(0, z(top / 2 + 3), 2.4, drop - 0.5, drop * 0.55, top / 2 - 3, DARK);
  // Where the lorries have worn the bank down
  flat(-3.4, 3.4, -24, drop + 0.08, 3, drop + 0.1, EARTH); for (const x of [-1.4, 1.4]) flat(x - 0.4, x + 0.4, -34, drop + 0.1, 2, drop + 0.13, 0x74664a);
  // Ropes to posts on the bank
  for (const x of [-7, 7]) { b.rod([x, drop - 0.4, z(1)], [x, drop + 0.9, z(1)], 0.09, 0x5f5238, 7); b.rod([x, drop + 0.7, z(1)], [Math.sign(x) * 4.2, 0, z(SPAN.bank + 3)], 0.03, ROPE, 4); }
}

/** An army bridge of steel floats, made up for this game. Its road runs along z, and the origin is the middle of the deck. Broken, a piece is missing and the rest has swung loose. */
export class FloatingBridge {
  readonly group = new THREE.Group();
  private whole: THREE.Mesh;
  private broken: THREE.Mesh;
  constructor(what: Crossing) {
    const end = LONG[what] / 2, water = LONG[what] - SPAN.bank * 2 + 2, n = Math.round(water / 6.8), long = water / n, draw = (cut: boolean) => {
      const b = new Shape();
      for (let i = 0; i < n; i++) {
        const z = (i - (n - 1) / 2) * long, k = i - (n - 1) / 2, near = Math.abs(k);
        if (!cut) b.through(placed(0, 0, z), () => float(b, long, i));
        // The middle has sunk; what is left hangs down towards the gap and drifts with the stream.
        else if (near > 1.1) { const loose = Math.max(0, 1 - (near - 1.1) / (n / 2)); b.through(placed(loose * loose * 9 * (k > 0 ? 1 : 0.6), -loose * 0.75, z, Math.sign(k) * loose * 0.14, Math.sign(k) * -loose * 0.5, loose * 0.2), () => float(b, long, i)); }
      }
      for (const s of [-1, 1]) ramp(b, end, s);
      if (!cut) { pusher(b, 7.2, -water * 0.2, Math.PI / 2); pusher(b, 7.2, water * 0.24, Math.PI / 2); } else pusher(b, 12, water * 0.3, 0.7);
      return b.mesh();
    };
    this.whole = draw(false);
    this.broken = draw(true);
    this.broken.visible = false;
    this.group.add(this.whole, this.broken);
  }
  update(_time: number, dead = false) { this.whole.visible = !dead; this.broken.visible = dead; }
}

/** A parachute lying in the grass, with its lines and a pack beside it. The pilot has hidden. */
export function canopyMesh() {
  const b = new Shape(), n = 16, m = 5, at = (i: number, j: number): P => { const a = i / n * Math.PI * 2, r = j / m, fold = Math.sin(a * 5) * 0.16 + Math.sin(a * 3 + 1) * 0.1; return [Math.cos(a) * r * (3.6 + fold * 2), 0.05 + (1 - r) * 0.45 + Math.max(0, fold) * r * (1 - r) * 5, Math.sin(a) * r * (2.5 + fold * 3)]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const hex = (i >> 1) % 2 ? 0xe8763a : 0xf1efe6; if (j) b.quad(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), hex); else b.tri(at(0, 0), at(i + 1, 1), at(i, 1), hex); }
  for (let k = 0; k < 7; k++) b.rod([3 + (k % 2) * 0.3, 0.12, -1.5 + k * 0.5], [7.6, 0.08, 0.6], 0.015, 0xd5d8d6, 3);
  b.box(7.9, 0.6, 0.3, 0, 0.35, 0.22, 0x4c5a3c); b.box(8.5, 1.2, 0.22, 0, 0.25, 0.4, 0x7a6a48);
  const g = new THREE.Group();
  g.add(b.mesh());
  return g;
}
