import { describe, expect, it } from 'vitest';
import { STEP, createFlight } from '../src/sim/flight';
import { HUNTED } from '../src/sim/groundFire';
import type { Level } from '../src/sim/levels';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { clearLine } from '../src/sim/radar';
import { RadarHunt } from '../src/sim/radarHunt';
import { Strike } from '../src/sim/strike';
import { groundHeight } from '../src/sim/terrain';
import { useRegion } from './heights';

const load = () => ({ rails: [null, 'arm' as const, 'arm' as const, null, null, null, null, null], pod: false });
const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** A radar hunter fired from `out` metres away and `up` metres above the radar, by a jet that hangs in one place with a clear view. */
function fire(m: Strike | RadarHunt, out: number, up: number) {
  const s = createFlight('air'), u = m instanceof Strike ? m.sites.find(t => t.radar)! : m.active!;
  for (let k = 0; k < 24; k++) {
    const a = k * Math.PI / 12;
    s.pos = v3(u.pos.x + Math.sin(a) * out, u.pos.y + up, u.pos.z + Math.cos(a) * out);
    s.vel = v3(-Math.sin(a) * 230, 0, -Math.cos(a) * 230); s.att = fromHeadingPitch(-a, -Math.atan2(up, out));
    if (s.pos.y > groundHeight(s.pos.x, s.pos.z) + 100 && clearLine(s.pos, v3(u.pos.x, u.pos.y + 3, u.pos.z))) break;
  }
  s.onGround = false;
  const at = { ...s.pos }, step = () => { s.pos = { ...at }; m.step(s, STEP); };
  let away = false;
  for (let i = 0; i < 60 * 15 && !away; i++) {
    step();
    for (let k = 0; k < 9 && m.weapons.kind !== 'arm'; k++) m.switch();
    for (let k = 0; k < 9 && m.selected !== u.id; k++) m.next(s);
    away = m.weapons.locked && m.launch(s) === '';
  }
  expect(away).toBe(true);
  const shot = m.weapons.flying[0], news: string[] = [], one = () => { step(); if (m.news) news.push(m.news); m.news = ''; };
  for (let i = 0; i < 60 * 45 && !shot.spent && !u.gone; i++) one();
  return { s, u, one, news };
}

describe('a radar hunter', () => {
  it('fired from close by always hits, though the radar switches off', () => {
    useRegion('carpathians');
    for (const level of ['cadet', 'pilot', 'veteran'] as Level[]) for (const seed of SEEDS) for (const [out, up] of [[2500, 600], [6000, 1500]]) {
      expect(fire(new Strike(seed, load(), level), out, up).u.gone, `strike ${level} ${seed} ${out}`).toBe(true);
      expect(fire(new RadarHunt(seed, load(), level), out, up).u.gone, `radar hunt ${level} ${seed} ${out}`).toBe(true);
    }
  });
  it('may miss on a long flight, and the radar then waits before it switches on again and says so', () => {
    useRegion('carpathians');
    let hits = 0, misses = 0;
    for (const seed of SEEDS) {
      const m = new Strike(seed, load(), 'pilot'), { s, u, one, news } = fire(m, 13000, 3500);
      if (u.gone) { hits++; continue; }
      misses++;
      expect(news.join('|')).toContain('fire from closer');
      for (let i = 0; i < 60 * (HUNTED.wait - 0.5); i++) { one(); expect(m.silent).toBe(true); expect(m.watched(s)).toBeNull(); expect(m.aimed).toBe(0); }
      for (let i = 0; i < 60; i++) one();
      expect(m.silent).toBe(false); expect(news.join('|')).toContain('The radar is on again');
    }
    expect(hits).toBeGreaterThan(0); expect(misses).toBeGreaterThan(0);
  });
});
