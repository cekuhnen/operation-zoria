import { describe, expect, it } from 'vitest';
import { chase, tell } from './rooksPilot';

describe('the rooks, flown by a simulated pilot', () => {
  it('can be found and stopped on veteran', () => {
    const all = [1, 2, 3, 4, 5, 6].map(n => chase(n, 'veteran')), story = all.map(tell).join('\n');
    expect(all.filter(r => r.m.phase === 'home').length, story).toBeGreaterThanOrEqual(4);
    // The search must not get long: they are found within three minutes of the first report.
    for (const r of all) expect(r.m.contact ?? 999, story).toBeLessThan(180);
  }, 60000);
});
