import { shown } from './allies';
import { type Edge, big, clock, count } from './border';
import { gripenWith } from './burden';
import { DUEL, type Fighter } from './duel';
import { type Mover, beside, steerFighter } from './fighter';
import type { Flight } from './flight';
import { Heavies } from './heavies';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { Melee } from './melee';
import { PAIR, type Chase, Cover, FALK, type Friend, HAUKKA, KORP, type Squad } from './pair';
import type { Voice } from './radio';
import { SWEEP, Sweep } from './sweep';
import { REGIONS, base, groundHeight } from './terrain';
import type { Missile } from './weapons';

const far = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z)), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export type Flank = 'left' | 'right';
/** `ahead`: fighters that come first, half on each side. `beside`: fighters with each wave. `after`: how many attack you at once, at most, when a side is open. `calls`: seconds that a pair's fight has lasted when it asks for help, one entry for each side that will. `holds`: seconds it can wait for you. */
export const NORTHWESTER_LEVELS: Record<Level, { waves: number[]; ahead: number; beside: number[]; after: number; carry: number; time: number; gap: number; stands: number; flares: number; calls: number[]; holds: number }> = {
  cadet: { waves: [2, 2], ahead: 2, beside: [1, 1], after: 1, carry: 3, time: 580, gap: 230, stands: 2, flares: 0.12, calls: [90], holds: 90 },
  pilot: { waves: [3, 2], ahead: 4, beside: [1, 2], after: 2, carry: 4, time: 530, gap: 150, stands: 1, flares: 0.24, calls: [75], holds: 70 },
  veteran: { waves: [3, 3], ahead: 4, beside: [2, 2], after: 2, carry: 3, time: 530, gap: 200, stands: 1, flares: 0.3, calls: [65, 130], holds: 60 },
};
export const NORTHWESTER = {
  spread: 24, line: 45000, height: 6500, meet: 27000, /** Degrees between the two waves. */ turn: 20,
  /** Seconds after the alarm at which Falk and Haukka are at their meeting points. */ due: 250,
  goal: { x: 420, z: 300 },
  /** Each fight has its own place: metres to the side of the middle, and height. Falk's is in sight, Haukka's is not. */ aside: { left: -13000, right: 25000 } as Record<Flank, number>, high: 6200,
  /** How far out those places are: this much ahead of the next bombers, within these limits, and how fast they move at most. */ front: { ahead: 19000, near: 30000, far: 62000, speed: 200 },
  /** The first fighters fly this far ahead of the bombers. */ lead: 15000,
  /** Inside this many metres everybody flies as they like. From there on they lean back towards their own place. */ free: 2500, soft: 3500, pull: 1.6,
  /** The two dogfights should last: how often a missile is shaken off there, and how much worse than usual both sides aim. With you there, or in the middle, the pair aims as usual: `eased`. */ even: { shake: 0.97, aim: 8, eased: 1, blur: 1.8 },
  /** Whoever comes this near to a pair in trouble helps it. */ help: 8000,
  /** Seconds after a pair has gone until its fighters turn to the middle, and from how far they then see you. */ loose: 15,
  /** A fighter with a side of its own takes notice of you only this near. */ stray: 9000,
  /** Korp: metres out from the airfield where it guards the coast, and where it helps you. */ coast: 9000, forward: 38000,
  /** From how far Korp fires at a cruise missile and, with you, at a fighter, and how far from its place it goes. */ korp: { missile: 13000, fighter: 18000, leash: 26000, lock: 3, rest: 8 },
  /** A pair whose side is clear comes for fighters this near to you, from this far. */ support: { you: 14000, reach: 34000 },
  /** Seconds after which the fighters beside a wave follow it home. */ follow: 5,
  /** Seconds between two radio calls from the pairs, so that nobody talks over anybody else. */ gap: 4,
};
const K = NORTHWESTER;

