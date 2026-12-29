import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

describe('Open door, flown by a fair pilot', () => {
  it('is hard on Veteran', () => { const r = wins('veteran', 24); expect(r.n, r.text).toBeGreaterThanOrEqual(8); expect(r.n, r.text).toBeLessThanOrEqual(12); }, 90000);
});
