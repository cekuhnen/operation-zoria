import type { Away } from '../cockpit/away';
import { clamp } from '../sim/math';

const DEG = Math.PI / 180;
/** So far you can turn at the window. Farther out there is only the building; its wing on the right stands nearer. Down you can look to your own boots. */
export const REACH = { left: 58 * DEG, right: 44 * DEG, up: 22 * DEG, down: 66 * DEG };
/** The head turns the view less than in the cockpit, where a pilot must see what is behind. */
const CALM = 0.6;
/** Radians a second while an arrow key is held, at once for a short tap, and for a drag across the height of the picture. */
const KEY = 0.9, TAP = 0.05, DRAG = 0.95;
const KEYS: Record<string, [side: number, up: number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };

/** Where you look and lean at the window of the ready room: by hand, with the head, or both. Turned to the left and up in radians, moved in metres like the head. */
export class Gaze {
  readonly now: Away = { yaw: 0, pitch: 0, x: 0, y: 0, z: 0 };
  private hand = { yaw: 0, pitch: 0 };
  private held = new Set<string>();

  /** You step up to the window: straight ahead, no key held. */
  clear() { this.hand.yaw = this.hand.pitch = 0; this.release(); Object.assign(this.now, { yaw: 0, pitch: 0, x: 0, y: 0, z: 0 }); }
  release() { this.held.clear(); }
  /** Returns whether this key belongs to the window. */
  key(code: string, down: boolean) { if (!KEYS[code]) return false; if (down) { if (!this.held.has(code)) this.turn(KEYS[code][0] * TAP, KEYS[code][1] * TAP); this.held.add(code); } else this.held.delete(code); return true; }
  /** Pull the view along with the mouse or a finger, in parts of the picture's height. */
  drag(right: number, down: number) { this.turn(right * DRAG, down * DRAG); }
  private turn(yaw: number, pitch: number) { const h = this.hand; h.yaw = clamp(h.yaw + yaw, -REACH.right, REACH.left); h.pitch = clamp(h.pitch + pitch, -REACH.down, REACH.up); }

  /** `head` is null without head tracking, or while no face is seen. `atOnce`: no gliding, for players who switched motion off. */
  update(dt: number, head: Away | null, atOnce = false) {
    for (const k of this.held) this.turn(KEYS[k][0] * KEY * dt, KEYS[k][1] * KEY * dt);
    const goal: Away = {
      yaw: clamp(this.hand.yaw + (head?.yaw ?? 0) * CALM, -REACH.right, REACH.left), pitch: clamp(this.hand.pitch + (head?.pitch ?? 0) * CALM, -REACH.down, REACH.up),
      // Nobody is strapped in here: you lean farther than in the seat.
      x: (head?.x ?? 0) * 2.5, y: (head?.y ?? 0) * 2, z: head?.z ?? 0,
    };
    const part = atOnce ? 1 : 1 - Math.exp(-dt * 12);
    for (const k of ['yaw', 'pitch', 'x', 'y', 'z'] as const) this.now[k] += (goal[k] - this.now[k]) * part;
    return this.now;
  }
}
