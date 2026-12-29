import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

/** The limit is half of the battles. With 24 of them, luck alone went over it: 14 won in the first 24, but 32 in 72. */
describe('Open door, flown by a fair pilot', () => {
  it('is hard on Veteran', () => { const r = wins('veteran', 48); expect(r.n, r.text).toBeGreaterThanOrEqual(16); expect(r.n, r.text).toBeLessThanOrEqual(24); }, 180000);
});
