import { type Vec3, clamp, dot, len, v3 } from './math';
import { type Flight, axes } from './flight';
import { clouded } from './skies';
import { groundHeight } from './terrain';

export const RADAR = { range: 90000, halfWidth: 60 * Math.PI / 180, halfHeight: 35 * Math.PI / 180, /** Seconds for one pass over the full width. */ sweep: 2.4, memory: 6,
  /** The narrow search: half its width, and how much further it sees because it looks at each spot for longer. */ narrow: 20 * Math.PI / 180, further: 1.25 };
export interface Track { pos: Vec3; vel: Vec3; age: number; /** Held by its heat alone: the distance is a guess. */ ir?: boolean }

/** Can the ground hide one point from the other? */
export function clearLine(a: Vec3, b: Vec3) {
  const n = Math.min(80, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 400));
  for (let i = 1; i < n; i++) {
    const t = i / n;
    if (groundHeight(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t) > a.y + (b.y - a.y) * t) return false;
  }
  return true;
}

/** Direction to a point relative to the nose: right and up in radians, range in metres. */
export function relative(s: Flight, p: Vec3) {
  const { right, up, fwd } = axes(s.att), d = v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z), range = len(d);
  return { range, azimuth: Math.atan2(dot(d, right), dot(d, fwd)), elevation: Math.asin(dot(d, up) / (range || 1)) };
}

/** How far to the right of the heading a point lies, radians, as on a map: rolling and pitching do not change it. */
export function levelTurn(s: Flight, p: Vec3) {
  const { fwd } = axes(s.att), dx = p.x - s.pos.x, dz = p.z - s.pos.z;
  return Math.atan2(fwd.x * dz - fwd.z * dx, fwd.x * dx + fwd.z * dz);
}

/** What the pilot asks of the nose: the whole width, a strip round the target, or nothing sent out at all. */
export type Search = 'wide' | 'narrow' | 'silent';
export const SEARCHES: Search[] = ['wide', 'narrow', 'silent'];
/** The infrared sensor. It sees a warm fighter from the side at `range`, further from behind and less far from ahead, and guesses distance. */
export const INFRARED = { range: 26000, tail: 1.35, nose: 0.65, error: 0.15 };
/** Who holds a track. */
export const sourceOf = (t: Track) => t.ir ? 'IR' as const : 'RADAR' as const;
export interface Echo { pos: Vec3; vel: Vec3; /** How far the radar sees it. */ range?: number; /** How warm it is, where a fighter is 1. */ heat?: number }

/** How far the infrared sensor sees something: hot exhaust shows from behind. */
export function warmth(s: Pick<Flight, 'pos'>, t: Echo) {
  const speed = len(t.vel), d = v3(t.pos.x - s.pos.x, t.pos.y - s.pos.y, t.pos.z - s.pos.z), away = speed > 60 ? dot(d, t.vel) / ((len(d) || 1) * speed) : 0;
  return INFRARED.range * (t.heat ?? 1) * (1 + (away > 0 ? INFRARED.tail - 1 : 1 - INFRARED.nose) * away);
}

/** The sensors in the nose: a radar whose beam goes back and forth, refreshing a track as it passes, and an infrared sensor that takes over when the radar is silent. */
export class Radar {
  /** Where the beam points, radians right of the heading. Like the strip it is kept level while the jet rolls. */
  beam = -RADAR.halfWidth;
  /** One entry per target, in the order given to step(). */
  tracks: (Track | null)[] = [];
  /** Which target the pilot has chosen. */
  primary = 0;
  /** What the pilot has asked for. */
  search: Search = 'wide';
  /** The radar is broken, so only the infrared sensor is left. */
  lost = false;
  /** Without electrics neither works. */
  dead = false;
  /** A closed layer of cloud hangs over the land. Heat does not get through. */
  overcast = false;
  /** Where the chosen target is thought to be, for the narrow search. */
  cue: Vec3 | null = null;
  /** The middle of the strip being searched, radians right of the heading. */
  middle = 0;
  private direction = 1;
  /** The heading one step ago. */
  private heading: number | null = null;

