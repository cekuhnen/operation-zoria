import { Airframe, type Part, type Plan, inside } from './airframe';
import type { Flight } from './flight';
import type { Hunt } from './wingman';
import { GroundFire, type Post } from './groundFire';
import type { Fix } from './intercept';
import type { Level } from './levels';
import { type Loadout, STORES, loadout } from './loadout';
import { type Vec3, clamp, fromHeadingPitch, len, norm, scale, v3 } from './math';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import { type Hit, ROCKETS, force } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * A real forest road on Gotland, 25 km east of the airfield, as x and z. No mapped house stands within 700 m of any part of it.
 * What drives there is invented.
 */
export const ROAD: [number, number][] = [
  [24171, -5844], [24143, -5865], [24144, -5889], [24138, -5902], [23682, -6702], [23149, -7390], [22961, -7635], [22944, -7662], [22916, -7724],
  [22676, -8468], [22634, -8556], [22416, -8867], [22358, -8934], [22305, -8982], [22043, -9166], [21995, -9211], [21734, -9573], [21701, -9643],
  [21822, -9685], [21976, -9725], [22526, -9829], [22642, -9862], [22767, -9912], [22880, -9966], [23047, -10071], [23175, -10176], [23441, -10426],
  [23538, -10498], [23649, -10562], [23804, -10630], [23899, -10659], [24304, -10740], [24386, -10761], [24468, -10791],
];
/** Stretches with open fields on both sides, in metres along the road. Everywhere else trees stand close to it. */
const OPEN: [number, number][] = [[603, 1234], [1574, 1884], [3043, 3252]];

type What = 'tank' | 'apc' | 'truck' | 'sam' | 'flak' | 'pickup';
export const COLUMN = {
  /** About 29 km/h, and metres from one vehicle to the next. */
  speed: 8, gap: 45,
  /** Seconds they stand still after losing the first vehicle, and how far they leave the road in fields and between trees. */
  halt: 45, scatter: [30, 60], shoulder: 8,
  /** Shoulder-fired missiles: they follow heat, reach further when your afterburner is lit, and carry a small charge. */
  shoulderFired: { near: 500, far: 3000, lit: 4200, low: 20, reload: 16, own: { turn: 225, hurt: 27, heat: true } },
};
/** What each level changes: the vehicles, the first one leading, missiles on each pickup, and how many armoured vehicles may get through. */
export const COLUMN_LEVELS: Record<Level, { order: What[]; missiles: number; through: number }> = {
  cadet: { order: ['apc', 'tank', 'flak', 'apc', 'truck', 'sam', 'apc', 'truck', 'pickup', 'apc'], missiles: 1, through: 1 },
  pilot: { order: ['apc', 'tank', 'apc', 'flak', 'truck', 'apc', 'sam', 'truck', 'tank', 'pickup', 'apc', 'truck'], missiles: 2, through: 1 },
  veteran: { order: ['apc', 'tank', 'apc', 'flak', 'truck', 'tank', 'sam', 'apc', 'pickup', 'truck', 'flak', 'apc', 'truck'], missiles: 2, through: 1 },
};
/**
 * Parts of each vehicle. `round` is what one cannon round does to the part it meets, where 1 destroys it. A tank's armour stops
 * them all, except on the thin plates over its engine at the back.
 */
