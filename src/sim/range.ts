import { Airframe, MIG29, type Plan, type Part, inside } from './airframe';
import { BOAT, BOATS } from './boats';
import { type Bomber, bomberAttitude, bomberVelocity, createBomber, hitsBomber, stepBomber } from './bomber';
import { PARTS, STUMP } from './border';
import { BURDEN, JETS, heft } from './burden';
import { ROAD, VEHICLES } from './column';
import { Damage } from './damage';
import type { Fighter, Sides } from './duel';
import { fighterAttitude } from './fighter';
import { type Flight, axes, headingOf } from './flight';
import { TANK } from './fuel';
import { GroundFire, type Post } from './groundFire';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Store, loadout } from './loadout';
import { type Quat, type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { Memory, eyesOn } from './memory';
import { safeHeight } from './nav';
import { clearLine, sourceOf } from './radar';
import { Scramble } from './scramble';
import { KINDS } from './strike';
import type { Outline } from './outline';
import { hull, watchtower } from './solid';
import { groundHeight } from './terrain';
import { BEAR, SEEN as BEAR_SEEN, TailGun, airframe, batter, giving, handle, outlineOf, running } from './tu95';
import { FLARES, escape, said } from './underFire';
import { ENDS, type Fate, Unit } from './unmanned';
import { type Hit, ROCKETS, type Target, force } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** What can be practised, one at a time and in any order. */
export type DrillId = 'fighters' | 'drones' | 'bombers' | 'ships' | 'tanks' | 'bombs' | 'defence';
type What = 'drone' | 'bomber' | 'boat' | 'landing' | 'warship' | 'tank' | 'apc' | 'truck' | 'bunker' | 'fuel' | 'gun' | 'radar' | 'sam' | 'flak' | 'tower';
interface Drill { name: string; text: string; /** What one of them is called in messages. */ one: string; /** Goes in front of how many are left. */ many: string; load: (Store | null)[]; what: What[]; /** Where they are, if not wherever you fly. */ at?: [number, number]; sea?: boolean }
const AIR: Drill['load'] = [null, null, null, null, 'rdr', 'rdr', 'ir', 'ir'];
/** The road and the open sea are the ones that missions over Gotland use too. The two fields are real open land, 1.6 km or more from the nearest mapped house. */
export const DRILLS: Record<DrillId, Drill> = {
  fighters: { name: 'Dogfight', text: 'MiG-29s that shoot back', one: 'fighter', many: 'MiG-29s', load: AIR, what: [] },
  drones: { name: 'Drones', text: 'Five slow attack drones', one: 'drone', many: 'Drones', load: AIR, what: ['drone', 'drone', 'drone', 'drone', 'drone'] },
  bombers: { name: 'Bombers', text: 'Two Tu-95s, high up, with tail guns', one: 'bomber', many: 'Bombers', load: AIR, what: ['bomber', 'bomber'] },
  ships: { name: 'Boats and ships', text: 'Fast boats, a landing ship and a warship', one: 'ship', many: 'Boats and ships', load: ['mk', 'gbu', 'ag', 'ag', 'asm', 'asm', null, null], what: ['landing', 'warship', 'boat', 'boat', 'boat', 'boat'], at: [35500, 9500], sea: true },
  tanks: { name: 'Tanks', text: 'A column on a forest road', one: 'target', many: 'Vehicles', load: ['mk', 'gbu', 'ffar', 'ffar', 'ag', 'ag', null, null], what: ['apc', 'tank', 'truck', 'tank', 'apc', 'tank', 'truck'], at: ROAD[0] as [number, number] },
  bombs: { name: 'Bombing', text: 'Bunkers, a control tower, a fuel store and trucks', one: 'target', many: 'Targets', load: ['mk', 'mk', 'gbu', 'gbu', 'sdb', 'sdb', null, null], what: ['bunker', 'bunker', 'bunker', 'fuel', 'truck', 'truck', 'tower'], at: [9000, -6600] },
  defence: { name: 'Air defence', text: 'Radars, missile trucks, guns and carriers', one: 'target', many: 'Targets', load: ['mk', 'gbu', 'ag', 'ag', 'arm', 'arm', null, null], what: ['radar', 'gun', 'gun', 'sam', 'flak', 'apc', 'apc'], at: [-3000, 25800] },
};
export const DRILL_IDS = Object.keys(DRILLS) as DrillId[];

export const RANGE = {
  /** Metres ahead at which aircraft appear, how high at least, and from how far they are replaced by new ones ahead of you. */
  far: { fighters: 14000, drones: 7000, bombers: 13000 } as Partial<Record<DrillId, number>>, height: { fighters: 3000, drones: 700, bombers: 4000 } as Partial<Record<DrillId, number>>, lost: 45000, /** Seconds between two looks from the tower. */ report: 10,
  /** Where you begin over the open sea, and how far from targets on the ground and at sea. */
  start: [30000, -12000] as [number, number], reach: 11000, keep: 20000, over: 1500,
  /** Seconds until new targets come once all are gone. */ again: 6,
  /** Radians a second in which each thing turns, so that nothing flies or sails away. */
  turn: { drone: 0.012, bomber: 0.012, boat: 0.03, landing: 0.004, warship: 0.004 } as Partial<Record<What, number>>,
  speed: { drone: 50, boat: BOATS.speed, landing: 6, warship: 6 } as Partial<Record<What, number>>,
  convoy: { speed: 8, gap: 45 },
};

interface Built { name: string; long: string; plan: Plan; /** What one cannon round does to the part it meets, where 1 destroys it. 0: it bounces off. */ round: number; reach: number; tall: number; blast: number; /** Ground missiles it takes, for what is not soft. */ hard?: number }
const BUILT: Record<Exclude<What, 'drone' | 'bomber'>, Built> = {
  boat: { name: 'BOAT', long: 'Boat', plan: BOAT, round: 0.42, reach: BOATS.reach, tall: BOATS.height, blast: 34 },
  landing: { ...KINDS.landing, hard: 1 }, warship: { ...KINDS.warship, hard: 2 },
  tank: { ...VEHICLES.tank, hard: 1 }, apc: VEHICLES.apc, truck: VEHICLES.truck,
  bunker: PARTS.bunker, fuel: PARTS.fuel, gun: PARTS.gun, radar: PARTS.radar, sam: VEHICLES.sam, flak: VEHICLES.flak, tower: PARTS.tower,
};

/** One target that is not a fighter. */
export interface Mark extends Post {
  what: What; vel: Vec3; heading: number; bank: number; reach: number; goneAt: number;
  /** A drone's insides, or a bomber's flight. */ unit?: Unit; body?: Bomber; outline?: Outline; /** The gun in its tail. */ tail?: TailGun; doom: number;
  /** Metres along the road. */ road: number;
}

/** Practice hits break nothing. */
class Unbreakable extends Damage { harm() { return false; } }

const SIDES: Sides = { foe: 'MIG-29', friend: 'GRIPEN', type: 'MiG-29', a: 'a MiG-29', hostile: 'a MiG-29', mine: 'one of our own Gripens', leave: 'one of our own Gripens. Leave it', one: 'one of our own' };
/** MiG-29s that come again and again. They fight as the fighters of the missions do. */
class Migs extends Scramble {
  private batch = 0;
  get flies() { return 'mig29' as const; }
  protected get sides() { return SIDES; }
  protected get endurance() { return Infinity; }
  protected heft(b: Fighter) { const k = BURDEN.russian; return heft({ kg: k.kg * b.missiles, area: k.area * b.missiles }, 'mig29', b.fuel); }
  protected wreck(...[key, kind, frame, ...rest]: Parameters<Scramble['wreck']>) { frame.fire ??= 0; super.wreck(this.key(key), kind, frame, ...rest); }
  /** Each wave has its own names, so that nobody is taken for a wreck that still falls. */
  key(name: string) { return `${name}w${this.batch}`; }
  clear() { for (const b of this.fighters) b.gone = 'left'; }
  /** New ones, coming towards you from here. */
  send(from: Vec3, way: Vec3) {
    this.batch++;
    this.lead = 0;
    Object.assign(this, { hold: { ...from } });
    this.fighters.forEach((b, i) => {
      const side = (i - (this.fighters.length - 1) / 2) * 1600;
      Object.assign(b, {
        pos: v3(from.x - way.z * side, from.y + i * 300, from.z + way.x * side), vel: scale(way, 230), up: v3(0, 1, 0), roll: 0, g: 1, throttle: 0.6, brake: false, nimble: 1, strain: undefined, frame: new Airframe(MIG29), gone: '',
        fuel: JETS.mig29.fuel, spilled: 0, doom: 0, plan: 'patrol', until: 0, missiles: this.skill.missiles, lock: 0, nextMissile: this.time, nextShot: this.time, burst: 0, owed: 0, wobble: v3(), climb: -Infinity, look: 0, side: i ? -1 : 1, flareAt: 0,
        judged: new Set<number>(), knows: 0, felt: 0, across: 0, calm: 0, worked: 0,
      });
    });
    this.refresh(Infinity);
  }
  /** Hurt and on its way home: it will not come back. */
  retire(s: Flight) {
    for (const b of this.up) if (b.plan === 'leave' && b.frame.fire === null && len(sub(b.pos, s.pos)) > 8000) { b.gone = 'left'; return true; }
    return false;
  }
}

/**
 * A practice range over Gotland: choose what to hunt, and change it in flight. Weapons, fuel and flares never run out, hits break
 * nothing, a crash puts you back in the air, and new targets come when the old ones are gone. Nothing is counted in the pilot log.
 */
export class Range extends GroundFire {
  readonly phase: 'fly' | 'home' | 'done' | 'failed' = 'fly';
  things: Mark[] = [];
  readonly migs: Migs;
  /** Targets destroyed since you began, in all drills. */
  score = 0;
  /** How many were left when they were last counted. */
  private known = 0;
  private wave = 0;
  private pause = 0;
  /** The column goes up and down the road. */
  private back = false;
  private readonly along: number[] = [0];
  private readonly memory = new Memory();
  /** Where the tower of the range last saw each drone. It calls one out when you no longer know where to look. */
  private report: { pos: Vec3; vel: Vec3 }[] = [];
  private reportAge = 0;

  constructor(public drill: DrillId = 'fighters', readonly level: Level = 'pilot', seed = 1) {
    super(seed, { rails: [...DRILLS[drill].load], pod: false }, level, DRILLS[drill].one, { turn: 260, hurt: 0, gun: 'anti-aircraft fire' });
    Object.assign(this, { damage: new Unbreakable() });
    for (let i = 1; i < ROAD.length; i++) this.along.push(this.along[i - 1] + Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]));
    this.migs = new Migs(this, 0, v3(), seed, loadout(0), level, (pos, vel, target, own) => this.launchAtYou(pos, vel, target, own));
  }

  // ---- What is there ----
  protected get posts(): Post[] { return this.things; }
  private get plan() { return DRILLS[this.drill]; }
  /** The targets are on the ground or at sea. */
  get surface() { return !!this.plan.at; }
  get sea() { return !!this.plan.sea; }
  private get all(): (Fighter | Mark)[] { return this.drill === 'fighters' ? this.migs.fighters : this.things; }
  get left() { return this.all.filter(t => !t.gone).length; }
  protected alive(): (Target | null)[] {
    return this.all.map(t => t.gone ? null : 'plan' in t || t.unit || t.body ? { pos: t.pos, vel: t.vel, reach: t.reach, frame: t.frame, ...('up' in t ? { up: t.up } : { bank: t.bank }), ...('unit' in t && t.unit ? { faint: 0.4 } : {}), ...('outline' in t ? { outline: t.outline } : {}) } : { pos: t.pos, vel: t.vel, reach: t.reach, is: this.plan.sea ? 'ship' as const : 'ground' as const, emits: t.radar, ...(t.what === 'landing' || t.what === 'warship' ? { solid: hull(t.what, t.heading, BUILT[t.what].tall) } : t.what === 'tower' ? { solid: watchtower(t.heading) } : {}) });
  }
  protected flying() { return this.all.map(t => !t.gone); }
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), fwd = axes(s.att).fwd;
    const cost = (i: number) => { const to = sub(this.all[i].pos, s.pos); return len(to) * (1.6 - 0.6 * dot(norm(to), fwd)) * (chased.has(i) ? 5 : 1); };
    return this.flying().flatMap((up, i) => up ? [i] : []).sort((a, b) => cost(a) - cost(b))[0] ?? -1;
  }
  private name(t: Fighter | Mark) { return 'plan' in t ? SIDES.foe : t.what === 'drone' ? 'DRONE' : t.what === 'bomber' ? 'TU-95' : BUILT[t.what].name; }
  /** Drones or bombers. The fighters have a picture of their own. */
  private get airborne() { return !this.surface && this.drill !== 'fighters'; }
  private inSight(s: Flight, t: { pos: Vec3 }) { return this.airborne ? eyesOn(s, t.pos, 'body' in t && t.body ? 'bomber' : 'drone') : len(sub(t.pos, s.pos)) < (this.plan.sea ? 11000 : 8000) && clearLine(s.pos, t.pos); }
  fix(s: Flight): Fix | null {
    const t = this.all[this.selected];
    if (!t || t.gone) return null;
    if (this.drill === 'fighters') return { ...this.migs.locate(s, this.selected)!, name: this.name(t) };
    const who = { name: this.name(t), ...(this.surface ? {} : { side: 'hostile' as const }), ...('body' in t && t.body ? { reach: t.reach } : {}) }, held = this.radar.tracks[this.selected];
    if (!this.surface && held && !this.inSight(s, t)) return { source: sourceOf(held), ...who, pos: held.pos, vel: held.vel };
    if (this.airborne && !this.inSight(s, t)) { const old = this.memory.fix(this.selected, who.name, this.time); return old ? { ...old, side: 'hostile' } : { source: 'GROUND', ...who, ...this.report[this.selected] }; }
    return { source: this.inSight(s, t) ? 'VISUAL' : 'GROUND', ...who, pos: { ...t.pos }, vel: { ...t.vel } };
  }
  others(s: Flight): Other[] {
    if (this.drill === 'fighters') return this.migs.sighted(s, this.selected).map(o => ({ ...o, name: SIDES.foe }));
    return this.all.flatMap((t, id) => {
      const at = this.surface || this.inSight(s, t) ? t : this.radar.tracks[id];
      return t.gone || id === this.selected || !at ? [] : [{ id, name: this.name(t), ...(this.surface ? {} : { side: 'hostile' as const }), pos: at.pos, vel: at.vel }];
    });
  }
  stalker(s: Flight) { return this.drill === 'fighters' ? this.migs.stalker(s) : null; }
  /** Aircraft that you have lost from sight, for the map. */
  get traces() { return this.drill === 'fighters' ? this.migs.traces.map(t => ({ ...t, name: SIDES.foe })) : this.surface ? [] : this.things.flatMap(t => t.gone || this.memory.age(t.id, this.time) === 0 ? [] : this.memory.trace(t.id, this.name(t), this.time, t.id === this.selected) ?? []); }
  private remember(s: Flight, dt: number) {
    if (!this.airborne) return;
    for (const t of this.things) this.memory.note(t.id, t.gone ? 'gone' : this.inSight(s, t) ? t.pos : this.radar.tracks[t.id]?.pos ?? null, this.time);
    if ((this.reportAge += dt) >= RANGE.report) this.survey();
  }
  private survey() { this.reportAge = 0; this.report = this.things.map(t => ({ pos: { ...t.pos }, vel: { ...t.vel } })); }
  watched(s: Flight) { return super.watched(s) ?? (this.drill === 'fighters' ? this.migs.watched(s) : null); }
  /** How a target lies in the air or on the ground. */
  attitude(t: Mark): Quat { return t.body ? bomberAttitude(t.body) : t.unit ? fighterAttitude(t) : fromHeadingPitch(t.heading, t.what === 'boat' ? 0.02 + len(t.vel) * 0.003 + Math.sin(this.time * 2.3 + t.id) * 0.03 : 0); }
  key(t: Mark) { return `mark${this.wave}-${t.id}`; }
  /** What burns or smokes, with its size. Ships only until they are under. */
  get burning() {
    return this.surface ? this.things.filter(t => t.gone ? !this.plan.sea || this.time - t.goneAt < 40 : t.frame.faults.length).map(t => ({ ...t.pos, size: !t.gone || t.what === 'boat' ? 0.2 : t.what === 'landing' || t.what === 'warship' || t.what === 'fuel' || t.what === 'bunker' ? 0.9 : 0.45 })) : [];
  }

  // ---- New targets ----
  /** Put the jet where the first drill begins, and its targets in place. */
  place(s: Flight) {
    const [x, z] = RANGE.start;
    s.pos = v3(x, 0, z);
    this.settle(s, Math.PI / 2, RANGE.over);
    this.begin(this.drill, s, true);
  }
  /** Straight and level at this height or higher, clear of the hills. */
  private settle(s: Flight, heading: number, height: number) {
    s.pos.y = Math.max(height, safeHeight(s.pos, heading));
    Object.assign(s, { att: fromHeadingPitch(heading, 0), vel: v3(Math.sin(heading) * 210, 0, -Math.cos(heading) * 210), rates: v3(), alpha: 0, g: 1, stalled: false, onGround: false, flown: true, crashed: null, wear: 0, broken: 0, still: 0 });
    // Nothing that was chasing you finds you again.
    for (const m of this.missiles) m.target = -1;
    this.aimed = 0;
  }
  /** Change to the next drill, or to a certain one. */
  cycle(s: Flight, to = DRILL_IDS[(DRILL_IDS.indexOf(this.drill) + 1) % DRILL_IDS.length]) {
    this.begin(to, s);
    this.news = `${this.plan.name}: ${this.plan.text}`;
  }
  private begin(drill: DrillId, s: Flight, first = false) {
    this.drill = drill;
    this.what = this.plan.one;
    this.weapons.hang({ rails: [...this.plan.load], pod: false });
    this.migs.clear();
    this.back = false;
    // Targets on the ground may be far away: begin within reach of them.
    const at = this.plan.at && v3(this.plan.at[0], 0, this.plan.at[1]);
    if (at && !s.onGround && (first || flat(at, s.pos) > RANGE.keep)) {
      const h = this.plan.sea ? Math.PI / 2 : Math.atan2(at.x, -at.z);
      s.pos = v3(at.x - Math.sin(h) * RANGE.reach, 0, at.z + Math.cos(h) * RANGE.reach);
      this.settle(s, h, RANGE.over);
    }
    this.fill(s);
  }
  /** A new wave of the same kind. */
  private fill(s: Flight) {
    this.wave++;
    this.pause = RANGE.again;
    // Whatever is still flying was meant for the old ones.
    for (const m of this.weapons.flying) m.target = -1;
    this.radar.tracks.length = 0;
    this.weapons.lock = 0;
    for (const t of this.things) this.weapons.patch(t.pos);
    this.things = [];
    this.sees = false; this.aimed = 0; this.reload = 0;
    const { plan, drill } = this;
    if (plan.at) this.plant(plan.what, plan.at);
    else {
      const h = headingOf(axes(s.att).fwd), out = v3(Math.sin(h), 0, -Math.cos(h)), from = add(s.pos, scale(out, RANGE.far[drill]!));
      from.y = Math.max(RANGE.height[drill]!, groundHeight(from.x, from.z) + 600, drill === 'drones' ? Math.min(s.pos.y, 1500) : Math.min(s.pos.y, 7000));
      if (drill === 'fighters') this.migs.send(from, scale(out, -1));
      else plan.what.forEach((what, i) => {
        const side = (i - (plan.what.length - 1) / 2) * (what === 'drone' ? 350 : 900), pos = v3(from.x - out.z * side, from.y + (i % 2) * 80, from.z + out.x * side), bear = what === 'bomber';
        // Drones fly away from you, bombers across in front of you.
        const heading = bear ? h + 1.2 : h, body = bear ? createBomber(pos, heading, BEAR.speed) : undefined, unit = bear ? undefined : new Unit('drone');
        this.put(what, pos, heading, { reach: bear ? 13 : 3.5, frame: unit ?? airframe(), unit, body, ...(body ? { outline: outlineOf(body), tail: new TailGun() } : {}), vel: body ? bomberVelocity(body) : scale(out, RANGE.speed.drone!) });
      });
    }
    this.memory.clear(); this.survey();
    this.known = this.left;
    this.selected = this.deselected ? -1 : Math.max(0, this.best(s));
  }
  private put(what: What, pos: Vec3, heading: number, more: Partial<Mark>) {
    this.things.push({ id: this.things.length, what, pos, vel: v3(), heading, bank: 0, reach: 6, frame: new Airframe([]), gone: false, goneAt: 0, radar: what === 'radar' || what === 'sam', armed: what === 'gun' || what === 'flak', ready: 0, burst: 0, owed: 0, off: v3(), doom: 0, road: 0, ...more });
  }
  private plant(list: What[], [x, z]: [number, number]) {
    const turn = this.roll() * Math.PI * 2;
    list.forEach((what, i) => {
      const k = BUILT[what as keyof typeof BUILT], a = turn + i * 2.4, out = this.plan.sea ? 500 + i * 330 : 60 + i * 55, px = x + Math.sin(a) * out, pz = z - Math.cos(a) * out;
      this.put(what, v3(px, (this.plan.sea ? 0 : groundHeight(px, pz)) + k.tall, pz), this.roll() * Math.PI * 2, { reach: k.reach, frame: new Airframe(k.plan), road: 300 + (list.length - 1 - i) * RANGE.convoy.gap });
    });
    this.move(0);
  }

  // ---- What happens ----
  private point(road: number) {
    let i = 1;
    while (i < this.along.length - 1 && this.along[i] < road) i++;
    const [ax, az] = ROAD[i - 1], [bx, bz] = ROAD[i], f = (road - this.along[i - 1]) / (this.along[i] - this.along[i - 1]);
    return v3(ax + (bx - ax) * f, 0, az + (bz - az) * f);
  }
  private move(dt: number) {
    if (this.drill === 'tanks') this.drive(dt);
    for (const t of this.things) {
      if (t.gone) continue;
      const turn = (RANGE.turn[t.what] ?? 0) * dt;
      if (t.body) {
        t.body.wantHeading = (t.body.wantHeading + turn) % (Math.PI * 2);
        handle(t.body, t.frame);
        stepBomber(t.body, v3(0, -1e6, 0), dt);
        t.vel = bomberVelocity(t.body);
      } else if (RANGE.speed[t.what]) {
        const engine = t.frame.state('engine'), speed = RANGE.speed[t.what]! * (t.unit?.pace ?? [1, 0.6, 0][engine]);
        t.heading += turn;
        // Drones keep clear of the ground.
        const climb = t.unit ? clamp(Math.max(0, groundHeight(t.pos.x + t.vel.x * 10, t.pos.z + t.vel.z * 10) + 250 - t.pos.y) * 0.2, 0, 12) : 0;
        t.vel = v3(Math.sin(t.heading) * speed, climb, -Math.cos(t.heading) * speed);
        t.pos = add(t.pos, scale(t.vel, dt));
      }
      if (this.surface) continue;
      this.stream(this.key(t), t.frame, t.pos, this.attitude(t), dt);
      const end: Fate = t.unit ? t.unit.step(dt) : t.frame.fire !== null && (t.frame.fire += dt) > t.doom ? 'blast' : '';
      if (end) this.down(t, end);
    }
  }
  private drive(dt: number) {
    const end = this.along[this.along.length - 1] - 30, all = this.things.filter(t => !t.gone), way = this.back ? -1 : 1;
    for (const t of all) {
      const v = RANGE.convoy.speed * [1, 0.6, 0][t.frame.state('engine')] * way;
      t.road += v * dt;
      const p = this.point(t.road), a = this.point(t.road - 12 * way), b = this.point(t.road + 12 * way), to = Math.atan2(b.x - a.x, a.z - b.z);
      t.heading += dt ? clamp(Math.atan2(Math.sin(to - t.heading), Math.cos(to - t.heading)), -1.2 * dt, 1.2 * dt) : to - t.heading;
      t.pos = v3(p.x, groundHeight(p.x, p.z) + BUILT[t.what as 'tank'].tall, p.z);
      t.vel = v3(Math.sin(to) * Math.abs(v), 0, -Math.cos(to) * Math.abs(v));
    }
    if (all.some(t => this.back ? t.road < 30 : t.road > end)) this.back = !this.back;
  }

  /** A bomber as its gunner needs it. */
  private crewed(t: Mark) { return t.body && t.tail && !t.gone ? { gun: t.tail, of: { body: t.body, pos: t.pos, vel: t.vel, frame: t.frame, gone: '' } } : null; }
  /** The gunners in the tails of the bombers. */
  private gunners(s: Flight, dt: number) {
    for (const t of this.things) { const c = this.crewed(t); c?.gun.step(c.of, s, { time: this.time, level: this.level, roll: () => this.roll(), bullets: this.bullets }, dt); }
  }

  /** Nothing runs out here. */
  private supply(s: Flight) {
    this.weapons.refill();
    this.flaresLeft = FLARES.count;
    this.shots = 99;
    s.fuel = TANK.normal;
    // Nobody reads this one.
    this.log.length = 0;
  }
  private lift(s: Flight) {
    const why = s.crashed;
    this.settle(s, headingOf(axes(s.att).fwd), Math.max(900, s.pos.y));
    this.news = `${why}. Practice only: you are back in the air`;
  }
  step(s: Flight, dt: number) {
    const { struck } = this;
    if (s.crashed) this.lift(s);
    this.supply(s);
    this.upkeep(s, dt);
    this.move(dt);
    // Without a radio, the range writes it on the screen.
    if (this.drill === 'fighters') this.news ||= this.behind(s, dt) ?? '';
    if (this.drill === 'fighters') { this.migs.run(s, dt); if (this.migs.retire(s)) { this.news = 'Damaged fighter driven off'; this.known--; } }
    this.defend(s, dt);
    this.gunners(s, dt);
    this.radar.primary = this.selected;
    this.radar.step(s, this.all.map(t => t.gone ? null : { pos: t.pos, vel: t.vel, ...('plan' in t ? { heat: t.throttle > 0.95 ? 1.3 : 1 } : this.surface ? { range: 20000, heat: 0.35 } : t.unit ? { range: 40000, heat: 0.3 } : { heat: 1.6 }) }), dt);
    this.remember(s, dt);
    for (const h of this.weapons.step(s, this.alive(), this.selected, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    if (this.struck > struck) this.news = 'You are hit. Practice only: nothing is broken';
    if (!s.onGround) for (const t of this.things) if (!t.gone && !this.surface && (t.body ? hitsBomber(t.body, s.pos) : len(sub(t.pos, s.pos)) < 6)) this.stop(s, `You flew into a ${this.plan.one}`);
    if (s.crashed) this.lift(s);
    this.score += Math.max(0, this.known - this.left);
    this.known = this.left;
    this.rearm(s, dt, false);
    if (!this.left) { if ((this.pause -= dt) <= 0) { this.fill(s); this.news = this.surface ? 'New targets are in place' : 'New targets ahead of you'; } return; }
    if (!this.flying()[this.selected]) this.select(this.best(s));
    // Left far behind: new ones, instead of a long way back.
    if (!this.surface && !s.onGround && this.all.every(t => t.gone || len(sub(t.pos, s.pos)) > RANGE.lost)) { this.migs.clear(); this.fill(s); this.news = 'They were too far away. New targets ahead of you'; }
  }

  private wound(h: Hit) {
    if (this.drill === 'fighters') { this.migs.take(h); return; }
    const t = this.things[h.target];
    if (!t || t.gone) return;
    if (t.unit) {
      const { fate, seen } = t.unit.strike(h, fighterAttitude(t), this.roll()), end = fate || (t.unit.astray ? 'guidance' as const : '');
      if (end) this.down(t, end); else if (seen) this.news = seen;
    } else if (t.body) this.batter(t, h);
    else this.smash(t, h);
  }
  private batter(t: Mark, h: Hit) {
    const f = t.frame, was = running(f), worse = batter(f, this.attitude(t), t.vel, h, this.roll()), now = running(f);
    if (f.lost) { this.down(t, 'break', h.by); return; }
    if (now < 2) { this.down(t, 'engine', h.by); return; }
    if (f.fire === null && (now < was || worse.includes('fuel') && f.state('fuel') === 2) && this.roll() < BEAR.burn) { f.fire = 0; t.doom = BEAR.fire; this.news = 'The bomber is on fire'; }
    else if (now < was) this.news = `One of its engines has stopped. ${now} left`;
    else if (worse.length) this.news = BEAR_SEEN[worse[0]] ?? 'Hits on one of its engines. It is smoking';
  }
  /** An aircraft falls. */
  private down(t: Mark, how: Exclude<Fate, ''>, by: Hit['by'] = 'gun') {
    if (t.gone) return;
    t.gone = true; t.goneAt = this.time;
    const att = this.attitude(t);
    this.wreck(this.key(t), t.body ? 'tu95' : 'drone', t.frame, { pos: t.pos, vel: t.vel, bank: t.body?.bank ?? t.bank, att }, how, t.body ? 40 : 14, t.body && how !== 'guidance' ? giving(t.frame, att, t.pos, how, by) : undefined);
    this.tell(t.body ? 'Bomber shot down' : `Drone down: ${ENDS[how]}`);
  }
  private tell(what: string) { this.news = `${what}. ${this.left ? `${this.left} left` : 'That was the last one. New ones are coming'}`; }
  /** A hit on something on the ground or at sea. */
  private smash(t: Mark, h: Hit) {
    const k = BUILT[t.what as keyof typeof BUILT], f = t.frame, att = this.attitude(t), off = inside(att, h.off ?? v3()), way = norm(h.way ? inside(att, h.way) : v3(0, 0, 1)), tank = t.what === 'tank';
    if (h.by === 'gun') {
      if (!k.round || tank && way.z <= 0.5) { this.news = tank ? 'The cannon does nothing to a tank from here. Come from behind, or use a missile or bomb' : `The cannon does nothing to a ${this.plan.one} like this. Use a bomb`; return; }
      if (tank) { f.harm('engine', k.round); } else {
        const large = t.what === 'landing' || t.what === 'warship', worse = f.round(off, way, k.round);
        if (t.what === 'tower') f.hold('fuselage', STUMP);
        // A large ship only loses that part, and floats until its hull gives way.
        if (large && !f.lost) {
          const part = worse.find(p => p !== 'fuselage') ?? worse[0], out = part && f.state(part) === 2;
          if (part === 'engine') this.news = `${k.long}: ${out ? 'its engine is out. It is dead in the water' : 'its engine is smoking'}`;
          else if (part === 'guns' || part === 'radar') this.news = `${k.long}: its ${part} ${part === 'guns' ? out ? 'are silent' : 'are damaged' : out ? 'is out' : 'is damaged'}`;
          else if (part) this.news = `${k.long} damaged${out ? ' badly' : ''}`;
          return;
        }
      }
    } else {
      const all = force(h, !k.hard) / (k.hard ?? 1) * (tank && h.kind === 'ffar' ? ROCKETS.tank : 1), near = (p: Plan[number]) => len(sub(v3(...p.at), off));
      const at: Part = h.kind === 'arm' && t.radar ? 'radar' : ([...k.plan].filter(p => p.part !== 'fuselage').sort((a, b) => near(a) - near(b))[0] ?? k.plan[0]).part;
      for (const p of k.plan) if (p.part === at || p.part === 'fuselage') f.harm(p.part, p.part === at ? all : all * 0.8);
    }
    if (!f.lost && !f.faults.some(p => f.state(p) === 2)) {
      if (h.by === 'missile' && h.kind !== 'ffar') this.blast(t.pos, 20);
      if (h.by === 'missile') this.news = `${k.long} hit, but not destroyed`;
      return;
    }
    t.gone = true; t.goneAt = this.time; t.vel = v3();
    this.weapons.patch(t.pos);
    this.blast(t.pos, k.blast);
    if (t.radar) { this.sees = false; this.aimed = 0; }
    this.tell(`${k.long} ${this.plan.sea ? 'sunk' : 'destroyed'}`);
  }

  // ---- What you read ----
  alert(s: Flight): string {
    const m = this.threat(s), r = this.watched(s);
    if (m) return `${m.heat ? 'Heat seeker' : 'Radar missile'}, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, m.heat ? 'Drop flares (H), afterburner off, turn hard' : 'Get low, turn hard, drop chaff (H)')}`;
    if (this.drill === 'fighters') { const t = this.migs.alert(s); return t.startsWith('Fighter') ? t : ''; }
    if (this.things.some(t => { const c = this.crewed(t); return c?.gun.covers(c.of, s); })) return 'Tail gun! Get out from behind the bomber: attack from the side, from below or from ahead';
    return r ? `Radar sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}` : '';
  }
  objective(_s: Flight): string {
    const { left } = this;
    return `PRACTICE RANGE: ${this.plan.name.toUpperCase()}\n${left ? `${this.plan.many} left: ${left}` : 'New targets are coming'}. Destroyed: ${this.score}\nJ brings other targets`;
  }
}
