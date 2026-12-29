import { describe, expect, it } from 'vitest';
import { KINDS } from '../src/sim/loadout';
import { CLOUD, SKIES, SKY_NAMES, cloudBase, nextSky, usualSky } from '../src/sim/skies';
import { FIELD } from '../src/sim/terrain';
import { lookAt } from '../src/render/sky';
import { airfieldLamps } from '../src/render/terrainMesh';
import { useRegion } from './heights';

describe('skies', () => {
  it('give every mission one, and a campaign all of them', () => {
    for (const kind of KINDS) expect(SKIES).toContain(usualSky({ kind }));
    expect(new Set([1, 2, 3, 4].map(number => usualSky({ kind: 'raid', step: { campaign: 'x', number } })))).toEqual(new Set(SKIES));
    let s = SKIES[0]; const seen = SKIES.map(() => s = nextSky(s)); expect(new Set(seen).size).toBe(SKIES.length);
    for (const k of SKIES) expect(SKY_NAMES[k]).toBeTruthy();
  });
  it('leave room to see the runway below the clouds, without a jump in the haze on the way through', () => {
    for (const r of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) {
      useRegion(r);
      expect(cloudBase() - FIELD.elevation).toBeGreaterThan(300);
      expect(lookAt('cloud', cloudBase() - 1).far).toBeGreaterThan(10000);
      expect(lookAt('cloud', FIELD.elevation + (CLOUD.base + CLOUD.top) / 2).far).toBeLessThan(300);
      expect(lookAt('cloud', FIELD.elevation + CLOUD.top + 1).far).toBeGreaterThan(40000);
      let last = lookAt('cloud', cloudBase() - 1).far;
      for (let y = cloudBase(); y < cloudBase() + CLOUD.edge; y += 2) { const far = lookAt('cloud', y).far; expect(far).toBeLessThanOrEqual(last + 1); last = far; }
    }
  });
  it('light the whole runway', () => {
    useRegion('gotland');
    const l = airfieldLamps(); expect(l.length % 7).toBe(0);
    for (const z of [-1, 1]) expect(Array.from({ length: l.length / 7 }, (_, i) => l[i * 7 + 2] * z).some(v => v > FIELD.halfLength + 700)).toBe(true);
  });
});
