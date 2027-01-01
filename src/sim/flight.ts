import { type Quat, type Vec3, clamp, cross, dot, fromHeadingPitch, len, norm, qmul, qnorm, rotate, scale, smooth, v3 } from './math';
import { WHEELS, rough, soil, wearing } from './paving';
import { BUMP, blocked } from './shelter';
import { FIELD, footing, landable, region } from './terrain';

export const STEP = 1 / 60;
export const G = 9.81;
export const MASS = 16000;
/** What fits into the tanks, as in a real Gripen E. */
export const FUEL_MAX = 3400;
/** Kilograms of fuel the engine burns each second. */
export const fuelFlow = (power: number, burning: boolean) => 0.15 + power * 0.75 + (burning ? 5 : 0);
/**
 * The engine's spool. `start` and `stop` are the seconds from standing still to idle and back. The air of a fast flight keeps it turning,
 * up to `mill` at `fast` m/s, so it comes back sooner up there.
 */
export const SPOOL = { start: 7, stop: 9, mill: 0.5, fast: 180 };
/** Seconds until all displays are on, and until they are dark. */
export const WAKE = { up: 2, down: 0.6 };
/** The engine gives power. While it starts, or without fuel, it does not. */
export const running = (s: Pick<Flight, 'fuel' | 'spin'>) => s.fuel > 0 && s.spin >= 1;
/** How fast the spool turns a moment later, 0 standing still to 1 idle or more. `on` drives it. */
export function spool(spin: number, on: boolean, speed: number, onGround: boolean, dt: number) {
  if (on) return Math.min(1, spin + dt / SPOOL.start);
  const mill = onGround ? 0 : SPOOL.mill * clamp(speed / SPOOL.fast, 0, 1);
  return spin > mill ? Math.max(mill, spin - dt / SPOOL.stop) : Math.min(mill, spin + dt / SPOOL.stop);
}
export const WING = 50;
const LIFT_SLOPE = 4.5, ALPHA_MAX = 0.4;
/** The most lift the wing gives, and the drag of the air brakes. */
export const FULL_LIFT = LIFT_SLOPE * ALPHA_MAX, AIRBRAKE = 0.07;
/** How high the middle of the jet is when it stands on its wheels. */
export const GEAR_HEIGHT = 2.4;
/** Landing flaps come out by themselves with the gear, below about 270 knots: more lift at the same angle, a little more drag. */
const FLAP_LIFT = 0.2, FLAP_DRAG = 0.012, FLAP_TIME = 3;
export const FLAP_SPEED = 140;

/** How hard the wheel brakes slow the jet, m/s². As on the real Gripen all three wheels have one, the nose wheel included. */
export const WHEEL_BRAKES = 4.5;

/** Seconds the landing gear takes to go in or to come out and lock. */
export const GEAR_TIME = 6;

/** Values the in-game tuning panel can change. */
export const defaultTuning = {
  rollRate: 3.2, maxG: 9, response: 3, dryThrust: 100, burnerThrust: 175, drag: 0.022, turnAssist: 1,
};
export type Tuning = typeof defaultTuning;
/** How thick the air is at this height. */
export const density = (y: number) => 1.225 * Math.exp(-Math.max(y, 0) / 9000);
/** Newtons the engine gives. */
export const thrust = (power: number, burning: boolean, rho: number, tune: Tuning = defaultTuning) => (burning ? tune.burnerThrust : power * tune.dryThrust) * 1000 * Math.pow(rho / 1.225, 0.7);
/** Drag in the air with the wheels in: of the jet, of its `load`, near the speed of sound, and of the lift `cl`. */
export const upDrag = (load: number, speed: number, cl: number, tune: Tuning = defaultTuning) => tune.drag * (1 + load) + smooth(0.9, 1.15, speed / 320) * 0.026 + 0.14 * cl * cl;

export interface Controls {
  pitch: number; roll: number; yaw: number; throttle: number;
  burner: boolean; brake: boolean; gear: boolean;
  /** The engine is switched off. */ off?: boolean; /** The weapons are switched off: nothing can be fired by accident. */ safe?: boolean;
  /** The jet's own power is off, so the displays are dark. Only on the ground. */ dead?: boolean; /** The power goes off by itself once the engine has run down. */ rest?: boolean;
}
/** Load and fuel: `mass` as a share of the jet without a load and with the usual fuel (that is 1, and less means lighter), `drag` as what the load adds to its drag (0 is none). */
export interface Heft { mass: number; drag: number }
export interface Flight {
  time: number; pos: Vec3; vel: Vec3; att: Quat; rates: Vec3;
  /** How fast the engine's spool turns: 0 stands still, 1 is idle or more. */ spin: number; /** It is on its way from off to idle. */ starting: boolean;
  /** How far the jet's power has come up, 0 dark to 1 everything on. The engine starts only then. */ awake: number;
  power: number; burning: boolean; fuel: number; heat: number;
  alpha: number; g: number; stalled: boolean; onGround: boolean; flown: boolean;
  /** Where the gear handle stands: true is down. */ gear: boolean; /** Where the wheels are, 0 locked in to 1 locked out. */ wheels: number; /** Landing flaps, 0 in to 1 out. */ flaps: number; crashed: string | null; touchdown: number;
  /** What fast rolling over grass has taken from the wheels, 0 nothing to 1 all. */ wear: number; /** Seconds since the wheels broke, or 0 while they hold. */ broken: number; /** Seconds it has lain still since. */ still?: number;
  /** Weight and drag. Without them the jet flies clean, whatever its fuel. */ load?: Heft;
  /** You began in your shelter: how far its doors are open, 0 to 1. */ door?: number; /** Which shelter is yours, if not the usual one. See `berthOf`. */ berth?: number;
}

