import { Airframe, type Plan, SU24, inside } from './airframe';
import { DUEL, Duel, type Fighter } from './duel';
import { type Mover, beside, fighterAttitude, stepFighter } from './fighter';
import { type Flight, axes, createFlight } from './flight';
import { Identity } from './identity';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import type { Voice } from './radio';
import { groundHeight } from './terrain';
import { type Hit, MISSILE, type Missile, type Target, closestPass, passing } from './weapons';

const G = 9.81, DEG = Math.PI / 180;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const flat = (bearing: number, r: number, y = 0) => v3(Math.sin(bearing * DEG) * r, y, -Math.cos(bearing * DEG) * r);

export const ESCORT = {
  /** The bombers come from this far behind the airfield, launch this far out over the sea, and are covered again this near home. */
  start: 40000, launch: 57000, safe: 15000, height: 3200, speed: 220, hurt: 185,
  /** Most they turn, in radians a second. */ turn: 0.045,
  /** How far from home each group of fighters waits, and how near the bombers must come before the first one attacks. */
  first: 98000, second: 82000, commit: 90000,
  /** Fighters in the second group, which waits for the bombers on their way back. */
  later: { cadet: 1, pilot: 1, veteran: 2 } as Record<Level, number>,
  /** A fighter turns on you when you come this near, and goes back to the bombers when you are this far away. Only one at a time does, unless you are behind it. */
  draw: 4500, lose: 8000, stalk: 2500, /** It has not come for you: after this many seconds it goes back to the bombers, and leaves you alone for a while unless you follow it. */ keen: 16, rest: 18,
  /** What one round does to the part it meets, and a missile to what is near and to the fuselage. */
  round: 0.09, burst: 1.7, shock: [0.25, 0.75],
  /** Chance that a bomber's flares work, seconds a fire burns, and how often it wins. */
  flares: 0.4, fire: 10, burns: 0.4,
};
/** Everything that makes one escort different from another: who is protected, where it flies, how it behaves, and what is said about it. */
export interface Job extends Omit<typeof ESCORT, 'launch'> {
  planes: number; plan: Plan; kind: 'su24' | 'tp84' | 'mig31' | 'globaleye';
  /** Metres: how generously shots hit it, how near you may come, and how large its explosion is. */
  reach: number; near: number; body: number; boom: number;
  /** Metres that the second fighter of the first group waits further out, so that it arrives later. */ gap: number;
  /** Fighters in the first group, where that differs from a dogfight. */ early?: Record<Level, number>;
  /** It goes on to its goal even when badly hit. */ stubborn: boolean;
  /** What leaves the aircraft at the goal: missiles that fly on, or pallets under parachutes. It leaves this near the point. */ cargo: boolean; at: number;
  /** It comes down to the height of its goal within this distance of it. */ descent: number;
  /** Where it goes, where it comes from, and from where the two groups of fighters come. */
  place(roll: () => number): { goal: Vec3; base: Vec3; first: number; second: number };
  voice: Voice; /** On the displays. */ label: string; name(id: number): string; who(id: number): string;
  words: {
    them: string; one: string; launched: string; away: string; safe: string; limping: string; failing: string; goingOn: string; down: string; lost: string[]; never: string; /** Where one person is aboard and not a crew. */ stop?: string; flares?: string;
    /** For the objective. */ waiting(passes: string | null): string; leg(goal: string | null): string; Them: string; home: string; join: string;
  };
}
/** What the displays call the aircraft you protect. */
const TYPES: Record<Job['kind'], string> = { su24: 'SU-24', tp84: 'TP 84', mig31: 'MIG-31', globaleye: 'GLOBALEYE' };
export const BOMBERS: Job = {
  ...ESCORT, gap: 0, planes: 2, plan: SU24, kind: 'su24', reach: 7, near: 6, body: 13, boom: 26, stubborn: false, cargo: false, at: 2500, descent: Infinity,
  place(roll) {
    const way = 122 + roll() * 12, side = way + 38 + roll() * 14;
    return { goal: flat(way, ESCORT.launch, ESCORT.height), base: flat(way + 180, ESCORT.start, ESCORT.height), first: way - 6 + roll() * 8, second: side };
  },
  voice: 'BOMBER', label: 'BOMBERS', name: id => `BOMBER ${id + 1}`, who: id => `Bomber ${id + 1}`,
  words: {
    them: 'the bombers', Them: 'Bombers', one: 'a bomber', launched: 'launched its missiles', away: 'Missiles away. Turning for home, stay with us', safe: 'We are safe from here. Thank you', limping: 'is over land and will make it. Thank you',
    failing: 'is badly hit and turning back', goingOn: 'is badly hit and slower now. Stay with us', down: 'is down. Both of the crew are out and have good parachutes',
    lost: ['A bomber was shot down', 'Both bombers were shot down'], never: 'No bomber reached the launch point',
    waiting: t => `Two of our bombers ${t ? `pass over in ${t}` : 'are on their way'}. Take off and join them`, leg: t => t ? `launch in ${t}` : 'on their way home', home: 'The bombers are safe. Return home and land', join: 'Follow STEER and join them',
  },
};
export interface Bomber extends Target {
  id: number; name: string; bank: number; frame: Airframe; /** The same aircraft in the form everyone else aims at. */ body: Flight;
  leg: 'out' | 'home'; state: 'flying' | 'safe' | 'lost'; launched: boolean; /** Too badly hit to go on. */ hurt: boolean; doomed: boolean;
}
/** A cruise missile that a bomber has launched, which flies out of sight, or a pallet under its parachute. */
export interface Released { id: number; pos: Vec3; vel: Vec3; /** Below zero while a pallet still waits in the hold. */ age: number; from: number; /** A pallet that has reached the ground. */ down: boolean }

