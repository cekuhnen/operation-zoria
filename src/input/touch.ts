import type { Input } from './input';

/** What the buttons need to know about the flight. */
export interface TouchState {
  throttle: number; burner: boolean; gear: boolean; pace: number;
  /** Weapons on board, and whether one is locked on. */ armed: boolean; locked: boolean;
  /** The weapons are switched off. */ safe: boolean;
  /** The engine is off and can be started. */ off: boolean;
  /** Unarmed: the buttons mark spots in the submarine hunt, or take pictures, instead of shooting. */ hunt: '' | 'mark' | 'photo';
  /** Flares and chaff left, or null where nobody shoots back. */ flares: number | null;
  /** The jet burns and the extinguisher is full. */ fire: boolean;
  /** The ejection seat: offered when the jet is in trouble, and lit once it waits for the second tap. */ eject: boolean; sure: boolean;
  /** What the radar jammer's button says, or null where no radar shoots. */ jam: string | null; jamming: boolean;
  /** The camera in your own hands, or null on the ground, and whether the jet circles by itself, or null on the ground. */ seek: 'on' | 'off' | null; circling: boolean | null; /** There is something to mark with it. */ marks?: boolean; wing: boolean; /** On the practice range the same button brings other targets. */ range?: boolean; target: boolean; tower: boolean; /** You are on your way out of the shelter and may skip it. */ runway?: boolean; /** You are parked, everything is off, and the canopy can be opened. */ canopy?: boolean; following: boolean;
  /** Looking down at the hands and legs, or null in a cockpit where that is not possible. */ down: boolean | null;
}

/** The part of the throttle's way that is ordinary power. Above it is the afterburner. */
const DRY = 0.84;
/** Where on the throttle's way, from 0 at the bottom to 1 at the top, the lever stands. */
export const leverAt = (throttle: number, burner: boolean) => burner ? (1 + DRY) / 2 + 0.01 : throttle * DRY;
/** The power for a finger at this height of the way. The last bit of dry power is easy to hit. */
export function powerAt(p: number): { throttle: number; burner: boolean } {
  const t = Math.min(1, Math.max(0, (p - 0.02) / (DRY - 0.06)));
  return { throttle: t, burner: p > DRY + 0.02 };
}
/** Soft around the middle: a thumb on glass has no spring to push against, so it needs more calm than a gamepad stick. */
export function soften(v: number, dead = 0.08) {
  const a = Math.min(1, Math.abs(v));
  return a < dead ? 0 : Math.sign(v) * ((a - dead) / (1 - dead)) ** 1.8;
}

/** Stick, throttle and buttons on the screen. Whatever you can see in the cockpit is touched there instead. */
export class Touch {
  private stick = { id: -1, x: 0, y: 0 };
  private keys = new Map<string, HTMLElement>();
  private shown = '';
  private base: HTMLElement; private knob: HTMLElement; private way: HTMLElement; private lever: HTMLElement;

  constructor(private root: HTMLElement, private input: Input) {
    const add = (className: string, into: HTMLElement = root, text = '') => { const e = Object.assign(document.createElement('div'), { className, textContent: text }); into.append(e); return e; };
    const zone = add('t-zone');
    this.base = add('t-stick'); this.knob = add('t-knob', this.base);
    this.way = add('t-throttle'); add('t-burner', this.way, 'BURN'); add('t-full', this.way, 'FULL'); this.lever = add('t-lever', this.way);

    const side = add('t-col left'), far = add('t-col right'), extra = add('t-col extra'), tl = add('t-corner left'), tr = add('t-corner right');
    this.button(side, 'KeyH', 'FLARES CHAFF'); this.button(side, 'KeyX', 'LAUNCH', on => { input.touch.launch = on; if (on) input.onKey('KeyX'); });
    this.button(side, 'KeyC', 'GUN', on => { input.touch.trigger = on; if (on) input.onKey('KeyC'); });
    this.button(side, 'Space', 'BRAKE', on => { input.touch.brake = on; });
    // A tap goes to the next target. Held on, it lets go of the target altogether.
    let held = 0;
    this.button(far, 'KeyQ', 'TARGET', on => { clearTimeout(held); if (on) { input.onKey('KeyQ'); held = window.setTimeout(() => input.onKey('Deselect'), 600); } });
    this.button(far, 'KeyU', 'WEAPON'); this.button(far, 'KeyJ', 'TWO', on => { input.touch.order = on; if (on) input.onKey('KeyJ'); }); this.button(far, 'KeyG', 'GEAR');
    this.button(extra, 'Engine', 'START ENGINE');
    // Held on, it stops the directions of the tower.
    let calling = 0;
    this.button(extra, 'KeyL', 'TOWER', on => { clearTimeout(calling); if (on) { input.onKey('KeyL'); calling = window.setTimeout(() => input.onKey('TowerOff'), 600); } });
    this.button(extra, 'Runway', 'TO RUNWAY'); this.button(extra, 'Canopy', 'CANOPY'); this.button(extra, 'Finder', 'SEARCH'); this.button(extra, 'Circle', 'CIRCLE'); this.button(extra, 'Mark', 'MARK'); this.button(extra, 'Closer', 'ZOOM +'); this.button(extra, 'Wider', 'ZOOM -'); this.button(extra, 'KeyO', 'JAM'); this.button(extra, 'Backspace', 'FIRE BOTTLE'); this.button(extra, 'Eject', 'EJECT'); this.button(extra, 'Weapons', 'WEAPONS');
    this.button(tl, 'KeyP', 'PAUSE'); this.button(tl, 'Tab', 'x1');
    this.button(tr, 'Digit5', 'EYES'); this.button(tr, 'Comma', 'LOOK DOWN'); this.button(tr, 'KeyV', 'VIEW');

    // The stick stands wherever the thumb lands, so nobody has to look for it.
    zone.addEventListener('pointerdown', e => {
      if (this.stick.id >= 0) return;
      e.preventDefault();
      const r = root.getBoundingClientRect(), half = this.base.offsetWidth / 2;
      const x = Math.min(e.clientX - r.left, r.width - half), y = Math.min(e.clientY - r.top, r.height - half);
      this.stick = { id: e.pointerId, x: x + r.left, y: y + r.top };
      Object.assign(this.base.style, { left: `${x}px`, top: `${y}px`, right: 'auto', bottom: 'auto' });
      this.base.classList.add('held');
      zone.setPointerCapture(e.pointerId);
      this.tilt(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === this.stick.id) this.tilt(e); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) zone.addEventListener(end, e => { if (e.pointerId === this.stick.id) this.centre(); });

    let hand = -1;
    const slide = (e: PointerEvent) => { const r = this.way.getBoundingClientRect(); Object.assign(input.controls, powerAt((r.bottom - e.clientY) / r.height)); };
    this.way.addEventListener('pointerdown', e => { if (hand >= 0) return; e.preventDefault(); hand = e.pointerId; this.way.setPointerCapture(hand); slide(e); });
    this.way.addEventListener('pointermove', e => { if (e.pointerId === hand) slide(e); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) this.way.addEventListener(end, e => { if (e.pointerId === hand) hand = -1; });
  }

  /** A button that acts as soon as it is touched. With `hold` it is told when it is pressed and let go. */
  private button(into: HTMLElement, code: string, name: string, hold?: (on: boolean) => void) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name, tabIndex: -1 });
    b.addEventListener('pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('held'); if (hold) hold(true); else this.input.onKey(code); });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) b.addEventListener(end, () => { b.classList.remove('held'); hold?.(false); });
    this.keys.set(code, b); into.append(b);
  }

