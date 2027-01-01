import { Airframe, inside } from './airframe';
import { type Flight, axes } from './flight';
import { burden } from './burden';
import { type Loadout, RAILS, type Rails, STORES, type Store, copyLoad, loadout, seat } from './loadout';
import { type Vec3, clamp, cross, dot, len, norm, rotate, scale, v3 } from './math';
import { behind } from './lens';
import { type Track, clearLine } from './radar';
import { type Meeting, type Solid, beside, meet as wall, turned, unturned } from './solid';
import { type Outline, type Place, clearance, outside, touch as skin } from './outline';
import { groundHeight, hash2 } from './terrain';
import { TOSS, type Throw, nudge, throwAt } from './toss';
import { Unit } from './unmanned';

const G = 9.81, DEG = 180 / Math.PI;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

export const GUN = { rounds: 120, perSecond: 28, speed: 1025, life: 1.8, range: 1300, spread: 0.0025, assist: 1.5 / DEG, bend: 0.5, reach: 3.5 };
/** Where the muzzle of a Gripen's cannon is, seen from the middle of the jet: low on the left side, just ahead of the air intake. */
export const MUZZLE = v3(-0.55, -1.0, -3.45);
/** On a large aircraft the help goes for the part you point at. In metres beside it: how near your aim must be to choose a part, how near its middle while the trigger is already held, and from where on nothing is chosen any more. Another part takes over once it is this share of the distance away. `reach`: how near is a hit. */
export const SPOT = { near: 9, middle: 5, far: 15, swap: 0.35, reach: 6 };
/** Gun aiming help: rounds within `assist` radians of the lead mark lose the part `bend` of their error. */
export interface Help { assist: number; bend: number;
  /** Holding the trigger brings the nose onto an aircraft: how far off the mark that begins, in radians, and how much of the stick it takes. */ steer?: { reach: number; hand: number } }
/** The player has switched aim assist off: nothing steers, and rounds and thrown bombs go where they are pointed. */
const NO_HELP: Help = { assist: 0, bend: 0 };
/** What a round leaves where it strikes can be seen for `life` seconds. Rounds that found nothing fly on until they are `fall` seconds old, slowed down by the air: they hurt nobody any more, but they do come down. */
export const IMPACT = { life: 4, fall: 4.5, slow: 0.35 };
export const MISSILE = { min: 400, max: 8000, cone: 25 / DEG, lockTime: 1.2, burn: 2.6, push: 270, drag: 45, top: 900, turn: 340, life: 16, fuse: 9 };
/** On a large aircraft with a true outline a missile does not fly at the middle. `find`: metres from which it tells one part from another. A radar missile goes off this `near` to any skin and throws fragments from there; a heat seeker flies on to the exhaust, until it is this close (`hot`). One that passes by goes off where it was nearest, within the usual `fuse`. `size`: how large the burst is drawn. */
export const HOMING = { find: 2500, near: 3.5, hot: 1.5, size: 8 };

export interface Target { pos: Vec3; vel: Vec3; /** How its velocity changes, m/s², if that is known. Without it, it is taken to fly straight on. */ acc?: Vec3; /** How near a round must pass to hit; larger aircraft are easier. */ reach?: number;
  /** Its true outline, for what is too large or too tall for a ball around its middle. */ solid?: Solid; /** The same for a large aircraft, which also banks. */ outline?: Outline;
  /** What it is, if not an aircraft. */ is?: 'ground' | 'ship'; /** Its radar can be hunted. */ emits?: boolean; /** Share of the usual radar range at which something small shows up. */ faint?: number }
export interface Bullet extends Target { age: number; /** Seconds before it is gone, if not the usual. */ life?: number; /** Which wingman fired it: the number of that jet. Without it, it is yours. */ mate?: number; /** Fired on another computer, which decides what it hits. Here it is only seen. */ far?: true }
/** Where a round struck the ground, the sea or something standing there, and how fast it came. */
export interface Impact { pos: Vec3; vel: Vec3; age: number; /** It struck a vehicle or a ship. */ metal?: boolean; /** It struck a building. */ stone?: boolean; /** It struck an aircraft that flies on this fast, and the flash goes with it. */ drift?: Vec3; /** Drawn this much smaller on something small, 1 at most. */ scale?: number }
/** A hole that a round made in a wall that stands still. `of` is what it belongs to. */
export interface Hole { pos: Vec3; normal: Vec3; of: object; size: number }
/** The oldest holes go first. */
const HOLES = 240;
/** What a round meets that is not a target. `hit` tells it. */
export interface Struck { of: object; metal?: boolean; /** Too uneven to paint a hole on. */ rough?: boolean; hit?: (at: Vec3) => void }
/** Things that stand around and stop rounds. */
export interface Scenery { meet(from: Vec3, to: Vec3): (Meeting & Struck) | null; /** Something exploded here. */ blast?(pos: Vec3, size: number): void }
/** What sets one enemy missile apart: how hard it turns, how much it hurts, and whether it follows the heat of your engine or a radar. */
export interface Own { turn: number; hurt: number; heat: boolean; /** Its motor, if not the usual one. */ by?: Seeker }
export interface Missile extends Target { /** Fired on another computer, which decides what it hits. Here it is only seen, and can be evaded. */ far?: true; id: number; age: number; target: number; spent: boolean; /** It ended because it had no speed left. */ tired?: boolean; kind?: Store; /** Fired by your wingman. */ wing?: boolean; /** Which wingman: the number of that jet. */ mate?: number; /** Fired by an ally from another airfield. */ pair?: boolean; /** The name of that ally's group. */ squad?: string; /** Fired by your own air defence on the ground. */ post?: boolean; /** Where it left the ground or a deck, if it did: a cloud of smoke stays there, and its trail hangs longer. */ from?: Vec3; /** An enemy missile that is not the usual one of the mission. */ own?: Own; /** Where a rocket pointed as it left: its motor pushes that way. */ aim?: Vec3; /** The part of a large aircraft that it flies at. */ seeks?: Place; /** It went off beside a large aircraft. */ burst?: true; trail: { pos: Vec3; age: number; /** Seconds before it is gone, if not the usual. */ life?: number; /** Thin exhaust instead of booster smoke. */ faint?: boolean; /** Metres along the trail. */ far?: number }[] }
/** How each weapon finds and reaches its target. Bombs have no motor: `glide` is how far they travel for each metre of height. */
export interface Seeker {
  /** With the helmet sight: how far from the nose this seeker settles on what the pilot looks at, in radians. */ aside?: number;
  label: string; min: number; max: number; loft: number; cone: number; lockTime: number; turn: number;
  burn: number; push: number; drag: number; top: number; life: number;
  hits: 'air' | 'ground' | 'radar' | 'ship'; glide?: number; free?: boolean; skim?: boolean;
  /** Flies where it is pointed: a motor for a moment, then only speed. Fired one after the other while the launch key is held. */ rocket?: boolean;
  /** Size of its splash, compared with a plain bomb. */ wide?: number;
  /** Damage compared with one ground missile. */ power: number; blast: number;
  /** It flies on its speed once the motor is out: air, turns and climbs use it up. Holds its speed for `cruise` seconds after the start, if it has a second, weaker motor. */ energy?: { cruise: number };
}
/** How a missile loses speed. `at` and `height`: where the seeker's `drag` is true. `turn`: metres a second lost for each one turned. Below `slow` it has had it; below `firm` its fins bite less. */
export const ENERGY = { at: 600, height: 3000, thin: 9000, turn: 0.22, slow: 280, firm: 480,
  /** A pilot who runs: seconds for turning right round, and at least this fast. */ about: 8, run: 300,
  /** What is left of the calculated range after small corrections on the way. */ sure: 0.88 };
