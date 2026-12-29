import type { Airframe } from './airframe';
import type { Heft } from './flight';
import { type Quat, type Vec3, clamp, cross, dot, len, norm, qmul, scale, v3 } from './math';
import { type Strain, eased, endure, fresh } from './strain';
import { groundHeight } from './terrain';

const G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z);

/** A fighter that has to roll before it can turn, and loses speed when it pulls. */
export interface Bandit {
  id: number; pos: Vec3; vel: Vec3; /** Which way its lift points. */ up: Vec3;
  /** Roll rate in radians a second, and the G it is pulling now. */
  roll: number; g: number; throttle: number; brake: boolean;
  /** What is hit and what still works. */ frame: Airframe; reach: number; /** Share of its roll rate that is left. */ nimble?: number;
  /** Its missiles and fuel, by the same rules as yours. */ load?: Heft;
  /** Its pilot tires under G as you do, and eases off before fainting. */ strain?: Strain;
  gone: '' | 'shot' | 'left' | 'ground';
}

/** Lowest climb, in metres a second, that keeps 250 m above the ground for the next ten seconds. */
export function climbNeeded(pos: Vec3, vel: Vec3) {
  let climb = -Infinity;
  for (const t of [0.5, 1, 1.5, 2, 3, 4, 5, 6.5, 8, 10]) climb = Math.max(climb, (groundHeight(pos.x + vel.x * t, pos.z + vel.z * t) + 250 - pos.y) / t);
  return climb;
}

/** Fly towards a direction with at most `most` G. */
export function flyTowards(b: Bandit, want: Vec3, most: number, dt: number) {
  const v = Math.max(len(b.vel), 1), f = scale(b.vel, 1 / v), rho = Math.exp(-Math.max(b.pos.y, 0) / 9000);
  const along = clamp(dot(want, f), -1, 1), off = Math.acos(along);
  let side = add(want, scale(f, -along));
  if (len(side) < 1e-3) side = off > 1 ? b.up : v3();
  const turn = scale(norm(side), Math.min(off * 2.2, 1) * v);
  // Lift has to turn the path and hold the weight.
  const lift = add(turn, scale(v3(-f.x * f.y, 1 - f.y * f.y, -f.z * f.y), G)), l = len(lift) || 1, dir = scale(lift, 1 / l);
  const error = Math.atan2(dot(cross(b.up, dir), f), dot(b.up, dir));
  b.roll += (clamp(error * 4, -2.8 * (b.nimble ?? 1), 2.8 * (b.nimble ?? 1)) - b.roll) * Math.min(1, dt * 7);
  const pilot = b.strain ??= fresh();
  most = eased(pilot, most);
  const heavy = b.load?.mass ?? 1, clean = 0.0001 * (1 + (b.load?.drag ?? 0));
  const limit = Math.min(most / Math.max(1, heavy), (v / 75) ** 2 * rho / heavy), pull = clamp(l / G * Math.max(0, Math.cos(error)), 0, limit);
  b.g += clamp(pull - b.g, -9 * dt, 9 * dt);
  endure(pilot, b.g, dt);
  const push = (b.throttle * 11 * rho ** 0.7 - clean * rho * v * v - (b.brake ? 9 : 0)) / heavy - 13000 * heavy * b.g * b.g / (v * v);
  b.vel = add(b.vel, scale(add(add(scale(b.up, b.g * G), scale(f, push)), v3(0, -G, 0)), dt));
  if (len(b.vel) < 70) b.vel = scale(norm(b.vel), 70);
  b.pos = add(b.pos, scale(b.vel, dt));
  // Carry the lift direction along with the new path, then roll it.
  const n = norm(b.vel), u = norm(add(b.up, scale(n, -dot(b.up, n)))), r = cross(n, u), a = b.roll * dt;
  b.up = add(scale(u, Math.cos(a)), scale(r, Math.sin(a)));
}

/** Angle between where it points and where it goes. */
export const alphaOf = (b: Bandit) => clamp(b.g * 0.035 * (180 / Math.max(len(b.vel), 90)) ** 2, 0, 0.42);
export const noseOf = (b: Bandit) => { const a = alphaOf(b); return norm(add(scale(norm(b.vel), Math.cos(a)), scale(b.up, Math.sin(a)))); };

export function banditAttitude(b: Bandit): Quat {
  const f = norm(b.vel), u = b.up, r = cross(f, u), a = alphaOf(b) / 2;
  // Rotation matrix with columns right, up and backwards, turned into a quaternion.
  const m = [r.x, u.x, -f.x, r.y, u.y, -f.y, r.z, u.z, -f.z], t = m[0] + m[4] + m[8];
  let q: Quat;
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; q = { w: s / 4, x: (m[7] - m[5]) / s, y: (m[2] - m[6]) / s, z: (m[3] - m[1]) / s }; }
  else if (m[0] > m[4] && m[0] > m[8]) { const s = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = { w: (m[7] - m[5]) / s, x: s / 4, y: (m[1] + m[3]) / s, z: (m[2] + m[6]) / s }; }
  else if (m[4] > m[8]) { const s = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = { w: (m[2] - m[6]) / s, x: (m[1] + m[3]) / s, y: s / 4, z: (m[5] + m[7]) / s }; }
  else { const s = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = { w: (m[3] - m[1]) / s, x: (m[2] + m[6]) / s, y: (m[5] + m[7]) / s, z: s / 4 }; }
  return qmul(q, { x: Math.sin(a), y: 0, z: 0, w: Math.cos(a) });
}
