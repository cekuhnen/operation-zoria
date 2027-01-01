import { withBunkers } from './bunkers';
import type { Flight } from './flight';
import { type Edge, BorderRaid, type Mark, type Spot, TELL, radarsLeft } from './border';
import { DEPOTS, type Hideout } from './depotPlaces';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, v3 } from './math';
import { groundHeight } from './terrain';

export { CHAIN } from './bunkers';
export { DEPOTS } from './depotPlaces';
/** `bait`: empty bays with a lorry beside them, like the full ones. */
export const DEPOT_LEVELS: Record<Level, { bays: number; full: number; radars: number; guns: number; bait: number }> = {
  cadet: { bays: 6, full: 2, radars: 1, guns: 1, bait: 0 },
  pilot: { bays: 8, full: 3, radars: 2, guns: 2, bait: 1 },
  veteran: { bays: 10, full: 3, radars: 3, guns: 3, bait: 2 },
};
/**
 * `reach`: the circle on the map in which the depot lies, and `off` how far its middle may be wrong. `time`: seconds the camera must rest on a bay.
 * `shows`: from how far a bay beside the trees catches your eye, without and with the sensor pod.
 */
export const HIDDEN = { reach: 1300, off: 500, time: 3, shows: { eyes: 8000, pod: 12000 } };
/** The same at a place that earlier days of a campaign have changed. */
export const depotRules = (level: Level, edge?: Edge) => ({ ...DEPOT_LEVELS[level], radars: radarsLeft(DEPOT_LEVELS[level].radars, edge) });

/** From the mouth of a bay to the nearest track, which it joins in a bend. */
function spur(t: Mark, tracks: Spot[][]): Spot[] {
  const sin = Math.sin(t.heading), cos = Math.cos(t.heading), out = (d: number): Spot => [t.pos.x + sin * d, t.pos.z - cos * d], [x, z] = out(16);
  let best: Spot = out(26), least = Infinity;
  for (const way of tracks) for (let i = 1; i < way.length; i++) {
    const [ax, az] = way[i - 1], [bx, bz] = way[i], l = (bx - ax) ** 2 + (bz - az) ** 2 || 1, k = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l)), p: Spot = [ax + (bx - ax) * k, az + (bz - az) * k], d = Math.hypot(p[0] - x, p[1] - z);
    if (d < least) { least = d; best = p; }
  }
  const way: Spot[] = [out(5), out(10), [x, z], best];
  return way.filter((p, i, l) => !i || Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) > 2);
}

/** What the camera's check of a bay has come to, for its window. */
export type Check = { /** 0 to 1. */ share: number; /** Metres still to go until the camera can tell. */ closer: number; word: 'CHECK' | 'FULL' | 'EMPTY' };
/** Things that stand around and are no targets. */
export interface Prop { kind: 'crane' | 'shelters'; pos: Vec3; heading: number }

/**
 * A temporary ammunition depot, hidden along the edge of a wood: bays behind low walls of earth, of which only a few are full. First you find the
 * bays, then the target camera tells full from empty, and only then may you bomb one. A hit sets off everything inside for half a minute, and sometimes
 * the next bay too.
 */
export class Depot extends withBunkers(BorderRaid) {
  readonly rules: ReturnType<typeof depotRules>;
  readonly place: Hideout;
  /** Roughly where it is, as the scouts reported it. */
  readonly site: Vec3;
  readonly total: number;
  readonly props: Prop[] = [];
  /** The dirt tracks, and a short one into each bay in use. */
  readonly tracks: Spot[][];
  /** Where no tree may stand: in the bays and on the tracks. */
  readonly open: { x: number; z: number; r: number }[];
  protected get house() { return { what: 'bay' as const, name: 'bay', full: 'Stacks and crates under the net', empty: 'The net is down and nothing lies there' }; }