  get track() { return this.tracks[this.primary] ?? null; }
  /** What is really going on, whatever the pilot asked for. */
  get mode(): Search { return this.lost ? 'silent' : this.search; }
  /** Others can hear it. */
  get emits() { return this.mode !== 'silent'; }
  get half() { return this.mode === 'narrow' ? RADAR.narrow : RADAR.halfWidth; }
  next() { this.search = SEARCHES[(SEARCHES.indexOf(this.search) + 1) % SEARCHES.length]; }

  step(s: Flight, targets: (Echo | null)[], dt: number) {
    const { fwd } = axes(s.att), heading = Math.atan2(fwd.x, -fwd.z), turned = this.heading === null ? 0 : heading - this.heading, round = Math.atan2(Math.sin(turned), Math.cos(turned));
    // Near the vertical the heading jumps. That is no turn.
    const swung = Math.abs(round) < 0.05 ? round : 0;
    this.heading = heading;
    const { half, mode } = this, at = mode === 'narrow' ? this.track?.pos ?? this.cue : null, most = RADAR.halfWidth - half;
    this.middle = at ? clamp(levelTurn(s, at), -most, most) : 0;
    const left = this.middle - half, right = this.middle + half, before = clamp(this.beam, left, right);
    // The beam always moves at the same speed, so a narrow strip is searched more often.
    this.beam = before + this.direction * RADAR.halfWidth * 2 / RADAR.sweep * dt;
    if (this.beam >= right) { this.beam = right; this.direction = -1; } else if (this.beam <= left) { this.beam = left; this.direction = 1; }
    this.tracks.forEach((t, i) => {
      if (!t) return;
      t.age += dt;
      t.pos = v3(t.pos.x + t.vel.x * dt, t.pos.y + t.vel.y * dt, t.pos.z + t.vel.z * dt);
      if (t.age > RADAR.memory) this.tracks[i] = null;
    });
    targets.forEach((t, i) => { if (!t) this.tracks[i] = null; });
    if (s.onGround || this.dead) return;
    // In a turn everything slides past the beam. The step begins where the last one ended over the land, so that nothing slips through between the two.
    const from = before - swung, low = Math.min(from, this.beam), high = Math.max(from, this.beam);
    targets.forEach((target, i) => {
      if (!target) return;
      const r = relative(s, target.pos), reach = mode === 'silent' ? warmth(s, target) : (target.range ?? RADAR.range) * (mode === 'narrow' ? RADAR.further : 1);
      // How far the antenna can turn belongs to the jet, so these limits do roll with it.
      if (r.range > reach || Math.abs(r.azimuth) > RADAR.halfWidth || Math.abs(r.elevation) > RADAR.halfHeight) return;
      // With the nose far up or down something straight ahead can lie far round on the map. The end of the sweep covers it.
      const turn = clamp(levelTurn(s, target.pos), -RADAR.halfWidth, RADAR.halfWidth);
      if (turn < low - 1e-9 || turn > high + 1e-9) return;
      if (mode === 'silent' && this.overcast && clouded(s.pos.y, target.pos.y)) return;
      if (!clearLine(s.pos, target.pos)) return;
      if (mode !== 'silent') { this.tracks[i] = { pos: { ...target.pos }, vel: { ...target.vel }, age: 0 }; return; }
      // Heat gives an exact direction, but only a guess at the distance.
      const k = 1 + INFRARED.error * Math.sin(s.time * 0.15 + i * 2.1 + 1), to = (a: number, b: number) => a + (b - a) * k;
      this.tracks[i] = { pos: v3(to(s.pos.x, target.pos.x), to(s.pos.y, target.pos.y), to(s.pos.z, target.pos.z)), vel: { ...target.vel }, age: 0, ir: true };
    });
  }
}
