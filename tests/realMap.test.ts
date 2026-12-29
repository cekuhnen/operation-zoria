import { existsSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { type MapData, RealMap, box, bridgeRise, buildTown } from '../src/render/realMap';
import { STATION, groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const material = new THREE.MeshLambertMaterial();
const KNOWN = {
  // Town pairs with their true distance in km, a waypoint or town to recognise, and the least size of things
  lofoten: { pairs: [['Svolvær', 'Leknes', 40.7], ['Sortland', 'Stokmarknes', 24]] as const, town: 'Svolvær', houses: 100000, buildings: 3500, rail: 0, wet: 0.01 },
  gotland: { pairs: [['Visby', 'Slite', 31], ['Visby', 'Hemse', 45.5]] as const, town: 'Visby', houses: 45000, buildings: 9000, rail: 0, wet: 0.01 },
  carpathians: { pairs: [['Ivano-Frankivsk', 'Kalush', 27], ['Ivano-Frankivsk', 'Kolomyia', 51.5]] as const, town: 'Ivano-Frankivsk', houses: 900000, buildings: 20000, rail: 20, wet: 0.001 },
  odesa: { pairs: [['Odesa', 'Chornomorsk', 20.8], ['Odesa', 'Bilhorod-Dnistrovskyi', 43.9]] as const, town: 'Odesa', houses: 150000, buildings: 20000, rail: 20, wet: 0.01 },
  baltic: { pairs: [['Rīga', 'Jelgava', 40.6], ['Rīga', 'Sigulda', 51]] as const, town: 'Rīga', houses: 400000, buildings: 30000, rail: 20, wet: 0.01 },
  lapland: { pairs: [['Sodankylä', 'Pelkosenniemi', 52.2]] as const, town: 'Sodankylä', houses: 65000, buildings: 4000, rail: 0, wet: 0.01 },
  border: { pairs: [['Sumy', 'Konotop', 118], ['Sumy', 'Romny', 95]] as const, town: 'Sumy', houses: 250000, buildings: 20000, rail: 20, wet: 0.001 },
};
for (const id of ['lofoten', 'gotland', 'carpathians', 'odesa', 'baltic', 'lapland', 'border'] as const) describe.skipIf(!existsSync(`public/terrain/${id}-map.json`))(id, () => {
  const known = KNOWN[id];
  let data: MapData, map: RealMap;
  beforeAll(() => {
    useRegion(id);
    data = JSON.parse(readFileSync(`public/terrain/${id}-map.json`, 'utf8')) as MapData;
    const b = readFileSync(`public/terrain/${id}-houses.bin`), t = performance.now();
    map = new RealMap(data, new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
    console.log(id, map.count, 'buildings, ready in', (performance.now() - t).toFixed(0), 'ms');
  });
  const place = (name: string) => data.places.find(p => p[0] === name)!;

  it('has the real towns where they belong', () => {
    // The flat map squeezes the far edges by up to 3%, like the terrain under it.
    for (const [a, b, km] of known.pairs) expect(Math.abs(Math.hypot(place(a)[2] - place(b)[2], place(a)[3] - place(b)[3]) / 1000 / km - 1), `${a} to ${b}`).toBeLessThan(0.05);
    expect(map.nearest(data.town.x, data.town.z)).toBe(known.town);
  });
  it('keeps buildings on dry land, and clear of the invented places', () => {
    let wet = 0;
    for (let i = 0; i < map.count; i++) {
      const x = map.x(i), z = map.z(i);
      if (groundHeight(x, z) <= 0) wet++;
      if (Math.abs(x) < 800 && Math.abs(z) < 2700) throw new Error('building on the airfield');
      if ((id === 'carpathians' || id === 'odesa') && Math.abs(x - STATION.x) < 440 && Math.abs(z - STATION.z) < 440) throw new Error('building on the power station');
    }
    expect(map.count).toBeGreaterThan(known.houses);
    expect(wet / map.count).toBeLessThan(known.wet);
  });
  it('lays roads and railways without wild numbers', () => {
    let n = 0;
    for (let tx = -10; tx < 10; tx += 3) for (let tz = -10; tz < 10; tz += 3) for (const lod of [0, 1, 2]) map.fill(tx, tz, lod, 10000 / [64, 32, 16][lod], p => {
      n++;
      if (p.length !== 9 || p.some((v, i) => !Number.isFinite(v) || (i % 3 === 1 ? v < -45 || v > 2200 : v < -2500 || v > 12500))) throw new Error(`bad triangle ${p}`);
    });
    expect(n).toBeGreaterThan(1000);
    expect(map.railways.length).toBeGreaterThanOrEqual(known.rail);
  });
  it('draws the busiest place quickly, and tidies up behind itself', () => {
    const group = new THREE.Group(), at = { x: data.town.x, y: 800, z: data.town.z };
    let t = performance.now();
    map.update(group, material, at, Infinity);
    const load = performance.now() - t, times: number[] = [];
    // Fly 40 km onwards with the budget used in flight
    for (let i = 0; i < 1000; i++) { t = performance.now(); map.update(group, material, { x: at.x, y: 800, z: at.z + i * 40 }, 2); times.push(performance.now() - t); }
    times.sort((a, b) => b - a);
    console.log(id, 'load', load.toFixed(0), 'ms; worst steps', times.slice(0, 5).map(v => v.toFixed(1)).join(' '), 'parts', group.children.length);
    expect(times[20]).toBeLessThan(12);
    map.dispose();
    expect(group.children.length).toBe(0);
  });
  it('builds the detailed town on its real outlines', () => {
    const g = buildTown(data, material), n = (g.children as THREE.Mesh[]).reduce((k, m) => k + m.geometry.getAttribute('position').count / 3, 0), far = (g.children as THREE.Mesh[]).filter(m => m.userData.large).reduce((k, m) => k + m.geometry.getAttribute('position').count / 3, 0);
    console.log(id, 'town', n, 'triangles,', far, 'from far away, in', g.children.length, 'parts');
    expect(data.buildings.length).toBeGreaterThan(known.buildings);
    for (const m of g.children as THREE.Mesh[]) for (const v of m.geometry.getAttribute('position').array) if (!Number.isFinite(v)) throw new Error('bad number');
  });
  it('carries its licence with the data', () => { expect(data.credit).toContain('OpenStreetMap'); expect(data.credit).toContain('ODbL'); });
});
it('measures an outline', () => { const r = box([[0, 0], [0, 20], [8, 20], [8, 0]]); expect([r.w, r.d, r.x, r.z].map(Math.round)).toEqual([4, 10, 4, 10]); });
it('raises long sea bridges for ships and keeps short ones flat', () => { expect(bridgeRise(833)).toBeGreaterThan(25); expect(bridgeRise(60)).toBe(0); });
