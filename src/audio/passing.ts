import { type Vec3, clamp, dot, len, scale, smooth, v3 } from '../sim/math';

/**
 * A jet that flies past a listener who stands still. What is heard left the jet a moment ago, for sound needs time: the picture passes first and the roar
 * drags behind it. The spool sings ahead of the jet, and the jet of hot gas roars behind it. Kept apart from the mixer, so that a test can measure a whole pass.
 */
const SOUND = 340;
/** A boom is at its full weight within this many metres, and half of it at twice that. */
const NEAR = 400;
/** Seconds of flight that are remembered. */
const KEEP = 5;
/** When the camera jumps to a new place, the old one rings out for this long, and only then is the new one heard. The jet is still far from it, and nearly silent. */
const LEAVES = 0.55, ARRIVES = 0.15;
/** Metres that a listener who stands still may be moved without having jumped. */
const JUMP = 20;

export interface Heard {
  /** How far away the jet was when it made the sound that arrives now. */ metres: number;
  /** How loud, 0 to 1: the hot gas, the spool, and the air around the jet. */ gas: number; spool: number; air: number;
  /** How much faster the sound arrives than it was made. */ pitch: number;
  /** The shock of a jet faster than sound arrives at this very moment, with this weight from 0 to 1. */ boom?: number;
}
const SILENT: Heard = { metres: 2000, gas: 0, spool: 0, air: 0, pitch: 1 };

/** What a listener hears of a jet this far away. `ahead` is 1 straight in front of its nose, 0 abeam and -1 behind it. `speed` in metres a second. */
export function around(metres: number, ahead: number, speed: number, sound = SOUND): Heard {
  const near = 1 / (1 + Math.max(0, metres - 30) / 80);
  return {
    metres, gas: near * (0.14 + 0.86 * smooth(0.65, -0.8, ahead)), spool: near * (0.12 + 0.88 * smooth(-0.35, 0.6, ahead)), air: 1 / (1 + Math.max(0, metres - 30) / 45),
    // The true change is far larger. On a sound that is mixed from loops it is heard as a siren, so only a part of it is left.
    pitch: clamp((1 / Math.max(0.1, 1 - ahead * speed / sound)) ** 0.35, 0.8, 1.25),
  };
}

export class Passing {
  private past: { t: number; at: Vec3; vel: Vec3 }[] = [];
  private ear: Vec3 | null = null;
  private jumped = -Infinity;
  /** Nothing has reached this listener yet. */
  private hush = false;

  /** Nobody listens from the ground any more. */
  clear() { this.past = []; this.ear = null; this.jumped = -Infinity; this.hush = false; }

  /** The jet is here now, at this time in seconds, and the listener there. `sound`: how fast it travels at this height. */
  hear(t: number, at: Vec3, vel: Vec3, ear: Vec3, sound = SOUND): Heard {
    const last = this.past.at(-1);
    if (last && (t < last.t || len(v3(at.x - last.at.x, at.y - last.at.y, at.z - last.at.z)) > 100 + 1000 * (t - last.t))) this.clear();
    // Before anyone listened, it came straight in.
    if (!this.past.length) for (let ago = KEEP; ago > 0; ago -= 0.1) this.past.push({ t: t - ago, at: v3(at.x - vel.x * ago, at.y - vel.y * ago, at.z - vel.z * ago), vel });
    if (t > this.past.at(-1)!.t) this.past.push({ t, at, vel });
    while (this.past.length > 2 && this.past[1].t < t - KEEP) this.past.shift();

    this.ear ??= ear;
    const moved = len(v3(ear.x - this.ear.x, ear.y - this.ear.y, ear.z - this.ear.z)) > JUMP;
    if (!moved) this.ear = ear; else if (this.jumped === -Infinity) this.jumped = t;
    let loud = 1;
    if (this.jumped !== -Infinity) {
      const since = t - this.jumped;
      if (since >= LEAVES && moved) this.ear = ear;
      loud = since < LEAVES ? 1 - smooth(0, LEAVES, since) : smooth(LEAVES, LEAVES + ARRIVES, since);
      if (since >= LEAVES + ARRIVES) this.jumped = -Infinity;
    }
    const h = this.arriving(t, this.ear, sound), first = this.hush && h !== SILENT;
    this.hush = h === SILENT;
    return { ...h, gas: h.gas * loud, spool: h.spool * loud, air: h.air * loud, ...(first && len(vel) >= sound && { boom: loud * Math.min(1, NEAR / Math.max(1, h.metres)) }) };
  }

  /** The latest sound that has had the time to get here. Faster than sound, there is none until the jet has passed. */
  private arriving(t: number, ear: Vec3, sound: number): Heard {
    const late = (p: { t: number; at: Vec3 }) => p.t + len(v3(ear.x - p.at.x, ear.y - p.at.y, ear.z - p.at.z)) / sound - t;
    let after = this.past.at(-1)!, lateAfter = late(after);
    for (let i = this.past.length - 1; i >= 0; i--) {
      const p = this.past[i], l = late(p);
      if (l <= 0) {
        const k = lateAfter > l ? -l / (lateAfter - l) : 0, mid = (a: number, b: number) => a + (b - a) * k;
        const to = v3(ear.x - mid(p.at.x, after.at.x), ear.y - mid(p.at.y, after.at.y), ear.z - mid(p.at.z, after.at.z)), metres = len(to), speed = len(p.vel);
        // What is almost too old to be remembered fades in, for close to the speed of sound it arrives all at once.
        const h = around(metres, speed > 1 && metres > 0.1 ? clamp(dot(scale(p.vel, 1 / speed), to) / metres, -1, 1) : 0, speed, sound), fresh = smooth(KEEP, KEEP - 2, metres / sound);
        return { ...h, gas: h.gas * fresh, spool: h.spool * fresh, air: h.air * fresh };
      }
      after = p; lateAfter = l;
    }
    return SILENT;
  }
}
