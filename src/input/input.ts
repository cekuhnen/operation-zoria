import type { Controls, Flight } from '../sim/flight';
import { clamp } from '../sim/math';
import { press, toggleEngine } from '../sim/startup';
import { PadEyes } from './pad';

const GAME_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab']);

/** Keyboard, gamepad and mouse. Key presses ramp the stick, so taps give small corrections. */
export class Input {
  readonly controls: Controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, burner: false, brake: false, gear: true, off: false, safe: false, dead: false, rest: false };
  /** Held to fire the cannon. */
  trigger = false;
  /** Held to keep firing rockets. */
  launching = false;
  /** Somebody tried to fire with the weapons off. */
  asked = false;
  /** Fingers that were on a trigger while the weapons were off, or as they were switched, must let go before anything fires. */
  private stuck = false;
  /** Only take over Tab, Space and the arrows in flight, so the menus stay usable by keyboard. */
  flying = false;
  invertPitch = false;
  /** The menu of orders is open: the direction pad moves through it. */
  menu = false;
  /** What the fingers do on the touch screen. */
  readonly touch = { pitch: 0, roll: 0, trigger: false, launch: false, brake: false, order: false };
  /** What the mouse does while it has the stick. Its middle button also launches while it has the pointer. */
  readonly mouse = { pitch: 0, roll: 0, trigger: false, launch: false };
  /** Shift is down with the key that is being handled. */
  shift = false;
  onKey: (code: string) => void = () => {};
  private down = new Set<string>();
  private padButtons: boolean[] = [];
  private padEyes = new PadEyes();

  constructor() {
    addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (this.flying && GAME_KEYS.has(e.code)) e.preventDefault();
      if (!e.repeat) { this.down.add(e.code); this.shift = e.shiftKey; this.onKey(e.code); this.shift = false; }
    });
    addEventListener('keyup', e => this.down.delete(e.code));
    addEventListener('blur', () => this.down.clear());
  }

  /** Is this key down now? The wingman's key can also be held on a gamepad or on the screen. */
  holds(code: string) { return this.down.has(code) || code === 'KeyJ' && (this.touch.order || !!this.padButtons[8]); }

  /** All weapons on or off. Returns what to say about it. */
  weapons(s: Flight) { this.stuck = true; return press('weapons', this.controls, s); }
  /** Switch the engine off, or start it again. */
  engine() { toggleEngine(this.controls); }
  /** Full power and the afterburner at once. With both there already, only the afterburner goes out. It never starts the engine. */
  full() { const c = this.controls; if (c.off) return; c.burner = !(c.burner && c.throttle >= 0.95); c.throttle = 1; }

  /** On the runway the jet is dark and the engine stands still until the pilot starts it. The weapons are off there too, unless told otherwise. */
  reset(air: boolean, safe = !air) {
    Object.assign(this.controls, { pitch: 0, roll: 0, yaw: 0, throttle: air ? 0.6 : 0, burner: false, brake: false, gear: !air, off: !air, safe, dead: !air, rest: false });
  }

  /** Called once per simulation step. */
  update(dt: number) {
    const c = this.controls, held = (...k: string[]) => k.some(x => this.down.has(x)) ? 1 : 0;
    const pad = navigator.getGamepads?.().find(p => p?.connected && p.mapping === 'standard') ?? null;
    const axis = (i: number) => { const v = pad?.axes[i] ?? 0; return Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88) ** 1.6; };
    const sign = this.invertPitch ? -1 : 1;
    const ramp = (now: number, keys: number, stick: number) => {
      if (stick) return stick;
      const rate = (keys === 0 || keys * now < 0 ? 6 : 2.8) * dt;
      return now + clamp(keys - now, -rate, rate);
    };
    // The mouse has no spring and stays where it was left, so an arrow key goes before it.
    const up = held('ArrowDown') - held('ArrowUp'), side = held('ArrowRight') - held('ArrowLeft');
    c.pitch = ramp(c.pitch, sign * up, sign * (this.touch.pitch || axis(1) || (up ? 0 : this.mouse.pitch)));
    c.roll = ramp(c.roll, side, this.touch.roll || axis(0) || (side ? 0 : this.mouse.roll));
    c.yaw = ramp(c.yaw, held('KeyD') - held('KeyA'), axis(2));
    const push = held('KeyW') - held('KeyS') + (pad ? pad.buttons[7].value - pad.buttons[6].value : 0);
    c.throttle = clamp(c.throttle + push * dt * 0.6, 0, 1);
    // The throttle never starts the engine. It stays at idle until the pilot has switched it on, so that the jet does not leap forward then.
    if (c.off) c.throttle = 0;
    if (c.throttle < 0.95) c.burner = false;
    this.trigger = this.touch.trigger || this.mouse.trigger || !!held('KeyC') || !!pad?.buttons[5].pressed;
    this.launching = this.touch.launch || this.mouse.launch || !!held('KeyX') || !!pad?.buttons[4].pressed;
    const pulled = this.trigger || this.launching;
    this.asked = pulled && !!c.safe && !this.stuck;
    this.stuck = pulled && (!!c.safe || this.stuck);
    if (this.stuck) this.trigger = this.launching = false;
    c.brake = this.touch.brake || !!held('Space') || !!pad?.buttons[0].pressed;
    pad?.buttons.forEach((b, i) => {
      if (b.pressed && !this.padButtons[i]) {
        const code = ({ 1: 'KeyB', 8: 'KeyJ', 2: 'KeyV', 3: 'KeyG', 4: 'KeyX', 9: 'KeyP', 10: 'KeyQ', 11: 'KeyH', 12: 'Digit5' } as Record<number, string>)[i];
        if (this.menu && (i === 12 || i === 13)) this.onKey(i === 12 ? 'MenuUp' : 'MenuDown');
        else if (code) this.onKey(code);
      }
      this.padButtons[i] = b.pressed;
    });
    // Looking around lasts as long as you hold the direction pad.
    const on = (i: number) => !!pad?.buttons[i]?.pressed, look = this.padEyes.update(on(14), on(15), on(13) && !this.menu, dt);
    if (look) this.onKey(look);
  }
}
