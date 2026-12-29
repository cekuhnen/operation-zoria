import { beforeAll, describe, expect, it } from 'vitest';
import { jamText } from '../src/cockpit/cockpit';
import { forTouch } from '../src/input/wording';
import { STEP, createFlight } from '../src/sim/flight';
import { JAMMER } from '../src/sim/groundFire';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import type { Own } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));

/** Hangs in the air in plain sight of the radar, this far from it. */
function watched(distance: number, seed = 1) {
  const m = new Strike(seed, loadout(4, false, 'ag'), 'pilot'), s = createFlight('air'), r = m.sites.find(t => t.radar)!;
  m.prepare(60);
  for (const t of m.sites) t.armed = false;
  const h = distance * 0.7, side = Math.sqrt(distance ** 2 - h ** 2);
  const hold = () => { s.pos = v3(r.pos.x + side, r.pos.y + h, r.pos.z); s.vel = v3(0, 0, 200); };
  hold();
  const run = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) { hold(); m.step(s, STEP); } };
  return { m, s, run, fire: (own?: Own) => (m as unknown as { launchAtYou(p: object, v: object, t: number, o?: Own): void }).launchAtYou(v3(s.pos.x, s.pos.y + 9000, s.pos.z), v3(0, -50, 0), 0, own) };
}

describe('the radar jammer', () => {
  it('slows the aiming of a radar', () => {
    const plain = watched(6000), jam = watched(6000);
    expect(jam.m.jam(jam.s)).toBe('');
    plain.run(3); jam.run(3);
    expect(plain.m.aimed).toBeGreaterThan(0.3);
    expect(jam.m.aimed / plain.m.aimed).toBeCloseTo(JAMMER.slow, 1);
  });
  it('does nothing close to the radar, and says so', () => {
    const plain = watched(2500), jam = watched(2500);
    jam.m.jam(jam.s);
    expect(jam.m.jammer(jam.s).state).toBe('weak');
    plain.run(2); jam.run(2);
    expect(plain.m.aimed).toBeGreaterThan(0.2);
    expect(jam.m.aimed).toBeCloseTo(plain.m.aimed, 5);
  });
  it('throws off about a third of the radar missiles, and no heat seekers', () => {
    const lost = (own?: Own) => { let n = 0; for (let seed = 0; seed < 150; seed++) { const f = watched(6000, seed); f.fire(own); f.m.jam(f.s); f.run(JAMMER.after + 0.5); n += +(f.m.missiles[0].target === -1); } return n / 150; };
    expect(lost({ turn: 225, hurt: 27, heat: true })).toBe(0);
    expect(lost()).toBeGreaterThan(0.24); expect(lost()).toBeLessThan(0.46);
  });
  it('runs, cools down, and is ready again', () => {
    const { m, s, run } = watched(6000);
    m.jam(s);
    expect(m.jam(s)).toMatch(/running: 12 s/);
    run(JAMMER.run + 0.1);
    expect(m.jammer(s).state).toBe('rest'); expect(m.jam(s)).toMatch(/cooling down/);
    run(JAMMER.rest);
    expect(m.jammer(s).state).toBe('ready');
  });
  it('depends on the electrics, and stays off on the ground', () => {
    const { m, s, run } = watched(6000);
    m.jam(s); m.damage.harm('electrics', 1); run(0.1);
    expect(m.damage.state('electrics')).toBe(2);
    expect(m.jammer(s).state).toBe('out'); expect(m.jam(s)).toMatch(/electrics/);
    expect(watched(6000).m.jam(createFlight('runway'))).toMatch(/ground/);
  });
  it('is offered in words that fit the controls', () => {
    const { m, s, run } = watched(6000); run(0.3);
    expect(m.alert(s)).toMatch(/or jam it \(O\)/);
    expect(forTouch(m.alert(s))).toMatch(/or jam it \(JAM\)/);
    expect(jamText({ state: 'on', left: 8.2 })).toBe('JAM ON 9');
  });
});