export function createFlight(start: 'runway' | 'air'): Flight {
  const air = start === 'air';
  return {
    time: 0,
    pos: air ? v3(-4000, 1500, 14000) : v3(0, FIELD.elevation + GEAR_HEIGHT, FIELD.halfLength - 120),
    vel: air ? v3(0, 0, -210) : v3(), att: fromHeadingPitch(0, 0), rates: v3(),
    spin: 1, starting: false, awake: 1, power: air ? 0.6 : 0, burning: false, fuel: FUEL_MAX, heat: 0.2,
    alpha: 0, g: 1, stalled: false, onGround: !air, flown: air,
    gear: !air, wheels: air ? 0 : 1, flaps: 0, crashed: null, touchdown: 0, wear: 0, broken: 0,
  };
}

export type GearState = 'UP' | 'MOVING' | 'DOWN' | 'BROKEN';
/** UP and DOWN only once the gear is locked there. */
export const gearState = (s: Pick<Flight, 'wheels'> & Partial<Pick<Flight, 'broken'>>): GearState => s.broken ? 'BROKEN' : s.wheels >= 1 ? 'DOWN' : s.wheels <= 0 ? 'UP' : 'MOVING';

export const axes = (q: Quat) => ({
  right: rotate(q, v3(1)), up: rotate(q, v3(0, 1)), fwd: rotate(q, v3(0, 0, -1)),
});
export const headingOf = (f: Vec3) => (Math.atan2(f.x, -f.z) + Math.PI * 2) % (Math.PI * 2);

/** The G that this stick, held centred, would keep: what holds the flight path. */
export function neutralG(s: Flight, pitch: number, tune: Tuning = defaultTuning) {
  const { up, fwd } = axes(s.att), speed = len(s.vel), climb = speed > 0.5 ? s.vel.y / speed : fwd.y, climbCos2 = 1 - clamp(climb, -1, 1) ** 2;
  const assist = smooth(0.35, 0.55, up.y) * tune.turnAssist;
  // Near level flight with the stick centred, ease the path back to horizontal. Not while coming down with the gear out: a landing keeps the descent you set.
  const landing = s.gear && climb < -0.01;
  // The nose is well above the path when slow. Counting that keeps a slow descent from flattening bit by bit.
  const level = landing ? Math.sqrt(Math.max(0, climbCos2 * (1 - fwd.y ** 2))) : climbCos2;
  const hold = Math.abs(pitch) < 0.02 && Math.abs(climb) < 0.05 && !landing ? -climb * 5 * assist : 0;
  // Past 90 degrees of bank it still asks for G towards the canopy, so an inverted jet sinks unless you push.
  return (assist > 0 ? up.y + (level / up.y - up.y) * assist : Math.abs(up.y)) + hold;
}

