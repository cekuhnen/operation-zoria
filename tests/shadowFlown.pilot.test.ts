import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is won more often than not on Pilot by following the reports, but not always', () => { const r = wins('pilot', 24); expect(r.n, r.text).toBeGreaterThanOrEqual(14); expect(r.n, r.text).toBeLessThanOrEqual(22); }, 90000);
});
