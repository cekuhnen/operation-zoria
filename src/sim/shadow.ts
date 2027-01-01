import { Airframe, SU57 } from './airframe';
import { type Credit, Duel, type Fighter, type Reach, type Sides, type Thing } from './duel';
import { EARS, FJORDS, FORKS, type Lane, POST, STATIONS, type Station, WATCHED, WAYS, type Way, along, bandOf, changed, ground, wayOf } from './fjords';
import { Engine, PLANTS } from './engine';
import { type Mover, fighterAttitude, steerFighter } from './fighter';
import { type Flight, axes } from './flight';
import { Identity } from './identity';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, type Rails, loadout } from './loadout';
import { type Vec3, clamp, dot, len, scale, v3 } from './math';
import { type Planes, type Size, eyesOn } from './memory';
import { ACTIVE, type Hit, type Missile } from './weapons';
import { clearLine } from './radar';
import type { Voice } from './radio';
import type { Trace } from './radarHunt';
import type { Spot } from './route';
import { groundHeight } from './terrain';
import { CRUISING, skim } from './tu95';
import { Unit } from './unmanned';
import type { Look } from './wingman';

const DEG = Math.PI / 180;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const point = (x: number, z: number) => POINTS[Math.round((Math.atan2(x, -z) / DEG + 360) / 45) % 8];

/**
 * `jets`: how many Su-57s. `ways`: how many fjords they may take. `changes`: how often one goes on by another way. `radar`: metres from which yours sees one from the front, the side and behind, and `drowned` when it is low across your beam, where the echoes of the ground hide it. `heat`: its warmth next to a usual fighter, with the clouds of the day. `load`: missiles for the post under each jet. `stands`: hits the post survives.
 * `late`: seconds until what somebody heard reaches you. `wrong`: reports that are about one of our own jets. `hears`: chance that a place reports what it heard. `nerve`: seconds with you close behind it until it gives up its attack. `brave`: seconds it fights after that.
 */
export const SHADOW_LEVELS: Record<Level, { jets: number; ways: number; changes: number; radar: [number, number, number]; drowned: number; heat: number; load: number; stands: number; late: number; hears: number; wrong: number; nerve: number; brave: number }> = {
  cadet: { jets: 1, ways: 2, changes: 0, radar: [15000, 28000, 36000], drowned: 20000, heat: 0.8, load: 2, stands: 1, late: 10, hears: 1, wrong: 0, nerve: 0, brave: 0 },
  pilot: { jets: 1, ways: 4, changes: 1, radar: [7000, 13000, 18000], drowned: 5000, heat: 0.4, load: 3, stands: 0, late: 40, hears: 0.4, wrong: 3, nerve: 15, brave: 120 },
  veteran: { jets: 2, ways: 4, changes: 1, radar: [6000, 12000, 16000], drowned: 4500, heat: 0.4, load: 2, stands: 0, late: 45, hears: 0.4, wrong: 3, nerve: 25, brave: 150 },
};
export const SHADOW = {
  /** Seconds after the alarm at which the first one would be at the post, give or take, and the second one after that. */ due: 760, spread: 35, second: [110, 180],
  speed: 260, run: 300, /** With somebody behind it, still on its way to the post. */ dash: 300, height: 60, pull: 50,
  /** What the open weapon doors do to its echo, and for how many seconds. */ doors: { range: 60000, time: 6 }, /** Seconds until the doors shut behind a missile for a jet. */ shut: 1.2,
  /** It fires within this many metres as soon as it sees the post, and climbs for that from a little further out. `gap`: seconds between its two missiles. */ fire: 16000, climb: 17500, gap: 1.5,
  /** Its missiles are faster than those of a Tu-95. */ missile: { ...CRUISING, speed: 300 }, /** They are built to be hard to see: how far radar shows them, and Two. */ small: 10000,
  /** It hears a radar that points at it: from how far, how far off the nose of whoever sends, and for how long until it believes it. `near`: a way is given up if you are this near to what is left of it. */
  hears: { range: 45000, cone: 60 * DEG, felt: 7, near: 24000 },
  /** Its crew sees you from here, but hardly behind the tail. `tail`: with you this near behind it flies faster, and sooner or later gives up its attack, unless the post is nearer than `press`. */
  notice: { eyes: 4000, blind: 40 * DEG, close: 1300, tail: 7000, press: 15000 },
  /** It sees a radar that is on long before it is seen itself, and sends whoever is in front of it a radar missile. Not on Cadet. */
  far: { each: { cadet: 0, pilot: 2, veteran: 2 }, min: 3000, max: { cadet: 0, pilot: 15000, veteran: 18000 }, cone: 50 * DEG, aim: 4, gap: { cadet: 30, pilot: 25, veteran: 20 } } as Reach,
  /** Two's eyes and infrared sensor: from the front, the side and behind. */ two: [6000, 10000, 13000] as [number, number, number],
  /** Long-wave radars on the coast: how far along its way they have it for a moment, and how wrong they may be. */ coast: { along: 16000, error: 17000 },
  /** People hear it from here, their place is this uncertain, and one place does not call again. Somebody always does before it has been quiet for `quiet` seconds, as far as people live there. */ ear: { range: 5500, error: 2500, quiet: 100 },
  /** What radar sees of a usual fighter, in metres. Your radar missiles hold it only as much worse as your radar does. */ usual: 90000, /** Chance that it shakes off a radar missile. */ shakes: 0.5,
  /** Seconds until a place that turned out to have heard one of ours says so. */ correct: 45,
  /** Seconds until a lost contact no longer leads you. */ keep: 45,
  /** A stretch of a way counts as searched after this many seconds of looking into it, and that is worth nothing again after `stale` seconds. */ look: 8, stale: 150,
  /** With nobody to fight for this long it goes home. */ bored: 20, gone: 14000,
};
const K = SHADOW;
/** Its few missiles hang inside. */
const CLEAN = { mass: 1, drag: 0 };
/** Ready-made loads. The first is the standard one. */
export const SHADOW_LOADS: { name: string; rails: Rails }[] = [
  { name: 'Near and far', rails: [null, null, 'ir', 'ir', 'rdr', 'rdr', 'ir', 'ir'] }, { name: 'Six missiles', rails: [null, null, 'ir', 'ir', 'ir', 'ir', 'ir', 'ir'] },
];

