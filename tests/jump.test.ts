import { describe, expect, it } from 'vitest';
import { dropped, jump } from '../src/sim/jump';

const over = (kind: 'mk' | 'sdb' | 'asm') => { const d = dropped(kind, 10)!; return Array.from({ length: 360 }, (_, i) => jump([d], 10 + i / 60)); };
const most = (k: 'rise' | 'nose' | 'g', a: ReturnType<typeof over>) => Math.max(...a.map(q => q[k]));

describe('the jump when something heavy is dropped', () => {
  it('lifts the nose and the jet a little, and lets both settle again', () => {
    const a = over('mk'), end = a.at(-1)!;
    expect(a[0].rise).toBe(0); expect(a[0].nose).toBe(0);
    expect(most('g', a)).toBeGreaterThan(0.4); expect(most('g', a)).toBeLessThan(1);
    expect(most('nose', a) * 57.3).toBeGreaterThan(0.3); expect(most('nose', a) * 57.3).toBeLessThan(1);
    expect(most('rise', a)).toBeGreaterThan(0.3); expect(most('rise', a)).toBeLessThan(1);
    expect(end.rise + end.nose + Math.abs(end.g)).toBeLessThan(0.005);
  });
  it('is stronger for a heavier thing', () => { expect(most('rise', over('sdb'))).toBeLessThan(most('rise', over('mk'))); expect(most('rise', over('mk'))).toBeLessThan(most('rise', over('asm'))); });
  it('does not happen for missiles and rockets', () => { for (const k of ['ir', 'rdr', 'ag', 'arm', 'ffar'] as const) expect(dropped(k, 0)).toBeNull(); });
});
