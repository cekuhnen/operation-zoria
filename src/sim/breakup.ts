import type { Airframe } from './airframe';
import type { Quat, Vec3 } from './math';
import type { Fate } from './unmanned';

/** What a drone or cruise missile comes apart into. `nose` holds the warhead, `body` the tank. On a cruise missile the fins are its tailplanes, `tail` is the back of its hull and `engine` the pod below. */
export type Chunk = 'tail' | 'nose' | 'body' | 'left' | 'right' | 'leftfin' | 'rightfin' | 'engine' | 'prop';
export type Fragile = 'drone' | 'decoy' | 'jet' | 'cruise';
const FRAGILE = new Set<string>(['drone', 'decoy', 'jet', 'cruise']);
export const fragile = (kind: string): kind is Fragile => FRAGILE.has(kind);

/** The moment at which pieces come off a drone or cruise missile. The picture takes them from here; they hurt nobody. */
export interface Breakup {
  id: number; kind: Fragile; pos: Vec3; vel: Vec3; att: Quat; age: number;
  /** Torn off in flight, thrown out of a fireball, or out of the place where it hit the ground. */ how: 'air' | 'blast' | 'ground';
  chunks: Chunk[]; /** The pieces burn. */ hot: boolean; /** How many scraps of skin fly as well. */ scraps: number;
}

const FIN = { left: 'leftfin', right: 'rightfin' } as const;
/**
 * What comes off in the air. Rounds cut off the wing they hit, or the tail with the engine. The fragments of a missile reach all of it, so
 * more goes at once. `odd`, from 0 to 1, makes one hit differ from the next.
 */
export function tornOff(kind: Fragile, frame: Airframe, how: Exclude<Fate, '' | 'blast'>, by: 'gun' | 'missile', odd: number): Chunk[] {
  const cruise = kind === 'cruise', out = new Set<Chunk>(), fins = () => { out.add('leftfin'); out.add('rightfin'); };
  // A drone carries its fins on its wings, a cruise missile on its tail.
  const tail = () => { out.add('engine'); if (cruise) { out.add('tail'); fins(); } else out.add('prop'); }, wing = (s: 'left' | 'right') => { out.add(s); if (!cruise) out.add(FIN[s]); };
  if (how === 'engine') { if (frame.state('engine') === 2) out.add(cruise ? 'engine' : 'prop'); }
  else if (how === 'guidance') out.add(odd < 0.5 ? 'leftfin' : 'rightfin');
  else {
    const l = frame.condition('left'), r = frame.condition('right'), worse = l === r ? odd < 0.5 ? 'left' : 'right' : l < r ? 'left' : 'right';
    for (const s of ['left', 'right'] as const) if (frame.state(s) === 2) wing(s);
    const cut = out.size > 0;
    if (by === 'missile') {
      if (!cut) wing(worse);
      if (odd * 7 % 1 < 0.7) tail(); else fins();
    } else if (!cut) tail();
  }
  // The jet drone has no propeller.
  if (kind === 'jet') out.delete('prop');
  return [...out];
}

/** What a warhead throws out of its own fireball. */
export const thrown = (kind: Fragile): Chunk[] => ['body', 'left', 'right', 'leftfin', 'rightfin', 'engine', ...(kind === 'cruise' ? ['tail' as const] : kind === 'jet' ? [] : ['prop' as const])];
/** Without the back of its hull nothing holds the nose forward. */
export const tailless = (kind: string, torn: readonly Chunk[]) => torn.includes(kind === 'cruise' ? 'tail' : 'engine');
/** What still hung on it and jumps out of the impact. The crushed hull stays in its hole. */
export const strewn = (kind: Fragile, torn: readonly Chunk[]): Chunk[] => thrown(kind).filter(c => c !== 'body' && !torn.includes(c));
/** Which way it rolls: towards the wing it has lost, -1 is left. Nothing if both or neither are there. */
export const lean = (torn: readonly Chunk[]) => Number(torn.includes('right')) - Number(torn.includes('left'));
