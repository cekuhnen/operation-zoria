import { type Quat, type Vec3, clamp, dot, len, lerp, norm, rotate, scale, v3 } from './math';
import { bent, closeness } from './trail';
import { BARRIER, Barrier, SHOCK, type Shock, soundSpeed } from './barrier';

/** What the air shows of a hard turn: lines from the wing tips, and mist over the wings. G at which each begins and is at its fullest. */
export const VAPOUR = { tips: [5, 9], wings: [7, 8.6], life: 1.2,
  /** Behind the wing the two whirls roll up closer together: metres inward (from afar, and stronger close by), and how far back most of that is done. Seen from behind in a turn, this is the bend that shows. */ inward: [0.8, 2.6], rolled: 14 } as const;

/** A wing: metres from the middle, front and back edge, height. Then where the line leaves its tip. From the models in `src/render`. */
interface Wing { root: [number, number, number, number]; end: [number, number, number, number]; tip: [number, number, number] }
export const WINGS: Record<string, Wing | undefined> = {
  gripen: { root: [0.95, -0.9, 3.3, -0.05], end: [4.1, 3.05, 3.2, -0.2], tip: [4.21, -0.22, 4.3] },
  su35: { root: [2.3, -0.9, 4.5, 0.1], end: [7.5, 3.8, 5, 0], tip: [7.59, -0.05, 5.7] },
  su57: { root: [2.5, -1, 5.6, 0.12], end: [6.9, 4.8, 5.9, -0.08], tip: [7.05, -0.11, 5.55] },
  f35: { root: [1.9, -2.05, 3.75, 0.15], end: [5.35, 0.78, 2.3, 0.02], tip: [5.35, 0, 2.3] },
  f16: { root: [1.1, -1.7, 2.5, 0.05], end: [4.72, 1.35, 2.5, 0.02], tip: [4.85, 0, 2.9] },
  mig29: { root: [1.75, -0.7, 3.4, 0.15], end: [5.68, 2.55, 3.72, -0.08], tip: [5.68, -0.1, 3.72] },
  mig31: { root: [1.7, -1.75, 4.7, 0.52], end: [6.7, 2.75, 5.05, 0.17], tip: [6.73, 0.17, 5.05] },
  su34: { root: [2.3, -1.4, 4.9, 0.1], end: [7.2, 3.2, 4.9, 0], tip: [7.3, -0.05, 5] },
};
WINGS.redmig29 = WINGS.mig29;
WINGS.su25 = WINGS.redsu25 = { root: [0.95, -2.05, 1.25, 0.457], end: [6.95, 0, 1.2, 0.3], tip: [7.04, 0.28, 1.7] };

export interface Flyer { key: string; kind: string; pos: Vec3; att: Quat; dead?: boolean }
/** One point of a line: how old it is in seconds, and how strong from 0 to 1. */
export interface Wisp extends Vec3 { age: number; much: number; /** Metres along, where the line's own length changes. */ along?: number }
/** Mist over the wings of one aircraft. */
export interface Veil { pos: Vec3; att: Quat; wing: Wing; much: number }
/** The cloud around one aircraft that goes through the speed of sound. */
export interface Cone extends Veil { kind: string }
export interface Shown { lines: Wisp[][]; veils: Veil[]; /** Clouds at the speed of sound, if there are any. */ cones?: Cone[]; /** Condensation trails high up. */ high?: Wisp[][]; /** Smoke behind cannon rounds. */ gun?: Wisp[][] }

/** How readily the air shows it, from 0 to 1: well low down, most of all over the sea, hardly in the dry air high up, and again beside clouds. */
export function dampness(y: number, sea: boolean, [low, high]: readonly [number, number]) {
  const air = clamp((5500 - y) / 4000, 0, 1) * (sea ? 1 : 0.8), off = Math.max(low - y, y - high, 0);
  return Math.max(air, 0.95 * clamp(1 - off / 500, 0, 1));
}

interface Track { pos: Vec3; att: Quat; vel: Vec3 | null; load: number; damp: number; tips: number; veil: number; barrier: Barrier; cone: number; /** It got faster than sound in this very step. */ passed: boolean; /** Its shock front has gone over the listener, or null while it has none. */ over: boolean | null; boomed: number; left: Wisp[]; right: Wisp[]; seen: number }
const minus = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const place = (f: Flyer, [x, y, z]: readonly [number, number, number], side: number) => { const p = rotate(f.att, v3(x * side, y, z)); return v3(f.pos.x + p.x, f.pos.y + p.y, f.pos.z + p.z); };
const share = (v: number, [from, to]: readonly [number, number]) => clamp((v - from) / (to - from), 0, 1);

/** Remembers how every fighter moves. How hard it pulls follows from that alone, so one rule holds for you, your wingmen and the enemy. */
export class Vapour {
  private tracks = new Map<string, Track>();
  private now = 0;
  private dt = 1 / 60;
  clear() { this.tracks.clear(); }

