import { beforeAll, describe, expect, it } from 'vitest';
import { NIGHT } from '../src/sim/longNight';
import { type Controls, STEP, createFlight, step } from '../src/sim/flight';
import { LEVELS, type Level } from '../src/sim/levels';
import { PRESETS, loadout } from '../src/sim/loadout';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { approach, homeFuel } from '../src/sim/nav';
import { ROADS, ROAD_LEVELS, RoadBase, onRoad } from '../src/sim/roadBase';
import { Sortie, briefing } from '../src/sim/sortie';
import { Radio } from '../src/sim/radio';
import { Tower } from '../src/sim/tower';
import { AIRFIELD, RAISED, ROAD, base, beside, footing, groundHeight, landable, setRegion, useBase, waypoints } from '../src/sim/terrain';
import { useRegion } from './heights';

const levels = Object.keys(LEVELS) as Level[], sin = Math.sin(ROAD.lie), cos = Math.cos(ROAD.lie), on = (along: number, right = 0, up = 0) => v3(ROAD.x + along * sin + right * cos, ROAD.elevation + up, ROAD.z - along * cos + right * sin);
beforeAll(() => useRegion('lapland'));
/** In the air, away from everything, for so many seconds. */
const fly = (m: RoadBase, seconds: number, s = createFlight('air'), pos = v3(0, 4000, 15000)) => { for (let i = 0; i < seconds * 60 && m.phase === 'defend' && !s.crashed; i++) { s.pos = { ...pos }; s.vel = v3(0, 0, -200); s.onGround = false; s.flown = true; m.step(s, STEP); } return s; };

describe('the road', () => {
  it('is level, wide enough, and clear on the way in from both ends', () => {
    for (let a = 1 - ROAD.long; a < ROAD.long; a += 50) for (const r of [1 - ROAD.wide, 0, ROAD.wide - 1]) { const p = on(a, r); expect(groundHeight(p.x, p.z)).toBeCloseTo(ROAD.elevation - RAISED, 1); expect(landable(p.x, p.z)).toBe(true); expect(beside(p.x, p.z)).toBe(true); expect(footing(p.x, p.z)).toBe(ROAD.elevation); }
    for (const e of [-1, 1]) for (let d = 0; d < 9000; d += 100) { const p = on(e * (ROAD.halfLength - 300 + d)); expect(groundHeight(p.x, p.z), `${e} ${d}`).toBeLessThan(ROAD.elevation + d * 0.0524 + 1); }
    const off = on(0, 40); expect(landable(off.x, off.z)).toBe(false); expect(onRoad(on(0))).toBe(true); expect(onRoad(v3())).toBe(false);
  });
  it('takes a landing, and guides you there once it is your base', () => {
    const s = createFlight('air'), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: true, gear: true };
    s.pos = on(-1000, 0, 4); s.vel = v3(sin * 72, -1.2, -cos * 72); s.att = fromHeadingPitch(ROAD.lie, 0.12); s.gear = true; s.wheels = 1; s.flown = true;
    for (let i = 0; i < 60 * 60 && !(s.onGround && len(s.vel) === 0) && !s.crashed; i++) step(s, c);
    expect(s.crashed).toBeFalsy(); expect(s.onGround).toBe(true); expect(onRoad(s.pos)).toBe(true);
    const far = on(-7000, 0, 350), at = () => approach(far, ROAD.lie); expect(at()).toBeNull(); useBase(ROAD);
    expect(at()!.sign).toBe('13'); expect(waypoints()[0]).toBe(ROAD); expect(waypoints().at(-1)!.name).toBe('HOME'); expect(homeFuel(far).need).toBeLessThan(homeFuel(v3(0, 400, 0)).need);
    useBase(AIRFIELD); expect(waypoints()[0].name).toBe('HOME');
  });
  it('has a tower only where your base is', () => {
    const land = (at: ReturnType<typeof v3>) => { const t = new Tower(new Radio()), s = createFlight('air'); s.pos = at; t.step(s, STEP); s.onGround = true; s.vel = v3(); t.step(s, STEP); t.step(s, STEP); return [t.broken.length, !!t.hint(s)]; };
    useBase(AIRFIELD); expect(land(on(0))).toEqual([0, false]); expect(land(v3(0, AIRFIELD.elevation + 2, 0))).toEqual([1, true]);
    useBase(ROAD); expect(land(on(0))).toEqual([1, true]); useBase(AIRFIELD);
  });
  it('does not touch the ground of the airfield or the radar station', () => { expect(groundHeight(0, 0)).toBeCloseTo(AIRFIELD.elevation, 1); expect(Math.hypot(ROAD.x - NIGHT.station.x, ROAD.z - NIGHT.station.z)).toBeGreaterThan(5000); });
});

