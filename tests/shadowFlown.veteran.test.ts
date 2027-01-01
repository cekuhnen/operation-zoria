import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is hard on Veteran, but can be won', () => { const r = wins('veteran', 24); expect(r.n, r.text).toBeGreaterThanOrEqual(8); expect(r.n, r.text).toBeLessThanOrEqual(14); }, 90000);
});