/** Fewer jets and bombers, as a campaign may leave them, and pairs that do not come at all. */
export interface Strength extends Pick<Edge, 'bombers' | 'jets'> { without?: ('falk' | 'haukka' | 'korp')[] }

/** On the way home: a place in the formation around you. From far away they fly fast to where you will be, and slow down only beside you. */
const escort = (j: Friend, spot: Vec3, leader: Mover, near: { who: Mover; radius: number }[], dt: number) => {
  j.body = null;
  // Whoever is behind you has to be a good deal faster than you.
  const behind = (spot.x - j.pos.x) * leader.vel.x + (spot.z - j.pos.z) * leader.vel.z > 0, fast = behind ? Math.max(270, Math.min(350, len(leader.vel) + 130)) : 270, ahead = (t: number) => v3(spot.x + leader.vel.x * t, spot.y, spot.z + leader.vel.z * t);
  if (flat(j.pos, spot) < 3500) {
    // Whoever is in front of the place lets you catch up, but does not slow down to a crawl.
    const gap = v3(spot.x - j.pos.x, spot.y - j.pos.y, spot.z - j.pos.z), far = len(gap), k = far > 110 && dot(gap, leader.vel) < 0 ? 110 / far : 1;
    steerFighter(j, v3(j.pos.x + gap.x * k, j.pos.y + gap.y * k, j.pos.z + gap.z * k), leader.vel, near, dt, j.limits); return true;
  }
  let t = 0;
  for (let i = 0; i < 6; i++) t = Math.min(90, flat(j.pos, ahead(t)) / fast);
  const to = ahead(t), x = to.x - j.pos.x, z = to.z - j.pos.z, l = Math.hypot(x, z) || 1, way = norm(v3(x / l, Math.max(-0.25, Math.min(0.3, (to.y - j.pos.y) / 1500)), z / l));
  steerFighter(j, j.pos, v3(way.x * fast, way.y * fast, way.z * fast), near, dt, [...j.limits, undefined, undefined, { now: j.pull, onset: PAIR.firm.onset, release: PAIR.firm.release }]);
  return true;
};

/** Two jets that hold one side. In trouble they ask for help, and they fly home with you at the end. */
export class Holder extends Sweep {
  /** `holding`, asking for help, helped by you, nobody left to fight, or out of it. */ state: 'holding' | 'trouble' | 'helped' | 'clear' | 'gone' = 'holding';
  /** Seconds they can still hold on while they are in trouble. */ left = 0;
  /** They have come to help you in the middle. */ supports = false;
  /** When their fight began, in seconds after the alarm. */ began = Infinity;
  /** Seconds since they left the fight. */ since = 0;
  /** Where they wait with nobody to fight. */ station = v3();
  /** Whom they fly home with. */ leader: Mover | null = null;
  constructor(readonly side: Flank, squad: Squad, meet: Vec3, way: Vec3, due: number, first: number) { super(squad, meet, way, due, first); this.station = { ...meet }; }
  /** Only what changes is worth a call, and it begins with the side. */
  say(text: string, urgent = false) { if (urgent || this.stage === 'wait') super.say(`${this.side === 'left' ? 'Left' : 'Right'}: ${'wt'.includes(text[0].toLowerCase()) || text.startsWith('At') ? text[0].toLowerCase() + text.slice(1) : text}`, urgent); }
  /** Does not wait at its own meeting point once the others have gone. */
  begin(met: boolean) { if (this.stage === 'inbound' || this.stage === 'wait') this.go(met); }
  /** You came when they asked. */ aided = false;
  /** Missiles and rounds are gone. */
  get empty() { return this.able.every(j => !j.weapons && this.minds[j.id].rounds < 15); }
  protected review(o: Chase) {
    // While you help them, those without anything to fire stay as well: whoever chases them does not chase you.
    if (this.state !== 'helped') super.review(o);
  }
  protected attack(j: Friend, o: Chase, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    if (o.foes.length && (j.weapons || this.minds[j.id].rounds >= 15)) super.attack(j, o, to, circle, dt); else { j.lock = 0; circle(this.station, 4000); }
  }
  protected close(j: Friend, o: Chase, near: { who: Mover; radius: number }[], dt: number) {
    if (this.stage !== 'home' || !j.able || !this.leader || j.evading) return super.close(j, o, near, dt);
    const out = this.side === 'left' ? -1 : 1;
    return escort(j, beside(this.leader, -180 - j.id * 120, out * (260 + j.id * 160), 40 + j.id * 20), this.leader, near, dt);
  }
}

