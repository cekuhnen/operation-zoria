import { Airframe, type Part, type Plan, inside } from './airframe';
import { SPOT } from './border';
import { type Flight, axes } from './flight';
import { DEFENCE, GroundFire, type Post } from './groundFire';
import type { Check, Seekable } from './gaze';
import type { Fix } from './intercept';
import { lookThrough } from './lens';
import type { Level } from './levels';
import { type Loadout, STORES, loadout } from './loadout';
import { type Bearing, EARS, type Mode, type Shape, middle, overheard, reachOf, ring, wind } from './listening';
import { type Vec3, dot, fromHeadingPitch, len, scale, v3 } from './math';
import { clearLine } from './radar';
import type { Trace } from './radarHunt';
import { hull } from './solid';
import { groundHeight } from './terrain';
import { type Threat, clockTo, escape, said } from './underFire';
import { type Hit, force } from './weapons';

const DEG = Math.PI / 180;
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** Real open farmland, 1.2 km or more from the nearest mapped building. What stands there is invented. */
export const SITES: { main: [number, number]; second: [number, number]; /** Over which open fields the surprise truck comes, in degrees from the launchers. */ way: number; /** Behind a ridge: the way in that hills hide from the radar, from home through a valley, and it ends where a toss begins. */ lane?: [number, number][] }[] = [
  { main: [18800, 8200], second: [22200, 8200], way: 234 },
  { main: [22600, -7800], second: [20200, -5000], way: 196 },
  { main: [13200, -18400], second: [14600, -12600], way: 58 },
  { main: [-11800, -25400], second: [-8600, -25400], way: 135 },
  { main: [-17800, -20400], second: [-18400, -16800], way: 38 },
  // Behind ridges, with a valley leading in. Saved campaigns know every site by its number, so new ones go at the end.
  { main: [-13200, 6300], second: [-9600, 6900], way: 235, lane: [[0, 0], [-1168, -1930], [-3268, -2530], [-7168, -2530], [-10168, -1330], [-15268, -1630], [-15868, -1030], [-14500, 2729]] },
  { main: [27200, 34800], second: [26300, 38300], way: 200, lane: [[0, 0], [9300, 7500], [11700, 8100], [17400, 13800], [20100, 19500], [22800, 22200], [27300, 23700], [31800, 28200], [29380, 31687]] },
  { main: [-39300, -12500], second: [-41300, -15500], way: 10, lane: [[0, 0], [-10618, -7846], [-11818, -7846], [-20818, -16546], [-26218, -17146], [-27418, -15646], [-27418, -13546], [-29518, -11146], [-35558, -11840]] },
];
export const STRIKE = {
  ...DEFENCE,
  /** The surprise: a truck with one more launcher, about four minutes away. */
  truck: { start: 2600, stop: 120, speed: 10 },
  /** Metres from which you hear the small radar of a gun, and from which it follows you. Metres within which a place is good enough to aim at, and how far around the known targets the scouts expect the defences. */
  small: { heard: 12000, follows: 4000 }, exact: 60, around: 1500,
  /** Metres from which your radar picks a vehicle or the depot out of the ground, and the area in which the scouts have seen them: how large it is, and how far its middle may be wrong. */
  echo: 15000, area: { reach: 2000, astray: 1300 },
};
/** Empty beaches on Gotland's east coast, 1.4 km or more from the nearest house, with the direction of the open sea in degrees. */
export const BEACHES: { at: [number, number]; sea: number }[] = [
  { at: [22812, 5000], sea: 80 }, { at: [22812, -22500], sea: 20 }, { at: [19062, 16875], sea: 80 }, { at: [17187, -20625], sea: 35 }, { at: [32500, -625], sea: 50 },
];
export const SHIP_SPEED = 9;
type What = 'launcher' | 'radar' | 'gun' | 'depot' | 'landing' | 'warship' | 'truck';
/** The words for each kind of strike. `second` is the extra target, which is never needed to win. */
const WORDS = {
  land: { main: 'launcher', name: 'launcher', many: 'launchers', long: 'drone launchers', second: 'depot', other: 'ammunition depot', act: 'fire', past: 'fired before you could stop', soon: 'The launchers fire', ground: 'Drone launchers fire', gun: 'anti-aircraft fire', hide: 'Get low or behind a hill' },
  sea: { main: 'landing', name: 'landing ship', many: 'landing ships', long: 'landing ships', second: 'warship', other: 'warship', act: 'land', past: 'reached the beach before you could stop', soon: 'The landing ships reach the beach', ground: 'Landing ships reach the beach', gun: 'the ships\' guns', hide: 'Get down to the waves' },
} as const;
/**
 * Parts of each target. `round` is what one cannon round does to the part it meets, where 1 destroys it; one guided missile
 * destroys anything but a warship. Ships are far longer than this: rounds are judged around the middle, so their parts sit there.
 */
