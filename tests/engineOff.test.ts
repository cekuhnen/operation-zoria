import { beforeEach, describe, expect, it, vi } from 'vitest';
import { powerWord } from '../src/cockpit/cockpit';
import { forTouch } from '../src/input/wording';
import { type Controls, type Flight, SPOOL, STEP, createFlight, running, step } from '../src/sim/flight';
import { len } from '../src/sim/math';
import { useRegion } from './heights';

const hands = (over: Partial<Controls> = {}): Controls => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true, ...over });
const fly = (s: Flight, c: Controls, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) step(s, c, undefined, STEP); };
const cold = () => Object.assign(createFlight('runway'), { spin: 0 });
/** Seconds until the engine gives power. */
const until = (s: Flight, c: Controls) => { let t = 0; while (!running(s) && t < 60) { step(s, c, undefined, STEP); t += STEP; } return t; };

describe('the engine off', () => {
  beforeEach(() => useRegion('gotland'));

  it('stands still on the runway, burns nothing and gives no power, whatever the throttle says', () => {
    const s = cold(), fuel = s.fuel;
    fly(s, hands({ off: true, throttle: 1, burner: true }), 10);
    expect([s.spin, s.power, s.burning, s.fuel, len(s.vel)]).toEqual([0, 0, false, fuel, 0]);
    expect(powerWord(s, 0)).toBe('OFF');
  });
  it('starts in its time, and only then gives power', () => {
    const s = cold(), c = hands({ throttle: 1 });
    fly(s, c, SPOOL.start - 0.5);
    expect([s.starting, s.power, len(s.vel)]).toEqual([true, 0, 0]);
    expect(powerWord(s, 1)).toBe('START');
    fly(s, c, 5);
    expect(running(s)).toBe(true); expect(s.starting).toBe(false); expect(len(s.vel)).toBeGreaterThan(10);
    expect(powerWord(s, 1)).toBe('100%');
  });
  it('makes a flying jet glide, and starts sooner there because the air keeps it turning', () => {
    const lit = createFlight('air'), s = createFlight('air'), c = hands({ gear: false });
    fly(lit, { ...c, throttle: 1 }, 15); fly(s, { ...c, off: true }, 15);
    expect(s.power).toBe(0); expect(s.crashed).toBeNull();
    expect(len(s.vel)).toBeLessThan(len(lit.vel) - 30);
    const again = until(s, c);
    expect(again).toBeGreaterThan(1); expect(again).toBeLessThan(SPOOL.start * 0.7);
  });
});

describe('Shift with W and S', () => {
  const on: Record<string, (e: unknown) => void> = {};
  const make = async () => { const { Input } = await import('../src/input/input'); return new Input(); };
  beforeEach(() => {
    vi.stubGlobal('addEventListener', (name: string, f: (e: unknown) => void) => { on[name] = f; });
    vi.stubGlobal('navigator', {});
    vi.stubGlobal('HTMLInputElement', class {}); vi.stubGlobal('HTMLSelectElement', class {});
    return () => vi.unstubAllGlobals();
  });

  it('begins with the engine off on the runway and running in the air', async () => {
    const input = await make();
    input.reset(false); expect(input.controls.off).toBe(true);
    input.reset(true); expect(input.controls.off).toBe(false);
  });
  it('switches the engine off, keeps it off while S is still down, and never starts it with W', async () => {
    const input = await make(), c = input.controls;
    input.reset(true); Object.assign(c, { throttle: 1, burner: true });
    on.keydown({ code: 'KeyS', shiftKey: true, preventDefault() {} }); input.engine();
    for (let i = 0; i < 30; i++) input.update(STEP);
    expect([c.off, c.throttle, c.burner]).toEqual([true, 0, false]);
    on.keyup({ code: 'KeyS' }); on.keydown({ code: 'KeyW', preventDefault() {} }); for (let i = 0; i < 60; i++) input.update(STEP);
    input.full(); input.update(STEP);
    expect([c.off, c.throttle, c.burner]).toEqual([true, 0, false]);
    input.engine(); for (let i = 0; i < 60; i++) input.update(STEP);
    expect(c.off).toBe(false); expect(c.throttle).toBeGreaterThan(0.5);
  });
  it('leaves a dark jet dark, whatever moves the throttle', async () => {
    const input = await make(), c = input.controls;
    input.reset(false); c.throttle = 1; input.update(STEP); input.full(); input.update(STEP);
    expect([c.off, c.dead, c.throttle, c.burner]).toEqual([true, true, 0, false]);
    input.engine(); input.update(STEP); expect([c.off, c.dead]).toEqual([false, false]);
  });
  it('switches it on again at idle', async () => {
    const input = await make(), c = input.controls;
    input.reset(false); input.engine(); input.update(STEP);
    expect([c.off, c.throttle]).toEqual([false, 0]);
  });
  it('goes to full power with the afterburner, then back to full power alone', async () => {
    const input = await make(), c = input.controls;
    input.reset(true); input.full(); input.update(STEP);
    expect([c.throttle, c.burner]).toEqual([1, true]);
    input.full(); input.update(STEP);
    expect([c.throttle, c.burner]).toEqual([1, false]);
  });
  it('is said for fingers too', () => {
    expect(forTouch('The engine is off: press Shift+S to start it')).toBe('The engine is off: tap START ENGINE');
    expect(forTouch('Press Shift+S to start the engine, then hold W until it runs at full power. It stays there when you let go')).not.toMatch(/Shift|W /);
  });
});
