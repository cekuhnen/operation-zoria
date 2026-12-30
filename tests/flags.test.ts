import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { F35 } from '../src/render/f35';
import { CROSSES, flag } from '../src/render/flags';
import { Gripen } from '../src/render/gripen';
import { Shape } from '../src/render/shape';
import { home, host } from '../src/sim/nation';
import { FALK, HAUKKA, KALYNA, KORP, YAVIR, nationOf } from '../src/sim/pair';
import { useRegion } from './heights';

const shown = (jet: Gripen | F35) => Object.entries((jet as unknown as { flags: Record<string, THREE.Object3D> }).flags).filter(([, m]) => m.visible).map(([n]) => n);

describe('national flags', () => {
  it.each([['carpathians', 'ukraine'], ['odesa', 'ukraine'], ['border', 'ukraine'], ['lofoten', 'sweden'], ['gotland', 'sweden'], ['baltic', 'sweden'], ['lapland', 'sweden']] as const)('over %s a Gripen is from %s', (place, nation) => {
    useRegion(place);
    expect(home()).toBe(nation); expect(shown(new Gripen())).toEqual([nation]);
  });
  it('changes with the map on a jet that is already there', () => {
    useRegion('odesa'); const jet = new Gripen();
    useRegion('gotland'); jet.wear(home()); expect(shown(jet)).toEqual(['sweden']);
  });
  it('tells the groups apart, also as wrecks, and leaves everybody else to the map', () => {
    for (const [squad, nation] of [[FALK, 'norway'], [HAUKKA, 'finland'], [KORP, 'sweden'], [YAVIR, 'ukraine'], [KALYNA, 'ukraine']] as const) { expect(squad.nation).toBe(nation); for (const i of [0, 1]) expect(nationOf(`${squad.key}${i}`)).toBe(nation); }
    for (const key of ['two', 'ally', 'bear0', 'released1']) expect(nationOf(key)).toBeUndefined();
    const jet = new F35(); jet.wear('norway'); expect(shown(jet)).toEqual(['norway']); jet.wear('finland'); expect(shown(jet)).toEqual(['finland']);
    useRegion('lapland'); expect(host()).toBe('finland'); useRegion('lofoten'); expect(host()).toBe('norway');
  });
  it('are upright, in the right proportions, with the pole side towards the nose', () => {
    for (const [nation, ratio] of [['sweden', 16 / 10], ['norway', 22 / 16], ['finland', 18 / 11]] as const) {
      const b = new Shape(), fin = b.foil([[0, 0, 1], [0, 0, 5]], [[0, 2, 4], [0, 2, 5]], [0.1, 0.05], 0, { up: [1, 0, 0] }), f = new Shape();
      flag(f, fin.top, nation, 3.4, 0.8, 0.4);
      const g = f.mesh().geometry; g.computeBoundingBox(); const { min, max } = g.boundingBox!;
      expect(max.y - min.y).toBeCloseTo(0.4, 3); expect((max.z - min.z) / 0.4).toBeCloseTo(ratio, 2); expect(min.z).toBeCloseTo(3.4, 3);
      const { across } = CROSSES[nation]; expect(across[0]).toBeLessThan(across[across.length - 1]);
    }
  });
});
