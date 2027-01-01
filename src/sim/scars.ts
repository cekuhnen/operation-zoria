import type { Vec3 } from './math';
import type { Wreck } from './wreck';

/** What stays on the ground after an impact, for the rest of the mission. */
export interface Scar {
  id: number; /** On the ground. */ pos: Vec3;
  /** A crater from a bomb, burnt ground under something that blew up, or the place where an aircraft came down. */ what: 'crater' | 'burnt' | 'wreck';
  /** Which aircraft lies there. */ of?: Wreck['kind'];
  /** Nothing of its hull lies there: it came apart in the air. */ bare?: boolean;
  /** Radius in metres: of the hole, or of the burnt ground. */ size: number;
  /** The way it was going, as a compass heading in radians: pieces lie further that way. */ way: number;
  /** Seconds since the impact. */ age: number;
}

/** Radius of the hole a weapon leaves, metres. A real 230 kg bomb digs one about 10 m across in soft ground. */
export const HOLE = { gbu: 5.2, mk: 5.2, sdb: 3.4, asm: 4.5, ffar: 0.8 } as const;
/** For each aircraft: the burnt ground (radius in metres), how large its smoke is, and how long it burns fiercely, in seconds. */
export const CRASH: Record<Wreck['kind'], { burnt: number; smoke: number; burns: number }> = {
  drone: { burnt: 6, smoke: 0.35, burns: 120 }, decoy: { burnt: 3, smoke: 0.12, burns: 40 }, jet: { burnt: 7, smoke: 0.4, burns: 120 }, cruise: { burnt: 11, smoke: 0.55, burns: 180 },
  helo: { burnt: 12, smoke: 0.8, burns: 300 }, hind: { burnt: 13, smoke: 0.85, burns: 300 },
  su35: { burnt: 17, smoke: 1, burns: 360 }, su57: { burnt: 17, smoke: 1, burns: 360 }, mig31: { burnt: 19, smoke: 1.1, burns: 360 }, su24: { burnt: 18, smoke: 1, burns: 360 }, gripen: { burnt: 14, smoke: 0.9, burns: 300 }, f35: { burnt: 16, smoke: 1, burns: 360 }, f16: { burnt: 14, smoke: 0.9, burns: 300 }, mig29: { burnt: 15, smoke: 1, burns: 360 }, redmig29: { burnt: 15, smoke: 1, burns: 360 }, su34: { burnt: 19, smoke: 1.1, burns: 400 }, su25: { burnt: 15, smoke: 1, burns: 360 }, redsu25: { burnt: 15, smoke: 1, burns: 360 }, tp84: { burnt: 32, smoke: 1.5, burns: 600 }, globaleye: { burnt: 22, smoke: 1.2, burns: 420 }, cargojet: { burnt: 32, smoke: 1.5, burns: 480 }, tu95: { burnt: 42, smoke: 1.8, burns: 600 },
};
/** Seconds that a bomb crater goes on smoking. */
const STEAM = 100;
/** More than this many are never kept: the oldest small ones go first. */
export const MOST = 80;

/** The smoke over a scar now: how large the column is, how hot its foot (1 is open flames) and how dense. Nothing once it is out. */
export function smoulder(s: Scar): { size: number; heat: number; solid: number } | null {
  // The explosion itself still covers the place at first.
  const rise = Math.min(1, Math.max(0, (s.age - 4) / 10));
  if (!rise) return null;
  if (s.what === 'wreck') {
    const c = CRASH[s.of!], out = Math.min(1, Math.max(0, (s.age - c.burns) / (c.burns * 0.6)));
    // Once the fuel is gone it smoulders on until you leave.
    return { size: c.smoke * (1 - 0.3 * out), heat: 1 - out, solid: rise * (1 - 0.2 * out) };
  }
  if (s.what === 'burnt' || s.size < 2 || s.age > STEAM) return null;
  return { size: s.size * 0.022, heat: 0, solid: rise * 0.6 * Math.min(1, (STEAM - s.age) / 50) };
}

/** Make room, but never by taking away an aircraft while there is something smaller. */
export function thin(list: Scar[]) {
  while (list.length > MOST) { const i = list.findIndex(s => s.what !== 'wreck'); list.splice(Math.max(0, i), 1); }
}
