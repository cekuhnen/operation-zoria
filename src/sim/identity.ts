import { inView } from './memory';
import type { Flight } from './flight';
import { lookThrough } from './lens';
import { type Vec3, dot, len, v3 } from './math';
import { type Radar, clearLine } from './radar';

export type Side = 'unknown' | 'friend' | 'hostile';
export const IDENTITY = {
  /** Seconds until a transponder has answered, or has not. Your radar has to hold the contact. */ ask: 2,
  /** The radar reads the type from the engine blades: how far, how much further in the narrow search, how nearly head-on or tail-on, and seconds. */
  radar: 15000, narrow: 1.6, along: 0.6, read: 4,
  /** The target camera, and with the sensor pod. */ camera: 8000, pod: 14000, look: 1.5,
  /** Your own eyes, or Two's. */ eyes: 2500, glance: 0.6, size: 18,
};
export type Way = 'answer' | 'radar' | 'camera' | 'eyes';

/** What you know about one contact. Only a friend can answer, so no answer proves nothing. */
export class Identity {
  side: Side = 'unknown';
  /** Somebody has seen what type it is. Ground control can call a contact hostile long before that. */
  named = false;
  /** It was asked and said nothing. */
  silent = false;
  /** The radar has read its type, where friend and foe fly the same one, so that proves nothing. */
  typed = false;
  private asked = 0;
  private read = 0;
  private seen = 0;
  private near = 0;

  /** `answers`: its transponder works. Your radar asks everything it holds. `chosen`: only the chosen contact is read by radar and watched by the camera. Returns how it has just been recognised. */
  step(s: Flight, t: { pos: Vec3; vel: Vec3 }, i: number, o: { radar: Radar; chosen: boolean; answers: boolean; pod: boolean; overcast: boolean; /** Both sides fly this type. */ alike?: boolean }, dt: number): Way | null {
    if (this.side === 'friend' || this.named || s.onGround) return null;
    const d = v3(t.pos.x - s.pos.x, t.pos.y - s.pos.y, t.pos.z - s.pos.z), range = len(d) || 1, held = o.radar.tracks[i], k = IDENTITY;
    const heard = o.radar.emits && !!held && !held.ir, mine = heard && o.chosen;
    this.near = range < k.eyes && inView(s, t.pos) && clearLine(s.pos, t.pos) ? this.near + dt : 0;
    if (this.near > k.glance) return 'eyes';
    this.asked = heard ? this.asked + dt : 0;
    if (this.asked > k.ask) { if (o.answers) return 'answer'; this.silent = true; }
    const along = Math.abs(dot(d, t.vel)) / (range * (len(t.vel) || 1)), far = k.radar * (o.radar.mode === 'narrow' ? k.narrow : 1);
    this.read = mine && range < far && along > k.along ? this.read + dt : Math.max(0, this.read - dt);
    if (this.read > k.read) { if (!o.alike) return 'radar'; this.typed = true; }
    this.seen = o.chosen && range < (o.pod ? k.pod : k.camera) && !lookThrough(s, t.pos, k.size, o.overcast).blind ? this.seen + dt : 0;
    return this.seen > k.look ? 'camera' : null;
  }
}
