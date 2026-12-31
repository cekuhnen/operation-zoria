import { beforeAll, describe, expect, it } from 'vitest';
import { ahead, aspect, gather, marks, outside, sourceWord, under } from '../src/cockpit/contacts';
import { Reach } from '../src/cockpit/pages';
import { Column } from '../src/sim/column';
import { createFlight } from '../src/sim/flight';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { homeFuel } from '../src/sim/nav';
import { Raid } from '../src/sim/raid';
import { Strike } from '../src/sim/strike';
import { arrival } from '../src/sim/underFire';
import { Weapons } from '../src/sim/weapons';
import { loadout } from '../src/sim/loadout';
import { scouted } from './scouted';
import { useRegion } from './heights';

const still = v3(), fix = (x: number, source: 'RADAR' | 'SEARCH' | 'VISUAL' = 'VISUAL') => ({ source, name: 'T', pos: v3(x, 0, -5000), vel: still });
const track = (x: number) => ({ pos: v3(x, 0, -5000), vel: still, age: 0 });

describe('contacts on the displays', () => {
  it('lists each target once, and says which ones the radar holds', () => {
    const list = gather({ tracks: [track(0), track(10), null, track(30)] }, [{ id: 1, name: 'B', pos: v3(10), vel: still }, { id: 2, name: 'C', pos: v3(20), vel: still }], fix(0), 0);
    expect(list.map(t => [t.id, t.held, t.chosen])).toEqual([[0, true, true], [1, true, false], [2, false, false], [3, true, false]]);
  });
  it('shows no mark for a circle to search, and leaves out what cannot be chosen', () => {
    expect(gather({ tracks: [] }, [], fix(0, 'SEARCH'), 0)).toEqual([]);
    expect(gather({ tracks: [null, track(1)] }, [], fix(0), 0, () => false)).toHaveLength(1);
  });
  it('takes the target nearest to the nose', () => {
    const s = createFlight('air'); s.pos = v3(0, 0, 0); s.att = fromHeadingPitch(0, 0);
    const list = gather({ tracks: [] }, [{ id: 1, pos: v3(300, 0, -5000), vel: still }, { id: 2, pos: v3(0, 0, 5000), vel: still }], fix(2000), 0);
    expect(ahead(s, list)?.id).toBe(1);
    expect(ahead(s, list.filter(t => t.id === 2))).toBeNull();
  });
  it('says when a target is beside the radar, and that a report is only a report', () => {
    expect([0, 59, -59, 73, -73, 180].map(outside)).toEqual([false, false, false, true, true, true]);
    expect((['GROUND', 'RADAR'] as const).map(source => sourceWord({ source, pos: v3(), vel: still }, createFlight('air')))).toEqual(['REPORTED', 'RADAR']);
  });
  it('tells coming from going', () => {
    const s = { pos: v3() }, at = (z: number, x = 0) => aspect(s, { pos: v3(0, 0, -1000), vel: v3(x, 0, z) });
    expect([at(200), at(-200), at(0, 200)]).toEqual(['HOT', 'COLD', 'CROSSING']);
  });
  it('takes the mark you hit, and goes through a crowd when you tap again', () => {
    const mark = (x: number, what: string, chosen = false) => ({ x, y: 0, reach: 26, what, chosen });
    expect(under([mark(0, 'a', true), mark(20, 'b'), mark(24, 'c')], 20, 0)?.what).toBe('b');
    const crowd = ['a', 'b', 'c'], seen: string[] = [];
    let now = '';
    for (let i = 0; i < 3; i++) { now = under(crowd.map((w, k) => mark(k, w, w === now)), 0, 0)!.what; seen.push(now); }
    expect(seen.sort()).toEqual(crowd);
    expect(under([mark(0, 'a')], 60, 0)).toBeNull();
  });
});

