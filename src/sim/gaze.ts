import type { Flight } from './flight';
import { lookThrough } from './lens';
import { type Vec3, len, v3 } from './math';

/**
 * Finding things on the ground with the camera in your own hands. `near`: how close to a thing the cross must be. `time`: seconds it must stay there.
 * `range`: from how far that works, without and with the sensor pod. `size`: how large a thing counts, in metres.
 */
export const GAZE = { near: 70, time: 1, range: 10000, pod: 15000, size: 40 };
/** What the camera's look at something has come to, for its window. */
export type Check = { /** 0 to 1. */ share: number; /** Metres still to go until the camera can tell. */ closer: number; word: string };
/** Something on the ground, and from how far the camera can find it. */
export interface Seekable { id: number; pos: Vec3; far: number }

/** Where the camera in your hands looks, and for how long it has rested on what you have not found yet. */
export class Gaze {
  /** The spot under the cross, or null while the camera follows your target by itself. */
  at: Vec3 | null = null;
  private held = new Map<number, number>();

  /** Is the cross on this place? */
  rests(p: Vec3) { return !!this.at && Math.hypot(this.at.x - p.x, this.at.z - p.z) < GAZE.near; }
  /** What the cross is on, or nearest to. */
  nearest<T extends { pos: Vec3 }>(list: readonly T[]): T | null {
    const at = this.at;
    if (!at) return null;
    const far = (t: T) => Math.hypot(t.pos.x - at.x, t.pos.z - at.z);
    return list.filter(t => this.rests(t.pos)).sort((a, b) => far(a) - far(b))[0] ?? null;
  }
  /** Look on for `dt` seconds. Returns what has been found. */
  step(s: Flight, dt: number, things: Seekable[], overcast: boolean): Set<number> {
    const was = this.held, found = new Set<number>();
    this.held = new Map();
    if (!this.at || s.onGround) return found;
    for (const t of things) {
      if (!this.rests(t.pos) || range(s, t.pos) > t.far || lookThrough(s, t.pos, GAZE.size, overcast).blind) continue;
      const time = (was.get(t.id) ?? 0) + dt;
      this.held.set(t.id, time);
      if (time >= GAZE.time - 1e-6) found.add(t.id);
    }
    return found;
  }
  /** How far the look at something not yet found has got. */
  check(s: Flight, t: Seekable): Check { return { share: Math.min(1, (this.held.get(t.id) ?? 0) / GAZE.time), closer: Math.max(0, range(s, t.pos) - t.far), word: 'CHECK' }; }
}
const range = (s: Flight, p: Vec3) => len(v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z));
