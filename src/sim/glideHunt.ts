import { Engine, PLANTS } from './engine';
import { type Planes, type Size, eyesOn } from './memory';
import { Airframe, type Part, SU34, inside, twinTop } from './airframe';
import { type Edge, count, big, clock } from './border';
import { Joint } from './joint';
import { type Credit, DUEL, type Fighter, type Reach, type Thing } from './duel';
import { type Mover, beside, fighterAttitude, steerFighter } from './fighter';
import { type Flight, axes } from './flight';
import { Identity } from './identity';
import { type Fix, type Other, random } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { KALYNA } from './pair';
import type { Trace } from './radarHunt';
import { clearLine } from './radar';
import { compass } from './shershen';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import { type Hit } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** `waves`: bombers in each. `allow`: how many may drop their bombs. `time`: seconds until the first wave could drop them, and `gap` until the next one could. `patience`: seconds that you can cost one before it gives up. */
export const GLIDE_LEVELS: Record<Level, { waves: number[]; allow: number; time: number; gap: number; patience: number; battery: number; flares: number }> = {
  cadet: { waves: [2], allow: 1, time: 500, gap: 0, patience: 60, battery: 3, flares: 0.12 },
  pilot: { waves: [2, 2], allow: 1, time: 450, gap: 200, patience: 90, battery: 2, flares: 0.25 },
  veteran: { waves: [2, 2], allow: 1, time: 420, gap: 180, patience: 90, battery: 2, flares: 0.4 },
};
/** The same with fewer bombers, as earlier days of a campaign may leave them. */
export function glideRules(level: Level, edge?: Pick<Edge, 'bombers'>) {
  let left = edge?.bombers ?? Infinity;
  return { ...GLIDE_LEVELS[level], waves: GLIDE_LEVELS[level].waves.map(n => { const m = Math.min(n, left); left -= m; return m; }).filter(n => n > 0) };
}
export const GLIDE = {
  /** An invented position of Ukrainian troops, how far from it the bombs can be dropped, and where the bombers come from, in degrees from north. */
  goal: { x: 30000, z: -8000 }, line: 46000, from: [38, 58],
  height: 9000, speed: 250, run: 320, /** Metres between two bombers. */ apart: 2600,
  /** Seconds they fly straight while they drop. */ drop: 5,
  /** Near this speed they turn only gently. */ slow: 170, /** How high one flies home with a hit engine, which cannot hold its speed further up. */ sinks: 4500,
  /** What its two heavy glide bombs do to a bomber, and how it is without them. */ laden: { mass: 1.03, drag: 0.1 }, light: { mass: 0.97, drag: 0 },
  /** How fast their turns build up and fade, in m/s² each second: a heavy jet rolls in first. */ ease: { onset: 16, release: 45 },
  /** They turn away from a missile that is this near, or once your radar has been locked on them for `felt` seconds within `lock`. They come back `calm` seconds after that. */
  shy: { missile: 26000, lock: 24000, felt: 2.5, calm: 7 },
  /** The fighters come for whoever is this near to the bombers, or to them. */ guard: { bomber: 24000, you: 11000 },
  far: { each: { cadet: 1, pilot: 1, veteran: 2 }, min: 5000, max: { cadet: 11000, pilot: 15000, veteran: 17000 }, cone: 0.5, aim: 3, gap: { cadet: 45, pilot: 24, veteran: 16 } } as Reach,
  /** Where you meet the F-16s. */ meet: { x: 27000, z: -14500 },
  /** Your own air defence with its last missiles: where it stands, how far and how low it reaches, and seconds between two shots. */
  battery: { x: 39000, z: -15500, range: 15000, low: 250, rest: 16 },
  /**
   * A glide bomb: metres a second, and how hard it can steer. Your radar sees it `seen` metres away, a radar missile locks on at the share `faint` of its usual range, and it is hardly warm.
   * `wide`: how far beside the middle of the position it comes down. `hurt`: the share of it that one cannon round destroys.
   */
  bomb: { each: 2, speed: 250, steer: 14, seen: 18000, faint: 0.5, heat: 0.15, wide: 40, hurt: 0.5, size: 60 },
  /** The radars of the F-16s tell one type from another: how far away, how far to the side (as a cosine), in how many seconds, and how long they collect before they tell you. */
  read: { range: 70000, cone: 0.5, time: 4, gather: 5 },
  /**
   * The radars on the ground report where each wave is, every `every` seconds. Such a place is wrong by up to `error` metres, and its circle is at least `least` wide.
   * It stays there and grows by `grow` metres a second, so that it always holds the bombers. `warn`: seconds before its line at which a wave is first reported.
   */
  report: { every: 20, error: 2500, least: 5000, room: 800, grow: 340, warn: 320 },
  /** Seconds until a contact that you lost is no longer a target, and the circle comes back. */ keep: 30,
};
const K = GLIDE;
export interface Striker extends Thing {
  id: number; wave: number; bank: number; frame: Airframe; gone: '' | 'shot' | 'left';
  state: 'in' | 'drop' | 'home'; /** It has dropped its bombs. */ dropped: boolean; /** At least one of them has hit the position. */ struck: boolean;
  /** Seconds it has lost by turning away, seconds your lock has lasted, and until when it stays away. */ lost: number; felt: number; shy: number; hold: number; credit: Credit; doom: number;
  /** Its pull at this moment, in m/s². */ pull: Vec3; /** Its engines and wing. */ engine: Engine;
}
/** What the radars on the ground last said about one wave. */
interface Told { pos: Vec3; course: Vec3; jets: number; reach: number; time: number }
/** The same as a circle for the map. */
export interface Area { pos: Vec3; reach: number; wave: number; /** What the note beside it says. `course` is the way they fly. */ report: { course: Vec3; jets: number; what?: string; height: number; age: number } }
/** A glide bomb on its way. Shot at, it loses its wings and falls wherever it is. `down`: there is nothing left to see. */
export interface Falling extends Mover { id: number; /** Whose it is. */ of: number; age: number; bank: number; gone: '' | 'shot' | 'hit'; down: boolean; /** 1 is the end of it. */ hurt: number; aim: Vec3; range: number; faint: number; heat: number }