  /** Once for every step of the simulation, with where everyone is as it begins. */
  step(all: readonly Flyer[], dt: number, damp: (p: Vec3) => number) {
    this.now++; this.dt = dt;
    for (const f of all) {
      const wing = WINGS[f.kind];
      if (!wing || f.dead) continue;
      let t = this.tracks.get(f.key);
      // A jump is not a turn: it begins anew.
      if (!t || t.seen !== this.now - 1 || len(minus(f.pos, t.pos)) > 1500 * dt) this.tracks.set(f.key, t = { pos: { ...f.pos }, att: f.att, vel: null, load: 1, damp: 0, tips: 0, veil: 0, barrier: new Barrier(), cone: 0, passed: false, over: null, boomed: -Infinity, left: [], right: [], seen: this.now });
      else {
        const vel = scale(minus(f.pos, t.pos), 1 / dt);
        if (t.vel) {
          // What the wings carry: the turn and the weight, square to the way it flies. Eased, or one rough step would flash.
          const pull = v3((vel.x - t.vel.x) / dt, (vel.y - t.vel.y) / dt + 9.81, (vel.z - t.vel.z) / dt), way = norm(vel), lift = minus(pull, scale(way, dot(pull, way)));
          const g = Math.min(12, len(lift) / 9.81) * (dot(lift, rotate(f.att, v3(0, 1, 0))) < 0 ? -1 : 1), ease = 1 - Math.exp(-dt / 0.1);
          t.load = lerp(t.load, g, ease);
          if (Math.abs(t.load) > VAPOUR.tips[0] - 0.5) t.damp = t.damp ? lerp(t.damp, damp(f.pos), ease) : damp(f.pos);
          t.tips = share(Math.abs(t.load), VAPOUR.tips) * t.damp;
          t.veil = share(t.load, VAPOUR.wings) * t.damp;
        }
        t.passed = t.barrier.step(len(vel) / soundSpeed(f.pos.y), dt);
        t.cone = t.barrier.much && t.barrier.much * lerp(BARRIER.dry, 1, damp(f.pos));
        t.vel = vel; t.pos = { ...f.pos }; t.att = f.att; t.seen = this.now;
      }
      for (const [line, side] of [[t.left, -1], [t.right, 1]] as const) line.push({ ...place(f, wing.tip, side), age: 0, much: t.tips });
    }
    for (const [key, t] of this.tracks) {
      for (const line of [t.left, t.right]) { for (const p of line) p.age += dt; while (line.length && line[0].age > VAPOUR.life) line.shift(); }
      if (!t.left.length) this.tracks.delete(key);
    }
  }

  /**
   * The booms of other jets that reach this place, once after every step. A jet faster than sound drags a cone of pressure behind it. Whoever it sweeps over hears it then.
   * Someone already behind a jet that only now gets so fast hears it later, when the sound has come all the way.
   */
  shocks(ear: Vec3, own = 'you'): Shock[] {
    const out: Shock[] = [], time = this.now * this.dt;
    for (const [key, t] of this.tracks) {
      if (key === own || t.seen !== this.now || !t.vel) continue;
      const speed = len(t.vel), sound = soundSpeed(t.pos.y), mach = speed / sound;
      if (mach < 1) { t.over = null; continue; }
      const to = minus(ear, t.pos), metres = len(to), behind = -dot(to, t.vel) / speed, aside = Math.sqrt(Math.max(0, metres * metres - behind * behind)), over = behind > aside * Math.sqrt(mach * mach - 1);
      const reaches = over && (t.over === false || t.over === null && t.passed);
      t.over = over;
      if (!reaches || metres > SHOCK.far || time - t.boomed < SHOCK.again) continue;
      t.boomed = time;
      out.push({ metres, wait: t.passed ? metres / sound : 0 });
    }
    return out;
  }

  /** What to draw with everyone where the picture has them, `part` of a step (0 to 1) after the last one remembered. `eye`: about where you look from, null for far away. */
  show(all: readonly Flyer[], part: number, eye?: Vec3 | null): Shown {
    const out: Shown = { lines: [], veils: [] };
    for (const [key, t] of this.tracks) {
      const f = t.seen === this.now ? all.find(f => f.key === key && !f.dead) : undefined, wing = f && WINGS[f.kind];
      if (f && wing && t.veil > 0.02) out.veils.push({ pos: f.pos, att: f.att, wing, much: t.veil });
      if (f && wing && t.cone > 0.02) (out.cones ??= []).push({ pos: f.pos, att: f.att, wing, much: t.cone, kind: f.kind });
      for (const [line, side] of [[t.left, -1], [t.right, 1]] as const) {
        if (line.length < 3 || !line.some(p => p.much > 0.02)) continue;
        const last = line.at(-1)!, root = f && wing ? place(f, wing.tip, side) : last, was = minus(last, line.at(-2)!), on = minus(root, last);
        // From one step to the next the heading is blended, or the stronger curve would tremble.
        const ahead = v3(was.x * (1 - part) + on.x, was.y * (1 - part) + on.y, was.z * (1 - part) + on.z);
        const from = f ? line : line.slice(0, -1), late = part * this.dt, inward = rotate(f?.att ?? t.att, v3(-side, 0, 0)), pinch = lerp(...VAPOUR.inward, closeness(root, eye === undefined ? root : eye));
        out.lines.push(bent(from, root, ahead, eye).map(p => {
          const a = from[Math.min(from.length - 1, Math.floor(p.i))], b = from[Math.min(from.length - 1, Math.floor(p.i) + 1)], k = p.i % 1, d = len(minus(p, root)) / VAPOUR.rolled, roll = pinch * (1 - Math.exp(-d * d * d));
          return { x: p.x + inward.x * roll, y: p.y + inward.y * roll, z: p.z + inward.z * roll, age: p.i >= from.length ? 0 : lerp(a.age, b.age, k) + late - this.dt, much: lerp(a.much, b.much, k) };
        }));
      }
    }
    return out;
  }
}
