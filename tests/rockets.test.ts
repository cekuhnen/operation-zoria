import { describe, expect, it } from 'vitest';
import { Boats } from '../src/sim/boats';
import { Column } from '../src/sim/column';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { type Kind, PRESETS } from '../src/sim/loadout';
import { type Vec3, fromHeadingPitch, len, norm, scale, v3 } from '../src/sim/math';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { ROCKETS, type Target, Weapons, rocketMark } from '../src/sim/weapons';
import { solid, spread } from '../src/render/streaks';
import { useRegion } from './heights';

const load = (kind: Kind, name = 'Rockets') => ({ rails: [...PRESETS[kind]!.find(p => p.name === name)!.rails], pod: false });
/** In a dive of `deg` degrees at a place on the ground, `dist` metres away from it. */
function dive(at: Vec3, dist: number, deg = 15): Flight {
  const s = createFlight('air'), a = deg / 57.3;
  s.pos = v3(at.x, at.y + dist * Math.sin(a), at.z + dist * Math.cos(a));
  s.att = fromHeadingPitch(0, -a);
  s.vel = scale(norm(v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z)), 230);
  return s;
}
/** Lift the nose until the cross covers the place. */
function aimed(at: Vec3, dist: number) {
  const s = dive(at, dist);
  for (let i = 0; i < 200; i++) {
    const m = rocketMark(s);
    if (m && m.z <= at.z) break;
    const a = Math.asin(s.vel.y / 230) + 0.0005;
    s.vel = v3(0, 230 * Math.sin(a), -230 * Math.cos(a)); s.att = fromHeadingPitch(0, a);
  }
  return s;
}
const pods = () => new Weapons({ rails: [null, null, 'ffar', 'ffar', null, null, null, null], pod: false }, undefined, 'ffar');
const run = (w: Weapons, s: Flight, targets: (Target | null)[], seconds: number) => { const hits = []; for (let i = 0; i < seconds * 60; i++) { s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y + s.vel.y * STEP, s.pos.z + s.vel.z * STEP); hits.push(...w.step(s, targets, 0, STEP)); } return hits; };

