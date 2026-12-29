import { describe, expect, it } from 'vitest';
import { SMOKE, smokeAtYou, smokeOf, solid, spread } from '../src/render/streaks';
import { CLOUD, launchCloud } from '../src/render/fire';
import { STEP } from '../src/sim/flight';
import { len, v3 } from '../src/sim/math';
import { AIR, LAUNCHED, LONG, SAM, type Missile, SEEKERS, TRAIL, flyMissile } from '../src/sim/weapons';

const width = (age: number, s: Parameters<typeof spread>[1]) => 2 * spread(age, s);
describe('the smoke of missiles', () => {
  it('is as wide as on the photos', () => {
    expect(width(0, SMOKE.meteor)).toBeGreaterThan(2.2); expect(width(0, SMOKE.meteor)).toBeLessThan(3.6); expect(width(1, SMOKE.meteor)).toBeGreaterThan(7); expect(width(1, SMOKE.meteor)).toBeLessThan(9);
    expect(width(0, SMOKE.stinger)).toBeLessThan(0.8); expect(width(1, SMOKE.stinger)).toBeGreaterThan(2);
    expect(width(0.5, SMOKE.maverick)).toBeGreaterThan(1); expect(width(0.5, SMOKE.maverick)).toBeLessThan(1.8);
    for (const s of Object.values(SMOKE)) { expect(solid(TRAIL.smoke, s, TRAIL.smoke)).toBe(0); expect(solid(1, s, TRAIL.smoke)).toBeGreaterThan(0.3); }
  });
  it('fits what was fired', () => {
    expect(smokeOf({ kind: 'rdr' })).toBe(SMOKE.meteor); expect(smokeOf({ kind: 'rdr', post: true })).toBe(SMOKE.amraam); expect(smokeOf({})).toBe(SMOKE.sidewinder);
    const own = { turn: 1, hurt: 1 };
    expect(smokeAtYou({}, true)).toBe(SMOKE.stinger); expect(smokeAtYou({}, false)).toBe(SMOKE.sam); expect(smokeAtYou({ own: { ...own, heat: true } }, false)).toBe(SMOKE.stinger);
    expect(smokeAtYou({ own: { ...own, heat: false, by: LONG } }, true)).toBe(SMOKE.meteor); expect(smokeAtYou({ own: { ...own, heat: false, by: SEEKERS.rdr } }, true)).toBe(SMOKE.amraam);
  });
  it('is thick while the motor burns, thin afterwards, and goes away', () => {
    const m: Missile = { id: 1, age: 0, target: -1, spent: false, trail: [], pos: v3(0, 3000, 0), vel: v3(0, 0, -255) };
    while (m.age < AIR.burn - 0.1) flyMissile(m, null, AIR.turn, STEP);
    expect(m.trail.length).toBeGreaterThan(40); expect(m.trail.every(p => !p.faint && p.life === TRAIL.smoke)).toBe(true);
    for (let i = 1; i < m.trail.length; i++) { const a = m.trail[i - 1], b = m.trail[i]; expect(b.far! - a.far!).toBeCloseTo(len(v3(b.pos.x - a.pos.x, b.pos.y - a.pos.y, b.pos.z - a.pos.z)), 3); }
    while (m.age < AIR.burn + 1) flyMissile(m, null, AIR.turn, STEP);
    expect(m.trail.at(-1)!.faint).toBe(true); expect(m.trail.at(-1)!.life).toBe(TRAIL.haze);
    m.spent = true; for (let i = 0; i < 60 * (TRAIL.smoke + 0.1); i++) flyMissile(m, null, AIR.turn, STEP);
    expect(m.trail).toHaveLength(0);
  });
  it('hangs longer behind a missile from the ground, also once its motor is out', () => {
    const m: Missile = { id: 1, age: 0, target: -1, spent: false, trail: [], pos: v3(0, 3000, 0), vel: v3(0, 0, -90), from: v3(0, 3000, 0) };
    while (m.age < SAM.burn + 4) flyMissile(m, null, 0, STEP, SAM);
    expect(m.trail[0].age).toBeGreaterThan(7); expect(m.trail[0].life).toBe(LAUNCHED.smoke); expect(m.trail.at(-1)!.life).toBe(LAUNCHED.haze);
  });
  it('starts with a cloud on the ground that swells and is gone before the trail', () => {
    const at = (age: number, size = 1, far = 1000) => { const out: number[][] = []; launchCloud({ pos: v3(0, 0, -far), age, size }, v3(), (...p) => { out.push(p); }); return out; };
    const wide = (p: number[][]) => Math.max(...p.map(q => Math.abs(q[0]) + q[3]));
    expect(at(0.1).some(p => p[4] > 1)).toBe(true); expect(wide(at(3))).toBeGreaterThan(wide(at(0.2)) * 1.5);
    expect(wide(at(3))).toBeGreaterThan(wide(at(3, 0.45)) * 1.8); expect(wide(at(3, 1, 9000))).toBeGreaterThan(wide(at(3)) * 2);
    for (const p of at(CLOUD - 0.05)) expect(p[5]).toBeLessThan(0.05);
    expect(at(CLOUD)).toHaveLength(0); expect(CLOUD).toBeLessThan(LAUNCHED.smoke);
  });
});
