import { JETS, laden, russian } from './burden';
import { Engine, PLANTS } from './engine';
import { type Flight, axes } from './flight';
import { type Quat, type Vec3, clamp, cross, dot, fromHeadingPitch, len, norm, qmul, scale, v3 } from './math';
import { groundHeight } from './terrain';

const G = 9.81, MAX_PULL = 60, SLOW = 85, FAST = 420;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const limit = (a: Vec3, most: number) => { const l = len(a); return l > most ? scale(a, most / l) : a; };

export interface Mover { pos: Vec3; vel: Vec3 }
export interface Fighter extends Mover { bank: number }

/** A turn that builds up and ends over time, as when a pilot rolls in and pulls: `now` is the pull at this moment in m/s², `onset` and `release` how fast it grows and fades, in m/s² each second. */
export interface Ease { now: Vec3; onset: number; release: number }
/** The pull a moment later, on its way to `want`. Whatever points the old way fades first, so a turn to the other side starts from nothing. */
function eased(e: Ease, want: Vec3, dt: number): Vec3 {
  const l = len(e.now), on = l > 1e-3 ? scale(e.now, 1 / l) : norm(want), along = dot(want, on), across = sub(want, scale(on, along));
  return add(scale(on, l + clamp(along - l, -e.release * dt, e.onset * dt)), limit(across, e.onset * dt));
}

/** A point beside a moving aircraft, measured along its track: ahead, right, above. */
export function beside(m: Mover, ahead: number, right: number, above: number): Vec3 {
  const h = Math.atan2(m.vel.x, -m.vel.z), s = Math.sin(h), c = Math.cos(h);
  return v3(m.pos.x + s * ahead + c * right, m.pos.y + above, m.pos.z - c * ahead + s * right);
}
/** The reverse: where a point is, seen along an aircraft's track. */
export function seenFrom(m: Mover, p: Vec3) {
  const h = Math.atan2(m.vel.x, -m.vel.z), s = Math.sin(h), c = Math.cos(h), d = sub(p, m.pos);
  return { ahead: d.x * s - d.z * c, right: d.x * c + d.z * s, above: d.y };
}

export function fighterAttitude(f: Fighter): Quat {
  const heading = Math.atan2(f.vel.x, -f.vel.z), pitch = Math.asin(clamp(f.vel.y / (len(f.vel) || 1), -1, 1));
  return qmul(fromHeadingPitch(heading, pitch), { x: 0, y: 0, z: -Math.sin(f.bank / 2), w: Math.cos(f.bank / 2) });
}

/** Twice the braking, in m/s², that a pilot with a real engine counts on when closing in on a place. */
const CLOSING = 6;
/** What the wing and the engine make of the pull a pilot wants: across the path as much as the wing carries, along it what thrust and drag leave. */
function drive(f: Fighter, pull: Vec3, speed: number, engine: Engine, dt: number, ease?: Ease): Vec3 {
  const v = len(f.vel) || 1, n = scale(f.vel, 1 / v), hold = v3(-n.x * n.y * G, (1 - n.y * n.y) * G, -n.z * n.y * G);
  // The wing has to hold the weight as well.
  let side = sub(limit(add(sub(pull, scale(n, dot(pull, n))), hold), engine.lift(f)), hold);
  if (ease) { ease.now = sub(ease.now, scale(n, dot(ease.now, n))); side = eased(ease, side, dt); side = ease.now = sub(side, scale(n, dot(side, n))); }
  const along = engine.along(f, (speed - v) * 1.5, speed - v, len(add(side, hold)), dt);
  // A turn alone changes no speed.
  const next = scale(norm(add(f.vel, scale(side, dt))), v + along * dt);
  return scale(sub(next, f.vel), 1 / dt);
}

