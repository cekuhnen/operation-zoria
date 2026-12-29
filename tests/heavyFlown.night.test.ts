import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('night, flown by a fair pilot', () => {
  it('is easy for a cadet', () => { const r = wins('night', 'cadet', 5); expect(r.n, r.text).toBeGreaterThanOrEqual(4); }, 60000);
  it('is never won by staying at home', () => { for (const level of ['cadet', 'pilot'] as const) expect(wins('night', level, 3, { home: true }).n).toBe(0); }, 60000);
});
