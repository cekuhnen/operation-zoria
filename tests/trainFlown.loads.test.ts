import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly } from './raidPilot';

describe('the train, flown by a simulated pilot', () => {
  // The hardest load wins about one flight in three, so six flights are too few to tell.
  it.each(PRESETS.train!.map(p => p.name))('can be won with %s', load => {
    expect(Array.from({ length: 12 }, (_, k) => k + 1).filter(n => fly('train', n, 'pilot', { load }).m.phase === 'home').length).toBeGreaterThanOrEqual(2);
  }, 60000);
});
