import type { Fighter, Mover } from './fighter';
import { GEAR_HEIGHT, G } from './flight';
import { type Quat, type Vec3, clamp, fromHeadingPitch, len, qmul, v3 } from './math';
import { FIELD, groundHeight } from './terrain';

/**
 * How a wingman lands at home. Everything lies along the runway, which points north: z is metres south of its middle, x metres east of it.
 * `gate`: where it turns in, along the runway and beside it. `aim`: where the way down meets the ground.
 */
export const LANDING = {
  gate: { along: 6500, side: 1900, near: 900 }, aim: 1200, slope: Math.tan(3 * Math.PI / 180),
  /** Metres a second on final, rolling to the parking place, and round a corner. */ final: 77, taxi: 14, bend: 8,
  /** How hard it turns in, and how hard it brakes on the ground, in metres a second squared. */ turn: 22, brake: 4.2,
  /** Metres before the runway at which it must be free, and how far off the ideal way it may be there: to the side, and up or down. */ decide: 900, off: [14, 14],
  /** Seconds until the wheels are out, and metres before the runway at which they start to come. */ wheels: 6, lower: 4800,
  /** The runway with the ground beside it that must be free. */ wide: FIELD.halfWidth + 12, long: FIELD.halfLength + 60,
  /** You come first if you are not further out than this many metres behind it. */ yours: 3500,
  /** Off the runway in the middle, along the taxiway, and to a place of its own on the apron. */
  way: [[0, -150], [170, -150]], stands: [570, 640], stand: 285,
};
const L = LANDING;
export type Stage = 'wait' | 'out' | 'final' | 'around' | 'roll' | 'taxi' | 'parked';
/** Anybody who may be in the way. `player`: flown by a person, who goes first. */
export interface Traffic { who: Mover; player: boolean }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const high = (p: Vec3) => p.y - FIELD.elevation - GEAR_HEIGHT;
/** Metres before the near end of the runway for somebody who comes from this end. */
const before = (p: Vec3, end: number) => p.z * end - FIELD.halfLength;
export const onStripNow = (p: Vec3) => Math.abs(p.x) < L.wide && Math.abs(p.z) < L.long && high(p) < 45;
/** Coming in to land, from either end: low, slow and lined up. Returns the metres still to go, or nothing. */
function incoming({ pos: p, vel: v }: Mover) {
  const end = Math.sign(p.z) || 1, d = before(p, end), speed = len(v);
  return d > 0 && d < 9000 && Math.abs(p.x) < 200 + d * 0.15 && high(p) < 120 + d * 0.09 && speed > 55 && speed < 125 && v.z * end < -40 && v.y < 2 ? d : null;
}

/** One landing, from the wait over the field to the parking place. In the stages `wait` and `out` the wingman flies as usual, after that it is steered here. */
export class Landing {
  stage: Stage = 'wait';
  /** Where the wheels are, 0 in to 1 out. */ gear = 0;
  /** From the south (1) or from the north (-1). */ end = 1;
  /** Times it had to go around. */ rounds = 0;
  private side = 1;
  private leg = 0;
  private heading = 0;
  private nose = 0;
  constructor(private readonly place: number, private readonly say: (text: string) => void) {}

  /** On its wheels. */
  get down() { return this.stage === 'roll' || this.stage === 'taxi' || this.stage === 'parked'; }
  /** In the air on the way in: nobody else starts an approach now. */
  get coming() { return this.stage === 'out' || this.stage === 'final'; }
  /** What it does, short enough for the displays. */
  get words() { return { wait: 'Waiting for the runway', out: 'Lining up to land', final: 'On final approach', around: 'Going around', roll: 'Landed, rolling out', taxi: 'Rolling to its place', parked: 'Landed and parked' }[this.stage]; }
  /** The way it points, on the ground and on the way down. */
  att(f: Fighter): Quat { return qmul(fromHeadingPitch(this.heading, this.nose), { x: 0, y: 0, z: -Math.sin(f.bank / 2), w: Math.cos(f.bank / 2) }); }
  /** It is steered here and not by the usual rules. */
  get steers() { return this.stage !== 'wait' && this.stage !== 'out'; }

