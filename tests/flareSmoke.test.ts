import { describe, expect, it } from 'vitest';
import { type Burning, FLARE_SMOKE, FlareSmoke, fall } from '../src/sim/flareSmoke';
import { FLARES } from '../src/sim/underFire';
import { v3 } from '../src/sim/math';
import { burning, dense, wide } from '../src/render/flares';

const DT = 1 / 60;
/** One flare dropped at 200 m/s, for so many seconds. */
function fly(seconds: number) {
  const smoke = new FlareSmoke(), f: Burning = { pos: v3(0, 1000, 0), vel: v3(0, 0, -200), age: 0 }, list = [f];
  for (let t = 0; t < seconds; t += DT) {
    if (f.age < FLARE_SMOKE.burn) fall(f, DT); else list.length = 0;
    smoke.step(list, DT);
  }
  return { smoke, f };
}

describe('the smoke of flares', () => {
  it('burns as long as the flares in the missions', () => expect(FLARE_SMOKE.burn).toBe(FLARES.life));
  it('drops behind the aircraft and falls', () => {
    const { f } = fly(3);
    expect(-f.pos.z).toBeLessThan(160); expect(f.pos.y).toBeLessThan(975);
    // Its path bends down clearly by the time it burns out
    const { vel } = fly(FLARE_SMOKE.burn - 0.05).f;
    expect(-vel.y).toBeGreaterThan(-vel.z * 1.2);
  });
  it('reaches from where the flare was dropped up to the flare', () => {
    const { smoke, f } = fly(2), { stars, smoke: [line] } = smoke.show();
    expect(stars).toHaveLength(1);
    expect(line.points[0].z).toBeGreaterThan(-10);
    expect(line.points.at(-1)).toMatchObject({ x: f.pos.x, y: f.pos.y, z: f.pos.z, age: 0 });
    for (let i = 1; i < line.points.length; i++) { expect(line.points[i].age).toBeLessThan(line.points[i - 1].age); expect(line.points[i].far).toBeGreaterThan(line.points[i - 1].far); }
  });
  it('hangs in the air when the flare is out, and is gone in the end', () => {
    const after = fly(FLARE_SMOKE.burn + 3).smoke.show();
    expect(after.stars).toHaveLength(0);
    expect(after.smoke).toHaveLength(1);
    expect(fly(FLARE_SMOKE.burn + FLARE_SMOKE.life + 0.5).smoke.show().smoke).toHaveLength(0);
  });
  it('is gone whichever step the flare burns out on', () => {
    for (const steps of [100, 101, 102]) {
      const smoke = new FlareSmoke(), f: Burning = { pos: v3(0, 1000, 0), vel: v3(0, 0, -200), age: 0 };
      for (let i = 0; i < steps; i++) { fall(f, DT); smoke.step([f], DT); }
      smoke.step([], DT);
      const [{ points }] = smoke.show().smoke, left = points.length, end = points.at(-1)!;
      expect(end.z).toBeCloseTo(f.pos.z, 6);
      for (let t = 0; t < 1; t += DT) smoke.step([], DT);
      expect(smoke.show().smoke[0].points.length).toBeLessThanOrEqual(left);
      for (let t = 0; t < FLARE_SMOKE.life; t += DT) smoke.step([], DT);
      expect(smoke.show().smoke).toHaveLength(0);
    }
  });
  it('is drawn in line with the aircraft between two steps, and never ahead of the flare', () => {
    const { smoke, f } = fly(1.53), late = DT / 2, { stars: [s], smoke: [line] } = smoke.show(late);
    expect(s.z).toBeCloseTo(f.pos.z - f.vel.z * late, 6);
    expect(line.points.at(-1)!.z).toBeCloseTo(s.z, 6);
    expect(Math.min(...line.points.map(p => p.z))).toBeCloseTo(s.z, 6);
  });
  it('spreads and thins out, and the flare sinks at the end', () => {
    expect(wide(5, 1)).toBeGreaterThan(wide(0.5, 1) * 2);
    expect(dense(1)).toBeGreaterThan(0.7); expect(dense(8)).toBeLessThan(0.4); expect(dense(FLARE_SMOKE.life)).toBe(0);
    expect(burning(1)).toBe(1); expect(burning(FLARE_SMOKE.burn)).toBe(0);
  });
});
