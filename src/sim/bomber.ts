import { type Quat, type Vec3, clamp, fromHeadingPitch, qmul, v3 } from './math';
import { wrap180 } from './nav';

const DEG = 180 / Math.PI, MAX_BANK = 22 / DEG;

/** A large aircraft that holds height and flies smooth, shallow turns to a wanted heading. */
export interface Bomber {
  pos: Vec3; heading: number; bank: number; speed: number;
  wantHeading: number; wantSpeed: number; wantHeight: number; climb: number;
  /** What damage does to its handling. */ hurt?: Hurt;
}
/** `lean`: how far it hangs to one side, in radians, to the right if positive. `wander`: how far it rolls to and fro. `slack`: how quickly it still answers, 1 as usual. */
export interface Hurt { lean: number; wander: number; slack: number; /** Seconds it has flown like this. */ time: number }
export const createBomber = (pos: Vec3, heading: number, speed: number): Bomber =>
  ({ pos, heading, bank: 0, speed, wantHeading: heading, wantSpeed: speed, wantHeight: pos.y, climb: 0 });

export const bomberVelocity = (b: Bomber): Vec3 => v3(Math.sin(b.heading) * b.speed, b.climb, -Math.cos(b.heading) * b.speed);
export const bomberAttitude = (b: Bomber): Quat =>
  qmul(fromHeadingPitch(b.heading, b.climb / b.speed), { x: 0, y: 0, z: -Math.sin(b.bank / 2), w: Math.cos(b.bank / 2) });

/** Where a point is from the bomber's seat, metres: ahead, to its right, above. */
export function fromBomber(b: Bomber, p: Vec3) {
  const dx = p.x - b.pos.x, dz = p.z - b.pos.z, s = Math.sin(b.heading), c = Math.cos(b.heading);
  return { ahead: dx * s - dz * c, right: dx * c + dz * s, above: p.y - b.pos.y };
}

/** One step. The crew eases away from anyone who comes uncomfortably close. */
export function stepBomber(b: Bomber, other: Vec3, dt: number) {
  const near = fromBomber(b, other), range = Math.hypot(near.ahead, near.right, near.above);
  const turn = wrap180((b.wantHeading - b.heading) * DEG) / DEG;
  let wantBank = clamp(turn * 1.2, -MAX_BANK, MAX_BANK);
  if (range < 70) wantBank = clamp(wantBank - Math.sign(near.right || 1) * 0.14, -MAX_BANK, MAX_BANK);
  const h = b.hurt, t = h ? h.time += dt : 0;
  // The crew holds it on course with the rudder, but cannot keep it level or steady.
  const lean = h ? h.lean * (1 + 0.3 * Math.sin(t * 0.7)) : 0, stray = h ? h.wander * (Math.sin(t * 0.5) + 0.5 * Math.sin(t * 0.23 + 1)) : 0, rate = 0.09 * (h?.slack ?? 1);
  b.bank += clamp(wantBank + lean + stray - b.bank, -rate * dt, rate * dt);
  b.heading = (b.heading + 9.81 * Math.tan(b.bank - lean) / b.speed * dt + Math.PI * 2) % (Math.PI * 2);
  b.speed += clamp(b.wantSpeed - b.speed, -1.5 * dt, 1.5 * dt);
  b.climb += clamp(clamp((b.wantHeight - b.pos.y) * 0.05, -6, 6) + (h ? h.wander * 14 * Math.sin(t * 0.4) : 0) - b.climb, -dt, dt);
  const v = bomberVelocity(b);
  b.pos.x += v.x * dt; b.pos.y += v.y * dt; b.pos.z += v.z * dt;
}

/** Rough shape test: fuselage, wings and tail, with room for the fighter's own size. */
export function hitsBomber(b: Bomber, p: Vec3) {
  const r = fromBomber(b, p), side = Math.abs(r.right), up = Math.abs(r.above);
  if (side < 5 && up < 5 && Math.abs(r.ahead) < 27) return true;
  if (side < 28 && up < 3.5 && Math.abs(r.ahead + side * 0.72 - 4) < 9) return true;
  return side < 10 && r.above > -3 && r.above < 10 && r.ahead < -13 && r.ahead > -28;
}
