import { Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CruiseModel, DroneModel, piecesOf } from '../src/render/arms';
import { Debris } from '../src/render/debris';
import { type Breakup, type Chunk, beheaded, dice, lean, strewn, tailless, thrown, tornOff } from '../src/sim/breakup';
import { STEP, axes, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { type Vec3, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { groundHeight } from '../src/sim/terrain';
import { Unit } from '../src/sim/unmanned';
import { type Wreck, fall, mannerOf, wreckOf } from '../src/sim/wreck';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
type Open = { wreck(key: string, kind: Wreck['kind'], frame: Unit, f: { pos: Vec3; vel: Vec3 }, how: 'blast' | 'break' | 'engine' | 'guidance', size: number): void };
const above = (h: number) => v3(3000, groundHeight(3000, 9000) + h, 9000);
/** A drone that lost this part to this weapon, and everything that came off it until it lay on the ground. */
function shoot(how: Parameters<Open['wreck']>[4], part: Parameters<Unit['harm']>[0] | null, by: 'gun' | 'missile' = 'gun', height = 200, kind: 'drone' | 'cruise' = 'drone', /** Another one draws other numbers. */ nth = 0) {
  const m = new Raid(3, loadout(4), 'pilot'), f = new Unit(kind), seen = new Set<Breakup>(), s = createFlight('air'); s.pos.y = 3000;
  if (part) f.harm(part, 1); f.credit = by;
  (m as unknown as Open).wreck('x', kind, f, { pos: { ...above(height), x: 3000 + nth }, vel: v3(0, 0, kind === 'cruise' ? -195 : -50) }, how, 14);
  const wreck = m.wrecks[0]; let loops = 0;
  for (let i = 0; i < 40 * 60 && (m.breakups.length || m.wrecks.length); i++) { for (const b of m.breakups) seen.add(b); m.step(s, STEP); if (wreck && !wreck.down && axes(wreck.att).up.y < -0.5) loops++; }
  return { m, wreck, all: [...seen], loops };
}
const MANY = [...Array(40).keys()], sorted = (l: readonly Chunk[]) => [...l].sort().join(' ');
/** Many that were hit in the same way. */
const shots = (...a: [how: Parameters<typeof shoot>[0], part: Parameters<typeof shoot>[1], by?: 'gun' | 'missile', height?: number, kind?: 'drone' | 'cruise']) => MANY.map(n => shoot(a[0], a[1], a[2], a[3], a[4], n));

describe('a drone that is shot down', () => {
  it('loses the wing the rounds cut off, and rolls towards that side', () => {
    for (const side of ['left', 'right'] as const) {
      const all = shots('break', side), first = all.map(s => s.all[0]);
      for (const b of first) { expect(b.how).toBe('air'); expect(b.chunks).toEqual(expect.arrayContaining([side, `${side}fin`])); }
      // Mostly it is only the wing.
      expect(first.filter(b => b.chunks.length === 2).length).toBeGreaterThan(20);
      for (const s of all) if (s.wreck.torn!.length === 2) expect(Math.sign(s.wreck.bank)).toBe(side === 'left' ? -1 : 1);
    }
  });
  it('breaks in two when rounds go through its body, at the engine or at the neck', () => {
    const all = shots('break', 'fuselage', 'gun', 300), neck = all.filter(s => beheaded(s.all[0].chunks)), back = all.filter(s => sorted(s.all[0].chunks) === 'engine prop');
    expect(neck.length).toBeGreaterThan(3); expect(back.length).toBeGreaterThan(12);
    // Without its engine it goes head over heels, or spins flat. A nose on its own falls straight.
    const over = back.filter(s => !s.wreck.manner!.flat && s.wreck.pops === undefined); expect(over.length).toBeGreaterThan(8);
    for (const s of over) { expect(Math.abs(s.wreck.turned!)).toBeGreaterThan(6); expect(s.loops).toBeGreaterThan(20); }
    for (const s of neck) { expect(tailless('drone', s.wreck.torn!)).toBe(false); expect(s.wreck.turned).toBeUndefined(); expect(s.m.scars.filter(q => q.of).every(q => q.bare)).toBe(true); }
  });
  it('loses more to a missile than to the cannon', () => {
    const f = new Unit('drone'); f.harm('fuselage', 1);
    const mean = (by: 'gun' | 'missile') => MANY.reduce((n, k) => n + tornOff('drone', f, 'break', by, dice(k, 7)).length, 0) / MANY.length;
    expect(mean('missile')).toBeGreaterThan(mean('gun') + 0.7);
  });
  it('throws the rest out of the place where it hits the ground, each piece once', () => {
    for (const [how, part] of [['engine', 'engine'], ['guidance', 'electrics'], ['break', 'left']] as const) {
      for (const { all, m, wreck } of shots(how, part)) {
      const last = all.at(-1)!, hows = all.map(b => b.how), chunks = all.flatMap(b => b.chunks);
      expect(new Set(chunks).size).toBe(chunks.length);
      if (wreck.pops !== undefined && last.how === 'blast') { expect(sorted(chunks)).toBe(sorted(thrown('drone'))); expect(m.scars.some(s => s.of === 'drone')).toBe(false); continue; }
      expect(hows[0], how).toBe('air'); expect(hows.at(-1), how).toBe('ground'); expect(hows.slice(0, -1).every(h => h === 'air')).toBe(true); expect(last.pos.y).toBeCloseTo(groundHeight(last.pos.x, last.pos.z), 3);
      expect(sorted(chunks.filter(c => c !== 'body'))).toBe(sorted(thrown('drone').filter(c => c !== 'body')));
      expect(m.scars.some(s => s.of === 'drone')).toBe(true);
      }
    }
  });
  it('comes apart in the fireball when its warhead goes off', () => {
    const { all, wreck } = shoot('blast', 'warhead', 'missile'); expect(wreck).toBeUndefined(); expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ how: 'blast', hot: true });
  });
  it('has no propeller to lose if it is a jet, and leans to neither side with both wings gone', () => {
    const f = new Unit('jet'); f.harm('engine', 1); for (const k of MANY) expect(tornOff('jet', f, 'engine', 'gun', dice(k, 1))).not.toContain('prop');
    expect(strewn('jet', ['left'])).not.toContain('left'); expect(lean(['left', 'right'])).toBe(0);
  });
});