/** How one of the jets is on its way. `later`: nobody can know of it yet. `climb`: it looks for the post. `fight`: it has given up its attack. */
export interface Jet {
  way: Way; /** Every way it has taken, the first one first. */ ways: Way[]; lane: Lane; along: number; start: number; mode: 'later' | 'in' | 'climb' | 'fight' | 'out'; changes: number; heard: number;
  load: number; next: number; /** Seconds its weapon doors stay open. */ doors: number; /** The same when it fires at a jet, from the belly or from under a wing root. This is only seen: it does not help a radar. */ belly: number; flank: number; bank: number; /** It fought a missile a moment ago. */ shaken: boolean;
  seen: number; twoSaw: number; since: number; idle: number; /** Who has heard it. */ told: Set<string>; /** When somebody last heard it, and for how long it has had somebody behind it. */ word: number; tailed: number; fired: boolean; coast: boolean;
}
/** One of its missiles on the way to the post. */
export interface Dart57 extends Thing { id: number; unit: Unit; bank: number; gone: '' | 'shot' | 'hit'; credit: Credit }
/** What somebody has said about a jet. `dir`: the way it went, if they could tell. */
export interface Report { place: string; pos: Vec3; dir: Vec3 | null; /** When it was there, and when you heard of it. */ time: number; told: number; error: number; /** One of ours, as it turned out. */ wrong?: 'yet' | 'known'; /** Which jet it was. Only the rules know. */ of: number }

/** How far one is seen, from its front, its side and behind. `off`: how far off its nose you are, in radians. */
export function byAngle(off: number, [front, side, back]: readonly [number, number, number]) {
  const d = off / DEG, mix = (a: number, b: number, t: number) => a + (b - a) * clamp(t, 0, 1);
  return d < 90 ? mix(front, side, (d - 30) / 30) : mix(side, back, (d - 120) / 30);
}
/** How far off the nose of this one somebody is. */
const aspect = (m: Mover, p: Vec3) => { const to = sub(p, m.pos); return Math.acos(clamp(dot(m.vel, to) / ((len(m.vel) || 1) * (len(to) || 1)), -1, 1)); };

/**
 * A Su-57 comes low through the fjords of Lofoten to destroy a command post. No sensor shows it for long: the long-wave radars on the coast lose it between the mountains, people on the ground hear it pass, and from the front
 * your own radar sees it late. It hears that radar too, and may go on through another fjord. All of it is invented.
 */
export class Shadow extends Duel {
  readonly rules: (typeof SHADOW_LEVELS)[Level];
  readonly jets: Jet[] = [];
  /** What they have to gain speed with, as long as they are not in a dogfight, which has its own rules of flight. */ private readonly engines: Engine[] = [];
  readonly darts57: Dart57[] = [];
  readonly command = { pos: v3(POST.x, ground(POST), POST.z), hits: 0 };
  /** No trees stand on it or close around it. */
  readonly glade = [{ x: POST.x, z: POST.z, r: 130 }];
  readonly reports: Report[] = [];
  readonly calls: { from?: Voice; text: string; urgent: boolean }[] = [];
  /** The ways it may take on this level. The briefing names them. */
  readonly open: Way[];
  /** Seconds since the alarm. Nobody waits while you load. */
  clock = 0;
  /** How well each stretch of each way has been searched, from 0 to 1, point by point as the map draws it. */
  readonly searched = Object.fromEntries(WAYS.map(w => [w, bandOf(w).map(() => 0)])) as Record<Way, number[]>;
  private turn = 0;
  /** Missiles stopped, attacks given up, ways changed, and when you first had one yourself. */
  stopped = 0; quit = 0; turned = 0; found: number | null = null;
  private readonly false57: { time: number; way: Way; done: boolean }[] = [];
  /** What the clock showed when your jet was loaded. */
  loaded = 0;
  private sensed = 0;
  private second = 0;

