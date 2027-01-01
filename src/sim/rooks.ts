import { Engine, PLANTS } from './engine';
import { inView } from './memory';
import { Airframe, type Part, SU25, inside, twinTop } from './airframe';
import { big, clock, count } from './border';
import { laden, rook } from './burden';
import { type Credit, DUEL } from './duel';
import { type Fighter, type Mover, fighterAttitude, steerFighter } from './fighter';
import { type Flight, axes } from './flight';
import { Identity, type Side, type Way } from './identity';
import type { Fix, Other } from './intercept';
import { lookThrough } from './lens';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { heardAt } from './lowRaid';
import { type Vec3, clamp, dot, len, norm, scale, v3 } from './math';
import { clearLine, sourceOf } from './radar';
import type { Voice } from './radio';
import { type Spot, valley } from './route';
import { groundHeight, hash2 } from './terrain';
import { UnderFire, escape, said } from './underFire';
import { AIR, GUN, type Hit, type Target, carries } from './weapons';
import type { Look } from './wingman';

const DEG = Math.PI / 180, G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const POINTS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
const point = (x: number, z: number) => POINTS[Math.round((Math.atan2(x, -z) / DEG + 360) / 45) % 8];

/** Real open land west of Sumy, on the Ukrainian side and 2.6 km or more from the nearest mapped house. That troops stand there is invented. */
export const POSITIONS: { name: string; at: Spot }[] = [
  { name: 'Verba', at: { x: 5000, z: -27750 } }, { name: 'Dub', at: { x: 14750, z: -30750 } }, { name: 'Klen', at: { x: 23000, z: -21000 } },
  { name: 'Yasen', at: { x: 27500, z: -30000 } }, { name: 'Lypa', at: { x: 34250, z: -21750 } }, { name: 'Hrab', at: { x: 38000, z: -16500 } },
];
/**
 * `second`: chance of another pair from elsewhere. `allow`: attacks the troops can stand. `circle`: how exact a report is, in metres, and `again` how often there is one, in seconds.
 * `old`: chance that a report is old. `clutter`: from where your radar sees one with the ground behind it. `flares`: chance that decoys work. `missiles`: heat seekers each. `bold`: chance that the free one of a pair turns on you.
 * `friend`: chance that one of our own Su-25s is about.
 */
export const ROOK_LEVELS: Record<Level, { second: number; allow: number; circle: number; again: number; old: number; clutter: [number, number]; flares: number; missiles: number; bold: number; friend: number }> = {
  cadet: { second: 0.25, allow: 1, circle: 2200, again: 18, old: 0.1, clutter: [9000, 14000], flares: 0.15, missiles: 1, bold: 0.35, friend: 0 },
  pilot: { second: 0.75, allow: 1, circle: 3000, again: 24, old: 0.25, clutter: [7000, 11000], flares: 0.32, missiles: 1, bold: 0.7, friend: 0 },
  veteran: { second: 0.85, allow: 1, circle: 3800, again: 30, old: 0.35, clutter: [5500, 9500], flares: 0.38, missiles: 2, bold: 0.9, friend: 0.7 },
};
export const ROOKS = {
  /** How many positions there are on one flight. */ positions: 3,
  /** They come from between these bearings, in degrees, this far away, with a bend on the way. */ from: [15, 68], start: 44000, bend: [5000, 13000],
  /** Seconds from the order to load until the first pair is heard, and until the second after that. The usual load takes 90 of them. */ first: [122, 148], second: [60, 140], /** A finished pair brings the next one within this. */ soon: 20,
  /** On the way in with bombs, metres a second: 700 km/h. At 215 a pilot who was a little slow had no time left after finding them. */ speed: 195, /** Without bombs and damage, metres a second. The book says 975 km/h. */ top: 270, pull: 58, height: 55, low: 38,
  /** Between the two of a pair. */ beside: 420, behind: 500,
  /** How far each of them sees you: ahead and to the sides, and behind, where they see badly. Their warning receiver hears your lock after `felt` seconds. */
  notice: { front: 5000, back: 1600, lock: 16000, felt: 3, missile: 3500 },
  /** Seconds of one swerve, and how long they then press on. */ dodge: 11, calm: 12, /** Seconds of swerving after which one gives up. */ patience: 80,
  /** From here to the target they no longer turn away, here they climb a little, and here they let go. */ last: 5500, pop: 3500, drop: 700,
  turn: { reach: 8000, time: 22 },
  missile: { min: 900, max: 5000, cone: 0.34, lock: 2, rest: 14 }, gun: { range: 900, cone: 0.07, fixed: 1.5 * DEG, burst: 0.7, rest: 3, perSecond: 26 },
  /** Your eyes, with the ground behind one and against the sky, and how far your radar sees it there. */ eyes: { ground: 2300, sky: 5200 }, sky: 24000, backdrop: 6000,
  camera: { range: 5000, pod: 8000, cone: 25 * DEG }, /** From how far away Two finds them, with radar and eyes. */ two: 9000,
  /** Armour: what is left of a hit. */ armour: { gun: 0.55, burst: 0.7 },
  size: 15.5, blast: 24,
};
const K = ROOKS;

export interface Rook extends Fighter {
  id: number; /** Which report it belongs to. */ group: number; ours: boolean; frame: Airframe; reach: number;
  /** The way to its target, the next point on it, and which position that is. */ way: Spot[]; next: number; goal: number;
  /** `later`: not in the air yet. */ gone: '' | 'later' | 'shot' | 'left';
  /** On its way in, swerving, turning on you, or flying home. */ state: 'in' | 'dodge' | 'turn' | 'home';
  until: number; calm: number; side: number; felt: number; /** Seconds spent swerving. */ lost: number; dropped: boolean;
  /** Its engines and wing. */ engine: Engine;
  missiles: number; lock: number; nextMissile: number; nextShot: number; burst: number; owed: number; wobble: Vec3; flareAt: number;
  credit: Credit; doom: number;
  by: '' | 'VISUAL' | 'RADAR' | 'IR' | 'CAMERA'; seen: number; twoSaw: number; /** Where it was in the last seconds, for old reports. */ been: { pos: Vec3; vel: Vec3 }[];
}
interface Heard { pos: Vec3; dir: Vec3; /** When it was there, which can be before anybody said so. */ time: number; told: number; error: number }
export interface Circle { group: number; pos: Vec3; reach: number }
const FOUND: Record<Way, string> = { answer: 'its transponder answered', radar: 'by the radar picture of its engines', camera: 'by camera', eyes: 'by eye' };
const SEEN: Partial<Record<Part, string>> = { left: 'Hits on its left wing. It is losing fuel', right: 'Hits on its right wing. It is losing fuel', fuel: 'Hits. It is losing fuel', engine: 'One engine is smoking', engine2: 'One engine is smoking', hydraulics: 'Hits. It turns more slowly now', tail: 'Hits on the tail' };

