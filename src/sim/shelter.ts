import type { Flight } from './flight';
import { type Vec3, clamp, v3 } from './math';
import { FIELD } from './terrain';

/**
 * Your shelter, number three, beside the taxiway: a steel arch under earth, closed at the back, with doors that slide apart. It is the same place
 * on the arming screen and on the airfield, so its measures live here. Metres from the jet that stands in it, nose towards the doors.
 */
export const SHELTER = {
  /** Where the jet stands. It looks west, across the taxiway. */ x: 246, z: 1000,
  /** Half the width of the arch at the floor, and how high it is. */ wide: 10.2, high: 7.4,
  /** The doors and the back wall, metres ahead of the jet. */ front: 24, back: -10.5,
  /** Half the opening, and its height. */ door: { wide: 7, high: 5.5 },
  /** Half the width of the earth over it, and how thick the ends are. */ earth: 15, thick: 1,
  /** Seconds the doors take. */ slide: 7,
  /** So far ahead you are out, and the doors close behind you. */ clear: 42,
};
/** The three shelters, from north to south: of Three, of Two, and yours. A friend who flies as Two has the middle one. */
export const SHELTERS = [860, 930, SHELTER.z];
/** Which one is yours: how far south of the runway's middle it lies. */
export const berthOf = (s: Pick<Flight, 'berth'>) => s.berth ?? SHELTER.z;
/** Where a place on the airfield lies, seen from the jet in its shelter. */
export const inShelter = (p: { x: number; z: number }, berth = SHELTER.z) => ({ ahead: SHELTER.x - p.x, right: berth - p.z });
/** Under the roof. */
export const covered = (p: { x: number; z: number }, berth = SHELTER.z) => { const { ahead, right } = inShelter(p, berth); return ahead > SHELTER.back && ahead < SHELTER.front && Math.abs(right) < SHELTER.wide; };

/** So near on the ground the doors open for a jet that comes home. */
export const NEAR = 260;
/**
 * Your doors. Open while the engine starts or runs, shut behind you, open again when you come back, and shut once you stand inside with the engine off.
 * Nobody shuts them on a jet that stands in the way.
 */
export function slide(s: Flight, dt: number) {
  if (s.flown) s.door ??= 0;
  if (s.door === undefined) return;
  const on = s.starting || s.spin >= 1, berth = berthOf(s), { ahead, right } = inShelter(s.pos, berth);
  const goal = s.flown ? !s.onGround || Math.hypot(ahead, right) > NEAR ? 0 : covered(s.pos, berth) && ahead < SHELTER.front - 9 ? +on : 1 : ahead > SHELTER.clear ? 0 : on ? 1 : s.door;
  s.door += clamp(goal - s.door, -dt / SHELTER.slide, dt / SHELTER.slide);
}

/** A wall on the ground, across and along the airfield: its middle and half its size. */
export type Wall = readonly [x: number, z: number, w: number, d: number];
const E = SHELTER.earth, OUT = SHELTER.x - SHELTER.front - SHELTER.thick / 2, LONG = (SHELTER.front - SHELTER.back) / 2 + SHELTER.thick, MIDDLE = SHELTER.x - (SHELTER.front + SHELTER.back) / 2;
/** Everything on the airfield that a jet from this shelter cannot drive through. */
const walls = (berth: number): Wall[] => [
  ...[0, 1, 2, 3].map(i => [390, 320 + i * 120, 34, 40] as const), [300, 150, 11, 9], [345, 90, 22, 11], [395, 95, 12, 16], [232, 150, 20, 10], [248, 143, 2.6, 2.6], [398, 170, 19, 5.5], [405, 40, 2.6, 2.6],
  ...SHELTERS.filter(z => z !== berth).map(z => [MIDDLE, z, LONG, E] as const),
  // Yours has only its sides, its back and the posts of its doors.
  ...[-1, 1].flatMap(s => [[MIDDLE, berth + s * (SHELTER.wide + E) / 2, LONG, (E - SHELTER.wide) / 2] as const, [OUT, berth + s * (SHELTER.door.wide + E) / 2, SHELTER.thick / 2, (E - SHELTER.door.wide) / 2] as const]),
  [SHELTER.x - SHELTER.back + 2, berth, 2, E],
];
const BY_BERTH = new Map(SHELTERS.map(z => [z, walls(z)]));
export const WALLS = BY_BERTH.get(SHELTER.z)!;
/** The outline of the jet, to the right and ahead of its middle: nose, canard, wing, tail and back. A point every half metre, or a post would slip between two of them. */
const OUTLINE = (() => {
  const half = [[0, 8.6], [0.9, 5], [2.2, 2.4], [4.3, -4.2], [1, -5.8]], round = [...half, ...half.slice(1).reverse().map(([x, y]) => [-x, y])], out: [number, number][] = [];
  round.forEach(([x, y], i) => { const [p, q] = round[(i + 1) % round.length], n = Math.ceil(Math.hypot(p - x, q - y) / 0.5); for (let k = 0; k < n; k++) out.push([x + (p - x) * k / n, y + (q - y) * k / n]); });
  return out;
})();
/** Faster than this into a wall is the end of the flight, in metres a second. Slower, the wheels just stop, and you can still turn away. */
export const BUMP = { hard: 6, /** Coming home after a mission the whole flight is not lost for that. */ home: 15, creep: 2 };
/** Does the jet touch a building when it stands here and points this way? */
export function blocked(pos: Vec3, heading: number, door = 0, berth = SHELTER.z): boolean {
  if (pos.x < 180 || pos.x > 460 || Math.abs(pos.z) > 1100) return false;
  const near = BY_BERTH.get(berth)!.filter(([x, z, w, d]) => Math.abs(pos.x - x) < w + 10 && Math.abs(pos.z - z) < d + 10), gate = Math.hypot(pos.x - OUT, pos.z - berth) < 20;
  if (!near.length && !gate) return false;
  const s = Math.sin(heading), c = Math.cos(heading), gap = SHELTER.door.wide * door;
  return OUTLINE.some(([right, ahead]) => {
    const x = pos.x + ahead * s + right * c, z = pos.z - ahead * c + right * s, side = Math.abs(z - berth);
    return near.some(([X, Z, w, d]) => Math.abs(x - X) < w && Math.abs(z - Z) < d) || gate && Math.abs(x - OUT) < SHELTER.thick / 2 && side <= SHELTER.door.wide && side >= gap;
  });
}
/** Where the jet stands before a flight, on wheels `high` metres above the floor. */
export const stand = (high: number, berth = SHELTER.z): Vec3 => v3(SHELTER.x, FIELD.elevation + high, berth);