describe('choosing directly', () => {
  beforeAll(() => useRegion('carpathians'));
  it('picks what is there and refuses what is gone', () => {
    const m = new Raid(1, loadout(4), 'pilot');
    expect([m.pick(3), m.selected]).toEqual([true, 3]);
    m.drones[2].gone = 'shot';
    expect([m.pick(2), m.pick(99), m.selected]).toEqual([false, false, 3]);
  });
  it('Q takes what the sensors hold first, then the reported ones, and leaves none out', () => {
    const m = new Raid(1, loadout(4), 'pilot'), n = m.drones.length, held = [2, 4], seen = [0];
    m.radar.tracks = m.drones.map(d => held.includes(d.id) ? track(0) : null);
    m.pick(0);
    for (let i = 1; i < n; i++) { m.next(); seen.push(m.selected); }
    expect(seen.slice(1, 3)).toEqual(held);
    expect([...seen].sort((a, b) => a - b)).toEqual(m.drones.map(d => d.id));
  });
  it('Q starts again with what the sensors hold after a pause', () => {
    const m = new Raid(1, loadout(4), 'pilot');
    m.radar.tracks = m.drones.map(d => d.id === 2 || d.id === 4 ? track(0) : null);
    m.pick(0); m.next(); m.next(); m.next();
    expect([2, 4]).not.toContain(m.selected);
    m.time += 11; m.next();
    expect([2, 4]).toContain(m.selected);
  });
  it('Q stays on the last target', () => {
    const m = new Raid(1, loadout(4), 'pilot');
    m.drones.forEach(d => { if (d.id !== 1) d.gone = 'shot'; });
    m.pick(1); m.next(); m.next();
    expect(m.selected).toBe(1);
  });
  it('keeps the choice, as Q does', () => {
    const m = scouted(new Strike(1)), s = createFlight('air');
    const depot = m.sites.findIndex(t => t.what === 'depot');
    m.pick(depot);
    for (let i = 0; i < 120; i++) m.step(s, 1 / 60);
    expect(m.selected).toBe(depot);
  });
  it('keeps a truck chosen in the column', () => {
    const m = new Column(1), s = createFlight('air'), truck = m.vehicles.findIndex(v => v.what === 'truck');
    m.pick(truck);
    for (let i = 0; i < 120; i++) m.step(s, 1 / 60);
    expect(m.selected).toBe(truck);
  });
});

describe('what the weapons page says', () => {
  beforeAll(() => useRegion('carpathians'));
  const s = createFlight('air'); s.pos = v3(0, 3000, 0); s.att = fromHeadingPitch(0, 0); s.vel = v3(0, 0, -200);
  const at = (z: number, x = 0) => ({ pos: v3(x, 3000, z), vel: v3() });
  it('gives the reason, and agrees with the seeker', () => {
    const w = new Weapons(loadout(4)), say = (t: ReturnType<typeof at> | null) => w.status(s, t, 0);
    expect([say(null), say(at(-9000)), say(at(-300)), say(at(3000)), say(at(-3000)), say({ ...at(-3000), is: 'ground' } as never)]).toEqual(['NO TARGET', 'TOO FAR', 'TOO CLOSE', 'TURN', 'LOCKING', 'WRONG TARGET']);
    for (const z of [-200, -1000, -5000, -8500, 2000]) for (const x of [0, 800, 3000]) expect(w.status(s, at(z, x), 0) === 'LOCKING').toBe(w.sees(s, at(z, x), 0));
    w.lock = 1;
    expect(say(at(-3000))).toBe('LOCK');
  });
  it('can have no weapon selected, until you take one again', () => {
    const m = new Raid(1, loadout(4), 'pilot'), w = m.weapons, kind = w.kind, count = w.missiles, t = at(-3000);
    w.lock = 1; m.toggleWeapon();
    expect([w.away, w.lock, w.status(s, t, 0)]).toEqual([true, 0, 'NO WEAPON']);
    for (let i = 0; i < 300; i++) w.step(s, [t], 0, 1 / 60);
    expect(w.lock).toBe(0);
    expect(m.launch(s)).toMatch(/No weapon selected/); expect([w.launch(s, 0), w.missiles]).toEqual([false, count]);
    // The cannon has its own trigger.
    w.trigger = true; w.step(s, [t], 0, 1 / 60); expect(w.firing).toBe(true); w.trigger = false;
    m.toggleWeapon(); expect([w.away, w.kind]).toEqual([false, kind]);
    m.toggleWeapon(); expect([w.choose(kind), w.away]).toEqual([true, false]);
    for (let i = 0; i < 300; i++) w.step(s, [t], 0, 1 / 60);
    expect(w.locked).toBe(true);
  });
  it('says when a radar missile has no radar, and when nothing is left', () => {
    const w = new Weapons(loadout(2, false, 'rdr'), undefined, 'rdr');
    expect(w.status(s, at(-9000), 0)).toBe('NO RADAR');
    w.lock = 1; w.launch(s, 0); w.lock = 1; w.launch(s, 0);
    expect(w.status(s, at(-9000), 0)).toBe('EMPTY');
  });
});

