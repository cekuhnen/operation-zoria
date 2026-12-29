import { beforeAll, describe, expect, it } from 'vitest';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { BEACHES, SITES, Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { toss } from './tossPilot';

beforeAll(() => useRegion('carpathians'));
const RIDGES = SITES.flatMap((s, i) => s.lane ? [i] : []);
const make = (site: number, seed: number) => new Strike(seed, loadout(4, false, 'ag'), 'veteran', { site });

describe('launch sites behind ridges', () => {
  it('come after the five that campaigns know by number', () => {
    expect(RIDGES).toEqual([5, 6, 7]);
    expect(SITES.slice(0, 5).map(s => s.main.join())).toEqual(['18800,8200', '22600,-7800', '13200,-18400', '-11800,-25400', '-17800,-20400']);
    expect(new Set(Array.from({ length: 60 }, (_, i) => new Strike(i).lane?.at(-1)?.x))).toHaveProperty('size', 4);
    expect(new Strike(1, undefined, 'pilot', { site: 0 }).lane).toBeNull();
  });
  it.each(RIDGES)('site %i has a way in from home that the radar cannot see into, wherever it stands', site => {
    const s = createFlight('air');
    let seen = 0, n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const m = make(site, seed), lane = m.lane!;
      expect([lane[0].x, lane[0].z]).toEqual([0, 0]);
      for (let i = 1; i < lane.length; i++) {
        const a = lane[i - 1], b = lane[i], k = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 200);
        for (let j = 0; j <= k; j++) { const x = a.x + (b.x - a.x) * j / k, z = a.z + (b.z - a.z) * j / k; s.pos = v3(x, groundHeight(x, z) + 100, z); n++; seen += +m.visible(s); }
      }
    }
    expect(seen / n).toBeLessThan(0.005);
  });
  it.each(RIDGES)('site %i has a real ridge between the end of the valley and the launchers', site => {
    const m = make(site, 1), e = m.lane!.at(-1)!, [x, z] = SITES[site].main;
    let top = 0;
    for (let i = 0; i <= 60; i++) top = Math.max(top, groundHeight(e.x + (x - e.x) * i / 60, e.z + (z - e.z) * i / 60));
    expect(top - groundHeight(x, z)).toBeGreaterThan(100);
    expect(Math.hypot(e.x - x, e.z - z)).toBeGreaterThan(3500); expect(Math.hypot(e.x - x, e.z - z)).toBeLessThan(4200);
  });
  it.each(RIDGES)('site %i can be hit over the ridge, with the air defence alive', site => {
    const runs = [1, 2, 3, 4, 5, 6].map(seed => toss({ site, seed, lane: true }));
    expect(runs.filter(r => r.t.gone && !r.s.crashed).length).toBeGreaterThanOrEqual(5);
    for (const r of runs) expect(r.seenBefore).toBeLessThan(2.5);
  });
  it('leave the beaches of the ship strike as evenly spread as before', () => {
    const n = [0, 0, 0, 0, 0];
    for (let seed = 0; seed < 300; seed++) { const b = new Strike(seed, undefined, 'pilot', {}, true).beach!; n[BEACHES.findIndex(q => q.at[0] === b.x && q.at[1] === b.z)]++; }
    for (const k of n) expect(k).toBeGreaterThan(35);
    expect(new Strike(1, undefined, 'pilot', {}, true).lane).toBeNull();
  });
});
