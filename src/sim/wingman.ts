import type { Part } from './airframe';
import { gripenHung, laden } from './burden';
import { Damage, NAME } from './damage';
import { Engine } from './engine';
import { type Ease, type Fighter, type Mover, beside, fighterAttitude, steerFighter } from './fighter';
import { type Flight, G, GEAR_HEIGHT, axes, createFlight, fuelFlow } from './flight';
import { TANK } from './fuel';
import { Landing } from './landing';
import { type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import type { Radio } from './radio';
import { type Carry, type Store, hung } from './loadout';
import { eased, endure, fresh } from './strain';
import { linedUp } from './parking';
import { SHELTERS } from './shelter';
import { Taxi } from './taxi';
import { AIRFIELD, FIELD, base, groundHeight, hash2 } from './terrain';
import { type Bullet, GUN, type Missile, SEEKERS, type Target, bombReach, muzzle } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** How high a jet stands where this one stands. */
const groundLevel = (s: Flight) => s.onGround ? s.pos.y : base.elevation + GEAR_HEIGHT;
export const WING = {
  /** Heat seekers, where a mission says nothing else. */ missiles: 2, /** Metres from which Two would rather use a radar missile, and the share of its reach at which Two fires it, about 8 km: from further away most fighters get away. */ close: 5000, radar: 0.27, /** How much sooner a radar is attacked that Two has a hunter for. */ hunter: 0.15, speed: 250, /** The fastest on the way back to you, unless you are faster yourself. */ haste: 320, lock: 2.2, cone: 0.35, reach: 5, orbit: 1700, dodge: 0.55, rest: 4, /** Metres above the target from which Two drops bombs. */ drop: 1800,
  /** What enemy fire does: one round to the part it meets, and a missile spread over what is near and, more or less hard, on the fuselage. */
  round: 0.2, burst: 2, shock: [0.2, 1],
  /** Two never burns the last of the fuel. */ reserve: 500,
  /** Kilograms of fuel Two can lose before going home, seconds until a fire is out or has won, and how often it wins: one in three. */
  spare: 400, /** Metres from you beyond which Two lets an attacker go. */ leash: 14000, /** How near an attacker must be before Two leaves your side for it. */ guard: 11000, fire: 8, burns: 0.2,
};

/** Two's cannon, for cruise missiles once the rails are empty. Two flies in behind one, `behind` metres back and as low as it is, and never lower than `floor` metres above the ground. */
export const CANNON = { /** Opens fire from here, with the nose this near to the lead, in radians. */ range: 800, cone: 0.05, /** How far a round may leave the nose. */ fixed: 0.026, /** Aiming error in radians. */ aim: 0.019, /** Seconds of a burst, and between two. */ burst: 0.6, rest: 1.6, behind: 400, floor: 60, /** Metres a second on the way there. */ dash: 320, /** Twice the braking Two counts on when it comes in behind, in m/s². */ brake: 8 };

/** The same cannon against what stands on the ground or flies slower than `slow`. Two dives at them from `height` metres above, turns in from `from` metres away at least, fires between `range` and `stop`, then pulls up and flies out for `out` seconds. */
export const STRAFE = { height: 450, from: 2600, range: 1250, stop: 650, /** Metres above the ground at least, and how many seconds ahead Two looks for that in the dive. */ floor: 40, ahead: 2.5, speed: 190, cone: 0.04, aim: 0.007, burst: 0.8, out: 11, slow: 90 };

/** Something is there, but nothing on board is made for it. */
const UNFIT = 'I have nothing left that fits those targets';
/** Is this weapon made for this target? */
const made = (w: Store, t: Target) => { const h = SEEKERS[w].hits; return h === 'air' ? !t.is : h === 'radar' ? !!t.emits : h === 'ship' ? t.is === 'ship' : !!t.is; };

/** Taking off beside you: how far beside you and behind you Two stands, how fast you roll before Two does, seconds Two takes to react, metres a second gained each second, the speed at which the nose comes up, and the metres of climb in which the gear comes in. */
export const PAIRED = { beside: 15, back: 7, begins: 1.5, reacts: 0.4, push: 13, lift: 80, gear: 45, /** Low beside you: metres above the ground at least, how hard Two turns there, in metres a second squared, and how far from the field the takeoff is over. */ floor: 45, turn: 40, out: 7000 };

/** How fast Two's turns build up and fade, in m/s² each second. */
const TURNING = { onset: 90, release: 180 };

/** Who sits in it: the name, the voice on the radio, the number that enemy missiles at this jet carry, and on which side of you it flies. */
export interface Crew { name: 'Two' | 'Three' | 'Lead'; voice: 'TWO' | 'THREE' | 'LEAD'; mark: number; side: -1 | 1; /** Its shelter, by its place south of the runway's middle, if not the one that goes with its number. */ berth?: number }
export const TWO: Crew = { name: 'Two', voice: 'TWO', mark: 1, side: -1 }, THREE: Crew = { name: 'Three', voice: 'THREE', mark: 2, side: 1 };

/** What you can tell Two to do: fire at will, attack one target, look at it, keep the enemy off you, wait, come back to your wing, or go home. */
export type Order = 'attack' | 'target' | 'look' | 'cover' | 'hold' | 'join' | 'home';
/** Something Two can fly up to and recognise. */
export interface Look {
  /** Where it is, or null once it is gone. */ spot(): Mover | null;
  /** Nobody has recognised it yet. */ open(): boolean;
  /** How near Two must be, and for how many seconds. */ near: number; time: number;
  /** On the ground, so Two flies over it and not beside it. */ ground?: boolean;
  /** Not something to recognise but a place to watch: what Two says when it sets off and when that is over, and what it is doing now. */ words?: { goes: string; over: string; doing(): string };
  /** Two has recognised it. Returns what Two says, if the mission does not say it already. */ seen(): string;
}
/** What Two has to know to carry out an order about your target. */
export interface Brief { hunt: Hunt | null; /** Your target, or -1. */ mark: number; look: Look | null }

/** What the wingman needs to know about a mission with weapons. */
export interface Hunt {
  /** This one target, if Two can attack it on your word, also where Two would not choose it freely. */ one(i: number): Target | null;
  /** Who is attacking you now. */ menaces(s: Flight): number[];
  /** Two chooses this one for its cannon when it attacks at will. On your word it uses the cannon on anything that is not `tough`. */ gun?(i: number): boolean; /** What the cannon is for, if not cruise missiles. */ soft?: string; /** So hard that cannon rounds bounce off. */ tough?(i: number): boolean; /** Which way this one faces, if the cannon only hurts it from behind. */ rear?(i: number): number | null; /** Rounds in the air, Two's among them. */ rounds: Bullet[];
  targets: (Target | null)[]; yours: number; /** What your other wingman is going for. */ taken?: number[];
  /** Lower comes first. */
  worth(i: number): number;
  /** What Two says when there is nothing to attack yet. */ none?: string; flying: Missile[]; /** What each wingman carries on this mission. */ carries: Carry;
  /** Is it certain that this one is an enemy? */ certain(i: number): boolean;
}

/**
 * Your wingman, "Two", in a second Gripen, who follows the orders above. Where there is much to do, "Three" flies on your other side by the same rules.
 * What Two carries depends on the mission, see WING_LOADS, and nobody rearms Two on the way. For what none of that fits the cannon is left, against cruise missiles and, where the mission allows it, soft vehicles. On your word Two uses it on anything that it can hurt. Two's jet breaks part by part like yours: light damage makes it slower or lose fuel,
 * serious damage sends Two home, and a broken wing or fuselage or a fire that wins ends its flight. Two always ejects in time.
 */
export class Wingman implements Fighter {
  pos: Vec3; vel: Vec3; bank = 0;
  /** The same aircraft in the form everyone else aims at. */
  readonly body: Flight = createFlight('air');
  order: Order = 'join';
  /** What still hangs under the jet. */
  private racks: Carry = {};
  /** The mission has said what to carry. */
  private loaded = false;
  /** Everything together. Setting it takes from the last kind first. */
  get missiles() { return Object.values(this.racks).reduce((a, b) => a + b, 0); }
  set missiles(n: number) {
    const kinds = Object.keys(this.racks) as Store[];
    let over = this.missiles - n;
    if (over < 0) { const w = kinds[0] ?? 'ir'; this.racks[w] = (this.racks[w] ?? 0) - over; return; }
    for (const w of kinds.reverse()) { const off = Math.min(over, this.racks[w]!); this.racks[w]! -= off; over -= off; }
  }
  /** What is left, kind by kind. */
  get left(): Carry { return { ...this.racks }; }
  /** The ground crew hangs this under the jet. */
  load(c: Carry) { if (this.armed) this.racks = { ...c }; this.loaded = true; }
  /** Rounds in the cannon. */ rounds: number;
  private kind: Store = 'ir';
  readonly damage = new Damage();
  /** Too badly hit to go on. */
  hurt = false;
  /** The jet is lost and Two has ejected. */
  down = false;
  /** This fire will not go out. */
  private doomed = false;
  private spilled = 0;
  target = -1;
  kills = 0;
  private lock = 0;
  private extend = 0;
  private rest = 0;
  private shot: { missile: Missile; kills: number } | null = null;
  private fired = 0;
  private joined = false;
  private evading: Missile | null = null;
  private look: Look | null = null;
  /** Taking off with you: on the runway, or in the air until Two is on your wing. */
  private start: 'taxi' | 'stand' | 'roll' | 'climb' | null = null;
  /** The way from its shelter to the runway. */
  taxi: Taxi | null = null;
  /** How far the doors of its shelter are open. */
  door = 0;
  /** Its own shelter. */
  get berth() { return this.who.berth ?? SHELTERS[SHELTERS.length - 1 - this.who.mark]; }
  /** Begin in its shelter, behind you. */
  shelter() { this.taxi = new Taxi(this, this.berth, this.who.mark, this.who.side, t => this.radio.say(this.who.voice, t, false, 0)); this.start = 'taxi'; this.way = v3(0, 0, -1); this.mirror(); }
  private delay = 0;
  private pitch = 0;
  private looked = 0;
  /** Where Two waits. */
  private anchor = v3();
  /** Two tires under G as you do, and eases off before fainting. */
  private readonly strain = fresh();
  /** Its engine and wing, by the same numbers as yours. */
  readonly engine = new Engine();
  /** A turn builds up and ends over time, as fast as with the other jets. */
  private readonly turning: Ease = { now: v3(), onset: TURNING.onset, release: TURNING.release };

  constructor(private radio: Radio, readonly armed: boolean, /** Kilograms on board: Two fills up as you do. */ public fuel = TANK.normal, readonly who = TWO) {
    if (armed) this.racks = { ir: WING.missiles };
    this.rounds = armed ? GUN.rounds : 0;
    this.pos = v3(-who.side * WING.orbit, FIELD.elevation + this.stack, 0);
    this.vel = v3(0, 0, -who.side * 160);
    this.mirror();
  }
  /** Metres above the airfield at which this one circles, so that two never meet there. */
  private get stack() { return 600 + 300 * this.who.mark; }
  private mirror() { Object.assign(this.body, { pos: { ...this.pos }, vel: { ...this.vel }, att: this.att, onGround: this.grounded }); }

  /** Flown on another computer, so nothing that happens here moves or hurts it. See partner.ts. */
  get remote() { return false; }
  /** Another player sits in it. */
  readonly human: boolean = false;
  /** Its radar is on, and the fighters that feel the lock of it. Only another player's radar matters to them. */
  emits = true;
  locks: number[] = [];
  /** Go on from here: somebody else has flown this jet until now. */
  takeOver(pos: Vec3, vel: Vec3, bank: number) { this.pos = { ...pos }; this.vel = { ...vel }; this.bank = bank; this.mirror(); }

  /** Stand on the runway beside a jet that is about to take off. */
  park(s: Flight) {
    const { fwd } = axes(s.att), dir = norm(v3(fwd.x, 0, fwd.z)), right = v3(-dir.z, 0, dir.x);
    this.pos = add(s.pos, add(scale(right, this.who.side * PAIRED.beside), scale(dir, -PAIRED.back)));
    this.pos.y = groundLevel(s);
    this.way = dir;
    this.vel = scale(dir, 0.01);
    this.start = 'stand';
    this.taxi = null;
    this.delay = PAIRED.reacts;
    this.mirror();
  }
  private way = v3(0, 0, -1);
  /** How high the runway was. */
  private lifted = 0;
  /** The landing at home, from the wait over the field on. */
  landing: Landing | null = null;
  /** The mission is over and you are on the ground: time to come down too. */
  private recalled = false;
  /** The runway at home can be used. */
  open = true;
  /** Down for good, on the runway or already parked. */
  get landed() { return !!this.landing?.down; }
  /** In the air and well enough to look around for you. */
  get watches() { return !this.hurt && !this.landed; }
  /** Its afterburner is lit. */
  get thrusts() { return this.start === 'roll' ? len(this.vel) > 5 : !this.grounded && !this.landing?.steers && this.engine.burning; }
  /** You are down and nothing is left to do. If you take off again, whoever is still in the air comes back to you. */
  recall(on: boolean) {
    if (on === this.recalled || this.down) return;
    this.recalled = on;
    if (on && !this.landed && this.order !== 'home') this.join();
  }
  /** Still standing or rolling on the runway, or on the ground again. */
  get grounded() { return this.start === 'taxi' || this.start === 'stand' || this.start === 'roll' || this.landed; }
  /** Off the ground with you, on the way to your wing. */
  get climbing() { return this.start === 'climb'; }
  /** Where the landing gear is, from 0 (in) to 1 (out). */
  get gear() { return this.grounded ? 1 : this.start === 'climb' ? this.tucked : this.landing?.gear ?? 0; }
  /** The gear once off the ground: it only goes in, also where the ground falls away again. */
  private tucked = 1;
  get att() { return this.landing?.steers ? this.landing.att(this) : this.start === 'taxi' ? fromHeadingPitch(this.taxi!.heading, 0) : this.start && this.start !== 'climb' ? fromHeadingPitch(Math.atan2(this.way.x, -this.way.z), this.pitch) : fighterAttitude(this); }
  /** Down the runway beside you: Two rolls when you do, stays a little behind, and stops if you stop. An order sends Two off at once. */
  private takeoff(s: Flight, dt: number) {
    const ordered = this.order !== 'join', v = len(this.vel), yours = s.onGround ? len(s.vel) : Infinity;
    if (yours > PAIRED.begins || ordered) this.delay -= dt;
    if (this.start === 'stand' && this.delay <= 0) this.start = 'roll';
    if (this.start !== 'roll') return;
    const gap = dot(sub(s.pos, this.pos), this.way) - PAIRED.back, stops = !ordered && s.onGround && yours < 1 && v < PAIRED.lift * 0.7;
    const want = stops ? 0 : ordered || !s.onGround ? Infinity : Math.max(0, yours + (yours < 5 ? Math.min(gap * 0.6, Math.sqrt(8 * Math.max(0, gap))) : gap * 0.6));
    const speed = Math.max(0.01, v + clamp((want - v) * 4, -5, PAIRED.push) * dt);
    this.pitch = clamp(this.pitch + (speed > PAIRED.lift - 8 && (ordered || !s.onGround) ? 0.12 : -0.12) * dt, 0, 0.17);
    this.vel = scale(this.way, speed);
    this.pos = add(this.pos, scale(this.vel, dt));
    if (stops && speed <= 0.02) { this.start = 'stand'; this.delay = PAIRED.reacts; }
    // Never into the air before you, unless ordered or far too fast to stay down.
    if (speed < PAIRED.lift + 5 || s.onGround && !ordered && speed < PAIRED.lift + 75) return;
    this.start = 'climb';
    Object.assign(this.engine, { power: 1, burning: true });
    this.tucked = 1;
    this.lifted = this.pos.y;
    this.vel = v3(this.way.x * speed, 2, this.way.z * speed);
  }

  /** Not out of rounds: does the cannon do for this one, if nothing better is left? For your own target it does wherever it can hurt it. */
  private guns(h: Hunt | null, i: number, yours = false) { return this.rounds > 0 && !!h && (yours ? !!h.one(i) && !h.tough?.(i) : !!h.gun?.(i)); }
  /** The best of what is left for this target, or nothing. */
  private fit(h: Hunt, t: Target | null, i: number): Store | null {
    if (!t) return null;
    const has = (w: Store) => !!this.racks[w] && made(w, t);
    // From far away the radar missile, close in the heat seeker.
    if (!t.is) { const far = has('rdr') && h.certain(i) && len(sub(t.pos, this.pos)) > WING.close; return far || !has('ir') ? has('rdr') ? 'rdr' : null : 'ir'; }
    return (['arm', 'asm', 'ag', 'gbu'] as const).find(has) ?? null;
  }
  /** Something is there that Two can attack with what is left. */
  able(h: Hunt | null) { return !!h?.targets.some((t, i) => t && (this.fit(h, t, i) || this.guns(h, i))); }
  /** The same for one target. */
  takes(h: Hunt | null, i: number) { const t = h?.one(i); return !!t && (!!this.fit(h!, t, i) || this.guns(h!, i, true)); }
  /** Nothing but the cannon fits what this order is about. */
  private bare(h: Hunt | null, mark = -1) { return !!h && (mark < 0 ? !h.targets.some((t, i) => this.fit(h, t, i)) : !this.fit(h, h.one(mark), mark)); }
  /** What Two says without missiles. */
  private empty(h: Hunt | null, more = '') { return ['My rails are empty', this.rounds > 0 && h?.gun ? `I keep the cannon for ${h.soft ?? 'cruise missiles'}` : '', more].filter(Boolean).join('. '); }

  /** The one key: attack, or come back. */
  command(any: boolean, none = 'Nothing left to attack. Staying with you', after = false, hunt: Hunt | null = null) {
    const say = (t: string) => this.radio.say(this.who.voice, t, !after, 1);
    if (this.landed) return;
    if (this.hurt) say('Sorry, I am out of this one');
    else if (!this.armed) say('We are unarmed on this one. Staying on your wing');
    else if (this.order === 'attack') { this.join(); say('Breaking off, coming back to you'); }
    else if (!this.missiles && !this.able(hunt)) say(this.empty(hunt, 'Staying with you'));
    else if (!any) say(none);
    else if (hunt?.targets.some(Boolean) && !this.able(hunt)) say(`${UNFIT}. Staying with you`);
    else { this.join(); this.order = 'attack'; say(`${this.who.name} is attacking${this.bare(hunt) ? ' with the cannon' : ''}`); }
  }
  private join() { this.gunning = null; this.order = 'join'; this.target = -1; this.lock = 0; this.look = null; }
  /** Fighting, or close to something that shoots. On your wing, waiting or going home Two keeps out of it. */
  get engaged() { return !this.hurt && !this.landed && (this.order === 'attack' || this.order === 'target' || this.order === 'look' || this.order === 'cover' && this.target >= 0); }
  /** What Two is doing, in a few words. */
  get doing() {
    if (this.down) return 'Shot down, pilot is safe';
    if (this.landing) return this.landing.words;
    if (this.taxi) return this.taxi.words;
    if (this.hurt) return 'Damaged, going home';
    if (this.order === 'look' && this.look?.words) return this.look.words.doing();
    return { attack: 'Attacking', target: this.look ? 'Looking at your target' : 'Attacking your target', look: 'Looking at your target', cover: this.target >= 0 ? 'Fighting off your attacker' : 'Protecting you', hold: 'Waiting', join: 'On your wing', home: 'Going home' }[this.order];
  }

  /** Lead has left the jet: circle here, without a word. */
  wait() { if (this.hurt || this.landed) return; this.join(); this.order = 'hold'; this.anchor = { ...this.pos }; }
  /** One order from the menu. */
  tell(order: Order, { hunt, mark, look }: Brief, /** Somebody else has just answered: do not talk over that. */ after = false) {
    const say = (t: string) => this.radio.say(this.who.voice, t, !after, 1), armed = order === 'attack' || order === 'target' || order === 'cover';
    if (this.down || this.landed) return;
    if (this.hurt) { say('Sorry, I am out of this one'); return; }
    if (armed && !this.armed) { say('We are unarmed on this one. Staying on your wing'); return; }
    if (armed && !this.missiles && !(order === 'target' && this.rounds > 0 && mark >= 0) && !(order === 'attack' && this.able(hunt) || order === 'target' && this.takes(hunt, mark))) { say(this.empty(hunt, 'I cannot do that')); return; }
    if (order === 'attack' && !hunt?.targets.some(Boolean)) { say(hunt?.none ?? 'Nothing left to attack. Staying with you'); return; }
    if (order === 'attack' && !this.able(hunt)) { say(`${UNFIT}. Staying with you`); return; }
    if (order === 'target' && !look && !this.takes(hunt, mark)) { say(hunt?.one(mark) && hunt.tough?.(mark) ? 'I need a missile or a bomb for that one, and I have none left' : hunt?.one(mark) ? 'I cannot attack that one' : 'I have no contact with that one'); return; }
    if (order === 'look' && !look) { say('There is nothing to identify there'); return; }
    this.join();
    this.order = order;
    this.looked = 0;
    if (order === 'target') { this.target = look ? -1 : mark; this.mark = mark; }
    if (order === 'target' || order === 'look') this.look = look;
    if (order === 'hold') this.anchor = { ...this.pos };
    say({ attack: `${this.who.name} is attacking${this.bare(hunt) ? ' with the cannon' : ''}`, target: look ? 'Going for your target. I look at it before I fire' : `Going for your target${order === 'target' && this.bare(hunt, mark) ? ' with the cannon' : ''}`, look: look?.words?.goes ?? 'Going to take a look', cover: 'I keep them off you', hold: 'Waiting here', join: 'Coming back to you', home: 'Understood, going home. Good luck' }[order]);
  }
  private mark = -1;

  /** Enemy fire has damaged these parts. `chance` decides whether something burns. */
  hit(worse: Part[], chance: number) {
    if (this.down || this.landed) return;
    const d = this.damage, p = worse[0], was = d.fire;
    d.report(worse, chance);
    // `report` lets things burn below 0.6, so this is a third of all fires.
    if (was === null && d.fire !== null) this.doomed = chance < WING.burns;
    if (d.lost) { this.eject(); return; }
    if (this.hurt) return;
    if (d.crippled) this.home(d.fire !== null ? 'I am on fire' : `I am hit, ${NAME[d.faults[0]]} ${d.state(d.faults[0]) === 2 ? 'badly damaged' : 'and more damaged'}`);
    else if (!p) this.radio.say(this.who.voice, 'I am taking hits', true);
    else this.radio.say(this.who.voice, `${NAME[p][0].toUpperCase() + NAME[p].slice(1)} hit${d.leak ? ', losing fuel' : ''}. I can go on`, true);
  }
  private eject() { this.hurt = this.down = true; this.landing = null; this.join(); this.evading = null; this.radio.say(this.who.voice, 'I am going down. Ejecting', true); this.radio.say('GROUND', `${this.who.name} is out and has a good parachute. Rescue is on its way`, false, 60); }
  private home(why: string) { this.hurt = true; this.join(); this.radio.say(this.who.voice, `${why}. Still flying, going home`, true); }
  /** Leaks and fire. Two knows how to put one out. */
  private suffer(dt: number) {
    const d = this.damage;
    if (d.fire !== null && (d.fire += dt) > WING.fire) { if (this.doomed) { this.eject(); return; } d.fire = null; this.radio.say(this.who.voice, 'My fire is out'); }
    this.spilled += d.leak * dt;
    this.fuel = Math.max(WING.reserve, this.fuel - (d.leak + fuelFlow(this.engine.power, this.engine.burning)) * dt);
    this.engine.set(this.hung, d.state('engine'));
    if (!this.hurt && this.spilled > WING.spare) this.home('I have lost too much fuel');
  }
  /** What its load and fuel do to it. */
  private get hung() { return gripenHung(hung(this.racks), this.fuel); }
  /** What the damage, the missiles and the fuel leave of Two's turns and top speed. */
  private get limits(): [number, number] {
    const d = this.damage, frame = Math.max(d.state('left'), d.state('right'), d.state('hydraulics'), d.state('fuselage'));
    return laden(this.hung, [88, 66, 44][frame], d.fire !== null ? 200 : [420, 240, 180][d.state('engine')]);
  }
  /** Break away from this missile. */
  evade(m: Missile) { if (!this.landed && this.evading !== m) { this.evading = m; this.radio.say(this.who.voice, 'Missile on me, breaking', true, 5); } }

  step(s: Flight, hunt: Hunt | null, clear: { who: Mover; radius: number }[], dt: number) {
    const near = [{ who: s as Mover, radius: 32 }, ...clear];
    if (this.down) return;
    if (this.landed) { this.land(near, dt); this.mirror(); return; }
    if (this.start === 'taxi') {
      // Three rolls behind Two, and Two behind you. On the runway Three waits until Two has found its place.
      const two = clear.find(({ who }) => who instanceof Wingman && !who.landed && who.who.mark < this.who.mark)?.who as Wingman | undefined;
      // Another player in Two's place does not hold Three up once you are in the air.
      const ahead = two && !(two.human && !s.onGround) ? [s, two] : [s], waits = ahead.includes(two!) && (two!.human ? two!.grounded && !linedUp(two!.body) : !!two!.taxi && !two!.taxi.aside);
      if (this.taxi!.step(this, s, ahead, near.map(n => n.who), waits, this.door, dt)) { this.start = len(this.vel) > 0.5 ? 'roll' : 'stand'; this.taxi = null; this.delay = PAIRED.reacts; }
      this.mirror(); return;
    }
    if (this.grounded) { this.takeoff(s, dt); this.mirror(); return; }
    this.suffer(dt);
    if (this.down) return;
    if (hunt && !this.loaded) { const n = this.missiles; this.load(hunt.carries); if (n < WING.missiles) this.missiles = n; }
    if (this.evading && (this.evading.spent || this.evading.target !== this.who.mark)) this.evading = null;
    if (this.shot?.missile.spent) {
      this.radio.say(this.who.voice, this.kills > this.shot.kills ? 'Good hit, target destroyed' : 'Missed', false, 3);
      this.shot = null;
      if (!this.missiles && this.order === 'attack' && this.able(hunt)) { this.target = -1; this.radio.say(this.who.voice, 'My rails are empty. Going on with the cannon'); }
      else if (!this.missiles && (this.order === 'attack' || this.order === 'target' && !this.takes(hunt, this.target) || this.order === 'cover')) { this.join(); this.radio.say(this.who.voice, this.empty(hunt, 'Coming back to you')); }
    }
    const here = this.pos;
    // Whatever comes up now goes before the landing.
    if (this.landing && (this.evading || !this.returns)) this.landing = null;
    if (this.evading) {
      const away = norm(sub(this.pos, this.evading.pos));
      this.go(norm(v3(-away.z, -0.25, away.x)), 300, near, dt);
    } else if (this.look) this.approach(this.look, hunt, near, dt);
    else if (this.order === 'cover' && hunt) this.protect(s, hunt, near, dt);
    else if ((this.order === 'attack' || this.order === 'target') && hunt) this.attack(hunt, near, dt);
    else if (this.order === 'hold') this.circle(this.anchor, WING.orbit, near, dt);
    else this.follow(s, near, dt);
    // An order has just ended: straight on for this moment, not standing still in the air.
    if (this.pos === here) this.go(norm(this.vel), len(this.vel), near, dt);
    this.mirror();
  }
  /** Fly in a direction at a speed. */
  private go(dir: Vec3, speed: number, near: { who: Mover; radius: number }[], dt: number, floor?: number, ahead?: number) { this.steer(this.pos, scale(dir, speed), near, dt, floor, ahead); }
  /** Reach a moving spot, turning in an arc whenever that means going back the other way. */
  private steer(slot: Vec3, slotVel: Vec3, near: { who: Mover; radius: number }[], dt: number, floor?: number, ahead?: number) {
    const { x, y, z } = this.vel, [pull, top] = this.limits;
    steerFighter(this, slot, slotVel, near, dt, [eased(this.strain, pull / G) * G, Math.min(top, Math.max(WING.haste, len(slotVel) + 30)), floor, ahead, this.turning, this.engine]);
    endure(this.strain, Math.hypot(this.vel.x - x, this.vel.y - y + G * dt, this.vel.z - z) / dt / G, dt);
  }

  /** Round and round a place, at its height or safely above the ground. */
  private circle(at: Vec3, r: number, near: { who: Mover; radius: number }[], dt: number) {
    const x = this.pos.x - at.x, z = this.pos.z - at.z, c = Math.hypot(x, z) || 1, a = Math.atan2(x, -z) + (c < r * 2 ? 0.35 : 0), px = at.x + Math.sin(a) * r, pz = at.z - Math.cos(a) * r;
    this.go(norm(sub(v3(px, Math.max(at.y, groundHeight(px, pz) + 600, groundHeight(this.pos.x, this.pos.z) + 600), pz), this.pos)), c > 6000 ? 260 : 180, near, dt);
  }

  /** Fly up to something until it is recognised. If the order was to attack it, that comes next. */
  private approach(l: Look, h: Hunt | null, near: { who: Mover; radius: number }[], dt: number) {
    const t = l.spot(), say = (text: string) => this.radio.say(this.who.voice, text);
    if (!t) { this.join(); say('It is gone. Coming back to you'); return; }
    if (!l.open()) {
      const go = this.order === 'target', over = l.words?.over;
      this.look = null;
      if (over) { this.join(); say(over); return; }
      if (go && h?.one(this.mark)) { this.target = this.mark; this.lock = 0; say('I know what it is. Attacking'); }
      else { this.join(); say(go ? 'I leave that one alone. Coming back to you' : 'I have seen it. Coming back to you'); }
      return;
    }
    const to = sub(t.pos, this.pos), d = len(to);
    if (l.ground) this.go(norm(v3(to.x, clamp(groundHeight(this.pos.x, this.pos.z) + 700 - this.pos.y, -150, 150) * Math.max(d, 1500) / 1500, to.z)), WING.speed, near, dt);
    // Straight there while it is far away, whichever way it flies, and beside it at the end.
    else if (d > 9000) { const s = Math.min(d / 600, 20), at = v3(to.x + t.vel.x * s, Math.max(t.pos.y, groundHeight(this.pos.x, this.pos.z) + 600) - this.pos.y, to.z + t.vel.z * s); this.go(norm(at), 290, near, dt); }
    else this.steer(beside(t, -40, 250, 40), t.vel, near, dt);
    this.looked = d < l.near && clearLine(this.pos, t.pos) ? this.looked + dt : 0;
    if (this.looked < l.time) return;
    const words = l.seen();
    if (words) say(words);
  }

  /** Stay on your wing, and go for whoever attacks you. */
  private protect(s: Flight, h: Hunt, near: { who: Mover; radius: number }[], dt: number) {
    if (this.target >= 0) {
      const t = h.one(this.target);
      if (!t || len(sub(t.pos, s.pos)) > WING.leash) { this.target = -1; this.lock = 0; }
    }
    if (this.target < 0 && !s.onGround && !this.shot) {
      const far = (i: number) => len(sub(h.one(i)!.pos, s.pos)), i = h.menaces(s).filter(i => h.one(i) && (this.fit(h, h.one(i), i) || this.guns(h, i)) && !h.taken?.includes(i) && far(i) < WING.guard).sort((a, b) => far(a) - far(b))[0];
      if (i !== undefined) { this.target = i; this.lock = 0; this.radio.say(this.who.voice, 'I see who is after you. Going for it', true, 20); }
    }
    if (this.target >= 0) this.attack(h, near, dt); else this.follow(s, near, dt);
  }

  /** It wants to land, and there is a runway for it. On the road in the forest there is no room for another jet, so there it keeps circling. */
  private get returns() { return this.open && base === AIRFIELD && (this.hurt || this.order === 'home' || this.recalled); }
  /** Wants to land, and is not far away any more. */
  private get nears() { return !this.down && this.returns && Math.hypot(this.pos.x, this.pos.z) < 12000; }
  /** One step of the landing. False while it waits for its turn, circling over the field. */
  private land(near: { who: Mover; radius: number }[], dt: number) {
    const l = this.landing!, others = near.flatMap(({ who }) => who instanceof Wingman && !who.human ? [who] : []);
    // One at a time. A damaged jet goes first, then Two before Three.
    const rank = (w: Wingman) => (w.hurt ? 0 : 10) + w.who.mark, first = others.every(w => w.landed || !w.nears || !w.landing?.coming && rank(w) > rank(this));
    // You are always the first in the list.
    l.step(this, near.map(({ who }, i) => ({ who, player: !i || who instanceof Wingman && who.human })), first, dt);
    if (l.down && this.damage.fire !== null) { this.damage.fire = null; this.radio.say('TOWER', `The crash crew has put out the fire on ${this.who.name}'s jet`); }
    if (l.stage === 'out') { const g = l.gate; this.go(norm(sub(v3(g.x, Math.max(g.y, groundHeight(this.pos.x, this.pos.z) + 200), g.z), this.pos)), 170, near, dt); }
    return l.stage !== 'wait';
  }

  private follow(s: Flight, near: { who: Mover; radius: number }[], dt: number) {
    const low = s.pos.y - groundHeight(s.pos.x, s.pos.z) < 200, home = Math.hypot(s.pos.x - base.x, s.pos.z - base.z) < PAIRED.out;
    // Straight up beside you after taking off together, whatever is usual this near the field.
    if (this.start === 'climb' && (this.hurt || this.order === 'home' || s.onGround && len(s.vel) < 30 || s.pos.y - base.elevation > 600 || !home)) this.start = null;
    if (this.start === 'climb') {
      const slot = beside(s, -PAIRED.back, this.who.side * 62, 8), v = clamp(Math.max(len(s.vel), 90) + dot(sub(slot, this.pos), norm(s.vel)) * 0.1, 90, 280);
      this.tucked = Math.min(this.tucked, clamp(1 - (this.pos.y - this.lifted - 12) / PAIRED.gear, 0, 1));
      // Near the ground Two climbs and turns as you do. The usual steering would pull up steeply here.
      if (this.pos.y - Math.max(0, groundHeight(this.pos.x, this.pos.z)) < 160) this.skim(s, slot, v, near, dt);
      else this.go(norm(sub(add(slot, scale(s.vel, 5)), this.pos)), v, near, dt);
      return;
    }
    if (this.returns && (this.landing && this.landing.stage !== 'wait' || Math.hypot(this.pos.x - base.x, this.pos.z - base.z) < WING.orbit * 5)) {
      this.joined = false;
      this.landing ??= new Landing(this.berth, t => this.radio.say(this.who.voice, t));
      if (this.land(near, dt)) return;
    }
    if (this.hurt || this.order === 'home' || s.onGround || (home && low) || len(s.vel) < 95) {
      // Circle over the airfield while you take off or land.
      this.joined = false;
      const x = this.pos.x - base.x, z = this.pos.z - base.z, c = Math.hypot(x, z) || 1, a = Math.atan2(x, -z) + (c < WING.orbit * 2 ? 0.35 : 0);
      const spot = v3(base.x + Math.sin(a) * WING.orbit, base.elevation + this.stack, base.z - Math.cos(a) * WING.orbit);
      this.go(norm(sub(spot, this.pos)), c > 6000 ? 260 : 160, near, dt);
      return;
    }
    const slot = beside(s, -12, this.who.side * 62, 5), off = len(sub(slot, this.pos));
    this.steer(slot, s.vel, near, dt);
    if (off < 60 && !this.joined) { this.joined = true; this.radio.say(this.who.voice, `On your ${this.who.side < 0 ? 'left' : 'right'} wing${this.armed && this.who === TWO ? '. Press J for my orders' : ''}`, false, 90); }
  }

  /** Low beside you after taking off: up with you and round with you, and over whatever lies ahead. */
  private skim(s: Flight, slot: Vec3, v: number, near: { who: Mover; radius: number }[], dt: number) {
    const P = PAIRED, clean = this.tucked === 0, to = sub(add(slot, scale(s.vel, 5)), this.pos), heading = Math.atan2(this.vel.x, -this.vel.z);
    let side = 0;
    // Straight on until the wheels are in.
    if (clean) {
      const off = Math.atan2(to.x, -to.z) - heading;
      side = clamp(Math.atan2(Math.sin(off), Math.cos(off)) * v * 0.8, -P.turn, P.turn);
      // Never into anybody: a push to the side where there is room.
      for (const { who, radius } of near) {
        const d = sub(this.pos, who.pos), far = len(d);
        if (far < radius) side += Math.sign(d.x * Math.cos(heading) + d.z * Math.sin(heading) || this.who.side) * (1 - far / radius) * P.turn;
      }
      side = clamp(side, -P.turn, P.turn);
    }
    const h = heading + side / v * dt;
    // Over the ground ahead, along the turn as well as straight on. The margin grows as the wheels come in.
    let least = clean ? -15 : 3;
    for (const bend of side ? [0, side / v] : [0]) for (let t = 0.5, x = this.pos.x, z = this.pos.z, q = h; t <= 8; t += 0.5) {
      q += bend * 0.5; x += Math.sin(q) * v * 0.5; z -= Math.cos(q) * v * 0.5;
      least = Math.max(least, (Math.max(0, groundHeight(x, z)) + P.floor * (1 - this.tucked) - this.pos.y) / t);
    }
    const rise = clamp(s.vel.y + (slot.y - this.pos.y) * 0.5, Math.min(least, 60), 60), along = Math.sqrt(v * v - rise * rise), now = this.vel.y + clamp(rise - this.vel.y, -12 * dt, (rise > 45 ? 25 : 12) * dt);
    this.vel = v3(Math.sin(h) * along, now, -Math.cos(h) * along);
    this.pos = add(this.pos, scale(this.vel, dt));
    this.bank += clamp((Math.atan2(side, G) - this.bank) * 3, -2, 2) * dt;
  }

  /** The most useful target nobody else is dealing with, or yours if it is the last one. */
  private pick(h: Hunt, /** The cannon may be used too. */ guns: boolean) {
    // A radar hunter goes first, so that the radar is silent for what comes after it.
    const first = (i: number) => this.fit(h, h.targets[i], i) === 'arm' ? WING.hunter : 1;
    const chased = new Set(h.flying.filter(m => !m.spent).map(m => m.target));
    const cost = (i: number) => len(sub(h.targets[i]!.pos, this.pos)) * h.worth(i) * first(i) * (i === h.yours ? 20 : 1) * (chased.has(i) ? 20 : 1) * (h.taken?.includes(i) ? 8 : 1);
    return h.targets.flatMap((t, i) => t && (this.fit(h, t, i) || guns && this.guns(h, i)) ? [i] : []).sort((a, b) => cost(a) - cost(b))[0] ?? -1;
  }

  private attack(h: Hunt, near: { who: Mover; radius: number }[], dt: number) {
    this.rest -= dt;
    this.extend -= dt;
    // The last missile is still on its way: Two watches it before the cannon has its turn.
    const guns = !this.shot;
    const free = this.order === 'attack', at = (i: number) => { const t = (free ? h.targets[i] : h.one(i)) ?? null; return (this.shot || this.fit(h, t, i) || this.guns(h, i, this.order === 'target')) ? t : null; };
    if (guns && this.gunning && !at(this.gunning.target)) {
      if (this.kills > this.gunning.kills) this.radio.say(this.who.voice, !this.gunning.cruise ? 'Good hits, target destroyed' : 'Cruise missile down, with the cannon', false, 3);
      this.gunning = null;
    }
    if (guns && !this.missiles && !this.rounds) { this.join(); this.radio.say(this.who.voice, 'Rails and cannon are empty. Coming back to you'); return; }
    const any = h.targets.some(Boolean);
    if (free && !(this.shot ? any : this.able(h))) { this.join(); this.radio.say(this.who.voice, any ? `${UNFIT}. Coming back to you` : h.none ?? 'All clear. Coming back to you'); return; }
    if (!at(this.target)) {
      if (!free) { this.join(); this.radio.say(this.who.voice, 'Nothing left there for me. Coming back to you'); return; }
      this.target = this.pick(h, guns); this.lock = 0;
    }
    const t = at(this.target), f = norm(this.vel);
    if (guns && t && !this.fit(h, t, this.target)) { if (t.is || len(t.vel) < STRAFE.slow) this.rake(t, h, near, dt); else this.strafe(t, h, near, dt); return; }
    // Nothing else is there for what is left, and the last shot is still on its way.
    if (!t) { this.go(norm(v3(f.x, 0.05, f.z)), WING.speed, near, dt); return; }
    const last = this.shot?.missile.kind, kind = last && made(last, t) ? last : this.fit(h, t, this.target) ?? this.kind, by = SEEKERS[kind];
    if (kind !== this.kind) { this.kind = kind; this.lock = 0; }
    const bombs = by.glide !== undefined, ground = by.hits !== 'air';
    const to = sub(t.pos, this.pos), d = len(to), flat = Math.hypot(to.x, to.z) || 1, aim = norm(to);
    // Too close to shoot: fly on, then turn back in.
    if ((bombs ? flat < 900 : d < by.min + 500) && this.extend <= 0 && !this.shot) this.extend = 9;
    let want: Vec3;
    if (this.extend > 0) want = norm(v3(f.x, 0.05, f.z));
    // A bomb needs height, and the jet has to be up there before it is over the target.
    else if (bombs) want = this.shot ? norm(v3(-aim.z, 0.05, aim.x)) : norm(v3(to.x / flat, clamp((t.pos.y + WING.drop - this.pos.y) / 1500, -0.2, 0.35), to.z / flat));
    else if (this.shot && ground) want = norm(v3(-aim.z, 0, aim.x));
    else {
      const lead = add(to, scale(t.vel, Math.min(d / 500, 8)));
      // Ground targets are approached a little above them, so that no hill hides them.
      want = norm(v3(lead.x, ground && d > 3500 ? clamp(groundHeight(this.pos.x, this.pos.z) + 350 - this.pos.y, -150, 150) * d / 1500 : lead.y, lead.z));
    }
    this.go(want, WING.speed, near, dt);
    const nose = bombs ? (f.x * to.x + f.z * to.z) / flat / (Math.hypot(f.x, f.z) || 1) : dot(f, aim), reaches = bombs ? flat < bombReach(this.body, t.pos, by) && this.pos.y - t.pos.y > 400 : d < by.max * (ground ? 0.85 : kind === 'rdr' ? WING.radar * (t.faint ?? 1) : 0.5);
    const good = !this.shot && this.rest <= 0 && !!this.racks[kind] && d > by.min && (kind !== 'rdr' || h.certain(this.target)) && reaches && nose > Math.cos(WING.cone) && (!!by.skim || clearLine(this.pos, t.pos));
    this.lock = good ? this.lock + dt : 0;
    if (this.lock < WING.lock * this.damage.lockDelay) return;
    this.lock = 0;
    this.rest = WING.rest;
    this.racks[kind]!--;
    const missile: Missile = { id: 450 + 50 * this.who.mark + this.fired++, age: 0, target: this.target, spent: false, kind, trail: [], wing: true, mate: this.who.mark, pos: add(this.pos, v3(0, -1.5, 0)), vel: bombs ? { ...this.vel } : add(this.vel, scale(f, 25)) };
    h.flying.push(missile);
    this.shot = { missile, kills: this.kills };
    this.radio.say(this.who.voice, bombs ? 'Bomb away' : 'Missile away', false, 3);
  }

  /** What Two is after with the cannon, and Two's kills before that. */
  private gunning: { target: number; kills: number; cruise: boolean } | null = null;
  private burst = 0;
  private owed = 0;
  private wobble = v3();
  /** In behind a cruise missile, and short bursts from there. */
  private strafe(t: Target, h: Hunt, near: { who: Mover; radius: number }[], dt: number) {
    const K = CANNON, to = sub(t.pos, this.pos), d = len(to) || 1, way = norm(t.vel), f = norm(this.vel), chase = dot(way, to) / d;
    if (this.gunning?.target !== this.target) { this.gunning = { target: this.target, kills: this.kills, cruise: !!h.gun?.(this.target) && !h.soft }; this.burst = this.owed = 0; }
    // The round flies on with the speed of the jet, and falls a little on its way.
    const time = d / GUN.speed, lead = norm(add(add(to, scale(sub(t.vel, this.vel), time)), v3(0, G / 2 * time * time, 0)));
    if (chase > 0.7 && d < 2500) this.go(d < K.range * 1.3 ? lead : norm(add(to, scale(t.vel, 1))), clamp(len(t.vel) + Math.min((d - K.behind) * 0.12, Math.sqrt(K.brake * Math.max(0, d - K.behind))), 110, K.dash), near, dt, K.floor);
    // From elsewhere Two first flies to a place behind it.
    else { const spot = add(add(t.pos, scale(t.vel, Math.min(d / 600, 15))), scale(way, -K.behind * 2)); this.go(norm(sub(v3(spot.x, spot.y + (d > 3000 ? 300 : 0), spot.z), this.pos)), K.dash, near, dt); }
    if (this.burst <= 0 && this.rest <= 0 && d < K.range && chase > 0.7 && dot(f, lead) > Math.cos(K.cone) && clearLine(this.pos, t.pos)) {
      this.burst = K.burst;
      this.rest = K.burst + K.rest * this.damage.lockDelay;
      this.wobble = this.scatter(K.aim);
      this.radio.say(this.who.voice, 'Guns, guns', false, 8);
    }
    this.shoot(lead, f, K.aim, h, dt);
  }
  /** Something on the ground, or slow in the air: a shallow dive, one burst, up and away over it, and round again. */
  private rake(t: Target, h: Hunt, near: { who: Mover; radius: number }[], dt: number) {
    const K = STRAFE, to = sub(t.pos, this.pos), d = len(to) || 1, flat = Math.hypot(to.x, to.z) || 1, f = norm(this.vel);
    if (this.gunning?.target !== this.target) { this.gunning = { target: this.target, kills: this.kills, cruise: false }; this.burst = this.owed = 0; }
    const time = d / GUN.speed, lead = norm(add(add(to, scale(sub(t.vel, this.vel), time)), v3(0, G / 2 * time * time, 0))), ahead = (f.x * to.x + f.z * to.z) / flat;
    // Past it, too near, or beside it without the room to turn in: out, and back from further away.
    if (this.extend <= 0 && (d < K.stop || d < K.from * 0.8 && ahead < 0.8)) { this.extend = K.out; this.burst = 0; }
    if (this.extend > 0) { const l = Math.hypot(f.x, f.z) || 1; this.go(norm(v3(f.x / l, clamp((t.pos.y + K.height - this.pos.y) / 600, -0.1, 0.4), f.z / l)), WING.speed, near, dt); return; }
    // Some can only be hurt from behind: first to a place behind them.
    const faces = h.rear?.(this.target) ?? null;
    if (faces !== null && (to.x * Math.sin(faces) - to.z * Math.cos(faces)) / flat < 0.75) {
      const x = t.pos.x - Math.sin(faces) * K.from * 1.3, z = t.pos.z + Math.cos(faces) * K.from * 1.3, side = v3(x - this.pos.x, 0, z - this.pos.z), far = len(side) || 1;
      this.go(norm(v3(side.x / far, clamp((Math.max(t.pos.y, groundHeight(this.pos.x, this.pos.z)) + K.height - this.pos.y) / 1000, -0.25, 0.35), side.z / far)), WING.speed, near, dt);
      this.burst = 0;
      return;
    }
    // Level until the dive begins, then straight down the line to it.
    if (d > K.from) this.go(norm(v3(to.x / flat, clamp((Math.max(t.pos.y, groundHeight(this.pos.x, this.pos.z)) + K.height - this.pos.y) / 1000, -0.25, 0.35), to.z / flat)), WING.speed, near, dt);
    else this.go(lead, K.speed, near, dt, K.floor, K.ahead);
    if (this.burst <= 0 && this.rest <= 0 && d < K.range && dot(f, lead) > Math.cos(K.cone) && clearLine(this.pos, v3(t.pos.x, t.pos.y + 2, t.pos.z))) {
      this.burst = K.burst;
      this.rest = K.burst + CANNON.rest * this.damage.lockDelay;
      this.wobble = this.scatter(K.aim);
      this.radio.say(this.who.voice, 'Guns, guns', false, 8);
    }
    this.shoot(lead, f, K.aim, h, dt);
  }
  /** The rounds of a burst, as far towards `lead` as the cannon can point. */
  private shoot(lead: Vec3, f: Vec3, aim: number, h: Hunt, dt: number) {
    const K = CANNON;
    if (this.burst <= 0) return;
    this.burst -= dt;
    for (this.owed += dt * GUN.perSecond; this.owed >= 1 && this.rounds > 0; this.owed--) {
      const q = norm(add(add(lead, this.wobble), this.scatter(aim / 2))), off = dot(q, f);
      const dir = off >= Math.cos(K.fixed) ? q : norm(add(scale(f, Math.cos(K.fixed)), scale(norm(sub(q, scale(f, off))), Math.sin(K.fixed))));
      this.rounds--;
      h.rounds.push({ pos: muzzle(this), vel: add(this.vel, scale(dir, GUN.speed)), age: 0, mate: this.who.mark });
    }
  }
  /** An aiming error of this size, another one for every round. */
  private scatter(size: number) { const r = (k: number) => (hash2(this.rounds * 7 + k, this.who.mark * 31 + Math.floor(this.pos.x)) - 0.5) * size; return v3(r(1), r(2), r(3)); }
}