  constructor(seed: number, load: Loadout = loadout(4), level: Level = 'pilot') {
    super(seed, load, level, false, SHADOW_LEVELS[level].jets);
    const r = this.rules = SHADOW_LEVELS[level];
    this.ally.gone = 'left';
    this.carries = { rdr: 2, ir: 2 };
    // Its way home after a fight is the open sea in the north.
    Object.assign(this.hold, { x: 20000, y: 3600, z: -90000 });
    const all = [...WAYS].map(w => ({ w, k: this.roll() })).sort((a, b) => a.k - b.k).map(q => q.w);
    this.open = WAYS.filter(w => all.slice(0, r.ways).includes(w));
    let due = K.due + (this.roll() * 2 - 1) * K.spread;
    this.fighters.forEach((b, i) => {
      const way = all[i], lane = wayOf(way), at = lane.route.at(0);
      if (i) due += K.second[0] + this.roll() * (K.second[1] - K.second[0]);
      this.jets.push({ way, ways: [way], lane, along: 0, start: Math.max(0, due - lane.route.length / K.speed), mode: 'later', changes: r.changes, heard: 0, load: r.load, next: 0, doors: 0, belly: 0, flank: 0, bank: 0, shaken: false, seen: -Infinity, twoSaw: -Infinity, since: 0, idle: 0, told: new Set(), word: 0, tailed: 0, fired: false, coast: false });
      this.engines.push(new Engine(PLANTS.su57));
      b.pos = { ...at.pos }; b.vel = scale(at.dir, K.speed); b.frame = new Airframe(SU57);
    });
    while (this.known.length < this.first + this.fighters.length * r.load) this.known.push(new Identity());
    // Only one side flies stealth jets here, so whatever turns up is hostile. Its type still has to be read.
    for (const k of this.known) k.side = 'hostile';
    for (let i = 0; i < r.wrong; i++) { const other = WAYS.filter(w => !this.jets.some(j => j.way === w)); this.false57.push({ time: 400 + this.roll() * 200, way: other[Math.floor(this.roll() * other.length)], done: false }); }
  }

  // Who is who: the jets, your own aircraft that is not here today, and their missiles
  protected get mate() { return this.fighters.length; }
  /** The number of the first missile among the contacts. */
  get first() { return this.mate + 1; }
  protected get sides(): Sides { return { ...super.sides, foe: 'SU-57', type: 'Su-57', a: 'a Su-57', hostile: 'a Russian Su-57' }; }
  protected contact(i: number): Fighter | Thing | null {
    if (!this.jets || i < 0) return null;
    if (i < this.mate) return this.jets[i].mode === 'later' ? null : this.fighters[i];
    return this.darts57[i - this.first] ?? null;
  }
  protected nameOf(i: number) { return i >= this.first ? 'CRUISE' : super.nameOf(i); }
  protected typed(i: number) { return i >= this.first || super.typed(i); }
  protected sizeOf(i: number): Size { return i < this.mate ? 'fighter' : 'drone'; }
  get flies() { return 'su57' as const; }
  hatches(b: Fighter) { const j = this.jets[b.id]; return { main: j.doors > 0 || j.belly > 0, side: j.flank > 0, left: j.load }; }
  present(b: Fighter) { return this.jets[b.id].mode !== 'later'; }
  protected get endurance() { return Infinity; }
  /** Jets that can still attack the post. */
  get coming() { return this.fighters.filter(b => !b.gone && this.jets[b.id].load > 0 && this.jets[b.id].mode !== 'out' && this.jets[b.id].mode !== 'fight'); }
  get inbound() { return this.darts57.filter(d => !d.gone); }

