import { smooth } from '../sim/math';

/**
 * The engine below idle, `spin` from 0 standing still to 1 idle. Only its own voice is heard, rising in one piece, with nothing that comes and goes:
 * a second sound beside it was heard as an odd noise, followed by a silence. Kept apart from the mixer, so that a test can measure the whole start.
 */

/**
 * How fast the spool is heard to turn while it starts, after a film of an F-16's engine on its test stand: the starter drags it slowly to a quarter,
 * the fuel lights and it runs up quickly, a little past idle, and settles.
 */
export const climb = (spin: number) => 0.25 * smooth(0, 0.4, spin) + 0.8 * smooth(0.3, 0.88, spin) - 0.05 * smooth(0.86, 1, spin);
/** The same a moment after it was switched off. The air brakes it, hard at first and then less and less, so it whistles on long after it gives no more power. `mill` is what the wind of the flight keeps up. */
export const rundown = (turn: number, mill: number, dt: number) => Math.max(Math.min(turn, mill), turn - (turn * turn / 4.8 + 0.008) * dt);
/** How much of the flame is heard, 0 to 1, a moment later. It swells in and sinks away: on the test stand it only grew louder, in 0.7 seconds, without any blow. */
export const swell = (flame: number, lit: boolean, dt: number) => lit ? Math.min(1, flame + dt / 0.8) : Math.max(0, flame - dt / 1.3);
/** How loud the spool is, and how fast its tones run. */
export const turning = (spin: number) => ({ gain: spin ** 0.5 * smooth(0, 0.12, spin), rate: 0.3 + 0.7 * spin });
/** The rush and the rumble of the air through it. They hardly slow down: played slowly, deep noise falls apart into single thuds. */
export const rushing = (spin: number) => ({ gain: spin ** 1.3, rate: 0.85 + 0.15 * spin });
/** The spool in the cockpit at this power. At idle it carries the sound, for small loudspeakers hardly play the rumble. */
export const spoolGain = (power: number) => 0.05 + 0.035 * power + 0.13 * (1 - power) ** 1.6;
/** The rush that sinks away when the flame goes out. It stays within the noise around it, so it is not heard as a bang. */
export const flameout = (power: number) => 0.06 + 0.12 * power;
