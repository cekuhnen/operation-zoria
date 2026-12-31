import { describe, expect, it } from 'vitest';
import { BURST, KIT, type Name, RATE } from '../src/audio/kit';
import { GUN } from '../src/sim/weapons';

const made = new Map((Object.keys(KIT) as Name[]).map(n => [n, KIT[n].make()] as const)), loops = [...made].filter(([n]) => KIT[n].loop), once = [...made].filter(([n]) => !KIT[n].loop);
const loud = (b: Float32Array, from = 0, to = b.length) => { let s = 0; for (let i = from; i < to; i++) s += b[i] * b[i]; return Math.sqrt(s / (to - from)); };
const peak = (b: Float32Array) => b.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
/** What is left above this frequency, as a share of the whole. */
const above = (b: Float32Array, hz: number) => { const k = 1 - Math.exp(-2 * Math.PI * hz / RATE); let low = 0; return loud(b.map(v => v - (low += k * (v - low)))) / loud(b); };

describe('sounds of the jet', () => {
  it('are all heard and never too loud for the loudspeaker', () => {
    for (const [name, sides] of made) for (const b of sides) {
      expect(b.every(Number.isFinite), name).toBe(true);
      expect(peak(b), name).toBeGreaterThan(0.5);
      expect(peak(b), name).toBeLessThanOrEqual(1);
    }
  });
  it('run on without a click where a loop closes', () => {
    for (const [name, sides] of loops) for (const b of sides) {
      let step = 0;
      for (let i = 1; i < b.length; i++) step = Math.max(step, Math.abs(b[i] - b[i - 1]));
      expect(Math.abs(b[0] - b[b.length - 1]), name).toBeLessThanOrEqual(step);
    }
  });
  it('begin and end in silence when they are heard once', () => {
    for (const [name, sides] of once) for (const b of sides) { expect(Math.abs(b[0]), name).toBeLessThan(0.01); expect(Math.abs(b[b.length - 1]), name).toBeLessThan(0.001); }
  });
  it('fire the cannon as fast as it really shoots, each round on its own', () => {
    expect(BURST.perSecond).toBe(GUN.perSecond);
    const [b] = made.get('gun')!, gap = RATE / BURST.perSecond;
    expect(b.length).toBe(BURST.rounds * gap);
    for (let n = 0; n < BURST.rounds; n++) {
      const from = Math.round(n * gap), part = Math.round(gap / 4);
      expect(loud(b, from, from + part)).toBeGreaterThan(2 * loud(b, from + 3 * part, from + 4 * part - 40));
    }
  });
  it('leave something for small loudspeakers in every bang', () => {
    for (const name of ['gun', 'hit0', 'hit1', 'hit2', 'hit3', 'launch0', 'rocket0', 'blast0', 'near0', 'crash', 'sonic0', 'sonic1'] as const) expect(above(made.get(name)![0], 200), name).toBeGreaterThan(0.35);
  });
  it('are duller far away: an explosion in the distance has lost its crack', () => {
    expect(above(made.get('boom0')![0], 1000)).toBeLessThan(above(made.get('near0')![0], 1000) * 0.7);
  });
  it('let a sonic boom strike twice, a tenth of a second apart', () => {
    for (const name of ['sonic0', 'sonic1'] as const) {
      const [b] = made.get(name)!, at = (t: number) => loud(b, Math.round(t * RATE), Math.round((t + 0.02) * RATE)), gap = name === 'sonic0' ? 0.105 : 0.127;
      expect(at(0), name).toBeGreaterThan(1.5 * at(gap - 0.03)); expect(at(gap), name).toBeGreaterThan(1.5 * at(gap - 0.03));
    }
  });
  it('let a missile and a rocket swell up instead of starting with a bang', () => {
    for (const name of ['launch0', 'launch1', 'rocket0', 'rocket1', 'rocket2', 'rocket3'] as const) {
      const [b] = made.get(name)!, step = name.startsWith('launch') ? 0.05 : 0.012, first = loud(b, 0, Math.round(step * RATE));
      let top = 0;
      for (let t = 0; t < 0.6; t += step) top = Math.max(top, loud(b, Math.round(t * RATE), Math.round((t + step) * RATE)));
      expect(first, name).toBeLessThan(top * 0.35);
    }
  });
  it('have nothing hard in a landing: only a deep blow and the rumble of the wheels', () => {
    for (const name of ['thump', 'roll'] as const) expect(above(made.get(name)![0], 1000), name).toBeLessThan(0.2);
    // A clank is loud from its first instant. These swell in.
    for (const name of ['thump', 'screech', 'squeak0', 'squeak1', 'squeak2', 'squeak3'] as const) {
      const [b] = made.get(name)!, part = Math.round(0.01 * RATE);
      let top = 0;
      for (let i = 0; i + part <= b.length; i += part) top = Math.max(top, loud(b, i, i + part));
      expect(loud(b, 0, part), name).toBeLessThan(top * 0.35);
    }
  });
  it('give the cannon a deep voice', () => { expect(above(made.get('gun')![0], 800)).toBeLessThan(0.45); });
  it('let a crash roar without the flutter of a badly squeezed recording', () => {
    // How much the upper range jumps up and down against its own average, in decibels, once the first blow is over.
    const flutter = (name: Name) => {
      const b = made.get(name)![0], k = 1 - Math.exp(-2 * Math.PI * 1500 / RATE), step = Math.round(RATE / 100), level: number[] = [];
      let low = 0;
      const high = b.map(v => v - (low += k * (v - low)));
      for (let i = 0; i < 1.8 * RATE; i += step) level.push(20 * Math.log10(loud(high, i, i + 2 * step) + 1e-9));
      let sum = 0, n = 0;
      for (let i = 20; i < level.length - 12; i++, n++) sum += (level[i] - level.slice(i - 12, i + 13).reduce((a, v) => a + v, 0) / 25) ** 2;
      return Math.sqrt(sum / n);
    };
    expect(flutter('crash')).toBeLessThan(flutter('near0') * 1.8);
  });
  it('come in several versions that really differ, so that nothing repeats like a machine', () => {
    const kinds = new Map<string, Float32Array[]>();
    for (const [name, [b]] of once) if (/\d$/.test(name)) kinds.set(name.slice(0, -1), [...kinds.get(name.slice(0, -1)) ?? [], b]);
    expect([...kinds.keys()].sort()).toEqual(['baseClose', 'baseOpen', 'blast', 'boom', 'fieldClose', 'fieldOpen', 'hit', 'jetClose', 'jetOpen', 'launch', 'near', 'own', 'rocket', 'rotorClose', 'rotorOpen', 'sonic', 'squeak']);
    for (const [kind, all] of kinds) for (let i = 0; i < all.length; i++) for (let j = 0; j < i; j++) expect(loud(all[i].map((v, k) => v - all[j][k])), kind).toBeGreaterThan(0.5 * loud(all[i]));
  });
  it('keep the deep part of every bang in the middle, and give the high part some width', () => {
    const alike = (a: Float32Array, b: Float32Array) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / Math.sqrt(aa * bb); };
    const deep = (b: Float32Array) => { const k = 1 - Math.exp(-2 * Math.PI * 150 / RATE); let low = 0; return b.map(v => low += k * (v - low)); };
    for (const name of ['launch0', 'rocket0', 'hit0', 'blast0', 'near0', 'boom0', 'crash', 'thump'] as const) {
      const [l, r] = made.get(name)!, dl = deep(l), dr = deep(r);
      expect(alike(dl, dr), name).toBeGreaterThan(0.85);
      // A touchdown has no high part.
      if (name !== 'thump') expect(alike(l.map((v, i) => v - dl[i]), r.map((v, i) => v - dr[i])), name).toBeLessThan(0.93);
    }
  });
});
