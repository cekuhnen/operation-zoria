import { type Heft, defaultTuning } from './flight';
import { TANK } from './fuel';
import { type Loadout, RAILS, STORES, type Store, loadout } from './loadout';

/**
 * What hangs under a jet: `kg` and drag `area` in square metres for each one, and for the rack that holds several.
 * The weights are those of comparable real weapons. The drag areas are our own estimates.
 */
export const BURDEN: Record<Store | 'pod' | 'russian' | 'long', { kg: number; area: number; rack?: { kg: number; area: number } }> = {
  ir: { kg: 88, area: 0.02 }, rdr: { kg: 190, area: 0.045 }, ag: { kg: 218, area: 0.075 }, arm: { kg: 360, area: 0.075 }, gbu: { kg: 230, area: 0.07 },
  sdb: { kg: 125, area: 0.02, rack: { kg: 147, area: 0.05 } }, mk: { kg: 230, area: 0.035, rack: { kg: 40, area: 0.03 } }, asm: { kg: 650, area: 0.12 },
  // The rockets sit inside their pod, so only the pod makes drag.
  ffar: { kg: 10.5, area: 0, rack: { kg: 40, area: 0.07 } },
  pod: { kg: 200, area: 0.06 },
  /** The heat seeker of an Su-35. */ russian: { kg: 105, area: 0.025 },
  /** The long-range missile of a MiG-31, half sunk into its belly. */ long: { kg: 490, area: 0.05 },
};
/**
 * The jets without a load: kilograms with the usual `fuel` on board, that fuel, and drag area. This is how they fly without a `Heft`.
 * With more fuel they are heavier, and they get lighter as they burn it.
 */
export const JETS = { gripen: { kg: 8000 + TANK.normal, fuel: TANK.normal, area: defaultTuning.drag * 50 }, su35: { kg: 24700, fuel: 5700, area: 4 }, mig31: { kg: 30800, fuel: 9000, area: 5 }, f35: { kg: 19300, fuel: 6000, area: 2.6 }, f16: { kg: 12300, fuel: 3000, area: 1.9 }, mig29: { kg: 14300, fuel: 3000, area: 2.6 }, su25: { kg: 14600, fuel: 3000, area: 2.8 } };
/** Kilograms with this load and this fuel. */
export const weigh = (b: Burden, jet: keyof typeof JETS, fuel: number) => JETS[jet].kg - JETS[jet].fuel + fuel + b.kg;

export interface Burden { kg: number; area: number }
/** `left`: how many still hang on each station, if some are gone. */
export function burden(l: Loadout, left?: readonly number[]): Burden {
  const sum = l.pod ? { kg: BURDEN.pod.kg, area: BURDEN.pod.area } : { kg: 0, area: 0 };
  RAILS.forEach((_, i) => {
    const w = l.rails[i];
    if (!w) return;
    const { kg, area, rack } = BURDEN[w], n = left ? left[i] : STORES[w].each;
    sum.kg += kg * n + (rack?.kg ?? 0);
    sum.area += area * n + (rack?.area ?? 0);
  });
  return sum;
}
/** The same load weighs less on a big jet. */
export const heft = (b: Burden, jet: keyof typeof JETS, fuel: number): Heft => ({ mass: weigh(b, jet, fuel) / JETS[jet].kg, drag: b.area / JETS[jet].area });
const some = (what: 'russian' | 'long', n: number): Burden => ({ kg: BURDEN[what].kg * n, area: BURDEN[what].area * n });
/** An Su-35 with this many missiles and this much fuel. */
export const russian = (missiles: number, fuel: number) => heft(some('russian', missiles), 'su35', fuel);
/** A MiG-31 with this many heat seekers, this much fuel and its long-range missiles. */
export const foxhound = (missiles: number, fuel: number, far = 4) => { const a = some('russian', missiles), b = some('long', far); return heft({ kg: a.kg + b.kg, area: a.area + b.area }, 'mig31', fuel); };
/** Another Gripen with this load and this much fuel. */
export const gripenHung = (l: Loadout, fuel: number) => heft(burden(l), 'gripen', fuel);
/** Another Gripen with this many of one missile and this much fuel. */
export const gripenWith = (missiles: number, kind: Store, fuel: number) => heft(burden(loadout(missiles, false, kind)), 'gripen', fuel);
/** An F-35 with this many radar hunters in its bays, where they weigh something but make no drag. */
export const lightning = (hunters: number, fuel: number) => heft({ kg: BURDEN.arm.kg * hunters, area: 0 }, 'f35', fuel);
/** A MiG-29 with this many radar hunters under its wings, and an F-16 with this many radar missiles. */
export const fulcrum = (hunters: number, fuel: number) => heft({ kg: BURDEN.arm.kg * hunters, area: BURDEN.arm.area * hunters }, 'mig29', fuel);
export const falcon = (missiles: number, fuel: number) => heft({ kg: BURDEN.rdr.kg * missiles, area: BURDEN.rdr.area * missiles }, 'f16', fuel);
/** An Su-25 with this many heat seekers, and with its bombs or without. */
export const rook = (missiles: number, bombs: boolean, fuel: number) => { const a = some('russian', missiles), b = BURDEN.mk; return heft({ kg: a.kg + (bombs ? 4 * b.kg : 0), area: a.area + (bombs ? 4 * b.area : 0) }, 'su25', fuel); };
/** What load and fuel leave of the hardest pull and the top speed, for aircraft that fly by such limits. */
export const laden = (h: Heft, pull: number, fast: number): [number, number] => [pull / Math.max(1, h.mass), fast / Math.sqrt(1 + h.drag)];
/** The hardest turn in G that the flight computer allows with this load and fuel. */
export const hardest = (h: Heft) => defaultTuning.maxG / Math.max(1, h.mass);
