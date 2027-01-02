import { FLAP_SPEED, type Flight, fuelFlow } from './flight';
import { type Vec3, clamp, len, v3 } from './math';
import { type Waypoint, base, groundHeight, onStrip } from './terrain';

/** Navigation maths behind the instruments. No drawing here, so it can be tested alone. */
const DEG = 180 / Math.PI;
export const wrap180 = (d: number) => ((d + 540) % 360 + 360) % 360 - 180;

/** Distance in metres, bearing and turn in degrees; a positive turn is to the right. */
export function steer(pos: Vec3, heading: number, to: Waypoint) {
  const dx = to.x - pos.x, dz = to.z - pos.z;
  const bearing = (Math.atan2(dx, -dz) * DEG + 360) % 360;
  return { distance: Math.hypot(dx, dz), bearing, turn: wrap180(bearing - heading * DEG) };
}

/** A distance for the display, as number and unit: metres when near, and whole kilometres when far or only guessed. */
export function farText(m: number, rough = false): [number: string, unit: string] {
  if (!rough && m < 995) return [String(Math.round(m / 10) * 10), 'M'];
  return [(m / 1000).toFixed(rough || m >= 99950 ? 0 : 1), 'KM'];
}
/** How long it takes at this closing speed, in minutes and seconds. Nothing useful while you hardly come nearer. */
export function timeText(m: number, closing: number) {
  const t = Math.round(m / closing);
  return closing > 20 && t < 6000 ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '--';
}

/** How far ahead the safe height looks, in metres: nearly a minute at 500 knots. */
export const SAFE_REACH = 15000;
/** Lowest height that clears everything ahead by 300 m. */
export function safeHeight(pos: Vec3, heading: number, range = SAFE_REACH) {
  let top = 0;
  for (let d = 0; d <= range; d += 250) {
    top = Math.max(top, groundHeight(pos.x + Math.sin(heading) * d, pos.z - Math.cos(heading) * d));
  }
  return top + 300;
}

/** How far the side view of the ground looks, for a picture so many times wider than tall. Height and distance share one scale, so from high up it looks further. */
export const lookAhead = (height: number, shape: number) => Math.max(5000, height * 1.25 * shape);

/** Metres before the end of the strip where the wheels should touch. */
const SHORT = 300, SLOPE = Math.tan(3 / DEG), WHEELS = 2.4;
export const APPROACH_RANGE = 18000;
export interface Approach {
  distance: number; /** Degrees. */ runway: number; /** As painted on it, such as "36". */ sign: string;
  /** Degrees off the centreline (positive: right of it) and off the 3 degree path (positive: high). */
  across: number; above: number;
  /** A point ahead on the ideal path. Flying towards it leads to the runway. */
  target: Vec3;
}

/** The number painted on a runway that points this way, in degrees. */
export const signOf = (deg: number) => String((Math.round(((deg % 360) + 360) % 360 / 10) + 35) % 36 + 1).padStart(2, '0');
/** Landing guidance to whichever runway end the jet is facing, or null outside the approach. */
export function approach(pos: Vec3, heading: number): Approach | null {
  const { along, right } = onStrip(base, pos.x, pos.z), side = along <= 0 ? 1 : -1, lie = base.lie + (side > 0 ? 0 : Math.PI), runway = lie * DEG % 360, aim = base.halfLength - SHORT;
  const distance = -along * side - aim;
  if (distance <= 0 || distance > APPROACH_RANGE || Math.abs(wrap180(heading * DEG - runway)) > 60) return null;
  const across = Math.atan2(right * side, distance) * DEG;
  if (Math.abs(across) > 30) return null;
  const floor = base.elevation + WHEELS;
  const above = Math.atan2(pos.y - floor, distance) * DEG - 3;
  const ahead = clamp(distance - 1500, 0, distance);
  return { distance, runway, sign: signOf(runway), across, above, target: v3(base.x - Math.sin(lie) * (aim + ahead), floor + ahead * SLOPE, base.z + Math.cos(lie) * (aim + ahead)) };
}

/**
 * Raw ILS needles from -1 to 1 at the usual full-scale 2.5 and 0.7 degrees. They show where the
 * beam is: localizer positive means it lies to the right, glideslope positive means above you.
 */
export const needles = (a: Approach) => ({
  localizer: clamp(-a.across / 2.5, -1, 1), glideslope: clamp(-a.above / 0.7, -1, 1),
  /** Each on its own: lined up with the runway, and on the glide path. */
  lined: Math.abs(a.across) < 1.25, sloped: Math.abs(a.above) < 0.35,
  established: Math.abs(a.across) < 1.25 && Math.abs(a.above) < 0.35,
});

/** Angle of attack in degrees for a good landing with flaps: below it you are too fast, above it too slow. The jet stalls at 23. */
export const ON_SPEED = { from: 5, to: 13, high: 18 };
export const speedByAngle = (deg: number): 'fast' | 'good' | 'slow' => deg < ON_SPEED.from ? 'fast' : deg > ON_SPEED.to ? 'slow' : 'good';

/** What the head-up display says about the angle of attack and the wheels: the landing scale, a bare number near the stall, and a reminder that the wheels are still down at speed. */
export interface Cues { scale: boolean; stall: boolean; wheels: boolean }
export const NO_CUES: Cues = { scale: false, stall: false, wheels: false };
/** `was` is what showed a moment ago. Each cue goes a little later than it comes, so that none of them flickers. */
export function cues(s: Pick<Flight, 'pos' | 'vel' | 'alpha' | 'gear' | 'onGround'>, was: Cues): Cues {
  if (s.onGround) return NO_CUES;
  const speed = len(s.vel), deg = s.alpha * DEG;
  // Coming down, or level well above the ground. The climb after take-off or after a missed landing is neither.
  const landing = was.scale ? s.vel.y < 5 : s.vel.y < -1 || s.vel.y < 1 && s.pos.y - groundHeight(s.pos.x, s.pos.z) > 100;
  const scale = s.gear && landing && speed < FLAP_SPEED + (was.scale ? 5 : 0);
  return { scale, stall: !scale && deg > ON_SPEED.high - (was.stall ? 1 : 0), wheels: s.gear && speed > FLAP_SPEED + (was.wheels ? 5 : 10) };
}

/** How far the runway is, and the fuel to get there at an easy pace with some to spare for the landing. */
export function homeFuel(pos: Vec3) {
  const distance = Math.hypot(pos.x - base.x, pos.z - base.z);
  return { distance, need: 400 + distance / 200 * fuelFlow(0.6, false) };
}