describe('rockets', () => {
  it('strike close to the cross', () => {
    useRegion('gotland');
    const at = v3(0, groundHeight(0, 0), 0), s = aimed(at, 1500), w = pods(), mark = rocketMark(s)!;
    w.launch(s, -1); const q = w.flying[0];
    for (let i = 0; i < 600 && !q.spent; i++) w.step(s, [], -1, STEP);
    expect(Math.hypot(q.pos.x - mark.x, q.pos.z - mark.z)).toBeLessThan(45);
    expect(Math.abs(q.pos.x - mark.x)).toBeLessThan(12);
    expect(q.age).toBeCloseTo(mark.time, 0);
  });
  it('need no lock, come one for a tap and in a stream while held, and take turns left and right', () => {
    useRegion('gotland');
    const s = createFlight('air'), w = pods();
    s.pos = v3(0, 3000, 0); s.vel = v3(0, 0, -230);
    expect(w.launch(s, -1)).toBe(true); run(w, s, [], 1);
    expect(w.count('ffar')).toBe(37);
    w.salvo = true; w.launch(s, -1); run(w, s, [], 1);
    expect(38 - w.count('ffar')).toBeGreaterThanOrEqual(ROCKETS.perSecond); expect(38 - w.count('ffar')).toBeLessThanOrEqual(ROCKETS.perSecond + 3);
    expect(Math.abs(w.onRail(2) - w.onRail(3))).toBeLessThanOrEqual(1);
    w.salvo = false; const left = w.count('ffar'); run(w, s, [], 1); expect(w.count('ffar')).toBe(left);
    w.salvo = true; w.launch(s, -1); run(w, s, [], 5);
    expect(w.count('ffar')).toBe(0); expect(w.empty).toBe(true); expect(w.launch(s, -1)).toBe(false);
    expect(w.used).toEqual({ rounds: 0, missiles: 0, rockets: 38 });
  });
  it('leave from both sides in turn, even while practice keeps every pod full', () => {
    const s = createFlight('air'); s.pos = v3(0, 3000, 0);
    const sides = (rails: Weapons['rails'], full: boolean) => {
      const w = new Weapons({ rails, pod: false }, undefined, 'ffar'), out: number[] = [];
      for (let i = 0; i < 8; i++) { if (full) w.refill(); w.launch(s, -1); out.push(Math.round(w.flying.at(-1)!.pos.x * 100) / 100); }
      return out;
    };
    for (const full of [true, false]) {
      expect(sides([null, null, 'ffar', 'ffar', null, null, null, null], full)).toEqual([-1.95, 1.95, -1.95, 1.95, -1.95, 1.95, -1.95, 1.95]);
      expect(sides([null, null, 'ffar', 'ffar', 'ffar', 'ffar', null, null], full)).toEqual([-1.95, 1.95, -3.05, 3.05, -1.95, 1.95, -3.05, 3.05]);
    }
    expect(sides([null, null, null, 'ffar', null, null, null, null], true)).toEqual(Array(8).fill(1.95));
  });
  it('fly flat and leave smoke for the first two kilometres', () => {
    useRegion('gotland');
    const s = createFlight('air'), w = pods(); s.pos = v3(0, 3000, 0); s.vel = v3(0, 0, -230);
    w.launch(s, -1); const q = w.flying[0], from = { ...q.pos };
    while (from.z - q.pos.z < 1500) w.step(s, [], -1, STEP);
    expect(from.y - q.pos.y).toBeLessThan(25);
    while (from.z - q.pos.z < 2000) w.step(s, [], -1, STEP);
    expect(from.z - q.trail.at(-1)!.pos.z).toBeGreaterThan(1750); expect(q.trail[0].pos).toEqual(from);
  });
  it('trail smoke that is narrow at first, spreads to metres and fades before it is gone', () => {
    expect(spread(0) * 2).toBeLessThan(0.8); expect(spread(1) * 2).toBeGreaterThan(1.8); expect(spread(4) * 2).toBeGreaterThan(spread(1) * 2);
    expect(solid(1)).toBeGreaterThan(0.7); expect(solid(ROCKETS.smoke)).toBe(0);
    const s = createFlight('air'), w = pods(); s.pos = v3(0, 3000, 0); s.vel = v3(0, 0, -230);
    w.launch(s, -1); run(w, s, [], 2);
    const t = w.flying[0].trail; for (let i = 1; i < t.length; i++) expect(t[i].far! - t[i - 1].far!).toBeCloseTo(len(v3(t[i].pos.x - t[i - 1].pos.x, t[i].pos.y - t[i - 1].pos.y, t[i].pos.z - t[i - 1].pos.z)), 3);
  });
  it('holding the key after another weapon fires no rockets', () => {
    const w = pods(), s = createFlight('air'); s.pos = v3(0, 3000, 0);
    w.salvo = true; run(w, s, [], 1); expect(w.count('ffar')).toBe(38);
  });
  it('leave the jet lighter', () => { const w = pods(), s = createFlight('air'); s.pos = v3(0, 3000, 0); const kg = w.burden.kg; w.launch(s, -1); expect(kg - w.burden.kg).toBeCloseTo(10.5); });

  /** Rockets that have to strike before it is gone, one pass after another. */
  const strike = (what: string, sea = false) => {
    useRegion(sea ? 'gotland' : 'carpathians');
    const m = new Strike(3, { rails: [null, null, 'ffar', 'ffar', 'ffar', 'ffar', null, null], pod: false }, 'cadet', {}, sea), t = m.sites.find(x => x.what === what)!;
    m.sites.forEach(x => { if (x !== t) x.gone = true; });
    let n = 0; while (!t.gone && n < 200) { n++; (m as any).wound({ target: t.id, by: 'missile', kind: 'ffar', pos: t.pos }); }
    return n;
  };
  it('take a few for a vehicle, more for a depot, many for a ship', () => {
    const [launcher, depot, warship] = [strike('launcher'), strike('depot'), strike('warship', true)];
    expect(launcher).toBeGreaterThan(1); expect(launcher).toBeLessThanOrEqual(4);
    expect(depot).toBeGreaterThanOrEqual(launcher); expect(warship).toBeGreaterThan(launcher);
  });
  it('do little to a tank', () => {
    useRegion('gotland');
    const count = (what: string) => { const m = new Column(3, load('column', 'Missiles and rockets'), 'cadet'), v = m.vehicles.find(x => x.what === what)!; let n = 0; while (!v.gone && n < 99) { n++; (m as any).wound({ target: v.id, by: 'missile', kind: 'ffar', pos: v.pos }); } return n; };
    const tank = count('tank'), truck = count('truck');
    expect(truck).toBeLessThanOrEqual(4); expect(tank).toBeGreaterThanOrEqual(truck * 2); expect(tank).toBeLessThan(20);
  });
  it('stop a boat, but not with one', () => {
    useRegion('odesa');
    const m = new Boats(3, load('boats'), 'cadet'), b = m.boats[0]; let n = 0;
    while (!b.gone && n < 99) { n++; (m as any).wound({ target: 0, by: 'missile', kind: 'ffar', pos: b.pos }); }
    expect(n).toBeGreaterThan(1); expect(n).toBeLessThanOrEqual(4); expect(m.log.join()).toMatch(/by rocket/);
  });
  it('a held stream in one dive destroys a launcher', () => {
    useRegion('carpathians');
    const m = new Strike(3, load('strike'), 'cadet'), t = m.sites.find(x => x.what === 'launcher')!;
    m.sites.forEach(x => { if (x !== t) x.gone = true; }); m.selected = t.id;
    const s = aimed(t.pos, 1500), w = m.weapons;
    w.choose('ffar', m.aim); expect(m.launch(s)).toBe(''); w.salvo = true;
    for (let i = 0; i < 60 * 5; i++) { if (i > 90) w.salvo = false; if (i < 90) s.pos = v3(s.pos.x, s.pos.y + s.vel.y * STEP, s.pos.z + s.vel.z * STEP); m.step(s, STEP); }
    expect(len(v3(t.pos.x - s.pos.x, 0, t.pos.z - s.pos.z))).toBeGreaterThan(800);
    expect(t.gone).toBe(true);
  });
});
