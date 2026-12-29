import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { type Store, loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { RadarHunt } from '../src/sim/radarHunt';
import type { Missile } from '../src/sim/weapons';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

/** A bomb comes down this many metres from the middle of a radar. What are you told, and was the radar hit? */
function drop(kind: Store, metres: number, more: Partial<Missile> = {}) {
  useRegion('carpathians');
  const m = new RadarHunt(1, loadout(4, false, 'ag'), 'pilot'), u = m.units[0], s = createFlight('air');
  s.pos = v3(60000, 6000, -60000);
  m.news = '';
  const x = u.pos.x + metres, z = u.pos.z;
  m.weapons.flying.push({ id: 1, age: 20, target: u.id, spent: false, kind, trail: [], pos: v3(x, groundHeight(x, z) - 1, z), vel: v3(0, -200, 0), ...more });
  const told: string[] = [];
  for (let i = 0; i < 5; i++) { m.step(s, STEP); if (m.news) { told.push(m.news); m.news = ''; } }
  return { told, hurt: u.gone || u.frame.condition('fuselage') < 1 };
}
const missed = (told: string[]) => told.filter(t => t.startsWith('Bomb missed'));

describe('a bomb that misses', () => {
  it('says by how many metres, from the edge of the target, and only once', () => {
    for (const kind of ['sdb', 'gbu', 'mk'] as const) expect(drop(kind, 100), kind).toEqual({ told: ['Bomb missed by 94 m'], hurt: false });
  });
  it('is not reported when it hurts the target', () => {
    const r = drop('gbu', 20);
    expect(r.hurt).toBe(true); expect(missed(r.told)).toEqual([]);
  });
  it('is not reported when somebody else dropped it, or when a plain bomb was meant for something else', () => {
    for (const more of [{ wing: true }, { pair: true }, { far: true as const }, { target: -1 }]) expect(missed(drop('gbu', 100, more).told)).toEqual([]);
    expect(missed(drop('mk', 900).told)).toEqual([]);
    expect(missed(drop('gbu', 900).told)).toEqual(['Bomb missed by 894 m']);
  });
});
