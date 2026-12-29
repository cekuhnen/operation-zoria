import { Airframe, type Part, type Plan, inside } from './airframe';
import { COLUMN } from './column';
import { type Flight, axes } from './flight';
import { DEFENCE, GroundFire, type Post } from './groundFire';
import type { Fix } from './intercept';
import { lookThrough } from './lens';
import type { Level } from './levels';
import { type Loadout, STORES, loadout } from './loadout';
import { type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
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
export type State = 'on' | 'ready' | 'packing' | 'driving' | 'raising';
export interface Unit extends Post {
  what: What; name: string; vel: Vec3; heading: number; track: Track;
  /** Metres along its way, where it is going, and what the crew is doing for how many more seconds. */
  road: number; goal: number; state: State; busy: number;
  /** When you last saw it with eyes or camera, and how. */ seen: number; by: '' | 'VISUAL' | 'CAMERA';
  /** Where it last gave itself away: it is within `reach` metres of there, and further as time goes by. */ last: { pos: Vec3; time: number; reach: number };
  /** Where it stood when it switched off, which is where a radar hunter will come down. */ mute: Vec3;
  end: '' | 'burnt' | 'blind' | 'stuck'; goneAt: number;
  missiles: number; aim: number; aimTwo: number; reload: number;
}

/**
 * Two or three radars that cover each other. One is always on. Fire at it and it switches off, folds its antenna and drives to
 * another place, while the next one takes over. Whatever is silent has to be found by eye. The situation is invented.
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
  readonly calls: { text: string; urgent: boolean }[] = [];
  /** Seconds until the next radar may switch on, and how long the present one has been on. */
  private gap = 0;
  private since = 0;
  private glance = 0;
  private picked = false;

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
      const k = KINDS[what], p = track.at(road, side), pos = v3(p.x, groundHeight(p.x, p.z) + k.tall, p.z), [x, z] = what === 'radar' ? [track.at(track.length / 2).x, track.at(track.length / 2).z] : [p.x, p.z], mid = v3(x, groundHeight(x, z), z);
      this.units.push({ id: this.units.length, what, name, pos, vel: v3(), heading: p.heading, track, road, goal: road, state: 'ready', busy: 0, frame: new Airframe(k.plan), gone: false, end: '', goneAt: 0, radar: false, armed: what === 'flak', ready: 0, burst: 0, owed: 0, off: v3(),
        seen: -Infinity, by: '', mute: pos, last: { pos: mid, time: 0, reach: track.reach(mid) + 40 }, missiles: what === 'pickup' ? this.rules.missiles : 0, aim: 0, aimTwo: 0, reload: 0 });
    };
    tracks.forEach((t, i) => put('radar', t, t.stops[Math.floor(this.roll() * 3)], 0, `RADAR ${i + 1}`));
    // Guns guard the places in the middle; the pickup waits beside one of the ways.
    for (let i = 0; i < this.rules.guns; i++) { const t = tracks[i % tracks.length]; put('flak', t, t.stops[1] + 70, 14, 'GUN'); }
    const t = tracks[Math.floor(this.roll() * tracks.length)];
    put('pickup', t, t.length * 0.25, -14, 'PICKUP');
    this.wake(this.units[0]);
    this.selected = 0;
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
    this.mark(u, 0);
  }
  private mark(u: Unit, reach = 60) { u.last = { pos: { ...u.pos }, time: this.time, reach }; }
  /** Nobody guides missiles until another radar takes over. */
  private quiet(u: Unit) {
    if (!u.radar) return;
    u.radar = false; this.sees = false; this.aimed = 0; this.gap = this.rules.cover;
    u.mute = { ...u.pos };
    this.mark(u);
  }
  /** Switch off, fold the antenna and leave. */
  private flee(u: Unit) {
    if (u.what !== 'radar' || u.gone || (u.state !== 'on' && u.state !== 'ready')) return;
    if (u.radar && this.time > 0) this.news = `${KINDS.radar.long} ${this.number(u)} has switched off${u.frame.state('engine') === 2 ? '' : ' and is getting ready to move'}`;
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
      this.mark(on, 0);
      if (this.since > this.rules.watch && ready.length && !this.missiles.some(m => !m.spent && m.target >= 0)) { this.quiet(on); on.state = 'ready'; }
      return;
    }
    this.gap -= dt;
    if (this.gap > 0) return;
    // Not the one that has just handed over, if there is another. Best is the one that has you in sight.
    const cost = (u: Unit) => flat(u.pos, s.pos) + (this.within(s, u) ? 0 : 20000) + (this.time - u.last.time < this.rules.cover + 1 ? 50000 : 0), next = ready.sort((a, b) => cost(a) - cost(b))[0];
    if (!next) return;
    this.wake(next);
    this.calls.push({ text: `Radar ${this.number(next)} is on`, urgent: true });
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
  /** You know exactly where it is at this moment. Guns and pickups do not move. */
  found(i: number) { const u = this.units[i]; return !!u && !u.gone && (u.radar || this.inSight(u) || (u.what !== 'radar' && u.seen > -Infinity)); }
  /** Where a silent radar must be. */
  circle(u: Unit): { id: number; pos: Vec3; reach: number } {
    return { id: u.id, pos: u.last.pos, reach: Math.min(u.last.reach + RADARS.speed * (this.time - u.last.time), Math.max(u.last.reach, u.track.reach(u.last.pos) + 40)) };
  }
  get circles() { return this.standing.filter(u => !this.found(u.id)).map(u => this.circle(u)); }
  /** Five times a second: what eyes and camera find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, k = RADARS.camera, cam = this.weapons.load.pod ? k.pod : k.range;
    for (const u of this.up) {
      const d = len(sub(u.pos, s.pos)), clear = !s.onGround && d < cam && clearLine(s.pos, add(u.pos, v3(0, 3, 0)));
      u.by = '';
      if (clear && dot(sub(u.pos, s.pos), fwd) / d > Math.cos(k.cone) && !lookThrough(s, u.pos, RADARS.size, this.overcast).blind) u.by = 'CAMERA';
      if (clear && d < RADARS.eyes && lookThrough(s, u.pos, 200, this.overcast).blind !== 'CLOUD') u.by = 'VISUAL';
      if (!u.by) continue;
      if (u.what === 'radar' && !u.radar && !this.inSightBefore(u)) this.news = `${KINDS.radar.long} ${this.number(u)} in sight, switched off`;
      u.seen = this.time;
      this.mark(u);
    }
  }
  private inSightBefore(u: Unit) { return this.time - u.seen < 5; }

  protected alive() { return this.units.map(u => u.gone ? null : { pos: u.pos, vel: u.vel, reach: KINDS[u.what].reach, is: 'ground' as const, emits: u.radar }); }
  /** Two attacks only what gives itself away or was seen a moment ago. */
  get hunt() {
    const h = super.hunt;
    return { ...h, targets: h.targets.map((t, i) => t && (this.found(i) || this.time - this.units[i].seen < 15) ? t : null), none: 'I see no radar now. Find one and I will take it' };
  }
  protected worth(i: number) { const u = this.units[i]; return u.what === 'radar' ? u.radar ? 0.2 : 0.3 : 1.5; }
  /** Q goes through every radar, and the guns and pickups you have seen. */
  protected flying() { return this.units.map(u => !u.gone && (u.what === 'radar' || this.found(u.id))); }
  /** A radar you can hit now, then one to search for, then its escort. */
  protected best(s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), open = this.flying();
    const cost = (u: Unit) => flat(this.found(u.id) ? u.pos : u.last.pos, s.pos) + (u.what !== 'radar' ? 2e5 : this.found(u.id) ? 0 : 1e5) + (chased.has(u.id) ? 1e6 : 0);
    return this.units.filter(u => open[u.id]).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  next() { super.next(); this.picked = true; }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) {
    const u = this.units[this.selected], w = this.weapons;
    if (u && !u.gone && !s.onGround && !w.away && !w.locked && !w.seeker.free && w.missiles > 0) {
      if (!this.found(u.id)) return `${KINDS[u.what].long} ${this.number(u)} is switched off and hiding. Search its circle, or press Q for another`;
      if (w.kind === 'arm' && !u.radar) return 'A radar hunter needs a radar that is switched on. U changes the weapon, Q the target';
    }
    const no = super.launch(s);
    if (!no) this.picked = true;
    return no;
  }
  fix(_s: Flight): Fix | null {
    const u = this.units[this.selected];
    if (!u || u.gone) return null;
    if (this.found(u.id)) return { source: this.inSight(u) && u.by ? u.by : 'GROUND', name: u.name, pos: { ...u.pos }, vel: { ...u.vel } };
    return { source: 'SEARCH', name: u.name, pos: { ...u.last.pos }, vel: v3() };
  }
  others(_s: Flight) { return this.up.filter(u => u.id !== this.selected && (u.radar || this.inSight(u))).map(u => ({ id: u.id, name: u.name, pos: u.pos, vel: u.vel })); }

  // ---- What happens ----
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    if (this.phase === 'strike') this.left -= dt;
    this.crews(s, dt);
    this.defend(s, dt);
    this.shoulder(s, dt);
    this.glance -= dt;
    if (this.glance <= 0) { this.glance = 0.2; this.sense(s); }
    const alive = this.alive();
    this.radar.primary = this.selected;
    // Your own radar cannot tell a silent vehicle from the mountain it stands on.
    this.radar.step(s, alive.map((t, i) => t && this.found(i) ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : null), dt);
    for (const h of this.weapons.step(s, alive, this.found(this.selected) ? this.selected : -1, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    this.choose(s);
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    const n = this.standing.length;
    if (!n) this.phase = 'home';
    else if (this.left <= 0) { this.phase = 'failed'; this.failure = `The helicopters could not fly: ${n === 1 ? 'one radar was' : `${n} radars were`} still in action`; }
  }
  /** Steer to what gives itself away, unless the pilot chose this target. */
  private choose(s: Flight) {
    const u = this.units[this.selected];
    if (u.gone) this.picked = false;
    if (u.gone || (!this.picked && !this.found(u.id) && this.standing.some(r => this.found(r.id)))) this.select(this.best(s));
  }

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
      v.seen = this.time;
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
    if (r && r.range < 11000) return `Radar ${this.number(this.active!)} sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 120) return `The helicopters must give up in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'Every radar is out, and the helicopters are on their way. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround) return `The helicopters can wait ${this.clock}. Take off, stay low and follow STEER to the radar that is on`;
    const u = this.units[this.selected], name = u.what === 'radar' ? `Radar ${this.number(u)}` : KINDS[u.what].long;
    const what = u.what !== 'radar' ? `${name}: guards the radars` : u.radar ? `${name} is on: it can be hunted, and it moves when you fire` : this.found(u.id) ? `${name} is in sight and switched off: use a missile, a bomb or the cannon` : `${name} is off: search its circle, it stands in the open`;
    return `Radars left: ${this.standing.length}. The helicopters can wait ${this.clock}\n${what}`;
  }
}
/** Metres from the ground to the aiming point of each vehicle. */
export const tallRadar = KINDS.radar.tall;
