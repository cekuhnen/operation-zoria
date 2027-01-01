import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('can be won with keys', () => { const r = wins('pilot', 24, { keys: true }); expect(r.n, r.text).toBeGreaterThanOrEqual(8); }, 90000);
});
