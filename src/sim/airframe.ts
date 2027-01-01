import { axes } from './flight';
import { type Quat, type Vec3, dot, len, norm, scale, v3 } from './math';

/** Everything that can be hit. `engine2` exists only on aircraft with two, `engine3` and `engine4` only on the Tu-95, from its left wingtip to its right; `warhead` is also ammunition or cargo; on vehicles and ships `fuselage` is the chassis or hull. */
export type Part = 'warhead' | 'guns' | 'radar' | 'electrics' | 'fuselage' | 'left' | 'right' | 'fuel' | 'hydraulics' | 'tail' | 'engine' | 'engine2' | 'engine3' | 'engine4';
/** 0 works, 1 is damaged and still does part of its job, 2 has failed. */
export type State = 0 | 1 | 2;
/** Where a part sits, in metres: right, up and ahead of the middle. `r` is its size. */
export interface Spot { part: Part; at: [number, number, number]; r: number }
export type Plan = Spot[];
/** A hole in the skin: the place and the way the round was going, as the aircraft sees them. */
export interface Mark { at: Vec3; way: Vec3 }
export interface Trail { part: Part; pos: Vec3; kind: 'smoke' | 'fuel' | 'fire' }

/** Gripen E: 15.2 m long, 8.6 m across. */
export const GRIPEN: Plan = [
  { part: 'radar', at: [0, 0, 6.3], r: 0.8 }, { part: 'electrics', at: [0, 0.2, 3.7], r: 0.9 }, { part: 'fuselage', at: [0, 0, 1.4], r: 1.1 },
  { part: 'left', at: [-2.7, -0.1, -2], r: 1.6 }, { part: 'right', at: [2.7, -0.1, -2], r: 1.6 },
  { part: 'fuel', at: [0, 0.3, -0.8], r: 1 }, { part: 'hydraulics', at: [0, -0.5, -2.8], r: 0.7 },
  { part: 'tail', at: [0, 2.1, -5.2], r: 1 }, { part: 'engine', at: [0, 0, -5.4], r: 0.9 },
];
/** Su-35: 22 m long, 15.3 m across, two engines side by side and two fins. */
export const SU35: Plan = [
  { part: 'radar', at: [0, 0, 9], r: 1 }, { part: 'electrics', at: [0, 0.5, 6], r: 1.1 }, { part: 'fuselage', at: [0, 0, 2.5], r: 1.5 },
  { part: 'left', at: [-4.6, 0, -2], r: 2.5 }, { part: 'right', at: [4.6, 0, -2], r: 2.5 },
  { part: 'fuel', at: [0, 0.3, -1.2], r: 1.4 }, { part: 'hydraulics', at: [0, -0.2, -4], r: 0.9 },
  { part: 'tail', at: [0, 2.4, -8], r: 1.5 }, { part: 'engine', at: [-1.3, -0.3, -7.2], r: 1.1 }, { part: 'engine2', at: [1.3, -0.3, -7.2], r: 1.1 },
];
/** Su-57: 20.1 m long, 14.1 m across, a flat body with two engines far apart and two small fins. */
export const SU57: Plan = [
  { part: 'radar', at: [0, 0, 8.4], r: 0.9 }, { part: 'electrics', at: [0, 0.3, 5.6], r: 1.1 }, { part: 'fuselage', at: [0, 0, 2], r: 1.5 },
  { part: 'left', at: [-4.5, 0, -3.4], r: 2.2 }, { part: 'right', at: [4.5, 0, -3.4], r: 2.2 },
  { part: 'fuel', at: [0, 0.3, -1.6], r: 1.4 }, { part: 'hydraulics', at: [0, 0, -4.6], r: 0.9 },
  { part: 'tail', at: [0, 1.3, -5.6], r: 1.5 }, { part: 'engine', at: [-1.5, -0.2, -5.6], r: 1.1 }, { part: 'engine2', at: [1.5, -0.2, -5.6], r: 1.1 },
];
/** MiG-31: 22.7 m long, 13.5 m across, two very large engines close together and two fins. */
export const MIG31: Plan = [
  { part: 'radar', at: [0, 0, 9.2], r: 1 }, { part: 'electrics', at: [0, 0.4, 5.8], r: 1.2 }, { part: 'fuselage', at: [0, 0, 2], r: 1.7 },
  { part: 'left', at: [-4, 0.35, -2.4], r: 2.3 }, { part: 'right', at: [4, 0.35, -2.4], r: 2.3 },
  { part: 'fuel', at: [0, 0.3, -1.4], r: 1.6 }, { part: 'hydraulics', at: [0, 0.4, -4.6], r: 0.9 },
  { part: 'tail', at: [0, 2.2, -8.2], r: 1.7 }, { part: 'engine', at: [-1, -0.2, -7.6], r: 1.1 }, { part: 'engine2', at: [1, -0.2, -7.6], r: 1.1 },
];
/** F-35A: 15.7 m long, 10.7 m across, one engine and two fins. */
export const F35: Plan = [
  { part: 'radar', at: [0, 0, 6.6], r: 0.8 }, { part: 'electrics', at: [0, 0.2, 4], r: 1 }, { part: 'fuselage', at: [0, 0, 1.4], r: 1.4 },
  { part: 'left', at: [-3.4, 0, -1.4], r: 1.7 }, { part: 'right', at: [3.4, 0, -1.4], r: 1.7 },
  { part: 'fuel', at: [0, 0.4, -0.8], r: 1.2 }, { part: 'hydraulics', at: [0, -0.5, -3.2], r: 0.8 },
  { part: 'tail', at: [0, 1.6, -5], r: 1.4 }, { part: 'engine', at: [0, 0, -5.2], r: 1 },
];
/** F-16C: 15 m long, 10 m across, one engine and one fin. */
export const F16: Plan = [
  { part: 'radar', at: [0, 0.1, 6.4], r: 0.8 }, { part: 'electrics', at: [0, 0.3, 3.8], r: 0.9 }, { part: 'fuselage', at: [0, 0, 1.2], r: 1.1 },
  { part: 'left', at: [-3, 0, -1.2], r: 1.6 }, { part: 'right', at: [3, 0, -1.2], r: 1.6 },
  { part: 'fuel', at: [0, 0.4, -0.6], r: 1 }, { part: 'hydraulics', at: [0, -0.2, -3], r: 0.7 },
  { part: 'tail', at: [0, 2.3, -5.4], r: 1.1 }, { part: 'engine', at: [0, 0, -5.2], r: 0.9 },
];
/** MiG-29: 17.3 m long, 11.4 m across, two engines well apart and two fins. */
export const MIG29: Plan = [
  { part: 'radar', at: [0, 0.1, 7.2], r: 0.9 }, { part: 'electrics', at: [0, 0.5, 4.6], r: 1 }, { part: 'fuselage', at: [0, 0.1, 1.6], r: 1.3 },
  { part: 'left', at: [-3.7, 0.1, -1.4], r: 1.8 }, { part: 'right', at: [3.7, 0.1, -1.4], r: 1.8 },
  { part: 'fuel', at: [0, 0.4, -0.8], r: 1.1 }, { part: 'hydraulics', at: [0, 0.1, -3.4], r: 0.8 },
  { part: 'tail', at: [0, 1.9, -5.8], r: 1.6 }, { part: 'engine', at: [-0.95, -0.4, -5.4], r: 1 }, { part: 'engine2', at: [0.95, -0.4, -5.4], r: 1 },
];
/** Su-34: 23.3 m long, 14.7 m across, a flat nose with two seats side by side, two engines and two fins. */
export const SU34: Plan = [
  { part: 'radar', at: [0, 0, 9.8], r: 1.1 }, { part: 'electrics', at: [0, 0.4, 6.4], r: 1.4 }, { part: 'fuselage', at: [0, 0, 2.6], r: 1.6 },
  { part: 'left', at: [-4.5, 0, -2], r: 2.4 }, { part: 'right', at: [4.5, 0, -2], r: 2.4 },
  { part: 'fuel', at: [0, 0.3, -1.2], r: 1.5 }, { part: 'hydraulics', at: [0, -0.2, -4.2], r: 1 },
  { part: 'tail', at: [0, 2.4, -8.2], r: 1.6 }, { part: 'engine', at: [-1.35, -0.4, -7.4], r: 1.1 }, { part: 'engine2', at: [1.35, -0.4, -7.4], r: 1.1 },
];
/** Su-24M: 22.5 m long, two engines side by side, one fin. */
export const SU24: Plan = [
  { part: 'radar', at: [0, 0, 9.3], r: 1 }, { part: 'electrics', at: [0, 0.4, 6], r: 1.2 }, { part: 'fuselage', at: [0, 0, 2.2], r: 1.6 },
  { part: 'left', at: [-4.2, 0.5, -1.4], r: 2.2 }, { part: 'right', at: [4.2, 0.5, -1.4], r: 2.2 },
  { part: 'fuel', at: [0, 0.4, -1.4], r: 1.5 }, { part: 'hydraulics', at: [0, -0.2, -4.4], r: 0.9 },
  { part: 'tail', at: [0, 2.9, -8.2], r: 1.5 }, { part: 'engine', at: [-0.75, -0.1, -7.4], r: 1 }, { part: 'engine2', at: [0.75, -0.1, -7.4], r: 1 },
];
/** Su-25: 15.5 m long with its probe, 14.4 m across, a long straight wing, one fin, and an engine on each side of the body. The cockpit sits in a tub of titanium. */
export const SU25: Plan = [
  { part: 'radar', at: [0, 0, 6], r: 0.6 }, { part: 'electrics', at: [0, 0.3, 4.4], r: 0.9 }, { part: 'fuselage', at: [0, 0, 1.4], r: 1.2 },
  { part: 'left', at: [-4.2, 0.5, -0.2], r: 2.2 }, { part: 'right', at: [4.2, 0.5, -0.2], r: 2.2 },
  { part: 'fuel', at: [0, 0.4, -1], r: 1 }, { part: 'hydraulics', at: [0, 0, -4], r: 0.8 },
  { part: 'tail', at: [0, 2, -6.2], r: 1.4 }, { part: 'engine', at: [-1.05, -0.1, -1.8], r: 1 }, { part: 'engine2', at: [1.05, -0.1, -1.8], r: 1 },
];
/** Attack helicopter with two rotors above each other: 14 m long without them. Two engines side by side count as one. */
export const HELO: Plan = [
  { part: 'electrics', at: [0, 0, 5.4], r: 1.1 }, { part: 'fuselage', at: [0, 0, 2.2], r: 1.3 }, { part: 'fuel', at: [0, -0.2, -0.6], r: 1.1 },
  { part: 'left', at: [-2.3, 0, 0.4], r: 1.2 }, { part: 'right', at: [2.3, 0, 0.4], r: 1.2 },
  { part: 'engine', at: [0, 1.1, 0], r: 1.4 }, { part: 'tail', at: [0, 0.6, -5.6], r: 1.4 },
];
/** Mi-24: 17.5 m long without its rotor, two cockpits in the nose, stub wings, two engines side by side that count as one, and a tail rotor. */
export const HIND: Plan = [
  { part: 'electrics', at: [0, 0, 6.2], r: 1.1 }, { part: 'fuselage', at: [0, 0, 2.6], r: 1.4 }, { part: 'fuel', at: [0, -0.2, -0.8], r: 1.1 },
  { part: 'left', at: [-2.4, 0, 0.2], r: 1.2 }, { part: 'right', at: [2.4, 0, 0.2], r: 1.2 },
  { part: 'engine', at: [0, 1.2, 1], r: 1.4 }, { part: 'tail', at: [0, 0.8, -7.6], r: 1.5 },
];
/** Tp 84 Hercules: 29.8 m long, 40.4 m across. Its four engines count in pairs, the two on the left and the two on the right. */
export const TP84: Plan = [
  { part: 'radar', at: [0, -0.4, 14], r: 1.2 }, { part: 'electrics', at: [0, 0.8, 10.5], r: 1.8 }, { part: 'fuselage', at: [0, 0, 3], r: 2.6 },
  { part: 'left', at: [-12.5, 2, 1.4], r: 4.5 }, { part: 'right', at: [12.5, 2, 1.4], r: 4.5 },
  { part: 'fuel', at: [0, 2.1, 1], r: 2 }, { part: 'hydraulics', at: [0, -0.6, -4], r: 1.6 },
  { part: 'tail', at: [0, 5, -12.5], r: 2.8 }, { part: 'engine', at: [-7.3, 1.7, 4.6], r: 2.6 }, { part: 'engine2', at: [7.3, 1.7, 4.6], r: 2.6 },
];

