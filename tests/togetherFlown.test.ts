import { beforeAll, describe, expect, it } from 'vitest';
import { v3 } from '../src/sim/math';
import { BAD, GOOD, friends } from './friends';
import { useRegion } from './heights';

beforeAll(() => useRegion('carpathians'));
describe('a dogfight for two, flown to the end', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) it(`ends the same way for both, flight ${seed}`, () => {
    const w = friends('duel', seed, 'pilot', seed % 2 ? GOOD : BAD), [a, b] = w.sides;
    w.airborne(v3(6000, 3000, 0), v3(200, 0, -80));
    const over = () => a.m.phase !== 'defend' && b.m.phase !== 'defend';
    while (w.now() < 420 && !(a.done && b.done) && !over()) w.tick();
    // What is still on the way arrives.
    for (let t = 0; t < 120; t++) w.tick();
    expect(a.m.phase).toBe(b.m.phase);
    expect(a.m.fighters.map(f => f.gone)).toEqual(b.m.fighters.map(f => f.gone));
    // What one did, the other sees as the work of a wingman.
    const down = a.m.fighters.filter(f => f.gone === 'shot').length, mine = (m: typeof a.m) => m.shot.gun + m.shot.missile;
    expect(mine(a.m) + mine(b.m)).toBe(down);
    expect([a.m.shot.wing, b.m.shot.wing]).toEqual([mine(b.m), mine(a.m)]);
  }, 60000);
});