/** Two Swedish Gripens with radar missiles. They guard the coast, or come forward to you, and then nobody guards it. */
export class Guard extends Cover {
  forward = false;
  /** Times you called them forward. */ summoned = 0;
  station = v3();
  /** Whom they fly home with. */ leader: Mover | null = null;
  private readonly rest = [0, 0];
  constructor(squad: Squad, meet: Vec3, way: Vec3, due: number, first: number) { super(squad, meet, way, due, first); this.station = { ...meet }; this.stage = 'attack'; }
  /** They are there from the start. */
  prepare() {}
  say(text: string, urgent = false) { if (urgent) super.say(`${this.forward ? 'Middle' : 'Coast'}: ${text}`, true); }
  /** A missile on its way to the coast leaves no time for gentle turns. */
  protected cruising(j: Friend, o: Chase) { return super.cruising(j, o) && !o.foes.some(f => flat(f.pos, this.station) < K.korp.leash); }
  /** The other pairs fly beside you on the way home, these two behind. */
  protected close(j: Friend, _o: Chase, near: { who: Mover; radius: number }[], dt: number) {
    return this.stage === 'home' && j.able && !!this.leader && !j.evading && escort(j, beside(this.leader, -480 - j.id * 60, j.id ? 130 : -130, -50), this.leader, near, dt);
  }
  protected review() { if (!this.weapons && !this.jets.some(j => j.shot)) this.leave('We have no missiles left. We are going home'); }
  protected attack(j: Friend, o: Chase, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    const k = K.korp, taken = this.jets.flatMap(q => q.shot ? [q.shot.at.id] : []), i = j.id, mate = this.jets[1 - i];
    this.rest[i] -= dt;
    // The list begins with what is most urgent. The second one takes the next.
    const open = o.foes.filter(f => !taken.includes(f.id) && flat(f.pos, this.station) < k.leash), t = j.weapons && !j.shot && this.rest[i] <= 0 ? open[i && mate.able && mate.weapons && !mate.shot && open.length > 1 ? 1 : 0] : undefined;
    if (!t) { j.lock = 0; circle(this.station, 3500); return; }
    const d = v3(t.pos.x - j.pos.x, t.pos.y - j.pos.y, t.pos.z - j.pos.z), range = len(d), reach = this.forward ? k.fighter : k.missile;
    to(v3(t.pos.x + t.vel.x * 6, o.site.y + this.squad.height, t.pos.z + t.vel.z * 6), 260);
    j.lock = range < reach && range > 2500 && dot(norm(j.vel), d) / range > 0.7 ? j.lock + dt : 0;
    if (j.lock < k.lock) return;
    j.lock = 0; j.weapons--; this.rest[i] = k.rest;
    j.shot = { missile: o.fire(j, t), at: t };
  }
}
/** On patrol against bombers at 6,500 m they fly as high as the other fighters. */
const COAST: Squad = { ...KORP, load: 3, height: 5200, weigh: (n, fuel) => gripenWith(n, 'rdr', fuel) };

/**
 * Four pairs against two waves of Tu-95s and their fighters. Falk holds the left, Haukka the right, Korp guards the coast, and you take the
 * bombers in the middle. A side that falls sends its fighters to you. The crisis is invented.
 */