/** Saab GlobalEye: 30.3 m long, 28.7 m across, two engines on the rear body and the long radar on its back. */
export const GLOBALEYE: Plan = [
  { part: 'radar', at: [0, 3.1, 2.1], r: 1.9 }, { part: 'electrics', at: [0, 0, 9], r: 1.5 }, { part: 'fuselage', at: [0, 0, 1], r: 1.9 },
  { part: 'left', at: [-7.5, -0.7, -2.8], r: 3.2 }, { part: 'right', at: [7.5, -0.7, -2.8], r: 3.2 },
  { part: 'fuel', at: [0, -1, 0], r: 1.6 }, { part: 'hydraulics', at: [0, 0, -6], r: 1.3 },
  { part: 'tail', at: [0, 3.4, -11.5], r: 2.4 }, { part: 'engine', at: [-2.46, 0.4, -6.5], r: 1.7 }, { part: 'engine2', at: [2.46, 0.4, -6.5], r: 1.7 },
];
/** Civil cargo jet: 54.9 m long, 47.6 m across, two engines under its wings. */
export const CARGOJET: Plan = [
  { part: 'radar', at: [0, -0.5, 25], r: 1.4 }, { part: 'electrics', at: [0, 0.5, 20.5], r: 2.2 }, { part: 'fuselage', at: [0, 0, 3], r: 3.4 },
  { part: 'left', at: [-14, -0.5, -4], r: 5 }, { part: 'right', at: [14, -0.5, -4], r: 5 },
  { part: 'fuel', at: [0, -1.6, 1], r: 2.4 }, { part: 'hydraulics', at: [0, -1, -9], r: 1.8 },
  { part: 'tail', at: [0, 6, -23], r: 4 }, { part: 'engine', at: [-7.9, -2.75, 5.4], r: 2.4 }, { part: 'engine2', at: [7.9, -2.75, 5.4], r: 2.4 },
];

