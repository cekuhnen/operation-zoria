import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, axes, createFlight, step } from '../src/sim/flight';
import { len, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { loadout } from '../src/sim/loadout';
import { MOST, type Scar, smoulder, thin } from '../src/sim/scars';
import { groundHeight, useLakes } from '../src/sim/terrain';
import { Unit } from '../src/sim/unmanned';
import { type Wreck, fall, wreckOf } from '../src/sim/wreck';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
type Open = { wreck(key: string, kind: Wreck['kind'], frame: Unit, f: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number } }, how: 'blast' | 'break' | 'engine', size: number): void };
const mission = () => new Raid(3, loadout(4), 'pilot');
const run = (m: Raid, seconds: number) => { const s = createFlight('air'); s.pos.y = 3000; for (let i = 0; i < seconds * 60; i++) m.step(s, STEP); };
const above = (h: number) => v3(3000, groundHeight(3000, 9000) + h, 9000);

describe('what stays on the ground', () => {
  it('is a wreck that is still smoking long after the crash', () => {
    const m = mission();
    (m as unknown as Open).wreck('x', 'su35', new Unit('drone'), { pos: above(300), vel: v3(0, 0, -200) }, 'break', 22);
    run(m, 60);
    const w = m.scars.find(s => s.of === 'su35')!;
    expect(w.what).toBe('wreck'); expect(w.pos.y).toBeCloseTo(groundHeight(w.pos.x, w.pos.z), 3);
    expect(smoulder(w)!.heat).toBe(1);
    expect(smoulder({ ...w, age: 1500 })).toMatchObject({ heat: 0 }); expect(smoulder({ ...w, age: 1500 })!.solid).toBeGreaterThan(0.4);
  });
  it('is a wreck too when an aircraft with a crew blows up in the air, but not of a drone', () => {
    const m = mission(), f = { pos: above(300), vel: v3(0, 0, -200) };
    (m as unknown as Open).wreck('a', 'tu95', new Unit('drone'), f, 'blast', 40); (m as unknown as Open).wreck('b', 'drone', new Unit('drone'), f, 'blast', 14);
    expect(m.wrecks.map(w => w.key)).toEqual(['a']);
  });
  it('is a crater where a bomb fell, which stops smoking but stays', () => {
    const m = mission();
    m.weapons.bangs.push({ pos: above(0), size: 42, by: 'mk' }); run(m, 200);
    const c = m.scars.find(s => s.what === 'crater')!;
    expect(c.size).toBeGreaterThan(4); expect(smoulder({ ...c, age: 30 })).not.toBeNull(); expect(smoulder(c)).toBeNull();
  });
  it('is nothing where a bomb fell into a lake or river: that splashes, and land beside it does not', () => {
    useLakes({ at: x => x > 2900 });
    try {
      const m = mission(), dry = v3(2000, groundHeight(2000, 9000), 9000);
      m.weapons.bangs.push({ pos: above(0), size: 42, by: 'mk' }, { pos: above(40), size: 42, by: 'mk' }, { pos: dry, size: 42, by: 'gbu' }); run(m, 0.1);
      expect(m.blasts.map(b => !!b.water)).toEqual([true, false, false]); expect(m.scars.map(s => s.pos.x)).toEqual([2000]);
    } finally { useLakes(null); }
  });
  it('is nothing in the sea, and ice on a lake is not water', () => {
    useRegion('lapland'); useLakes({ at: () => true });
    try {
      const ice = mission(); ice.weapons.bangs.push({ pos: above(0), size: 42, by: 'mk' }); run(ice, 0.1);
      expect(ice.blasts[0].water).toBe(false); expect(ice.scars).toHaveLength(1);
      useRegion('gotland');
      const m = mission(), x = 80000, z = 0; expect(groundHeight(x, z)).toBe(0);
      m.weapons.bangs.push({ pos: v3(x, 0, z), size: 22, by: 'sdb' }); run(m, 0.1);
      expect(m.blasts[0].water).toBe(true); expect(m.scars).toHaveLength(0);
    } finally { useRegion('carpathians'); }
  });
  it('makes room without losing an aircraft', () => {
    const list = Array.from({ length: MOST + 5 }, (_, id): Scar => ({ id, pos: v3(), what: id < 3 ? 'wreck' : 'crater', of: id < 3 ? 'su35' : undefined, size: 5, way: 0, age: 0 }));
    thin(list); expect(list.length).toBe(MOST); expect(list.slice(0, 3).map(s => s.id)).toEqual([0, 1, 2]);
  });
});

it('lets a bomber roll over slowly, not spin like a toy', () => {
  const fastest = (kind: Wreck['kind'], speed: number) => {
    const w = wreckOf({ key: 'x', kind, frame: new Unit('drone'), pos: above(5000), vel: v3(0, 0, -speed), att: { x: 0, y: 0, z: 0, w: 1 }, bank: 0, how: 'break', side: 1, size: 40 });
    let most = 0;
    for (let i = 0; i < 60 * 25; i++) { const a = w.att; fall(w, STEP); const b = w.att; most = Math.max(most, 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w))) / STEP * 57.3); }
    return { most, turned: Math.abs(w.bank) };
  };
  expect(fastest('tu95', 200).most).toBeLessThan(35); expect(fastest('tu95', 200).turned).toBeGreaterThan(Math.PI);
  expect(fastest('su35', 230).most).toBeLessThan(150);
});

it('gives the full 9 G in a steep turn, not only when pulling straight up', () => {
  const s = createFlight('air'); s.pos.y = 3000; s.vel = v3(0, 0, -300);
  let most = 0;
  for (let i = 0; i < 180; i++) {
    const { right, up } = axes(s.att), bank = Math.atan2(-right.y, up.y);
    step(s, { pitch: bank > 1.2 ? 1 : 0, roll: Math.max(-1, Math.min(1, (1.45 - bank) * 2)), yaw: 0, throttle: 1, burner: true, brake: false, gear: false });
    most = Math.max(most, s.g);
  }
  expect(most).toBeGreaterThan(8.6); expect(most).toBeLessThan(9.4); expect(len(s.vel)).toBeGreaterThan(200);
});
