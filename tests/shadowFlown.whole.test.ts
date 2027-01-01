import { describe, expect, it } from 'vitest';
import { reader } from './planReader';
import { shadow, tell } from './shadowPilot';

describe('shadow in the fjord, from the take-off to the debriefing', () => {
  it('has a plan, a radio and a debriefing that tell what really happened', () => {
    const steps = new Set<string>(); let won = 0, changed = 0;
    for (const [seed, level] of [[1, 'pilot'], [2, 'pilot'], [3, 'pilot'], [4, 'cadet'], [5, 'veteran'], [6, 'veteran'], [7, 'veteran']] as const) {
      const plan = reader(), r = shadow(seed, level, { whole: true, each: (_, s, run) => plan.read(run!, s) }), { m, s } = r, run = r.run!, name = `${level} ${tell(r)}`;
      expect([...plan.wrong], name).toEqual([]); plan.steps.forEach(k => steps.add(k));
      if (r.won) { won++; m.phase = 'done'; }
      const report = run.report(s), text = JSON.stringify(report);
      for (const bad of ['undefined', 'NaN', 'Infinity']) expect(text, name).not.toContain(bad);
      expect(report.success, name).toBe(r.won);
      if (r.won) { expect(report.score, name).toBeGreaterThan(40); expect(report.score).toBeLessThanOrEqual(100); }
      // The way it really took is on the table, from the sea on, and told in words.
      m.jets.forEach((j, i) => {
        if (j.mode === 'later') return;
        const path = run.paths.filter(p => p.who === 'fighter')[i].points, from = j.lane.route.at(0).pos;
        expect(path.length, name).toBeGreaterThan(10); expect(Math.hypot(path[0].x - from.x, path[0].z - from.z), name).toBeLessThan(6000);
        expect(j.ways.at(-1), name).toBe(j.way);
        if (j.ways.length > 1) { changed++; expect(text, name).toContain('heard your radar and went on through'); }
      });
      expect(run.paths.filter(p => p.who === 'cruise' && p.points.length).length, name).toBeLessThanOrEqual(m.darts57.length);
      expect(run.radio.log.some(l => /heard a jet|Coast radar/.test(l.text)), name).toBe(true);
    }
    expect([...steps]).toEqual(expect.arrayContaining(['wait', 'hunt', 'job']));
    expect(won).toBeGreaterThanOrEqual(4); expect(changed).toBeGreaterThan(0);
  }, 90000);
});
