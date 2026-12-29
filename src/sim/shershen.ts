import { Airframe, HIND, SU35, inside } from './airframe';
import { BorderRaid, type Mark, type Spot, big, count, sub } from './border';
import { DUEL, type Fighter } from './duel';
import { fighterAttitude } from './fighter';
import { type Flight, axes, createFlight } from './flight';
import { DEFENCE } from './groundFire';
import { Identity } from './identity';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import type { Loadout } from './loadout';
import { type Vec3, clamp, len, scale, v3 } from './math';
import { sourceOf } from './radar';
import { Scramble } from './scramble';
import { groundHeight } from './terrain';
import { ROUND, escape, said } from './underFire';
import { type Hit, type Own, type Target, closestPass, passing } from './weapons';

export const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

export const SHERSHEN = {
  /** The helicopters: how many, metres a second, metres above the ground on the way and while they shoot, and metres between two of them. */
  count: 4, speed: 68, height: 18, peek: 75, gap: 140, aside: 45,
  /** How near you have to be before they set off, and how long they wait for you beyond the time you need. */
  near: 14000, patience: 90,
  /** Each carries this many missiles, enough for one site. Seconds between two, and metres a second. */
  load: 2, rest: 20, bolt: 330,
  /** Chance that a missile loses one that stands on the ground with its engines throttled back, on top of its flares. */
  still: 0.35,
};
/**
 * What a mission asks of them. `legs`: their way, each leg up to where the next radar is just hidden. `exit`: back over their own side. `waves`: fighters that come after they set off, and after each
 * site that falls. `lurk`: seconds a fighter stays over its radar between two attacks. `darts`: missiles each carries for the helicopters, besides the one or two for you. `flares`: chance that these
 * save a helicopter. `slack`: seconds of fuel to spare.
 */
export interface Terms { legs: Spot[][]; exit: Spot; waves: number[]; lurk: number; darts: number; flares: number; slack: number }
/** Fighters: how far from Shershen they come from, how high, and how many go for the helicopters at the same time. */
const COMING = { from: 28000, height: 3300, after: [55, 45, 45], most: 2, /** They turn on you when you are this near, and let go beyond the other. */ turn: 8000, let: 13000, /** With you further away than this they need no shelter. */ fear: 32000, /** Closer than this to a helicopter it has flown past: it swings out as far as the last one says, and comes again. */ past: 1800, swing: 9000, again: 7000, /** Seconds of fuel each has for the fight. */ stay: 300 };
const SIDES = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
export const compass = (d: { x: number; z: number }) => SIDES[(Math.round(Math.atan2(d.x, -d.z) / (Math.PI / 4)) + 8) % 8];

/** One of the four attack helicopters. */
export interface Hind { id: number; pos: Vec3; vel: Vec3; heading: number; bank: number; frame: Airframe; load: number; /** Shot down. */ lost: boolean; /** Back over your own side. */ safe: boolean }
/** A missile from one of them. It has to be guided all the way. */
export interface Dart { id: number; by: Hind; pos: Vec3; vel: Vec3 }

/** The fighters. They want the helicopters, hide over a radar that still works, and turn on you when you come close. */
class Hunters extends Scramble {
  /** The helicopters in the form that fighters aim at. */
  readonly bodies: Flight[] = [];
  /** Until when each of them stays over its radar. */ readonly lurks: number[] = [];
  /** Above the radar that hides them, or null. */ refuge: Vec3 | null = null;
  /** The helicopters stand on the ground. */ hidden = false;
  private readonly rushed = new Set<number>();
  /** Where each of them flies to after a pass, until it is far enough away to come again. */
  private readonly swings: (Vec3 | null)[] = [];
  /** When each of them came. */
  private readonly came: number[] = [];
  /** Missiles left under each of them: for you, and for the helicopters. */
  private readonly racks: { you: number; them: number }[] = [];

