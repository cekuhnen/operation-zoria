import { describe, expect, it } from 'vitest';
import { bring, tell } from './rescuePilot';

describe('bringing a pilot home, flown by a simulated pilot', () => {
  it('can be won on every level, and not by staying home', () => {
    for (const [level, least] of [['cadet', 6], ['pilot', 4], ['veteran', 2]] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => bring(n, level));
      expect(all.filter(r => r.m.phase === 'home').length, all.map(tell).join('\n')).toBeGreaterThanOrEqual(least);
      expect([1, 2, 3].filter(n => bring(n, level, { home: true }).m.phase === 'home').length, level).toBe(0);
    }
  }, 60000);
});
