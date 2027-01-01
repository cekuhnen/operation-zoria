import { type Vec3, len } from '../sim/math';
import type { Scar } from '../sim/scars';
import { groundHeight } from '../sim/terrain';

/** A circle without trees. `young`: only the small trees that fill the woods make way, and the large ones stand. */
export interface Gap { x: number; z: number; r: number; young?: true }
/** Metres around something on the ground that stay as open as the large trees leave them, and how far it may move before it gets a new place. */
const ROOM = 30, MOVED = 12;
/** These hide under the trees on purpose. */
const HIDDEN = new Set(['post', 'camp', 'bay']);
/** The trees that an impact has felled. A bomb clears four times the radius of its hole, or the crowns around it would hang over the crater and hide it.
 * An aircraft breaks some trees beyond the ground that burns, but a small drone only a few. */
export const felled = (s: Scar): Gap => ({ x: s.pos.x, z: s.pos.z, r: s.what === 'crater' ? s.size * 4 : s.what === 'wreck' ? s.size + Math.min(8, s.size) : s.size });
/** Radius in which not even a stump is left: the hole of a bomb, or where the wreck lies. */
export const swept = (s: Scar) => s.what === 'crater' ? s.size : s.what === 'wreck' ? s.size * 0.45 : 0;
interface Thing { pos: Vec3; vel?: Vec3; what?: string }

/** Room for what stands on the ground in a mission: dense woods must not bury a target that was in sight before. */
export class Clearings {
  private of: object | null = null;
  private open: readonly Gap[] = [];
  private list: readonly Gap[] = [];
  private wait = 0;
  /** Everything gets room where it starts. Then it is the same list until something has parked in a new place. Things on the move keep to roads, where no small trees grow. */
  now(mission: object | null, open: readonly Gap[]): readonly Gap[] {
    const fresh = mission !== this.of || open !== this.open;
    if (!fresh && --this.wait > 0) return this.list;
    if (fresh) { this.of = mission; this.open = open; this.list = open; }
    this.wait = 60;
    const m = (mission ?? {}) as Record<string, unknown>, more: Gap[] = [];
    for (const key of ['targets', 'units', 'vehicles', 'troops']) for (const t of (Array.isArray(m[key]) ? m[key] : []) as Thing[]) {
      if (!t?.pos || HIDDEN.has(t.what ?? '') || !fresh && t.vel && len(t.vel) > 0.5) continue;
      const { x, y, z } = t.pos, ground = groundHeight(x, z);
      if (ground < 1 || Math.abs(y - ground) > 15 || [...this.list, ...more].some(g => g.young && Math.hypot(g.x - x, g.z - z) < MOVED)) continue;
      more.push({ x, z, r: ROOM, young: true });
    }
    if (more.length) this.list = [...this.list, ...more];
    return this.list;
  }
}