export class Northwester extends Melee {
  readonly rules: (typeof NORTHWESTER_LEVELS)[Level];
  readonly falk: Holder;
  readonly haukka: Holder;
  readonly korp: Guard;
  /** Which side each fighter belongs to. Those of the middle stay with the bombers. */
  readonly flank: ('middle' | Flank)[] = [];
  /** Fighters whose side is empty. They look for you. */
  readonly loose = new Set<number>();
  /** Fighters that have turned for home. One that dodges a missile on the way does not come back. */
  private readonly beaten = new Set<number>();
  /** Times a pair has asked for help, and times you came. */
  asked = 0; helped = 0;
  /** The sides that will ask for help, unless they have won by then. */
  private readonly asks: Flank[];
  /** How far out the two dogfights are. */
  private front = K.front.far;
  /** When the last bomber of each wave turned away, in seconds after the alarm. */
  private readonly over: number[] = [];
  private readonly waiting: { from?: Voice; text: string; urgent: boolean }[] = [];
  private nextCall = 0;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Strength = {}) {
    const r = NORTHWESTER_LEVELS[level], waves = Heavies.fewer(r.waves, edge), beside = r.beside.slice(0, waves.length);
    super(seed, load, level, r.ahead + beside.reduce((a, b) => a + b, 0));
    this.rules = { ...r, waves, beside };
    const bearing = (REGIONS.lofoten.visitors!.from + this.roll() * K.spread) * Math.PI / 180;
    // A cadet's friends need help where it can be seen.
    this.asks = level === 'cadet' || this.roll() < 0.5 ? ['left', 'right'] : ['right', 'left'];
    this.lures = r.flares;
    this.places.push({ name: 'airfield', pos: v3(K.goal.x, groundHeight(K.goal.x, K.goal.z), K.goal.z), hits: 0, stands: r.stands, vital: true });
    this.battery = { pos: v3(), left: 0, ready: 0 };
    this.flank = this.fighters.map((_, i) => i >= r.ahead ? 'middle' : i % 2 ? 'right' : 'left');
    this.muster(waves.map((bombers, i) => ({ bombers, time: r.time + i * r.gap })), { bearing, line: K.line, height: K.height, carry: r.carry });
    this.veer(1, K.turn * Math.PI / 180);
    this.fighters.forEach((b, i) => { b.pos = this.slot(i); });
    const jets = (key: string) => ({ jets: edge.without?.includes(key as 'falk') ? 0 : edge.jets }), at = (out: number, aside: number, high: number) => { const p = this.spot(out, aside); return v3(p.x, high, p.z); };
    const holder = (side: Flank) => class extends Holder { constructor(squad: Squad, meet: Vec3, way: Vec3, due: number, first: number) { super(side, squad, meet, way, due, first); } };
    const words = { fuel: 3400, height: K.high, alone: 'We cannot wait any longer. Going in now' };
    this.falk = this.join({ ...FALK, ...words, together: 'We see you. Stay with us on the way out. The left is ours, the bombers are yours' }, at(K.meet, -2500, 5200), v3(-0.55, 0, -0.84), K.due, jets('falk'), holder('left')) as Holder;
    this.haukka = this.join({ ...HAUKKA, ...words, together: 'We are going in with you. The right is ours' }, at(K.meet, 20000, 5200), v3(0.2, 0, -0.98), K.due, jets('haukka'), holder('right')) as Holder;
    this.korp = this.join(COAST, at(K.coast, 0, COAST.height), v3(-0.72, 0, -0.69), 1, jets('korp'), Guard) as Guard;
    for (const g of [this.falk, this.haukka]) if (!g.sent) { g.state = 'gone'; g.since = K.loose; }
    this.number(this.bears.length * r.carry);
    this.farewell = 'that was the last of them. We are joining you for the way home';
  }
  /** The second wave comes from a little further north. */
  private veer(wave: number, angle: number) {
    const s = Math.sin(angle), c = Math.cos(angle), turn = (v: Vec3) => { const { x, z } = v; v.x = x * c - z * s; v.z = x * s + z * c; };
    for (const b of this.bears) if (b.wave === wave) { turn(b.body.pos); b.pos = b.body.pos; b.body.heading += angle; b.body.wantHeading = b.body.heading; turn(b.vel); }
  }
  /** A place this far out towards the enemy, and this far to the right of the middle, seen from home. */
  private spot(out: number, aside: number) { const c = this.course; return v3(-c.x * out + c.z * aside, K.high, -c.z * out - c.x * aside); }
  /** Where the two of one side fight. */
  arena(side: Flank) { return this.spot(this.front, K.aside[side]); }
  get holders() { return [this.falk, this.haukka]; }
  private keeper(side: Flank) { return side === 'left' ? this.falk : this.haukka; }
  /** Those of one side that still fight. */
  foes(side: Flank) { return this.fighters.filter(b => !b.gone && !this.beaten.has(b.id) && this.flank[b.id] === side); }

  // The fighters
  protected ownWave(i: number) { const r = this.rules; if (!r || i < r.ahead) return 0; let n = r.ahead; for (let w = 0; w < r.beside.length; w++) if (i < (n += r.beside[w])) return w; return 0; }
  private get out() { const b = this.coming[0]; return b ? Math.hypot(b.pos.x, b.pos.z) : 0; }
  protected slot(i: number) {
    const side = this.flank?.[i];
    if (!side || side === 'middle') { const w = this.wardOf(i), n = i - (this.rules?.ahead ?? 0); return beside(w, 2500, (n % 2 ? -1 : 1) * (1800 + n * 200), 300); }
    const p = this.spot(Math.max(this.front, this.out - K.lead), K.aside[side]);
    return v3(p.x + i * 250, K.high + i * 100, p.z);
  }
  protected alongside(b: Fighter): Mover | null {
    // Nobody holds these any more: they come looking for you, but not over the airfield.
    if (this.loose.has(b.id) && this.at && flat(this.at.pos, base) > 20000) return { pos: this.at.pos, vel: this.at.vel };
    if (this.flank[b.id] === 'middle') return super.alongside(b);
    return this.out - K.lead > this.front ? { pos: this.slot(b.id), vel: scale(this.course, 200) } : null;
  }
  protected post(b: Fighter) { const f = this.flank[b.id]; return f === 'middle' ? super.post(b) : this.arena(f); }
  protected meets(b: Fighter, g: Cover) { const f = this.flank[b.id]; return f === 'middle' ? g === this.korp ? this.korp.forward : g instanceof Holder && g.state === 'clear' : g === this.keeper(f); }
  protected aware(b: Fighter, s: Flight, d: number) {
    if (this.guest(s)) return d < DUEL.notice;
    return this.loose.has(b.id) ? d < DUEL.notice : this.flank[b.id] === 'middle' ? super.aware(b, s, d) : d < K.stray;
  }
  /** One attacks you at a time, and more only once a side is open. The others wait for their turn. */
  protected presses(b: Fighter, s: Flight) {
    if (this.wingOf(s)) return super.presses(b, s);
    const you = this.at ?? s, mine = this.fighters.filter(o => !o.gone && o.plan !== 'leave' && this.prey(o, you) === s).sort((p, q) => far(p.pos, s.pos) - far(q.pos, s.pos));
    return mine.slice(0, !this.guest(s) && mine.some(o => this.loose.has(o.id)) ? this.rules.after : 1).includes(b);
  }
  // Two evenly matched pairs that both defend themselves well: such a fight lasts for minutes
  protected wild(g: Cover) { return g instanceof Holder && (g.state === 'helped' || g.state === 'clear') ? K.even.eased : K.even.aim; }
  protected fools(m: Missile, usual: number) { const f = this.flank[m.target]; return m.pair && !(f && f !== 'middle' && this.keeper(f).state === 'helped') ? Math.max(K.even.shake, usual) : super.fools(m, usual); }
  protected shaken(m: Missile) { return this.swede(m.target) ? super.shaken(m) : Math.max(K.even.shake, super.shaken(m)); }
  private swede(mark: number) { return this.korp?.jets.some(j => j.mark === mark) ?? false; }
  // Korp flies Gripens, which every radar sees as well as yours
  protected blur(s: Flight) { return this.guest(s) && this.swede(this.markOf(s)) ? 1.5 : super.blur(s) * (this.guest(s) ? K.even.blur : 1); }
  protected faintness(mark: number) { return this.swede(mark) ? 1 : super.faintness(mark); }
  /** Each dogfight stays on its own side. */
  protected herd(pos: Vec3, want: Vec3, s?: Flight, g?: object): Vec3 {
    const side = this.holders.find(h => h === g || !!s && this.guest(s) && h.jets.some(j => j.mark === this.markOf(s)))?.side;
    if (!side || this.keeper(side).state === 'clear') return want;
    const c = this.arena(side), x = c.x - pos.x, y = c.y - pos.y, z = c.z - pos.z, out = Math.hypot(x, z) || 1, k = K.pull * clamp((out - K.free) / K.soft, 0, 1), up = 0.6 * Math.sign(y) * clamp((Math.abs(y) - 900) / 1500, 0, 1);
    return norm(v3(want.x + x / out * k, want.y + up, want.z + z / out * k));
  }

  /** Those beside a wave go home with it, once none of its bombers comes on any more. */
  protected spent(b: Fighter) { return this.flank[b.id] === 'middle' && !this.loose.has(b.id) && this.clock > (this.over[this.ownWave(b.id)] ?? Infinity) + K.follow; }

  // The pairs
  /** Can Korp take an order now? */
  get onCall() { return this.phase === 'defend' && this.korp.stage !== 'home' && this.korp.able.length > 0; }
  /** Call Korp forward to you, or send it back to the coast. Says why not, if it cannot. */
  summon() {
    const g = this.korp;
    if (!this.onCall) return this.phase === 'defend' ? 'Korp is out of the fight' : 'No orders for Korp now';
    g.forward = !g.forward;
    if (g.forward) g.summoned++;
    this.log.push(g.forward ? 'You called Korp forward' : 'You sent Korp back to the coast');
    g.calls.push({ text: g.forward ? 'Coast: coming forward to you. Nobody guards the coast now' : 'Coast: going back to guard it', urgent: true });
    return '';
  }
  protected accompany(s: Flight, site: Vec3, foes: Fighter[], dt: number, g: Cover = this.cover) {
    const near = (b: Fighter) => g.able.some(j => far(j.pos, b.pos) < SWEEP.near);
    let list: Chase['foes'] = [];
    if (g instanceof Holder || g instanceof Guard) g.leader = this.phase === 'home' && !s.onGround && flat(s.pos, base) > 8000 ? s : null;
    if (g instanceof Holder) {
      g.station = this.spot(this.front - 7000, K.aside[g.side]);
      // With their own side clear they take on whoever is after you, if that is not too far away.
      const free = g.state === 'clear' && this.phase === 'defend' && !s.onGround;
      list = foes.filter(b => this.flank[b.id] === g.side || this.loose.has(b.id) && near(b) || free && this.flank[b.id] === 'middle' && far(b.pos, s.pos) < K.support.you && g.able.some(j => far(j.pos, b.pos) < K.support.reach));
      if (free && list.length && !g.supports && g.able.length) { g.supports = true; g.say('we are coming to help you', true); }
    } else if (g instanceof Guard) {
      g.station = g.forward ? this.spot(Math.min(K.forward, Math.max(25000, this.out - 25000)), 3000) : this.spot(K.coast, 0);
      const followed = new Set(this.weapons.flying.filter(m => !m.spent && !m.pair).map(m => m.target));
      // With you it takes on the fighters in the middle. The bombers stay your task.
      const all: Chase['foes'] = g.forward ? foes.filter(b => this.flank[b.id] === 'middle').sort((a, b) => far(a.pos, s.pos) - far(b.pos, s.pos))
        : this.danger.sort((a, b) => this.arrives(a) - this.arrives(b)).map(f => ({ id: this.first + f.id, pos: f.pos, vel: f.vel, get gone() { return f.gone; } }));
      list = all.filter(t => !followed.has(t.id));
    }
    super.accompany(s, site, list as Fighter[], dt, g);
  }
  /** Who holds, who needs help, and who is out of it. */
  private review(s: Flight, dt: number) {
    for (const g of this.holders) {
      if (g.state === 'gone') {
        g.since += dt;
        if (g.since >= K.loose) for (const b of this.foes(g.side)) {
          this.flank[b.id] = 'middle'; this.loose.add(b.id);
          this.waiting.push({ text: `${g.side === 'left' ? 'Left' : 'Right'}: a fighter is turning towards the middle`, urgent: true });
        }
        continue;
      }
      if (g.stage !== 'attack') continue;
      const foes = this.foes(g.side).length, able = g.able.length;
      if (!foes) { if (g.state !== 'clear') { this.log.push(`The ${g.side} is clear`); if (able) g.say(g.state === 'helped' ? 'clear. Thank you. We stay here' : 'clear. We stay here', true); g.state = 'clear'; } continue; }
      if (g.state === 'clear') g.state = 'holding';
      if (!able) { this.quit(g); continue; }
      if (g.merged && g.began === Infinity) g.began = this.clock;
      const lost = able < g.sent, due = this.clock > g.began + (this.rules.calls[this.asks.indexOf(g.side)] ?? Infinity);
      if (g.state === 'holding' && (lost || due)) {
        g.state = 'trouble'; g.left = this.rules.holds; this.asked++;
        this.log.push(`${g.squad.name} asked for help on the ${g.side}`);
        g.say(`${foes === 1 ? 'one is' : `${count(foes)} are`} on us, and we ${able === 1 ? 'are alone' : g.weapons ? 'cannot shake them off' : 'have no missiles left'}. We can hold for ${this.rules.holds} seconds. Can you help`, true);
      }
      if (g.state !== 'trouble') continue;
      if (!s.onGround && g.able.some(j => far(j.pos, s.pos) < K.help)) { g.state = 'helped'; g.aided = true; this.helped++; this.log.push(`You came to help ${g.squad.name}`); g.say('good to see you. We stay in the fight', true); continue; }
      if ((g.left -= dt) <= 0) { g.leave('we cannot hold them any longer. We are going home'); this.quit(g); }
    }
  }
  private quit(g: Holder) {
    g.state = 'gone'; g.since = 0;
    this.log.push(`${g.squad.name} left the fight on the ${g.side}`);
    const n = this.foes(g.side).length;
    if (n) this.waiting.push({ text: `${g.side === 'left' ? 'Left' : 'Right'}: ${g.squad.name} is out of the fight. ${n === 1 ? 'Its fighter comes' : 'Its fighters come'} for you now`, urgent: true });
  }
  step(s: Flight, dt: number) {
    const f = K.front, want = this.coming.length ? clamp(this.out - f.ahead, f.near, f.far) : this.front;
    this.front += clamp(want - this.front, -f.speed * dt, f.speed * dt);
    const had = this.calls.length;
    super.step(s, dt);
    this.rules.waves.forEach((_, w) => { if (this.over[w] === undefined && !this.coming.some(b => b.wave === w)) this.over[w] = this.clock; });
    for (const b of this.fighters) if (b.plan === 'leave') this.beaten.add(b.id);
    if (this.phase === 'defend') {
      if (this.falk.stage === 'attack' || this.falk.stage === 'home') this.haukka.begin(this.falk.met);
      this.review(s, dt);
    }
    // The pairs speak one after the other. What the ground says about bombers and missiles comes at once.
    for (let i = this.calls.length - 1; i >= 0; i--) if (this.calls[i].from) this.waiting.unshift(...this.calls.splice(i, 1));
    if (this.waiting.length && this.clock >= this.nextCall && this.calls.length <= had) { this.nextCall = this.clock + K.gap; this.calls.push(this.waiting.shift()!); }
  }

  /** One short state for each pair, for the displays. `trouble`: it needs you now. */
  get states(): { group: Holder | Guard; side: string; text: string; amber: boolean; trouble: boolean }[] {
    const home = this.phase === 'home', gone = (g: Cover) => !g.sent ? 'open' : !g.able.length ? g.jets.every(j => j.lost || j.id >= g.sent) ? 'open, shot down' : 'open, going home' : '', back = (g: Holder | Guard) => g.leader ? 'home with you' : 'going home';
    const of = (g: Holder) => gone(g) || (home ? back(g) : g.stage === 'inbound' ? `there in ${clock(g.due)}` : g.stage === 'wait' ? 'waiting for you' : g.state === 'trouble' ? `needs help, ${clock(Math.max(0, g.left))}` : { holding: 'holding', helped: 'holding with you', clear: g.supports ? 'clear, helping you' : 'clear', gone: 'open, going home' }[g.state]), k = this.korp;
    return [...this.holders.map(g => ({ group: g, side: g.side === 'left' ? 'Left' : 'Right', text: of(g), amber: !home && (g.state === 'trouble' || g.state === 'gone') || !g.able.length, trouble: !home && g.state === 'trouble' })),
      { group: k, side: 'Coast', text: gone(k) || (home ? back(k) : k.stage === 'home' ? 'open, going home' : k.forward ? 'open, with you' : 'ready'), amber: !k.able.length || !home && (k.stage === 'home' || k.forward), trouble: false }];
  }
  /** On the displays a pair is one symbol until it is near, and amber while it needs help. */
  protected symbols(g: Cover, s: Flight) { return shown(g.jets, s, 10000, g instanceof Holder && g.state === 'trouble' && this.phase === 'defend'); }
  /** The plan for the briefing map: where you meet, the three ways out, the line at the coast, and where each wave comes from. */
  get sketch() {
    const at = (out: number, aside: number) => { const { x, z } = this.spot(out, aside); return { x, z }; }, first = (w: number) => { const { x, z } = this.bears.find(b => b.wave === w)!.pos, d = Math.hypot(x, z); return { x: x / d, z: z / d }; };
    return { line: K.line, meet: { x: this.falk.meet.x, z: this.falk.meet.z }, left: at(37000, K.aside.left), middle: at(37000, 0), right: at(37000, K.aside.right), coast: [at(K.coast, -9000), at(K.coast, 9000)] as const, waves: this.rules.waves.map((_, w) => first(w)) };
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `No more bombers are coming. Return home and land${this.holders.some(g => g.able.length) ? '. The others are joining you' : ''}`;
    if (this.phase !== 'defend') return '';
    const n = this.coming.length, time = Number.isFinite(this.toLine) ? `The first launches in ${clock(this.toLine)}` : '', open = this.holders.find(g => g.state === 'trouble');
    if (s.onGround && !s.flown) return `${big(count(n))} Tu-95${n === 1 ? ' is' : 's are'} coming in ${this.rules.waves.length > 1 ? 'two waves' : 'one wave'}. ${time}. Take off and follow STEER${this.cover.sent ? ` to ${this.cover.called}` : ''}`;
    const lead = this.flight || `Bombers still coming: ${n}. ${time}`;
    const bare = this.korp.forward && this.danger.length > 0 && this.onCall;
    return `${lead}\n${this.awaited ? this.joining : open ? `${open.squad.name} on the ${open.side} needs help within ${clock(Math.max(0, open.left))}. Shift+Q finds ${open.squad.name}` : bare ? 'Nobody guards the coast. Hold J to send Korp back' : this.standing}`;
  }
}
