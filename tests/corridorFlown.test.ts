import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Level } from '../src/sim/levels';
import { fly, say } from './corridorPilot';

describe('flown by a simulated pilot', () => {
  const seeds = [1, 2, 3, 4, 5, 6, 7, 8];
  it('can be won on every level, with Two bombing too', () => {
    for (const [level, least] of [['cadet', 7], ['pilot', 6], ['veteran', 4]] as const) {
      const all = seeds.map(n => fly(n, level)), won = all.filter(r => r.m.phase === 'home');
      expect(won.length, all.map(say).join('\n')).toBeGreaterThanOrEqual(least);
      expect(won.filter(r => r.run.wing!.kills).length).toBeGreaterThan(won.length / 2);
    }
  }, 60000);
  it('is much harder without the F-35s', () => {
    const won = (alone: boolean) => seeds.map(n => fly(n, 'pilot', { alone })).filter(r => r.m.phase === 'home' && !r.m.struck).length;
    expect(won(false)).toBeGreaterThan(won(true) + 1);
  }, 60000);
});

describe('balance', () => {
  // Only on request: BALANCE='pilot|plan|Glide bombs' OUT=file npx vitest run tests/corridorFlown.test.ts -t balance
  it.skipIf(!process.env.BALANCE)('of many missions', () => {
    const [level, how, load] = process.env.BALANCE!.split('|'), n = Number(process.env.SEEDS ?? 12);
    const all = Array.from({ length: n }, (_, k) => fly(k + 1, level as Level, { rush: how === 'rush', alone: how === 'alone', two: how !== 'solo', ...(how === 'late' ? { late: 330 } : {}), ...(load ? { load } : {}) }));
    writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}\n${all.map((r, k) => `  ${k + 1}: ${say(r)}`).join('\n')}\n`);
  }, 120000);
});
