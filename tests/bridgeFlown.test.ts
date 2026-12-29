import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly, say } from './raidPilot';

describe('the bridge, attacked by a simulated pilot', () => {
  it('can be cut on every level', () => {
    for (const [level, least] of [['cadet', 7], ['pilot', 6], ['veteran', 3]] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => fly('bridge', n, level));
      expect(all.filter(r => r.m.phase === 'home').length, all.map(say).join('\n')).toBeGreaterThanOrEqual(least);
    }
  }, 60000);
  it('can be cut with every suggested loadout', () => {
    for (const p of PRESETS.bridge!) expect([1, 2, 3, 4].filter(n => fly('bridge', n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(1);
  }, 60000);
});