/** A missile leaves the jet `off` m/s faster than it, flies straight until it is `ahead` metres in front, clear of the nose, and then takes `ease` seconds to turn as hard as it can. */
export const LEAVE = { off: 25, ahead: 30, ease: 0.25 };
/** Seconds that a missile flies straight after launch: a weaker motor needs longer to get clear. */
export const straight = (by: Seeker) => by.push > 0 ? (Math.sqrt(LEAVE.off ** 2 + 2 * by.push * LEAVE.ahead) - LEAVE.off) / by.push : 0;
/** The helmet sight. `aside`: how far from the nose a heat seeker follows the pilot's eyes. `look`: how near the cross the target must be while it settles. `pick`: how near for choosing it: about what the pilot sees at once, because the views to the side look down a little and a target at your height is well above the cross. Radians. */
export const HELMET = { aside: 60 / DEG, look: 12 / DEG, pick: 35 / DEG };
const motor = { burn: MISSILE.burn, push: MISSILE.push, drag: MISSILE.drag, top: MISSILE.top, life: MISSILE.life, turn: MISSILE.turn, cone: MISSILE.cone, lockTime: MISSILE.lockTime, power: 1, blast: 0 };
const bomb = { min: 0, max: 20000, loft: 0, cone: 70 / DEG, lockTime: 0.8, turn: 60, burn: 0, push: 0, drag: 0, top: 320, life: 200, hits: 'ground' as const };
export const SEEKERS: Record<Store, Seeker> = {
  ir: { ...motor, aside: HELMET.aside, label: 'IR', min: MISSILE.min, max: MISSILE.max, loft: 0, life: 45, hits: 'air', energy: { cruise: 0 } },
  // A ramjet pushes it for much of the way.
  rdr: { ...motor, label: 'RDR', min: 2000, max: 30000, loft: 0.03, cone: 45 / DEG, lockTime: 2, turn: 240, burn: 4.5, push: 185, drag: 25, top: 1100, life: 90, hits: 'air', energy: { cruise: 12 } },
  ag: { ...motor, label: 'AG', min: 900, max: 6000, loft: 0.13, hits: 'ground' },
  arm: { ...motor, label: 'ARM', min: 1500, max: 16000, loft: 0.13, cone: 60 / DEG, lockTime: 1, burn: 6, push: 130, drag: 20, life: 40, hits: 'radar' },
  gbu: { ...bomb, label: 'GBU', glide: 1.6, drag: 10, power: 1.6, blast: 42 },
  sdb: { ...bomb, label: 'SDB', glide: 6, drag: 21, power: 0.5, blast: 22, wide: 0.4 },
  mk: { ...bomb, label: 'MK', glide: 0, free: true, lockTime: 0, power: 1.6, blast: 42 },
  ffar: { ...motor, label: 'FFAR', min: 0, max: 4000, loft: 0, lockTime: 0, turn: 0, burn: 2.4, push: 470, drag: 70, top: 1400, life: 9, hits: 'ground', free: true, rocket: true, power: 0.35, blast: 9, wide: 0.15 },
  asm: { ...motor, label: 'ASM', min: 3000, max: 25000, loft: 0, cone: 45 / DEG, lockTime: 1.5, turn: 90, burn: 200, push: 40, top: 280, life: 110, hits: 'ship', skim: true, power: 2, blast: 40 },
};
/** An anti-ship missile's flight: it falls clear, flies almost level in front of you until its booster is out at `boost`, and only then comes down. The nose hides everything more than about 6 degrees below you.
 * `gentle` and `steep` are metres down for each one forward, the second from `later` seconds on. It is down at the waves `level` metres before the ship. `height`: over the waves.
 * `smoke`, `haze`: seconds that the booster's smoke and the thin exhaust last. */
export const SKIM = { drop: 0.4, fall: 4, boost: 5, gentle: 0.005, steep: 0.14, later: 14, level: 1500, height: 14, smoke: 9, haze: 1.6 };
/** Rockets a second while the key is held, how far they scatter in radians, what is left of one against a tank's armour, and how many seconds their smoke stays. */
export const ROCKETS = { perSecond: 11, spread: 0.005, tank: 0.25, smoke: 4.5 };
/** Seconds that a missile's smoke hangs in the air, and what little it leaves once the motor is out. */
export const TRAIL = { smoke: 5, haze: 2 };
/** The same for a missile fired from the ground, whose smoke shows you where it came from and where it is. `low`: metres above the ground that still count as fired from there. */
export const LAUNCHED = { smoke: 14, haze: 6, low: 8 };
export const AIR = SEEKERS.ir, GROUND = SEEKERS.ag;
/** What an air defence radar guides: a bigger motor than a heat seeker's. */
export const SAM: Seeker = { ...SEEKERS.ir, label: 'SAM', burn: 4, push: 185, drag: 32, top: 850 };
/** The long-range missile of a MiG-31. The radar of the jet that fired it guides it all the way, so it is blind as soon as that jet turns away. */
export const LONG: Seeker = { ...SEEKERS.rdr, label: 'LONG', max: 60000, turn: 150, burn: 7, push: 150, drag: 20, top: 1250, life: 110, energy: { cruise: 9 } };
/** A plain bomb destroys what it lands beside, and damages what stands a little further away. */
export const SPLASH = { full: 28, half: 55 };
/** Metres from the selected target within which a plain bomb still counts as aimed at it. */
const ASTRAY = 500;
/** Radar missiles need your radar until they are this close and see the target themselves. */
export const ACTIVE = 8000;
/** Which weapon to offer first for a target. */
const LIKES: Record<'ground' | 'radar' | 'ship', Store[]> = { ground: ['ag', 'gbu', 'sdb', 'mk', 'ffar'], radar: ['arm', 'ag', 'gbu', 'sdb', 'mk', 'ffar'], ship: ['asm', 'ag', 'gbu', 'sdb', 'mk', 'ffar'] };
export interface Hit { target: number; by: 'gun' | 'missile'; kind?: Store; /** Share of the damage, for a bomb that lands beside it. */ part?: number; wing?: boolean; /** Which wingman. */ mate?: number; pair?: boolean; squad?: string; post?: boolean; pos: Vec3; /** Where it passed the target's middle, and the way it was going past it. */ off?: Vec3; way?: Vec3 }

/** Damage of a missile, bomb or rocket. Even a small bomb is enough for a `soft` target, but a single rocket is not. */
export function force(h: Hit, soft = true) {
  const k = h.kind && SEEKERS[h.kind], power = k ? k.power : 1;
  return (soft && !k?.rocket ? Math.max(1, power) : power) * (h.part ?? 1);
}

/** Closest distance between two points over the last step, both moving in straight lines. */
export const closestPass = (a: Target, b: Target, dt: number) => len(passing(a, b, dt));
/** Where `a` was, seen from `b`, when they were closest during the last step. */
export function passing(a: Target, b: Target, dt: number) {
  const p = sub(a.pos, b.pos), v = sub(a.vel, b.vel), vv = dot(v, v);
  const t = vv > 0 ? clamp(-dot(p, v) / vv, -dt, 0) : 0;
  return add(p, scale(v, t));
}

/** The parts of an aircraft, if it is known what it is made of. */
function madeOf(t: Target) {
  const { frame, unit, body } = t as Target & { frame?: unknown; unit?: unknown; body?: unknown };
  return [frame, unit, body].find(p => p instanceof Airframe) as Airframe | undefined;
}
/** Where a round is seen to strike an aircraft made of parts, from its middle. `off` and `way` as in a hit. Null if it is not known what it is made of. */
export function glance(t: Target, off: Vec3, way: Vec3): { at: Vec3; scale: number } | null {
  const { bank = 0, up: top } = t as Target & { bank?: number; up?: Vec3 }, made = madeOf(t);
  if (!made || len(t.vel) < 1) return null;
  // It flies where its nose points, near enough for a flash.
  const fwd = norm(t.vel), level = norm(cross(fwd, v3(0, 1, 0))), high = cross(level, fwd), right = top ? norm(cross(fwd, top)) : sub(scale(level, Math.cos(bank)), scale(high, Math.sin(bank))), up = cross(right, fwd);
  const seen = (p: Vec3) => v3(dot(p, right), dot(p, up), dot(p, fwd)), at = made.skin(seen(off), seen(way));
  return at && { at: add(add(scale(right, at.x), scale(up, at.y)), scale(fwd, at.z)), scale: clamp(made.far / 7, 0.35, 1) };
}

/** Where on its way during the last step a round met this target's outline: the share of the step, and the way the wall faces. */
export function struck(a: Target, t: Target, dt: number): Meeting | null {
  if (!t.solid && !t.outline) return null;
  const to = sub(a.pos, t.pos), from = sub(to, scale(sub(a.vel, t.vel), dt));
  if (t.outline) { const m = skin(from, to, t.outline); return m && { k: m.k, normal: outside(t.outline.att(), m.normal) }; }
  return wall(from, to, t.solid!);
}
/** Where a round went into the ground or the sea on its way from one point to the next, if it did. */
export function landing(from: Vec3, to: Vec3): Vec3 | null {
  if (to.y >= groundHeight(to.x, to.z)) return null;
  // In one step a round flies up to 20 m, so look for the exact place.
  const at = (k: number) => add(from, scale(sub(to, from), k));
  let above = 0, below = 1;
  for (let i = 0; i < 8; i++) { const k = (above + below) / 2, p = at(k); if (p.y < groundHeight(p.x, p.z)) below = k; else above = k; }
  const p = at(below);
  return v3(p.x, groundHeight(p.x, p.z), p.z);
}
/** Marks fade, one step at a time. */
export function fade(marks: Impact[], dt: number) { for (const m of marks) { m.age += dt; if (m.drift) m.pos = add(m.pos, scale(m.drift, dt)); } keep(marks, m => m.age < IMPACT.life); }

/** How far a target moves in this time if it holds its turn: along an arc, not a parabola, or a hard turn would come out too wide. */
export function travel(t: Target, time: number): Vec3 {
  const v = len(t.vel);
  if (!t.acc || v < 1) return scale(t.vel, time);
  const along = scale(t.vel, 1 / v), push = dot(t.acc, along), side = sub(t.acc, scale(along, push)), pull = len(side), rate = pull / v, way = v * time + push * time * time / 2;
  if (rate * time < 1e-4) return scale(along, way);
  const a = rate * time, r = way / a;
  return add(scale(along, r * Math.sin(a)), scale(side, r * (1 - Math.cos(a)) / pull));
}
/** Where to aim for a round that reaches the target after this time, seen from the muzzle: its movement less yours, and the drop of the round. */
function meet(s: Flight, t: Target, time: number): Vec3 {
  const p = sub(add(sub(t.pos, muzzle(s)), travel(t, time)), scale(s.vel, time));
  return v3(p.x, p.y + 0.5 * G * time * time, p.z);
}
/** Seconds until a round fired now meets the target. */
function flightTime(s: Flight, t: Target) {
  const p = sub(t.pos, muzzle(s));
  let time = len(p) / GUN.speed;
  for (let i = 0; i < 4; i++) time = len(add(p, sub(travel(t, time), scale(s.vel, time)))) / GUN.speed;
  return time;
}
/** Direction to point the nose so that a round fired now meets the target. */
export const leadDirection = (s: Flight, t: Target): Vec3 => norm(meet(s, t, flightTime(s, t)));
/** The target's way until a round fired now meets it, as directions from your gun. It starts at the target and ends at the lead mark. */
export function leadPath(s: Flight, t: Target, steps = 16): Vec3[] {
  const time = flightTime(s, t);
  return Array.from({ length: steps + 1 }, (_, i) => norm(meet(s, t, time * i / steps)));
}
/** The gunsight measures a target's turn from how its velocity changes: `settle` seconds to steady the reading, and never more than `most`, m/s². */
export const TURNING = { settle: 0.12, most: 12 * G };
export const muzzle = (s: Pick<Flight, 'pos' | 'att'>) => add(s.pos, rotate(s.att, MUZZLE));