describe('a cruise missile that is shot down', () => {
  it('loses the wing that was hit, but not its tail', () => {
    const all = shots('break', 'right', 'gun', 200, 'cruise'), only = all.filter(s => sorted(s.wreck.torn!) === 'right');
    expect(all.every(s => s.all[0].chunks.includes('right'))).toBe(true); expect(only.length).toBeGreaterThan(5);
    for (const { wreck } of only) { expect(wreck.bank).toBeGreaterThan(0); if (!wreck.manner!.flat) expect(wreck.turned).toBeUndefined(); }
  });
  it('breaks in two when its body gives way, and goes head over heels', () => {
    const all = shots('break', 'fuselage', 'gun', 400, 'cruise').filter(s => sorted(s.all[0].chunks) === 'engine leftfin rightfin tail' && s.wreck.pops === undefined && !s.wreck.manner!.flat);
    expect(all.length).toBeGreaterThan(8); for (const { wreck } of all) expect(Math.abs(wreck.turned!)).toBeGreaterThan(2);
  });
  it('loses the pod when its engine is hit, and flies on without going over', () => {
    const { wreck, all } = shoot('engine', 'engine', 'gun', 200, 'cruise'); expect(all[0].chunks).toEqual(['engine']); expect(wreck.turned).toBeUndefined();
  });
  it('leaves each piece once, by cannon, missile or its own warhead', () => {
    for (const [how, part, by] of [['break', 'left', 'gun'], ['break', 'fuselage', 'missile'], ['guidance', 'tail', 'gun'], ['engine', 'engine', 'gun']] as const) {
      for (const s of shots(how, part, by, 200, 'cruise')) { const chunks = s.all.flatMap(b => b.chunks); expect(new Set(chunks).size).toBe(chunks.length); expect(sorted(chunks.filter(c => c !== 'body')), how).toBe(sorted(thrown('cruise').filter(c => c !== 'body'))); }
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

describe('two that were hit in the same way', () => {
  it('come apart, fall and crash differently', () => {
    for (const kind of ['drone', 'cruise'] as const) for (const [how, part, by, least] of [['break', 'fuselage', 'gun', 3], ['break', 'fuselage', 'missile', 5], ['break', 'left', 'gun', 3], ['guidance', 'electrics', 'gun', 4]] as const) {
      const all = shots(how, part, by, 300, kind), name = `${kind} ${how} ${part} ${by}`, spread = (l: number[]) => Math.max(...l) / Math.min(...l);
      expect(new Set(all.map(s => sorted(s.all[0].chunks))).size, name).toBeGreaterThanOrEqual(least);
      const where = all.map(s => Math.hypot(s.wreck.pos.x - 3000, s.wreck.pos.z - 9000)); expect(Math.max(...where) - Math.min(...where), name).toBeGreaterThan(60);
      expect(spread(all.map(s => s.wreck.time)), name).toBeGreaterThan(1.3); expect(spread(all.map(s => s.wreck.burst!)), name).toBeGreaterThan(1.8);
    }
  });
  it('lose more on the way down now and then, and a few blow up in the air', () => {
    const all = shots('break', 'left', 'gun', 500), later = all.filter(s => s.all.filter(b => b.how === 'air').length > 1), popped = [...all, ...shots('break', 'fuselage', 'missile', 500)].filter(s => s.all.at(-1)!.how === 'blast');
    expect(later.length).toBeGreaterThan(8); expect(later.length).toBeLessThan(35); expect(popped.length).toBeGreaterThan(1); expect(popped.length).toBeLessThan(20);
  });
  it('are scattered differently by their warheads', () => {
    const all = MANY.map(n => shoot('blast', 'warhead', 'missile', 200, 'drone', n).all[0]); expect(new Set(all.map(b => sorted(b.chunks))).size).toBeGreaterThan(10); expect(new Set(all.map(b => b.scraps)).size).toBeGreaterThan(8);
  });
  it('do the same again in the same flight', () => {
    const [a, b] = [0, 1].map(() => shoot('break', 'fuselage', 'missile', 300, 'drone', 5)); expect(b.wreck.pos).toEqual(a.wreck.pos); expect(b.all.map(q => q.chunks)).toEqual(a.all.map(q => q.chunks));
  });
  // A foam decoy without a wing is light, and flutters down more slowly.
  it('never stop in the air, however they fall', () => {
    for (const [kind, speed] of [['drone', 50], ['decoy', 50], ['jet', 100], ['cruise', 195]] as const) for (const how of ['engine', 'guidance', 'break'] as const) for (const torn of [['left'], ['engine', 'tail'], thrown(kind)] as Chunk[][]) for (const k of MANY) {
      const w = wreckOf({ key: 'x', kind, frame: new Unit('drone'), pos: above(200), vel: v3(0, 0, -speed), att: { x: 0, y: 0, z: 0, w: 1 }, bank: 0, how, side: 1, size: 14, torn, manner: mannerOf(how, dice(k, 3)) });
      let slow: number = speed, t = 0; for (; t < 90 && !fall(w, STEP); t += STEP) slow = Math.min(slow, Math.hypot(w.vel.x, w.vel.y, w.vel.z));
      expect(w.down).toBe(true); expect(slow, `${kind} ${how} ${torn} ${k}`).toBeGreaterThan(speed * (kind === 'decoy' ? 0.5 : 0.6));
    }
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
    const d = new Debris(), pos = above(120), eye = new Vector3(pos.x, pos.y, pos.z + 300), b: Breakup = { id: 9, kind: 'drone', pos, vel: v3(0, 0, -50), att: new Quaternion(), age: 0, how: 'blast', chunks: thrown('drone'), hot: true, scraps: 20, force: 1 };
    let time = 5; d.crumble(b, time, eye); d.crumble(b, time, eye); expect(d.pieces).toEqual({ flying: 7, lying: 0 }); expect(d.count.small).toBe(20);
    let puffs = 0;
    for (let i = 0; i < 40 * 60; i++) { d.update(time += STEP, eye); if (i % 20 === 0) d.smoke((...p) => { puffs++; expect(p.every(Number.isFinite)).toBe(true); }, eye, time); }
    expect(d.pieces).toEqual({ flying: 0, lying: 7 }); expect(puffs).toBeGreaterThan(100);
    for (const m of d.group.children.slice(1)) { const y = m.position.y + eye.y, g = groundHeight(m.position.x + eye.x, m.position.z + eye.z); expect(y - g).toBeGreaterThanOrEqual(-0.01); expect(y - g).toBeLessThan(1); }
    d.update(1, eye); expect(d.pieces).toEqual({ flying: 0, lying: 0 });
  });
  it('are never more than the picture can carry', () => {
    const d = new Debris(), eye = new Vector3();
    for (let id = 0; id < 30; id++) d.crumble({ id, kind: 'drone', pos: above(50), vel: v3(), att: new Quaternion(), age: 0, how: 'blast', chunks: thrown('drone'), hot: false, scraps: 0, force: 1 }, 1, eye);
    expect(d.pieces.flying).toBeLessThanOrEqual(90);
  });
});