/** Tu-95MS: 46.2 m long, 50.1 m across, four engines on its wings and two guns in its tail. */
export const TU95: Plan = [
  { part: 'radar', at: [0, -1, 19], r: 1.2 }, { part: 'electrics', at: [0, 0.4, 15], r: 1.5 }, { part: 'fuselage', at: [0, 0, 3], r: 1.7 },
  { part: 'left', at: [-17, -0.4, -5], r: 4 }, { part: 'right', at: [17, -0.4, -5], r: 4 },
  { part: 'fuel', at: [0, 0.4, -2.5], r: 1.6 }, { part: 'hydraulics', at: [0, -0.4, -9], r: 1.3 },
  { part: 'tail', at: [0, 4, -19.5], r: 3 }, { part: 'guns', at: [0, 0.1, -23.4], r: 1 },
  { part: 'engine', at: [-13, -0.4, -2.5], r: 1.7 }, { part: 'engine2', at: [-6.4, -0.1, 0.5], r: 1.9 }, { part: 'engine3', at: [6.4, -0.1, 0.5], r: 1.9 }, { part: 'engine4', at: [13, -0.4, -2.5], r: 1.7 },
];

/** A fighter or bomber of 22 m on its wheels, or one made of wood, as a target on the ground: its bombs and its body, its wings, its engines and its nose. */
export const PARKED: Plan = [
  { part: 'warhead', at: [0, -0.4, 0], r: 2.6 }, { part: 'left', at: [-4.4, 0, -2], r: 2.4 }, { part: 'right', at: [4.4, 0, -2], r: 2.4 }, { part: 'engine', at: [0, -0.2, -7.2], r: 2.2 }, { part: 'electrics', at: [0, 0.3, 6.5], r: 2 },
];

