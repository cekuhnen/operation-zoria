import { type Flight, axes } from './flight';
import { type Vec3, dot, len, v3 } from './math';
import { clearLine } from './radar';
import { clouded } from './skies';

const DEG = 180 / Math.PI;
/** The target camera: how far it sees, how far it turns away from the nose, and how much of the picture a target fills. */
export const LENS = { far: 20000, turn: 120 / DEG, fill: 0.4, wide: 40 / DEG, tight: 0.35 / DEG, hold: 2.5, speck: 0.06 };
/** Further off the nose than the camera turns. A strapped-in pilot cannot see it either. */
export const behind = (s: Flight, at: Vec3) => { const d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z); return dot(d, axes(s.att).fwd) < Math.cos(LENS.turn) * Math.max(1, len(d)); };
/** How far to the side it lies on the map, from 0 straight ahead to pi straight behind. */
export function bearingOff(s: Flight, at: Vec3) {
  const { fwd } = axes(s.att), x = at.x - s.pos.x, z = at.z - s.pos.z;
  return Math.abs(Math.atan2(fwd.x * z - fwd.z * x, fwd.x * x + fwd.z * z));
}
export type Blind = 'NO CONTACT' | 'TOO FAR' | 'BEHIND YOU' | 'HIDDEN' | 'CLOUD';
/** Width of the picture as an angle, or why there is none. */
export type Look = { wide: number; blind: null } | { wide: 0; blind: Blind };

/** Heat or colour: as the pilot chose, and otherwise colour by day and heat in the dark. */
export const showsHeat = (chosen: boolean | null, dark: boolean) => chosen ?? dark;

/** Steering to the target, the window also says why it has no picture. Steering elsewhere, such as home after the job is done, it is only there while the target can be seen. */
export const worthShowing = (look: Look, steering: boolean) => steering || look.blind === null;

/** It sees no more than you could: not through hills or a closed layer of cloud, not behind you, and nothing that is only a report by radio. */
export function lookThrough(s: Flight, at: Vec3 | null, size: number, /** A closed layer of cloud hangs over the land. */ overcast = false): Look {
  if (!at) return { wide: 0, blind: 'NO CONTACT' };
  const d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z), range = Math.max(1, len(d));
  // Even at the strongest zoom, a small thing far away is only a speck.
  if (range > LENS.far || size / range < LENS.tight * LENS.speck) return { wide: 0, blind: 'TOO FAR' };
  if (behind(s, at)) return { wide: 0, blind: 'BEHIND YOU' };
  if (!clearLine(s.pos, v3(at.x, at.y + 3, at.z))) return { wide: 0, blind: 'HIDDEN' };
  if (overcast && clouded(at.y, s.pos.y)) return { wide: 0, blind: 'CLOUD' };
  return { wide: Math.min(LENS.wide, Math.max(LENS.tight, 2 * Math.atan(size / LENS.fill / 2 / range))), blind: null };
}
