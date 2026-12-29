import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { bring } from './rescuePilot';

describe('bringing a pilot home, flown by a simulated pilot', () => {
  it('can be won with every suggested loadout and alone, but hardly by leaving the helicopters alone', () => {
    for (const p of PRESETS.rescue!) expect([1, 2, 3, 4, 5].filter(n => bring(n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(0);
    expect([1, 2, 3, 4, 5, 6].filter(n => bring(n, 'pilot', { two: false }).m.phase === 'home').length).toBeGreaterThan(0);
    expect([1, 2, 3, 4, 5, 6].filter(n => bring(n, 'pilot', { ground: true }).m.phase === 'home').length).toBeLessThan(4);
  }, 60000);
});
