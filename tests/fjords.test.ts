import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EARS, FJORDS, FORKS, POST, WAYS, along, changed, ground, wayOf } from '../src/sim/fjords';
import { clearLine } from '../src/sim/radar';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';
import { houses } from './landmarks';

beforeAll(() => { useRegion('lofoten'); });
afterAll(() => { useRegion('carpathians'); });
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const all = () => [...WAYS.map(w => [w as string, wayOf(w)] as const), ...FORKS.map(f => [`${f.from}>${f.to}`, changed(f)] as const)];

describe('the ways through the fjords', () => {
  it('lead to a command post on land, away from homes', () => {
    expect(ground(POST)).toBeGreaterThan(20);
    expect(houses('lofoten')([POST.x, POST.z])).toBeGreaterThan(1900);
  });
  it('stay low all the way, also where a jet changes from one to another', () => {
    for (const [name, { route: r }] of all()) {
      let top = 0;
      for (let d = 0; d < r.length; d += 150) { const p = r.at(d).pos; top = Math.max(top, p.y); expect(p.y, name).toBeGreaterThan(Math.max(0, groundHeight(p.x, p.z)) + 20); }
      expect(top, name).toBeLessThan(400);
      expect(flat(r.at(r.length).pos, POST), name).toBeLessThan(500);
    }
  });
  it('hide a jet from the radar at the airfield nearly everywhere', () => {
    const radar = { x: 0, y: groundHeight(0, 0) + 30, z: 0 };
    for (const w of WAYS) {
      const { route: r, at } = wayOf(w);
      let n = 0, seen = 0;
      for (let d = at[FJORDS[w].gate]; d < r.length; d += 240) { n++; if (clearLine(radar, r.at(d).pos)) seen++; }
      expect(seen / n, w).toBeLessThan(0.15);
    }
  });
  it('meet where they say: until there the two are the same', () => {
    for (const f of FORKS) {
      const a = wayOf(f.from), b = changed(f);
      for (let d = 0; d < a.at[f.at] - 2500; d += 2000) expect(flat(a.route.at(d).pos, b.route.at(d).pos), `${f.from}>${f.to} ${d}`).toBeLessThan(400);
      expect(along(a.route, FJORDS[f.from].stops[f.at])).toBe(a.at[f.at]);
    }
  });
  it('let the jet see the post from 7 to 11 km after a small climb', () => {
    const top = { x: POST.x, y: ground(POST) + 15, z: POST.z };
    for (const [name, { route: r }] of all()) {
      let least = Infinity;
      for (let d = 0; d < r.length; d += 200) { const p = r.at(d).pos, g = flat(p, POST); if (g > 11000 || g < 7000) continue; for (let h = 0; h < least; h += 50) if (clearLine({ x: p.x, y: p.y + h, z: p.z }, top)) least = h; }
      expect(least, name).toBeLessThanOrEqual(400);
    }
  });
  it('pass people who hear the jet, at least twice before it can fire', () => {
    for (const [name, { route: r }] of all()) {
      const near = EARS.filter(e => { for (let d = 0; d < r.length - 16000; d += 200) if (flat(r.at(d).pos, e.at) < 5500) return true; return false; });
      expect(near.length, `${name}: ${near.map(e => e.name)}`).toBeGreaterThanOrEqual(2);
    }
  });
});
