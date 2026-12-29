import { Airframe, type Part, type Plan, inside } from './airframe';
import { COLUMN } from './column';
import { type Flight, axes } from './flight';
import { DEFENCE, GroundFire, type Post } from './groundFire';
import type { Fix } from './intercept';
import { lookThrough } from './lens';
import type { Level } from './levels';
import { Cover, EARS, type Shape, grown, middle, narrowed, reachOf, ring, surface, wind } from './listening';
import { type Loadout, STORES, loadout } from './loadout';
import { type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import type { Voice } from './radio';
import { type Threat, clockTo, escape, said } from './underFire';
import { type Hit, force } from './weapons';

const DEG = Math.PI / 180;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);

/** A way over open ground with three places to stand: at both ends, and at point `mid`. */
interface Way { mid: number; way: [number, number][] }
/**
 * Real mountain meadows in the Gorgany, 700 m or more from every mapped house, four groups of three. From each place a radar sees
 * most of the sky above the other two. What stands there is invented.
 */
export const NETS: Way[][] = [
  [
    { mid: 5, way: [[7000,24700],[7100,24550],[7100,24450],[7310,24270],[7300,24200],[7250,24150],[7250,23850]] },
    { mid: 1, way: [[13550,28600],[13300,28850],[13250,28900],[12850,28900],[12770,28950],[12600,28950],[12550,28900]] },
    { mid: 8, way: [[4750,28800],[4800,28750],[4800,28650],[4950,28500],[5050,28500],[5095,28470],[5203,28430],[5250,28400],[5400,28400],[5650,28400],[5750,28300]] },
  ],
  [
    { mid: 8, way: [[-35500,-650],[-35700,-850],[-35710,-900],[-35700,-900],[-35670,-930],[-35670,-950],[-35740,-960],[-35750,-950],[-35750,-1350],[-35800,-1400],[-35800,-1650],[-35900,-1750]] },
    { mid: 4, way: [[-37200,4700],[-37450,4450],[-37500,4450],[-37640,4280],[-37700,4250],[-37800,4100],[-37950,3950],[-38000,3800]] },
    { mid: 2, way: [[-33250,3800],[-33000,3550],[-33000,3500],[-33000,3150],[-33010,3100]] },
  ],
  [
    { mid: 2, way: [[-22850,950],[-23000,950],[-23250,700],[-23450,700],[-23500,690],[-23600,700],[-23750,850],[-23780,920],[-23900,1000]] },
    { mid: 3, way: [[-19350,2750],[-19300,2350],[-19250,2300],[-19200,2100],[-19050,1950]] },
    { mid: 7, way: [[-20450,6800],[-20500,6800],[-20550,6750],[-20610,6760],[-20640,6740],[-20660,6720],[-20800,6550],[-21050,6500],[-21090,6430],[-21150,6400],[-21300,6250],[-21300,6200]] },
  ],
  [
    { mid: 2, way: [[-21150,23950],[-21100,23940],[-20450,23950],[-20350,23950],[-20150,23750],[-20150,23700],[-20090,23670],[-20050,23620]] },
    { mid: 4, way: [[-24650,16900],[-24300,17150],[-23950,17150],[-23900,17100],[-23800,17100],[-23550,17100],[-23500,17050],[-23400,17050]] },
    { mid: 2, way: [[-25550,24600],[-25550,24550],[-25850,24250],[-26500,23550]] },
  ],
];

export const RADARS = {
  /** Metres a second on a meadow, seconds to raise the antenna, and seconds until a crew notices a missile. */
  speed: 9, raise: 12, notice: 3,
  /** Your eyes find a vehicle all around, the camera ahead of you. The pod sees further. */
  eyes: 2500, camera: { range: 4000, pod: 8000, cone: 25 * DEG }, size: 8,
  /** Height of the raised antenna above the vehicle. */
  mast: 6,
  /** Metres around a place you have seen, and how close a place must be known to aim at it. */
  sure: 40, exact: 60,
  /** How far the middle of the search area may be from the middle of the meadows, and what it covers beyond them. */
  astray: 1500, margin: 800,
};
/**
 * What each level changes: radars, guns, shoulder-fired missiles, seconds to fold the antenna, seconds until another radar takes over,
 * how long one stays on before it hands over by itself, metres above the ground below which they lose you, and seconds the helicopters can wait.
 */
