import { type Vec3, clamp, cross, dot, len, norm, scale, v3 } from './math';
import { type Missile, SEEKERS } from './weapons';

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/**
 * The view that follows a weapon. In metres from it: `back`, `up` and `side` for the camera, which looks at a point `ahead` of it.
 * At the end the camera draws back to `far` times the size of the explosion, but at least to `least`, and `rise` of that upwards.
 * Seconds: `stay` at an explosion, `miss` where a weapon ended without one. `turn` and `draw`: how quickly it follows a turn and draws back.
 */
export const FOLLOW = { back: 8, up: 1.7, side: 1.3, ahead: 40, far: 2.6, least: 60, most: 150, rise: 0.22, stay: 4, miss: 1.5, turn: 6, draw: 9,
  /** After a steep dive the camera swings round while it draws back, until it looks down no more steeply than this (the sine of the angle), and how quickly. */ steep: 0.4, swing: 4 };

/** What went off, as the mission keeps it. */
interface Burst { pos: Vec3; age: number; size: number; vel?: Vec3; ground?: boolean; water?: boolean }
/** Where the middle of a fire in the air is now: it flies on with what blew up, ever more slowly. The same as `explosion` in render/fire.ts draws it. */
const drift = (b: Burst) => b.vel && !b.ground && !b.water ? add(b.pos, scale(b.vel, 0.85 * (1 - Math.exp(-1.1 * b.age)) / 1.1)) : { ...b.pos };
export interface Shot { eye: Vec3; look: Vec3; up: Vec3 }

/** Only what you fired yourself: not what the wingmen, allies or air defence sent, nor what the other player did. */
export const yours = (m: Missile) => !m.wing && !m.pair && !m.post && !m.far && !m.own;

/** An outside view that flies along behind one of your weapons and stays a moment where it ends. */
export class Follow {
  weapon: Missile | null = null;
  /** Seconds since the weapon ended, or null while it flies. */
  ended: number | null = null;
  /** Shown once already, so that the key goes on to the other views. */
  private seen: Missile | null = null;
  private dir = v3(0, 0, -1);
  private up = v3(0, 1, 0);
  private back = FOLLOW.back;
  private burst: Burst | null = null;
  /** What had gone off already when the weapon was last seen flying. */
  private before = new Set<Burst>();

  /** The newest of your weapons in the air that you have not followed yet. */
  next(flying: Missile[]): Missile | null {
    const m = flying.filter(w => !w.spent && yours(w)).at(-1);
    return m && m !== this.seen ? m : null;
  }
  start(m: Missile, bursts: Burst[] = []) {
    this.weapon = this.seen = m; this.ended = this.burst = null; this.back = FOLLOW.back;
    this.before = new Set(bursts);
    this.dir = norm(m.vel); this.up = this.level();
  }
  stop() { this.weapon = this.burst = null; this.ended = null; }

  /** Upright seen along the way it flies. In a steep dive there is no such thing, so it keeps what it had. */
  private level() {
    const flat = sub(v3(0, 1, 0), scale(this.dir, this.dir.y)), up = this.up;
    const own = sub(up, scale(this.dir, dot(up, this.dir)));
    return len(flat) > 0.25 ? norm(flat) : len(own) > 0.01 ? norm(own) : norm(cross(v3(1, 0, 0), this.dir));
  }

  /** Where the camera is now, or null when there is nothing more to see. `pos` is where the weapon is drawn, `dt` real seconds and `bursts` what has gone off. */
  update(pos: Vec3, dt: number, bursts: Burst[] = []): Shot | null {
    const m = this.weapon;
    if (!m) return null;
    if (!m.spent) {
      const way = norm(m.vel), k = 1 - Math.exp(-dt * FOLLOW.turn);
      this.dir = norm(add(scale(this.dir, 1 - k), scale(way, k)));
      this.before = new Set(bursts);
      this.up = this.level();
    } else {
      this.ended = this.ended === null ? 0 : this.ended + dt;
      // Of what went off at that moment, the largest close by: a target that blows up is more than the warhead.
      // The two may be a step apart, so it looks again for a moment.
      if (!this.burst || this.ended < 0.3) this.burst = bursts.filter(b => !this.before.has(b) && len(sub(b.pos, m.pos)) < 80).sort((a, b) => b.size - a.size)[0] ?? this.burst;
      if (this.ended >= (this.burst ? FOLLOW.stay : FOLLOW.miss)) { this.stop(); return null; }
      if (this.burst) {
        this.back += (clamp(this.burst.size * FOLLOW.far, FOLLOW.least, FOLLOW.most) - this.back) * (1 - Math.exp(-dt * FOLLOW.draw));
        if (this.dir.y < -FOLLOW.steep) {
          // Straight down, the top of the picture is what lies ahead.
          const on = norm(v3(this.dir.x + this.up.x, 0, this.dir.z + this.up.z)), want = add(scale(on, Math.sqrt(1 - FOLLOW.steep ** 2)), v3(0, -FOLLOW.steep, 0)), k = 1 - Math.exp(-dt * FOLLOW.swing);
          this.dir = norm(add(scale(this.dir, 1 - k), scale(want, k)));
          this.up = this.level();
        }
      }
    }
    const right = cross(this.dir, this.up), out = this.back - FOLLOW.back;
    const at = m.spent ? this.burst ? drift(this.burst) : { ...m.pos } : pos;
    const eye = add(at, add(scale(this.dir, -this.back), add(scale(this.up, FOLLOW.up), scale(right, FOLLOW.side))));
    eye.y += out * FOLLOW.rise;
    // Drawing back, it looks at the explosion itself.
    const look = add(at, scale(this.dir, FOLLOW.ahead * clamp(1 - out / 30, 0, 1)));
    return { eye, look, up: this.up };
  }
}

/** Its name for the message on the screen. */
export const callIt = (m: Missile) => { const k = SEEKERS[m.kind ?? 'ir']; return k.rocket ? 'rocket' : k.glide !== undefined ? 'bomb' : 'missile'; };
