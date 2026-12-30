import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CruiseModel, DroneModel, piecesOf } from '../src/render/arms';
import { Debris } from '../src/render/debris';
import { type Breakup, type Chunk, lean, strewn, thrown, tornOff } from '../src/sim/breakup';
import { STEP, axes, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { type Vec3, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { groundHeight } from '../src/sim/terrain';
import { Unit } from '../src/sim/unmanned';
import type { Wreck } from '../src/sim/wreck';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
type Open = { wreck(key: string, kind: Wreck['kind'], frame: Unit, f: { pos: Vec3; vel: Vec3 }, how: 'blast' | 'break' | 'engine' | 'guidance', size: number): void };
const above = (h: number) => v3(3000, groundHeight(3000, 9000) + h, 9000);
/** A drone that lost this part to this weapon, and everything that came off it until it lay on the ground. */
function shoot(how: Parameters<Open['wreck']>[4], part: Parameters<Unit['harm']>[0] | null, by: 'gun' | 'missile' = 'gun', height = 200, kind: 'drone' | 'cruise' = 'drone') {
  const m = new Raid(3, loadout(4), 'pilot'), f = new Unit(kind), seen = new Set<Breakup>(), s = createFlight('air'); s.pos.y = 3000;
  if (part) f.harm(part, 1); f.credit = by;
  (m as unknown as Open).wreck('x', kind, f, { pos: above(height), vel: v3(0, 0, kind === 'cruise' ? -195 : -50) }, how, 14);
  const wreck = m.wrecks[0]; let loops = 0;
  for (let i = 0; i < 40 * 60 && (m.breakups.length || m.wrecks.length); i++) { for (const b of m.breakups) seen.add(b); m.step(s, STEP); if (wreck && !wreck.down && axes(wreck.att).up.y < -0.5) loops++; }
  return { m, wreck, all: [...seen], loops };
}

describe('a drone that is shot down', () => {
  it('loses the wing the rounds cut off, and rolls towards that side', () => {
    for (const side of ['left', 'right'] as const) {
      const { wreck, all } = shoot('break', side);
      expect(all[0]).toMatchObject({ how: 'air' }); expect(all[0].chunks.sort()).toEqual([side, `${side}fin`].sort());
      expect(Math.sign(wreck.bank)).toBe(side === 'left' ? -1 : 1);
    }
  });
  it('breaks in two when rounds go through its body, and then goes head over heels', () => {
    const { wreck, all, loops } = shoot('break', 'fuselage');
    expect(all[0].chunks.sort()).toEqual(['engine', 'prop']); expect(Math.abs(wreck.turned!)).toBeGreaterThan(6); expect(loops).toBeGreaterThan(20);
  });
  it('loses more to a missile than to the cannon', () => {
    const f = new Unit('drone'); f.harm('fuselage', 1);
    for (let k = 0; k < 20; k++) expect(tornOff('drone', f, 'break', 'missile', k / 20).length).toBeGreaterThan(tornOff('drone', f, 'break', 'gun', k / 20).length);
  });
  it('throws the rest out of the place where it hits the ground, each piece once', () => {
    for (const [how, part] of [['engine', 'engine'], ['guidance', 'electrics'], ['break', 'left']] as const) {
      const { all, m } = shoot(how, part), last = all.at(-1)!;
      expect(all.map(b => b.how), how).toEqual(['air', 'ground']); expect(last.pos.y).toBeCloseTo(groundHeight(last.pos.x, last.pos.z), 3);
      const chunks = all.flatMap(b => b.chunks); expect(new Set(chunks).size).toBe(chunks.length); expect(chunks.sort()).toEqual(thrown('drone').filter(c => c !== 'body').sort());
      expect(m.scars.some(s => s.of === 'drone')).toBe(true);
    }
  });
  it('comes apart in the fireball when its warhead goes off', () => {
    const { all, wreck } = shoot('blast', 'warhead', 'missile'); expect(wreck).toBeUndefined(); expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ how: 'blast', hot: true });
  });
  it('has no propeller to lose if it is a jet, and leans to neither side with both wings gone', () => {
    const f = new Unit('jet'); f.harm('engine', 1); expect(tornOff('jet', f, 'engine', 'gun', 0)).toEqual([]);
    expect(strewn('jet', ['left'])).not.toContain('left'); expect(lean(['left', 'right'])).toBe(0);
  });
});