/** Ways are the same for the same seed, so they are worked out only once. */
const ways = new Map<string, Spot[]>();
function lowWay(key: string, stops: Spot[]) {
  let w = ways.get(key);
  if (!w) {
    if (ways.size > 40) ways.clear();
    ways.set(key, w = stops.slice(1).flatMap((to, i) => valley(stops[i], to).slice(i ? 1 : 0)));
  }
  return w;
}

/**
 * Su-25s come low over the border to attack troops. Nobody knows where from: people on the ground hear them, and say roughly where and which way.
 * You go there and search with radar, camera and eyes. Once they notice you they swerve low over the ground, drop flares, and one may turn on you. All of it is invented.
 */
export class Rooks extends UnderFire {
  phase: 'defend' | 'home' | 'done' | 'failed' = 'defend';
  readonly rules: (typeof ROOK_LEVELS)[Level];
  readonly rooks: Rook[] = [];
  readonly positions: { name: string; pos: Vec3; hits: number }[];
  /** Seconds until each group is in the air: the first pair, perhaps a second one, and perhaps one of our own. */
  private readonly due: number[] = [];
  private readonly heard: (Heard | undefined)[] = [];
  readonly known: Identity[] = [];
  readonly calls: { from?: Voice; text: string; urgent: boolean }[] = [];
  shot = { gun: 0, missile: 0, wing: 0, pair: 0, post: 0 };
  /** Went home before dropping anything: hit, or tired of being chased. */ turned = 0;
  blind = 0; own = 0;
  /** Seconds after the first report at which you first had one of them on your own sensors. */ contact: number | null = null;
  private started: number | null = null;
  private dared = { id: -1, until: 0 };
  private readonly tried = new Set<number>();
  private ranges: number[] = [];
  private look = 0;
  private second = 0;
  private at: Flight | null = null;
  private picked = false;

  constructor(seed: number, load: Loadout = loadout(4), readonly level: Level = 'pilot') {
    super(seed, load, level, 'aircraft', { turn: DUEL.missile.turn, hurt: DUEL.missile.hurt, gun: 'cannon fire' });
    const r = this.rules = ROOK_LEVELS[level], roll = this.roll;
    this.positions = POSITIONS.map(p => ({ p, k: roll() })).sort((a, b) => a.k - b.k).slice(0, K.positions).map(({ p }) => ({ name: p.name, pos: v3(p.at.x, groundHeight(p.at.x, p.at.z), p.at.z), hits: 0 }));
    const span = K.from[1] - K.from[0], first = roll(), pairs = roll() < r.second ? 2 : 1;
    for (let k = 0; k < pairs; k++) {
      // The second pair comes from another side, and for another position.
      const bearing = (K.from[0] + (k ? (first + 0.4 + roll() * 0.2) % 1 : first) * span) * DEG, goal = k;
      this.due.push(k ? this.due[0] + K.second[0] + roll() * (K.second[1] - K.second[0]) : K.first[0] + roll() * (K.first[1] - K.first[0]));
      this.send(k, bearing, goal, false);
    }
    if (roll() < r.friend) { this.due.push(this.due[0] + 15 + roll() * 60); this.send(pairs, (K.from[0] + ((first + 0.55) % 1) * span) * DEG, K.positions - 1, true); }
    this.selected = 0;
  }
  /** Put a group on its way, still on the ground somewhere. */
  private send(group: number, bearing: number, goal: number, ours: boolean) {
    const to = this.positions[goal].pos, out = (d: number, off = 0): Spot => ({ x: to.x + Math.sin(bearing) * d + Math.cos(bearing) * off, z: to.z - Math.cos(bearing) * d + Math.sin(bearing) * off });
    const bend = (this.roll() < 0.5 ? -1 : 1) * (K.bend[0] + this.roll() * (K.bend[1] - K.bend[0]));
    // Our own comes from the front, passes the position and flies on to the south-west.
    const line = lowWay(`${this.seed} ${this.level} ${group}`, ours ? [out(42000), out(-1500, 2500), { x: to.x - 45000, z: to.z + 30000 }] : [out(K.start), out(K.start * 0.45, bend), to]);
    for (let i = 0; i < (ours ? 1 : 2); i++) {
      const way = line.map((p, n) => { const a = line[Math.max(0, n - 1)], b = line[Math.min(line.length - 1, n + 1)], l = flat(a, b) || 1, k = i * K.beside * Math.min(1, flat(p, to) / 6000); return { x: p.x - (b.z - a.z) / l * k, z: p.z + (b.x - a.x) / l * k }; });
      const d = norm(v3(way[3].x - way[0].x, 0, way[3].z - way[0].z)), x = way[0].x - d.x * i * K.behind, z = way[0].z - d.z * i * K.behind;
      this.rooks.push({
        id: this.rooks.length, group, ours, frame: new Airframe(SU25), reach: 6.5, way, next: 1, goal, gone: 'later', state: 'in', until: 0, calm: 0, side: i ? 1 : -1, felt: 0, lost: 0, dropped: false,
        missiles: ours ? 0 : this.rules.missiles, lock: 0, nextMissile: 0, nextShot: 0, burst: 0, owed: 0, wobble: v3(), flareAt: 0, credit: 'gun', doom: 0, by: '', seen: -Infinity, twoSaw: -Infinity, been: [],
        pos: v3(x, groundHeight(x, z) + K.height, z), vel: scale(d, K.speed), bank: 0, engine: new Engine(PLANTS.su25),
      });
      const k = new Identity();
      // Where only the enemy flies the type, a report is enough to know the side.
      if (!this.rules.friend) k.side = 'hostile';
      this.known.push(k);
    }
  }

  /** They fly on while the jet is still being loaded. */
  prepare(seconds: number) { for (let t = 0; t < seconds; t += 0.1) { this.muster(0.1); for (const b of this.rooks) if (!b.gone) this.fly(b, null, 0.1); } }