/**
 * Your own aircraft fly somewhere and back, and Russian fighters try to stop them: two bombers that launch cruise missiles at ships far out at sea,
 * or a transport (transport.ts). They are called bombers here, whatever the job is. Stay near, draw the fighters away, and bring them home. Both situations are invented.
 */
export class Escort extends Duel {
  readonly bombers: Bomber[];
  readonly released: Released[] = [];
  readonly calls: { from: Voice; text: string; urgent?: boolean }[] = [];
  /** Where they launch, and where they come from and go back to. */
  readonly point: Vec3;
  readonly base: Vec3;
  /** Enemy missiles fired at the bombers. */
  aimed = 0;
  private readonly posts: Vec3[];
  /** Fighters in the first group. */
  readonly ahead: number;
  protected readonly awake = new Set<number>();
  /** Fighters that are after you and not after the bombers. */
  private readonly drawn = new Set<number>();
  /** When each one turned on you, and until when it has had enough of you. */
  private readonly since = new Map<number, number>();
  private readonly bored = new Map<number, number>();
  private readonly flared = new Set<number>();
  private look = 0;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', readonly job: Job = BOMBERS) {
    super(seed, load, level);
    // Nobody else flies here today, so whoever comes in from the sea is an enemy.
    this.ally.gone = 'left';
    this.known.pop();
    const n = this.ahead = job.early?.[level] ?? this.skill.foes, { goal, base, first, second } = job.place(() => this.roll());
    this.fighters.length = n;
    this.point = goal;
    this.base = base;
    this.posts = [flat(first, job.first, 5200), flat(second, job.second, 5600), flat(first, job.first + job.gap, 5200)];
    Object.assign(this.hold, this.posts[0]);
    const model = this.fighters[0];
    for (let i = n; i < n + job.later[level]; i++) this.fighters.push({ ...model, id: i, up: { ...model.up }, frame: new Airframe(model.frame.plan), wobble: v3(), judged: new Set(), side: i % 2 ? -1 : 1 });
    this.fighters.forEach((b, i) => {
      const at = this.post(b), in_ = norm(v3(-at.x, 0, -at.z)), k = i < n ? i : i - n;
      b.pos = add(at, v3(-in_.z * k * 1500, k * 300, in_.x * k * 1500));
      b.vel = scale(in_, DUEL.cruise);
    });
    // One entry for each fighter, and one for the aircraft of your own that the dogfight has.
    while (this.known.length < this.fighters.length + 1) this.known.push(new Identity());
    for (const k of this.known) k.side = 'hostile';
    this.known[this.mate].side = 'friend';
    const out = norm(sub(this.point, this.base)), lead = { pos: { ...this.base }, vel: scale(out, job.speed) };
    this.bombers = Array.from({ length: job.planes }, (_, i) => {
      const b: Bomber = { id: i, name: job.name(i), pos: i ? this.slot(lead) : lead.pos, vel: { ...lead.vel }, bank: 0, frame: new Airframe(job.plan), body: createFlight('air'), leg: 'out', state: 'flying', launched: false, hurt: false, doomed: false, reach: job.reach };
      this.mirror(b);
      return b;
    });
    this.refresh(Infinity);
  }

  // The bombers

  private slot(lead: Mover) { return beside(lead, -70, 90, 15); }
  protected mirror(b: Bomber) { Object.assign(b.body, { pos: { ...b.pos }, vel: { ...b.vel }, att: fighterAttitude(b), onGround: false }); }
  /** Bombers that can still be attacked. */
  get out() { return this.bombers.filter(b => b.state === 'flying'); }
  get lost() { return this.bombers.filter(b => b.state === 'lost').length; }
  get launches() { return this.bombers.filter(b => b.launched).length; }
  /** How many you may lose. */
  get spare() { return Math.min(this.job.planes - 1, 1, this.skill.hits); }
  /** Seconds until they pass over the airfield. */
  get passing() { return Math.max(0, dot(sub(v3(), this.bombers[0].pos), norm(this.bombers[0].vel)) / this.job.speed); }
  get toLaunch() { return Math.hypot(this.point.x - this.lead1.pos.x, this.point.z - this.lead1.pos.z) / this.job.speed; }
  protected get lead1() { return this.out.find(b => b.leg === 'out') ?? this.out[0] ?? this.bombers[0]; }
  protected say(text: string, urgent = false, from: Voice = this.job.voice) { this.calls.push({ from, text, urgent }); }

  /** The bombers take the place of the single Gripen on its way home. */
  protected homeward(dt: number) {
    if (this.job.cargo) for (const m of this.released) this.sink(m, dt);
    else for (const m of this.released) { m.age += dt; m.vel.y = m.age < 2 ? -6 : clamp((60 - m.pos.y) * 0.2, -45, 0); m.pos = add(m.pos, scale(m.vel, dt)); }
    while (!this.job.cargo && this.released[0]?.age > 60) this.released.shift();
    for (const b of this.bombers) {
      if (b.state === 'lost') continue;
      const lead = this.bombers[0];
      if (!this.burn(b, dt)) continue;
      if (b.id && lead.state !== 'lost' && lead.leg === b.leg && !lead.hurt && !b.hurt) stepFighter(b, this.slot(lead), lead.vel, [{ who: lead, radius: 45 }], dt, 20, 270);
      else this.cruise(b, b.leg === 'home' ? this.base : Math.hypot(b.pos.x - this.point.x, b.pos.z - this.point.z) < this.job.descent ? this.point : { ...this.point, y: this.job.height }, dt);
      this.mirror(b);
      this.stream(`bomber${b.id}`, b.frame, b.pos, b.body.att, dt);
      const range = Math.hypot(b.pos.x, b.pos.z);
      if (b.leg === 'out' && Math.hypot(b.pos.x - this.point.x, b.pos.z - this.point.z) < this.job.at) this.release(b);
      if (b.state === 'flying' && b.leg === 'home' && (range < this.job.safe || dot(b.pos, this.point) < 0 || !this.left)) {
        b.state = 'safe';
        this.log.push(`${this.job.who(b.id)} is safe`);
        this.say(b.hurt ? `${this.job.who(b.id)} ${this.job.words.limping}` : this.job.words.safe);
      }
    }
  }
  /** A fire goes out, or ends it. False once the aircraft is lost. */
  protected burn(b: Bomber, dt: number) {
    const f = b.frame;
    if (f.fire === null || (f.fire += dt) <= this.job.fire) return true;
    if (b.doomed) { this.crash(b, 'blast'); return false; }
    f.fire = null;
    this.say(`${this.job.who(b.id)}: the fire is out`);
    return true;
  }
  /** A pallet leaves the hold in its turn, slows down under its parachute and sinks to the ground. */
  private sink(m: Released, dt: number) {
    if (m.down) return;
    m.age += dt;
    const b = this.bombers[m.from];
    if (m.age < dt && b.state !== 'lost') { m.pos = add(b.pos, add(scale(norm(b.vel), -13), v3(0, -1.5, 0))); m.vel = scale(b.vel, 0.85); }
    if (m.age < 0) return;
    const slow = Math.exp(-dt * (m.age < 1 ? 0.3 : 1.1));
    m.vel = v3(m.vel.x * slow, m.vel.y + (m.age < 1 ? -G : (-8.5 - m.vel.y) * 1.5) * dt, m.vel.z * slow);
    m.pos = add(m.pos, scale(m.vel, dt));
    const floor = groundHeight(m.pos.x, m.pos.z);
    if (m.pos.y <= floor) { m.pos.y = floor; m.vel = v3(); m.down = true; }
  }
  /** Wide, steady turns towards a point, at one height. */
  protected cruise(b: Bomber, to: Vec3, dt: number, pace = b.hurt ? this.job.hurt : this.job.speed, sharp = this.job.turn) {
    const v = Math.max(1, Math.hypot(b.vel.x, b.vel.z)), dx = to.x - b.pos.x, dz = to.z - b.pos.z;
    // Behind the base they simply fly on.
    const past = b.leg === 'home' && Math.hypot(dx, dz) < 6000;
    const off = past ? 0 : Math.atan2(b.vel.x * dz - b.vel.z * dx, b.vel.x * dx + b.vel.z * dz), bank = Math.atan(clamp(off * 0.25, -sharp, sharp) * v / G);
    b.bank += clamp(bank - b.bank, -0.5 * dt, 0.5 * dt);
    const turn = G * Math.tan(b.bank) / v * dt, c = Math.cos(turn), s = Math.sin(turn), speed = v + clamp(pace - v, -3 * dt, 3 * dt), k = speed / v;
    b.vel = v3((b.vel.x * c - b.vel.z * s) * k, b.vel.y + clamp(clamp((to.y - b.pos.y) * 0.05, -10, 10) - b.vel.y, -3 * dt, 3 * dt), (b.vel.x * s + b.vel.z * c) * k);
    b.pos = add(b.pos, scale(b.vel, dt));
  }
  private release(b: Bomber) {
    b.leg = 'home';
    b.launched = true;
    const h = Math.atan2(b.vel.x, -b.vel.z), side = v3(Math.cos(h), 0, Math.sin(h));
    if (this.job.cargo) for (let k = 0; k < 5; k++) this.released.push({ id: b.id * 5 + k, from: b.id, down: false, pos: { ...b.pos }, vel: { ...b.vel }, age: -0.2 - k * 0.8 });
    else for (const e of [-1, 1]) this.released.push({ from: b.id, down: false, id: b.id * 2 + (e > 0 ? 1 : 0), pos: add(b.pos, add(scale(side, e * 2.4), v3(0, -1.8, 0))), vel: v3(b.vel.x * 1.12, 0, b.vel.z * 1.12), age: 0 });
    this.log.push(`${this.job.who(b.id)} ${this.job.words.launched}`);
    if (this.out.every(o => o.leg === 'home')) this.say(this.job.words.away, true);
  }

  // The fighters

  shows(b: Fighter) { return this.awake.has(b.id); }
  protected contact(i: number) { const t = super.contact(i); return t && 'plan' in t && !this.shows(t) ? null : t; }
  protected post(b: Fighter) { return this.posts?.[b.id >= this.ahead ? 1 : b.id ? 2 : 0] ?? this.hold; }
  /** The bomber this one goes for: the nearest, or a damaged one that is not much further away. */
  private quarry(b: Fighter) { return this.out.map(o => ({ o, d: len(sub(o.pos, b.pos)) * (o.hurt ? 0.7 : 1) })).sort((p, q) => p.d - q.d)[0]?.o ?? null; }
  protected prey(b: Fighter, s: Flight): Flight {
    const own = super.prey(b, s);
    if (own !== s || !this.awake.has(b.id) || this.drawn.has(b.id)) return own;
    return this.quarry(b)?.body ?? s;
  }
  protected bomberOf(s: Flight) { return this.bombers.find(b => b.body === s) ?? null; }
  sheltered(s: Flight) { const b = this.bomberOf(s); return b ? b.state !== 'flying' : super.sheltered(s); }
  protected aware(b: Fighter, s: Flight, d: number) { return !!this.bomberOf(s) || super.aware(b, s, d); }
  protected presses(b: Fighter, s: Flight) { return !!this.bomberOf(s) || this.drawn.size < 2 || super.presses(b, s); }
  protected markOf(s: Flight) {
    const b = this.bomberOf(s);
    if (!b) return super.markOf(s);
    this.aimed++;
    this.log.push(`Missile fired at ${this.job.who(b.id).toLowerCase()}`);
    this.say(`Missile behind ${this.job.who(b.id).toLowerCase()}!`, true);
    return b.id + 2;
  }
  protected worth(i: number) { const b = this.fighters[i]; return b && this.at && this.bomberOf(this.prey(b, this.at)) ? 0.5 : 1; }
  get hunt() { const h = super.hunt; return h.targets.some(Boolean) ? h : { ...h, none: this.left ? 'No fighters yet. Staying with you' : 'The sky is clear. Staying with you' }; }

  /** The first group comes on the way out, the second one on the way home. */
  protected wake(s: Flight) {
    const { first, second } = { first: this.fighters.filter(b => b.id < this.ahead), second: this.fighters.filter(b => b.id >= this.ahead) };
    const near = (l: Fighter[], p: Vec3, r: number) => l.some(b => !b.gone && len(sub(b.pos, p)) < r), home = this.bombers.some(b => b.leg === 'home');
    for (const [group, go] of [[first, home || this.out.some(o => near(first, o.pos, this.job.commit))], [second, home]] as const) {
      const asleep = group.filter(b => !this.awake.has(b.id) && !b.gone);
      if (!asleep.length || !(go || !s.onGround && near(asleep, s.pos, DUEL.notice))) continue;
      for (const b of asleep) this.awake.add(b.id);
      const many = asleep.length > 1 ? 'Two fighters' : 'A fighter', lines = asleep.length > 1 ? 'are' : 'is';
      this.log.push(`${many} turned towards ${this.job.words.them}`);
      this.say(group === first ? `${many} from the sea ${lines} heading for ${this.job.words.them}` : `${many} from the south ${lines} trying to cut off ${this.job.words.them}`, true, 'GROUND');
      this.refresh(Infinity);
      if (!this.flying()[this.selected]) this.select(this.best(s));
    }
  }
  /** Five times a second: who attacks now, and who has turned on you. */
  private decide(s: Flight) {
    this.wake(s);
    for (const b of this.fighters) {
      const d = len(sub(b.pos, s.pos)), was = this.drawn.has(b.id), to = scale(sub(b.pos, s.pos), 1 / (d || 1));
      const behind = d < this.job.stalk && dot(axes(s.att).fwd, to) > 0.9 && dot(norm(b.vel), to) > 0.3, others = [...this.drawn].some(i => i !== b.id);
      if (was && !behind && this.time - (this.since.get(b.id) ?? 0) > this.job.keen) this.bored.set(b.id, this.time + this.job.rest);
      const idle = this.time < (this.bored.get(b.id) ?? 0);
      const wants = !b.gone && this.awake.has(b.id) && !this.sheltered(s) && super.aware(b, s, d) && (behind || !idle && (was ? d < this.job.lose : d < this.job.draw && !others));
      if (wants && !was) this.since.set(b.id, this.time);
      if (wants) this.drawn.add(b.id); else this.drawn.delete(b.id);
    }
  }

  prepare(seconds: number) {
    const parked = createFlight('runway');
    for (let t = 0; t < seconds; t += 1 / 60) {
      this.homeward(1 / 60);
      if (Math.floor(t * 5) !== Math.floor((t - 1 / 60) * 5)) this.decide(parked);
      for (const b of this.fighters) this.fly(b, this.prey(b, parked), 1 / 60);
    }
    this.refresh(Infinity);
  }
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    if ((this.look -= dt) <= 0) { this.look = 0.2; this.decide(s); }
    super.step(s, dt);
    if (!s.crashed && !s.onGround && this.bombers.some(b => b.state !== 'lost' && len(sub(b.pos, s.pos)) < this.job.body)) this.stop(s, `You collided with ${this.job.words.one}`);
  }

  // What hits the bombers

  protected other(target: number) { const b = this.bombers[target - 2]; return b && b.state !== 'lost' ? b : null; }
  /** Bombers come after the contacts, so that your own rounds can hit them by mistake. */
  protected alive() { return [...super.alive(), ...this.bombers.map(b => b.state === 'lost' ? null : b)]; }
  protected incoming(s: Flight, dt: number) {
    super.incoming(s, dt);
    for (const b of this.bombers) {
      if (b.state === 'lost') continue;
      const att = b.body.att;
      for (const r of this.bullets) if (r.age < 9 && closestPass(r, b, dt) < this.job.near) { r.age = 9; this.harm(b, b.frame.round(inside(att, passing(r, b, dt)), inside(att, sub(r.vel, b.vel)), this.job.round * this.skill.hurt)); }
      for (const m of this.missiles) {
        if (m.spent || m.target !== b.id + 2) continue;
        const d = sub(b.pos, m.pos), near = len(d), [low, high] = this.job.shock;
        if (closestPass(m, b, dt) < MISSILE.fuse) { m.spent = true; this.blast(m.pos, 9); this.harm(b, b.frame.burst(inside(att, passing(m, b, dt)), this.job.burst * (m.own ? m.own.hurt / DUEL.missile.hurt : 1) * this.skill.hurt, low + this.roll() * (high - low))); }
        else if (near < this.lure(b, m).near && !this.flared.has(m.id)) {
          this.flared.add(m.id);
          const { right, up } = axes(att);
          this.flare(b.pos, b.vel, right, up);
          const { chance, said } = this.lure(b, m);
          if (this.roll() < chance) { m.target = -1; this.say(said); }
        } else if (m.age > 2 && dot(d, m.vel) < 0) m.target = -1;
      }
    }
  }
  /** How near a missile must be before flares can draw it away, and how likely that is. */
  protected lure(_b: Bomber, _m: Missile) { return { near: 1400, chance: this.job.flares, said: this.job.words.flares ?? 'It followed our flares' }; }
  private harm(b: Bomber, worse: string[]) {
    const f = b.frame, who = this.job.who(b.id);
    if (b.state === 'lost') return;
    if (f.lost) { this.crash(b, 'break'); return; }
    if (f.state('engine') === 2 && f.state('engine2') === 2) { this.crash(b, 'engine'); return; }
    if (f.fire === null && worse.some(p => (p === 'fuel' || p === 'engine' || p === 'engine2') && f.state(p as 'fuel') === 2) && this.roll() < 0.5) { f.fire = 0; b.doomed = this.roll() < this.job.burns; this.say(`${who} is on fire!`, true); }
    if (b.hurt) return;
    if (!f.crippled) { if (worse.length) this.say(`${who} is hit but flying on`, true); return; }
    b.hurt = true;
    this.log.push(`${who} was badly damaged`);
    this.say(`${who} ${b.leg === 'out' ? this.job.words.failing : this.job.words.goingOn}`, true);
    if (!this.job.stubborn) b.leg = 'home';
  }
  private crash(b: Bomber, how: 'blast' | 'break' | 'engine') {
    b.state = 'lost';
    this.wreck(`bomber${b.id}`, this.job.kind, b.frame, { pos: b.pos, vel: b.vel, att: b.body.att }, how, this.job.boom);
    this.log.push(`${this.job.who(b.id)} was shot down`);
    this.say(`${this.job.who(b.id)} ${this.job.words.down}`, true, 'GROUND');
  }
  protected wound(h: Hit) {
    const b = this.bombers[h.target - this.known.length];
    if (!b) { super.wound(h); return; }
    const att = b.body.att, off = inside(att, h.off ?? v3());
    if (!this.own++) { this.log.push(this.job.planes > 1 ? 'Hit one of your own bombers' : `Hit ${this.job.words.them}`); this.say(this.job.words.stop ?? 'Stop! You are hitting us', true); }
    this.harm(b, h.by === 'gun' ? b.frame.round(off, inside(att, h.way ?? b.vel), DUEL.round) : b.frame.burst(off, DUEL.burst, DUEL.shock[0]));
  }

  protected conclude() {
    if (this.phase !== 'defend') return;
    const fail = (why: string) => { this.phase = 'failed'; this.failure = why; };
    if (this.lost > this.spare) fail(this.job.words.lost[this.lost - 1]);
    else if (this.bombers.every(b => !b.launched && (b.leg === 'home' || b.state === 'lost'))) fail(this.job.words.never);
    else if (!this.out.length) { this.phase = 'home'; this.recalled = true; }
  }

  // What you see and hear

  fix(s: Flight): Fix | null {
    const f = this.phase === 'defend' ? super.fix(s) : this.afterwards(s), b = this.lead1;
    return f ?? (this.out.length ? { source: 'FLY TO', name: this.job.label, pos: { ...b.pos }, vel: { ...b.vel } } : null);
  }
  others(s: Flight): Other[] { return [...super.others(s), ...this.bombers.filter(b => b.state !== 'lost').map(b => ({ pos: b.pos, vel: b.vel, name: b.name, type: TYPES[this.job.kind], side: 'friend' as const }))]; }
  alert(s: Flight): string {
    const own = super.alert(s);
    if (own) return own;
    const shot = this.missiles.find(m => !m.spent && m.target > 1);
    if (shot) return `Missile chasing ${this.job.who(shot.target - 2).toLowerCase()}`;
    const hunter = this.fighters.find(b => { const o = !b.gone && b.plan === 'attack' && this.bomberOf(this.prey(b, s)); return o && len(sub(o.pos, b.pos)) < 6000; });
    return hunter ? `A fighter is attacking ${this.job.words.them}. Get close to it and it must turn on you` : '';
  }
  objective(s: Flight): string {
    const { words } = this.job;
    if (this.phase === 'home') return words.home;
    if (this.phase !== 'defend') return '';
    const t = Math.ceil(this.toLaunch), clock = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`, going = this.out.some(b => b.leg === 'out');
    if (s.onGround) return words.waiting(this.passing > 0 ? clock(this.passing) : null);
    const near = Math.min(...this.out.map(b => len(sub(b.pos, s.pos)))), up = this.flying().filter(Boolean).length;
    return `${words.Them} ${(near / 1000).toFixed(near < 9950 ? 1 : 0)} km away, ${words.leg(going ? clock(t) : null)}. ${up ? `Fighters: ${up}. Keep them off ${words.them}` : near > 6000 ? words.join : 'Stay close and watch the radar'}`;
  }
}
