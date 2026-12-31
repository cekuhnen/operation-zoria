import { Airframe, HELO, type Part } from './airframe';
import { type Edge, type Mark, PARTS, type Spot, big, clock, count, radarsLeft, sub } from './border';
import type { Flight } from './flight';
import { Flown, type Flyer, HUNTER } from './flyers';
import { fighterAttitude } from './fighter';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, len, scale, v3 } from './math';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import type { Hunt } from './wingman';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Real open fields in Ukraine, 2.7 km or more from the nearest mapped house. That anybody came down there, and who holds the land, is invented. `ways`: how the
 * search parties come, over fields and tracks; `radars`: high ground beyond.
 */
export const FIELDS: { at: Spot; ways: Spot[][]; radars: Spot[] }[] = [
  { at: [43750, -21250], ways: [[[48075, -21325], [46775, -21325], [46725, -21275], [45525, -21275], [45475, -21225], [43750, -21250]], [[46775, -18175], [43750, -21250]]], radars: [[49167, -20296], [46500, -26013]] },
  { at: [40250, -30000], ways: [[[43525, -32825], [42125, -31425], [42025, -31425], [40525, -29975], [40250, -30000]], [[37125, -32975], [39575, -30525], [40175, -29975], [40250, -30000]]], radars: [[44464, -26465], [43698, -27108]] },
  { at: [47250, -21250], ways: [[[51575, -21225], [47250, -21250]], [[50475, -24125], [49375, -23025], [47250, -21250]]], radars: [[52750, -21251], [50539, -20053]] },
];
export const RESCUE = {
  /** The rescue helicopter: metres a second, metres above the ground, how far from the pilot it waits, how far back it has to get, and seconds on the ground. */
  speed: 64, height: 35, wait: 9000, safe: 9500, load: 35,
  /** How near you have to be before it goes in, and how far it stays from guns it knows of, and from the pilot while searchers are this close to them. */
  near: 12000, clear: 2300, close: 1300,
  /** It goes in with guns in the way once the searchers are this many seconds away. */
  dare: 175,
  /** A gun reaches it from this far, tries again after so many seconds, and hits with this chance; searchers shoot from nearer. */
  gun: { range: 1500, rest: 4.5, hit: 0.5, harm: 0.5 }, party: { range: 700, rest: 5, hit: 0.35, harm: 0.4 },
  /** Metres a second of the search parties, and seconds until others come once these are gone. */
  search: 6, others: 300,
  /** Share of the usual air defence missiles. You stay over the field for minutes, not for one pass. */
  stock: 0.5,
  /** Attack helicopters: from how far they shoot at it, seconds between two missiles, how many they have, and chance and harm of a hit. */
  hunter: { stand: 2400, rest: 14, load: 5, hit: 0.6, harm: 0.7, from: 12000 },
};
/** `parties`: vehicles on each of the two ways. `seen`, `hidden`: guns near the helicopter's way that are known, and that are not. `time`: seconds until the first searchers arrive. */
export const RESCUE_LEVELS: Record<Level, { parties: number[]; seen: number; hidden: number; radars: number; hunters: number; time: number; flares: number }> = {
  cadet: { parties: [2, 1], seen: 1, hidden: 0, radars: 1, hunters: 1, time: 960, flares: 0.1 },
  pilot: { parties: [2, 2], seen: 1, hidden: 1, radars: 1, hunters: 2, time: 840, flares: 0.2 },
  veteran: { parties: [3, 2], seen: 2, hidden: 1, radars: 1, hunters: 2, time: 750, flares: 0.25 },
};
/** The same as earlier days of a campaign have changed it. */
export const rescueRules = (level: Level, edge?: Edge) => ({ ...RESCUE_LEVELS[level], radars: radarsLeft(RESCUE_LEVELS[level].radars, edge), hunters: edge?.calm ? 0 : RESCUE_LEVELS[level].hunters });
/** Metres from the pilot along the helicopter's way, and to its side, where guns stand. */
const NESTS: [number, number][] = [[3300, 620], [5300, -560], [2000, -700], [4300, 700]];

