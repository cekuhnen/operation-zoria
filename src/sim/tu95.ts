import { Airframe, type Part, TU95, inside } from './airframe';
import { climbNeeded } from './bandit';
import { type Bomber, bomberAttitude, fromBomber } from './bomber';
import type { Reach } from './duel';
import { type Flight, axes } from './flight';
import type { Level } from './levels';
import { type Quat, type Vec3, clamp, len, norm, scale, v3 } from './math';
import { bearOutline, through } from './outline';
import { clearLine } from './radar';
import { groundHeight } from './terrain';
import { type Fate, Unit } from './unmanned';
import { type Bullet, GUN, type Hit } from './weapons';

const G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** The Tu-95 and what it carries, for one alone and for a formation. */
export const BEAR = {
  /** Metres from home: where the bomber is at the alarm, and where it begins to launch. */
  start: { cadet: 152000, pilot: 140000, veteran: 130000 } as Record<Level, number>, line: 45000,
  height: 5200, speed: 200,
  /** Its jammer: share of the usual range at which a radar missile can lock on it. */ jammer: 0.5,
  /** Share of its speed with none, one, two, three and four engines working. A damaged engine counts half. With only one left it comes down. */
  pace: [0.3, 0.45, 0.62, 0.82, 1],
  /** What one of your rounds does to the part it meets. A missile spreads `burst` over what is near and strains the fuselage by `shock`. A heat seeker goes for an engine: `hot` and `heat` are the same for it. */
  round: 0.045, /** Its long wings and body feel only this much of a round: one hole matters less there. */ frail: 0.6, burst: 0.35, shock: [0.2, 0.34], hot: 1.5, heat: [0.24, 0.38],
  /** A torn wing drags: its share of the speed while whole, damaged and failed. How far it then hangs to that side, how far it rolls to and fro with a damaged tail, both in radians, and how quickly it answers without hydraulics. */
  wing: [1, 0.94, 0.84], lean: [0, 0.07, 0.17], wander: [0, 0.1, 0.2], slack: [1, 0.6, 0.35],
  /** It loses fuel this much faster than a fighter, and turns back when so many kilograms are gone. */ leak: 3, spare: 2500,
  /** Holes that are drawn at most. */ marks: 120,
  /** Chance that a broken engine or tank burns, seconds a fire lasts, and how often it wins. */
  burn: 0.3, fire: 12, burns: 0.4,
  /** How near a missile must be before its flares can draw it away, and how likely that is. From ahead its engines are hidden, so flares work `ahead` times as well there. Chaff works less well against radar. */
  flares: { near: 1800, chance: { cadet: 0.2, pilot: 0.38, veteran: 0.6 } as Record<Level, number>, ahead: 2, radar: 0.6 },
  /** How large the burst is where it gives way: at a torn wing or tail, at its last engine, or when a fire reaches a tank. The first two are larger with the warhead of a missile. */
  bang: { break: 9, engine: 4, blast: 15 }, warhead: { break: 24, engine: 10, blast: 15 },
  /** The tail gun: how far it reaches, how far to the side it can point in radians, the least and most seconds its gunner needs to find you, seconds until you are lost again, and its bursts. */
  gun: { range: 1400, cone: 0.6, find: [1, 2], lose: 1, burst: 0.5, rest: 1.8, perSecond: 26, life: 1.6, aim: { cadet: 0.024, pilot: 0.015, veteran: 0.01 } as Record<Level, number> },
  /** Cruise missiles: how many, seconds between two of them, metres a second, and height above the ground or sea. */
  cruise: { count: 4, gap: { cadet: 20, pilot: 16, veteran: 13 } as Record<Level, number>, speed: 195, height: 90, seen: 45000 },
  /** The fighter that stays with the bomber turns on you when you are this near to it, or to the bomber. */
  guard: { you: 11000, bear: 13000 },
  /** The other one is sent to meet you when you are this near to the bomber, if it knows where you are: your radar gives you away. */ meet: 60000,
  /** Their job is the bomber: after `keen` seconds with you, further than `far` metres from it, they go back and leave you alone for `rest` seconds. */
  leash: { keen: 30, far: 14000, rest: 20 },
  /** After a shot at a fighter it stays your target within this range. */ stay: 12000,
  /** Radar missiles of the fighters, for whoever comes straight at the bomber. */
  far: { each: { cadet: 1, pilot: 1, veteran: 2 } as Record<Level, number>, min: 5000, max: { cadet: 11000, pilot: 14000, veteran: 16000 } as Record<Level, number>, cone: 0.5, aim: 2.5, gap: { cadet: 45, pilot: 22, veteran: 15 } as Record<Level, number> } as Reach,
  /** Beside the airfield: what the cruise missiles are sent at. */ goal: { x: 420, z: 300 },
};
const R = BEAR;
export const ENGINES = ['engine', 'engine2', 'engine3', 'engine4'] as const satisfies Part[];
/** What you can see from outside after hits. */
export const SEEN: Partial<Record<Part, string>> = {
  left: 'Hits on its left wing', right: 'Hits on its right wing', fuel: 'Hits. It is losing fuel', fuselage: 'Hits on the fuselage', tail: 'Hits on the tail', guns: 'Hits on the tail gun', radar: 'Hits on the nose', hydraulics: 'Good hits', electrics: 'Hits behind the cockpit',
};

