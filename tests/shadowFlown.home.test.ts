import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is never won by staying at home', () => { for (const level of ['cadet', 'pilot', 'veteran'] as const) { const r = wins(level, 8, { home: true }); expect(r.n, r.text).toBe(0); } }, 90000);
});
