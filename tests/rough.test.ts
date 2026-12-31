import { beforeEach, describe, expect, it } from 'vitest';
import { type Controls, type Flight, STEP, createFlight, gearState, headingOf, axes, step } from '../src/sim/flight';
import { Legs } from '../src/sim/legs';
import { fromHeadingPitch, len, v3 } from '../src/sim/math';
import { EXITS, OUT, TAXIWAY } from '../src/sim/parking';
import { rough } from '../src/sim/paving';
import { SHELTER, SHELTERS } from '../src/sim/shelter';
import { FIELD, ROAD } from '../src/sim/terrain';
import { useRegion } from './heights';

beforeEach(() => useRegion('lofoten'));
const hands = (o: Partial<Controls> = {}): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true, ...o });
/** Rolling north on the grass west of the runway, at this many metres a second. */
const rolling = (speed: number, x = -150) => { const s = createFlight('runway'); s.pos.x = x; s.vel = v3(0, 0, -speed); return s; };
/** Keep this speed for so long, as an engine would. */
const keep = (s: Flight, speed: number, seconds: number) => { for (let t = 0; t < seconds && !s.broken; t += STEP) { s.vel = v3(0, 0, -speed); step(s, hands()); } return s; };
const run = (s: Flight, seconds: number, c = hands()) => { for (let t = 0; t < seconds; t += STEP) step(s, c); return s; };

describe('rough ground', () => {
  it('begins beside the pavement, and every way between shelter and runway is paved', () => {
    for (const z of SHELTERS) for (let x = SHELTER.x; x > TAXIWAY; x -= 5) expect(rough({ x, z })).toBe(false);
    for (let z = SHELTER.z; z < OUT.line; z += 5) expect(rough({ x: TAXIWAY, z })).toBe(false);
    for (const z of EXITS) for (let x = 0; x < TAXIWAY; x += 5) expect(rough({ x, z })).toBe(false);
    for (const x of [-22, 0, 22]) for (const z of [-1390, 0, 1390]) expect(rough({ x, z })).toBe(false);
    for (const [x, z] of [[-60, 0], [100, 700], [60, -600], [0, FIELD.halfLength + 100]]) expect(rough({ x, z })).toBe(true);
  });
  it('leaves the road base as smooth as it was', () => { useRegion('carpathians'); expect(rough(ROAD)).toBe(false); });
  it('lets you roll slowly for as long as you like', () => {
    const s = keep(rolling(20), 20, 40);
    expect(s.wear).toBe(0); expect(s.broken).toBe(0); expect(gearState(s)).toBe('DOWN');
  });
  it('breaks the wheels sooner the faster you are, and never on the runway', () => {
    const lasts = (v: number) => { const s = rolling(v); keep(s, v, 20); expect(s.broken).toBeGreaterThan(0); return s.time; };
    const slow = lasts(40), fast = lasts(70);
    expect(slow).toBeGreaterThan(3); expect(slow).toBeLessThan(5); expect(fast).toBeLessThan(1); expect(fast).toBeGreaterThan(0.4);
    expect(keep(rolling(70, 0), 70, 20).broken).toBe(0);
  });
  it('forgives a short slip off the edge after landing', () => { const s = keep(rolling(50), 50, 0.8); expect(s.broken).toBe(0); expect(s.wear).toBeGreaterThan(0); });
  it('slows the jet more than the runway does', () => { const v = (x: number) => len(run(rolling(20, x), 5).vel); expect(v(-150)).toBeLessThan(v(0) - 2); });
  it('drops the jet on its belly, where it slides straight on, cannot be steered or flown, and the flight ends', () => {
    const s = keep(rolling(60), 60, 5), high = s.pos.y;
    expect(gearState(s)).toBe('BROKEN');
    run(s, 1, hands({ throttle: 1, burner: true, roll: 1, pitch: 1 }));
    expect(s.wheels).toBe(0); expect(s.pos.y).toBeLessThan(high - 1.2); expect(s.onGround).toBe(true);
    expect(Math.sin(headingOf(axes(s.att).fwd))).toBeCloseTo(0, 5); expect(s.crashed).toBeNull();
    run(s, 9, hands({ throttle: 1, burner: true }));
    expect(len(s.vel)).toBe(0); expect(s.crashed).toBeNull();
    run(s, 3); expect(s.crashed).toContain('wheels broke');
  });
});

describe('shaking', () => {
  const shake = (s: Flight) => { const l = new Legs(), out: ReturnType<Legs['at']>[] = []; for (let i = 0; i < 180; i++) { s.pos.z += s.vel.z * STEP; l.step(s, false, STEP); out.push(l.at(1)); } return Math.max(...out.map(q => Math.abs(q.rise))); };
  it('rocks the jet on grass, more when faster, and not on the runway, standing or in the air', () => {
    const walk = shake(rolling(5)), quick = shake(rolling(20));
    expect(walk).toBeGreaterThan(0); expect(quick).toBeGreaterThan(walk * 2); expect(quick).toBeLessThan(0.05);
    expect(shake(rolling(20, 0))).toBe(0); expect(shake(rolling(0))).toBe(0);
    const air = rolling(80); air.onGround = false; expect(shake(air)).toBe(0);
  });
  it('is no different for a nose held up', () => { const s = rolling(20); s.att = fromHeadingPitch(0, 0.1); expect(shake(s)).toBeGreaterThan(0); });
});
