import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('Northwester, flown by a fair pilot', () => {
  it('is hard, not impossible, for a veteran', () => { const r = wins('north', 'veteran', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(2); expect(r.n, r.text).toBeLessThanOrEqual(6); }, 90000);
});