  constructor(n: number, private lurk: number, darts: number, ...rest: ConstructorParameters<typeof Scramble>) {
    super(...rest);
    const one = this.fighters[0];
    for (let i = this.fighters.length; i < n; i++) {
      this.fighters.push({ ...one, id: i, pos: { ...one.pos }, vel: { ...one.vel }, up: v3(0, 1, 0), frame: new Airframe(SU35), wobble: v3(), side: i % 2 ? -1 : 1, judged: new Set() });
      this.known.splice(i, 0, Object.assign(new Identity(), { side: 'hostile' as const }));
    }
    for (const b of this.fighters) this.racks[b.id] = { you: Math.min(b.missiles, 2), them: darts };
  }
  /** Copy where the helicopters are. */
  mirror(hinds: Hind[], centre: Vec3) {
    hinds.forEach((h, i) => { const b = this.bodies[i] ??= createFlight('air'); Object.assign(b, { pos: { ...h.pos }, vel: len(h.vel) > 1 ? { ...h.vel } : v3(Math.sin(h.heading), 0, -Math.cos(h.heading)), att: stanceOf(h), onGround: false, crashed: h.lost || h.safe ? 'gone' : '' }); });
    Object.assign(this.hold, this.refuge ?? v3(centre.x, centre.y + 3000, centre.z));
  }
  after(s: Flight) { return this.menaces(s); }
  /** It shelters from you alone: with you far away it simply attacks. */
  private lurking(b: Fighter) { return !!this.refuge && !!this.at && !this.at.onGround && len(sub(this.at.pos, b.pos)) < COMING.fear && this.time < (this.lurks[b.id] ?? 0); }
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s);
    if (own !== s) return own;
    const you = s.onGround || this.sheltered(s) ? Infinity : len(sub(s.pos, b.pos)), at = this.bodies.filter(q => !q.crashed).sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0];
    if (you < COMING.turn || b.felt > 1) this.rushed.add(b.id); else if (you > COMING.let) this.rushed.delete(b.id);
    return at && !this.rushed.has(b.id) ? at : s;
  }
  protected aware(b: Fighter, s: Flight, d: number) {
    if (!this.bodies.includes(s)) return super.aware(b, s, d) && (!this.lurking(b) || d < COMING.turn);
    // Something that stands between trees with its rotors turning is hardly seen from a jet.
    return !this.swings[b.id] && !this.lurking(b) && d < (this.hidden ? 1200 : 45000);
  }
  protected post(b: Fighter) { return this.swings[b.id] ?? super.post(b); }
  /** A jet cannot turn with something so slow. After each pass it flies on, turns, and comes in again. */
  private swinging() {
    for (const b of this.fighters) {
      const d = Math.min(...this.bodies.filter(q => !q.crashed).map(q => len(sub(q.pos, b.pos))));
      if (d > COMING.again) this.swings[b.id] = null;
      else if (d < COMING.past && !this.swings[b.id]) { const l = Math.hypot(b.vel.x, b.vel.z) || 1, x = b.pos.x + b.vel.x / l * COMING.swing, z = b.pos.z + b.vel.z / l * COMING.swing; this.swings[b.id] = v3(x, groundHeight(x, z) + 1200, z); }
    }
  }
  protected glows(s: Flight) { return this.bodies.includes(s); }
  protected markOf(s: Flight) { const i = this.bodies.indexOf(s); return i >= 0 ? 2 + i : super.markOf(s); }
  protected presses(b: Fighter, s: Flight) {
    const on = this.at ? this.up.filter(o => this.bodies.includes(this.prey(o, this.at!))) : [];
    return this.bodies.includes(s) ? on.indexOf(b) < COMING.most : super.presses(b, s) || on.some(o => o.id === this.lead);
  }
  protected get endurance() { return Infinity; }
  /** It came a long way and has fuel for a few minutes. Without missiles it does not wait that long. */
  protected spent(b: Fighter) {
    const r = this.racks[b.id], since = this.time - (this.came[b.id] ?? this.time);
    return since > COMING.stay || r.you + r.them === 0 && since > 60 && !this.missiles.some(m => !m.spent && m.target >= 0);
  }
  run(s: Flight, dt: number) {
    this.swinging();
    const at = this.fighters.map(b => { const who = !b.gone && this.bodies.includes(this.prey(b, s)) ? 'them' as const : 'you' as const; return { who, had: b.missiles = this.racks[b.id][who] }; });
    super.run(s, dt);
    // After a shot it goes back over its radar, where you cannot easily follow.
    for (const b of this.fighters) { const { who, had } = at[b.id]; if (b.missiles < had) { this.racks[b.id][who] = b.missiles; this.lurks[b.id] = this.time + this.lurk; } }
  }
  /** One comes in from outside. */
  come(i: number, pos: Vec3, way: Vec3) { this.off(i, pos, scale(way, DUEL.cruise + 20)); this.lurks[i] = this.time + 60; this.came[i] = this.time; }
  goHome() { this.recalled = true; }
}
const stanceOf = (h: Hind) => fighterAttitude({ pos: h.pos, bank: h.bank, vel: v3(Math.sin(h.heading), -Math.hypot(h.vel.x, h.vel.z) / 700, -Math.cos(h.heading)) });

