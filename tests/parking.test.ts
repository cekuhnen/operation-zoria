import { describe, expect, it } from 'vitest';
import { type Controls, type Flight, GEAR_HEIGHT, STEP, axes, createFlight, step } from '../src/sim/flight';
import { Duel } from '../src/sim/duel';
import { loadout } from '../src/sim/loadout';
import { clamp, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { HOME, inPlace, lamp, next, wayIn } from '../src/sim/parking';
import { slide } from '../src/sim/shelter';
import { Sortie } from '../src/sim/sortie';
import { settle, shutDown } from '../src/sim/startup';
import { FIELD } from '../src/sim/terrain';
import { useRegion } from './heights';

const down = (x: number, z: number, heading: number, speed = 0): Flight => Object.assign(createFlight('runway'), { pos: v3(x, FIELD.elevation + GEAR_HEIGHT, z), att: fromHeadingPitch(heading, 0), vel: v3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed), flown: true });
const hands = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true });
/** Somebody with keys who does what the line says: full rudder or none, power or brakes. */
function drive(s: Flight, c: Controls) {
  const { at, what } = next(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z), a = Math.atan2(Math.sin(off), Math.cos(off)), v = len(s.vel), d = Math.hypot(dx, dz);
  const want = what === HOME.name ? Math.min(6, d < 2 ? 0 : 2 + d / 10) : d < 110 || Math.abs(a) > 0.3 ? 6 : 14;
  c.yaw = clamp(c.yaw + clamp((Math.abs(a) < 0.03 ? 0 : Math.sign(a)) - c.yaw, -6 * STEP, 6 * STEP), -1, 1);
  c.throttle = v < want - 0.5 ? 0.25 : 0; c.brake = v > want + 0.5 || want === 0;
}

describe('the parking place', () => {
  it.each([['from the south', 0, 300, 0, 40], ['from the north', 0, -300, Math.PI, 40], ['past the last line', 0, -900, 0, 10], ['short of it', 0, 1300, 0, 20], ['on the taxiway', 170, 900, 0, 5], ['at the runway end', 0, 1350, Math.PI, 3]] as const)('is found with keys %s', (_, x, z, h, v) => {
    useRegion('carpathians');
    const s = down(x, z, h, v), c = hands(); let t = 0;
    for (; t < 420 && !inPlace(s); t += STEP) { drive(s, c); step(s, c); slide(s, STEP); expect(s.crashed).toBeNull(); }
    expect(t).toBeLessThan(420); expect(wayIn(s)).toMatch(/shelter 3.*Shift\+S/);
    expect(Math.abs(axes(s.att).fwd.x)).toBeGreaterThan(0.9);
  });
  it('says when to stop', () => {
    const seen = [200, 220, HOME.x].map(x => lamp(down(x, HOME.z, Math.PI / 2, 5))); expect(seen).toEqual(['go', 'slow', 'stop']);
    expect(lamp(down(0, 0, 0))).toBeNull(); expect(lamp({ ...down(220, HOME.z, 0), flown: false })).toBeNull();
  });
});

describe('the end of a mission in your place', () => {
  const home = () => {
    useRegion('carpathians');
    const run = new Sortie({ kind: 'duel', seed: 4, level: 'pilot' }, loadout(4)), m = run.mission as Duel;
    for (const b of m.fighters) b.gone = 'left'; m.ally.gone = 'left'; m.phase = 'home'; run.waits = true;
    return { run, m, go: (s: Flight, c: Controls, seconds: number) => { let t = 0; for (; t < seconds && m.phase !== 'done'; t += STEP) { settle(c, s); step(s, c); run.step(s, STEP); } return t; } };
  };
  it('leaves time to climb out after everything is off, and is written down', () => {
    const { run, m, go } = home(), s = down(HOME.x, HOME.z, Math.PI / 2), c = hands();
    go(s, c, 30); expect(m.phase).toBe('home'); expect(run.ending).toMatch(/Press Shift\+S.*\nPress Enter/);
    shutDown(c); go(s, c, 20); expect(m.phase).toBe('home'); expect(run.ending).toMatch(/Press O to open the canopy.*\nPress Enter/);
    const t = go(s, c, 90); expect(t).toBeGreaterThan(20); expect(t).toBeLessThan(40);
    expect(run.report(s).success).toBe(true); expect(run.events.map(e => e.text)).toContain('Parked and switched off');
  });
  it('waits for you while you climb out, and ends when you are down', () => {
    const { run, m, go } = home(), s = down(HOME.x, HOME.z, Math.PI / 2), c = hands();
    shutDown(c); go(s, c, 10); run.climbing = true; go(s, c, 120); expect(m.phase).toBe('home');
    run.climbing = false; run.leave(); go(s, c, 0.1); expect(m.phase).toBe('done'); expect(run.report(s).success).toBe(true);
  });
  it('still counts when the wheels break on the grass afterwards, but costs something', () => {
    const { run, m, go } = home(), s = down(-150, 0, 0, 60), t = go(s, hands(), 40);
    expect(s.broken).toBeGreaterThan(0); expect(t).toBeLessThan(20); expect(m.phase).toBe('done'); expect(s.crashed).toBeNull();
    const r = run.report(s); expect(r.success).toBe(true); expect(r.lines.some(l => /wheels broke/.test(l.text) && l.points < 0)).toBe(true);
    expect(run.events.filter(e => /wheels broke/.test(e.text))).toHaveLength(1);
  });
  it('never makes you park', () => {
    const { run, m, go } = home(), s = down(0, 0, 0);
    expect(go(s, hands(), 60)).toBeLessThan(30); expect(run.report(s).success).toBe(true);
    const b = home(), q = down(0, 0, 0); b.go(q, hands(), 1); b.run.leave(); b.go(q, hands(), 0.1); expect(b.m.phase).toBe('done'); expect(m.phase).toBe('done');
  });
  it('is not lost any more once you have stopped, whatever happens on the way', () => {
    const { run, m, go } = home(), s = down(0, 0, 0), c = hands(); go(s, c, 1);
    s.crashed = 'Ran off the airfield'; go(s, c, 1); expect(s.crashed).toBeNull(); expect(m.phase).toBe('done'); expect(run.report(s).success).toBe(true);
  });
});