export function step(s: Flight, c: Controls, tune: Tuning = defaultTuning, dt = STEP) {
  if (s.crashed) return;
  s.time += dt;
  const heavy = s.load?.mass ?? 1, mass = MASS * heavy;
  if (!s.onGround) s.gear = c.gear;
  s.wheels = s.broken ? Math.max(0, s.wheels - dt / WHEELS.fold) : s.onGround ? 1 : clamp(s.wheels + (s.gear ? dt : -dt) / GEAR_TIME, 0, 1);

  // Engines spool, burn fuel and heat up. Overheating or no fuel cuts the burner.
  s.awake = clamp(s.awake + (c.dead && s.onGround ? -dt / WAKE.down : dt / WAKE.up), 0, 1);
  const on = s.fuel > 0 && !c.off && s.awake >= 1;
  s.spin = spool(s.spin, on, len(s.vel), s.onGround, dt);
  s.starting = on && s.spin < 1;
  const lit = on && s.spin >= 1;
  s.power += clamp((lit ? c.throttle : 0) - s.power, -dt * 0.5, dt * 0.5);
  s.burning = lit && c.burner && s.power > 0.95 && s.heat < (s.burning ? 1 : 0.85);
  const heatGoal = s.burning ? 1.15 : 0.2 + s.power * 0.45;
  s.heat += (heatGoal - s.heat) * dt * (s.burning ? 0.035 : 0.07);
  s.fuel = Math.max(0, s.fuel - (lit ? fuelFlow(s.power, s.burning) : 0) * dt);

  const { right, up, fwd } = axes(s.att);
  const speed = len(s.vel);
  const rho = density(s.pos.y);
  const qS = 0.5 * rho * speed * speed * WING;
  const forward = dot(s.vel, fwd);
  const flapGoal = s.gear && !s.onGround && speed < FLAP_SPEED ? 1 : 0;
  s.flaps += clamp(flapGoal - s.flaps, -dt / FLAP_TIME, dt / FLAP_TIME);
  s.alpha = speed > 2 ? Math.atan2(-dot(s.vel, up), forward) : 0;
  const beta = speed > 2 ? Math.atan2(dot(s.vel, right), Math.max(forward, 1)) : 0;

  const over = Math.abs(s.alpha) - ALPHA_MAX;
  const cl = FLAP_LIFT * s.flaps + (over <= 0 ? LIFT_SLOPE * s.alpha
    : Math.sign(s.alpha) * LIFT_SLOPE * ALPHA_MAX * Math.max(0.3, 1 - over * 2.5));
  const cd = upDrag(s.load?.drag ?? 0, speed, cl, tune)
    + 0.025 * s.wheels + FLAP_DRAG * s.flaps + (c.brake && !s.onGround ? AIRBRAKE : 0);
  const pushes = lit ? thrust(s.power, s.burning, rho, tune) : 0;

  const dir = speed > 0.5 ? scale(s.vel, 1 / speed) : fwd;
  const liftDir = norm(cross(right, dir));
  const lift = qS * cl, side = -beta * qS;
  const acc = v3();
  for (const k of ['x', 'y', 'z'] as const) {
    acc[k] = (liftDir[k] * lift + right[k] * side - dir[k] * qS * cd + fwd[k] * pushes) / mass;
  }
  s.g = s.onGround ? 1 : dot(acc, up) / G;
  acc.y -= G;

  if (s.onGround) { if (s.broken) skid(s, dt); else roll(s, c, acc, dt); return; }

  // The wing carries only so much, so a heavy jet may pull fewer G and needs more speed to stay up. A light one may not pull more.
  // Fly-by-wire: the stick asks for G. Centred, the jet holds its flight path.
  const vSafe = Math.max(speed, 40);
  const neutral = neutralG(s, c.pitch, tune);
  // Full stick is the full limit at any bank: in a steep turn the wing holds up little of the weight, and that must not cost a whole G.
  const wantG = neutral + c.pitch * (c.pitch > 0 ? Math.max(0, tune.maxG / Math.max(1, heavy) - neutral) : 3);
  const wantAlpha = (wantG * mass * G - qS * FLAP_LIFT * s.flaps) / Math.max(qS * LIFT_SLOPE + pushes, 1);
  const alphaCmd = clamp(wantAlpha, -0.15, ALPHA_MAX - 0.02);
  s.stalled = speed < (58 - 4 * s.flaps) * Math.sqrt(heavy) || (wantAlpha > ALPHA_MAX * 1.02 && c.pitch < 0.3);

  const pathPitch = dot(acc, liftDir) / vSafe;
  const pathYaw = -dot(acc, right) / vSafe;
  const goal = v3(
    clamp(pathPitch + tune.response * (alphaCmd - s.alpha), -1.3, 1.3),
    clamp(pathYaw - 2.5 * beta - c.yaw * 0.25, -0.8, 0.8),
    -c.roll * tune.rollRate * clamp(speed / 160, 0.15, 1),
  );
  const blend = Math.min(1, dt * 8);
  for (const k of ['x', 'y', 'z'] as const) {
    s.rates[k] += (goal[k] - s.rates[k]) * blend;
    s.vel[k] += acc[k] * dt;
    s.pos[k] += s.vel[k] * dt;
  }
  s.att = qnorm(qmul(s.att, { x: s.rates.x * dt / 2, y: s.rates.y * dt / 2, z: s.rates.z * dt / 2, w: 1 }));

  const ground = footing(s.pos.x, s.pos.z);
  const reach = 1 + (GEAR_HEIGHT - 1) * s.wheels;
  if (s.pos.y - reach <= ground) touch(s, ground);
}

