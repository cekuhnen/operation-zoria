import { type Controls, type Flight, running } from './flight';

/** The covered buttons: two above the small engine screen, which each switch their thing on and off, and two above the standby horizon: the fire extinguisher, and all weapons on and off. */
export type Switch = 'power' | 'engine' | 'fire' | 'weapons';
/** How the cockpit shows them. Each name is lit while its thing is on: green, or amber while the engine starts or the extinguisher works. Red is to be pressed now. */
export interface Switches { powerLit: boolean; engineLit: 'off' | 'starting' | 'on'; /** 1 while the cover of the extinguisher has to stand open. */ fire: number; fireLit: 'off' | 'now' | 'working'; /** 1 as long as you can fire. */ weapons: number }
/** In flight: power and engine on, nothing burns, the weapons off. */
export const FLYING: Switches = { powerLit: true, engineLit: 'on', fire: 0, fireLit: 'off', weapons: 0 };
/** Everything off, in the shelter. */
export const COLD: Switches = { powerLit: false, engineLit: 'off', fire: 0, fireLit: 'off', weapons: 0 };

/** Seconds a cover stands open after its button was pressed, and while it waits for somebody to press it. */
export const COVER = 2, WAITING = 6;
/** Seconds a cover needs to rise. Until then nobody can reach the button, so that a double click only opens it. */
export const RISE = 0.3;
const none = (): Record<Switch, number> => ({ power: 0, engine: 0, fire: 0, weapons: 0 });
/** The covers. By hand, the first press only opens one and the second reaches the button below it. A cover also flips up when its own thing goes on or off in another way, with a key for example. It shuts by itself. Only the extinguisher's stays open for as long as it is needed. */
export class Covers {
  private was: Record<Switch, boolean> | null = null;
  private left = none();
  /** How long each has been open. */
  private up = none();
  /** Another flight begins: all shut, and nothing has been pressed. */
  reset() { this.was = null; this.left = none(); this.up = none(); }
  private stands(k: Switch) { return this.left[k] > 0 || k === 'fire' && !!this.was?.fire; }
  /** A hand on one of them: it opens the cover, or finds it still rising, or presses the button. */
  touch(k: Switch): 'opens' | 'rises' | 'pressed' {
    if (!this.stands(k)) { this.left[k] = WAITING; this.up[k] = 0; return 'opens'; }
    return this.up[k] < RISE ? 'rises' : 'pressed';
  }
  /** Which of them stand open now. */
  step(w: Switches, dt: number): Record<Switch, boolean> {
    const on = { power: w.powerLit, engine: w.engineLit !== 'off', fire: w.fire > 0, weapons: w.weapons > 0 }, open = {} as Record<Switch, boolean>, was = this.was;
    for (const k of Object.keys(on) as Switch[]) {
      const stood = this.stands(k);
      // The weapons lose their power together with everything else: that is not their own button.
      const moved = !!was && was[k] !== on[k] && !(k === 'weapons' && was.power !== on.power);
      this.left[k] = moved ? COVER : Math.max(0, this.left[k] - dt);
      open[k] = this.left[k] > 0 || k === 'fire' && on.fire;
      this.up[k] = open[k] && stood ? this.up[k] + dt : 0;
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
/** Without power the weapons are off too, and stay off when it comes back. */
function dark(c: Controls) { c.dead = c.safe = true; c.rest = false; }
/** Called once per step: the power goes off when it was asked to. */
export function settle(c: Controls, s: Flight) { if (c.rest && s.onGround && s.spin < 0.5) dark(c); }

/** Press one of the buttons by hand. Returns what to say about it. */
export function press(which: Exclude<Switch, 'fire'>, c: Controls, s: Flight): string {
  if (which === 'power') {
    if (!s.onGround) return 'POWER stays on in the air';
    if (!c.dead && !c.off) return 'First switch ENGINE off';
    if (c.dead) c.dead = c.rest = false; else dark(c);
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