  // ---- Who is there ----
  /** Enemies that can still attack. */
  get coming() { return this.rooks.filter(b => !b.ours && !b.gone && b.state !== 'home'); }
  /** The same, as the pilot may count them: nobody knows about a pair that has not been heard yet. */
  get left() { return this.coming.length; }
  get drops() { return this.rooks.filter(b => b.dropped).length; }
  /** Another pair will still come. Only the rules know. */
  private get pending() { return this.rooks.some(b => !b.ours && b.gone === 'later'); }
  /** Somebody has heard something. */
  get called() { return this.started !== null; }
  /** Seconds until this one is over its target if nobody troubles it. */
  timeTo(b: Rook) { let d = flat(b.pos, b.way[b.next] ?? b.pos); for (let i = b.next + 1; i < b.way.length; i++) d += flat(b.way[i - 1], b.way[i]); return d / K.speed; }
  sideOf(i: number): Side { return this.known[i]?.side ?? 'unknown'; }
  private typed(i: number) { return this.sideOf(i) !== 'unknown' && this.known[i].named; }
  title(i: number) { return this.typed(i) ? 'SU-25' : this.sideOf(i) === 'hostile' ? 'HOSTILE' : 'UNKNOWN'; }
  /** You have it on your own sensors now. */
  found(i: number) { const b = this.rooks[i]; return !!b && !b.gone && (!!this.radar.tracks[i] || (b.by === 'VISUAL' || b.by === 'CAMERA') && this.time - b.seen < 0.5); }
  /** Two has it in sight and tells you where. */
  shared(i: number) { const b = this.rooks[i]; return !!b && !b.gone && this.time - b.twoSaw < 1.5; }
  private placed(i: number) { return this.found(i) || this.shared(i); }

