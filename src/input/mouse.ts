import type { Input } from './input';
import { soften } from './touch';

/** How far the mouse moves, in pixels of the screen, from the middle of the stick to its end. Rolling needs a longer way than pulling, because the jet rolls so fast. */
export const REACH = { roll: 420, pitch: 260 };
const end = (v: number) => Math.min(1, Math.max(-1, v));
/** Where the stick stands after this movement of the mouse. It stops at the end, so moving back works at once. */
export const moved = (at: { x: number; y: number }, dx: number, dy: number) => ({ x: end(at.x + dx / REACH.roll), y: end(at.y + dy / REACH.pitch) });

/**
 * The mouse as the stick. It has either the stick or the pointer, never both: a right click changes between them, so displays, mirrors and looking
 * around work as always while it has the pointer. The browser is asked to hold the pointer (pointer lock). If it refuses,
 * flying works all the same, only the hidden pointer can then leave the window.
 * The middle button does the same as X, whichever of the two the mouse has.
 */
export class MouseStick {
  /** The mouse has the stick now. */
  on = false;
  /** Take the stick again when the flight goes on, because the player flew with the mouse before. */
  private wanted = false;
  private at = { x: 0, y: 0 };
  private mark: HTMLElement;

  /**
   * `flying` tells whether there is a stick to take, `busy` whether the pointer is dragging something, and `turning` whether the wheel changes
   * something under the pointer: a wheel pressed by accident while it turns must not launch a missile.
   */
  constructor(private stage: HTMLElement, private sign: HTMLElement, private input: Input, private flying: () => boolean, busy: () => boolean, turning: (e: MouseEvent) => boolean, private say: (text: string, seconds: number) => void) {
    this.mark = sign.querySelector('i')!;
    // Mouse events rather than pointer events: those do not tell of a second button while the first is down.
    stage.addEventListener('mousedown', e => {
      if (!flying()) return;
      if (e.button === 2 && !busy()) { if (this.on) this.free(); else { this.wanted = true; this.set(true); say('Flying with the mouse. Right click to free it', 3); } }
      if (e.button === 0 && this.on) { input.mouse.trigger = true; input.onKey('KeyC'); }
      if (e.button === 1) {
        // Some browsers would scroll the page with it.
        e.preventDefault();
        if (this.on || !turning(e)) { input.mouse.launch = true; input.onKey('KeyX'); }
      }
    });
    addEventListener('mouseup', e => { if (e.button === 0) input.mouse.trigger = false; if (e.button === 1) input.mouse.launch = false; });
    addEventListener('blur', () => { input.mouse.trigger = input.mouse.launch = false; });
    addEventListener('mousemove', e => { if (this.on) this.put(moved(this.at, e.movementX, e.movementY)); });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === stage;
      // Granted too late, or taken away: the browser's own way out is Escape.
      if (locked && !this.on) document.exitPointerLock(); else if (!locked && this.on) this.free();
    });
  }

  private set(on: boolean) {
    this.on = on; this.sign.hidden = !on; this.centre();
    this.stage.classList.toggle('mouse-flies', on);
    if (on) void (this.stage.requestPointerLock?.() as Promise<void> | undefined)?.catch(() => { /* it works without */ });
    else if (document.pointerLockElement === this.stage) document.exitPointerLock();
  }
  private free() { this.wanted = false; this.set(false); this.say('The mouse is free for the displays. Right click to fly with it', 3); }
  private put(at: { x: number; y: number }) {
    this.at = at;
    this.input.mouse.roll = soften(at.x, 0.06); this.input.mouse.pitch = soften(at.y, 0.06);
    this.mark.style.left = `${50 + at.x * 50}%`; this.mark.style.top = `${50 + at.y * 50}%`;
  }
  /** Stick in the middle, both buttons let go. */
  centre() { this.put({ x: 0, y: 0 }); this.input.mouse.trigger = this.input.mouse.launch = false; }
  /** The flight begins, goes on or stops: the menus need the pointer. */
  modeChanged() {
    const fly = this.flying() && this.wanted;
    if (fly !== this.on) this.set(fly); else this.centre();
  }
}
