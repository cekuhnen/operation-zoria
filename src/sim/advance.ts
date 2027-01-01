import { Airframe, type Part } from './airframe';
import type { Blast } from './armed';
import { type Edge, type Mark, type Spot, type What, big, clock, count, sub, radarsLeft } from './border';
import { COLUMN, VEHICLES } from './column';
import type { Flight } from './flight';
import { Flown, type Flyer, HUNTER } from './flyers';
import { type Fix, type Other, random } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { Pair, YAVIR } from './pair';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import type { Hunt } from './wingman';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/**
 * Real open fields on the Ukrainian side of the border, 1.5 km or more from the nearest mapped house over their whole length, the deepest in Ukraine
 * first. Who holds them, and that anybody attacks there, is invented. `at`: where the troops want to get to, `turn`: which way they drive, degrees from north.
 */
export const LANES: { at: Spot; turn: number; radars: Spot[] }[] = [
  { at: [44500, -21000], turn: 75, radars: [[50000, -21750], [51750, -23750], [49250, -14750]] },
  { at: [49000, -22000], turn: 45, radars: [[53000, -21500], [52000, -26000], [53750, -28000]] },
  { at: [44000, -24500], turn: 0, radars: [[40750, -28000], [39000, -30000], [41750, -31250]] },
  { at: [39500, -29500], turn: 90, radars: [[43250, -31250], [41500, -33250], [43500, -25500]] },
];
export const ADVANCE = {
  /** Metres to go, metres a second, and metres between two vehicles along the way and to the side. */
  long: 4600, speed: 8, gap: 75, side: 65,
  /** How far along the way their three lines are, how near the troops go to one that still fires, from how far they mark it for you, and from how far both sides shoot. */
  lines: [1300, 2600, 3900], hold: 1000, mark: 2700, fire: 1250,
  /** Seconds the troops wait for you once they are ready, and how near you have to be. */
  wait: 90, near: 17000,
  /** What one hit does to a vehicle, and the chance of a hit for your own side while you are near: alone they only keep their heads down, or time would win the battle for them. */
  hurt: 0.5, ours: 0.06,
  /**
   * What you see of the fight on the ground. `tank`, `apc`: how fast a round flies, how many follow each other, seconds between two, and metres they spread.
   * `most`: how many times larger than life a burst is drawn from far away, so that nobody sees it from the airfield. `smoke`: seconds the smoke at the muzzle stays.
   */
  guns: { tank: { speed: 1500, rounds: 1, gap: 0, spread: 0 }, apc: { speed: 950, rounds: 7, gap: 0.16, spread: 9 }, most: 3, smoke: 5 },
  /** Attack helicopters: from how far they shoot, seconds between two missiles, how many they have, and the chance of a hit. */
  helo: { stand: 3600, rest: 21, load: 6, hit: 0.42, ...HUNTER },
  /** Bombers that fly in low. `spread`: how near a vehicle must be to be hit by its bombs. */
  raider: { speed: 245, height: 260, from: 30000, spread: 110, hit: 0.4 },
  /**
   * Soldiers on foot with shoulder-fired missiles, hidden beside a line. `along`, `side`: metres from the middle of the line. They need your hot
   * exhaust: from ahead they reach only the share `ahead` of their range. `forget`: how fast they lose what they have seen of you, compared with how
   * fast they gain it, so a second pass is worse than the first. `eyes`: how near you must be to notice them yourself. `passed`: metres behind the
   * first vehicle at which the troops have taken them prisoner.
   */
  team: { along: [-150, 350], side: [380, 800], ahead: 0.4, forget: 0.12, eyes: 700, passed: 250, danger: 25, ...COLUMN.shoulderFired },
};
/**
 * `armour`: dug-in vehicles in each of the three lines. `helos`: helicopters in each wave, `raiders`: bombers, one after the other. `troops`: vehicles, of which `need` have to arrive.
 * `start`: seconds until they are ready. There is no time limit. `hit`: chance that a dug-in gun hits.
 * `teams`: hidden missile teams on foot, each at another line, `stings`: missiles each of them has, `wary`: seconds they must see you before they fire.
 */
