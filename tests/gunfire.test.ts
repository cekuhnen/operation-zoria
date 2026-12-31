import { beforeEach, describe, expect, it } from 'vitest';
import { Airfield } from '../src/sim/airfield';
import { Boats } from '../src/sim/boats';
import { createFlight, type Flight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { type Vec3, fromHeadingPitch, len, v3 } from '../src/sim/math';
import { Range } from '../src/sim/range';
import { hull, meet, turned, unturned } from '../src/sim/solid';
import { Strike } from '../src/sim/strike';
import { STATION, groundHeight } from '../src/sim/terrain';
import { type Target, Weapons, leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

const STEP = 1 / 60;
/** A jet at this distance from a point, pointed so that rounds go there. */
function facing(at: Vec3, from: number, far = 700, up = 220, vel = v3()): Flight {
  const s = createFlight('air'), p = v3(at.x + Math.sin(from) * far, at.y + up, at.z - Math.cos(from) * far);
  s.pos = p; s.onGround = false; s.vel = v3();
  const l = leadDirection(s, { pos: at, vel });
  s.att = fromHeadingPitch(Math.atan2(l.x, -l.z), Math.asin(l.y));
  return s;
}
/** Fire at one point for a while, with nobody shooting back. */
function shoot(m: { weapons: Weapons; step(s: Flight, dt: number): void }, at: () => Vec3, rounds: number, from = 0.6, vel = () => v3()) {
  const w = m.weapons, start = w.used.rounds;
  for (let t = 0; t < 30 && (w.used.rounds - start < rounds || w.bullets.length); t += STEP) { w.trigger = w.used.rounds - start < rounds; m.step(facing(at(), from, 700, 220, vel()), STEP); }
  w.trigger = false;
}
const range = (drill: 'ships' | 'bombs' | 'defence' | 'tanks') => { const s = createFlight('air'), m = new Range(drill, 'pilot', 7); m.place(s); return m; };
const calm = (m: Range) => { for (const t of m.things) { t.radar = false; t.armed = false; } return m; };

describe('the outline of large things', () => {
  it('turns there and back', () => { const p = v3(3, 4, 5), q = unturned(turned(p, 0.7), 0.7); expect(q.x).toBeCloseTo(3); expect(q.z).toBeCloseTo(5); });
  it('stops a path at the wall and says which way the wall faces', () => {
    const m = meet(v3(50, 0, 0), v3(-50, 0, 0), hull('warship', 0, 7))!;
    expect(50 - m.k * 100).toBeCloseTo(7.2); expect(m.normal.x).toBeCloseTo(1);
    expect(meet(v3(50, 60, 0), v3(-50, 60, 0), hull('warship', 0, 7))).toBeNull();
  });
});

describe('cannon rounds at sea', () => {
  beforeEach(() => useRegion('gotland'));
  it.each(['landing', 'warship'] as const)('hit a %s at the bow, the middle and the stern', what => {
    const h = 0.8, long = what === 'landing' ? 40 : 52, up = what === 'landing' ? 6 : 7;
    for (const along of [-long, 0, long]) {
      const t: Target = { pos: v3(40000, up, 9500), vel: v3(), is: 'ship', reach: 13, solid: hull(what, h, up) }, w = new Weapons(loadout(0));
      const at = v3(t.pos.x + Math.sin(h) * along, 3, t.pos.z - Math.cos(h) * along);
      let hits = 0;
      for (let i = 0; i < 150; i++) { w.trigger = i < 40; hits += w.step(facing(at, 2.4), [t], -1, STEP).length; }
      expect(hits / w.used.rounds, `${along}`).toBeGreaterThan(0.9);
      for (const m of w.impacts) expect(Math.hypot(m.pos.x - at.x, m.pos.z - at.z)).toBeLessThan(14);
    }
  });
  it('destroy a small boat, and stop a warship long before they sink it', () => {
    const m = calm(range('ships')), boat = m.things.find(t => t.what === 'boat')!, ship = m.things.find(t => t.what === 'warship')!;
    m.selected = boat.id; shoot(m, () => boat.pos, 40, 0.6, () => boat.vel);
    expect(boat.gone).toBe(true);
    const aft = () => v3(ship.pos.x - Math.sin(ship.heading) * 38, 5, ship.pos.z + Math.cos(ship.heading) * 38);
    shoot(m, aft, 60, ship.heading + 1.4);
    expect(ship.gone).toBe(false);
    expect(ship.frame.state('engine')).toBe(2);
    expect(m.news).toMatch(/dead in the water|Warship/);
    m.weapons.refill(); shoot(m, aft, 120, ship.heading + 1.4); m.weapons.refill(); shoot(m, aft, 120, ship.heading + 1.4);
    expect(ship.gone).toBe(true);
  });
  it('stop a landing ship', () => {
    const m = new Strike(3, loadout(0), 'pilot', {}, true);
    for (const t of m.sites) { t.radar = false; t.armed = false; }
    const t = m.sites.find(q => q.what === 'landing')!;
    shoot(m, () => v3(t.pos.x - Math.sin(t.heading) * 34, 4, t.pos.z + Math.cos(t.heading) * 34), 60, t.heading + 1.4);
    expect(t.adrift).toBe(true); expect(t.gone).toBe(false);
  });
  it('do not go through the ship you protect', () => {
    const m = new Boats(1, loadout(0));
    shoot(m, () => v3(m.ship.pos.x, 6, m.ship.pos.z), 10);
    expect(m.news).toMatch(/Cease fire/);
  });
});

describe('cannon rounds on land', () => {
  beforeEach(() => useRegion('gotland'));
  it.each(['sam', 'flak', 'apc', 'radar', 'gun'] as const)('destroy a vehicle: %s', what => {
    const m = calm(range('defence')), t = m.things.find(q => q.what === what)!;
    m.selected = t.id; shoot(m, () => t.pos, 40);
    expect(t.gone).toBe(true);
  });
  it('do nothing to a bunker, blow up a fuel store, and wreck a tower without bringing it down', () => {
    const m = range('bombs'), of = (w: string) => m.things.find(q => q.what === w)!, [bunker, fuel, tower] = ['bunker', 'fuel', 'tower'].map(of);
    m.selected = bunker.id; shoot(m, () => bunker.pos, 100);
    expect(bunker.gone).toBe(false); expect(bunker.frame.whole).toBe(true);
    m.weapons.refill(); m.selected = fuel.id; shoot(m, () => fuel.pos, 60);
    expect(fuel.gone).toBe(true);
    m.weapons.refill(); m.selected = tower.id; shoot(m, () => tower.pos, 8);
    expect(tower.gone).toBe(false); expect(m.weapons.holes.length).toBeGreaterThan(3);
    shoot(m, () => tower.pos, 40);
    expect(tower.gone).toBe(true); expect(tower.frame.lost).toBeNull();
    expect(m.weapons.holes.filter(h => h.of === tower.pos)).toHaveLength(0);
  });
  it('stop at the buildings of the airfield, and fire spreads through its fuel tanks', () => {
    const m = range('bombs'), list = m.structures.list, tank = list.find(b => b.make === 'fuel')!, tower = list.find(b => b.name === 'control tower')!, shelter = list.find(b => b.make === 'earth')!;
    const at = (b: typeof tank, up: number) => () => v3(b.pos.x, b.pos.y + up, b.pos.z);
    shoot(m, at(tower, 20), 30);
    expect(tower.left).toBeLessThan(0.6); expect(tower.left).toBeGreaterThan(0); expect(m.weapons.holes.length).toBeGreaterThan(20);
    m.weapons.refill(); shoot(m, at(shelter, 4), 40); expect(shelter.left).toBe(1);
    m.weapons.refill(); shoot(m, at(tank, 5), 40); expect(tank.since).not.toBeNull();
    for (let i = 0; i < 600; i++) m.step(facing(tank.pos, 0, 3000, 1500), STEP);
    expect(list.filter(b => b.name === 'fuel tank').every(b => b.since !== null)).toBe(true);
    expect(m.structures.burning.length).toBeGreaterThan(2);
  });
  it('reach the enemy airfield: a wrecked tower delays the fighters', () => {
    useRegion('border');
    const m = new Airfield(1), t = m.targets.find(q => q.what === 'tower')!;
    expect(len(v3(t.pos.x - m.site.x, 0, t.pos.z - m.site.z))).toBeLessThan(700);
    expect(m.leaderless).toBe(false);
    for (let i = 0; i < 25; i++) m['wound']({ target: t.id, by: 'gun', pos: t.pos, off: v3(0, 1, 3), way: v3(0, 0, -1) });
    expect(t.gone).toBe(true); expect(m.leaderless).toBe(true); expect(t.frame.lost).toBeNull();
    const theirs = m.structures.list.filter(b => !b.ours); expect(theirs.filter(b => !b.bang)).toHaveLength(6); expect(theirs.filter(b => b.name === 'fuel lorry')).toHaveLength(6);
  });
  it('covers the power station where there is one', () => {
    useRegion('odesa');
    const m = new Boats(1, loadout(0)), hall = m.structures.list.find(b => b.name === 'turbine hall')!;
    expect(hall.pos.x).toBe(STATION.x + 25); expect(hall.pos.y).toBe(groundHeight(STATION.x, STATION.z));
  });
});