export const KINDS: Record<What, { name: string; long: string; plan: Plan; round: number; reach: number; tall: number; blast: number; /** Missiles needed, if more than one. */ missiles?: number }> = {
  launcher: { name: 'LAUNCHER', long: 'Drone launcher', round: 0.36, reach: 6, tall: 2, blast: 26, plan: [{ part: 'warhead', at: [0, 1, -2], r: 1.7 }, { part: 'electrics', at: [0, 0.4, 2], r: 1.2 }, { part: 'engine', at: [0, -0.4, 4], r: 1.1 }, { part: 'fuselage', at: [0, -1.2, 0], r: 1.6 }] },
  radar: { name: 'RADAR', long: 'Air defence radar', round: 0.36, reach: 6, tall: 3, blast: 26, plan: [{ part: 'radar', at: [0, 1.5, -1.5], r: 1.8 }, { part: 'electrics', at: [0, 0, 1.5], r: 1.3 }, { part: 'engine', at: [0, -0.6, 4], r: 1.1 }, { part: 'fuselage', at: [0, -1.6, 0], r: 1.4 }] },
  gun: { name: 'GUN', long: 'Anti-aircraft gun', round: 0.45, reach: 5, tall: 1.5, blast: 18, plan: [{ part: 'guns', at: [0, 1, 0.5], r: 1.4 }, { part: 'warhead', at: [0, 0.2, -1.8], r: 1 }, { part: 'engine', at: [0, -0.4, 3], r: 1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.3 }] },
  depot: { name: 'DEPOT', long: 'Ammunition depot', round: 0.12, reach: 13, tall: 3, blast: 60, plan: [{ part: 'left', at: [-8, 0, 0], r: 4 }, { part: 'warhead', at: [0, 0, 0], r: 4 }, { part: 'right', at: [8, 0, 0], r: 4 }] },
  truck: { name: 'TRUCK', long: 'Supply truck', round: 0.36, reach: 6, tall: 2, blast: 26, plan: [{ part: 'warhead', at: [0, 0.8, -1.5], r: 1.8 }, { part: 'engine', at: [0, 0, 3.8], r: 1.2 }, { part: 'fuselage', at: [0, -1.2, 0], r: 1.5 }] },
  landing: { name: 'LANDING', long: 'Landing ship', round: 0.06, reach: 13, tall: 6, blast: 45, plan: [{ part: 'fuselage', at: [0, -2, 1], r: 6 }, { part: 'engine', at: [0, -2, -9], r: 3.5 }, { part: 'guns', at: [0, 3, 9], r: 2.5 }] },
  warship: { name: 'WARSHIP', long: 'Warship', round: 0.025, reach: 13, tall: 7, blast: 60, missiles: 2, plan: [{ part: 'fuselage', at: [0, -2, 0], r: 6 }, { part: 'engine', at: [0, -2, -9], r: 3.5 }, { part: 'radar', at: [0, 7, -1], r: 2.5 }, { part: 'guns', at: [0, 2, 9], r: 2.5 }] },
};
/** What you can see when a part is hit, and when it is out of action. */
const SEEN: Partial<Record<Part, [string, string]>> = {
  radar: ['Its antenna is damaged. It aims more slowly', 'It has lost its radar'], guns: ['Its guns are damaged. They fire less', 'Its guns are silent'], engine: ['Its engine is smoking', 'It has lost its engine'],
  warhead: ['Hits on its load', ''], electrics: ['Hits on its controls', ''], fuselage: ['Hits. It is damaged', 'It is badly damaged'], left: ['Part of it is damaged', ''], right: ['Part of it is damaged', ''],
};
/** What you know of a radar or gun: everywhere it may be, when you last heard or saw it, and the direction your receiver gives. */
interface Known { shape: Shape; time: number; heard: number; bearing: number }
export interface Site extends Post { what: What; vel: Vec3; reach: number; heading: number; /** A landing ship without its engine never gets there. */ adrift: boolean; /** When it was destroyed. */ goneAt: number; /** The surprise truck: not there yet, on its way, or at the launchers. */ trip?: 'later' | 'moving' | 'over' }
const there = (t: Site | undefined): t is Site => !!t && !t.gone && (!t.trip || t.trip === 'moving');