describe('a cruise missile that is shot down', () => {
  it('loses the wing that was hit, but not its tail', () => {
    const { wreck, all } = shoot('break', 'right', 'gun', 200, 'cruise'); expect(all[0].chunks).toEqual(['right']); expect(wreck.bank).toBeGreaterThan(0); expect(wreck.turned).toBeUndefined();
  });
  it('breaks in two when its body gives way, and goes head over heels', () => {
    const { wreck, all } = shoot('break', 'fuselage', 'gun', 400, 'cruise'); expect(all[0].chunks.sort()).toEqual(['engine', 'leftfin', 'rightfin', 'tail']); expect(Math.abs(wreck.turned!)).toBeGreaterThan(3);
  });
  it('loses the pod when its engine is hit, and flies on without going over', () => {
    const { wreck, all } = shoot('engine', 'engine', 'gun', 200, 'cruise'); expect(all[0].chunks).toEqual(['engine']); expect(wreck.turned).toBeUndefined();
  });
  it('leaves each piece once, by cannon, missile or its own warhead', () => {
    for (const [how, part, by] of [['break', 'left', 'gun'], ['break', 'fuselage', 'missile'], ['guidance', 'tail', 'gun'], ['engine', 'engine', 'gun']] as const) {
      const chunks = shoot(how, part, by, 200, 'cruise').all.flatMap(b => b.chunks); expect(chunks.sort(), how).toEqual(thrown('cruise').filter(c => c !== 'body').sort());
    }
    expect(shoot('blast', 'warhead', 'missile', 200, 'cruise').all).toMatchObject([{ how: 'blast', kind: 'cruise' }]);
  });
  it('is cut into real parts of its own model', () => {
    const c = piecesOf('cruise'), at = (k: Chunk) => c.get(k)!.mid; expect([...c.keys()].sort()).toEqual(['nose', ...thrown('cruise')].sort());
    expect(at('left').x).toBeLessThan(-0.8); expect(at('rightfin').x).toBeGreaterThan(0.4); expect(at('nose').z).toBeLessThan(-2); expect(at('tail').z).toBeGreaterThan(2); expect(at('engine').y).toBeLessThan(-0.4);
    for (const s of ['left', 'leftfin'] as const) expect(c.get(s)!.thin).toBeLessThan(0.15);
    const m = new CruiseModel(); m.tear(['tail', 'leftfin']); expect(m.group.children.filter(q => q.visible).length).toBe(6); m.tear(); expect(m.group.children.filter(q => q.visible).length).toBe(1);
  });
});

describe('its pieces', () => {
  it('are the whole drone, cut up', () => {
    for (const what of ['drone', 'decoy', 'jet'] as const) {
      const cuts = piecesOf(what), want: Chunk[] = ['nose', ...thrown(what)];
      expect([...cuts.keys()].sort()).toEqual(want.sort());
      expect(cuts.get('left')!.mid.x).toBeLessThan(-0.4); expect(cuts.get('right')!.mid.x).toBeGreaterThan(0.4); expect(cuts.get('nose')!.mid.z).toBeLessThan(-0.8);
      expect(cuts.get('left')!.size).toBeGreaterThan(1); for (const c of cuts.values()) expect(c.size).toBeLessThan(3);
    }
  });
  it('are hidden on the drone once they are gone, also when the same model shows another one', () => {
    const d = new DroneModel(), shown = () => d.group.children.filter(c => c.visible).length;
    d.tear(); expect(shown()).toBe(2); d.tear(['left', 'leftfin']); expect(shown()).toBe(6); d.tear(['engine', 'prop']); expect(shown()).toBe(6); d.tear(); expect(shown()).toBe(2);
  });
  it('fly on, bounce and come to rest on the ground, and are gone in another flight', () => {
    const d = new Debris(), pos = above(120), eye = new Vector3(pos.x, pos.y, pos.z + 300), b: Breakup = { id: 9, kind: 'drone', pos, vel: v3(0, 0, -50), att: new Quaternion(), age: 0, how: 'blast', chunks: thrown('drone'), hot: true, scraps: 20 };
    let time = 5; d.crumble(b, time, eye); d.crumble(b, time, eye); expect(d.pieces).toEqual({ flying: 7, lying: 0 }); expect(d.count.small).toBe(20);
    let puffs = 0;
    for (let i = 0; i < 40 * 60; i++) { d.update(time += STEP, eye); if (i % 20 === 0) d.smoke((...p) => { puffs++; expect(p.every(Number.isFinite)).toBe(true); }, eye, time); }
    expect(d.pieces).toEqual({ flying: 0, lying: 7 }); expect(puffs).toBeGreaterThan(100);
    for (const m of d.group.children.slice(1)) { const y = m.position.y + eye.y, g = groundHeight(m.position.x + eye.x, m.position.z + eye.z); expect(y - g).toBeGreaterThanOrEqual(-0.01); expect(y - g).toBeLessThan(1); }
    d.update(1, eye); expect(d.pieces).toEqual({ flying: 0, lying: 0 });
  });
  it('are never more than the picture can carry', () => {
    const d = new Debris(), eye = new Vector3();
    for (let id = 0; id < 30; id++) d.crumble({ id, kind: 'drone', pos: above(50), vel: v3(), att: new Quaternion(), age: 0, how: 'blast', chunks: thrown('drone'), hot: false, scraps: 0 }, 1, eye);
    expect(d.pieces.flying).toBeLessThanOrEqual(90);
  });
});
