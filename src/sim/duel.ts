import type { Look, Wingman } from './wingman';
import { Airframe, GRIPEN, type Part, SU35, inside } from './airframe';
import { type Bandit, banditAttitude, climbNeeded, flyTowards, noseOf } from './bandit';
import { JETS, russian } from './burden';
import { type Flight, type Heft, axes, createFlight } from './flight';
import { type Mover, fighterAttitude, stepFighter } from './fighter';
import { IDENTITY, Identity, type Side, type Way } from './identity';
import { type Fix, type Other, random } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { type Plane, type Planes, type Size, Picture, eyesOn, inView } from './memory';
import { outside } from './outline';
import { base, groundHeight } from './terrain';
import type { Trace } from './radarHunt';
import { type Threat, UnderFire, clockTo, escape, said } from './underFire';
import { Course, type Json, type Loss, type Link, type Shared, flat as three, numbers, packFrame, round, vec, wearFrame, word } from './shared';
import { ACTIVE, AIR, GUN, type Hit, type Missile, type Own, type Target, HOMING, SEEKERS, carries, running } from './weapons';

const G = 9.81, clearGround = (p: Vec3) => groundHeight(p.x, p.z);
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

export const DUEL = {
  start: 48000, hold: 20000, height: 3600, cruise: 230,
  /** From here somebody warns you of a fighter behind you. */ warn: 5000,
  /** What one of your rounds does to the part it meets, where 1 destroys it. A missile spreads `burst` over what is near and strains the fuselage by `shock`, give or take. A heat seeker goes off at an engine, at the very back, and strains it by `heat`. */
  round: 0.24, burst: 2, shock: [0.5, 1.5], heat: [0.8, 2],
  /** The most an engine gives once one of the two is hit, as a share of full afterburner: the good one, a smoking one, a dead one. */
  engine: [0.61, 0.43, 0.15],
  /** Kilograms of fuel a fighter can lose before it has to turn back, and seconds it burns before it blows up. */
  spare: 450, burn: [7, 16],
  /** They break off when you are this near home and this low, so you can take off, land and rearm. */
  safe: { range: 8000, height: 900 },
  /** Two this near while protecting you makes your attacker turn round. */ turnOn: 3500, /** One this near to you counts as an attacker, whatever it is doing. */ close: 5000, notice: 26000, /** Seconds until they must go home, what they burn each second at full power, and what they keep for the way home, in kilograms. */ fuel: 900, burns: 5, reserve: 2000,
  /** With your radar silent they must find you themselves: by eye all round, or with their radar in a cone ahead. They search on where they lost you for `keep` seconds. */
  silent: { eyes: 4000, radar: 13000, cone: 1, keep: 10 },
  /** A radar lock on them: seconds until they act on it, how long they turn across your beam, how long until they do it again, and how close they stop bothering. */
  locked: { react: 1.2, turn: 7, rest: 14, near: 6000 },
  /** Getting away from a missile. `seen`: how far off it notices a heat seeker by its smoke; a radar missile gives itself away when its own radar comes on. `react`: seconds after launch before the pilot does anything.
   * `last`: seconds before it arrives when the pilot breaks towards it as hard as the jet can, `harder` than usual. `cold`: seconds before a heat seeker arrives when the afterburner goes off.
   * `judge`: seconds before it arrives when it is settled whether it follows a decoy. That works in full only after `work` of turning, in G times seconds, so a shot from close up leaves it less of a chance: `straight` is what is left without any. */
  evade: { seen: 5000, react: 0.6, last: 3, harder: 1.2, cold: 4, judge: 1.2, work: 16, straight: 0.4, flares: 4000, every: 0.6 },
  /** Flying across your beam with the ground behind it, a fighter drowns in echoes beyond this. */
  hide: { range: 9000, across: 0.22 },
  /** Their radar on you: how far it is worth a warning, and where it locks on. Both as range and angle off their nose. */
  watch: { range: 18000, cone: 1, lock: 9000, tight: 0.5, near: 1500 },
  /** The surprise: a transport can land if the sky is clear this many seconds after the fight begins. */
  transport: { time: 240, near: 12000 },
  /** One of your own on its way home: where it starts, how far to the side of the fighters in degrees, how far it passes the airfield, and where it leaves. */
  ally: { start: [40000, 52000], aside: [12, 26], pass: 3500, speed: 225, height: 4200, out: 50000 },
  /** Seconds in which a second press fires at something unknown. */ dare: 5,
  /** `cone`: how near the lead mark must be to the nose before they fire. `fixed`: the barrel points along the nose, so no round leaves further from it than this. Both in radians. */
  gun: { range: 850, cone: 0.075, fixed: 1.5 * Math.PI / 180, burst: 0.6, rest: 2.6, perSecond: 22 },
  /** `gamble`: from how far they fire, as a share of what the missile can fly if you change nothing. You can outrun the longest of these shots. */
  missile: { min: 900, max: 6500, gamble: 0.9, cone: 0.32, lock: 2.2, rest: 16, turn: 230, hurt: 42,
    /** Their pilots have helmet sights too: how far from the nose they can fire at what they see, in radians, and from how near. */ aside: { cadet: 0.32, pilot: 0.44, veteran: 0.55 } as Record<Level, number>, seen: 4000 },
};
/** What you can see from outside when a part of a fighter is hit. */
const SEEN: Partial<Record<Part, string>> = {
  left: 'Hits on its left wing. It is losing fuel', right: 'Hits on its right wing. It is losing fuel', fuel: 'Hits. It is losing fuel', engine: 'Hits on one engine. It is smoking', engine2: 'Hits on one engine. It is smoking',
  hydraulics: 'Hits. It turns more slowly now', fuselage: 'Hits on the fuselage', tail: 'Hits on the tail', radar: 'Hits on the nose', electrics: 'Hits behind the cockpit',
};
const PLANS = ['patrol', 'attack', 'wait', 'dodge', 'across', 'run', 'break', 'extend', 'leave'] as const, SIDES = ['unknown', 'friend', 'hostile'] as const, PHASES = ['defend', 'home', 'failed'] as const, TWISTS = ['none', 'waiting', 'open', 'won', 'missed'] as const, CREDITS = ['gun', 'missile', 'wing', 'pair', 'post'] as const;
type Plan = 'patrol' | 'attack' | 'wait' | 'dodge' | 'across' | 'run' | 'break' | 'extend' | 'leave';
/** Who shot it down: you, Two, an ally from another airfield, or your own air defence. */
export type Credit = 'gun' | 'missile' | 'wing' | 'pair' | 'post';
export interface Fighter extends Bandit {
  plan: Plan; until: number; missiles: number; lock: number; nextMissile: number; nextShot: number; burst: number; owed: number;
  /** Kilograms of fuel on board. */ fuel: number;
  /** Fuel lost so far, when a fire ends it, and who gets the credit. */ spilled: number; doom: number; credit: Credit; /** Which of your wingmen hit it last, if one did. */ mate?: number; /** Which group of allies hit it last, if one did. */ helper?: string;
  wobble: Vec3; climb: number; look: number; side: number; flareAt: number; judged: Set<number>;
  /** Until when it knows where you are, how long your radar has been locked on it, and until when and from when it may turn across the beam. */ knows: number; felt: number; across: number; calm: number;
  /** How hard it has turned to get away from a missile, in G times seconds. */ worked: number;
  /** Its jammer: the share of the usual range from which a radar missile locks. */ faint?: number;
  /** With two players: whom it is after, by the number of the jet, until when it knows where the second one is, and what hit it last. */ after?: number; saw?: number; by?: Hit['by'];
}
/** One of your own Gripens, flying home through the same sky. It looks like any other contact until it is identified. */
export interface Ally { pos: Vec3; vel: Vec3; bank: number; frame: Airframe; /** Its transponder is broken. */ mute: boolean; doom: number; gone: '' | 'shot' | 'left' }
/** Radar missiles for whoever comes straight at them: how many each has, from how near to how far they fire, how far off the nose in radians, seconds to aim, and seconds between two of them. */
export interface Reach { each: Record<Level, number>; min: number; max: Record<Level, number>; cone: number; aim: number; gap: Record<Level, number> }
/** A radar missile. It finds you by itself, and turns less hard than a heat seeker. */
export const SHOT: Own = { turn: 170, hurt: 38, heat: false, by: SEEKERS.rdr };
/** Anything else in the sky that a mission adds to the contacts. `range`: how far your radar sees it, if not as far as usual. */
export interface Thing extends Target { gone: string; heat?: number; range?: number }
const FOUND: Record<Way, string> = { answer: 'its transponder answered', radar: 'by the radar picture of its engines', camera: 'by camera', eyes: 'by eye' };
/** What the two sides fly, in the words of a mission. `foe` and `friend` are for the displays, the others for sentences. */
export interface Sides { foe: string; friend: string; type: string; a: string; hostile: string; mine: string; leave: string; one: string }
const USUAL: Sides = { foe: 'SU-35', friend: 'GRIPEN', type: 'Su-35', a: 'an Su-35', hostile: 'a Russian Su-35', mine: 'one of our own Gripens', leave: 'one of our own Gripens. Leave it', one: 'one of our own' };
/** The direction `want`, but never further than `most` radians from `nose`. */
const near = (nose: Vec3, want: Vec3, most: number) => { const k = dot(want, nose); return k >= Math.cos(most) ? want : add(scale(nose, Math.cos(most)), scale(norm(sub(want, scale(nose, k))), Math.sin(most))); };

