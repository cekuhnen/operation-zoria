import { type Flight, axes } from './flight';
import type { Fix } from './intercept';
import { type Vec3, dot, len, v3 } from './math';
import { clearLine } from './radar';
import type { Trace } from './radarHunt';

/** What a pilot sees of a drone with bare eyes: how far away, and how far off the nose, which is as far as the head and shoulders turn in the cockpit. */
export const EYES = { drone: 1500, turn: 150 * Math.PI / 180 };
/** Seconds until something lost from sight is forgotten. */
export const FADE = 60;

/** Do you see a drone here? Not behind the tail, not through a hill, and not from far away. */
export function eyesOn(s: Flight, at: Vec3) {
  const d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z), range = len(d);
  return range < EYES.drone && dot(d, axes(s.att).fwd) >= Math.cos(EYES.turn) * range && clearLine(s.pos, at);
}

/** Where drones were when you last knew it. A mark stays at that place and fades: nobody knows where the drone has gone since. */
export class Memory {
  private readonly last = new Map<number, { pos: Vec3; time: number }>();
  clear() { this.last.clear(); }
  /** `known`: where it is now as far as your own eyes and sensors tell. Null while they do not, `gone` once it no longer flies. */
  note(id: number, known: Vec3 | null | 'gone', time: number) {
    if (known === 'gone') this.last.delete(id); else if (known) this.last.set(id, { pos: { ...known }, time });
  }
  /** Seconds since you lost it, or null once it is forgotten or if you never knew of it. */
  age(id: number, time: number) { const m = this.last.get(id); return m && time - m.time < FADE ? time - m.time : null; }
  /** What STEER leads back to. */
  fix(id: number, name: string, time: number): Fix | null {
    const age = this.age(id, time);
    return age === null ? null : { source: 'SEARCH', name, pos: { ...this.last.get(id)!.pos }, vel: v3(), mark: { age, live: false } };
  }
  /** The same for the map. */
  trace(id: number, name: string, time: number, chosen: boolean): Trace | null {
    const age = this.age(id, time);
    return age === null ? null : { id, name, pos: { ...this.last.get(id)!.pos }, reach: 0, shape: [], age, live: false, fixed: false, chosen, fade: 1 - age / FADE };
  }
}
