import { beforeAll, describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import type { Level } from '../src/sim/levels';
import { clamp, dot, len, norm, v3 } from '../src/sim/math';
import { Range } from '../src/sim/range';
import type { Missile } from '../src/sim/weapons';
import { useRegion } from './heights';

beforeAll(() => useRegion('gotland'));

/** One missile at one MiG that flies level, `off` degrees from straight away from you. */
function shoot(seed: number, kind: 'ir' | 'rdr', far: number, off: number, level: Level = 'pilot', hurt = false) {
  const m = new Range('fighters', level, seed), s = createFlight('air');
  m.place(s);
  const b = m.migs.fighters[0], a = off * Math.PI / 180;
  for (const other of m.migs.fighters.slice(1)) other.gone = 'left';
  s.pos = v3(0, 4000, 0); s.vel = v3(0, 0, -240); s.att = { x: 0, y: 0, z: 0, w: 1 };
  b.pos = v3(0, 4000, -far); b.vel = v3(Math.sin(a) * 240, 0, -Math.cos(a) * 240); b.up = v3(0, 1, 0);
  if (hurt) { b.frame.harm('radar', 0.5); b.frame.harm('tail', 0.5); }
  m.selected = 0;
  const k: Missile = { id: 900 + seed, age: 0, target: 0, spent: false, kind, trail: [], pos: v3(0, 3998, -15), vel: v3(0, 0, -265) };
  m.weapons.flying.push(k);
  const way = norm(b.vel), was = b.frame.faults.length, seen = { from: 0, turn: 0, g: 0, flares: 0, hit: false, news: new Set<string>() };
  for (let i = 0; i < 60 * 45 && !k.spent && !b.gone && !seen.hit; i++) {
    s.pos = v3(0, 4000, s.pos.z - 240 * STEP);
    m.step(s, STEP);
    seen.news.add(m.news);
    if (b.plan === 'dodge') seen.from ||= len(v3(k.pos.x - b.pos.x, k.pos.y - b.pos.y, k.pos.z - b.pos.z));
    if (seen.from) { seen.turn = Math.max(seen.turn, Math.acos(clamp(dot(norm(b.vel), way), -1, 1)) * 180 / Math.PI); seen.g = Math.max(seen.g, b.g); }
    seen.flares = Math.max(seen.flares, m.migs.flares.length);
    seen.hit = b.frame.faults.length > was || !!b.gone;
  }
  return seen;
}
const hits = (kind: 'ir' | 'rdr', far: number, off: number) => Array.from({ length: 40 }, (_, i) => shoot(i + 1, kind, far, off, 'veteran')).filter(x => x.hit).length;

describe('a MiG with your missile behind it', () => {
  it('notices it early, turns hard, drops flares, and you are told', () => {
    const heat = shoot(1, 'ir', 5000, 0), radar = shoot(1, 'rdr', 12000, 0);
    expect(heat.from).toBeGreaterThan(4500);
    expect(radar.from).toBeGreaterThan(7000);
    for (const x of [heat, radar]) {
      expect(x.turn).toBeGreaterThan(70);
      expect(x.g).toBeGreaterThan(5.5);
      expect(x.flares).toBeGreaterThan(2);
      expect([...x.news].join()).toContain('is evading your missile');
    }
  });
  it('also does so when it is damaged and on its way home', () => {
    const x = shoot(1, 'ir', 4000, 0, 'pilot', true);
    expect(x.from).toBeGreaterThan(3000);
    expect(x.flares).toBeGreaterThan(2);
  });
  it('gets away more often from a long shot than from one close by', () => {
    const near = hits('ir', 1200, 0), far = hits('ir', 5000, 0);
    console.log('heat seekers that hit a veteran, of 40: from 1.2 km', near, 'from 5 km', far);
    expect(near).toBeGreaterThan(far + 4);
    expect(far).toBeGreaterThan(8);
  }, 30000);
});
