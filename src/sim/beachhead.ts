import { Airframe, type Part, type Plan, inside } from './airframe';
import { Allied } from './allies';
import type { Flight } from './flight';
import type { Post } from './groundFire';
import type { Level } from './levels';
import { type Loadout, STORES } from './loadout';
import { type Vec3, fromHeadingPitch, len, v3 } from './math';
import { clearLine } from './radar';
import { hull } from './solid';
import { groundHeight } from './terrain';
import { type Hit, force } from './weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export type Spot = [number, number];

/** Real empty shores north-east of the airfield, 1.2 km or more from the nearest mapped house. What stands there is invented. */
export const SHORES: { dumps: Spot[]; ship: Spot; radars: Spot[]; /** Where you meet the F-35s: over the sea or low land, out of every radar's reach. */ meet: Spot }[] = [
  { dumps: [[42750, -17750], [42350, -17750], [42750, -18150], [43150, -17750], [42950, -17400]], ship: [42900, -18450], meet: [19199, -7972],
    radars: [[37450, -19650], [36650, -15450], [44250, -19250], [39250, -17050], [45050, -16650], [46250, -20650]] },
  { dumps: [[47250, -33000], [46850, -33000], [47250, -33400], [47250, -32600], [47650, -33000]], ship: [47100, -34300], meet: [26344, -18399],
    radars: [[52150, -35500], [39350, -33100], [48950, -34300], [43950, -27500], [48550, -30500], [45750, -29500]] },
  { dumps: [[22500, -31250], [22500, -31650], [22500, -30850], [22900, -31250], [22150, -31050]], ship: [23500, -31350], meet: [7600, -10556],
    radars: [[23400, -33150], [25600, -33550], [27800, -33950], [28600, -29950], [18400, -27150], [22800, -38350]] },
];

export type What = 'dump' | 'gun' | 'radar' | 'ship';
/** `round` is what one cannon round does to the part it meets, where 1 destroys it. One guided bomb destroys anything but the ship, which takes two. */
export const KINDS: Record<What, { name: string; long: string; plan: Plan; round: number; reach: number; tall: number; blast: number; hits?: number }> = {
  dump: { name: 'SUPPLIES', long: 'Supply dump', round: 0.12, reach: 13, tall: 3, blast: 55, plan: [{ part: 'left', at: [-8, 0, 0], r: 4 }, { part: 'warhead', at: [0, 0, 0], r: 4 }, { part: 'right', at: [8, 0, 0], r: 4 }] },
  gun: { name: 'GUN', long: 'Anti-aircraft gun', round: 0.45, reach: 5, tall: 1.5, blast: 18, plan: [{ part: 'guns', at: [0, 1, 0.5], r: 1.4 }, { part: 'warhead', at: [0, 0.2, -1.8], r: 1 }, { part: 'engine', at: [0, -0.4, 3], r: 1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.3 }] },
  radar: { name: 'RADAR', long: 'Air defence radar', round: 0.3, reach: 6, tall: 1.8, blast: 30, plan: [{ part: 'radar', at: [0, 1.8, -1.6], r: 1.3 }, { part: 'warhead', at: [0, 0.8, 0.8], r: 1.3 }, { part: 'engine', at: [0, -0.4, 2.9], r: 1.1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.5 }] },
  ship: { name: 'LANDING', long: 'Landing ship', round: 0.06, reach: 13, tall: 6, blast: 45, hits: 2, plan: [{ part: 'fuselage', at: [0, -2, 1], r: 6 }, { part: 'engine', at: [0, -2, -9], r: 3.5 }, { part: 'guns', at: [0, 3, 9], r: 2.5 }] },
};
export interface Mark extends Post { what: What; vel: Vec3; reach: number; heading: number; goneAt: number; /** Destroyed by the other group. */ theirs?: true; /** A radar nobody knows about yet: one that wakes once the corridor is open, or one that comes when it closes. */ asleep?: 'sleeper' | 'reserve' }

