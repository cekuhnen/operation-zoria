import { describe, expect, it } from 'vitest';
import { glide, tell } from './glidePilot';

describe('the glide bombers, flown by a simulated pilot', () => {
  it('can be stopped on cadet', () => {
    const all = [1, 2, 3, 4, 5, 6].map(n => glide(n, 'cadet'));
    expect(all.filter(r => r.m.phase === 'home').length, all.map(tell).join('\n')).toBeGreaterThanOrEqual(5);
  }, 60000);
  it('is lost from home', () => { for (const n of [1, 2]) expect(glide(n, 'cadet', { home: true }).m.phase).toBe('failed'); }, 60000);
});
