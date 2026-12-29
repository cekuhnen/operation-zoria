import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('road base, flown by a fair pilot', () => {
  it('is hard, not impossible, for a veteran', () => { const r = wins('road', 'veteran', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(2); expect(r.n, r.text).toBeLessThanOrEqual(7); }, 90000);
  it('is never won by staying at home', () => { for (const level of ['cadet', 'pilot'] as const) expect(wins('road', level, 2, { home: true }).n).toBe(0); }, 60000);
});
