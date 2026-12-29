import { describe, expect, it } from 'vitest';
import { KIT, type Manner, type Name, RATE } from '../src/audio/kit';
import { CROWD, LOUD, OWN, SPEAKS, talking } from '../src/audio/radio';
import { Radio } from '../src/sim/radio';

const MANNERS: Manner[] = ['jet', 'base', 'field', 'rotor'];
const made = (n: Name) => KIT[n].make()[0];
const loud = (b: Float32Array, from = 0, to = b.length) => { let s = 0; for (let i = from; i < to; i++) s += b[i] * b[i]; return Math.sqrt(s / (to - from)); };
/** Loudness of each stretch of this many seconds. */
const steps = (b: Float32Array, s: number) => { const n = Math.round(s * RATE); return Array.from({ length: Math.floor(b.length / n) }, (_, i) => loud(b, i * n, (i + 1) * n)); };
const uneven = (all: number[]) => { const mean = all.reduce((a, v) => a + v, 0) / all.length; return Math.sqrt(all.reduce((a, v) => a + (v - mean) ** 2, 0) / all.length) / mean; };
/** Loudness of the warning beep in `engine.ts`, which is a square wave. */
const BEEP = 0.07;
const LONG = 'Bombs on position north! We are holding. We can stand three more, but the road behind us is no longer free';

describe('radio calls', () => {
  it('are over before the next one can begin', () => {
    const r = new Radio(), began: number[] = [];
    r.say('TWO', 'one'); r.say('GROUND', 'two');
    for (let i = 0, sent = 0; i < 600; i++) { r.step(0.01); if (r.sent > sent) { sent = r.sent; began.push(i * 0.01); } }
    expect(began).toHaveLength(2);
    for (const m of MANNERS) expect(talking(LONG) + made(`${m}Close0`).length / RATE * 1.05, m).toBeLessThan(began[1] - began[0]);
    // The second of two in a row counts as crowded.
    expect(CROWD).toBeGreaterThan(began[1] - began[0]);
  });
  it('last longer the more is said', () => { expect(talking('Missed')).toBeLessThan(talking('My rails are empty. Coming back')); });
  it('stay below the warning tone', () => {
    for (const m of MANNERS) {
      expect(LOUD[m].hiss * loud(made(`${m}Hiss`)), m).toBeLessThan(BEEP / 3);
      expect(LOUD[m].close * 1.15 * loud(made(`${m}Close0`)), m).toBeLessThan(BEEP);
      // What is heard at the end stands out from the hiss before it.
      expect(LOUD[m].close * loud(made(`${m}Close0`)), m).toBeGreaterThan(1.7 * LOUD[m].hiss * loud(made(`${m}Hiss`)));
    }
    expect(OWN * loud(made('own0'))).toBeLessThan(BEEP / 3);
  });
  it('sound rougher from the ground and from a helicopter than from a jet', () => {
    const jet = uneven(steps(made('jetHiss'), 0.02));
    for (const m of ['field', 'rotor'] as const) {
      expect(uneven(steps(made(`${m}Hiss`), 0.02)), m).toBeGreaterThan(2 * jet);
      expect(LOUD[m].hiss * loud(made(`${m}Hiss`)), m).toBeGreaterThan(1.3 * LOUD.jet.hiss * loud(made('jetHiss')));
      expect(made(`${m}Close0`).length, m).toBeGreaterThan(made('jetClose0').length);
    }
  });
  it('give only you a radio without a signal', () => { expect(Object.entries(SPEAKS).filter(([, m]) => m === 'own').map(([v]) => v)).toEqual(['YOU']); });
});
