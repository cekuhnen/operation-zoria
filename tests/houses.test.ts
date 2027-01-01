import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildAirfield, buildStation, hurtJets } from '../src/render/base';
import { type MapData, RealMap } from '../src/render/realMap';
import { buildRoadBase } from '../src/render/roadStrip';
import { Rubble, Ruins } from '../src/render/ruins';
import { Range } from '../src/sim/range';
import { createFlight } from '../src/sim/flight';
import { type Vec3, fromHeadingPitch, v3 } from '../src/sim/math';
import { type Building, Structures, useTown } from '../src/sim/structures';
import { HOME_COST, Sortie } from '../src/sim/sortie';
import { loadout } from '../src/sim/loadout';
import { STATION, groundHeight, region } from '../src/sim/terrain';
import { leadDirection } from '../src/sim/weapons';
import { useRegion } from './heights';

const none = { patch() {} };
const load = (id: 'gotland' | 'odesa' | 'lofoten') => {
  useRegion(id);
  const b = readFileSync(`public/terrain/${id}-houses.bin`);
  return new RealMap(JSON.parse(readFileSync(`public/terrain/${id}-map.json`, 'utf8')) as MapData, new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
};
/** Where a level path from the south at this height ends on something drawn. */
const drawn = (o: THREE.Object3D, x: number, y: number, z: number) => { o.updateMatrixWorld(true); return new THREE.Raycaster(new THREE.Vector3(x, y, z + 6), new THREE.Vector3(0, 0, -1), 0, 12).intersectObject(o, true)[0]?.point.z ?? null; };
const stopped = (s: Structures, x: number, y: number, z: number) => { const m = s.meet(v3(x, y, z + 6), v3(x, y, z - 6)); return m && { z: z + 6 - m.k * 12, of: m.of as Building }; };

describe('what is parked', () => {
  const same = (s: Structures, o: THREE.Object3D, names: RegExp, lift = 0) => {
    let n = 0;
    for (const b of s.list.filter(q => names.test(q.name))) for (const up of [1.6]) {
      const a = drawn(o, b.pos.x - lift, b.pos.y + up, b.pos.z), c = stopped(s, b.pos.x, b.pos.y + up, b.pos.z);
      expect(a, `${b.name} ${b.id} drawn`).not.toBeNull(); expect(c?.of, `${b.name} ${b.id}`).toBe(b);
      expect(Math.abs(a! - c!.z), `${b.name} ${b.id}`).toBeLessThan(0.9); n++;
    }
    return n;
  };
  it('stops rounds where it is drawn, at home, at the power station and at the road base', () => {
    useRegion('odesa');
    const base = buildAirfield(), s = new Structures(none);
    expect(same(s, base, /parked jet/)).toBe(2);
    const at = (b: Building) => Math.hypot(b.pos.x - STATION.x, b.pos.z - STATION.z) < 500;
    const home = Object.assign(Object.create(Structures.prototype) as Structures, s, { list: s.list.filter(b => !at(b)) }), plant = Object.assign(Object.create(Structures.prototype) as Structures, s, { list: s.list.filter(at) });
    expect(same(home, base, /lorry|engine/)).toBe(8);
    const station = buildStation(); station.position.set(STATION.x, groundHeight(STATION.x, STATION.z), STATION.z);
    expect(same(plant, station, /lorry/)).toBe(5);
    useRegion('lapland');
    const road = new Structures(none), close = Object.assign(Object.create(Structures.prototype) as Structures, road, { list: road.list.filter(b => Math.hypot(b.pos.x - region.road!.x, b.pos.z - region.road!.z) < 1500) });
    // Under the camouflage nets only a look straight down is free.
    const o = buildRoadBase(region.road!); o.updateMatrixWorld(true);
    const lorries = close.list.filter(b => /lorry/.test(b.name)); expect(lorries).toHaveLength(6);
    for (const b of lorries) for (const ahead of [-3.2, 0, 3.2]) {
      const x = b.pos.x + Math.sin(b.heading) * ahead, z = b.pos.z - Math.cos(b.heading) * ahead, y = b.pos.y + 3.3, m = close.meet(v3(x, y, z), v3(x, y - 3.2, z));
      const top = new THREE.Raycaster(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0), 0, 3.2).intersectObject(o, true)[0];
      expect(m?.of, `${b.name} ${b.id}`).toBe(b); expect(Math.abs(y - m!.k * 3.2 - top.point.y), `${b.name} ${ahead}`).toBeLessThan(0.75);
    }
  });
  it('blows up when it is full of fuel, and takes the lorry beside it along', () => {
    useRegion('gotland');
    const s = new Structures(none), [a, b] = s.list.filter(q => q.name === 'fuel lorry' && q.pos.x === 344);
    for (let i = 0; i < 10; i++) s.meet(v3(a.pos.x + 30, a.pos.y + 1.6, a.pos.z), v3(a.pos.x - 30, a.pos.y + 1.6, a.pos.z))!.hit!(a.pos);
    expect(a.since).not.toBeNull(); expect(b.since).toBeNull();
    for (let i = 0; i < 180; i++) s.step(1 / 60);
    expect(b.since).not.toBeNull();
  });
  it('is drawn burnt out, and whole again on the next flight', () => {
    useRegion('gotland');
    const o = buildAirfield(), jet = o.children[2].children[0];
    const s = new Structures(none), jets = s.list.filter(b => b.jet !== undefined), fell: string[] = [], show = (list: typeof jets) => hurtJets(list, (key, _, __, shed) => { if (shed.splice(0).length) fell.push(key); });
    show(jets); expect(fell).toEqual([]);
    for (let i = 0; i < 20; i++) { const { x, y, z } = jets[0].pos; s.meet(v3(x, y + 9, z), v3(x, y, z))?.hit!(v3(x, y + 2.5, z)); }
    expect(jets[0].since).not.toBeNull(); expect(jets[1].since).toBeNull();
    show(jets); expect(jet.scale.y).toBe(0.6); expect(fell).toEqual(['parked0']);
    show([]); expect([jet.scale.y, jet.position.y]).toEqual([1, 2.45]);
  });
});

