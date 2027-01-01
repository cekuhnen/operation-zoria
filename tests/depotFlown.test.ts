import { describe, expect, it } from 'vitest';
import { fly, say } from './raidPilot';

describe('flown by a simulated pilot', () => {
  it('can be won on every level', () => {
    for (const [level, least] of [['cadet', 7], ['pilot', 6], ['veteran', 3]] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => fly('depot', n, level));
      expect(all.filter(r => r.m.phase === 'home').length, all.map(say).join('\n')).toBeGreaterThanOrEqual(least);
    }
  }, 60000);
});