export const VEHICLES: Record<What, { name: string; long: string; plan: Plan; round: number; reach: number; tall: number; blast: number }> = {
  tank: { name: 'TANK', long: 'Tank', round: 0.17, reach: 6, tall: 1.4, blast: 30, plan: [{ part: 'warhead', at: [0, 0.6, 0.2], r: 1.5 }, { part: 'engine', at: [0, 0, -2.8], r: 1.5 }, { part: 'fuselage', at: [0, -0.4, 1.6], r: 1.7 }] },
  apc: { name: 'APC', long: 'Armoured carrier', round: 0.17, reach: 6, tall: 1.4, blast: 24, plan: [{ part: 'warhead', at: [0, 0.4, -1.4], r: 1.4 }, { part: 'engine', at: [0, 0, 2.4], r: 1.2 }, { part: 'fuselage', at: [0, -0.5, 0.4], r: 1.6 }] },
  truck: { name: 'TRUCK', long: 'Supply truck', round: 0.42, reach: 6, tall: 1.6, blast: 24, plan: [{ part: 'warhead', at: [0, 0.5, -1.4], r: 1.8 }, { part: 'engine', at: [0, 0, 3], r: 1.2 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.4 }] },
  sam: { name: 'RADAR', long: 'Air defence vehicle', round: 0.3, reach: 6, tall: 1.8, blast: 30, plan: [{ part: 'radar', at: [0, 1.6, -1], r: 1.3 }, { part: 'warhead', at: [0, 0.8, 0.6], r: 1.3 }, { part: 'engine', at: [0, -0.4, 2.8], r: 1.1 }, { part: 'fuselage', at: [0, -0.8, 0], r: 1.5 }] },
  flak: { name: 'GUN', long: 'Anti-aircraft vehicle', round: 0.3, reach: 6, tall: 1.5, blast: 20, plan: [{ part: 'guns', at: [0, 0.9, 0.3], r: 1.4 }, { part: 'engine', at: [0, -0.2, -2.4], r: 1.1 }, { part: 'fuselage', at: [0, -0.6, 0.4], r: 1.5 }] },
  pickup: { name: 'PICKUP', long: 'Pickup with missiles', round: 0.5, reach: 5, tall: 1, blast: 14, plan: [{ part: 'guns', at: [0, 0.6, -1.3], r: 1 }, { part: 'engine', at: [0, 0, 1.9], r: 0.9 }, { part: 'fuselage', at: [0, -0.2, 0], r: 1.1 }] },
};
/** How high the aiming point of each vehicle is above the ground. */
export const tall = (w: What) => VEHICLES[w].tall;
/** What you can see when a part is damaged, and when it is out of action. */
const SEEN: Partial<Record<Part, [string, string]>> = {
  radar: ['Its antenna is damaged. It aims more slowly', 'It has lost its radar'], guns: ['Its weapons are damaged', 'Its weapons are out of action'],
  engine: ['Its engine is smoking. It is slower now', ''], warhead: ['Hits on its load', ''], fuselage: ['Hits. It is damaged', ''],
};
const armour = (w: What) => w === 'tank' || w === 'apc';
/** From how far you can tell the vehicles apart. */
const SIGHT = 7000;

export interface Vehicle extends Post {
  what: What; vel: Vec3; heading: number;
  /** `burnt` is destroyed, `stuck` stands still without an engine and its crew has left, `through` reached the end of the road. */
  end: '' | 'burnt' | 'stuck' | 'through'; goneAt: number;
  /** Metres along the road and to the right of it, speed, and where it goes when the column scatters. */
  road: number; side: number; speed: number; cover: number;
  /** Shoulder-fired missiles aboard, and seconds of aiming at you and at Two. */
  missiles: number; aim: number; aimTwo: number; reload: number;
}

/**
 * Tanks, armoured carriers and supply trucks on a forest road, with a radar, guns and shoulder-fired missiles among them. The radar
 * punishes height, the shoulder-fired missiles punish low flying. The situation is invented.
 */
export class Column extends GroundFire {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  readonly vehicles: Vehicle[] = [];
  readonly rules: (typeof COLUMN_LEVELS)[Level];
  /** Armoured vehicles at the start, and those that reached the end of the road. */
  readonly total: number;
  through = 0;
  shot = { gun: 0, missile: 0, wing: 0 };
  /** Seconds they will still stand beside the road. */
  halt = 0;
  readonly route: [number, number][];
  private open: [number, number][];
  private along: number[] = [0];
  private bounced = -Infinity;
  /** The pilot chose this target by hand. */
  private picked = false;