/** Attack drone: 3.5 m long, 2.5 m across. The warhead sits in the nose and the engine at the back. */
export const DRONE: Plan = [
  { part: 'warhead', at: [0, 0, 1.1], r: 0.35 }, { part: 'electrics', at: [0, 0, 0.4], r: 0.3 }, { part: 'fuel', at: [0, 0, -0.3], r: 0.35 }, { part: 'fuselage', at: [0, 0, -0.9], r: 0.3 },
  { part: 'left', at: [-0.8, 0, -0.9], r: 0.45 }, { part: 'right', at: [0.8, 0, -0.9], r: 0.45 }, { part: 'engine', at: [0, 0, -1.6], r: 0.35 },
];
/** Cruise missile: 7.5 m long with small wings, a tail and the engine below. */
export const CRUISE: Plan = [
  { part: 'electrics', at: [0, 0, 3], r: 0.4 }, { part: 'warhead', at: [0, 0, 1.6], r: 0.5 }, { part: 'fuel', at: [0, 0, 0.2], r: 0.5 }, { part: 'fuselage', at: [0, 0, -1.1], r: 0.45 },
  { part: 'left', at: [-1, 0, -0.1], r: 0.5 }, { part: 'right', at: [1, 0, -0.1], r: 0.5 }, { part: 'engine', at: [0, -0.5, -2.2], r: 0.45 }, { part: 'tail', at: [0, 0.4, -3.2], r: 0.5 },
];

