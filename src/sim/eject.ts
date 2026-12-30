import { type Controls, type Flight, G, axes } from './flight';
import { type Quat, type Vec3, clamp, dot, len, lerp, norm, qmul, qnorm, rotate, scale, smooth, v3 } from './math';
import { groundHeight } from './terrain';

/** What the debriefing calls it, and how the rest of the game knows that you left the jet yourself. */
export const EJECTED = 'You ejected';
/**
 * A seat like the one in a real Gripen: it works standing still on the runway, but not upside down close to the ground, or in a steep dive too low.
 * `lid`: seconds until the canopy is out of the way. `kick`: how fast the gun drives the seat out, m/s. `rocket`: how hard and how long its rocket pushes.
 * `drogue`, `chute`: how fast a person falls under the small parachute and under the big one. `open`: seconds after leaving the jet until the big one comes
 * out, `slow` the speed it waits for, and `fill` the seconds it takes to fill. `most`: the hardest the air may brake, m/s².
 */
export const SEAT = { lid: 0.35, kick: 15, rocket: 105, burn: 0.25, still: 75, drogue: 45, chute: 7, open: 1.3, slow: 130, fill: 1.2, most: 80 };
/** A second press within this many seconds fires the seat. Nobody should lose a jet to a slip of the finger. */
export const SURE = 3;
/** Faster than this on landing and the parachute has not done its work. */
const HARD = 13;
/** What is shown of it, in seconds: how long at most, how long after the jet has hit the ground, and after you have landed. */
const SHOW = { most: 16, jet: 4, landed: 3 };
/** Where the pilot sits, and the middle of the canopy, from the middle of the jet. */
const COCKPIT = v3(0, 0.3, -3.6), LID = v3(0, 0.6, -3.55);
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const floor = (p: Vec3) => Math.max(0, groundHeight(p.x, p.z));
const spin = (q: Quat, x: number, z: number, dt: number) => qnorm(qmul(q, { x: x * dt / 2, y: 0, z: z * dt / 2, w: 1 }));
/** Air that brakes something which would fall at `end` m/s. */
const braked = (vel: Vec3, end: number) => { const v = len(vel), a = Math.min(G * (v / end) ** 2, SEAT.most); return scale(vel, -a / (v || 1)); };

/** From pulling the handle until the ground. The jet itself is flown on by whoever calls this, with `controls`. */
export class Ejection {
  time = 0;
  /** The pilot, in the seat at first and then below the parachute. */
  readonly pos: Vec3; vel: Vec3; att: Quat;
  /** The canopy flies off on its own. */
  readonly lid: { pos: Vec3; vel: Vec3; att: Quat };
  stage: 'canopy' | 'seat' | 'chute' = 'canopy';
  /** How far the big parachute is open, 0 to 1. */
  open = 0;
  /** How it ended, once the pilot is down. */
  fate: 'safe' | 'sea' | 'hurt' | null = null;
  /** Height above the ground when the handle was pulled. */
  readonly height: number;
  /** When the jet came down, and when the pilot did. */
  wrecked: number | null = null;
  private landed: number | null = null;
  private left = 0;
  /** What the jet does alone: the engine stays as it was, and with nobody in it, it slowly rolls off and goes down. */
  readonly controls: Controls;

  constructor(s: Flight, hands: Controls) {
    this.pos = add(s.pos, rotate(s.att, COCKPIT)); this.vel = { ...s.vel }; this.att = { ...s.att };
    this.lid = { pos: add(s.pos, rotate(s.att, LID)), vel: { ...s.vel }, att: { ...s.att } };
    this.height = Math.max(0, s.pos.y - floor(s.pos));
    this.controls = { ...hands, pitch: s.onGround ? 0 : -0.12, roll: s.onGround ? 0 : 0.1, yaw: 0, burner: false, brake: s.onGround, throttle: s.onGround ? 0 : hands.throttle };
  }

