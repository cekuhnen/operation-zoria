import { describe, expect, it } from 'vitest';
import { best, type Pilot, type Result } from '../src/sim/pilots';
import { isArmed, loadout } from '../src/sim/loadout';
import { Sortie, type Task, briefing, placeOf } from '../src/sim/sortie';
import { useRegion } from './heights';

const FLOWN = [['raid', 'odesa'], ['duel', 'odesa'], ['intercept', 'baltic'], ['escorts', 'baltic'], ['intercept', 'lapland'], ['duel', 'lapland'], ['boats', 'gotland']] as const;
describe('missions in more than one region', () => {
  it.each(FLOWN)('%s over %s is briefed for that place', (kind, place) => {
    useRegion(place);
    const task: Task = { kind, place, seed: 3, level: 'pilot' }, here = briefing(task), usual = briefing({ kind, level: 'pilot' });
    expect(placeOf(task)).toBe(place);
    expect(here.place).not.toBe(usual.place);
    expect(here.situation).not.toBe(usual.situation);
    // The war is real only in Ukraine. Everywhere else the crisis says that it is made up.
    expect(/fictional scenario/i.test(here.situation)).toBe(place !== 'odesa');
    expect(new Sortie(task, loadout(isArmed(kind) ? 4 : 0)).paths.length).toBeGreaterThan(1);
  });
  it('keeps the best score of each place apart, and old results in the usual place', () => {
    const r = (score: number, place?: Result['place']) => ({ kind: 'raid', score, success: true, place }) as Result;
    const p = { results: [r(60), r(80, 'odesa')] } as Pilot;
    expect(best(p, 'raid')?.score).toBe(60);
    expect(best(p, 'raid', 'odesa')?.score).toBe(80);
    expect(best(p, 'raid', 'baltic')).toBeNull();
  });
});
