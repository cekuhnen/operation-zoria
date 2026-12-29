import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

describe('Open door, flown by a fair pilot', () => {
  it('is seldom won by bombing first and leaving the helicopters alone', () => { const r = wins('pilot', 24, { early: true }); expect(r.n, r.text).toBeLessThanOrEqual(7); }, 90000);
});