/** How dense the air is, compared with the height the numbers are for. */
const air = (height: number) => Math.exp((ENERGY.height - Math.max(0, height)) / ENERGY.thin);
/** Metres a second lost to the air in a second. */
const loss = (by: Seeker, speed: number, height: number) => by.drag * (speed / ENERGY.at) ** 2 * air(height);
/** Speed after one step of straight flight. */
function pushed(by: Seeker, speed: number, age: number, height: number, dt: number) {
  const change = age < by.burn ? by.push : by.energy && age < by.energy.cruise ? 0 : -(by.energy ? loss(by, speed, height) : by.drag);
  return clamp(speed + change * dt, 60, by.top);
}
/** From how far a missile that flies at `speed` now still catches something, in metres. `away` is how fast that something moves away from it at each moment. */
export function carries(by: Seeker, speed: number, age: number, from: number, to: number, away: (time: number) => number) {
  const dt = 0.1, start = age;
  let gone = 0, fled = 0, best = 0;
  for (; age < by.life; age += dt) {
    const v = away(age - start), h = from + (to - from) * Math.min(1, gone / 12000);
    speed = pushed(by, speed, age, h, dt);
    gone += speed * dt; fled += v * dt;
    best = Math.max(best, gone - fled);
    if (age > Math.max(by.burn, by.energy?.cruise ?? 0) && (speed < ENERGY.slow || speed < v)) break;
  }
  return best * ENERGY.sure;
}
/** Large aircraft, drones and cruise missiles cannot run: they are at their best speed already. */
export const steady = (t: Target) => !!t.outline || madeOf(t) instanceof Unit;
/** Bombers and cruise missiles fly on almost straight, so a heat seeker has nothing over a radar missile until very near. Slow drones are not worth one. */
const straightOn = (t: Target) => { const made = madeOf(t); return !!t.outline || made instanceof Unit && made.what === 'cruise'; };
/** Changing from the radar missile to the heat seeker by itself: seconds without a radar track until that one counts as useless, and how much further away the target must get again before the choice goes back. */
export const SWAP = { blind: 2.6, back: 1.3 };
/** Somebody who turns right round and runs, seen from the missile. `now` is how fast it moves away at present. `best`: it cannot go faster than it does. */
export function running(now: number, speed: number, best = false) {
  // Slow things have nowhere to run.
  const most = best || speed < 120 ? speed : Math.max(speed, ENERGY.run), turn = ENERGY.about * clamp((1 - now / Math.max(speed, 1)) / 2, 0, 1);
  return (time: number) => time >= turn ? most : now + (most - now) * time / turn;
}

/** One step of a heat seeker. Returns false once it is used up and only its smoke is left. */
export function flyMissile(m: Missile, t: Target | null, turn: number, dt: number, by: Seeker = AIR) {
  m.age += dt;
  for (const p of m.trail) p.age += dt;
  keep(m.trail, p => p.age < (p.life ?? 3));
  if (m.age > by.life || m.pos.y < groundHeight(m.pos.x, m.pos.z)) m.spent = true;
  if (m.spent) return false;
  if (by.glide !== undefined) { fallBomb(m, t, by, dt); return true; }
  if ((!by.skim || m.age > SKIM.drop) && Math.floor(m.age * 20) !== Math.floor((m.age - dt) * 20)) {
    const faint = m.age > (by.skim ? SKIM.boost : by.burn), [smoke, haze] = by.skim ? [SKIM.smoke, SKIM.haze] : m.from ? [LAUNCHED.smoke, LAUNCHED.haze] : [TRAIL.smoke, TRAIL.haze], p = m.trail.at(-1);
    m.trail.push({ pos: { ...m.pos }, age: 0, life: faint ? haze : smoke, faint, far: p ? (p.far ?? 0) + len(sub(m.pos, p.pos)) : 0 });
  }
  let speed = len(m.vel), dir = scale(m.vel, 1 / speed);
  const lit = m.age < by.burn, coasts = !!by.energy && !lit;
  if (t) {
    const p = sub(t.pos, m.pos), time = len(p) / Math.max(speed, 300);
    const want = norm(add(p, scale(t.vel, time))), angle = Math.acos(clamp(dot(want, dir), -1, 1));
    // Limited turning: a target far off the nose can still escape.
    const most = turn * clamp((m.age - straight(by)) / LEAVE.ease, 0, 1) * (coasts ? Math.min(1, (speed / ENERGY.firm) ** 2) : 1) / speed * dt;
    if (angle > 1e-6 && most > 0) {
      dir = norm(add(scale(dir, 1 - Math.min(1, most / angle)), scale(want, Math.min(1, most / angle))));
      if (coasts) speed -= Math.min(angle, most) * speed * ENERGY.turn;
    }
  }
  speed = pushed(by, speed, m.age, m.pos.y, dt);
  if (coasts) {
    speed = Math.max(60, speed - G * dir.y * dt);
    // Too slow to steer or to hurt anybody: it destroys itself.
    if (speed < ENERGY.slow && m.age > by.energy!.cruise) { m.spent = m.tired = true; return false; }
  }
  m.vel = scale(dir, speed);
  m.pos = add(m.pos, scale(m.vel, dt));
  return true;
}

/** One step of a bomb. A guided one steers towards the target, but never flatter than its wings allow. Gravity pulls it along its path and the air holds it back, more the faster it is: open wings brake a small bomb much more than a slim one without. */
export function fallBomb(m: Pick<Missile, 'pos' | 'vel' | 'age'>, t: Target | null, by: Seeker, dt: number) {
  if (by.free || !t) {
    const slow = Math.exp(-0.04 * dt);
    m.vel = v3(m.vel.x * slow, m.vel.y - G * dt, m.vel.z * slow);
  } else {
    const p = sub(t.pos, m.pos), d = len(p), speed = len(m.vel), flat = Math.hypot(p.x, p.z) || 1, time = d / speed;
    const lead = add(p, scale(t.vel, time)), l = Math.hypot(lead.x, lead.z) || 1;
    // It noses over from level flight to its best glide in about three seconds.
    const best = -Math.min(1, m.age / 3) / by.glide!, slope = Math.min(best, flat < 60 ? -20 : lead.y / l);
    const want = norm(v3(lead.x / l, slope, lead.z / l)), dir = scale(m.vel, 1 / speed), angle = Math.acos(clamp(dot(want, dir), -1, 1)), k = Math.min(1, by.turn / speed * dt / Math.max(angle, 1e-6));
    const next = norm(add(scale(dir, 1 - k), scale(want, k)));
    m.vel = scale(next, clamp(speed + (-next.y * G - loss(by, speed, m.pos.y)) * dt, 30, by.top));
  }
  m.pos = add(m.pos, scale(m.vel, dt));
}
/** Where a plain bomb would land if dropped now. */
export function bombMark(s: Flight): Vec3 | null {
  if (s.onGround) return null;
  const b = { pos: v3(s.pos.x, s.pos.y - 1.5, s.pos.z), vel: { ...s.vel }, age: 0 };
  for (let i = 0; i < 900; i++) { fallBomb(b, null, SEEKERS.mk, 0.05); if (b.pos.y <= groundHeight(b.pos.x, b.pos.z)) return b.pos; }
  return null;
}
/** One step of a rocket. It spins and so keeps pointing where the nose of the jet pointed: the motor does not push it along with its own sinking. */
function flyRocket(m: Pick<Missile, 'pos' | 'vel' | 'age' | 'aim'>, by: Seeker, dt: number) {
  m.age += dt;
  const pushed = m.age < by.burn ? add(m.vel, scale(m.aim!, by.push * dt)) : m.vel, was = len(pushed);
  const speed = clamp(was - (m.age < by.burn ? 0 : loss(by, was, m.pos.y) * dt), 60, by.top), v = scale(pushed, speed / was);
  m.vel = v3(v.x, v.y - G * dt, v.z);
  m.pos = add(m.pos, scale(m.vel, dt));
}
const leaving = (s: Flight) => add(s.vel, scale(axes(s.att).fwd, 40));
/** Where a rocket fired now would strike and after how many seconds, or null if that is too far away. */
export function rocketMark(s: Flight): Vec3 & { time: number } | null {
  if (s.onGround) return null;
  const by = SEEKERS.ffar, r = { pos: { ...s.pos }, vel: leaving(s), age: 0, aim: axes(s.att).fwd };
  while (r.age < by.life) {
    const from = r.pos;
    flyRocket(r, by, 1 / 60);
    const at = landing(from, r.pos);
    if (at) return len(sub(at, s.pos)) < by.max ? { ...at, time: r.age } : null;
  }
  return null;
}
/** Distance along the ground that a guided bomb covers from here, with a little in hand. */
export const bombReach = (s: Pick<Flight, 'pos' | 'vel'>, t: Vec3, by: Seeker) => 0.85 * (len(s.vel) * 2.2 + Math.max(0, s.pos.y - t.y) * by.glide!);

