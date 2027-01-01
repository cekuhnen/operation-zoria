import type { Size } from './memory';
import { Airframe, type Part, SU34, inside, twinTop } from './airframe';
import { type Edge, count, big, clock } from './border';
import { Joint } from './joint';
import { type Credit, DUEL, type Fighter, type Reach, type Thing } from './duel';
import { type Mover, beside, fighterAttitude, steerFighter } from './fighter';
import { type Flight, axes } from './flight';
import { Identity } from './identity';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { KALYNA } from './pair';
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
  /** They turn away from a missile that is this near, or once your radar has been locked on them for `felt` seconds within `lock`. They come back `calm` seconds after that. */
  shy: { missile: 26000, lock: 24000, felt: 2.5, calm: 7 },
  /** The fighters come for whoever is this near to the bombers, or to them. */ guard: { bomber: 24000, you: 11000 },
  far: { each: { cadet: 1, pilot: 1, veteran: 2 }, min: 5000, max: { cadet: 11000, pilot: 15000, veteran: 17000 }, cone: 0.5, aim: 3, gap: { cadet: 45, pilot: 24, veteran: 16 } } as Reach,
  /** Where you meet the F-16s. */ meet: { x: 27000, z: -14500 },
  /** Your own air defence with its last missiles: where it stands, how far and how low it reaches, and seconds between two shots. */
  battery: { x: 39000, z: -15500, range: 15000, low: 250, rest: 16 },
  /** Seconds for which a glide bomb is drawn. */ fall: 70,
};
const K = GLIDE;
export interface Striker extends Thing {
  id: number; wave: number; bank: number; frame: Airframe; gone: '' | 'shot' | 'left';
  state: 'in' | 'drop' | 'home'; /** It has dropped its bombs on the target. */ dropped: boolean;
  /** Seconds it has lost by turning away, seconds your lock has lasted, and until when it stays away. */ lost: number; felt: number; shy: number; hold: number; credit: Credit; doom: number;
}
export interface Falling extends Mover { id: number; age: number; bank: number }

/**
 * Su-34s with glide bombs come in high and drop them from far behind the front. You have to reach them before that, or make them turn
 * away until they give up. Two F-16s from another field take on their fighters. The situation is invented.
 */
