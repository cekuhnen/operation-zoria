import { describe, expect, it } from 'vitest';
import { type Controls, SPOOL, WAKE, createFlight, running, step } from '../src/sim/flight';
import { Damage } from '../src/sim/damage';
import { COLD, COVER, Covers, RISE, WAITING, FLYING, type Switch, press, ready, settle, shown, shutDown, toggleEngine, waking } from '../src/sim/startup';

const cold = () => {
  const s = Object.assign(createFlight('runway'), { spin: 0, awake: 0 }), c: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: true, gear: true, off: true, dead: true, rest: false };
  const run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { settle(c, s); step(s, c); } };
  return { s, c, run };
};

describe('starting the jet by hand', () => {
  it('takes POWER, then ENGINE', () => {
    const { s, c, run } = cold();
    expect(press('engine', c, s)).toMatch(/POWER on/); run(10); expect([s.awake, s.spin]).toEqual([0, 0]);
    expect(press('power', c, s)).toMatch(/^Power on/); run(WAKE.up + 0.1); expect([s.awake, s.spin]).toEqual([1, 0]);
    expect(press('engine', c, s)).toBe('Starting the engine'); run(SPOOL.start + 0.1); expect(running(s)).toBe(true);
  });
  it('switches off with ENGINE and then POWER, never the other way round', () => {
    const { s, c, run } = cold(); ready(c); run(10);
    expect(press('power', c, s)).toMatch(/ENGINE off/); expect(c.dead).toBe(false);
    press('engine', c, s); run(1); expect(running(s)).toBe(false); expect(s.awake).toBe(1);
    expect(press('power', c, s)).toBe('Power off'); run(1); expect(s.awake).toBe(0);
  });
  it('keeps the power on in the air', () => {
    const { c } = cold(), s = createFlight('air'); ready(c); press('engine', c, s);
    expect(press('power', c, s)).toMatch(/stays on/); expect(c.dead).toBe(false);
    c.rest = true; for (let i = 0; i < 900; i++) { settle(c, s); step(s, c); } expect([c.dead, s.awake]).toEqual([false, 1]);
  });
});

describe('the covers', () => {
  const watch = (c: Controls, s: ReturnType<typeof createFlight>) => {
    const covers = new Covers(), up = () => { const o = covers.step(shown(c, s), 0); return (Object.keys(o) as Switch[]).filter(k => o[k]); }; up();
    return { up, wait: (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { settle(c, s); step(s, c); covers.step(shown(c, s), 1 / 60); } } };
  };
  it('flip up one at a time, each with its own button, and shut by themselves', () => {
    const { s, c } = cold(); c.safe = true; const { up, wait } = watch(c, s); expect(up()).toEqual([]);
    for (const k of ['power', 'engine', 'weapons', 'weapons', 'engine', 'power'] as const) {
      press(k, c, s); expect(up(), k).toEqual([k]); wait(COVER - 0.1); expect(up(), k).toEqual([k]); wait(0.2); expect(up(), k).toEqual([]);
      wait(SPOOL.start + 1); expect(up(), k).toEqual([]);
    }
  });
  it('stay shut when a button refuses', () => {
    const { s, c } = cold(), { up } = watch(c, s); press('engine', c, s); expect(up()).toEqual([]);
    ready(c); s.awake = s.spin = 1; const later = watch(c, s); press('power', c, s); expect(later.up()).toEqual([]);
  });
  it('move by themselves with one key for everything, and start shut on another flight', () => {
    const { s, c } = cold(); c.safe = true; const { up, wait } = watch(c, s); ready(c); expect(up()).toEqual(['power']);
    let seen = false; for (let i = 0; i < 40; i++) { wait(0.1); seen ||= up().includes('engine'); } expect(seen).toBe(true); wait(COVER); expect(up()).toEqual([]);
    const covers = new Covers(); covers.step(COLD, 0); covers.reset(); expect(Object.values(covers.step(FLYING, 0))).toEqual([false, false, false, false]);
  });
});

describe('a hand on a cover', () => {
  const quiet = () => { const covers = new Covers(), wait = (seconds: number, w = COLD) => { let o = covers.step(w, 0); for (let i = 0; i < seconds * 60; i++) o = covers.step(w, 1 / 60); return (Object.keys(o) as Switch[]).filter(k => o[k]); }; wait(0); return { covers, wait }; };
  it('opens it first and presses the button only the next time, for every button', () => {
    for (const k of ['power', 'engine', 'fire', 'weapons'] as const) {
      const { covers, wait } = quiet();
      expect(covers.touch(k), k).toBe('opens'); expect(covers.touch(k), k).toBe('rises'); expect(wait(RISE / 2), k).toEqual([k]); expect(covers.touch(k), k).toBe('rises');
      expect(wait(RISE), k).toEqual([k]); expect(covers.touch(k), k).toBe('pressed');
    }
  });
  it('shuts again when nobody presses the button, and then has to be opened again', () => {
    const { covers, wait } = quiet(); covers.touch('engine'); expect(wait(WAITING - 0.1)).toEqual(['engine']); expect(wait(0.2)).toEqual([]); expect(covers.touch('engine')).toBe('opens');
  });
  it('finds the extinguisher open while the engine burns', () => {
    const { covers, wait } = quiet(), burning = { ...FLYING, fire: 1 }; wait(COVER + WAITING, burning); expect(covers.touch('fire')).toBe('pressed');
  });
});

