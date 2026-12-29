import type { Vec3 } from './math';

/** Seconds: how long the view stays where a target ended, and the longest it follows a wreck that is still falling. */
export const AFTERMATH = { stay: 3, fall: 30 };
interface Body { key: string; pos: Vec3; dead?: boolean }

/** Keeps the outside view on a target for a moment after it was destroyed, so that you see where it came down. */
export class Aftermath {
  /** Where to look, while there is something to see. */
  at: Vec3 | null = null;
  private seen: { key: string; pos: Vec3; time: number; lost: number | null; end: number } | null = null;

  clear() { this.at = this.seen = null; }

  watch(time: number, /** The target the pilot is after now. */ target: Body | null, bodies: Body[], /** Keys of the wrecks in the air. */ falling: string[]) {
    // Another flight has begun.
    if (this.seen && time < this.seen.time) this.seen = null;
    const s = this.seen, now = s && bodies.find(b => b.key === s.key);
    if (s && (!now || now.dead)) {
      const drops = falling.includes(s.key);
      if (s.lost === null) { s.lost = time; s.end = time + AFTERMATH.stay; }
      if (now) s.pos = { ...now.pos };
      if (drops) s.end = time + AFTERMATH.stay;
      s.time = time;
      // With another target waiting there is no time to follow it all the way down.
      const over = target ? time >= s.lost + AFTERMATH.stay : drops ? time >= s.lost + AFTERMATH.fall : time >= s.end;
      if (!over) return this.at = s.pos;
    }
    this.seen = target && { key: target.key, pos: { ...target.pos }, time, lost: null, end: 0 };
    return this.at = null;
  }
}
