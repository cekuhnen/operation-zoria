import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import { Afterburner } from './afterburner';
import { missileMesh } from './arms';
import { enemyDamage } from './enemyDamage';
import { Hinged, type Pair, both } from './hinged';
import type { JetDamage } from './jetDamage';
import { type P, type Row, Shape, type Surface, placed } from './shape';
import { landingGear, settle } from './standing';
import { NEUTRAL, type Surfaces, moveSurfaces } from './surfaces';

const LIGHT = 0xb9c1c2, DEEP = 0x455b68, MID = 0x566c78, UNDER = 0x98a4aa, FAINT = 0x8b979e, RIM = 0xc6ccca, NOSE = 0xc3c8c5, JOINT = 0x52636d, DARK = 0x14171a, METAL = 0x4c4743, HOT = 0x6f6256, GLASS = 0x3b4038, RED = 0xb5332c, BAY = 0x949a92, WHITE = 0xd5d8d6;

/** Where the leading edge runs, this far out: the movable root, the body beside the engines, the wing. */
const edge = (x: number) => x < 1.15 ? -3.9 : x < 2.5 ? -3.9 + (x - 1.15) * 1.55 : x < 3.05 ? -1.8 + (x - 2.5) * 3.55 : 0.15 + (x - 3.05) * 1.19;
/** Square spots, as on the real jet: dark along the back and on the wings, light towards every edge. */
const squares = ([x, y, z]: P) => {
  const X = Math.abs(x), n = hash2(Math.floor(x / 0.24) + 90, Math.floor(z / 0.5) + 70);
  const far = X < 1.15 ? y * 2.1 - 0.35 + Math.min(0, (z + 7.9) * 0.8) : Math.min((z - edge(X)) * 0.62 - 1, (6.1 - X) * 0.9);
  return far + (n - 0.5) * 1.25 > 0 ? n > 0.86 ? MID : DEEP : LIGHT;
};
/** Below the squares are faint. */
const below = ([x, , z]: P) => hash2(Math.floor(x / 0.3) + 60, Math.floor(z / 0.55) + 40) > 0.72 ? FAINT : UNDER;
const finSquares = ([x, y, z]: P) => { const n = hash2(Math.floor(y / 0.17) + 30, Math.floor(z / 0.22) + 50 + Math.sign(x)), t = (y - 0.25) / 1.85; return Math.min(t * 3, (0.86 - t) * 3, (z - 3.5 - 1.4 * t) * 1.5, (6.3 - 0.85 * t - z) * 1.5) + (n - 0.5) * 1.1 > 0.35 ? DEEP : LIGHT; };

/** The two weapon bays in the belly, one behind the other: where each begins and ends. */
const BAYS = [[-2.5, 1.9], [2.35, 6.5]] as const;
/** The opening in the belly, in turns round the body. */
const SLOT = [22 / 32, 26 / 32] as const;
/** The small bays under the roots of the wings. */
const SIDE: Row[] = [[-1.65, 0.02, -0.14, -0.22, 2], [-1.1, 0.17, 0, -0.42, 1.8], [-0.2, 0.3, 0.05, -0.68, 1.7], [1.2, 0.3, 0.05, -0.7, 1.7], [2.3, 0.18, 0, -0.5, 1.8], [3.3, 0.02, -0.16, -0.24, 2]], SIDE_X = 2.52;
/** How far a door swings, and how many seconds it takes. */
const SWING = 1.7, PACE = 0.7;
/** The door beside the engine only hangs down, or it would strike the engine's bulge. */
const INNER = 0.8;

/** A flat-sided cruise missile with its wings folded, as it lies in the bay. */
function stowed() {
  const b = new Shape(), body = b.skin([[-2.05, 0.03, 0.02, -0.06, 2.4], [-1.75, 0.15, 0.12, -0.16, 3], [-1.2, 0.2, 0.17, -0.2, 5], [1.5, 0.2, 0.17, -0.2, 5], [2, 0.14, 0.12, -0.14, 4]], 0xbfc4c2, { sides: 16, steps: 2 });
  b.patch(body, -1.1, -1.02, 0, 1, 0x8a3a34, { nv: 16 }); b.drum('z', [0, -0.01, 2], 0, 0.03, 0.09, DARK, 12);
  for (const s of [-1, 1]) { b.box(s * 0.1, 0.1, 0.06, -0.235, -0.2, 0.8, 0x8f9694); for (const t of [-1, 1]) b.quad([s * 0.16, t * 0.12, 1.45], [s * 0.3, t * 0.24, 1.7], [s * 0.3, t * 0.24, 1.92], [s * 0.16, t * 0.12, 1.92], 0x8f9694); }
  return b.mesh();
}

