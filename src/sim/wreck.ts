import type { Airframe } from './airframe';
import { type Chunk, type Dice, beheaded, between, tailless } from './breakup';
import { fighterAttitude } from './fighter';
import { type Quat, type Vec3, clamp, cross, len, lerp, norm, qmul, qnorm, scale, smooth, v3 } from './math';
import { groundHeight } from './terrain';

/** How it was brought down: it broke apart, its engine stopped, or nothing steers it any more. */
export type Loss = 'break' | 'engine' | 'guidance';
/** Something that was shot down and is still falling. It can hurt nobody any more. */
export interface Wreck {
  /** The same key as the aircraft it was, so the picture simply goes on. */
  key: string; kind: 'drone' | 'decoy' | 'jet' | 'cruise' | 'su35' | 'su57' | 'mig31' | 'su24' | 'tp84' | 'globaleye' | 'cargojet' | 'tu95' | 'gripen' | 'f35' | 'f16' | 'mig29' | 'redmig29' | 'su34' | 'su25' | 'redsu25' | 'helo' | 'hind'; frame: Airframe;
  pos: Vec3; vel: Vec3; att: Quat; bank: number; how: Loss;
  /** The attitude when it was hit, which it leaves smoothly. */ from: Quat;
  /** The speed at which its wings just carried it. */ trim: number;
  /** Seconds since it was hit. */ time: number;
  /** Which way it turns, -1 or 1. */ side: number;
  /** Of the explosion when it hits the ground. */ size: number; down: boolean;
  /** What has come off a drone or cruise missile, and how far it has turned head over heels since, in radians. */ torn?: readonly Chunk[]; turned?: number;
  /** What else will come off on the way down, and after how many seconds. */ sheds?: { at: number; chunks: Chunk[] }[];
  /** After how many seconds its warhead goes off in the air, if it does. */ pops?: number;
  /** How large the explosion on the ground is: 1 is usual, much less if the warhead does not go off. */ burst?: number;
  /** How this one falls. Without it, as usual. */ manner?: Manner;
  /** It harms buildings where it comes down, and who shot it down. */ falls?: 'yours' | 'others';
}
/** What makes the fall of one drone differ from the next, mostly as a share of what is usual. `roll`: how fast and how far it rolls over. `turn`: how fast it goes head over heels, below 0 with its nose up first. `held`: how long the autopilot keeps its grip. `flat`: it spins like a falling leaf, broadside to the wind. */
export interface Manner { roll: number; turn: number; end: number; lift: number; held: number; flat: boolean }
const USUAL: Manner = { roll: 1, turn: 1, end: 1, lift: 1, held: 1, flat: false };
export const mannerOf = (how: Loss, roll: Dice): Manner => ({
  roll: how === 'break' ? between(roll, 0.35, 1.7) : between(roll, 0.4, 1.5), turn: between(roll, 0.5, 1.5) * (roll() < 0.3 ? -1 : 1), end: between(roll, 0.85, 1.1),
  lift: how === 'break' ? between(roll, 0.3, 1.6) : between(roll, 0.7, 1.2), held: between(roll, 0.5, 1.4), flat: how === 'break' && roll() < 0.25,
});
/** Usual speed, how many metres it glides for each metre of height while whole, and the fastest it can fall once broken, nose first. */
const BUILT: Record<Wreck['kind'], { speed: number; glide: number; end: number }> = {
  drone: { speed: 50, glide: 7, end: 95 }, decoy: { speed: 50, glide: 6, end: 55 }, jet: { speed: 100, glide: 6, end: 150 },
  cruise: { speed: 195, glide: 8, end: 330 }, su35: { speed: 200, glide: 7, end: 300 }, su57: { speed: 200, glide: 7, end: 300 }, mig31: { speed: 210, glide: 6.5, end: 310 }, su24: { speed: 200, glide: 7, end: 280 }, tp84: { speed: 140, glide: 12, end: 230 }, globaleye: { speed: 190, glide: 15, end: 250 }, cargojet: { speed: 230, glide: 16, end: 250 }, tu95: { speed: 200, glide: 13, end: 240 }, gripen: { speed: 200, glide: 7, end: 300 }, f35: { speed: 200, glide: 7, end: 300 },
  helo: { speed: 60, glide: 2, end: 70 }, hind: { speed: 65, glide: 2, end: 75 },
  f16: { speed: 200, glide: 7, end: 300 }, mig29: { speed: 200, glide: 7, end: 300 }, redmig29: { speed: 200, glide: 7, end: 300 }, su34: { speed: 200, glide: 7, end: 290 }, su25: { speed: 190, glide: 8, end: 260 }, redsu25: { speed: 190, glide: 8, end: 260 },
};
/**
 * What is left of the flight, as seen in videos of real drones and cruise missiles. Nothing stops in the air: all of them keep their speed.
 * `held`: from when to when the autopilot loses its grip, in seconds. `lift`: what the wings still carry after that, and `drag` with it, both as a
 * share of the weight at the usual speed. `bank`: how far it rolls over, and how fast.
 */
