import { type Flight, GEAR_HEIGHT, axes } from './flight';
import { type Vec3, clamp, len, v3 } from './math';
import { SHELTER } from './shelter';
import { FIELD } from './terrain';

/** How jets of the squadron roll on the ground: metres a second straight on and round a corner, metres before a corner at which they turn, and how near they come to whoever is ahead. */
export const ROLL = { fast: 14, bend: 8, corner: 18, gap: 45, aside: 14 };
/** Where they stop before the runway, the line to it, and the taxiway. */
const BARS = { x: 62, z: 1150 }, WAY = 170;
/** Seconds to line up before the mission begins without them, and your speed at which you are obviously taking off. */
export const FORM = { most: 60, go: 25 };
interface Body { pos: Vec3; vel: Vec3 }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Somebody stands or rolls in the way of a jet that points like this. */
export function obstructed(p: Vec3, heading: number, others: Body[]) {
  const sin = Math.sin(heading), cos = Math.cos(heading);
  return others.some(({ pos: q }) => { const x = q.x - p.x, z = q.z - p.z, ahead = x * sin - z * cos; return q.y - FIELD.elevation - GEAR_HEIGHT < 10 && ahead > 0 && ahead < ROLL.gap && Math.abs(x * cos + z * sin) < ROLL.aside; });
}
/** One step on the wheels towards a point. Returns the new heading. `push`: how fast it gains speed. */
export function rollTo(f: Body, heading: number, x: number, z: number, want: number, push: number, dt: number) {
  const v = len(f.vel), off = wrap(Math.atan2(x - f.pos.x, f.pos.z - z) - heading), now = v + clamp(want - v, -6 * dt, push * dt), h = heading + clamp(off * 2, -0.45, 0.45) * Math.min(1, now / 5) * dt;
  f.vel = v3(Math.sin(h) * now, 0, -Math.cos(h) * now);
  f.pos = v3(f.pos.x + f.vel.x * dt, FIELD.elevation + GEAR_HEIGHT, f.pos.z + f.vel.z * dt);
  return h;
}

/** A wingman on the way from its shelter to its place beside you on the runway. It never goes before you, and Three never before Two. */
export class Taxi {
  heading = -Math.PI / 2;
  /** Its engine runs. */ awake = false;
  private leg = -1;
  private woke = 0;
  constructor(f: Body, private readonly home: number, private readonly mark: number, private readonly side: -1 | 1, private readonly say: (text: string) => void) {
    f.pos = v3(SHELTER.x, FIELD.elevation + GEAR_HEIGHT, this.home); f.vel = v3();
  }
  /** Out of the way of whoever comes next: it turns up its own side of the runway. */
  get aside() { return this.leg > 3; }
  get words() { return this.leg < 0 ? 'In its shelter' : this.leg < 3 ? 'Rolling behind you' : 'Lining up beside you'; }
  /** The runway is free for it: you point north on it and do not come from behind, or you are gone. */
  private free(s: Flight) {
    if (!s.onGround) return true;
    return Math.abs(s.pos.x) < FIELD.halfWidth && axes(s.att).fwd.z < -0.95 && (s.pos.z < BARS.z || len(s.vel) < 3);
  }
  /** `before`: everybody who goes ahead of it. `door`: how far its doors are open. True once it stands where it takes off. */
  step(f: Body, s: Flight, before: Body[], others: Body[], waits: boolean, door: number, dt: number): boolean {
    const p = f.pos, v = len(f.vel);
    if (this.leg < 0) {
      if (s.starting || s.spin >= 1 || !s.onGround) this.woke += dt;
      this.awake = this.woke > 1.5 * this.mark;
      const gone = before.every(({ pos: q }) => q.x < 120 || q.x < WAY + 12 && q.z > this.home + 60 || q.y > FIELD.elevation + 20);
      if (door < 1 || this.woke < 7 + 1.5 * this.mark || !gone) return false;
      this.leg = 0;
      this.say('Rolling out behind you');
    }
    // Beside you, or behind you if you stand further back. From far behind you nobody can pass, so then it goes in ahead.
    const lane = this.side * 15 + (s.onGround ? clamp(s.pos.x, -3, 3) : 0), back = s.onGround && s.pos.z > 1100 && s.pos.z < 1190 ? Math.max(BARS.z, s.pos.z + 22) : BARS.z;
    const way = [[WAY, this.home], [WAY, BARS.z], [BARS.x, BARS.z], [lane, back], [lane, p.z - 14]], [x, z] = way[this.leg], d = Math.hypot(x - p.x, z - p.z), bars = this.leg === 2, last = this.leg === 4;
    // The last turn is slower, so it is tighter.
    if (bars ? d < 3 || p.x < BARS.x : !last && d < (this.leg === 3 ? 13 : ROLL.corner)) {
      if (bars && (waits || !this.free(s))) { f.vel = v3(); return false; }
      this.leg++;
      return false;
    }
    const lined = last && Math.abs(wrap(this.heading)) < 0.03 && Math.abs(p.x - lane) < 1, left = p.z - (s.pos.z + 7), going = !s.onGround || len(s.vel) > 1.5;
    if (lined && (going || left < 1)) { this.heading = 0; if (!going) this.say(`On your ${this.side < 0 ? 'left' : 'right'}, ready`); return true; }
    const off = Math.abs(wrap(Math.atan2(x - p.x, p.z - z) - this.heading)), open = bars && !waits && this.free(s);
    const slow = Math.sqrt((bars && !open ? 0.3 : ROLL.bend ** 2) + 3 * Math.max(0, d - (bars ? 2 : ROLL.corner)));
    // On the runway everybody has a side of their own.
    const want = this.leg < 3 && obstructed(p, this.heading, others) ? 0 : last ? clamp(Math.sqrt(3 * Math.max(0, left)), 5, ROLL.bend) : Math.min(ROLL.fast, slow, off > 0.15 || this.leg === 3 ? ROLL.bend : Infinity);
    this.heading = rollTo(f, this.heading, x, z, want, v < 10 ? 2 : 1.5, dt);
    return false;
  }
}