/** Defend your airspace against Russian fighters that shoot back. The situation is invented. */
export class Duel extends UnderFire {
  phase: 'defend' | 'home' | 'done' | 'failed' = 'defend';
  readonly fighters: Fighter[] = [];
  shot = { gun: 0, missile: 0, wing: 0, /** By allies from another airfield, and from the ground. */ pair: 0, post: 0 };
  readonly ally: Ally;
  private readonly way: Vec3;
  /** What you know about each contact: the fighters in order, then your own aircraft. */
  readonly known: Identity[];
  /** Missiles fired at something nobody had identified, and times you hit your own aircraft. */
  blind = 0;
  own = 0;
  private dared = { id: -1, until: 0 };
  driven = 0;
  protected lead = 0;
  private swap = 0;
  /** The line to the other player, if two fly this mission. */
  link: Link | null = null;
  /** Everybody without a player in it is flown on the other computer. Here they are only shown. */
  protected get shadow() { return !!this.link && !this.link.leads; }
  /** The other player, as long as that jet flies. */
  protected get partner(): Wingman | null { return this.wings.find(w => w.human && !w.down) ?? null; }
  readonly hold: Vec3;
  /** What you know about where they are. */
  protected readonly picture = new Picture(this.skill);
  private reportAge = Infinity;

  constructor(seed: number, load: Loadout = loadout(4), readonly level: Level = 'pilot', surprise = false, /** How many fighters, if not as many as usual. */ foes?: number) {
    super(seed, load, level, 'fighter', { turn: DUEL.missile.turn, hurt: DUEL.missile.hurt, gun: 'cannon fire' });
    if (surprise) this.twist = 'waiting';
    const bearing = (50 + this.roll() * 80) * Math.PI / 180, dir = v3(Math.sin(bearing), 0, -Math.cos(bearing)), right = v3(-dir.z, 0, dir.x);
    this.hold = add(scale(dir, DUEL.hold), v3(0, DUEL.height, 0));
    for (let i = 0; i < (foes ?? this.skill.foes); i++) this.fighters.push({
      id: i, pos: add(add(scale(dir, DUEL.start + i * 500), scale(right, i * 900)), v3(0, DUEL.height + 1000 + i * 300, 0)), vel: scale(dir, -DUEL.cruise), up: v3(0, 1, 0),
      roll: 0, g: 1, throttle: 0.6, brake: false, frame: new Airframe(SU35), fuel: JETS.su35.fuel, spilled: 0, doom: 0, credit: 'gun', reach: 6, gone: '', plan: 'patrol', until: 0,
      missiles: this.skill.missiles, lock: 0, nextMissile: 0, nextShot: 0, burst: 0, owed: 0, wobble: v3(), climb: -Infinity, look: 0, side: i % 2 ? -1 : 1, flareAt: 0, judged: new Set(), knows: 0, felt: 0, across: 0, calm: 0, worked: 0,
    });
    // Its own dice, so that the fight itself stays the same for each seed.
    const dice = random(seed ^ 0x51f3), a = DUEL.ally, turn = (dice() < 0.5 ? -1 : 1) * (a.aside[0] + dice() * (a.aside[1] - a.aside[0])) * Math.PI / 180, from = v3(Math.sin(bearing + turn), 0, -Math.cos(bearing + turn));
    const pos = add(scale(from, a.start[0] + dice() * (a.start[1] - a.start[0])), v3(0, a.height + dice() * 1200, 0)), past = scale(v3(-from.z, 0, from.x), turn > 0 ? a.pass : -a.pass), way = norm(v3(past.x - pos.x, 0, past.z - pos.z));
    this.way = way;
    this.ally = { pos, vel: scale(way, a.speed), bank: 0, frame: new Airframe(GRIPEN), mute: dice() < this.skill.mute, doom: 8 + dice() * 6, gone: '' };
    this.known = [...this.fighters.map(() => new Identity()), new Identity()];
  }

  /** The number of your own aircraft among the contacts. It comes after the fighters. */
  protected get mate() { return this.known.length - 1; }
  protected contact(i: number): Fighter | Ally | Thing | null { return i === this.mate ? this.ally : this.fighters[i] ?? null; }
  sideOf(i: number): Side { return this.known[i]?.side ?? 'unknown'; }
  protected get sides(): Sides { return USUAL; }
  /** The fighters' type, for the picture and for what is left of them. */
  get flies(): 'su35' | 'su57' | 'mig29' | 'redmig29' { return 'su35'; }
  /** Which weapon doors it has open, if it has any, and how many cruise missiles are still inside. */
  hatches(_: Fighter): { main: boolean; side: boolean; left: number } | undefined { return undefined; }
  /** The type of the one aircraft that is no enemy. */
  get allyFlies(): 'gripen' | 'cargojet' { return 'gripen'; }
  /** Friend and foe fly the same type, so the radar cannot tell them apart. */
  protected get alike() { return false; }
  protected nameOf(i: number) { return { unknown: 'UNKNOWN', friend: this.sides.friend, hostile: this.sides.foe }[this.sideOf(i)]; }
  /** Is the type of this contact known, and not only its side? */
  protected typed(i: number) { return this.sideOf(i) !== 'hostile' || !!this.known[i]?.named; }
  /** What the displays call it. Ground control says whose it is, but only a closer look tells the type. */
  title(i: number) { return this.typed(i) ? this.nameOf(i) : 'HOSTILE'; }
  /** Its number among the radar's contacts. */
  protected trackOf(i: number) { return i; }
  /** Who else can tell you what a contact is, and from how far. */
  protected get spotters(): { who: string; pos: Vec3; reach: number }[] { return this.wings.filter(w => w.watches && !w.down).map(w => ({ who: w.who.name, pos: w.pos, reach: IDENTITY.eyes })); }
  /** Read the type of what is hostile already: by radar, camera or eye, or because somebody else reports it. */
  protected readType(s: Flight, dt: number) {
    this.known.forEach((k, i) => {
      const t = this.contact(i);
      if (!t || t.gone || this.typed(i)) return;
      const n = this.trackOf(i), chosen = n === this.selected, how = k.step(s, t, n, { radar: this.radar, chosen, answers: false, pod: this.weapons.load.pod, overcast: this.radar.overcast }, dt);
      const by = how ? null : this.spotters.find(p => len(sub(p.pos, t.pos)) < p.reach && clearLine(p.pos, t.pos));
      if (!how && !by) return;
      k.named = true;
      const type = this.nameOf(i).replace('MIG', 'MiG').replace('SU', 'Su').replace('TU', 'Tu'), a = `${type.startsWith('S') ? 'an' : 'a'} ${type}`;
      if (chosen) this.news ||= by ? `${by.who} has identified it: ${a}` : `Identified ${FOUND[how!]}: ${a}`;
    });
  }
  /** What the pilot may call it. */
  private call(b: Fighter) { return this.sideOf(b.id) === 'hostile' ? 'The fighter' : 'The contact'; }

  /** Your own aircraft flies straight home, and out on the other side. */
  protected homeward(dt: number) {
    const m = this.ally, a = DUEL.ally;
    if (m.gone) return;
    stepFighter(m, v3(m.pos.x, Math.max(m.pos.y - 50, a.height), m.pos.z), scale(this.way, a.speed), [], dt);
    if (m.frame.fire !== null && (m.frame.fire += dt) > m.doom) { this.lose(); return; }
    this.stream('ally', m.frame, m.pos, fighterAttitude(m), dt);
    if (Math.hypot(m.pos.x, m.pos.z) > a.out && dot(m.pos, this.way) > 0) m.gone = 'left';
  }
  private lose() {
    const m = this.ally;
    if (m.gone) return;
    m.gone = 'shot';
    this.link?.lost({ what: 'ally', i: 0, how: 'blast', credit: this.guilt ? 'wing' : 'gun', by: 'gun', mate: this.guilt });
    this.wreck('ally', this.allyFlies, m.frame, { pos: m.pos, vel: m.vel, att: fighterAttitude(m) }, 'blast', 20);
    this.phase = 'failed';
    this.failure = `${this.wings.find(w => w.who.mark === this.guilt)?.who.name ?? 'You'} shot down one of ${this.guilt ? 'our' : 'your'} own Gripens. Its pilot ejected in time`;
  }
  /** Who hit your own aircraft last: 0 for you. */
  private guilt = 0;
  private mistake(h: Hit) {
    const m = this.ally, att = fighterAttitude(m), off = inside(att, h.off ?? v3()), way = inside(att, h.way ?? m.vel);
    if (m.gone) return;
    this.guilt = h.mate ?? 0;
    if (h.by === 'gun') m.frame.round(off, way, DUEL.round); else m.frame.burst(off, DUEL.burst, DUEL.shock[0] + this.roll() * (DUEL.shock[1] - DUEL.shock[0]));
    if (!h.wing && !this.own++) this.log.push('Hit one of your own aircraft');
    if (m.frame.lost || h.by === 'missile' && m.frame.crippled) { this.lose(); return; }
    this.settle(this.mate, 'friend', 'Stop! You are hitting one of our own');
  }

