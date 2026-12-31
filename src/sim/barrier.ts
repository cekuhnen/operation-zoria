import { clamp, smooth } from './math';

/** Metres per second at this height, in a standard atmosphere. */
export const soundSpeed = (height: number) => Math.sqrt(1.4 * 287 * (288 - 0.0065 * clamp(height, 0, 11000)));

/**
 * The cloud that stands around a jet as it goes through the speed of sound. `near`: the Mach number from which it builds up. `stays`: seconds after the
 * passage at which it begins to tear and is gone; low down the jet hardly gets faster than that, so speed alone would keep it there for good.
 * `gone`: Mach numbers between which it is left behind sooner. `ready`: once slower than this, the next passage counts anew.
 * `dry`: what is left of it in the driest air. Real air high up often shows none, but then nobody would see it.
 */
export const BARRIER = { near: 0.985, stays: [4, 6.5], gone: [1.04, 1.08], ready: 0.97, dry: 0.5 } as const;
/** The boom of another jet: metres beyond which nobody hears it, and seconds before the same jet is heard again. */
export const SHOCK = { far: 9000, again: 5 } as const;
/** One that reaches you: from how far, and how many seconds it is still on its way. */
export interface Shock { metres: number; wait: number }

/** Follows one jet through the speed of sound: the cloud and the boom go by the same moment. */
export class Barrier {
  /** Seconds since it passed, or null while it is slower. */
  private since: number | null = null;
  private known = false;
  /** How full the cloud is, 0 to 1, in damp air. */
  much = 0;
  /** True only in the step in which it gets faster than sound. */
  step(mach: number, dt: number): boolean {
    // One that is already fast when first seen has passed long ago.
    if (!this.known) { this.known = true; if (mach >= 1) this.since = Infinity; }
    const passed = this.since === null && mach >= 1;
    if (passed) this.since = 0; else if (this.since !== null) this.since = mach < BARRIER.ready ? null : this.since + dt;
    const old = this.since === null ? 0 : this.since === Infinity ? 1 : smooth(...BARRIER.stays, this.since);
    this.much = smooth(BARRIER.near, 1, mach) * (1 - smooth(...BARRIER.gone, mach)) * (1 - old);
    return passed;
  }
}
