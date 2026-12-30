import * as THREE from 'three';
import { SHELTERS } from '../sim/shelter';
import { hangar, lorry, tower } from './base';
import { type P, Shape, placed } from './shape';

/** A straight piece of pavement on the ground, from one end to the other, and half its width. */
export interface Strip { from: [number, number]; to: [number, number]; half: number }
/** A lamp seen from far away: where, its colour (above 1 it glows), and its size in metres. */
export interface Spark { at: P; hue: P; size: number }
/** Something that throws a long shadow: its outline on the ground, and its height. */
export interface Bulk { foot: [number, number][]; high: number }
/** One of the other shelters: the middle of its doorway, and its number. */
export interface Berth { x: number; z: number; number: number }

const DARK = 0x2a2f34, FRAME = 0x59636a, WHITE = 0xe9e4d4, ORANGE = 0xc8551f, CONCRETE = 0x9c9a92;
/** The colours of window glass in the buildings of the airfield, and of the glass room on top of the tower. */
const GLASS = 0x2c4450, CAB = 0x3f6473;
const WARM: P = [2.6, 1.75, 0.85], RUNWAY: P = [3.2, 2.9, 2.3], BLUE: P = [0.25, 0.6, 3.2], RED: P = [3.4, 0.35, 0.2];
/** The tower, the large hangar and the runway, right of your shelter. The other shelters stand to its left. */
const TOWER = { x: -78, z: 124, turn: -1.9 }, HALL = { x: -66, z: 196, turn: -1.9 }, RUNWAY_AT = { x: -128, z: 100, turn: [-0.45, 0.893], half: 22, long: 200 };
const MASTS: [number, number][] = [[37, 30], [-17, 44]], SOCK: [number, number] = [-40, 55];
/** A shelter's half width with the earth over it, and how deep it is. */
const EARTH = 15.5, DEEP = 44;

/** Metres from a point to a strip's edge; below zero on it. */
export function beside(s: Strip, x: number, z: number) {
  const ux = s.to[0] - s.from[0], uz = s.to[1] - s.from[1], t = Math.min(1, Math.max(0, ((x - s.from[0]) * ux + (z - s.from[1]) * uz) / (ux * ux + uz * uz)));
  return Math.hypot(x - s.from[0] - ux * t, z - s.from[1] - uz * t) - s.half;
}

/**
 * What else of the base you see from the window: shelters one and two in line with yours, the taxiway past them all, and to the right the tower,
 * a hangar and the lamps of the runway. `spot` gives a place by the doorway of your shelter: metres to its left as you see it, and metres behind the doors.
 */
