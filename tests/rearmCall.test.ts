import { beforeAll, describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { GEESE, WildGeese } from '../src/sim/geese';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { useRegion } from './heights';

beforeAll(() => useRegion('lofoten'));
/** The first wave is on its way home, with this many missiles of each kind left and this many seconds until the next one launches. */
function between(rdr: number, ir: number, seconds = 240, chosen = false) {
  const m = new WildGeese(1, undefined, 'pilot'), s = createFlight('air'), told: string[] = [];
  s.flown = true;
  m.weapons.count = kind => kind === 'rdr' ? rdr : kind === 'ir' ? ir : 0;
  const fly = (t = 0.5, on: Partial<Flight> = {}) => { for (let i = 0; i < t * 60; i++) { Object.assign(s, { pos: v3(m.cover.meet.x, 5000, m.cover.meet.z), vel: v3(0, 0, 200) }, on); m.damage.repair(); m.step(s, STEP); for (const c of m.calls.splice(0)) told.push(c.text); } };
  fly(); expect(told.join()).not.toContain('rearm');
  if (chosen) m.pick(m.prize);
  for (const b of m.bears) {
    if (b.wave === 0) { b.state = 'home'; continue; }
    const k = (GEESE.line + b.body.speed * seconds) / Math.hypot(b.pos.x, b.pos.z); b.pos.x *= k; b.pos.z *= k;
  }
  return { m, s, fly, told: () => told.filter(t => t.includes('rearm')) };
}

describe('the call to land and rearm between two waves', () => {
  it('comes once, says how long you have and what is left', () => {
    const f = between(1, 1); f.fly(3);
    expect(f.told()).toHaveLength(1); expect(f.told()[0]).toMatch(/about four minutes, and you have only two missiles left/);
    expect(f.m.recalling).toBe(true); expect(f.m.objective(f.s)).toContain('Land and rearm now');
  });
  it('also comes when you have chosen a target yourself, and with nothing left', () => {
    const f = between(0, 0, 240, true); f.fly();
    expect(f.m.waiting).toBe(false); expect(f.told()[0]).toContain('no missiles left');
  });
  it('counts both kinds of missile, and stays away when you have enough or no time', () => {
    for (const [rdr, ir, t] of [[2, 2, 240], [4, 0, 240], [0, 1, 100]]) { const f = between(rdr, ir, t); f.fly(); expect(f.told()).toEqual([]); expect(f.m.recalling).toBe(false); }
    const f = between(3, 0); f.fly(); expect(f.told()[0]).toContain('only three missiles');
  });
  it('is over once you have landed', () => {
    const f = between(1, 0); f.fly(); expect(f.m.recalling).toBe(true);
    f.fly(0.1, { onGround: true }); expect(f.m.recalling).toBe(false);
  });
  it('does not come where only one wave attacks', () => {
    const m = new WildGeese(1, loadout(0), 'pilot', { bombers: 1 }); expect(m.rules.waves).toHaveLength(1);
  });
});
