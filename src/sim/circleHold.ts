import { type Controls, type Flight, axes, running } from './flight';
import { type Vec3, clamp, len, v3 } from './math';
import { groundHeight } from './terrain';

const DEG = 180 / Math.PI;
/** `bank`: how steeply it circles, unless you were already turning about as hard. `speed`: what it can hold, in m/s. `floor`: metres it keeps above the highest ground on its way. `stick`: how far you must move the stick to take over. */
export const CIRCLE = { bank: 32 / DEG, least: 20 / DEG, most: 48 / DEG, speed: [140, 260] as const, floor: 300, stick: 0.35 };

/** The autopilot: a level circle from where you are, at your height and speed, so that your hands are free for the camera. */
export class CircleHold {
  on = false;
  /** 1 to the right, -1 to the left. */
  side: 1 | -1 = 1;
  bank = CIRCLE.bank;
  height = 0;
  speed = 200;
  private floor = -Infinity;
  private look = 0;

  /** Begin here. It goes on the way you are turning, or else to the side where `spot` lies. Returns why not, if it cannot. */
  start(s: Flight, spot: Vec3 | null = null): string {
    if (s.onGround || s.crashed) return 'You can circle only in the air';
    if (s.gear) return 'First pull the gear in (G)';
    if (!running(s)) return 'The engine must run';
    const { right, fwd } = axes(s.att), now = Math.asin(clamp(-right.y, -1, 1));
    const aside = spot ? fwd.x * (spot.z - s.pos.z) - fwd.z * (spot.x - s.pos.x) : 1;
    const turning = Math.abs(now) > CIRCLE.least;
    this.side = (turning ? now : aside) < 0 ? -1 : 1;
    this.bank = turning ? clamp(Math.abs(now), CIRCLE.least, CIRCLE.most) : CIRCLE.bank;
    this.height = s.pos.y; this.speed = clamp(len(s.vel), ...CIRCLE.speed);
    this.on = true; this.look = 0;
    return '';
  }
  stop() { this.on = false; }

  /** Metres from the middle of the circle to the jet. */
  get radius() { return this.speed * this.speed / 9.81 / Math.tan(this.bank); }
  /** The middle of the circle. */
  centre(s: Flight): Vec3 {
    const l = Math.hypot(s.vel.x, s.vel.z) || 1, r = this.radius * this.side;
    return v3(s.pos.x - s.vel.z / l * r, s.pos.y, s.pos.z + s.vel.x / l * r);
  }
  /** The highest ground below the circle, looked up twice a second. */
  private clear(s: Flight, dt: number) {
    this.look -= dt;
    if (this.look > 0) return;
    this.look = 0.5;
    const c = this.centre(s), r = this.radius;
    let top = groundHeight(s.pos.x, s.pos.z);
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; top = Math.max(top, groundHeight(c.x + Math.sin(a) * r, c.z + Math.cos(a) * r)); }
    for (let t = 2; t <= 16; t += 2) top = Math.max(top, groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t));
    this.floor = top + CIRCLE.floor;
  }

  /** Move the stick and the throttle of `c`. `faster`: W is 1, S is -1. */
  steer(s: Flight, c: Controls, dt: number, faster = 0) {
    this.clear(s, dt);
    this.speed = clamp(this.speed + faster * 25 * dt, ...CIRCLE.speed);
    const { right, up } = axes(s.att), v = Math.max(len(s.vel), 1), bank = Math.atan2(-right.y, up.y), path = s.vel.y / v;
    const low = this.floor - s.pos.y, goal = Math.max(this.height, this.floor);
    const climb = clamp((goal - s.pos.y) / 500, -0.12, low > 50 ? 0.35 : 0.15);
    // Well below where it should be, it climbs first and turns gently.
    const want = this.side * (low > 100 ? CIRCLE.least * 0.5 : this.bank);
    c.roll = clamp((want - bank) * 1.6, -0.6, 0.6);
    c.pitch = Math.abs(bank) > 1.2 ? 0 : clamp((climb - path) * 4, -0.25, 0.5);
    c.yaw = 0; c.brake = v > this.speed + 25; c.burner = false;
    c.throttle = clamp(0.62 + (this.speed - v) * 0.03 + Math.max(0, climb) * 1.5, 0.05, 1);
  }
}