/** Fly towards a moving slot within a fighter's limits, keeping clear of other aircraft and the ground. */
export function stepFighter(f: Fighter, slot: Vec3, slotVel: Vec3, clear: { who: Mover; radius: number }[], dt: number, /** What damage leaves of its pull and its top speed. */ most = MAX_PULL, fast = FAST, /** Metres above the ground it keeps. */ floor = 150, /** How many seconds ahead it looks for that. Less lets it dive at something on the ground. */ ahead = 8, ease?: Ease, /** Its engine and wing. With it, speed is gained and lost only as these allow. Without it, as fast as the jet can turn. */ engine?: Engine) {
  const gap = sub(slot, f.pos), d = len(gap);
  const want = add(slotVel, scale(gap, Math.min(d * 0.6, Math.sqrt(d * (engine ? CLOSING : 40)), 150) / (d || 1)));
  // Climb early enough to clear the ground over the next seconds, usually eight; this outranks the chase.
  let climb = -Infinity;
  for (let t = 0.5; t <= ahead; t += 0.5) climb = Math.max(climb, (groundHeight(f.pos.x + f.vel.x * t, f.pos.z + f.vel.z * t) + floor - f.pos.y) / t);
  const terrain = climb > want.y;
  if (terrain) want.y = Math.min(climb, 250);
  let pull = scale(sub(want, f.vel), 1.5);
  // With a real wing the turn gets what the climb leaves of it: braking no longer makes up for a wide one.
  if (terrain) { const up = clamp(pull.y, -most, most), flat = limit(v3(pull.x, 0, pull.z), Math.max(25, Math.sqrt(most * most - up * up) * (engine?.plant.low ?? 0))); pull = v3(flat.x, clamp(pull.y, -most, most), flat.z); }
  pull = limit(pull, most);
  for (const { who, radius } of clear) {
    // Look half a second ahead, so a swerve is answered before it becomes a collision.
    const away = add(sub(f.pos, who.pos), scale(sub(f.vel, who.vel), 0.5)), near = Math.min(len(away), len(sub(f.pos, who.pos)));
    if (near < radius) pull = add(pull, scale(norm(away), (1 - near / radius) * 150));
  }
  pull = limit(pull, most);
  if (engine) pull = drive(f, pull, Math.min(len(want), fast), engine, dt, ease);
  else if (ease) pull = ease.now = eased(ease, pull, dt);
  f.vel = add(f.vel, scale(pull, dt));
  const speed = len(f.vel);
  f.vel = scale(f.vel, clamp(speed, SLOW, engine ? Infinity : fast) / (speed || 1));
  f.pos = add(f.pos, scale(f.vel, dt));
  // Bank so that lift points where the aircraft is being pulled.
  const fwd = norm(f.vel), right = norm(cross(fwd, v3(0, 1, 0))), up = cross(right, fwd), lift = v3(pull.x, pull.y + G, pull.z);
  const bank = clamp(Math.atan2(dot(lift, right), Math.max(2, dot(lift, up))), -1.4, 1.4);
  f.bank += clamp((bank - f.bank) * 3, -2.5, 2.5) * dt;
}

/** Reach a moving spot, turning in an arc whenever that means going back the other way. */
export function steerFighter(f: Fighter, slot: Vec3, slotVel: Vec3, clear: { who: Mover; radius: number }[], dt: number, limits: [most: number, fast: number, floor?: number, ahead?: number, ease?: Ease, engine?: Engine]) {
  const gap = sub(slot, f.pos), want = add(slotVel, scale(norm(gap), Math.min(len(gap) * 0.6, 150))), v = f.vel;
  const turn = Math.atan2(v.x * want.z - v.z * want.x, v.x * want.x + v.z * want.z);
  if (Math.abs(turn) < 0.9) { stepFighter(f, slot, slotVel, clear, dt, ...limits); return; }
  const a = Math.atan2(v.z, v.x) + Math.sign(turn) * 0.9, speed = clamp(len(want), 180, 260);
  stepFighter(f, f.pos, v3(Math.cos(a) * speed, clamp(want.y, -30, 60), Math.sin(a) * speed), clear, dt, ...limits);
}

/** Generous boxes around both airframes, so a scrape counts and a near miss does not. */
export function hitsFighter(f: Fighter, p: Vec3) {
  const r = seenFrom(f, p);
  return Math.abs(r.right) < 10.5 && Math.abs(r.ahead) < 16 && Math.abs(r.above) < 3.5;
}

/** Slots in the bomber's formation. Both fly to its right, away from the visitor's place on the left. */
type Slot = [ahead: number, right: number, above: number];
/** They carry their missiles all the way, and never fire. They have come far, so their fuel is about the usual. */
const HUNG = russian(4, JETS.su35.fuel), LOADED = laden(HUNG, MAX_PULL, FAST);
const STATIONS: [Slot, Slot] = [[-90, 110, 25], [-170, 190, 45]];
interface Escorting extends Fighter { /** Its afterburner is lit. */ burning: boolean }
export const PRESS = { engage: 9000, release: 14000, gap: 28, time: 9, rest: 6 };

