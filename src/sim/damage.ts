import { Airframe, GRIPEN, type Part, type State } from './airframe';
import type { Controls, Flight } from './flight';
import { clamp } from './math';

/** Short names for the displays. */
export const LABEL: Record<Part, string> = { radar: 'RADAR', electrics: 'ELEC', fuselage: 'FRAME', left: 'L WING', right: 'R WING', fuel: 'FUEL', hydraulics: 'HYD', tail: 'FIN', engine: 'ENGINE', engine2: 'ENGINE 2', engine3: 'ENGINE 3', engine4: 'ENGINE 4', warhead: 'WARHEAD', guns: 'GUNS' };
export const NAME: Record<Part, string> = { radar: 'radar', electrics: 'electrics', fuselage: 'fuselage', left: 'left wing', right: 'right wing', fuel: 'fuel tank', hydraulics: 'hydraulics', tail: 'fin', engine: 'engine', engine2: 'engine', engine3: 'engine', engine4: 'engine', warhead: 'warhead', guns: 'guns' };
/** What the pilot is told when a part is damaged, and when it fails. */
const NEWS: Partial<Record<Part, [string, string]>> = {
  engine: ['Engine hit: no afterburner, 70% power', 'Engine failing: 45% power'],
  fuel: ['Fuel tank hit: losing fuel', 'Fuel tank torn open: losing fuel fast'],
  left: ['Left wing hit: slower roll, losing fuel', 'Left wing torn: the jet pulls left'],
  right: ['Right wing hit: slower roll, losing fuel', 'Right wing torn: the jet pulls right'],
  hydraulics: ['Hydraulics hit: no airbrake in flight', 'Hydraulics failing: the controls are weak'],
  electrics: ['Electrics hit: missiles lock slowly', 'Electrics out: no radar, no missile lock'],
  radar: ['Radar hit: it still works', 'Radar lost: steering by ground reports'],
  tail: ['Fin hit: weak rudder', 'Fin badly damaged: no rudder, slower roll'],
  fuselage: ['Fuselage hit: turn less hard', 'Fuselage close to breaking. Go home'],
};
/** What each state of a part leaves of the stick: [pitch, roll]. */
const STICK: Partial<Record<Part, [[number, number], [number, number]]>> = {
  left: [[1, 0.85], [0.75, 0.65]], right: [[1, 0.85], [0.75, 0.65]], hydraulics: [[1, 0.9], [0.7, 0.65]], tail: [[1, 1], [1, 0.8]], fuselage: [[0.9, 1], [0.7, 0.85]],
};
/** Seconds a fire burns before it reaches the tanks, and how long the engine must run slowly to put it out. The extinguisher holds the fire down for `held` seconds, and then `quick` seconds of low power are enough. */
export const FIRE = { limit: 30, out: 4, power: 0.4, held: 8, quick: 1 };
/** A leak stops here: the last tank is sealed off. A torn tank leaves less. */
const RESERVE = [1200, 600];

/**
 * What enemy fire does to your jet, part by part. The computer evens out light damage, as in the real Gripen,
 * and an undamaged jet flies exactly as it always did.
 */
export class Damage extends Airframe {
  /** The worst state each part reached on this flight. Repairs do not change it. */
  readonly worst = new Map<Part, State>();
  private calm = 0;
  /** The one bottle of the extinguisher is still full. */
  bottle = true;
  /** Seconds that the extinguisher still holds the fire down. */
  smothered = 0;
  private airborne = false;
  constructor() { super(GRIPEN); }

  /** Note what broke and return the most serious news. `chance` decides whether a torn tank or a failing engine burns. */
  report(worse: Part[], chance: number): string {
    for (const p of worse) this.worst.set(p, Math.max(this.worst.get(p) ?? 0, this.state(p)) as State);
    const dire = worse.some(p => (p === 'engine' || p === 'fuel') && this.state(p) === 2);
    if (dire && this.fire === null && chance < 0.6) { this.fire = this.calm = this.smothered = 0; return 'Fire! Throttle back and use the extinguisher'; }
    const p = [...worse].sort((a, b) => this.condition(a) - this.condition(b))[0];
    return (p && NEWS[p]?.[this.state(p) - 1]) ?? '';
  }
  /** The ground crew mends everything. The tanks are filled separately, see fuel.ts. */
  repair() { this.renew(); this.bottle = true; this.smothered = 0; }
  /** Empty the bottle into the engine bay. With the engine still running fast, fuel goes on feeding the fire and it comes back. */
  extinguish(power: number): string {
    if (this.fire === null) return 'Nothing is burning. Keep the extinguisher';
    if (!this.bottle) return this.smothered > 0 ? 'The extinguisher is working. Throttle back (S)' : 'The extinguisher is empty. Throttle back (S)';
    this.bottle = false;
    this.smothered = FIRE.held;
    return power < FIRE.power ? 'Extinguisher fired' : 'Extinguisher fired. Throttle back (S) now, or the fire comes back';
  }