  constructor(seed: number, load: Loadout = loadout(4, false, 'ag'), level: Level = 'pilot') {
    super(seed, load, level, 'target', { turn: 260, hurt: 42, gun: 'anti-aircraft fire' }, 'ag');
    this.rules = COLUMN_LEVELS[level];
    this.shots = this.skill.stock;
    // They may come from either end.
    const back = this.roll() < 0.5;
    this.route = back ? [...ROAD].reverse() : ROAD;
    for (let i = 1; i < this.route.length; i++) this.along.push(this.along[i - 1] + Math.hypot(this.route[i][0] - this.route[i - 1][0], this.route[i][1] - this.route[i - 1][1]));
    this.open = back ? OPEN.map(([a, b]) => [this.length - b, this.length - a]) : OPEN;
    const head = this.length - this.skill.deadline * COLUMN.speed + (this.roll() - 0.5) * 600;
    // A carrier always leads. The others are in a different order every time.
    const [lead, ...rest] = this.rules.order;
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(this.roll() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    [lead, ...rest].forEach((what, id) => {
      const k = VEHICLES[what], road = head - id * COLUMN.gap;
      this.vehicles.push({ id, what, pos: v3(), vel: v3(), heading: this.at(road).heading, frame: new Airframe(k.plan), gone: false, end: '', goneAt: 0, radar: what === 'sam', armed: what === 'flak', ready: 0, burst: 0, owed: 0, off: v3(),
        road, side: 0, speed: COLUMN.speed, cover: 0, missiles: what === 'pickup' ? this.rules.missiles : 0, aim: 0, aimTwo: 0, reload: 0 });
    });
    this.total = this.armoured;
    this.drive(0);
  }

  // ---- The road ----
  get length() { return this.along[this.along.length - 1]; }
  /** A point on the road and its direction, smoothed so that nothing jumps in a sharp bend. */
  at(road: number) {
    const point = (m: number) => { let i = 1; while (i < this.along.length - 1 && this.along[i] < m) i++; const [ax, az] = this.route[i - 1], [bx, bz] = this.route[i], f = (m - this.along[i - 1]) / (this.along[i] - this.along[i - 1]); return v3(ax + (bx - ax) * f, 0, az + (bz - az) * f); };
    const a = point(road - 12), b = point(road + 12);
    return { ...point(road), heading: Math.atan2(b.x - a.x, a.z - b.z) };
  }
  /** They keep driving while the jet is still being loaded. */
  prepare(seconds: number) { for (let left = seconds; left > 0; left -= 0.5) this.drive(Math.min(left, 0.5)); }
  private drive(dt: number) {
    this.halt = Math.max(0, this.halt - dt);
    const wrecks = this.vehicles.filter(v => v.end === 'burnt' || v.end === 'stuck');
    let ahead: Vehicle | null = null;
    // They start in this order and never overtake, so the first in the list is the first on the road.
    for (const v of this.vehicles) {
      if (v.gone) continue;
      const wreck = wrecks.find(w => Math.abs(w.road - v.road) < 40 && Math.abs(w.side) < 12), goal = this.halt ? v.cover : wreck ? wreck.side > 2 ? -7 : 7 : 0, off = goal - v.side;
      let want = this.halt ? Math.abs(off) > 0.5 ? 4 : 0 : COLUMN.speed * [1, 0.6, 0][v.frame.state('engine')];
      if (ahead && ahead.road - v.road < 28) want = Math.min(want, ahead.speed * 0.9);
      v.speed += clamp(want - v.speed, -5 * dt, 2 * dt);
      const slide = clamp(off, -5 * dt, 5 * dt), step = v.speed * dt;
      v.road += step;
      v.side += slide;
      const p = this.at(v.road), sin = Math.sin(p.heading), cos = Math.cos(p.heading), x = p.x + cos * v.side, z = p.z + sin * v.side, sideways = dt ? slide / dt : 0;
      v.pos = v3(x, groundHeight(x, z) + VEHICLES[v.what].tall, z);
      v.vel = v3(sin * v.speed + cos * sideways, 0, -cos * v.speed + sin * sideways);
      if (len(v.vel) > 0.5) { const to = Math.atan2(v.vel.x, -v.vel.z) - v.heading; v.heading += clamp(Math.atan2(Math.sin(to), Math.cos(to)), -1.2 * dt, 1.2 * dt); }
      if (v.road >= this.length) this.pass(v);
      ahead = v;
    }
  }
  private pass(v: Vehicle) {
    v.gone = true; v.end = 'through'; v.goneAt = this.time; v.vel = v3();
    if (!armour(v.what)) return;
    this.through++;
    this.news = `${VEHICLES[v.what].long} got through`;
    this.log.push(this.news);
  }
  /** The first vehicle is lost: the others leave the road to both sides and wait. */
  private scatter() {
    this.halt = COLUMN.halt;
    for (const v of this.vehicles) {
      const field = this.open.some(([a, b]) => v.road > a && v.road < b), [near, far] = COLUMN.scatter;
      v.cover = (v.id % 2 ? 1 : -1) * (field ? near + this.roll() * (far - near) : COLUMN.shoulder);
    }
  }

  // ---- What is known ----
  protected get posts() { return this.vehicles; }
  private get up() { return this.vehicles.filter(v => !v.gone); }
  /** Tanks and armoured carriers still on their way. */
  get armoured() { return this.up.filter(v => armour(v.what)).length; }
  get destroyed() { return this.vehicles.filter(v => v.end === 'burnt' || v.end === 'stuck').length; }
  /** Trucks and escorts stopped, which are never needed to win. */
  get extra() { return this.vehicles.filter(v => !armour(v.what) && (v.end === 'burnt' || v.end === 'stuck')).length; }
  /** Seconds until the first armoured vehicle reaches the end of the road. */
  get left() { const first = this.up.find(v => armour(v.what)); return first ? Math.max(0, this.length - first.road) / (COLUMN.speed * [1, 0.6, 0.6][first.frame.state('engine')]) + this.halt : 0; }
  protected alive() { return this.vehicles.map(v => v.gone ? null : { pos: v.pos, vel: v.vel, reach: VEHICLES[v.what].reach, is: 'ground' as const, emits: v.radar }); }
  protected flying() { return this.vehicles.map(v => !v.gone); }
  /** A tank's armour is thin only at the back. */
  get hunt(): Hunt { return { ...super.hunt, rear: i => this.vehicles[i]?.what === 'tank' ? this.vehicles[i].heading : null }; }
  protected worth(i: number) { return { tank: 0.2, apc: 0.3, sam: 0.8, flak: 1.5, pickup: 1.5, truck: 3 }[this.vehicles[i].what]; }
  /** Nothing left that could stop a tank. A radar hunter cannot. */
  get bare() { return !(['ag', 'gbu', 'sdb', 'mk'] as const).some(w => this.weapons.count(w)); }
  /** Tanks while there is something to launch at them, carriers when only the cannon is left; from the front of the column to its end. */
  protected best(_s: Flight) {
    const chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target));
    const cost = (v: Vehicle) => v.id + (!armour(v.what) ? 200 : (v.what === 'tank') === this.bare ? 100 : 0) + (chased.has(v.id) ? 1000 : 0);
    return this.up.sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  next(s?: Flight) { super.next(s); this.picked = true; }
  pick(i: number) { const ok = super.pick(i); if (ok) this.picked = true; return ok; }
  launch(s: Flight) { const said = super.launch(s); if (!said) this.picked = true; return said; }
  private inSight(s: Flight, v: Vehicle) { return len(sub(v.pos, s.pos)) < SIGHT && clearLine(s.pos, v.pos); }
  fix(s: Flight): Fix | null {
    const v = this.vehicles[this.selected];
    if (!v || v.gone) return null;
    const seen = this.inSight(s, v);
    // From far away only the radar gives itself away.
    return { source: seen ? 'VISUAL' : 'GROUND', name: seen || v.radar ? VEHICLES[v.what].name : 'COLUMN', pos: { ...v.pos }, vel: { ...v.vel } };
  }
  others(s: Flight) { return this.up.filter(v => v.id !== this.selected && this.inSight(s, v)).map(v => ({ id: v.id, name: VEHICLES[v.what].name, pos: v.pos, vel: v.vel })); }

