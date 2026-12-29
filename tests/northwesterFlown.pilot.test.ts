import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('Northwester, flown by a fair pilot', () => {
  it('can be won and lost by a pilot', () => { const r = wins('north', 'pilot', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(3); expect(r.n, r.text).toBeLessThanOrEqual(7); }, 90000);
});
