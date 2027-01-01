import { type Size, inView } from './memory';
import type { Airframe } from './airframe';
import { bomberAttitude, bomberVelocity, createBomber, type Bomber, hitsBomber, stepBomber } from './bomber';
import { type Edge, clock, count } from './border';
import { DUEL, type Credit, type Fighter, type Reach, type Thing } from './duel';
import { type Mover, beside, fighterAttitude } from './fighter';
import { type Flight, axes } from './flight';
import { Identity } from './identity';
import type { Fix } from './intercept';
import { Joint } from './joint';
import type { Level } from './levels';
import type { Loadout } from './loadout';
import { type Vec3, dot, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { type Json, type Loss, type Shared, flat as three, numbers, packFrame, round, vec, wearFrame, word } from './shared';
import { BEAR, CRUISING, SEEN, TailGun, type Track, airframe, batter, giving, handle, outlineOf, running, skim } from './tu95';
import { escape, said } from './underFire';
import { Unit, type Unmanned } from './unmanned';
import type { Hit } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const FAR = v3(0, 1e7, 0);

/** One Tu-95 of a formation. */
export interface Goose extends Thing {
  /** Which wingman, or which other pair, hit it last. */ mate?: number; helper?: string;
  id: number; wave: number; body: Bomber; frame: Airframe; gone: '' | 'shot' | 'left';
  /** On its way in, or going home. */ state: 'in' | 'home';
  /** Cruise missiles still on board, how many it has launched, and seconds until the next. */ load: number; launched: number; next: number;
  /** Kilograms of fuel lost. */ spilled: number;
  /** Its fire will win. */ doomed: boolean; credit: Credit; gun: TailGun;
}
/** Anything without a crew on its way to one of your places. `from`: when it can first be known about. */
export interface Flyer extends Thing {
  id: number; what: Unmanned; unit: Unit; bank: number; gone: '' | 'shot' | 'hit'; place: number; from: number; credit: Credit; by?: Hit['by']; /** Which wingman, or which other pair, hit it last. */ mate?: number; helper?: string;
  /** A decoy that somebody has recognised. Until then everyone takes it for a drone. */ known: boolean;
}
/** Something of yours that they attack. `stands`: hits after which it is out of action. */
export interface Place { name: string; pos: Vec3; hits: number; stands: number; /** Without it the mission is lost. */ vital: boolean }
/** One wave of bombers: how many, and seconds until it is at its launch line. */
export interface Wave { bombers: number; time: number }

export const HEAVY = {
  /** Metres between two bombers, sideways and behind each other. */ apart: 1500, behind: 900,
  /** The fighters come for whoever is this near to the bombers, or to them. */ guard: { bomber: 24000, you: 12000 },
  far: { each: { cadet: 1, pilot: 1, veteran: 2 }, min: 5000, max: { cadet: 11000, pilot: 14000, veteran: 16000 }, cone: 0.5, aim: 3, gap: { cadet: 45, pilot: 24, veteran: 16 } } as Reach,
  /** Your own air defence: how far and how low it reaches, and seconds between two shots. */ battery: { range: 11000, low: 40, rest: 14 },
  /** Flares work this much better from ahead, where the engines are hidden. */ ahead: 1.5,
  /** From here you can see that a drone is a decoy. */ tell: 2500,
  /** Slow drones. */ drone: { speed: 50, height: 150, down: 12, up: 9 } as Track,
};
const K = HEAVY;
const NAMES: Record<Unmanned, string> = { drone: 'DRONE', decoy: 'DRONE', jet: 'JET', cruise: 'CRUISE' }, WORDS: Record<Unmanned, string> = { drone: 'Drone', decoy: 'Decoy', jet: 'Jet drone', cruise: 'Cruise missile' };

/**
 * Tu-95s in waves, with fighters beside them and cruise missiles under them. A bomber that is hit by a missile, loses an engine or is badly shot up
 * gives up: it drops its missiles into nothing and goes home. What it has launched flies on to your places on the ground.
 */
export abstract class Heavies extends Joint {
  /** In these big battles with bombers the fighters shoot along the nose only: there are many of them, and the battles are hard enough. */
  protected get aside() { return DUEL.missile.cone; }
  readonly bears: Goose[] = [];
  readonly flyers: Flyer[] = [];
  readonly places: Place[] = [];
  /** The most that can fly without a crew in this mission. */
  most = 0;
  /** Bombers shot down, by whom. */
  readonly felled = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  /** Unmanned ones stopped, by whom. */
  readonly stopped = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  /** Times flares or chaff drew your missile away from a bomber. */
  lured = 0;
  /** Seconds since the alarm. The other side does not wait while you load. */
  protected clock = 0;
  private readonly tried = new Set<number>();
  private look = 0;
  protected line = BEAR.line;
  /** What the pairs say when it is over. */
  protected farewell = 'That was the last of them. We are going home';
  /** Chance that flares work. */
  protected lures = 0.3;
  /** The bearing they come from, as a direction towards you. */
  protected course = v3(0, 0, 1);
  /** When each wave of bombers is reported. */
  protected told: number[] = [];

  protected constructor(seed: number, load: Loadout, level: Level, foes?: number) { super(seed, load, level, false, foes); this.ally.gone = 'left'; }

  /** Set the bombers and their fighters up. `bearing`: where they come from, in radians. `shown`: seconds before the launch line at which a wave is reported. */
  protected muster(waves: Wave[], o: { bearing: number; line: number; height: number; carry: number; shown?: number }) {
    this.line = o.line;
    this.course = v3(-Math.sin(o.bearing), 0, Math.cos(o.bearing));
    waves.forEach((w, wave) => {
      this.told[wave] = o.shown === undefined ? 0 : Math.max(0, w.time - o.shown);
      for (let i = 0; i < w.bombers; i++) {
        const back = o.line + BEAR.speed * w.time + Math.abs(i - (w.bombers - 1) / 2) * K.behind, aside = (i - (w.bombers - 1) / 2) * K.apart;
        const body = createBomber(add(scale(this.course, -back), v3(-this.course.z * aside, o.height + i * 60, this.course.x * aside)), (o.bearing + Math.PI) % (Math.PI * 2), BEAR.speed);
        this.bears.push({ id: this.bears.length, wave, body, pos: body.pos, vel: bomberVelocity(body), frame: airframe(), outline: outlineOf(body), spilled: 0, gone: '', state: 'in', load: o.carry, launched: 0, next: 0, doomed: false, credit: 'missile', gun: new TailGun(), reach: 13, heat: 1.6, faint: 0.6 });
      }
    });
    this.fighters.forEach((b, i) => { b.pos = this.slot(i); b.vel = scale(this.course, BEAR.speed); });
  }
  /** Everything is in place: give every contact its number, with room for what the bombers will launch. */
  protected number(room: number) {
    this.most = room;
    while (this.known.length < this.first + room) this.known.push(new Identity());
    for (const k of this.known) k.side = 'hostile';
    this.selected = this.prize;
    this.refresh(Infinity);
  }
  /** Something without a crew sets out. It can be known about after `from` seconds. */
  protected send(what: Unmanned, pos: Vec3, vel: Vec3, place: number, from = 0) {
    const cruise = what === 'cruise';
    this.flyers.push({ id: this.flyers.length, what, unit: new Unit(what), pos, vel, bank: 0, gone: '', place, from, credit: 'missile', known: false, faint: cruise ? 0.6 : 0.4, range: cruise ? BEAR.cruise.seen : 25000, heat: cruise ? 0.5 : 0.4 });
  }

  // Who is who: the fighters, your own aircraft that is not here today, the bombers, and everything without a crew
  protected get mate() { return this.fighters.length; }
  /** The number of the first bomber among the contacts, and of the first one without a crew. */
  get prize() { return this.mate + 1; }
  get first() { return this.prize + this.bears.length; }
  /** Has anybody reported this wave yet? */
  protected reported(wave: number) { return this.clock >= (this.told[wave] ?? 0); }
  shows(b: Fighter) { return this.reported(this.wardOf(b.id).wave); }
  protected sizeOf(i: number): Size { return i < this.prize ? 'fighter' : i < this.first ? 'bomber' : 'drone'; }
  protected contact(i: number) {
    if (!this.bears) return super.contact(i);
    if (i < this.mate) { const b = this.fighters[i]; return b && this.shows(b) ? b : null; }
    if (i === this.mate) return super.contact(i);
    const b = this.bears[i - this.prize], f = this.flyers[i - this.first];
    return b ? this.reported(b.wave) ? b : null : f && this.clock >= f.from ? f : null;
  }
  protected nameOf(i: number) { const f = this.flyers[i - this.first]; return i < this.prize ? super.nameOf(i) : !f ? 'TU-95' : f.known ? 'DECOY' : NAMES[f.what]; }
  /** Small, slow or launched in front of everybody: what has no crew gives itself away. */
  protected typed(i: number) { return i >= this.first || super.typed(i); }
  protected alive() { return this.known.map((_, i) => { const t = this.contact(i); return t && !t.gone ? t : null; }); }

  /** Bombers that can still launch something. */
  get coming() { return this.bears.filter(b => !b.gone && b.state === 'in'); }
  /** Bombers that turned back before they had launched everything. */
  get turned() { return this.bears.filter(b => b.gone !== 'shot' && b.state === 'home' && b.load > 0).length; }
  get launches() { return this.bears.reduce((n, b) => n + b.launched, 0); }
  /** Everything without a crew that has been reported and still flies. */
  get inbound() { return this.flyers.filter(f => !f.gone && this.clock >= f.from); }
  /** The same without what is known to be harmless. */
  get danger() { return this.inbound.filter(f => !f.known); }
  /** Seconds until the next bomber is at its launch line. */
  get toLine() { return Math.min(Infinity, ...this.coming.map(b => Math.max(0, flat(b.pos, FAR) - this.line) / b.body.speed)); }
  /** Seconds until something reaches its goal. */
  arrives(f: Flyer) { return flat(f.pos, this.places[f.place].pos) / (Math.max(1, (f.what === 'cruise' ? CRUISING : K.drone).speed * f.unit.pace)); }

  /** What to attack next: whatever is near, but not what a missile already follows, and never a known decoy. */
  protected best(s: Flight): number {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), foe = this.fighters[this.selected];
    // In the middle of a fight it stays with the fighter.
    if (foe && !foe.gone && foe.plan !== 'leave' && len(sub(foe.pos, s.pos)) < 9000) return this.selected;
    const all = [...this.danger.map(f => ({ n: this.first + f.id, pos: f.pos, k: 1 })), ...this.coming.filter(b => this.reported(b.wave)).map(b => ({ n: this.prize + b.id, pos: b.pos, k: 1 + b.wave }))];
    const cost = (t: { n: number; pos: Vec3; k: number }) => this.effort(s, t.pos, t.n) * t.k * (chased.has(t.n) ? 8 : 1);
    return all.sort((a, b) => cost(a) - cost(b))[0]?.n ?? super.best(s);
  }
  /** Two takes bombers and what they launch, each time another one than you, and fighters only when they are nearer. */
  get hunt() {
    const h = super.hunt, all = this.alive();
    const worth = (i: number) => i < this.mate ? 1.6 : i >= this.first ? 0.5 : 1;
    return { ...h, targets: all.map((t, i) => i < this.mate ? h.targets[i] : i === this.mate || i < this.first && this.bears[i - this.prize].state === 'home' || this.flyers[i - this.first]?.known ? null : t), worth, gun: (i: number) => this.flyers[i - this.first]?.what === 'cruise', none: 'Nothing left to attack. Staying with you' };
  }

  // The fighters: each has a wave to look after, then the next one
  protected ownWave(i: number) { return i % (this.told.length || 1); }
  protected wardOf(i: number) {
    const waves = this.told.length || 1, own = this.ownWave(i), there = (w: number) => this.bears.find(b => b.wave === w && !b.gone && b.state === 'in');
    for (let k = 0; k < waves; k++) { const b = there((own + k) % waves); if (b) return b; }
    return this.bears.find(b => !b.gone) ?? this.bears[0];
  }
  protected slot(i: number) { const w = this.wardOf(i); return beside(w, -900, i % 2 ? -900 : 900, 200); }
  protected alongside(b: Fighter): Mover | null { return { pos: this.slot(b.id), vel: this.wardOf(b.id).vel }; }
  protected post(b: Fighter) { return this.wardOf(b.id).pos; }
  protected aware(b: Fighter, s: Flight, d: number) {
    const w = this.wardOf(b.id), near = d < K.guard.you || len(sub(s.pos, w.pos)) < K.guard.bomber;
    return near && (this.guest(s) ? d < DUEL.notice : super.aware(b, s, d));
  }
  protected get radarShots() { return K.far; }
  /** They fly as long as their bombers do. */
  protected get endurance() { return Infinity; }

  // The bombers and everything without a crew
  protected homeward(dt: number) {
    if (!this.bears) return;
    this.clock += dt;
    for (const f of this.flyers) if (!f.gone) this.carry(f, dt);
    for (const b of this.bears) if (!b.gone) this.press(b, dt);
  }
  private press(b: Goose, dt: number) {
    const f = b.frame;
    handle(b.body, f);
    stepBomber(b.body, FAR, dt);
    b.vel = bomberVelocity(b.body);
    this.stream(`bear${b.id}`, f, b.pos, bomberAttitude(b.body), dt);
    if (f.fire !== null && (f.fire += dt) > BEAR.fire) { if (b.doomed) { this.crash(b, 'blast'); return; } f.fire = null; }
    if ((b.spilled += f.leak * dt) > BEAR.spare) this.quits(b);
    if (b.state === 'home') { if (flat(b.pos, FAR) > this.line + 60000 && dot(b.vel, this.course) < 0) b.gone = 'left'; return; }
    if (flat(b.pos, FAR) > this.line && !b.launched || (b.next -= dt) > 0) return;
    this.release(b);
  }
  /** Which place the next missile is for. */
  protected goal(_b: Goose, n: number) { return n % this.places.length; }
  private release(b: Goose) {
    const n = this.launches;
    b.load--; b.launched++;
    b.next = BEAR.cruise.gap[this.level];
    this.send('cruise', add(b.pos, scale(axes(bomberAttitude(b.body)).up, -3.5)), { ...b.vel }, this.goal(b, n));
    this.log.push('A bomber launched a cruise missile');
    this.calls.push({ text: n ? 'Another launch' : 'They are launching! A bomber that is hit launches nothing more', urgent: true });
    if (b.load) return;
    this.leave(b);
    this.log.push('A bomber turned for home, empty');
  }
  private leave(b: Goose) {
    b.state = 'home';
    b.body.wantHeading = (b.body.heading + Math.PI + (b.id % 2 ? 0.3 : -0.3)) % (Math.PI * 2);
    if (this.selected === this.prize + b.id && this.at) this.select(this.best(this.at));
  }
  private quits(b: Goose) {
    if (b.state === 'home') return;
    this.leave(b);
    this.log.push('A damaged bomber turned back');
    this.calls.push({ text: b.launched ? 'That bomber has had enough. It is going home' : 'That bomber has dropped its missiles into nothing and is going home', urgent: true });
  }
  private crash(b: Goose, how: 'blast' | 'break' | 'engine', by: Hit['by'] = 'gun') {
    if (b.gone) return;
    b.gone = 'shot';
    this.link?.lost({ what: 'bear', i: b.id, how, credit: b.credit, by, mate: b.mate, helper: b.helper });
    this.felled[b.credit]++;
    if (b.credit === 'wing') this.scored(b.mate);
    const att = bomberAttitude(b.body);
    this.wreck(`bear${b.id}`, 'tu95', b.frame, { pos: b.pos, vel: b.vel, bank: b.body.bank, att }, how, 40, giving(b.frame, att, b.pos, how, by));
    this.log.push(`Tu-95 shot down by ${this.whose(b.credit, b.helper, b.mate)}`);
    const n = this.coming.length;
    this.news = `Bomber shot down${n ? `. ${n} still coming` : ''}`;
  }
  private carry(f: Flyer, dt: number) {
    if (this.clock < f.from) return;
    const p = this.places[f.place], { end, left } = skim(f, p.pos, f.what === 'cruise' ? CRUISING : K.drone, dt);
    if (end) { this.dropped(f, end); return; }
    this.stream(`flyer${f.id}`, f.unit, f.pos, fighterAttitude(f), dt);
    if (left > (f.what === 'cruise' ? 120 : 60)) return;
    f.gone = 'hit';
    if (this.harmless(f)) return;
    if (f.what === 'decoy') { this.link?.lost({ what: 'flyer', i: f.id, how: 'hit' }); this.blast(f.pos, 4); this.log.push('A decoy came down harmlessly'); return; }
    this.blast(f.pos, f.what === 'cruise' ? 48 : 34);
    p.hits++;
    this.log.push(`${WORDS[f.what]} hit the ${p.name}`);
    this.link?.lost({ what: 'flyer', i: f.id, how: 'hit' });
    this.damaged(p);
  }
  /** It arrived, but it was not there to hit anything. */
  protected harmless(_f: Flyer): boolean { return false; }
  /** One of your places was hit. */
  protected damaged(p: Place) {
    const more = p.stands - p.hits;
    this.calls.push({ text: more > 0 ? `The ${p.name} is hit. It can stand ${more === 1 ? 'one more hit' : `${count(more)} more hits`}` : more === 0 ? `The ${p.name} is hit, and cannot stand another one` : `The ${p.name} is out of action`, urgent: true });
  }
  private dropped(f: Flyer, how: 'blast' | 'break' | 'engine' | 'guidance') {
    if (f.gone) return;
    f.gone = 'shot';
    this.link?.lost({ what: 'flyer', i: f.id, how, credit: f.credit, by: f.by, mate: f.mate, helper: f.helper });
    if (f.what !== 'decoy') this.stopped[f.credit]++;
    if (f.credit === 'wing') this.scored(f.mate);
    this.wreck(`flyer${f.id}`, f.what === 'jet' ? 'drone' : f.what, f.unit, { pos: f.pos, vel: f.vel }, how, f.what === 'cruise' ? 26 : 14);
    const n = this.danger.length;
    this.log.push(`${WORDS[f.what]} stopped by ${this.whose(f.credit, f.helper, f.mate)}`);
    this.news = `${f.what === 'decoy' ? 'That was only a decoy' : `${WORDS[f.what]} stopped`}${n ? `. ${n} still flying` : ''}`;
  }
  /** Close enough, everyone can tell foam from a warhead. */
  private recognise(s: Flight) {
    for (const f of this.inbound) {
      if (f.what !== 'decoy' || f.known) continue;
      const by = [s, ...this.flock].find(p => len(sub(p.pos, f.pos)) < K.tell && (p !== s || inView(s, f.pos)) && clearLine(p.pos, f.pos));
      if (!by) continue;
      f.known = true;
      this.news = `${by === s ? 'That is' : `${this.flock.find(w => w === by)?.who.name} has seen`} a decoy. Let it fly`;
      this.log.push('Recognised a decoy');
      if (this.selected === this.first + f.id) this.select(this.best(s));
    }
  }

  protected wound(h: Hit) {
    if (h.target < this.prize) { super.wound(h); return; }
    const credit: Credit = h.post ? 'post' : h.pair ? 'pair' : h.wing ? 'wing' : h.by, f = this.flyers[h.target - this.first];
    if (f) {
      if (f.gone) return;
      f.credit = credit;
      f.mate = h.mate; f.helper = h.squad; f.by = h.by;
      const { fate, seen } = f.unit.strike(h, fighterAttitude(f), this.roll()), lost = fate || (f.unit.astray ? 'guidance' as const : '');
      if (lost) this.dropped(f, lost); else if (seen) this.news = seen;
      return;
    }
    const b = this.bears[h.target - this.prize], k = this.roll();
    if (!b || b.gone) return;
    const was = running(b.frame);
    b.credit = credit;
    b.mate = h.mate; b.helper = h.squad;
    const worse = batter(b.frame, bomberAttitude(b.body), b.vel, h, k), now = running(b.frame);
    if (b.frame.lost) { this.crash(b, 'break', h.by); return; }
    if (now < 2) { this.crash(b, 'engine', h.by); return; }
    if (b.frame.state('electrics') === 2) b.faint = 1;
    if (b.frame.fire === null && (now < was || worse.includes('fuel') && b.frame.state('fuel') === 2) && this.roll() < BEAR.burn) { b.frame.fire = 0; b.doomed = this.roll() < BEAR.burns; this.news = 'The bomber is on fire'; }
    else if (now < was) this.news = `One of its engines has stopped. ${now} left`;
    else if (worse.length) this.news = SEEN[worse[0]] ?? 'Hits on one of its engines. It is smoking';
    const enough = h.by === 'missile';
    if (enough) this.news = this.tellHit(b, h, credit, was - now);
    // No crew flies on to its launch line with a hole from a warhead, whatever kind of missile it was.
    if (enough || now < 4 || b.frame.crippled) this.quits(b);
  }
  /** Every missile that hits a bomber is told, with who fired it and what it did. */
  private tellHit(b: Goose, h: Hit, credit: Credit, stopped: number) {
    const who = { missile: 'Your missile', gun: 'Your missile', wing: `${this.wings.find(w => w.who.mark === h.mate)?.who.name ?? 'Two'}'s missile`, pair: `${h.squad ?? 'An ally'}'s missile`, post: 'Our air defence' }[credit];
    return `${who} hit a bomber. ${b.frame.fire !== null ? 'It is on fire' : stopped > 0 ? 'It has lost an engine' : 'It is damaged'}${b.state === 'in' ? ' and turns for home' : ''}`;
  }
  /** Flares and chaff, once against each missile. */
  private lure() {
    for (const m of this.weapons.flying) {
      const b = this.bears[m.target - this.prize];
      if (!b || m.spent || b.gone || this.tried.has(m.id) || len(sub(m.pos, b.pos)) > BEAR.flares.near) continue;
      this.tried.add(m.id);
      const { right, up } = axes(bomberAttitude(b.body));
      this.flare(b.pos, b.vel, right, up);
      if (this.roll() >= this.lures * (m.kind === 'rdr' ? BEAR.flares.radar : dot(norm(m.vel), norm(b.vel)) < -0.3 ? K.ahead : 1)) continue;
      m.target = -1;
      this.lured++;
      if (!m.wing) this.news = `The missile followed its ${m.kind === 'rdr' ? 'chaff' : 'flares'}`;
    }
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    const was = this.toLine, foes = this.fighters.filter(b => !b.gone && b.plan !== 'leave' && this.shows(b)), seen = this.known.map((_, i) => !!this.contact(i));
    const leads = !this.shadow, two = leads ? this.partner : null;
    if (leads) for (const b of this.bears) b.gun.step(b, two && !b.gun.covers(b, s) && b.gun.covers(b, two.body) ? two.body : s, { time: this.time, level: this.level, roll: () => this.roll(), bullets: this.bullets }, dt);
    if (leads) {
    if (!this.watching) this.dart(s, dt);
    if (two && !this.sheltered(two.body)) this.dart(two.body, dt, two.who.mark);
    this.escorted(dt);
    this.lure();
    this.defence(dt, K.battery, this.danger.sort((a, b) => this.arrives(a) - this.arrives(b)).map(f => ({ n: this.first + f.id, pos: f.pos })), 'Our air defence is firing');
    // The pairs go in with whoever is at the meeting point first.
    const guide = two && !two.body.onGround && (s.onGround || flat(two.pos, this.cover?.meet ?? s.pos) < flat(s.pos, this.cover?.meet ?? s.pos)) ? two.body : s;
    for (const g of this.covers) this.accompany(guide, add(g.meet, v3(0, -g.meet.y, 0)), foes, dt, g);
    }
    if ((this.look -= dt) <= 0) { this.look = 0.2; this.recognise(s); }
    super.step(s, dt);
    if (leads) this.strike(dt);
    if (s.crashed || this.phase !== 'defend') return;
    // Whatever is new is reported at once.
    if (this.known.some((_, i) => !seen[i] && this.contact(i))) this.refresh(Infinity);
    for (const [t, words] of [[180, 'three minutes'], [60, 'one minute']] as const) if (leads && was > t && this.toLine <= t) this.calls.push({ text: `Bombers at their launch line in ${words}`, urgent: t === 60 });
    if (!s.onGround && !this.watching && this.bears.some(b => !b.gone && hitsBomber(b.body, s.pos))) { this.stop(s, 'You collided with a bomber'); return; }
    const now = this.bears[this.selected - this.prize], lost = !this.flying()[this.selected];
    if (lost) this.picked = false;
    if (lost || now?.state === 'home' && !this.picked && (this.coming.length || this.danger.length)) this.select(this.best(s));
  }
  /** Is anything else still going to come that nobody has reported? */
  protected get later() { return this.flyers.some(f => !f.gone && this.clock < f.from); }
  protected conclude() {
    if (this.phase !== 'defend') return;
    const lost = this.places.find(p => p.vital && p.hits > p.stands);
    if (lost) { this.phase = 'failed'; this.failure = `The ${lost.name} was hit too often and is out of action`; return; }
    if (this.coming.length || this.later || this.flyers.some(f => !f.gone && f.what !== 'decoy')) return;
    this.phase = 'home';
    this.recalled = true;
    for (const g of this.covers) g.leave(this.farewell);
  }

  // Two players: the bombers and everything without a crew
  motions(): Json[] {
    return [...super.motions(), round(this.clock, 2),
      this.bears.map(b => b.gone ? null : [...three(b.pos), ...three(b.vel), round(b.body.heading, 4), round(b.body.bank, 3), round(b.body.speed, 2), round(b.body.climb, 2)]),
      this.flyers.map(f => f.gone ? null : [...three(f.pos), ...three(f.vel), round(f.bank, 3)])];
  }
  moved(x: Json[], at: number, late: number, mark: (n: number) => number) {
    super.moved(x, at, late, mark);
    const [, , , time, bears, flyers] = x;
    if (typeof time === 'number' && Math.abs(time + late - this.clock) > 0.3) this.clock = time + late;
    if (Array.isArray(bears)) this.bears.forEach((b, i) => {
      const n = numbers(bears[i], 10);
      if (!n || b.gone) return;
      this.route(`bear${i}`).report(vec(n), vec(n, 3), at, late);
      Object.assign(b.body, { heading: n[6], bank: n[7], speed: Math.max(40, n[8]), climb: n[9] });
    });
    if (Array.isArray(flyers)) this.flyers.forEach((f, i) => { const n = numbers(flyers[i], 7); if (n && !f.gone) { this.route(`flyer${i}`).report(vec(n), vec(n, 3), at, late); f.bank = n[6]; } });
  }
  protected carryOn(dt: number) {
    super.carryOn(dt);
    this.clock += dt;
    for (const b of this.bears) {
      if (b.gone) continue;
      const { pos, vel } = this.route(`bear${b.id}`).step(dt);
      if (!len(pos)) continue;
      // The body shares its place with the bomber, so the place itself stays and only its numbers change.
      Object.assign(b.body.pos, pos);
      b.vel = vel;
      if (b.frame.fire !== null) b.frame.fire += dt;
      this.stream(`bear${b.id}`, b.frame, b.pos, bomberAttitude(b.body), dt);
    }
    for (const f of this.flyers) {
      if (f.gone || this.clock < f.from) continue;
      const m = this.route(`flyer${f.id}`).step(dt);
      if (len(m.pos)) Object.assign(f, m);
      this.stream(`flyer${f.id}`, f.unit, f.pos, fighterAttitude(f), dt);
    }
  }
  facts(): Shared {
    const all = super.facts();
    all.set('places', this.places.map(p => p.hits));
    this.bears.forEach((b, i) => { all.set(`bear${i}`, [b.state === 'home', b.load, b.launched, b.gone === 'left', b.doomed, Math.round(b.spilled / 100) * 100]); all.set(`hull${i}`, packFrame(b.frame)); });
    this.flyers.forEach((f, i) => { all.set(`flyer${i}`, [f.what, f.place, round(f.from, 1), f.known, ...(this.sent[i] ??= [...three(f.pos), ...three(f.vel)])]); all.set(`unit${i}`, packFrame(f.unit)); });
    return all;
  }
  /** Where each one without a crew set out, so that this is told only once. */
  private readonly sent: number[][] = [];
  fact(name: string, x: Json) {
    super.fact(name, x);
    if (!Array.isArray(x)) return;
    const [, kind, no] = /^([a-z]+)(\d*)$/.exec(name) ?? [], i = Number(no || -1), b = this.bears[i], f = this.flyers[i];
    if (kind === 'places') numbers(x, this.places.length)?.forEach((n, k) => { this.places[k].hits = n; });
    else if (kind === 'hull' && b) wearFrame(b.frame, x);
    else if (kind === 'unit' && f) wearFrame(f.unit, x);
    else if (kind === 'bear' && b) {
      const n = numbers([x[1], x[2], x[5]], 3);
      if (n) [b.load, b.launched, b.spilled] = n;
      if (x[3] === true && !b.gone) b.gone = 'left';
      b.doomed = x[4] === true;
      if (x[0] === true && b.state === 'in') { this.leave(b); if (b.load) this.log.push('A damaged bomber turned back'); }
    } else if (kind === 'flyer') {
      const n = numbers(x.slice(4), 6), place = x[1], from = x[2];
      if (f) { f.known ||= x[3] === true; return; }
      if (!n || i !== this.flyers.length || i >= this.most || typeof place !== 'number' || !this.places[place] || typeof from !== 'number') return;
      this.send(word(x[0], ['cruise', 'drone', 'decoy', 'jet'] as const), vec(n), vec(n, 3), place, from);
      if (x[0] === 'cruise') this.log.push('A bomber launched a cruise missile');
    }
  }
  inherit() { super.inherit(); for (const b of this.bears) b.next = BEAR.cruise.gap[this.level]; }
  /** Decoys that somebody has recognised, together with what is known about the rest. */
  knowledge(): Json { return [super.knowledge(), this.flyers.map(f => +f.known)]; }
  learn(x: Json) { if (!Array.isArray(x)) return; super.learn(x[0]); const all = x[1]; if (Array.isArray(all)) this.flyers.forEach((f, i) => { f.known ||= all[i] === 1; }); }
  lostElsewhere(l: Loss) {
    const f = l.what === 'flyer' && this.flyers[l.i], b = l.what === 'bear' && this.bears[l.i], credit = word(l.credit, ['gun', 'missile', 'wing', 'pair', 'post'] as const);
    if (f && !f.gone) {
      if (l.how === 'hit') {
        const p = this.places[f.place], foam = f.what === 'decoy';
        f.gone = 'hit';
        this.blast(f.pos, foam ? 4 : f.what === 'cruise' ? 48 : 34);
        this.log.push(foam ? 'A decoy came down harmlessly' : `${WORDS[f.what]} hit the ${p.name}`);
        return;
      }
      Object.assign(f, { credit, mate: l.mate, helper: l.helper });
      this.dropped(f, l.how === 'break' || l.how === 'engine' || l.how === 'guidance' ? l.how : 'blast');
    } else if (b && !b.gone) {
      Object.assign(b, { credit, mate: l.mate, helper: l.helper });
      this.crash(b, l.how === 'break' || l.how === 'engine' ? l.how : 'blast', l.by === 'missile' ? 'missile' : 'gun');
    } else super.lostElsewhere(l);
  }

  // What you see and hear
  fix(s: Flight): Fix | null {
    if (this.phase === 'defend' && this.awaited) return { source: 'FLY TO', name: 'MEET', pos: { ...this.cover.meet }, vel: v3() };
    const f = this.phase === 'defend' ? super.fix(s) : this.afterwards(s);
    return f && this.bears[this.selected - this.prize] ? { ...f, reach: 13 } : f;
  }
  alert(s: Flight): string {
    const t = this.threat(s);
    if (t && !t.heat && !this.crew) return `Radar missile, ${said(t)}, ${(t.range / 1000).toFixed(1)} km. ${escape(t, 'Turn across its way, go low, drop chaff (H)')}`;
    const own = super.alert(s);
    if (own && !own.startsWith('Heavy damage')) return own;
    return this.bears.some(b => b.gun.covers(b, s)) ? 'Tail gun! Get out from behind the bomber: attack from the side, from below or from ahead' : own;
  }
  /** How your places are doing, in one line. */
  protected get standing() { return this.places.map(p => { const n = p.stands - p.hits; return n < 0 ? `The ${p.name} is out of action` : n ? `The ${p.name} can stand ${count(n)} hit${n > 1 ? 's' : ''}` : `The ${p.name} cannot stand another hit`; }).join('. '); }
  protected get flight() {
    const list = this.danger, first = Math.min(...list.map(f => this.arrives(f)));
    return list.length ? `${list.some(f => f.what === 'cruise') ? 'Cruise missiles' : 'Drones'} flying: ${list.length}. The first arrives in ${clock(first)}` : '';
  }
  /** Where the others are, while you are on your way to them. */
  protected get joining() { const g = this.cover; return `Meet ${g.called} at MEET. ${g.stage === 'wait' ? `${g.sent > 1 ? 'They are' : 'It is'} waiting for you` : `${g.sent > 1 ? 'They are' : 'It is'} there in ${clock(g.due)}`}`; }
  /** The waves when a campaign has fewer bombers left. The largest wave gets smaller first, and one bomber always comes. */
  static fewer(waves: number[], edge?: Pick<Edge, 'bombers'>) {
    const w = [...waves], sum = () => w.reduce((a, b) => a + b, 0), most = Math.max(1, edge?.bombers ?? Infinity);
    while (sum() > most) w[w.lastIndexOf(Math.max(...w))]--;
    return w.filter(n => n > 0);
  }
}