/** Seconds before the last moment for a guided bomb at which the sign already says so. */
const EDGE = 0.35;
/** What becomes of a guided bomb dropped now: it hits, it falls short, it flies over the target because it cannot turn down that steeply, or a hill is in its way. */
export type Fall = 'HIT' | 'TOO FAR' | 'TOO CLOSE' | 'HIDDEN';
export function bombFall(s: Pick<Flight, 'pos' | 'vel'>, t: Target, by: Seeker): Fall {
  const dt = 1 / 30, b = { pos: { ...s.pos }, vel: { ...s.vel }, age: 0 }, at: Target = { pos: { ...t.pos }, vel: t.vel }, good = SPLASH.full * (by.wide ?? 1);
  const x = t.pos.x - s.pos.x, z = t.pos.z - s.pos.z;
  for (let i = 0; b.age < by.life; i++) {
    b.age += dt;
    at.pos = add(at.pos, scale(at.vel, dt));
    fallBomb(b, at, by, dt);
    const off = Math.hypot(b.pos.x - at.pos.x, b.pos.z - at.pos.z);
    // It goes off beside the target too, as in `step`, here with a little in hand.
    if (closestPass(b, at, dt) < (MISSILE.fuse + 5) * 0.7) return 'HIT';
    // Sometimes it comes round and hits after all, but nobody can count on that.
    const past = (b.pos.x - at.pos.x) * x + (b.pos.z - at.pos.z) * z > 0;
    if (past && b.pos.y - at.pos.y > good) return 'TOO CLOSE';
    // Far from the target, the ground only matters where it rises into the way.
    if (off > 600 && i % 6) continue;
    const land = groundHeight(b.pos.x, b.pos.z);
    if (b.pos.y <= land) return off < good * 0.6 ? 'HIT' : past ? 'TOO CLOSE' : land > at.pos.y + 40 ? 'HIDDEN' : 'TOO FAR';
  }
  return 'TOO FAR';
}

/** What each kind of weapon is made for, in words. */
export const MADE_FOR: Record<Seeker['hits'], string> = { air: 'targets in the air', ground: 'targets on the ground or at sea', radar: 'radars', ship: 'ships' };
export type Status = 'NO WEAPON' | 'EMPTY' | 'ON GROUND' | 'NO TARGET' | 'WRONG TARGET' | 'USE CROSS' | 'TOSS' | 'NO LOCK' | 'LOCK' | 'LONG SHOT' | 'TOO TIGHT' | 'UNKNOWN' | 'DROP' | 'TOO FAR' | 'TOO CLOSE' | 'CLIMB' | 'TURN' | 'LOOK' | 'TURN BACK' | 'NO RADAR' | 'LOCKING' | 'HIDDEN';
/** Cannon, missiles and bombs for one jet. */
export class Weapons {
  rounds = GUN.rounds;
  readonly rails: Rails;
  /** How many are left on each station. */
  private left: number[];
  readonly used = { rounds: 0, missiles: 0, rockets: 0 };
  /** The launch key is held: rockets keep coming once the first is away. */
  salvo = false;
  private pouring = false;
  /** A throw that waits for the right moment. The launch key has to be held for the first seconds; then the bomb is set and the hand is free to fly. */
  toss: Throw | null = null;
  private pressed = 0;
  /** Seconds the launch key must still be held until the bomb is set. */
  get hold() { return Math.max(0, TOSS.keep - this.pressed); }
  /** The bomb is set: it leaves by itself, also with the key let go. */
  get set() { return !!this.toss && this.hold <= 0; }
  /** Call off a throw, set or not. */
  cancel() { this.toss = null; this.pressed = 0; }
  /** Nobody is at the controls any more: nothing fires, and nothing leaves by itself. */
  cease() { this.trigger = this.salvo = false; this.cancel(); }
  /** What the pilot aims at, as the weapons last knew it, and its number. */
  private mark: { pos: Vec3; vel: Vec3; id: number } | null = null;
  /** How the target's velocity changes, as the gunsight measures it. */
  private turning = v3();
  private measure(t: Target | null, id: number, dt: number) {
    // Vehicles and ships crawl: their jolts over the ground say nothing about where they will be.
    if (!t || t.is || this.mark?.id !== id || dt <= 0) { this.turning = v3(); return; }
    const now = scale(sub(t.vel, this.mark.vel), 1 / dt), k = 1 - Math.exp(-dt / TURNING.settle), most = Math.min(1, TURNING.most / (len(now) || 1));
    this.turning = add(this.turning, scale(sub(scale(now, most), this.turning), k));
  }
  /** The selected target together with its measured turn, for the gunsight. */
  led(t: Target): Target { return { ...t, acc: this.turning }; }
  /** What has just become of a throw: the bomb is set, it left, you flew past, you let go too early, or the target changed. Cleared when told. */
  thrown: Missile | 'set' | 'past' | 'early' | 'other' | null = null;
  private pause = 0;
  /** What was launched, kind by kind, and what the store at home still holds. Without a store there is always more. */
  readonly spent: Partial<Record<Store, number>> = {};
  store: Partial<Record<Store, number>> | null = null;
  /** The weapon the launch key would use. */
  kind: Store;
  /** Your radar's view of the targets, for weapons that need it. */
  tracks: (Track | null)[] = [];
  /** Where bombs and big missiles went off, to be drawn and cleared by the mission. */
  readonly bangs: { pos: Vec3; size: number; by: Store; /** It flies on with what it went off beside. */ vel?: Vec3 }[] = [];
  trigger = false;
  /** The flight computer is bringing the nose onto the mark, and the cannon waits for it. */
  steered = false;
  holding = false;
  /** One of your missiles has just run out of speed on the way to its target. Cleared when told. */
  faded = false;
  /** One of your bombs has just come down without touching anything: metres from the edge of what it was meant for. Cleared when told. */
  astray: number | null = null;
  /** Your radar holds this target. Its heat alone is not enough to guide a radar missile. */
  held(i: number) { const t = this.tracks[i]; return !!t && !t.ir || !!this.told?.(i); }
  /** Somebody else's radar holds this target and sends you the picture, which guides a radar missile as well as your own. */
  told: ((i: number) => boolean) | null = null;
  /** 0 to 1 while the seeker settles on the selected target. */
  lock = 0;
  firing = false;
  readonly bullets: Bullet[] = [];
  /** Buildings and ships that nobody has to attack, but that stop rounds. */
  readonly scenery: Scenery[] = [];
  /** What your rounds left in walls. */
  readonly holes: Hole[] = [];
  /** Rounds past their range, on their way down. */
  private strays: Bullet[] = [];
  /** Where rounds struck, to be drawn. */
  readonly impacts: Impact[] = [];
  readonly flying: Missile[] = [];
  private wait = 0;
  private shots = 0;
  /** When each station last fired a rocket, counted in shots. */
  private fired: number[] = RAILS.map(() => -1);
  /** The pilot chose this weapon; keep it for this target. */
  private chosen = false;
  /** The pilot has put the missiles and bombs away: nothing locks and nothing can be launched. The cannon has a trigger of its own. */
  away = false;

  /** Aim assist is switched off. It can change in the middle of a flight. */
  unaided = false;
  /** The help in aiming that you get now: what the level gives, or none. */
  get help(): Help { return this.unaided ? NO_HELP : this.given; }

  constructor(public load: Loadout = loadout(4), private readonly given: Help = GUN, usual: Store = 'ir') {
    this.rails = copyLoad(load).rails;
    this.left = this.rails.map(w => w ? STORES[w].each : 0);
    this.kind = this.has(usual) ? usual : this.rails.find(Boolean) ?? usual;
  }

