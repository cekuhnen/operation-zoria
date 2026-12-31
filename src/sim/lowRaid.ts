import { EYES, Memory, eyesOn } from './memory';
import { fall } from './flareSmoke';
import type { Look } from './wingman';
import { Armed } from './armed';
import { type Flight, axes } from './flight';
import type { Fix } from './intercept';
import { lookThrough } from './lens';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { clearLine, sourceOf } from './radar';
import { Route, type Spot, valley } from './route';
import { STATION, groundHeight, hash2, heightSample, region } from './terrain';
import type { Hit } from './weapons';
import { fighterAttitude } from './fighter';
import { ENDS, type Fate, Unit } from './unmanned';

const DEG = 180 / Math.PI;
export const LOW = {
  drone: { speed: 50, height: 50, slope: 0.22, round: 900, size: 3.5, blast: 34 },
  /** It flies like a drone but carries nothing. */
  decoy: { speed: 50, height: 50, slope: 0.22, round: 900, size: 3, blast: 0 },
  jet: { speed: 100, height: 60, slope: 0.18, round: 1500, size: 3.5, blast: 34 },
  cruise: { speed: 195, height: 60, slope: 0.16, round: 2700, size: 7.5, blast: 48 },
  groups: [{ start: 26000, count: 3 }, { start: 36000, count: 3 }],
  /** Cruise missiles come once half the drones and every jet drone are gone, or after this many seconds. About three minutes of flight. */
  cruiseAfter: 420, cruiseWay: 36000, cruiseGap: 5000,
  /** Jet drones are reported after this many seconds, one after the other, with more than five minutes to go. */
  jetAfter: 90, jetWay: 34000, jetGap: 4000,
  /** From here the target camera, without and with the pod, shows that a decoy is one. Eyes always do. */
  tell: { range: 2500, pod: 4500 },
  /** Radar range against the sky. In front of the ground it depends on the level. */
  sky: 25000, behind: 6000,
  eyes: EYES.drone, camera: { range: 4000, pod: 6500, cone: 25 / DEG },
  /** Invented listening posts, one on average in each square of this size; at sea there are only half as many, on boats. */
  posts: { every: 6000, hears: 3200, again: 20 },
  /** The gun team beside the power station. */
  team: { x: 230, z: -170, reach: 1200, fires: 2.5 },
  flares: 1800,
};
/** What each level changes here: cruise missiles, jet drones, decoys among the six drones, how exact the reports are, radar range in front of the ground, chance of a flare working, and how good the gun team is. */
export const LOW_LEVELS: Record<Level, { cruise: number; jets: number; decoys: number; circle: number; clutter: [number, number]; flares: number; team: number }> = {
  cadet: { cruise: 1, jets: 1, decoys: 1, circle: 800, clutter: [8000, 13000], flares: 0, team: 1 },
  pilot: { cruise: 2, jets: 1, decoys: 2, circle: 1400, clutter: [6000, 11000], flares: 0, team: 0.8 },
  veteran: { cruise: 2, jets: 1, decoys: 3, circle: 2200, clutter: [5000, 9000], flares: 0.45, team: 0.5 },
};

type What = 'drone' | 'decoy' | 'jet' | 'cruise';
const NAMES: Record<What, string> = { drone: 'drone', decoy: 'decoy', jet: 'jet drone', cruise: 'cruise missile' };
/** On the displays. */
const SHORT: Record<What, string> = { drone: 'DRONE', decoy: 'DECOY', jet: 'JET', cruise: 'CRUISE' };
const capital = (t: string) => t[0].toUpperCase() + t.slice(1);

export interface Flyer {
  id: number; what: What; /** A decoy that has been recognised. Until then everyone takes it for a drone. */ known: boolean; group: number; route: Route; along: number;
  pos: Vec3; vel: Vec3; bank: number; /** What is hit and what still works. */ body: Unit; faint: number;
  gone: '' | 'shot' | 'arrived' | 'later';
  /** When you, or Two, last knew exactly where it was, and how. */
  seen: number; by: '' | 'VISUAL' | 'RADAR' | 'IR' | 'CAMERA'; twoSaw: number;
  /** Missiles it has already dropped flares against. */ judged: Set<number>;
}
/** What the listening posts last said about a group. */
interface Heard { pos: Vec3; dir: Vec3; time: number; called: number; error: number }
/** A place to search, as the pilot knows it. */
export interface Circle { group: number; pos: Vec3; reach: number; what: Flyer['what'] }