export class GlideHunt extends Joint {
  readonly rules: (typeof GLIDE_LEVELS)[Level];
  readonly bombers: Striker[] = [];
  readonly falling: Falling[] = [];
  readonly goal: Vec3;
  /** Bombers that gave up and got home without bombing the position. */
  get turned() { return this.bombers.filter(b => b.state === 'home' && !b.dropped && b.gone !== 'shot').length; }
  /** Bombers shot down, by whom. */
  readonly felled = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  private readonly course: Vec3;
  private readonly tried = new Set<number>();

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot', edge: Pick<Edge, 'bombers' | 'jets'> = {}) {
    super(seed, load, level);
    const r = this.rules = glideRules(level, edge), bearing = (K.from[0] + this.roll() * (K.from[1] - K.from[0])) * Math.PI / 180;
    this.ally.gone = 'left';
    this.goal = v3(K.goal.x, groundHeight(K.goal.x, K.goal.z), K.goal.z);
    this.course = v3(-Math.sin(bearing), 0, Math.cos(bearing));
    r.waves.forEach((n, wave) => {
      const back = K.line + K.speed * (r.time + wave * r.gap);
      for (let i = 0; i < n; i++) this.bombers.push({
        id: this.bombers.length, wave, bank: 0, frame: new Airframe(SU34), gone: '', state: 'in', dropped: false, lost: 0, felt: 0, shy: 0, hold: 0, credit: 'missile', doom: 0, reach: 8, heat: 1.4,
        pos: add(this.goal, add(scale(this.course, -back - i * 700), v3(-this.course.z * this.side(i), K.height, this.course.x * this.side(i)))), vel: scale(this.course, K.speed),
      });
    });
    this.fighters.forEach((b, i) => { b.pos = this.slot(i); b.vel = scale(this.course, K.speed); });
    while (this.known.length < this.fighters.length + 1 + this.bombers.length) this.known.push(new Identity());
    for (const k of this.known) k.side = 'hostile';
    const b = K.battery, meet = v3(K.meet.x, 5200, K.meet.z);
    this.battery = { pos: v3(b.x, groundHeight(b.x, b.z), b.z), left: r.battery, ready: 0 };
    this.join(KALYNA, meet, v3(0.93, 0, -0.36), 150 + Math.hypot(meet.x, meet.z) / 230, edge);
    this.selected = this.prize;
    this.refresh(Infinity);
  }
  private side(i: number) { return (i - 0.5) * K.apart; }

  // Who is who: the fighters, your own aircraft that is not here today, and the bombers
  protected get mate() { return this.fighters.length; }
  /** The number of the first bomber among the contacts. */
  get prize() { return this.mate + 1; }
  protected sizeOf(i: number): Size { return i <= this.mate ? 'fighter' : 'striker'; }
  protected contact(i: number) { return i <= this.mate ? super.contact(i) : this.bombers?.[i - this.prize] ?? null; }
  protected nameOf(i: number) { return i >= this.prize ? 'SU-34' : super.nameOf(i); }
  /** Bombers that can still drop their bombs. */
  get coming() { return this.bombers.filter(b => !b.gone && b.state !== 'home'); }
  get drops() { return this.bombers.filter(b => b.dropped).length; }
  /** Seconds until the next one is at the line, if nobody troubles it. */
  get toLine() { return Math.min(Infinity, ...this.coming.map(b => Math.max(0, flat(b.pos, this.goal) - K.line) / K.speed)); }

  protected best(s: Flight): number {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent && !m.pair && !m.post).map(m => m.target)), foe = this.fighters[this.selected];
    // In the middle of a fight it stays with the fighter.
    if (foe && !foe.gone && foe.plan !== 'leave' && len(sub(foe.pos, s.pos)) < 9000) return this.selected;
    const next = this.coming.sort((a, b) => +chased.has(this.prize + a.id) - +chased.has(this.prize + b.id) || flat(a.pos, this.goal) - flat(b.pos, this.goal))[0];
    return next ? this.prize + next.id : super.best(s);
  }
  protected alive() { return this.known.map((_, i) => { const t = this.contact(i); return t && !t.gone ? t : null; }); }
  /** Two keeps the fighters busy. The bombers are yours, unless nothing else is left. */
  get hunt() {
    const h = super.hunt, all = this.alive(), alone = !h.targets.some(Boolean);
    return { ...h, targets: all.map((t, i) => i < this.mate ? h.targets[i] : i >= this.prize && alone && this.coming.includes(this.bombers[i - this.prize]) ? t : null), none: 'Nothing left to attack. Staying with you' };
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
    for (const f of this.falling) { f.age += dt; f.vel = add(f.vel, v3(0, -1.6 * dt, 0)); f.pos = add(f.pos, scale(f.vel, dt)); }
    while (this.falling[0]?.age > K.fall) this.falling.shift();
    for (const b of this.bombers) if (!b.gone) this.press(b, dt);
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
    const [pull, top] = this.limits(b), high = this.goal.y + K.height + b.id % 2 * 120;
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
    steerFighter(b, b.pos, scale(norm(v3(way.x, clamp((high - b.pos.y) / 4000, -0.2, 0.2), way.z)), Math.min(speed, top)), [], dt, [pull, top]);
  }
  /** On the last seconds before the drop they no longer turn away. */
  private shies(b: Striker) { return flat(b.pos, this.goal) > K.line; }
  private limits(b: Striker): [number, number] {
    const f = b.frame, worst = Math.max(f.state('left'), f.state('right'), f.state('hydraulics'), f.state('fuselage'));
    return [[38, 26, 16][worst], twinTop(f, 340)];
  }
  private release(b: Striker) {
    b.dropped = true;
    b.state = 'home';
    b.vel = { ...b.vel };
    for (const e of [-1, 1]) this.falling.push({ id: this.falling.length + this.drops * 10 + e, age: 0, bank: 0, pos: add(b.pos, v3(this.course.z * e * 4, -4, -this.course.x * e * 4)), vel: { ...b.vel } });
    const n = this.drops, more = this.rules.allow - n;
    this.log.push('A bomber dropped its glide bombs on the position');
    this.calls.push({ text: more >= 0 ? `Bombs away. The troops are taking cover. ${more ? `They can stand ${count(more)} more` : 'They cannot stand another one'}` : 'More bombs away. The position is lost', urgent: true });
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
  protected wound(h: Hit) {
    if (h.target < this.prize) { super.wound(h); return; }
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
    const was = this.toLine, foes = this.fighters.filter(b => !b.gone && b.plan !== 'leave');
    this.dart(s, dt);
    this.escorted(dt);
    this.lure();
    this.defence(dt, K.battery, foes.map(f => ({ n: f.id, pos: f.pos })), 'Our air defence is firing at the fighter near it');
    for (const g of this.covers) this.accompany(s, this.goal, foes, dt, g);
    super.step(s, dt);
    this.strike(dt);
    if (s.crashed || this.phase !== 'defend') return;
    for (const [t, words] of [[180, 'three minutes'], [60, 'one minute']] as const) if (was > t && this.toLine <= t) this.calls.push({ text: `The next bomber can drop its bombs in ${words}`, urgent: t === 60 });
    if (!s.onGround && this.bombers.some(b => !b.gone && len(sub(b.pos, s.pos)) < 13)) { this.stop(s, 'You collided with a bomber'); return; }
    // One that has nothing left to drop is no longer worth a missile.
    const now = this.bombers[this.selected - this.prize];
    if (!this.flying()[this.selected]) this.picked = false;
    if (!this.flying()[this.selected] || now?.state === 'home' && !this.picked && this.coming.length) this.select(this.best(s));
  }
  protected conclude() {
    if (this.phase !== 'defend') return;
    if (this.drops > this.rules.allow) { this.phase = 'failed'; this.failure = 'Too many glide bombs hit the position'; return; }
    if (this.coming.length) return;
    this.phase = 'home';
    this.recalled = true;
    for (const g of this.covers) g.leave('That was the last bomber. We are going home');
  }

  // What you see and hear
  fix(s: Flight): Fix | null {
    if (this.phase !== 'defend') return this.afterwards(s);
    if (this.awaited) return { source: 'FLY TO', name: 'MEET', pos: { ...this.cover.meet }, vel: v3() };
    return super.fix(s);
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
    const waits = this.awaited;
    return `Bombers still coming: ${n}. ${time}. ${more ? `The troops can stand ${count(more)} drop${more > 1 ? 's' : ''}` : 'The troops cannot stand another drop'}\n${waits ? `Meet ${g.called} at MEET. ${g.stage === 'wait' ? `${g.sent > 1 ? 'They are' : 'It is'} waiting for you` : `${g.sent > 1 ? 'They are' : 'It is'} there in ${clock(g.due)}`}` : this.left ? `Fighters: ${this.left}. Climb, and shoot from far away. A bomber that turns away loses time` : 'Climb, and shoot from far away. A bomber that turns away loses time'}`;
  }
}