  private tilt(e: PointerEvent) {
    const reach = this.base.offsetWidth / 2, part = (v: number) => Math.min(1, Math.max(-1, v / reach)), x = part(e.clientX - this.stick.x), y = part(e.clientY - this.stick.y);
    this.knob.style.transform = `translate(${x * reach}px, ${y * reach}px)`;
    this.input.touch.roll = soften(x); this.input.touch.pitch = soften(y);
  }
  private centre() {
    this.stick.id = -1;
    this.input.touch.roll = this.input.touch.pitch = 0;
    this.knob.style.transform = ''; this.base.removeAttribute('style'); this.base.classList.remove('held');
  }
  /** Let go of everything, for when the flight stops under your fingers. */
  release() {
    this.centre();
    Object.assign(this.input.touch, { trigger: false, launch: false, brake: false, order: false });
    for (const b of this.keys.values()) b.classList.remove('held');
  }

  /** Show the buttons that do something on this flight. Null hides everything. */
  update(s: TouchState | null) {
    const key = s ? JSON.stringify({ ...s, throttle: Math.round(s.throttle * 200) }) : '';
    if (key === this.shown) return;
    if (!s !== !this.shown) { this.root.hidden = !s; if (!s) this.release(); }
    this.shown = key;
    if (!s) return;
    const set = (code: string, show: boolean, lit = false, name = '') => { const b = this.keys.get(code)!; b.hidden = !show; b.classList.toggle('lit', lit); if (name && b.textContent !== name) b.textContent = name; };
    set('KeyH', s.flares !== null, false, `FLARES CHAFF ${s.flares}`); set('KeyO', s.jam !== null, s.jamming, s.jam ?? ''); set('KeyX', s.armed, s.locked, s.hunt ? s.hunt.toUpperCase() : 'LAUNCH'); set('KeyC', s.armed && !s.hunt);
    set('KeyQ', s.armed, false, s.hunt === 'mark' ? 'STORE' : 'TARGET'); set('KeyU', s.armed && !s.hunt); set('KeyJ', s.wing || !!s.range, false, s.range ? 'NEXT DRILL' : 'TWO'); set('KeyG', true, s.gear);
    // In the 3D cockpit its own button switches them off again.
    set('Weapons', s.armed && !s.hunt && (s.safe || s.down === null), !s.safe);
    const seeks = s.seek === 'on'; set('Finder', s.seek !== null, seeks); set('Circle', s.seek !== null && s.circling !== null, !!s.circling); set('Mark', !!s.marks, true); set('Closer', seeks); set('Wider', seeks);
    set('Engine', s.off, true); set('KeyL', s.tower, true); set('Runway', !!s.runway); set('Canopy', !!s.canopy, true); set('Backspace', s.fire, true); set('Eject', s.eject, s.sure); set('Tab', true, s.pace > 1, `x${s.pace}`); set('Digit5', s.target, s.following); set('Comma', s.down !== null, !!s.down);
    this.lever.style.bottom = `${leverAt(s.throttle, s.burner) * 100}%`;
    this.way.classList.toggle('burning', s.burner);
  }
}
