import type { Vec3 } from './math';
import { SHELTER, SHELTERS } from './shelter';
import { AIRFIELD, landable, onStrip, region } from './terrain';

/** The yellow lines off the runway, and the taxiway they lead to. */
export const EXITS = [-150, 350, 1150], TAXIWAY = 170;
/** A paved piece of the airfield: its middle and half its size. The picture is drawn from the same numbers. */
export type Piece = readonly [x: number, z: number, w: number, d: number];
export const PAVING = {
  runway: [0, 0, AIRFIELD.halfWidth, AIRFIELD.halfLength], taxiway: [TAXIWAY, 500, 11, 700], exits: EXITS.map(z => [95, z, 75, 11] as const),
  apron: [260, 500, 80, 260], service: [[300, 205, 118, 7], [348, 470, 8, 272]],
} as const satisfies Record<string, Piece | readonly Piece[]>;
/** In front of the shelters and inside them. */
const YARDS = SHELTERS.map(z => [(TAXIWAY + SHELTER.x - SHELTER.back) / 2, z, (SHELTER.x - SHELTER.back - TAXIWAY) / 2, 11] as const);
const ALL: readonly Piece[] = [PAVING.runway, PAVING.taxiway, ...PAVING.exits, PAVING.apron, ...PAVING.service, ...YARDS];
/** Metres beside the edge that still count: nobody loses a wheel over a painted line. */
const EDGE = 2;
/** Grass or snow under the wheels, where you may roll but not fast. */
export function rough({ x, z }: Pick<Vec3, 'x' | 'z'>) {
  if (ALL.some(([X, Z, w, d]) => Math.abs(x - X) <= w + EDGE && Math.abs(z - Z) <= d + EDGE)) return false;
  if (region.road) { const p = onStrip(region.road, x, z); if (Math.abs(p.right) <= region.road.halfWidth + EDGE && Math.abs(p.along) <= region.road.long) return false; }
  return landable(x, z);
}
export const soil = () => region.winter ? 'snow' : 'grass';

/**
 * Wheels on grass. Up to `safe` metres a second (100 km/h) they only shake. Faster, they wear, the sooner the faster you are: about four seconds at
 * 145 km/h, less than one at landing speed. `drag`: how much soft ground slows you down. Then the legs fold in `fold` seconds, the jet slides on its
 * belly (`slide` m/s²) and lies `low` metres above the ground. `rest`: seconds it lies still before the flight is over.
 */
export const WHEELS = { safe: 28, last: 4, drag: 0.9, fold: 0.5, slide: 7, low: 1, rest: 2.5 };
/** How much of the wheels' life one second at this speed takes, 1 being all of it. */
export const wearing = (speed: number) => Math.max(0, (speed / WHEELS.safe) ** 2 - 1) / WHEELS.last;
