import { Airframe, CRUISE, DRONE, type Part, type Plan, inside } from './airframe';
import { type Quat, clamp, v3 } from './math';
import type { Hit } from './weapons';

export type Unmanned = 'drone' | 'decoy' | 'jet' | 'cruise';
/** How it ends: the warhead goes off, it breaks apart, its engine stops, or nothing steers it any more. */
export type Fate = '' | 'blast' | 'break' | 'engine' | 'guidance';
/**
 * `round` is what one of your rounds does to the part it meets, where 1 destroys it. A missile spreads `burst` over what is
 * near and strains the body by `shock`. `spare` is the fuel in kilograms it can lose before its engine stops.
 */
const BUILT: Record<Unmanned, { plan: Plan; round: number; burst: number; shock: number; flow: number; spare: number }> = {
  drone: { plan: DRONE, round: 0.55, burst: 2.5, shock: 1, flow: 0.05, spare: 27 },
  // Foam and tape, and nothing inside that could go off.
  decoy: { plan: DRONE.filter(s => s.part !== 'warhead'), round: 1, burst: 3, shock: 1, flow: 0.05, spare: 15 },
  jet: { plan: DRONE, round: 0.55, burst: 2.5, shock: 1, flow: 0.08, spare: 30 },
  cruise: { plan: CRUISE, round: 0.5, burst: 2.5, shock: 0.6, flow: 0.15, spare: 50 },
};
/** What you can see from outside when something is hit but flies on. */
const SEEN: Partial<Record<Part, string>> = {
  left: 'Hits on its left wing. It is slower and losing fuel', right: 'Hits on its right wing. It is slower and losing fuel', fuel: 'Hits on its tank. It is losing fuel', engine: 'Its engine is smoking. It is slower now',
  electrics: 'Hits on its guidance. It will miss its target', warhead: 'Hits on the nose', fuselage: 'Hits on the body', tail: 'Hits on the tail. It will miss its target',
};
/** For the news and the debriefing. */
export const ENDS: Record<Exclude<Fate, ''>, string> = { blast: 'its warhead went off', break: 'it broke apart', engine: 'its engine stopped', guidance: 'it went out of control' };

/** A drone or cruise missile, part by part. Nobody is aboard, so it never turns back: it flies on until something important fails. */
export class Unit extends Airframe {
  /** Share of its usual speed. */
  pace = 1;
  credit: 'gun' | 'missile' | 'wing' = 'gun';
  private spilled = 0;
  private doom = 0;
  constructor(readonly what: Unmanned) { super(BUILT[what].plan, BUILT[what].flow); }

  /** It still flies, but cannot hit what it was sent at. */
  get astray() { return this.state('electrics') > 0 || this.state('tail') > 0; }

  /** One hit. `chance` decides whether a torn tank burns. */
  strike(h: Hit, att: Quat, chance: number): { fate: Fate; seen: string } {
    const k = BUILT[this.what], off = inside(att, h.off ?? v3()), way = h.way ? inside(att, h.way) : v3(0, 0, 1);
    this.credit = h.wing ? 'wing' : h.by;
    const worse = h.by === 'gun' ? this.round(off, way, k.round, 0.15) : this.burst(off, k.burst, k.shock);
    let fate: Fate = '';
    if (this.state('warhead') === 2) fate = 'blast';
    else if (this.lost || this.state('left') === 2 || this.state('right') === 2 || this.state('fuselage') === 2) fate = 'break';
    else if (this.state('electrics') === 2 || this.state('tail') === 2) fate = 'guidance';
    else if (this.state('engine') === 2) fate = 'engine';
    if (fate) return { fate, seen: '' };
    if (this.fire === null && this.state('fuel') === 2 && chance < 0.6) { this.fire = 0; this.doom = 2 + chance * 8; return { fate, seen: 'It is on fire' }; }
    return { fate, seen: worse.length ? SEEN[worse[0]] ?? '' : '' };
  }

  /** Leaks and fire. Returns how it ends, once it does. */
  step(dt: number): Fate {
    if (!this.faults.length) return '';
    const want = Math.min([1, 0.7, 0.4][this.state('engine')], this.state('left') || this.state('right') ? 0.85 : 1);
    this.pace += clamp(want - this.pace, -0.1 * dt, 0.1 * dt);
    this.spilled += this.leak * dt;
    if (this.fire !== null && (this.fire += dt) > this.doom) return this.has('warhead') ? 'blast' : 'break';
    return this.spilled > BUILT[this.what].spare ? 'engine' : '';
  }
}