function touch(s: Flight, ground: number) {
  const { right, up, fwd } = axes(s.att);
  const sink = -s.vel.y;
  s.crashed = !landable(s.pos.x, s.pos.z) ? (ground <= 0 ? 'You hit the water' : 'You flew into terrain')
    : s.wheels < 1 ? (s.gear ? 'Landed before the gear was locked' : 'Landed with the gear up')
    : sink > 6 ? 'Touched down too hard'
    : Math.abs(right.y) > 0.22 || up.y < 0 ? 'A wing hit the ground'
    : fwd.y < -0.08 ? 'The nose hit first' : null;
  if (s.crashed) { s.pos.y = Math.max(s.pos.y, ground + 1); s.vel = v3(); return; }
  s.onGround = true;
  // They fold at once on touchdown, so the jet stays down.
  s.flaps = 0;
  s.touchdown = sink;
  s.pos.y = ground + GEAR_HEIGHT;
  s.vel.y = 0;
  s.rates = v3();
}

/** The wheels are gone: the jet comes down on its belly and slides until it lies still. Nothing steers it. */
function skid(s: Flight, dt: number) {
  const { fwd } = axes(s.att), heading = headingOf(fwd), speed = Math.max(0, Math.hypot(s.vel.x, s.vel.z) - WHEELS.slide * dt), was = Math.asin(clamp(fwd.y, -1, 1));
  // The front leg goes first, so the nose drops before the rest.
  const nose = was + clamp((s.wheels > 0 ? -0.06 : -0.02) - was, -0.25 * dt, 0.25 * dt);
  s.broken += dt;
  s.att = fromHeadingPitch(heading, nose);
  s.vel = v3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed);
  s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt;
  s.pos.y = footing(s.pos.x, s.pos.z) + WHEELS.low + (GEAR_HEIGHT - WHEELS.low) * s.wheels;
  s.stalled = false;
  if (blocked(s.pos, heading, s.door, s.berth)) { s.crashed = 'You slid into a building'; s.vel = v3(); return; }
  if (!landable(s.pos.x, s.pos.z)) { s.crashed = 'Ran off the airfield'; s.vel = v3(); return; }
  // Lying still, there is a moment to see it. After a mission that moment is enough to count as being home.
  const lain = s.still ?? 0;
  s.still = speed > 0 ? 0 : lain + dt;
  // Said once only: the end of a won mission takes it back.
  if (lain <= WHEELS.rest && s.still > WHEELS.rest) s.crashed = `Too fast over the ${soil()}: the wheels broke`;
}

function roll(s: Flight, c: Controls, acc: Vec3, dt: number) {
  const { fwd } = axes(s.att);
  let speed = Math.hypot(s.vel.x, s.vel.z);
  const steer = clamp(c.yaw + c.roll, -1, 1) * 0.6 * clamp(speed / 8, 0, 1) / (1 + speed / 25);
  const was = headingOf(fwd), from = { x: s.pos.x, z: s.pos.z };
  let heading = was + steer * dt;
  const pitchGoal = speed > 45 && c.pitch > 0 ? c.pitch * 0.23 : 0;
  const pitch = Math.asin(clamp(fwd.y, -1, 1));
  const nose = pitch + clamp(pitchGoal - pitch, -0.12 * dt, 0.16 * dt);
  s.att = fromHeadingPitch(heading, nose);

  const soft = rough(s.pos), hx = Math.sin(heading), hz = -Math.cos(heading);
  const friction = ((c.brake ? WHEEL_BRAKES : 0.2) + (soft ? WHEELS.drag : 0)) * dt;
  speed = Math.max(0, speed + (acc.x * hx + acc.z * hz) * dt - friction);
  s.vel = v3(hx * speed, Math.max(0, acc.y * dt), hz * speed);
  s.pos.x += s.vel.x * dt;
  s.pos.z += s.vel.z * dt;
  s.stalled = false;
  if (blocked(s.pos, heading, s.door, s.berth)) {
    Object.assign(s.pos, from);
    if (speed > (s.flown ? BUMP.home : BUMP.hard)) { s.crashed = 'You drove into a building'; s.vel = v3(); return; }
    // The wheels stop, but you can still turn away from the wall.
    if (blocked(s.pos, heading, s.door, s.berth)) { heading = was; s.att = fromHeadingPitch(heading, nose); }
    speed = Math.min(speed, BUMP.creep);
    s.vel = v3(Math.sin(heading) * speed, 0, -Math.cos(heading) * speed);
  }
  if (!landable(s.pos.x, s.pos.z)) { s.crashed = region.road && Math.hypot(s.pos.x - region.road.x, s.pos.z - region.road.z) < 3000 ? 'Ran off the road' : 'Ran off the airfield'; s.vel = v3(); return; }
  if (soft && s.vel.y <= 0 && (s.wear += wearing(speed) * dt) >= 1) { s.wear = 1; s.broken = dt; return; }
  if (s.vel.y > 0) {
    s.onGround = false;
    s.flown = true;
    s.pos.y += s.vel.y * dt + 0.01;
  }
}
