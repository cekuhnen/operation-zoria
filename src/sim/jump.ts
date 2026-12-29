import { BURDEN } from './burden';
import { type Store } from './loadout';
import { SEEKERS } from './weapons';

/**
 * A heavy weapon is thrown off the wing: the jet jumps up and settles again. For a bomb of `kg` kilograms, `rise` metres and `nose` radians
 * give its size, `ease` how many seconds it takes to unfold. Only the pilot sees and feels it: the flight computer brings the jet back to
 * where it was going, so the flight itself goes on as if nothing had happened.
 */
const JUMP = { kg: 230, rise: 0.9, nose: 0.024, ease: 0.5, most: 1.6, over: 6 };
export interface Drop { at: number; size: number }
/** What is dropped makes the jet jump. A missile slides forward off its rail and does not. */
export function dropped(kind: Store, at: number): Drop | null {
  const { glide, skim } = SEEKERS[kind];
  return glide === undefined && !skim ? null : { at, size: Math.min(JUMP.most, (BURDEN[kind].kg / JUMP.kg) ** 0.6) };
}
/** Metres up, radians nose up and G more than the flight itself has, at this moment. */
export function jump(drops: readonly Drop[], now: number): { rise: number; nose: number; g: number } {
  const sum = { rise: 0, nose: 0, g: 0 };
  for (const d of drops) {
    const x = (now - d.at) / JUMP.ease;
    if (x < 0 || x > JUMP.over / JUMP.ease) continue;
    const fade = d.size * Math.exp(-x);
    sum.rise += JUMP.rise * x * x * fade;
    sum.nose += JUMP.nose * x * fade;
    sum.g += JUMP.rise * (2 - 4 * x + x * x) * fade / JUMP.ease ** 2 / 9.81;
  }
  return sum;
}