/**
 * Shershen: four of our own attack helicopters that creep towards air defence radars and destroy them one after the other, and the fighters that come for them and shelter inside the circles of the
 * radars that still stand. What the mission is about, and how it is won, is for whoever builds on this. All of it is invented.
 *
 * To build on it: put the radars first, one for each leg and in that order, then everything else that stands on the ground, and call `muster` last.
 */
export abstract class Shershen extends BorderRaid {
  protected terms!: Terms;
  readonly hinds: Hind[] = [];
  readonly darts: Dart[] = [];
  hunters!: Hunters;
  /** `stay`: their own work is done, but they wait near the enemy, because the mission needs them there. */
  state: 'wait' | 'go' | 'fire' | 'stay' | 'back' | 'safe' = 'wait';
  /** They stand on the ground because you told them to. */ down = false;
  /** You have been there. */ met = false;
  /** Seconds until they set off without you. */ due = 0;
  /** Sites destroyed by them, and hits they took. */ byThem = 0;
  hits = 0;
  /** When each fighter was announced, and when one first fired at a helicopter. */
  readonly told: number[] = [];
  firstShot: number | null = null;
  private line: Spot[] = [];
  /** Metres along their way at which each leg ends. */ protected readonly ends: number[] = [];
  /** Metres the first one has come. */ road = 0;
  private pace = 0;
  leg = 0;
  protected aiming = 6;
  private launches = 0;
  /** They have no missiles left. */ empty = false;
  private sent = 0;
  private wave = 0;
  private waveAt = Infinity;
  private readonly lured = new Set<number>();

