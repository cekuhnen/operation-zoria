import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('can be won now and then on Veteran with the infrared sensor alone', () => { const r = wins('veteran', 24, { silent: true }); expect(r.n, r.text).toBeGreaterThanOrEqual(3); }, 90000);
});
