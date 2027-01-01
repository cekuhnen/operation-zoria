import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

/** Over 48 flights the pilot won 26 with the wingmen as they flew at first, and 25 once they had real engines. Half of them are here, half in the file beside this one. */
describe('Open door, flown by a fair pilot', () => {
  it('is won about every second time on Pilot', () => { const r = wins('pilot', 24, {}, 25); expect(r.n, r.text).toBeGreaterThanOrEqual(10); expect(r.n, r.text).toBeLessThanOrEqual(19); }, 90000);
});
