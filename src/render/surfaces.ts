import type { Controls, Flight } from '../sim/flight';
import { type Quat, clamp, len, qmul, smooth } from '../sim/math';

const DEG = Math.PI / 180;
/**
 * Angles of the Gripen's moving parts in radians. They only show what the flight model does.
 * Pairs are [left, right]. Plus means: trailing edge down (elevons), leading edge up (canards),
 * leading edge down (slats), trailing edge right (rudder), open (brakes).
 */
export interface Surfaces {
  canard: [number, number]; inner: [number, number]; outer: [number, number]; slat: number; rudder: number; brake: number;
}
export const NEUTRAL: Surfaces = { canard: [0, 0], inner: [0, 0], outer: [0, 0], slat: 0, rudder: 0, brake: 0 };

/** Where the flight computer would put each surface for these stick, pedal and brake positions. */
export function surfacesFor(c: Pick<Controls, 'pitch' | 'roll' | 'yaw' | 'brake'>, s: Pick<Flight, 'vel' | 'alpha' | 'flaps' | 'onGround'>): Surfaces {
  const speed = len(s.vel), k = clamp(200 / Math.max(speed, 1), 0.6, 1), flaps = s.flaps;
  const braking = c.brake && speed > 3, rollout = braking && s.onGround;
  const elevon = (side: -1 | 1, droop: number) => clamp((-20 * c.pitch - 18 * side * c.roll) * k + droop, -30, 30) * DEG;
  // After touchdown the real jet tips its canards far forward to help it stop.
  const canard = (side: -1 | 1) => (rollout ? -50 : clamp((20 * c.pitch - 5 * side * c.roll) * k, -30, 25)) * DEG;
  return {
    canard: [canard(-1), canard(1)],
    inner: [elevon(-1, 14 * flaps), elevon(1, 14 * flaps)],
    outer: [elevon(-1, 8 * flaps), elevon(1, 8 * flaps)],
    slat: clamp(s.alpha / DEG * 1.2 + 12 * flaps, 0, 25) * DEG,
    rudder: 25 * c.yaw * k * DEG,
    brake: braking ? 50 * DEG : 0,
  };
}

/** How far the gear doors are open and how far the legs are out, both 0 to 1. The doors open first and close last. */
export const gearStages = (wheels: number) => ({ doors: smooth(0, 0.3, wheels), legs: smooth(0.22, 1, wheels) });

/** Move towards the wanted angles at the speed of real actuators. */
export function moveSurfaces(now: Surfaces, want: Surfaces, dt: number): Surfaces {
  const go = (a: number, b: number, rate = 110) => a + clamp(b - a, -rate * DEG * dt, rate * DEG * dt);
  const pair = (a: [number, number], b: [number, number]): [number, number] => [go(a[0], b[0]), go(a[1], b[1])];
  return { canard: pair(now.canard, want.canard), inner: pair(now.inner, want.inner), outer: pair(now.outer, want.outer), slat: go(now.slat, want.slat, 40), rudder: go(now.rudder, want.rudder), brake: go(now.brake, want.brake, 60) };
}

/** How hard a fighter is manoeuvring, from -1 to 1. Read from how its attitude changes, so any aircraft can use it. */
export interface Stick { pitch: number; roll: number; yaw: number; brake: boolean }
export function stickFrom(before: Quat, now: Quat, dt: number, brake = false): Stick {
  const q = qmul({ x: -before.x, y: -before.y, z: -before.z, w: before.w }, now), k = 2 * Math.sign(q.w || 1) / dt;
  return { pitch: clamp(q.x * k / 0.35, -1, 1), roll: clamp(-q.z * k / 1.8, -1, 1), yaw: clamp(-q.y * k / 0.15, -1, 1), brake };
}
/** The Su-35 steers with its tail: all-moving tailplanes for pitch and roll, flaperons for roll, twin rudders. */
export function su35Surfaces(c: Stick): Surfaces {
  const tail = (side: -1 | 1) => clamp(-18 * c.pitch - 7 * side * c.roll, -25, 20) * DEG;
  const flap = (side: -1 | 1) => clamp(8 * Math.max(c.pitch, 0) - 20 * side * c.roll, -25, 25) * DEG;
  return { canard: [tail(-1), tail(1)], inner: [0, 0], outer: [flap(-1), flap(1)], slat: 22 * Math.max(c.pitch, 0) * DEG, rudder: 20 * c.yaw * DEG, brake: c.brake ? 22 * DEG : 0 };
}
