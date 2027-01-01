import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

/** Eight battles say little by themselves: over 240 the pilot won 154 with everybody there, and 149 once the pairs built their turns up instead of snapping into them. At that rate eight battles often bring fewer than six wins by chance, so here it is 24. The first eight are the same ones as for the other pairs. */
describe('Northwester, flown by a fair pilot', () => {
  it('is won more often with everybody there', () => { const r = wins('north', 'pilot', 24, {}, 33); expect(r.n, r.text).toBeGreaterThanOrEqual(12); }, 400000);
});
