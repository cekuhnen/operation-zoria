import { expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { Legs } from '../src/sim/legs';
import { fromHeadingPitch, v3 } from '../src/sim/math';

const rolling = () => { const s = createFlight('runway'); s.vel = v3(0, 0, -50); return s; };
const run = (l: Legs, s: ReturnType<typeof rolling>, brake: boolean, seconds: number) => Array.from({ length: seconds * 60 }, () => { l.step(s, brake, STEP); return l.at(1); });
const deg = (r: number) => r * 57.3;

it('dips the nose when braking, swings a little, and rocks back when the jet stops', () => {
  const l = new Legs(), s = rolling(), a = run(l, s, true, 6), held = a.at(-1)!, low = Math.min(...a.map(q => q.nose));
  expect(deg(held.nose)).toBeLessThan(-1); expect(deg(held.nose)).toBeGreaterThan(-2);
  expect(low).toBeLessThan(held.nose * 1.2); expect(deg(low)).toBeGreaterThan(-2.5); expect(held.rise).toBeLessThan(-0.02);
  s.vel = v3();
  const b = run(l, s, true, 6);
  expect(deg(Math.max(...b.map(q => q.nose)))).toBeGreaterThan(0.2); expect(Math.abs(deg(b.at(-1)!.nose))).toBeLessThan(0.05);
});
it('does nothing without brakes, in the air, or while the nose wheel is still up', () => {
  const up = rolling(), air = createFlight('air'); up.att = fromHeadingPitch(0, 0.1);
  for (const [s, brake] of [[rolling(), false], [up, true], [air, true]] as const) expect(run(new Legs(), s, brake, 2).every(q => !q.nose && !q.rise)).toBe(true);
});
