import { describe, expect, it } from 'vitest';
import { KIT, type Name, RATE } from '../src/audio/kit';
import { climb, flameout, rundown, rushing, spoolGain, swell, turning } from '../src/audio/starting';
import { SPOOL } from '../src/sim/flight';

const SECONDS = 10, N = SECONDS * RATE, HEARD = 480, BED = 0.6;
const made = (n: Name) => KIT[n].make()[0];
/** What the muffled cockpit lets through: more of it at high power. */
function muffled(b: Float32Array, power: (t: number) => number) {
  let s1 = 0, s2 = 0, g = 0, a = 0;
  return b.map((x, i) => {
    if (i % 64 === 0) { g = Math.tan(Math.PI * (HEARD + 420 * power(i / RATE)) / RATE); a = 1 / (1 + g * (g + 2)); }
    const v1 = a * (s1 + g * (x - s2)), v2 = s2 + g * v1; s1 = 2 * v1 - s1; s2 = 2 * v2 - s2; return v2;
  });
}
/** A loop with its loudness and speed over time, following them as the mixer does. */
function loop(n: Name, gain: (t: number) => number, rate: (t: number) => number, settle = 0.25) {
  const src = made(n), out = new Float32Array(N), k = 1 / (settle * RATE);
  let p = 0, g = gain(0), r = rate(0);
  for (let i = 0; i < N; i++) {
    const t = i / RATE; g += (gain(t) - g) * k; r += (rate(t) - r) * k; p = (p + r) % src.length;
    const j = Math.floor(p), f = p - j; out[i] = (src[j] * (1 - f) + src[(j + 1) % src.length] * f) * g * BED;
  }
  return out;
}
const add = (to: Float32Array, b: Float32Array, gain = 1, from = 0) => { const o = Math.round(from * RATE); for (let i = 0; i < b.length && i + o < N; i++) to[i + o] += b[i] * gain; };
/** What a small loudspeaker plays: hardly anything deep. */
function small(b: Float32Array) { const k = 1 - Math.exp(-2 * Math.PI * 300 / RATE); let a = 0, c = 0; return b.map(v => { a += k * (v - a); const h = v - a; c += k * (h - c); return h - c; }); }
/** Loudness of every fifth of a second, in decibels. */
const levels = (b: Float32Array) => Array.from({ length: SECONDS * 5 }, (_, n) => { let s = 0; for (let i = n * RATE / 5; i < (n + 1) * RATE / 5; i++) s += b[i] ** 2; return 10 * Math.log10(s / (RATE / 5) + 1e-9); });
/** Evened out over a second, as one hears a slow change. */
const slowly = (all: number[]) => all.map((_, i) => { const near = all.slice(Math.max(0, i - 2), i + 3); return near.reduce((a, v) => a + v, 0) / near.length; });
/** How far a moment stands out above the second around it, at most. */
const bang = (all: number[]) => Math.max(...all.map((v, i) => { const near = all.slice(Math.max(0, i - 3), i + 4).sort((a, b) => a - b); return v - near[near.length >> 1]; }).slice(5));

/** The engine as engine.ts mixes it in the cockpit. */
function mixed(spin: (t: number) => number, power: (t: number) => number = () => 0, flame: (t: number) => number = () => 0) {
  const out = new Float32Array(N);
  add(out, muffled(loop('rumble', t => rushing(spin(t)).gain * (0.11 + 0.17 * power(t) + 0.16 * flame(t)), t => (0.75 + 0.3 * power(t)) * rushing(spin(t)).rate), power));
  add(out, muffled(loop('roar', t => rushing(spin(t)).gain * (0.05 + 0.3 * power(t) ** 2 + 0.12 * flame(t)), t => (0.62 + 0.42 * power(t)) * rushing(spin(t)).rate), power));
  add(out, muffled(loop('whine', t => turning(spin(t)).gain * spoolGain(power(t)), t => (0.5 + 0.5 * power(t)) * turning(spin(t)).rate), power));
  add(out, muffled(loop('burner', t => 0.9 * flame(t), () => 1, 0.07), t => power(t) + flame(t) * 400 / 420));
  return out;
}
const start = (t: number) => climb(Math.min(1, t / SPOOL.start));
/** Switched off after two seconds on the ground. */
const ends = (() => { const all: number[] = []; let turn = 1; for (let i = 0; i <= 6000; i++) { all.push(turn); if (i >= 200) turn = rundown(turn, 0, 0.01); } return (t: number) => all[Math.min(6000, Math.round(t * 100))]; })();

describe('the sound of the engine start', () => {
  it('rises in one piece to idle and on to full power, without a silence or a bang, on small loudspeakers too', () => {
    for (const power of [() => 0, (t: number) => Math.min(1, Math.max(0, t - SPOOL.start) / 2)]) for (const ear of [small, (b: Float32Array) => b]) {
      const all = levels(ear(mixed(start, power))), heard = slowly(all);
      expect(bang(all)).toBeLessThan(5);
      let top = -Infinity;
      for (const v of heard) { expect(v).toBeGreaterThan(top - 3); top = Math.max(top, v); }
    }
  });
  it('sinks away without a bang when it is switched off', () => {
    const out = mixed(ends);
    add(out, made('flameout'), flameout(0), 2);
    for (const ear of [small, (b: Float32Array) => b]) { const all = levels(ear(out)), before = all.slice(3, 10).reduce((a, v) => a + v, 0) / 7; expect(Math.max(...all.slice(10))).toBeLessThan(before + 6); }
  });
  it('drags slowly at first, runs up quickly once the fuel lights, and settles from a little above idle', () => {
    expect(climb(0)).toBe(0); expect(climb(1)).toBeCloseTo(1);
    expect(climb(0.35)).toBeLessThan(0.3); expect(climb(0.86)).toBeGreaterThan(1.02);
  });
  it('whistles on long after the engine is off, ever more slowly, and stands still in the end', () => {
    expect(ends(2 + 5)).toBeLessThan(0.55); expect(ends(2 + SPOOL.stop)).toBeGreaterThan(0.25); expect(ends(2 + 45)).toBe(0);
    let turn = 1;
    for (let i = 0; i < 6000; i++) turn = rundown(turn, 0.4, 0.01);
    expect(turn).toBeCloseTo(0.4);
  });
  it('lets the afterburner swell in without a blow: louder, and never louder than it stays', () => {
    let f = 0;
    const flames = Array.from({ length: 1001 }, (_, i) => { f = swell(f, i >= 300 && i < 700, 0.01); return f * f * (3 - 2 * f); });
    for (const ear of [small, (b: Float32Array) => b]) {
      const all = levels(ear(mixed(() => 1, () => 1, t => flames[Math.min(1000, Math.round(t * 100))]))), mean = (from: number, to: number) => all.slice(from, to).reduce((a, v) => a + v, 0) / (to - from);
      const before = mean(5, 15), lit = mean(23, 35);
      expect(lit).toBeGreaterThan(before + 3);
      expect(Math.max(...all.slice(15, 23))).toBeLessThan(lit + 1.5);
    }
  });
});