/** A missile from an attack helicopter. It needs its helicopter all the way. */
export interface Bolt { id: number; by: Flyer; pos: Vec3; vel: Vec3; good: boolean }

/**
 * A pilot has come down behind the line. A rescue helicopter waits out of reach until you are there and the guns that it knows of are silent. Then it flies in,
 * lands, and brings them back. Searchers drive towards the pilot meanwhile, and attack helicopters come for the rescuers. Everything here is invented.
 */
export class Rescue extends Flown {
  readonly rules: (typeof RESCUE_LEVELS)[Level];
  /** Where the pilot is. */ readonly pilot: Vec3;
  readonly bolts: Bolt[] = [];
  /** Radians clockwise from north, the way in. */ readonly lie: number;
  /** The rescue helicopter. `out`: metres from the pilot. */
  readonly helo = { pos: v3(), vel: v3(), heading: 0, bank: 0, out: RESCUE.wait + 400, frame: new Airframe(HELO), lost: false };
  state: 'wait' | 'in' | 'ground' | 'back' | 'safe' = 'wait';
  /** Where no tree stands: around the pilot, and along the ways of the searchers near them. */
  readonly open: { x: number; z: number; r: number }[] = [];
  /** You have been there. */ met = false;
  /** Seconds it has stood beside the pilot. */ stood = 0;
  /** Hits on it, and guns nobody had known of that you found first. */ hits = 0;
  found = 0;
  /** Seconds until it came down, or was back. */ backAt: number | null = null;
  private readonly ways: { road: number; way: Spot[]; long: number }[] = [];
  private readonly party = new Map<number, { way: number; behind: number }>();
  private readonly reloads = new Map<number, number>();
  private readonly secret = new Set<number>();
  private others_ = Infinity;
  private bolted = 0;
  private dares = false;
  /** Why it is not going in: a gun, or searchers near the pilot. */ stops = '';
  private warned = false;

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot', edge: Edge = {}) {
    // The radar has moved forward in a hurry and has brought few missiles.
    super(seed, load, level, 'ag', { ...edge, stock: RESCUE.stock * (edge.stock ?? 1) });
    const r = this.rules = rescueRules(level, edge), place = FIELDS[edge.site ?? Math.floor(this.roll() * FIELDS.length)], [x, z] = place.at;
    this.pilot = v3(x, groundHeight(x, z), z);
    this.lie = Math.atan2(x, -z);
    this.left = r.time;
    this.shuffled([0, 1]).forEach((way, k) => {
      const line = place.ways[way], long = line.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - line[i][0], p[1] - line[i][1]), 0);
      // The second party is a little later.
      this.ways.push({ way: line, long, road: long - (r.time + k * 70) * RESCUE.search });
      for (let i = 0; i < r.parties[k]; i++) this.party.set(this.put(i % 2 ? 'pickup' : 'apc', line[0], 0).id, { way: k, behind: i * 45 });
    });
    this.open.push({ x, z, r: 70 });
    for (const line of place.ways) for (let i = 1; i < line.length; i++) {
      const [ax, az] = line[i - 1], [bx, bz] = line[i], l = Math.hypot(bx - ax, bz - az);
      for (let m = 0; m < l; m += 24) { const p = { x: ax + (bx - ax) * m / l, z: az + (bz - az) * m / l }; if (flat(p, this.pilot) < 2500) this.open.push({ ...p, r: 14 }); }
    }
    const side = this.roll() < 0.5 ? 1 : -1, nests = NESTS.slice(0, r.seen + r.hidden), order = this.shuffled(nests);
    order.forEach(([a, b], i) => { const t = this.put('gun', this.on(a, b * side), undefined, i >= r.hidden); if (i < r.hidden) this.secret.add(t.id); });
    for (const p of place.radars.slice(0, r.radars)) this.put('radar', p);
    for (let i = 0; i < r.hunters; i++) this.flyers.push(this.flyer('helo', 0, i, RESCUE.hunter.load));
    this.search(0);
    this.helo.heading = this.lie;
    this.place(0);
  }
  protected get luck() { return this.rules.flares; }
  protected get centre() { return this.pilot; }
  /** A place on the way in: metres from the pilot, and to its side. */
  on(out: number, side: number): Spot { const s = Math.sin(this.lie), c = Math.cos(this.lie); return [this.pilot.x - s * out + c * side, this.pilot.z + c * out + s * side]; }
  prepare(seconds: number) { super.prepare(seconds); this.search(seconds); }

  // ---- The search parties ----
  /** Vehicles that still look for the pilot. */
  get searchers() { return this.targets.filter(t => this.party.has(t.id) && !t.gone); }
  get aboard() { return this.state === 'back' || this.state === 'safe'; }
  private search(dt: number) {
    for (const w of this.ways) w.road += RESCUE.search * dt;
    for (const [id, p] of this.party) {
      const t = this.targets[id];
      if (t.gone) continue;
      const w = this.ways[p.way], road = clamp(w.road - p.behind, 0, w.long - 8);
      let m = road, i = 1;
      for (; i < w.way.length - 1; i++) { const l = Math.hypot(w.way[i][0] - w.way[i - 1][0], w.way[i][1] - w.way[i - 1][1]); if (m <= l) break; m -= l; }
      const [ax, az] = w.way[i - 1], [bx, bz] = w.way[i], l = Math.hypot(bx - ax, bz - az), h = Math.atan2(bx - ax, az - bz), px = ax + (bx - ax) * m / l, pz = az + (bz - az) * m / l, v = road > 0 && road < w.long - 8 ? RESCUE.search : 0;
      t.pos = v3(px, groundHeight(px, pz) + PARTS[t.what].tall, pz);
      const turn = Math.atan2(Math.sin(h - t.heading), Math.cos(h - t.heading));
      t.heading += dt && dt < 1 ? clamp(turn, -dt, dt) : turn;
      t.vel = v3(Math.sin(h) * v, 0, -Math.cos(h) * v);
    }
  }
  /** Seconds until the first of them is there. */
  private get due() { return Math.min(Infinity, ...this.searchers.map(t => { const p = this.party.get(t.id)!, w = this.ways[p.way]; return (w.long - 8 - w.road + p.behind) / RESCUE.search; })); }

  // ---- The rescue helicopter ----
  /** How far a gun stands along the way in. */
  private outOf(t: Mark) { return -((t.pos.x - this.pilot.x) * Math.sin(this.lie) - (t.pos.z - this.pilot.z) * Math.cos(this.lie)); }
  /** Guns near its way that still fire and that somebody has seen. */
  get nests() { return this.targets.filter(t => t.what === 'gun' && !t.gone && t.known); }
  private place(dt: number) {
    const h = this.helo, [x, z] = this.on(h.out, 0), low = this.state === 'ground' ? 0 : clamp(h.out / 500, this.state === 'back' ? 0.4 : 0, 1), goal = Math.max(groundHeight(x, z), low > 0.9 ? groundHeight(...this.on(Math.max(0, h.out - 200), 0)) : -Infinity) + 1.95 + (RESCUE.height - 1.95) * low, y = dt ? h.pos.y + clamp(goal - h.pos.y, -7 * dt, 9 * dt) : goal;
    if (dt) h.vel = scale(sub(v3(x, y, z), h.pos), 1 / dt);
    h.pos = v3(x, y, z);
  }
  private fly(s: Flight, dt: number) {
    const h = this.helo, k = RESCUE;
    if (h.lost) return;
    if (!this.met && !s.onGround && flat(s.pos, this.pilot) < k.near + 4000 && flat(s.pos, h.pos) < k.near) { this.met = true; this.calls.push({ from: 'LELEKA', text: this.nests.length ? `We see you. Silence the gun${this.nests.length > 1 ? 's' : ''} on our way, then we go in` : 'We see you. We are going in', urgent: true }); this.log.push('You met the rescue helicopter'); }
    const weak = h.frame.state('engine') || h.frame.crippled ? 0.65 : 1, now = Math.hypot(h.vel.x, h.vel.z);
    let speed = 0, face = this.lie;
    if (this.state === 'wait' || this.state === 'in') {
      if (this.met && !this.dares && this.due < k.dare + h.out / k.speed && this.nests.length) { this.dares = true; this.calls.push({ from: 'LELEKA', text: 'We cannot wait any longer. We are going in now', urgent: true }); this.log.push('The helicopter went in past guns that still fired'); }
      const guns = this.dares ? [] : this.nests.map(t => this.outOf(t)).filter(m => m < h.out + 500), close = this.searchers.some(t => flat(t.pos, this.pilot) < k.close);
      const stop = !this.met ? k.wait : Math.max(0, ...guns.map(m => m + k.clear), close && !this.dares ? 2600 : 0), gap = h.out - stop, why = !this.met || gap > 60 ? '' : guns.length ? 'gun' : close ? 'close' : '';
      if (why && why !== this.stops) this.calls.push({ from: 'LELEKA', text: why === 'gun' ? 'There is a gun on our way. We hold here until it is silent' : 'They are too close to the pilot. We cannot land', urgent: true });
      if (this.stops && !why && this.met && h.out > 200) this.calls.push({ from: 'LELEKA', text: 'The way is clear. We are going in', urgent: true });
      this.stops = why;
      if (this.met) this.state = 'in';
      // It slows down in time for the place where it stops, and backs away from a gun it has just heard of.
      speed = clamp(gap * 0.12, -k.speed * 0.5, k.speed * weak);
      if (this.state === 'in' && stop === 0 && h.out < 6) { this.state = 'ground'; h.out = 0; speed = 0; this.calls.push({ from: 'LELEKA', text: 'We are down. Keep them away from us', urgent: true }); this.log.push('The helicopter landed beside the pilot'); }
    } else if (this.state === 'ground') {
      if (h.pos.y - this.pilot.y < 2.5) this.stood += dt;
      if (this.stood > k.load) { this.state = 'back'; this.calls.push({ from: 'LELEKA', text: 'We have your pilot. We are coming out', urgent: true }); this.log.push('The pilot is on board'); }
    } else if (this.state === 'back') {
      face += Math.PI;
      speed = -Math.min(k.speed * weak, 6 + h.out * 0.12);
      if (h.out >= k.safe) { this.state = 'safe'; this.backAt = this.time; }
    }
    if (this.state === 'safe') return;
    const v = clamp(speed, -now - 7 * dt, now + 7 * dt), turn = Math.atan2(Math.sin(face - h.heading), Math.cos(face - h.heading));
    // On the way out it turns round first, standing still.
    h.out += (this.state === 'back' && Math.abs(turn) > 1.2 ? 0 : -v) * dt;
    if (this.state !== 'ground' && h.pos.y - this.pilot.y > 4) h.heading += clamp(turn, -0.9 * dt, 0.9 * dt);
    this.place(dt);
    // Whoever is near enough shoots at it.
    for (const t of this.targets) {
      const g = t.what === 'gun' ? k.gun : this.party.has(t.id) ? k.party : null;
      if (!g || t.gone || flat(t.pos, h.pos) > g.range || this.state === 'wait') continue;
      const wait = (this.reloads.get(t.id) ?? g.rest * 0.6) - dt;
      this.reloads.set(t.id, wait > 0 ? wait : g.rest);
      if (wait > 0) continue;
      if (!t.known) { this.reveal(t); this.calls.push({ from: 'LELEKA', text: 'A gun is firing at us that nobody saw. It is on your displays now', urgent: true }); }
      this.hurt(this.roll() < g.hit * (t.frame.faults.length ? 0.6 : 1), g.harm, t.what === 'gun' ? 'an anti-aircraft gun' : 'the searchers');
    }
  }
  /** Somebody shot at the rescue helicopter. It breaks part by part, like every other aircraft. */
  private hurt(hit: boolean, power: number, who: string) {
    const h = this.helo, p = h.pos;
    if (!hit) { this.blast(add(p, v3((this.roll() - 0.5) * 60, 8 + this.roll() * 20, (this.roll() - 0.5) * 60)), 5); return; }
    this.hits++;
    this.blast(p, 6);
    const parts = h.frame.plan.map(q => q.part), at: Part = parts[Math.floor(this.roll() * parts.length)];
    h.frame.harm(at, power);
    if (at !== 'fuselage') h.frame.harm('fuselage', power * 0.35);
    if (h.frame.lost || h.frame.state('tail') === 2 || h.frame.state('engine') === 2) {
      h.lost = true;
      this.wreck('leleka', 'helo', h.frame, { pos: h.pos, vel: h.vel, bank: h.bank, att: this.stance }, 'break', 16);
      this.failure = `The rescue helicopter was shot down by ${who}`;
      this.log.push('The rescue helicopter was shot down');
      return;
    }
    this.calls.push({ from: 'LELEKA', text: h.frame.crippled ? 'We are badly hit. We cannot take any more' : 'We are hit, but still flying', urgent: true });
  }
  get stance() { const h = this.helo, v = Math.hypot(h.vel.x, h.vel.z); return fighterAttitude({ pos: h.pos, bank: h.bank, vel: v3(Math.sin(h.heading), -v / 700, -Math.cos(h.heading)) }); }

  // ---- Attack helicopters ----
  private air(s: Flight, dt: number) {
    const k = RESCUE.hunter, h = this.helo, sin = Math.sin(this.lie), cos = Math.cos(this.lie);
    if (this.phase === 'strike' && this.state === 'in' && h.out < 6500) for (const f of this.flyers) {
      if (f.gone !== 'later') continue;
      const side = (f.spot.x ? 1 : -1) * 1500, x = this.pilot.x + sin * k.from + cos * side, z = this.pilot.z - cos * k.from + sin * side;
      f.pos = v3(x, groundHeight(x, z) + HUNTER.height, z);
      f.gone = '';
      f.heading = this.lie + Math.PI;
      f.vel = scale(v3(-sin, 0, cos), HUNTER.speed);
      if (!this.warned) { this.warned = true; const n = this.flyers.length; this.calls.push({ text: `${big(count(n))} attack helicopter${n > 1 ? 's' : ''} coming from the far side, very low. ${n > 1 ? 'They want' : 'It wants'} the rescue helicopter`, urgent: true }); this.log.push('Attack helicopters came in'); }
    }
    for (const f of this.flyers) {
      if (f.gone) continue;
      if (f.frame.fire !== null && (f.frame.fire += dt) > f.doom) { this.crash(f, 'break'); continue; }
      if ((this.phase !== 'strike' || f.frame.crippled || !f.load) && f.state !== 'home') f.state = 'home';
      // They do not follow it over the line.
      if (this.state === 'back' && h.out > 8200) f.state = 'home';
      const side = (f.spot.x ? 1 : -1) * 700, runs = this.chased(f, 4500), goal = f.state === 'home' ? v3(this.pilot.x + sin * 40000, 0, this.pilot.z - cos * 40000) : v3(h.pos.x + sin * k.stand + cos * side, 0, h.pos.z - cos * k.stand + sin * side);
      this.drift(f, goal, runs ? v3(cos * (f.id % 2 ? 1 : -1), 0, sin * (f.id % 2 ? 1 : -1)) : null, h.pos, dt);
      this.stream(`helo${f.id}`, f.frame, f.pos, this.attitude(f), dt);
      if (f.state === 'home') { if (flat(f.pos, this.pilot) > 24000) f.gone = 'left'; continue; }
      const range = flat(f.pos, h.pos);
      if (range < 3300) f.state = 'work';
      this.sting(f, s, dt);
      if (range > 3300 || runs || (f.ready -= dt) > 0) continue;
      f.ready = k.rest;
      f.load--;
      this.bolts.push({ id: this.bolted++, by: f, pos: add(f.pos, v3(0, -1.5, 0)), vel: v3(0, 0, -1), good: this.roll() < k.hit });
      if (this.bolted === 1) this.calls.push({ from: 'LELEKA', text: 'They are firing at us. Get them off', urgent: true });
    }
    for (const b of this.bolts.splice(0)) {
      const to = sub(h.pos, b.pos), l = len(to), v = 330;
      b.vel = scale(to, v / (l || 1));
      if (l > v * dt) { b.pos = add(b.pos, scale(b.vel, dt)); this.bolts.push(b); continue; }
      if (!h.lost && this.phase === 'strike') this.hurt(b.good && !b.by.gone && b.by.state === 'work' && !this.chased(b.by, 4500), k.harm, 'an attack helicopter');
    }
  }

  // ---- What is known ----
  private reveal(t: Mark) { t.known = true; }
  protected wanted(t: Mark) { return !t.gone && t.known && (this.party.has(t.id) ? !this.aboard : t.what === 'gun' && this.state !== 'safe'); }
  protected maybe(t: Mark) { return this.secret.has(t.id) && !t.gone && !t.known; }
  /** Leleka knows of these guns and has told you. */
  protected mapped(t: Mark) { return t.what === 'gun' && t.known; }
  protected covert(t: Mark) { return this.maybe(t); }
  protected get destination(): Fix | null { return this.aboard ? null : { source: 'FLY TO', name: 'PILOT', pos: { ...this.pilot }, vel: v3() }; }
  protected recognise(t: Mark) { this.reveal(t); this.found++; this.news = 'A gun under a net, close to the helicopter\'s way. It is on your displays now'; this.log.push('You found a hidden gun'); if (this.state !== 'wait') this.calls.push({ from: 'LELEKA', text: 'Thank you. We had not seen that gun', urgent: false }); }
  protected get idle() { return 'Nothing to attack here. Staying with you'; }
  /** Nobody can choose what nobody has found. */
  protected flying() { return [...super.flying().slice(0, this.targets.length), ...this.flyers.map(f => !f.gone)]; }
  /** The helicopters are yours. Two goes for one only if you say so, or if it attacks you. */
  get hunt(): Hunt { const h = super.hunt; return { ...h, targets: h.targets.map((t, i) => !this.targets[i] || this.maybe(this.targets[i]) ? null : t) }; }
  protected worth(i: number) { const t = this.targets[i]; return !t ? 9 : t.what === 'gun' ? 0.15 : this.party.has(t.id) ? 0.3 : 1; }
  protected best(s: Flight) {
    const n = this.targets.length, busy = (i: number) => this.weapons.flying.some(m => !m.spent && m.target === i);
    const foe = this.flown.filter(f => f.state !== 'home' && !busy(n + f.id)).sort((a, b) => this.effort(s, a.pos, n + a.id) - this.effort(s, b.pos, n + b.id))[0];
    if (foe && this.airArms) return n + foe.id;
    const cost = (t: Mark) => (this.wanted(t) ? t.what === 'gun' ? 0 : 100 + this.targets.indexOf(t) : t.radar ? 1000 : 2000) + (this.enough(t) ? 5000 : 0) + this.effort(s, t.pos, t.id) / 1e3;
    return this.targets.filter(t => this.eligible(t) && !this.maybe(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  fix(s: Flight): Fix | null {
    // Until you have met, STEER leads to the rescue helicopter.
    if (!this.picked && this.phase === 'strike' && !this.met && !this.helo.lost) return { source: 'FLY TO', name: 'LELEKA', pos: { ...this.helo.pos }, vel: { ...this.helo.vel } };
    return super.fix(s);
  }
  others(s: Flight): Other[] {
    const h = this.helo;
    return [...this.targets.filter(t => this.there(t) && this.located(t) && t.id !== this.selected).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel })), ...this.friends(s),
      ...this.sighted(s),
      ...(h.lost ? [] : [{ name: 'LELEKA', side: 'friend' as const, pos: h.pos, vel: h.vel }]), ...(this.aboard ? [] : [{ name: 'PILOT', side: 'friend' as const, pos: this.pilot, vel: v3() }])];
  }

  // ---- What happens ----
  protected events(s: Flight, dt: number) {
    if (this.phase === 'strike' && !this.aboard) this.search(dt);
    if (this.phase === 'strike') this.fly(s, dt);
    this.air(s, dt);
    this.lure();
    // A gun that fires gives itself away.
    for (const t of this.targets) if (this.maybe(t) && t.burst > 0) this.recognise(t);
    if (this.phase === 'strike') {
      if (this.aboard) this.left = Infinity;
      else if (this.searchers.length) this.left = this.due;
      else {
        if (this.others_ === Infinity) { this.others_ = this.time + RESCUE.others; this.calls.push({ from: 'PILOT', text: 'I cannot hear them any more. Thank you', urgent: false }); this.calls.push({ text: `Other searchers have set out. They need ${clock(RESCUE.others)}`, urgent: false }); }
        this.left = this.others_ - this.time;
      }
    }
    const now = this.flyers[this.selected - this.targets.length];
    // Something new in the air comes first, unless you chose your target yourself.
    if (!this.picked && !now && this.airArms && this.flown.some(f => f.state !== 'home')) this.select(this.best(s));
    if (!this.picked && now?.state === 'home') this.select(this.best(s));
  }
  protected after(t: Mark, name: string) {
    if (t.what === 'gun') return `${name} destroyed. ${this.nests.length ? 'There is another one' : 'The way in is clear, as far as we know'}`;
    if (!this.party.has(t.id)) return super.after(t, name);
    const n = this.searchers.length;
    return `${name} destroyed. ${n ? `${big(count(n))} more on the way to the pilot` : 'Nobody is on the way to the pilot now'}`;
  }
  protected judge() {
    if (this.state === 'safe') { this.phase = 'home'; this.calls.push({ from: 'LELEKA', text: 'We are over our own lines, and your pilot is well. Thank you', urgent: true }); return; }
    if (this.helo.lost) { this.phase = 'failed'; return; }
    if (this.aboard || this.left > 0) return;
    this.phase = 'failed';
    this.failure = 'The searchers reached the pilot first';
  }
  /** White smoke, once the helicopter is so near that it helps them more than the searchers. */
  get signal() { return this.state === 'in' && this.helo.out < 2500 || this.state === 'ground'; }
  protected get hurry() { return 'The searchers reach the pilot'; }
  get burning() { return [...super.burning, ...(this.signal ? [{ ...add(this.pilot, v3(30, 0, -8)), size: 0.12, heat: 0, tone: 2 }] : [])]; }
  alert(s: Flight): string {
    const m = this.threat(s);
    if (!this.crew && m?.heat) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Turn hard and drop flares (H)')}`;
    return super.alert(s);
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The pilot is safe. Return home and land';
    if (this.phase !== 'strike') return '';
    const h = this.helo, foes = this.flown.filter(f => f.state !== 'home').length, air = foes ? `${big(count(foes))} attack helicopter${foes > 1 ? 's are' : ' is'} after it. ` : '';
    if (this.state === 'back') return `The pilot is on board. ${((RESCUE.safe - h.out) / 1000).toFixed(1)} km to our lines\n${air || 'Watch for helicopters'}`;
    const time = `${this.searchers.length ? 'The searchers' : 'Others'} reach the pilot in ${clock(this.left)}`;
    if (!this.met) return `${time}\n${s.onGround && !s.flown ? 'Take off and follow STEER to the rescue helicopter, Leleka' : 'Follow STEER to the rescue helicopter, Leleka'}`;
    if (this.state === 'ground') return `Leleka is on the ground beside the pilot\n${air || time}`;
    return `${time}\n${air || (this.stops === 'gun' ? `Leleka waits until the way in is clear. Guns: ${this.nests.length}` : this.stops ? 'Leleka cannot land with searchers so near' : `Leleka is on its way in, ${(h.out / 1000).toFixed(1)} km to go`)}`;
  }
}
