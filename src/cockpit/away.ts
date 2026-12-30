import { type Vec3, clamp, v3 } from '../sim/math';

/** How far the pilot's head is from its resting place: turned to the left and up in radians, and moved to the right, up and back in metres. `roll` is the head tilted to the left shoulder, in radians. */
export interface Away { yaw: number; pitch: number; roll?: number; x: number; y: number; z: number }

const DEG = Math.PI / 180;
/** So many faces make the middle: about a third of a second. */
const FIRST = 10;

/**
 * From a turn of the player's head to one of the pilot's, in degrees. The player must keep seeing the screen, so the pilot turns further.
 * The first `dead` degrees do nothing. After that one degree counts as `from`, growing to `to`, so that reading the displays stays calm.
 */
export function more(turn: number, dead: number, from: number, to: number): number {
  const RAMP = 10, a = Math.max(0, Math.abs(turn) - dead), b = Math.min(a, RAMP);
  return Math.sign(turn) * (from * b + (to - from) * b * b / (2 * RAMP) + to * (a - b));
}
/** Only the turning of the head, for players who switched off fine tracking: no leaning and no tilt. */
export const onlyTurned = (a: Away): Away => ({ yaw: a.yaw, pitch: a.pitch, roll: 0, x: 0, y: 0, z: 0 });

/** How far a player turns the head comfortably to each side, in degrees, while still seeing the screen. */
export interface Reach { left: number; right: number; up: number; down: number }
/** Fits most players: with this reach the pilot looks a quarter turn to the side. */
export const USUAL: Reach = { left: 30, right: 30, up: 22, down: 22 };
/** Nobody's reach counts as less or more than this: a very small one would make every tremble a jump. */
export const LEAST: Reach = { left: 18, right: 18, up: 12, down: 12 }, MOST: Reach = { left: 50, right: 50, up: 40, down: 40 };
/** A reach kept in the browser, or null when there is none or it makes no sense. */
export function readReach(text: string | null): Reach | null {
  try {
    const r = JSON.parse(text ?? 'null') as Reach | null, keys = Object.keys(USUAL) as (keyof Reach)[];
    return r && keys.every(k => Number.isFinite(r[k])) ? Object.fromEntries(keys.map(k => [k, clamp(r[k], LEAST[k], MOST[k])])) as unknown as Reach : null;
  } catch { return null; }
}
/** Stretches a turn beyond the first `dead` degrees, so that the player's own reach counts as the usual one. */
const stretch = (turn: number, dead: number, own: number, usual: number) => Math.sign(turn) * (Math.min(Math.abs(turn), dead) + Math.max(0, Math.abs(turn) - dead) * (usual - dead) / (own - dead));
const calm = (v: number, dead: number) => Math.sign(v) * Math.max(0, Math.abs(v) - dead);

/**
 * Takes the shaking out of a measurement: strongly while it rests, less while it moves fast (the "one euro" filter). `eager` says how much speed counts.
 * One wrong face among right ones is left out. And the result has some `play`: it rests until the measurement has moved further than that, so holding the head
 * about still holds the view quite still, wherever it looks.
 */
class Smooth {
  private at: number | null = null;
  private speed = 0;
  private late: number[] = [];
  private held = 0;
  constructor(private eager: number, private play: number) {}
  next(raw: number, dt: number) {
    this.late.push(raw); if (this.late.length > 3) this.late.shift();
    const v = this.late.length < 3 ? raw : [...this.late].sort((a, b) => a - b)[1];
    if (this.at === null) return this.held = this.at = v;
    const part = (hertz: number) => 1 - Math.exp(-2 * Math.PI * hertz * dt);
    this.speed += ((v - this.at) / dt - this.speed) * part(1);
    this.at += (v - this.at) * part(1 + this.eager * Math.abs(this.speed));
    return this.held = clamp(this.held, this.at - this.play, this.at + this.play);
  }
}

const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3) => v3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
const unit = (a: Vec3) => { const l = Math.hypot(a.x, a.y, a.z) || 1; return v3(a.x / l, a.y / l, a.z / l); };