const LOSS = {
  // Without its engine it is held level for a few seconds. Then the nose drops and it comes down at about 40 degrees.
  engine: { held: [2.5, 9], lift: 0.5, drag: 0.36, bank: 0.5, roll: 0.15, sway: 0.05 },
  // The engine still pushes, but it rolls over into an ever steeper turn.
  guidance: { held: [0.3, 4], lift: 0.75, drag: 0.2, bank: 1.25, roll: 0.4, sway: 0.03 },
  // With a wing gone it rolls round and round and dives like a dart, with the heavy nose first.
  break: { held: [0, 1.2], lift: 0.35, drag: 0, bank: Infinity, roll: 3.4, sway: 0.28 },
} as const satisfies Record<Loss, unknown>;
/** How quickly it can roll and sway, compared with a small drone: long wings and heavy engines turn over slowly. */
const NIMBLE: Record<Wreck['kind'], number> = { drone: 1, decoy: 1, jet: 1, helo: 0.7, hind: 0.6, cruise: 0.9, su35: 0.6, su57: 0.6, gripen: 0.6, f35: 0.6, f16: 0.6, mig29: 0.6, redmig29: 0.6, su34: 0.45, su25: 0.5, redsu25: 0.5, mig31: 0.45, su24: 0.4, tp84: 0.13, globaleye: 0.18, cargojet: 0.1, tu95: 0.11 };
/** Without its tail it goes head over heels, this many radians a second, and falls no faster than this share of the usual end speed. */
const TUMBLE = { turn: 5.2, end: 0.62 };
/** Broadside to the wind, in radians from nose first. */
const BROADSIDE = 1.35;
/** With one wing it rolls faster than the rest would. */
const LOPSIDED = 1.5;
const G = 9.81;

export function wreckOf(w: Pick<Wreck, 'key' | 'kind' | 'frame' | 'pos' | 'vel' | 'att' | 'bank' | 'how' | 'side' | 'size' | 'torn' | 'sheds' | 'pops' | 'burst' | 'manner'>): Wreck {
  const usual = BUILT[w.kind].speed;
  return { ...w, pos: { ...w.pos }, vel: { ...w.vel }, from: w.att, trim: clamp(len(w.vel), usual * 0.4, usual), time: 0, down: false };
}

/** One step of the fall. True once it has reached the ground. */
export function fall(w: Wreck, dt: number): boolean {
  // Something large takes longer to let go as well: its roll builds up over several seconds.
  const k = BUILT[w.kind], l = LOSS[w.how], n = NIMBLE[w.kind], late = w.how === 'break' ? 1 + (1 - n) * 4 : 1, m = w.manner ?? USUAL, loose = smooth(l.held[0] * m.held, l.held[1] * late * m.held, w.time), speed = Math.max(len(w.vel), 1), fwd = scale(w.vel, 1 / speed), q = (speed / w.trim) ** 2;
  const alone = !!w.torn && beheaded(w.torn), flat = m.flat && !alone, loops = w.how === 'break' && !flat && !!w.torn && tailless(w.kind, w.torn), one = !!w.torn && w.torn.includes('left') !== w.torn.includes('right'), end = k.end * (loops || flat ? TUMBLE.end : 1) * m.end;
  w.time += dt;
  if (w.how === 'break') w.bank += w.side * l.roll * m.roll * (one ? LOPSIDED : 1) * n * loose * dt;
  else w.bank += clamp(w.side * l.bank * m.roll * loose - w.bank, -l.roll * dt, l.roll * dt);
  // Lift is square to the path. While something still steers, it is as much as level flight takes, up to what the wings can give.
  const right = norm(cross(fwd, v3(0, 1, 0))), up = cross(right, fwd), level = clamp(1 - w.vel.y * 0.08, 0, 1.4 * q);
  const lift = G * lerp(level, alone ? 0 : l.lift * m.lift * q, loose), c = Math.cos(w.bank) * lift, s = Math.sin(w.bank) * lift;
  const drag = G * lerp(q / k.glide, w.how === 'break' ? (speed / end) ** 2 : l.drag * q, loose), push = G / k.glide * (w.how === 'guidance' ? 1 : Math.exp(-w.time * 1.2));
  const a = push - drag;
  w.vel = v3(w.vel.x + (up.x * c + right.x * s + fwd.x * a) * dt, w.vel.y + (up.y * c + right.y * s + fwd.y * a - G) * dt, w.vel.z + (up.z * c + right.z * s + fwd.z * a) * dt);
  w.pos = v3(w.pos.x + w.vel.x * dt, w.pos.y + w.vel.y * dt, w.pos.z + w.vel.z * dt);
  // The nose follows the path, swaying more the less is left of it.
  const slow = Math.sqrt(n), sway = l.sway * slow * loose * (w.torn && w.how !== 'break' ? 2.5 : 1), held = qmul(fighterAttitude(w), { x: sway / 2 * Math.sin(w.time * 5.3 * slow), y: sway / 2 * Math.sin(w.time * 4.1 * slow + w.side), z: 0, w: 1 });
  const turn = TUMBLE.turn * m.turn * (w.kind === 'cruise' ? 0.65 : 1) * loose * dt;
  if (loops) w.turned = (w.turned ?? 0) - turn;
  else if (flat) w.turned = clamp((w.turned ?? 0) - turn * 0.4, -BROADSIDE, BROADSIDE);
  const nose = w.turned ? qmul(held, { x: Math.sin(w.turned / 2), y: 0, z: 0, w: Math.cos(w.turned / 2) }) : held;
  const t = smooth(0, 0.8, w.time), same = nose.x * w.from.x + nose.y * w.from.y + nose.z * w.from.z + nose.w * w.from.w < 0 ? -1 : 1, mix = (n: number, f: number) => lerp(f * same, n, t);
  w.att = qnorm({ x: mix(nose.x, w.from.x), y: mix(nose.y, w.from.y), z: mix(nose.z, w.from.z), w: mix(nose.w, w.from.w) });
  const ground = Math.max(0, groundHeight(w.pos.x, w.pos.z));
  if (w.pos.y > ground) return false;
  w.pos.y = ground;
  return w.down = true;
}
