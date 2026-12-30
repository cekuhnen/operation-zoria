import { type Flight, GEAR_HEIGHT, axes } from './flight';
import { type Loadout, RAILS, STORES, type Store } from './loadout';
import { type Quat, type Vec3, clamp, dot, fromHeadingPitch, len, norm, scale, v3 } from './math';
import type { Radio } from './radio';
import { Course, type Json, flat, numbers, packFrame, round, spin, towards, vec, wearFrame } from './shared';
import type { Damage } from './damage';
import { SHELTER, stand } from './shelter';
import { type Crew, PAIRED, type Hunt, Wingman } from './wingman';
import type { Mover } from './fighter';

/** The first player as the second one sees them: ahead and to the right. */
export const LEAD: Crew = { name: 'Lead', voice: 'LEAD', mark: 1, side: 1, berth: SHELTER.z };

/** Where a jet is and what it does at this moment, as a short list of numbers. */
export const packJet = (s: Flight): Json => [...flat(s.pos), ...flat(s.vel), round(s.att.x, 4), round(s.att.y, 4), round(s.att.z, 4), round(s.att.w, 4), ...flat(s.rates, 3), round(s.g, 2), round(s.power, 2), round(s.wheels, 2), +s.onGround, +s.burning, round(s.door ?? 0, 3)];
const NUMBERS = 19;
/** What hangs under it, station by station. */
const packLoad = (l: Loadout): Json => [l.pod, ...RAILS.map((_, i) => l.rails[i] ?? '')];
function readLoad(x: Json): Loadout | null {
  if (!Array.isArray(x) || x.length !== RAILS.length + 1) return null;
  return { pod: x[0] === true, rails: x.slice(1).map(w => typeof w === 'string' && Object.hasOwn(STORES, w) ? w as Store : null) };
}
/** What changes now and then. */
export interface Extra { missiles: number; rounds: number; target: number; /** The radar is on. */ emits: boolean; /** Fighters that feel this jet's radar lock. */ locks: number[]; stores: Loadout; /** The jet is lost. */ down: boolean; damage: Damage }
export const packExtra = (e: Extra): [Json, Json] => [[e.missiles, e.rounds, e.target, e.emits, e.down, e.locks, packLoad(e.stores)], packFrame(e.damage)];

/**
 * A jet beside you that is flown on another computer: by the other player, or, if `human` is not set, by the first player's computer.
 * It has everything a wingman has, so that the enemy, the displays and the debriefing treat it like one, but it takes no orders.
 */
export class Partner extends Wingman {
  private readonly course = new Course();
  private q: Quat | null = null;
  private aimed: Quat = { x: 0, y: 0, z: 0, w: 1 };
  private rates = v3();
  private wheels = 1;
  private standing = true;
  burning = false;
  power = 0;
  stores: Loadout | null = null;
  /** Something has been heard of it. */
  met = false;
  constructor(private readonly voice: Radio, who: Crew, armed: boolean, fuel: number, readonly human: boolean) { super(voice, armed, fuel, who); }
  get remote() { return true; }