  /** From now on everybody knows who this is. */
  protected settle(i: number, side: Side, news: string) {
    const k = this.known[i];
    if (k.side !== 'unknown') return;
    k.side = side;
    k.named = true;
    if (news) this.news = news;
    if (side !== 'friend') return;
    // A radar missile can still be called off. A heat seeker cannot.
    for (const m of this.weapons.flying) if (!m.spent && m.kind === 'rdr' && m.target === i) m.target = -1;
    if (this.selected === i && this.left) this.select(this.nearest(true));
  }
  private identify(s: Flight, dt: number) {
    const w = this.wing;
    this.known.forEach((k, i) => {
      const t = this.contact(i);
      if (!t || t.gone || k.side !== 'unknown') return;
      const mine = i === this.mate, was = k.silent, side: Side = mine ? 'friend' : 'hostile', what = mine ? this.sides.leave : this.sides.hostile;
      const how = k.step(s, t, i, { radar: this.radar, chosen: i === this.selected, answers: mine && !this.ally.mute, pod: this.weapons.load.pod, overcast: this.radar.overcast, alike: this.alike }, dt);
      if (how) { this.log.push(`Identified ${mine ? this.sides.mine : this.sides.a} ${how === 'answer' ? 'when ' : ''}${FOUND[how]}`); this.settle(i, side, `Identified ${how === 'answer' ? '' : `${FOUND[how]}`}${how === 'answer' ? `: ${FOUND.answer}. It is ` : ': '}${what}`); }
      else if (k.silent && !was && i === this.selected) this.news = 'No answer. That alone does not make it an enemy';
      else if (w?.watches && len(sub(w.pos, t.pos)) < IDENTITY.eyes && clearLine(w.pos, t.pos)) this.settle(i, side, `${w.who.name} has seen it: ${what}`);
    });
    this.weapons.doubt = this.sideOf(this.selected) === 'unknown';
  }
  launch(s: Flight): string {
    const i = this.selected, w = this.weapons;
    if (w.locked && w.missiles > 0 && !s.onGround) {
      if (this.sideOf(i) === 'friend') return `That is ${this.sides.one}`;
      if (this.sideOf(i) === 'unknown' && !(this.dared.id === i && this.time < this.dared.until)) { this.dared = { id: i, until: this.time + DUEL.dare }; return 'Nobody knows yet who that is. Launch again to fire anyway'; }
    }
    const unsure = this.sideOf(i) === 'unknown', no = super.launch(s);
    if (!no && unsure) { this.blind++; this.log.push('Fired at an unidentified aircraft'); }
    if (!no) this.dared.id = -1;
    return no;
  }

  /** Let the fighters fly on while the jet is still being loaded. */
  prepare(seconds: number) {
    const parked = createFlight('runway');
    for (let t = 0; t < seconds; t += 1 / 60) { this.homeward(1 / 60); for (const b of this.fighters) this.fly(b, parked, 1 / 60); }
    this.refresh(Infinity);
  }

  get left() { return this.fighters.filter(b => !b.gone).length; }
  protected alive(): (Target | null)[] { return this.known.map((_, i) => { const t = this.contact(i); return t && !t.gone ? t : null; }); }
  /** A friend is no target, once you know that it is one. */
  protected flying() { return this.known.map((k, i) => { const t = this.contact(i); return !!t && !t.gone && k.side !== 'friend'; }); }
  /** Two looks for itself before it fires, so it never goes for one of yours. */
  get hunt() { const h = super.hunt; return { ...h, targets: h.targets.map((t, i) => i >= this.mate ? null : t) }; }
  protected certain(i: number) { return this.sideOf(i) !== 'unknown'; }
  protected one(i: number) { return this.sideOf(i) === 'friend' ? null : super.one(i); }
  /** Whoever attacks you, and whoever is so close that it soon will. */
  protected menaces(s: Flight) {
    return this.fighters.filter(b => { const d = len(sub(b.pos, s.pos)); return !b.gone && b.plan !== 'leave' && this.prey(b, s) === s && (b.plan === 'attack' ? d < DUEL.notice : d < DUEL.close); }).map(b => this.numberOf(b));
  }
  /** Two recognises whatever is near enough by itself, in `identify`. */
  inspect(): Look | null {
    const i = this.selected, there = () => { const t = this.contact(i); return t && !t.gone ? t : null; };
    const open = () => this.sideOf(i) === 'unknown' || !this.typed(i);
    return there() && open() ? { spot: there, open, near: 0, time: 1, seen: () => '' } : null;
  }
  protected refresh(dt: number) {
    this.reportAge += dt;
    if (this.reportAge < this.skill.report) return;
    const all = !Number.isFinite(this.reportAge);
    this.reportAge = 0;
    this.picture.tell(this.planes, this.time, all, p => this.wings.some(w => !w.down && len(sub(w.pos, p.pos)) < DUEL.warn && clearLine(w.pos, p.pos)));
  }
  /** How large it is, which decides from how far away you see it. */
  protected sizeOf(_i: number): Size { return 'fighter'; }
  private plane(i: number): Plane | null { const b = this.contact(i); return b && !b.gone && this.sideOf(i) !== 'friend' ? { pos: b.pos, vel: b.vel, size: this.sizeOf(i) } : null; }
  protected get planes(): Planes { return this.known.map((_, i) => [this.trackOf(i), this.plane(i)] as const); }
  /** Your own eyes and your radar. */
  protected observe(s: Flight, dt: number) { this.picture.watch(s, this.planes, this.radar.tracks, this.time, dt); }
  /** Too close to home for them: the airfield's own defences reach this far. */
  sheltered(s: Flight) { return s.onGround || (Math.hypot(s.pos.x - base.x, s.pos.z - base.z) < DUEL.safe.range && s.pos.y - base.elevation < DUEL.safe.height); }

