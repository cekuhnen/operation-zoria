import type { Size } from './memory';
import type { Airframe } from './airframe';
import { type Bomber, bomberAttitude, bomberVelocity, createBomber, hitsBomber, stepBomber } from './bomber';
import { type Ally, Duel, type Fighter, type Thing } from './duel';
import { type Mover, beside, fighterAttitude } from './fighter';
import { type Flight, axes } from './flight';
import { Identity } from './identity';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, dot, len, norm, scale, v3 } from './math';
import { REGIONS } from './terrain';
import { escape, said } from './underFire';
import { BEAR, CRUISING, SEEN, TailGun, airframe, batter, giving, handle, outlineOf, running, skim } from './tu95';
import { Unit } from './unmanned';
import type { Hit } from './weapons';

const FAR = v3(0, 1e7, 0);
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (p: Vec3) => Math.hypot(p.x, p.z);

export { BEAR } from './tu95';
const R = BEAR;
/** The bomber as a target. */
export interface Bear extends Thing { body: Bomber; frame: Airframe; gone: '' | 'shot' | 'left' }
export interface Cruise extends Thing { id: number; bank: number; unit: Unit; gone: '' | 'shot' | 'hit' }

/**
 * A Russian bombing mission: a Tu-95 with cruise missiles for your airfield, and Su-35s to protect it. Stop the bomber before it reaches
 * its launch line, or all of its missiles after that. Every engine you break slows it down and gives you time. The crisis is invented.
 */
