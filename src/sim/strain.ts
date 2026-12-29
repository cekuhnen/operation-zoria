import type { Controls } from './flight';
import { clamp, smooth } from './math';

/**
 * What G does to a pilot in a G-suit who tenses every muscle. Hard pulling drains the blood from the head: first the colours go, then
 * the edges of the picture, then everything, and after that the pilot faints. Pushing drives the blood up, and the picture turns red.
 */
export interface Strain { /** 0 fresh to 1 fainting. */ drain: number; /** 0 clear to 1 all red. */ red: number; /** Seconds until the pilot wakes up, 0 when awake. */ out: number; /** Strength in the hands, below 1 only after waking up. */ grip: number }
export const fresh = (): Strain => ({ drain: 0, red: 0, out: 0, grip: 1 });

/** Our own numbers: up to `bears` G a trained pilot can hold on, at 9 G for `faint` seconds. Below `push` G the picture reddens, all of it after `redden` seconds at -2 G. */
export const STRAIN = { bears: 6.5, faint: 14, recover: 5, push: -1.3, redden: 7, clear: 3, out: 5, wakes: 0.8, grip: 3 };

export function endure(s: Strain, g: number, dt: number) {
  const over = g - STRAIN.bears;
  s.red = clamp(s.red + (g < STRAIN.push ? (STRAIN.push - g) / (STRAIN.push + 2) / STRAIN.redden : -1 / STRAIN.clear) * dt, 0, 1);
  if (s.out > 0) {
    s.out = Math.max(0, s.out - dt);
    if (!s.out) { s.drain = STRAIN.wakes; s.grip = 0; }
    return;
  }
  s.grip = Math.min(1, s.grip + dt / STRAIN.grip);
  s.drain = clamp(s.drain + (over > 0 ? (over / (9 - STRAIN.bears)) ** 1.3 / STRAIN.faint : Math.max(over, -5.5) / 5.5 / STRAIN.recover) * dt, 0, 1);
  if (s.drain >= 1) s.out = STRAIN.out;
}

/** The stick as this pilot can hold it. Unconscious, the hands fall off it and the jet flies on by itself. */
export function held(s: Strain, c: Controls): Controls {
  if (s.out > 0) return { ...c, pitch: 0, roll: 0, yaw: 0, brake: false };
  return s.grip < 1 ? { ...c, pitch: c.pitch * s.grip, roll: c.roll * s.grip, yaw: c.yaw * s.grip } : c;
}

/** The other pilots feel it coming and ease off in time: the most G they still pull of `most`. */
export const eased = (s: Strain, most: number) => most <= STRAIN.bears ? most : most + (STRAIN.bears - most) * smooth(0.45, 0.7, s.drain);

/** What is left of the pilot's sight: how grey, how far the dark has closed in, and how red, each 0 to 1. */
export const sight = (s: Strain) => s.out > 0 ? { grey: 1, dark: 1, red: 0 }
  : { grey: smooth(0.25, 0.65, s.drain), dark: smooth(0.33, 0.93, s.drain), red: smooth(0.12, 0.9, s.red) };
