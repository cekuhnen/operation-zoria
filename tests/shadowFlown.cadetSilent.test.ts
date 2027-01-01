import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is won nearly always on Cadet with the infrared sensor alone', () => { const r = wins('cadet', 24, { silent: true }); expect(r.n, r.text).toBeGreaterThanOrEqual(20); }, 90000);
});