describe('the mission', () => {
  it('closes your runway only when you are well away, and sends you to the road', () => {
    const m = new RoadBase(1), s = createFlight('runway'); for (let i = 0; i < 60 * 100; i++) m.step(s, STEP); expect(m.closed).toBe(false);
    fly(m, ROADS.strike - 1); expect([m.closed, base.id]).toEqual([false, 'home']); fly(m, 2); expect([m.closed, base.id]).toEqual([true, 'road']); expect(m.calls.some(c => c.text.includes('runway is hit'))).toBe(true); expect(m.places[0].hits).toBe(0);
    s.pos = v3(0, AIRFIELD.elevation + 2, 0); s.onGround = true; s.flown = true; s.crashed = ''; m.step(s, STEP); expect(s.crashed).toContain('crater');
  });
  it('rearms you on the road', () => {
    const m = new RoadBase(1, loadout(4)), s = fly(m, ROADS.strike + 1); m.weapons.missiles; const had = m.weapons.count('ir') + m.weapons.count('rdr');
    s.pos = on(0, 0, 2.4); s.vel = v3(); s.onGround = true; for (let i = 0; i < 60 * 5; i++) m.step(s, STEP);
    expect([m.landings, s.crashed || '', m.phase]).toEqual([1, '', 'defend']); expect(m.weapons.count('ir') + m.weapons.count('rdr')).toBeGreaterThanOrEqual(had);
  });
  it('sends missiles to the road only after a drone has seen it', () => {
    const m = new RoadBase(1), drone = m.flyers.find(f => f.what === 'drone')!; expect(m['goal'](null, 1)).toBe(0); expect(m['nameOf'](m.first + drone.id)).toBe('SCOUT');
    fly(m, ROADS.strike + 1); drone.from = 0; drone.pos = v3(...Object.values(on(0, 2000, 150)) as [number, number, number]); fly(m, 1); expect(m.found).toBe(true); expect([0, 1, 2, 3, 4].map(n => m['goal'](null, n))).toEqual([0, 1, 0, 0, 1]);
    fly(m, 60); expect(drone.gone).toBe('hit'); expect(m.places[1].hits).toBe(0);
  });
  it('gives you half a runway back when the road is lost', () => {
    const m = new RoadBase(1); let s = fly(m, ROADS.strike + 1);
    for (let i = 0; i < 2; i++) { m.places[1].hits++; m['damaged'](m.places[1]); }
    expect([m.lost, m.base.id, m.closed]).toEqual([true, 'home', true]); s = fly(m, ROADS.reopen + 1, s); expect([m.closed, base.id]).toEqual([false, 'home']);
    s.pos = v3(0, AIRFIELD.elevation + 2, 0); s.onGround = true; m.step(s, STEP); expect(s.crashed).toBeFalsy();
  });
  it('is lost by staying away, and a new flight starts at home again', () => {
    for (const level of levels) { const m = new RoadBase(3, undefined, level); fly(m, 1500); expect(m.phase, level).toBe('failed'); expect(new Sortie({ kind: 'duel', seed: 1, level, wing: false }, loadout(4)).mission.phase).toBeTruthy(); expect(base.id).toBe('home'); }
    useBase(ROAD); useRegion('lapland'); expect(base.id).toBe('home'); expect(setRegion).toBeTruthy();
  }, 60000);
  it('debriefs only what was there', () => {
    const run = new Sortie({ kind: 'road', seed: 1, level: 'pilot', wing: true }, loadout(4)), s = createFlight('air'); s.flown = true; for (let i = 0; i < 300; i++) { s.pos = v3(0, 4000, 15000); s.vel = v3(0, 0, -200); run.step(s, STEP); }
    const all = JSON.stringify(run.report(s)); expect(all).not.toMatch(/undefined|NaN|F-35/); expect(all).toContain('Not one cruise missile was launched'); expect(all).toContain('0 of 1 shot down');
  });
  it('has a briefing and loads for every level', () => {
    for (const level of levels) for (const bombers of [1, 3, 9]) { const all = JSON.stringify(briefing({ kind: 'road', level, setup: { title: '', story: '', notes: [], start: 0, edge: { bombers } } })); expect(all).not.toMatch(/undefined|NaN/); }
    expect(PRESETS.road!.length).toBeGreaterThan(2); expect(new RoadBase(1, undefined, 'veteran', { bombers: 2 }).bears.length).toBe(2); expect(ROAD_LEVELS.cadet.scouts).toBe(1); expect(ROAD_LEVELS.pilot.waves).toEqual([1, 2]);
  });
});
