import { FUEL_MAX, type Flight } from './flight';
import type { Level } from './levels';
import { LOAD_TIME, type Loadout } from './loadout';
import { homeFuel } from './nav';

/** Kilograms. Full is what a real Gripen E carries inside; normal is quicker to fill. `rate` a second on the ground. `margin`: how early the call to go home comes, `again`: how much more is needed before it can come a second time. */
export const TANK = { normal: 2000, full: FUEL_MAX, rate: 1400 / LOAD_TIME.fuel, margin: 150, again: 600 };
/** What is in the tanks when you roll out. On Cadet they are always full, and it costs no time. */
export const startFuel = (level: Level, load: Loadout) => level === 'cadet' || load.full ? TANK.full : TANK.normal;
/** Just enough to get home, or less. */
export const lowFuel = (s: Pick<Flight, 'pos' | 'fuel'>) => s.fuel < homeFuel(s.pos).need + TANK.margin;
export const kilos = (n: number) => `${(Math.round(n / 10) * 10).toLocaleString('en-GB')} kg`;

/** Watches the tanks: one call when it is time to go home, and the hose on the ground. */
export class Fuel {
  /** The ground crew is filling the tanks. */
  hose = false;
  private called = false;

  /** Returns true when the call to go home is due. */
  step(s: Flight, over: boolean, dt: number): boolean {
    this.hose = !over && s.flown && s.onGround && Math.hypot(s.vel.x, s.vel.y, s.vel.z) === 0 && s.fuel < TANK.full;
    if (this.hose) s.fuel = Math.min(TANK.full, s.fuel + TANK.rate * dt);
    const { need } = homeFuel(s.pos);
    if (s.fuel > need + TANK.again) this.called = false;
    if (this.called || s.onGround || !lowFuel(s)) return false;
    return this.called = true;
  }
  /** For the line of text at the top. */
  note(s: Flight): string {
    if (this.hose) return `Refuelling: ${kilos(s.fuel)} of ${kilos(TANK.full)}. Take off as soon as you have enough`;
    return s.fuel <= 0 && !s.onGround ? 'No fuel left. Glide to the runway' : '';
  }
}
