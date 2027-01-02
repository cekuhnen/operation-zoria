import { beforeEach, describe, expect, it } from 'vitest';
import { STATIONS, WAYS, bandOf } from '../src/sim/fjords';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { planOf } from '../src/sim/plan';
import type { Shadow } from '../src/sim/shadow';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import type { Level } from '../src/sim/levels';
import { useRegion } from './heights';

const go = (level: Level = 'pilot', seed = 2, wing = true) => { const run = new Sortie({ kind: 'shadow', seed, level, wing }, loadout(4)), s = createFlight('air'); s.pos = v3(30000, 3000, 5000); return { run, m: run.mission as Shadow, s }; };
const fly = (run: Sortie, s: ReturnType<typeof go>['s'], seconds: number) => { for (let i = 0; i < seconds * 60; i++) run.step(s, 1 / 60); };

describe('shadow in the fjord, as a mission', () => {
  beforeEach(() => useRegion('lofoten'));
  it('asks where Two should wait in a second list, and Two goes there', () => {
    const { run, m, s } = go(), w = run.wing!;
    w.pos = v3(s.pos.x + 60, s.pos.y, s.pos.z); fly(run, s, 1);
    const first = run.orders(s);
    expect([first.usual, first.choices.at(-1)]).toMatchObject(['watch', { key: 8, can: true, now: false }]);
    run.give('watch');
    const places = run.orders(s);
    expect(places.choices.map(c => `${c.key} ${c.text}`)).toEqual(['1 Raftsund', '2 Sortland', '3 Gullesfjord', '4 Tjeldsund', '5 The command post']);
    run.give('watch tjeldsund');
    expect([w.order, w.doing, run.orders(s).title]).toEqual(['look', 'Watching Tjeldsund', 'Orders for Two']);
    expect(run.orders(s).choices.filter(c => c.now).map(c => c.order)).toEqual(['watch']);
    expect(planOf(run, s).parties[0]).toMatchObject({ name: 'TWO', does: 'Watching Tjeldsund' });
    fly(run, s, 1); expect(run.radio.log.map(l => l.text)).toEqual(expect.arrayContaining(['Two, watch Tjeldsund', 'Going to watch Tjeldsund']));
    for (let i = 0; i < 200 * 60; i++) { s.pos = v3(30000, 3000, 5000); run.step(s, 1 / 60); }
    const to = STATIONS.tjeldsund.at; expect(Math.hypot(w.pos.x - to.x, w.pos.z - to.z)).toBeLessThan(7000);
    // What Two looks into grows faint on the map.
    expect(m.searched.east.filter(n => n > 0.9).length).toBeGreaterThan(5); expect(m.searched.east[0]).toBe(0);
  });
  it('opens the menu with the first list again', () => {
    const { run, s } = go(); run.give('watch'); run.first(); expect(run.orders(s).title).toBe('Orders for Two');
    run.give('watch'); run.give('join'); expect(run.orders(s).title).toBe('Orders for Two');
  });
  it('shows an area on the map only once the call about it has arrived', () => {
    const { run, m, s } = go(); let seen = 0;
    for (let i = 0; i < 60 * 500; i++) { s.pos = v3(-60000, 3000, 60000); run.step(s, 1 / 60); if (i % 10) continue; for (const c of m.circles) { seen++; expect(c.report.told).toBeLessThanOrEqual(m.clock); expect(c.age).toBeGreaterThanOrEqual(m.rules.late - 1); } }
    expect(seen).toBeGreaterThan(0); expect(run.radio.log.some(l => l.text.includes('heard a jet'))).toBe(true);
  });
  it('draws only the ways it may take, each from the sea to the post', () => {
    for (let seed = 1; seed < 12; seed++) {
      const { m } = go('cadet', seed); expect(m.bands).toHaveLength(2);
      // STEER leads to a place near one of them.
      expect(Math.min(...m.bands.flatMap(b => b.line.map(p => Math.hypot(p.x - STATIONS[m.waits].at.x, p.z - STATIONS[m.waits].at.z))))).toBeLessThan(6000);
    }
    expect(go().m.bands).toHaveLength(4);
    for (const w of WAYS) expect(bandOf(w).at(-1)).toEqual(STATIONS.post.at);
  });
  it('tells in the briefing how many may come, and never promises more time than there is', () => {
    const text = (level: Level) => JSON.stringify(briefing({ kind: 'shadow', level }));
    expect(text('veteran')).toContain('two Su-57'); expect(text('pilot')).not.toContain('two Su-57'); expect(text('cadet')).toContain('two likely routes'); expect(text('pilot')).toContain('four likely routes');
    expect(timeLeft({ kind: 'shadow', seed: 1, level: 'pilot' }, loadout(4))).toMatch(/It can fire at the post \d+:\d\d after/);
    for (let seed = 1; seed < 25; seed++) { const { m } = go('veteran', seed), at = m.soonest; for (const j of m.jets) expect(j.start + (j.lane.route.length - 16000) / 260 - m.clock).toBeGreaterThanOrEqual(at - 1); }
  });
});