describe('threats and fuel', () => {
  it('counts the seconds to impact, but not for a missile that flies away', () => {
    const s = { pos: v3(), vel: v3() };
    expect(arrival(s, { pos: v3(0, 0, -3000), vel: v3(0, 0, 600) })).toBeCloseTo(5);
    expect(arrival(s, { pos: v3(0, 0, -3000), vel: v3(0, 0, -600) })).toBeNull();
  });
  it('asks for more fuel the further from home', () => {
    expect(homeFuel(v3(0, 0, 0)).need).toBe(400);
    expect(homeFuel(v3(90000, 3000, 0)).need).toBeGreaterThan(homeFuel(v3(20000, 0, 0)).need);
  });
});

describe('contacts on the head-up display and the map', () => {
  const still = v3(), at = (x: number) => ({ pos: v3(x, 0, -9000), vel: still });
  const fix = { source: 'RADAR' as const, name: 'CONTACT', ...at(0) };
  // Chosen, seen, and held by the radar alone.
  const list = gather({ tracks: [{ ...at(0), age: 0 }, null, { ...at(20), age: 0 }] }, [{ id: 1, ...at(10) }], fix, 0);
  const all = (m: ReturnType<typeof marks>) => [...m.plain, ...m.framed ? [m.framed] : []].map(q => q.pos.x).sort((a, b) => a - b);
  it('shows every contact of the radar page once, wherever you steer', () => {
    for (const m of [marks(list, fix, false), marks(list, null, false), marks(list, null, true)]) expect(all(m)).toEqual([0, 10, 20]);
  });
  it('keeps the bracket on the chosen target while you steer home, but not on the approach', () => {
    expect(marks(list, null, false).framed).toMatchObject({ id: 0, chosen: true });
    expect(marks(list, null, true).framed).toBeNull();
    expect(marks([], null, false)).toEqual({ framed: null, plain: [] });
  });
  it('does not lose the chosen target while STEER leads to a place', () => {
    const place = { source: 'FLY TO' as const, name: 'HOLD', ...at(500) }, seen = gather({ tracks: [] }, [{ id: 0, name: 'TU-95', ...at(0) }], place, 0);
    expect(seen).toMatchObject([{ id: 0, chosen: true, held: false, source: 'VISUAL' }]);
    expect(marks(seen, place, false)).toMatchObject({ framed: { name: 'HOLD' }, plain: [{ id: 0 }] });
  });
});

describe('the range of the radar page', () => {
  it('stays as set by hand, whatever target the game chooses', () => {
    const r = new Reach();
    expect([r.show('air', 0, 8000), r.show('air', 1, 3000), r.show('ground', 1, null)]).toEqual([90, 90, 40]);
    expect(r.step('air', -1)).toBe(40);
    expect([r.show('air', 2, 3000), r.show('ground', 2, null)]).toEqual([40, 40]);
    for (let i = 0; i < 9; i++) r.step('air', -1);
    expect(r.show('air', 2, 30000)).toBe(5);
    for (let i = 0; i < 9; i++) r.step('air', 1);
    expect(r.show('air', 2, 3000)).toBe(90);
  });
  it('follows a target the pilot chose, until the range is set by hand or the target is gone', () => {
    const r = new Reach(); r.step('air', -1); r.fit(3);
    expect([r.show('air', 3, 30000), r.show('air', 3, 12000), r.show('air', 3, null), r.auto]).toEqual([40, 20, 20, true]);
    expect([r.show('air', 4, 3000), r.auto]).toEqual([40, false]);
    r.fit(4); r.show('air', 4, 3000);
    expect([r.step('air', 1), r.show('air', 4, 3000), r.auto]).toEqual([10, 10, false]);
  });
  it('stays as it shows when AUTO is switched off, and fits the target again when it is switched on', () => {
    const r = new Reach(); r.fit(3); r.show('air', 3, 12000); r.hold();
    expect([r.auto, r.show('air', 3, 3000), r.show('ground', 3, null)]).toEqual([false, 20, 40]);
    r.fit(3);
    expect([r.show('air', 3, 3000), r.auto]).toEqual([5, true]);
  });
});

describe('after a launch', () => {
  beforeAll(() => useRegion('carpathians'));
  it('stays on the target until it is gone', () => {
    const m = new Raid(1, loadout(4), 'pilot'), s = createFlight('air'), d = m.drones[0];
    s.pos = v3(d.pos.x, d.pos.y + 300, d.pos.z + 3000); s.att = fromHeadingPitch(0, 0);
    m.pick(0);
    Object.defineProperty(m.weapons, 'locked', { get: () => true });
    expect(m.launch(s)).toBe('');
    expect([m.weapons.flying.length, m.selected]).toEqual([1, 0]);
    d.gone = 'shot'; m.step(s, 1 / 60);
    expect(m.selected).not.toBe(0);
  });
});