  /** The turn-in point, if it is on the way there. */
  get gate() { return v3(this.side * L.gate.side, this.path(this.end * L.gate.along), this.end * L.gate.along); }
  private path(z: number) { return FIELD.elevation + GEAR_HEIGHT + Math.max(0, z * this.end - L.aim) * L.slope; }

  /** Decide what comes next. `turn`: no other wingman goes first. */
  step(f: Fighter, traffic: Traffic[], turn: boolean, dt: number) {
    const lower = this.down || this.stage === 'final' && before(f.pos, this.end) < L.lower;
    this.gear = clamp(this.gear + (lower ? dt : -dt) / L.wheels, 0, 1);
    if (this.stage === 'wait') this.wait(f, traffic, turn);
    else if (this.stage === 'out') this.out(f, traffic);
    else if (this.stage === 'final') this.final(f, traffic, dt);
    else if (this.stage === 'around') this.around(f, dt);
    else if (this.stage !== 'parked') this.drive(f, traffic, dt);
  }

  private wait(f: Fighter, traffic: Traffic[], turn: boolean) {
    // Somebody who stands on the runway will be there for a while. Somebody who rolls will not.
    if (!turn || traffic.some(t => onStripNow(t.who.pos) && len(t.who.vel) < 1 || t.player && incoming(t.who) !== null)) return;
    this.end = Math.sign(f.pos.z) || 1;
    this.side = Math.sign(f.pos.x) || 1;
    this.stage = 'out';
  }
  private out(f: Fighter, traffic: Traffic[]) {
    if (traffic.some(t => t.player && incoming(t.who) !== null)) { this.stage = 'wait'; return; }
    const g = this.gate;
    if (Math.hypot(f.pos.x - g.x, f.pos.z - g.z) > L.gate.near) return;
    this.stage = 'final';
    this.say(this.rounds ? 'Coming in again' : 'Turning in to land');
  }

  private final(f: Fighter, traffic: Traffic[], dt: number) {
    const { pos: p } = f, d = before(p, this.end), y = high(p), want = this.path(p.z);
    const first = traffic.some(t => { const far = incoming(t.who); return far !== null && (t.player ? far < d + L.yours : far < d + 1500 && len(t.who.vel) > 65); });
    const taken = d < L.decide && y > 4 && traffic.some(t => onStripNow(t.who.pos));
    const wide = d < L.decide && d > 0 && (Math.abs(p.x) > L.off[0] || Math.abs(p.y - want) > L.off[1]);
    if (first && y > 25 || taken || wide) {
      this.stage = 'around';
      this.rounds++;
      this.say(first ? 'You go first. I am going around' : taken ? 'The runway is not free. Going around' : 'Not lined up. Going around');
      this.around(f, dt);
      return;
    }
    // Beside the way in there may be hills.
    let floor = want;
    if (Math.abs(p.x) > 250) for (let t = 0; t <= 8; t++) floor = Math.max(floor, groundHeight(p.x + f.vel.x * t, p.z + f.vel.z * t) + 130);
    const sink = y < 12 ? -Math.max(0.9, y * 0.35) : clamp((floor - p.y) * 0.4 - (floor === want ? L.slope * len(f.vel) : 0), -11, 12);
    // The nearer to the line, the sooner it wants to be on it.
    this.steer(f, 0, p.z - this.end * clamp(Math.abs(p.x) * 2.5, 350, 1000), L.final, sink, y < 14 ? 6 : 5, dt);
    this.nose = Math.asin(clamp(f.vel.y / (len(f.vel) || 1), -1, 1)) + 0.15 * clamp((130 - len(f.vel)) / 50, 0, 1);
    if (high(p) > 0) return;
    f.pos = v3(f.pos.x, FIELD.elevation + GEAR_HEIGHT, f.pos.z);
    f.vel = v3(f.vel.x, 0, f.vel.z);
    this.stage = 'roll';
    this.gear = 1;
    this.say('Wheels are down');
  }