  /** How far off the lead mark you may point and still hit, radians. Shrinks with distance, so getting close pays. */
  cone(range: number, reach = GUN.reach) {
    const plain = reach / Math.max(range, 50);
    return plain > this.help.assist ? plain : Math.min(plain / (1 - this.help.bend), this.help.assist);
  }
  /** The part of a large aircraft that the gun help goes for: its number among the outline's spots, and where it is from the middle, in the world. */
  spot: { n: number; off: Vec3 } | null = null;
  /** Which part do you point at? It is judged by where the rounds would go. The one you chose stays until another is clearly nearer to your aim. */
  private point(s: Flight, t: Target | null) {
    const o = t?.outline, range = t ? len(sub(t.pos, s.pos)) : Infinity;
    if (!t || !o || range > GUN.range * 1.8) { this.spot = null; return; }
    const { fwd } = axes(s.att), att = o.att(), frame = (t as Target & { frame?: unknown }).frame, led = this.led(t);
    const beside = (off: Vec3) => { const c = dot(leadDirection(s, { ...led, pos: add(t.pos, off) }), fwd); return c > 0 ? Math.acos(Math.min(1, c)) * range : Infinity; };
    // What is shot to pieces is no aim any more.
    const all = o.spots.flatMap(({ part, at }, n) => { if (frame instanceof Airframe && frame.condition(part) <= 0) return []; const off = outside(att, at); return [{ n, off, d: beside(off) }]; });
    const best = all.reduce<(typeof all)[number] | null>((a, b) => !a || b.d < a.d ? b : a, null), now = all.find(p => p.n === this.spot?.n);
    if (!best) { this.spot = null; return; }
    // Once your part is gone, the one beside it is next.
    // From far off with the trigger held it goes to the middle first, or you would always end up at the nearest wingtip.
    if (!now) this.spot = (this.spot || !this.trigger ? best.d < (this.spot ? SPOT.far : SPOT.near) : beside(v3()) < SPOT.middle) ? best : null;
    else if (best.d < now.d * SPOT.swap && now.d > 2) this.spot = best;
    else this.spot = !this.trigger && now.d > SPOT.far ? null : now;
  }
  /** The target as the gunsight aims at it: the part you point at, or else its middle. */
  aimed(t: Target): Target { return this.spot ? { ...t, pos: add(t.pos, this.spot.off), reach: SPOT.reach } : t; }
  /** Rounds fired now would hit something that flies on as it does. */
  onTarget(s: Flight, chosen: Target, /** Only the part you point at counts, not anything near the middle. */ exact = false) {
    const on = (t: Target) => { const range = len(sub(t.pos, s.pos)); return range < GUN.range && dot(leadDirection(s, this.led(t)), axes(s.att).fwd) > Math.cos(this.cone(range, t.reach)); };
    return on(this.aimed(chosen)) || !exact && !!this.spot && on(chosen);
  }

  get seeker() { return SEEKERS[this.kind]; }
  /** How many of one weapon are left. */
  count(w: Store) { return this.rails.reduce((n, r, i) => n + (r === w ? this.left[i] : 0), 0); }
  has(w: Store) { return this.rails.includes(w); }
  get missiles() { return this.count(this.kind); }
  /** Anything at all left to launch? */
  get empty() { return !this.rails.some(Boolean); }
  get locked() { return this.lock >= 1; }
  /** What hangs on the jet at this moment. */
  get stores(): Loadout { return { rails: this.rails, pod: this.load.pod }; }
  /** Weight and drag of what still hangs there. */
  get burden() { return burden(this.stores, this.left); }
  /** How many of a kind the store can still hand out. */
  private spare(w: Store) { return this.store?.[w] ?? Infinity; }
  private wants(w: Store | null, i: number): w is Store { return !!w && (this.rails[i] !== w || this.left[i] < STORES[w].each) && this.spare(w) > 0; }
  get full() { return this.rounds === GUN.rounds && !this.load.rails.some((w, i) => this.wants(w, i)); }
  /** Everything that hangs on the jet now, kind by kind. */
  get aboard() { const out: Partial<Record<Store, number>> = {}; this.rails.forEach((w, i) => { if (w) out[w] = (out[w] ?? 0) + this.left[i]; }); return out; }
  /** Put back one thing: the cannon belt first, then one station of the chosen load. */
  reload(): string {
    if (this.rounds < GUN.rounds) { this.rounds = GUN.rounds; return 'Cannon reloaded'; }
    const i = this.load.rails.findIndex((w, i) => this.wants(w, i));
    if (i < 0) return '';
    const w = this.load.rails[i]!;
    const had = this.rails[i] === w ? this.left[i] : 0, more = Math.min(STORES[w].each - had, this.spare(w));
    if (this.store?.[w] !== undefined) this.store[w]! -= more;
    this.rails[i] = w;
    this.left[i] = had + more;
    this.chosen = false;
    return `${STORES[w].name} fitted, ${RAILS[i].name.toLowerCase()}`;
  }

  /** Everything is back on board at once, and the pilot's choice stays. Only for practice. */
  refill() {
    this.rounds = GUN.rounds;
    this.load.rails.forEach((w, i) => { this.rails[i] = w; this.left[i] = w ? STORES[w].each : 0; });
  }
  /** Hang another load under the jet at once. Only for practice. */
  hang(load: Loadout) {
    this.load = copyLoad(load);
    this.refill();
    this.chosen = false;
    this.toss = null;
    this.lock = 0;
    if (!this.has(this.kind)) this.kind = this.rails.find(Boolean) ?? this.kind;
  }

  /** The sensor pod finds the target for the seeker in half the time. */
  get lockTime() { return this.seeker.lockTime * (this.load.pod ? 0.5 : 1) * this.delay; }
  /** Damaged electrics make every lock take longer, or never come. */
  delay = 1;

  /** Is this weapon made for this target? */
  suits(w: Store, t: Target) {
    const h = SEEKERS[w].hits;
    return h === 'air' ? !t.is : h === 'radar' ? !!t.emits : h === 'ship' ? t.is === 'ship' : !!t.is;
  }
  /** For which target the heat seeker was offered because it is near, and for how many seconds the radar has not had which one. */
  private near = -1;
  private unseen = { id: -1, time: 0 };
  /** Has the heat seeker's turn come? With a bomber only once it is too near for the radar missile, with a fighter once it cannot outrun the heat seeker any more, and always when the radar missile is no use. */
  private heatFirst(s: Flight, t: Target, i: number) {
    const range = len(sub(t.pos, s.pos)), back = this.near === i ? SWAP.back : 1, { min, max } = SEEKERS.rdr;
    // Most targets are far away, and then there is nothing to work out.
    if (range > AIR.max * SWAP.back) { this.near = -1; return false; }
    const near = range <= min * back || !straightOn(t) && range <= this.sureHeat(s, t, i) * back;
    this.near = near ? i : -1;
    const useless = range >= max * (t.faint ?? 1) || !this.held(i) && !!this.tracks[i]?.ir || this.unseen.id === i && this.unseen.time > SWAP.blind;
    return near || useless && range < this.reach(s, t, 'ir')![1];
  }
  /** From how near a heat seeker is sure, worked out five times a second. */
  private heat = { id: -1, left: 0, sure: 0 };
  private sureHeat(s: Flight, t: Target, i: number) {
    if (this.heat.id !== i || this.heat.left <= 0) this.heat = { id: i, left: 0.2, sure: this.sure(s, t, 'ir')! };
    return this.heat.sure;
  }
  /** Offer the best weapon for a target, unless the pilot has chosen one. */
  offer(s: Flight, t: Target | null, i = -1) {
    // The pilot's own choice stays, whatever the target is, until none of it is left.
    if (!t || (this.chosen && this.has(this.kind))) return;
    this.chosen = false;
    const order: Store[] = !t.is ? this.has('rdr') && this.has('ir') && this.heatFirst(s, t, i) ? ['ir', 'rdr'] : ['rdr', 'ir'] : LIKES[t.emits ? 'radar' : t.is];
    this.use(order.find(w => this.has(w) && this.suits(w, t)) ?? this.kind);
  }
  private use(w: Store) { if (w !== this.kind) { this.kind = w; this.lock = 0; } }
  /** Have no weapon selected, until the pilot takes one again. */
  putAway() { this.away = true; this.lock = 0; this.toss = null; this.pouring = false; }
  /** What is left on one station. */
  onRail(i: number) { return this.rails[i] ? this.left[i] : 0; }
  /** The pilot's own choice of one weapon, as on the weapons page. Anything on board can be taken: whether it fits the target only matters at launch. */
  choose(w: Store): boolean {
    if (!this.has(w)) return false;
    this.use(w);
    this.away = false;
    this.chosen = true;
    return true;
  }
  /** The pilot's own choice: the next weapon on board. False if there is no other. */
  cycle(): boolean {
    // Out of nothing, first the one that was selected before.
    if (this.away && this.has(this.kind)) return this.choose(this.kind);
    const all = (Object.keys(STORES) as Store[]).filter(w => this.has(w)), i = all.indexOf(this.kind);
    if (!all.length || (all.length === 1 && i === 0)) return false;
    this.use(all[(i + 1) % all.length]);
    this.away = false;
    this.chosen = true;
    return true;
  }

