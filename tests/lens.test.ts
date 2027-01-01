import { beforeAll, describe, expect, it } from 'vitest';
import { createFlight } from '../src/sim/flight';
import { LENS, lookThrough, showsHeat, worthShowing } from '../src/sim/lens';
import { v3 } from '../src/sim/math';
import { cloudTop } from '../src/sim/skies';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

describe('the target camera', () => {
  beforeAll(() => { useRegion('carpathians'); });
  const jet = () => { const s = createFlight('air'); s.pos = v3(0, 3000, 0); s.att = { x: 0, y: 0, z: 0, w: 1 }; return s; };

  it('zooms in so that a target fills the same part of the picture near and far', () => {
    const s = jet(), share = (d: number) => 22 / (2 * d * Math.tan(lookThrough(s, v3(0, 3000, -d), 22).wide / 2));
    expect([500, 2000, 8000].map(d => +share(d).toFixed(2))).toEqual([0.4, 0.4, 0.4]);
    expect(lookThrough(s, v3(0, 3000, -20), 22).wide).toBe(LENS.wide);
    expect(lookThrough(s, v3(0, 3000, -7000), 3).wide).toBe(LENS.tight);
  });
  it('says why it has no picture', () => {
    const s = jet(), why = (x: number, y: number, z: number, cloud = false) => lookThrough(s, v3(x, y, z), 10, cloud).blind;
    expect(lookThrough(s, null, 10).blind).toBe('NO CONTACT');
    expect(why(0, 3000, -21000)).toBe('TOO FAR');
    expect([lookThrough(s, v3(0, 3000, -14000), 3.5).blind, lookThrough(s, v3(0, 3000, -8000), 3.5).blind]).toEqual(['TOO FAR', null]);
    expect(why(0, 3000, 5000)).toBe('BEHIND YOU');
    expect(why(5000, 3000, 0)).toBeNull();
    expect(why(0, groundHeight(0, -6000) - 300, -6000)).toBe('HIDDEN');
  });
  it('also shows a target you do not steer to, but only while it can be seen', () => {
    const s = jet(), ahead = lookThrough(s, v3(0, 3000, -3000), 10), back = lookThrough(s, v3(0, 3000, 5000), 10);
    expect([worthShowing(ahead, false), worthShowing(ahead, true)]).toEqual([true, true]);
    expect([worthShowing(back, false), worthShowing(back, true)]).toEqual([false, true]);
  });
  it('shows colour by day and heat at night, unless the pilot chose', () => {
    expect([showsHeat(null, false), showsHeat(null, true), showsHeat(true, false), showsHeat(false, true)]).toEqual([false, true, true, false]);
  });
  it('does not see through a closed layer of cloud', () => {
    const s = jet(), y = groundHeight(0, -6000) + 5;
    s.pos.y = cloudTop() + 1000;
    expect([lookThrough(s, v3(0, y, -6000), 10, false).blind, lookThrough(s, v3(0, y, -6000), 10, true).blind]).toEqual([null, 'CLOUD']);
    expect(lookThrough(s, v3(0, s.pos.y, -6000), 10, true).blind).toBeNull();
  });
});
