import { type Flight, WHEEL_BRAKES, axes } from './flight';
import { len, smooth } from './math';
import { rough } from './paving';

/**
 * Braking pushes the weight onto the front leg: the nose dips, swings a little and stays down until you let go. When the jet comes to a stop it
 * rocks back. `dip` radians and `sink` metres for each m/s² of braking, `beat` swings a second, `calm` how soon they die away.
 * Only the picture moves, not the flight itself.
 */
export const LEGS = { dip: 0.0052, sink: 0.011, beat: 1.05, calm: 0.28 };

/**
 * Grass is uneven: the jet rocks over it, little at walking pace and fully from `full` m/s. `waves`: metres from one bump to the next and their
 * share, `rise` metres, `nose` and `lean` radians at the most, `settle` how fast it begins and ends when the wheels leave the pavement.
 */
export const BUMPS = { full: 24, waves: [[9.1, 0.5], [4.3, 0.3], [1.9, 0.2]], rise: 0.04, nose: 0.007, lean: 0.006, settle: 5 };
/** How uneven the ground is after this many metres, -1 to 1. `from` tells one direction of the shaking from another. */
const uneven = (way: number, from: number) => BUMPS.waves.reduce((n, [long, share], i) => n + share * Math.sin(way / long * Math.PI * 2 + from * (i + 1)), 0);

export class Legs {
  /** How hard the legs are pressed, in m/s² of braking, now and one step ago. */
  private now = 0;
  private was = 0;
  private speed = 0;
  /** Metres rolled, now and one step ago. */
  private way = 0;
  private wayWas = 0;
  /** How strongly the ground shakes the jet, 0 to 1. */
  shaking = 0;

  reset() { this.now = this.was = this.speed = this.way = this.wayWas = this.shaking = 0; }
  step(s: Flight, brake: boolean, dt: number) {
    // The front leg only takes weight once the nose wheel is down.
    const push = s.onGround && brake && !s.crashed && !s.broken && len(s.vel) > 0.1 && axes(s.att).fwd.y < 0.02 ? WHEEL_BRAKES : 0, w = LEGS.beat * Math.PI * 2;
    this.was = this.now;
    this.speed += ((push - this.now) * w * w - 2 * LEGS.calm * w * this.speed) * dt;
    this.now += this.speed * dt;
    const v = len(s.vel), goal = s.onGround && !s.crashed && (s.broken || rough(s.pos)) ? smooth(0, BUMPS.full, v) : 0;
    this.wayWas = this.way; this.way += s.onGround ? v * dt : 0;
    // In the air there is nothing left to shake it.
    this.shaking = s.onGround ? this.shaking + (goal - this.shaking) * Math.min(1, BUMPS.settle * dt) : 0;
    if (this.shaking < 0.001) this.shaking = 0;
  }
  /** Radians nose up, metres up and radians to the side, this far from the last step to the present one. Braking makes the first two negative. */
  at(t: number) {
    const p = this.was + (this.now - this.was) * t, way = this.wayWas + (this.way - this.wayWas) * t, k = this.shaking, bump = (from: number) => k && k * uneven(way, from);
    return { nose: -p * LEGS.dip + bump(1) * BUMPS.nose, rise: -Math.abs(p) * LEGS.sink + bump(0) * BUMPS.rise, lean: bump(2.4) * BUMPS.lean };
  }
}