/**
 * Su-57, modelled by hand after photographs from above, below, the side and behind, and published dimensions: 20.1 m long, 14.1 m across, 4.6 m high.
 * A wide flat body with the engines far apart, moving wing roots ahead of the intakes, small fins that turn as a whole, a sting between the nozzles,
 * two weapon bays in the belly and a small one under each wing root.
 */
export class Su57 {
  readonly group = new THREE.Group();
  /** Moving parts: the front of the wing roots, slats, flaps, ailerons, and tailplanes and fins that turn as a whole. */
  readonly parts: { root: Pair; slat: Pair; flap: Pair; aileron: Pair; tail: Pair; fin: Pair };
  /** The doors, the left leaf of each pair first: of the front bay, of the rear bay, and of the bay under each wing root. */
  readonly doors: { main: Pair[]; side: Pair[] };
  /** What lies in the bays. It is only drawn while the doors are open. */
  private inside = new THREE.Group();
  private stored: THREE.Object3D[] = [];
  private rails: { arm: THREE.Group; missile: THREE.Object3D; side: -1 | 1 }[] = [];
  private gape = { main: 0, side: 0 };
  private body = new THREE.Group();
  private flame: Afterburner;
  private angles: Surfaces = NEUTRAL;

  constructor() {
    const b = new Shape(), top = squares, skins: [typeof squares, typeof below] = [top, below];
    b.skin([[-10.05, 0.015, 0.02, -0.015, 2], [-9.6, 0.13, 0.13, -0.13, 1.9], [-8.9, 0.31, 0.27, -0.28, 1.85], [-8.1, 0.49, 0.42, -0.42, 1.85]], NOSE, { sides: 32 });
    const hull = b.skin([[-8.1, 0.49, 0.42, -0.42, 1.85], [-7.2, 0.66, 0.6, -0.52, 1.9], [-5.9, 0.84, 0.8, -0.62, 2], [-4.2, 0.99, 0.94, -0.72, 2.3], [-2.5, 1.12, 0.86, -0.86, 3], [0, 1.2, 0.7, -0.92, 3.6], [3, 1.16, 0.55, -0.82, 3.4], [5.4, 0.98, 0.42, -0.62, 3], [7.4, 0.72, 0.28, -0.4, 2.6], [8.7, 0.44, 0.16, -0.22, 2.2]], skins, { sides: 32, steps: 7, holes: BAYS.map(([a, z]) => [a, z, SLOT[0], SLOT[1]]) });
    b.skin([[8.7, 0.44, 0.16, -0.22, 2.2], [9.4, 0.25, 0.09, -0.12, 2], [10.05, 0.015, 0.01, -0.02, 2]], NOSE, { sides: 32, steps: 3 });
    for (const z of [-8.1, -6.9, -4.3, -3, 2.1, 6.8, 8.68]) b.patch(hull, z, z + 0.03, 0, 1, JOINT, { nv: 32 });
    for (const v of [0.02, 0.475]) { b.patch(hull, -8, -3.1, v, v + 0.003, JOINT, { nu: 14 }); b.frame(hull, -6.6, -5.9, v - 0.07, v, 0.025, 0.004, JOINT, 3, 3); }
    // Dark windows of sensors under the nose, the gun port on the right, and a flat side radar behind the radome
    for (const [z, v, l] of [[-7.5, 0.73, 0.24], [-7.5, 0.77, 0.2], [-6.4, 0.74, 0.26]]) b.patch(hull, z, z + l, v, v + 0.03, DARK, { nv: 2 });
    b.patch(hull, -6.3, -5.2, 0.055, 0.075, DARK, { nu: 5, lift: 0.016 });
    for (const v of [0.94, 0.5]) b.frame(hull, -7.9, -7.1, v, v + 0.06, 0.02, 0.004, JOINT, 4, 3);
    // The infrared searcher ahead of the windscreen, a little to the right, and the jammer's ball behind the cockpit
    b.lathe('z', [0.17, 0.56, -7.75], [[-0.17, 0], [-0.13, 0.1], [0, 0.16], [0.12, 0.13, LIGHT], [0.4, 0]], GLASS, 16);
    const spine = b.skin([[-4.75, 0.42, 1.2, 0.4, 2.1], [-3.4, 0.62, 1.12, 0.4, 2.2], [-1.4, 0.72, 0.94, 0.3, 2.3], [1.4, 0.72, 0.76, 0.2, 2.4], [4.4, 0.56, 0.52, 0.1, 2.4], [6.4, 0.3, 0.34, 0.1, 2.2]], top, { sides: 24 });
    b.lathe('y', [0, 1.05, -3.35], [[0, 0.15], [0.1, 0.15, WHITE], [0.2, 0.1], [0.24, 0]], MID, 14);
    for (const s of [0.13, 0.33]) for (let k = 0; k < 4; k++) b.patch(spine, -4.35 + k * 0.17, -4.27 + k * 0.17, s, s + 0.045, DARK, { nv: 2 });
    for (const z of [-2.4, 0.6, 3]) b.patch(spine, z, z + 0.03, 0.04, 0.46, JOINT, { nv: 12 });
    b.foil([[0, 0.9, -1.5], [0, 0.9, -1]], [[0, 1.25, -1.15], [0, 1.25, -0.95]], [0.02, 0.01], DEEP, { up: [1, 0, 0], chord: 4, span: 1 });

    // Canopy with its bow, seat and pilot
    const g = new Shape(), glass = g.skin([[-7.7, 0.04, 0.58, 0.45, 2.1], [-7.2, 0.3, 0.88, 0.4, 2.1], [-6.5, 0.48, 1.27, 0.45, 2.1], [-5.75, 0.53, 1.5, 0.5, 2.1], [-5.1, 0.5, 1.42, 0.55, 2.2], [-4.55, 0.41, 1.2, 0.55, 2.3]], 0x6b6e58, { sides: 28 });
    b.patch(glass, -6.55, -6.45, -0.02, 0.52, LIGHT, { nv: 18 });
    for (const z of [-4.68]) b.patch(glass, z, z + 0.12, -0.02, 0.52, DEEP, { nv: 18 });
    for (const v of [-0.012, 0.487]) b.patch(glass, -7.6, -4.6, v, v + 0.025, DEEP, { nu: 14 });
    b.patch(hull, -7.4, -4.8, 0.18, 0.32, 0x1d2226, { nu: 8, nv: 6, lift: 0.025 });
    b.through(placed(0, 0.5, -5.25, -0.3), () => { b.box(0, 0, 0.23, 0, 0.62, 0.08, DARK); b.box(0, -0.02, 0.15, 0.56, 0.78, 0.1, METAL); });
    b.skin([[-5.9, 0.05, 0.92, 0.62], [-5.7, 0.2, 1.02, 0.58], [-5.48, 0.21, 1, 0.58], [-5.33, 0.1, 0.9, 0.62]], 0x3f4a3a, { sides: 14, steps: 2 });
    b.skin([[-5.86, 0.03, 1.17, 1.1], [-5.8, 0.1, 1.24, 1.03], [-5.68, 0.125, 1.29, 1.01], [-5.56, 0.1, 1.25, 1.03], [-5.5, 0.02, 1.15, 1.11]], q => q[2] < -5.74 ? 0x15181c : WHITE, { sides: 14, steps: 2 });
    b.skin([[-7.25, 0.12, 0.76, 0.5], [-6.85, 0.34, 0.92, 0.5], [-6.65, 0.36, 0.92, 0.5]], 0x23282c, { sides: 12, steps: 2 });

    const pods: Surface[] = [];
    for (const s of [-1, 1] as const) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Engines far apart, each in its own bulge below the body. The mouth is raked: its upper and its inner edge stand further ahead
      b.through(([x, y, z]) => [x, y, z < 0.4 ? z + ((Math.abs(x) - 1.5) * 0.75 - (y + 0.75) * 0.95) * Math.min(1, (0.4 - z) / 1.2) : z], () => {
        const duct = b.skin([[-1.2, 0.56, -0.16, -1.34, 8], [-0.2, 0.62, -0.02, -1.44, 6], [1.6, 0.68, 0.24, -1.42, 4], [3.4, 0.69, 0.48, -1.18, 3], [5.4, 0.66, 0.62, -0.72, 2.2]], skins, { sides: 28, steps: 5, x: s * 1.52, front: false });
        b.skin([[-1.2, 0.52, -0.2, -1.3, 8], [0, 0.5, -0.26, -1.3, 6], [1.3, 0.34, -0.2, -0.95, 3]], 0x191d20, { sides: 28, x: s * 1.52, front: false, inside: true });
        for (const y of [-0.5, -0.75, -1]) b.quad(p(1.02, y, -0.4), p(2.02, y, -0.4), p(2.02, y + 0.05, 0.3), p(1.02, y + 0.05, 0.3), 0x262b2f);
        for (let k = 0; k < 28; k++) b.patch((u, v) => { const a = duct(-1.2, v); return u ? [s * 1.52 + (a[0] - s * 1.52) * 0.93, -0.75 + (a[1] + 0.75) * 0.94, -1.201] : a; }, 0, 1, k / 28, (k + 1) / 28, RIM);
        for (const z of [0.9, 2.6, 4.2, 5.34]) b.patch(duct, z, z + 0.03, 0.48, 1.02, JOINT, { nv: 16 });
        // Slots that let air out, in a square
        for (let k = 0; k < 5; k++) for (let n = 0; n < 5; n++) b.patch(duct, 0.5 + k * 0.11, 0.57 + k * 0.11, 0.72 + n * 0.014, 0.729 + n * 0.014, DARK);
      });
      // The rear of each engine is bare metal, burnt in rings, and ends in a round nozzle that can swivel
      const E = p(1.5, -0.04, 0), ring = (k: number) => [HOT, 0x5f554b, 0x7b6c5c, 0x57504a][k % 4];
      b.lathe('z', E, [[5.1, 0.645, ring(0)], [5.7, 0.645, ring(1)], [6.1, 0.64, ring(2)], [6.6, 0.63, ring(3)], [6.95, 0.625, ring(0)], [7.3, 0.62, METAL], [7.38, 0.6]], HOT, 28);
      const n = 22;
      for (let k = 0; k < n; k++) {
        const q = (t: number, r: number, z: number): P => { const a = (k + t) / n * Math.PI * 2; return [E[0] + Math.cos(a) * r, E[1] + Math.sin(a) * r, z]; };
        b.quad(q(0.04, 0.61, 7.36), q(0.96, 0.61, 7.36), q(0.96, 0.58, 8.1), q(0.04, 0.58, 8.1), k % 2 ? METAL : 0x59524b); b.quad(q(0.04, 0.58, 8.1), q(0.96, 0.58, 8.1), q(0.9, 0.47, 8.75), q(0.1, 0.47, 8.75), k % 2 ? 0x4f4944 : 0x3d3935);
        b.quad(q(-0.06, 0.59, 7.38), q(0.06, 0.59, 7.38), q(0.1, 0.455, 8.74), q(-0.1, 0.455, 8.74), DARK); b.quad(q(0, 0.455, 8.73), q(1, 0.455, 8.73), q(1, 0.52, 7.9), q(0, 0.52, 7.9), k % 2 ? 0x2b2826 : 0x37322f);
      }
      b.lathe('z', E, [[7.9, 0.52], [7.2, 0.42, 0x181614], [7.2, 0]], 0x2b2826, 20); b.lathe('z', E, [[7.4, 0.24], [7.32, 0.28], [7.25, 0.24]], METAL, 16);

      // The body runs out flat into the wing. Ahead of it the front of the root turns on its own
      const flat = b.foil([p(1.15, 0.05, -2.4), p(1.15, 0.05, 5.6)], [p(2.5, 0.02, -1.8), p(2.5, 0.02, 5.6)], [0.4, 0.27], skins, { part: [0.158, 1], part2: [0, 1], chord: 20, span: 5 });
      b.foil([p(0.7, 0.05, -2.4), p(0.7, 0.05, 5.2)], [p(1.15, 0.05, -2.4), p(1.15, 0.05, 5.6)], [0.46, 0.4], skins, { part: [0.158, 1], chord: 16, span: 1 });
      b.foil([p(2.5, 0.02, -1.8), p(2.5, 0.02, 5.6)], [p(3.05, 0, 0.15), p(3.05, 0, 5.95)], [0.27, 0.22], skins, { chord: 18, span: 2 });
      for (const f of [flat.top, flat.bottom]) for (const u of [0.02, 0.45, 0.75]) b.patch(f, u, u + 0.005, 0, 1, JOINT, { nv: 5 });
      const near = b.foil([p(3.05, 0, 0.65), p(3.05, 0, 5.95)], [p(3.7, -0.02, 1.4), p(3.7, -0.02, 6.6)], [0.22, 0.19], skins, { part: [0.086, 1], part2: [0.085, 1], chord: 16, span: 3 });
      const wing = b.foil([p(3.7, -0.02, 1.4), p(3.7, -0.02, 5.78)], [p(6.5, -0.1, 4.62), p(6.5, -0.1, 5.63)], [0.19, 0.065], skins, { part: [0.085, 0.856], part2: [0.205, 0.765], chord: 14, span: 12 });
      const tip = b.foil([p(6.5, -0.1, 4.12), p(6.5, -0.1, 6.05)], [p(7.05, -0.11, 4.98), p(7.05, -0.11, 5.55)], [0.065, 0.025], RIM, { chord: 8, span: 2 });
      for (const f of [wing.top, wing.bottom]) { for (const v of [0.02, 0.44, 0.97]) b.patch(f, 0, 1, v, v + 0.008, JOINT, { nu: 8 }); for (const u of [0.05, 0.5]) b.patch(f, u, u + 0.01, 0, 1, JOINT, { nv: 8 }); }
      b.patch(near.top, 0, 1, 0.02, 0.05, JOINT, { nu: 10 }); b.patch(tip.top, 0, 1, 0, 0.03, JOINT, { nu: 6 });
      b.drum('x', p(7.05, -0.11, 5.2), -0.03, 0.03, 0.04, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Slim fairings of the flap drives
      for (const [x, z] of [[3.9, 4.9], [5.2, 4.9]]) b.skin([[z - 0.6, 0.02, -0.13, -0.17], [z, 0.08, -0.06, -0.3], [z + 1.3, 0.02, -0.1, -0.16]], UNDER, { sides: 12, steps: 3, x: s * x });
      // Booms outside the engines carry the fins and the tailplanes
      const boom = b.skin([[2.3, 0.03, 0.22, 0.12, 2], [3.2, 0.2, 0.32, -0.18, 2.4], [5, 0.27, 0.3, -0.3, 3], [7.2, 0.24, 0.22, -0.28, 3], [9, 0.14, 0.05, -0.16, 2.6], [9.3, 0.04, -0.02, -0.1, 2]], skins, { sides: 18, x: s * 2.46 });
      b.patch(boom, 6.3, 6.33, 0, 1, JOINT, { nv: 18 });
      // The bay under the wing root, whose whole lower half opens
      pods.push(b.skin(SIDE, skins, { sides: 16, steps: 4, x: s * SIDE_X, holes: [[-1.1, 2.3, 9 / 16, 15 / 16]] }));
    }

    // Plain red stars on the wings and fins; no unit markings or numbers
    const star = (q: Shape, at: (a: number, c: number) => P, r: number) => { for (let n = 0; n < 10; n++) { const c = (k: number) => { const R = k % 2 ? r * 0.4 : r, a = k * Math.PI / 5; return at(Math.sin(a) * R, Math.cos(a) * R); }; q.tri(at(0, 0), c(n), c(n + 1), RED); } };
    for (const s of [-1, 1]) for (const y of [0.05, -0.19]) star(b, (a, c) => [s * 5.75 + a, y, 4.75 - c], 0.36);

    this.parts = {
      root: both([1.15, 0.05, -2.4], [2.5, 0.02, -1.8], (q, p) => {
        const f = q.foil([p(1.15, 0.05, -3.9), p(1.15, 0.05, -2.41)], [p(2.5, 0.02, -1.84), p(2.5, 0.02, -1.81)], [0.4, 0.27], [LIGHT, UNDER], { part: [0, 0.158], part2: [0, 0.003], chord: 7, span: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0.02, 0.1, 0, 0.9, RIM, { nv: 4 }); q.patch(g, 0.1, 0.97, 0.45, 0.46, JOINT, { nu: 4 }); }
      }),
      slat: both([3.05, 0, 0.65], [6.5, -0.1, 4.62], (q, p) => {
        q.foil([p(3.07, 0, 0.17), p(3.07, 0, 0.66)], [p(3.7, -0.02, 0.92), p(3.7, -0.02, 1.39)], [0.22, 0.19], [RIM, UNDER], { part: [0, 0.086], part2: [0, 0.085], chord: 5, span: 1 });
        q.foil([p(3.7, -0.02, 0.92), p(3.7, -0.02, 1.39)], [p(6.48, -0.1, 4.25), p(6.48, -0.1, 4.6)], [0.19, 0.065], [RIM, UNDER], { part: [0, 0.085], part2: [0, 0.205], chord: 5, span: 4 });
      }),
      flap: both([3.7, -0.02, 5.78], [5.05, -0.059, 5.71], (q, p) => {
        const f = q.foil([p(3.73, -0.02, 5.8), p(3.73, -0.02, 6.59)], [p(5.03, -0.058, 5.73), p(5.03, -0.058, 6.34)], [0.19, 0.13], skins, { part: [0.856, 1], part2: [0.82, 1], chord: 4, span: 5 });
        for (const g of [f.top, f.bottom]) q.patch(g, 0, 0.07, 0, 1, METAL, { nv: 3 });
      }),
      aileron: both([5.05, -0.059, 5.71], [6.5, -0.1, 5.63], (q, p) => {
        const f = q.foil([p(5.07, -0.059, 5.73), p(5.07, -0.059, 6.33)], [p(6.47, -0.1, 5.65), p(6.47, -0.1, 6.05)], [0.13, 0.065], skins, { part: [0.82, 1], part2: [0.765, 1], chord: 4, span: 5 });
        for (const g of [f.top, f.bottom]) q.patch(g, 0, 0.08, 0, 1, METAL, { nv: 3 });
      }),
      tail: both([2.7, -0.06, 7.8], [5.1, -0.08, 8.35], (q, p) => {
        const f = q.foil([p(2.74, -0.06, 5.8), p(2.74, -0.06, 9.3)], [p(5.05, -0.08, 8.05), p(5.05, -0.08, 8.75)], [0.1, 0.03], [([x, , z]) => z - 5.8 - (Math.abs(x) - 2.74) + (hash2(Math.floor(z / 0.4), Math.floor(x / 0.25) + 40) - 0.5) * 1.6 < 2.2 && Math.abs(x) < 3.3 + hash2(Math.floor(z / 0.4) + 9, 4) * 0.7 ? DEEP : LIGHT, UNDER], { chord: 10, span: 7 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.05, 0, 1, RIM, { nv: 5 }); q.patch(g, 0.08, 0.95, 0.5, 0.51, JOINT, { nu: 6 }); }
      }),
      fin: ([-1, 1] as const).map(s => new Hinged([s * 2.62, 0.22, 5.05], [s * 3.5, 2.1, 5.25], q => {
        const lean: P = [s * 0.906, -0.423, 0], f = q.foil([[s * 2.63, 0.25, 3.5], [s * 2.63, 0.25, 6.35]], [[s * 3.5, 2.1, 4.9], [s * 3.5, 2.1, 5.5]], [0.1, 0.035], finSquares, { up: lean, chord: 12, span: 11 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.05, 0, 1, RIM, { nv: 5 }); q.patch(g, 0, 1, 0.88, 1, RIM, { nu: 8 }); q.patch(g, 0.06, 0.95, 0, 0.012, JOINT, { nu: 6 }); }
        star(q, (a, c) => f.top(0.52 + a * 0.42, 0.42 + c * 0.48, 0.02), 0.34);
      })) as Pair,
    };

    // The doors are cut out of the same skins, so that they close without a step. Each hangs from the outer edge of its bay
    const leaf = (on: Surface, a: number, z: number, hinge: number, free: number) => {
      const up = hinge < 0.75, from = on(a, hinge), to = on(z, hinge), [v0, v1] = up ? [hinge, free] : [free, hinge], m = 10;
      return new Hinged(from, to, q => {
        q.patch(on, a, z, v0, v1, below, { nu: m, nv: 3, lift: 0 }); q.patch((u, v) => on(u, v, -0.035), a, z, v0, v1, BAY, { nu: m, nv: 3, lift: 0 });
        // Saw teeth at the ends, drawn on the skin of the door
        for (const [e, d] of [[a, 1], [z, -1]]) for (let k = 0; k < 3; k++) { const c = (t: number) => v0 + (v1 - v0) * t; q.tri(on(e, c(k / 3), 0.008), on(e, c((k + 1) / 3), 0.008), on(e + d * 0.14, c((k + 0.5) / 3), 0.008), JOINT); }
        for (const v of [v0, v1]) for (let k = 0; k < m; k++) { const u = (t: number) => a + (z - a) * t; q.quad(on(u(k / m), v), on(u((k + 1) / m), v), on(u((k + 1) / m), v, -0.035), on(u(k / m), v, -0.035), JOINT); }
      });
    };
    // Half a turn is the left side: a leaf that hangs there is the left one
    const pair = (on: Surface, a: number, z: number, v0: number, v1: number): Pair => [leaf(on, a, z, v0, 0.75), leaf(on, a, z, v1, 0.75)];
    this.doors = { main: BAYS.map(([a, z]) => pair(hull, a, z, SLOT[0], SLOT[1])), side: pods.map(on => pair(on, -1.1, 2.3, 9 / 16, 15 / 16)) };

    // What can be seen once they are open
    const box = new Shape();
    for (const [a, z] of BAYS) {
      const roof = -0.16, m = 8, l = (u: number, d = 0.03): P => hull(u, SLOT[0], -d), r = (u: number): P => hull(u, SLOT[1], -0.03);
      for (let k = 0; k < m; k++) { const u = a + (z - a) * k / m, w = a + (z - a) * (k + 1) / m; for (const e of [l, r]) { const [x0, y0] = e(u), [x1, y1] = e(w); box.quad([x0, y0, u], [x1, y1, w], [x1, roof, w], [x0, roof, u], k % 2 ? BAY : 0x868c85); } box.quad([l(u)[0], roof, u], [l(w)[0], roof, w], [r(w)[0], roof, w], [r(u)[0], roof, u], k % 2 ? 0x7f8276 : 0x888b7e); box.rod([l(u)[0], roof - 0.03, u], [r(u)[0], roof - 0.03, u], 0.025, 0x6d7066, 5); }
      for (const u of [a, z]) box.quad([l(u)[0], l(u)[1], u], [r(u)[0], r(u)[1], u], [r(u)[0], roof, u], [l(u)[0], roof, u], BAY);
      for (const x of [-0.24, 0.24]) { box.box(x, (a + z) / 2, 0.05, roof - 0.16, roof, 1.1, 0x5b5e57); box.rod([x * 2, roof - 0.06, a + 0.1], [x * 2, roof - 0.06, z - 0.1], 0.018, 0x8a3a34, 5); const m = stowed(); m.position.set(x, -0.5, (a + z) / 2); this.stored.push(m); this.inside.add(m); }
    }
    for (const s of [-1, 1] as const) {
      box.quad([s * (SIDE_X - 0.27), -0.2, -1.05], [s * (SIDE_X + 0.27), -0.2, -1.05], [s * (SIDE_X + 0.2), -0.2, 2.25], [s * (SIDE_X - 0.2), -0.2, 2.25], 0x3b3f3c);
      const arm = new THREE.Group(), rail = new Shape(), missile = missileMesh();
      rail.box(0, 0.2, 0.05, 0.08, 0.17, 1, METAL); for (const z of [-0.5, 0.8]) rail.rod([0, 0.15, z], [0, 0.5, z + 0.25], 0.03, METAL, 6);
      arm.add(rail.mesh(), missile); arm.position.set(s * SIDE_X, -0.36, 0.55); this.rails.push({ arm, missile, side: s }); this.inside.add(arm);
    }
    this.inside.add(box.mesh()); this.inside.visible = false;

    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.5; m.depthWrite = false;
    const shell = b.mesh(), moving = [...Object.values(this.parts).flat(), ...this.doors.main.flat(), ...this.doors.side.flat()].map(h => h.mesh);
    this.flame = new Afterburner([[-1.5, -0.04, 8.73], [1.5, -0.04, 8.73]], 0.45);
    this.damage = enemyDamage('su57', [shell, ...moving], { flame: this.flame });
    this.body.add(shell, pane, this.inside, ...moving, this.damage.group);
    this.gear = landingGear({ y: -2.5, nose: { x: 0, z: -3.7, top: -0.65, r: 0.34, twin: 0.2 }, main: { x: 2.3, z: 1.6, top: -0.4, r: 0.52 } }).mesh();
    this.gear.visible = false;
    this.group.add(this.body, this.flame.group, this.gear);
  }
  private gear: THREE.Mesh;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe, burnt = false) { this.damage.show(f, burnt); }
  /** On the ground it stands on its wheels, or lies there burnt. */
  update(_time: number, dead = false, _still = false, _empty = false, wheels = false) { settle(this.body, this.gear, wheels, dead, 1.5); }

  /** Move the doors towards open or shut. `left`: how many cruise missiles are still in the belly. */
  hatches({ main = false, side = false, left = 4 }: Hatches, dt: number) {
    const now = this.gape, go = (a: number, open: boolean) => Math.max(0, Math.min(1, a + (open ? dt : -dt) / PACE)), ease = (k: number) => k * k * (3 - 2 * k);
    now.main = go(now.main, main); now.side = go(now.side, side);
    const swing = ([l, r]: Pair, k: number, a = SWING, b = SWING) => { l.turn(-a * ease(k)); r.turn(b * ease(k)); };
    for (const d of this.doors.main) swing(d, now.main);
    swing(this.doors.side[0], now.side, SWING, INNER); swing(this.doors.side[1], now.side, INNER, SWING);
    this.inside.visible = now.main > 0 || now.side > 0;
    this.stored.forEach((m, i) => { m.visible = now.main > 0 && i < left; });
    // The heat seeker is pushed down clear of its bay once the doors are half open.
    for (const { arm, side: s } of this.rails) { const k = ease(Math.max(0, now.side * 2 - 1)); arm.visible = now.side > 0; arm.position.set(s * (SIDE_X + 0.1 * k), -0.36 - 0.5 * k, 0.55 - 0.2 * k); }
  }
  /** How far the doors are open, 0 to 1. */
  get open() { return this.gape; }

  /** Swing the moving parts towards these angles, and light the afterburners. */
  steer(want: Surfaces, burning: boolean, time: number, dt: number) {
    const a = this.angles = moveSurfaces(this.angles, want, dt), t = this.parts;
    for (const i of [0, 1] as const) {
      // In a hard turn the front of the wing roots and the slats bend down into the wind.
      t.root[i].turn(-a.slat * 1.1);
      t.slat[i].turn(-a.slat);
      t.flap[i].turn(a.outer[i] * 0.6);
      t.aileron[i].turn(a.outer[i]);
      t.tail[i].turn(a.canard[i]);
      // It has no air brake: both fins turn against each other instead.
      t.fin[i].turn((a.rudder + (i ? a.brake : -a.brake)) * 0.7);
    }
    this.flame.update(burning, time);
  }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
/** What is open: the bays in the belly, or those under the wing roots, and how many cruise missiles are still inside. */
export interface Hatches { main?: boolean; side?: boolean; left?: number }
