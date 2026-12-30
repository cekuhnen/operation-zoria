import { type Controls, type Flight, running } from './flight';

/** The covered buttons: two above the small engine screen, which each switch their thing on and off, and two above the standby horizon: the fire extinguisher, and all weapons on and off. */
export type Switch = 'power' | 'engine' | 'fire' | 'weapons';
/** What the cockpit shows of them: how far each cover is open, 0 to 1, and how each button is lit: green for on, amber while the engine starts or the extinguisher works, red to be pressed now. */
export interface Switches { power: number; engine: number; powerLit: boolean; engineLit: 'off' | 'starting' | 'on'; fire: number; fireLit: 'off' | 'now' | 'working'; /** The cover stands open and the button is lit as long as you can fire. */ weapons: number }
/** In flight: power and engine on, nothing burns, the weapons off, every cover shut. */
export const FLYING: Switches = { power: 0, engine: 0, powerLit: true, engineLit: 'on', fire: 0, fireLit: 'off', weapons: 0 };

/** Everything that a running engine needs, at once: what the W key does. */
export function ready(c: Controls) { c.off = c.dead = c.rest = false; }
function stop(c: Controls) { c.off = true; c.throttle = 0; c.burner = false; }
/** Engine off, and the power by itself once the engine has run down: at the end of a flight. */
export function shutDown(c: Controls) { stop(c); c.rest = c.safe = true; }
/** Engine off and nothing else, or everything on again. */
export function toggleEngine(c: Controls) { if (c.off) { ready(c); c.throttle = 0; c.burner = false; } else { stop(c); c.rest = false; } }
/** Called once per step: the power goes off when it was asked to. */
export function settle(c: Controls, s: Flight) { if (c.rest && s.onGround && s.spin < 0.5) { c.dead = true; c.rest = false; } }

/** Press one of the buttons by hand. Returns what to say about it. */
export function press(which: Exclude<Switch, 'fire'>, c: Controls, s: Flight): string {
  if (which === 'power') {
    if (!s.onGround) return 'POWER stays on in the air';
    if (!c.dead && !c.off) return 'First switch ENGINE off';
    c.dead = !c.dead; c.rest = false;
    return c.dead ? 'Power off' : 'Power on. Next is ENGINE';
  }
  if (c.dead) return 'First switch POWER on';
  if (which === 'weapons') { c.safe = !c.safe; return c.safe ? 'Weapons off' : 'Weapons on'; }
  c.rest = false;
  if (!c.off) { stop(c); return 'Engine off'; }
  c.off = false;
  return 'Starting the engine';
}

/** What the buttons look like now. On the ground their covers stand open, so that you see what is on. When one key does everything, they still move one after another. The cover of the extinguisher opens when the engine burns, and stays open once the bottle is used. */
export function shown(c: Controls, s: Flight, d: { fire: number | null; bottle: boolean; smothered: number } | null = null): Switches {
  const power = !c.dead, engine = power && (!!c.off || running(s) || s.awake > 0.75);
  return {
    power: s.onGround && (power || s.awake > 0) ? 1 : 0, powerLit: power,
    engine: engine && (s.onGround || !running(s)) ? 1 : 0, engineLit: c.off || !engine ? 'off' : running(s) ? 'on' : 'starting',
    fire: d && (d.fire !== null || !d.bottle) ? 1 : 0,
    fireLit: !d || d.fire === null ? 'off' : d.smothered > 0 ? 'working' : d.bottle && Math.floor(s.time * 4) % 2 === 0 ? 'now' : 'off',
    weapons: power && !c.safe ? 1 : 0,
  };
}
/** How bright each display is while the jet wakes up, `t` from 0 to 1: first the small ones, last the head-up display. */
export function waking(t: number) {
  const on = (from: number) => Math.min(1, Math.max(0, (t - from) / 0.12));
  return { lamps: on(0.05), engine: on(0.2), horizon: on(0.4), main: t > 0.58 && t < 0.62 ? 0.5 : on(0.68), hud: t >= 0.9 };
}