  /** Time to go home. */
  get grave() { return this.fire !== null || this.faults.some(p => this.state(p) === 2); }
  /** How much longer missiles take to lock on. */
  get lockDelay() { return [1, 2, Infinity][this.state('electrics')]; }

  /** The controls as the damaged jet can follow them. */
  limit(c: Controls): Controls {
    // Broken in the air: it rolls over the wing that is worse off and drops its nose, whatever the stick says.
    if (this.lost) return { ...c, pitch: -0.2, roll: this.state('right') > this.state('left') ? 0.3 : -0.3, yaw: 0, throttle: 0, burner: false, brake: false };
    if (!this.faults.length) return c;
    let pitch = 1, roll = 1;
    for (const p of this.faults) { const k = STICK[p]?.[this.state(p) - 1]; if (k) { pitch = Math.min(pitch, k[0]); roll = Math.min(roll, k[1]); } }
    const engine = this.state('engine'), fin = this.state('tail');
    // A torn wing lifts less, and past a point the computer can no longer hide it.
    const drift = this.airborne ? (+(this.state('right') === 2) - +(this.state('left') === 2)) * 0.035 : 0;
    return {
      ...c, pitch: c.pitch * pitch, roll: clamp(c.roll * roll + drift, -1, 1), yaw: c.yaw * [1, 0.5, this.airborne ? 0 : 0.5][fin],
      throttle: Math.min(c.throttle, [1, 0.7, 0.45][engine]), burner: c.burner && !engine, brake: c.brake && !(this.airborne && this.state('hydraulics')),
    };
  }

  /** Leaks and fire. Returns news, if there is any. */
  step(s: Flight, dt: number): string {
    this.airborne = !s.onGround;
    const floor = RESERVE[+(['fuel', 'left', 'right'] as const).some(p => this.state(p) === 2)];
    if (this.leak && !s.onGround && s.fuel > floor) s.fuel = Math.max(floor, s.fuel - this.leak * dt);
    if (this.fire === null) return '';
    const held = this.smothered > 0;
    if (held) this.smothered = Math.max(0, this.smothered - dt); else this.fire += dt;
    this.calm = s.power < FIRE.power ? this.calm + dt : 0;
    if (this.calm < (held ? FIRE.quick : FIRE.out) && !s.onGround) return held && !this.smothered ? 'The fire is back. Throttle back (S)' : '';
    this.fire = null;
    this.smothered = 0;
    return 'The fire is out. Go gently on the engine';
  }
  /** The fire has reached the tanks. */
  get burnt() { return this.fire !== null && this.fire > FIRE.limit; }

  /** For the display: the most urgent fault, and how many more there are. */
  get headline(): { text: string; bad: boolean } | null {
    const f = this.faults, more = (n: number) => n > 0 ? ` +${n}` : '';
    if (this.fire !== null) return { text: `FIRE${more(f.length)}`, bad: true };
    return f.length ? { text: LABEL[f[0]] + more(f.length - 1), bad: this.state(f[0]) === 2 } : null;
  }
  /** For the debriefing: what was hit, the worst first. */
  get story() {
    const list = [...this.worst].sort((a, b) => b[1] - a[1]).map(([p, s]) => `${NAME[p]} ${s === 2 ? 'badly damaged' : 'damaged'}`);
    return !list.length ? 'only scratches' : list.slice(0, 3).join(', ') + (list.length > 3 ? ` and ${list.length - 3} more` : '');
  }
  /** Share of the points for bringing the jet back whole, 0 to 1. */
  get kept() { return Math.max(0, 1 - [...this.worst.values()].reduce<number>((n, s) => n + (s === 2 ? 0.25 : 0.1), 0)); }
}