/**
 * The bomber's two escorts. When you come near, one sits behind you while the other
 * slides in close beside you, holds there, eases off, and then they swap.
 */
export class Escorts {
  readonly pair: [Escorting, Escorting];
  /** They gain and lose speed like every other jet. */ readonly engines = [new Engine(PLANTS.su35).set(HUNG), new Engine(PLANTS.su35).set(HUNG)];
  engaged = false;
  stage: 'join' | 'press' | 'rest' = 'join';
  passes = 0;
  closest = Infinity;
  private presser = 0;
  private side = -1;
  private clock = 0;

  constructor(bomber: Mover, private gap = PRESS.gap, private pressTime = PRESS.time) {
    const make = (i: 0 | 1): Escorting => ({ pos: beside(bomber, ...STATIONS[i]), vel: { ...bomber.vel }, bank: 0, burning: false });
    this.pair = [make(0), make(1)];
  }

  step(s: Flight, bomber: Mover, leaving: boolean, dt: number) {
    const range = len(sub(s.pos, bomber.pos)), high = s.pos.y - groundHeight(s.pos.x, s.pos.z) > 300;
    const was = this.engaged;
    this.engaged = !leaving && !s.onGround && high && range < (was ? PRESS.release : PRESS.engage);
    if (this.engaged && !was) this.next(s, bomber, 0);
    if (this.engaged) this.plan(s, bomber, dt);
    const [a, b] = this.pair;
    for (const i of [0, 1] as const) {
      const f = this.pair[i], base = this.engaged ? s : bomber;
      const slot = beside(base, ...(this.engaged ? this.slot(i) : STATIONS[i]));
      const clear = [{ who: s as Mover, radius: 24 }, { who: bomber, radius: 65 }, { who: i ? a : b, radius: 40 }];
      stepFighter(f, slot, base.vel, clear, dt, ...LOADED, undefined, undefined, undefined, this.engines[i]);
      f.burning = this.engines[i].burning;
      this.closest = Math.min(this.closest, len(sub(f.pos, s.pos)));
    }
  }

  private slot(i: number): Slot {
    if (i !== this.presser) return [-220, -this.side * 60, 25];
    if (this.stage === 'join') return [-60, this.side * 80, 10];
    if (this.stage === 'rest') return [-40, this.side * 170, 25];
    return [8, this.side * Math.max(this.gap, 60 - this.clock * 8), 3];
  }

  private plan(s: Flight, bomber: Mover, dt: number) {
    this.clock += dt;
    const f = this.pair[this.presser], off = len(sub(f.pos, beside(s, ...this.slot(this.presser))));
    if (this.stage === 'join' && off < 30) this.enter('press');
    else if (this.stage === 'press' && off > 200) this.enter('join');
    else if (this.stage === 'press' && this.clock > this.pressTime) { this.passes++; this.enter('rest'); }
    else if (this.stage === 'rest' && this.clock > PRESS.rest) this.next(s, bomber, 1 - this.presser);
  }
  private enter(stage: Escorts['stage']) { this.stage = stage; this.clock = 0; }

  /** Start a pass. Wedge in between you and the bomber if there is room, then try the other side. */
  private next(s: Flight, bomber: Mover, presser: number) {
    const b = seenFrom(s, bomber.pos), inner = Math.sign(b.right) || 1;
    this.side = this.passes % 2 === 0 && Math.abs(b.right) > 115 ? inner : -inner;
    this.presser = presser;
    this.enter('join');
  }

  /** Short warning about a fighter that is uncomfortably near, wherever the pilot is looking. */
  alert(s: Flight): string {
    const near = this.pair.map(f => ({ f, d: len(sub(f.pos, s.pos)) })).sort((a, b) => a.d - b.d)[0];
    if (near.d < 70) {
      const { right, fwd } = axes(s.att), d = sub(near.f.pos, s.pos), r = dot(d, right), a = dot(d, fwd);
      const where = Math.abs(r) > Math.abs(a) ? (r > 0 ? 'on your right' : 'on your left') : a > 0 ? 'ahead' : 'behind';
      return `Fighter ${where}, ${Math.round(near.d)} m. Hold steady`;
    }
    return this.engaged && near.d < 600 ? 'Fighters are shadowing you' : '';
  }
}