/** Routes are the same for the same seed, so they are worked out only once. */
const known = new Map<string, Spot[]>();
function way(key: string, stops: Spot[]) {
  let w = known.get(key);
  if (!w) {
    if (known.size > 40) known.clear();
    known.set(key, w = stops.slice(1).flatMap((to, i) => valley(stops[i], to).slice(i ? 1 : 0)));
  }
  return w;
}
/** The listening post in one square of the map, if there is one. */
function postIn(i: number, j: number): Spot | null {
  const e = LOW.posts.every, x = (i + 0.25 + hash2(i, j) * 0.5) * e, z = (j + 0.25 + hash2(i + 700, j) * 0.5) * e;
  return heightSample(x, z) > 0 || hash2(i, j + 700) < 0.5 ? { x, z } : null;
}
/** Is there a post close enough to hear something here? */
export function heardAt(p: Spot) {
  const e = LOW.posts.every, a = Math.floor(p.x / e), b = Math.floor(p.z / e);
  for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const q = postIn(i, j); if (q && Math.hypot(q.x - p.x, q.z - p.z) < LOW.posts.hears) return true; }
  return false;
}
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const point = (x: number, z: number) => POINTS[Math.round((Math.atan2(x, -z) * DEG + 360) / 45) % 8];
const away = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));

/**
 * Drones and cruise missiles that hide low in the valleys. Nobody knows exactly where they are: listening posts hear
 * them pass, and you search from there with radar, camera and eyes. Nothing shoots at you.
 */
export class LowRaid extends Armed {
  phase: 'defend' | 'home' | 'done' | 'failed' = 'defend';
  readonly flyers: Flyer[] = [];
  readonly skill: (typeof LOW_LEVELS)[Level];
  shot = { gun: 0, missile: 0, wing: 0, team: 0 };
  arrived = 0;
  /** Decoys shot down by anyone. */
  wasted = 0;
  /** Drones, not cruise missiles or decoys, that you shot down yourself. */
  mine = 0;
  readonly allowed: number;
  /** Calls for the radio, taken by the sortie. */
  readonly calls: { text: string; urgent: boolean }[] = [];
  readonly flares: { pos: Vec3; vel: Vec3; age: number }[] = [];
  readonly team: { pos: Vec3; target: number; firing: number; spent: boolean; tracers: { pos: Vec3; vel: Vec3; age: number }[] };
  private heard: Heard[] = [];
  private ranges: number[] = [];
  private look = 0;
  private readonly memory = new Memory();
  private rolls = 0;
  private nextRound = 0;

