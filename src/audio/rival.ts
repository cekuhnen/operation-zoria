import { type Vec3, clamp, len, smooth, v3 } from '../sim/math';
import { type Heard, Passing } from './passing';

/** Another jet that can be heard: only what comes close, for you sit in the noise of your own. Metres from which it begins. */
export const NEAR_BY = 2500;
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export interface Other { pos: Vec3; vel: Vec3; /** From 0 (idle) to 1. */ power: number; /** Its afterburners are lit. */ flame: boolean }
/** How loud its parts are, 0 to 1, how much higher it sounds than it is, and from which side: -1 is the left. */
export interface Mixed { roar: number; howl: number; flame: number; pitch: number; side: number }

/**
 * A jet heard by someone who flies too. Everything is measured from the listener, so the sound still needs its time to get there:
 * in a head-on pass nothing warns you, and the roar falls in behind it.
 */
export class Rival {
  private passing = new Passing();
  /** `right`: to the listener's right, one metre long. `sound`: how fast it travels at this height. */
  hear(time: number, jet: Other, ear: Vec3, moving: Vec3, right: Vec3, sound?: number): Mixed {
    const off = sub(jet.pos, ear), metres = len(off), h: Heard = this.passing.hear(time, off, sub(jet.vel, moving), v3(), sound), close = smooth(NEAR_BY, NEAR_BY * 0.5, Math.max(metres, h.metres));
    return {
      roar: h.gas * close * (0.35 + 0.65 * jet.power), howl: h.spool * close * (0.5 + 0.5 * jet.power), flame: jet.flame ? h.gas * close : 0, pitch: h.pitch,
      side: clamp((off.x * right.x + off.y * right.y + off.z * right.z) / Math.max(40, metres), -1, 1) * 0.8,
    };
  }
  clear() { this.passing.clear(); }
}
