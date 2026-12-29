import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('road base, flown by a fair pilot', () => {
  it('is easy for a cadet', () => { const r = wins('road', 'cadet', 5); expect(r.n, r.text).toBeGreaterThanOrEqual(4); }, 60000);
  it('can be won and lost by a pilot', () => { const r = wins('road', 'pilot', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(3); }, 90000);
});