export const RADAR_LEVELS: Record<Level, { radars: number; guns: number; missiles: number; pack: number; cover: number; watch: number; low: number; time: number }> = {
  cadet: { radars: 2, guns: 1, missiles: 1, pack: 10, cover: 8, watch: Infinity, low: 260, time: 900 },
  pilot: { radars: 3, guns: 2, missiles: 2, pack: 6, cover: 5, watch: 75, low: 180, time: 840 },
  veteran: { radars: 3, guns: 3, missiles: 2, pack: 4, cover: 4, watch: 45, low: 180, time: 720 },
};

type What = 'radar' | 'flak' | 'pickup';
const KINDS: Record<What, { name: string; long: string; plan: Plan; round: number; reach: number; tall: number; blast: number }> = {
  radar: { name: 'RADAR', long: 'Radar', round: 0.3, reach: 6, tall: 1.8, blast: 30, plan: [{ part: 'radar', at: [0, 1.8, -1.6], r: 1.3 }, { part: 'warhead', at: [0, 0.8, 0.8], r: 1.3 }, { part: 'engine', at: [0, -0.4, 2.9], r: 1.1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.5 }] },
  flak: { name: 'GUN', long: 'Anti-aircraft vehicle', round: 0.3, reach: 6, tall: 1.5, blast: 20, plan: [{ part: 'guns', at: [0, 0.9, 0.3], r: 1.4 }, { part: 'engine', at: [0, -0.2, -2.4], r: 1.1 }, { part: 'fuselage', at: [0, -0.6, 0.4], r: 1.5 }] },
  pickup: { name: 'PICKUP', long: 'Pickup with missiles', round: 0.5, reach: 5, tall: 1, blast: 14, plan: [{ part: 'guns', at: [0, 0.6, -1.3], r: 1 }, { part: 'engine', at: [0, 0, 1.9], r: 0.9 }, { part: 'fuselage', at: [0, -0.2, 0], r: 1.1 }] },
};
/** What you can see when a part is hit, and when it is out of action. */
const SEEN: Partial<Record<Part, [string, string]>> = {
  radar: ['Its antenna is damaged. It aims more slowly', ''], guns: ['Its weapons are damaged', ''], engine: ['Its engine is smoking. It drives slowly', 'It cannot drive away any more'],
  warhead: ['Hits on its missiles', ''], fuselage: ['Hits. It is damaged', ''],
};

/** A way that can be measured in metres from its beginning. */
class Track {
  private along: number[] = [0];
  readonly stops: number[];
  constructor(readonly way: [number, number][], mid: number) {
    for (let i = 1; i < way.length; i++) this.along.push(this.along[i - 1] + Math.hypot(way[i][0] - way[i - 1][0], way[i][1] - way[i - 1][1]));
    this.stops = [0, this.along[mid], this.length];
  }
  get length() { return this.along[this.along.length - 1]; }
  private point(m: number): [number, number] {
    const at = clamp(m, 0, this.length); let i = 1;
    while (i < this.along.length - 1 && this.along[i] < at) i++;
    const f = (at - this.along[i - 1]) / (this.along[i] - this.along[i - 1]), [ax, az] = this.way[i - 1], [bx, bz] = this.way[i];
    return [ax + (bx - ax) * f, az + (bz - az) * f];
  }
  /** A place on the way and the direction it runs in, smoothed over sharp bends. `side` is metres to the right of it. */
  at(m: number, side = 0) {
    const [ax, az] = this.point(m - 15), [bx, bz] = this.point(m + 15), [x, z] = this.point(m), heading = Math.atan2(bx - ax, az - bz);
    return { x: x + Math.cos(heading) * side, z: z + Math.sin(heading) * side, heading };
  }
  /** How far the furthest part of the way is from a place. */
  reach(p: Vec3) { return Math.max(...this.way.map(([x, z]) => Math.hypot(x - p.x, z - p.z))); }
}

/** `on` sends and guides missiles; `ready` stands silent with its antenna up. The others can do neither. */
/** What you remember of one of them, for the map. `shape` always holds it. */
export interface Trace { id: number; name: string; pos: Vec3; reach: number; shape: Shape; /** Seconds since you last heard or saw it. */ age: number; /** You hear or see it now. */ live: boolean; /** It does not move. */ fixed: boolean; chosen: boolean }
export type State = 'on' | 'ready' | 'packing' | 'driving' | 'raising';
export interface Unit extends Post {
  what: What; name: string; vel: Vec3; heading: number; track: Track;
  /** Metres along its way, where it is going, and what the crew is doing for how many more seconds. */
  road: number; goal: number; state: State; busy: number;
  /** When you last saw it with eyes or camera, and how. */ seen: number; by: '' | 'VISUAL' | 'CAMERA';
  /** What you know of its place, and when you learnt it. Null while you have neither heard nor seen it. */ mark: { shape: Shape; time: number } | null;
  /** When you last heard its radar, and from which direction, as the receiver has it. */ heard: number; bearing: number;
  /** When it last switched off. */ offAt: number;
  /** Where it stood when it switched off, which is where a radar hunter will come down. */ mute: Vec3;
  end: '' | 'burnt' | 'blind' | 'stuck'; goneAt: number;
  missiles: number; aim: number; aimTwo: number; reload: number;
}

