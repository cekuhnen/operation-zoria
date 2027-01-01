import type { Nation } from './nation';
import { type Bandit, banditAttitude, climbNeeded } from './bandit';
import { Airframe, F16, F35, GRIPEN, MIG29, type Part, type Plan, twinTop } from './airframe';
import { falcon, fulcrum, gripenWith, laden, lightning } from './burden';
import { NAME } from './damage';
import { Engine, PLANTS } from './engine';
import { type Ease, type Fighter, type Mover, fighterAttitude, steerFighter } from './fighter';
import type { Heft } from './flight';
import type { Post } from './groundFire';
import { type Quat, type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import type { Voice } from './radio';
import { type Missile, SEEKERS, bombReach } from './weapons';
import { WING } from './wingman';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** Enemy missiles carry the number of the jet they follow: 0 for you, 1 for Two, 2 for Three. The pairs count from here. */
export const FIRST_MARK = 3;

export const PAIR = {
  speed: 230,
  /** Seconds they circle at the meeting point before they go without you, and how close you have to come. */ wait: 90, meet: 7000,
  /** From how far they fire, seconds for that, and how long they turn away afterwards. */ fire: 13500, near: 7500, lock: 2.5, extend: 14,
  /** Seconds after a launch in which a radar sees one from further away. */ doors: 4,
  /** Metres from the landing site where they keep watch, and where one without hunters waits. */ watch: 6500, back: 17000,
  /** Their hunters find a silent radar more often than yours. */ better: 0.25,
  gone: 42000,
  /** Away from the enemy they turn gently: the hardest sideways pull in m/s², which is about 2.7 G, and how fast it builds up and fades, in m/s² each second. */ cruise: { pull: 25, onset: 12, release: 50 },
  /** Near the enemy they turn as hard as the engine can hold without losing much speed, about 3.7 G: a harder turn would leave them slow in front of his fighters. */ firm: { pull: 36, onset: 90, release: 180 },
  /** All they have, away from a missile, a hillside or another jet. */ hard: { pull: Infinity, onset: 90, release: 180 },
};

/** Everything that makes one group of allies different from another: who they are, what they fly, and what they say. */
export interface Squad {
  nation: Nation;
  key: 'falk' | 'yavir' | 'kalyna' | 'haukka' | 'korp'; voice: Voice; name: string; kind: 'f35' | 'mig29' | 'f16' | 'gripen'; plan: Plan;
  /** Weapons under each jet, kilograms of fuel, and what both do to it. */ load: number; fuel: number; weigh(weapons: number, fuel: number): Heft;
  /** Metres above the ground at the target. It follows from the job: low for those whom radars see from far away or who come as a surprise, high for fighters on patrol and for the F-35s, whom radars hardly see. */ height: number;
  /** How far away a radar sees one, and how far just after a launch. */ hidden: number; open: number;
  /** When they go in, with you and without you. */ together: string; alone: string;
}
/** What the displays call the aircraft of each group. */
export const TYPES: Record<Squad['kind'], string> = { f35: 'F-35', mig29: 'MIG-29', f16: 'F-16', gripen: 'GRIPEN' };
/** Two Norwegian F-35s. They carry their radar hunters inside, and a radar sees one from far only while its doors are open. */
export const FALK: Squad = { key: 'falk', nation: 'norway', voice: 'FALK', name: 'Falk', kind: 'f35', plan: F35, load: 2, fuel: 6000, weigh: lightning, height: 5200, hidden: 7500, open: 12000, together: 'We see you. Going in. Stay behind us until we call the corridor open', alone: 'We cannot wait any longer. Going in now' };
/** Two Ukrainian MiG-29s from a field further south. Every radar sees them from far away. */
export const YAVIR: Squad = { key: 'yavir', nation: 'ukraine', voice: 'YAVIR', name: 'Yavir', kind: 'mig29', plan: MIG29, load: 2, fuel: 3000, weigh: fulcrum, height: 2600, hidden: 14000, open: 14000, together: 'We see you. We take the radars, you take the airfield. Stay low until they are down', alone: 'We cannot wait any longer. Going for the radars now' };
/** Two Ukrainian F-16s with long-range missiles, for the fighters. */
export const KALYNA: Squad = { key: 'kalyna', nation: 'ukraine', voice: 'KALYNA', name: 'Kalyna', kind: 'f16', plan: F16, load: 2, fuel: 3000, weigh: falcon, height: 6500, hidden: 14000, open: 14000, together: 'We see you. We take their fighters, the bombers are yours', alone: 'We cannot wait any longer. Going for their fighters' };

/** Two Finnish F-35s with long-range missiles, for the fighters. */
export const HAUKKA: Squad = { ...FALK, key: 'haukka', nation: 'finland', voice: 'HAUKKA', name: 'Haukka', height: 6500, together: 'We see you. We take their fighters, the bombers are yours', alone: 'We cannot wait any longer. Going for their fighters' };

/** Two Swedish Gripens from a field beyond the mountains, with a radar hunter and two guided bombs each. */
export const KORP: Squad = { key: 'korp', nation: 'sweden', voice: 'KORP', name: 'Korp', kind: 'gripen', plan: GRIPEN, load: 3, fuel: 2300, weigh: (n, fuel) => gripenWith(n, 'gbu', fuel), height: 2700, hidden: 11000, open: 13000, together: 'We see you. We take the other site. When you go in, we go in', alone: 'We cannot wait any longer. Going to our site' };

/** Whose jet this is, from its key in the picture, also once it is a wreck. Nothing for one that belongs to no group. */
export const nationOf = (key: string) => [FALK, YAVIR, KALYNA, HAUKKA, KORP].find(q => key.replace(/\d+$/, '') === q.key)?.nation;

/** One jet of an allied group. It breaks part by part, like every other jet. */
export class Friend implements Fighter {
  bank = 0;
  readonly frame: Airframe;
  /** Weapons left. */ weapons: number;
  fuel: number;
  /** Too badly hit to go on. */ hurt = false;
  /** The jet is lost, and its pilot has ejected. */ lost = false;
  /** It has left the area on its way home. */ away = false;
  /** Seconds in which a radar still sees it from further away. */ shown = 0;
  shot: { missile: Missile; at: { id: number; gone: unknown } } | null = null;
  evading: Missile | null = null;
  lock = 0;
  extend = 0;
  /** Its pull at this moment, in m/s². */ pull: Vec3 = v3();
  /** Its engine and wing, by the numbers of its type. */ readonly engine: Engine;
  private doomed = false;
  constructor(readonly id: number, readonly squad: Squad, public pos: Vec3, public vel: Vec3, /** The number that enemy missiles at this jet carry. You are 0, Two is 1 and Three is 2. */ readonly mark = FIRST_MARK + id) { this.frame = new Airframe(squad.plan); this.weapons = squad.load; this.fuel = squad.fuel; this.engine = new Engine(PLANTS[squad.kind]); }
  get flying() { return !this.lost && !this.away; }
  get able() { return this.flying && !this.hurt; }
  /** In a turning fight it flies by lift, like the enemy's fighters. Otherwise this is empty. */
  get body() { return this.lift; }
  set body(b: Bandit | null) {
    // It keeps the bank it has when the fight ends.
    if (!b && this.lift) { const f = norm(this.vel), u = this.lift.up; this.bank = clamp(Math.atan2(u.z * f.x - u.x * f.z, Math.max(0.05, u.y)), -1.4, 1.4); }
    this.lift = b;
  }
  private lift: Bandit | null = null;
  /** How it lies in the air, when it is flown on another computer. */ posed: Quat | null = null;
  get att(): Quat { return this.posed ? this.posed : this.lift ? banditAttitude(this.lift) : fighterAttitude(this); }
  get limits(): [number, number] {
    const f = this.frame, worst = Math.max(f.state('left'), f.state('right'), f.state('hydraulics'), f.state('fuselage'));
    const fast = [420, 240, 180];
    return laden(this.squad.weigh(this.weapons, this.fuel), [88, 66, 44][worst], f.fire !== null ? 200 : f.has('engine2') ? twinTop(f, fast[0]) : fast[f.state('engine')]);
  }
  /** What `steerFighter` needs after the limits: how its turns build up and fade, and its engine as load and damage leave it. */
  turning({ onset, release }: { onset: number; release: number }): [undefined, undefined, Ease, Engine] {
    const f = this.frame;
    return [undefined, undefined, { now: this.pull, onset, release }, this.engine.set(this.squad.weigh(this.weapons, this.fuel), f.state('engine'), ...(f.has('engine2') ? [f.state('engine2')] : []))];
  }
  /** Its afterburner is lit. */
  get burning() { return this.lift ? this.lift.throttle > 0.95 && len(this.vel) < 240 : this.engine.burning; }
  /** Enemy fire has damaged these parts. Returns what it says on the radio. */
  hit(worse: Part[], chance: number): string {
    const f = this.frame;
    if (worse.some(p => (p === 'engine' || p === 'engine2' || p === 'fuel') && f.state(p) === 2) && f.fire === null && chance < 0.6) { f.fire = 0; this.doomed = chance < WING.burns; }
    if (f.lost) { this.lost = true; return ''; }
    if (!f.crippled || this.hurt) return worse.length ? `${this.name} is hit but can go on` : '';
    this.hurt = true;
    return f.fire !== null ? `${this.name} is on fire, going home` : `${this.name} is hit, ${NAME[f.faults[0]]} damaged. Going home`;
  }
  get name() { return `${this.squad.name} ${this.id + 1}`; }
  /** Leaks and fire. True once the fire has won. */
  suffer(dt: number) {
    const f = this.frame;
    this.shown -= dt;
    this.fuel = Math.max(500, this.fuel - (1 + f.leak) * dt);
    if (f.fire !== null && (f.fire += dt) > WING.fire) { if (this.doomed) return this.lost = true; f.fire = null; }
    return false;
  }
}

/** What every group needs to know: where the job is, and what not to fly into. */
export interface Task { site: Vec3; clear: { who: Mover; radius: number }[] }
/** What the radar hunters need to know about the mission. */
export interface Orders extends Task {
  /** Radars that are known and still work. */ radars: Post[];
  /** Launch at a radar. */ fire(jet: Friend, at: Post): Missile;
}

/** Two jets from another airfield. They wait for you at a meeting point and go in after that, with you or without you. */
export abstract class Group<T extends Task = Task> {
  readonly jets: [Friend, Friend];
  stage: 'inbound' | 'wait' | 'attack' | 'watch' | 'home' = 'inbound';
  waited = 0;
  /** They had you with them when they went in. */ met = false;
  readonly calls: { /** If not one of them. */ from?: Voice; text: string; urgent: boolean }[] = [];
  private from: Vec3;

  constructor(readonly squad: Squad, readonly meet: Vec3, /** The way they come, along the ground. */ private way: Vec3, /** Seconds until they are there. */ public due: number, /** The number of the first jet for enemy missiles. No two jets in a mission may share one. */ first = FIRST_MARK) {
    this.jets = [new Friend(0, squad, v3(), scale(way, PAIR.speed), first), new Friend(1, squad, v3(), scale(way, PAIR.speed), first + 1)];
    this.from = add(meet, scale(way, -70000));
    this.place();
  }
  /** How many of them set out today. */ sent = 2;
  /** For the instructions: "the two F-16s", or "the F-16" when only one is left. */
  get called() { const type = { f35: 'F-35', mig29: 'MiG-29', f16: 'F-16', gripen: 'Gripen' }[this.squad.kind]; return this.sent === 1 ? `the ${type}` : `the ${type}s`; }
  /** Fewer than two of them have a jet today. */
  short(jets: number) { this.sent = Math.min(2, Math.max(0, jets)); for (const j of this.jets) if (j.id >= jets) j.away = true; if (!jets) this.stage = 'home'; }
  /** Time passes while your jet is still being loaded. */
  prepare(seconds: number) { this.due = Math.max(5, this.due - seconds); this.place(); }
  private place() { for (const j of this.jets) j.pos = add(add(this.meet, scale(this.way, -PAIR.speed * this.due)), v3(-this.way.z * 220 * j.id, 60 * j.id, this.way.x * 220 * j.id)); }
  say(text: string, urgent = false) { this.calls.push({ text, urgent }); }
  get able() { return this.jets.filter(j => j.able); }
  /** On the way to its job, or still at it. */
  get working() { return this.stage !== 'home' && this.stage !== 'watch' && this.able.length > 0; }
  /** Weapons the two still have between them. */
  get weapons() { return this.able.reduce((n, j) => n + j.weapons, 0); }
  /** Where the pair is, as one symbol. */
  get lead() { return this.jets.find(j => j.flying) ?? null; }
  leave(why: string) { if (this.stage === 'home') return; this.stage = 'home'; if (this.able.length) this.say(why, true); }

  step(you: { pos: Vec3; onGround: boolean }, o: T, dt: number) {
    if (this.stage === 'inbound') {
      this.due -= dt;
      const lead = this.lead, together = !!lead && !you.onGround && len(sub(you.pos, lead.pos)) < 5000 && flat(lead.pos, this.meet) < 8000;
      if (together) this.go(true);
      else if (this.due <= 0) { this.stage = 'wait'; if (flat(you.pos, this.meet) > PAIR.meet) this.say(`At the meeting point. We can wait ${PAIR.wait} seconds`); }
    } else if (this.stage === 'wait') {
      this.waited += dt;
      if (!you.onGround && flat(you.pos, this.meet) < PAIR.meet) this.go(true);
      else if (this.waited > PAIR.wait) this.go(false);
    }
    for (const j of this.jets) if (j.flying) this.fly(j, o, dt);
    if (this.stage === 'attack' && this.able.length) this.review(o);
  }
  protected go(met: boolean) { this.met = met && this.able.length > 0; this.stage = 'attack'; if (this.able.length) this.say(met ? this.squad.together : this.squad.alone, true); }
  /** Is there anything left for them to do? */
  protected abstract review(o: T): void;
  /** One jet at work. */
  protected abstract attack(j: Friend, o: T, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number): void;
  protected missed = 'Missed';
  /** Fight close in, for those who do. True if that moved the jet. */
  protected close(_j: Friend, _o: T, _near: { who: Mover; radius: number }[], _dt: number) { return false; }

  /** Nobody to fight and nobody to flee from: this one flies its turns gently. That goes for the way in as well, until it turns away after a shot. */
  protected cruising(j: Friend, _o: T) { return j.extend <= 0; }
  /** The hardest pull and top speed for getting from place to place, and how fast a turn builds up. Close to the ground or to another jet, or with a missile behind it, it may use all it has. */
  private transit(j: Friend, o: T, near: { who: Mover; radius: number }[]): [number, number, undefined, undefined, Ease, Engine] {
    const [most, fast] = j.limits, hard = j.evading || climbNeeded(j.pos, j.vel) > 0 || near.some(n => len(sub(n.who.pos, j.pos)) < n.radius);
    const how = hard ? PAIR.hard : this.cruising(j, o) ? PAIR.cruise : PAIR.firm;
    return [Math.min(most, how.pull), fast, ...j.turning(how)];
  }

  private fly(j: Friend, o: T, dt: number) {
    const was = j.vel;
    this.move(j, o, dt);
    j.pull = scale(sub(j.vel, was), 1 / dt);
  }
  private move(j: Friend, o: T, dt: number) {
    const near = [...o.clear, ...this.jets.filter(q => q !== j && q.flying).map(q => ({ who: q as Mover, radius: 60 }))], high = o.site.y + this.squad.height;
    const to = (spot: Vec3, speed = PAIR.speed) => { const d = sub(spot, j.pos), l = Math.hypot(d.x, d.z) || 1; steerFighter(j, j.pos, scale(norm(v3(d.x / l, clamp(d.y / 1500, -0.25, 0.3), d.z / l)), speed), near, dt, this.transit(j, o, near)); };
    /** Round and round a place, the two of them on opposite sides. */
    const circle = (at: Vec3, r: number) => { const a = Math.atan2(j.pos.x - at.x, -(j.pos.z - at.z)) + (flat(j.pos, at) < r * 1.6 ? 0.5 : 0); to(v3(at.x + Math.sin(a) * r, high + j.id * 150, at.z - Math.cos(a) * r)); };
    j.extend -= dt;
    if (j.evading && (j.evading.spent || j.evading.target !== j.mark)) j.evading = null;
    if (j.shot?.missile.spent) { if (!j.shot.at.gone && j.able) this.say(this.missed); j.shot = null; }
    if (this.close(j, o, near, dt)) return;
    if (j.evading) { const a = norm(sub(j.pos, j.evading.pos)); steerFighter(j, j.pos, scale(norm(v3(-a.z, -0.25, a.x)), 300), near, dt, this.transit(j, o, near)); return; }
    if (j.hurt || this.stage === 'home') { to(v3(this.from.x, high + 1500, this.from.z), 260); if (flat(j.pos, o.site) > PAIR.gone) j.away = true; return; }
    if (this.stage === 'inbound') { to(v3(this.meet.x, this.meet.y + j.id * 60, this.meet.z)); return; }
    if (this.stage === 'wait') { circle(this.meet, 2600); return; }
    this.attack(j, o, to, circle, dt);
  }
}

/** Two jets that go for the radars from high up and far away. They carry four radar hunters between them and nothing else, so they can fail. */
export class Pair extends Group<Orders> {
  protected missed = 'Missed. The radar switched off in time';
  protected review(o: Orders) {
    if (o.radars.length && !this.weapons && !this.jets.some(j => j.shot)) this.leave(`We have no hunters left, and ${o.radars.length === 1 ? 'one radar is' : `${o.radars.length} radars are`} still up. Turning back`);
  }
  protected attack(j: Friend, o: Orders, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    if (j.extend > 0) { const d = sub(j.pos, o.site), l = Math.hypot(d.x, d.z) || 1; to(add(j.pos, v3((d.x / l - d.z / l * 0.6) * 5000, 0, (d.z / l + d.x / l * 0.6) * 5000)), 260); return; }
    // Each takes a radar that nobody is firing at yet, the nearest first.
    const busy = this.jets.flatMap(q => q.shot ? [q.shot.at.id] : []), r = j.weapons && !j.shot ? o.radars.filter(q => !busy.includes(q.id)).sort((a, b) => flat(a.pos, j.pos) - flat(b.pos, j.pos))[j.id && o.radars.length - busy.length > 1 && !busy.length ? 1 : 0] : undefined;
    if (!r) { j.lock = 0; circle(o.site, o.radars.length ? PAIR.back : PAIR.watch); return; }
    const d = sub(r.pos, j.pos), range = len(d), v = norm(j.vel), nose = (v.x * d.x + v.z * d.z) / (Math.hypot(d.x, d.z) || 1);
    if (range < PAIR.near && nose < 0.8) { j.extend = PAIR.extend; return; }
    to(v3(r.pos.x, o.site.y + this.squad.height + j.id * 150, r.pos.z));
    j.lock = range < PAIR.fire && range > 2500 && nose > 0.93 && dot(v, norm(d)) > 0.8 && clearLine(j.pos, add(r.pos, v3(0, 4, 0))) ? j.lock + dt : 0;
    if (j.lock < PAIR.lock) return;
    j.lock = 0;
    j.weapons--;
    j.shown = PAIR.doors;
    j.extend = PAIR.extend;
    j.shot = { missile: o.fire(j, r), at: r };
    this.say('Hunter away', false);
  }
}

/** What those need to know who go for the enemy's fighters. */
export interface Chase extends Task { foes: { id: number; pos: Vec3; vel: Vec3; gone: unknown }[]; fire(jet: Friend, at: { id: number; pos: Vec3 }): Missile; /** Where fighters were reported that nobody has recognised yet: they fly there and look. */ look?: Vec3 | null }
export const COVER = { /** From how far they fire, from how near they turn away, and how long they do. */ fire: 21000, near: 7000, away: 16, lock: 3, speed: 260 };
/** Two jets with two long-range missiles each, for the enemy's fighters. They cannot win a dogfight, and do not start one. */
export class Cover extends Group<Chase> {
  /** Hard turns only where their fighters are in reach. */
  protected cruising(j: Friend, o: Chase) { return super.cruising(j, o) && !o.foes.some(f => len(sub(f.pos, j.pos)) < COVER.fire); }
  protected review(o: Chase) {
    if (o.foes.length && !this.weapons && !this.jets.some(j => j.shot)) this.leave(`We have no missiles left. ${o.foes.length === 1 ? 'One fighter is' : `${o.foes.length} fighters are`} still there. Good luck`);
  }
  protected attack(j: Friend, o: Chase, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    if (j.extend > 0) { const d = sub(this.meet, j.pos), l = Math.hypot(d.x, d.z) || 1; to(add(j.pos, v3((d.x / l) * 5000, 0, (d.z / l) * 5000)), 300); return; }
    const near = [...o.foes].sort((a, b) => flat(a.pos, j.pos) - flat(b.pos, j.pos)), t = j.weapons && !j.shot ? near[j.id % (near.length || 1)] : undefined;
    if (!t) { j.lock = 0; if (o.look && j.weapons && !j.shot) to(v3(o.look.x, o.site.y + this.squad.height + j.id * 150, o.look.z), COVER.speed); else circle(this.meet, 4000); return; }
    const d = sub(t.pos, j.pos), range = len(d), v = norm(j.vel);
    if (range < COVER.near) { j.extend = COVER.away; return; }
    to(v3(t.pos.x, o.site.y + this.squad.height + j.id * 150, t.pos.z), COVER.speed);
    j.lock = range < COVER.fire && dot(v, norm(d)) > 0.85 ? j.lock + dt : 0;
    if (j.lock < COVER.lock) return;
    j.lock = 0;
    j.weapons--;
    j.extend = COVER.away;
    j.shot = { missile: o.fire(j, t), at: t };
    this.say('Missile away', false);
  }
}

/** What a group needs to know that attacks a site of its own. */
export interface Raiders extends Orders { /** What must burn there. */ dumps: Post[]; /** You are about to attack, or the alarm has sounded. */ signal: boolean; /** Where they wait for that. */ hold: Vec3; /** Drop a bomb. */ bomb(jet: Friend, at: Post): Missile }
export const STRIKERS = { /** Seconds they wait near their site for you. */ patience: 150, /** Seconds they turn away after a bomb. */ away: 11, /** Their share of the bombs' longest reach. */ sure: 0.9 };
/** Two jets that attack a second place at the same moment as you: the radar first, then what stands behind it. */
export class Strikers extends Group<Raiders> {
  /** One radar hunter each; the rest of what they carry is bombs. */ private hunters = [1, 1];
  /** Seconds they have waited for you, and whether they have gone in. */ held = 0; going = false;
  protected review(o: Raiders) {
    if (this.jets.some(j => j.shot)) return;
    if (!o.dumps.length) this.leave('Everything at our site is burning. We are going home');
    else if (!this.able.some(j => j.weapons - this.hunters[j.id] > 0)) this.leave(`We have no bombs left. ${o.dumps.length === 1 ? 'One dump is' : `${o.dumps.length} dumps are`} still standing at our site`);
  }
  protected attack(j: Friend, o: Raiders, to: (spot: Vec3, speed?: number) => void, circle: (at: Vec3, r: number) => void, dt: number) {
    if (!this.going) {
      circle(o.hold, 2600);
      if (j === this.able[0] && flat(j.pos, o.hold) < 5000) this.held += dt;
      if (!o.signal && this.held < STRIKERS.patience) return;
      this.going = true;
      this.say(o.signal ? 'Going in now' : 'We cannot wait for you any longer. Going in now', true);
    }
    if (j.extend > 0) { const d = sub(j.pos, o.site), l = Math.hypot(d.x, d.z) || 1; to(add(j.pos, v3((d.x / l - d.z / l * 0.6) * 5000, 0, (d.z / l + d.x / l * 0.6) * 5000)), 250); return; }
    const busy = this.jets.flatMap(q => q.shot ? [q.shot.at.id] : []), radar = o.radars.find(r => !busy.includes(r.id)), hunter = this.hunters[j.id] > 0 && !j.shot && radar;
    if (hunter) {
      const d = sub(hunter.pos, j.pos), range = len(d), v = norm(j.vel), nose = (v.x * d.x + v.z * d.z) / (Math.hypot(d.x, d.z) || 1);
      to(v3(hunter.pos.x, o.site.y + this.squad.height + j.id * 150, hunter.pos.z));
      if (range < 2500) { j.extend = PAIR.extend; return; }
      j.lock = range < PAIR.fire && nose > 0.93 && clearLine(j.pos, add(hunter.pos, v3(0, 4, 0))) ? j.lock + dt : 0;
      if (j.lock < PAIR.lock) return;
      this.hunters[j.id]--;
      this.fired(j, o.fire(j, hunter), hunter, PAIR.extend, 'Hunter away');
      return;
    }
    // Nobody flies over a radar that a hunter is still on its way to.
    const bombs = j.weapons - this.hunters[j.id], hopeful = o.radars.length > 0 && this.jets.some(q => q.able && (this.hunters[q.id] > 0 || q.shot && o.radars.some(r => r.id === q.shot!.at.id)));
    const t = bombs > 0 && !j.shot && !hopeful ? o.dumps.filter(q => !busy.includes(q.id)).sort((a, b) => flat(a.pos, j.pos) - flat(b.pos, j.pos))[0] : undefined;
    if (!t) { circle(o.site, hopeful ? PAIR.back : PAIR.watch); return; }
    const d = sub(t.pos, j.pos), away = Math.hypot(d.x, d.z) || 1, nose = (j.vel.x * d.x + j.vel.z * d.z) / away / (Math.hypot(j.vel.x, j.vel.z) || 1);
    if (away < 2200 && nose < 0.9) { j.extend = STRIKERS.away; return; }
    to(v3(t.pos.x, o.site.y + this.squad.height + j.id * 150, t.pos.z));
    if (away > bombReach({ vel: j.vel, pos: j.pos }, t.pos, SEEKERS.gbu) * STRIKERS.sure || nose < 0.985) return;
    this.fired(j, o.bomb(j, t), t, STRIKERS.away, 'Bomb away');
  }
  private fired(j: Friend, missile: Missile, at: Post, away: number, words: string) { j.lock = 0; j.weapons--; j.shown = PAIR.doors; j.extend = away; j.shot = { missile, at }; this.say(words); }
}
