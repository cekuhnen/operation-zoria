import { DUEL, type Fighter } from './duel';
import type { Flight } from './flight';
import { Heavies } from './heavies';
import type { Level } from './levels';
import { type Vec3, dot, len } from './math';
import { FIRST_MARK } from './pair';
import { SWEEP } from './sweep';
import type { Hit, Missile } from './weapons';

export const MELEE = {
  /** A missile that has flown this many seconds was seen coming. Both sides then shake it off this often, whoever fired it. */ seen: { after: 8, chance: 0.85 },
  /** Their radar and gunsight hardly hold an F-35: how much worse they aim at one, and from what share of the usual distance their radar missiles find it. */ blur: { cadet: 4, pilot: 4, veteran: 3.4 } as Record<Level, number>, hidden: 0.6,
  /** How often an F-35 shakes off a missile from close by. */ shake: { cadet: 0.85, pilot: 0.85, veteran: 0.8 } as Record<Level, number>,
};

/** Bombers with fighters, and allies who fight those close in. Missiles from far away open such a fight, and do not decide it. */
export abstract class Melee extends Heavies {
  /** With so many in the air, everybody has a missile to fear, not everybody together one. */
  protected get apart() { return true; }
  /** A fighter that sees an F-35 comes for it, however far its bombers are. */
  protected aware(b: Fighter, s: Flight, d: number) { return this.guest(s) ? d < DUEL.notice : super.aware(b, s, d); }
  // Missiles from far away open the fight, and do not decide it
  protected fools(m: Missile, usual: number) { return m.age > MELEE.seen.after ? Math.max(MELEE.seen.chance, usual) : m.pair ? Math.max(0.5, usual) : usual; }
  protected shaken(m: Missile) { return m.age > MELEE.seen.after ? MELEE.seen.chance : MELEE.shake[this.level]; }
  /** They do not fly head-on into each other's cannon: whoever wants to hit has to get behind the other. */
  protected fair(s: Flight, to: Vec3) { return !this.guest(s) || dot(s.vel, to) / (len(s.vel) * len(to) || 1) > SWEEP.behindOnly; }
  protected blur(s: Flight) { return this.guest(s) ? MELEE.blur[this.level] : 1; }
  protected faintness(mark: number) { return mark >= FIRST_MARK ? MELEE.hidden : 1; }
  /** You hear from the allies themselves how their fight goes. */
  protected wound(h: Hit) { const news = this.news; super.wound(h); if (h.pair && h.target < this.fighters.length) this.news = news; }
}