describe('real houses', () => {
  let map: RealMap;
  const group = new THREE.Group(), material = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  beforeAll(() => { map = load('gotland'); useTown(map); });
  afterAll(() => useTown(null));
  const around = (x: number, z: number) => map.near(Math.floor(x / 250) * 250, Math.floor(z / 250) * 250, 250);

  it('stop rounds at the very walls that are drawn, in the town and outside', () => {
    const t = map.data.town;
    for (const [x, z, town] of [[t.x, t.z, true], [t.x + 8200, t.z + 6000, false]] as const) {
      let homes = around(x, z); for (let k = 1; homes.filter(h => h.key < 0 === town).length < 4; k++) homes = around(x + k * 250, z);
      const eye = { x: homes[0].pos.x, y: 0, z: homes[0].pos.z }; map.update(group, material, eye, Infinity); group.updateMatrixWorld(true);
      const s = new Structures(none);
      let n = 0;
      for (const h of homes.filter(q => q.key < 0 === town).slice(0, 12)) {
        const y = h.pos.y + 1.8, m = s.meet(v3(h.pos.x, y, h.pos.z + 60), v3(h.pos.x, y, h.pos.z));
        const hit = new THREE.Raycaster(new THREE.Vector3(h.pos.x - eye.x, y, h.pos.z + 60 - eye.z), new THREE.Vector3(0, 0, -1), 0, 60).intersectObject(group, true)[0];
        if (!m || !hit) continue;
        // Porches and window frames stand out a little.
        expect(Math.abs(60 - m.k * 60 - (hit.point.z + eye.z - h.pos.z)), h.name).toBeLessThan(2.6); n++;
      }
      expect(n).toBeGreaterThan(3);
    }
  });
  it('fall after a long burst from the gun, with a call to stop at the first round', () => {
    const f = createFlight('air'), m = new Range('bombs', 'pilot', 7); m.place(f);
    for (const t of m.things) { t.radar = false; t.armed = false; }
    let x = 8000, homes = around(x, 9000); while (!homes.some(h => h.name === 'house' && h.key >= 0)) homes = around(x += 250, 9000);
    const h = homes.find(q => q.name === 'house' && q.key >= 0)!, aim = v3(h.pos.x, h.pos.y + 2.5, h.pos.z), news: string[] = [];
    const house = () => m.structures.list.find(b => b.home === h.key);
    let used = 0;
    for (let i = 0; i < 60 * 25 && !house()?.since; i++) {
      f.pos = v3(aim.x + 300, aim.y + 260, aim.z); f.vel = v3(); f.onGround = false; const l = leadDirection(f, { pos: aim, vel: v3() }); f.att = fromHeadingPitch(Math.atan2(l.x, -l.z), Math.asin(l.y));
      const was = m.weapons.bullets.length; m.weapons.trigger = true; m.step(f, 1 / 60); used += Math.max(0, m.weapons.bullets.length - was);
      if (m.news && m.news !== news.at(-1)) news.push(m.news);
    }
    expect(house()?.since).not.toBeNull(); expect(used).toBeGreaterThan(8);
    expect(news.join('|')).toMatch(/Cease fire! That is a house/); expect(m.log).toContain('A house was destroyed');
  });
  it('are drawn as ruins, and stand again on the next flight', () => {
    const s = new Structures(none), eye = new THREE.Vector3(9000, 0, 9000), rubble = new Rubble();
    let homes = around(9000, 9000); for (let k = 1; !homes.some(h => h.key >= 0); k++) homes = around(9000 + k * 250, 9000);
    const h = homes.find(q => q.key >= 0)!, p: Vec3 = h.pos, size = 250, square = () => (map as unknown as { homes(x: number, z: number, s: number): { x: number; z: number }[] }).homes(Math.floor(p.x / size) * size, Math.floor(p.z / size) * size, size).some(q => q.x === p.x && q.z === p.z);
    s.blast({ ...p }, 60); const b = s.list.find(q => q.home === h.key)!; expect(b.since).not.toBeNull();
    expect(square()).toBe(true); map.hurt(s.list); rubble.update(s.list, eye); expect(square()).toBe(false); expect(rubble.mesh.count).toBeGreaterThan(0);
    map.hurt([]); rubble.update([], eye); expect(square()).toBe(true); expect(rubble.mesh.count).toBe(0);
  });
  it('of the town fall in where they stand', () => {
    const s = new Structures(none), t = map.data.town, h = around(t.x, t.z).find(q => q.key < 0 && q.name === 'house')!;
    map.update(group, material, { x: t.x, y: 50, z: t.z }, Infinity);
    s.blast({ ...h.pos }, 60); const b = s.list.find(q => q.home === h.key)!, walls = map.walls(h.pos.x, h.pos.z), top = () => { let y = 0; for (const { mesh, at } of walls) { const a = mesh.geometry.attributes.position; for (let i = 0; i < a.count; i++) if (Math.hypot(a.getX(i) + at.x - h.pos.x, a.getZ(i) + at.z - h.pos.z) < h.wide) y += Math.max(0, a.getY(i) - h.pos.y); } return y; };
    expect(b.since).not.toBeNull(); expect(walls.length).toBeGreaterThan(0);
    const was = top(), ruins = new Ruins(); ruins.update(s.list, [], () => walls); const now = top(); expect(now).toBeLessThan(was); ruins.update([], [], () => walls); expect(top()).toBeCloseTo(was, 3);
  });
  it('cost points in the debrief, each of them, but never below zero', () => {
    const run = (n: number, success = true) => {
      const o = new Sortie({ kind: 'column', seed: 3, level: 'pilot' }, loadout(4, false, 'ag')), f = createFlight('runway'), m = o.mission as unknown as { phase: string; structures: Structures };
      if (success) m.phase = 'done';
      const homes = around(map.data.town.x, map.data.town.z).slice(0, n); for (const h of homes) { const b = [...(m.structures as unknown as { homes(a: number, b: number, c: number, d: number, y: number): Iterable<Building> }).homes(h.pos.x, h.pos.x, h.pos.z, h.pos.z, h.pos.y)].find(q => q.home === h.key)!; (m.structures as unknown as { hurt(b: Building, by: number, at: Vec3): void }).hurt(b, 1, h.pos); }
      expect(m.structures.homesLost).toBe(n);
      return o.report(f);
    };
    const clean = run(0), one = run(1), three = run(3), all = run(40), lost = run(2, false);
    expect(clean.lines.some(l => /civilian/.test(l.text))).toBe(false); expect(clean.score).toBeGreaterThan(3 * HOME_COST);
    expect(one.score).toBe(clean.score - HOME_COST); expect(one.lines.at(-1)).toEqual({ text: 'A civilian building was destroyed', points: -HOME_COST });
    expect(three.score).toBe(clean.score - 3 * HOME_COST); expect(three.lines.at(-1)!.text).toBe('3 civilian buildings were destroyed');
    expect(all.score).toBe(0); expect(lost.score).toBeGreaterThanOrEqual(0); expect(lost.lines.at(-1)!.text).toMatch(/^2 civilian/);
    for (const r of [clean, one, three, all, lost]) expect(r.lines.reduce((n, l) => n + l.points, 0)).toBe(r.score);
  });
  it('cost next to nothing to look for', () => {
    const s = new Structures(none), t = map.data.town; s.meet(v3(t.x, 40, t.z), v3(t.x + 17, 40, t.z));
    const n = 3000, at = performance.now(); for (let i = 0; i < n; i++) s.meet(v3(t.x + i % 200, 40, t.z), v3(t.x + i % 200 + 17, 38, t.z + 3));
    const each = (performance.now() - at) / n; console.log('one round, one step:', (each * 1000).toFixed(1), 'µs'); expect(each).toBeLessThan(0.3);
  });
});
