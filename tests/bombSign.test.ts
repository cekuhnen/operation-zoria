import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { type Store, loadout } from '../src/sim/loadout';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { SEEKERS, Weapons, bombFall } from '../src/sim/weapons';
import { useRegion } from './heights';

const still = v3();
/** Fly level and straight over a target on the ground, and look at the sign all the way. A bomb is dropped every `every` metres that show DROP or TOO CLOSE. */
function pass(kind: Store, height: number, speed: number, every = 60) {
  const ground = groundHeight(0, 0), t = { pos: v3(0, ground + 1, 0), vel: still, is: 'ground' as const };
  const s = createFlight('air'), seen: { word: string; range: number; miss: number }[] = [];
  s.att = fromHeadingPitch(0, 0); s.vel = v3(0, 0, -speed);
  const w = new Weapons(loadout(4, false, kind)); w.kind = kind;
  let next = Infinity;
  for (let z = 14000; z > 0; z -= speed * STEP) {
    s.pos = v3(0, ground + height, z);
    w.step(s, [t], 0, STEP);
    const word = w.status(s, t, 0);
    if (word !== 'DROP' && word !== 'TOO CLOSE' || z > next) continue;
    next = z - every;
    // One bomb alone, flown by the real thing.
    const one = new Weapons(loadout(4, false, kind)); one.kind = kind; one.lock = 1; one.launch(s, 0);
    let miss = Infinity;
    for (let i = 0; i < 120 / STEP && one.flying.length; i++) for (const h of one.step(s, [t], 0, STEP)) if ((h.part ?? 1) === 1) miss = 0;
    seen.push({ word, range: z, miss });
  }
  return seen;
}

describe('the sign for a guided bomb', () => {
  beforeAll(() => useRegion('carpathians'));

  for (const kind of ['gbu', 'sdb'] as const) for (const height of [600, 1000, 1500, 2500, 4000]) for (const speed of [130, 168, 230, 280]) {
    // So low and so fast it is over before the weapon is ready.
    if (height === 600 && speed === 280) continue;
    it(`shows DROP only while the bomb hits, and TOO CLOSE after that: ${kind} from ${height} m at ${speed} m/s`, () => {
      const all = pass(kind, height, speed), what = `${speed} m/s`, words = all.map(o => o.word);
      expect(words[0], what).toBe('DROP');
      expect(all.filter(o => o.word === 'DROP' && o.miss), what).toEqual([]);
      expect(words.at(-1), what).toBe('TOO CLOSE');
      // It changes once and does not flicker.
      expect(words.filter((o, i) => i && o !== words[i - 1]).length, what).toBe(1);
    });
  }
  it('knows short and long', () => {
    const g = groundHeight(0, 0), t = { pos: v3(0, g + 1, 0), vel: still }, from = (z: number, h = 1000) => bombFall({ pos: v3(0, g + h, z), vel: v3(0, 0, -280) }, t, SEEKERS.gbu);
    expect([from(3000), from(1700), from(600)]).toEqual(['TOO FAR', 'HIT', 'TOO CLOSE']);
  });
  it('tells the pilot, on the display and at the launch key', () => {
    const m = new Strike(3, loadout(4, false, 'gbu'), 'cadet'), s = createFlight('air'), i = m.sites.findIndex(t => t.what === 'launcher'), t = m.sites[i];
    m.sites.forEach(x => { if (x !== t) x.gone = true; });
    m.pick(i); m.weapons.kind = 'gbu';
    s.att = fromHeadingPitch(0, 0); s.vel = v3(0, 0, -280); s.pos = v3(t.pos.x, t.pos.y + 1000, t.pos.z + 900);
    m.step(s, STEP);
    expect([m.weapons.close, m.weapons.locked]).toEqual([true, false]);
    expect(m.launch(s)).toMatch(/too close/); expect(m.weapons.flying).toEqual([]);
  });
});
