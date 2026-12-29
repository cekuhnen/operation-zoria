import { type Flight, WHEEL_BRAKES, axes } from './flight';
import { len } from './math';

/**
 * Braking pushes the weight onto the front leg: the nose dips, swings a little and stays down until you let go. When the jet comes to a stop it
 * rocks back. `dip` radians and `sink` metres for each m/s² of braking, `beat` swings a second, `calm` how soon they die away.
 * Only the picture moves, not the flight itself.
 */
export const LEGS = { dip: 0.0052, sink: 0.011, beat: 1.05, calm: 0.28 };

export class Legs {
  /** How hard the legs are pressed, in m/s² of braking, now and one step ago. */
  private now = 0;
  private was = 0;
  private speed = 0;

  reset() { this.now = this.was = this.speed = 0; }
  step(s: Flight, brake: boolean, dt: number) {
    // The front leg only takes weight once the nose wheel is down.
    const push = s.onGround && brake && !s.crashed && len(s.vel) > 0.1 && axes(s.att).fwd.y < 0.02 ? WHEEL_BRAKES : 0, w = LEGS.beat * Math.PI * 2;
    this.was = this.now;
    this.speed += ((push - this.now) * w * w - 2 * LEGS.calm * w * this.speed) * dt;
    this.now += this.speed * dt;
  }
  /** Radians nose up and metres up, this far from the last step to the present one. Braking makes both negative. */
  at(t: number) { const p = this.was + (this.now - this.was) * t; return { nose: -p * LEGS.dip, rise: -Math.abs(p) * LEGS.sink }; }
}
