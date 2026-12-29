import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

/** Eight battles say little by themselves: over 48 the pilot won 34 with everybody there, and 23 without Haukka. These eight are the same ones for every pair, and in northwesterFlown.all.test.ts nobody is missing. */
describe('Northwester, flown by a fair pilot', () => {
  it('is won less often with nobody on the right', () => { const r = wins('north', 'pilot', 8, { strength: { without: ['haukka'] } }, 33); expect(r.n, r.text).toBeLessThanOrEqual(4); }, 90000);
});
