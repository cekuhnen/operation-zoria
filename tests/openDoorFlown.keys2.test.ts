import { describe, expect, it } from 'vitest';
import { wins } from './openDoorPilot';

/** With keys the pilot won 76 of 288 flights, about one in four, so 9 or 10 of 36 are to be expected. Fewer than 5 is rarely luck. Half of 72 flights are here, half in the file beside this one. */
describe('Open door, flown by a fair pilot', () => {
  it('can be won with keys', () => { const r = wins('pilot', 36, { keys: true }, 37); expect(r.n, r.text).toBeGreaterThanOrEqual(5); }, 180000);
});