/** Engines that still turn. */
export const running = (f: Airframe) => ENGINES.filter(e => f.state(e) < 2).length;
/** Share of its speed with the engines it has left. A damaged one counts half. */
export function pace(f: Airframe) {
  const turning = ENGINES.reduce((n, e) => n + [1, 0.5, 0][f.state(e)], 0), low = Math.floor(turning);
  return R.pace[low] + ((R.pace[low + 1] ?? 1) - R.pace[low]) * (turning - low);
}
/** A new one, and its outline for as long as it flies. */
export const airframe = () => new Airframe(TU95, R.leak);
export const outlineOf = (b: Bomber) => bearOutline(() => bomberAttitude(b));
/** What its damage does to the way it flies. */
export function handle(b: Bomber, f: Airframe) {
  const left = f.state('left'), right = f.state('right'), tail = f.state('tail'), oil = f.state('hydraulics');
  b.wantSpeed = R.speed * pace(f) * R.wing[Math.max(left, right)];
  if (left || right || tail || oil) b.hurt = { lean: R.lean[right] - R.lean[left], wander: R.wander[tail], slack: R.slack[oil], time: b.hurt?.time ?? 0 };
}
/** Where it gives way as it goes down, and how large the burst there is. A cannon shell is small: a wing or the tail lets go, but the whole aircraft does not blow up. */
export function giving(f: Airframe, att: Quat, pos: Vec3, how: 'blast' | 'break' | 'engine', by: Hit['by']) {
  const part = how === 'break' ? f.lost : f.burning ?? [...ENGINES].sort((a, b) => f.condition(a) - f.condition(b))[0];
  const [x, y, z] = part === 'left' ? [-15, -0.3, -5] : part === 'right' ? [15, -0.3, -5] : part === 'fuselage' ? [0, 0, -11.5] : TU95.find(s => s.part === part)?.at ?? [0, 0, 0], { right, up, fwd } = axes(att);
  return { pos: add(pos, add(add(scale(right, x), scale(up, y)), scale(fwd, z))), size: (by === 'gun' ? R.bang : R.warhead)[how] };
}
/** One hit on it. `k`, from 0 to 1, is how hard a missile strains it. Returns the parts that got worse. */
export function batter(f: Airframe, att: Quat, vel: Vec3, h: Hit, k: number): Part[] {
  let off = inside(att, h.off ?? v3());
  if (h.by === 'gun') {
    const way = inside(att, h.way ?? vel), met = through(off, way, p => f.condition(p) <= 0);
    if (!met) return f.round(off, way, R.round);
    f.marks.push({ at: met.at, way: norm(way) });
    if (f.marks.length > R.marks) f.marks.shift();
    return f.pierce(met.parts, R.round, R.frail);
  }
  const hot = h.kind !== 'rdr', [low, high] = hot ? R.heat : R.shock;
  if (hot) {
    // It flies into the hot exhaust of the nearest engine that still runs.
    const spot = TU95.filter(s => ENGINES.includes(s.part as typeof ENGINES[number]) && f.state(s.part) < 2).sort((p, q) => Math.abs(p.at[0] - off.x) - Math.abs(q.at[0] - off.x))[0];
    if (spot) off = v3(spot.at[0], spot.at[1], spot.at[2] - 1.5);
  }
  return f.burst(off, hot ? R.hot : R.burst, low + k * (high - low));
}