/** What the displays call it. The radar guides the missiles, and SAM alone reads like a launcher. */
const NAME = (t: Site) => t.what === 'radar' ? 'SAM RADAR' : KINDS[t.what].name;

/** Destroy drone launchers on Ukrainian ground, past an air defence radar and guns. The situation is invented. */
export class Strike extends GroundFire {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  readonly sites: Site[] = [];
  /** Seconds until the landing ships reach the beach. The launchers have no time limit: getting past the radar takes as long as it takes. */
  left: number;

  protected get posts() { return this.sites; }
  protected get guard() { return this.sea ? 'warship' : 'air defence'; }
  /** Where the landing ships are heading. */
  beach: Vec3 | null = null;
  /** The hidden way in, if the launchers stand behind a ridge. */
  readonly lane: { x: number; z: number }[] | null = null;
  /** Main targets standing when the mission began. */
  readonly total: number;
  readonly words: (typeof WORDS)['land' | 'sea'];

  /** `sea`: landing ships and a warship off Gotland instead of launchers in a field. */
  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot', setup: { site?: number; stock?: number; early?: number; launchers?: number; surprise?: boolean } = {}, readonly sea = false) {
    super(seed, load, level, 'target', { turn: 260, hurt: 42, gun: WORDS[sea ? 'sea' : 'land'].gun }, 'ag');
    this.words = WORDS[sea ? 'sea' : 'land'];
    this.total = setup.launchers ?? 3;
    this.left = sea ? this.skill.deadline - (setup.early ?? 0) : Infinity;
    this.shots = Math.ceil(this.skill.stock * (setup.stock ?? 1));
    const any = Math.floor(this.roll() * (sea ? BEACHES : SITES).length), place = SITES[setup.site ?? (sea ? 0 : any)], a = this.roll() * Math.PI * 2;
    const put = (what: What, [x, z]: [number, number], out: number, angle: number) => {
      const k = KINDS[what], px = x + Math.sin(angle) * out, pz = z - Math.cos(angle) * out;
      this.sites.push({ id: this.sites.length, what, pos: v3(px, groundHeight(px, pz) + k.tall, pz), vel: v3(), reach: k.reach, heading: this.roll() * Math.PI * 2, frame: new Airframe(k.plan), adrift: false, gone: false, goneAt: 0, radar: what === 'radar' || what === 'warship', armed: what === 'gun' || what === 'warship', ready: 0, burst: 0, owed: 0, off: v3() });
    };
    if (sea) {
      const b = BEACHES[Math.min(setup.site ?? any, BEACHES.length - 1)], h = b.sea * DEG, start = this.left * SHIP_SPEED + 350, dir = v3(Math.sin(h), 0, -Math.cos(h));
      this.beach = v3(b.at[0], 0, b.at[1]);
      const ship = (what: What, out: number, side: number) => {
        put(what, [b.at[0] + dir.x * (start + out) - dir.z * side, b.at[1] + dir.z * (start + out) + dir.x * side], 0, 0);
        Object.assign(this.sites[this.sites.length - 1], { heading: h + Math.PI, vel: scale(dir, -SHIP_SPEED) });
      };
      for (let i = -1; i <= 1; i++) ship('landing', Math.abs(i) * 250, i * 650);
      ship('warship', 900, this.roll() < 0.5 ? 1100 : -1100);
      // Higher levels put guns on the landing ships as well.
      for (let i = 1; i < this.skill.guns; i++) this.sites[i].armed = true;
      return;
    }
    this.turn = a * 7;
    this.near = { pos: v3(place.main[0], 0, place.main[1]), reach: Math.hypot(place.main[0] - place.second[0], place.main[1] - place.second[1]) + STRIKE.around };
    this.lane = place.lane?.map(([x, z]) => ({ x, z })) ?? null;
    if (!this.lane) this.selected = -1;
    for (let i = 0; i < this.total; i++) put('launcher', place.main, 70, a + i * 2.1);
    put('radar', place.main, 550, a + 1);
    put('gun', place.main, 260, a + 3.4);
    put('depot', place.second, 0, 0);
    if (this.skill.guns > 1) put('gun', place.second, 230, a);
    if (this.skill.guns > 2) put('gun', place.main, 300, a + 5);
    if (setup.surprise) {
      this.twist = 'waiting';
      const h = place.way * DEG;
      put('truck', place.main, STRIKE.truck.start, h);
      this.truck = Object.assign(this.sites.at(-1)!, { trip: 'later' as const, heading: h + Math.PI, vel: v3(-Math.sin(h) * STRIKE.truck.speed, 0, Math.cos(h) * STRIKE.truck.speed) });
      this.road = STRIKE.truck.start - STRIKE.truck.stop;
    }
  }

  // ---- What you know about the defences ----
  /** Around the launchers and the depot, somewhere, stand the radar and the guns. Null at sea, where every ship is known. */
  readonly near: { pos: Vec3; reach: number } | null = null;
  private readonly known = new Map<number, Known>();
  private glance = 0;
  /** Launchers, depot and truck that your radar or your eyes have found. They stay found. */
  readonly spotted = new Set<number>();
  /** The scouts only say where to look. Behind a ridge they have photographed the launchers, so that bombs can be thrown there unseen, but that is a place to fly to and no contact. */
  private photographed(t: Site) { return !!this.lane && t.what === 'launcher'; }
  private hidden(t: Site) { return !this.sea && !this.secret(t) && !this.spotted.has(t.id); }
  /** Where to look for it: near it, but not on it. */
  private area(t: Site) {
    const { reach, astray } = STRIKE.area, a = this.turn + t.id, x = t.pos.x + Math.sin(a) * astray, z = t.pos.z - Math.cos(a) * astray;
    return { pos: v3(x, groundHeight(x, z), z), reach };
  }
  private readonly turn: number = 0;
  /** What comes next and has not been found: a launcher while none of those left is known, then the truck, then the depot. */
  private get unfound(): Site | null {
    if (this.sea) return null;
    const left = this.sites.filter(t => this.main(t));
    if (left.length) return left.some(t => this.open(t)) ? null : left[0];
    const rest = this.sites.filter(t => there(t) && (t.what === 'truck' || t.what === 'depot'));
    return rest.some(t => this.open(t)) ? null : rest.find(t => t.what === 'truck') ?? rest[0] ?? null;
  }
  /** Where STEER leads while that has not been found. The truck is watched on its way, so its place is right. */
  private get destination(): Fix | null {
    const t = this.unfound;
    return t && { source: 'FLY TO', name: t.what === 'launcher' ? 'AREA' : KINDS[t.what].name, pos: t.what === 'truck' ? { ...t.pos } : this.area(t).pos, vel: { ...t.vel } };
  }
  /** The area to search, for the map. */
  get circles() { const t = this.unfound; return t && t.what !== 'truck' ? [this.area(t)] : []; }
  /** Where the briefing puts one of these: exactly, or only the middle of its area. */
  told(what: What): Vec3 { const t = this.sites.find(q => q.what === what)!; return this.hidden(t) && !this.photographed(t) ? this.area(t).pos : t.pos; }
  private spot(t: Site, how: string) {
    const first = !this.sites.some(q => q.what === t.what && this.spotted.has(q.id));
    this.spotted.add(t.id);
    if (first) this.news ||= `${t.what === 'launcher' && this.launchers > 1 ? 'Launchers' : KINDS[t.what].long} ${how}`;
  }
  /** Has to be heard or seen before anybody knows of it. */
  private secret(t: Site) { return !this.sea && (t.what === 'radar' || t.what === 'gun'); }
  private open(t: Site | undefined): t is Site { return there(t) && (this.secret(t) ? this.known.has(t.id) : !this.hidden(t) || this.photographed(t)); }
  /** You know exactly where it is. Nothing here drives away, so a place once found stays good. */
  found(i: number) { const t = this.sites[i], k = this.known.get(i); return this.open(t) && (!this.secret(t) || !!k && reachOf(k.shape) <= STRIKE.exact); }
  /** Your receiver hears it at this moment. */
  hears(i: number) { const k = this.known.get(i); return !!k && there(this.sites[i]) && this.time - k.heard < 0.5; }
  /** Its radar is on, and no hill is between you. */
  private audible(s: Flight, t: Site) {
    const far = t.what === 'gun' ? STRIKE.small.heard : t.radar && !this.silent ? EARS.range : 0;
    return !s.onGround && len(sub(t.pos, s.pos)) < far && clearLine(v3(t.pos.x, t.pos.y + 4, t.pos.z), s.pos);
  }
  /** What its signal says it is doing. */
  private mode(s: Flight, t: Site): Mode {
    if (t.what === 'gun') return len(sub(t.pos, s.pos)) < STRIKE.small.follows ? 'TRACK' : 'SEARCH';
    return this.missiles.some(m => !m.spent && m.target === 0 && !m.own?.heat) ? 'LAUNCH' : this.aimed > 0 ? 'TRACK' : 'SEARCH';
  }
  private at: Flight | null = null;
  /** At sea every ship is known from the beginning. */
  get searches() { return !this.sea; }
  /** Still there, and you do not know exactly where. */
  private lost(t: Site) { return there(t) && (this.hidden(t) || this.secret(t) && !this.found(t.id)); }
  private seekable(t: Site): Seekable { return { id: t.id, pos: t.pos, far: this.keen }; }
  check(s: Flight): Check | null {
    const t = this.searches ? this.gaze.nearest(this.sites.filter(there)) : null;
    return t && (this.lost(t) ? this.gaze.check(s, this.seekable(t)) : { share: 1, closer: 0, word: NAME(t) });
  }
  /** Five times a second: what the receiver and your eyes find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, eyes = this.weapons.load.pod ? SPOT.pod : SPOT.eyes;
    if (this.searches) for (const i of this.gaze.step(s, 0.2, this.sites.filter(t => this.lost(t)).map(t => this.seekable(t)), this.radar.overcast)) {
      const t = this.sites[i];
      if (!this.secret(t)) { this.spotted.add(i); this.news = `${KINDS[t.what].long} found. Q chooses it`; continue; }
      this.known.set(i, { heard: -Infinity, bearing: 0, ...this.known.get(i), shape: ring(t.pos, 1, 8), time: this.time });
      this.news = `${t.what === 'gun' ? 'Anti-aircraft gun' : 'SAM radar'} found. Q chooses it`;
    }
    for (const t of this.sites) {
      if (!there(t)) continue;
      if (this.hidden(t) && !s.onGround) {
        const d = sub(t.pos, s.pos), range = len(d);
        if (range < eyes && dot(d, fwd) / range > SPOT.cone && !lookThrough(s, t.pos, SPOT.size, this.radar.overcast).blind) this.spot(t, 'in sight');
      }
      if (!this.secret(t)) continue;
      const k = this.known.get(t.id), name = t.what === 'gun' ? 'Gun radar' : 'SAM radar';
      if (this.audible(s, t)) {
        const { bearing, shape } = overheard(k?.shape ?? ring(this.near!.pos, this.near!.reach), s.pos, t.pos, this.time, t.id);
        if (!k) this.news ||= `${name} heard, ${wind(s.pos, t.pos)} of you. Q chooses it`;
        this.known.set(t.id, { shape, time: this.time, heard: this.time, bearing });
      }
      if (!s.onGround && this.inSight(s, t)) { const now = this.known.get(t.id); this.known.set(t.id, { heard: -Infinity, bearing: 0, ...now, shape: ring(t.pos, 1, 8), time: this.time }); }
    }
  }
  /** What you remember of a radar or gun, or null if you know nothing of it. */
  trace(i: number): Trace | null {
    const t = this.sites[i], k = this.known.get(i);
    if (!there(t) || !k) return null;
    const { x, z } = middle(k.shape), age = this.time - k.time, live = age < 0.5, name = NAME(t), heard = this.hears(i) && this.at;
    // While only its direction is sure, the beam has the name.
    return { id: i, name, pos: v3(x, groundHeight(x, z), z), reach: reachOf(k.shape, { x, z }), shape: k.shape, age: live ? 0 : age, live, fixed: false, chosen: i === this.selected, ...(heard ? { said: this.found(i) ? `${name} ${this.mode(this.at!, t)}` : '' } : {}) };
  }
  get traces(): Trace[] { return this.sites.flatMap(t => this.trace(t.id) ?? []); }
  /** The directions in which your receiver hears something now, with what it is and does. */
  get bearings(): Bearing[] { const s = this.at; return !s ? [] : this.sites.flatMap(t => this.hears(t.id) ? [{ id: t.id, name: NAME(t), angle: this.known.get(t.id)!.bearing, half: EARS.half, mode: this.mode(s, t), placed: this.found(t.id) }] : []); }
  /** The direction is certain, the distance only as good as what you know. */
  watched(s: Flight): Threat | null {
    const t = super.watched(s), r = t && this.eye;
    if (!t || !r || this.found(r.id)) return t;
    const d = sub(r.pos, s.pos), k = this.trace(r.id), range = k ? Math.hypot(k.pos.x - s.pos.x, k.pos.z - s.pos.z) : 10000, f = range / Math.max(1, Math.hypot(d.x, d.z)), x = s.pos.x + d.x * f, z = s.pos.z + d.z * f;
    return { ...clockTo(s, v3(x, groundHeight(x, z), z)), rough: true };
  }
  protected shown(i: number) { const t = this.sites[i]; return !this.open(t) ? null : this.secret(t) && !this.found(i) ? this.trace(i)!.pos : t.pos; }
  /** Two attacks only what has been found, or what he hears as you do. */
  get hunt() { const h = super.hunt; return { ...h, none: this.unfound ? 'Nothing found yet. Staying with you' : h.none, targets: h.targets.map((t, i) => t && (this.found(i) || this.hears(i)) ? t : null) }; }
  /** A radar hunter needs only to hear its target, and is offered for it. Everything else needs the exact place. */
  private get aimable() { return this.found(this.selected) || this.weapons.has('arm') && this.hears(this.selected); }

  /** The surprise, and how far it still has to go in metres. */
  private truck: Site | null = null;
  private road = 0;
  /** Something worth steering to after the launchers: the depot, or the truck. */
  get more() { return !this.second || this.twist === 'open'; }
  /** Once the first launcher burns, a truck with a new one is on its way. */
  private drive(dt: number) {
    const t = this.truck;
    if (!t) return;
    if (this.twist === 'waiting' && this.launchers < this.total) { this.twist = 'open'; t.trip = 'moving'; this.log.push('A truck with a new launcher found on its way'); }
    if (this.twist !== 'open') return;
    if (t.gone) { this.twist = 'won'; return; }
    const pace = t.frame.state('engine') ? 0.5 : 1;
    this.road -= STRIKE.truck.speed * pace * dt;
    t.pos.x += t.vel.x * pace * dt; t.pos.z += t.vel.z * pace * dt;
    t.pos.y = groundHeight(t.pos.x, t.pos.z) + KINDS.truck.tall;
    if (this.road <= 0) { this.twist = 'missed'; t.trip = 'over'; t.vel = v3(); this.news = 'The truck has arrived with a new launcher'; this.log.push(this.news); }
  }

  /** The ships sail on while the jet is still being loaded. */
  prepare(seconds: number) { this.left -= seconds; this.sail(seconds); }
  private sail(dt: number) { if (this.sea) for (const t of this.sites) if (!t.gone && !t.adrift) { t.pos.x += t.vel.x * dt; t.pos.z += t.vel.z * dt; } }

  protected alive() { return this.sites.map(t => !there(t) ? null : { ...t, is: this.sea ? 'ship' as const : 'ground' as const, emits: t.radar, ...(t.what === 'landing' || t.what === 'warship' ? { solid: hull(t.what, t.heading, KINDS[t.what].tall) } : {}) }); }
  private up(what: What) { return this.sites.filter(t => t.what === what && !t.gone); }
  /** One of the main targets, and still a danger. */
  private main(t: Site) { return t.what === this.words.main && !t.gone && !t.adrift; }
  get launchers() { return this.sites.filter(t => this.main(t)).length; }
  get second() { return !this.up(this.words.second).length; }
  get destroyed() { return this.sites.filter(t => t.gone).length; }
  protected worth(i: number) { return this.sites[i].adrift ? 3 : { launcher: 0.2, landing: 0.2, truck: 0.1, depot: 0.6, radar: 1, warship: 1, gun: 2 }[this.sites[i].what]; }
  protected flying() { return this.sites.map(t => this.open(t)); }
  /** Main targets first, then whatever is nearest. */
  /** The launchers come first, even behind you, as long as nothing else is much closer. */
  protected best(s: Flight) {
    // While STEER leads to a place to search, nothing else takes over by itself.
    if (this.unfound) return -1;
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target));
    const cost = (t: Site) => this.effort(s, this.shown(t.id)!, t.id) * (this.main(t) ? 0.2 : t.adrift ? 2 : this.launchers && (t.what === 'depot' || t.what === 'truck') ? 0.6 : t.what === 'depot' ? 0.3 : t.what === 'truck' ? 0.25 : 1) * (chased.has(t.id) ? 50 : 1);
    return this.sites.filter(t => this.open(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  /** The pilot chose this target by hand. */
  private picked = false;
  next(s?: Flight) {
    if (!this.flying().some(Boolean)) { this.news = 'Nothing found yet. Follow STEER'; return; }
    super.next(s); this.picked = true;
  }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) {
    const t = this.sites[this.selected], w = this.weapons;
    if (t && !s.onGround && !w.away && !w.locked && !w.seeker.free && w.missiles > 0 && w.seeker.hits === 'ground' && w.kind !== 'arm' && there(t) && !this.found(t.id)) return `You know only roughly where this ${t.what} is. Fly across its direction, or press Q for another target`;
    if (this.unfound && this.selected < 0 && !s.onGround && !w.away && !w.seeker.free && w.missiles > 0) return this.flying().some(Boolean) ? 'No target chosen. Q chooses one' : 'Nothing found yet. Follow STEER';
    const said = super.launch(s); if (!said) this.picked = true; return said;
  }
  private inSight(s: Flight, t: Site) { return len(sub(t.pos, s.pos)) < (this.sea ? 11000 : 7000) && clearLine(s.pos, t.pos); }
  fix(s: Flight): Fix | null {
    const t = this.sites[this.selected];
    if (!this.open(t)) return this.destination;
    if (this.hidden(t)) return { source: 'FLY TO', name: NAME(t), pos: { ...t.pos }, vel: v3() };
    const k = this.secret(t) && !this.inSight(s, t) ? this.trace(t.id) : null;
    if (k) return { source: 'SEARCH', name: k.name, pos: k.pos, vel: v3(), mark: { age: k.age, live: k.live } };
    return { source: this.inSight(s, t) ? 'VISUAL' : 'GROUND', name: this.sea ? KINDS[t.what].name : NAME(t), pos: { ...t.pos }, vel: { ...t.vel }, ...(this.sea ? {} : { found: true as const }) };
  }
  others(s: Flight) { return this.sites.filter(t => this.open(t) && !this.hidden(t) && t.id !== this.selected && this.inSight(s, t)).map(t => ({ id: t.id, name: this.sea ? KINDS[t.what].name : NAME(t), pos: t.pos, vel: t.vel })); }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.at = s;
    this.upkeep(s, dt);
    if (this.phase === 'strike') { this.left -= dt; this.sail(dt); }
    this.drive(dt);
    this.defend(s, dt);
    this.glance -= dt;
    if (this.glance <= 0) { this.glance = 0.2; this.sense(s); }
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map((t, i) => t && (this.found(i) || this.hidden(this.sites[i])) ? { pos: t.pos, vel: t.vel, range: this.sea ? 40000 : this.hidden(this.sites[i]) ? STRIKE.echo : 20000, heat: this.sea ? 0.7 : 0.35 } : null), dt);
    for (const t of this.sites) if (this.radar.tracks[t.id] && this.hidden(t)) this.spot(t, this.radar.tracks[t.id]!.ir ? 'on the infrared sensor' : 'on radar');
    for (const h of this.weapons.step(s, alive, this.aimable ? this.selected : -1, dt)) this.wound(h);
    if (this.weapons.kind !== 'arm' && !this.found(this.selected)) this.weapons.lock = 0;
    this.intercept();
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    // While a launcher stands it comes first, unless the pilot picked the target or fired at it.
    const now = this.sites[this.selected];
    if (!there(now)) this.picked = false;
    if (!there(now) || (!this.picked && !this.main(now) && this.launchers)) { const i = this.best(s); if (i < 0) { if (this.selected >= 0) { this.selected = -1; this.weapons.lock = 0; } } else this.select(i); }
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    if (!this.launchers) this.phase = 'home';
    else if (this.left <= 0) { this.phase = 'failed'; this.failure = `${this.launchers === 1 ? `A ${this.words.name}` : `${this.launchers} ${this.words.many}`} ${this.words.past} ${this.launchers === 1 ? 'it' : 'them'}`; }
  }

  private wound(h: Hit) {
    const t = this.sites[h.target], k = KINDS[t.what];
    if (t.gone) return;
    // Small bombs are enough for vehicles, but not for a depot or a ship.
    const f = t.frame, vehicle = !this.sea && t.what !== 'depot', att = fromHeadingPitch(t.heading, 0), off = inside(att, h.off ?? v3()), was = t.radar;
    let worse: Part[];
    if (h.by === 'gun') worse = f.round(off, h.way ? inside(att, h.way) : v3(0, 0, 1), k.round);
    else {
      // The hull takes the blast, and so does whatever stands where it hit.
      const all = force(h, vehicle) / (k.missiles ?? 1), at = h.kind === 'arm' && t.radar ? 'radar' : [...k.plan].filter(s => s.part !== 'fuselage').sort((a, b) => len(sub(v3(...a.at), off)) - len(sub(v3(...b.at), off)))[0].part;
      worse = [at, ...k.plan.map(s => s.part).filter(p => p !== at && (p === 'fuselage' || !f.has('fuselage')))].filter(p => f.harm(p, p !== at ? all : h.kind === 'arm' ? 1 : all * 0.8));
    }
    const failed = (p: Part) => f.state(p) === 2, by = h.wing ? 'your wingman' : h.by === 'gun' ? 'cannon' : h.kind ? STORES[h.kind].many.replace(/s$/, '') : 'missile';
    // A vehicle without any one of its parts is out of action. A ship only loses that part, and floats until its hull gives way.
    if (!(f.lost || (!this.sea && f.faults.some(failed)))) {
      if (this.sea) {
        if (failed('radar')) t.radar = false;
        if (failed('guns')) t.armed = false;
        if (was && !t.radar) { this.sees = false; this.aimed = 0; this.log.push('The warship has lost its radar'); }
        if (t.what === 'landing' && failed('engine') && !t.adrift) { t.adrift = true; t.vel = v3(); this.log.push(`Landing ship stopped by ${by}`); if (h.wing) this.wing!.kills++; }
      }
      if (h.by === 'missile' && h.kind !== 'ffar') this.blast(t.pos, 26);
      const p = worse.sort((a, b) => f.condition(a) - f.condition(b))[0], seen = p && SEEN[p]?.[f.state(p) - 1];
      if (t.adrift && worse.includes('engine')) this.news = this.launchers ? `Landing ship dead in the water. ${this.launchers} left` : 'The last landing ship is dead in the water';
      else if (h.by === 'missile') this.news = `${k.long} hit, but ${this.sea ? 'still afloat' : 'not destroyed'}${seen ? `. ${seen}` : ''}`;
      else if (seen) this.news = seen;
      return;
    }
    t.gone = true;
    t.goneAt = this.time;
    this.blast(t.pos, k.blast);
    this.log.push(`${k.long} ${this.sea ? 'sunk' : 'destroyed'} by ${by}`);
    if (h.wing && !t.adrift) this.wing!.kills++;
    const how = this.sea ? 'sunk' : 'destroyed';
    this.news = t.what === this.words.main ? this.launchers ? `${k.long} ${how}. ${this.launchers} left` : `Last ${this.words.name} ${how}` : `${k.long} ${how}`;
    if (t.radar) { this.sees = false; this.aimed = 0; }
  }

  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, `${this.words.hide}, turn hard, drop chaff (H)`)}`;
    if (r && (r.rough || r.range < STRIKE.range * 1.3)) return `Radar sees you from ${r.clock} o'clock${r.rough ? '' : `, ${(r.range / 1000).toFixed(1)} km`}. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 120) return `${this.words.soon} in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  objective(s: Flight): string {
    const eta = Math.ceil(this.road / STRIKE.truck.speed / (this.truck?.frame.state('engine') ? 0.5 : 1)), truck = this.twist === 'open' ? `A truck brings a new launcher in ${Math.floor(eta / 60)}:${String(eta % 60).padStart(2, '0')}` : '';
    if (this.phase === 'home' && truck) return `Launchers destroyed. ${truck}. Hit it too, or press E to go home`;
    if (this.phase === 'home') return this.second ? `${this.sea ? 'Every ship is stopped' : 'Both targets destroyed'}. Return home and land` : `${this.sea ? 'Landing ships stopped' : 'Launchers destroyed'}. STEER now shows the ${this.words.other}. Hit it too, or press E to go home`;
    if (this.phase !== 'strike') return '';
    const t = `${Math.floor(this.left / 60)}:${String(Math.floor(this.left % 60)).padStart(2, '0')}`;
    if (!this.sea && s.onGround) return 'Take off, stay low and follow STEER to the launchers\' area';
    return s.onGround ? `${this.words.ground} in ${t}. Take off, stay low and follow STEER` : `${this.sea ? 'Landing ships' : 'Launchers'} left: ${this.launchers}${this.circles.length ? '. Search the area with your radar' : ''}${this.sea ? `. They ${this.words.act} in ${t}` : ''}${truck ? `\nAlso: ${truck}` : ''}`;
  }
}