const DAMAGED = 0.65, FAILED = 0.3;
/** Fuel lost in kilograms a second: from the main tank and from the tanks in the wings. */
const LEAK = { fuel: [0, 6, 14], wing: [0, 3, 7] };

/**
 * Top speed in metres a second of a jet with two engines, by the state of the worse and of the other one. A hit engine means no
 * afterburner on either, as for the fighters in duel.ts, and these are the speeds that leaves them.
 */
const TWIN: [number, number, number][] = [[Infinity, 0, 0], [250, 225, 0], [210, 180, 150]];
export const twinTop = (f: Airframe, whole: number) => { const a = f.state('engine'), b = f.state('engine2'); return Math.min(whole, TWIN[Math.max(a, b)][Math.min(a, b)]); };

/** Aircraft whose skin shows where rounds and splinters went in. A Tu-95 keeps account of its own holes. */
const SKINNED = new Set<Plan>([GRIPEN, SU35, SU57, MIG29, MIG31, SU34, SU25, SU24, F16, F35, HELO, HIND, TP84, GLOBALEYE, CARGOJET, PARKED]);
/** Holes that are kept at most, and those that one warhead leaves. */
const HOLES = { most: 60, burst: 14 };
/** A world direction or offset as the aircraft itself sees it: right, up, ahead. */
export function inside(att: Quat, d: Vec3): Vec3 { const { right, up, fwd } = axes(att); return v3(dot(d, right), dot(d, up), dot(d, fwd)); }

/**
 * An aircraft made of parts; vehicles and ships use it too. Nothing here is a single number for the whole: a round damages what lies in its
 * path, a warhead what is near it. The aircraft is lost when a wing or the fuselage gives way, or by fire.
 */
export class Airframe {
  /** Condition of each part: 1 is new, 0 is destroyed. */
  private wear = new Map<Part, number>();
  /** Where rounds went in, for aircraft that show it. */
  marks: Mark[] = [];
  /** Seconds a fire has been burning, or nothing. */
  fire: number | null = null;
  /** Where that fire is. */
  private seat: Part | null = null;
  /** `flow`: how much of a fighter's leak runs out of something smaller. */
  constructor(readonly plan: Plan, private flow = 1) { this.renew(); }

  protected renew() { this.fire = this.seat = null; this.marks = []; for (const s of this.plan) this.wear.set(s.part, 1); }
  has(p: Part) { return this.wear.has(p); }
  condition(p: Part) { return this.wear.get(p) ?? 1; }
  state(p: Part): State { const c = this.condition(p); return c <= FAILED ? 2 : c <= DAMAGED ? 1 : 0; }
  /** Parts that no longer work as they should, the worst first. */
  get faults(): Part[] { return this.plan.map(s => s.part).filter(p => this.state(p)).sort((a, b) => this.condition(a) - this.condition(b)); }
  /** Not a scratch. */
  get whole() { return this.fire === null && this.plan.every(s => this.condition(s.part) >= 1); }
  /** What broke the aircraft apart, if anything did. */
  get lost(): Part | null { return (['fuselage', 'left', 'right'] as const).find(p => this.condition(p) <= 0) ?? null; }
  /** Kilograms of fuel lost each second. */
  get leak() { return this.flow * (LEAK.fuel[this.state('fuel')] + LEAK.wing[this.state('left')] + LEAK.wing[this.state('right')]); }
  /** A crew would take it home: on fire, hit in several places, or without something important. */
  get crippled() { const f = this.faults; return this.fire !== null || f.length > 1 || f.some(p => this.state(p) === 2 && p !== 'radar' && p !== 'tail'); }
  /** The radar needs power as well as its own antenna. */
  get radarLost() { return this.state('radar') === 2 || this.state('electrics') === 2; }

