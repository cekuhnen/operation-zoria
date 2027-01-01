import { describe, expect, it } from 'vitest';
import { wins } from './shadowPilot';

describe('Shadow in the fjord, flown by a fair pilot', () => {
  it('is won much less often by circling over the post', () => { const r = wins('pilot', 24, { wait: 'post' }); expect(r.n, r.text).toBeLessThanOrEqual(12); }, 90000);
});
