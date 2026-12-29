import { type Kind, type Loadout, isArmed, loadingTime, missileCount } from '../sim/loadout';

/** One short line from the crew chief that fits what you chose. */
export function chiefSays(kind: Kind, l: Loadout, full: boolean, /** Hardest turn in G with this load. */ turn: number): string {
  if (!isArmed(kind)) return l.pod ? 'No weapons today, only the camera pod. Bring back good pictures.' : 'No weapons today. Clean jet, she will be quick.';
  const n = missileCount(l);
  if (!n) return 'Only the cannon? Then you will have to get close.';
  if (full && n >= 6) return 'Full tanks and a full load. She will feel heavy until you burn some off.';
  if (turn < 7.5) return 'That is a lot to carry. Do not try to turn with anyone.';
  if (full) return 'Full tanks. She will be heavy at first.';
  if (loadingTime(l) <= 60) return 'Light load. You will be rolling soon.';
  return n >= 6 ? 'Every hand is on it. Give us a moment.' : 'Good choice. We are on it.';
}
