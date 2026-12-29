import type { Airframe } from './airframe';
import type { Hit } from './weapons';
import { type Quat, type Vec3, clamp, len, qmul, qnorm, scale, v3 } from './math';

/**
 * Two players fly one mission on two computers. The first player's computer flies everybody without a player in it and tells the other one
 * about it many times a second. Each player's own computer decides what hits that player and what that player's weapons hit.
 * Here is what both sides need for that: short lists of numbers for the line, and motion that stays smooth between two reports.
 */
export type Json = string | number | boolean | null | Json[];
/** What changed since the last report, by name. */
export type Shared = Map<string, Json>;

/** Somebody is gone: which one, how it ended, and who gets the credit. */
export interface Loss { what: 'fighter' | 'ally' | 'bear' | 'flyer' | 'friend'; i: number; how: string; credit?: string; by?: string; mate?: number; helper?: string }
/** What a mission says to the other player's computer. */
export interface Link { /** Everybody without a player in it is flown here. */ readonly leads: boolean; /** Your weapon hit something that is flown there. */ hit(h: Hit): void; lost(l: Loss): void }

const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
export const round = (n: number, places: number) => { const k = 10 ** places; return Math.round(n * k) / k; };
/** A place or a speed to the centimetre. */
export const flat = (v: Vec3, places = 2) => [round(v.x, places), round(v.y, places), round(v.z, places)];

/** Exactly this many numbers, or nothing: whatever comes over the line is checked before it is used. */
export function numbers(x: unknown, n: number): number[] | null { return Array.isArray(x) && x.length === n && x.every(k => typeof k === 'number' && Number.isFinite(k)) ? x as number[] : null; }
export const vec = (a: number[], from = 0) => v3(a[from], a[from + 1], a[from + 2]);
/** One of these words, or the first. */
export const word = <T extends string>(x: unknown, all: readonly T[]): T => all.includes(x as T) ? x as T : all[0];
export const line = (x: unknown, most = 240) => typeof x === 'string' ? x.slice(0, most) : '';

/** What is left of each part, in the order of the plan, and whether it burns. */
export const packFrame = (f: Airframe): Json => [f.fire !== null, ...f.plan.map(s => round(f.condition(s.part), 3))];
export function wearFrame(f: Airframe, x: Json) {
  if (!Array.isArray(x)) return;
  const wear = numbers(x.slice(1), f.plan.length);
  if (wear) f.wearAs(wear.map(k => clamp(k, 0, 1)), x[0] === true);
}

/** Something that is flown elsewhere: it goes on as it last flew, and slips over to the true place when a report shows that it is somewhere else. */
export class Course {
  /** The last report: when it was sent, by the sender's clock, and the speed then. */
  private was: { at: number; vel: Vec3 } | null = null;
  private acc = v3();
  private off = v3();
  private true_ = v3();
  private age = 0;
  /** Metres it may be wrong before it jumps instead of slipping, seconds in which it slips, and seconds for which a turn is believed to go on. */
  static readonly rules = { jump: 250, slip: 0.18, turn: 0.6, pull: 130 };
  constructor(private pos: Vec3 = v3(), private vel: Vec3 = v3()) {}
  /** `at`: when this was so, by the sender's clock. `late`: seconds since then. */
  report(pos: Vec3, vel: Vec3, at: number, late: number) {
    const K = Course.rules, first = !this.was, gap = this.was ? at - this.was.at : 0;
    // Two reports of the same moment say nothing about a turn.
    if (this.was && gap > 0.01) { const a = scale(sub(vel, this.was.vel), 1 / gap), l = len(a); this.acc = gap > 1 ? v3() : l > K.pull ? scale(a, K.pull / l) : a; }
    this.was = { at, vel };
    this.true_ = pos; this.vel = vel; this.age = 0;
    this.go(clamp(late, 0, 1));
    const off = sub(this.pos, this.true_);
    this.off = first || len(off) > K.jump ? v3() : off;
    this.pos = add(this.true_, this.off);
  }
  private go(dt: number) {
    const turning = Math.max(0, Math.min(dt, Course.rules.turn - this.age));
    this.true_ = add(this.true_, add(scale(this.vel, dt), scale(this.acc, turning * (dt - turning / 2))));
    this.vel = add(this.vel, scale(this.acc, turning));
    this.age += dt;
  }
  step(dt: number): { pos: Vec3; vel: Vec3 } {
    this.go(dt);
    this.off = scale(this.off, Math.exp(-dt / Course.rules.slip));
    this.pos = add(this.true_, this.off);
    return { pos: { ...this.pos }, vel: { ...this.vel } };
  }
}

/** Turn an attitude on at these rates, in radians a second as the jet itself feels them. */
export const spin = (q: Quat, rates: Vec3, dt: number): Quat => qnorm(qmul(q, { x: rates.x * dt / 2, y: rates.y * dt / 2, z: rates.z * dt / 2, w: 1 }));
/** Part of the way from one attitude to another, the short way round. */
export function towards(a: Quat, b: Quat, k: number): Quat {
  const s = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w < 0 ? -1 : 1;
  return qnorm({ x: a.x + (b.x * s - a.x) * k, y: a.y + (b.y * s - a.y) * k, z: a.z + (b.z * s - a.z) * k, w: a.w + (b.w * s - a.w) * k });
}
