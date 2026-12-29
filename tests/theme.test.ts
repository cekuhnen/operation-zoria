import { describe, expect, it } from 'vitest';
import { DRAMATIC, SCORE, STEP_SECONDS } from '../src/audio/theme';

const tone = (n: number) => n % 12;
describe('theme', () => {
  it('keeps the piano sparse: in order, inside the bar, at most three notes', () => {
    for (const { tune } of [...SCORE, ...DRAMATIC]) {
      let last = -1;
      for (const [at] of tune) { expect(at).toBeGreaterThan(last); last = at; }
      expect(last).toBeLessThan(16);
      expect(tune.length).toBeLessThanOrEqual(3);
    }
  });
  it('stays in D natural minor, with one G sharp that leads to A', () => {
    const notes = SCORE.flatMap(b => [b.chord.bass, ...b.chord.pad, ...b.tune.map(n => n[1])]);
    expect(notes.filter(n => ![2, 4, 5, 7, 9, 10, 0].includes(tone(n))).map(tone)).toEqual([8]);
    const tune = SCORE.flatMap(b => b.tune.map(n => n[1]));
    expect(tune[tune.findIndex(n => tone(n) === 8) + 1]).toBe(69);
  });
  it('brings in the piano early in the intro and lasts over a minute', () => {
    expect(SCORE.findIndex(b => b.tune.length > 0) * 16 * STEP_SECONDS).toBeLessThan(6);
    expect(SCORE.length * 16 * STEP_SECONDS).toBeGreaterThan(60);
  });
  it('has a dramatic version of the same length that builds, peaks and falls quiet', () => {
    expect(DRAMATIC.length).toBe(SCORE.length);
    const push = DRAMATIC.map(b => b.push ?? 0), top = push.indexOf(Math.max(...push));
    for (let i = 1; i <= top; i++) expect(push[i]).toBeGreaterThanOrEqual(push[i - 1]);
    expect(push.at(-1)).toBe(0);
  });
});
