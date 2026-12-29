import { describe, expect, it } from 'vitest';
import { wins } from './heavyPilot';

describe('night, flown by a fair pilot', () => {
  it('can be won and lost by a pilot', () => { const r = wins('night', 'pilot', 8); expect(r.n, r.text).toBeGreaterThanOrEqual(4); }, 90000);
});