  constructor(readonly seed: number, load: Loadout = loadout(4), level: Level = 'pilot', /** A closed layer of cloud hides them from the camera when you are above it. */ private overcast = false, /** What a campaign sends instead of the usual raid. */ plan: { drones?: [number, number]; jets?: number; decoys?: number; cruise?: number; guns?: boolean } = {}) {
    super(load, LEVELS[level], 'target');
    this.skill = LOW_LEVELS[level];
    this.allowed = LEVELS[level].hits;
    const r = (n: number) => { const x = Math.sin(seed * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); }, from = region.drones ?? [60, 150];
    const out = (bearing: number, d: number): Spot => ({ x: STATION.x + Math.sin(bearing / DEG) * d, z: STATION.z - Math.cos(bearing / DEG) * d });
    const jets = plan.jets ?? this.skill.jets, decoys = plan.decoys ?? this.skill.decoys, cruise = plan.cruise ?? this.skill.cruise;
    const size = (k: number) => plan.drones?.[k] ?? LOW.groups[k].count - (k ? Math.ceil(decoys / 2) : Math.floor(decoys / 2));
    LOW.groups.forEach((g, k) => {
      const w = way(`${region.id} ${seed} ${k}`, [out(from[k] + r(k) * 35, g.start), STATION]);
      // Decoys hide among the real ones.
      const real = size(k), second = size(1) ? Math.ceil(decoys / 2) : 0, fake = k ? second : decoys - second, count = real + fake;
      const slots = Array.from({ length: count }, (_, i) => i).sort((a, b) => r(40 + k * 10 + a) - r(40 + k * 10 + b)).slice(0, fake);
      for (let i = 0; i < count; i++) this.add(slots.includes(i) ? 'decoy' : 'drone', k, new Route(w, { ...LOW.drone, side: (i % 3 - 1) * 90 + (r(9 + k * 5 + i) - 0.5) * 40 }), (count - 1 - i) * 600);
    });
    for (let i = 0; i < cruise; i++) {
      // They come from the same side as the drones, with a turn on the way.
      const b = from[0] + r(20 + i) * (from[1] + 35 - from[0]), turn = (r(24) < 0.5 === !i ? 1 : -1) * (22 + r(26 + i) * 18), last = LOW.cruiseWay + i * LOW.cruiseGap;
      this.add('cruise', LOW.groups.length + i, new Route(way(`${region.id} ${seed} c${i}`, [out(b, 44000), out(b + turn, 21000), STATION]), { ...LOW.cruise, last }), 0);
      this.flyers.at(-1)!.gone = 'later';
    }
    for (let i = 0; i < jets; i++) {
      const b = from[0] + r(60 + i) * (from[1] + 35 - from[0]), last = LOW.jetWay + i * LOW.jetGap;
      this.add('jet', LOW.groups.length + cruise + i, new Route(way(`${region.id} ${seed} j${i}`, [out(b, 44000), STATION]), { ...LOW.jet, last }), 0);
      this.flyers.at(-1)!.gone = 'later';
    }
    const t = { x: STATION.x + LOW.team.x, z: STATION.z + LOW.team.z };
    this.team = { pos: v3(t.x, groundHeight(t.x, t.z) + 1.5, t.z), target: -1, firing: 0, spent: plan.guns === false, tracers: [] };
    LOW.groups.forEach((_, k) => this.report(k));
  }
  private add(what: Flyer['what'], group: number, route: Route, along: number) {
    const f: Flyer = { id: this.flyers.length, what, known: false, group, route, along, pos: v3(), vel: v3(), bank: 0, body: new Unit(what), faint: what === 'cruise' ? 0.6 : what === 'jet' ? 0.5 : 0.4, gone: '', seen: -Infinity, by: '', twoSaw: -Infinity, judged: new Set() };
    this.move(f, 0);
    this.flyers.push(f);
  }
  private move(f: Flyer, dt: number) {
    const v = LOW[f.what].speed * f.body.pace;
    f.along += v * dt;
    const { pos, dir } = f.route.at(f.along), was = f.vel;
    f.pos = pos;
    f.vel = scale(dir, v);
    if (dt) f.bank += clamp(clamp((was.x * f.vel.z - was.z * f.vel.x) / (v * v) / dt * v / 9.81, -1, 1) - f.bank, -dt, dt);
  }
  /** The same dice for the same seed. */
  private roll() { return hash2(this.seed * 131 + 7, ++this.rolls); }
  private hits = 0;
  /** Two goes for what is still dangerous first. */
  protected worth(i: number) { return this.flyers[i].body.astray ? 4 : 1; }

  /** The raid flies on while the jet is still being loaded. */
  prepare(seconds: number) {
    for (const f of this.flyers) if (!f.gone) this.move(f, seconds);
    LOW.groups.forEach((_, k) => this.report(k));
  }

