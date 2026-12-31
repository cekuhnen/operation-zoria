/**
 * Speed and height as the player wants to read them. The game itself counts in metres and metres a second, and its sentences are
 * written in knots and feet; both are turned into the chosen units only where they are shown or spoken. Distances are always kilometres.
 */
export type Units = 'metric' | 'air';
const KNOTS = 1.944, FEET = 3.281, KMH = 1.852;
let now: Units = 'metric';
const watchers: (() => void)[] = [];
export const units = () => now;
export function setUnits(to: Units) { if (to === now) return; now = to; for (const w of watchers) w(); }
/** Calls this now, and again whenever the units change: for what is painted once and stays. */
export function withUnits(paint: () => void) { watchers.push(paint); paint(); }

/** How speed and height are lettered on the displays. */
export const letters = () => now === 'metric' ? { speed: 'KM/H', height: 'M', climb: 'M/S' } : { speed: 'KT', height: 'FT', climb: 'FPM' };
/** Metres a second, as the number on a display. */
export const speedOf = (v: number) => v * (now === 'metric' ? 3.6 : KNOTS);
/** Metres, as the number on a display. */
export const heightOf = (m: number) => m * (now === 'metric' ? 1 : FEET);
/** Height in steps that can be read at a glance: `metres` or `feet` apart. */
export const stepped = (m: number, metres: number, feet: number, round: (n: number) => number = Math.round) => { const by = now === 'metric' ? metres : feet; return round(heightOf(m) / by) * by; };
export const speedText = (v: number) => `${speedOf(v).toFixed(0)} ${letters().speed}`;
export const heightText = (m: number) => `${heightOf(m).toFixed(0)} ${letters().height}`;
/** The climb rate: metres a second to one decimal, or feet a minute in hundreds. */
export const climbText = (v: number) => now === 'metric' ? `${(Math.round(v * 10) / 10 + 0).toFixed(1)} M/S` : `${(v * 196.85 / 100 | 0) * 100} FPM`;
/** How far above you something is: kilometres to one decimal, or thousands of feet. */
export const aboveText = (m: number) => {
  const up = now === 'metric' ? Math.round(m / 100) / 10 : Math.round(m * FEET / 1000);
  return up ? `${up > 0 ? '+' : ''}${up}` : '=';
};

const number = (s: string) => +s.replace(/,/g, ''), near = (n: number, by: number) => Math.round(n / by) * by, commas = (n: number) => n.toLocaleString('en-US');
const kmh = (s: string) => { const v = number(s) * KMH; return commas(near(v, v < 100 ? 5 : 10)); };
/** An order should be a round number: 2,000 feet is 600 m, not 610. */
const metres = (s: string) => { const m = number(s) / FEET; return commas(near(m, m < 100 ? 5 : m < 300 ? 10 : m < 5000 ? 50 : 500)); };
const N = '(\\d[\\d,]*)', RULES: [RegExp, (...found: string[]) => string][] = [
  // The manual, where the lettering of the displays is explained
  [/(<b>)\+5(<\/b> beside it means )5,000 feet above/g, (_, a, b) => `${a}+1.5${b}1.5 km above`], [/FPM should be about -800/g, () => 'M/S should be about -4'],
  [/\bFPM\b/g, () => 'M/S'], [/\(KT\)/g, () => '(KM/H)'], [/\(FT\)/g, () => '(M)'],
  // What was measured keeps a decimal; what is ordered is round.
  [new RegExp(`${N} feet per minute`, 'g'), (_, n) => `${+(number(n) / 196.85).toFixed(1)} m/s`], [new RegExp(`${N} feet a minute`, 'g'), (_, n) => `${near(number(n) / 196.85, 0.5)} m/s`],
  [new RegExp(`${N} (to|and) ${N} knots`, 'g'), (_, a, to, b) => `${kmh(a)} ${to} ${kmh(b)} km/h`],
  [new RegExp(`${N} (?:knots|kt)\\b`, 'g'), (_, n) => `${kmh(n)} km/h`], [new RegExp(`${N} KT\\b`, 'g'), (_, n) => `${kmh(n)} KM/H`],
  [new RegExp(`${N} (?:feet|ft)\\b`, 'g'), (_, n) => `${metres(n)} m`],
];
/** A sentence written in knots and feet, in the units of the player. */
export function inUnits(text: string): string {
  if (now === 'metric') for (const [from, to] of RULES) text = text.replace(from, to);
  return text;
}