  constructor(seed: number, load: Loadout = loadout(4, false, 'mk'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = depotRules(level, edge), place = this.place = DEPOTS[Math.floor(this.roll() * DEPOTS.length)], [cx, cz] = place.at;
    for (const [x, z, heading] of this.shuffled(place.bays).slice(0, r.bays)) this.put('bay', [x, z], heading, false);
    this.stock(r, 13);
    this.total = r.full;
    const a = this.roll() * Math.PI * 2;
    for (let i = 0; i < r.guns; i++) this.put('gun', this.clear([cx + Math.sin(a + i * 2.1) * 520, cz + Math.cos(a + i * 2.1) * 520]));
    for (const p of this.shuffled(place.radars).slice(0, r.radars)) this.put('radar', p);
    const way = this.roll() * Math.PI * 2, off = this.roll() * HIDDEN.off, x = cx + Math.sin(way) * off, z = cz + Math.cos(way) * off;
    this.site = v3(x, groundHeight(x, z), z);
    // The crane and the crew's shelters stand between bays, never at one: they give nothing away.
    const track = place.tracks.reduce((a, b) => a.length > b.length ? a : b), stand = (kind: Prop['kind'], i: number, aside: number) => {
      const [p, q] = [track[i], track[i + 1]], h = Math.atan2(q[0] - p[0], p[1] - q[1]), X = p[0] + Math.cos(h) * aside, Z = p[1] + Math.sin(h) * aside;
      this.props.push({ kind, pos: v3(X, groundHeight(X, Z), Z), heading: h });
    };
    this.tracks = [...place.tracks, ...this.targets.filter(t => t.what === 'bay').map(t => spur(t, place.tracks))];
    stand('crane', 2, 8);
    // The crew lives under the trees as well, along the edge of the wood from some bay but well away from all of them.
    const room = place.bays.flatMap(([x, z, h]) => [-1, 1].map(s => ({ h, x: x + Math.cos(h) * s * 42 - Math.sin(h) * 5, z: z + Math.sin(h) * s * 42 + Math.cos(h) * 5 }))).map(p => ({ ...p, free: Math.min(...[...place.bays, ...place.tracks.flat()].map(q => Math.hypot(q[0] - p.x, q[1] - p.z))) })).sort((a, b) => b.free - a.free)[0];
    this.props.push({ kind: 'shelters', pos: v3(room.x, groundHeight(room.x, room.z), room.z), heading: room.h });
    this.open = [...place.bays.map(([x, z]) => ({ x, z, r: 11 })), ...this.props.map(p => ({ x: p.pos.x, z: p.pos.z, r: 9 })), ...this.targets.filter(t => t.what === 'gun').map(t => ({ x: t.pos.x, z: t.pos.z, r: 14 })), ...place.tracks.flat().map(([x, z]) => ({ x, z, r: 7 }))];
  }
  /** Out of the way of bays and tracks. */
  private clear([x, z]: [number, number]): [number, number] {
    const [cx, cz] = this.place.at, l = Math.hypot(x - cx, z - cz);
    for (let k = 0; k < 20; k++) {
      const q: [number, number] = [x + (x - cx) / l * k * 15, z + (z - cz) / l * k * 15];
      if ([...this.place.bays, ...this.place.tracks.flat()].every(p => Math.hypot(p[0] - q[0], p[1] - q[1]) > 35)) return q;
    }
    return [x, z];
  }

  protected get destination(): Fix { return { source: 'FLY TO', name: 'DEPOT', pos: { ...this.site }, vel: v3() }; }
  protected get idle() { return 'Find the full bays first. Staying with you'; }
  protected shows(t: Mark) { return !this.holds(t) ? super.shows(t) : this.weapons.load.pod ? HIDDEN.shows.pod : HIDDEN.shows.eyes; }
  /** Under nets and trees your own eyes cannot tell. It takes the camera, or Two flying past slowly. */
  protected tells(t: Mark) { return this.holds(t) ? { ...super.tells(t), eyes: 0, time: HIDDEN.time } : super.tells(t); }
  inspect() { const l = super.inspect(); return l && { ...l, near: TELL.eyes }; }
  /** The camera's check of the chosen bay. */
  check(s: Flight): Check | null {
    const t = this.targets[this.selected];
    if (!t || t.gone || !this.holds(t)) return null;
    return { share: t.known ? 1 : Math.min(1, t.looked / HIDDEN.time), closer: t.known ? 0 : Math.max(0, len(v3(t.pos.x - s.pos.x, t.pos.y - s.pos.y, t.pos.z - s.pos.z)) - this.tells(t).camera), word: !t.known ? 'CHECK' : this.full.has(t.id) ? 'FULL' : 'EMPTY' };
  }
  /** Nobody bombs a bay that has not been checked. A throw already under way can still be called off. */
  launch(s: Flight) {
    const t = this.targets[this.selected], w = this.weapons, aim = this.alive()[this.selected];
    if (t && aim && this.holds(t) && !t.known && !w.set && !w.away && w.kind !== 'ffar' && w.suits(w.kind, aim) && w.missiles > 0 && !s.onGround) return 'Not checked yet. Keep the camera on this bay until it says FULL or EMPTY';
    return super.launch(s);
  }
  protected events(s: Flight) { this.burn(s); }

  protected judge() {
    if (!this.standing) this.phase = 'home';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'All full bays destroyed. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return 'Take off, stay low and follow STEER to the depot';
    const bays = this.targets.filter(t => this.holds(t)), found = bays.filter(t => this.wanted(t) && t.known).length, open = bays.filter(t => !t.gone && !t.known && this.located(t)).length, c = this.check(s);
    const head = `Full bays left: ${this.standing}, found: ${found}`;
    if (found) return `${head}\nBomb a bay marked FULL. For a plain bomb, fly low, hold X and pull up when told`;
    if (!open) return `${head}\n${bays.some(t => this.located(t)) ? 'Search on along the trees and the tracks' : 'Find the bays: they lie along the trees, where the tracks lead'}`;
    return `${head}\n${c?.word !== 'CHECK' ? 'Check the bays with the camera: Q chooses one' : c.closer ? `Camera check: ${(c.closer / 1000).toFixed(1)} km closer. Q changes the bay` : 'Camera check: keep this bay in the camera picture. Q changes the bay'}`;
  }
}
