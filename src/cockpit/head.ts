import { type Quat, type Vec3, clamp, rotate, v3 } from '../sim/math';
import type { Away } from './away';
import { BACK } from './seat';

const DEG = Math.PI / 180;
/**
 * How far the view turns for each look, and how the pilot leans to see past the seat. `x` is towards the right.
 * Nobody can look straight back: strapped in, a pilot twists, slides towards the canopy and looks over a shoulder. `rear` is the left one.
 */
const LOOKS = {
  front: { yaw: 0, pitch: 0, x: 0, y: 0, z: 0 },
  left: { yaw: 90, pitch: -18, x: 0, y: 0, z: 0 },
  right: { yaw: -90, pitch: -18, x: 0, y: 0, z: 0 },
  rear: { yaw: 140, pitch: -5, x: -0.17, y: 0.03, z: -0.1 },
  down: { yaw: 0, pitch: -56, x: 0, y: 0, z: 0 },
};
export type Look = keyof typeof LOOKS;
/** As far as the head and shoulders turn to either side. */
export const FAR = 150 * DEG;
/** Where the head turns on the neck, in metres from the eye when it looks ahead. */
const NECK = { y: -0.11, z: 0.09 };
/** The headrest stops the head from going further back than this. */
const REST = 0.06;
/** How far down the pilot can look, for how far the head is turned: chin on the chest ahead, but hardly at all over a shoulder. */
const LOW = [[0, -75], [90, -50], [150, -8]].map(p => p.map(v => v * DEG));
export function lowest(yaw: number) {
  const a = Math.min(Math.abs(yaw), LOW[2][0]), i = a < LOW[1][0] ? 0 : 1, [[x, from], [y, to]] = [LOW[i], LOW[i + 1]];
  return from + (to - from) * (a - x) / (y - x);
}
/** Following a target, the eyes stop this far down: here the edge of the canopy is still low in the picture, with the sky and the horizon above it. */
export const SILL = -15 * DEG;
/** The direction to look in for a target in direction `want`, in the jet's own axes: never down into the cockpit, which would hide it anyway. */
export function overSill(want: Vec3): Vec3 {
  const flat = Math.hypot(want.x, want.z), low = Math.max(SILL, lowest(Math.atan2(-want.x, -want.z)));
  if (Math.atan2(want.y, flat) >= low) return want;
  return flat < 1e-6 ? v3(0, Math.sin(low), -Math.cos(low)) : v3(want.x / flat * Math.cos(low), Math.sin(low), want.z / flat * Math.cos(low));
}
/** How far a target must cross over behind the jet before the pilot looks over the other shoulder. */
const SWAP = 18 * DEG;
const OWN = ['yaw', 'pitch', 'roll', 'x', 'y', 'z'] as const;
const KEYS = ['yaw', 'pitch', 'roll', 'drop', 'x', 'y', 'z', 'back'] as const;
type Pose = Record<typeof KEYS[number], number>;
/** How quickly the head moves: a quarter turn takes about a third of a second. */
const SPEED = 13;
const step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** One step of a spring that never swings past its goal: the new value and speed. */
function spring(at: number, to: number, speed: number, dt: number, k: number): [number, number] {
  if (dt === Infinity || (Math.abs(at - to) < 5e-4 && Math.abs(speed) < 5e-3)) return [to, 0];
  const d = at - to, t = (speed + k * d) * dt, e = Math.exp(-k * dt);
  return [to + (d + t) * e, (speed - k * t) * e];
}

/** Leaning over the shoulder on this side: 1 is left, -1 is right. `much` is 0 when looking to the side, 1 when looking as far back as it goes. */
const over = (side: number, much: number) => ({ x: LOOKS.rear.x * side * much, y: LOOKS.rear.y * much, z: LOOKS.rear.z * much });

/**
 * Where the pilot can look to follow something in direction `want`, coming from `from`; both are in the jet's own axes.
 * What is behind the seat is out of reach, so the head stops at the shoulder `side` until the target is clearly on the other one.
 * Changing shoulders goes past the nose, or over the top for something high up, but never through the seat.
 */
export function reach(want: Vec3, from: Vec3, side: number): { dir: Vec3; side: number } {
  const yaw = Math.atan2(-want.x, -want.z), flat = Math.hypot(want.x, want.z), high = Math.atan2(want.y, flat), behind = Math.abs(yaw) > Math.PI / 2;
  if (!behind || Math.abs(yaw) < Math.PI - SWAP) side = Math.sign(yaw) || side;
  let to = yaw;
  if (behind) {
    // The higher it is, the more tilting the head back helps: what counts is the angle from straight back.
    const edge = Math.PI - FAR, up = Math.max(high, 0), gap = up < edge ? Math.acos(clamp(Math.cos(edge) / Math.cos(up), -1, 1)) : 0;
    const beyond = yaw * side < 0 ? Infinity : Math.abs(yaw);
    if (gap && beyond > Math.PI - gap) to = side * (Math.PI - gap);
  }
  const now = Math.atan2(-from.x, -from.z), low = Math.max(want.y, from.y) < Math.sin(Math.PI - FAR);
  if (low && now * to < 0 && Math.abs(now) + Math.abs(to) > 170 * DEG) return { dir: v3(0, 0, -1), side };
  return { dir: v3(-Math.sin(to) * flat, want.y, -Math.cos(to) * flat), side };
}

