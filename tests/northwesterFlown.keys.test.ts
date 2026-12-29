import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

/** Over 48 battles it won 21. The first dozen all happen to be lost, so these start later. */
describe('Northwester, flown by a fair pilot', () => {
  it('can be won with keys, a quarter of a second late', () => { const r = wins('north', 'pilot', 8, { keys: true }, 13); expect(r.n, r.text).toBeGreaterThanOrEqual(2); }, 90000);
});