/** Supplies on an empty shore, with radars and guns around them, and another group that helps you against them. */
export abstract class Beachhead extends Allied {
  readonly targets: Mark[] = [];
  protected get posts() { return this.targets; }
  constructor(seed: number, load: Loadout, readonly level: Level) { super(seed, load, level, 'target', { turn: 260, hurt: 42, gun: 'anti-aircraft fire' }, 'gbu'); }
  /** How the log and the radio call the others. */
  protected abstract get theirs(): string;
  protected put(what: What, [x, z]: Spot, asleep?: Mark['asleep']) {
    const k = KINDS[what], y = what === 'ship' ? 0 : groundHeight(x, z);
    this.targets.push({ id: this.targets.length, what, pos: v3(x, y + k.tall, z), vel: v3(), reach: k.reach, heading: this.roll() * Math.PI * 2, frame: new Airframe(k.plan), gone: false, goneAt: 0, radar: what === 'radar' && !asleep, armed: what === 'gun', ready: 0, burst: 0, owed: 0, off: v3(), ...(asleep ? { asleep } : {}) });
  }
  /** Known and still there. */
  protected there(t: Mark | undefined): t is Mark { return !!t && !t.gone && !t.asleep; }
  get dumps() { return this.targets.filter(t => t.what === 'dump' && !t.gone).length; }
  get ship() { return this.targets.find(t => t.what === 'ship')!; }
  get destroyed() { return this.targets.filter(t => t.gone).length; }
  /** Radars that guide missiles now. */
  get up() { return this.targets.filter(t => t.radar && !t.gone && !t.asleep); }
  protected alive() { return this.targets.map(t => this.there(t) ? { ...t, is: t.what === 'ship' ? 'ship' as const : 'ground' as const, emits: t.radar, ...(t.what === 'ship' ? { solid: hull('landing', t.heading, KINDS.ship.tall) } : {}) } : null); }
  protected flying() { return this.targets.map(t => this.there(t)); }
  protected worth(i: number) { return { dump: 0.2, ship: 0.8, radar: 1.5, gun: 3 }[this.targets[i].what]; }
  /** What is on its way will finish it. A small glide bomb does half the work of a large one, so a dump needs two. */
  enough(t: Mark) {
    const soft = t.what === 'radar' || t.what === 'gun', sent = this.weapons.flying.filter(m => !m.spent && m.target === t.id).reduce((n, m) => n + force({ target: t.id, by: 'missile', kind: m.kind } as Hit, soft), 0);
    return sent > 0 && sent + Math.max(0, ...t.frame.plan.map(p => t.frame.state(p.part) / 2)) >= (KINDS[t.what].hits ?? 1);
  }
  protected best(s: Flight) {
    const cost = (t: Mark) => this.effort(s, t.pos, t.id) * { dump: 0.2, ship: 0.6, radar: 1, gun: 2 }[t.what] * (this.enough(t) ? 50 : 1);
    return this.targets.filter(t => this.there(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  protected picked = false;
  next(s?: Flight) { super.next(s); this.picked = true; }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) { const text = super.launch(s); if (!text) this.picked = true; return text; }

  protected inSight(s: Flight, t: Mark) { return len(sub(t.pos, s.pos)) < 8000 && clearLine(s.pos, t.pos); }
  protected wound(h: Hit) {
    const t = this.targets[h.target], k = KINDS[t.what], f = t.frame;
    if (t.gone) return;
    const vehicle = t.what === 'radar' || t.what === 'gun', att = fromHeadingPitch(t.heading, 0), off = inside(att, h.off ?? v3());
    if (h.by === 'gun') f.round(off, h.way ? inside(att, h.way) : v3(0, 0, 1), k.round);
    else {
      const all = force(h, vehicle) / (k.hits ?? 1), at = h.kind === 'arm' && t.what === 'radar' ? 'radar' : [...k.plan].filter(p => p.part !== 'fuselage').sort((a, b) => len(sub(v3(...a.at), off)) - len(sub(v3(...b.at), off)))[0].part;
      for (const p of [at, ...k.plan.map(q => q.part).filter(q => q !== at && (q === 'fuselage' || !f.has('fuselage')))]) f.harm(p, p !== at ? all : h.kind === 'arm' ? 1 : all * 0.8);
    }
    const failed = (p: Part) => f.state(p) === 2, by = h.pair ? this.theirs : h.wing ? 'your wingman' : h.by === 'gun' ? 'cannon' : h.kind ? STORES[h.kind].many.replace(/s$/, '') : 'missile';
    if (!(f.lost || (t.what !== 'ship' && f.faults.some(failed)))) {
      if (h.by === 'missile' && h.kind !== 'ffar') this.blast(t.pos, 26);
      if (h.by === 'missile' && !h.pair) this.news = `${k.long} hit, but ${t.what === 'ship' ? 'still afloat' : 'not destroyed'}`;
      return;
    }
    t.gone = true;
    t.goneAt = this.time;
    if (h.pair) t.theirs = true;
    this.blast(t.pos, k.blast);
    const how = t.what === 'ship' ? 'sunk' : 'destroyed';
    this.log.push(`${k.long} ${how} by ${by}`);
    if (h.wing && !h.pair) this.wing!.kills++;
    if (h.pair && t.what === 'dump') { const n = this.dumps; this.guests!.say(n ? `Supplies burning. ${n} dump${n === 1 ? '' : 's'} left in all` : 'The last dump is burning', true); }
    else if (h.pair && t.what === 'radar') { const n = this.up.length; this.guests!.say(n ? `Radar destroyed. ${n === 1 ? 'One' : n} left` : 'Radar destroyed', true); }
    else this.news = t.what === 'dump' ? this.dumps ? `${k.long} ${how}. ${this.dumps} left` : `Last supply dump ${how}` : `${k.long} ${how}`;
    if (t.what === 'radar') { this.sees = false; this.aimed = 0; }
  }
}
