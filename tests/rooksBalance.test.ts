import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import type { Level } from '../src/sim/levels';
import { chase, tell } from './rooksPilot';

describe('balance of the rooks', () => {
  // Only on request: ROOKS='pilot|plan|Six missiles' SEEDS=24 OUT=file npx vitest run tests/rooksBalance.test.ts
  it.skipIf(!process.env.ROOKS)('over many flights', () => {
    const [level, how, load] = process.env.ROOKS!.split('|'), n = Number(process.env.SEEDS ?? 12);
    const all = Array.from({ length: n }, (_, k) => chase(k + 1, level as Level, { two: how !== 'solo', home: how === 'home', idle: how === 'idle', rash: how === 'rash', ...(how === 'low' ? { high: 250 } : how === 'high' ? { high: 3000 } : {}), ...(load ? { load } : {}) }));
    const c = all.flatMap(r => r.m.contact ?? []).sort((a, b) => a - b);
    writeFileSync(process.env.OUT!, `${process.env.ROOKS}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}, contact ${c.map(x => Math.round(x)).join(' ')}\n${all.map((r, k) => `  ${k + 1}: ${tell(r)}`).join('\n')}\n`);
  }, 300000);
});
