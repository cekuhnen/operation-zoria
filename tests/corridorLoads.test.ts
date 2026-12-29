import { describe, expect, it } from 'vitest';
import { PRESETS } from '../src/sim/loadout';
import { fly } from './corridorPilot';

describe('flown by a simulated pilot', () => {
  it('can be won with every suggested loadout', () => {
    for (const p of PRESETS.corridor!) expect([1, 2, 3, 4].filter(n => fly(n, 'pilot', { load: p.name }).m.phase === 'home').length, p.name).toBeGreaterThan(1);
  }, 60000);
  it('scores 100 at most, and says how the F-35s did', () => {
    const r = fly(4, 'cadet'), m = r.m;
    m.targets.find(t => t.what === 'ship')!.gone = true;
    m.phase = 'done';
    const d = r.run.report(r.s), sum = d.lines.reduce((n, l) => n + l.points, 0);
    expect(d.success).toBe(true);
    expect(sum).toBeGreaterThan(70); expect(sum).toBeLessThanOrEqual(100);
    expect(d.lines.some(l => l.text.includes('F-35'))).toBe(true);
  });
});
