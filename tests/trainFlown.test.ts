import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly, say } from './raidPilot';

describe('flown by a simulated pilot', () => {
  it('can be won on every level', () => {
    for (const [level, least] of [['cadet', 6], ['pilot', 4], ['veteran', 2]] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => fly('train', n, level));
      expect(all.filter(r => r.m.phase === 'home').length, all.map(say).join('\n')).toBeGreaterThanOrEqual(least);
    }
  }, 60000);
  it('can be won with every suggested loadout', () => {
    for (const p of PRESETS.train!) expect([1, 2, 3, 4, 5, 6].filter(n => fly('train', n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(0);
  }, 60000);
});
