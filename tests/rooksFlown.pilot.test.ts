import { describe, expect, it } from 'vitest';
import { chase, tell } from './rooksPilot';

describe('the rooks, flown by a simulated pilot', () => {
  it('can be found and stopped on pilot', () => {
    const all = [1, 2, 3, 4, 5, 6].map(n => chase(n, 'pilot')), story = all.map(tell).join('\n');
    expect(all.filter(r => r.m.phase === 'home').length, story).toBeGreaterThanOrEqual(4);
    for (const r of all) {
      const d = r.run.report(r.s), text = JSON.stringify(d);
      expect(text).not.toMatch(/NaN|undefined/); expect(d.facts.some(([k]) => k === 'First contact')).toBe(true);
    }
    // The search must not get long: they are found within three minutes of the first report.
    for (const r of all) expect(r.m.contact ?? 999, story).toBeLessThan(180);
  }, 60000);
});
