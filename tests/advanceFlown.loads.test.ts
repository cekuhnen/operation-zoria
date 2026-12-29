import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { cover } from './advancePilot';

describe('covering the advance, flown by a simulated pilot', () => {
  it('can be won with every suggested loadout, and alone', () => {
    for (const p of PRESETS.advance!) expect([1, 2, 3, 4, 5].filter(n => cover(n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(0);
    // Alone about one in four is won, so six tries can all fail by chance.
    expect(Array.from({ length: 16 }, (_, i) => i + 1).filter(n => cover(n, 'pilot', { two: false }).m.phase === 'home').length).toBeGreaterThan(0);
  }, 120000);
});
