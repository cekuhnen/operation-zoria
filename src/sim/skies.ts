import { FIELD } from './terrain';
import type { Task } from './sortie';

/** Time of day and weather. They change what you see and what the infrared sensor sees, never how the jet flies or how radars work. */
export type Sky = 'evening' | 'day' | 'night' | 'cloud';
export const SKIES: Sky[] = ['evening', 'day', 'night', 'cloud'];
export const SKY_NAMES: Record<Sky, string> = { evening: 'Evening', day: 'Clear day', night: 'Night', cloud: 'Low cloud' };
/** Metres above the airfield where the cloud layer begins and ends. */
export const CLOUD = { base: 420, top: 900, edge: 70 };
export const cloudBase = () => FIELD.elevation + CLOUD.base, cloudTop = () => FIELD.elevation + CLOUD.top;
/** Does a closed layer of cloud lie between two heights? */
export const clouded = (a: number, b: number) => Math.max(a, b) > cloudBase() && Math.min(a, b) < cloudTop();
/** What a mission looks like unless the pilot chooses otherwise: raids come at night, campaigns see all of it. */
export function usualSky(task: Pick<Task, 'kind' | 'step' | 'setup' | 'place'>): Sky {
  if (task.setup?.sky) return task.setup.sky;
  if (task.kind === 'night') return 'night';
  if (task.step) return SKIES[(task.step.number - 1) % SKIES.length];
  // Sunset colours suit the snow, and the ports sleep.
  if (task.place === 'lapland') return task.kind === 'duel' ? 'evening' : 'day';
  if (task.place === 'odesa') return task.kind === 'raid' ? 'night' : task.kind === 'low' || task.kind === 'bombers' ? 'day' : 'evening';
  return ({ intercept: 'evening', escorts: 'day', raid: 'night', duel: 'day', strike: 'evening', ships: 'cloud', sub: 'day', low: 'evening', boats: 'evening', column: 'day', silent: 'day', radars: 'day', bombers: 'day', defector: 'day', transport: 'day', bear: 'day', corridor: 'day', depot: 'evening', train: 'day', command: 'day', airfield: 'evening', glide: 'day', advance: 'day', geese: 'day', northwester: 'day', night: 'night', road: 'day', four: 'day', bridge: 'evening', rescue: 'day', hornets: 'day', rooks: 'day', owl: 'day', ghost: 'day', shadow: 'day' } as const)[task.kind];
}
export const nextSky = (s: Sky) => SKIES[(SKIES.indexOf(s) + 1) % SKIES.length];
