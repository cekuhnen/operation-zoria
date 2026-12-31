import { type Controls, type Flight, running } from './flight';

/** The covered buttons: two above the small engine screen, which each switch their thing on and off, and two above the standby horizon: the fire extinguisher, and all weapons on and off. */
export type Switch = 'power' | 'engine' | 'fire' | 'weapons';
/** How the cockpit shows them. Each name is lit while its thing is on: green, or amber while the engine starts or the extinguisher works. Red is to be pressed now. */
export interface Switches { powerLit: boolean; engineLit: 'off' | 'starting' | 'on'; /** 1 while the cover of the extinguisher has to stand open. */ fire: number; fireLit: 'off' | 'now' | 'working'; /** 1 as long as you can fire. */ weapons: number }
/** In flight: power and engine on, nothing burns, the weapons off. */
export const FLYING: Switches = { powerLit: true, engineLit: 'on', fire: 0, fireLit: 'off', weapons: 0 };
/** Everything off, in the shelter. */
export const COLD: Switches = { powerLit: false, engineLit: 'off', fire: 0, fireLit: 'off', weapons: 0 };

/** Seconds a cover stands open after its button was pressed. */
export const COVER = 2;
/** The covers: each one flips up when its own thing goes on or off, whichever way that was done, and shuts by itself. Only the extinguisher's stays open for as long as it is needed. */
export class Covers {
  private was: Record<Switch, boolean> | null = null;
  private left: Record<Switch, number> = { power: 0, engine: 0, fire: 0, weapons: 0 };
  /** Another flight begins: all shut, and nothing has been pressed. */
  reset() { this.was = null; this.left = { power: 0, engine: 0, fire: 0, weapons: 0 }; }
  /** Which of them stand open now. */
  step(w: Switches, dt: number): Record<Switch, boolean> {
    const on = { power: w.powerLit, engine: w.engineLit !== 'off', fire: w.fire > 0, weapons: w.weapons > 0 }, open = {} as Record<Switch, boolean>;
    for (const k of Object.keys(on) as Switch[]) {
      this.left[k] = this.was && this.was[k] !== on[k] ? COVER : Math.max(0, this.left[k] - dt);
      open[k] = k === 'fire' ? on.fire : this.left[k] > 0;
    }
    this.was = on;
    return open;
  }
}

/** Everything that a running engine needs, at once: what Shift+S does. */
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

/** What the buttons look like now. When one key does everything, they still go on one after another. The cover of the extinguisher opens when the engine burns, and stays open once the bottle is used. */
export function shown(c: Controls, s: Flight, d: { fire: number | null; bottle: boolean; smothered: number } | null = null): Switches {
  const power = !c.dead, engine = power && !c.off && (running(s) || s.awake > 0.75);
  return {
    powerLit: power, engineLit: !engine ? 'off' : running(s) ? 'on' : 'starting',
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
