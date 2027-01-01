import { JETS } from './burden';
import { AIRBRAKE, FULL_LIFT, G, type Heft, MASS, WING, defaultTuning, density, thrust, upDrag } from './flight';
import { type Vec3, clamp, len } from './math';

/** How a pilot uses the engine: metres a second short of the wanted speed at which the afterburner is lit, and at which it goes out again. */
export const PILOT = { light: 12, out: 3, /** The most throttle with a hit engine, as in your jet. */ worn: [1, 0.7, 0.45] };

/**
 * What one type of jet has. `kg`: with its usual fuel and no load. `wing` in square metres, and the thrust in kilonewtons of all its engines, without and with
 * the afterburner, where it has one: published figures of the real aircraft. `area`: its clean drag in square metres, our own estimate, which gives it
 * about the top speed it is known for. `loads`: the drag area by which its `Heft` counts a load.
 */
export interface Plant { kg: number; wing: number; dry: number; burner: number; area: number; loads: number; /** Near the ground: the share of the hardest pull that a turn may take, if it is not to turn gently there. */ low?: number }
export const PLANTS = {
  /** Yours, by the numbers of `Flight`. */
  gripen: { kg: MASS, wing: WING, dry: defaultTuning.dryThrust, burner: defaultTuning.burnerThrust, area: defaultTuning.drag * WING, loads: JETS.gripen.area, low: 0.8 },
  f35: { kg: JETS.f35.kg, wing: 42.7, dry: 125, burner: 191, area: 1.3, loads: JETS.f35.area },
  f16: { kg: JETS.f16.kg, wing: 27.9, dry: 79, burner: 129, area: 0.85, loads: JETS.f16.area },
  mig29: { kg: JETS.mig29.kg, wing: 38, dry: 99, burner: 163, area: 1.2, loads: JETS.mig29.area },
  su25: { kg: JETS.su25.kg, wing: 33.7, dry: 88, burner: 0, area: 1.9, loads: JETS.su25.area },
  su35: { kg: JETS.su35.kg, wing: 62, dry: 172, burner: 284, area: 2, loads: JETS.su35.area },
  /** Its missiles hang inside and make no drag. */ su57: { kg: 25000, wing: 78.8, dry: 176, burner: 284, area: 1.8, loads: 1.8 },
  su34: { kg: 33000, wing: 62, dry: 150, burner: 265, area: 2.4, loads: 2.4 },
} satisfies Record<string, Plant>;

/**
 * The engine, the drag and the wing of a jet that somebody else flies, by the same rules as yours. Such a jet is steered by where it should be a moment
 * later, and this says how much of that it can do: how fast it gains or loses speed, and how hard it can turn.
 */
export class Engine {
  /** As in `Flight`. */ power = 0.6; burning = false; heat = 0.5;
  private load: Heft = { mass: 1, drag: 0 };
  /** The share of its thrust that is left, and whether no engine is hit: with a hit one there is no afterburner. */
  private share = 1; private whole = true;
  constructor(readonly plant: Plant = PLANTS.gripen) {}

  /** Load and fuel, and the state of each engine: 0 whole, 1 hit, 2 failing. */
  set(load: Heft, ...states: number[]) { this.load = load; this.whole = states.every(n => !n); this.share = states.length ? states.reduce((a, n) => a + PILOT.worn[n], 0) / states.length : 1; return this; }
  get mass() { return this.plant.kg * this.load.mass; }
  /** The hardest lift the wing gives at this speed and height, in m/s². */
  lift(at: { pos: Vec3; vel: Vec3 }) { return this.air(at) * FULL_LIFT; }
  private air({ pos, vel }: { pos: Vec3; vel: Vec3 }) { const v = len(vel); return 0.5 * density(pos.y) * v * v * this.plant.wing / this.mass; }

  /** The change of speed in m/s² at this moment. `want`: what the pilot would like. `short`: metres a second missing. `lift`: what the wing gives now, in m/s², which costs speed. */
  along(at: { pos: Vec3; vel: Vec3 }, want: number, short: number, lift: number, dt: number): number {
    const p = this.plant, tune = { ...defaultTuning, drag: p.area / p.wing, dryThrust: p.dry, burnerThrust: p.burner }, v = len(at.vel) || 1, rho = density(at.pos.y), air = this.air(at);
    // What drag and the climb take away.
    const loses = air * upDrag(this.load.drag * p.loads / p.area, v, lift / air, tune) + G * at.vel.y / v, dry = thrust(1, false, rho, tune) / this.mass, need = want + loses;
    this.burning = !!p.burner && this.whole && this.power > 0.95 && this.heat < (this.burning ? 1 : 0.85) && (this.burning ? short > PILOT.out : short > PILOT.light && need > dry);
    this.power += clamp(clamp(short > PILOT.light ? 1 : need / dry, 0, this.share) - this.power, -dt * 0.5, dt * 0.5);
    this.heat += ((this.burning ? 1.15 : 0.2 + this.power * 0.45) - this.heat) * dt * (this.burning ? 0.035 : 0.07);
    const most = thrust(this.power, this.burning, rho, tune) / this.mass - loses;
    return clamp(want, most - air * AIRBRAKE, most);
  }
}
