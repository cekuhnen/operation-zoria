import { type Flight, axes } from './flight';
import { type Look, LENS, lookThrough } from './lens';
import { type Vec3, clamp, cross, dot, len, norm, v3 } from './math';
import { groundHeight } from './terrain';

const DEG = 180 / Math.PI;
/** `zooms`: widths of the picture as angles. `speed`: how much of the picture's width goes by in a second. */
export const FINDER = { zooms: [24, 12, 6, 3, 1.5, 0.8].map(a => a / DEG), first: 2, speed: 0.55, step: 120, /** Metres ahead of you where it begins without a target. */ ahead: 8000 };

/** Where a line from here meets the ground, or null if it goes over the horizon or too far. */
export function meets(from: Vec3, dir: Vec3, far = LENS.far): Vec3 | null {
  const at = (d: number) => v3(from.x + dir.x * d, from.y + dir.y * d, from.z + dir.z * d), above = (d: number) => { const p = at(d); return p.y - Math.max(0, groundHeight(p.x, p.z)); };
  for (let d = FINDER.step; d <= far; d += FINDER.step) {
    if (above(d) > 0) continue;
    let a = d - FINDER.step, b = d;
    for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (above(m) > 0) a = m; else b = m; }
    const p = at(b);
    return v3(p.x, Math.max(0, groundHeight(p.x, p.z)), p.z);
  }
  return null;
}

/** A spot on the ground ahead of you, where the camera begins without a target. */
export function aheadOf(s: Flight): Vec3 {
  const { fwd } = axes(s.att), l = Math.hypot(fwd.x, fwd.z) || 1, x = s.pos.x + fwd.x / l * FINDER.ahead, z = s.pos.z + fwd.z / l * FINDER.ahead, p = v3(x, Math.max(0, groundHeight(x, z)), z);
  // A hill in between comes first.
  return meets(s.pos, norm(v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z)), FINDER.ahead * 1.5) ?? p;
}

/** The target camera in your own hands: it stays on one spot of the ground while you fly, and you move it from there. */
export class SearchCamera {
  on = false;
  /** The spot in the middle of the picture. It stays there when you put the camera away. */
  at: Vec3 | null = null;
  private step = FINDER.first;
  get wide() { return FINDER.zooms[this.step]; }

  /** `anew`: look there even if you left the camera on another spot. */
  open(at: Vec3, anew = false) { this.on = true; if (anew) this.at = null; this.at ??= v3(at.x, Math.max(0, groundHeight(at.x, at.z)), at.z); }
  close() { this.on = false; }
  /** A new flight. */
  reset() { this.on = false; this.at = null; this.step = FINDER.first; }
  /** Closer, or wider. Returns false at the end. */
  zoom(by: 1 | -1) { const to = clamp(this.step + by, 0, FINDER.zooms.length - 1), moved = to !== this.step; this.step = to; return moved; }

  /** The three directions of the picture: ahead, to its right and up. */
  private frame(s: Flight) {
    const a = this.at!, d = norm(v3(a.x - s.pos.x, a.y - s.pos.y, a.z - s.pos.z)), right = norm(cross(d, v3(0, 1, 0)));
    return { d, right, up: cross(right, d) };
  }
  /** Move the picture: x to the right and y up, each from -1 to 1. */
  slew(s: Flight, x: number, y: number, dt: number) {
    if (!this.at || (!x && !y)) return;
    const { d, right, up } = this.frame(s), k = Math.tan(this.wide) * FINDER.speed * dt;
    const go = (a: number, b: number) => meets(s.pos, norm(v3(d.x + right.x * a + up.x * b, d.y + right.y * a + up.y * b, d.z + right.z * a + up.z * b)));
    // At the horizon it still moves to the sides.
    this.at = go(x * k, y * k) ?? (x ? go(x * k, 0) : null) ?? this.at;
  }
  /** Move to what lies here in the picture, from -1 to 1 across and up. */
  point(s: Flight, x: number, y: number, aspect: number) {
    if (!this.at) return;
    const { d, right, up } = this.frame(s), k = Math.tan(this.wide / 2), a = x * k, b = y * k / aspect;
    this.at = meets(s.pos, norm(v3(d.x + right.x * a + up.x * b, d.y + right.y * a + up.y * b, d.z + right.z * a + up.z * b))) ?? this.at;
  }
  /** What it sees now. */
  look(s: Flight, overcast = false): Look { const l = lookThrough(s, this.at, 200, overcast); return l.blind ? l : { wide: this.wide, blind: null }; }
  /** Where a place lies in the picture, from -1 to 1 across and up, for a picture this much wider than high. Null outside it. */
  place(s: Flight, p: Vec3, aspect: number): [x: number, y: number] | null {
    if (!this.at) return null;
    const { d, right, up } = this.frame(s), o = v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z), deep = dot(o, d), half = Math.tan(this.wide / 2);
    if (deep <= 0) return null;
    const x = dot(o, right) / deep / half, y = dot(o, up) / deep / half * aspect;
    return Math.abs(x) < 1 && Math.abs(y) < 1 ? [x, y] : null;
  }
  /** Metres from the jet to the spot. */
  range(s: Flight) { const a = this.at; return a ? len(v3(a.x - s.pos.x, a.y - s.pos.y, a.z - s.pos.z)) : 0; }
}
