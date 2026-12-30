import { type Controls, type Flight, running } from './flight';

/** The three switches above the small engine screen. */
export type Switch = 'power' | 'start' | 'engine';
/** What the cockpit shows of them: how far each cover is open and which button is lit, 0 to 1, and whether the lever is up. */
export interface Switches { power: number; start: number; powerLit: number; startLit: number; lever: boolean }
/** In flight: both covers shut, the lever up. */
export const FLYING: Switches = { power: 0, start: 0, powerLit: 1, startLit: 0, lever: true };

/** Everything that a running engine needs, at once: what the W key does. */
export function ready(c: Controls) { c.off = c.dead = c.rest = false; c.lever = true; }
function stop(c: Controls) { c.off = true; c.lever = false; c.throttle = 0; c.burner = false; }
/** Engine off, and the power by itself once the engine has run down: at the end of a flight. */
export function shutDown(c: Controls) { stop(c); c.rest = true; }
/** Engine off and nothing else, or everything on again. */
export function toggleEngine(c: Controls) { if (c.off) { ready(c); c.throttle = 0; c.burner = false; } else { stop(c); c.rest = false; } }
/** Called once per step: the power goes off when it was asked to. */
export function settle(c: Controls, s: Flight) { if (c.rest && s.onGround && s.spin < 0.5) { c.dead = true; c.rest = false; } }

/** Press one of the switches by hand. Returns what to say about it. */
export function press(which: Switch, c: Controls, s: Flight): string {
  if (which === 'power') {
    if (!s.onGround) return 'POWER stays on in the air';
    if (!c.dead && !c.off) return 'First move the ENGINE lever down';
    c.dead = !c.dead; c.rest = false;
    return c.dead ? 'Power off' : 'Power on';
  }
  if (which === 'engine') {
    if (c.lever) { stop(c); return 'Engine off'; }
    c.lever = true; c.rest = false;
    return c.dead ? 'ENGINE lever up. POWER is still off' : 'ENGINE lever up. Now press START';
  }
  if (!c.off) return running(s) ? 'The engine is running' : 'The engine is starting';
  if (c.dead) return 'First switch POWER on';
  if (!c.lever) return 'First move the ENGINE lever up';
  c.off = false;
  return 'Starting the engine';
}

/** What the switches look like now. When one key does everything, they still move one after another. */
export function shown(c: Controls, s: Flight): Switches {
  const cold = !running(s), power = !c.dead;
  return {
    power: cold && s.onGround && (power || s.awake > 0) ? 1 : 0, powerLit: power ? 1 : 0,
    // The lever waits for the displays, unless your own hand has moved it.
    lever: !!c.lever && (!!c.off || !cold || s.awake > 0.5),
    start: cold && power && c.lever && (c.off || s.awake > 0.75) ? 1 : 0, startLit: s.starting ? 1 : 0,
  };
}
/** How bright each display is while the jet wakes up, `t` from 0 to 1: first the small ones, last the head-up display. */
export function waking(t: number) {
  const on = (from: number) => Math.min(1, Math.max(0, (t - from) / 0.12));
  return { lamps: on(0.05), engine: on(0.2), horizon: on(0.4), main: t > 0.58 && t < 0.62 ? 0.5 : on(0.68), hud: t >= 0.9 };
}
