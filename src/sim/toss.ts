import { type Flight } from './flight';
import { type Vec3, clamp, len, v3 } from './math';
import { groundHeight } from './terrain';
import { type Help, SEEKERS, fallBomb } from './weapons';

const G = 9.81, DEG = 180 / Math.PI;
/**
 * Throwing a plain bomb: fly low at the target, pull up, and the jet lets go at the moment that sends the bomb there.
 * The cue assumes a pull of `g`, `late` seconds after it, up to a climb of `climb`. The bomb leaves whenever it would hit, so an early or a late pull works too.
 */
export const TOSS = { g: 7, late: 0.7, climb: 25 / DEG,
  /** Climbing more steeply than this, the throw gets shorter again. */ steep: 38 / DEG,
  /** Below this height over the target the bomb has to be thrown. From higher up it simply falls. */ low: 600,
  /** Metres that the cross must be short of the target. Closer than that, the bomb drops at once. */ short: 60,
  /** The target must be this near to the nose. */ side: 45 / DEG,
  /** Metres beside the target that are still worth a bomb. */ miss: 38, limit: 60,
  /** Seconds to hold the launch key. After that the bomb is set, and leaves by itself with the key let go. */ keep: 3 };

/** What the display shows while a throw is being prepared. */
export interface Throw {
  /** Metres by which a bomb let go now would fall short of the target, or null if it would never come down in time. */ gap: number | null;
  /** Metres from the line of flight to the target, right is positive. */ beside: number;
  /** Direction to the target where it will be, as a heading. */ heading: number;
  /** Metres along the ground to the target. */ range: number;
  /** Seconds until it is time to pull up. */ pull: number;
  climb: number; low: boolean;
}

/** Where and after how many seconds a bomb let go now would land. */
function fall(pos: Vec3, vel: Vec3, floor?: number): { pos: Vec3; time: number } | null {
  const b = { pos: v3(pos.x, pos.y - 1.5, pos.z), vel: { ...vel }, age: 0 }, dt = 0.05;
  for (let t = dt; t <= TOSS.limit; t += dt) { fallBomb(b, null, SEEKERS.mk, dt); if (b.pos.y <= (floor ?? groundHeight(b.pos.x, b.pos.z))) return { pos: b.pos, time: t }; }
  return null;
}
/** Metres along the ground from the cue to the target, for a pull like the one described above. */
export function throwFrom(s: Flight, floor: number) {
  const dt = 0.05;
  let speed = len(s.vel), climb = Math.asin(clamp(s.vel.y / speed, -1, 1)), x = 0, y = s.pos.y;
  for (let t = 0; t < 12 && climb < TOSS.climb; t += dt) {
    if (t >= TOSS.late) climb += (TOSS.g - Math.cos(climb)) * G / speed * dt;
    speed = Math.max(80, speed - G * Math.sin(climb) * dt);
    x += speed * Math.cos(climb) * dt; y += speed * Math.sin(climb) * dt;
  }
  const f = fall(v3(0, y, 0), v3(0, speed * Math.sin(climb), -speed * Math.cos(climb)), floor);
  return f ? x - f.pos.z : 0;
}
/** How a throw at this target stands now. Null if it is beside or behind you. */
export function throwAt(s: Flight, t: { pos: Vec3; vel: Vec3 }): Throw | null {
  const flat = Math.hypot(s.vel.x, s.vel.z);
  if (flat < 40) return null;
  const ux = s.vel.x / flat, uz = s.vel.z / flat, f = fall(s.pos, s.vel);
  // A moving target is met where it will be.
  const time = f?.time ?? 0, x = t.pos.x + t.vel.x * time - s.pos.x, z = t.pos.z + t.vel.z * time - s.pos.z, along = x * ux + z * uz, beside = z * ux - x * uz;
  if (along <= 0 || Math.abs(Math.atan2(beside, along)) > TOSS.side) return null;
  return { gap: f && along - ((f.pos.x - s.pos.x) * ux + (f.pos.z - s.pos.z) * uz), beside, heading: Math.atan2(x, -z), range: Math.hypot(x, z),
    pull: (along - throwFrom(s, t.pos.y)) / flat, climb: Math.asin(clamp(s.vel.y / len(s.vel), -1, 1)), low: s.pos.y - t.pos.y < TOSS.low };
}
/** The same help as for the cannon: near the right line, the bomb leaves a little nearer to it. Returns the angle to turn it by. */
export function nudge(t: Throw, help: Help) {
  const off = Math.atan2(t.beside, t.range);
  return Math.abs(off) < help.assist ? off * help.bend : 0;
}
/** In a word or two: what to do now. */
export function cue(t: Throw): string {
  if (Math.abs(t.beside) > TOSS.miss * 2 && t.gap !== null && t.gap < 300) return 'STEER';
  if (!t.low) return 'HOLD';
  if (t.climb > TOSS.steep) return 'TOO STEEP';
  if (t.pull <= 0) return t.climb < TOSS.climb ? 'PULL UP' : 'HOLD';
  return t.pull < 60 ? `PULL IN ${Math.ceil(t.pull)}` : 'TOO FAR';
}