/**
 * Knows how the player sits when looking straight ahead, and measures from there. So it does not matter where on the tablet the camera is.
 * A face comes as a 4x4 matrix, column by column, in centimetres: x to the player's left, y up, z towards the camera.
 */
export class Centre {
  private first: { side: Vec3; up: Vec3; out: Vec3; at: Vec3 } | null = null;
  private sum = { up: v3(), out: v3(), at: v3() };
  private n = 0;
  private time = 0;
  private smooth = this.fresh();
  /** Null until the middle is known. */
  away: Away | null = null;
  /** How far the player's own head is turned to the left and up, in degrees. */
  turned: { yaw: number; pitch: number } | null = null;
  /** How far this player turns the head. */
  reach = USUAL;

  private fresh() { return { yaw: new Smooth(0.03, 0.5), pitch: new Smooth(0.03, 0.5), roll: new Smooth(0.03, 0.8), x: new Smooth(0.08, 0.2), y: new Smooth(0.08, 0.2), z: new Smooth(0.08, 0.3) }; }
  clear() { this.first = this.away = this.turned = null; this.n = 0; this.sum = { up: v3(), out: v3(), at: v3() }; this.smooth = this.fresh(); }

  /** One more face, at this time in seconds. */
  add(m: ArrayLike<number>, time: number) {
    const up = v3(m[4], m[5], m[6]), out = unit(v3(m[8], m[9], m[10])), at = v3(m[12], m[13], m[14]), dt = clamp(time - this.time, 0.005, 0.2);
    this.time = time;
    if (!this.first) {
      for (const [k, v] of [['up', unit(up)], ['out', out], ['at', at]] as const) for (const i of ['x', 'y', 'z'] as const) this.sum[k][i] += v[i];
      if (++this.n < FIRST) return;
      const o = unit(this.sum.out), side = unit(cross(this.sum.up, o)), s = this.sum.at;
      this.first = { side, up: cross(o, side), out: o, at: v3(s.x / this.n, s.y / this.n, s.z / this.n) };
    }
    const f = this.first, moved = v3(at.x - f.at.x, at.y - f.at.y, at.z - f.at.z), s = this.smooth;
    const yaw = s.yaw.next(Math.atan2(dot(out, f.side), dot(out, f.out)) / DEG, dt), pitch = s.pitch.next(Math.asin(clamp(dot(out, f.up), -1, 1)) / DEG, dt);
    // Tilted: how far the crown has gone to the side, seen from the way the face points, so that turning or nodding does not count.
    const level = unit(cross(f.up, out)), roll = s.roll.next(Math.atan2(dot(up, level), dot(up, cross(out, level))) / DEG, dt);
    const x = s.x.next(-dot(moved, f.side), dt), y = s.y.next(dot(moved, f.up), dt), z = s.z.next(-dot(moved, f.out), dt);
    this.turned = { yaw, pitch };
    const { reach } = this, wide = stretch(yaw, 4, yaw > 0 ? reach.left : reach.right, USUAL.left), high = stretch(pitch, 3.5, pitch > 0 ? reach.up : reach.down, USUAL.up);
    this.away = {
      // The first few degrees hold the cockpit still. About 19 degrees at the tablet are 45 in the cockpit, and 30 are 90.
      yaw: clamp(more(wide, 4, 1.2, 4), -120, 120) * DEG, pitch: clamp(more(high, 3.5, 1, 2.8), -75, 60) * DEG,
      // Most people tilt a little when they turn, so a small tilt does nothing. After that the cockpit tilts as much as the head.
      roll: clamp(calm(roll, 4), -30, 30) * DEG,
      // Strapped in, the pilot can lean a hand's width ahead and two to the side, and the headrest is close behind.
      x: clamp(calm(x, 1.2) * 0.022, -0.18, 0.18), y: clamp(calm(y, 1.2) * 0.01, -0.05, 0.05), z: clamp(calm(z, 1.5) * 0.01, -0.12, 0.04),
    };
  }
}