  // ---- What happens ----
  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    this.drive(dt);
    this.defend(s, dt);
    this.shoulder(s, dt);
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map(t => t ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : null), dt);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    // While armour is left it comes first, unless the pilot picked the target or fired at it.
    const now = this.vehicles[this.selected];
    if (!now || now.gone) this.picked = false;
    if (!now || now.gone || (!this.picked && !armour(now.what) && this.armoured)) this.select(this.best(s));
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    if (this.through > this.rules.through) { this.phase = 'failed'; this.failure = `${this.through === 1 ? 'An armoured vehicle' : `${this.through} armoured vehicles`} got through to the villages`; }
    else if (!this.armoured) this.phase = 'home';
  }

  private wound(h: Hit) {
    const v = this.vehicles[h.target], k = VEHICLES[v.what], f = v.frame;
    if (v.gone) return;
    const att = fromHeadingPitch(v.heading, 0), off = inside(att, h.off ?? v3()), way = norm(h.way ? inside(att, h.way) : v3(0, 0, 1));
    let worse: Part[];
    if (h.by === 'gun') {
      if (v.what !== 'tank') worse = f.round(off, way, k.round);
      else if (way.z > 0.5) worse = f.harm('engine', k.round) ? ['engine'] : [];
      else {
        if (this.time - this.bounced > 12 && !h.wing) this.news = 'The cannon does nothing to a tank from here. Come from behind, or use a missile or bomb';
        this.bounced = this.time;
        return;
      }
    } else {
      // Even a small bomb is enough for anything but a tank, which takes two.
      const tank = v.what === 'tank', all = force(h, !tank) * (tank && h.kind === 'ffar' ? ROCKETS.tank : 1);
      const at = h.kind === 'arm' && v.radar ? 'radar' : [...k.plan].filter(s => s.part !== 'fuselage').sort((a, b) => len(sub(v3(...a.at), off)) - len(sub(v3(...b.at), off)))[0].part;
      worse = [at, 'fuselage' as const].filter(p => f.harm(p, p === at ? all : all * 0.8));
    }
    const by = h.wing ? 'wing' as const : h.by, how = h.wing ? 'your wingman' : h.by === 'gun' ? 'cannon' : h.kind ? STORES[h.kind].many.replace(/s$/, '') : 'missile';
    if (f.state('warhead') === 2 || f.state('fuselage') === 2) { this.lose(v, by, how, 'burnt'); return; }
    if (f.state('engine') === 2) { this.lose(v, by, how, 'stuck'); return; }
    // The rest drives on, but without its radar or its weapons.
    if (v.radar && f.state('radar') === 2) { v.radar = false; this.sees = false; this.aimed = 0; this.log.push('The air defence vehicle has lost its radar'); }
    if (f.state('guns') === 2 && (v.armed || v.missiles)) { v.armed = false; v.missiles = 0; this.log.push(`${k.long} disarmed`); }
    if (h.by === 'missile' && h.kind !== 'ffar') this.blast(v.pos, 20);
    const p = worse.sort((a, b) => f.condition(a) - f.condition(b))[0], seen = p && SEEN[p]?.[f.state(p) - 1];
    if (h.by === 'missile') this.news = `${k.long} hit, but not destroyed${seen ? `. ${seen}` : ''}`;
    else if (seen) this.news = seen;
  }
  private lose(v: Vehicle, by: keyof Column['shot'], how: string, end: 'burnt' | 'stuck') {
    const first = this.up[0] === v, k = VEHICLES[v.what];
    v.gone = true; v.end = end; v.goneAt = this.time; v.vel = v3(); v.speed = 0;
    this.shot[by]++;
    if (by === 'wing') this.wing!.kills++;
    this.blast(v.pos, end === 'burnt' ? k.blast : 8);
    if (v.radar) { this.sees = false; this.aimed = 0; }
    this.log.push(`${k.long} ${end === 'burnt' ? 'destroyed' : 'stopped'} by ${how}`);
    this.news = `${k.long} ${end === 'burnt' ? 'destroyed' : 'stopped. Its engine is gone and the crew has left it'}${armour(v.what) ? this.armoured ? `. ${this.armoured} armoured left` : '. That was the last armour' : ''}`;
    if (first && this.armoured) { this.scatter(); this.news += '. The column stops and scatters'; this.log.push('The column stopped and scattered'); }
  }

  /** The team on the pickup fires at the heat of your engine. It has no radar, so only the smoke gives it away. */
  private shoulder(s: Flight, dt: number) {
    const k = COLUMN.shoulderFired, need = this.skill.aiming / 2, busy = this.missiles.some(m => !m.spent && m.target >= 0), w = this.wing && !this.wing.down ? this.wing : null;
    for (const v of this.up) {
      if (!v.missiles) continue;
      v.reload -= dt;
      const ready = !busy && v.reload <= 0, slow = v.frame.state('guns') ? 0.5 : 1;
      const sees = (p: Flight) => { const d = len(sub(p.pos, v.pos)); return !p.onGround && d > k.near && d < (p.burning ? k.lit : k.far) && p.pos.y - v.pos.y > k.low && clearLine(add(v.pos, v3(0, 2, 0)), p.pos); };
      v.aim = ready && sees(s) ? v.aim + dt * slow : 0;
      v.aimTwo = ready && !v.aim && w && sees(w.body) ? v.aimTwo + dt * slow : 0;
      const at = v.aim > need ? s : v.aimTwo > need ? w!.body : null;
      if (!at) continue;
      v.missiles--;
      v.reload = k.reload;
      v.aim = v.aimTwo = 0;
      this.launchAtYou(add(v.pos, v3(0, 2, 0)), scale(norm(add(norm(sub(at.pos, v.pos)), v3(0, 0.25, 0))), 80), at === s ? 0 : 1, k.own);
      this.news = at === s ? 'Smoke trail! Shoulder-fired missile' : 'The pickup fired at Two';
      return;
    }
  }

  /** What still burns or smokes. */
  get smoking() { return this.vehicles.filter(v => v.end === 'burnt' || v.end === 'stuck' || !v.gone && v.frame.faults.length > 0); }
  private get clock() { const t = this.left; return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`; }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `${m.heat ? 'Heat seeker' : 'Radar missile'}, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, m.heat ? 'Drop flares (H), afterburner off, turn hard' : 'Get low, turn hard, drop chaff (H)')}`;
    if (r && r.range < 11000) return `Radar sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 100) return `The first armoured vehicle gets through in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'The column is stopped. Return home and land';
    if (this.phase !== 'strike') return '';
    if (s.onGround) return `The column reaches the villages in ${this.clock}. Take off, stay low and follow STEER`;
    return `Tanks and carriers left: ${this.armoured}. They get through in ${this.clock}${this.halt > 0 ? `\nThe column is standing still for ${Math.ceil(this.halt)} s` : ''}`;
  }
}
