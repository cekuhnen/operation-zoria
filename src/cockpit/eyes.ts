import { type Vec3, dot, v3 } from '../sim/math';

/**
 * When the eyes stay on the target. Near the nose the pilot looks ahead through the head-up display, and the head only turns once the
 * target leaves it: `leave` is wider than `enter`, so that the head does not nod to and fro at the edge. Degrees from the nose, and metres.
 * With the target underneath, more than `under` degrees below the wings, the floor hides it, and the pilot looks ahead until it is less than `clear`.
 */
export const EYES = { enter: 10, leave: 16, near: 20000, far: 23000, under: 50, clear: 42 };

/** What could be followed now. */
export interface Sight {
  /** Tells one target from the next. */ key: string | number;
  /** A place to fly to or to search, not something that moves. */ place: boolean;
  at: Vec3;
}

/**
 * Following the target with the eyes. It is a switch: once on it stays on, from one target to the next, until the player switches it off.
 * With nothing to follow the pilot looks ahead and waits for the next target.
 */
export class Eyes {
  on = false;
  /** What was there when the player switched it on. This one is followed however far away it is, and even if it is only a place. */
  private asked: Sight['key'] | null = null;
  private turned = false;

  start(now: Sight | null) { this.on = true; this.turned = true; this.asked = now?.key ?? null; }
  stop() { this.on = this.turned = false; this.asked = null; }

  /** Whether the head should be turned towards the target now. `top` is where the roof of the jet points, or null in a cockpit without a floor. */
  update(now: Sight | null, from: Vec3, nose: Vec3, top: Vec3 | null): boolean {
    if (!this.on) return false;
    if (!now) return this.turned = false;
    if (now.key !== this.asked) this.asked = null;
    const to = v3(now.at.x - from.x, now.at.y - from.y, now.at.z - from.z), range = Math.hypot(to.x, to.y, to.z), angle = (d: Vec3) => Math.acos(Math.min(1, Math.max(-1, dot(to, d) / (range || 1)))) * 180 / Math.PI;
    // Turning the head all the time for something out of sight only gets in the way.
    if (this.asked === null && (now.place || range > (this.turned ? EYES.far : EYES.near))) return this.turned = false;
    if (top && angle(top) - 90 > (this.turned ? EYES.under : EYES.clear)) return this.turned = false;
    return this.turned = angle(nose) > (this.turned ? EYES.enter : EYES.leave);
  }
}