  /** From how near to how far the selected weapon, or another one, reaches this target from here, in metres. Null for a plain bomb or the wrong target. */
  reach(s: Flight, t: Target, w = this.kind): [number, number] | null {
    const k = SEEKERS[w];
    if (k.free || !this.suits(w, t)) return null;
    const most = k.max * (w === 'rdr' ? t.faint ?? 1 : 1);
    return [k.min, k.glide ? Math.min(k.max, bombReach(s, t.pos, k)) : k.energy ? Math.min(most, this.carry(s, t, false, k)) : most];
  }
  /** From how near the target cannot escape by turning round and running. Null for weapons that this does not matter for. */
  sure(s: Flight, t: Target, w = this.kind): number | null {
    const k = SEEKERS[w], far = k.energy && this.reach(s, t, w);
    return far ? Math.min(far[1], this.carry(s, t, true, k)) : null;
  }
  private carry(s: Flight, t: Target, runs: boolean, by: Seeker) {
    const d = sub(t.pos, s.pos), now = dot(t.vel, d) / (len(d) || 1);
    return carries(by, len(s.vel) + 25, 0, s.pos.y, t.pos.y, runs ? running(now, len(t.vel), steady(t)) : () => now);
  }
  /** Nobody knows yet whether the target is an enemy. Set by missions where that matters. */
  doubt = false;
  /** Locked, but the target could still outrun it. */
  long = false;
  /** Locked far aside, but too near for the missile to come round. */
  tight = false;
  /** Flies the shot ahead of time: would it still get round to a target that flies straight on? Along the nose that is no question. */
  private misses(s: Flight, t: Target) {
    const k = this.seeker, { fwd } = axes(s.att), d = sub(t.pos, s.pos), dt = 1 / 30;
    if (!k.aside || dot(d, fwd) / (len(d) || 1) > Math.cos(k.cone)) return false;
    const m: Missile = { id: -1, age: 0, target: 0, spent: false, trail: [], pos: { ...s.pos }, vel: add(s.vel, scale(fwd, LEAVE.off)) }, to = { pos: { ...t.pos }, vel: t.vel };
    for (let last = Infinity; m.age < 14;) {
      to.pos = add(to.pos, scale(to.vel, dt));
      if (!flyMissile(m, to, k.turn, dt, k)) return true;
      const range = len(sub(to.pos, m.pos));
      if (m.age > 0.3 && closestPass(m, to, dt) < MISSILE.fuse) return false;
      if (m.age > 3 && range > last + 5) return true;
      last = Math.min(last, range);
    }
    return true;
  }
  /** Too close for the selected guided bomb: it would fly over the target. */
  close = false;
  /** The last answer about a bomb's fall, good for as long as hardly anything has changed. */
  private fell: { kind: Store; pos: Vec3; vel: Vec3; at: Vec3; way: Vec3; is: Fall } | null = null;
  private falls(s: Flight, t: Target): Fall {
    const f = this.fell, near = (a: Vec3, b: Vec3, m: number) => len(sub(a, b)) < m;
    if (f && f.kind === this.kind && near(f.pos, s.pos, 25) && near(f.vel, s.vel, 4) && near(f.at, t.pos, 5) && near(f.way, t.vel, 1)) return f.is;
    // At the near edge metres decide, so the sign changes a moment early.
    const now = bombFall(s, t, this.seeker), is = now === 'HIT' && bombFall({ pos: add(s.pos, scale(s.vel, EDGE)), vel: s.vel }, t, this.seeker) === 'TOO CLOSE' ? 'TOO CLOSE' : now;
    this.fell = { kind: this.kind, pos: { ...s.pos }, vel: { ...s.vel }, at: { ...t.pos }, way: { ...t.vel }, is };
    return is;
  }
  private check = 0;
  /** In a word or two: why the selected weapon can or cannot be launched. */
  status(s: Flight, t: Target | null, i = -1): Status {
    const k = this.seeker;
    if (this.away) return 'NO WEAPON';
    if (this.missiles <= 0) return 'EMPTY';
    if (s.onGround) return 'ON GROUND';
    if (!t) return 'NO TARGET';
    if (!this.suits(this.kind, t)) return 'WRONG TARGET';
    if (k.free) return this.toss ? 'TOSS' : 'USE CROSS';
    if (this.delay === Infinity) return 'NO LOCK';
    if (this.locked) return k.glide ? 'DROP' : this.doubt ? 'UNKNOWN' : this.tight ? 'TOO TIGHT' : this.long ? 'LONG SHOT' : 'LOCK';
    // Flying on would only lead further away from something on the ground.
    if (t.is && behind(s, t.pos)) return 'TURN BACK';
    const d = sub(t.pos, s.pos), slant = len(d), range = k.glide ? Math.hypot(d.x, d.z) : slant, [min, max] = this.reach(s, t)!;
    if (range >= max) return 'TOO FAR';
    if (range <= min) return 'TOO CLOSE';
    if (k.glide && d.y >= -100) return 'CLIMB';
    const fall = k.glide ? this.falls(s, t) : 'HIT';
    if (fall === 'TOO CLOSE') return fall;
    if (!this.points(s, d)) return k.aside && dot(d, axes(s.att).fwd) / slant > Math.cos(k.aside) ? 'LOOK' : 'TURN';
    if (fall !== 'HIT') return fall;
    if (this.kind === 'rdr' && !this.held(i)) return 'NO RADAR';
    return this.sees(s, t, i) ? 'LOCKING' : 'HIDDEN';
  }
  /** Where the pilot looks through the helmet sight, or null while it is off. */
  sight: Vec3 | null = null;
  /** Can the seeker be turned this way? Near the nose always. Further aside a heat seeker needs the pilot's eyes to find the target, and then holds it by itself. */
  private points(s: Flight, d: Vec3) {
    const k = this.seeker, range = len(d) || 1, off = dot(d, axes(s.att).fwd) / range;
    return off > Math.cos(k.cone) || !!k.aside && off > Math.cos(k.aside) && (this.locked || !!this.sight && dot(d, this.sight) / range > Math.cos(HELMET.look));
  }
  /** Can the selected weapon reach this target right now? */
  sees(s: Flight, t: Target, i = -1) {
    const d = sub(t.pos, s.pos), range = len(d), k = this.seeker;
    if (s.onGround || !this.suits(this.kind, t) || !this.points(s, d)) return false;
    if (k.free) return false;
    if (k.glide) return Math.hypot(d.x, d.z) < Math.min(k.max, bombReach(s, t.pos, k)) && s.pos.y - t.pos.y > 100 && this.falls(s, t) === 'HIT';
    if (this.kind === 'rdr' && !this.held(i)) return false;
    return range > k.min && range < (k.energy ? this.reach(s, t)![1] : k.max) && (!!k.skim || clearLine(s.pos, t.pos));
  }

  launch(s: Flight, target: number): boolean {
    if (this.away) return false;
    const k = this.seeker;
    if (k.rocket) {
      if (s.onGround || this.missiles <= 0) return false;
      this.rocket(s, target);
      this.pouring = true;
      this.pause = 1 / ROCKETS.perSecond;
      return true;
    }
    const rail = this.rails.indexOf(this.kind);
    if ((!this.locked && !k.free) || rail < 0) return false;
    const { right, up, fwd } = axes(s.att), { x, y } = seat(rail, this.kind);
    this.flying.push({ id: this.shots, age: 0, target, spent: false, kind: this.kind, trail: [],
      pos: add(s.pos, add(scale(right, x), scale(up, y - 0.3))), vel: k.skim ? add(s.vel, add(scale(fwd, LEAVE.off), scale(up, -SKIM.fall))) : k.glide === undefined ? add(s.vel, scale(fwd, LEAVE.off)) : { ...s.vel } });
    if (--this.left[rail] <= 0) this.rails[rail] = null;
    this.used.missiles++;
    this.spent[this.kind] = (this.spent[this.kind] ?? 0) + 1;
    this.shots++;
    this.lock = 0;
    return true;
  }

  /** Get ready to throw a plain bomb, if one dropped now would fall short. False if it should simply drop. */
  prepare(s: Flight): boolean {
    if (this.kind !== 'mk' || this.missiles <= 0 || s.onGround || !this.mark) return false;
    const t = throwAt(s, this.mark);
    if (!t || (t.gap !== null && t.gap < TOSS.short)) return false;
    this.toss = t; this.pressed = 0;
    return true;
  }
  /** Let go at the moment when the bomb would reach the target. */
  private swing(s: Flight, selected: number, dt: number) {
    const was = this.toss;
    if (!was) return;
    const ready = this.set;
    this.toss = null;
    if (this.kind !== 'mk' || this.missiles <= 0 || s.onGround || !this.mark) return;
    if (!ready) {
      if (!this.salvo) { this.thrown = 'early'; return; }
      this.pressed += dt;
      if (this.hold <= 0) this.thrown = 'set';
    }
    const now = throwAt(s, this.mark);
    if (!now) { this.thrown = 'past'; return; }
    const turn = nudge(now, this.help), miss = Math.abs(now.beside - Math.tan(turn) * now.range);
    if (now.gap !== null && miss < TOSS.miss && (Math.abs(now.gap) < 8 || (now.gap < 0 && was.gap !== null && was.gap > 0)) && this.launch(s, selected)) {
      const b = this.flying.at(-1)!, c = Math.cos(turn), n = Math.sin(turn);
      b.vel = v3(b.vel.x * c - b.vel.z * n, b.vel.y, b.vel.z * c + b.vel.x * n);
      this.thrown = b;
      return;
    }
    this.toss = now;
  }

