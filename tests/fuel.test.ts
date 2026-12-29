import { describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { Fuel, TANK, lowFuel, startFuel } from '../src/sim/fuel';
import { KINDS, LOAD_TIME, allowed, copyLoad, loadout, standardLoad } from '../src/sim/loadout';
import { homeFuel } from '../src/sim/nav';
import { Sortie, crewTime } from '../src/sim/sortie';
import { withinStock } from '../src/sim/valley';
import { useRegion } from './heights';

const parked = (fuel: number): Flight => Object.assign(createFlight('runway'), { flown: true, fuel });
const run = (f: Fuel, s: Flight, seconds: number, over = false) => { let calls = 0; for (let i = 0; i < seconds / STEP; i++) calls += +f.step(s, over, STEP); return calls; };

describe('starting fuel', () => {
  it('is less than full unless you ask for it, and always full on Cadet', () => {
    const l = loadout(2), full = { ...l, full: true };
    expect([startFuel('pilot', l), startFuel('veteran', l), startFuel('pilot', full), startFuel('cadet', l)]).toEqual([TANK.normal, TANK.normal, TANK.full, TANK.full]);
  });
  it('full tanks take the ground crew longer, but not on Cadet', () => {
    const l = loadout(2), full = { ...l, full: true };
    expect(crewTime({ level: 'pilot' }, full) - crewTime({ level: 'pilot' }, l)).toBe(LOAD_TIME.fuel);
    expect(crewTime({ level: 'cadet' }, full)).toBe(crewTime({ level: 'cadet' }, l));
  });
  it('the choice survives every step on the way to the jet', () => {
    const l = { ...standardLoad('strike'), full: true };
    expect(copyLoad(l).full).toBe(true);
    expect(withinStock(allowed('strike', l), { ag: 1 }).full).toBe(true);
    expect(allowed('strike', standardLoad('strike'))).toEqual(standardLoad('strike'));
  });
  it('is enough on the runway for every mission not to start with a warning', () => {
    for (const kind of KINDS) {
      useRegion('carpathians');
      const s = createFlight('runway'); s.fuel = new Sortie({ kind, seed: 3, level: 'pilot' }, standardLoad(kind)).fuel;
      expect(s.fuel - homeFuel({ x: 40000, y: 3000, z: 0 }).need, kind).toBeGreaterThan(1000);
    }
  });
});

describe('the call to go home', () => {
  const up = (x: number, fuel: number) => { const s = createFlight('air'); s.pos.x = x; s.pos.z = 0; s.fuel = fuel; return s; };
  it('comes once, while there is still enough to get home', () => {
    const f = new Fuel(), s = up(40000, 2000);
    expect(run(f, s, 1)).toBe(0);
    s.fuel = homeFuel(s.pos).need + TANK.margin - 1;
    expect([lowFuel(s), s.fuel > homeFuel(s.pos).need, run(f, s, 5)]).toEqual([true, true, 1]);
    // Drifting about the limit does not repeat it, refuelling does.
    s.fuel += 50; run(f, s, 1); s.fuel -= 60;
    expect(run(f, s, 1)).toBe(0);
    s.fuel = 3000; run(f, s, 1); s.fuel = 500;
    expect(run(f, s, 1)).toBe(1);
  });
  it('comes earlier the further out you are, and never on the ground', () => {
    expect([lowFuel(up(80000, 700)), lowFuel(up(5000, 700))]).toEqual([true, false]);
    expect(run(new Fuel(), Object.assign(parked(100), { flown: false }), 1)).toBe(0);
  });
  it('goes out on the radio in a mission', () => {
    useRegion('carpathians');
    const m = new Sortie({ kind: 'raid', seed: 3, level: 'pilot' }, standardLoad('raid')), s = up(30000, 500);
    for (let i = 0; i < 60; i++) m.step(s, STEP);
    expect(m.radio.calls.map(c => c.text).join()).toContain('just enough fuel to get home');
  });
});

describe('refuelling', () => {
  it('fills the tanks while the jet stands still, and stops when full', () => {
    const f = new Fuel(), s = parked(600);
    run(f, s, 10);
    expect(s.fuel).toBeCloseTo(600 + 10 * TANK.rate, 0);
    expect(f.note(s)).toContain('Refuelling');
    run(f, s, 100);
    expect([s.fuel, f.hose, f.note(s)]).toEqual([TANK.full, false, '']);
  });
  it('does not start before the first takeoff, while rolling, or after the mission', () => {
    const rolling = parked(600); rolling.vel.z = -5;
    for (const [s, over] of [[Object.assign(parked(600), { flown: false }), false], [rolling, false], [parked(600), true]] as const) { run(new Fuel(), s, 5, over); expect(s.fuel).toBe(600); }
  });
  it('tells you when the tanks are dry', () => {
    const s = createFlight('air'); s.fuel = 0;
    expect(new Fuel().note(s)).toContain('Glide');
  });
});
