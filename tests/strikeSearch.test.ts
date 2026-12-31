import { beforeAll, describe, expect, it } from 'vitest';
import { gather, sourceWord } from '../src/cockpit/contacts';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import type { Search } from '../src/sim/radar';
import { STRIKE, Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const make = (site = 0) => new Strike(1, loadout(4, false, 'ag'), 'pilot', { site });
/** Hang in the air `south` metres from the launchers, facing them or away, with nobody shooting. */
function stay(m: Strike, south: number, o: { up?: number; away?: boolean; seconds?: number; search?: Search } = {}): Flight {
  const s = createFlight('air'), t = m.sites[0].pos, z = t.z + south, y = Math.max(t.y, groundHeight(t.x, z)) + (o.up ?? 2500);
  m.radar.search = o.search ?? 'wide';
  for (let i = 0; i < (o.seconds ?? 4) / STEP; i++) { s.pos = v3(t.x, y, z); s.att = fromHeadingPitch(o.away ? Math.PI : 0, 0); s.vel = v3(0, 0, o.away ? 200 : -200); m.step(s, STEP); }
  return s;
}
const seen = (m: Strike, s: Flight) => gather(m.radar, m.others(s), m.fix(s), m.selected, i => m.offers(i));
const main = (m: Strike) => m.sites.filter(t => t.what === 'launcher');

describe('looking for the launchers', () => {
  it('starts with an area to fly to and no contact, on the ground and far away in the air', () => {
    const m = make(), parked = createFlight('runway');
    m.step(parked, STEP);
    for (const s of [parked, stay(m, 24000)]) {
      expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'AREA' });
      expect([m.selected, seen(m, s)]).toEqual([-1, []]);
    }
    const fresh = make(); fresh.next(); expect([fresh.selected, fresh.news]).toEqual([-1, 'Nothing found yet. Follow STEER']);
  });
  it('marks an area that holds every launcher, but not the spot itself', () => {
    for (let seed = 0; seed < 40; seed++) {
      const m = new Strike(seed), [c] = m.circles;
      if (m.lane) continue;
      const far = main(m).map(t => Math.hypot(t.pos.x - c.pos.x, t.pos.z - c.pos.z));
      expect(Math.max(...far)).toBeLessThan(c.reach); expect(Math.min(...far)).toBeGreaterThan(1000);
    }
  });
  it('finds them with the radar once you are close, and then chooses one', () => {
    const m = make(), s = stay(m, STRIKE.echo - 1500);
    expect(main(m).some(t => m.spotted.has(t.id))).toBe(true);
    expect(m.sites[m.selected].what).toBe('launcher'); expect(m.circles).toEqual([]);
    expect(seen(m, s).find(q => q.chosen)).toMatchObject({ name: 'LAUNCHER', held: true });
  });
  it('does not find them there with the radar silent or pointed away', () => {
    for (const o of [{ search: 'silent' }, { away: true }] as const) { const m = make(); stay(m, STRIKE.echo - 1500, o); expect(m.spotted.size).toBe(0); }
  });
  it('finds them with the eyes too, and never through a hill', () => {
    const m = make(); stay(m, 6000, { search: 'silent' }); expect(main(m).some(t => m.spotted.has(t.id))).toBe(true);
    const low = make(); stay(low, 9000, { up: -600 }); expect(low.spotted.size).toBe(0);
  });
  it('remembers what it has found, and calls it known instead of reported', () => {
    const m = make(); stay(m, 6000);
    const s = stay(m, 24000, { away: true, seconds: 8 }), f = m.fix(s)!;
    expect(f).toMatchObject({ source: 'GROUND', name: 'LAUNCHER' }); expect(sourceWord(seen(m, s).find(q => q.chosen)!, s)).toBe('KNOWN');
  });
  it('leads to the depot afterwards, which has to be found as well', () => {
    const m = make(); main(m).forEach(t => { t.gone = true; });
    const s = stay(m, 24000);
    expect([m.phase, m.selected]).toEqual(['home', -1]); expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'DEPOT' }); expect(m.circles).toHaveLength(1);
  });
  it('does not let a radar you hear take the place of the area', () => {
    const m = make(), s = stay(m, 24000, { up: 3000 });
    expect(m.traces.length).toBeGreaterThan(0); expect(m.fix(s)!.name).toBe('AREA');
    const r = m.sites.find(t => t.radar)!.id;
    expect(m.pick(r)).toBe(true); m.step(s, STEP); expect(m.selected).toBe(r);
  });
  it('gives the exact place behind a ridge, to throw bombs at, but still no contact', () => {
    const m = make(5), s = createFlight('runway'); m.step(s, STEP);
    expect(m.circles).toEqual([]);
    expect(m.fix(s)).toMatchObject({ source: 'FLY TO', name: 'LAUNCHER', pos: m.sites[m.selected].pos }); expect(m.found(m.selected)).toBe(true);
    expect(seen(m, s)).toEqual([]);
  });
});
