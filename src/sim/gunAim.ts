import { type Controls, type Flight, type Tuning, axes, defaultTuning, neutralG } from './flight';
import { type Vec3, clamp, dot, len, scale, smooth, v3 } from './math';
import { groundHeight } from './terrain';
import { GUN, type Help, type Target, type Weapons, leadDirection } from './weapons';

const G = 9.81;
const add = (a: Vec3, b: Vec3) => v3(a.x + b.x, a.y + b.y, a.z + b.z), sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);

/** Our own numbers. The help begins at `from` metres and is whole at `full`. Nearer than `near` it lets go, so that it never flies you into the target.
 * It also lets go when the jet would be in the ground within `ground` seconds. The cannon waits for the mark for `patience` seconds at most. */
export const AIM = { from: 2000, full: 1700, near: 160, clear: 260, ground: 4, patience: 1.5, gain: 2.6, settle: 0.12, ease: 0.2 };

/**
 * While you hold the trigger near an aircraft, the flight computer flies the nose onto the lead mark with the same stick you have: it rolls,
 * pulls and uses the rudder within the limits of the jet. You still have to bring the target near the nose and get close. Let go, and the jet is all yours.
 */
export class GunAim {
  /** Share of the stick the computer has now. */
  hand = 0;
  private before: { mark: Vec3; id: number; /** The part of it. */ spot?: number } | null = null;
  private drift = v3();
  private waited = 0;

  private release(w: Weapons, c: Controls): Controls { this.hand = 0; this.before = null; this.drift = v3(); w.steered = w.holding = false; return c; }

  /** The stick with the help in it. `t` is the chosen target, or null if there is none you should shoot at. */
  steer(s: Flight, c: Controls, trigger: boolean, w: Weapons, t: Target | null, id: number, dt: number, tune: Tuning = defaultTuning): Controls {
    const help: Help['steer'] = w.help.steer;
    if (!trigger) this.waited = 0;
    if (!help || !trigger || !t || t.is || s.onGround || !w.rounds) return this.release(w, c);
    const { right, up, fwd } = axes(s.att), range = len(sub(t.pos, s.pos)), mark = leadDirection(s, w.led(w.aimed(t))), spot = w.spot?.n;
    const off = Math.acos(clamp(dot(mark, fwd), -1, 1)), speed = Math.max(len(s.vel), 60);
    const share = help.hand * (1 - smooth(help.reach * 0.7, help.reach, off)) * (1 - smooth(AIM.full, AIM.from, range)) * smooth(AIM.near, AIM.clear, range) * this.room(s);
    if (share <= 0) return this.release(w, c);

    // How fast the mark itself moves across the sky, so that the nose goes along with it instead of trailing behind.
    if (this.before?.id === id && this.before.spot === spot) {
      const now = scale(sub(mark, this.before.mark), 1 / dt), most = Math.min(1, 0.6 / (len(now) || 1));
      this.drift = add(this.drift, scale(sub(scale(now, most), this.drift), 1 - Math.exp(-dt / AIM.settle)));
    } else this.drift = v3();
    this.before = { mark, id, spot };
    this.hand += (share - this.hand) * Math.min(1, dt / AIM.ease);

    // Turn the path towards the mark and hold up the weight: that is the lift it needs, and where the canopy has to point. For a mark below it pushes a little instead of rolling over.
    const error = sub(mark, scale(fwd, dot(mark, fwd))), turn = scale(add(this.drift, scale(error, AIM.gain)), speed), lift = add(turn, v3(0, G, 0));
    const x = dot(lift, right), y = dot(lift, up), roll = Math.atan2(x, up.y > 0.3 ? Math.max(y, 0.3 * G) : y);
    const neutral = neutralG(s, 1, tune), most = tune.maxG / Math.max(1, s.load?.mass ?? 1), want = y / G - neutral;
    const auto = {
      roll: clamp(roll * 3.5 / (tune.rollRate * clamp(speed / 160, 0.15, 1)), -1, 1),
      pitch: clamp(want > 0 ? want / Math.max(1, most - neutral) : want / 3, -1, 1),
      yaw: clamp(dot(error, right) * 20, -1, 1),
    };
    const mix = (k: 'pitch' | 'roll' | 'yaw') => c[k] + (auto[k] - c[k]) * this.hand;

    // Rounds are few: they wait until they would hit, but never for long.
    const good = w.onTarget(s, t, true);
    if (good) this.waited = 0; else if (range < GUN.range) this.waited += dt;
    w.steered = true; w.holding = !good && this.waited < AIM.patience;
    return { ...c, pitch: mix('pitch'), roll: mix('roll'), yaw: mix('yaw') };
  }

  /** 1 with room below, 0 when this path meets the ground too soon. */
  private room(s: Flight) {
    let least = 1;
    for (let t = 1; t <= AIM.ground; t++) least = Math.min(least, (s.pos.y + s.vel.y * t - groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) - 20) / 40);
    return clamp(least, 0, 1);
  }
}