  // ---- What you know ----
  /** You or Two have it now. */
  placed(i: number) {
    const t = this.contact(i);
    if (!t || t.gone) return false;
    if (i >= this.first) return !!this.radar.tracks[i] || this.flock.some(w => !w.grounded && len(sub(w.pos, t.pos)) < K.small * 0.6);
    return !!this.radar.tracks[i] || this.time - this.jets[i].seen < 0.5 || this.shared(i);
  }
  /** Two has it in sight and tells you where. */
  shared(i: number) { return !!this.jets[i] && this.time - this.jets[i].twoSaw < 1.5; }
  /** You have it, or had it a moment ago. */
  private recent(i: number) { return this.placed(i) || !!this.jets[i] && !!this.contact(i) && this.time - Math.max(this.jets[i].seen, this.jets[i].twoSaw) < K.keep; }
  /** Nobody on the ground follows it, so there are no reports of its place. */
  protected refresh() {}
  protected get planes(): Planes { return this.known.map((_, i) => { const t = this.contact(i); return [i, t && !t.gone && this.recent(i) ? { pos: t.pos, vel: t.vel, size: this.sizeOf(i) } : null] as const; }); }
  protected flying() { return this.known.map((_, i) => { const t = this.contact(i); return !!t && !t.gone && this.recent(i); }); }
  /** Weapons can be pointed only at what somebody sees, and follow what they already chase. */
  protected alive() { return this.known.map((_, i) => { const t = this.contact(i); return t && !t.gone && (this.placed(i) || this.weapons.flying.some(m => !m.spent && m.target === i)) ? t : null; }); }
  get hunt() { const h = super.hunt, all = this.known.map((_, i) => this.placed(i) ? this.contact(i) : null); return { ...h, targets: all, worth: (i: number) => i >= this.first ? 0.5 : 1, gun: (i: number) => i >= this.first, none: 'I have no contact. Staying with you' }; }
  locate(s: Flight, i: number): Fix | null { return this.recent(i) ? super.locate(s, i) : null; }
  sighted(s: Flight, but: number): Other[] { return super.sighted(s, but).filter(o => this.recent(o.id ?? -1)); }
  get traces(): Trace[] { return super.traces.filter(t => this.recent(t.id)); }
  protected shown(i: number) { return this.recent(i) ? super.shown(i) : null; }
  /** What to do before there is a contact: the newest report, or a place to wait. */
  fix(s: Flight): Fix | null {
    if (this.phase !== 'defend') return this.afterwards(s);
    const own = this.locate(s, this.selected);
    if (own) return own;
    const c = this.circles[0];
    if (c) return { source: 'SEARCH', name: 'AREA', pos: c.pos, vel: v3() };
    const { at, name } = STATIONS[this.waits];
    return { source: 'FLY TO', name, pos: v3(at.x, ground(at) + 3000, at.z), vel: v3() };
  }
  /** A good place to wait: between the ways it may take. */
  get waits(): Station { const o = this.open; return o.length !== 2 || o.includes('middle') ? 'sortland' : o.includes('west') ? 'raftsund' : 'gullesfjord'; }
  /** The ways it may take, for the map: what you and Two have searched grows faint. */
  get bands(): { line: Spot[]; searched: number[] }[] { return this.phase === 'defend' ? this.open.map(w => ({ line: bandOf(w), searched: this.searched[w] })) : []; }
  /** Seconds until the first one can fire, at the earliest, as far as anybody can know. */
  get soonest() { return K.due - K.spread - K.fire / K.speed - this.clock; }
  prepare(seconds: number) { super.prepare(seconds); this.loaded = this.clock; }
  /** Where a jet must be by what was said, the newest first. Each circle grows, and is forgotten after two minutes. */
  get circles(): { pos: Vec3; reach: number; age: number; report: Report }[] {
    return this.reports.filter(r => r.told <= this.clock && r.wrong !== 'known' && this.clock - r.time < 120 && r.dir).sort((a, b) => b.time - a.time).map(r => {
      const age = this.clock - r.time, x = r.pos.x + r.dir!.x * age * K.speed * 0.5, z = r.pos.z + r.dir!.z * age * K.speed * 0.5;
      return { pos: v3(x, groundHeight(x, z) + 60, z), reach: r.error + age * K.speed * 0.55, age, report: r };
    });
  }

