import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('Northwester, flown by a fair pilot', () => {
  it('is easy for a cadet', () => { const r = wins('north', 'cadet', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(7); }, 90000);
});