  protected at: Flight | null = null;
  private nearest(fresh = false) { return this.at && fresh ? this.best(this.at) : this.selected; }
  protected shown(i: number): Vec3 | null { return this.radar.tracks[i]?.pos ?? this.picture.place(this.trackOf(i)) ?? super.shown(i); }
  protected best(s: Flight) {
    // A known enemy comes before a stranger, unless a missile is on its way to it and the stranger is close.
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), fwd = axes(s.att).fwd;
    const cost = (i: number) => { const to = sub(this.contact(i)!.pos, s.pos); return len(to) * (1.6 - 0.6 * dot(norm(to), fwd)) * (chased.has(i) ? 5 : 1) * (this.sideOf(i) === 'hostile' ? 0.35 : 1); };
    return this.flying().flatMap((up, i) => up ? [i] : []).sort((a, b) => cost(a) - cost(b))[0] ?? -1;
  }
  fix(s: Flight): Fix | null { return this.locate(s, this.selected); }
  /** Once the fight is over STEER leads nowhere by itself, but whoever is still in the air can be chosen, and then you know as much about it as before. */
  protected afterwards(s: Flight): Fix | null { return this.phase === 'home' && this.flying()[this.selected] ? this.locate(s, this.selected) : null; }
  /** What you know about where this contact is. */
  locate(s: Flight, i: number): Fix | null {
    const p = this.plane(i), n = this.trackOf(i);
    return p && this.picture.fix(s, n, p, this.radar.tracks[n], { name: this.title(i), side: this.sideOf(i) }, this.time);
  }
  others(s: Flight): Other[] {
    // The chosen one is told apart by fix(), but not while STEER leads to a place, or once the fight is over.
    const f = this.fix(s), told = !!f && f.source !== 'FLY TO' && f.source !== 'SEARCH';
    return this.sighted(s, told ? this.selected : -1);
  }
  /** Everything you see or have on radar, but for the one with this number. */
  sighted(s: Flight, but: number): Other[] {
    return this.known.flatMap((k, i): Other[] => {
      const b = this.contact(i), n = this.trackOf(i), who = { id: n, name: this.title(i), side: k.side };
      if (!b || b.gone || n === but && k.side !== 'friend') return [];
      // Once you know it is a friend, everybody tells you where it is.
      return k.side === 'friend' || eyesOn(s, b.pos, this.sizeOf(i)) ? [{ ...who, pos: b.pos, vel: b.vel }] : this.radar.tracks[n] ? [{ ...this.radar.tracks[n]!, ...who }] : [];
    });
  }
  /** Where those are that you do not see now, by the last report or from memory. */
  get traces(): Trace[] { return this.known.flatMap((_, i) => { const n = this.trackOf(i); return this.plane(i) ? this.picture.trace(n, this.sizeOf(i), { name: this.title(i), side: this.sideOf(i) }, this.time, n === this.selected) ?? [] : []; }); }
  /** A fighter that is after you from behind, where neither your eyes nor your radar find it. */
  stalker(s: Flight): Threat | null {
    if (this.sheltered(s)) return null;
    const near = this.fighters.filter(b => !b.gone && b.plan === 'attack' && len(sub(b.pos, s.pos)) < DUEL.warn && !inView(s, b.pos) && this.prey(b, s) === s && clearLine(b.pos, s.pos));
    return near.map(b => clockTo(s, b.pos)).sort((a, b) => a.range - b.range)[0] ?? null;
  }

  /** Seconds the transport can still wait. */
  wait = DUEL.transport.time;
  private transport(s: Flight, dt: number) {
    if (this.twist === 'waiting' && !s.onGround && this.fighters.some(b => !b.gone && len(sub(b.pos, s.pos)) < DUEL.transport.near)) { this.twist = 'open'; this.log.push('A transport is waiting for a clear sky'); }
    if (this.twist !== 'open') return;
    this.wait -= dt;
    if (this.phase === 'home') this.twist = 'won';
    else if (this.wait <= 0) { this.twist = 'missed'; this.log.push('The transport had to turn back'); }
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    this.at = s;
    const leads = !this.shadow;
    if (leads) this.homeward(dt); else this.carryOn(dt);
    this.refresh(dt);
    if (!this.watching && !this.ally.gone && len(sub(this.ally.pos, s.pos)) < 11) { this.stop(s, 'You collided with one of our own'); return; }

    if (leads) this.relay(s, dt);
    this.watch(s, dt);
    if (leads ? this.move(s, dt) : this.bumps(s)) return;

    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, this.known.map((_, i) => { const b = this.contact(i); return !b || b.gone ? null : b; }).map(b => b && !('plan' in b) ? { pos: b.pos, vel: b.vel, ...('heat' in b ? { heat: b.heat } : {}), ...('range' in b ? { range: b.range } : {}) } : b && { pos: b.pos, vel: b.vel, heat: b.throttle > 0.95 ? 1.3 : 1, ...this.echo(s, b) }), dt);
    this.observe(s, dt);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) { this.flash(h); if (leads) this.wound(h); else this.link!.hit(h); }
    if (this.phase !== 'defend' && this.phase !== 'home') return;
    this.identify(s, dt);
    this.readType(s, dt);
    this.incoming(s, dt);
    if (!this.watching) this.suffer(s, dt);
    if (s.crashed) return;
    if (!this.flying()[this.selected] && this.left) this.select(this.best(s));
    if (!this.watching && this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (leads) { this.conclude(); this.transport(s, dt); } else if (this.twist === 'open') this.wait = Math.max(0, this.wait - dt);
  }
  /** Did you fly into one of them? */
  private bumps(s: Flight) { if (this.watching || !this.fighters.some(b => !b.gone && len(sub(b.pos, s.pos)) < 11)) return false; this.stop(s, 'You collided with a fighter'); return true; }
  /** One at a time attacks. After a while the other one takes over. */
  protected relay(s: Flight, dt: number) {
    this.swap -= dt;
    const lead = this.fighters[this.lead];
    const placed = lead.plan === 'attack' && len(sub(lead.pos, s.pos)) < 2500 && dot(norm(s.vel), norm(sub(s.pos, lead.pos))) > 0.5;
    if ((this.swap <= 0 && !placed) || lead.gone || lead.plan === 'leave') {
      this.swap = 24;
      const able = this.fighters.filter(b => !b.gone && b.plan !== 'leave');
      if (able.length) this.lead = (able.find(b => b.id !== this.lead) ?? able[0]).id;
    }
  }
  /** Every fighter flies and shoots. True if you ran into one. */
  protected move(s: Flight, dt: number) {
    for (const b of this.fighters) {
      if (b.gone) continue;
      const prey = this.prey(b, s);
      this.fly(b, prey, dt);
      this.stream(`fighter${b.id}`, b.frame, b.pos, banditAttitude(b), dt);
      b.spilled += b.frame.leak * dt;
      if (b.frame.fire !== null && (b.frame.fire += dt) > b.doom) { this.down(b, 'blast'); continue; }
      if (!this.watching && len(sub(b.pos, s.pos)) < 11) { this.stop(s, 'You collided with a fighter'); return true; }
      this.shoot(b, prey, dt);
      // One that burns will not get home, however far away it is.
      if (b.plan === 'leave' && b.frame.fire === null && len(sub(b.pos, s.pos)) > 14000 && Math.hypot(b.pos.x, b.pos.z) > 30000) this.away(b);
    }
    return false;
  }
  /** Is the mission won or lost now? */
  protected conclude() {
    if (this.phase === 'defend' && !this.left) {
      if (this.shot.gun + this.shot.missile + this.shot.wing + this.shot.pair + this.shot.post + this.driven) { this.phase = 'home'; this.known[this.mate].side = 'friend'; }
      else { this.phase = 'failed'; this.failure = 'The fighters had your sky to themselves until they ran low on fuel'; }
    }
  }
  /** Can you know about this fighter yet? */
  shows(_b: Fighter) { return true; }
  /** Is it there to be seen from near by, whether or not anybody knows of it? */
  present(b: Fighter) { return this.shows(b); }
  /** Seconds after which they must go home. */
  protected get endurance() { return DUEL.fuel; }
  /** This one alone has to go home, out of fuel or missiles. */
  protected spent(_b: Fighter) { return false; }
  /** They have been called home. */
  protected recalled = false;
  /** Where a fighter circles while it has nobody to attack. */
  protected post(_b: Fighter): Vec3 { return this.hold; }
  /** Something it flies beside while it has nobody to attack, in place of circling. */
  protected alongside(_b: Fighter): Mover | null { return null; }
  /** Does it attack now, or wait at the side for its turn? */
  protected presses(b: Fighter, s: Flight) {
    // Two players: the nearest of those who are after the same one.
    if (this.partner && !this.watching) return this.fighters.filter(o => !o.gone && o.plan !== 'leave' && this.prey(o, this.at ?? s) === s).sort((p, q) => len(sub(p.pos, s.pos)) - len(sub(q.pos, s.pos)))[0] === b;
    return b.id === this.lead || !!this.wingOf(s);
  }
  /** Which of your wingmen this is, as the fighters see them. */
  protected wingOf(s: Flight) { return this.wings.find(w => w.body === s); }
  /** The number a missile at this aircraft carries: 0 for you, and the number of the jet for your wingmen. */
  protected markOf(s: Flight): number { return this.wingOf(s)?.who.mark ?? 0; }
  /** The same number, for a look only. `markOf` may also tell others that a missile is on its way. */
  protected numberFor(s: Flight) { return this.markOf(s); }

  /** Is it flying across your beam, below you? Then its echo looks like the ground's. */
  protected drowned(s: Flight, b: Fighter) { return b.pos.y < s.pos.y && Math.abs(dot(norm(b.vel), norm(sub(b.pos, s.pos)))) < DUEL.hide.across; }
  /** What is unusual about how your radar and your infrared sensor see it. */
  protected echo(s: Flight, b: Fighter): { range?: number; heat?: number } { return this.drowned(s, b) ? { range: DUEL.hide.range } : {}; }
  /** Your radar is locked on this fighter, or guides a missile to it. A missile near its target uses its own radar. */
  lockedOn(b: Fighter) { return this.locks(b) || !!this.partner?.locks.includes(this.numberOf(b)); }
  /** The same for your own radar alone. */
  locks(b: Fighter) {
    if (!this.radar.emits || this.watching) return false;
    const w = this.weapons;
    const n = this.numberOf(b);
    return n === this.selected && w.kind === 'rdr' && w.lock > 0 || w.flying.some(m => !m.spent && !m.wing && m.kind === 'rdr' && m.target === n && len(sub(m.pos, b.pos)) > ACTIVE);
  }
  /** Its number among everything your weapons can be pointed at. */
  protected numberOf(b: Fighter) { return b.id; }
  /** The highest it flies. */
  protected ceiling(_b: Fighter) { return 8000; }
  private glance = 0;
  /** The fighter whose radar follows you, for the warning in the cockpit. */
  private seer: Fighter | null = null;
  /** Its radar has locked on you. */
  held = false;
  watched(s: Flight): Threat | null { return this.seer && !this.seer.gone && !s.onGround ? { ...clockTo(s, this.seer.pos), air: true } : null; }
  /** Five times a second: who knows where you are, and whose radar follows you. A lock is felt as it lasts. */
  protected watch(s: Flight, dt: number) {
    for (const b of this.fighters) b.felt = !b.gone && this.lockedOn(b) ? b.felt + dt : 0;
    this.glance -= dt;
    if (this.glance > 0) return;
    this.glance = 0.2;
    const k = DUEL.silent, w = DUEL.watch, two = this.shadow ? null : this.partner, seers: { b: Fighter; d: number; off: number }[] = [];
    for (const b of this.fighters) {
      if (b.gone) continue;
      const to = sub(s.pos, b.pos), d = len(to) || 1, off = Math.acos(clamp(dot(noseOf(b), scale(to, 1 / d)), -1, 1)), radar = !b.frame.radarLost;
      const heard = this.radar.emits && d <= DUEL.notice, found = !heard && (d < k.eyes || radar && d < k.radar && off < k.cone) && clearLine(b.pos, s.pos);
      if (heard || found) b.knows = this.time + k.keep;
      if (two) {
        const at = sub(two.pos, b.pos), r = len(at) || 1;
        if (two.emits ? r <= DUEL.notice : (r < k.eyes || radar && r < k.radar && dot(noseOf(b), at) / r > Math.cos(k.cone)) && clearLine(b.pos, two.pos)) b.saw = this.time + k.keep;
      }
      if (radar && b.plan === 'attack' && this.prey(b, s) === s && d < w.range && d > w.near && off < w.cone && clearLine(b.pos, s.pos)) seers.push({ b, d, off });
    }
    seers.sort((a, b) => a.d - b.d);
    this.seer = seers[0]?.b ?? null;
    this.held = !!seers[0] && seers[0].d < w.lock && seers[0].off < w.tight;
    // Nobody on your side aims at you.
    if (this.held) this.settle(seers[0].b.id, 'hostile', 'Its radar has locked on you. It is hostile');
  }
  /** Does it know that there is somebody to fight? Your wingman never hides. */
  protected aware(b: Fighter, s: Flight, d: number) { const w = this.wingOf(s); return d <= DUEL.notice && (w ? !w.human || w.emits || this.time < (b.saw ?? 0) : this.radar.emits || this.time < b.knows); }

  /** The fighter that is not after you turns on your wingman when attacked. */
  protected prey(b: Fighter, s: Flight): Flight {
    if (this.shadow) return this.bodyOf(b.after ?? 0, s);
    return this.wings.find(w => !w.human && w.engaged && w.target === this.numberOf(b) && (b.id !== this.lead || w.order === 'cover' && len(sub(w.pos, b.pos)) < DUEL.turnOn))?.body ?? this.either(b, s);
  }
  /** Two players: the nearer one, but nobody changes from one to the other for a few metres. */
  private either(b: Fighter, s: Flight): Flight {
    const p = this.partner;
    if (!p || this.watching || p.body === s) return s;
    const you = !this.sheltered(s), other = !this.sheltered(p.body);
    b.after = (you === other ? len(sub(p.pos, b.pos)) < len(sub(s.pos, b.pos)) * (b.after ? 1.3 : 0.77) : other) ? p.who.mark : 0;
    return b.after ? p.body : s;
  }
  /** The jet with this number. */
  protected bodyOf(mark: number, s: Flight): Flight { return mark ? this.wings.find(w => w.who.mark === mark)?.body ?? s : s; }

  protected whose(c: Credit, helper?: string, mate?: number) { return { wing: ((this.wings.length > 1 || this.wings.some(w => w.human)) && this.wings.find(w => w.who.mark === mate)?.who.name) || 'your wingman', pair: helper ?? this.guests?.squad.name ?? 'our own', post: 'our air defence', gun: 'cannon', missile: 'missile' }[c]; }
  private away(b: Fighter) {
    b.gone = 'left';
    this.link?.lost({ what: 'fighter', i: b.id, how: 'left' });
    if (b.frame.whole) { this.news = 'A fighter has gone home, low on fuel'; this.log.push(this.news); return; }
    this.driven++;
    this.news = this.left ? `Damaged fighter driven off. ${this.left} left` : 'The last fighter has been driven off';
    this.log.push(`Drove off a damaged ${this.sides.type}`);
  }
  /** Too badly hit to stay, hit in several places, or losing the fuel it needs to get home. */
  private crippled(b: Fighter) { return b.frame.crippled || b.spilled > DUEL.spare; }
  private down(b: Fighter, how: 'blast' | 'break' | 'engine') {
    if (b.gone) return;
    b.gone = 'shot';
    this.link?.lost({ what: 'fighter', i: b.id, how, credit: b.credit, by: b.by, mate: b.mate, helper: b.helper });
    this.shot[b.credit]++;
    if (b.credit === 'wing') this.scored(b.mate);
    this.wreck(`fighter${b.id}`, this.flies, b.frame, { pos: b.pos, vel: b.vel, att: banditAttitude(b) }, how, 22);
    this.log.push(`${this.sides.type} shot down by ${this.whose(b.credit, b.helper, b.mate)}`);
    this.news = this.left ? `Fighter shot down. ${this.left} left` : 'Last fighter shot down';
  }
  /** A missile is seen to go off at a fighter, also when that flies on. */
  protected flash(h: Hit) {
    const b = h.by === 'missile' ? this.fighters[h.target] : undefined;
    if (!b || b.gone) return;
    const att = banditAttitude(b), off = inside(att, h.off ?? v3());
    this.blast(add(b.pos, outside(att, h.kind === 'ir' ? b.frame.exhaust(off) ?? off : off)), HOMING.size, b.vel);
  }
  protected wound(h: Hit) {
    if (h.target === this.mate) { this.mistake(h); return; }
    const b = this.fighters[h.target], f = b.frame;
    if (b.gone) return;
    const was = this.crippled(b), att = banditAttitude(b), off = inside(att, h.off ?? v3()), way = inside(att, h.way ?? b.vel);
    b.credit = h.post ? 'post' : h.pair ? 'pair' : h.wing ? 'wing' : h.by;
    if (h.squad) b.helper = h.squad;
    b.mate = h.mate; b.by = h.by;
    const hot = h.kind === 'ir' ? f.exhaust(off) : null, [low, high] = hot ? DUEL.heat : DUEL.shock, worse = h.by === 'gun' ? f.round(off, way, DUEL.round) : f.burst(hot ?? off, DUEL.burst, low + this.roll() * (high - low));
    // What you are told is what it went for.
    if (hot) worse.sort((p, q) => +q.startsWith('engine') - +p.startsWith('engine'));
    if (f.lost) { this.down(b, 'break'); return; }
    if (f.state('engine') === 2 && f.state('engine2') === 2) { this.down(b, 'engine'); return; }
    // A torn tank or a wrecked engine often catches fire, and that ends it a little later.
    if (f.fire === null && worse.some(p => (p === 'fuel' || p === 'engine' || p === 'engine2') && f.state(p) === 2) && this.roll() < 0.6) {
      f.fire = 0;
      b.doom = DUEL.burn[0] + this.roll() * (DUEL.burn[1] - DUEL.burn[0]);
      this.news = 'The fighter is on fire';
      this.log.push(`Set ${this.sides.a} on fire`);
      return;
    }
    if (!was && this.crippled(b)) { this.news = `${SEEN[worse[0]] ?? 'Good hits'}. The fighter is turning for home`; this.log.push(`Damaged ${this.sides.a} badly`); }
    else if (worse.length) this.news = SEEN[worse[0]] ?? '';
  }

  /** It has been warned of a radar missile, and gets away from it if it runs now. */
  private flees(b: Fighter, m: Missile) {
    if (m.kind !== 'rdr' || this.skill.foes < 2) return false;
    const d = sub(b.pos, m.pos), range = len(d);
    if (range > ACTIVE && !this.lockedOn(b)) return false;
    return range > carries(SEEKERS.rdr, len(m.vel), m.age, m.pos.y, b.pos.y, running(dot(b.vel, d) / (range || 1), len(b.vel)));
  }
  /** They turn away from a radar lock. */
  protected get wary() { return this.skill.foes > 1; }
  /** The hardest it turns, in G, and what its load and fuel weigh. */
  protected get strength() { return this.skill.pull; }
  /** The hardest it turns in the last moment before a missile arrives. */
  protected get hardest() { return Math.min(9, this.strength * DUEL.evade.harder); }
  /** Chance that decoys work against this missile, where a mission has more to say about it than the usual. */
  protected fools(_m: Missile, usual: number) { return usual; }
  /** The missile that will reach it first, and in how many seconds. */
  private pursuer(b: Fighter) {
    let first: { m: Missile; range: number; time: number } | null = null;
    for (const m of this.weapons.flying) {
      if (m.spent || m.target !== this.numberOf(b)) continue;
      const d = sub(b.pos, m.pos), range = len(d) || 1, time = range / Math.max(50, dot(sub(m.vel, b.vel), d) / range);
      if (!first || time < first.time) first = { m, range, time };
    }
    return first;
  }
  protected heft(b: Fighter): Heft { return russian(b.missiles, b.fuel); }
  /** The most throttle it gives itself when its prey is this far away. Above 0.95 the afterburner is on. */
  protected power(_b: Fighter, _prey: Flight, _d: number) { return 1; }
  /**
   * Many fights go on at once, so each target has its own turn: at most one missile flies at you, one at Two and one at every other jet, and
   * a rest after a shot counts for that target alone. Without this all fighters share one missile and one rest, which suits two of them.
   */
  protected get apart() { return false; }
  /** From when the next heat seeker, and the next radar missile, may be fired at each target, by its number. */
  private readonly rests = { heat: new Map<number, number>(), radar: new Map<number, number>() };
  private rested(kind: 'heat' | 'radar', mark: number) { return this.time > (this.rests[kind].get(mark) ?? 0); }
  /** Decide what to do, then fly it. */
  protected fly(b: Fighter, s: Flight, dt: number) {
    const to = sub(s.pos, b.pos), d = len(to) || 1, los = scale(to, 1 / d), f = norm(b.vel), speed = len(b.vel);
    const nose = axes(s.att).fwd, hunted = d < 2600 && dot(nose, los) < -0.94 && dot(f, los) < 0.2;
    const chase = this.pursuer(b), chaser = chase?.m, e = DUEL.evade;
    const mine = chaser && !chaser.wing && !chaser.pair && !chaser.post;
    const hurt = this.crippled(b), empty = this.time > this.endurance || this.recalled || this.spent(b);
    // A missile comes before everything else, also on the way home.
    const flees = !!chaser && chaser.age > e.react && this.flees(b, chaser);
    if (chase && !flees && chase.m.age > e.react && chase.range < (chase.m.kind === 'rdr' ? ACTIVE : e.seen)) {
      if (b.plan !== 'dodge') {
        b.plan = 'dodge';
        b.worked = 0;
        // Across its way on the side that takes the shorter turn.
        const in_ = sub(chase.m.pos, b.pos);
        b.side = -in_.z * f.x + in_.x * f.z >= 0 ? 1 : -1;
        if (mine) this.news = `${this.call(b)} is evading your missile`;
      }
    }
    else if (hurt || empty) b.plan = 'leave';
    else if (flees) { if (b.plan !== 'run') { b.plan = 'run'; this.news = `${this.call(b)} is running from your missile`; } }
    else if (this.sheltered(s) || !this.aware(b, s, d)) b.plan = 'patrol';
    else if (this.time < b.across) b.plan = 'across';
    else if (b.felt > DUEL.locked.react && d > DUEL.locked.near && this.time > b.calm && this.wary) {
      b.plan = 'across';
      b.side = -b.side;
      b.across = this.time + DUEL.locked.turn;
      b.calm = b.across + DUEL.locked.rest;
      this.news = `${this.call(b)} has noticed your radar lock and is turning away`;
    }
    else if (this.time > b.until || b.plan === 'patrol' || b.plan === 'dodge' || b.plan === 'across' || b.plan === 'run') {
      const was = b.plan;
      b.plan = hunted && was !== 'break' ? 'break' : speed < 125 || d < 260 || (was === 'break' && hunted) ? 'extend' : this.presses(b, s) ? 'attack' : 'wait';
      if (b.plan !== was) b.side = -b.side;
      b.until = this.time + ({ break: 5, extend: 4 } as Record<string, number>)[b.plan] || this.time + 0.6;
    }

    let want: Vec3, pull = this.strength;
    b.throttle = 1;
    b.brake = false;
    const beside = b.plan === 'patrol' ? this.alongside(b) : null;
    if (beside) {
      const gap = sub(beside.pos, b.pos), far = len(gap), v = len(beside.vel) || 1, pace = v + clamp(dot(gap, beside.vel) / v * 0.05, -40, far > 3000 ? 160 : 60);
      want = norm(add(gap, scale(beside.vel, far > 3000 ? Math.min(far / 300, 20) : 8)));
      b.throttle = clamp(0.5 + (pace - speed) * 0.05, 0, 1);
      b.brake = speed > pace + 25;
      pull = far > 3000 ? 4.5 : 3;
    } else if (b.plan === 'patrol') {
      const hold = this.post(b), c = sub(b.pos, hold), out = Math.hypot(c.x, c.z) || 1, k = clamp((out - 4000) / 4000, -0.6, 1);
      want = v3(-c.x / out * k - c.z / out * (1 - Math.abs(k)), clamp((hold.y + b.id * 300 - b.pos.y) / 2500, -0.25, 0.25), -c.z / out * k + c.x / out * (1 - Math.abs(k)));
      b.throttle = clamp(0.5 + (DUEL.cruise - speed) * 0.03, 0, 1);
      pull = 3;
    } else if (b.plan === 'attack') {
      // Far away cut the corner, in the middle slide in behind, close by point ahead for the cannon.
      const behind = dot(norm(s.vel), los), time = d / (d < GUN.range ? GUN.speed : Math.max(speed, 200));
      const aim = d < DUEL.gun.range * 1.3 ? add(to, scale(sub(s.vel, b.vel), time)) : add(to, scale(s.vel, behind > 0.3 ? 0.2 : Math.min(time * 0.6, 6)));
      want = add(norm(aim), b.wobble);
      if (d < 700 && behind > 0.5) { const over = speed - len(s.vel); b.throttle = clamp(0.6 - (over - 15) * 0.03, 0, 1); b.brake = over > 45; }
    } else if (b.plan === 'wait') {
      // The second one keeps its distance to the side until it is its turn.
      const spot = add(s.pos, add(scale(v3(-los.z, 0, los.x), b.side * 2800), v3(0, 900, 0)));
      want = norm(sub(spot, b.pos));
      b.throttle = 0.75;
      pull = Math.min(pull, 4.5);
    } else if (b.plan === 'across') {
      // Square to your beam and down, where a radar loses it against the ground.
      const by = this.locks(b) ? this.at : this.partner ?? this.at, beam = by ? norm(sub(by.pos, b.pos)) : los;
      want = norm(v3(-beam.z * b.side, b.pos.y > 1500 ? -0.22 : 0, beam.x * b.side));
    } else if (b.plan === 'run') {
      // Straight away from it and a little down, where the air is thick and slows the missile most.
      const away = norm(sub(b.pos, chaser!.pos));
      want = norm(v3(away.x, b.pos.y > 1500 ? -0.12 : 0, away.z));
    } else if (b.plan === 'dodge') {
      b.worked += Math.max(0, b.g - 1) * dt;
      // First across its way, a little away from it and down, which costs it the most speed. At the last moment hard towards it and up, where it has to turn hardest.
      const { m, range, time } = chase!, in_ = norm(sub(m.pos, b.pos)), flat = norm(v3(in_.x, 0, in_.z)), across = v3(-flat.z * b.side, 0, flat.x * b.side), last = time < e.last;
      want = last ? add(add(scale(in_, 0.8), scale(across, 0.4)), v3(0, 0.6, 0)) : add(add(across, scale(flat, -0.45)), v3(0, b.pos.y > 1500 ? -0.5 : -0.05, 0));
      pull = this.hardest;
      // Without the afterburner a heat seeker sees less of it.
      if (m.kind !== 'rdr' && time < e.cold) b.throttle = 0.7;
      if (range < e.flares && this.time > b.flareAt) { b.flareAt = this.time + e.every; this.flare(b.pos, b.vel, v3(-f.z, 0, f.x), b.up); }
      if (time < e.judge && !b.judged.has(m.id)) {
        b.judged.add(m.id);
        // Decoys work only half as well against radar.
        const chance = this.fools(m, this.skill.flare * (m.kind === 'rdr' ? 0.5 : 1) * (e.straight + (1 - e.straight) * Math.min(1, b.worked / e.work)));
        if (this.roll() < chance) {
          // It goes for what fell out behind and below, and not straight on into the aircraft.
          m.target = -1;
          m.vel = scale(norm(sub(sub(b.pos, add(scale(b.up, 60), scale(b.vel, 0.25))), m.pos)), len(m.vel));
          if (mine) this.news = `The missile followed its ${m.kind === 'rdr' ? 'chaff' : 'flares'}`;
        }
      }
    } else if (b.plan === 'break') want = norm(add(scale(los, 0.6), v3(-los.z * b.side, -0.15, los.x * b.side)));
    else if (b.plan === 'extend') want = norm(v3(f.x + b.side * -f.z * 0.25, clamp(-0.12 - (b.pos.y - 5000) * 1e-4, -0.3, 0), f.z + b.side * f.x * 0.25));
    else { const out = norm(v3(this.hold.x, 0, this.hold.z)); want = v3(out.x, clamp((3500 - b.pos.y) / 4000, -0.2, 0.2), out.z); }

    // Nobody gives up a shot for it, or a way out of trouble.
    if (b.plan === 'wait' || b.plan === 'extend' || b.plan === 'attack' && d > DUEL.gun.range * 1.3) want = this.herd(b.pos, norm(want), s);
    // Damage shows in how it flies: a torn wing or weak controls turn less, a dead engine pushes less.
    const f0 = b.frame, wings = Math.max(f0.state('left'), f0.state('right'), f0.state('fuselage')), weak = f0.state('hydraulics');
    pull = Math.min(pull, [9, 5.5, 3.5][wings], [9, 6, 3.5][weak]);
    b.nimble = Math.min([1, 0.7, 0.4][wings], [1, 0.8, 0.5][weak]);
    // As in your jet, a hit engine means no afterburner. The good engine goes without too, because it would push the jet sideways.
    const engines = [f0.state('engine'), f0.state('engine2')];
    if (engines[0] || engines[1]) b.throttle = engines.reduce<number>((n, e) => n + Math.min(b.throttle, DUEL.engine[e]), 0) / 2;

    // Never fly through you: swerve when the paths are about to meet.
    const drift = sub(s.vel, b.vel), when = clamp(-dot(to, drift) / (dot(drift, drift) || 1), 0, 1.6), miss = add(to, scale(drift, when));
    if (when > 0 && len(miss) < 70) { want = add(f, scale(len(miss) > 5 ? norm(miss) : b.up, -0.8)); pull = 7; }
    // The ground outranks everything else. Looking at it is slow work, so do it ten times a second.
    b.look -= dt;
    if (b.look <= 0) { b.look = 0.1; b.climb = climbNeeded(b.pos, b.vel); }
    want = norm(want);
    if (b.pos.y > this.ceiling(b)) want.y = Math.min(want.y, -0.05);
    if (b.climb > want.y * speed || b.climb > b.vel.y + 40) { const y = clamp(b.climb / speed + 0.08, -0.6, 0.85), flat = norm(v3(want.x * 0.4 + f.x, 0, want.z * 0.4 + f.z)), k = Math.sqrt(1 - y * y); want = v3(flat.x * k, y, flat.z * k); pull = 8; }
    b.fuel = Math.max(DUEL.reserve, b.fuel - (b.throttle * DUEL.burns + b.frame.leak) * dt);
    b.load = this.heft(b);
    b.throttle = Math.min(b.throttle, this.power(b, s, d));
    flyTowards(b, want, pull, dt);
  }

  /** Where it would rather fly, on a mission that keeps the fight in one place. `s`: whom it fights. */
  protected herd(_pos: Vec3, want: Vec3, _s?: Flight, /** Or which allies, if one of them asks. */ _g?: object): Vec3 { return want; }
  /** Its exhausts can be seen from every side. */
  protected glows(_s: Flight) { return false; }
  /** How much worse they aim at this one than usual, because their radar hardly holds it. */
  protected blur(_s: Flight) { return 1; }
  /** Do they use the cannon from this side? `to`: from them to it. */
  protected fair(_s: Flight, _to: Vec3) { return true; }
  /** From how far a radar missile reaches whoever carries this number, as a share of the usual. */
  protected faintness(_mark: number) { return 1; }
  /** How far from the nose their helmet sights let them fire a heat seeker, in radians. */
  protected get aside() { return DUEL.missile.aside[this.level]; }
  /** Their trigger discipline: short bursts and few missiles, so there is always time to react. */
  private shoot(b: Fighter, s: Flight, dt: number) {
    const to = sub(s.pos, b.pos), d = len(to), nose = noseOf(b), calm = this.sheltered(s) || b.plan !== 'attack';
    const time = d / GUN.speed, lead = norm(add(add(to, scale(sub(s.vel, b.vel), time)), v3(0, G / 2 * time * time, 0)));
    const g = DUEL.gun, m = DUEL.missile;
    if (!calm && b.burst <= 0 && this.time > b.nextShot && d < g.range && this.fair(s, to) && dot(nose, lead) > Math.cos(g.cone) && clearLine(b.pos, s.pos)) {
      b.burst = g.burst;
      this.settle(b.id, 'hostile', 'It is firing at us. It is hostile');
      b.nextShot = this.time + (g.rest + this.roll() * 1.5) / this.skill.hurt;
      // One aiming error for the whole burst, then a little scatter for each round.
      const e = this.skill.aim * this.blur(s) * 1.6;
      b.wobble = v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e);
    }
    if (b.burst > 0) {
      b.burst -= dt;
      b.owed += dt * g.perSecond;
      while (b.owed >= 1) {
        b.owed--;
        const e = this.skill.aim * this.blur(s), dir = near(nose, norm(add(add(lead, b.wobble), v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e))), g.fixed);
        this.bullets.push({ pos: add(b.pos, scale(nose, 9)), vel: add(b.vel, scale(dir, GUN.speed)), age: 0 });
      }
      if (b.burst <= 0) b.wobble = v3();
    }
    const good = !calm && b.missiles > 0 && !b.frame.radarLost && this.time > b.nextMissile && (!this.apart || this.rested('heat', this.numberFor(s))) && d > m.min && d < m.max && d < m.gamble * carries(AIR, len(b.vel) + 25, 0, b.pos.y, s.pos.y, () => dot(s.vel, to) / d) && dot(nose, scale(to, 1 / d)) > Math.cos(d < m.seen ? this.aside : m.cone)
      // Heat seekers want to see your exhaust, and only one missile flies at a time.
      && (this.glows(s) || dot(norm(s.vel), scale(to, 1 / d)) > -0.2) && !this.missiles.some(x => !x.spent && (this.apart ? x.target === this.numberFor(s) : x.target >= 0)) && clearLine(b.pos, s.pos);
    b.lock = good ? b.lock + dt : 0;
    if (b.lock < m.lock) return;
    b.lock = 0;
    b.missiles--;
    this.settle(b.id, 'hostile', 'It is firing at us. It is hostile');
    if (this.apart) { b.nextMissile = this.time + m.rest; this.rests.heat.set(this.numberFor(s), this.time + m.rest); }
    else for (const o of this.fighters) o.nextMissile = this.time + m.rest;
    this.launchAtYou(add(b.pos, scale(b.up, -1.5)), add(b.vel, scale(nose, 25)), this.markOf(s));
  }

  /** Their radar missiles, on missions where they carry some. */
  protected get radarShots(): Reach | null { return null; }
  /** Radar missiles left under each fighter, how long each has aimed, and when the next one may be fired. */
  readonly darts: number[] = [];
  protected readonly aiming: number[] = [];
  private nextDart = 0;
  /** Whoever comes straight at them gets a radar missile, one at a time. */
  protected dart(s: { pos: Vec3 }, dt: number, mark = 0) {
    const k = this.radarShots;
    if (!k) return;
    const busy = this.missiles.some(m => !m.spent && m.target === mark);
    for (const b of this.fighters) {
      const to = sub(s.pos, b.pos), d = len(to), n = b.id + mark * 100;
      this.darts[b.id] ??= k.each[this.level];
      const good = this.darts[b.id] > 0 && !busy && !b.gone && b.plan !== 'leave' && b.plan !== 'dodge' && !b.frame.radarLost && (mark > 0 || !this.sheltered(s as Flight)) && (this.apart ? this.rested('radar', mark) : this.time > this.nextDart) && d > k.min && d < k.max[this.level] * this.faintness(mark)
        && (mark > 0 || this.radar.emits || this.time < b.knows) && dot(noseOf(b), to) / d > Math.cos(k.cone) && clearLine(b.pos, s.pos);
      this.aiming[n] = good ? (this.aiming[n] ?? 0) + dt : 0;
      if (this.aiming[n] < k.aim) continue;
      this.aiming[n] = 0;
      this.darts[b.id]--;
      if (this.apart) this.rests.radar.set(mark, this.time + k.gap[this.level]); else this.nextDart = this.time + k.gap[this.level];
      this.launchAtYou(add(b.pos, scale(b.up, -2)), add(b.vel, scale(noseOf(b), 25)), mark, SHOT);
      return;
    }
  }
  /** Chaff and a turn across its way work against a radar missile. Heat does not matter. */
  protected fooled(range: number, s: Flight, m?: Missile) {
    if (!m?.own?.by) return super.fooled(range, s, m);
    return range > 4000 ? 0 : (range < 250 ? 0.15 : 0.3) + (Math.abs(dot(norm(s.vel), norm(m.vel))) < 0.4 ? 0.25 : 0);
  }

  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const t = this.threat(s);
    if (t) return `Missile, ${said(t)}, ${(t.range / 1000).toFixed(1)} km. ${escape(t, 'Turn hard and drop flares (H)')}`;
    const behind = this.fighters.find(b => !b.gone && this.prey(b, s) === s && b.plan === 'attack' && len(sub(b.pos, s.pos)) < 2000 && dot(axes(s.att).fwd, norm(sub(b.pos, s.pos))) < -0.5);
    if (behind && !s.onGround) return `Fighter behind you, ${Math.round(len(sub(behind.pos, s.pos)) / 50) * 50} m`;
    return s.onGround ? '' : this.plight;
  }
  /** How to find out who the chosen contact is. */
  protected doubt(s: Flight) {
    const k = this.known[this.selected], b = this.contact(this.selected);
    if (!k || !b || b.gone || k.side !== 'unknown') return '';
    const cam = (this.weapons.load.pod ? IDENTITY.pod : IDENTITY.camera) / 1000, close = `the camera from ${cam} km`;
    if (!this.radar.emits) return `Unknown contact. With the radar silent nobody asks who it is: use ${close}, or your eyes`;
    return k.silent ? `Unknown contact, no answer. Narrow search reads its type from ${IDENTITY.radar * IDENTITY.narrow / 1000} km, ${close}` : len(sub(b.pos, s.pos)) > 90000 || !this.radar.tracks[this.selected] ? 'Unknown contact. Find it on your radar to ask who it is' : 'Unknown contact. Asking who it is';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The sky is clear. Return home and land';
    if (this.phase !== 'defend') return '';
    if (s.onGround) return `${this.left === 1 ? 'A Russian fighter is' : `${this.left} Russian fighters are`} in your airspace. Take off and follow STEER`;
    const w = Math.ceil(this.wait);
    return `Fighters left: ${this.left}. ${this.doubt(s) || 'Shoot them down or drive them off'}${this.twist === 'open' ? `\nAlso: a transport can land if the sky is clear in ${Math.floor(w / 60)}:${String(w % 60).padStart(2, '0')}` : ''}`;
  }

  // Two players: what the first one's computer tells about everybody, and what the second one's makes of it
  /** How everything moves that is flown elsewhere, by name. */
  private readonly ways = new Map<string, Course>();
  protected route(name: string) { let c = this.ways.get(name); if (!c) this.ways.set(name, c = new Course()); return c; }
  /** Where a fighter's lift points, by the last report. */
  private readonly ups: Vec3[] = [];
  /** Where everybody is at this moment. Sent many times a second, so it is short. */
  motions(): Json[] {
    const m = this.ally, you = this.at;
    return [
      this.fighters.map(b => b.gone ? null : [...three(b.pos), ...three(b.vel), ...three(b.up, 3), round(b.g, 1), round(b.throttle, 2), +b.brake, PLANS.indexOf(b.plan), you ? this.numberFor(this.prey(b, you)) : 0]),
      m.gone ? null : [...three(m.pos), ...three(m.vel), round(m.bank, 3)],
    ];
  }
  /** `mark`: what a jet's number on the other computer is here. */
  moved(x: Json[], at: number, late: number, mark: (n: number) => number) {
    const [list, own] = x;
    if (Array.isArray(list)) this.fighters.forEach((b, i) => {
      const n = numbers(list[i], 14);
      if (!n || b.gone) return;
      const was = b.plan;
      this.route(`fighter${i}`).report(vec(n), vec(n, 3), at, late);
      this.ups[i] = vec(n, 6);
      b.g = n[9]; b.throttle = clamp(n[10], 0, 1); b.brake = !!n[11]; b.plan = PLANS[n[12]] ?? 'patrol'; b.after = mark(n[13]);
      if (b.plan === was || b.plan !== 'dodge' && b.plan !== 'run') return;
      const m = this.pursuer(b)?.m;
      if (m && !m.wing && !m.pair && !m.post) this.news = `${this.call(b)} is ${b.plan === 'run' ? 'running from' : 'evading'} your missile`;
    });
    const n = numbers(own, 7);
    if (n && !this.ally.gone) { this.route('ally').report(vec(n), vec(n, 3), at, late); this.ally.bank = n[6]; }
  }
  /** Everybody flies on as last reported. */
  protected carryOn(dt: number) {
    for (const b of this.fighters) {
      const c = this.ways.get(`fighter${b.id}`);
      if (b.gone || !c) continue;
      Object.assign(b, c.step(dt));
      const f = norm(b.vel), k = 1 - Math.exp(-dt / 0.08), want = this.ups[b.id], u = add(scale(b.up, 1 - k), scale(want, k)), flat = sub(u, scale(f, dot(u, f)));
      if (len(flat) > 1e-3) b.up = norm(flat);
      this.stream(`fighter${b.id}`, b.frame, b.pos, banditAttitude(b), dt);
      if (b.frame.fire !== null) b.frame.fire += dt;
    }
    const c = this.ways.get('ally');
    if (c && !this.ally.gone) { Object.assign(this.ally, c.step(dt)); this.stream('ally', this.ally.frame, this.ally.pos, fighterAttitude(this.ally), dt); }
  }

  /** What changes only now and then, by name. Only what is new is sent. */
  facts(): Shared {
    const all: Shared = new Map();
    all.set('mission', [this.phase === 'done' ? 'home' : this.phase, this.twist, Math.round(this.wait), this.failure, this.lead]);
    this.fighters.forEach((b, i) => { all.set(`fighter${i}`, packFrame(b.frame)); all.set(`stock${i}`, [b.missiles, Math.round(b.fuel / 100) * 100, Math.round(b.spilled / 50) * 50, this.darts[i] ?? -1]); });
    all.set('ally', [this.ally.gone, packFrame(this.ally.frame)]);
    return all;
  }
  /** What the pilots know about the contacts. Both tell each other. */
  knowledge(): Json { return this.known.map(k => SIDES.indexOf(k.side) + (k.named ? 10 : 0)); }
  learn(x: Json) {
    const n = numbers(x, this.known.length);
    n?.forEach((v, i) => {
      const k = this.known[i], side = SIDES[v % 10] ?? 'unknown', named = k.named;
      if (side !== 'unknown') this.settle(i, side, '');
      k.named = named || v >= 10;
    });
  }
  fact(name: string, x: Json) {
    if (!Array.isArray(x)) return;
    const [, kind, no] = /^([a-z]+)(\d*)$/.exec(name) ?? [], b = this.fighters[Number(no || -1)];
    if (kind === 'fighter' && b) wearFrame(b.frame, x);
    else if (kind === 'stock' && b) { const n = numbers(x, 4); if (n) { [b.missiles, b.fuel, b.spilled] = n; if (n[3] >= 0) this.darts[b.id] = n[3]; } }
    else if (kind === 'ally') { wearFrame(this.ally.frame, x[1]); if (x[0] === 'left') this.ally.gone = 'left'; }
    else if (kind === 'mission') {
      const phase = word(x[0], PHASES), was = this.phase;
      this.twist = word(x[1], TWISTS);
      if (typeof x[2] === 'number') this.wait = x[2];
      if (typeof x[4] === 'number' && this.fighters[x[4]]) this.lead = x[4];
      if (was !== 'defend' || phase === 'defend') return;
      this.phase = phase;
      if (phase === 'home') this.known[this.mate].side = 'friend'; else this.failure ||= typeof x[3] === 'string' ? x[3].slice(0, 200) : '';
    }
  }
  /** Somebody was shot down or has left. The same happens here, with the marks already turned round. */
  lostElsewhere(l: Loss) {
    if (l.what === 'ally') { this.guilt = l.credit === 'wing' ? l.mate ?? 1 : 0; this.lose(); return; }
    const b = l.what === 'fighter' && this.fighters[l.i];
    if (!b || b.gone) return;
    if (l.how === 'left') { this.away(b); return; }
    Object.assign(b, { credit: word(l.credit, CREDITS), mate: l.mate, helper: l.helper });
    this.down(b, l.how === 'break' || l.how === 'engine' ? l.how : 'blast');
  }
  /** Something the other player's weapons did. What it says on the way is for that player. */
  hitElsewhere(h: Hit): string {
    const t = this.contact(h.target);
    if (!t || t.gone || this.phase !== 'defend' && this.phase !== 'home') return '';
    const was = this.news;
    this.news = '';
    this.wound({ ...h, pos: { ...t.pos } });
    const told = this.news;
    this.news = told || was;
    return told;
  }
  /** The line is gone: from now on this computer flies everybody, from where they are. */
  inherit() {
    const led = this.shadow;
    this.link = null;
    for (const m of [...this.weapons.flying, ...this.weapons.bullets]) delete m.far;
    if (led) for (const b of this.fighters) { b.doom = (b.frame.fire ?? 0) + 6; b.nextMissile = this.time + 8; }
  }
  /** Your jet is lost, but the other player fights on. */
  bailOut(s: Flight) {
    this.watching = true;
    this.weapons.cease();
    for (const m of this.missiles) if (m.target === 0) m.target = -1;
    const { fwd } = axes(s.att), high = s.pos.y - Math.max(0, clearGround(s.pos));
    if (high > 30) this.wreck('you', 'gripen', this.damage, { pos: s.pos, vel: scale(fwd, 180), att: s.att }, 'break', 20); else this.blast(s.pos, 24);
    this.chutes.set(0, add(s.pos, v3(0, 25, 0)));
  }
}
