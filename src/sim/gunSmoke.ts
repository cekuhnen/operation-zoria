import { type Vec3, v3 } from './math';
import type { Wisp } from './vapour';
import type { Bullet } from './weapons';

/** The thin white line that the burning tracer of a cannon round leaves behind. It hangs where the round flew, spreads and is gone after `life` seconds. `every`: steps from one point of it to the next. `among`: one round in so many is a tracer, which glows and leaves smoke. The others fly unseen. */
export const GUN_SMOKE = { life: 1.2, every: 4, among: 3 } as const;

interface Line { points: Wisp[]; at: Vec3; steps: number; live: boolean }
const puff = (p: Vec3): Wisp => ({ x: p.x, y: p.y, z: p.z, age: 0, much: 1 });

/** Remembers the way of every round that leaves smoke. It outlasts the round itself, which may have struck something long before the smoke is gone. */
export class GunSmoke {
  private lines = new Map<Bullet, Line>();
  /** Rounds already counted, with smoke or without. */
  private seen = new WeakSet<Bullet>();
  /** Counted for each gun by itself, or one of several that fire together could get all the tracers. */
  private counts = new Map<string, number>();
  clear() { this.lines.clear(); this.counts.clear(); }
  /** Is this one a tracer? */
  glows(b: Bullet) { return this.lines.has(b); }
  private tracer(gun: string) { const n = this.counts.get(gun) ?? 0; this.counts.set(gun, n + 1); return n % GUN_SMOKE.among === 0; }

  /** Once for every step of the simulation, with the rounds in the air as it ends: of your side, and of the enemy. */
  step(rounds: readonly Bullet[], dt: number, theirs: readonly Bullet[] = []) {
    for (const [, l] of this.lines) { l.live = false; for (const p of l.points) p.age += dt; }
    for (const [list, side] of [[rounds, 'ours'], [theirs, 'theirs']] as const) for (const b of list) {
      const fresh = !this.seen.has(b);
      if (fresh) this.seen.add(b);
      let l = this.lines.get(b);
      if (!l && (!fresh || !this.tracer(`${side} ${b.mate ?? ''} ${(b as { squad?: string }).squad ?? ''}`))) continue;
      // Its first step is behind it already, so the line begins back at the muzzle.
      if (!l) this.lines.set(b, l = { points: [{ ...puff(muzzleOf(b)), age: b.age }], at: b.pos, steps: 0, live: true });
      else if (++l.steps % GUN_SMOKE.every === 0) l.points.push(puff(b.pos));
      l.at = { ...b.pos }; l.live = true;
    }
    for (const [b, l] of this.lines) {
      // Struck something or burnt out: the line ends where the round was last seen.
      if (!l.live && l.steps >= 0) { l.points.push({ ...puff(l.at), age: dt }); l.steps = -Infinity; }
      while (l.points.length > 1 && l.points[1].age > GUN_SMOKE.life) l.points.shift();
      if (!l.live && l.points.at(-1)!.age > GUN_SMOKE.life) this.lines.delete(b);
    }
  }
  /** What to draw `late` seconds before the last step. */
  show(late = 0): Wisp[][] {
    const out: Wisp[][] = [];
    for (const [b, l] of this.lines) {
      const line = l.points.map(p => ({ ...p, age: Math.max(0, p.age - late) }));
      if (l.live) line.push(puff(back(b, Math.min(late, b.age))));
      if (line.length > 1) out.push(line);
    }
    return out;
  }
}
const back = (b: Bullet, time: number) => v3(b.pos.x - b.vel.x * time, b.pos.y - b.vel.y * time, b.pos.z - b.vel.z * time);
const muzzleOf = (b: Bullet) => back(b, b.age);

/** A round as the picture shows it: `late` seconds before the last step, like the aircraft around it. Its streak never reaches back behind the muzzle, `age` seconds away. */
export function drawn(b: Bullet, late: number, /** Your own speed for your own rounds: they have flown one step more than your jet. */ ahead: Vec3 = v3()): { pos: Vec3; vel: Vec3; age: number } {
  const age = Math.max(0, b.age - late), p = back(b, b.age - age);
  return { pos: v3(p.x - ahead.x, p.y - ahead.y, p.z - ahead.z), vel: b.vel, age };
}