export const ADVANCE_LEVELS: Record<Level, { armour: number[]; helos: number[]; raiders: number; radars: number; guns: number; troops: number; need: number; start: number; hit: number; reload: number; flares: number; teams: number; stings: number; wary: number }> = {
  cadet: { armour: [1, 2, 2], helos: [1], raiders: 1, radars: 1, guns: 1, troops: 7, need: 4, start: 300, hit: 0.2, reload: 14, flares: 0.1, teams: 1, stings: 1, wary: 20 },
  pilot: { armour: [2, 2, 2], helos: [2], raiders: 1, radars: 1, guns: 1, troops: 8, need: 4, start: 270, hit: 0.24, reload: 13, flares: 0.2, teams: 1, stings: 2, wary: 17 },
  veteran: { armour: [2, 2, 2], helos: [2, 1], raiders: 1, radars: 1, guns: 2, troops: 9, need: 4, start: 250, hit: 0.24, reload: 12, flares: 0.25, teams: 2, stings: 1, wary: 14.5 },
};
/** So many vehicles more or fewer, spread over the lines from the last one back. A line never falls below one. */
const dugIn = (lines: number[], more: number) => { const out = [...lines]; for (let i = 0; i < Math.abs(more); i++) { const at = out.length - 1 - i % out.length; out[at] = clamp(out[at] + Math.sign(more), 1, 4); } return out; };
/** The same as earlier days of a campaign have changed it. */
export function advanceRules(level: Level, edge?: Edge) {
  const base = ADVANCE_LEVELS[level];
  return { ...base, armour: dugIn(base.armour, edge?.armour ?? 0), helos: edge?.calm ? [] : base.helos, radars: radarsLeft(base.radars, edge), troops: base.troops + (edge?.last ? 1 : 0) };
}
/** When each wave of helicopters and each bomber comes, as a share of the way. */
const WAVES = [0.2, 0.62], RAIDS = [0.42, 0.75];

/** One vehicle of the Ukrainian troops. It breaks part by part, like every other. */
export interface Troop { id: number; what: 'tank' | 'apc'; pos: Vec3; vel: Vec3; heading: number; road: number; side: number; frame: Airframe; /** Destroyed, or stopped for good. */ gone: boolean; goneAt: number; ready: number }
/** A hidden missile team: the line it guards, missiles left, seconds it has seen you and Two, seconds until it can fire again, and when it last fired. */
export interface Team { mark: Mark; line: number; left: number; aim: number; aimTwo: number; wait: number; firedAt: number }
/** A round of a tank or a carrier on its way. `age` is below zero until it is fired, `left`: seconds until it lands. `from` is the muzzle. */
export interface Shell { id: number; what: 'tank' | 'apc'; from: Vec3; pos: Vec3; vel: Vec3; age: number; left: number; land: (() => void) | null }
/** A missile from a helicopter against a vehicle. It needs its helicopter all the way. */
export interface Dart { id: number; by: Flyer; at: Troop; pos: Vec3; vel: Vec3; age: number; good: boolean }

/**
 * Ukrainian troops drive through three lines of dug-in armour to free a piece of occupied land. They mark each line for you as they come near it, and
 * stop in front of it until it is silent. Meanwhile helicopters shoot at them from far away and bombers come in low. Every situation here is invented.
 */
