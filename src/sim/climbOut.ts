import type { Airframe } from './airframe';
import { NAME } from './damage';
import { type Vec3, clamp, smooth, v3 } from './math';
import { type Sight, WALK, sightsOf, walk } from './walkRound';

/** Seconds: the canopy swings open, the ladder is put against the sill while it does, and then you get up. */
export const CANOPY = { unlatch: 0.6, open: 3.2, ladder: 3.1, set: 0.9, up: 4.3 };
/** How far the canopy turns about its hinges on the left, in radians. */
export const SWING = 1.32;
/** Where the eye is in the jet, measured from the middle of its model, and which way it looks: left and up are positive. */
export interface Pose { eye: Vec3; yaw: number; pitch: number; /** Angle of view in degrees. */ fov: number; /** Height on the stage of what is level with the eye. */ middle: number }

/** The way out: second, where the eye is, what it looks at, and the angle of view. You go over the right sill and down the ladder backwards, facing the jet. */
const WAY: number[][] = [
  [0, 0, 0.62, -3.92, 0, 0.62, -10, 63.7], [0.9, 0.04, 0.82, -3.88, 0, 0.46, -6, 61], [1.8, 0.5, 1.32, -4.0, 0, 0.32, -4.75, 58], [2.8, 1.42, 1.1, -4.35, 0.05, 0.22, -4.45, 56],
  [4.5, 2.2, -0.62, -4.75, 0.75, 0.32, -4.1, 54], [6.1, 4.6, -0.68, -6.2, 0, 0.1, -2.6, 56], [8, 4.8, -0.68, -6.3, 0, 0.1, -2.5, 56],
];
/** The seconds in which the feet are on the steps, and when you stand on the floor. */
const LADDER = { from: 2.8, to: 4.4, steps: 5 };
/** After a hit you first stand up and look back over the wings and the spine, which nobody sees from the floor. That takes so many seconds longer. */
const BACK = { from: 1.5, stay: 2.6, more: 4.4 };
const LOOK_BACK: number[][] = [WAY[0], [BACK.from, 0.3, 1.5, -3.95, -0.1, 0.35, 1.2, 60], [BACK.from + BACK.stay, 0.3, 1.5, -3.95, -0.1, 0.35, 1.2, 60], ...WAY.slice(2).map(([t, ...p]) => [t + BACK.more, ...p])];
/** The way with angles instead of places to look at, so that the head turns evenly. */
const turned = (way: number[][]) => way.map(([t, x, y, z, a, b, c, fov]) => [t, x, y, z, Math.atan2(x - a, z - c), Math.atan2(b - y, Math.hypot(a - x, c - z)), fov]);
const PLAIN = turned(WAY), HURT = turned(LOOK_BACK);
/** A smooth line through all of them. */
function along(TURNS: number[][], t: number): number[] {
  const i = clamp(TURNS.findIndex(p => p[0] > t) - 1, 0, TURNS.length - 2), j = t >= TURNS.at(-1)![0] ? TURNS.length - 2 : i, a = TURNS[j], b = TURNS[j + 1], h = b[0] - a[0], k = clamp((t - a[0]) / h, 0, 1);
  const slope = (n: number, q: number) => { const p = TURNS[n - 1], r = TURNS[n + 1]; const at = TURNS[n][q]; return p && r && p[q] !== at && r[q] !== at ? (r[q] - p[q]) / (r[0] - p[0]) : 0; };
  return a.map((v, q) => { const w = b[q], k2 = k * k, k3 = k2 * k; return v * (2 * k3 - 3 * k2 + 1) + slope(j, q) * h * (k3 - 2 * k2 + k) + w * (3 * k2 - 2 * k3) + slope(j + 1, q) * h * (k3 - k2); });
}
export type Heard = 'latch' | 'motor' | 'open' | 'ladder' | 'step';

