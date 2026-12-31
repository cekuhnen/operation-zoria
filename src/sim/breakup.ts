import type { Airframe } from './airframe';
import type { Quat, Vec3 } from './math';
import { hash2 } from './terrain';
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
  /** How hard they are thrown: 1 is usual. */ force: number;
}

/** Throws one number from 0 to 1 after the other. No two hits get the same ones, but a mission that is flown again exactly the same way does. */
export type Dice = () => number;
export function dice(a: number, b: number): Dice { let k = 0; return () => hash2(Math.round(a) * 31 + ++k * 17, Math.round(b) + k * 101); }
/** Somewhere between these two. */
export const between = (roll: Dice, from: number, to: number) => from + (to - from) * roll();

const FIN = { left: 'leftfin', right: 'rightfin' } as const, FINS = ['leftfin', 'rightfin'] as const;
/** A piece, and what hangs on it. A drone carries its fins on its wings and its propeller on the engine, a cruise missile has the fins and the pod on its tail. */
function whole(kind: Fragile, c: Chunk): Chunk[] {
  if (kind === 'cruise') return c === 'tail' ? ['tail', 'engine', ...FINS] : [c];
  return c === 'left' || c === 'right' ? [c, FIN[c]] : c === 'engine' && kind !== 'jet' ? ['engine', 'prop'] : [c];
}
/**
 * What comes off in the air at the moment of the hit. Rounds cut off the wing they hit, or break the body behind the wings or at the neck. The
 * fragments of a missile reach all of it, so more goes at once. When it breaks at the neck, only the nose with its warhead falls on as the
 * wreck, and everything else is a piece.
 */
export function tornOff(kind: Fragile, frame: Airframe, how: Exclude<Fate, '' | 'blast'>, by: 'gun' | 'missile', roll: Dice): Chunk[] {
  const cruise = kind === 'cruise', out = new Set<Chunk>(), off = (...list: Chunk[]) => { for (const c of list) for (const p of whole(kind, c)) out.add(p); };
  const luck = roll(), side = roll() < 0.5 ? 'left' as const : 'right' as const, other = (s: 'left' | 'right') => s === 'left' ? 'right' as const : 'left' as const;
  const back = cruise ? 'tail' : 'engine', neck = () => off(...thrown(kind));
  if (how === 'engine') {
    // The propeller flies off, or the engine breaks out of its mounts.
    if (frame.state('engine') === 2) { if (cruise || luck < 0.3) off('engine'); else if (kind !== 'jet') off('prop'); }
  } else if (how === 'guidance') { if (luck < 0.6) off(FIN[side]); else if (luck < 0.8) off(...FINS); }
  else {
    const l = frame.condition('left'), r = frame.condition('right'), worse = l === r ? side : l < r ? 'left' : 'right';
    for (const s of ['left', 'right'] as const) if (frame.state(s) === 2) off(s);
    const cut = out.size > 0;
    if (by === 'missile') {
      if (!cut) off(worse);
      if (luck < 0.35) off(back);
      else if (luck < 0.55) neck();
      else if (luck < 0.72) off('left', 'right');
      else if (luck < 0.87) off('left', 'right', back);
      else off(...FINS);
    } else if (cut) { if (luck < 0.15) off(back); else if (luck < 0.3) off(cruise ? 'engine' : FIN[other(worse)]); }
    else if (luck < 0.55) off(back);
    else if (luck < 0.78) neck();
    else off(back, side);
  }
  return [...out];
}

/** What a warhead throws out of its own fireball. */
export const thrown = (kind: Fragile): Chunk[] => ['body', 'left', 'right', 'leftfin', 'rightfin', 'engine', ...(kind === 'cruise' ? ['tail' as const] : kind === 'jet' ? [] : ['prop' as const])];
/** The same, without what the warhead has blown to scraps: another piece or two each time. */
export const scattered = (kind: Fragile, roll: Dice): Chunk[] => thrown(kind).filter(() => roll() > 0.2);
/** What shakes loose later, on the way down, and after how many seconds. */
export function shaken(kind: Fragile, torn: readonly Chunk[], how: Exclude<Fate, '' | 'blast'>, roll: Dice): { at: number; chunks: Chunk[] }[] {
  const gone = new Set(torn), out: { at: number; chunks: Chunk[] }[] = [];
  if (gone.has('body')) return out;
  // Only something that whirls round is torn apart by the wind. Otherwise it loses something small at most.
  const wild = how === 'break', loose: Chunk[] = wild ? ['left', 'right', kind === 'cruise' ? 'tail' : 'engine', ...FINS] : [...FINS, kind === 'cruise' ? 'engine' : 'prop'];
  let at = 0;
  for (let n = 0, chance = wild ? 0.6 : 0.3; n < 3 && roll() < chance; n++, chance *= 0.6) {
    at += between(roll, 0.5, wild ? 3 : 5);
    const chunks = whole(kind, loose[Math.floor(roll() * loose.length)]).filter(c => thrown(kind).includes(c) && !gone.has(c));
    if (!chunks.length) continue;
    for (const c of chunks) gone.add(c);
    out.push({ at, chunks });
  }
  return out;
}
/** Only its nose is left. */
export const beheaded = (torn: readonly Chunk[]) => torn.includes('body');
/** Without the back of its hull nothing holds the nose forward. A nose on its own falls straight. */
export const tailless = (kind: string, torn: readonly Chunk[]) => !beheaded(torn) && torn.includes(kind === 'cruise' ? 'tail' : 'engine');
/** What still hung on it and jumps out of the impact. The crushed hull stays in its hole. */
export const strewn = (kind: Fragile, torn: readonly Chunk[]): Chunk[] => thrown(kind).filter(c => c !== 'body' && !torn.includes(c));
/** Which way it rolls: towards the wing it has lost, -1 is left. Nothing if both or neither are there. */
export const lean = (torn: readonly Chunk[]) => Number(torn.includes('right')) - Number(torn.includes('left'));
