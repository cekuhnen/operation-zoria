import type { Strike } from '../src/sim/strike';

/** The launchers and the depot have been found already, for tests about what comes after the search. */
export function scouted(m: Strike): Strike {
  for (const t of m.sites) if (t.what !== 'radar' && t.what !== 'gun') m.spotted.add(t.id);
  if (m.selected < 0) m.selected = 0;
  return m;
}
