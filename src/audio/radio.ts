import type { Voice } from '../sim/radio';
import type { Manner } from './kit';

/** Whose radio sounds like what. You hear only your own button, never your own signal. The defector calls on an old set, half out of tune. */
export const SPEAKS: Record<Voice, Manner | 'own'> = {
  YOU: 'own',
  TWO: 'jet', THREE: 'jet', LEAD: 'jet', FALK: 'jet', HAUKKA: 'jet', KORP: 'jet', KALYNA: 'jet', YAVIR: 'jet', BOMBER: 'jet', TRANSPORT: 'jet', UGGLA: 'jet', CARGO: 'jet',
  GROUND: 'base', TOWER: 'base', SHIP: 'base',
  TROOPS: 'field', PILOT: 'field', GUEST: 'field',
  LELEKA: 'rotor', SHERSHEN: 'rotor',
};
/** How loud the button, the faint hiss behind the words and the closing burst are. All of it stays below the warning tones. */
export const LOUD: Record<Manner, { open: number; hiss: number; close: number }> = {
  jet: { open: 0.2, hiss: 0.035, close: 0.12 }, base: { open: 0.2, hiss: 0.04, close: 0.13 }, field: { open: 0.22, hiss: 0.1, close: 0.16 }, rotor: { open: 0.22, hiss: 0.07, close: 0.14 },
};
export const OWN = 0.16;
/** A call that starts this many seconds after the last one, or sooner, is only a click: several groups talking must not become a steady noise. */
export const CROWD = 3;

/** Seconds someone holds the button to say this. With the closing burst it is over before the next call can come. */
export const talking = (text: string) => Math.min(1.7, Math.max(0.6, 0.35 + text.length * 0.032));
