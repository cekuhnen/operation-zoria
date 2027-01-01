import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('can be won on Pilot with the infrared sensor alone', () => { const r = wins('pilot', 24, { silent: true }); expect(r.n, r.text).toBeGreaterThanOrEqual(14); expect(r.n, r.text).toBeLessThanOrEqual(21); }, 90000);
});
