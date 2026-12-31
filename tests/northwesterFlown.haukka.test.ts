import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

/** A few battles say little by themselves: over 48 the pilot won 34 with everybody there, and 20 without Haukka. The first eight are the same ones as for the other pairs, and in northwesterFlown.all.test.ts nobody is missing. Four more, because one of them that goes the other way must not decide this. */
describe('Northwester, flown by a fair pilot', () => {
  it('is won less often with nobody on the right', () => { const r = wins('north', 'pilot', 12, { strength: { without: ['haukka'] } }, 33); expect(r.n, r.text).toBeLessThanOrEqual(6); }, 120000);
});