export function airbase(spot: (left: number, behind: number) => [number, number]) {
  const gap = SHELTERS[2] - SHELTERS[1], berths = [1, 2].map((k): Berth => { const [x, z] = spot(gap * k, 0); return { x, z, number: 3 - k }; });
  const [rx, rz] = RUNWAY_AT.turn, runway: Strip = { from: [RUNWAY_AT.x, RUNWAY_AT.z], to: [RUNWAY_AT.x + rx * RUNWAY_AT.long, RUNWAY_AT.z + rz * RUNWAY_AT.long], half: RUNWAY_AT.half };
  const taxi: Strip = { from: spot(175, -52), to: spot(-135, -52), half: 8 }, toTower = spot(-57, -52);
  const strips: Strip[] = [taxi, runway, ...[1, 2].map(k => ({ from: spot(gap * k, -52), to: spot(gap * k, -1), half: 8 })), { from: toTower, to: [TOWER.x, TOWER.z - 14], half: 13 }];

  const b = new Shape(), at = (o: { x: number; z: number; turn: number }, draw: () => void) => b.through(placed(o.x, 0, o.z, 0, o.turn), draw), sparks: Spark[] = [];
  at(TOWER, () => tower(b, 0, 0, 0)); at(HALL, () => hangar(b, 0, 0, 0, 0.12, 1));
  lorry(b, TOWER.x + 10, 0, TOWER.z - 22, 0.35, 'fire'); lorry(b, TOWER.x + 3, 0, TOWER.z - 24, 0.35, 'fire'); lorry(b, TOWER.x - 7, 0, TOWER.z - 23, 0.2, 'fuel');
  { const [x, z] = spot(gap + 12, -9); lorry(b, x, 0, z, 1.2, 'cargo'); }
  // Masts with floodlights, near enough to move against the shelters when you lean
  for (const [x, z] of MASTS) {
    b.box(x, z, 0.7, -0.2, 0.5, 0.7, CONCRETE); b.lattice([x, 0.5, z], 14, 0.55, 0.3, 9, 0.045, FRAME); b.box(x, z, 1.5, 14.5, 14.62, 0.2, FRAME, undefined, 0);
    for (const q of [-1.1, 0, 1.1]) { b.box(x + q, z + 0.25, 0.34, 14.65, 15.15, 0.16, DARK); sparks.push({ at: [x + q, 14.85, z + 0.45], hue: [2.2, 2.05, 1.7], size: 0.5 }); }
  }
  // The windsock hangs almost limp on a calm evening
  {
    const [x, z] = SOCK, ring = (k: number): [P, number] => [[x + 0.35 + k * 0.62, 6.3 - 0.16 * k * k, z + k * 0.2], 0.42 - k * 0.05]; b.rod([x, 0, z], [x, 6.6, z], 0.07, WHITE, 8);
    for (let k = 0; k < 5; k++) { const [a, r] = ring(k), [c, q] = ring(k + 1); b.rod(a, c, r, k % 2 ? WHITE : ORANGE, 14, q); }
    sparks.push({ at: [x, 6.75, z], hue: RED, size: 0.3 });
  }
  // Lamps: blue along the taxiway, white along the runway, green where it begins; red on the tower, warm over the doors
  const along = (s: Strip, every: number, high: number, hue: P, size: number) => {
    const ux = s.to[0] - s.from[0], uz = s.to[1] - s.from[1], long = Math.hypot(ux, uz);
    for (let d = every / 2; d < long; d += every) for (const q of [-1, 1]) {
      const x = s.from[0] + (ux * d - q * uz * (s.half + 0.8)) / long, z = s.from[1] + (uz * d + q * ux * (s.half + 0.8)) / long;
      if (Math.abs(x) < 24 || strips.some(o => o !== s && beside(o, x, z) < 0.3)) continue;
      b.rod([x, 0, z], [x, high, z], 0.03, FRAME, 5); sparks.push({ at: [x, high + 0.06, z], hue, size });
    }
  };
  along(taxi, 20, 0.35, BLUE, 0.2); along(runway, 20, 0.6, RUNWAY, 0.8);
  for (let k = -3; k <= 3; k++) sparks.push({ at: [runway.from[0] - rz * k * 6, 0.4, runway.from[1] + rx * k * 6], hue: [0.3, 2.8, 1.1], size: 0.7 });
  sparks.push({ at: [TOWER.x, 37.2, TOWER.z], hue: RED, size: 0.7 });
  for (const k of [1, 2]) for (const s of [-4, 4]) { const [x, z] = spot(gap * k + s, -1.4); sparks.push({ at: [x, 6.95, z], hue: WARM, size: 0.4 }); }
  { const m = placed(HALL.x, 0, HALL.z, 0, HALL.turn); sparks.push({ at: m([-38.6, 7.8, 0]), hue: WARM, size: 0.9 }); }

  const box = (o: { x: number; z: number; turn: number }, w: number, d: number): [number, number][] => { const m = placed(o.x, 0, o.z, 0, o.turn); return ([[-w, -d], [w, -d], [w, d], [-w, d]] as const).map(([x, z]) => { const p = m([x, 0, z]); return [p[0], p[2]]; }); };
  const bulks: Bulk[] = [
    { foot: box(TOWER, 11, 9), high: 7.5 }, { foot: box(TOWER, 5, 5), high: 28 }, { foot: box(TOWER, 7, 7), high: 33 }, { foot: box(HALL, 34, 38), high: 13 }, { foot: box(HALL, 34, 20), high: 20 },
    ...[1, 2].flatMap(k => [[EARTH, 5], [11, 8], [6, 9.8]].map(([w, high]) => ({ foot: ([[-w, 0], [w, 0], [w, DEEP], [-w, DEEP]] as const).map(([a, c]) => spot(gap * k + a, c)), high }))),
  ];
  const yards: Strip[] = [...strips, { from: [TOWER.x, TOWER.z], to: [TOWER.x + 0.1, TOWER.z], half: 15 }, { from: [HALL.x, HALL.z], to: [HALL.x + 0.1, HALL.z], half: 54 }, ...[1, 2].map(k => ({ from: spot(gap * k, 0), to: spot(gap * k, DEEP), half: EARTH }))];
  return {
    berths, strips, sparks, bulks,
    /** Metres from there to the nearest pavement or building. */
    room: (x: number, z: number) => Math.min(...yards.map(s => beside(s, x, z))),
    /** Buildings, vehicles, masts and lamp posts. */
    geometry: () => lightUp(b.geometry()),
  };
}

/** This colour always shines like a lit window. */
export const LIT = CAB;
/** Somebody is still at work: light in the glass room of the tower, and in some of the windows. A colour above 1.5 glows by as much as it is above. */
export function lightUp(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position'), c = g.getAttribute('color'), glass = new THREE.Color(GLASS), cab = new THREE.Color(CAB), is = (i: number, q: THREE.Color) => Math.abs(c.getX(i) - q.r) + Math.abs(c.getY(i) - q.g) + Math.abs(c.getZ(i) - q.b) < 1e-4;
  // A pane is two triangles with the same colour.
  for (let i = 0; i + 5 < p.count; i += 3) {
    const top = is(i, cab); if (!top && !is(i, glass)) continue;
    const pair = is(i + 3, top ? cab : glass) ? 6 : 3, at = Math.floor(i / 6), on = top || (at * 7919 % 13) < 4, k = top ? 0.4 : 0.75;
    if (on) for (let j = 0; j < pair; j++) c.setXYZ(i + j, 1.5 + 1.05 * k, 1.5 + 0.74 * k, 1.5 + 0.4 * k);
    i += pair - 3;
  }
  return g;
}