export class BearHunt extends Duel {
  readonly bear: Bear;
  readonly cruise: Cruise[] = [];
  /** Calls for the radio, taken by the sortie. */
  readonly calls: { text: string; urgent: boolean }[] = [];
  /** Who brought the bomber down. */
  downed: '' | 'gun' | 'missile' | 'wing' = '';
  /** Times its flares worked, and times its tail gun fired at you. */
  lured = 0;
  get bursts() { return this.gun.bursts; }
  private credit: 'gun' | 'missile' | 'wing' = 'gun';
  private doomed = false;
  private leaving = false;
  private spilled = 0;
  /** It lost too much fuel and went home early. */
  turned = false;
  private nextLaunch = 0;
  private readonly tried = new Set<number>();
  /** When each fighter came for you, and until when it stays with the bomber. */
  private since: number[] = [];
  private bored: number[] = [];
  private hunter = 0;
  private look = 0;
  private readonly gun = new TailGun();

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot') {
    super(seed, load, level);
    // Nobody else flies here today, and everybody knows who they are.
    this.ally.gone = 'left';
    const bearing = (REGIONS.lofoten.visitors!.from + this.roll() * 35) * Math.PI / 180, far = R.start[level];
    const body = createBomber(v3(Math.sin(bearing) * far, R.height, -Math.cos(bearing) * far), (bearing + Math.PI) % (Math.PI * 2), R.speed);
    this.bear = { body, pos: body.pos, vel: bomberVelocity(body), frame: airframe(), outline: outlineOf(body), gone: '', reach: 13, heat: 1.6, faint: R.jammer };
    this.fighters.forEach((b, i) => { b.pos = this.slot(i); b.vel = { ...this.bear.vel }; });
    while (this.known.length < this.fighters.length + 2 + R.cruise.count) this.known.push(new Identity());
    for (const k of this.known) k.side = 'hostile';
    this.selected = this.prize;
    this.refresh(Infinity);
  }

  // Who is who: the fighters, your own aircraft that is not here today, the bomber, and its cruise missiles

  protected get mate() { return this.fighters.length; }
  /** The number of the bomber among the contacts. */
  get prize() { return this.mate + 1; }
  protected sizeOf(i: number): Size { return i < this.prize ? 'fighter' : i === this.prize ? 'bomber' : 'drone'; }
  protected contact(i: number): Fighter | Ally | Thing | null { return i <= this.mate ? super.contact(i) : i === this.prize ? this.bear ?? null : this.cruise?.[i - this.prize - 1] ?? null; }
  protected nameOf(i: number) { return i === this.prize ? 'TU-95' : i > this.prize ? 'CRUISE' : super.nameOf(i); }
  /** What has just left the bomber can only be a cruise missile. */
  protected typed(i: number) { return i > this.prize || super.typed(i); }
  /** Cruise missiles still on their way. */
  get inbound() { return this.cruise.filter(c => !c.gone); }
  get launches() { return this.cruise.length; }
  /** Seconds until it begins to launch, at its present speed. */
  get toLine() { return this.bear.gone || this.launches ? 0 : Math.max(0, flat(this.bear.pos) - R.line) / this.bear.body.speed; }
  /** Engines that still turn. */
  get engines() { return running(this.bear.frame); }
  /** It has launched everything and got away. */
  get escaped() { return this.leaving && this.bear.gone !== 'shot'; }

  /** The cruise missile nearest to its goal comes first, then the bomber, then its fighters. */
  protected best(s: Flight): number {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), at = (c: Cruise) => this.prize + 1 + c.id;
    const next = this.inbound.sort((a, b) => +chased.has(at(a)) - +chased.has(at(b)) || a.id - b.id)[0];
    if (next && !(this.selected === this.prize && !this.bear.gone && !this.leaving)) return at(next);
    // In the middle of a fight it stays with the fighter.
    const foe = this.fighters[this.selected];
    if (foe && !foe.gone && foe.plan !== 'leave' && len(sub(foe.pos, s.pos)) < R.stay) return this.selected;
    return this.bear.gone ? super.best(s) : this.prize;
  }
  /** Two keeps the fighters busy, then helps with the cruise missiles. The bomber is yours, unless nothing else is left. */
  get hunt() {
    const h = super.hunt, all = this.alive(), alone = !h.targets.some(Boolean) && !this.inbound.length;
    return { ...h, targets: all.map((t, i) => i < this.mate ? h.targets[i] : i > this.prize || i === this.prize && alone ? t : null), worth: (i: number) => i > this.prize ? 0.3 : 1, gun: (i: number) => i > this.prize, none: 'Nothing left to attack. Staying with you' };
  }

  // The fighters

  private slot(i: number) { return beside(this.bear, -260, i ? -480 : 480, 120); }
  protected alongside(b: Fighter): Mover | null { return this.bear && !this.bear.gone ? { pos: this.slot(b.id), vel: this.bear.vel } : null; }
  protected aware(b: Fighter, s: Flight, d: number) {
    const mine = s !== this.wing?.body;
    if (mine && this.time < (this.bored[b.id] ?? 0) && d > 1500) return false;
    const after = this.comes(b, s, d);
    if (!mine) return after;
    if (!after) { this.since[b.id] = this.time; return false; }
    if (d > 12000 || this.bear.gone || len(sub(s.pos, this.bear.pos)) < R.leash.far) this.since[b.id] = this.time;
    else if (this.time - (this.since[b.id] ?? this.time) > R.leash.keen) { this.bored[b.id] = this.time + R.leash.rest; this.since[b.id] = this.bored[b.id]; return false; }
    return true;
  }
  private comes(b: Fighter, s: Flight, d: number) {
    if (b.id === this.hunter && !this.bear.gone && s === this.at && !s.onGround && this.radar.emits && len(sub(s.pos, this.bear.pos)) < R.meet) return true;
    if (!super.aware(b, s, d)) return false;
    return s === this.wing?.body || b.id === this.hunter || !!this.bear.gone || d < R.guard.you || len(sub(s.pos, this.bear.pos)) < R.guard.bear;
  }
  /** One at a time, unless the other one is too far away to matter. */
  protected presses(b: Fighter, s: Flight) {
    const h = this.fighters[this.hunter];
    return s === this.wing?.body || b.id === this.hunter || !h || !!h.gone || h.plan === 'leave' || len(sub(h.pos, s.pos)) > 8000;
  }

  protected get radarShots() { return R.far; }

  // The bomber and its missiles

  protected homeward(dt: number) {
    const b = this.bear;
    if (!b) return;
    for (const c of this.cruise) if (!c.gone) this.carry(c, dt);
    if (b.gone) return;
    const f = b.frame;
    handle(b.body, f);
    stepBomber(b.body, FAR, dt);
    b.vel = bomberVelocity(b.body);
    this.stream('bear', f, b.pos, bomberAttitude(b.body), dt);
    if (f.fire !== null && (f.fire += dt) > R.fire) {
      if (this.doomed) { this.crash('blast'); return; }
      f.fire = null;
      this.tell('The fire on the bomber is out');
    }
    if (!this.leaving && (this.spilled += f.leak * dt) > R.spare) this.turnBack();
    if (this.leaving) { if (flat(b.pos) > R.start.pilot) b.gone = 'left'; return; }
    if (flat(b.pos) > R.line && !this.launches) return;
    if ((this.nextLaunch -= dt) > 0) return;
    this.release();
  }
  private release() {
    const b = this.bear, id = this.launches, down = axes(bomberAttitude(b.body)).up;
    this.cruise.push({ id, pos: add(b.pos, scale(down, -3.5)), vel: { ...b.vel }, bank: 0, unit: new Unit('cruise'), gone: '', faint: 0.6, range: R.cruise.seen, heat: 0.5 });
    this.nextLaunch = R.cruise.gap[this.level];
    this.log.push(`The bomber launched cruise missile ${id + 1}`);
    this.tell(id ? `Another launch. That is ${id + 1} of ${R.cruise.count}` : `It is launching! Stop the bomber and it cannot launch the rest`, true);
    if (this.launches < R.cruise.count) return;
    this.leave();
    this.log.push('The bomber turned for home');
    this.tell('All its missiles are away and the bomber is leaving. Go for the missiles', true);
  }
  private leave() {
    this.leaving = true;
    this.bear.body.wantHeading = (this.bear.body.heading + Math.PI) % (Math.PI * 2);
    if (this.selected === this.prize && this.at) this.select(this.best(this.at));
  }
  /** Without the fuel to get home it gives up the attack. */
  private turnBack() {
    this.turned = true;
    this.leave();
    const n = this.inbound.length;
    this.log.push('The bomber lost too much fuel and turned back');
    this.tell(`The bomber is losing too much fuel and has turned back${n ? `. ${n} cruise missile${n > 1 ? 's' : ''} still flying` : ''}`, true);
  }
  /** Down to just above the sea, over the mountains, and straight at the airfield. */
  private carry(c: Cruise, dt: number) {
    const { end, left } = skim(c, R.goal, CRUISING, dt);
    if (end) { this.stopped(c, end); return; }
    this.stream(`cruise${c.id}`, c.unit, c.pos, fighterAttitude(c), dt);
    if (left < 120) { c.gone = 'hit'; this.blast(c.pos, 48); }
  }
  private stopped(c: Cruise, how: 'blast' | 'break' | 'engine' | 'guidance') {
    if (c.gone) return;
    c.gone = 'shot';
    if (c.unit.credit === 'wing') this.wing!.kills++;
    this.wreck(`cruise${c.id}`, 'cruise', c.unit, { pos: c.pos, vel: c.vel }, how, 26);
    const n = this.inbound.length;
    this.log.push(`Cruise missile ${c.id + 1} stopped by ${c.unit.credit === 'wing' ? 'your wingman' : c.unit.credit === 'gun' ? 'cannon' : 'missile'}`);
    this.news = n ? `Cruise missile stopped. ${n} still flying` : 'Cruise missile stopped';
  }
  private tell(text: string, urgent = false) { this.calls.push({ text, urgent }); }

  protected wound(h: Hit) {
    if (h.target < this.prize) { super.wound(h); return; }
    if (h.target > this.prize) {
      const c = this.cruise[h.target - this.prize - 1];
      if (!c || c.gone) return;
      const { fate, seen } = c.unit.strike(h, fighterAttitude(c), this.roll()), lost = fate || (c.unit.astray ? 'guidance' as const : '');
      if (lost) this.stopped(c, lost); else if (seen) this.news = seen;
      return;
    }
    const b = this.bear, f = b.frame, att = bomberAttitude(b.body), was = this.engines, k = this.roll();
    if (b.gone) return;
    this.credit = h.wing ? 'wing' : h.by;
    const worse = batter(f, att, b.vel, h, k);
    if (h.by !== 'gun') this.log.push(`${h.wing ? 'Two hit' : 'Hit'} the bomber with a missile`);
    if (f.lost) { this.crash('break', h.by); return; }
    if (this.engines < 2) { this.crash('engine', h.by); return; }
    // Its jammer has no power any more.
    if (f.state('electrics') === 2) b.faint = 1;
    const out = was - this.engines;
    if (f.fire === null && (out || worse.includes('fuel') && f.state('fuel') === 2) && this.roll() < R.burn) {
      f.fire = 0;
      this.doomed = this.roll() < R.burns;
      this.news = 'The bomber is on fire';
      this.log.push('Set the bomber on fire');
    }
    if (out) {
      this.log.push('Stopped one of its engines');
      this.news = `One of its engines has stopped. ${this.engines} left`;
      this.tell(`The bomber is slowing down. ${this.engines} engines left`);
    } else if (f.fire !== 0 && worse.length) this.news = SEEN[worse[0]] ?? 'Hits on one of its engines. It is smoking';
  }
  private crash(how: 'blast' | 'break' | 'engine', by: Hit['by'] = 'gun') {
    const b = this.bear;
    if (b.gone) return;
    b.gone = 'shot';
    this.downed = this.credit;
    if (this.credit === 'wing') this.wing!.kills++;
    const att = bomberAttitude(b.body);
    this.wreck('bear', 'tu95', b.frame, { pos: b.pos, vel: b.vel, bank: b.body.bank, att }, how, 40, giving(b.frame, att, b.pos, how, by));
    this.recalled = true;
    this.log.push(`Tu-95 shot down by ${this.credit === 'wing' ? 'your wingman' : this.credit === 'gun' ? 'cannon' : 'missile'}`);
    this.news = 'The bomber is going down';
    const n = this.inbound.length;
    this.tell(`The bomber is down. Parachutes in sight, a rescue ship is on its way${n ? `. ${n} cruise missile${n > 1 ? 's' : ''} still flying` : ''}`, true);
  }

  // Its defences

  /** Flares and chaff against each missile once, when it is near. */
  private lure() {
    const b = this.bear;
    for (const m of this.weapons.flying) {
      if (m.spent || m.target !== this.prize || b.gone || this.tried.has(m.id) || len(sub(m.pos, b.pos)) > R.flares.near) continue;
      this.tried.add(m.id);
      const { right, up } = axes(bomberAttitude(b.body));
      this.flare(b.pos, b.vel, right, up);
      if (this.roll() >= R.flares.chance[this.level] * (m.kind === 'rdr' ? R.flares.radar : dot(norm(m.vel), norm(b.vel)) < -0.3 ? R.flares.ahead : 1)) continue;
      m.target = -1;
      this.lured++;
      this.news = m.kind === 'rdr' ? 'The missile followed its chaff' : 'The missile followed its flares';
      this.log.push(this.news);
    }
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    if ((this.look -= dt) <= 0) {
      this.look = 0.2;
      const h = this.fighters[this.hunter], able = this.fighters.filter(b => !b.gone && b.plan !== 'leave');
      if (able.length && (!h || h.gone || h.plan === 'leave')) this.hunter = able[0].id;
    }
    const was = this.toLine;
    this.gun.step(this.bear, s, { time: this.time, level: this.level, roll: () => this.roll(), bullets: this.bullets }, dt);
    this.dart(s, dt);
    this.lure();
    super.step(s, dt);
    if (this.phase === 'defend') for (const [t, words] of [[180, 'three minutes'], [60, 'one minute']] as const) if (was > t && this.toLine <= t && this.toLine > 0) this.tell(`The bomber reaches its launch line in ${words}`, t === 60);
    if (s.crashed || this.phase !== 'defend') return;
    if (!this.bear.gone && !s.onGround && hitsBomber(this.bear.body, s.pos)) { this.stop(s, 'You collided with the bomber'); return; }
    if (!this.flying()[this.selected]) this.select(this.best(s));
  }
  protected conclude() {
    if (this.phase !== 'defend') return;
    if (this.cruise.some(c => c.gone === 'hit')) { this.phase = 'failed'; this.failure = 'A cruise missile hit your airfield'; return; }
    if ((this.bear.gone || this.leaving) && !this.inbound.length) { this.phase = 'home'; this.recalled = true; }
  }

  // What you see and hear

  fix(s: Flight): Fix | null {
    const f = this.phase === 'defend' ? super.fix(s) : this.afterwards(s);
    return f && this.selected === this.prize ? { ...f, reach: this.bear.reach } : f;
  }
  alert(s: Flight): string {
    const t = this.threat(s);
    if (t && !t.heat && !this.crew) return `Radar missile, ${said(t)}, ${(t.range / 1000).toFixed(1)} km. ${escape(t, 'Turn across its way, go low, drop chaff (H)')}`;
    const own = super.alert(s);
    if (own && !own.startsWith('Heavy damage')) return own;
    return this.gun.covers(this.bear, s) ? 'Tail gun! Get out from behind the bomber: attack from the side, from below or from ahead' : own;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `${this.bear.gone === 'shot' ? 'The bomber is down' : this.turned ? 'The bomber has turned back' : 'All its missiles are stopped'}. Return home and land`;
    if (this.phase !== 'defend') return '';
    const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, n = this.inbound.length;
    if (n) {
      const first = Math.min(...this.inbound.map(c => Math.hypot(c.pos.x - R.goal.x, c.pos.z - R.goal.z) / (R.cruise.speed * c.unit.pace)));
      return `Cruise missiles flying: ${n}. The first one hits your airfield in ${clock(first)}${this.bear.gone || this.leaving ? '' : `\nThe bomber still has ${R.cruise.count - this.launches}. Stop it or its missiles`}`;
    }
    if (this.launches) return 'Stop the bomber before it launches the next missile';
    const time = `It launches in ${clock(this.toLine)}`;
    if (s.onGround) return `A Russian Tu-95 is on its way to bomb your airfield, with ${this.fighters.length > 1 ? 'two Su-35s' : 'a Su-35'}. ${time}. Take off and follow STEER`;
    return `Stop the bomber. ${time}${this.engines < 4 ? `, slower with ${this.engines} engines` : ''}${this.left ? `\nFighters: ${this.left}. You need not shoot them down` : ''}`;
  }
}