/** The pilot's head in the 3D cockpit, in the jet's own axes. It turns like a neck: it starts softly, and settles without swinging. */
export class Head {
  /** `drop` is 1 when the horizon sits at the head-up display, and 0 when it sits mid-screen. `back` is 1 when the pilot sits back. */
  readonly pose: Pose = { yaw: 0, pitch: 0, roll: 0, drop: 1, x: 0, y: 0, z: 0, back: 0 };
  private speed: Pose = { yaw: 0, pitch: 0, roll: 0, drop: 0, x: 0, y: 0, z: 0, back: 0 };
  /** Sit back for a wider view, in every direction. */
  back = false;
  private look: Look | 'track' = 'front';
  private side = 1;
  /** How far the pilot looks away from the chosen view by dragging, and how fast that glides back. */
  private free = { yaw: 0, pitch: 0 };
  private glide = { yaw: 0, pitch: 0 };
  private held = false;
  /** How the player's own head is turned and leaned, when the camera follows it. It adds to everything else, and `wish` is where it goes. */
  private own: Required<Away> = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };
  private drift: Required<Away> = { yaw: 0, pitch: 0, roll: 0, x: 0, y: 0, z: 0 };
  private wish: Away | null = null;
  /** Move with the player's own head. Null lets the pilot's head glide back. */
  guide(to: Away | null) { this.wish = to; }

  /** Turn the head by hand, on top of the chosen view. Positive is to the left and up. */
  drag(yaw: number, pitch: number) {
    this.held = true; this.glide.yaw = this.glide.pitch = 0;
    this.free.yaw = clamp(this.pose.yaw + this.own.yaw + this.free.yaw + yaw, -FAR, FAR) - this.pose.yaw - this.own.yaw;
    this.free.pitch = clamp(this.pitch + pitch, lowest(this.yaw), 85 * DEG) - this.pose.pitch - this.own.pitch;
  }
  /** Let go: the head glides back the way it came. */
  release() { this.held = false; }
  private get loose() { return this.free.yaw !== 0 || this.free.pitch !== 0 || this.own.yaw !== 0 || this.own.pitch !== 0; }
  private settle(dt: number) {
    if (!this.held) for (const k of ['yaw', 'pitch'] as const) [this.free[k], this.glide[k]] = spring(this.free[k], 0, this.glide[k], dt, 9);
    // Back to the middle it goes gently: the player may only have scratched an ear.
    for (const k of OWN) [this.own[k], this.drift[k]] = spring(this.own[k], this.wish?.[k] ?? 0, this.drift[k], dt, this.wish ? 15 : 5);
  }
  private get yaw() { return this.loose ? clamp(this.pose.yaw + this.free.yaw + this.own.yaw, -FAR, FAR) : this.pose.yaw; }
  private get pitch() { return clamp(this.pose.pitch + this.free.pitch + this.own.pitch, lowest(this.yaw), Math.PI / 2); }
  /** Lean for any direction, the way the fixed views do: past the seat. */
  private bend(): { x: number; y: number; z: number } {
    const { yaw } = this;
    return over(Math.sign(yaw), step(95 * DEG, 138 * DEG, Math.abs(yaw)));
  }

  private goal(look: Look): Pose {
    const g = LOOKS[look], s = look === 'rear' ? this.side : 1;
    return { yaw: g.yaw * DEG * s, pitch: g.pitch * DEG, roll: 0, drop: look === 'front' ? 1 : 0, x: g.x * s, y: g.y, z: g.z, back: Number(this.back) };
  }
  /** Turn towards a look. With `at once` there is no movement in between. */
  turn(look: Look, dt: number, atOnce = false) {
    // Look back over the shoulder to which the head is already turned.
    if (look !== this.look) { this.side = this.pose.yaw < -1e-3 ? -1 : 1; this.look = look; }
    const g = this.goal(look), p = this.pose;
    // From one shoulder to the other the head swings past the nose, never through the seat.
    p.yaw = clamp(p.yaw, -Math.PI, Math.PI);
    this.settle(atOnce ? Infinity : dt);
    if (this.loose) Object.assign(g, this.bend());
    for (const k of KEYS) this.ease(k, g[k], atOnce ? Infinity : dt);
  }
  /** Follow something: the direction is given, and only the leaning is eased. */
  follow(q: Quat, dt: number, atOnce = false) {
    this.look = 'track';
    // Turn, then nod, then tilt: the angles of this rotation in that order
    const f = rotate(q, v3(0, 0, -1)), u = rotate(q, v3(0, 1, 0)), r = rotate(q, v3(1, 0, 0)), flat = Math.hypot(f.x, f.z), p = this.pose;
    p.pitch = Math.asin(clamp(f.y, -1, 1));
    if (flat > 1e-4) { p.yaw = Math.atan2(-f.x, -f.z); p.roll = Math.atan2(r.y, u.y); }
    else { p.yaw = Math.atan2(-r.z, r.x); p.roll = 0; }
    this.speed.yaw = this.speed.pitch = this.speed.roll = 0;
    const back = step(0.1, 0.74, f.z), t = atOnce ? Infinity : dt;
    this.settle(t);
    const lean = this.loose ? this.bend() : over(-clamp(f.x * 3, -1, 1), back);
    this.ease('drop', 0, t); this.ease('back', Number(this.back), t); this.ease('x', lean.x, t); this.ease('y', lean.y, t); this.ease('z', lean.z, t);
  }
  private ease(k: keyof Pose, to: number, dt: number) {
    [this.pose[k], this.speed[k]] = spring(this.pose[k], to, this.speed[k], dt, SPEED);
  }

  /** Looking straight ahead and not moving. */
  get resting() { const p = this.pose; return !this.held && !this.loose && OWN.every(k => this.own[k] === 0) && KEYS.every(k => p[k] === (k === 'drop' ? 1 : k === 'back' ? Number(this.back) : 0)); }
  get q(): Quat {
    const { yaw, pitch } = this, roll = this.pose.roll + this.own.roll, [a, b, c] = [yaw / 2, pitch / 2, roll / 2];
    const [sa, ca, sb, cb, sc, cc] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b), Math.sin(c), Math.cos(c)];
    return { x: ca * sb * cc + sa * cb * sc, y: sa * cb * cc - ca * sb * sc, z: ca * cb * sc - sa * sb * cc, w: ca * cb * cc + sa * sb * sc };
  }
  /** Angle between the nose and where the pilot looks. */
  get away() { return Math.acos(clamp(Math.cos(this.yaw) * Math.cos(this.pitch), -1, 1)); }
  /** 1 when the pilot looks down into the cockpit, where a helmet switches its marks off, and 0 when looking out. */
  get inside() { return step(28 * DEG, 42 * DEG, -this.pitch); }
  /**
   * Where the eye is, from where it is when looking ahead. The body stays where it is, so the eye may only go where the neck takes it:
   * otherwise the pilot sees the own collar with no head in it. Far over a shoulder the leaning of the whole body takes over.
   */
  get lean(): Vec3 {
    const { q, pose: p, own } = this, eye = rotate(q, v3(0, -NECK.y, -NECK.z)), k = 1 - step(0.1, 0.74, rotate(q, v3(0, 0, -1)).z);
    const z = eye.z + NECK.z;
    return v3(p.x + (own.x + eye.x) * k, p.y + (own.y + eye.y + NECK.y) * k, p.z + (own.z + (z > 0 ? REST * Math.tanh(z / REST) : z)) * k);
  }
  /** How large everything appears: 1 leaning forward, less when sitting back. */
  get zoom() { return 1 + (BACK.zoom - 1) * this.pose.back; }
  /** Stage height of what is level with the eye. */
  middle(front: number) { front += (BACK.middle - front) * this.pose.back; return 540 + (front - 540) * this.pose.drop * (1 - step(0, 45 * DEG, Math.hypot(this.free.yaw + this.own.yaw, this.free.pitch + this.own.pitch))); }
}

/**
 * A CSS matrix that moves the head-up display, drawn for looking ahead, to where its marks are when the head is turned.
 * The marks are infinitely far away, so only the direction of the view matters. `shown` is the focal length of the view, if it is not the one they were drawn for.
 */
export function turned(q: Quat, focal: number, cx: number, front: number, now: number, shown = focal): string {
  const back = { x: -q.x, y: -q.y, z: -q.z, w: q.w };
  // What each pixel column, pixel row and the corner of the picture contribute to a direction
  const parts = [v3(1 / focal, 0, 0), v3(0, -1 / focal, 0), v3(-cx / focal, front / focal, -1)].map(d => rotate(back, d));
  const [x, y, o] = parts.map(v => [shown * v.x - cx * v.z, -shown * v.y - now * v.z, -v.z]);
  return `matrix3d(${[x[0], x[1], 0, x[2], y[0], y[1], 0, y[2], 0, 0, 1, 0, o[0], o[1], 0, o[2]].map(n => n.toFixed(9)).join()})`;
}