/** The end of a flight in your own shelter: the canopy opens, you climb out and look at your jet. If it was hit, you go round it and see where. */
export class ClimbOut {
  private t = 0;
  private from: Pose | null = null;
  /** `outside`: the canopy is seen from beside the jet, for the painted cockpit, which has none. `still`: no moving camera, for those who asked for less motion. */
  constructor(private outside = false, private still = false, damage?: Airframe) {
    if (!damage || damage.whole) return;
    this.sights = sightsOf(damage); this.turns = outside || still ? PLAIN : HURT;
  }
  private turns = PLAIN;
  /** What there is to see of the damage, in the order in which you come to it. */
  readonly sights: Sight[] = [];
  /** Seconds after getting up at which you stand on the floor, and at which the walk round the jet ends. */
  private get floor() { return this.turns.at(-2)![0]; }
  private get end() { const w = this.round(Infinity); return w ? this.floor + w.lasts : this.turns.at(-1)![0]; }
  /** The walk round the jet, so many seconds after you stood on the floor. */
  private round(t: number) { const [, x, y, z] = this.turns.at(-2)!; return this.sights.length ? walk(this.sights, v3(x, y, z), t, this.still) : null; }
  /** How far the canopy is open, and how far the ladder has come up to the sill, from 0 to 1. */
  get open() { return smooth(0, 1, (this.t - CANOPY.unlatch) / CANOPY.open); }
  /** How far the handle has been pulled. */
  get pull() { return smooth(0, 1, this.t / CANOPY.unlatch); }
  get ladder() { return smooth(0, 1, (this.t - CANOPY.ladder) / CANOPY.set); }
  private get way() { return this.t - CANOPY.up; }
  /** You still sit in the jet and can look around. */
  get seated() { return !this.outside && this.way < 0; }
  /** It is time to look ahead, because you are about to get up. */
  get rising() { return this.way > -0.7; }
  /** How dark the glass looks: hardly from the seat, and as on every other jet from outside. */
  get tint() { return this.outside ? 0.42 : (0.1 + 0.32 * smooth(0, 1.6, this.way)) * Math.min(1, this.open * 2); }
  /** Your own body is in the seat. It goes as soon as it is out of sight. */
  get body() { return !this.outside && this.way < 0.3; }
  /** From 0 to 1 as the picture goes dark at the end. */
  get dark() { return clamp((this.way - this.end + 0.4) / 0.4, 0, 1); }
  get done() { return this.dark >= 1; }
  get words() {
    if (!this.seated) { const s = this.way < this.floor ? null : this.round(this.way - this.floor)?.at; return s ? s.part ? `${NAME[s.part][0].toUpperCase()}${NAME[s.part].slice(1)}: ${s.state === 2 ? 'badly damaged' : 'damaged'}` : 'Holes in the skin' : ''; }
    return this.open < 1 ? 'The canopy is opening' : 'Climbing out';
  }
  /** Seconds spent on looking back before you go over the side. */
  private get later() { return this.turns === HURT ? BACK.more : 0; }
  /** Time goes on. Returns what there is to hear. */
  step(dt: number): Heard[] {
    const was = this.t, now = this.t += dt, past = (at: number) => was <= at && now > at, all: Heard[] = [];
    if (past(0)) all.push('latch');
    if (past(CANOPY.unlatch)) all.push('motor');
    if (past(CANOPY.unlatch + CANOPY.open)) all.push('open');
    if (past(CANOPY.ladder + CANOPY.set)) all.push('ladder');
    if (!this.outside && !this.still) for (let i = 0; i <= LADDER.steps; i++) if (past(CANOPY.up + LADDER.from + (LADDER.to - LADDER.from) * i / LADDER.steps + this.later)) all.push('step');
    if (!this.still && this.sights.length) { const at = CANOPY.up + this.floor, paces = (t: number) => t < at ? 0 : Math.floor(this.round(t - at)!.gone / WALK.pace); if (paces(now) > paces(was)) all.push('step'); }
    return all;
  }
  /** Where the camera is once you have left the seat. `seat` is how you sat and looked just before. */
  pose(seat: Pose): Pose {
    this.from ??= seat;
    const end = this.floor, cut = this.outside || this.still, t = cut ? Math.max(end, this.way) : this.way, [, x, y, z, yaw, pitch, fov] = along(this.turns, Math.min(t, this.sights.length ? end : Infinity));
    const f = this.from, k = cut ? 1 : smooth(0, 0.9, t), round = t >= end ? this.round(t - end) : null, mix = (a: number, b: number) => a + (b - a) * k;
    if (round) { const { eye, look } = round, x = look.x - eye.x, y = look.y - eye.y, z = look.z - eye.z; return { eye, yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.hypot(x, z)), fov, middle: 540 }; }
    // Your weight shifts a little with every step.
    const down = t - this.later, on = cut ? 0 : smooth(LADDER.from, LADDER.from + 0.3, down) * (1 - smooth(LADDER.to, LADDER.to + 0.3, down)), step = (down - LADDER.from) / (LADDER.to - LADDER.from) * LADDER.steps * Math.PI;
    return { eye: v3(mix(f.eye.x, x), mix(f.eye.y, y) + on * 0.022 * Math.abs(Math.sin(step)), mix(f.eye.z, z) + on * 0.02 * Math.sin(step)), yaw: mix(f.yaw, yaw), pitch: mix(f.pitch, pitch), fov: mix(f.fov, fov), middle: mix(f.middle, 540) };
  }
}
