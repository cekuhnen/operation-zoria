import { describe, expect, it } from 'vitest';
import { lookAlong, sunInside, sunOn } from '../src/cockpit/sunbeam';
import { norm, v3 } from '../src/sim/math';

const F = 1158, at = (x: number, y: number) => lookAlong('front', x, y, F);
describe('sunlight in the cockpit', () => {
  it('leaves the panel dark when the sun is ahead, and lights it from over the shoulder', () => {
    expect(sunOn(at(300, 900), norm(v3(0, 0.6, -1)))).toBe(0);
    const panel = [250, 350, 1550, 1650].flatMap(x => [700, 800, 900, 1000].map(y => sunOn(at(x, y), norm(v3(0.5, 0.9, 0.9)))));
    expect(Math.max(...panel)).toBeGreaterThan(0.8);
  });
  it('throws the shadow of your head and seat on the middle of the panel', () => {
    const low = norm(v3(0, 0.12, 1));
    expect(sunOn(at(960, 800), low)).toBeLessThan(0.1);
  });
  it('moves across the panel as you turn', () => {
    const lit = (x: number) => [300, 500, 700, 900, 1100, 1300, 1500].map(px => sunOn(at(px, 1040), norm(v3(x, 0.8, 0.9)))).join();
    expect(lit(-0.6)).not.toBe(lit(0.6));
  });
  it('knows where the sun is in a banked jet', () => {
    // Rolled 90 degrees to the right, a sun overhead stands to the left.
    const s = sunInside(v3(0, 1, 0), { x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 });
    expect(s.x).toBeCloseTo(-1); expect(s.y).toBeCloseTo(0);
  });
});
