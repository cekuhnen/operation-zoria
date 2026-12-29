import { describe, expect, it } from 'vitest';
import { EYE } from '../src/cockpit/seat';
import { LAST, path } from '../src/render/bay';
import { standsAt } from '../src/render/locker';

describe('the climb into the jet', () => {
  it('is short', () => expect(LAST).toBeLessThan(6));
  it('starts in the arming picture and ends level at the eye of the pilot', () => {
    expect(path(0)[7]).toBe(1);
    const [x, y, z, lx, ly, lz, , board] = path(LAST);
    expect([x, z, board]).toEqual([EYE.x, EYE.z, 0]);
    expect(lx).toBeCloseTo(x); expect(ly).toBeCloseTo(y); expect(lz).toBeLessThan(z);
  });
  it('goes up on the right of the jet, never down again before the top, and without a jump', () => {
    let top = 0;
    for (let t = 0.02; t <= LAST; t += 0.02) {
      const [a, b] = [path(t - 0.02), path(t)];
      expect(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])).toBeLessThan(0.4);
      if (t > 2.05 && t < 3.3) { expect(b[0]).toBeGreaterThan(0.9); expect(b[1]).toBeGreaterThanOrEqual(top); }
      if (t > 2.05) top = Math.max(top, b[1]);
    }
  });
});

describe('the changing room', () => {
  it('has its six lockers in a row round the middle', () => {
    const at = [0, 1, 2, 3, 4, 5].map(standsAt);
    expect(at[0]).toBeCloseTo(-at[5]);
    for (let i = 1; i < 6; i++) expect(at[i] - at[i - 1]).toBeCloseTo(0.6);
  });
});