  /** Take over the condition of every part, in the order of the plan, and whether it burns. */
  wearAs(wear: number[], burns: boolean) {
    this.plan.forEach((s, i) => this.wear.set(s.part, wear[i]));
    this.fire = burns ? this.fire ?? 0 : null;
    if (!burns) this.seat = null;
  }

  /** Keep a part from getting worse than this. */
  hold(p: Part, least: number) { if (this.condition(p) < least && this.has(p)) this.wear.set(p, least); }

  /** Damage one part. True if it now works less well than before. */
  harm(p: Part, amount: number) {
    if (!this.has(p)) return false;
    const was = this.state(p);
    const left = this.condition(p) - amount;
    this.wear.set(p, left < 1e-6 ? 0 : left);
    return this.state(p) > was;
  }

  /**
   * A cannon round. `off` is where it passed the middle and `dir` where it was going, both as the aircraft sees them.
   * It spends most of its force on the first part in its path, and some on the next.
   */
  round(off: Vec3, dir: Vec3, power: number, /** On something tiny, parts this much further away are as good as the nearest: the round meets the first of them. */ loose = 0): Part[] {
    const worse = this.pierce(this.path(off, dir, loose).map(s => s.part), power), at = SKINNED.has(this.plan) && this.skin(off, dir);
    if (at) this.pit([{ at, way: norm(dir) }]);
    return worse;
  }
  /** The parts a round meets, in this order. */
  private path(off: Vec3, dir: Vec3, loose: number): Spot[] {
    const d = norm(dir), met = this.plan.map(s => {
      const to = v3(s.at[0] - off.x, s.at[1] - off.y, s.at[2] - off.z), along = dot(to, d);
      return { s, along: along - s.r, miss: len(v3(to.x - d.x * along, to.y - d.y * along, to.z - d.z * along)) - s.r };
    });
    const path = met.filter(m => m.miss <= 0).sort((a, b) => a.along - b.along);
    // Hits are judged generously, so a round that only just passed by grazes whatever was nearest.
    if (!path.length) { const near = Math.min(...met.map(m => m.miss)) + loose; path.push(met.filter(m => m.miss <= near).sort((a, b) => a.along - b.along)[0]); }
    return path.map(m => m.s);
  }
  /** How far the furthest part reaches from the middle, in metres. */
  get far() { return Math.max(0, ...this.plan.map(s => len(v3(...s.at)) + s.r)); }
  /** Where such a round is seen to strike: on the skin of the first part it meets. Null if there is nothing to hit. */
  skin(off: Vec3, dir: Vec3): Vec3 | null {
    const s = this.plan.length ? this.path(off, dir, 0)[0] : null;
    if (!s) return null;
    const d = norm(dir), [x, y, z] = s.at, along = (x - off.x) * d.x + (y - off.y) * d.y + (z - off.z) * d.z, wing = s.part === 'left' || s.part === 'right';
    const by = v3(off.x + d.x * along - x, off.y + d.y * along - y, off.z + d.z * along - z), most = Math.min(1, s.r * 0.6 / (len(by) || 1)), back = s.r * (wing ? 0.15 : 0.6);
    // Wings are flat: what passes above or below their middle strikes them all the same.
    return v3(x + by.x * most - d.x * back, y + by.y * most * (wing ? 0.1 : 1) - d.y * back, z + by.z * most - d.z * back);
  }
  /** A cannon round through these parts, one after the other. `frail`: how much of it the wings and the body of something very large feel. */
  pierce(path: Part[], power: number, frail = 1): Part[] {
    const felt = (p: Part, k: number) => this.harm(p, power * k * (p === 'fuselage' || p === 'left' || p === 'right' ? frail : 1)) && p;
    const worse = [path[0] && felt(path[0], 1), path[1] && felt(path[1], 0.4)];
    // Every hole weakens the structure a little.
    if (!path.slice(0, 2).includes('fuselage')) worse.push(felt('fuselage', 0.25));
    return worse.filter(p => !!p) as Part[];
  }

