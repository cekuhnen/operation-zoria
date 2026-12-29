import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { Intercept } from '../src/sim/intercept';
import { LOAD_TIME, allowed, loadingTime, loadout, missileCount, standardLoad } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { Sortie, briefing, timeLeft } from '../src/sim/sortie';
import { STATION } from '../src/sim/terrain';
import { MISSILE, Weapons } from '../src/sim/weapons';
import { useRegion } from './heights';

describe('loads', () => {
  it('fill the wingtips first and fire the inner rails first', () => {
    expect(loadout(2).rails).toEqual([null, null, null, null, null, null, 'ir', 'ir']);
    expect(missileCount(loadout(6))).toBe(6);
    const w = new Weapons(loadout(6)), s = createFlight('air');
    w.lock = 1;
    expect(w.launch(s, 0)).toBe(true);
    expect(w.rails).toEqual([null, null, null, 'ir', 'ir', 'ir', 'ir', 'ir']);
    expect(w.load.rails[2]).toBe('ir');
  });
  it('cost ground crew time, and the intercepts stay unarmed', () => {
    expect(loadingTime(loadout(6, true))).toBe(6 * LOAD_TIME.missile + LOAD_TIME.pod);
    expect(allowed('intercept', loadout(6, true))).toEqual(loadout(0, true));
    expect(missileCount(standardLoad('escorts'))).toBe(0);
  });
  it('halve the lock time with the sensor pod', () => {
    expect(new Weapons(loadout(2, true)).lockTime).toBe(MISSILE.lockTime / 2);
    expect(new Weapons(loadout(2)).lockTime).toBe(MISSILE.lockTime);
  });
});

describe('a longer load gives the other side a head start', () => {
  it('in the raid', () => {
    useRegion('carpathians');
    const near = (n: number, pod: boolean) => Math.min(...(new Sortie({ kind: 'raid', seed: 4, level: 'pilot' }, loadout(n, pod)).mission as Raid).drones.map(d => Math.hypot(d.pos.x - STATION.x, d.pos.z - STATION.z)));
    expect(near(0, false) - near(6, true)).toBeGreaterThan(115 * 50);
    expect(timeLeft({ kind: 'raid', seed: 4, level: 'pilot' }, loadout(0))).toMatch(/power station \d:\d\d after/);
    expect(near(6, true)).toBeGreaterThan(15000);
  });
  it('in the intercepts, where the pod identifies from further away', () => {
    useRegion('lofoten');
    const go = (pod: boolean) => new Sortie({ kind: 'escorts', seed: 4, level: 'pilot' }, loadout(0, pod)).mission as Intercept;
    expect(Math.hypot(go(false).bomber.pos.x, go(false).bomber.pos.z) - Math.hypot(go(true).bomber.pos.x, go(true).bomber.pos.z)).toBeGreaterThan(4000);
    expect([go(false).identifyRange, go(true).identifyRange]).toEqual([500, 900]);
    const f = go(true).escorts!.pair[0], b = go(true).bomber;
    expect(Math.hypot(f.pos.x - b.pos.x, f.pos.z - b.pos.z)).toBeLessThan(300);
  });
  it('and the same seed and load always give the same start', () => {
    const go = () => new Sortie({ kind: 'escorts', seed: 9, level: 'pilot' }, loadout(0, true)).mission as Intercept;
    expect(go().bomber).toEqual(go().bomber);
  });
});

describe('debrief', () => {
  const flown = (change: (m: Intercept) => void) => {
    useRegion('lofoten');
    const s = createFlight('runway'), sortie = new Sortie({ kind: 'intercept', seed: 3, level: 'pilot' }, loadout(0));
    sortie.step(s, STEP);
    change(sortie.mission as Intercept);
    return { s, sortie };
  };
  it('adds up a perfect intercept to 100', () => {
    const { s, sortie } = flown(m => { Object.assign(m, { phase: 'done', identifiedAt: 200, signalled: true, escorted: 45, closest: 110 }); });
    s.touchdown = 1;
    const r = sortie.report(s);
    expect([r.score, r.grade, r.success]).toEqual([100, 'Outstanding', true]);
  });
  it('gives a crash no grade, but still shows what was achieved', () => {
    const { s, sortie } = flown(m => { Object.assign(m, { phase: 'signal', identifiedAt: 200, closest: 80 }); });
    s.crashed = 'You hit the water';
    const r = sortie.report(s);
    expect(r.success).toBe(false);
    expect(r.grade).toBe('Not completed');
    expect(r.headline).toMatch(/You hit the water/);
    expect(r.score).toBe(30);
    expect(r.events.at(-1)!.text).toBe('You hit the water');
  });
  it('copes with a mission lost before take-off', () => {
    useRegion('carpathians');
    const s = createFlight('runway'), sortie = new Sortie({ kind: 'raid', seed: 5, level: 'pilot' }, loadout(6, true)), m = sortie.mission as Raid;
    m.drones.slice(0, 2).forEach(d => { d.pos = v3(STATION.x + 30, 400, STATION.z); });
    sortie.step(s, STEP);
    const r = sortie.report(s);
    expect([r.success, r.score]).toEqual([false, 0]);
    expect(r.headline).toMatch(/2 drones reached/);
  });
  it('briefs every mission', () => {
    for (const k of ['intercept', 'escorts', 'raid', 'duel', 'strike'] as const) expect(briefing({ kind: k, level: 'pilot' }).task).toHaveLength(3);
  });
});
