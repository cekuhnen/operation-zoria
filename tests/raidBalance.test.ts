import { writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import type { Level } from '../src/sim/levels';
import { glide, tell } from './glidePilot';
import { fly as corridor } from './corridorPilot';
import { hold, tell as heavy } from './heavyPilot';
import { cover, report } from './advancePilot';
import { guard, tell as hornets } from './hornetsPilot';
import { bring, tell as rescued } from './rescuePilot';
import { type RaidKind, fly, say } from './raidPilot';
import { fly as four, say as both } from './fourPilot';

describe('balance', () => {
  // Only on request: BALANCE='depot|pilot|plan|Glide bombs' SEEDS=24 OUT=file npx vitest run tests/raidBalance.test.ts
  it.skipIf(!process.env.BALANCE)('of many raids', () => {
    const [kind, level, how, load] = process.env.BALANCE!.split('|'), n = Number(process.env.SEEDS ?? 12);
    if (kind === 'glide') {
      const all = Array.from({ length: n }, (_, k) => glide(k + 1, level as Level, { two: how !== 'solo', home: how === 'home', alone: how === 'alone', ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(how === 'late' ? { late: 150 } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${tell(r)}`).join('\n')}\n`);
      return;
    }
    if (kind === 'corridor') {
      const all = Array.from({ length: n }, (_, k) => corridor(k + 1, level as Level, { ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, lost ${all.filter(r => r.s.crashed).length}\n`);
      return;
    }
    if (kind === 'geese' || kind === 'night' || kind === 'road') {
      const all = Array.from({ length: n }, (_, k) => hold(kind, k + 1, level as Level, { two: how !== 'solo', home: how === 'home', alone: how === 'alone', stay: how === 'stay', ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(how === 'late' ? { late: 120 } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${heavy(r)}`).join('\n')}\n`);
      return;
    }
    if (kind === 'four') {
      const all = Array.from({ length: n }, (_, k) => four(k + 1, level as Level, { two: how !== 'solo', home: how === 'home', rush: how === 'rush', ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${both(r)}`).join('\n')}\n`);
      return;
    }
    if (kind === 'rescue') {
      const all = Array.from({ length: n }, (_, k) => bring(k + 1, level as Level, { two: how !== 'solo', home: how === 'home', ground: how === 'ground', air: how === 'air', blind: how === 'blind', ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${rescued(r)}`).join('\n')}\n`);
      return;
    }
    if (kind === 'hornets') {
      const all = Array.from({ length: n }, (_, k) => guard(k + 1, level as Level, { two: !how.includes('solo'), home: how === 'home', watch: how === 'watch', land: how.includes('land'), stay: how === 'stay', keys: how.includes('keys'), ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${hornets(r)}`).join('\n')}\n`);
      return;
    }
    if (kind === 'advance') {
      const all = Array.from({ length: n }, (_, k) => cover(k + 1, level as Level, { two: how !== 'solo', home: how === 'home', ground: how === 'ground', air: how === 'air', edge: how === 'last' ? { last: true, jets: 2 } : how === 'calm' ? { calm: true } : how.startsWith('{') ? JSON.parse(how) : undefined, ...(load ? { load } : {}) }));
      writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${report(r)}`).join('\n')}\n`);
      return;
    }
    const all = Array.from({ length: n }, (_, k) => fly(kind as RaidKind, k + 1, level as Level, { two: how !== 'solo', blind: how === 'blind', high: how === 'high', alone: how === 'alone', ...(how.startsWith('{') ? { edge: JSON.parse(how) } : {}), ...(how === 'late' ? { late: 240 } : {}), ...(load ? { load } : {}) }));
    writeFileSync(process.env.OUT!, `${process.env.BALANCE}: won ${all.filter(r => r.m.phase === 'home').length} of ${n}, hit ${all.filter(r => r.m.struck).length}, lost ${all.filter(r => r.s.crashed).length}\n${all.map((r, k) => `  ${k + 1}: ${say(r)}`).join('\n')}\n`);
  }, 170000);
});
