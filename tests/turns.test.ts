import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { WildGeese } from '../src/sim/geese';
import { GlideHunt } from '../src/sim/glideHunt';
import { type Vec3, len, v3 } from '../src/sim/math';
import { useRegion } from './heights';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** You wait at the meeting point. Returns how much the pull of any of these jets ever changes from one step to the next, in m/s², and the hardest pull. */
function watch(m: GlideHunt | WildGeese, jets: () => { vel: Vec3; body?: unknown; gone?: string; lost?: unknown }[], seconds: number, each: () => void = () => {}) {
  const s = createFlight('air'), was = new Map<object, { vel: Vec3; pull: Vec3 | null }>(); s.flown = true;
  let jump = 0, hardest = 0;
  for (let i = 0; i < 400 * 60 && m.cover.stage !== 'attack'; i++) tick();
  expect(m.cover.stage).toBe('attack');
  for (let i = 0; i < seconds * 60; i++) { tick(); each(); }
  return { jump, hardest };
  function tick() {
    s.pos = v3(m.cover.meet.x + 1000, 6000, m.cover.meet.z); s.vel = v3(0, 0, 200);
    for (const q of m.missiles) if (q.target === 0) q.target = -1;
    m.damage.repair(); m.step(s, STEP);
    for (const j of jets()) {
      const o = was.get(j);
      if (j.body || j.gone || j.lost === true) { was.delete(j); continue; }
      const pull = o ? v3((j.vel.x - o.vel.x) / STEP, (j.vel.y - o.vel.y) / STEP, (j.vel.z - o.vel.z) / STEP) : null;
      if (pull) hardest = Math.max(hardest, len(pull));
      if (pull && o!.pull) jump = Math.max(jump, len(sub(pull, o!.pull)));
      was.set(j, { vel: { ...j.vel }, pull });
    }
  }
}

describe('a new course', () => {
  it('is flown as a turn that builds up, by the F-16s once they see you', () => {
    useRegion('border');
    for (const seed of [1, 2, 3]) { const m = new GlideHunt(seed), r = watch(m, () => m.cover.jets, 60); expect(r.hardest).toBeGreaterThan(5); expect(r.jump, `seed ${seed}`).toBeLessThan(4); }
  }, 60000);
  it('and by the F-35s on their way into the fight', () => {
    useRegion('lofoten');
    for (const seed of [1, 2, 3]) { const m = new WildGeese(seed), r = watch(m, () => m.cover.jets, 40); expect(r.hardest).toBeGreaterThan(5); expect(r.jump, `seed ${seed}`).toBeLessThan(4); }
  }, 60000);
  it('and by a bomber that notices you', () => {
    useRegion('border');
    const m = new GlideHunt(1), b = m.bombers[0]; let once = false;
    const r = watch(m, () => [b], 20, () => { if (!once) { once = true; b.shy = m.time + 7; } });
    expect(b.lost).toBeGreaterThan(5); expect(r.hardest).toBeGreaterThan(25); expect(r.jump).toBeLessThan(2);
  }, 60000);
});
