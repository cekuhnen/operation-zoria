import { describe, expect, it } from 'vitest';
import { Airframe, F16, HELO, MIG29, MIG31, type Plan, SU24, SU25, SU34, SU35, TP84, inside } from '../src/sim/airframe';
import { Duel } from '../src/sim/duel';
import { fighterAttitude } from '../src/sim/fighter';
import { STEP, createFlight } from '../src/sim/flight';
import { LowRaid } from '../src/sim/lowRaid';
import { type Vec3, len, norm, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { Range } from '../src/sim/range';
import { Unit } from '../src/sim/unmanned';
import { type Target, Weapons, glance } from '../src/sim/weapons';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** Fire one round at the middle of a target from behind, a little to the side. */
const fire = (t: Target) => {
  const w = new Weapons(), s = createFlight('air'), d = norm(t.vel), v = len(t.vel) + 900;
  s.pos = v3(0, 20000, 0);
  w.bullets.push({ pos: v3(t.pos.x - d.x * 40, t.pos.y - d.y * 40 + 0.2, t.pos.z - d.z * 40), vel: v3(d.x * v, d.y * v, d.z * v), age: 0 });
  let hits = 0; const still = { ...t, vel: t.vel, pos: { ...t.pos } };
  for (let i = 0; i < 10 && !hits; i++) { still.pos = v3(still.pos.x + t.vel.x * STEP, still.pos.y + t.vel.y * STEP, still.pos.z + t.vel.z * STEP); hits = w.step(s, [still], 0, STEP).length; }
  return { hits, w, off: w.impacts[0] && len(sub(w.impacts[0].pos, still.pos)) };
};

describe('cannon hits on aircraft', () => {
  it('flash on everything that flies in the missions, and fly along with it', () => {
    const s = createFlight('air'), low = new LowRaid(3), raid = new Raid(3), duel = new Duel(3), range = new Range('fighters', 'pilot', 3), drones = new Range('drones', 'pilot', 3);
    for (const m of [low, raid, duel, range, drones]) m.step(s, STEP);
    for (const m of [low, raid, duel, range, drones]) {
      const all = (m as unknown as { alive(): (Target | null)[] }).alive().filter(t => t && len(t.vel) > 1) as Target[];
      expect(all.length).toBeGreaterThan(0);
      for (const t of all) { expect(glance(t, v3(), t.vel), m.constructor.name).not.toBeNull(); const f = fire(t); expect(f.hits).toBe(1); expect(f.w.impacts[0].drift).toEqual(t.vel); expect(f.off).toBeLessThan(12); }
    }
  });
  it('are smaller on a drone than on a fighter', () => {
    const size = (frame: Airframe) => glance({ pos: v3(), vel: v3(0, 0, -100), frame } as Target, v3(), v3(0, 0, -1))!.scale;
    expect(size(new Unit('drone'))).toBeLessThan(0.5); expect(size(new Airframe(SU35))).toBe(1); expect(size(new Airframe(MIG29))).toBe(1);
  });
  it('are seen on the part that is hit, from any side and in any bank', () => {
    const plans: [string, Plan][] = Object.entries({ SU35, MIG29, MIG31, SU34, SU25, SU24, F16, TP84, HELO, drone: new Unit('drone').plan, cruise: new Unit('cruise').plan });
    for (const [name, plan] of plans) for (const s of plan) for (const bank of [0, 0.9, -2]) for (const way of [v3(0, 0, 1), v3(1, 0.1, 0.2), v3(0.1, -1, 0.3)]) {
      const f = { pos: v3(), vel: v3(120, 40, -90), bank }, att = fighterAttitude(f), frame = new Airframe(plan), at = frame.skin(v3(...s.at), way)!;
      // Turned into the world by the target itself, and back by its attitude.
      const world = (p: Vec3) => { const x = inside(att, v3(1, 0, 0)), y = inside(att, v3(0, 1, 0)), z = inside(att, v3(0, 0, 1)); return v3(x.x * p.x + x.y * p.y + x.z * p.z, y.x * p.x + y.y * p.y + y.z * p.z, z.x * p.x + z.y * p.y + z.z * p.z); };
      const seen = inside(att, glance({ ...f, frame } as Target, world(v3(...s.at)), world(way))!.at);
      expect(len(sub(seen, at)), name).toBeLessThan(1e-6);
      expect(Math.min(...plan.map(q => len(sub(at, v3(...q.at))) - q.r)), name).toBeLessThan(0.01);
    }
  });
});