  // ---- How it is found ----
  /** Seen from the front it is nearly nothing. With its weapon doors open anybody has it. */
  rangeOf(b: Fighter, from: Vec3) { return this.jets[b.id].doors > 0 ? K.doors.range : byAngle(aspect(b, from), this.rules.radar); }
  protected echo(s: Flight, b: Fighter) { const range = this.jets[b.id].doors <= 0 && this.drowned(s, b) ? Math.min(this.rules.drowned, this.rangeOf(b, s.pos)) : this.rangeOf(b, s.pos); b.faint = clamp(range / K.usual, 0.1, 1); return { range, heat: this.rules.heat * (b.throttle > 0.95 ? 1.3 : 1) }; }
  /** Five times a second: what you and Two see, who hears it, and what it hears itself. */
  private sense(s: Flight, dt: number) {
    for (const b of this.fighters) {
      const j = this.jets[b.id];
      if (b.gone || j.mode === 'later') continue;
      const had = this.recent(b.id);
      if (!s.onGround && (this.radar.tracks[b.id] || eyesOn(s, b.pos, 'fighter'))) { j.seen = this.time; if (this.found === null) { this.found = this.clock; this.log.push('First contact'); } }
      const w = this.flock.find(q => !q.hurt && !q.grounded && len(sub(q.pos, b.pos)) < byAngle(aspect(b, q.pos), K.two) && clearLine(q.pos, b.pos));
      if (w) {
        j.twoSaw = this.time;
        this.picture.tell([[b.id, { pos: b.pos, vel: b.vel, size: 'fighter' }]], this.time, true);
        if (!had) this.calls.push({ from: 'TWO', urgent: true, text: `Contact! One jet, very low, heading ${point(b.vel.x, b.vel.z)}, ${this.near(b.pos)}` });
      }
      if (j.mode !== 'in') continue;
      const to = sub(b.pos, s.pos), d = len(to);
      const hears = this.radar.emits && !s.onGround && d < K.hears.range && dot(axes(s.att).fwd, to) / d > Math.cos(K.hears.cone) && clearLine(s.pos, b.pos);
      j.heard = hears ? j.heard + dt : Math.max(0, j.heard - dt * 0.3);
      if (j.heard > K.hears.felt && j.changes > 0) this.avoid(j, b, s);
    }
  }
  /** It goes on through another fjord if one still lies ahead that leads it further away from you. */
  private avoid(j: Jet, b: Fighter, s: Flight) {
    const left = (l: Lane, from: number) => { let n = Infinity; for (let d = from; d < l.route.length - K.fire; d += 1500) n = Math.min(n, flat(l.route.at(d).pos, s.pos)); return n; };
    const now = left(j.lane, j.along);
    if (now > K.hears.near) return;
    const to = FORKS.filter(f => f.from === j.way && j.lane.at[f.at] > j.along + 1500 && this.open.includes(f.to)).map(f => { const lane = changed(f); return { f, lane, off: left(lane, lane.at[f.at] + 4000) }; }).sort((p, q) => q.off - p.off)[0];
    if (!to || to.off < now + 3000) return;
    j.changes--; j.heard = 0; this.turned++;
    j.lane = to.lane; j.way = to.f.to; j.ways.push(j.way);
    j.along = along(j.lane.route, b.pos);
    this.log.push(`The Su-57 heard your radar and changed to the way through ${FJORDS[j.way].through}`);
    if (this.placed(b.id)) this.news = 'It has heard our radar and is changing its way';
  }
  private near(p: Spot) { const n = [...EARS].sort((a, b) => flat(a.at, p) - flat(b.at, p))[0], d = flat(n.at, p); return d < 3000 ? `near ${n.name}` : `${Math.round(d / 1000)} km ${point(p.x - n.at.x, p.z - n.at.z)} of ${n.name}`; }
  /** The coast radars have it once, and after that people on the ground hear it pass. */
  private listen() {
    for (const b of this.fighters) {
      const j = this.jets[b.id];
      if (b.gone || j.mode !== 'in') continue;
      if (!j.coast && j.along > K.coast.along) {
        j.coast = true;
        const a = this.roll() * Math.PI * 2, e = K.coast.error * Math.sqrt(this.roll());
        this.reports.push({ place: 'coast', pos: v3(b.pos.x + Math.sin(a) * e, 0, b.pos.z + Math.cos(a) * e), dir: null, time: this.clock, told: this.clock, error: K.coast.error, of: b.id });
        const to = this.reports.at(-1)!.pos;
        this.calls.push({ urgent: true, text: `Coast radar had something for a few seconds, about ${Math.round(Math.hypot(to.x, to.z) / 10000) * 10} km ${point(to.x, to.z)} of the airfield. It is gone again` });
      }
      for (const e of EARS) if (!j.told.has(e.name) && flat(e.at, b.pos) < K.ear.range) { j.told.add(e.name); if (this.clock + this.silence(j) - j.word > K.ear.quiet || this.roll() < this.rules.hears) { j.word = this.clock; this.hear(e, b.vel, b.id); } }
    }
    for (const f of this.false57) {
      if (f.done || this.clock < f.time) continue;
      f.done = true;
      // One of our own jets passes somewhere else. It sounds the same.
      const { route, at } = wayOf(f.way), q = route.at(at[FJORDS[f.way].gate] + 4000 + this.roll() * 22000), e = [...EARS].sort((a, b) => flat(a.at, q.pos) - flat(b.at, q.pos))[0];
      this.hear(e, q.dir, -1);
    }
    for (const r of this.reports) {
      if (r.told === Infinity && this.clock >= r.time + this.rules.late) {
        r.told = this.clock;
        this.calls.push({ urgent: false, text: `${r.place} heard a jet, very low, heading ${point(r.dir!.x, r.dir!.z)}. That was ${this.rules.late} seconds ago` });
      }
      if (r.wrong === 'yet' && this.clock > r.told + K.correct) { r.wrong = 'known'; this.calls.push({ urgent: false, text: `Correction: the jet near ${r.place} was one of ours` }); }
    }
  }
  /** Seconds until the next place on its way could hear it, or until it fires. */
  private silence(j: Jet) {
    const r = j.lane.route, end = r.length - K.fire;
    for (let d = j.along; d < end; d += 600) { const p = r.at(d).pos; if (EARS.some(e => !j.told.has(e.name) && flat(e.at, p) < K.ear.range)) return (d - j.along) / K.speed; }
    return Math.max(0, end - j.along) / K.speed;
  }
  private readonly pending: Report[] = [];
  private hear(e: (typeof EARS)[number], way: Vec3, of: number) {
    const a = this.roll() * Math.PI * 2, off = K.ear.error * Math.sqrt(this.roll()), l = Math.hypot(way.x, way.z) || 1, x = e.at.x + Math.sin(a) * off, z = e.at.z + Math.cos(a) * off;
    this.pending.push({ place: e.name, pos: v3(x, groundHeight(x, z), z), dir: v3(way.x / l, 0, way.z / l), time: this.clock, told: Infinity, error: K.ear.error + K.ear.range, ...(of < 0 ? { wrong: 'yet' as const } : {}), of });
  }
  /** Which stretches of one way you and Two have looked into. What was searched long ago counts for less. */
  private survey(s: Flight, w: Way, dt: number) {
    const eyes: { pos: Vec3; fwd: Vec3 | null; range: readonly [number, number, number] }[] = [...(s.onGround ? [] : [{ pos: s.pos, fwd: axes(s.att).fwd, range: this.radar.emits ? this.rules.radar : [14000, 21000, 28000] as const }]), ...this.flock.filter(w => !w.grounded && !w.hurt).map(w => ({ pos: w.pos, fwd: null, range: K.two }))];
    const line = bandOf(w), all = this.searched[w];
    line.forEach((p, i) => {
      const q = line[i + 1] ?? p, me = { pos: v3(p.x, Math.max(0, ground(p)) + K.height, p.z), vel: v3(q.x - p.x, 0, q.z - p.z) };
      const seen = eyes.some(e => { const d = sub(me.pos, e.pos), l = len(d); return l < byAngle(aspect(me, e.pos), e.range) && (!e.fwd || dot(d, e.fwd) / l > 0.5) && clearLine(e.pos, me.pos); });
      all[i] = clamp(all[i] + dt * (seen ? 1 / K.look : -1 / K.stale), 0, 1);
    });
  }

