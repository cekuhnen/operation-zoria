import { describe, expect, it } from 'vitest';
import { glide, tell } from './glidePilot';

describe('the glide bombers, flown by a simulated pilot', () => {
  it('can be stopped on veteran', () => {
    const all = [1, 2, 3, 4, 5, 6].map(n => glide(n, 'veteran'));
    expect(all.filter(r => r.m.phase === 'home').length, all.map(tell).join('\n')).toBeGreaterThanOrEqual(1);
  }, 60000);
});
