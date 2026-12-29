import { describe, expect, it } from 'vitest';
import { len, v3 } from '../src/sim/math';
import { SEEKERS, fallBomb } from '../src/sim/weapons';

/** Speeds of a guided bomb every step until it is down, m/s. `dive` in degrees. */
function drop(kind: 'gbu' | 'sdb', speed: number, height: number, flat: number, dive = 0) {
  const a = dive * Math.PI / 180, b = { pos: v3(0, height, 0), vel: v3(speed * Math.cos(a), -speed * Math.sin(a), 0), age: 0 }, t = { pos: v3(flat, 0, 0), vel: v3() }, all = [speed];
  while (b.pos.y > 0 && b.age < SEEKERS[kind].life) { b.age += 1 / 60; fallBomb(b, t, SEEKERS[kind], 1 / 60); all.push(len(b.vel)); }
  expect(b.pos.y).toBeLessThanOrEqual(0);
  return all;
}

describe('the speed of a guided bomb', () => {
  it('starts at the speed of the jet, however slow, and never jumps', () => {
    for (const kind of ['gbu', 'sdb'] as const) for (const speed of [100, 130, 168, 230, 300]) {
      const all = drop(kind, speed, 2000, kind === 'gbu' ? 2800 : 9000);
      // Nothing pulls it harder than gravity.
      for (let i = 1; i < all.length; i++) expect(Math.abs(all[i] - all[i - 1]) * 60, `${kind} ${speed}`).toBeLessThan(10);
    }
  });
  it('settles in a long glide: a fast one slows down, a slow one speeds up', () => {
    const fast = drop('sdb', 280, 3000, 14000).at(-1)!, slow = drop('sdb', 120, 3000, 14000).at(-1)!;
    expect(fast).toBeLessThan(200); expect(slow).toBeGreaterThan(145); expect(fast - slow).toBeLessThan((280 - 120) / 5);
  });
  it('gains speed in a dive, the slim bomb more than the one with wings', () => {
    const gbu = drop('gbu', 168, 893, 1666, 26).at(-1)!, sdb = drop('sdb', 168, 893, 1666, 26).at(-1)!;
    expect(sdb).toBeGreaterThan(175); expect(gbu).toBeGreaterThan(sdb + 5);
  });
  it('brakes harder the faster it is', () => {
    const after = (speed: number) => { const all = drop('sdb', speed, 3000, 14000); return all[300] - all[0]; };
    expect(after(300)).toBeLessThan(after(230)); expect(after(230)).toBeLessThan(after(150));
  });
});