  /** They stand ready at the start of their way, and the fighters wait far away. Fighters come after the ground targets in the numbering, so nothing may be put on the ground after this. */
  protected muster(seed: number, load: Loadout, level: Level, terms: Terms) {
    const legs = terms.legs;
    this.terms = terms;
    this.line = [legs[0][0], ...legs.flatMap(l => l.slice(1))];
    let long = 0;
    for (const l of legs) { long += l.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - l[i][0], p[1] - l[i][1]), 0); this.ends.push(long); }
    const [x, z] = this.line[0];
    this.due = 75 + Math.hypot(x, z) / 230 + SHERSHEN.patience;
    this.left = this.due + long / SHERSHEN.speed + legs.length * 65 + terms.slack;
    for (let i = 0; i < SHERSHEN.count; i++) {
      const [px, pz] = this.slot(i);
      this.hinds.push({ id: i, pos: v3(px, groundHeight(px, pz) + 1.95, pz), vel: v3(), heading: Math.atan2(this.line[1][0] - x, z - this.line[1][1]), bank: 0, frame: new Airframe(HIND), load: SHERSHEN.load, lost: false, safe: false });
    }
    this.hunters = new Hunters(terms.waves.reduce((a, b) => a + b, 0), terms.lurk, terms.darts, this, this.targets.length, this.centre, seed, load, level, (pos: Vec3, vel: Vec3, target: number, own: Own) => {
      if (target > 1) { this.firstShot ??= this.time; this.call(`Missile on ${count(target - 1)}! Breaking`, true); }
      this.launchAtYou(pos, vel, target, own);
    });
    this.selected = -1;
  }
  prepare(seconds: number) { super.prepare(seconds); this.due -= seconds; }
  protected call(text: string, urgent = true) { this.calls.push({ from: 'SHERSHEN', text, urgent }); }

  // ---- The way ----
  /** A place on their way: metres from the start, and to the right of it. */
  on(m: number, side = 0): Spot {
    let i = 1, r = clamp(m, 0, this.ends.at(-1)!);
    for (; i < this.line.length - 1; i++) { const l = Math.hypot(this.line[i][0] - this.line[i - 1][0], this.line[i][1] - this.line[i - 1][1]); if (r <= l) break; r -= l; }
    const [ax, az] = this.line[i - 1], [bx, bz] = this.line[i], l = Math.hypot(bx - ax, bz - az), sin = (bx - ax) / l, cos = -(bz - az) / l;
    return [ax + sin * r + cos * side, az - cos * r + sin * side];
  }
  /** How far beside the way they fly at this point. */
  protected aside(_m: number) { return 0; }
  protected slot(i: number): Spot {
    const h = SHERSHEN;
    if (this.state === 'back' || this.state === 'safe') return [this.terms.exit[0] + (i - 1.5) * 90, this.terms.exit[1]];
    // At the start they stand in a row beside each other.
    const m = this.road - i * h.gap, side = (i % 2 ? 1 : -1) * h.aside + (m < 0 ? (i - 1.5) * 60 : 0);
    return this.on(m, side + this.aside(Math.max(0, m)));
  }
  /** What is left of their way, for the maps. */
  get course(): { x: number; z: number }[] {
    const c = this.lead?.pos, spot = ([x, z]: Spot) => ({ x, z });
    if (this.state === 'back' || this.state === 'safe') return [{ x: c.x, z: c.z }, spot(this.terms.exit)];
    const out = [spot(this.on(this.road))];
    for (let m = this.road + 400; m < this.ends.at(-1)!; m += 400) out.push(spot(this.on(m, this.aside(m))));
    return [...out, spot(this.on(this.ends.at(-1)!))];
  }
  /** How far the missiles of each working site reach. */
  get circles() { return this.up.map(t => ({ pos: t.pos, reach: DEFENCE.range, deadly: true })); }
  get living() { return this.hinds.filter(h => !h.lost); }
  /** The middle of them. */
  protected get centre(): Vec3 { const l = this.living.length ? this.living : this.hinds; return scale(l.reduce((n, h) => add(n, h.pos), v3()), 1 / l.length); }
  get lead() { return this.living.find(h => !h.safe) ?? this.living[0] ?? this.hinds[0]; }
  /** Sites that still stand. */
  get sites() { return this.targets.filter(t => t.radar && !t.gone); }
  /** Only sites that have switched on guide missiles. */
  get up() { return this.sites.filter(t => t.known); }
  /** Whose turn it is to shoot: the first one that has missiles left. */
  protected get guiding() { return this.darts.find(d => !d.by.lost)?.by; }
  get shooter() { return this.living.find(h => h.load > 0); }
  stance(h: Hind) { return stanceOf(h); }

  /** The held key: land and wait, or go on. */
  shelter() {
    if (this.phase !== 'strike' || this.state === 'safe' || !this.living.length) return;
    if (this.state === 'wait') { this.call(this.met ? 'We are about to start' : 'We are still on the ground. We go when you are here', false); return; }
    this.down = !this.down;
    this.call(this.down ? 'We land and wait. Tell us when it is safe' : 'We are lifting off and going on', true);
    this.log.push(this.down ? 'You told the helicopters to land and wait' : 'You told the helicopters to go on');
  }
  /** Standing on the ground, all of them. */
  get hidden() { return this.down && this.living.every(h => h.pos.y - groundHeight(h.pos.x, h.pos.z) < 5); }

  // ---- What a mission adds ----
  /** Metres a second they want to fly on this leg. Something on the way may slow them down, stop them or drive them back. */
  protected onWay(goal: number, _dt: number) { return goal; }
  /** A site has just fallen. */
  protected opened() { /* Nothing more happens. */ }
  /** The last site on their way has fallen. */
  protected last() { this.state = 'back'; this.call('That was the last one. We are coming home', true); }
  /** Metres above the ground at which one of them wants to be, where it is not the usual height. */
  protected lift(_h: Hind): number | null { return null; }
  /** The next fighter comes soon. */
  protected summon() { this.waveAt = Math.min(this.waveAt, this.time + (COMING.after[this.wave] ?? Infinity)); }
  /** Nobody has missiles left, and a site still stands. */
  protected abstract dry(): void;

  // ---- What they do ----
  protected march(s: Flight, dt: number) {
    const k = SHERSHEN;
    if (!this.living.length || this.state === 'safe') return;
    this.due -= dt;
    if (this.state === 'wait') {
      if (!s.onGround && flat(s.pos, this.lead.pos) < k.near) { this.met = true; this.log.push('You met the helicopters'); }
      if (this.met || this.due <= 0) {
        this.state = 'go';
        this.waveAt = this.time + COMING.after[0];
        this.call(this.met ? 'We see you. We are going in, low and slow. Keep the fighters away' : 'We cannot wait any longer. We are going in without you');
        if (!this.met) this.log.push('The helicopters set off without you');
      }
    } else if (!this.met && !s.onGround && flat(s.pos, this.lead.pos) < k.near) { this.met = true; this.call('Good to see you. Keep the fighters away', true); }
    let goal = 0;
    const weak = Math.min(...this.living.map(h => h.frame.state('engine') || h.frame.crippled ? 0.7 : 1));
    if (this.state === 'go' && !this.down) {
      const last = this.ends[this.leg] - this.road;
      goal = clamp(last * 0.12, 0, k.speed * weak);
      goal = this.onWay(goal, dt);
      if (!goal || last < 25) { if (last < 25) { this.state = 'fire'; this.aiming = 6; } }
    }
    this.pace += clamp(goal - this.pace, -9 * dt, 7 * dt);
    this.road = Math.min(this.ends.at(-1)!, this.road + this.pace * dt);
    const site = this.targets[this.leg] as Mark | undefined, aims = this.state === 'fire' && !this.down && site && !site.gone ? this.guiding ?? this.shooter : undefined;
    for (const h of this.living) {
      const [x, z] = this.slot(this.living.indexOf(h)), gap = v3(x - h.pos.x, 0, z - h.pos.z), l = Math.hypot(gap.x, gap.z), land = this.state === 'wait' || this.down;
      const want = land ? v3() : scale(gap, Math.min((this.state === 'back' ? k.speed : k.speed * 1.2) * weak, l * 0.5) / (l || 1)), push = sub(want, v3(h.vel.x, 0, h.vel.z)), a = Math.min(1, 9 * dt / (len(push) || 1));
      const now = groundHeight(h.pos.x, h.pos.z), high = land ? Math.hypot(h.vel.x, h.vel.z) > 6 ? 10 : 1.95 : this.lift(h) ?? (h === aims ? k.peek : k.height);
      const y = (land ? now : Math.max(now, groundHeight(h.pos.x + h.vel.x * 2.5, h.pos.z + h.vel.z * 2.5))) + high - h.pos.y;
      h.vel = v3(h.vel.x + push.x * a, clamp(y * 0.8, -8, 10), h.vel.z + push.z * a);
      h.pos = add(h.pos, scale(h.vel, dt));
      h.pos.y = Math.max(h.pos.y, groundHeight(h.pos.x, h.pos.z) + 1.95);
      const v = Math.hypot(h.vel.x, h.vel.z), nose = v > 8 ? Math.atan2(h.vel.x, -h.vel.z) : this.state === 'fire' && site ? Math.atan2(site.pos.x - h.pos.x, h.pos.z - site.pos.z) : h.heading;
      const turn = clamp(Math.atan2(Math.sin(nose - h.heading), Math.cos(nose - h.heading)), -0.9 * dt, 0.9 * dt);
      h.heading += turn;
      h.bank = clamp(h.bank + (clamp(turn / (dt || 1) * 0.5, -0.45, 0.45) - h.bank) * dt * 2, -0.5, 0.5);
      this.stream(`shershen${h.id}`, h.frame, h.pos, stanceOf(h), dt);
      if (this.state === 'back' && !h.safe && l < 250) h.safe = true;
    }
    if (this.state === 'fire' && site) this.shootAt(site, aims, dt);
  }
  /** One rises above the hill, fires and guides; the others stay low behind it. */
  private shootAt(site: Mark, h: Hind | undefined, dt: number) {
    if (site.gone) {
      this.leg++;
      this.summon();
      this.opened();
      if (this.leg < this.ends.length && this.empty) this.call('That sky is open. We can only wait here for the next one', true);
      else if (this.leg < this.ends.length) { this.state = 'go'; this.call(`That sky is open. On to the ${this.leg === this.ends.length - 1 ? 'last' : 'next'} one`, true); }
      else this.last();
      return;
    }
    // Whoever guides a missile stays up until it is there.
    if (this.guiding) { this.aiming -= dt; return; }
    if (!this.shooter) {
      if (!this.empty) { this.empty = true; this.dry(); this.log.push('The helicopters ran out of missiles'); }
      return;
    }
    if (!h || h.pos.y - groundHeight(h.pos.x, h.pos.z) < SHERSHEN.peek - 6) return;
    if ((this.aiming -= dt) > 0) return;
    this.aiming = SHERSHEN.rest;
    h.load--;
    this.darts.push({ id: this.launches++, by: h, pos: add(h.pos, v3(0, -1.2, 0)), vel: v3(0, 0, -1) });
    if (h.load === SHERSHEN.load - 1) this.call('Missile on its way to the radar', false);
  }
  private guide(dt: number) {
    for (const d of this.darts.splice(0)) {
      const t = this.targets[this.leg], to = t ? sub(t.pos, d.pos) : v3(), l = len(to);
      // Nobody guides it any more.
      if (!t || t.gone || d.by.lost) continue;
      d.vel = scale(to, SHERSHEN.bolt / (l || 1));
      if (l > SHERSHEN.bolt * dt) { d.pos = add(d.pos, scale(d.vel, dt)); this.darts.push(d); continue; }
      t.frame.harm('fuselage', 0.55);
      t.frame.harm('warhead', 0.55);
      if (t.frame.lost || t.frame.state('warhead') === 2) { this.byThem++; this.lose(t, 'the helicopters'); } else { this.blast(t.pos, 20); this.call('Hit. One more', false); }
    }
  }
  /** One of them has been hit. It breaks part by part, like every other aircraft. */
  private hurt(h: Hind, who: string) {
    this.hits++;
    if (h.frame.lost || h.frame.state('tail') === 2 || h.frame.state('engine') === 2) {
      h.lost = true;
      this.wreck(`shershen${h.id}`, 'hind', h.frame, { pos: h.pos, vel: h.vel, bank: h.bank, att: stanceOf(h) }, 'break', 16);
      const n = this.living.length;
      this.log.push(`A helicopter was shot down by ${who}`);
      this.calls.push(n ? { from: 'SHERSHEN', text: `We have lost one. ${big(count(n))} of us left`, urgent: true } : { text: 'We have lost all of the helicopters', urgent: true });
    } else this.call(h.frame.crippled ? 'One of us is badly hit, but still flying' : 'We are hit, but still flying');
  }
  protected other(target: number): Target | null { const h = this.hinds[target - 2]; return h && !h.lost ? h as unknown as Target : null; }
  protected strike(dt: number) {
    super.strike(dt);
    const [low, high] = DUEL.shock;
    for (const h of this.hinds) {
      if (h.lost) continue;
      const before = h.frame.faults.length, att = stanceOf(h);
      let hit = false;
      for (const b of this.bullets) if (b.age < (b.life ?? ROUND.life) && closestPass(b, h, dt) < ROUND.reach) { h.frame.round(inside(att, passing(b, h, dt)), inside(att, sub(b.vel, h.vel)), DUEL.round * 0.8); b.age = 9; hit = true; }
      if (hit && (h.frame.faults.length > before || h.frame.lost)) this.hurt(h, 'a fighter\'s cannon');
    }
    for (const m of this.missiles) {
      if (m.spent || m.target < 2) continue;
      const h = this.hinds[m.target - 2];
      if (!h || h.lost) { m.target = -1; continue; }
      const d = sub(h.pos, m.pos), near = len(d);
      if (closestPass(m, h, dt) < 9) {
        m.spent = true;
        this.blast(m.pos, 9);
        h.frame.burst(inside(stanceOf(h), passing(m, h, dt)), DUEL.burst * 1.2, low + this.roll() * (high - low));
        this.hurt(h, 'a missile');
      } else if (near < 1500 && !this.lured.has(m.id)) {
        this.lured.add(m.id);
        const { right, up } = axes(stanceOf(h));
        this.flare(h.pos, h.vel, right, up);
        if (this.roll() < this.terms.flares + (this.down ? SHERSHEN.still : 0)) { m.target = -1; this.call('The missile followed our flares', false); }
      } else if (m.age > 2 && d.x * m.vel.x + d.y * m.vel.y + d.z * m.vel.z < 0) m.target = -1;
    }
  }

  // ---- The fighters ----
  /** Is this place inside the circle of a site that works? */
  inside(p: Vec3) { return this.up.some(t => flat(t.pos, p) < DEFENCE.range); }
  protected air(s: Flight, dt: number) {
    const c = this.centre, r = this.terms, h = this.hunters, site = [...this.up].sort((a, b) => flat(a.pos, c) - flat(b.pos, c))[0];
    h.refuge = site ? v3(site.pos.x, site.pos.y + COMING.height, site.pos.z) : null;
    h.hidden = this.hidden;
    h.mirror(this.hinds, c);
    if (this.time >= this.waveAt && this.wave < r.waves.length && this.phase === 'strike') {
      const n = r.waves[this.wave++], out = Math.atan2(c.x, -c.z), side = this.roll() < 0.5 ? 1 : -1, froms: string[] = [];
      this.waveAt = Infinity;
      for (let i = 0; i < n; i++) {
        const a = out + side * (n > 1 ? (i ? -0.95 : 0.95) : 0.45), dir = v3(Math.sin(a), 0, -Math.cos(a)), x = c.x + dir.x * COMING.from, z = c.z + dir.z * COMING.from;
        h.come(this.sent, v3(x, groundHeight(x, z) + COMING.height + 500, z), scale(dir, -1));
        this.told[this.sent++] = this.time;
        froms.push(compass(dir));
      }
      this.calls.push({ text: `${big(count(n))} fighter${n > 1 ? 's' : ''} coming from the ${[...new Set(froms)].join(' and the ')}, ${COMING.from / 1000} km from Shershen`, urgent: true });
      this.log.push(`${big(count(n))} fighter${n > 1 ? 's' : ''} came for the helicopters`);
    }
    const were = h.up.length;
    h.run(s, dt);
    if (were && !h.up.length && this.phase === 'strike') this.call('We hear that the sky is clear. Thank you', false);
  }

  // ---- What is known ----
  protected menaces(s: Flight) { return this.hunters.after(s); }
  protected worth(i: number) { return i >= this.targets.length ? 0.2 : super.worth(i); }
  protected jet(i: number) { return this.hunters.fighters[i - this.targets.length]; }
  /** On the displays. */
  protected seen(t: Mark) { return this.there(t) && t.known; }
  protected alive(): (Target | null)[] { return [...super.alive(), ...this.hunters.fighters.map(b => b.gone ? null : b)]; }
  protected flying() { return [...this.targets.map(t => this.seen(t)), ...this.hunters.fighters.map(b => !b.gone)]; }
  protected best(s: Flight) { const foe = this.foe(s); return foe ? this.targets.length + foe.id : -1; }
  /** The fighter to take next. */
  private foe(s: Flight): Fighter | undefined {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), n = this.targets.length;
    const cost = (b: Fighter) => len(sub(b.pos, s.pos)) * (chased.has(n + b.id) ? 5 : 1) * (b.plan === 'leave' ? 4 : 1) * (this.inside(b.pos) ? 1.5 : 1);
    return this.hunters.up.sort((a, b) => cost(a) - cost(b))[0];
  }
  protected wound(h: Hit) { if (h.target >= this.targets.length) this.hunters.take(h); else super.wound(h); }
  fix(s: Flight): Fix | null {
    const b = this.jet(this.selected), t = this.radar.tracks[this.selected];
    if (this.selected < 0 || !this.met && !this.picked) return !this.living.length || this.phase !== 'strike' ? null : { source: 'FLY TO', name: 'SHERSHEN', pos: { ...this.lead.pos }, vel: { ...this.lead.vel } };
    if (!b) return super.fix(s);
    if (b.gone) return null;
    const who = { name: this.hunters.title(b.id), side: 'hostile' as const }, sees = this.inSight(s, b as unknown as Mark);
    return sees || !t ? { source: sees ? 'VISUAL' : 'GROUND', ...who, pos: { ...b.pos }, vel: { ...b.vel } } : { source: sourceOf(t), ...who, pos: t.pos, vel: t.vel };
  }
  others(s: Flight): Other[] {
    const n = this.targets.length, up = this.living.filter(h => !h.safe), far = up.length > 1 && len(sub(this.lead.pos, s.pos)) > 6000;
    return [...this.targets.filter(t => this.seen(t) && t.id !== this.selected).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel })),
      ...this.hunters.up.filter(b => n + b.id !== this.selected).map(b => ({ id: n + b.id, name: this.hunters.title(b.id), side: 'hostile' as const, pos: b.pos, vel: b.vel })),
      ...(far ? [this.lead] : up).map((h, i) => ({ name: far ? `SHERSHEN ${up.length}x` : `SHERSHEN ${i + 1}`, side: 'friend' as const, pos: h.pos, vel: h.vel }))];
  }
  watched(s: Flight) { return super.watched(s) ?? this.hunters.watched(s); }

  /** What the helicopters and the fighters do. */
  protected escort(s: Flight, dt: number) {
    if (this.phase === 'strike') { this.march(s, dt); this.guide(dt); }
    this.air(s, dt);
  }
  /** Fighters come first, unless you have chosen something else. */
  protected prefer(s: Flight) {
    const now = this.jet(this.selected);
    if (!this.picked && !now && this.hunters.up.length) this.select(this.best(s));
    if (this.selected >= 0 && !this.flying()[this.selected]) this.selected = -1;
  }
  alert(s: Flight): string {
    const m = this.threat(s);
    if (!this.crew && m?.heat) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Turn hard and drop flares (H)')}`;
    if (!this.crew && !m && this.hunters.up.length) { const t = this.hunters.alert(s); if (t.startsWith('Fighter')) return t; }
    return super.alert(s);
  }
}
/** Can the radar see something this high there? For tests of the ways: it looks at the ground every 50 m, much closer than a radar in flight has time for. */
export const looksInto = (site: Spot, p: Spot, high: number) => {
  const d = Math.hypot(site[0] - p[0], site[1] - p[1]), n = Math.ceil(d / 50), a = groundHeight(site[0], site[1]) + 5.8, b = groundHeight(p[0], p[1]) + high;
  for (let i = 1; i < n; i++) if (groundHeight(site[0] + (p[0] - site[0]) * i / n, site[1] + (p[1] - site[1]) * i / n) > a + (b - a) * i / n) return false;
  return d < DEFENCE.see;
};