  /** On the runway beside this jet, as wingmen stand before you take off together. */
  park(s: Flight) {
    const { fwd } = axes(s.att), dir = norm(v3(fwd.x, 0, fwd.z)), { side } = this.who;
    // Two stands a little behind Lead, so Lead stands a little ahead of Two.
    const back = this.who === LEAD ? -PAIRED.back : PAIRED.back;
    this.pos = v3(s.pos.x - dir.z * side * PAIRED.beside - dir.x * back, s.pos.y, s.pos.z + dir.x * side * PAIRED.beside - dir.z * back);
    this.vel = scale(dir, 0.01);
    this.q = this.aimed = { ...s.att };
    this.standing = true; this.wheels = 1;
    this.reflect();
  }
  /** In its shelter, until its own computer says that it moves. */
  shelter() {
    this.pos = stand(GEAR_HEIGHT, this.berth); this.vel = v3();
    this.q = this.aimed = fromHeadingPitch(-Math.PI / 2, 0);
    this.standing = true; this.wheels = 1; this.door = 0;
    this.reflect();
  }
  /** A report of where it is. `at`: when that was, by the sender's clock. `late`: seconds since then. */
  report(x: Json, at: number, late: number) {
    const n = numbers(x, NUMBERS);
    if (!n || this.down) return;
    this.met = true;
    this.course.report(vec(n), vec(n, 3), at, late);
    this.rates = vec(n, 10);
    this.aimed = spin({ x: n[6], y: n[7], z: n[8], w: n[9] || 1e-6 }, this.rates, clamp(late, 0, 0.3));
    this.q ??= this.aimed;
    this.body.g = n[13];
    this.power = clamp(n[14], 0, 1); this.wheels = clamp(n[15], 0, 1); this.standing = !!n[16]; this.burning = !!n[17]; this.door = clamp(n[18], 0, 1);
  }
  /** What it carries and how it is. */
  tellMore(x: Json) {
    if (!Array.isArray(x) || x.length !== 7) return;
    const [missiles, rounds, target, emits, down, locks, load] = x;
    if (typeof missiles === 'number') this.missiles = clamp(Math.round(missiles), 0, 40);
    if (typeof rounds === 'number') this.rounds = clamp(Math.round(rounds), 0, 999);
    if (typeof target === 'number') this.target = Math.round(target);
    this.emits = emits === true;
    this.locks = Array.isArray(locks) ? locks.filter(k => typeof k === 'number') as number[] : [];
    this.stores = readLoad(load) ?? this.stores;
    if (down === true && !this.down) this.lose();
  }
  wear(x: Json) { wearFrame(this.damage, x); for (const p of this.damage.faults) this.damage.worst.set(p, this.damage.state(p)); }
  private lose() {
    this.hurt = this.down = true;
    this.target = -1;
    this.voice.say('GROUND', `${this.who.name} is down, and has a good parachute. Rescue is on its way`, true, 60);
  }

  /** It takes no orders, and nothing here hurts it: its own computer decides that. */
  get engaged() { return !this.down && !this.standing && this.target >= 0; }
  get grounded() { return this.standing; }
  get climbing() { return false; }
  get gear() { return this.wheels; }
  get att(): Quat { return this.q ?? { x: 0, y: 0, z: 0, w: 1 }; }
  get doing() { return this.down ? 'Shot down, pilot is safe' : this.standing ? 'On the ground' : this.damage.grave ? 'Damaged' : this.human ? 'Flying with you' : 'With Lead'; }
  able() { return false; }
  takes() { return false; }
  command() {}
  tell() {}
  hit() {}
  evade() {}
  step(_s: Flight, _hunt: Hunt | null, _clear: { who: Mover; radius: number }[], dt: number) {
    if (this.down || !this.met) return;
    const { pos, vel } = this.course.step(dt);
    this.pos = pos; this.vel = vel;
    this.aimed = spin(this.aimed, this.rates, dt);
    this.q = towards(this.q ?? this.aimed, this.aimed, 1 - Math.exp(-dt / 0.07));
    // For whoever still asks for the bank alone.
    const { right, up } = axes(this.att);
    this.bank = Math.atan2(-right.y, up.y);
    if (this.damage.fire !== null) this.damage.fire += dt;
    this.reflect();
  }
  private reflect() { Object.assign(this.body, { pos: { ...this.pos }, vel: { ...this.vel }, att: { ...this.att }, onGround: this.standing, burning: this.burning, power: this.power }); }

  /** The player is gone. From here on the computer flies this jet: a wingman like any other, in the same place and the same state. */
  relieve(who: Crew = this.who): Wingman {
    const w = new Wingman(this.voice, this.armed, this.fuel, who), speed = len(this.vel);
    if (!this.standing && speed > 90) w.takeOver(this.pos, this.vel, this.bank);
    // It goes on with what the player had left, up to a wingman's usual load.
    const has = (k: Store) => Math.min(2, this.stores?.rails.filter(r => r === k).length ?? 0);
    if (this.stores) w.load({ rdr: has('rdr'), ir: has('ir') }); else w.missiles = Math.min(2, this.missiles);
    w.rounds = this.rounds; w.kills = this.kills;
    wearFrame(w.damage, packFrame(this.damage));
    if (this.down) w.hurt = w.down = true;
    return w;
  }
  /** Is this one near enough to that to be looked at? */
  sees(at: Vec3, reach: number) { const d = v3(at.x - this.pos.x, at.y - this.pos.y, at.z - this.pos.z); return Math.sqrt(dot(d, d)) < reach; }
}