  /** Everything in the air that may be dangerous, as far as anyone knows. */
  private get up() { return this.flyers.filter(f => !f.gone && !f.known); }
  /** Everything dangerous not yet stopped, with what is still to come. */
  get left() { return this.flyers.filter(f => f.what !== 'decoy' && (!f.gone || f.gone === 'later')).length; }
  /** The same as far as the pilot can know: decoys not yet recognised count as drones. */
  private get believed() { return this.up.length + this.flyers.filter(f => f.gone === 'later').length; }
  private as(f: Flyer): What { return f.what === 'decoy' && !f.known ? 'drone' : f.what; }
  /** Seconds until it reaches the power station. */
  timeTo(f: Flyer) { return (f.route.length - f.along) / (LOW[f.what].speed * f.body.pace); }
  /** You know exactly where it is at this moment. */
  found(i: number) { const f = this.flyers[i]; return !!f && !f.gone && (f.by !== 'RADAR' && f.by !== 'IR' && !!f.by && this.time - f.seen < 0.5 || !!this.radar.tracks[i]); }

  protected alive() { return this.flyers.map(f => f.gone ? null : f); }
  /** Q goes through everything you have found, and one entry for each group still hidden. */
  protected flying() {
    const lost = new Set<number>(), groups = new Set(this.up.filter(f => this.found(f.id)).map(f => f.group));
    return this.flyers.map(f => { if (f.gone || f.known) return false; if (this.found(f.id)) return true; if (groups.has(f.group) || lost.has(f.group)) return false; lost.add(f.group); return true; });
  }
  /** Two attacks only what one of you has found, and no decoy that you have recognised. */
  get hunt() {
    const h = super.hunt;
    return { ...h, targets: this.flyers.map(f => !f.gone && !f.known && (this.time - f.seen < 20 || this.time - f.twoSaw < 20) ? f : null), gun: (i: number) => this.flyers[i]?.what === 'cruise', none: 'I have no contact. Find one and I will take it' };
  }
  protected one(i: number) { return this.hunt.targets[i] ?? null; }
  /** Drones that Two has seen from near. The others may still be decoys. */
  private readonly real = new Set<number>();
  inspect(): Look | null {
    const f = this.flyers[this.selected], open = () => !f.known && !this.real.has(f.id);
    if (!f || !this.one(f.id) || this.as(f) !== 'drone' || !open()) return null;
    return { spot: () => f.gone ? null : f, open, near: LOW.eyes, time: 1, seen: () => {
      if (f.what !== 'decoy') { this.real.add(f.id); return 'It is a real drone'; }
      f.known = true; this.log.push('Two recognised a decoy');
      return 'It is a decoy. Leave it';
    } };
  }
  /** What is easiest to reach: something you have found first, otherwise the group to search for next. */
  protected shown(i: number) { const f = this.flyers[i]; return !f || f.gone ? null : this.found(i) ? f.pos : this.circle(f.group)?.pos ?? null; }
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), fwd = axes(s.att).fwd, open = this.flying();
    let top = -1, score = Infinity;
    for (const f of this.flyers) {
      if (!open[f.id]) continue;
      const at = this.found(f.id) ? f.pos : this.circle(f.group)?.pos ?? f.pos, to = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z);
      const cost = len(to) * (1.6 - 0.6 * dot(norm(to), fwd)) + (this.found(f.id) ? 0 : 1e5) + (chased.has(f.id) ? 1e6 : 0);
      if (cost < score) { score = cost; top = f.id; }
    }
    return top;
  }

  // ---- What is known ----
  private report(k: number) {
    const all = this.up.filter(f => f.group === k), f = all[Math.floor(all.length / 2)];
    if (!f) return;
    const a = this.roll() * Math.PI * 2, off = this.skill.circle * 0.7 * Math.sqrt(this.roll()), l = Math.hypot(f.vel.x, f.vel.z) || 1;
    const x = f.pos.x + Math.sin(a) * off, z = f.pos.z + Math.cos(a) * off;
    this.heard[k] = { pos: v3(x, Math.max(0, groundHeight(x, z)) + 60, z), dir: v3(f.vel.x / l, 0, f.vel.z / l), time: this.time, called: this.heard[k]?.called ?? -Infinity, error: this.skill.circle };
  }
  /** Where a group must be, going by the last report. It grows until the next one, and always holds the whole group. */
  circle(k: number): Circle | null {
    const h = this.heard[k], all = this.up.filter(f => f.group === k);
    if (!h || !all.length) return null;
    const gone = (this.time - h.time) * LOW[all[0].what].speed, x = h.pos.x + h.dir.x * gone * 0.5, z = h.pos.z + h.dir.z * gone * 0.5;
    return { group: k, what: all[0].what, pos: v3(x, Math.max(0, groundHeight(x, z)) + 60, z), reach: Math.max(h.error + gone * 0.7, ...all.map(f => Math.hypot(f.pos.x - x, f.pos.z - z) + 150)) };
  }
  /** Circles for the map: only groups of which you see nothing right now. */
  get circles() {
    const seen = new Set(this.up.filter(f => this.found(f.id)).map(f => f.group));
    return this.heard.flatMap((_, k) => { const c = seen.has(k) ? null : this.circle(k); return c ? [c] : []; });
  }
  private listen() {
    this.heard.forEach((h, k) => {
      if (this.time - h.time < LOW.posts.again) return;
      const all = this.up.filter(f => f.group === k), f = all[Math.floor(all.length / 2)];
      if (!f || !heardAt(f.pos)) return;
      this.report(k);
      if (this.time - h.called < 50 || all.some(q => this.found(q.id))) return;
      this.heard[k].called = this.time;
      const dx = f.pos.x - STATION.x, dz = f.pos.z - STATION.z;
      this.calls.push({ urgent: f.what === 'cruise', text: `${f.what === 'cruise' || f.what === 'jet' ? capital(NAMES[f.what]) : `${all.length === 1 ? 'One drone' : `${all.length} drones`}`} heard ${Math.max(1, Math.round(Math.hypot(dx, dz) / 1000))} km ${point(dx, dz)} of the power station, heading ${point(f.vel.x, f.vel.z)}` });
    });
  }
  /** Five times a second: how far the radar sees each target, and what eyes and camera find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, cam = this.weapons.load.pod ? LOW.camera.pod : LOW.camera.range;
    for (const f of this.flyers) {
      if (f.gone) { this.ranges[f.id] = 0; continue; }
      const to = v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z), d = len(to) || 1, dir = scale(to, 1 / d);
      // A target with the ground close behind it drowns in echoes: it shows up late, and comes and goes.
      const ground = !clearLine(f.pos, v3(f.pos.x + dir.x * LOW.behind, f.pos.y + dir.y * LOW.behind, f.pos.z + dir.z * LOW.behind)), [lo, hi] = this.skill.clutter;
      this.ranges[f.id] = (ground ? lo + (hi - lo) * hash2(this.seed * 17 + f.id, Math.floor(this.time / 2.5)) : LOW.sky) * (f.what === 'cruise' ? 1.25 : f.what === 'jet' ? 1.1 : 1);
      f.by = '';
      if (!s.onGround && eyesOn(s, f.pos)) f.by = 'VISUAL';
      else if (!s.onGround && d < cam && dot(dir, fwd) > Math.cos(LOW.camera.cone) && !lookThrough(s, f.pos, LOW[f.what].size, this.overcast).blind) f.by = 'CAMERA';
      const held = this.radar.tracks[f.id];
      if (held) f.by ||= sourceOf(held);
      if (f.by) f.seen = this.time;
      if (f.what === 'decoy' && !f.known && (f.by === 'VISUAL' || f.by === 'CAMERA' && d < (this.weapons.load.pod ? LOW.tell.pod : LOW.tell.range))) {
        f.known = true;
        this.news = 'That one is a decoy. Leave it and press Q for the next';
        this.log.push('Decoy recognised');
      }
      const w = this.wing;
      if (w?.watches && away(w.pos, f.pos) < 7000 && clearLine(w.pos, f.pos)) f.twoSaw = this.time;
    }
  }

  fix(s: Flight): Fix | null {
    const f = this.flyers[this.selected];
    if (!f || f.gone) return null;
    const name = SHORT[this.as(f)];
    if (!s.onGround && f.by === 'VISUAL' && eyesOn(s, f.pos)) return { source: 'VISUAL', name, pos: { ...f.pos }, vel: { ...f.vel } };
    const t = this.radar.tracks[f.id];
    if (t) return { source: sourceOf(t), name, pos: t.pos, vel: t.vel };
    if (this.found(f.id)) return { source: 'CAMERA', name, pos: { ...f.pos }, vel: { ...f.vel } };
    const old = f.known ? null : this.memory.fix(f.id, name, this.time);
    if (old) return old;
    const c = this.circle(f.group);
    return c && { source: 'SEARCH', name: c.what === 'jet' || c.what === 'cruise' ? SHORT[c.what] : 'DRONES', pos: c.pos, vel: v3() };
  }
  others(_s: Flight) { return this.flyers.flatMap(f => f.id !== this.selected && !f.known && this.found(f.id) ? [{ ...(this.radar.tracks[f.id] ?? { pos: f.pos, vel: f.vel }), id: f.id, name: SHORT[this.as(f)] }] : []); }

  /** What you have lost from sight, for the map. */
  get traces() { return this.up.flatMap(f => this.found(f.id) ? [] : this.memory.trace(f.id, SHORT[this.as(f)], this.time, f.id === this.selected) ?? []); }

  // ---- What happens ----
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.time += dt;
    this.ageBlasts(dt);
    this.release();
    for (const f of this.flyers) {
      if (f.gone) continue;
      this.move(f, dt);
      this.stream(`flyer${f.id}`, f.body, f.pos, fighterAttitude(f), dt);
      const end = f.body.step(dt);
      if (end) this.down(f, f.body.credit, end);
      else if (f.body.astray && this.timeTo(f) < 16) this.down(f, f.body.credit, 'guidance');
      else if (f.route.length - f.along < 60) this.arrive(f);
      else if (Math.abs(f.pos.x - s.pos.x) + Math.abs(f.pos.y - s.pos.y) + Math.abs(f.pos.z - s.pos.z) < 7) { this.stop(s, `You flew into a ${NAMES[f.what]}`); return; }
    }
    if (Math.hypot(s.pos.x - STATION.x, s.pos.z - STATION.z) < 170 && s.pos.y < groundHeight(STATION.x, STATION.z) + 105) { this.stop(s, 'You hit the power station'); return; }
    this.guard(dt);
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.2; this.sense(s); this.listen(); }
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map((f, i) => f && { pos: f.pos, vel: f.vel, range: this.ranges[i], heat: f.what === 'jet' ? 0.5 : f.what === 'cruise' ? 0.45 : 0.3 }), dt);
    for (const f of this.flyers) this.memory.note(f.id, f.gone || f.known ? 'gone' : !this.found(f.id) ? null : f.by === 'VISUAL' || f.by === 'CAMERA' ? f.pos : this.radar.tracks[f.id]?.pos ?? null, this.time);
    this.decoy(dt);
    // The seekers can only be pointed at something you have found.
    for (const h of this.weapons.step(s, alive, this.found(this.selected) ? this.selected : -1, dt)) this.damage(h);
    this.choose(s);
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase === 'defend' && !this.left) {
      this.phase = 'home';
      // Nothing dangerous is left, so whatever still flies must be a decoy.
      if (this.up.length) { for (const f of this.up) f.known = true; this.news = 'Everything dangerous is stopped. Only decoys are left'; }
    }
  }
  /** Keep a sensible target chosen, without taking one away that you can see. */
  private choose(s: Flight) {
    const f = this.flyers[this.selected];
    if (!f || this.found(this.selected) || !f.gone && !f.known && this.chasing) return;
    const mate = this.up.find(q => q.group === f.group && this.found(q.id));
    if (mate) this.select(mate.id);
    else if (f.gone || f.known) this.select(this.best(s));
  }
  private release() {
    if (this.time >= LOW.jetAfter) this.send('jet');
    const drones = this.flyers.filter(f => f.what === 'drone');
    const jets = this.flyers.some(f => f.what === 'jet' && (!f.gone || f.gone === 'later'));
    if (this.time >= LOW.cruiseAfter || !jets && drones.filter(f => !f.gone).length <= drones.length / 2) this.send('cruise');
  }
  private send(what: 'jet' | 'cruise') {
    const all = this.flyers.filter(f => f.gone === 'later' && f.what === what), f = all[0], n = all.length, name = NAMES[what];
    if (!f) return;
    for (const q of all) { q.gone = ''; this.report(q.group); this.heard[q.group].called = this.time; }
    this.news = `${n === 1 ? `A ${name} is` : `Two ${name}s are`} coming. Press Q to choose where to search`;
    this.log.push(`${n === 1 ? capital(name) : `Two ${name}s`} reported`);
    this.calls.push({ urgent: true, text: `${n === 1 ? capital(name) : `Two ${name}s`} from the ${point(f.pos.x - STATION.x, f.pos.z - STATION.z)}, ${Math.round(this.timeTo(f) / 60)} minutes from the power station` });
  }

  /** The gun team fires at the first drone that gets past you. It has ammunition for one, and no chance against jet drones or cruise missiles. It cannot tell decoys, so it holds fire only at those you have recognised. */
  private guard(dt: number) {
    const t = this.team;
    for (const b of t.tracers) { b.age += dt; b.pos = v3(b.pos.x + b.vel.x * dt, b.pos.y + b.vel.y * dt, b.pos.z + b.vel.z * dt); }
    while (t.tracers.length && t.tracers[0].age > 1.4) t.tracers.shift();
    if (t.spent) return;
    let f: Flyer | undefined = this.flyers[t.target];
    if (!f || f.gone) {
      f = this.up.find(q => (q.what === 'drone' || q.what === 'decoy') && !q.body.astray && away(q.pos, t.pos) < LOW.team.reach);
      t.firing = 0;
      t.target = f?.id ?? -1;
      if (!f) return;
      this.calls.push({ urgent: false, text: 'The gun team is firing at a drone' });
    }
    t.firing += dt;
    this.nextRound -= dt;
    if (this.nextRound <= 0) {
      this.nextRound = 0.09;
      const time = away(f.pos, t.pos) / 850, aim = norm(v3(f.pos.x + f.vel.x * time - t.pos.x + (this.roll() - 0.5) * 14, f.pos.y - t.pos.y + (this.roll() - 0.5) * 14, f.pos.z + f.vel.z * time - t.pos.z + (this.roll() - 0.5) * 14));
      t.tracers.push({ pos: { ...t.pos }, vel: scale(aim, 850), age: 0 });
    }
    if (t.firing < LOW.team.fires) return;
    t.spent = true;
    if (this.roll() < this.skill.team) { this.down(f, 'team', 'break'); this.calls.push({ urgent: false, text: `The gun team got ${f.what === 'decoy' ? 'one, but it was a decoy' : 'one'}. They are out of ammunition` }); }
    else { this.log.push('The gun team missed a drone'); this.calls.push({ urgent: true, text: 'The gun team missed and is out of ammunition' }); }
  }
  /** On the highest level a cruise missile drops flares when a weapon comes close. Each weapon is fooled at most once. */
  private decoy(dt: number) {
    for (const f of this.flares) fall(f, dt);
    while (this.flares.length && this.flares[0].age > 3.5) this.flares.shift();
    if (!this.skill.flares) return;
    for (const m of this.weapons.flying) {
      const f = this.flyers[m.target];
      if (m.spent || !f || f.gone || f.what !== 'cruise' || f.judged.has(m.id) || away(m.pos, f.pos) > LOW.flares) continue;
      f.judged.add(m.id);
      const l = Math.hypot(f.vel.x, f.vel.z) || 1;
      for (const e of [-1, 1]) this.flares.push({ pos: { ...f.pos }, vel: v3(f.vel.x - f.vel.z / l * e * 40, 20, f.vel.z + f.vel.x / l * e * 40), age: 0 });
      if (this.roll() < this.skill.flares * (m.kind === 'rdr' ? 0.5 : 1)) { m.target = -1; this.log.push('A cruise missile fooled a missile with flares'); this.news = 'It dropped flares and your missile followed them'; }
    }
  }

  private damage(h: Hit) {
    const f = this.flyers[h.target];
    if (f.gone) return;
    const { fate, seen } = f.body.strike(h, fighterAttitude(f), hash2(this.seed * 131 + 99, ++this.hits));
    if (fate) this.down(f, f.body.credit, fate); else if (seen) this.news = seen;
  }
  /** It cannot reach anything any more, and falls. */
  private down(f: Flyer, by: keyof LowRaid['shot'], how: Exclude<Fate, ''>) {
    const name = capital(NAMES[f.what]);
    f.gone = 'shot';
    if (f.what === 'decoy') this.wasted++; else this.shot[by]++;
    if ((f.what === 'drone' || f.what === 'jet') && (by === 'gun' || by === 'missile')) this.mine++;
    if (by === 'wing') this.wing!.kills++;
    this.wreck(`flyer${f.id}`, f.what, f.body, f, how, { drone: 14, decoy: 6, jet: 16, cruise: 26 }[f.what]);
    this.log.push(`${name} shot down by ${{ wing: 'your wingman', team: 'the gun team', gun: 'cannon', missile: 'missile' }[by]}: ${ENDS[how]}`);
    const n = this.believed, homes = this.comesDown(`flyer${f.id}`, f.pos, by === 'gun' || by === 'missile');
    this.news = f.what === 'decoy' ? `It was only a decoy${homes}` : this.left ? `${name} down: ${ENDS[how]}${homes}. ${n} left` : `The last one is down: ${ENDS[how]}${homes}`;
  }
  private arrive(f: Flyer) {
    f.gone = 'arrived';
    if (f.what === 'decoy') { this.log.push('A decoy came down beside the power station'); if (!f.known) this.news = 'That one was a decoy. No damage'; return; }
    this.arrived++;
    this.blast(f.pos, LOW[f.what].blast);
    this.news = `A ${NAMES[f.what]} has hit the power station`;
    this.log.push(this.news);
    if (this.arrived > this.allowed) { this.phase = 'failed'; this.failure = this.arrived === 1 ? this.news.replace('has hit', 'reached') : `The power station was hit ${this.arrived} times`; }
  }

  alert(s: Flight) {
    if (this.crew) return this.crew;
    // Only of what you can see: nobody knows what lies below a drone still hidden.
    return [this.found(this.selected) ? this.homesBelow(s, this.flyers[this.selected]) : '', this.nearing()].filter(Boolean).join('\n');
  }
  private nearing() {
    const f = this.up.filter(q => !q.body.astray).sort((a, b) => this.timeTo(a) - this.timeTo(b))[0], t = f ? this.timeTo(f) : Infinity;
    return t < (f?.what === 'cruise' ? 200 : f?.what === 'jet' ? 130 : 100) ? `A ${NAMES[this.as(f)]} reaches the power station in ${Math.ceil(t)} s` : '';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `${this.arrived ? 'The raid is over' : 'Everything stopped'}. Return home and land`;
    if (this.phase !== 'defend') return '';
    const count = (what: What) => this.up.filter(f => this.as(f) === what).length, drones = count('drone'), jets = count('jet'), cruise = count('cruise');
    if (s.onGround) return `${drones === 1 ? 'One drone is' : `${drones} drones are`} hiding low on ${drones === 1 ? 'its' : 'their'} way to the power station. Take off and follow STEER to the circle`;
    const left = [drones && `Drones left: ${drones}`, jets && `Jet drones left: ${jets}`, cruise && `Cruise missiles left: ${cruise}`].filter(Boolean).join('. ');
    return `${left}\n${this.flyers[this.selected]?.known ? 'A decoy. Leave it: Q for the next' : this.found(this.selected) ? 'Contact. Shoot it down' : 'Search the circle on the map with radar, camera and eyes'}`;
  }
}
