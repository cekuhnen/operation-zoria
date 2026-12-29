import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('night, flown by a fair pilot', () => {
  it('is hard, not impossible, for a veteran', () => { const r = wins('night', 'veteran', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(2); expect(r.n, r.text).toBeLessThanOrEqual(7); }, 90000);
});