/** The gun in its tail. */
export class TailGun {
  /** Times it has fired. */
  bursts = 0;
  private burst = 0;
  private owed = 0;
  private next = 0;
  /** When its gunner last saw you, and has found you well enough to fire. */
  private seen = -Infinity;
  private ready = 0;
  private error = v3();
  /** You are within its reach, and it still works. */
  covers(b: { body: Bomber; frame: Airframe; gone: string }, s: Flight) {
    if (b.gone || s.onGround || b.frame.state('guns') === 2) return false;
    const p = fromBomber(b.body, s.pos), d = Math.hypot(p.ahead, p.right, p.above);
    return d < R.gun.range && Math.acos(clamp(-(p.ahead + 23) / (Math.hypot(p.ahead + 23, p.right, p.above) || 1), -1, 1)) < R.gun.cone;
  }
  step(b: { body: Bomber; pos: Vec3; vel: Vec3; frame: Airframe; gone: string }, s: Flight, o: { time: number; level: Level; roll(): number; bullets: Bullet[] }, dt: number) {
    const k = R.gun, sees = this.covers(b, s) && clearLine(b.pos, s.pos);
    if (sees) {
      if (o.time - this.seen > k.lose) this.ready = o.time + k.find[0] + o.roll() * (k.find[1] - k.find[0]);
      this.seen = o.time;
    }
    if (sees && this.burst <= 0 && o.time > this.next && o.time >= this.ready) {
      const e = k.aim[o.level] * 1.2;
      this.burst = k.burst;
      this.next = o.time + k.burst + k.rest * (0.8 + o.roll() * 0.6) * (b.frame.state('guns') ? 2 : 1);
      this.error = v3((o.roll() - 0.5) * e, (o.roll() - 0.5) * e, (o.roll() - 0.5) * e);
      this.bursts++;
    }
    if (this.burst <= 0 || b.gone) return;
    this.burst -= dt;
    this.owed += dt * k.perSecond;
    const from = add(b.pos, scale(axes(bomberAttitude(b.body)).fwd, -24)), to = sub(s.pos, from), t = len(to) / GUN.speed;
    const lead = norm(add(add(to, scale(sub(s.vel, b.vel), t)), v3(0, G / 2 * t * t, 0)));
    for (; this.owed >= 1; this.owed--) {
      const e = k.aim[o.level], dir = norm(add(add(lead, this.error), v3((o.roll() - 0.5) * e, (o.roll() - 0.5) * e, (o.roll() - 0.5) * e)));
      o.bullets.push({ pos: { ...from }, vel: add(b.vel, scale(dir, GUN.speed)), age: 0, life: k.life });
    }
  }
}

/** How something unmanned flies: metres a second, metres above the ground, and the steepest it goes down and up, in metres a second. */
export interface Track { speed: number; height: number; down: number; up: number }
export const CRUISING: Track = { speed: R.cruise.speed, height: R.cruise.height, down: 45, up: 90 };
/** Low over the ground and straight at its goal. Returns how it ends, if it does, and how far it still has to go. */
export function skim(c: { pos: Vec3; vel: Vec3; unit: Unit }, goal: { x: number; z: number }, k: Track, dt: number): { end: Fate; left: number } {
  const dx = goal.x - c.pos.x, dz = goal.z - c.pos.z, d = Math.hypot(dx, dz) || 1, v = k.speed * c.unit.pace, end = c.unit.step(dt);
  if (end) return { end, left: d };
  const floor = Math.max(0, groundHeight(c.pos.x, c.pos.z)), way = v3(dx / d * v, 0, dz / d * v);
  // `climbNeeded` keeps 250 m; this flies lower.
  const need = climbNeeded(add(c.pos, v3(0, 250 - k.height, 0)), way), want = d < 1500 ? (groundHeight(goal.x, goal.z) + 5 - c.pos.y) / (d / v) : clamp(need, -k.down, k.up);
  c.vel = v3(way.x, c.vel.y + clamp(want - c.vel.y, -45 * dt, 60 * dt), way.z);
  c.pos = add(c.pos, scale(c.vel, dt));
  c.pos.y = Math.max(c.pos.y, floor + 12);
  return { end, left: d };
}