describe('POWER and the weapons', () => {
  it('never switches them on, nor moves their cover, even if they were on before', () => {
    const { s, c, run } = cold(); c.safe = true; press('power', c, s); expect(shown(c, s).weapons).toBe(0);
    press('weapons', c, s); expect(shown(c, s).weapons).toBe(1); const covers = new Covers(); covers.step(shown(c, s), 0);
    press('power', c, s); expect(c.safe).toBe(true); expect(covers.step(shown(c, s), 0)).toMatchObject({ power: true, weapons: false });
    press('power', c, s); expect(shown(c, s)).toMatchObject({ powerLit: true, weapons: 0 }); expect(covers.step(shown(c, s), 0).weapons).toBe(false);
    // The same when the power went off by itself at the end.
    ready(c); run(10); shutDown(c); c.safe = false; run(15); expect([c.dead, c.safe]).toEqual([true, true]);
  });
});

describe('one key for everything', () => {
  it('starts the jet two seconds later than a warm one, with the buttons lighting one after another', () => {
    const { s, c, run } = cold(); ready(c); const seen: string[] = [];
    for (let i = 0; i < 700; i++) { run(1 / 60); const w = shown(c, s), now = [w.powerLit && 'power', w.engineLit !== 'off' && w.engineLit].filter(Boolean).join(' '); if (seen.at(-1) !== now) seen.push(now); if (running(s)) break; }
    expect(seen).toEqual(['power', 'power starting', 'power on']);
    expect(s.time).toBeGreaterThan(SPOOL.start + WAKE.up - 0.1); expect(s.time).toBeLessThan(SPOOL.start + WAKE.up + 0.2);
  });
  it('shows power and engine on in the air, and ENGINE off when it is off', () => {
    const { c } = cold(), s = createFlight('air'); ready(c); c.safe = true; expect(shown(c, s)).toEqual(FLYING);
    press('engine', c, s); step(s, c); expect(shown(c, s)).toMatchObject({ powerLit: true, engineLit: 'off' });
  });
  it('switches the power off by itself after the engine at the end, but not otherwise', () => {
    const a = cold(); ready(a.c); a.run(10); toggleEngine(a.c); a.run(15); expect([a.s.spin, a.s.awake]).toEqual([0, 1]);
    const b = cold(); ready(b.c); b.run(10); shutDown(b.c); b.run(1); expect(b.s.awake).toBe(1); b.run(10); expect([b.s.spin, b.s.awake, b.c.dead]).toEqual([0, 0, true]);
    ready(b.c); b.run(10); expect(running(b.s)).toBe(true);
  });
  it('opens the extinguisher when the engine burns, and leaves it open once it is empty', () => {
    const { c } = cold(), s = createFlight('air'), d = new Damage(), see = () => { const w = shown(c, s, d); return [w.fire, w.fireLit]; }; ready(c); s.time = 0;
    expect(see()).toEqual([0, 'off']); d.fire = 0; expect(see()).toEqual([1, 'now']); s.time = 0.25; expect(see()).toEqual([1, 'off']);
    d.extinguish(0.2); expect(see()).toEqual([1, 'working']); d.fire = null; expect(see()).toEqual([1, 'off']); d.repair(); expect(see()).toEqual([0, 'off']);
  });
  it('switches the weapons on and off only with power, and off at the end', () => {
    const { s, c } = cold(); c.safe = true; expect(press('weapons', c, s)).toMatch(/POWER on/); expect(c.safe).toBe(true);
    ready(c); expect(c.safe).toBe(true); expect(shown(c, s).weapons).toBe(0);
    expect(press('weapons', c, s)).toBe('Weapons on'); expect(shown(c, s).weapons).toBe(1); toggleEngine(c); expect(c.safe).toBe(false);
    shutDown(c); expect(c.safe).toBe(true);
  });
  it('wakes every display in the end and none without power', () => {
    expect(waking(0)).toEqual({ lamps: 0, engine: 0, horizon: 0, main: 0, hud: false }); expect(waking(1)).toEqual({ lamps: 1, engine: 1, horizon: 1, main: 1, hud: true });
  });
});