  protected alive(): (Target | null)[] { return this.rooks.map(b => b.gone ? null : b); }
  /** Q goes through everything you or Two can see, and one entry for each group that is only heard. */
  protected flying() {
    const open = this.rooks.map(b => !b.gone && this.sideOf(b.id) !== 'friend'), seen = new Set(this.rooks.filter(b => open[b.id] && this.placed(b.id)).map(b => b.group)), once = new Set<number>();
    return this.rooks.map(b => { if (!open[b.id]) return false; if (this.placed(b.id)) return true; if (b.state === 'home' || seen.has(b.group) || once.has(b.group) || !this.circle(b.group)) return false; once.add(b.group); return true; });
  }
  get hunt() {
    const h = super.hunt;
    return { ...h, targets: this.rooks.map(b => this.one(b.id) && (b.state !== 'home' || !this.coming.length) ? b : null), none: 'I have no contact. Staying with you' };
  }
  /** Two looks before it fires, so it never goes for one of ours. */
  protected one(i: number): Target | null { const b = this.rooks[i]; return b && !b.gone && !b.ours && (this.time - b.seen < 15 || this.time - b.twoSaw < 15) ? b : null; }
  protected menaces(s: Flight) { return this.rooks.filter(b => !b.gone && !b.ours && b.state === 'turn' && len(sub(b.pos, s.pos)) < DUEL.notice).map(b => b.id); }
  protected worth(i: number) { return this.rooks[i].state === 'home' ? 6 : 1; }
  protected shown(i: number) { const b = this.rooks[i]; return !b || b.gone ? null : this.placed(i) ? b.pos : this.circle(b.group)?.pos ?? null; }
  protected best(s: Flight) {
    const fwd = axes(s.att).fwd, chased = new Set(this.weapons.flying.filter(m => !m.spent).map(m => m.target)), open = this.flying();
    const cost = (b: Rook) => { const at = this.placed(b.id) ? b.pos : this.circle(b.group)!.pos, to = sub(at, s.pos); return len(to) * (1.6 - 0.6 * dot(norm(to), fwd)) + (this.placed(b.id) ? 0 : 1e5) + (b.state === 'home' ? 3e5 : 0) + (chased.has(b.id) ? 5e4 : 0); };
    return this.rooks.filter(b => open[b.id]).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  next(s?: Flight) { super.next(s); this.picked = true; }
  pick(i: number) { return this.picked = super.pick(i); }

  /** What Two can do about your choice: search the area with you, or go and see what it is. */
  inspect(): Look | null {
    const b = this.rooks[this.selected];
    if (!b || b.gone || this.sideOf(b.id) === 'friend') return null;
    if (!this.placed(b.id)) return this.called && this.circle(b.group) ? this.hunts(() => b.group) : null;
    if (this.typed(b.id)) return null;
    return { spot: () => b.gone ? null : b, open: () => !this.typed(b.id), near: 0, time: 1, seen: () => '' };
  }
  /** Another area than the one you are looking at, for Two. The same one, but its other half, if there is only one. */
  sweep(): Look | null {
    const mine = this.rooks[this.selected]?.group, all = this.circles, other = all.find(c => c.group !== mine) ?? all[0];
    if (!other) return null;
    // A new report changes where you are not looking, so Two changes too, unless it has already found something.
    let group = other.group;
    return this.hunts(() => {
      const now = this.rooks[this.selected]?.group, busy = this.rooks.some(b => b.group === group && !b.gone && b.state !== 'home' && this.time - b.twoSaw < 3);
      if (!busy) group = (this.circles.find(c => c.group !== now) ?? (this.circle(group) ? { group } : this.circles[0]))?.group ?? group;
      return group;
    });
  }
  /** Two flies there and looks. Once it has found them it stays behind them and keeps them on your map, until you want something else. */
  private hunts(which: () => number): Look {
    let round = which() * 2, then = this.time;
    // From far away it goes there straight and fast, instead of keeping pace with a place that moves.
    const straight = (to: Mover, near: number): Mover => {
      const w = this.wings.find(q => !q.down && (q.order === 'look' || q.order === 'target')), d = w ? flat(w.pos, to.pos) : 0;
      if (!w || d < near) return to;
      const x = (to.pos.x - w.pos.x) / d, z = (to.pos.z - w.pos.z) / d, px = w.pos.x + x * 200, pz = w.pos.z + z * 200;
      return { pos: v3(px, Math.max(groundHeight(px, pz) + 700, w.pos.y - 300), pz), vel: v3(x * 275, 0, z * 275) };
    };
    const all = () => this.rooks.filter(b => b.group === which() && !b.gone && (b.ours ? !this.typed(b.id) : b.state !== 'home')), seen = () => all().find(b => this.time - b.twoSaw < 3);
    return {
      spot: () => {
        const b = seen();
        if (b) return straight({ pos: v3(b.pos.x - b.vel.x * 9, b.pos.y + 500, b.pos.z - b.vel.z * 9), vel: b.vel }, 5000);
        const c = this.circle(which());
        if (!c) return null;
        // Round and round inside the area, high enough to see over the hills.
        const r = Math.max(1800, c.reach * 0.5);
        round += (this.time - then) * 220 / r; then = this.time;
        const x = c.pos.x + Math.sin(round) * r, z = c.pos.z - Math.cos(round) * r;
        return straight({ pos: v3(x, groundHeight(x, z) + 700, z), vel: v3(Math.cos(round) * 220, 0, Math.sin(round) * 220) }, r + 5000);
      },
      open: () => all().length > 0 && !(seen() && this.wings.some(w => w.order === 'target')), near: 0, time: 1, seen: () => '',
    };
  }

  // ---- What people on the ground hear ----
  private near(p: Spot) { const n = [...this.positions].sort((a, b) => flat(a.pos, p) - flat(b.pos, p))[0], dx = p.x - n.pos.x, dz = p.z - n.pos.z; return `${Math.max(1, Math.round(Math.hypot(dx, dz) / 1000))} km ${point(dx, dz)} of position ${n.name}`; }
  /** Groups set off when their time has come. */
  private muster(dt: number) {
    this.due.forEach((d, k) => {
      this.due[k] = d - dt;
      if (d <= 0 || this.due[k] > 0) return;
      for (const b of this.rooks) if (b.group === k) b.gone = '';
      this.report(k, true);
    });
  }
  private report(k: number, first = false) {
    const all = this.rooks.filter(b => b.group === k && !b.gone && (b.ours || b.state !== 'home')), b = all[0];
    if (!b) return;
    // Some of what comes in is old. Whoever calls says so.
    const age = !first && this.roll() < this.rules.old ? Math.min(b.been.length - 1, 15 + Math.floor(this.roll() * 20)) : 0, was = age > 0 ? b.been[b.been.length - 1 - age] : b, late = Math.max(0, age);
    const a = this.roll() * Math.PI * 2, off = this.rules.circle * 0.7 * Math.sqrt(this.roll()), l = Math.hypot(was.vel.x, was.vel.z) || 1, x = was.pos.x + Math.sin(a) * off, z = was.pos.z + Math.cos(a) * off, h = this.heard[k];
    // An old report never replaces a better one.
    if (late && h && h.time > this.time - late) return;
    this.heard[k] = { pos: v3(x, groundHeight(x, z) + 60, z), dir: v3(was.vel.x / l, 0, was.vel.z / l), time: this.time - late, told: h?.told ?? -Infinity, error: this.rules.circle };
    this.started ??= this.time;
    if (!first && (this.time - this.heard[k]!.told < 40 || all.some(q => this.placed(q.id)))) return;
    this.heard[k]!.told = this.time;
    const n = all.length === 1 ? 'one jet' : 'two jets', more = first && k > 0 && !b.ours && this.rooks.some(q => q.group < k && !q.ours && !q.gone);
    const where = `${this.near({ x, z })}, heading ${point(was.vel.x, was.vel.z)}`;
    this.calls.push({ urgent: first, text: first ? `${more ? 'More engines! ' : ''}${big(n)}, very low, heard about ${where}` : late ? `Late report: ${n} about ${where}, but that was ${Math.round(late / 5) * 5} seconds ago` : `${big(n)} heard about ${where}` });
    if (first) this.log.push(`${big(n)} reported`);
  }
  /** Where a group must be, going by the last report. It grows until the next one, and always holds the whole group. */
  circle(k: number): Circle | null {
    const h = this.heard[k], all = this.rooks.filter(b => b.group === k && !b.gone && (b.ours ? this.sideOf(b.id) !== 'friend' : b.state !== 'home'));
    if (!h || !all.length) return null;
    const gone = (this.time - h.time) * K.speed, x = h.pos.x + h.dir.x * gone * 0.5, z = h.pos.z + h.dir.z * gone * 0.5;
    return { group: k, pos: v3(x, groundHeight(x, z) + 60, z), reach: Math.max(h.error + gone * 0.6, ...all.map(b => flat(b.pos, { x, z }) + 200)) };
  }
  /** Circles for the map: only groups that neither of you sees now. */
  get circles(): Circle[] {
    const seen = new Set(this.rooks.filter(b => this.placed(b.id)).map(b => b.group));
    return this.due.flatMap((_, k) => { const c = seen.has(k) ? null : this.circle(k); return c ? [c] : []; });
  }
  private listen() {
    this.heard.forEach((h, k) => {
      if (!h || this.time - h.time < this.rules.again) return;
      const b = this.rooks.find(q => q.group === k && !q.gone);
      if (!b) return;
      // Once you have lost them, or whenever they pass a post.
      if (heardAt(b.pos)) this.report(k);
    });
  }

  // ---- What you see ----
  /** Is there ground close behind it, as you see it? Then radar and eyes find it late. */
  private hides(from: Vec3, b: Rook) {
    const d = norm(sub(b.pos, from));
    return !clearLine(b.pos, add(b.pos, scale(d, K.backdrop)));
  }
  /** Five times a second: what radar, camera, your eyes and Two's find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, cam = this.weapons.load.pod ? K.camera.pod : K.camera.range;
    for (const b of this.rooks) {
      this.ranges[b.id] = 0;
      if (b.gone) continue;
      const to = sub(b.pos, s.pos), d = len(to) || 1, ground = this.hides(s.pos, b), [lo, hi] = this.rules.clutter, before = this.placed(b.id);
      this.ranges[b.id] = ground ? lo + (hi - lo) * hash2(this.seed * 17 + b.id, Math.floor(this.time / 2.5)) : K.sky;
      b.by = '';
      if (!s.onGround) {
        if (d < (ground ? K.eyes.ground : K.eyes.sky) && inView(s, b.pos) && clearLine(s.pos, b.pos)) b.by = 'VISUAL';
        else if (d < cam && dot(to, fwd) / d > Math.cos(K.camera.cone) && !lookThrough(s, b.pos, K.size, this.radar.overcast).blind) b.by = 'CAMERA';
      }
      const t = this.radar.tracks[b.id];
      if (t) b.by ||= sourceOf(t);
      if (b.by) { b.seen = this.time; if (this.contact === null && !b.ours) { this.contact = this.time - (this.started ?? this.time); this.log.push('First contact'); } }
      const w = this.flock.find(q => !q.hurt && !q.grounded && len(sub(q.pos, b.pos)) < K.two && clearLine(q.pos, b.pos));
      if (!w || b.state === 'home') continue;
      const fresh = this.time - b.twoSaw > 20 && !before && !this.rooks.some(q => q.group === b.group && q !== b && this.placed(q.id));
      b.twoSaw = this.time;
      if (fresh) { const n = this.rooks.filter(q => q.group === b.group && !q.gone).length; this.calls.push({ from: 'TWO', urgent: true, text: `I have ${n > 1 ? 'them. Two jets' : 'something. One jet'}, very low, ${this.near(b.pos)}, heading ${point(b.vel.x, b.vel.z)}${w.order === 'look' ? '. I stay behind and wait for your word' : ''}` }); }
    }
  }
  private identify(s: Flight, dt: number) {
    this.known.forEach((k, i) => {
      const b = this.rooks[i];
      if (b.gone || this.typed(i)) return;
      const how = k.step(s, b, i, { radar: this.radar, chosen: i === this.selected, answers: b.ours && !this.mute, pod: this.weapons.load.pod, overcast: this.radar.overcast, alike: k.side === 'unknown' }, dt);
      const w = how ? undefined : this.flock.find(q => !q.hurt && len(sub(q.pos, b.pos)) < 2500 && clearLine(q.pos, b.pos));
      if (how || w) this.settle(i, w ? `${w.who.name} has seen it: ` : how === 'answer' ? `Identified: ${FOUND.answer}. It is ` : `Identified ${FOUND[how!]}: `);
    });
    this.weapons.doubt = this.sideOf(this.selected) === 'unknown';
  }
  /** Its transponder is broken. */
  private get mute() { return hash2(this.seed * 7 + 5, 3) < LEVELS[this.level].mute; }
  private settle(i: number, how: string) {
    const b = this.rooks[i], k = this.known[i];
    if (k.named) return;
    k.side = b.ours ? 'friend' : 'hostile';
    k.named = true;
    this.news = `${how}${b.ours ? 'one of our own Su-25s. Leave it' : 'a Russian Su-25'}`;
    if (!b.ours) { if (this.rules.friend) for (const q of this.rooks) if (q.group === b.group) this.known[q.id].side = 'hostile'; return; }
    this.log.push('Recognised one of our own Su-25s');
    // A radar missile can still be called off. A heat seeker cannot.
    for (const m of this.weapons.flying) if (!m.spent && m.kind === 'rdr' && m.target === i) m.target = -1;
    if (this.selected === i && this.at) { this.picked = false; this.select(this.best(this.at)); }
  }
  launch(s: Flight): string {
    const i = this.selected, w = this.weapons;
    if (w.locked && w.missiles > 0 && !s.onGround) {
      if (this.sideOf(i) === 'friend') return 'That is one of our own';
      if (this.sideOf(i) === 'unknown' && !(this.dared.id === i && this.time < this.dared.until)) { this.dared = { id: i, until: this.time + DUEL.dare }; return 'Nobody knows yet whose that is. Launch again to fire anyway'; }
    }
    const unsure = this.sideOf(i) === 'unknown', no = super.launch(s);
    if (no) return no;
    if (unsure) { this.blind++; this.log.push('Fired at an unidentified aircraft'); }
    this.dared.id = -1;
    return '';
  }

  // ---- How they fly ----
  private heft(b: Rook) { return rook(b.missiles, !b.ours && !b.dropped && b.state !== 'home', 3000); }
  /** Its engines as load and damage leave them. */
  private engine(b: Rook) { return b.engine.set(this.heft(b), b.frame.state('engine'), b.frame.state('engine2')); }
  private limits(b: Rook): [number, number] {
    const f = b.frame, worst = Math.max(f.state('left'), f.state('right'), f.state('hydraulics'), f.state('fuselage')), pull = Math.min(K.pull, this.skill.pull * G * 0.9);
    const [most, fast] = laden(this.heft(b), pull * [1, 0.65, 0.4][worst], K.top);
    return [most, twinTop(f, fast)];
  }
  /** Along the ground in this direction. */
  private low(b: Rook, way: Vec3, speed: number, height: number, dt: number) {
    const [pull, top] = this.limits(b), l = Math.hypot(way.x, way.z) || 1, v = Math.min(speed, top);
    const clear = this.rooks.filter(q => q !== b && !q.gone).map(q => ({ who: q as Mover, radius: 45 }));
    steerFighter(b, b.pos, v3(way.x / l * v, clamp((groundHeight(b.pos.x, b.pos.z) + height - b.pos.y) / 3, -28, 20), way.z / l * v), clear, dt, [pull, top, height * 0.85, undefined, undefined, this.engine(b)]);
  }
  /** Which way its orders lead. */
  private onward(b: Rook): Vec3 {
    while (b.next < b.way.length - 1 && flat(b.pos, b.way[b.next]) < 1600) b.next++;
    // After a swerve it goes on from wherever it has got to.
    const last = b.way[b.way.length - 1], left = flat(b.pos, last);
    while (b.next < b.way.length - 1 && flat(b.way[b.next], last) > left) b.next++;
    const p = b.way[b.next];
    return v3(p.x - b.pos.x, 0, p.z - b.pos.z);
  }
  /** What makes it swerve: you in sight, your lock, or a missile. */
  private alarm(b: Rook, s: Flight, dt: number): Vec3 | null {
    const n = K.notice, m = this.weapons.flying.filter(q => !q.spent && q.target === b.id && len(sub(q.pos, b.pos)) < n.missile).sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0];
    const locked = this.selected === b.id && this.radar.emits && this.weapons.held(b.id) && this.weapons.lock > 0 && len(sub(s.pos, b.pos)) < n.lock;
    b.felt = locked ? b.felt + dt : 0;
    if (m) return m.pos;
    for (const q of [s as Mover, ...this.flock.filter(w => w.engaged)]) {
      const to = sub(q.pos, b.pos), d = len(to), ahead = dot(to, norm(b.vel)) / (d || 1);
      if (d < (ahead > -0.3 ? n.front : n.back) && !(q === s && s.onGround) && clearLine(b.pos, q.pos)) return q.pos;
    }
    return b.felt > n.felt ? s.pos : null;
  }
  private fly(b: Rook, s: Flight | null, dt: number) {
    const goal = this.positions[b.goal].pos, left = flat(b.pos, goal);
    if (b.ours) {
      this.low(b, this.onward(b), K.speed * 0.95, K.height + 40, dt);
      if (b.next >= b.way.length - 1 && flat(b.pos, b.way[b.way.length - 1]) < 2500) b.gone = 'left';
      return;
    }
    if (b.state === 'home') {
      // Back the way it came, and out of the story once it is far away.
      this.low(b, v3(b.way[0].x - b.pos.x, 0, b.way[0].z - b.pos.z), K.top, K.low, dt);
      if (left > 26000 && (!s || len(sub(b.pos, s.pos)) > 9000) || flat(b.pos, b.way[0]) < 3000) b.gone = 'left';
      return;
    }
    const from = s && left > K.last ? this.alarm(b, s, dt) : null;
    if (from && b.state === 'in' && this.time > b.calm) this.startle(b, from, s!);
    if (b.state !== 'in' && this.time > b.until) { b.state = 'in'; b.calm = this.time + K.calm; }
    if (b.state === 'turn' && s) {
      const p = this.prey(b, s), to = sub(p.pos, b.pos), d = len(to), [pull, top] = this.limits(b), t = Math.min(d / 700, 6);
      if (b.missiles <= 0 && d > 2500 || d > K.turn.reach * 1.4) b.until = 0;
      const dir = norm(add(to, scale(p.vel, t)));
      steerFighter(b, b.pos, scale(v3(dir.x, clamp(dir.y, -0.35, 0.45), dir.z), Math.min(240, top)), [{ who: p, radius: 60 }], dt, [pull, top, K.height, undefined, undefined, this.engine(b)]);
    } else if (b.state === 'dodge') {
      b.lost += dt;
      if (b.lost > K.patience) { this.quits(b, 'One of them has had enough. It has thrown its bombs into a field and is running for home'); return; }
      const on = norm(this.onward(b)), away = from ? norm(v3(b.pos.x - from.x, 0, b.pos.z - from.z)) : on, across = v3(-away.z * b.side, 0, away.x * b.side);
      this.low(b, add(scale(across, 1), scale(on, 0.45)), K.top, K.low, dt);
    } else {
      const height = left < K.pop && left > K.drop * 1.5 ? 220 : K.height;
      this.low(b, this.onward(b), left < K.last ? K.speed * 1.08 : K.speed, height, dt);
      if (left < K.drop + 150 * (b.id % 2)) this.release(b);
    }
  }
  /** It has noticed you: swerve, or turn round while you are busy with the other one. */
  private startle(b: Rook, from: Vec3, s: Flight) {
    const mate = this.rooks.find(q => q.group === b.group && q !== b && !q.gone && q.state !== 'home'), d = len(sub(this.prey(b, s).pos, b.pos));
    const chased = this.weapons.flying.some(m => !m.spent && m.target === b.id) || this.selected === b.id;
    const free = !!mate && !chased && mate.state !== 'turn' && b.missiles > 0 && d < K.turn.reach && this.roll() < this.rules.bold;
    const on = this.onward(b), side = on.x * (b.pos.z - from.z) - on.z * (b.pos.x - from.x);
    b.side = Math.abs(side) > 1 ? -Math.sign(side) : b.side;
    b.state = free ? 'turn' : 'dodge';
    b.until = this.time + (free ? K.turn.time : K.dodge);
    if (this.placed(b.id)) this.news ||= free ? 'One of them is turning towards you' : 'It has noticed us and is swerving';
    // Whoever sees you tells the other one.
    if (mate?.state === 'in' && this.time > mate.calm && !free && len(sub(mate.pos, s.pos)) < K.turn.reach && flat(mate.pos, this.positions[mate.goal].pos) > K.last && mate.missiles > 0 && this.selected !== mate.id && this.roll() < this.rules.bold) { mate.state = 'turn'; mate.until = this.time + K.turn.time; }
  }
  /** The nearest of you and your wingmen. */
  private prey(b: Rook, s: Flight): Mover { return [s as Mover, ...this.flock.filter(w => w.engaged)].sort((p, q) => len(sub(p.pos, b.pos)) - len(sub(q.pos, b.pos)))[0]; }
  /** Whoever flies in front of one gets shot at. */
  private shoot(b: Rook, s: Flight, dt: number) {
    if (b.ours || b.state === 'home') return;
    const p = this.prey(b, s), to = sub(p.pos, b.pos), d = len(to) || 1, nose = norm(b.vel), g = K.gun, m = K.missile, mark = p === s ? 0 : this.flock.find(w => w === p)!.who.mark;
    const time = d / GUN.speed, lead = norm(add(add(to, scale(sub(p.vel, b.vel), time)), v3(0, G / 2 * time * time, 0)));
    if (s.onGround && !mark) return;
    if (b.burst <= 0 && this.time > b.nextShot && d < g.range && dot(nose, lead) > Math.cos(g.cone) && clearLine(b.pos, p.pos)) {
      const e = this.skill.aim * 1.8;
      b.burst = g.burst;
      b.nextShot = this.time + (g.rest + this.roll() * 2) / this.skill.hurt;
      b.wobble = v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e);
      this.fires(b);
    }
    if (b.burst > 0) {
      b.burst -= dt;
      for (b.owed += dt * g.perSecond; b.owed >= 1; b.owed--) {
        const e = this.skill.aim, q = norm(add(add(lead, b.wobble), v3((this.roll() - 0.5) * e, (this.roll() - 0.5) * e, (this.roll() - 0.5) * e))), off = dot(q, nose);
        const dir = off >= Math.cos(g.fixed) ? q : add(scale(nose, Math.cos(g.fixed)), scale(norm(sub(q, scale(nose, off))), Math.sin(g.fixed)));
        this.bullets.push({ pos: add(b.pos, scale(nose, 9)), vel: add(b.vel, scale(dir, GUN.speed)), age: 0 });
      }
    }
    const good = b.missiles > 0 && this.time > b.nextMissile && d > m.min && d < m.max && d < DUEL.missile.gamble * carries(AIR, len(b.vel) + 25, 0, b.pos.y, p.pos.y, () => dot(p.vel, to) / d) && dot(nose, to) / d > Math.cos(m.cone) && !this.missiles.some(x => !x.spent && x.target === mark) && clearLine(b.pos, p.pos);
    b.lock = good ? b.lock + dt : 0;
    if (b.lock < m.lock) return;
    b.lock = 0;
    b.missiles--;
    for (const q of this.rooks) q.nextMissile = this.time + m.rest;
    this.fires(b);
    this.launchAtYou(add(b.pos, v3(0, -1.2, 0)), add(b.vel, scale(nose, 25)), mark);
  }
  /** Whoever shoots at you has told you which side it is on. */
  private fires(b: Rook) { if (this.sideOf(b.id) === 'unknown') this.settle(b.id, 'It is firing at us: '); }
  /** Flares: a few whenever a missile is near, and one chance to fool each. */
  private lure() {
    for (const m of this.weapons.flying) {
      const b = this.rooks[m.target];
      if (!b || m.spent || b.gone || len(sub(m.pos, b.pos)) > 1900) continue;
      if (this.time > b.flareAt) { b.flareAt = this.time + 0.45; const { right, up } = axes(fighterAttitude(b)); this.flare(b.pos, b.vel, right, up); }
      if (this.tried.has(m.id)) continue;
      this.tried.add(m.id);
      // One that has not swerved is an easier mark.
      if (this.roll() >= this.rules.flares * (m.kind === 'rdr' ? 0.6 : 1) * (b.state === 'dodge' ? 1 : 0.6)) continue;
      m.target = -1;
      if (!m.wing) this.news = 'The missile followed its flares';
    }
  }

  // ---- What becomes of them ----
  private release(b: Rook) {
    const p = this.positions[b.goal], l = Math.hypot(b.vel.x, b.vel.z) || 1;
    b.dropped = true;
    b.state = 'home';
    p.hits++;
    for (let i = 0; i < 4; i++) { const x = p.pos.x + b.vel.x / l * (i - 1.5) * 55 + (this.roll() - 0.5) * 60, z = p.pos.z + b.vel.z / l * (i - 1.5) * 55 + (this.roll() - 0.5) * 60; this.crater(v3(x, groundHeight(x, z), z), K.blast); }
    const more = this.rules.allow - this.drops;
    this.log.push(`An Su-25 bombed position ${p.name}`);
    this.calls.push({ from: 'TROOPS', urgent: true, text: more >= 0 ? `Bombs on position ${p.name}! We are holding. ${more ? `We can stand ${count(more)} more` : 'We cannot take another one'}` : `Bombs on position ${p.name} again. We have to pull out` });
  }
  private quits(b: Rook, text: string) {
    if (b.state === 'home') return;
    b.state = 'home';
    this.turned++;
    this.log.push('An Su-25 gave up and turned for home');
    this.calls.push({ text, urgent: true, ...(this.flock.some(w => !w.hurt && !w.grounded) ? { from: 'TWO' as const } : {}) });
  }
  private crash(b: Rook, how: 'blast' | 'break' | 'engine') {
    if (b.gone) return;
    b.gone = 'shot';
    this.wreck(`rook${b.id}`, b.ours ? 'su25' : 'redsu25', b.frame, { pos: b.pos, vel: b.vel, bank: b.bank }, how, 22);
    if (b.ours) { this.phase = 'failed'; this.failure = 'You shot down one of our own Su-25s. Its pilot ejected in time'; return; }
    if (b.state === 'home' && !b.dropped) this.turned--;
    this.shot[b.credit]++;
    if (b.credit === 'wing') this.scored();
    this.log.push(`Su-25 shot down by ${{ gun: 'cannon', missile: 'missile', wing: 'your wingman', pair: 'an ally', post: 'air defence' }[b.credit]}`);
    this.news = 'Su-25 shot down';
  }
  private wound(h: Hit) {
    const b = this.rooks[h.target], f = b?.frame;
    if (!b || b.gone) return;
    b.credit = h.wing ? 'wing' : h.by;
    const att = fighterAttitude(b), off = inside(att, h.off ?? v3()), [low, high] = DUEL.shock, a = K.armour;
    const worse: Part[] = h.by === 'gun' ? f.round(off, inside(att, h.way ?? b.vel), DUEL.round * a.gun) : f.burst(off, DUEL.burst * a.burst, (low + this.roll() * (high - low)) * a.burst * 0.8);
    if (b.ours) {
      if (!this.own++) this.log.push('Hit one of our own aircraft');
      this.settle(b.id, 'Stop! That is ');
      if (f.lost || h.by === 'missile' && f.crippled) this.crash(b, 'blast');
      return;
    }
    if (f.lost) { this.crash(b, 'break'); return; }
    if (f.state('engine') === 2 && f.state('engine2') === 2) { this.crash(b, 'engine'); return; }
    if (f.fire === null && worse.some(p => (p === 'fuel' || p === 'engine' || p === 'engine2') && f.state(p) === 2) && this.roll() < 0.5) { f.fire = 0; b.doom = DUEL.burn[0] + this.roll() * (DUEL.burn[1] - DUEL.burn[0]); this.news = 'It is on fire'; }
    else if (worse.length) this.news = SEEN[worse[0]] ?? 'Good hits. It is well armoured and still flies';
    // It takes a lot: one dead part is not enough to send it home, unless it is an engine.
    const bad = f.fire !== null || f.faults.length > 2 || f.state('engine') === 2 || f.state('engine2') === 2 || f.state('left') === 2 || f.state('right') === 2 || f.state('fuselage') === 2;
    if (bad) this.quits(b, 'That one is badly hit. It has thrown its bombs away and is turning back');
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    this.at = s;
    this.muster(dt);
    this.second -= dt;
    const tick = this.second <= 0;
    if (tick) this.second = 1;
    for (const b of this.rooks) {
      if (b.gone) continue;
      if (tick) { b.been.push({ pos: { ...b.pos }, vel: { ...b.vel } }); if (b.been.length > 40) b.been.shift(); }
      this.fly(b, s, dt);
      if (b.gone) continue;
      this.stream(`rook${b.id}`, b.frame, b.pos, fighterAttitude(b), dt);
      if (b.frame.fire !== null && (b.frame.fire += dt) > b.doom) { this.crash(b, 'blast'); continue; }
      if (len(sub(b.pos, s.pos)) < 11) { this.stop(s, 'You collided with an Su-25'); return; }
      this.shoot(b, s, dt);
    }
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.2; this.sense(s); this.listen(); }
    this.radar.primary = this.selected;
    this.radar.step(s, this.rooks.map(b => b.gone ? null : { pos: b.pos, vel: b.vel, range: this.ranges[b.id], heat: this.ranges[b.id] < K.sky ? 0.5 : 0.85 }), dt);
    this.lure();
    // The seekers can only be pointed at something you have found yourself.
    for (const h of this.weapons.step(s, this.alive(), this.found(this.selected) ? this.selected : -1, dt)) this.wound(h);
    if (this.phase !== 'defend' && this.phase !== 'home') return;
    this.identify(s, dt);
    this.incoming(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    this.choose(s);
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    this.conclude();
  }
  /** Keep a sensible choice, without taking away what you picked or can see. */
  private choose(s: Flight) {
    const b = this.rooks[this.selected], open = this.flying(), here = !!b && open[b.id];
    if (!here) {
      this.picked = false;
      const mate = b && this.rooks.find(q => q.group === b.group && open[q.id]), to = this.phase === 'defend' && mate ? mate.id : this.best(s);
      if (to >= 0) this.select(to);
      return;
    }
    // One that flies home, or a mere report, gives way to one that is still dangerous and in sight.
    if (this.picked || this.chasing || this.found(b.id) && b.state !== 'home') return;
    const better = this.best(s), q = this.rooks[better];
    if (q && q !== b && (b.state === 'home' && q.state !== 'home' || !this.placed(b.id) && this.found(better) && q.group === b.group)) this.select(better);
  }
  private conclude() {
    if (this.phase !== 'defend') return;
    if (this.drops > this.rules.allow) { this.phase = 'failed'; this.failure = 'The troops were bombed too often and had to give up their positions'; return; }
    if (this.coming.length) return;
    // Nobody should wait long for the second pair, once the first is dealt with.
    if (this.pending) {
      if (this.rooks.every(b => b.ours || b.gone === 'later')) return;
      this.due.forEach((d, k) => { if (d > K.soon && this.rooks.some(b => b.group === k && !b.ours)) this.due[k] = K.soon; });
      return;
    }
    this.phase = 'home';
  }

  // ---- What the pilot is told ----
  /** The middle of the positions, where you wait for a report. */
  get front(): Vec3 { const n = this.positions.length, x = this.positions.reduce((a, p) => a + p.pos.x, 0) / n, z = this.positions.reduce((a, p) => a + p.pos.z, 0) / n; return v3(x, groundHeight(x, z) + 1200, z); }
  fix(s: Flight): Fix | null {
    const over = this.phase !== 'defend';
    if (over && this.phase !== 'home') return null;
    const i = this.selected, b = this.rooks[i], who = { name: this.title(i), side: this.sideOf(i) };
    if (b && !b.gone && who.side !== 'friend') {
      const t = this.radar.tracks[i];
      if (b.by === 'VISUAL' && this.found(i) && !s.onGround) return { source: 'VISUAL', ...who, pos: { ...b.pos }, vel: { ...b.vel } };
      if (t) return { source: sourceOf(t), ...who, pos: t.pos, vel: t.vel };
      if (this.found(i)) return { source: 'CAMERA', ...who, pos: { ...b.pos }, vel: { ...b.vel } };
      if (this.shared(i)) return { source: 'GROUND', ...who, pos: { ...b.pos }, vel: { ...b.vel } };
      const c = over ? null : this.circle(b.group);
      if (c) return { source: 'SEARCH', name: 'AREA', pos: c.pos, vel: v3() };
    }
    return over ? null : { source: 'FLY TO', name: 'FRONT', pos: this.front, vel: v3() };
  }
  others(_s: Flight): Other[] {
    return this.rooks.flatMap((b): Other[] => {
      const side = this.sideOf(b.id), friend = side === 'friend', who = { id: b.id, name: this.title(b.id), side };
      if (b.gone || b.id === this.selected && !friend && this.phase === 'defend') return [];
      return friend || this.placed(b.id) ? [{ ...who, ...(friend || !this.radar.tracks[b.id] ? { pos: b.pos, vel: b.vel } : this.radar.tracks[b.id]!) }] : [];
    });
  }
  /** Seconds until the next attack that anybody could work out from the reports, or null. */
  get soonest() { return this.called && this.coming.length ? Math.min(...this.coming.map(b => this.timeTo(b))) : null; }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const t = this.threat(s);
    if (t) return `Missile, ${said(t)}, ${(t.range / 1000).toFixed(1)} km. ${escape(t, 'Turn hard and drop flares (H)')}`;
    if (s.onGround) return '';
    const close = [...this.coming].sort((a, b) => this.timeTo(a) - this.timeTo(b))[0], left = close ? this.timeTo(close) : Infinity;
    return this.plight || (left < 45 ? `Position ${this.positions[close.goal].name} hears them coming: ${Math.ceil(left)} s` : '');
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `${this.drops ? 'The attack is over' : 'Nobody got through'}. Return home and land`;
    if (this.phase !== 'defend') return '';
    if (s.onGround && !s.flown) return 'Su-25s are expected low over the border. Take off and fly to the front (STEER). Reports come in on the way';
    if (!this.coming.length) return this.called && this.rooks.some(b => !b.ours && b.gone !== 'later') ? 'No more engines to be heard for now. Stay near the front' : 'Fly to the front and wait for a report. High up you see further, low down they stand out against the sky';
    const b = this.rooks[this.selected], more = this.rules.allow - this.drops, stand = more > 0 ? `The troops can stand ${count(more)} attack${more > 1 ? 's' : ''}` : 'The troops cannot stand another attack';
    const areas = this.circles.length, now = !b || b.gone ? 'Search the area' : this.found(b.id) ? this.sideOf(b.id) === 'unknown' ? 'Contact. Find out whose it is before you shoot' : 'Contact. Bring it down, or hit it until it turns back' : this.shared(b.id) ? 'Two has it in sight. Follow STEER' : 'Search the circle with radar, camera and eyes';
    return `${areas > 1 && !this.placed(this.selected) ? `${big(count(areas))} areas: Q changes, J sends Two` : now}\n${stand}`;
  }
  /** For the briefing: when they are over their target at the earliest. */
  get reaches() { return Math.min(...this.rooks.filter(b => !b.ours).map(b => Math.max(0, this.due[b.group]) + this.timeTo(b))); }
}
export const reachText = (m: Rooks) => clock(m.reaches);
