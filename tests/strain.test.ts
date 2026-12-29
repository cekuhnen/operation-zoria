import { beforeAll, describe, expect, it } from 'vitest';
import { type Controls, axes, createFlight, step } from '../src/sim/flight';
import { v3 } from '../src/sim/math';
import { type Bandit, flyTowards } from '../src/sim/bandit';
import { STRAIN, eased, endure, fresh, held, sight } from '../src/sim/strain';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
const under = (g: number, seconds: number, s = fresh()) => { for (let i = 0; i < seconds * 60; i++) endure(s, g, 1 / 60); return s; };
const stick: Controls = { pitch: 1, roll: 0.5, yaw: 0, throttle: 1, burner: true, brake: false, gear: false };

describe('strain', () => {
  it('leaves an ordinary turn alone', () => {
    expect(sight(under(6, 120))).toEqual({ grey: 0, dark: 0, red: 0 });
    expect(sight(under(9, 3))).toEqual({ grey: 0, dark: 0, red: 0 });
  });
  it('takes the colours, then the edges, then everything', () => {
    const five = sight(under(9, 5)), ten = sight(under(9, 10));
    expect(five.grey).toBeGreaterThan(0.05); expect(five.dark).toBeLessThan(0.05);
    expect(ten.dark).toBeGreaterThan(0.4); expect(ten.dark).toBeLessThan(1);
    expect(under(9, 13.5).out).toBe(0);
    expect(under(9, 14.5).out).toBeGreaterThan(0);
  });
  it('gives the sight back when you ease off', () => expect(sight(under(1, 4, under(9, 10))).dark).toBe(0));
  it('lets go of the stick while unconscious and wakes up weak', () => {
    const s = under(9, 14.5);
    expect(held(s, stick)).toMatchObject({ pitch: 0, roll: 0, throttle: 1 });
    under(1, STRAIN.out, s);
    expect(s.out).toBe(0);
    expect(held(s, stick).pitch).toBeLessThan(0.5);
    under(1, 5, s);
    expect(held(s, stick)).toBe(stick);
    expect(sight(s).dark).toBe(0);
  });
  it('reddens when you push, without fainting', () => {
    expect(sight(under(-1, 60)).red).toBe(0);
    expect(sight(under(-2, 4)).red).toBeGreaterThan(0.3);
    const s = under(-2, 30);
    expect(sight(s).red).toBe(1); expect(s.out).toBe(0);
    expect(sight(under(1, 3, s)).red).toBe(0);
  });
  it('can happen in the real jet, pulling and pushing', () => {
    const fly = (pitch: number, speed: number, bank: number, seconds: number) => {
      const s = createFlight('air'), p = fresh(); s.pos.y = 3000; s.vel.z = -speed; s.power = 1;
      s.att = { x: 0, y: 0, z: -Math.sin(bank / 2), w: Math.cos(bank / 2) };
      let grey = 0, dark = 0, red = 0, faint = 0;
      for (let i = 0; i < seconds * 60; i++) {
        step(s, held(p, { ...stick, roll: 0, pitch })); endure(p, s.g, 1 / 60);
        const e = sight(p); grey = Math.max(grey, e.grey); dark = Math.max(dark, e.dark); red = Math.max(red, e.red); if (p.out && !faint) faint = i / 60;
      }
      if (process.env.SHOW) console.log(pitch, speed, 'grey', grey.toFixed(2), 'dark', dark.toFixed(2), 'red', red.toFixed(2), 'faint', faint.toFixed(1), 'g', s.g.toFixed(1), 'v', Math.hypot(s.vel.x, s.vel.y, s.vel.z).toFixed(0), axes(s.att).up.y.toFixed(1));
      return { dark, red };
    };
    expect(fly(1, 280, 1.45, 20).dark).toBeGreaterThan(0.2);
    fly(1, 230, 1.45, 20); fly(1, 330, 1.45, 20); fly(1, 280, 0, 20);
    expect(fly(-1, 250, 0, 5).red).toBeGreaterThan(0.2);
  });
  it('makes an enemy ease off instead of fainting', () => {
    const b = { id: 0, pos: v3(0, 3000, 0), vel: v3(0, 0, -300), up: v3(1, 0, 0), roll: 0, g: 1, throttle: 1, brake: false, reach: 6, gone: '' } as unknown as Bandit;
    let most = 0;
    for (let i = 0; i < 60 * 60; i++) {
      b.vel = v3(b.vel.x * 300 / Math.hypot(b.vel.x, b.vel.y, b.vel.z), 0, b.vel.z * 300 / Math.hypot(b.vel.x, b.vel.y, b.vel.z));
      flyTowards(b, v3(-b.vel.z / 300, 0, b.vel.x / 300), 8.1, 1 / 60);
      most = Math.max(most, b.g);
    }
    expect(most).toBeGreaterThan(7.9);
    expect(b.strain!.out).toBe(0);
    expect(b.g).toBeLessThan(7);
    expect(eased(b.strain!, 5.5)).toBe(5.5);
  });
});
