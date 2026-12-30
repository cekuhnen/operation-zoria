import type { Armed } from '../src/sim/armed';
import { type Store } from '../src/sim/loadout';

/** What a sensible pilot does with U: press it until the weapon fits the target. Does nothing if no other one on board fits. */
export function swap(m: Armed) {
  const w = m.weapons, t = m.aim, fits = (k: Store | null) => !!k && (!t || w.suits(k, t));
  if (!w.away && !w.rails.some(k => k !== w.kind && fits(k))) return;
  do m.switch(); while (!fits(w.kind));
}
/** Nor does a sensible pilot keep a weapon that cannot hit the new target: the jet may offer one again. */
export function refit(m: Armed) {
  const w = m.weapons, t = m.aim;
  if (t && !w.suits(w.kind, t)) w['chosen'] = false;
}
