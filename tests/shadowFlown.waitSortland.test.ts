import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is won much less often by waiting over Sortland', () => { const r = wins('pilot', 24, { wait: 'sortland' }); expect(r.n, r.text).toBeLessThanOrEqual(10); }, 90000);
});
