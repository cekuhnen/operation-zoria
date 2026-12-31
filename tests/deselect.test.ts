import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gather } from '../src/cockpit/contacts';
import { Armed } from '../src/sim/armed';
import { STEP, createFlight } from '../src/sim/flight';
import { SubHunt } from '../src/sim/hunt';
import { KINDS } from '../src/sim/loadout';
import { planOf } from '../src/sim/plan';
import { DRILL_IDS, Range } from '../src/sim/range';
import { Sortie, placeOf } from '../src/sim/sortie';
import { useRegion } from './heights';

type Flight = ReturnType<typeof createFlight>;
/** Everything the displays, the radio and the camera ask a mission for. */
const ask = (m: Armed, s: Flight) => {
  const q = m as Armed & Record<'fix' | 'others' | 'objective' | 'alert' | 'watched' | 'stalker' | 'threat', ((s: Flight) => unknown) | undefined> & { traces?: unknown };
  for (const name of ['objective', 'alert', 'watched', 'stalker', 'threat'] as const) q[name]?.(s);
  void [q.traces, m.hunt, m.inspect(), m.aim];
  const fix = q.fix!(s) as ReturnType<Sortie['mission']['fix']>, list = gather(m.radar, q.others!(s) as never, fix, m.selected, i => m.offers(i));
  expect(list.filter(c => c.chosen)).toEqual([]);
  expect(fix === null || fix.source === 'FLY TO' || fix.source === 'SEARCH').toBe(true);
};

describe('having no target', () => {
  for (const kind of KINDS) it(`stays that way until the next choice: ${kind}`, () => {
    useRegion(placeOf({ kind }));
    const run = new Sortie({ kind, seed: 3, level: 'pilot', wing: true }, { rails: Array.from({ length: 8 }, () => 'ir' as const), pod: true }), m = run.mission, s = createFlight('air');
    if (!(m instanceof Armed) || m instanceof SubHunt) return;
    s.flown = true;
    const fly = (n: number, each = () => {}) => { for (let i = 0; i < n; i++) { run.step(s, STEP); each(); } };
    fly(60);
    if (m.selected < 0 || !m.offers(m.selected)) m.next(s);
    // Nothing has been found yet in some missions, so there is nothing to let go of either.
    if (!m.offers(m.selected)) { expect(m.deselect()).toBe(false); m.selected = -1; m.deselected = true; } else expect(m.deselect()).toBe(true);
    fly(600, () => { expect(m.selected).toBe(-1); });
    expect(s.crashed ?? null).toBeNull();
    ask(m, s); planOf(run, s); run.orders(s);
    expect(run.orders(s).choices.find(c => c.order === 'target')?.can ?? false).toBe(false);
    m.launch(s);
    expect(m.weapons.flying.filter(x => !x.wing && !x.pair && !x.post)).toEqual([]);
    expect(m.deselect()).toBe(false);
    m.next(s);
    const i = m.selected;
    if (i < 0) return;
    expect(m.deselected).toBe(false);
    expect(m.deselect()).toBe(true);
    expect(m.pick(i)).toBe(true); expect(m.selected).toBe(i);
    fly(30); expect(m.selected).toBe(i);
  });
  it('works on the practice range, new targets included', () => {
    useRegion('lofoten');
    for (const drill of DRILL_IDS) {
      const s = createFlight('air'), m = new Range(drill, 'pilot', 7);
      m.place(s); s.flown = true;
      expect(m.deselect()).toBe(true);
      for (let i = 0; i < 300; i++) m.step(s, STEP);
      expect(m.selected).toBe(-1); ask(m, s);
      m.cycle(s); m.step(s, STEP);
      expect(m.selected).toBe(-1); ask(m, s);
      m.next(s); expect(m.selected).toBeGreaterThanOrEqual(0);
    }
  });
  it('has its key in the manual and in the list of controls', () => {
    for (const f of ['index.html', 'src/screens/manual.html']) expect(readFileSync(f, 'utf8')).toMatch(/Shift \+ Y/);
  });
});
