import { beforeAll, describe, expect, it } from 'vitest';
import type { WildGeese } from '../src/sim/geese';
import { type Vec3, len, v3 } from '../src/sim/math';
import { BAD, GOOD, friends } from './friends';
import { useRegion } from './heights';

const off = (a: Vec3, b: Vec3) => len(v3(a.x - b.x, a.y - b.y, a.z - b.z));
beforeAll(() => useRegion('lofoten'));
describe('Wild geese for two', () => {
  for (const [seed, level] of [[1, 'pilot'], [2, 'cadet'], [3, 'veteran']] as const) it(`is one and the same battle on both computers, on ${level}`, () => {
    const w = friends('geese', seed, level, seed % 2 ? GOOD : BAD), [a, b] = w.sides, g = a.m as WildGeese, h = b.m as WildGeese, most = seed % 2 ? 20 : 60;
    let worst = 0;
    while (w.now() < 1300 && !(a.done && b.done)) {
      w.tick();
      if (w.now() < 5 || a.done || b.done) continue;
      g.bears.forEach((q, i) => { if (!q.gone && !h.bears[i].gone) worst = Math.max(worst, off(q.pos, h.bears[i].pos)); });
      g.flyers.forEach((q, i) => { const o = h.flyers[i]; if (o && !q.gone && !o.gone) worst = Math.max(worst, off(q.pos, o.pos)); });
      g.covers[0].jets.forEach((q, i) => { const o = h.covers[0].jets[i]; if (q.flying && o.flying) worst = Math.max(worst, off(q.pos, o.pos)); });
      if (!g.wings[1].down) worst = Math.max(worst, off(g.wings[1].pos, h.wings[1].pos));
    }
    for (let t = 0; t < 120; t++) w.tick();
    expect(worst).toBeLessThan(most);
    expect(g.flyers.length).toBe(h.flyers.length);
    expect(g.bears.map(q => q.gone)).toEqual(h.bears.map(q => q.gone));
    expect(g.covers[0].jets.map(j => j.lost)).toEqual(h.covers[0].jets.map(j => j.lost));
    expect(g.places.map(p => p.hits)).toEqual(h.places.map(p => p.hits));
    expect([g.phase, g.failure]).toEqual([h.phase, h.failure]);
  }, 120000);
});
