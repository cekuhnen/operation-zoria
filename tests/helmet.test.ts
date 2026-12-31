import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DUEL, Duel } from '../src/sim/duel';
import { STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { LongNight } from '../src/sim/longNight';
import { type Vec3, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { HELMET, Weapons } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
const RAD = Math.PI / 180, H = 4000;
/** A direction this many degrees to the right of the nose. */
const way = (deg: number) => v3(Math.sin(deg * RAD), 0, -Math.cos(deg * RAD));
const jet = () => { const s = createFlight('air'); s.pos = v3(0, H, 0); s.vel = v3(0, 0, -230); return s; };
const at = (deg: number, range = 3000, vel = v3()) => { const d = way(deg); return { pos: v3(d.x * range, H, d.z * range), vel }; };
const settle = (w: Weapons, deg: number, sight: Vec3 | null, seconds = 1.5) => { const s = jet(); w.sight = sight; for (let i = 0; i < seconds / STEP; i++) w.step(s, [at(deg)], 0, STEP); return w; };
const armed = (kind: 'ir' | 'rdr' = 'ir') => { const w = new Weapons(loadout(4)); if (kind === 'rdr') w.hang({ rails: w.stores.rails.map(r => r && 'rdr'), pod: false }); return w; };

describe('the helmet sight', () => {
  it('lets a heat seeker lock on what the pilot looks at', () => {
    expect(settle(armed(), 45, null).locked).toBe(false);
    expect(settle(armed(), 45, way(45)).locked).toBe(true);
    expect(settle(armed(), 45, way(45 - HELMET.look / RAD - 2)).locked).toBe(false);
    expect(settle(armed(), HELMET.aside / RAD + 3, way(HELMET.aside / RAD + 3)).locked).toBe(false);
  });
  it('is not needed near the nose', () => { expect(settle(armed(), 20, null).locked).toBe(true); });
  it('keeps a lock when the pilot looks away, but not beyond its reach', () => {
    const w = settle(armed(), 45, way(45));
    expect(settle(w, 45, null).locked).toBe(true);
    expect(settle(w, 70, null).lock).toBe(0);
  });
  it('does nothing for a radar missile', () => {
    const w = armed('rdr'), t = at(55, 8000);
    w.tracks = [{ ...t, age: 0 } as never]; w.sight = way(55);
    expect(w.kind).toBe('rdr'); expect(w.sees(jet(), t, 0)).toBe(false); expect(w.status(jet(), t, 0)).toBe('TURN');
  });
  it('says LOOK where looking would help, and TURN where it would not', () => {
    const w = armed();
    expect([w.status(jet(), at(45), 0), w.status(jet(), at(80), 0)]).toEqual(['LOOK', 'TURN']);
    w.sight = way(45); expect(w.status(jet(), at(45), 0)).toBe('LOCKING');
  });
  it('tells before the launch whether the missile comes round', () => {
    for (const deg of [30, 40, 50, 58]) for (const range of [600, 1200, 2000, 3000, 4000]) {
      const s = jet(), w = armed(), t = at(deg, range, v3(0, 0, -200));
      w.sight = way(deg); w.lock = 1; w.step(s, [t], 0, 1e-6);
      const said = w.tight; w.lock = 1; w.launch(s, 0);
      let hit = false;
      for (let i = 0; i < 20 / STEP && !hit; i++) { t.pos = v3(t.pos.x, t.pos.y, t.pos.z - 200 * STEP); s.pos.z -= 230 * STEP; hit = w.step(s, [t], 0, STEP).length > 0; }
      expect(said, `${deg} degrees, ${range} m`).toBe(!hit);
    }
  });
});

describe('choosing by looking', () => {
  const field = () => { const m = new Raid(1), s = jet(); m.drones.forEach((d, i) => { d.pos = i < 3 ? at([40, 46, -60][i]).pos : at(170, 9000).pos; }); return { m, s }; };
  it('takes the target nearest to the cross, and then the next one out', () => {
    const { m, s } = field(); m.pick(2);
    expect(m.underCross(s, way(39))).toBe(0); m.pick(0);
    expect(m.underCross(s, way(39))).toBe(1);
    expect(m.underCross(s, way(-55))).toBe(2);
  });
  it('finds a fighter at your height from the views to the side, which look down a little', () => {
    const { m, s } = field(), tilt = 18 * RAD, side = way(-75), down = v3(side.x * Math.cos(tilt), -Math.sin(tilt), side.z * Math.cos(tilt));
    expect(m.underCross(s, down)).toBe(2);
  });
  it('finds nothing in an empty sky', () => { const { m, s } = field(); expect(m.underCross(s, way(110))).toBeNull(); });
});

describe('the helmets of the enemy', () => {
  const aside = (m: Duel) => (m as unknown as { aside: number }).aside;
  it('reach further at higher levels, but never as far as yours', () => {
    const [cadet, pilot, veteran] = (['cadet', 'pilot', 'veteran'] as const).map(l => aside(new Duel(1, loadout(4), l)));
    expect(cadet).toBe(DUEL.missile.cone); expect(pilot).toBeGreaterThan(cadet); expect(veteran).toBeGreaterThan(pilot); expect(veteran).toBeLessThan(HELMET.aside);
  });
  it('leave the long night and the other big battles as they are', () => { useRegion('lapland'); expect(aside(new LongNight(1, loadout(4), 'veteran'))).toBe(DUEL.missile.cone); useRegion('carpathians'); });
});

it('the manual gives the angle that the game uses', () => {
  const words = `up to ${Math.round(HELMET.aside / RAD)} degrees from the nose`;
  expect(readFileSync('src/screens/manual.html', 'utf8')).toContain(words); expect(readFileSync('index.html', 'utf8').split(words)).toHaveLength(3);
});
