/**
 * The engine below idle, `spin` from 0 standing still to 1 idle. Only its own voice is heard, rising in one piece, with nothing that comes and goes:
 * a second sound beside it was heard as an odd noise, followed by a silence. Kept apart from the mixer, so that a test can measure the whole start.
 */
/** How loud the spool is, and how fast its tones run. */
export const turning = (spin: number) => ({ gain: spin ** 0.8, rate: 0.3 + 0.7 * spin });
/** The rush and the rumble of the air through it. They hardly slow down: played slowly, deep noise falls apart into single thuds. */
export const rushing = (spin: number) => ({ gain: spin ** 1.3, rate: 0.85 + 0.15 * spin });
/** The spool in the cockpit at this power. At idle it carries the sound, for small loudspeakers hardly play the rumble. */
export const spoolGain = (power: number) => 0.05 + 0.035 * power + 0.13 * (1 - power) ** 1.6;
/** The rush that sinks away when the flame goes out. It stays within the noise around it, so it is not heard as a bang. */
export const flameout = (power: number) => 0.06 + 0.12 * power;
