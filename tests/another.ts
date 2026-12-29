import type { Armed } from '../src/sim/armed';
import type { Flight } from '../src/sim/flight';

/** After a launch the weapons stay on the same target, so a pilot who wants the next one chooses it: here the one that is easiest to reach. */
export function another(m: Armed, s: Flight) { m.pick((m as unknown as { best(s: Flight): number }).best(s)); }