  /** The pod for the next rocket. Left and right take turns, even while practice keeps every pod full; on each side the fullest goes first, then the one that has rested longest. */
  private nextPod() {
    const last = this.fired.indexOf(Math.max(...this.fired)), side = this.fired[last] < 0 ? 0 : Math.sign(RAILS[last].x);
    const other = (i: number) => Number(Math.sign(RAILS[i].x) !== side);
    return this.rails.flatMap((w, i) => w === 'ffar' ? [i] : []).sort((a, b) => other(b) - other(a) || this.left[b] - this.left[a] || this.fired[a] - this.fired[b])[0];
  }
  /** Fire one rocket. */
  private rocket(s: Flight, target: number) {
    const rail = this.nextPod();
    const { right, up, fwd } = axes(s.att), { x, y } = seat(rail, 'ffar'), n = this.used.rockets, r = ROCKETS.spread * Math.sqrt((n * 0.618 + 0.3) % 1), a = n * 2.4;
    const v = leaving(s), off = add(scale(right, r * Math.cos(a)), scale(up, r * Math.sin(a))), pos = add(s.pos, add(scale(right, x), scale(up, y - 0.1)));
    this.fired[rail] = this.shots;
    this.flying.push({ id: this.shots++, age: 0, target, spent: false, kind: 'ffar', trail: [{ pos, age: 0, far: 0 }], pos, vel: add(v, scale(off, len(v))), aim: norm(add(fwd, off)) });
    if (--this.left[rail] <= 0) this.rails[rail] = null;
    this.used.rockets++;
    this.spent.ffar = (this.spent.ffar ?? 0) + 1;
  }
  private pour(s: Flight, target: number, dt: number) {
    if (!this.salvo || !this.seeker.rocket || s.onGround) this.pouring = false;
    if (!this.pouring) return;
    for (this.pause -= dt; this.pause <= 0 && this.missiles > 0; this.pause += 1 / ROCKETS.perSecond) this.rocket(s, target);
    if (this.missiles <= 0) this.pouring = false;
  }
  /** One step of a rocket in flight: it goes off on whatever it strikes, or on the ground. */
  private streak(m: Missile, targets: (Target | null)[], hits: Hit[], dt: number) {
    for (const p of m.trail) p.age += dt;
    keep(m.trail, p => p.age < ROCKETS.smoke);
    if (m.spent) return;
    const from = m.pos, k = SEEKERS.ffar;
    flyRocket(m, k, dt);
    // It flies almost straight, so a few points are enough. The picture draws the last piece up to the rocket.
    if (m.age < k.burn && Math.floor(m.age * 10) !== Math.floor((m.age - dt) * 10)) { const p = m.trail.at(-1); m.trail.push({ pos: { ...m.pos }, age: 0, far: p ? p.far! + len(sub(m.pos, p.pos)) : 0 }); }
    const i = targets.findIndex(t => t && (t.solid || t.outline ? struck(m, t, dt) : closestPass(m, t, dt) < (t.reach ?? GUN.reach) * 0.6)), t = targets[i], met = t && struck(m, t, dt);
    if (t) {
      const pass = met ? this.touch(m, t, met, dt) : null, off = pass?.off ?? passing(m, t, dt), pos = pass?.pos ?? add(t.pos, off);
      m.spent = true;
      this.bangs.push({ pos, size: k.blast, by: 'ffar' });
      hits.push({ target: i, by: 'missile', kind: 'ffar', pos: { ...t.pos }, off, way: sub(m.vel, t.vel) });
      return;
    }
    const thing = this.around(from, m.pos);
    if (thing) { m.pos = add(from, scale(sub(m.pos, from), thing.k)); m.spent = true; this.bangs.push({ pos: m.pos, size: k.blast, by: 'ffar' }); return; }
    const ground = landing(from, m.pos);
    if (ground) { m.pos = ground; m.spent = true; this.land(m, 'ffar', targets, hits); }
    else if (m.age > k.life) m.spent = true;
  }

  step(s: Flight, targets: (Target | null)[], selected: number, dt: number): Hit[] {
    const hits: Hit[] = [], chosen = targets[selected] ?? null;
    this.unseen = { id: selected, time: this.unseen.id === selected && !this.held(selected) ? this.unseen.time + dt : 0 };
    this.heat.left -= dt;
    this.offer(s, chosen, selected);
    // The next target may be an aircraft: no bomb is thrown at that.
    if (this.toss && chosen && !this.suits(this.kind, chosen)) this.toss = null;
    // A bomb that is set was meant for one target. With the key still down it follows the choice.
    if (this.set && !this.salvo && chosen && this.mark && this.mark.id !== selected) { this.cancel(); this.thrown = 'other'; }
    this.lock = chosen && !this.away && this.missiles > 0 && this.sees(s, chosen, selected) ? Math.min(1, this.lock + dt / this.lockTime) : Math.max(0, this.lock - dt * 3);
    this.close = !!chosen && !!this.seeker.glide && !this.locked && this.status(s, chosen, selected) === 'TOO CLOSE';
    this.check -= dt;
    if (this.check <= 0 || !this.locked) { this.check = 0.2; const sure = chosen && this.locked ? this.sure(s, chosen) : null; this.long = sure !== null && len(sub(chosen!.pos, s.pos)) > sure; this.tight = !!chosen && this.locked && this.misses(s, chosen); }
    this.measure(chosen, selected, dt);
    if (this.mark?.id !== selected) this.spot = null;
    this.point(s, chosen);
    this.fire(s, chosen, dt);
    this.pour(s, selected, dt);
    if (chosen) this.mark = { pos: { ...chosen.pos }, vel: { ...chosen.vel }, id: selected };
    else if (!this.toss) this.mark = null;
    else if (this.mark) this.mark.pos = add(this.mark.pos, scale(this.mark.vel, dt));
    this.swing(s, this.mark?.id ?? selected, dt);

    fade(this.impacts, dt);
    for (const b of this.strays) {
      const from = b.pos, slow = Math.exp(-IMPACT.slow * dt);
      b.age += dt;
      b.vel = v3(b.vel.x * slow, b.vel.y * slow - G * dt, b.vel.z * slow);
      b.pos = add(from, scale(b.vel, dt));
      // They still end at a wall, but do nothing to it.
      if (targets.some(t => t?.solid && struck(b, t, dt))) b.age = Infinity; else if (!this.stops(b, from, false)) this.lands(b, from);
    }
    keep(this.strays, b => b.age < IMPACT.fall);
    for (const b of this.bullets) {
      const from = b.pos;
      b.age += dt;
      b.vel.y -= G * dt;
      b.pos = add(from, scale(b.vel, dt));
      if (b.age < GUN.life) this.strike(b, from, targets, hits, dt);
      if (!this.lands(b, from) && b.age >= GUN.life && b.age < Infinity) this.strays.push(b);
    }
    keep(this.bullets, b => b.age < GUN.life);

    for (const m of this.flying) {
      const kind = m.kind ?? 'ir', k = SEEKERS[kind], was = m.spent;
      if (k.rocket) { this.streak(m, targets, hits, dt); continue; }
      if (!flyMissile(m, this.guide(m, k, targets[m.target] ?? null), k.turn, dt, k)) {
        if (!was && k.glide !== undefined) this.land(m, kind, targets, hits);
        if (!was && m.tired && !m.wing && !m.pair && m.target >= 0) this.faded = true;
        continue;
      }
      if (k.free || m.far) continue;
      targets.forEach((other, i) => {
        if (!other || m.spent || m.age < 0.3) return;
        const large = i === m.target && k.hits === 'air' ? other.outline : undefined;
        const off = large ? this.fuse(m, other, large, dt) : closestPass(m, other, dt) > MISSILE.fuse + (k.glide === undefined ? 0 : 5) ? null : passing(m, other, dt);
        if (!off) return;
        hits.push({ target: i, by: 'missile', kind, ...(m.wing ? { wing: true } : {}), ...(m.mate ? { mate: m.mate } : {}), ...(m.pair ? { pair: true, ...(m.squad ? { squad: m.squad } : {}) } : {}), ...(m.post ? { post: true } : {}), pos: { ...other.pos }, off, way: sub(m.vel, other.vel) });
        m.spent = true;
        // It may take several to bring down something this large, so each one is seen to go off.
        if (large) { m.burst = true; m.pos = add(other.pos, off); this.bangs.push({ pos: { ...m.pos }, size: HOMING.size, by: kind, vel: { ...other.vel } }); }
        if (k.blast) this.bangs.push({ pos: { ...m.pos }, size: k.blast, by: kind });
      });
    }
    keep(this.flying, m => !m.spent || m.trail.length > 0);
    return hits;
  }

