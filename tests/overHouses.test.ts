import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type MapData, RealMap } from '../src/render/realMap';
import { createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { LowRaid } from '../src/sim/lowRaid';
import { type Vec3, v3 } from '../src/sim/math';
import { Raid } from '../src/sim/raid';
import { HOME_COST, Sortie, briefing } from '../src/sim/sortie';
import { type Building, HARM_COST, LIVED, OVER_COST, OWN_COST, Structures, useTown } from '../src/sim/structures';
import { STATION, groundHeight } from '../src/sim/terrain';
import type { Hit } from '../src/sim/weapons';
import { useRegion } from './heights';

let map: RealMap, town: Vec3, open: Vec3;
beforeAll(() => {
  useRegion('carpathians');
  const b = readFileSync('public/terrain/carpathians-houses.bin');
  map = new RealMap(JSON.parse(readFileSync('public/terrain/carpathians-map.json', 'utf8')) as MapData, new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  useTown(map);
  const s = new Structures({ patch() {} }), t = map.data.town;
  town = v3(t.x, groundHeight(t.x, t.z), t.z);
  let x = STATION.x + 3000; while ([0, 200, 400, 600].some(d => s.lived(x + d, STATION.z))) x += 100;
  open = v3(x, groundHeight(x, STATION.z), STATION.z);
});
afterAll(() => useTown(null));

type Insides = { damage(h: Hit): void; ageBlasts(dt: number): void };
const sortieOf = (kind: 'raid' | 'low') => new Sortie({ kind, place: 'carpathians', seed: 3, level: 'pilot' }, loadout(4));
const bodies = (m: Raid | LowRaid) => m instanceof Raid ? m.drones : m.flyers.filter(f => f.what === 'drone');
/** Shoots one down with its guidance gone, so that what falls is whole. */
function shoot(m: Raid | LowRaid, i: number, at: Vec3, wing = false) {
  const d = bodies(m)[i], off = d.body.plan.find(p => p.part === 'electrics')!.at;
  d.pos = v3(at.x, at.y + 160, at.z); d.vel = v3(50, 0, 0); d.gone = ''; d.body.harm('electrics', 0.99);
  for (let k = 0; k < 9 && !d.gone; k++) (m as unknown as Insides).damage({ target: d.id, by: 'gun', wing, pos: { ...d.pos }, off: v3(...off), way: v3(1, 0, 0) } as Hit);
  expect(d.gone).toBe('shot');
}
/** Ordinary family houses near the town, not the large blocks in its middle. */
const homes = () => { for (let x = town.x; ; x += 250) { const l = map.near(Math.floor(x / 250) * 250, Math.floor(town.z / 250) * 250, 250).filter(h => h.name === 'house' && h.key >= 0); if (l.length > 3) return l; } };
const settle = (m: Raid | LowRaid) => { for (let i = 0; i < 60 * 60 && m.wrecks.length; i++) (m as unknown as Insides).ageBlasts(1 / 60); (m as unknown as Insides).ageBlasts(1 / 60); expect(m.wrecks).toHaveLength(0); };
const ruin = (s: Structures, b: Building, who?: 'yours' | 'others') => (s as unknown as { hurt(b: Building, by: number, at: Vec3, who?: string): void }).hurt(b, 1, b.pos, who);

describe('people below', () => {
  it('live in towns and not in open land, and the power station stands apart', () => {
    const s = new Structures({ patch() {} });
    expect(s.lived(town.x, town.z)).toBe(true); expect(s.lived(open.x, open.z)).toBe(false); expect(s.lived(STATION.x, STATION.z)).toBe(false);
    expect(LIVED.homes).toBeGreaterThan(1);
  });
  it('are nowhere without a map of houses', () => {
    useTown(null); const s = new Structures({ patch() {} }); useTown(map);
    expect(s.lived(town.x, town.z)).toBe(false);
  });
});

describe.each(['raid', 'low'] as const)('a drone shot down in: %s', kind => {
  it('costs points over houses, and nothing over open land', () => {
    const m = sortieOf(kind).mission as Raid | LowRaid;
    shoot(m, 0, open); expect(m.overHomes).toBe(0); expect(m.news).not.toContain('houses');
    shoot(m, 1, town); expect(m.overHomes).toBe(1); expect(m.news).toContain(`Over houses: ${OVER_COST} points lost`); expect(m.log).toContain('That was over houses');
  });
  it('costs you nothing when your wingman did it', () => {
    const o = sortieOf(kind), m = o.mission as Raid | LowRaid;
    m.wing ??= { kills: 0 } as never;
    shoot(m, 0, town, true); expect(m.overHomes).toBe(0);
    const house = homes()[0];
    m.structures.crash(v3(house.pos.x, house.pos.y + 40, house.pos.z), house.pos, true, 'others');
    expect(m.structures.list.some(b => b.home === house.key && b.since !== null)).toBe(true);
    expect([m.structures.homesLost, m.structures.homesHurt]).toEqual([0, 0]);
  });
  it('falls on what stands below and stops there', () => {
    const m = sortieOf(kind).mission as Raid | LowRaid, s = m.structures, hall = s.list.find(b => b.name === 'turbine hall')!;
    shoot(m, 0, hall.pos);
    const w = m.wrecks[0]; expect(w.falls).toBe('yours');
    w.pos = v3(hall.pos.x, hall.pos.y + 90, hall.pos.z); w.vel = v3(0, -60, 0);
    settle(m);
    expect(hall.left).toBeLessThan(1); expect(hall.fell).toBe('yours'); expect(w.pos.y).toBeGreaterThan(hall.pos.y + 30); expect(m.news).toBe('The wreck has hit our own turbine hall');
  });
  it('warns you while there are houses below your target, and says how long', () => {
    const m = sortieOf(kind).mission as Raid | LowRaid, d = bodies(m)[0], f = createFlight('air');
    m.selected = d.id; f.onGround = false;
    if (m instanceof LowRaid) { const g = d as LowRaid['flyers'][number]; g.by = 'VISUAL'; g.seen = m.time; }
    const at = (p: Vec3) => { d.pos = v3(p.x, p.y + 160, p.z); d.vel = v3(50, 0, 0); f.pos = v3(p.x - 1500, p.y + 300, p.z); return m.alert(f); };
    expect(at(town)).toMatch(/^Houses below the target( for \d+ s)?\. Wait, or lose points/);
    expect(at(open)).not.toContain('Houses');
    d.pos = v3(town.x, town.y + 160, town.z); f.pos = v3(town.x - 9000, 900, town.z); expect(m.alert(f)).not.toContain('Houses');
  });
  it('is paid for in the debrief, line by line, but never below zero', () => {
    const run = (what: (m: Raid | LowRaid) => void) => { const o = sortieOf(kind), m = o.mission as Raid | LowRaid; m.phase = 'done'; what(m); return o.report(createFlight('runway')); };
    const s0 = run(() => {}), house = (m: Raid | LowRaid, k: number) => { const h = homes()[k]; return { h, top: v3(h.pos.x, h.pos.y + 40, h.pos.z), m }; };
    expect(s0.score).toBeGreaterThan(OVER_COST + HOME_COST + HARM_COST + OWN_COST); expect(s0.lines.every(l => l.points >= 0)).toBe(true);
    const all = run(m => {
      m.overHomes = 1;
      const a = house(m, 0), b = house(m, 1);
      m.structures.crash(a.top, a.h.pos, true, 'yours'); m.structures.crash(b.top, b.h.pos, false, 'yours');
      ruin(m.structures, m.structures.list.find(q => q.name === 'transformer')!, 'yours');
    });
    expect(all.lines.filter(l => l.points < 0)).toEqual([
      { text: 'A civilian building was destroyed', points: -HOME_COST }, { text: 'One shot down over houses', points: -OVER_COST },
      { text: 'A civilian building was damaged', points: -HARM_COST }, { text: 'One of our own buildings or vehicles was destroyed', points: -OWN_COST },
    ]);
    expect(all.score).toBe(s0.score - HOME_COST - OVER_COST - HARM_COST - OWN_COST);
    const awful = run(m => { m.overHomes = 90; }); expect(awful.score).toBe(0);
    for (const r of [s0, all, awful]) expect(r.lines.reduce((n, l) => n + l.points, 0)).toBe(r.score);
  });
  it('hits a house now and then, not every time', () => {
    let hit = 0, lost = 0; const n = 24;
    for (let k = 0; k < n; k++) {
      const m = sortieOf(kind).mission as Raid | LowRaid, h = homes()[0].pos;
      shoot(m, 0, v3(h.x + (k % 6) * 60 - 400, h.y, h.z + Math.floor(k / 6) * 60 - 90)); settle(m);
      const { homesLost, homesHurt } = m.structures; if (homesLost + homesHurt) hit++; lost += homesLost;
    }
    console.log(kind, 'wrecks over houses:', n, 'hit something:', hit, 'houses destroyed:', lost); expect(hit).toBeGreaterThan(0); expect(hit).toBeLessThan(n);
  });
  it('is explained in the briefing', () => { expect(briefing({ kind, level: 'pilot' }).rules).toContain('over houses: it costs points'); });
});
