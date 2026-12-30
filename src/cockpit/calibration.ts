import { LEAST, MOST, type Reach } from './away';
import { clamp } from '../sim/math';

export type Step = 'ahead' | keyof Reach;
export const STEPS: readonly Step[] = ['ahead', 'left', 'right', 'up', 'down'];
/** Seconds the head has to rest, and the degrees it may move meanwhile. */
const HOLD = 1, REST = 1.5;
/** So far, in degrees, the head has to be turned before a side counts at all. */
const FROM = { left: 9, right: 9, up: 6, down: 6 };

/** Finds out how far a player turns the head: ahead first, then to each side, each held still for a moment. It needs no key, because nobody can read one with the head turned. */
export class Calibration {
  private at = 0;
  private from: { yaw: number; pitch: number } | null = null;
  private rested = 0;
  private found: Partial<Reach> = {};
  /** How the head was turned while it rested ahead: everything counts from there, however quickly the player turns afterwards. */
  middle = { yaw: 0, pitch: 0 };
  get step(): Step | null { return STEPS[this.at] ?? null; }
  /** How much of the time to hold still is over, from 0 to 1. */
  get held() { return clamp(this.rested / HOLD, 0, 1); }
  /** The result, once every side is done. */
  get reach(): Reach | null { return this.step ? null : this.found as Reach; }

  /** Call for every picture with how far the head is turned, or null while no face is seen. Returns the step that has just been done. */
  next(seen: { yaw: number; pitch: number } | null, dt: number): Step | null {
    const { step, middle } = this, turned = seen && { yaw: seen.yaw - middle.yaw, pitch: seen.pitch - middle.pitch };
    if (!step) return null;
    const way = turned && (step === 'ahead' ? 0 : step === 'left' ? turned.yaw : step === 'right' ? -turned.yaw : step === 'up' ? turned.pitch : -turned.pitch);
    const cross = turned && Math.abs(step === 'left' || step === 'right' ? turned.pitch : turned.yaw);
    if (!turned || way === null || step !== 'ahead' && (way < FROM[step] || way < cross!)) { this.from = null; this.rested = 0; return null; }
    if (!this.from || Math.hypot(turned.yaw - this.from.yaw, turned.pitch - this.from.pitch) > REST) { this.from = { ...turned }; this.rested = 0; return null; }
    this.rested += dt;
    if (this.rested < HOLD) return null;
    if (step === 'ahead') this.middle = this.from; else this.found[step] = clamp(way, LEAST[step], MOST[step]);
    this.at++; this.from = null; this.rested = 0;
    return step;
  }
}
