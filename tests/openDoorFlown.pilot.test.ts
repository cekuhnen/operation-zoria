import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

describe('Open door, flown by a fair pilot', () => {
  it('is won more often than not on Pilot', () => { const r = wins('pilot', 24); expect(r.n, r.text).toBeGreaterThanOrEqual(14); expect(r.n, r.text).toBeLessThanOrEqual(19); }, 90000);
});
