import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('Northwester, flown by a fair pilot', () => {
  it('is never won by staying at home', () => { for (const level of ['cadet', 'pilot', 'veteran'] as const) { const r = wins('north', level, 2, { home: true }); expect(r.n, r.text).toBe(0); } }, 90000);
});
