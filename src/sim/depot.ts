import { withBunkers } from './bunkers';
import type { Flight } from './flight';
import { type Edge, BorderRaid, type Spot, clock, count, radarsLeft } from './border';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, v3 } from './math';
import { groundHeight } from './terrain';

export { CHAIN } from './bunkers';
/** Real open fields north of the border, 1.9 km or more from the nearest mapped house. What stands there is invented. */
export const DEPOTS: { at: Spot; radars: Spot[] }[] = [
  { at: [23500, -50000], radars: [[27250, -54500], [19750, -51000], [20000, -45500], [27000, -47000], [24250, -55750]] },
  { at: [36500, -44500], radars: [[39750, -39750], [35500, -41250], [41250, -41000], [31500, -41500], [38000, -43000]] },
  { at: [47500, -43500], radars: [[44500, -39500], [47000, -39750], [43000, -42500], [48750, -41750], [47500, -37500]] },
];
/** `time`: seconds until the shells are on their way. `bait`: empty bunkers with a lorry beside them, like the full ones. */
export const DEPOT_LEVELS: Record<Level, { bunkers: number; full: number; radars: number; guns: number; bait: number; time: number }> = {
  cadet: { bunkers: 6, full: 2, radars: 1, guns: 1, bait: 0, time: 960 },
  pilot: { bunkers: 8, full: 3, radars: 2, guns: 2, bait: 1, time: 840 },
  veteran: { bunkers: 10, full: 3, radars: 3, guns: 3, bait: 2, time: 720 },
};
/** The same at a place that earlier days of a campaign have changed. */
export const depotRules = (level: Level, edge?: Edge) => ({ ...DEPOT_LEVELS[level], radars: radarsLeft(DEPOT_LEVELS[level].radars, edge) });
/**
 * An ammunition depot: rows of earth-covered bunkers, of which only a few are full. Closed doors and lorries give the full ones away.
 * One bomb through the roof sets off everything inside, for half a minute, and sometimes the next bunker too.
 */
export class Depot extends withBunkers(BorderRaid) {
  readonly rules: (typeof DEPOT_LEVELS)[Level];
  readonly site: Vec3;
  readonly total: number;

  constructor(seed: number, load: Loadout = loadout(4, false, 'mk'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = depotRules(level, edge), place = DEPOTS[Math.floor(this.roll() * DEPOTS.length)], [cx, cz] = place.at, turn = this.roll() * Math.PI, at = this.store(place.at, turn, r);
    this.left = r.time;
    this.total = r.full;
    const a = this.roll() * Math.PI * 2;
    for (let i = 0; i < r.guns; i++) this.put('gun', at(Math.sin(a + i * 2.1) * 470, Math.cos(a + i * 2.1) * 330));
    for (const p of this.shuffled(place.radars).slice(0, r.radars)) this.put('radar', p);
    this.site = v3(cx, groundHeight(cx, cz), cz);
  }

  protected get idle() { return 'Find the full bunkers first. Staying with you'; }
  protected events(s: Flight) { this.burn(s); }

  protected judge() {
    if (!this.standing) { this.phase = 'home'; return; }
    if (this.left > 0) return;
    this.phase = 'failed';
    this.failure = `The lorries left with the shells from ${this.standing === 1 ? 'the last full bunker' : `${count(this.standing)} full bunkers`}`;
  }
  protected get hurry() { return 'The lorries leave with the shells'; }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'All full bunkers destroyed. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return `The lorries leave in ${clock(this.left)}. Take off, stay low and follow STEER`;
    const found = this.targets.filter(t => this.wanted(t) && t.known).length;
    return `Full bunkers left: ${this.standing}, found: ${found}. The lorries leave in ${clock(this.left)}\n${found ? 'Bomb a bunker marked FULL. For a plain bomb, fly low, hold X and pull up when told' : 'Look at the bunkers through the camera. Q changes the bunker'}`;
  }
}