/**
 * Two or three radars that cover each other. One is always on. Fire at it and it switches off, folds its antenna and drives to
 * another place, while the next one takes over. You start with an area only. Your warning receiver gives the direction of a radar that
 * is on, if no mountain is in between; directions that cross give its place. Whatever is silent has to be found by eye.
 * The situation is invented.
 */
export class RadarHunt extends GroundFire {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  readonly units: Unit[] = [];
  readonly rules: (typeof RADAR_LEVELS)[Level];
  readonly total: number;
  /** Seconds the helicopters can still wait. */
  left: number;
  shot = { gun: 0, missile: 0, wing: 0 };
  /** What the ground crew says over the radio. */
  readonly calls: { from?: Voice; text: string; urgent: boolean }[] = [];
  /** Where to search. All the meadows of this mission lie inside. */
  readonly area: { pos: Vec3; reach: number };
  /** Ground on which the radars you know of do not see you. */
  readonly cover: Cover;
  /** Seconds until the next radar may switch on, and how long the present one has been on. */
  private gap = 0;
  private since = 0;
  private glance = 0;
  private told = false;
  private at: Flight | null = null;

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot', /** A closed layer of cloud hides them from above. */ private overcast = false, net?: number) {
    super(seed, load, level, 'target', { turn: 260, hurt: 42, gun: 'anti-aircraft fire' }, 'ag');
    this.rules = RADAR_LEVELS[level];
    this.total = this.rules.radars;
    this.left = this.rules.time;
    this.shots = this.skill.stock;
    const any = Math.floor(this.roll() * NETS.length), ways = [...NETS[net ?? any]];
    for (let i = ways.length - 1; i > 0; i--) { const j = Math.floor(this.roll() * (i + 1)); [ways[i], ways[j]] = [ways[j], ways[i]]; }
    const tracks = ways.slice(0, this.total).map(w => new Track(w.way, w.mid));
    const put = (what: What, track: Track, road: number, side: number, name: string) => {
      const k = KINDS[what], p = track.at(road, side), pos = v3(p.x, groundHeight(p.x, p.z) + k.tall, p.z);
      this.units.push({ id: this.units.length, what, name, pos, vel: v3(), heading: p.heading, track, road, goal: road, state: 'ready', busy: 0, frame: new Airframe(k.plan), gone: false, end: '', goneAt: 0, radar: false, armed: what === 'flak', ready: 0, burst: 0, owed: 0, off: v3(),
        seen: -Infinity, by: '', mute: pos, mark: null, heard: -Infinity, bearing: 0, offAt: -Infinity, missiles: what === 'pickup' ? this.rules.missiles : 0, aim: 0, aimTwo: 0, reload: 0 });
    };
    tracks.forEach((t, i) => put('radar', t, t.stops[Math.floor(this.roll() * 3)], 0, `RADAR ${i + 1}`));
    // Guns guard the places in the middle; the pickup waits beside one of the ways.
    for (let i = 0; i < this.rules.guns; i++) { const t = tracks[i % tracks.length]; put('flak', t, t.stops[1] + 70, 14, 'GUN'); }
    const t = tracks[Math.floor(this.roll() * tracks.length)];
    put('pickup', t, t.length * 0.25, -14, 'PICKUP');
    this.wake(this.units[0]);
    // Nobody knows more than the area. You choose a target once you have found one.
    this.selected = -1;
    const all = tracks.flatMap(t => t.way), xs = all.map(p => p[0]), zs = all.map(p => p[1]), turn = this.roll() * Math.PI * 2, off = this.roll() * RADARS.astray;
    const x = (Math.min(...xs) + Math.max(...xs)) / 2 + Math.cos(turn) * off, z = (Math.min(...zs) + Math.max(...zs)) / 2 + Math.sin(turn) * off;
    this.area = { pos: v3(x, groundHeight(x, z), z), reach: Math.max(...all.map(p => Math.hypot(p[0] - x, p[1] - z))) + RADARS.margin };
    const half = this.area.reach + DEFENCE.see;
    this.cover = new Cover({ x: x - half, z: z - half }, half * 2, { see: DEFENCE.see, angle: this.skill.hide * DEG, low: this.rules.low, mast: RADARS.mast + KINDS.radar.tall });
  }

  /** The helicopters wait while the jet is still being loaded. */
  prepare(seconds: number) { this.left -= seconds; }

  // ---- The crews ----
  private get up() { return this.units.filter(u => !u.gone); }
  /** Radars still in action. */
  get standing() { return this.up.filter(u => u.what === 'radar'); }
  /** Escorts put out of action, which are never needed to win. */
  get extra() { return this.units.filter(u => u.gone && u.what !== 'radar').length; }
  get active() { return this.units.find(u => u.state === 'on' && !u.gone) ?? null; }
  private wake(u: Unit) {
    u.state = 'on'; u.radar = true;
    this.since = 0; this.aimed = 0;
  }
  /** Nobody guides missiles until another radar takes over. */
  private quiet(u: Unit) {
    if (!u.radar) return;
    u.radar = false; this.sees = false; this.aimed = 0; this.gap = this.rules.cover;
    u.mute = { ...u.pos };
    u.offAt = this.time;
  }
  /** Switch off, fold the antenna and leave. */
  private flee(u: Unit) {
    if (u.what !== 'radar' || u.gone || (u.state !== 'on' && u.state !== 'ready')) return;
    if (this.hears(u) || this.inSight(u)) this.news = `${KINDS.radar.long} ${this.number(u)} has switched off${u.frame.state('engine') === 2 ? '' : ' and is getting ready to move'}`;
    this.quiet(u);
    u.state = 'packing'; u.busy = this.rules.pack;
  }
  number(u: Unit) { return u.id + 1; }
  private crews(s: Flight, dt: number) {
    for (const m of this.weapons.flying) {
      const u = this.units[m.target];
      if (!u || m.spent || u.gone) continue;
      // They see a missile coming, but not a bomb.
      if (m.age > RADARS.notice && (m.kind === 'arm' || m.kind === 'ag')) this.flee(u);
      if (m.kind === 'arm' && !u.radar && flat(u.pos, u.mute) > 40) { m.target = -1; this.news = 'The radar had already driven away. Missed'; }
    }
    for (const u of this.standing) {
      if (u.busy > 0) u.busy -= dt;
      const crawl = [1, 0.6, 0][u.frame.state('engine')];
      if (u.state === 'packing' && u.busy <= 0) {
        // Without an engine it can only put the antenna up again where it stands.
        if (!crawl) { u.state = 'raising'; u.busy = RADARS.raise * 2; }
        else { const other = u.track.stops.filter(r => Math.abs(r - u.road) > 150); u.goal = other[Math.floor(this.roll() * other.length)]; u.state = 'driving'; }
      } else if (u.state === 'driving') {
        const way = Math.sign(u.goal - u.road), step = Math.min(RADARS.speed * crawl * dt, Math.abs(u.goal - u.road));
        u.road += way * step;
        const p = u.track.at(u.road), to = way < 0 ? p.heading + Math.PI : p.heading, turn = Math.atan2(Math.sin(to - u.heading), Math.cos(to - u.heading));
        u.heading += clamp(turn, -1.2 * dt, 1.2 * dt);
        u.vel = v3(Math.sin(to) * RADARS.speed * crawl, 0, -Math.cos(to) * RADARS.speed * crawl);
        u.pos = v3(p.x, groundHeight(p.x, p.z) + KINDS.radar.tall, p.z);
        if (!crawl || Math.abs(u.goal - u.road) < 0.5) { u.state = 'raising'; u.busy = RADARS.raise; u.vel = v3(); }
      } else if (u.state === 'raising' && u.busy <= 0) u.state = 'ready';
    }
    const on = this.active, ready = this.standing.filter(u => u.state === 'ready');
    if (on) {
      this.since += dt;
      if (this.since > this.rules.watch && ready.length && !this.missiles.some(m => !m.spent && m.target >= 0)) { this.quiet(on); on.state = 'ready'; }
      return;
    }
    this.gap -= dt;
    if (this.gap > 0) return;
    // Not the one that has just handed over, if there is another. Best is the one that has you in sight.
    const cost = (u: Unit) => flat(u.pos, s.pos) + (this.within(s, u) ? 0 : 20000) + (this.time - u.offAt < this.rules.cover + 1 ? 50000 : 0), next = ready.sort((a, b) => cost(a) - cost(b))[0];
    if (!next) return;
    this.wake(next);
    this.report(s, next);
  }
  /** Two says it if he hears it himself, otherwise the ground. Only a direction, never a place. */
  private report(s: Flight, u: Unit) {
    const w = this.wing && !this.wing.down && !this.wing.human ? this.wing : null;
    this.calls.push({ from: w && this.audible(w.body, u) ? 'TWO' : 'GROUND', text: `Radar ${this.number(u)} is on, ${wind(s.pos, u.pos)} of you`, urgent: true });
  }

  // ---- What they know about you ----
  protected get posts() { return this.units; }
  /** The others take over, so one silent radar does not make you safe. */
  get silent() { return false; }
  /** Low down you are lost against the mountains behind you, unless you stand out against the sky. */
  private within(s: Flight, r: Unit) {
    const d = sub(s.pos, r.pos), range = len(d);
    return range < DEFENCE.see && (d.y / range > Math.sin(this.skill.hide * DEG) || s.pos.y - groundHeight(s.pos.x, s.pos.z) > this.rules.low) && clearLine(add(r.pos, v3(0, RADARS.mast, 0)), s.pos);
  }
  visible(s: Flight) { const r = this.active; return !!r && !s.onGround && this.within(s, r); }
  protected tip(s: Flight) { return super.tip(s).replace('Go lower to hide', 'Get low or behind a mountain'); }

  // ---- What you know about them ----
  private inSight(u: Unit) { return !!u.by && this.time - u.seen < 0.5; }
  /** Its radar is on, and no mountain is between you. */
  private audible(p: Flight, u: Unit) { return u.radar && !u.gone && !p.onGround && len(sub(p.pos, u.pos)) < EARS.range && clearLine(add(u.pos, v3(0, RADARS.mast, 0)), p.pos); }
  /** Your warning receiver hears it at this moment. */
  hears(u: Unit) { return u.radar && !u.gone && this.time - u.heard < 0.5; }
  /** You know exactly where it is at this moment. Guns and pickups do not move. */
  found(i: number) {
    const u = this.units[i];
    return !!u && !u.gone && (this.inSight(u) || (u.what === 'radar' ? this.hears(u) && !!u.mark && reachOf(u.mark.shape) <= RADARS.exact : !!u.mark));
  }
  /** Everywhere it may be by now. It may have begun to move as soon as you lost it. */
  private spread(u: Unit): Shape | null {
    if (!u.mark) return null;
    const age = this.time - u.mark.time;
    return u.what !== 'radar' || age < 0.5 ? u.mark.shape : grown(u.mark.shape, Math.min(RADARS.speed * age, u.track.length + 40));
  }
  /** What you remember of it, or null if you never found it. */
  trace(u: Unit): Trace | null {
    const shape = this.spread(u);
    if (!shape) return null;
    const { x, z } = middle(shape), age = this.time - u.mark!.time, live = this.hears(u) || this.inSight(u);
    return { id: u.id, name: u.name, pos: v3(x, groundHeight(x, z), z), reach: reachOf(shape, { x, z }), shape, age: live ? 0 : age, live, fixed: u.what !== 'radar', chosen: u.id === this.selected };
  }
  /** Everything you have found and that still works. */
  get traces() { return this.up.flatMap(u => this.trace(u) ?? []); }
  /** The directions in which your receiver hears something now. */
  get bearings() { return this.standing.filter(u => this.hears(u)).map(u => ({ id: u.id, name: u.name, angle: u.bearing, half: EARS.half })); }
  /** The search area, while there is a radar in it that you have never found. */
  get circles() { return this.phase === 'strike' && this.standing.some(u => !u.mark) ? [this.area] : []; }
  /** Work on the safe ground for the map. Call for every picture. */
  shade(s: Flight) { this.cover.step(s.onGround || this.phase !== 'strike' ? [] : this.traces.filter(t => !t.fixed), s.pos.y - groundHeight(s.pos.x, s.pos.z)); return this.cover; }
  /** The direction is certain, the distance only as good as what you know. */
  watched(s: Flight): Threat | null {
    const t = super.watched(s), u = t && this.eye, k = u ? this.trace(u as Unit) : null;
    if (!t || !u || this.found(u.id)) return t;
    const d = sub(u.pos, s.pos), range = k ? flat(k.pos, s.pos) : 10000, f = range / Math.max(1, Math.hypot(d.x, d.z)), x = s.pos.x + d.x * f, z = s.pos.z + d.z * f;
    return { ...clockTo(s, v3(x, groundHeight(x, z), z)), rough: true };
  }
  /** Narrow down where it is with one more direction. */
  private listen(s: Flight, u: Unit) {
    const d = sub(u.pos, s.pos), base = this.spread(u) ?? ring(this.area.pos, this.area.reach);
    if (!u.mark) this.news = `${KINDS.radar.long} ${this.number(u)} heard. Q chooses it`;
    u.bearing = Math.atan2(d.x, -d.z) + EARS.error * Math.sin(this.time * 0.09 + u.id * 2.1);
    const less = narrowed(base, s.pos, u.bearing);
    // Tiny gains are left out, or the outline would get more corners with every look.
    u.mark = { shape: less && surface(less) < surface(base) * 0.98 ? less : base, time: this.time };
    u.heard = this.time;
  }
  private sight(u: Unit) {
    // While its radar stays on it does not move, so a place once seen stays good.
    u.mark = { shape: ring(u.pos, u.what === 'radar' ? RADARS.sure : 1, 8), time: this.time };
    u.seen = this.time;
  }
  /** Five times a second: what eyes, camera and the warning receiver find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, k = RADARS.camera, cam = this.weapons.load.pod ? k.pod : k.range;
    for (const u of this.up) {
      const d = len(sub(u.pos, s.pos)), clear = !s.onGround && d < cam && clearLine(s.pos, add(u.pos, v3(0, 3, 0)));
      u.by = '';
      if (this.audible(s, u)) this.listen(s, u);
      if (clear && dot(sub(u.pos, s.pos), fwd) / d > Math.cos(k.cone) && !lookThrough(s, u.pos, RADARS.size, this.overcast).blind) u.by = 'CAMERA';
      if (clear && d < RADARS.eyes && lookThrough(s, u.pos, 200, this.overcast).blind !== 'CLOUD') u.by = 'VISUAL';
      if (!u.by) continue;
      if (u.what === 'radar' && !u.radar && !this.inSightBefore(u)) this.news = `${KINDS.radar.long} ${this.number(u)} in sight, switched off`;
      else if (u.what !== 'radar' && !u.mark) this.news = `${KINDS[u.what].long} found`;
      this.sight(u);
    }
  }
  private inSightBefore(u: Unit) { return this.time - u.seen < 5; }

  protected alive() { return this.units.map(u => u.gone ? null : { pos: u.pos, vel: u.vel, reach: KINDS[u.what].reach, is: 'ground' as const, emits: u.radar }); }
  /** Two attacks only what gives itself away or was seen a moment ago. */
  get hunt() {
    const h = super.hunt;
    return { ...h, targets: h.targets.map((t, i) => t && (this.found(i) || this.hears(this.units[i]) || this.time - this.units[i].seen < 15) ? t : null), none: 'I see no radar now. Find one and I will take it' };
  }
  protected worth(i: number) { const u = this.units[i]; return u.what === 'radar' ? u.radar ? 0.2 : 0.3 : 1.5; }
  /** Q goes through everything you have heard or seen. */
  protected flying() { return this.units.map(u => !u.gone && !!u.mark); }
  /** A radar you hear or see now, then one to search for, then its escort. */
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), open = this.flying();
    const cost = (u: Unit) => flat(this.trace(u)!.pos, s.pos) + (u.what !== 'radar' ? 2e5 : this.found(u.id) || this.hears(u) ? 0 : 1e5) + (chased.has(u.id) ? 1e6 : 0);
    return this.units.filter(u => open[u.id]).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  next() {
    if (!this.flying().some(Boolean)) { this.news = 'Nothing found yet. Fly to the area, climb and listen'; return; }
    if (this.selected < 0 && this.at) this.select(this.best(this.at)); else super.next();
  }
  launch(s: Flight) {
    const u = this.units[this.selected], w = this.weapons;
    if (!s.onGround && !w.away && !w.locked && !w.seeker.free && w.missiles > 0) {
      if (!u || u.gone) return this.flying().some(Boolean) ? 'No target chosen. Q chooses one' : 'Nothing found yet. Fly to the area, climb and listen';
      const name = `${KINDS[u.what].long} ${this.number(u)}`;
      if (w.kind === 'arm' && !this.hears(u)) return u.what !== 'radar' ? 'A radar hunter needs a radar that is switched on. U changes the weapon, Q the target' : `You do not hear ${name.toLowerCase()}: it is off, or behind a mountain. U changes the weapon, Q the target`;
      if (w.kind !== 'arm' && !this.found(u.id)) return `You know only roughly where ${name.toLowerCase()} is. Search there until you see it, or press Q for another`;
    }
    return super.launch(s);
  }
  fix(_s: Flight): Fix | null {
    const u = this.units[this.selected];
    if (!u || u.gone) return this.phase === 'strike' ? { source: 'FLY TO', name: 'AREA', pos: { ...this.area.pos }, vel: v3() } : null;
    if (this.inSight(u) && u.by) return { source: u.by, name: u.name, pos: { ...u.pos }, vel: { ...u.vel } };
    const t = this.trace(u);
    return t && { source: 'SEARCH', name: u.name, pos: this.found(u.id) ? { ...u.pos } : t.pos, vel: v3(), mark: { age: t.age, live: t.live } };
  }
  others(_s: Flight) { return this.up.filter(u => u.id !== this.selected && this.inSight(u)).map(u => ({ id: u.id, name: u.name, pos: u.pos, vel: u.vel })); }

  // ---- What happens ----
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.at = s;
    this.upkeep(s, dt);
    if (this.phase === 'strike') this.left -= dt;
    if (!this.told && !s.onGround && this.time > 20 && this.active) { this.told = true; this.report(s, this.active); }
    this.crews(s, dt);
    this.defend(s, dt);
    this.shoulder(s, dt);
    this.glance -= dt;
    if (this.glance <= 0) { this.glance = 0.2; this.sense(s); }
    const alive = this.alive();
    this.radar.primary = this.selected;
    // Your own radar cannot tell a silent vehicle from the mountain it stands on.
    this.radar.step(s, alive.map((t, i) => t && this.found(i) ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : null), dt);
    for (const h of this.weapons.step(s, alive, this.aimable ? this.selected : -1, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    // What comes next is for the pilot to choose.
    if (this.units[this.selected]?.gone) { this.selected = -1; this.weapons.lock = 0; }
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    const n = this.standing.length;
    if (!n) this.phase = 'home';
    else if (this.left <= 0) { this.phase = 'failed'; this.failure = `The helicopters could not fly: ${n === 1 ? 'one radar was' : `${n} radars were`} still in action`; }
  }
  /** A radar hunter needs only to hear its target. Everything else needs the exact place. */
  private get aimable() { const u = this.units[this.selected]; return !!u && (this.found(u.id) || this.weapons.kind === 'arm' && this.hears(u)); }

  private wound(h: Hit) {
    const u = this.units[h.target], k = KINDS[u.what], f = u.frame;
    if (u.gone) return;
    const att = fromHeadingPitch(u.heading, 0), off = inside(att, h.off ?? v3()), way = h.way ? inside(att, h.way) : v3(0, 0, 1);
    let worse: Part[];
    if (h.by === 'gun') worse = f.round(off, way, k.round);
    else {
      const all = force(h);
      const at = h.kind === 'arm' && u.what === 'radar' ? 'radar' : [...k.plan].filter(s => s.part !== 'fuselage').sort((a, b) => len(sub(v3(...a.at), off)) - len(sub(v3(...b.at), off)))[0].part;
      worse = [at, 'fuselage' as const].filter(p => f.harm(p, p === at ? all : all * 0.8));
    }
    const by = h.wing ? 'wing' as const : h.by, how = h.wing ? 'your wingman' : h.by === 'gun' ? 'cannon' : h.kind ? STORES[h.kind].many.replace(/s$/, '') : 'missile';
    if (f.state('warhead') === 2 || f.state('fuselage') === 2) { this.lose(u, by, how, 'burnt'); return; }
    if (f.state('radar') === 2) { this.lose(u, by, how, 'blind'); return; }
    if (u.what !== 'radar' && (f.state('guns') === 2 || f.state('engine') === 2)) { this.lose(u, by, how, 'stuck'); return; }
    const p = worse.sort((a, b) => f.condition(a) - f.condition(b))[0], seen = p && SEEN[p]?.[f.state(p) - 1];
    if (h.by === 'missile' && h.kind !== 'ffar') this.blast(u.pos, 20);
    this.flee(u);
    if (h.by === 'missile') this.news = `${k.long} hit, but not destroyed${seen ? `. ${seen}` : ''}`;
    else if (seen) this.news = seen;
  }
  private lose(u: Unit, by: keyof RadarHunt['shot'], how: string, end: 'burnt' | 'blind' | 'stuck') {
    const k = KINDS[u.what], name = u.what === 'radar' ? `${k.long} ${this.number(u)}` : k.long, done = { burnt: 'destroyed', blind: 'blinded', stuck: 'out of action' }[end];
    this.quiet(u);
    u.gone = true; u.end = end; u.goneAt = this.time; u.vel = v3();
    this.shot[by]++;
    if (by === 'wing') this.wing!.kills++;
    this.blast(u.pos, end === 'burnt' ? k.blast : 8);
    this.log.push(`${name} ${done} by ${how}`);
    const n = this.standing.length;
    // The others know now that somebody is hunting them. Whoever is not needed on the air leaves its place.
    if (u.what === 'radar') for (const r of this.standing) if (r.state === 'ready') this.flee(r);
    this.news = `${name} ${done}${end === 'blind' ? ': its antenna is gone' : ''}${u.what !== 'radar' ? '' : n ? `. ${n} left${this.active ? '' : ', and moving'}` : '. That was the last one'}`;
  }

  /** The team on the pickup fires at the heat of your engine. It has no radar, so only the smoke gives it away. */
  private shoulder(s: Flight, dt: number) {
    const k = COLUMN.shoulderFired, need = this.skill.aiming / 2, busy = this.missiles.some(m => !m.spent && m.target >= 0), w = this.wing && !this.wing.down ? this.wing : null;
    for (const v of this.up) {
      if (!v.missiles) continue;
      v.reload -= dt;
      const ready = !busy && v.reload <= 0, slow = v.frame.state('guns') ? 0.5 : 1;
      const sees = (p: Flight) => { const d = len(sub(p.pos, v.pos)); return !p.onGround && d > k.near && d < (p.burning ? k.lit : k.far) && clearLine(add(v.pos, v3(0, 2, 0)), p.pos); };
      v.aim = ready && sees(s) ? v.aim + dt * slow : 0;
      v.aimTwo = ready && !v.aim && w && sees(w.body) ? v.aimTwo + dt * slow : 0;
      const at = v.aim > need ? s : v.aimTwo > need ? w!.body : null;
      if (!at) continue;
      v.missiles--;
      v.reload = k.reload;
      v.aim = v.aimTwo = 0;
      // The smoke shows where it stands.
      this.sight(v);
      this.launchAtYou(add(v.pos, v3(0, 2, 0)), scale(norm(add(norm(sub(at.pos, v.pos)), v3(0, 0.25, 0))), 80), at === s ? 0 : 1, k.own);
      this.news = at === s ? 'Smoke trail! Shoulder-fired missile' : 'The pickup fired at Two';
      return;
    }
  }

  /** What still burns or smokes. */
  get smoking() { return this.units.filter(u => u.gone || u.frame.faults.length > 0); }
  private get clock() { const t = Math.max(0, this.left); return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `${m.heat ? 'Heat seeker' : 'Radar missile'}, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, m.heat ? 'Drop flares (H), afterburner off, turn hard' : 'Get behind a mountain, turn hard, drop chaff (H)')}`;
    if (r && (r.rough || r.range < 11000)) return `Radar ${this.number(this.active!)} sees you from ${r.clock} o'clock${r.rough ? '' : `, ${(r.range / 1000).toFixed(1)} km`}. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 120) return `The helicopters must give up in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'Every radar is out, and the helicopters are on their way. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround) return `The helicopters can wait ${this.clock}. Take off and follow STEER to the search area`;
    const u = this.units[this.selected], name = !u ? '' : u.what === 'radar' ? `Radar ${this.number(u)}` : KINDS[u.what].long, heard = this.standing.filter(r => r.mark);
    const what = !u ? this.standing.some(r => this.hears(r)) ? 'You hear a radar: Q chooses it. Fly across its direction to find its distance' : heard.length ? 'Q chooses a radar from memory. Climb for a moment to listen' : 'Fly to the area. Climb above the ridges for a moment to listen'
      : u.what !== 'radar' ? `${name}: guards the radars` : this.found(u.id) ? u.radar ? `${name} is on, and you know where: it moves when you fire` : `${name} is in sight and switched off: use a missile, a bomb or the cannon`
      : this.hears(u) ? `You hear ${name.toLowerCase()}. Fly across its direction to find its distance, or fire a radar hunter` : `${name} is off or behind a mountain. Search its mark, or climb and listen`;
    return `Radars left: ${this.standing.length}. The helicopters can wait ${this.clock}\n${what}`;
  }
}
/** Metres from the ground to the aiming point of each vehicle. */
export const tallRadar = KINDS.radar.tall;
