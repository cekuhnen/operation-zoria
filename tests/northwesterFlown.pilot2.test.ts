import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

/** Over 144 flights the pilot won 87 before the other jets had real engines, and 92 after that. Eight flights were too few to tell. Half of the 24 are here, half in the file beside this one. */
describe('Northwester, flown by a fair pilot', () => {
  it('can be won and lost by a pilot', () => { const r = wins('north', 'pilot', 12, {}, 13); expect(r.n, r.text).toBeGreaterThanOrEqual(4); expect(r.n, r.text).toBeLessThanOrEqual(11); }, 180000);
});
