import { beforeAll, describe, expect, it } from 'vitest';
import { flies } from '../src/cockpit/contacts';
import { createFlight } from '../src/sim/flight';
import { groundHeight } from '../src/sim/terrain';
import { v3 } from '../src/sim/math';
import { Rescue } from '../src/sim/rescue';
import { useRegion } from './heights';

const AIR = (t: Parameters<typeof flies>[0]) => flies(t), GROUND = (t: Parameters<typeof flies>[0]) => !flies(t);

describe('Q keeps to the open radar page', () => {
  beforeAll(() => useRegion('border'));
  /** Bring them home, with every vehicle found, and the attack helicopters in the air or not yet. */
  const scene = (helicopters: boolean) => {
    const m = new Rescue(1), s = createFlight('air'), n = m.targets.length;
    for (const t of m.targets) m['spotted'].add(t.id);
    if (helicopters) m.flyers.forEach((f, i) => { f.gone = ''; f.pos = v3(i * 300, groundHeight(i * 300, 0) + 60, 0); f.vel = v3(0, 0, 60); });
    /** Everything that Q comes to. */
    const round = () => { const seen = new Set<number>(); for (let i = 0; i < 40; i++) { m.next(s); if (m.selected >= 0) seen.add(m.selected); } return [...seen]; };
    return { m, n, round };
  };
  it('takes only helicopters on AIR, only vehicles on GND, and both on other pages', () => {
    const { m, n, round } = scene(true);
    expect(m.flyers.length).toBeGreaterThan(0);
    m.pick(0); m.only = AIR;
    const air = round().filter(i => i !== 0);
    expect(air.length).toBe(m.flyers.length); expect(air.every(i => i >= n)).toBe(true); expect(m.selected).toBeGreaterThanOrEqual(n);
    m.only = GROUND; m.next(createFlight('air'));
    const ground = round();
    expect(ground.length).toBeGreaterThan(1); expect(ground.every(i => i < n)).toBe(true);
    m.only = null;
    const all = round();
    expect(all.some(i => i < n) && all.some(i => i >= n)).toBe(true);
  });
  it('chooses no ground troops on AIR while nothing flies, and knows that they are on the other page', () => {
    const { m, round } = scene(false);
    m.selected = -1; m.only = AIR;
    expect(m.elsewhere).toBe(true); expect(round()).toEqual([]);
    m.only = GROUND; expect(m.elsewhere).toBe(false);
  });
});