  /** A warhead goes off outside, on the side it came from, never in the middle. */
  private outside(off: Vec3) { return len(off) < 3 ? scale(norm(len(off) > 0.01 ? off : v3(0, 0, -1)), 3) : off; }
  /** A warhead that goes off beside the aircraft. Fragments reach what is near; `shock` strains the fuselage wherever it was, or on something very large the part named in `strained`. */
  burst(off: Vec3, power: number, shock: number, strained: Part = 'fuselage'): Part[] {
    const at = this.outside(off);
    const near = this.plan.map(s => ({ part: s.part, k: Math.exp(-len(v3(s.at[0] - at.x, s.at[1] - at.y, s.at[2] - at.z)) / 2.2) })), all = near.reduce((n, s) => n + s.k, 0);
    const worse = near.filter(s => this.harm(s.part, power * s.k / all + (s.part === strained ? shock : 0))).map(s => s.part);
    this.pepper(off);
    return worse;
  }
  /** The holes of a warhead that has already done its damage in another way. */
  pepper(off: Vec3) { if (SKINNED.has(this.plan)) this.pit(this.splinters(off)); }
  /** Where the splinters of such a warhead go in. They change nothing about the flight, and take no dice from it. */
  private splinters(off: Vec3): Mark[] {
    const from = this.outside(off), odd = (k: number) => { const s = Math.sin(k * 12.9898 + off.x * 7.13 + off.y * 3.71 + off.z * 5.37) * 43758.5453; return s - Math.floor(s) - 0.5; };
    const far = (s: Spot) => len(v3(s.at[0] - from.x, s.at[1] - from.y, s.at[2] - from.z)), near = [...this.plan].sort((a, b) => far(a) - far(b));
    return Array.from({ length: HOLES.burst }, (_, k) => {
      // Most splinters go into what is nearest.
      const s = near[[0, 0, 0, 1, 1, 2, 3][k % 7]], reach = s.r * 1.5, at = v3(s.at[0] + odd(k * 3 + 1) * reach, s.at[1] + odd(k * 3 + 2) * reach * 0.5, s.at[2] + odd(k * 3 + 3) * reach);
      return { at, way: norm(v3(at.x - from.x, at.y - from.y, at.z - from.z)) };
    });
  }
  /** The oldest holes go first. A jet that nothing can harm gets none. */
  private pit(marks: Mark[]) { if (!this.whole) { this.marks.push(...marks); this.marks.splice(0, this.marks.length - HOLES.most); } }

  /** Where a heat seeker goes off: at the exhaust of the nearest engine that still runs. Null without one. */
  exhaust(off: Vec3): Vec3 | null {
    const hot = this.plan.filter(s => s.part.startsWith('engine') && this.state(s.part) < 2).map(s => v3(s.at[0], s.at[1], s.at[2] - 1.5)), far = (p: Vec3) => len(v3(p.x - off.x, p.y - off.y, p.z - off.z));
    return hot.sort((a, b) => far(a) - far(b))[0] ?? null;
  }

  /**
   * The part that burns. A fire stays where it began: at the engine that was hit worst. On something with four engines it may also be the
   * tank in the body, or the engine beside the place where a wing tore off.
   */
  get burning(): Part | null {
    if (this.fire === null) return this.seat = null;
    if (this.seat) return this.seat;
    const worst = (['engine', 'engine2', 'engine3', 'engine4'] as const).filter(p => this.has(p)).sort((a, b) => this.condition(a) - this.condition(b))[0] ?? 'engine', torn = this.lost;
    if (!this.has('engine3')) return this.seat = worst;
    return this.seat = torn === 'left' ? 'engine' : torn === 'right' ? 'engine4' : this.condition(worst) >= 1 || this.condition('fuel') < this.condition(worst) ? 'fuel' : worst;
  }

  /** What streams out behind, and from where: smoke, fuel or flames. */
  trails(pos: Vec3, att: Quat): Trail[] {
    const { right, up, fwd } = axes(att), out: Trail[] = [];
    const from = (p: Part, kind: Trail['kind']) => { const [x, y, z] = this.plan.find(s => s.part === p)!.at; out.push({ part: p, kind, pos: v3(pos.x + right.x * x + up.x * y + fwd.x * z, pos.y + right.y * x + up.y * y + fwd.y * z, pos.z + right.z * x + up.z * y + fwd.z * z) }); };
    const seat = this.burning;
    // Beside a burning engine the others of a large aircraft still smoke.
    for (const p of ['engine', 'engine2', 'engine3', 'engine4'] as const) if (this.has(p) && this.state(p) && (!seat || p !== seat && this.has('engine3'))) from(p, 'smoke');
    for (const p of ['fuel', 'left', 'right'] as const) if (this.state(p)) from(p, 'fuel');
    if (seat) from(seat, 'fire');
    return out;
  }
}