/**
 * Su-34s with glide bombs come in high and drop them from far behind the front. You have to reach them before that, or make them turn
 * away until they give up. Two F-16s from another field take on their fighters. The situation is invented.
 */
export class GlideHunt extends Joint {
  readonly rules: (typeof GLIDE_LEVELS)[Level];
  readonly bombers: Striker[] = [];
  /** Room for everything they can drop, filled as they drop it. */
  readonly bombs: (Falling | null)[] = [];
  /** Glide bombs shot down, by whom. */
  readonly stopped = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  /** For how long the F-16s have had each contact on their radars, what they have just recognised, and for how long. */
  private readonly reads: number[] = [];
  private fresh: number[] = [];
  private gathered = 0;
  private peek = 0;
  readonly goal: Vec3;
  /** Bombers that gave up and got home without bombing the position. */
  get turned() { return this.bombers.filter(b => b.state === 'home' && !b.dropped && b.gone !== 'shot').length; }
  /** Bombers shot down, by whom. */
  readonly felled = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  private readonly course: Vec3;
  private readonly tried = new Set<number>();
  private readonly told: (Told | null)[] = [];
  /** And about its bombs. */
  private readonly bombed: (Told | null)[] = [];
  /** Seconds since the last report, and when you last had each contact yourself. */
  private since = Infinity;
  private readonly had: number[] = [];
  /** Waves you have heard of by radio, and those you have found. */
  private readonly called = new Set<number>();
  private readonly met = new Set<number>();
  /** Its own dice, so that the fight stays the same for each seed. */
  private readonly vague: () => number;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Pick<Edge, 'bombers' | 'jets'> = {}) {
    super(seed, load, level);
    this.vague = random(seed ^ 0x3c6f);
    const r = this.rules = glideRules(level, edge), bearing = (K.from[0] + this.roll() * (K.from[1] - K.from[0])) * Math.PI / 180;
    this.ally.gone = 'left';
    this.goal = v3(K.goal.x, groundHeight(K.goal.x, K.goal.z), K.goal.z);
    this.course = v3(-Math.sin(bearing), 0, Math.cos(bearing));
    r.waves.forEach((n, wave) => {
      const back = K.line + K.speed * (r.time + wave * r.gap);
      for (let i = 0; i < n; i++) this.bombers.push({
        id: this.bombers.length, wave, bank: 0, frame: new Airframe(SU34), gone: '', state: 'in', dropped: false, struck: false, lost: 0, felt: 0, shy: 0, hold: 0, credit: 'missile', doom: 0, pull: v3(), engine: new Engine(PLANTS.su34), reach: 8, heat: 1.4,
        pos: add(this.goal, add(scale(this.course, -back - i * 700), v3(-this.course.z * this.side(i), K.height, this.course.x * this.side(i)))), vel: scale(this.course, K.speed),
      });
    });
    this.fighters.forEach((b, i) => { b.pos = this.slot(i); b.vel = scale(this.course, K.speed); });
    this.bombs.push(...this.bombers.flatMap(() => Array.from({ length: K.bomb.each }, () => null)));
    while (this.known.length < this.first + this.bombs.length) this.known.push(new Identity());
    for (const k of this.known) k.side = 'hostile';
    const b = K.battery, meet = v3(K.meet.x, 5200, K.meet.z);
    this.battery = { pos: v3(b.x, groundHeight(b.x, b.z), b.z), left: r.battery, ready: 0 };
    this.join(KALYNA, meet, v3(0.93, 0, -0.36), 150 + Math.hypot(meet.x, meet.z) / 230, edge);
    this.selected = -1;
    this.refresh(Infinity);
  }
  private side(i: number) { return (i - 0.5) * K.apart; }

  // Who is who: the fighters, your own aircraft that is not here today, and the bombers
  protected get mate() { return this.fighters.length; }
  /** The number of the first bomber among the contacts. */
  get prize() { return this.mate + 1; }
  /** The number of the first glide bomb. */
  get first() { return this.prize + (this.bombers?.length ?? 0); }
  protected sizeOf(i: number): Size { return i <= this.mate ? 'fighter' : i < this.first ? 'striker' : 'drone'; }
  protected contact(i: number) { return i <= this.mate ? super.contact(i) : this.bombers?.[i - this.prize] ?? this.bombs?.[i - this.first] ?? null; }
  protected nameOf(i: number) { return i < this.prize ? super.nameOf(i) : i < this.first ? 'SU-34' : 'BOMB'; }
  /** Small, and dropped in front of everybody: nobody takes a bomb for a jet. */
  protected typed(i: number) { return i >= this.first || super.typed(i); }
  /** Glide bombs that can still hit something. */
  get inbound() { return this.bombs.filter((f): f is Falling => !!f && !f.gone); }
  /** Everything there is to see of them, also what falls down after a hit. */
  get falling() { return this.bombs.filter((f): f is Falling => !!f && !f.down); }
  /** Seconds until the next one hits. */
  get toHit() { return Math.min(Infinity, ...this.inbound.map(f => len(sub(f.aim, f.pos)) / K.bomb.speed)); }
  /** Bombers that can still drop their bombs. */
  get coming() { return this.bombers.filter(b => !b.gone && b.state !== 'home'); }
  /** Bombers whose bombs have hit the position. */
  get drops() { return this.bombers.filter(b => b.struck).length; }
  /** Seconds until the next one is at the line, if nobody troubles it. */
  get toLine() { return Math.min(Infinity, ...this.coming.map(b => Math.max(0, flat(b.pos, this.goal) - K.line) / K.speed)); }

  // What you know
  /** You have it now: on your radar, by its heat or with your own eyes. */
  found(i: number) { const t = this.contact(i); return !!t && !t.gone && this.time - (this.had[i] ?? -Infinity) < 0.5; }
  /** You have it, or had it a moment ago. */
  private recent(i: number) { const t = this.contact(i); return !!t && !t.gone && this.time - (this.had[i] ?? -Infinity) < K.keep; }
  /** Nobody on the ground gives you an exact place, only an area for each wave. */
  protected refresh(dt: number) {
    if (!this.told || (this.since += dt) < K.report.every) return;
    this.since = 0;
    this.rules.waves.forEach((_, wave) => { this.told[wave] = this.hears(wave); this.bombed[wave] = this.tracks(wave); });
  }
  /** The same for the bombs of a wave. */
  private tracks(wave: number): Told | null {
    const all = this.inbound.filter(f => this.bombers[f.of].wave === wave);
    if (!all.length) return null;
    const mid = scale(all.reduce((n, f) => add(n, f.pos), v3()), 1 / all.length), way = all.reduce((n, f) => add(n, f.vel), v3());
    return { pos: mid, course: norm(v3(way.x, 0, way.z)), jets: all.length, reach: 2000 + Math.max(...all.map(f => flat(f.pos, mid))), time: this.time };
  }
  private hears(wave: number): Told | null {
    const all = this.coming.filter(b => b.wave === wave), first = Math.min(...all.map(b => flat(b.pos, this.goal)));
    if (!all.length || !this.told[wave] && wave > 0 && (first - K.line) / K.speed > K.report.warn) return null;
    const mid = scale(all.reduce((n, b) => add(n, b.pos), v3()), 1 / all.length), way = all.reduce((n, b) => add(n, b.vel), v3()), a = this.vague() * Math.PI * 2, e = Math.sqrt(this.vague()) * K.report.error;
    const near = this.fighters.filter(f => !f.gone && flat(f.pos, mid) < 8000).length, wide = Math.max(...all.map(b => flat(b.pos, mid)));
    return { pos: v3(mid.x + Math.sin(a) * e, mid.y, mid.z + Math.cos(a) * e), course: norm(v3(way.x, 0, way.z)), jets: all.length + near, reach: Math.max(K.report.least, K.report.error + wide + K.report.room), time: this.time };
  }
  /** Where a wave was reported, as long as you have none of its bombers yourself. The one that arrives first comes first. */
  get circles(): Area[] {
    if (this.phase !== 'defend') return [];
    const jets = this.told.flatMap((t, wave) => {
      if (!t || !this.coming.some(b => b.wave === wave) || this.bombers.some(b => b.wave === wave && this.recent(this.prize + b.id))) return [];
      const age = this.time - t.time;
      return [{ pos: { ...t.pos }, reach: t.reach + age * K.report.grow, wave, report: { course: t.course, jets: t.jets, height: t.pos.y, age } }];
    });
    const bombs = this.bombed.flatMap((t, wave) => {
      if (!t || !this.inbound.some(f => this.bombers[f.of].wave === wave) || this.inbound.some(f => this.bombers[f.of].wave === wave && this.recent(this.first + f.id))) return [];
      const age = this.time - t.time;
      return [{ pos: { ...t.pos }, reach: t.reach + age * K.bomb.speed, wave: this.rules.waves.length + wave, report: { course: t.course, jets: t.jets, what: 'BOMB', height: t.pos.y, age } }];
    });
    // Bombers that are about to drop come before bombs that are on their way.
    return this.toLine < 90 ? [...jets, ...bombs] : [...bombs, ...jets];
  }
  protected get planes(): Planes { return super.planes.map(([n, p]) => [n, p && this.recent(n) ? p : null] as const); }
  protected observe(s: Flight, dt: number) {
    for (let i = 0; i < this.known.length; i++) { const t = this.contact(i); if (t && !t.gone && (this.radar.tracks[i] || eyesOn(s, t.pos, this.sizeOf(i)))) this.had[i] = this.time; }
    super.observe(s, dt);
    const fresh = this.bombers.filter(b => !this.met.has(b.wave) && this.found(this.prize + b.id));
    for (const b of fresh) this.met.add(b.wave);
    if (fresh.length) { this.log.push('Found the bombers'); if (this.selected < 0) this.news = 'Contact. Q chooses a target'; }
  }
  /** You can choose only what you have found. */
  protected flying() { return super.flying().map((up, i) => up && this.recent(i)); }
  protected shown(i: number) { return this.recent(i) ? super.shown(i) : null; }
  locate(s: Flight, i: number): Fix | null { return this.recent(i) ? super.locate(s, i) : null; }
  /** Bombers and fighters fly close together, so what is known by name has it beside its mark. */
  others(s: Flight): Other[] { return super.others(s).map(o => o.side === 'hostile' && o.id !== undefined && this.typed(o.id) ? { ...o, tag: true as const } : o); }
  get traces(): Trace[] { return super.traces.filter(t => this.recent(t.id)); }
  /** Say by radio that a wave has been reported. */
  private announce() {
    this.told.forEach((t, wave) => {
      if (!t || this.called.has(wave)) return;
      this.called.add(wave);
      this.calls.push({ text: `${wave ? 'New report' : 'Report'}: ${count(t.jets)} jet${t.jets === 1 ? '' : 's'}, high, from the ${compass(scale(t.course, -1))}. The area is on your map`, urgent: wave > 0 });
    });
  }
  launch(s: Flight): string {
    if (this.selected < 0 && !s.onGround && !this.weapons.away && !this.weapons.set && !this.weapons.seeker.free && this.weapons.missiles > 0) return this.flying().some(Boolean) ? 'No target chosen. Q chooses one' : 'No contact yet. Search the reported area with your radar';
    return super.launch(s);
  }

  protected best(s: Flight): number {
    // The first target is for the pilot to choose.
    if (this.selected < 0) return -1;
    const chased = new Set(this.weapons.flying.filter(m => !m.spent && !m.pair && !m.post).map(m => m.target)), foe = this.fighters[this.selected];
    // In the middle of a fight it stays with the fighter.
    if (foe && !foe.gone && foe.plan !== 'leave' && len(sub(foe.pos, s.pos)) < 9000) return this.selected;
    const next = this.coming.filter(b => this.recent(this.prize + b.id)).sort((a, b) => +chased.has(this.prize + a.id) - +chased.has(this.prize + b.id) || flat(a.pos, this.goal) - flat(b.pos, this.goal))[0];
    const bomb = next ? null : this.inbound.filter(f => this.recent(this.first + f.id)).sort((a, b) => +chased.has(this.first + a.id) - +chased.has(this.first + b.id) || len(sub(a.pos, s.pos)) - len(sub(b.pos, s.pos)))[0];
    return next ? this.prize + next.id : bomb ? this.first + bomb.id : super.best(s);
  }
  protected alive() { return this.known.map((_, i) => { const t = this.contact(i); return t && !t.gone ? t : null; }); }
  /** Two keeps the fighters busy. The bombers and their bombs are yours, unless nothing else is left. You can still send Two after any of them. */
  get hunt() {
    const h = super.hunt, all = this.alive(), alone = !h.targets.some(Boolean);
    return { ...h, targets: all.map((t, i) => i < this.mate ? h.targets[i] : i >= this.first ? alone && this.recent(i) ? t : null : i >= this.prize && alone && this.coming.includes(this.bombers[i - this.prize]) ? t : null), gun: (i: number) => i >= this.first, none: 'Nothing left to attack. Staying with you' };
  }

  // The fighters
  private get ward() { return this.coming[0] ?? this.bombers.find(b => !b.gone) ?? null; }
  private slot(i: number) { const w = this.ward ?? this.bombers[0], p = beside(w, 1500, i ? -900 : 900, 0); return v3(p.x, K.height - 1300, p.z); }
  protected alongside(b: Fighter): Mover | null { const w = this.ward; return w ? { pos: this.slot(b.id), vel: w.vel } : null; }
  protected post() { return this.bombers[0].pos; }
  protected aware(b: Fighter, s: Flight, d: number) {
    const w = this.ward, near = d < K.guard.you || !!w && len(sub(s.pos, w.pos)) < K.guard.bomber;
    return near && (this.guest(s) ? d < DUEL.notice : super.aware(b, s, d));
  }
  protected get radarShots() { return K.far; }

  // The bombers
  protected homeward(dt: number) {
    if (!this.bombers) return;
    for (const f of this.falling) this.glides(f, dt);
    for (const b of this.bombers) if (!b.gone) this.press(b, dt);
  }
  /** A bomb steers itself all the way. Without its wings it only falls. */
  private glides(f: Falling, dt: number) {
    const k = K.bomb;
    f.age += dt;
    if (f.gone) { f.bank += 5 * dt; f.vel = add(scale(f.vel, 1 - 0.03 * dt), v3(0, -9.81 * dt, 0)); }
    else { const d = sub(scale(norm(sub(f.aim, f.pos)), k.speed), f.vel), l = len(d); f.vel = add(f.vel, scale(d, Math.min(1, k.steer * dt / (l || 1)))); }
    const left = len(sub(f.aim, f.pos));
    f.pos = add(f.pos, scale(f.vel, dt));
    const ground = Math.max(0, groundHeight(f.pos.x, f.pos.z));
    if (f.gone) { if (f.pos.y <= ground) { f.down = true; f.pos.y = ground; this.blast(f.pos, k.size * 0.7); } return; }
    if (left > k.speed * dt * 2 && f.pos.y > ground) return;
    f.gone = 'hit';
    f.down = true;
    f.pos.y = ground;
    this.blast(f.pos, k.size);
    const b = this.bombers[f.of];
    // Both bombs of one bomber count as one.
    if (b.struck) return;
    b.struck = true;
    const more = this.rules.allow - this.drops;
    this.log.push('Glide bombs hit the position');
    this.calls.push({ text: more >= 0 ? `The bombs have hit the position. The troops can stand ${more ? `${count(more)} more` : 'no more'}` : 'More bombs have hit. The position is lost', urgent: true });
  }
  /** Turn away from what your weapons do, come back when it is over, and give up when that has cost too much. */
  private press(b: Striker, dt: number) {
    const f = b.frame, n = this.prize + b.id;
    this.stream(`bomber${b.id}`, f, b.pos, fighterAttitude(b), dt);
    if (f.fire !== null && (f.fire += dt) > b.doom) { this.crash(b, 'blast'); return; }
    const m = this.weapons.flying.filter(q => !q.spent && q.target === n).sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0], d = this.at ? len(sub(this.at.pos, b.pos)) : Infinity;
    const locked = !!this.at && this.selected === n && this.radar.emits && this.weapons.kind === 'rdr' && this.weapons.lock > 0 && d < K.shy.lock;
    b.felt = locked ? b.felt + dt : 0;
    if (b.state === 'in') {
      const guided = m && len(sub(m.pos, b.pos)) < (m.kind === 'rdr' ? K.shy.missile : 5000);
      if ((guided || b.felt > K.shy.felt) && this.shies(b)) {
        if (this.time > b.shy) { this.news = 'The bomber has noticed it and is turning away'; }
        b.shy = this.time + K.shy.calm;
      }
    }
    const [pull, top] = this.limits(b), weak = b.state === 'home' && (b.frame.state('engine') || b.frame.state('engine2')), high = this.goal.y + (weak ? K.sinks : K.height) + b.id % 2 * 120;
    const turn = { now: b.pull, ...K.ease };
    let way: Vec3, speed = K.speed;
    if (b.state === 'home') { way = v3(-this.course.x, 0, -this.course.z); speed = K.run; if (flat(b.pos, this.goal) > K.line + 70000) { b.gone = 'left'; return; } }
    else if (this.time < b.shy) {
      b.lost += dt;
      const from = m?.pos ?? this.at!.pos, a = sub(b.pos, from), l = Math.hypot(a.x, a.z) || 1;
      way = v3(a.x / l, 0, a.z / l);
      speed = K.run;
      if (b.lost > this.rules.patience) { this.quits(b, 'One bomber has had enough. It is dropping its bombs in an empty field and going home'); return; }
    } else {
      const spot = add(this.goal, v3(-this.course.z * this.side(b.id % 2), 0, this.course.x * this.side(b.id % 2))), a = sub(spot, b.pos), l = Math.hypot(a.x, a.z) || 1;
      way = v3(a.x / l, 0, a.z / l);
      if (flat(b.pos, this.goal) < K.line && dot(norm(b.vel), way) > 0.95) {
        b.state = 'drop';
        if ((b.hold += dt) > K.drop) { this.release(b); return; }
      } else b.state = 'in';
    }
    steerFighter(b, b.pos, scale(norm(v3(way.x, clamp((high - b.pos.y) / 4000, -0.2, 0.2), way.z)), Math.min(speed, top)), [], dt, [pull, top, undefined, undefined, turn, b.engine.set(b.dropped ? K.light : K.laden, b.frame.state('engine'), b.frame.state('engine2'))]);
    b.pull = turn.now;
  }
  /** On the last seconds before the drop they no longer turn away. */
  private shies(b: Striker) { return flat(b.pos, this.goal) > K.line; }
  private limits(b: Striker): [number, number] {
    const f = b.frame, worst = Math.max(f.state('left'), f.state('right'), f.state('hydraulics'), f.state('fuselage'));
    // Up there a hard turn costs a heavy jet its speed, so the slower it gets the more gently it turns.
    return [[38, 26, 16][worst] * clamp((len(b.vel) - K.slow) / (K.speed - K.slow), 0.35, 1), twinTop(f, 340)];
  }
  private release(b: Striker) {
    b.dropped = true;
    b.state = 'home';
    b.vel = { ...b.vel };
    for (let n = 0; n < K.bomb.each; n++) {
      const id = b.id * K.bomb.each + n, e = n * 2 - 1, { wide, seen, faint, heat } = K.bomb;
      this.bombs[id] = { id, of: b.id, age: 0, bank: 0, gone: '', down: false, hurt: 0, range: seen, faint, heat, aim: add(this.goal, v3(-this.course.z * e * wide, 0, this.course.x * e * wide)), pos: add(b.pos, v3(-this.course.z * e * 4, -4, this.course.x * e * 4)), vel: { ...b.vel } };
    }
    // The radars on the ground tell at once where they are.
    this.since = Infinity;
    this.log.push('A bomber dropped its glide bombs');
    this.calls.push({ text: `Bombs away: two glide bombs, about three minutes to the position. You can still shoot them down`, urgent: true });
    if (this.selected === this.prize + b.id && this.at) this.select(this.best(this.at));
  }
  private quits(b: Striker, text: string) {
    if (b.state === 'home') return;
    b.state = 'home';
    this.log.push('A bomber gave up and turned for home');
    this.calls.push({ text, urgent: true });
    if (this.selected === this.prize + b.id && this.at) this.select(this.best(this.at));
  }
  private crash(b: Striker, how: 'blast' | 'break' | 'engine') {
    if (b.gone) return;
    b.gone = 'shot';
    this.felled[b.credit]++;
    if (b.credit === 'wing') this.wing!.kills++;
    this.wreck(`bomber${b.id}`, 'su34', b.frame, { pos: b.pos, vel: b.vel, bank: b.bank }, how, 28);
    this.log.push(`Su-34 shot down by ${this.whose(b.credit)}`);
    const n = this.coming.length;
    this.news = `Bomber shot down${n ? `. ${n} still coming` : ''}`;
  }
  /** A bomb is a lump of steel, but without its wings it goes nowhere. */
  private tear(f: Falling, h: Hit) {
    if (f.gone || (f.hurt += h.by === 'gun' ? K.bomb.hurt : 1) < 1) return;
    f.gone = 'shot';
    const by = h.post ? 'post' : h.pair ? 'pair' : h.wing ? 'wing' : h.by, n = this.inbound.length;
    this.stopped[by]++;
    this.blast(f.pos, h.by === 'gun' ? 5 : 14, f.vel);
    this.log.push(`Glide bomb shot down by ${this.whose(by)}`);
    this.news = `Glide bomb shot down${n ? `. ${n} still flying` : ''}`;
  }
  protected wound(h: Hit) {
    if (h.target < this.prize) { super.wound(h); return; }
    const bomb = this.bombs[h.target - this.first];
    if (bomb) { this.tear(bomb, h); return; }
    const b = this.bombers[h.target - this.prize], f = b.frame;
    if (b.gone) return;
    b.credit = h.post ? 'post' : h.pair ? 'pair' : h.wing ? 'wing' : h.by;
    const att = fighterAttitude(b), off = inside(att, h.off ?? v3()), [low, high] = DUEL.shock;
    const worse: Part[] = h.by === 'gun' ? f.round(off, inside(att, h.way ?? b.vel), DUEL.round * 0.7) : f.burst(off, DUEL.burst * 0.8, (low + this.roll() * (high - low)) * 0.8);
    if (f.lost) { this.crash(b, 'break'); return; }
    if (f.state('engine') === 2 && f.state('engine2') === 2) { this.crash(b, 'engine'); return; }
    if (f.fire === null && worse.some(p => (p === 'fuel' || p === 'engine' || p === 'engine2') && f.state(p) === 2) && this.roll() < 0.6) { f.fire = 0; b.doom = DUEL.burn[0] + this.roll() * (DUEL.burn[1] - DUEL.burn[0]); this.news = 'The bomber is on fire'; }
    else if (worse.length) this.news = 'Good hits on the bomber';
    if (f.crippled || f.fire !== null) this.quits(b, 'That bomber is hit and has thrown its bombs away');
  }
  /** Chaff and flares, once against each missile. */
  private lure() {
    for (const m of this.weapons.flying) {
      const b = this.bombers[m.target - this.prize];
      if (!b || m.spent || b.gone || this.tried.has(m.id) || len(sub(m.pos, b.pos)) > 1800) continue;
      this.tried.add(m.id);
      const { right, up } = axes(fighterAttitude(b));
      this.flare(b.pos, b.vel, right, up);
      if (this.roll() >= this.rules.flares * (m.kind === 'rdr' ? 0.7 : 1)) continue;
      m.target = -1;
      if (!m.wing) this.news = 'The missile followed its decoys';
    }
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    const was = this.toLine, hit = this.toHit, foes = this.fighters.filter(b => !b.gone && b.plan !== 'leave');
    this.dart(s, dt);
    this.escorted(dt);
    this.lure();
    this.defence(dt, K.battery, foes.map(f => ({ n: f.id, pos: f.pos })), 'Our air defence is firing at the fighter near it');
    this.reading(dt);
    // They go only for what has been recognised as a fighter. Until then they fly to where the jets were reported.
    const sure = foes.filter(f => this.known[f.id].named), look = sure.length < foes.length ? this.told.find((t, wave) => t && this.coming.some(b => b.wave === wave))?.pos ?? null : null;
    for (const g of this.covers) this.accompany(s, this.goal, sure, dt, g, look);
    super.step(s, dt);
    this.strike(dt);
    if (!s.onGround) this.announce();
    if (s.crashed || this.phase !== 'defend') return;
    for (const [t, words] of [[180, 'three minutes'], [60, 'one minute']] as const) if (was > t && this.toLine <= t) this.calls.push({ text: `The next bomber can drop its bombs in ${words}`, urgent: t === 60 });
    if (hit > 60 && this.toHit <= 60) this.calls.push({ text: 'The glide bombs hit in one minute', urgent: true });
    if (!s.onGround && this.bombers.some(b => !b.gone && len(sub(b.pos, s.pos)) < 13)) { this.stop(s, 'You collided with a bomber'); return; }
    // One that has nothing left to drop is no longer worth a missile.
    const now = this.bombers[this.selected - this.prize];
    if (!this.flying()[this.selected]) this.picked = false;
    if (!this.flying()[this.selected] || now?.state === 'home' && !this.picked && this.coming.length) this.select(this.best(s));
    // Nothing is left that you know of: there is no target until you choose the next one.
    if (this.selected >= 0 && !this.flying()[this.selected]) { this.selected = -1; this.weapons.lock = 0; }
  }
  /** The F-16s read with their radars which contact is a bomber and which is a fighter, and tell you. */
  private reading(dt: number) {
    const r = K.read;
    if ((this.peek -= dt) <= 0) {
      const step = 0.2;
      this.peek = step;
      for (let i = 0; i < this.first; i++) {
        const t = this.contact(i);
        if (i === this.mate || !t || t.gone || this.typed(i)) continue;
        const by = this.covers.flatMap(g => g.able).some(j => { const d = sub(t.pos, j.pos), l = len(d); return l < r.range && dot(norm(j.vel), d) > r.cone * l && clearLine(j.pos, t.pos); });
        if (!by || (this.reads[i] = (this.reads[i] ?? 0) + step) < r.time) continue;
        this.known[i].named = true;
        this.fresh.push(i);
        this.gathered = 0;
        if (i === this.selected) this.news = `${this.cover.squad.name} has identified it: an ${i < this.prize ? 'Su-35' : 'Su-34'}`;
      }
    }
    if (!this.fresh.length || (this.gathered += dt) < r.gather) return;
    const some = (all: number[], name: string, kind: string) => all.length ? [`${count(all.length)} ${name}${all.length > 1 ? 's' : ''}, ${all.length > 1 ? kind : kind.replace(/^/, kind.startsWith('the') ? '' : 'a ').replace(/s$/, '')}`] : [];
    const text = [...some(this.fresh.filter(i => i >= this.prize), 'Su-34', 'the bombers'), ...some(this.fresh.filter(i => i < this.mate), 'Su-35', 'fighters')].join(', and ');
    this.fresh = [];
    this.calls.push({ from: this.cover.squad.voice, text: `We can tell them apart now: ${text}. Your radar page shows their names`, urgent: true });
  }
  protected conclude() {
    if (this.phase !== 'defend') return;
    if (this.drops > this.rules.allow) { this.phase = 'failed'; this.failure = 'Too many glide bombs hit the position'; return; }
    if (this.coming.length || this.inbound.length) return;
    this.phase = 'home';
    this.recalled = true;
    for (const g of this.covers) g.leave('No more bombers are coming. We are going home');
  }

  // What you see and hear
  fix(s: Flight): Fix | null {
    if (this.phase !== 'defend') return this.afterwards(s);
    if (this.awaited) return { source: 'FLY TO', name: 'MEET', pos: { ...this.cover.meet }, vel: v3() };
    const own = super.fix(s), area = own ? null : this.circles[0];
    return area ? { source: 'SEARCH', name: area.report.what ? 'BOMBS' : 'AREA', pos: area.pos, vel: v3() } : own;
  }
  alert(s: Flight): string {
    const t = this.threat(s);
    return t && !t.heat && !this.crew ? `Radar missile, ${said(t)}, ${(t.range / 1000).toFixed(1)} km. ${escape(t, 'Turn across its way, go low, drop chaff (H)')}` : super.alert(s);
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'No more bombers are coming. Return home and land';
    if (this.phase !== 'defend') return '';
    const n = this.coming.length, more = this.rules.allow - this.drops, time = Number.isFinite(this.toLine) ? `The first one can drop in ${clock(this.toLine)}` : '';
    const g = this.cover;
    if (s.onGround && !s.flown) return `${big(count(n))} Su-34${n === 1 ? ' is' : 's are'} coming with glide bombs. ${time}. Take off and follow STEER${g.sent ? ` to ${g.called}` : ''}`;
    const waits = this.awaited, bombs = this.inbound.length, falls = bombs ? `${big(count(bombs))} glide bomb${bombs > 1 ? 's' : ''} in the air, ${clock(this.toHit)} to go. ` : '';
    if (!n) return `${falls}${more ? `The troops can stand ${count(more)} hit${more > 1 ? 's' : ''}` : 'The troops cannot stand another hit'}\n${this.inbound.some(f => this.recent(this.first + f.id)) ? 'Shoot them down with missiles or the cannon' : 'Fly towards the bombs. Your radar sees them only from near by'}`;
    return `${falls}Bombers still coming: ${n}. ${time}. ${more ? `The troops can stand ${count(more)} drop${more > 1 ? 's' : ''}` : 'The troops cannot stand another drop'}\n${waits ? `Meet ${g.called} at MEET. ${g.stage === 'wait' ? `${g.sent > 1 ? 'They are' : 'It is'} waiting for you` : `${g.sent > 1 ? 'They are' : 'It is'} there in ${clock(g.due)}`}` : !this.flying().some(Boolean) ? 'Search the reported area with your radar' : this.selected < 0 ? 'Contact. Q chooses a target' : this.left ? `Fighters: ${this.left}. Climb, and shoot from far away. A bomber that turns away loses time` : 'Climb, and shoot from far away. A bomber that turns away loses time'}`;
  }
}
