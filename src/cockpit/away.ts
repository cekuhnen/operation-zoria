import { type Vec3, clamp, v3 } from '../sim/math';

/** How far the pilot's head is from its resting place: turned to the left and up in radians, and moved to the right, up and back in metres. */
export interface Away { yaw: number; pitch: number; x: number; y: number; z: number }

const DEG = Math.PI / 180;
/** So many faces make the middle: about a third of a second. */
const FIRST = 10;

/**
 * From a turn of the player's head to one of the pilot's, in degrees. The player must keep seeing the screen, so the pilot turns further.
 * The first `dead` degrees do nothing. After that one degree counts as `from`, growing to `to`, so that reading the displays stays calm.
 */
export function more(turn: number, dead: number, from: number, to: number): number {
  const RAMP = 7, a = Math.max(0, Math.abs(turn) - dead), b = Math.min(a, RAMP);
  return Math.sign(turn) * (from * b + (to - from) * b * b / (2 * RAMP) + to * (a - b));
}
const calm = (v: number, dead: number) => Math.sign(v) * Math.max(0, Math.abs(v) - dead);

/** Takes the shaking out of a measurement: strongly while it rests, hardly while it moves fast (the "one euro" filter). `eager` says how much speed counts. */
class Smooth {
  private at: number | null = null;
  private speed = 0;
  constructor(private eager: number) {}
  next(v: number, dt: number) {
    if (this.at === null) return this.at = v;
    const part = (hertz: number) => 1 - Math.exp(-2 * Math.PI * hertz * dt);
    this.speed += ((v - this.at) / dt - this.speed) * part(1);
    return this.at += (v - this.at) * part(1.2 + this.eager * Math.abs(this.speed));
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

  private fresh() { return { yaw: new Smooth(0.03), pitch: new Smooth(0.03), x: new Smooth(0.08), y: new Smooth(0.08), z: new Smooth(0.08) }; }
  clear() { this.first = this.away = null; this.n = 0; this.sum = { up: v3(), out: v3(), at: v3() }; this.smooth = this.fresh(); }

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
    const x = s.x.next(-dot(moved, f.side), dt), y = s.y.next(dot(moved, f.up), dt), z = s.z.next(-dot(moved, f.out), dt);
    this.away = {
      // About 16 degrees at the tablet are 45 in the cockpit, and 28 are 90.
      yaw: clamp(more(yaw, 2.5, 1.2, 4), -120, 120) * DEG, pitch: clamp(more(pitch, 2.5, 1, 2.5), -75, 60) * DEG,
      // Strapped in, the pilot can lean about a hand's width, and the headrest is close behind.
      x: clamp(calm(x, 1.2) * 0.012, -0.12, 0.12), y: clamp(calm(y, 1.2) * 0.01, -0.05, 0.05), z: clamp(calm(z, 1.5) * 0.01, -0.12, 0.04),
    };
  }
}