  /** Straight up and away beside the runway, then back to the wait. */
  private around(f: Fighter, dt: number) {
    this.steer(f, this.side * 300, f.pos.z - this.end * 1500, 130, 16, 7, dt);
    this.nose = Math.asin(clamp(f.vel.y / (len(f.vel) || 1), -1, 1)) + 0.06;
    if (high(f.pos) > 260) this.stage = 'wait';
  }

  /** Towards a point, with this speed over the ground and this climb. */
  private steer(f: Fighter, x: number, z: number, speed: number, climb: number, lift: number, dt: number) {
    const now = Math.hypot(f.vel.x, f.vel.z), h = Math.atan2(f.vel.x, -f.vel.z), off = wrap(Math.atan2(x - f.pos.x, f.pos.z - z) - h);
    const rate = clamp(off * 0.6, -L.turn / now, L.turn / now), v = now + clamp(speed - now, -3.2 * dt, 5 * dt);
    this.heading = h + rate * dt;
    f.vel = v3(Math.sin(this.heading) * v, f.vel.y + clamp(climb - f.vel.y, -lift * dt, lift * dt), -Math.cos(this.heading) * v);
    f.pos = v3(f.pos.x + f.vel.x * dt, f.pos.y + f.vel.y * dt, f.pos.z + f.vel.z * dt);
    f.bank += clamp((Math.atan2(rate * v, G) - f.bank) * 3, -1.5, 1.5) * dt;
  }

  /** On the ground: brake, off the runway, along the taxiway and into its place. */
  private drive(f: Fighter, traffic: Traffic[], dt: number) {
    const z = L.stands[this.place] ?? L.stands[0], way = [...L.way, [170, z], [L.stand, z]], last = this.leg === way.length - 1, corner = last ? 0 : 18;
    const [tx, tz] = way[this.leg], dx = tx - f.pos.x, dz = tz - f.pos.z, d = Math.hypot(dx, dz), v = len(f.vel);
    f.bank = 0;
    this.nose = Math.max(0, Math.min(this.nose, v > 50 ? 0.15 : this.nose - 0.08 * dt));
    if (last ? d < 1.5 : d < corner) {
      if (last) { f.vel = v3(); this.stage = 'parked'; this.say('Parked. Engine is off'); return; }
      if (!this.leg++) { this.stage = 'taxi'; this.say('Leaving the runway'); }
      return;
    }
    const off = wrap(Math.atan2(dx, -dz) - this.heading), sin = Math.sin(this.heading), cos = Math.cos(this.heading);
    // It stops behind whoever stands in its way.
    const stop = this.stage === 'taxi' && traffic.some(({ who: { pos: p } }) => { const x = p.x - f.pos.x, z = p.z - f.pos.z, ahead = x * sin - z * cos; return high(p) < 10 && ahead > 0 && ahead < 45 && Math.abs(x * cos + z * sin) < 14; });
    const slow = Math.sqrt((last ? 0.5 : L.bend ** 2) + 2 * (this.leg ? 1.5 : L.brake) * Math.max(0, d - corner));
    const want = stop ? 0 : Math.min(this.leg ? L.taxi : Infinity, slow, Math.abs(off) > 0.15 && this.leg ? L.bend : Infinity), now = v + clamp(want - v, -6 * dt, (this.leg || v < 10 ? 1.5 : 0) * dt);
    this.heading += clamp(off * 2, -0.45, 0.45) * Math.min(1, now / 5) * dt;
    f.vel = v3(Math.sin(this.heading) * now, 0, -Math.cos(this.heading) * now);
    f.pos = v3(f.pos.x + f.vel.x * dt, FIELD.elevation + GEAR_HEIGHT, f.pos.z + f.vel.z * dt);
  }
}
