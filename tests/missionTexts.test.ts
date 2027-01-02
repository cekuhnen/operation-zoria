import { describe, expect, it } from 'vitest';
import { KINDS, standardLoad } from '../src/sim/loadout';
import { briefing, timeLeft } from '../src/sim/sortie';

const levels = ['cadet', 'pilot', 'veteran'] as const;
const every = KINDS.flatMap(kind => levels.map(level => ({ kind, level, text: JSON.stringify(briefing({ kind, level })) })));

describe('the mission texts', () => {
  it('never talk about time where nothing runs out', () => {
    for (const { kind, level, text } of every) {
      expect(text + timeLeft({ kind, seed: 1, level }, standardLoad(kind)), `${kind} ${level}`).not.toMatch(/time limit|no hurry|take your time|time you need/i);
    }
    for (const kind of ['strike', 'depot', 'command', 'radars', 'ghost', 'owl'] as const) expect(timeLeft({ kind, seed: 1, level: 'pilot' }, standardLoad(kind)), kind).toBe('');
    expect(timeLeft({ kind: 'rescue', seed: 1, level: 'pilot' }, standardLoad('rescue'))).toMatch(/\d:\d\d/);
  });
  it('warn of a surprise without saying when it comes, from where, or how many', () => {
    for (const level of levels) {
      const { expect: rescue } = briefing({ kind: 'rescue', level });
      expect(rescue).toMatch(/attack helicopters may be in the area/); expect(rescue).not.toMatch(/far side|once it goes in|(one|two|three) attack/i);
      expect(briefing({ kind: 'advance', level }).expect).not.toMatch(/far side|waves|(one|two|three) (helicopter|bomber|team)/i);
      expect(briefing({ kind: 'hornets', level }).expect).not.toMatch(/groups|silent\. |(one|two|three|four) su-35/i);
      expect(briefing({ kind: 'airfield', level }).expect).not.toMatch(/\d+ seconds/);
      expect(briefing({ kind: 'rooks', level }).expect).not.toMatch(/second pair/i);
      expect(briefing({ kind: 'corridor', level }).expect).not.toMatch(/minutes/);
      expect(briefing({ kind: 'bombers', level }).expect).not.toMatch(/(one|two|another) (more )?wait/i);
    }
  });
  it('read as orders, without broken sentences', () => {
    for (const { kind, level, text } of every) expect(text, `${kind} ${level}`).not.toMatch(/undefined|NaN|invented|If you dare| {2}|\.\.| \.|\bone (radars|bombers|guns|hits)\b/);
  });
});