export class Advance extends Flown {
  readonly rules: (typeof ADVANCE_LEVELS)[Level];
  readonly goal: Vec3;
  /** Radians clockwise from north, the way they drive. */ readonly lie: number;
  readonly troops: Troop[] = [];
  readonly darts: Dart[] = [];
  readonly teams: Team[] = [];
  /** Rounds in the air, and for a while the smoke where they were fired. */
  readonly shells: Shell[] = [];
  private shellId = 0;
  /** Seconds until the troops are ready, and whether they have set off. */ due: number;
  rolling = false;
  /** They are standing in front of a line that still fires. */ held = false;
  /** They had you above them when they set off. */ met = false;
  private readonly line = new Map<number, number>();
  private readonly marked = new Set<number>();
  private waited = 0;
  private shotsAtTroops = 0;

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot', edge: Edge = {}) {
    super(seed, load, level, 'ag', edge);
    const r = this.rules = advanceRules(level, edge);
    const place = LANES[edge.site ?? Math.floor(this.roll() * LANES.length)], a = this.lie = place.turn * Math.PI / 180;
    this.goal = v3(place.at[0], groundHeight(...place.at), place.at[1]);
    this.due = r.start;
    r.armour.forEach((n, i) => {
      for (let k = 0; k < n; k++) {
        const t = this.put(k % 2 ? 'dugapc' : 'dugtank', this.on(ADVANCE.lines[i] + (this.roll() - 0.5) * 120, (k - (n - 1) / 2) * 190 + (this.roll() - 0.5) * 70), a + Math.PI + (this.roll() - 0.5) * 0.5, false);
        this.line.set(t.id, i);
        t.ready = this.roll() * r.reload;
      }
    });
    for (let i = 0; i < r.guns; i++) this.put('gun', this.on([4250, 2950][i], [-330, 360][i]));
    for (const p of place.radars.slice(0, r.radars)) this.put('radar', p);
    // They have dice of their own, so the rest of the mission stays as it was without them.
    const dice = random(seed * 31 + 7), k = ADVANCE.team, between = ([a, b]: number[]) => a + dice() * (b - a), lines = ADVANCE.lines.map((_, i) => ({ i, d: dice() })).sort((a, b) => a.d - b.d).slice(0, r.teams);
    for (const { i } of lines) this.teams.push({ mark: this.put('team', this.on(ADVANCE.lines[i] + between(k.along), between(k.side) * (dice() < 0.5 ? -1 : 1)), a + Math.PI, false), line: i, left: r.stings, aim: 0, aimTwo: 0, wait: 0, firedAt: -Infinity });
    for (let i = 0; i < r.troops; i++) {
      const what = i % 3 === 0 ? 'tank' : 'apc', t: Troop = { id: i, what, pos: v3(), vel: v3(), heading: a, road: -Math.floor(i / 2) * ADVANCE.gap - (i % 2) * 30, side: (i % 2 ? 1 : -1) * ADVANCE.side, frame: new Airframe(VEHICLES[what].plan), gone: false, goneAt: 0, ready: this.roll() * 14 };
      this.troops.push(t);
      this.stand(t);
    }
    r.helos.forEach((n, wave) => { for (let i = 0; i < n; i++) this.flyers.push(this.flyer('helo', wave, i, ADVANCE.helo.load)); });
    for (let i = 0; i < r.raiders; i++) this.flyers.push(this.flyer('raider', i, 0, 1));
    if (edge.last && edge.jets) {
      const meet = v3(20000, 2600, -17000);
      const g = this.guests = new Pair({ ...YAVIR, together: 'We see you. We take the radars, you help the troops. Stay low until they are down' }, meet, norm(v3(0.62, 0, -0.78)), 150 + Math.hypot(meet.x, meet.z) / 210);
      g.short(edge.jets);
    }
  }
  /** A place along the way: metres from the start, and to the right of it. */
  on(along: number, side: number): Spot { const s = Math.sin(this.lie), c = Math.cos(this.lie), k = along - ADVANCE.long; return [this.goal?.x + k * s + side * c, this.goal?.z - k * c + side * s]; }
  private stand(t: Troop) { const [x, z] = this.on(t.road, t.side); t.pos = v3(x, groundHeight(x, z) + VEHICLES[t.what].tall, z); }
  protected get luck() { return this.rules.flares; }
  /** The MiG-29s, if they fly along today. */
  get pair() { return this.guests as Pair | null; }
  prepare(seconds: number) { super.prepare(seconds); this.due -= seconds; this.guests?.prepare(seconds); }
  protected get centre() { return this.goal; }

  // ---- The troops ----
  get able() { return this.troops.filter(t => !t.gone); }
  get lost() { return this.troops.filter(t => t.gone).length; }
  get arrived() { return this.troops.filter(t => !t.gone && t.road >= ADVANCE.long).length; }
  /** The first vehicle that still drives. */
  get lead(): Troop { return this.able.sort((a, b) => b.road - a.road)[0] ?? this.troops[0]; }
  /** Share of the way that is done, 0 to 1. */
  get done() { return clamp(this.lead.road / ADVANCE.long, 0, 1); }
  private along(t: Mark) { return ADVANCE.lines[this.line.get(t.id)!]; }
  get dug() { return this.targets.filter(t => this.line.has(t.id) && !t.gone); }
  /** The next line that still fires. */
  private get front() { return Math.min(Infinity, ...this.dug.map(t => this.along(t)).filter(m => m > this.lead.road)); }

  private drive(s: Flight, dt: number) {
    if (!this.rolling) {
      if (this.phase !== 'strike') return;
      this.due -= dt;
      if (this.due <= 0) this.waited += dt;
      const near = !s.onGround && flat(s.pos, this.lead.pos) < ADVANCE.near;
      if (this.due > 0 || !near && this.waited < ADVANCE.wait) return;
      this.rolling = true;
      this.met = near;
      this.log.push('The troops set off');
      this.calls.push({ from: 'TROOPS', text: near ? 'We see you above us. We are moving' : 'We cannot wait any longer. We are moving without you', urgent: true });
    }
    const stop = this.front - ADVANCE.hold, was = this.held;
    this.held = this.lead.road >= stop - 5;
    if (this.held && !was) this.calls.push({ from: 'TROOPS', text: `Armour in front of us. We have marked ${count(this.dug.filter(t => this.along(t) === this.front).length)} for you`, urgent: true });
    if (!this.held && was) this.calls.push({ from: 'TROOPS', text: this.dug.some(t => this.along(t) > this.lead.road) ? 'That line is silent. We are moving on' : 'The way is free. We are moving on', urgent: false });
    const order = [...this.able].sort((a, b) => b.road - a.road);
    for (const t of this.troops) {
      // Each has its own place in the line, so nobody runs into anybody when they stop.
      const rank = order.indexOf(t), room = Math.min(stop - rank * 38, ADVANCE.long + 20 + (this.troops.length - rank) * 12), pace = t.frame.state('engine') ? 0.6 : 1, go = !t.gone && t.road < room;
      const v = go ? ADVANCE.speed * pace : 0;
      t.road += v * dt;
      t.vel = v3(Math.sin(this.lie) * v, 0, -Math.cos(this.lie) * v);
      if (v) this.stand(t);
    }
  }
  /** They mark a line as soon as they are near it. */
  private pointOut() {
    ADVANCE.lines.forEach((m, i) => {
      if (this.marked.has(i) || !this.rolling || this.lead.road < m - ADVANCE.mark) return;
      this.marked.add(i);
      const all = this.dug.filter(t => this.line.get(t.id) === i);
      for (const t of all) t.known = true;
      if (all.length && !this.picked) this.select(all[0].id);
    });
  }
  /** Once the troops are on their way, both sides shoot at each other whenever they are near enough. */
  private duel(s: Flight, dt: number) {
    const r = this.rules, covered = !s.onGround && flat(s.pos, this.lead.pos) < ADVANCE.near;
    if (!this.rolling) return;
    for (const t of this.dug) {
      const to = this.able.filter(q => flat(q.pos, t.pos) < ADVANCE.fire);
      if (!to.length || (t.ready -= dt) > 0) continue;
      t.ready = r.reload * (0.8 + this.roll() * 0.4) * (t.frame.faults.length ? 1.5 : 1);
      const at = to[Math.floor(this.roll() * to.length)], hit = this.roll() < r.hit;
      this.fire(t.what === 'dugtank' ? 'tank' : 'apc', t.pos, at.pos, () => this.shell(at, hit, ADVANCE.hurt, true));
    }
    for (const t of this.able) {
      if ((t.ready -= dt) > 0) continue;
      const at = this.dug.filter(q => flat(q.pos, t.pos) < ADVANCE.fire)[0];
      if (!at) continue;
      t.ready = 14;
      const [x, z] = [at.pos.x + (this.roll() - 0.5) * 40, at.pos.z + (this.roll() - 0.5) * 40], beside = v3(x, groundHeight(x, z), z), hit = this.roll() < ADVANCE.ours && covered;
      this.fire(t.what, t.pos, hit ? at.pos : beside, () => {
        if (!hit || at.gone) { this.blast(beside, 5, undefined, { shell: 'earth', most: ADVANCE.guns.most }); return; }
        this.blast(at.pos, 5, undefined, { shell: 'metal', most: ADVANCE.guns.most });
        if (at.frame.harm('warhead', 0.5) && at.frame.state('warhead') === 2) { this.theirs = true; this.lose(at, 'the troops'); this.theirs = false; }
      });
    }
  }
  /** What the troops destroy is not drawn larger from far away, as your own hits are. */
  private theirs = false;
  protected blast(pos: Vec3, size: number, vel?: Vec3, more: Pick<Blast, 'shell' | 'most'> = {}) { super.blast(pos, size, vel, this.theirs ? { most: ADVANCE.guns.most, ...more } : more); }
  /** A tank fires one shell, a carrier a burst. `land` happens when the last round is there. */
  private fire(what: 'tank' | 'apc', by: Vec3, at: Vec3, land: () => void) {
    const k = ADVANCE.guns[what], way = norm(v3(at.x - by.x, 0, at.z - by.z));
    for (let i = 0; i < k.rounds; i++) {
      // The spread is only for the eye, so it does not use up the dice of the mission.
      const id = this.shellId++, off = (n: number) => (((id * n) % 1) - 0.5) * k.spread, last = i === k.rounds - 1;
      const from = v3(by.x + way.x * 5, by.y + 0.4, by.z + way.z * 5), to = v3(at.x + off(0.618034), 0, at.z + off(0.754878)), y = last ? at.y : groundHeight(to.x, to.z), gap = v3(to.x - from.x, y - from.y, to.z - from.z), left = len(gap) / k.speed;
      this.shells.push({ id, what, from, pos: { ...from }, vel: scale(gap, 1 / left), age: -i * k.gap, left, land: last ? land : null });
    }
  }
  private shoot(dt: number) {
    for (const q of this.shells.splice(0)) {
      q.age += dt;
      if (q.age > 0 && q.left > 0) {
        q.left -= dt;
        q.pos = add(q.pos, scale(q.vel, dt));
        if (q.left <= 0) { if (q.land) q.land(); else this.weapons.impacts.push({ pos: v3(q.pos.x, groundHeight(q.pos.x, q.pos.z), q.pos.z), vel: q.vel, age: 0 }); }
      }
      if (q.left > 0 || q.age < ADVANCE.guns.smoke) this.shells.push(q);
    }
  }
  /** A shell or a missile lands on a vehicle, or beside it. */
  private shell(t: Troop, hit: boolean, power = ADVANCE.hurt, gun = false) {
    const most = ADVANCE.guns.most;
    this.shotsAtTroops++;
    if (!hit || t.gone) { const [x, z] = [t.pos.x + (this.roll() < 0.5 ? -1 : 1) * (12 + this.roll() * 20), t.pos.z + (this.roll() - 0.5) * 40]; this.blast(v3(x, groundHeight(x, z), z), 6, undefined, gun ? { shell: 'earth', most } : { most }); return; }
    this.blast(t.pos, 8, undefined, gun ? { shell: 'metal', most } : { most });
    const parts = t.frame.plan.map(p => p.part), at: Part = parts[Math.floor(this.roll() * parts.length)];
    t.frame.harm(at, power);
    if (at !== 'fuselage') t.frame.harm('fuselage', power * 0.6);
    if (!parts.some(p => t.frame.state(p) === 2)) return;
    t.gone = true;
    t.goneAt = this.time;
    t.vel = v3();
    this.blast(t.pos, 20, undefined, { most });
    this.log.push(`The troops lost ${t.what === 'tank' ? 'a tank' : 'a carrier'}`);
    this.calls.push({ from: 'TROOPS', text: `We lost a vehicle. ${big(count(this.able.length))} left`, urgent: true });
  }

  // ---- Soldiers with shoulder-fired missiles ----
  /** They follow the heat of an engine and send nothing out, so only the smoke gives them away. One missile at a time is in the air. */
  private ambush(s: Flight, dt: number) {
    const k = ADVANCE.team, two = this.wing && !this.wing.down ? this.wing : null;
    for (const t of this.teams) {
      const { mark } = t;
      if (!this.there(mark)) continue;
      if (this.lead.road > ADVANCE.lines[t.line] + k.along[1] + k.passed) {
        mark.away = true;
        this.calls.push({ from: 'TROOPS', text: 'We have taken a missile team prisoner', urgent: false });
        continue;
      }
      t.wait -= dt;
      const eye = add(mark.pos, v3(0, 1, 0));
      const sees = (p: Flight) => {
        const d = sub(p.pos, mark.pos), range = len(d), away = dot(d, p.vel) / (range * len(p.vel) || 1);
        return !p.onGround && t.left > 0 && range > k.near && range < (p.burning ? k.lit : k.far) * (k.ahead + (1 - k.ahead) * (away + 1) / 2) && d.y > k.low && clearLine(eye, p.pos);
      };
      const watch = (had: number, on: boolean) => clamp(had + (on ? dt : -dt * k.forget), 0, this.rules.wary);
      t.aim = watch(t.aim, sees(s));
      // They watch one jet at a time, and you first.
      t.aimTwo = watch(t.aimTwo, !t.aim && !!two && sees(two.body));
      if (t.wait > 0 || this.missiles.some(m => !m.spent && m.target >= 0)) continue;
      const at = t.aim >= this.rules.wary && sees(s) ? s : two && t.aimTwo >= this.rules.wary && sees(two.body) ? two.body : null;
      if (!at) continue;
      t.left--;
      t.wait = k.reload;
      t.aim = t.aimTwo = 0;
      t.firedAt = this.time;
      // The smoke shows where they are.
      this.pinpoint(mark);
      this.launchAtYou(add(mark.pos, v3(0, 1, 0)), scale(norm(add(norm(sub(at.pos, mark.pos)), v3(0, 0.25, 0))), 80), at === s ? 0 : 1, k.own);
      this.news = at === s ? 'Smoke trail! Shoulder-fired missile' : 'A missile team fired at Two';
      // Two calls out missiles at you. Alone, you hear it from the troops.
      if (at === s && !two) this.calls.push({ from: 'TROOPS', text: 'Missile from the ground! Break!', urgent: true });
    }
  }
  /** Whoever has just fired at you is somebody Two may protect you from. */
  protected menaces(s: Flight) { return [...super.menaces(s), ...this.teams.filter(t => this.there(t.mark) && this.time - t.firedAt < ADVANCE.team.danger).map(t => t.mark.id)]; }

  // ---- Helicopters and bombers ----
  private come(f: Flyer) {
    const s = Math.sin(this.lie), c = Math.cos(this.lie), side = (f.what === 'helo' ? (f.spot.x ? 1 : -1) * 900 : this.roll() < 0.5 ? 2500 : -2500), far = f.what === 'helo' ? 15000 : ADVANCE.raider.from;
    const x = this.goal.x + s * far + c * side, z = this.goal.z - c * far + s * side;
    f.pos = v3(x, groundHeight(x, z) + (f.what === 'helo' ? ADVANCE.helo.height : ADVANCE.raider.height), z);
    f.gone = '';
    f.heading = this.lie + Math.PI;
    f.vel = scale(v3(-s, 0, c), f.what === 'helo' ? ADVANCE.helo.speed : ADVANCE.raider.speed);
    f.spot = v3(side, 0, 0);
  }
  private air(s: Flight, dt: number) {
    for (const f of this.flyers) {
      if (f.gone === 'later') {
        if (this.phase !== 'strike' || !this.rolling || this.done < (f.what === 'helo' ? WAVES : RAIDS)[f.wave]) continue;
        const first = !this.flyers.some(q => q !== f && q.what === f.what && q.wave === f.wave && q.gone !== 'later');
        this.come(f);
        if (first) { const n = this.flyers.filter(q => q.what === f.what && q.wave === f.wave).length; this.calls.push({ text: f.what === 'helo' ? `${big(count(n))} attack helicopter${n > 1 ? 's' : ''} coming from the far side, very low. Keep ${n > 1 ? 'them' : 'it'} off the troops` : 'A bomber is coming in low towards the troops. It is there in two minutes', urgent: true }); this.log.push(f.what === 'helo' ? 'Attack helicopters came in' : 'A bomber came in'); }
        continue;
      }
      if (f.gone) continue;
      if (f.frame.fire !== null && (f.frame.fire += dt) > f.doom) { this.crash(f, 'break'); continue; }
      if (this.phase !== 'strike') f.state = 'home';
      if (f.what === 'helo') this.hover(f, s, dt); else this.dash(f, dt);
      this.stream(`${f.what}${f.id}`, f.frame, f.pos, this.attitude(f), dt);
      if (f.state === 'home' && flat(f.pos, this.goal) > 24000) f.gone = 'left';
    }
    for (const d of this.darts.splice(0)) {
      d.age += dt;
      const to = sub(d.at.pos, d.pos), l = len(to), v = 330;
      d.vel = scale(to, v / (l || 1));
      if (l > v * dt) { d.pos = add(d.pos, scale(d.vel, dt)); this.darts.push(d); continue; }
      // Nobody guides it any more once its helicopter is down or running.
      this.shell(d.at, d.good && !d.by.gone && d.by.state === 'work', 0.75);
    }
  }
  private hover(f: Flyer, s: Flight, dt: number) {
    const k = ADVANCE.helo, sin = Math.sin(this.lie), cos = Math.cos(this.lie), lead = this.lead.pos, hurt = f.frame.crippled;
    if ((hurt || !f.load) && f.state !== 'home') { f.state = 'home'; if (hurt) this.calls.push({ text: 'That helicopter is hit and turns back', urgent: false }); }
    // It keeps its distance: as the troops come nearer, it backs away.
    const goal = f.state === 'home' ? v3(this.goal.x + sin * 40000, 0, this.goal.z - cos * 40000) : v3(lead.x + sin * k.stand + cos * f.spot.x * 0.7, 0, lead.z - cos * k.stand + sin * f.spot.x * 0.7);
    const runs = this.chased(f, 4500), l = this.drift(f, goal, runs ? v3(cos * (f.id % 2 ? 1 : -1), 0, sin * (f.id % 2 ? 1 : -1)) : null, lead, dt);
    if (f.state === 'home') return;
    if (l < 500) f.state = 'work';
    this.sting(f, s, dt);
    if (f.state !== 'work' || runs || (f.ready -= dt) > 0) return;
    const at = this.able[Math.floor(this.roll() * this.able.length)];
    if (!at) return;
    f.ready = k.rest;
    f.load--;
    this.darts.push({ id: this.shotsAtTroops * 100 + f.id * 10 + f.load, by: f, at, pos: add(f.pos, v3(0, -1.5, 0)), vel: v3(0, 0, -1), age: 0, good: this.roll() < k.hit });
  }
  private dash(f: Flyer, dt: number) {
    const k = ADVANCE.raider, to = f.state === 'home' ? v3(this.goal.x + Math.sin(this.lie) * 40000, 0, this.goal.z - Math.cos(this.lie) * 40000) : this.lead.pos, gap = v3(to.x - f.pos.x, 0, to.z - f.pos.z), l = Math.hypot(gap.x, gap.z) || 1, speed = k.speed * (f.frame.state('engine') || f.frame.state('engine2') ? 0.8 : 1);
    const h = Math.atan2(f.vel.x, -f.vel.z), turn = Math.atan2(gap.x, -gap.z) - h, r = clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -0.13 * dt, 0.13 * dt), n = h + r;
    const y = Math.max(...[0, 3, 6].map(t => groundHeight(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t))) + k.height - f.pos.y;
    f.vel = v3(Math.sin(n) * speed, clamp(y * 0.4, -20, 30), -Math.cos(n) * speed);
    f.pos = add(f.pos, scale(f.vel, dt));
    f.bank += (clamp(r / dt * speed / 9.81, -1.2, 1.2) - f.bank) * Math.min(1, dt * 2);
    f.heading = n;
    if (f.state !== 'home' && f.frame.crippled) { f.state = 'home'; f.load = 0; this.calls.push({ text: 'That bomber is hit and has thrown its bombs away', urgent: false }); }
    if (f.state === 'home' || l > 450) return;
    f.state = 'home';
    f.load = 0;
    this.log.push('A bomber bombed the troops');
    for (const t of [...this.able].filter(t => flat(t.pos, this.lead.pos) < k.spread)) if (this.roll() < k.hit) this.shell(t, true, 0.9); else this.shell(t, false);
  }

  // ---- What is known ----
  protected wanted(t: Mark) { return this.line.has(t.id) && !t.gone; }
  protected maybe(t: Mark) { return this.line.has(t.id) && !t.gone && !t.known; }
  /** The troops have marked it for you. */
  protected mapped(t: Mark) { return this.line.has(t.id) && t.known; }
  protected covert(t: Mark) { return t.what === 'team' || this.maybe(t); }
  protected get destination(): Fix { return { source: 'FLY TO', name: 'TROOPS', pos: { ...this.lead.pos }, vel: { ...this.lead.vel } }; }
  protected recognise(t: Mark) {
    t.known = true;
    if (t.what === 'team') { this.pinpoint(t); this.news = 'Missile team on the ground! You have seen it in time'; return; }
    this.news = `${PART[t.what] ?? 'Vehicle'} under a net. It is on your displays now`;
  }
  protected get idle() { return 'Nothing marked yet. Staying with you'; }
  protected free(t: Mark) { return t.what !== 'gun' && super.free(t); }
  get hunt(): Hunt { const h = super.hunt, theirs = !!this.pair && (this.pair as Pair).working && this.up.length > 0; return { ...h, targets: h.targets.map((t, i) => theirs && this.targets[i]?.radar ? null : t) }; }
  /** Nobody can choose what nobody has found. */
  protected flying() { return [...super.flying().slice(0, this.targets.length), ...this.flyers.map(f => !f.gone)]; }
  protected best(s: Flight) {
    const n = this.targets.length, busy = (i: number) => this.weapons.flying.some(m => !m.spent && m.target === i);
    const foe = this.flown.filter(f => f.state !== 'home' && !busy(n + f.id)).sort((a, b) => this.effort(s, a.pos, n + a.id) - this.effort(s, b.pos, n + b.id))[0];
    if (foe && (this.airArms || !this.dug.some(t => t.known))) return n + foe.id;
    const armed = this.weapons.count('ag') + this.weapons.count('gbu') + this.weapons.count('sdb') + this.weapons.count('mk') > 0;
    const cost = (t: Mark) => (this.wanted(t) ? this.along(t) / 10 + (t.what === 'dugtank' && armed ? 0 : armed ? 20 : t.what === 'dugtank' ? 900 : 0) : t.radar ? 1000 : 2000) + (this.enough(t) ? 5000 : 0) + flat(t.pos, s.pos) / 1e5;
    return this.targets.filter(t => this.eligible(t) && !this.maybe(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  /** Before anything is marked, STEER leads to the troops. */
  private get early() { return !this.picked && this.phase === 'strike' && !this.dug.some(t => t.known) && !this.flown.length; }
  fix(s: Flight): Fix | null {
    if (this.phase === 'strike' && this.awaits(this.picked)) return this.tryst;
    if (this.early && this.dug.length) return this.destination;
    return super.fix(s);
  }
  others(s: Flight): Other[] {
    return [...this.targets.filter(t => this.there(t) && this.located(t) && t.id !== this.selected).map(t => ({ id: t.id, name: this.label(t), pos: t.pos, vel: t.vel })), ...this.friends(s),
      ...this.sighted(s),
      { name: 'TROOPS', side: 'friend' as const, pos: this.lead.pos, vel: this.lead.vel, group: this.able.map(t => ({ pos: t.pos, vel: t.vel, faces: t.heading })) }];
  }
  /** Your eyes find what lies under a net only from close by; the rest is up to the troops. */
  protected unsure(t: Mark) { return this.maybe(t) || t.what === 'team' && this.there(t) && !this.located(t); }
  /** Two or three people are hard to see. */
  protected tells(t: Mark) { return t.what === 'team' ? { camera: 0, eyes: ADVANCE.team.eyes, time: 0.7 } : super.tells(t); }

  // ---- What happens ----
  protected events(s: Flight, dt: number) {
    this.drive(s, dt);
    this.pointOut();
    if (this.phase === 'strike') this.duel(s, dt);
    this.shoot(dt);
    this.air(s, dt);
    if (this.phase === 'strike') this.ambush(s, dt);
    this.lure();
    const now = this.flyers[this.selected - this.targets.length];
    // Something new in the air comes first, unless you chose your target yourself.
    if (!this.picked && !now && this.airArms && this.flown.some(f => f.state !== 'home')) this.select(this.best(s));
    if (!this.picked && now?.state === 'home') this.select(this.best(s));
  }
  protected after(t: Mark, name: string) {
    if (!this.line.has(t.id)) return super.after(t, name);
    const same = this.dug.filter(q => this.line.get(q.id) === this.line.get(t.id)).length, all = this.dug.length;
    return `${name} destroyed. ${same ? `${big(count(same))} more in this line` : all ? 'This line is silent' : 'That was the last one'}`;
  }
  protected judge() {
    const r = this.rules;
    if (this.arrived >= r.need) { this.phase = 'home'; this.calls.push({ from: 'TROOPS', text: 'We are through. Thank you up there', urgent: true }); return; }
    if (this.able.length < r.need) { this.phase = 'failed'; this.failure = 'The troops lost too many vehicles and had to turn back'; }
  }
  protected fierce(t: Mark) { return this.line.has(t.id); }
  get burning() { return [...super.burning, ...this.troops.filter(t => t.gone).map(t => ({ ...t.pos, size: 0.45 }))]; }
  alert(s: Flight): string {
    const m = this.threat(s);
    if (!this.crew && m?.heat) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, s.burning ? 'Afterburner off, drop flares (H), turn hard' : 'Turn hard and drop flares (H)')}`;
    return super.alert(s);
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The troops are through. Return home and land';
    if (this.phase !== 'strike') return '';
    const r = this.rules, spare = this.able.length - r.need, g = this.pair as Pair | null;
    if (g && this.awaits(this.picked)) return `The troops set off ${this.due > 0 ? `in ${clock(this.due)}` : 'as soon as you are near'}\nMeet ${g.called} at MEET. ${g.stage === 'wait' ? `${g.sent > 1 ? 'They are' : 'It is'} waiting for you` : `${g.sent > 1 ? 'They are' : 'It is'} there in ${clock(g.due)}`}`;
    if (!this.rolling) return `The troops ${this.due > 0 ? `are ready in ${clock(this.due)}` : 'are waiting for you'}. ${s.onGround && !s.flown ? 'Take off and follow STEER to them' : 'Follow STEER to them'}`;
    const air = this.flown.filter(f => f.state !== 'home'), helos = air.filter(f => f.what === 'helo'), near = helos.filter(f => f.state === 'work').length, some = (n: number) => n > 1 ? `${big(count(n))} helicopters are` : 'A helicopter is',
      danger = air.some(f => f.what === 'raider') ? 'A bomber is on its way to them' : near ? `${some(near)} shooting at them` : helos.length ? `${some(helos.length)} on ${helos.length > 1 ? 'their' : 'its'} way to them` : this.held ? `They are held up. Destroy the marked armour: ${this.dug.filter(t => t.known).length}` : 'They are moving. Watch for helicopters';
    return `Troops: ${this.able.length} vehicles, ${spare ? `${count(spare)} may still be lost` : 'none may be lost'}. ${((ADVANCE.long - this.lead.road) / 1000).toFixed(1)} km to go\n${danger}`;
  }
}
const PART: Partial<Record<What, string>> = { dugtank: 'A dug-in tank', dugapc: 'A dug-in carrier' };
