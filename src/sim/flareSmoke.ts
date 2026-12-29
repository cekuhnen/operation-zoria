import { type Vec3, v3 } from './math';
import { hash2 } from './terrain';

/** A flare burns for `burn` seconds. Its smoke stays where it was left, spreads, and is gone after `life`. `every`: steps from one point of the smoke to the next. */
export const FLARE_SMOKE = { burn: 3.5, life: 11, every: 3, /** From this age on every second point is enough. */ coarse: 3 } as const;

/** One flare as it is in the mission. */
export interface Burning { pos: Vec3; vel: Vec3; age: number }
/** A flare is light, so the air brakes it very hard: it loses most of its speed within a second, then its path bends down, to 55 degrees as it burns out. */
export function fall(f: Burning, dt: number) {
  const { x, y, z } = f.vel, keep = 1 / (1 + 0.018 * Math.hypot(x, y, z) * dt);
  f.age += dt;
  f.vel = v3(x * keep, y * keep - 9.81 * dt, z * keep);
  f.pos = v3(f.pos.x + f.vel.x * dt, f.pos.y + f.vel.y * dt, f.pos.z + f.vel.z * dt);
}
/** A point of the smoke. `hot`: how old the flare was when it left it. `far`: metres along. `sway`: which way the air stirs it, from -0.5 to 0.5. `lump`: how thick it is here, from 0 to 1. */
export interface Fume extends Vec3 { age: number; hot: number; far: number; sway: Vec3; lump: number }
export interface Star extends Vec3 { age: number; /** Keeps flares apart, so they do not flicker together. */ odd: number }
/** `late`: seconds before the last step, to be taken off every age. */
export interface FlareShow { stars: Star[]; smoke: { odd: number; points: readonly Fume[] }[]; late: number }

const STILL = v3();
/** Swirls a few metres long: neighbouring points go nearly the same way. */
function sway(hot: number, seed: number): Vec3 {
  const id = Math.floor(hot * 7), k = hot * 7 - id, t = k * k * (3 - 2 * k), w = (n: number) => { const a = hash2(id + seed, n); return a + (hash2(id + 1 + seed, n) - a) * t - 0.5; };
  return v3(w(1), w(2), w(3));
}
interface Trail { odd: number; points: Fume[]; steps: number; seed: number; live: boolean; at: Fume }

/** Remembers where every flare has been. The smoke outlasts the flare. Changes nothing in the mission: it only watches. */
export class FlareSmoke {
  private trails = new Map<Burning, Trail>();
  private count = 0;
  private steps = 0;
  clear() { this.trails.clear(); this.count = 0; }

  /** Once for every step of the simulation, with the flares that burn as it ends. */
  step(flares: readonly Burning[], dt: number) {
    for (const t of this.trails.values()) { t.live = false; for (const p of t.points) p.age += dt; }
    for (const f of flares) {
      let t = this.trails.get(f);
      if (!t) { const odd = hash2(this.count++, 71), seed = Math.floor(odd * 9973), at = { x: f.pos.x, y: f.pos.y, z: f.pos.z, age: 0, hot: f.age, far: 0, sway: sway(f.age, seed), lump: 0.5 }; this.trails.set(f, t = { odd, points: [at], steps: 0, seed, live: true, at }); continue; }
      const last = t.points.at(-1)!;
      t.at = { x: f.pos.x, y: f.pos.y, z: f.pos.z, age: 0, hot: f.age, sway: STILL, lump: 0.45, far: last.far + Math.hypot(f.pos.x - last.x, f.pos.y - last.y, f.pos.z - last.z) };
      t.live = true;
      if (++t.steps % FLARE_SMOKE.every === 0) { t.at.sway = sway(f.age, t.seed); t.at.lump = hash2(t.steps + t.seed, 9); t.points.push(t.at); }
    }
    const thin = ++this.steps % 60 === 0;
    for (const [f, t] of this.trails) {
      if (thin) t.points = t.points.filter((p, i, all) => !i || i === all.length - 1 || p.age < FLARE_SMOKE.coarse || p.far - all[i - 1].far > 5 || i % 2 === 0);
      // Burnt out: the smoke ends where the flare was last seen.
      if (!t.live && t.points.at(-1) !== t.at) { t.at = { ...t.at, age: dt }; t.points.push(t.at); }
      while (t.points.length > 1 && t.points[1].age > FLARE_SMOKE.life) t.points.shift();
      if (!t.live && t.points.at(-1)!.age > FLARE_SMOKE.life) this.trails.delete(f);
    }
  }

  /** What to draw `late` seconds before the last step, like the aircraft around it. */
  show(late = 0): FlareShow {
    const out: FlareShow = { stars: [], smoke: [], late };
    for (const [f, t] of this.trails) {
      let points = t.points;
      if (t.live) {
        const k = Math.min(late, f.age), x = f.pos.x - f.vel.x * k, y = f.pos.y - f.vel.y * k, z = f.pos.z - f.vel.z * k;
        out.stars.push({ x, y, z, age: f.age - k, odd: t.odd });
        // The newest point may lie ahead of where the flare is drawn.
        points = t.points.slice(0, t.points.at(-1) === t.at ? -1 : undefined);
        const last = points.at(-1);
        points.push({ x, y, z, age: 0, hot: f.age, sway: STILL, lump: 0.45, far: last ? last.far + Math.hypot(x - last.x, y - last.y, z - last.z) : 0 });
      }
      if (points.length > 1) out.smoke.push({ odd: t.odd, points });
    }
    return out;
  }
}