  // ---- How it flies ----
  /** Low over the ground in this direction. */
  private hug(b: Fighter, j: Jet, way: Vec3, speed: number, height: number, dt: number) {
    const f = b.frame, worst = Math.max(f.state('left'), f.state('right'), f.state('hydraulics'), f.state('fuselage')), l = Math.hypot(way.x, way.z) || 1;
    const here = Math.max(0, groundHeight(b.pos.x, b.pos.z)), body = { pos: b.pos, vel: b.vel, bank: j.bank };
    steerFighter(body, b.pos, v3(way.x / l * speed, clamp((here + height - b.pos.y) / 2, -35, 70), way.z / l * speed), [], dt, [K.pull * [1, 0.65, 0.4][worst], 340, Math.min(height, K.height) * 0.8, undefined, undefined, this.engines[b.id].set(CLEAN, f.state('engine'), f.state('engine2'))]);
    b.pos = body.pos; b.vel = body.vel; j.bank = body.bank;
    // The dogfight goes on from how it lies in the air now.
    b.up = axes(fighterAttitude(body)).up; b.roll = 0; b.g = 1; b.throttle = speed > K.speed ? 1 : 0.8;
  }
  /** A missile it must get away from now. */
  private chased(b: Fighter) { return this.weapons.flying.some(m => { const d = len(sub(m.pos, b.pos)); return !m.spent && m.target === b.id && m.age > 0.6 && d < (m.kind === 'rdr' ? ACTIVE : 5000); }); }
  /** Who is close behind it, as far as its crew knows. */
  private hunter(b: Fighter, s: Flight, warned: boolean): Flight | null {
    const n = K.notice, all = [...(this.sheltered(s) ? [] : [s]), ...this.flock.filter(w => w.engaged).map(w => w.body)];
    return all.find(p => { const d = len(sub(p.pos, b.pos)), off = aspect(b, p.pos); return d < n.tail && off > Math.PI / 2 && (warned || d < n.eyes && off < Math.PI - n.blind || d < n.close) && clearLine(b.pos, p.pos); }) ?? null;
  }
  protected fly(b: Fighter, s: Flight, dt: number) {
    const j = this.jets[b.id];
    if (j.mode === 'later') { if (this.clock >= j.start) j.mode = 'in'; else return; }
    j.doors -= dt;
    j.belly = (this.aiming[b.id] ?? 0) > 0 ? K.shut : j.belly - dt; j.flank = b.lock > 0 ? K.shut : j.flank - dt;
    const hurt = b.frame.crippled || b.spilled > 450;
    if (this.chased(b)) { if (!j.shaken) b.plan = 'patrol'; j.shaken = true; super.fly(b, s, dt); return; }
    if (hurt && j.mode !== 'fight') { this.gives(b, 'It is hit. It has given up its attack'); j.mode = 'fight'; }
    const left = flat(b.pos, POST);
    if (j.mode === 'in' || j.mode === 'climb') {
      if (left > K.notice.press || j.load < 1) {
        const by = this.hunter(b, s, j.shaken);
        j.tailed = by ? j.tailed + dt * (len(sub(by.pos, b.pos)) < 3000 ? 2 : 1) : Math.max(0, j.tailed - dt * 0.2);
        if (by && j.tailed > this.rules.nerve) { this.gives(b, this.rules.brave ? 'It has given up its attack and turns on us' : 'It has given up its attack and runs for the sea'); j.mode = this.rules.brave ? 'fight' : 'out'; j.since = this.clock; }
      }
      if (j.shaken) { j.shaken = false; b.plan = 'patrol'; j.along = along(j.lane.route, b.pos); }
    }
    if (j.mode === 'fight') {
      // Nobody left to fight, or long enough: home over the sea.
      j.idle = b.plan === 'patrol' ? j.idle + dt : 0;
      if (!hurt && (j.idle > K.bored || this.clock - j.since > this.rules.brave)) { j.mode = 'out'; b.plan = 'patrol'; } else { super.fly(b, s, dt); return; }
    }
    if (j.mode === 'out') {
      const home = j.lane.route.at(0).pos;
      this.hug(b, j, sub(home, b.pos), K.run, K.height + 20, dt);
      const far = [s, ...this.flock.map(w => w.body)].every(p => len(sub(p.pos, b.pos)) > K.gone);
      if (far && flat(b.pos, POST) > 30000 || flat(b.pos, home) < 4000) { b.gone = 'left'; this.log.push('The Su-57 got away over the sea'); if (this.recent(b.id)) this.news = 'It has got away over the sea'; }
      return;
    }
    const r = j.lane.route;
    j.along = along(r, b.pos, j.along);
    const ahead = r.at(Math.min(r.length, j.along + 1100)).pos, sees = left < K.fire && clearLine(add(b.pos, v3(0, 2, 0)), add(this.command.pos, v3(0, 15, 0)));
    if (j.mode === 'in' && left < K.climb) j.mode = 'climb';
    if (j.mode === 'climb' && sees && j.doors <= 0 && !j.fired) { j.doors = K.doors.time; j.fired = true; j.next = this.clock + 2; }
    if (j.fired && j.load > 0 && this.clock >= j.next) { this.fires(b, j); if (!j.load) { j.mode = 'out'; j.since = this.clock; } }
    // It climbs until it sees the post, and no higher.
    this.hug(b, j, sub(ahead, b.pos), j.tailed > 0 && j.mode === 'in' ? K.dash : K.speed, j.mode === 'climb' && !sees ? 700 : K.height, dt);
  }
  private gives(b: Fighter, text: string) {
    const j = this.jets[b.id];
    if (j.load > 0) { this.quit++; j.load = 0; this.log.push('An Su-57 gave up its attack'); }
    if (this.recent(b.id)) this.news = text;
  }
  private fires(b: Fighter, j: Jet) {
    j.load--; j.next = this.clock + K.gap;
    this.darts57.push({ id: this.darts57.length, pos: add(b.pos, v3(0, -4, 0)), vel: { ...b.vel }, unit: new Unit('cruise'), bank: 0, gone: '', credit: 'missile', faint: 0.4, range: K.small, heat: 0.35 });
    if (j.load === this.rules.load - 1) { this.log.push('The Su-57 fired at the command post'); this.calls.push({ urgent: true, text: 'The command post sees it! It has opened its doors and is firing. Stop the missiles' }); }
  }
  /** The nearest of those it fights: you, or a wingman who attacks it. */
  protected prey(b: Fighter, s: Flight): Flight {
    const all = [...(this.sheltered(s) || this.watching ? [] : [s]), ...this.flock.filter(w => w.engaged && w.target === b.id).map(w => w.body)];
    return all.sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0] ?? s;
  }
  /** A radar missile hardly holds it, even close by. */
  protected fools(m: Missile, usual: number) { return m.kind === 'rdr' ? Math.max(K.shakes, usual) : usual; }
  protected get radarShots() { return K.far; }
  protected relay(s: Flight, dt: number) {
    if (!this.fighters.some(b => !b.gone && this.jets[b.id].mode !== 'later' && this.jets[b.id].mode !== 'out')) return;
    this.dart(s, dt);
    // Two watches a fjord with its eyes and the infrared sensor, so nobody hears it there.
    for (const w of this.flock) if (w.emits && w.order !== 'look' && !this.sheltered(w.body)) this.dart(w.body, dt, w.who.mark);
  }
  protected presses(b: Fighter, s: Flight) { return !this.fighters.some(o => o !== b && !o.gone && o.id < b.id && this.jets[o.id].mode === 'fight' && this.prey(o, s) === s); }

  // ---- What becomes of the missiles ----
  private advance(dt: number) {
    for (const d of this.inbound) {
      const { end, left } = skim(d, this.command.pos, K.missile, dt);
      if (end) { this.felled(d, end); continue; }
      this.stream(`dart${d.id}`, d.unit, d.pos, fighterAttitude(d), dt);
      if (left > 120) continue;
      d.gone = 'hit';
      this.command.hits++;
      this.blast(d.pos, 48);
      this.log.push('A missile hit the command post');
      this.calls.push({ urgent: true, text: this.command.hits > this.rules.stands ? 'The command post is gone' : 'The command post is hit, but it still works. It cannot take another one' });
    }
  }
  private felled(d: Dart57, how: 'blast' | 'break' | 'engine' | 'guidance') {
    if (d.gone) return;
    d.gone = 'shot';
    this.stopped++;
    if (d.credit === 'wing') this.scored();
    this.wreck(`dart${d.id}`, 'cruise', d.unit, { pos: d.pos, vel: d.vel }, how, 26);
    this.log.push('A missile was stopped');
    this.news = `Missile stopped${this.inbound.length ? '. Another one is still flying' : ''}`;
  }
  protected wound(h: Hit) {
    const d = this.darts57[h.target - this.first];
    if (!d) { super.wound(h); return; }
    if (d.gone) return;
    d.credit = h.wing ? 'wing' : h.by;
    const { fate, seen } = d.unit.strike(h, fighterAttitude(d), this.roll()), lost = fate || (d.unit.astray ? 'guidance' as const : '');
    if (lost) this.felled(d, lost); else if (seen) this.news = seen;
  }

  // ---- Two ----
  /** Two waits at a place and looks around there. Once it has found a jet it stays behind it. */
  watchOver(at: Station): Look {
    const spot = STATIONS[at].at, y = Math.max(0, ground(spot)) + 1600;
    let round = 0, then = this.time;
    return {
      spot: () => {
        const b = this.fighters.find(f => !f.gone && this.shared(f.id));
        if (b) return { pos: v3(b.pos.x - b.vel.x * 12, b.pos.y + 600, b.pos.z - b.vel.z * 12), vel: b.vel };
        round += (this.time - then) * 200 / 3500; then = this.time;
        const x = spot.x + Math.sin(round) * 3500, z = spot.z - Math.cos(round) * 3500;
        return { pos: v3(x, Math.max(y, groundHeight(x, z) + 800), z), vel: v3(Math.cos(round) * 200, 0, Math.sin(round) * 200) };
      },
      words: { goes: `Going to watch ${WATCHED[at]}`, over: 'Coming back to you', doing: () => this.fighters.some(f => !f.gone && this.shared(f.id)) ? 'Following the jet' : `Watching ${WATCHED[at]}` },
      open: () => this.phase === 'defend', near: 0, time: 1, seen: () => '',
    };
  }

  protected homeward(dt: number) {
    if (!this.jets) return;
    this.clock += dt;
    this.listen();
    // Whoever heard something needs a while to say so.
    while (this.pending[0]) this.reports.push(this.pending.shift()!);
  }
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    if ((this.sensed -= dt) <= 0) { this.sensed = 0.2; this.sense(s, 0.2); }
    if ((this.second -= dt) <= 0) { this.second = 0.25; this.survey(s, WAYS[this.turn = (this.turn + 1) % WAYS.length], 1); }
    this.advance(dt);
    super.step(s, dt);
  }
  protected conclude() {
    if (this.phase !== 'defend') return;
    if (this.command.hits > this.rules.stands) { this.phase = 'failed'; this.failure = 'The command post was destroyed'; return; }
    if (!this.left && !this.inbound.length) this.phase = 'home';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `The command post still works${this.shot.gun + this.shot.missile + this.shot.wing ? '' : '. The Su-57 got away'}. Return home and land`;
    if (this.phase !== 'defend') return '';
    if (this.inbound.length) return 'Missiles are flying at the command post. Stop them';
    if (this.placed(this.selected)) return 'Contact. Get behind it: from the front your missiles hardly hold it';
    return `${s.onGround && !s.flown ? 'A Su-57 is expected low through the fjords. Take off and choose a place to wait' : this.circles.length ? 'Search the area, or cut it off further along' : 'Choose a fjord to watch, and send Two to another'}.\nIt hears your radar. Your infrared sensor does not give you away`;
  }
}
