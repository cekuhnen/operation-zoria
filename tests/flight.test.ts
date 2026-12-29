import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, type Flight, GEAR_TIME, axes, createFlight, gearState, step } from '../src/sim/flight';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { NO_CUES, cues, speedByAngle } from '../src/sim/nav';
import { CELL, FIELD, groundHeight, heightSample } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));

const hands = (o: Partial<Controls> = {}): Controls =>
  ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.6, burner: false, brake: false, gear: false, ...o });
const run = (s: Flight, c: Controls, seconds: number) => { for (let i = 0; i < seconds * 60; i++) step(s, c); return s; };
const high = (speed = 210) => { const s = createFlight('air'); s.pos.y = 3000; s.vel.z = -speed; return s; };

describe('flight', () => {
  it('takes off from the runway without the afterburner', () => {
    const s = createFlight('runway');
    run(s, hands({ throttle: 1, gear: true }), 16);
    expect(s.onGround).toBe(true);
    run(s, hands({ throttle: 1, gear: true, pitch: 0.7 }), 8);
    expect(s.crashed).toBeNull();
    expect(s.onGround).toBe(false);
    expect(s.pos.y).toBeGreaterThan(40);
  });
  it('holds altitude with hands off', () => {
    const s = run(high(), hands(), 60);
    expect(Math.abs(s.pos.y - 3000)).toBeLessThan(60);
  });
  it('turns the way it is banked and holds height with assist', () => {
    const s = high();
    run(s, hands({ roll: 0.5 }), 0.6);
    run(s, hands({ throttle: 0.8 }), 15);
    expect(axes(s.att).right.y).toBeLessThan(-0.2);
    expect(s.vel.x).toBeGreaterThan(50);
    expect(Math.abs(s.pos.y - 3000)).toBeLessThan(150);
  });
  it('sinks upside down unless you push the stick', () => {
    const over = () => { const s = high(); s.att = { x: 0, y: 0, z: 1, w: 0 }; return s; };
    const free = run(over(), hands(), 4);
    expect(free.pos.y).toBeLessThan(2900);
    expect(axes(free.att).fwd.y).toBeLessThan(-0.15);
    expect(run(over(), hands({ pitch: -0.67 }), 4).pos.y).toBeGreaterThan(2950);
    // A quick full roll costs little height.
    const s = high(); let t = 0;
    do { step(s, hands({ roll: 1 })); t++; } while (t < 50 || axes(s.att).up.y < 0.99);
    expect(s.pos.y).toBeGreaterThan(2960);
  });
  it('pulls close to, not far past, the G limit', () => {
    const s = high(280); let peak = 0;
    for (let i = 0; i < 180; i++) { step(s, hands({ pitch: 1, throttle: 1 })); peak = Math.max(peak, s.g); }
    expect(peak).toBeGreaterThan(6);
    expect(peak).toBeLessThan(9.5);
  });
  it('sinks when too slow, and recovers with power', () => {
    const s = high(50);
    run(s, hands({ throttle: 0 }), 4);
    expect(s.pos.y).toBeLessThan(2995);
    run(s, hands({ throttle: 1, burner: true }), 25);
    expect(s.crashed).toBeNull();
    expect(len(s.vel)).toBeGreaterThan(120);
  });
  it('goes supersonic only with the afterburner', () => {
    expect(len(run(high(), hands({ throttle: 1 }), 100).vel)).toBeLessThan(330);
    expect(len(run(high(), hands({ throttle: 1, burner: true }), 45).vel)).toBeGreaterThan(330);
  });
  it('lands and stops, but a hard or gear-up landing crashes', () => {
    const approach = (sink: number, gear: boolean, wheels = +gear) => {
      const s = createFlight('air');
      s.pos = v3(0, FIELD.elevation + 6, 1200); s.vel = v3(0, -sink, -72); s.att = fromHeadingPitch(0, 0.12); s.gear = gear; s.wheels = wheels;
      return run(s, hands({ throttle: 0, gear, brake: true }), 25);
    };
    const good = approach(2, true);
    expect(good.crashed).toBeNull();
    expect(len(good.vel)).toBe(0);
    expect(approach(12, true).crashed).toMatch(/hard/);
    expect(approach(2, false).crashed).toMatch(/gear up/);
    expect(approach(5, true, 0).crashed).toMatch(/before the gear was locked/);
  });
  it('keeps the descent you set with the gear down, and levels out only without it', () => {
    const DEG = 180 / Math.PI;
    const path = (slope: number, gear: boolean) => {
      const s = high(), v = 77, a = slope / DEG; s.pos.y = 800; s.gear = gear; s.wheels = s.flaps = +gear;
      s.vel = v3(0, v * Math.sin(a), -v * Math.cos(a)); s.att = fromHeadingPitch(0, a + (gear ? 0.17 : 0.21));
      run(s, hands({ gear, throttle: 0.3 }), 10);
      return Math.asin(s.vel.y / len(s.vel)) * DEG;
    };
    for (const slope of [-1.5, -2.5, -3]) expect(Math.abs(path(slope, true) - slope)).toBeLessThan(0.7);
    expect(Math.abs(path(-2.5, false))).toBeLessThan(0.5);
    expect(Math.abs(path(0, true))).toBeLessThan(0.7);
    expect(Math.abs(path(2, true))).toBeLessThan(0.7);
  });
  it('takes six seconds to move the gear, and can turn round halfway', () => {
    const s = high(); expect(gearState(s)).toBe('UP');
    run(s, hands({ gear: true }), 1); expect(gearState(s)).toBe('MOVING');
    run(s, hands({ gear: true }), GEAR_TIME - 1.1); expect(gearState(s)).toBe('MOVING');
    run(s, hands({ gear: true }), 0.2); expect(gearState(s)).toBe('DOWN');
    run(s, hands(), 3); expect(s.wheels).toBeCloseTo(0.5, 1);
    run(s, hands({ gear: true }), 3.1); expect(gearState(s)).toBe('DOWN');
    run(s, hands(), GEAR_TIME + 0.1); expect(gearState(s)).toBe('UP');
  });
  it('keeps the gear locked down on the runway', () => {
    const s = createFlight('runway'); run(s, hands({ throttle: 0 }), 3);
    expect(gearState(s)).toBe('DOWN');
  });
  it('brings the flaps out with the gear, so it flies slower at a lower angle', () => {
    // The clean jet with the wheels down, against the same jet with flaps.
    const at = (speed: number, gear: boolean) => { const s = high(speed); s.pos.y = 300; s.gear = gear; s.wheels = +gear; s.flaps = gear ? 1 : 0; return s; };
    const angle = (gear: boolean) => { const s = at(77, gear); for (let i = 0; i < 300; i++) { step(s, hands({ gear })); s.vel = v3(0, 0, -77); } return s.alpha * 180 / Math.PI; };
    expect(angle(false) - angle(true)).toBeGreaterThan(1.5);
    const slow = (gear: boolean) => { const s = at(56, gear); step(s, hands({ gear })); return s.stalled; };
    expect(slow(false)).toBe(true); expect(slow(true)).toBe(false);
    const s = high(120); run(s, hands({ gear: true }), 1); expect(s.flaps).toBeGreaterThan(0.2); expect(s.flaps).toBeLessThan(0.5);
    run(s, hands({ gear: true }), 3); expect(s.flaps).toBe(1);
    run(s, hands(), 4); expect(s.flaps).toBe(0);
    expect(run(high(210), hands({ gear: true }), 1).flaps).toBe(0);
  });
  it('shows the landing speeds as angles of attack', () => {
    const angle = (speed: number) => { const s = high(speed); s.pos.y = 300; for (let i = 0; i < 400; i++) { step(s, hands({ gear: true, throttle: 0.4 })); s.vel = v3(0, 0, -speed); } return s.alpha * 180 / Math.PI; };
    const seen = [58, 66, 70, 77, 85, 90, 105].map(v => [v, +angle(v).toFixed(1), speedByAngle(angle(v))]);
    expect(seen.map(x => x[2]), JSON.stringify(seen)).toEqual(['slow', 'good', 'good', 'good', 'good', 'good', 'fast']);
  });
  it('shows the angle scale only for landing, a number near the stall, and GEAR at speed', () => {
    const at = (speed: number, climb: number, gear: boolean, deg = 8, was = NO_CUES) => {
      const s = high(speed); s.vel = v3(0, climb, -speed); s.gear = gear; s.alpha = deg * Math.PI / 180; return cues(s, was);
    };
    expect(at(77, -4, true)).toEqual({ scale: true, stall: false, wheels: false });
    expect(at(120, 0, true).scale).toBe(true);
    expect(at(120, 12, true)).toEqual(NO_CUES);
    expect(at(200, -50, true)).toEqual({ scale: false, stall: false, wheels: true });
    expect(at(200, 0, false)).toEqual(NO_CUES);
    expect(at(200, 0, false, 19)).toEqual({ scale: false, stall: true, wheels: false });
    // On the landing the scale itself turns red.
    expect(at(66, -4, true, 19)).toEqual({ scale: true, stall: false, wheels: false });
    // Each goes a little later than it comes.
    expect(at(77, 3, true, 8, { ...NO_CUES, scale: true }).scale).toBe(true);
    expect(at(200, 0, false, 17.5).stall).toBe(false);
    expect(at(200, 0, false, 17.5, { ...NO_CUES, stall: true }).stall).toBe(true);
  });
  it('keeps the angle scale away from lift-off to the climb', () => {
    const s = createFlight('runway'); let seen = NO_CUES, scale = false, wheels = false;
    for (let i = 0; i < 60 * 45; i++) {
      step(s, hands({ throttle: 1, gear: true, pitch: i < 960 ? 0 : Math.max(-0.3, Math.min(0.4, (12 - s.vel.y) * 0.05)) }));
      seen = cues(s, seen); scale ||= seen.scale; wheels ||= seen.wheels;
    }
    expect(s.crashed).toBeNull(); expect(s.onGround).toBe(false);
    expect(scale).toBe(false); expect(wheels).toBe(true);
  });
  it('replays identically from the same inputs', () => {
    const go = () => { const s = high(); for (let i = 0; i < 1200; i++) step(s, hands({ pitch: Math.sin(i / 40) * 0.4, roll: Math.cos(i / 70) })); return s; };
    expect(go()).toEqual(go());
  });
});

it('matches the mesh grid exactly', () => {
  expect(groundHeight(CELL * 70, CELL * 200)).toBeCloseTo(Math.max(0, heightSample(CELL * 70, CELL * 200)), 6);
});

it('counts hitting the sea as a crash', () => {
  const s = high();
  s.pos = v3(-24387, 200, 72504);
  s.vel = v3(0, -60, -200);
  s.att = fromHeadingPitch(0, -0.3);
  run(s, hands(), 10);
  expect(s.crashed).toMatch(/water/);
});