  step(jet: Pick<Flight, 'pos' | 'vel' | 'att' | 'crashed'>, dt: number) {
    this.time += dt;
    if (jet.crashed && this.wrecked === null) this.wrecked = this.time;
    const { up, fwd } = axes(jet.att), { lid } = this;
    // The canopy lifts at its front edge, and the wind takes it backwards over the tail.
    if (this.time - dt === 0) lid.vel = add(jet.vel, add(scale(up, 14), scale(fwd, -3)));
    if (lid.pos.y > floor(lid.pos)) { lid.vel = add(lid.vel, scale(add(braked(lid.vel, 28), v3(0, -G, 0)), dt)); lid.pos = add(lid.pos, scale(lid.vel, dt)); lid.att = spin(lid.att, 4.5, 1.7, dt); }
    if (this.stage === 'canopy') {
      Object.assign(this.pos, add(jet.pos, rotate(jet.att, COCKPIT))); this.vel = { ...jet.vel }; this.att = { ...jet.att };
      if (this.time < SEAT.lid) return;
      this.stage = 'seat'; this.left = this.time; this.vel = add(this.vel, scale(up, SEAT.kick));
    }
    if (this.fate) return;
    const out = this.time - this.left, seat = rotate(this.att, v3(0, 1, 0));
    if (this.stage === 'seat' && out > SEAT.open && len(this.vel) < SEAT.slow) this.stage = 'chute';
    if (this.stage === 'chute') this.open = Math.min(1, this.open + dt / SEAT.fill);
    const end = this.stage === 'chute' ? lerp(SEAT.drogue, SEAT.chute, smooth(0, 1, this.open)) : lerp(SEAT.still, SEAT.drogue, smooth(SEAT.burn, SEAT.burn + 0.4, out));
    const push = this.stage === 'seat' && out < SEAT.burn ? SEAT.rocket : 0;
    this.vel = add(this.vel, scale(add(add(braked(this.vel, end), scale(seat, push)), v3(0, -G, 0)), dt));
    Object.assign(this.pos, add(this.pos, scale(this.vel, dt)));
    if (this.stage === 'seat') { if (out > SEAT.burn) this.att = spin(this.att, -0.9, 0.35, dt); }
    else {
      // The lines pull the pilot upright, and then it only swings a little.
      const heading = Math.atan2(fwd.x, -fwd.z), swing = 0.16 * Math.exp(-(this.time - this.left) / 14), up = qmul({ x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(-heading / 2) }, { x: swing / 2 * Math.sin(this.time * 1.3), y: 0, z: swing / 2 * Math.cos(this.time * 1.1), w: 1 });
      const near = this.att.x * up.x + this.att.y * up.y + this.att.z * up.z + this.att.w * up.w < 0 ? -1 : 1, k = Math.min(1, dt * 3), mix = (a: number, b: number) => lerp(a, b * near, k);
      this.att = qnorm({ x: mix(this.att.x, up.x), y: mix(this.att.y, up.y), z: mix(this.att.z, up.z), w: mix(this.att.w, up.w) });
    }
    const ground = floor(this.pos);
    if (this.pos.y > ground) return;
    this.fate = len(this.vel) > HARD ? 'hurt' : groundHeight(this.pos.x, this.pos.z) <= 0 ? 'sea' : 'safe';
    this.pos.y = ground; this.vel = v3(); this.landed = this.time;
  }

  /** Enough has been seen. High up nobody wants to hang there until the ground comes. */
  get over() {
    return this.landed !== null && this.time > this.landed + SHOW.landed || this.time > SHOW.most || this.open >= 1 && this.wrecked !== null && this.time > this.wrecked + SHOW.jet;
  }
  /** Fall on to the ground in one go, to know how it ends. */
  finish(jet: Pick<Flight, 'pos' | 'vel' | 'att' | 'crashed'>) {
    // Only the pilot moves on. Seven metres a second from as high as a jet can fly is less than an hour.
    for (let i = 0; !this.fate && i < 3600 * 20; i++) this.step(jet, this.open >= 1 ? 1 / 20 : 1 / 60);
    return this.fate ??= 'safe';
  }
  /** For the debriefing. */
  get story() {
    const from = this.height < 30 ? 'Close to the ground' : `From ${Math.round(this.height / (this.height < 1000 ? 10 : 100)) * (this.height < 1000 ? 10 : 100)} m`;
    return `${from}. ${this.fate === 'hurt' ? 'Too low for the parachute: badly hurt, but alive' : this.fate === 'sea' ? 'Picked up from the sea, unhurt' : 'Landed unhurt and picked up'}`;
  }
  /** What the screen says meanwhile. */
  get words() { return this.fate === 'hurt' ? 'The parachute had no time to open' : this.fate ? 'You are down. Help is on its way' : this.open >= 1 ? 'Your parachute is open' : EJECTED; }

  /** Where the camera stands and what it looks at: the pilot, with the jet beyond. `turn` is the last direction, which it leaves only slowly. */
  camera(pilot: Vec3, jet: Vec3, turn: Vec3 | null, dt: number, yaw = 0) {
    const d = sub(jet, pilot), flat = v3(d.x, 0, d.z), ahead = v3(this.controls.brake ? 0 : this.vel.x, 0, this.controls.brake ? -1 : this.vel.z);
    const want = norm(len(flat) > 40 ? flat : turn ?? (len(ahead) > 0.1 ? ahead : v3(0, 0, -1))), k = turn ? 1 - Math.exp(-dt * 1.5) : 1, from = turn ?? want;
    const mixed = v3(lerp(from.x, want.x, k), 0, lerp(from.z, want.z, k)), dir = len(mixed) > 0.05 ? norm(mixed) : want;
    // From the side while the seat goes up, then round behind the pilot, a little off the line so that nobody hides the jet.
    const side = yaw + lerp(1.25, 0.22, smooth(1.4, 5, this.time)), far = lerp(17, 30, this.open), c = Math.cos(side), s = Math.sin(side), back = v3(dir.x * c - dir.z * s, 0, dir.x * s + dir.z * c);
    const eye = add(pilot, v3(-back.x * far, lerp(4, 7, this.open), -back.z * far)), low = groundHeight(eye.x, eye.z);
    eye.y = Math.max(eye.y, Math.max(0, low) + 2);
    // Look down after the jet a little, as far as the pilot stays in the picture.
    const down = clamp(dot(norm(d), v3(0, 1, 0)), -0.5, 0) * 6;
    return { turn: dir, eye, look: add(pilot, v3(0, lerp(0, 4, this.open) + down, 0)), fov: 50 };
  }
}