  /** The first thing on the way from here to there that is not a target. */
  private around(from: Vec3, to: Vec3) {
    let best: (Meeting & Struck) | null = null;
    for (const s of this.scenery) { const m = s.meet(from, to); if (m && (!best || m.k < best.k)) best = m; }
    return best;
  }
  /** Where a round met an outline, and the same place among the target's parts. */
  private touch(b: Target, t: Target, m: Meeting, dt: number) {
    const v = sub(b.vel, t.vel), at = sub(sub(b.pos, t.pos), scale(v, dt * (1 - m.k)));
    if (t.outline) return { pos: add(t.pos, at), off: at };
    const p = turned(at, t.solid!.heading);
    return { pos: add(t.pos, at), off: unturned(v3(p.x, p.y, p.z * (t.solid!.squeeze ?? 1)), t.solid!.heading) };
  }
  /** Does this round hit a target on its way, or something in front of it? */
  private strike(b: Bullet, from: Vec3, targets: (Target | null)[], hits: Hit[], dt: number) {
    let first: { i: number; k: number; met: Meeting | null } | null = null;
    if (!b.far) targets.forEach((t, i) => {
      if (!t) return;
      const met = struck(b, t, dt);
      if (t.solid || t.outline ? !met : closestPass(b, t, dt) >= (t.reach ?? GUN.reach)) return;
      const v = sub(b.vel, t.vel), k = met ? met.k : clamp(1 - dot(sub(b.pos, add(t.pos, passing(b, t, dt))), v) / (dot(v, v) * dt || 1), 0, 1);
      if (!first || k < first.k) first = { i, k, met };
    });
    const f = first as { i: number; k: number; met: Meeting | null } | null;
    if (this.stops(b, from, !b.far, f?.k ?? 1) || !f) return;
    const t = targets[f.i]!, touch = f.met && this.touch(b, t, f.met, dt), off = touch?.off ?? passing(b, t, dt), reach = t.reach ?? GUN.reach;
    hits.push({ target: f.i, by: 'gun', ...(b.mate ? { wing: true, mate: b.mate } : {}), pos: { ...t.pos }, off, way: sub(b.vel, t.vel) });
    // Shown on the thing itself, not where the round passed beside its middle.
    const on = t.is ? null : glance(t, off, sub(b.vel, t.vel)), pos = touch?.pos ?? (on && add(t.pos, on.at)) ?? add(t.pos, scale(off, Math.min(1, reach / 4 / (len(off) || 1))));
    if (!t.is) this.impacts.push({ pos, vel: { ...b.vel }, age: 0, drift: { ...t.vel }, ...(on ? { scale: on.scale } : {}) });
    else this.impacts.push({ pos, vel: { ...b.vel }, age: 0, ...(f.met && t.is === 'ground' ? { stone: true } : { metal: true }) });
    if (f.met && t.is === 'ground') this.pierce(pos, f.met.normal, t.pos);
    b.age = Infinity;
  }
  /** Is there a wall in the way, before `limit` of this step? */
  private stops(b: Bullet, from: Vec3, live: boolean, limit = 1) {
    const m = this.around(from, b.pos);
    if (!m || m.k > limit) return false;
    const pos = add(from, scale(sub(b.pos, from), m.k)), ground = landing(from, b.pos);
    // The ground may come first.
    if (ground && len(sub(ground, from)) < len(sub(pos, from)) - 0.5) return false;
    this.impacts.push({ pos, vel: { ...b.vel }, age: 0, ...(m.metal ? { metal: true } : { stone: true }) });
    if (!m.rough) this.pierce(pos, m.normal, m.of);
    if (live) m.hit?.(pos);
    b.age = Infinity;
    return true;
  }
  private pierce(pos: Vec3, normal: Vec3, of: object) {
    this.holes.push({ pos, normal, of, size: 0.35 + 0.35 * ((this.used.rounds * 0.618) % 1) });
    if (this.holes.length > HOLES) this.holes.shift();
  }
  /** What the holes were in has fallen down. */
  patch(of: object) { keep(this.holes, h => h.of !== of); }

  /** Has this round just reached the ground or the sea? Then it leaves a mark there. */
  private lands(b: Bullet, from: Vec3) {
    const pos = b.age < Infinity && landing(from, b.pos);
    if (!pos) return false;
    this.impacts.push({ pos, vel: { ...b.vel }, age: 0 });
    b.age = Infinity;
    return true;
  }

  /** A bomb reaches the ground: everything close by is hit. */
  private land(m: Missile, kind: Store, targets: (Target | null)[], hits: Hit[]) {
    const k = SEEKERS[kind], pos = v3(m.pos.x, groundHeight(m.pos.x, m.pos.z), m.pos.z), before = hits.length;
    let off = Infinity;
    this.bangs.push({ pos, size: k.blast, by: kind });
    targets.forEach((t, i) => {
      if (!t) return;
      const d = Math.max(0, Math.min(Math.hypot(t.pos.x - pos.x, t.pos.z - pos.z) - (t.reach ?? 0), t.solid ? beside(sub(pos, t.pos), t.solid) : Infinity)), size = k.wide ?? 1;
      if (i === m.target) off = d;
      if (d < SPLASH.half * size) hits.push({ target: i, by: 'missile', kind, ...(m.wing ? { wing: true } : {}), ...(m.mate ? { mate: m.mate } : {}), ...(m.pair ? { pair: true, ...(m.squad ? { squad: m.squad } : {}) } : {}), part: d < SPLASH.full * size ? 1 : 0.4, pos: { ...t.pos } });
    });
    // A plain bomb far from the selected target was meant for something else.
    if (k.glide !== undefined && hits.length === before && off < (k.free ? ASTRAY : Infinity) && !m.wing && !m.pair && !m.post && !m.far) this.astray = off;
  }

  /** What a missile finds on a large aircraft: a heat seeker the exhaust of an engine that still runs, most likely the one nearest to its path, a radar missile whatever sends back the strongest echo from where it is. */
  private seek(m: Missile, t: Target, o: Outline): Place | undefined {
    const hot = m.kind !== 'rdr', made = madeOf(t), warm = (p: Place) => !hot || !made || made.state(p.part) < 2;
    if (m.seeks && warm(m.seeks)) return m.seeks;
    const list = (hot ? o.heat : o.spots).filter(warm), odd = (n: number) => hash2(m.id * 31 + n, Math.round(m.pos.x + m.pos.z));
    if (!hot) return list[Math.floor(odd(0) * list.length)];
    const att = o.att(), way = norm(sub(m.vel, t.vel));
    const beside = (p: Place) => { const to = sub(add(t.pos, outside(att, p.at)), m.pos); return len(sub(to, scale(way, dot(to, way)))); };
    return list.map((p, n) => ({ p, off: beside(p) + odd(n) * 10 })).sort((a, b) => a.off - b.off)[0]?.p;
  }
  /** Where a missile goes off beside a large aircraft during the last step, seen from its middle, or null. */
  private fuse(m: Missile, t: Target, o: Outline, dt: number): Vec3 | null {
    const end = sub(m.pos, t.pos), way = scale(sub(m.vel, t.vel), dt), long = len(way);
    if (len(end) > o.far + long + MISSILE.fuse) return null;
    const att = o.att(), to = inside(att, end), d = inside(att, way), n = Math.max(1, Math.ceil(long / 0.5)), hot = m.kind !== 'rdr' && m.seeks;
    let near = Infinity, at = to, last = false;
    for (let i = 0; i <= n; i++) {
      const p = sub(to, scale(d, 1 - i / n)), gap = hot ? len(sub(p, hot.at)) : clearance(p, o.pieces);
      if (gap <= (hot ? HOMING.hot : HOMING.near)) return outside(att, p);
      if (gap < near) { near = gap; at = p; last = i === n; }
    }
    // Still coming nearer, or never near enough.
    return last || near > MISSILE.fuse ? null : outside(att, at);
  }

  private guide(m: Missile, k: Seeker, t: Target | null): Target | null {
    if (!t) return null;
    const d = len(sub(t.pos, m.pos));
    if (t.outline && k.hits === 'air' && d < HOMING.find) {
      m.seeks = this.seek(m, t, t.outline);
      if (m.seeks) t = { ...t, pos: add(t.pos, outside(t.outline.att(), m.seeks.at)) };
    }
    if (k.skim) {
      // Low over the waves, and over whatever land lies in between.
      if (d < 700) return t;
      if (m.age < SKIM.drop) return null;
      const p = sub(t.pos, m.pos), l = Math.hypot(p.x, p.z) || 1, ahead = [150, 400, 700].map(o => groundHeight(m.pos.x + p.x / l * o, m.pos.z + p.z / l * o));
      const low = Math.max(0, ...ahead) + SKIM.height, ease = clamp((m.age - SKIM.boost) / (SKIM.later - SKIM.boost), 0, 1);
      // Gently, unless the ship is too close for that.
      const need = (m.pos.y - low) / Math.max(300, l - SKIM.level), slope = need > SKIM.steep ? need : SKIM.gentle + (SKIM.steep - SKIM.gentle) * ease, y = Math.max(low, m.pos.y - 500 * slope);
      return { vel: v3(), pos: v3(m.pos.x + p.x / l * 500, y, m.pos.z + p.z / l * 500) };
    }
    // The missile of a wingman or an ally is guided by their own radar, on another jet or on the ground.
    if (m.kind === 'rdr' && !m.wing && !m.pair && !m.post && d > ACTIVE && !this.held(m.target)) return null;
    return k.loft ? { vel: t.vel, pos: add(t.pos, v3(0, Math.max(0, d - 700) * k.loft, 0)) } : t;
  }

  private fire(s: Flight, chosen: Target | null, dt: number) {
    this.firing = this.trigger && !this.holding && this.rounds > 0 && !s.onGround;
    this.wait -= dt;
    if (!this.firing) this.wait = Math.max(0, this.wait);
    if (!this.firing || this.wait > 0) return;
    const { right, up, fwd } = axes(s.att), from = muzzle(s);
    let aim = fwd;
    // A little help: near the lead mark, rounds bend part of the way to it. The rest is up to you.
    if (chosen && len(sub(chosen.pos, s.pos)) < GUN.range) {
      const lead = leadDirection(s, this.led(this.aimed(chosen)));
      if (dot(lead, fwd) > Math.cos(this.help.assist)) aim = norm(add(scale(fwd, 1 - this.help.bend), scale(lead, this.help.bend)));
    }
    const n = this.rounds, r = GUN.spread * Math.sqrt((n * 0.618) % 1), a = n * 2.4;
    const dir = norm(add(aim, add(scale(right, r * Math.cos(a)), scale(up, r * Math.sin(a)))));
    this.bullets.push({ pos: from, vel: add(s.vel, scale(dir, GUN.speed)), age: 0 });
    this.rounds--;
    this.used.rounds++;
    this.wait += 1 / GUN.perSecond;
  }
}

export function keep<T>(list: T[], test: (t: T) => boolean) {
  let n = 0;
  for (const t of list) if (test(t)) list[n++] = t;
  list.length = n;
}
