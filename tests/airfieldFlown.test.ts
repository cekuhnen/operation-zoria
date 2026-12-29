import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly, say } from './raidPilot';

describe('flown by a simulated pilot', () => {
  it('can be won on every level', () => {
    for (const [level, least] of [['cadet', 7], ['pilot', 6], ['veteran', 3]] as const) {
      const all = [1, 2, 3, 4, 5, 6, 7, 8].map(n => fly('airfield', n, level));
      expect(all.filter(r => r.m.phase === 'home').length, all.map(say).join('\n')).toBeGreaterThanOrEqual(least);
    }
  }, 60000);
  it('can be won with every suggested loadout, and alone', () => {
    for (const p of PRESETS.airfield!) expect([1, 2, 3, 4].filter(n => fly('airfield', n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(0);
    expect([1, 2, 3, 4].filter(n => fly('airfield', n, 'pilot', { two: false, load: 'Glide bombs' }).m.phase === 'home').length).toBeGreaterThan(1);
  }, 60000);
});
