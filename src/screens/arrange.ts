import { type Arrangement, BUILT_IN, type Displays, type Grip, SIZE, WINDOWS, type Win, hide, hop, mirrored, move, show, stretch } from '../cockpit/windows';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Pixels of the display that one press of an arrow key makes a window larger or smaller. */
const STEP = 20;
/** Where to show what: the main display on its own, with its windows to drag about. Everything is saved at once. */
export function setUpArrange(displays: Displays) {
  const glass = $('arr-glass'), frames = {} as Record<Win, HTMLElement>, toggles = {} as Record<Win, HTMLButtonElement>;
  let note = '';
  const button = (into: string, text: string, act: () => void) => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className: 'quiet' }); b.onclick = act; $(into).append(b); return b; };
  const change = (a: Arrangement | null, no = '') => { note = a ? '' : no; if (a) { displays.set(a); displays.save(); } refresh(); };

  const layouts = BUILT_IN.map((b, i) => button('arr-layouts', b.name, () => { displays.choose(i); note = ''; refresh(); }));
  for (const { id, name } of WINDOWS) {
    toggles[id] = button('arr-windows', name, () => change(displays.now[id].on ? hide(displays.now, id) : show(displays.now, id), `There is no room for ${name.toLowerCase()}. Make another window smaller, or hide one`));
    const f = frames[id] = Object.assign(document.createElement('div'), { className: 'win', tabIndex: 0 });
    f.setAttribute('role', 'group');
    f.setAttribute('aria-describedby', 'arr-help');
    f.append(Object.assign(document.createElement('span'), { textContent: name }), ...[0, 1, 2, 3].map(() => document.createElement('i')));
    glass.append(f);
    hold(f, id);
    f.addEventListener('keydown', e => {
      const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
      if (!way) return;
      e.preventDefault();
      const [dx, dy] = way, now = displays.now, p = now[id];
      if (!e.shiftKey) { change(hop(now, id, dx, dy), 'There is no room on that side'); return; }
      // The edges that face the middle of the glass move, so that a window in a corner stays there.
      const grip: Grip = { x: dx ? p.x + p.w / 2 < SIZE.w / 2 ? 1 : -1 : 0, y: dy ? p.y + p.h / 2 <= SIZE.h / 2 ? 1 : -1 : 0 };
      // Right and up make it larger, left and down smaller.
      change(stretch(now, id, grip, dx * STEP * grip.x, -dy * STEP * grip.y, false), 'It cannot get larger here');
    });
  }
  button('arr-more', 'Swap sides', () => change(mirrored(displays.now)));
  const reset = button('arr-more', 'Reset this layout', () => { displays.reset(); note = ''; refresh(); });

  /** Drag the middle of a window to move it, an edge or a corner to change its size. */
  function hold(f: HTMLElement, id: Win) {
    let held: { pointer: number; grip: Grip; from: Arrangement; x: number; y: number } | null = null;
    const gripAt = (e: PointerEvent): Grip => {
      const r = f.getBoundingClientRect(), near = e.pointerType === 'touch' ? 26 : 12, side = (from: number, to: number, at: number) => at - from < near ? -1 : to - at < near ? 1 : 0;
      return { x: side(r.left, r.right, e.clientX), y: side(r.top, r.bottom, e.clientY) };
    };
    const cursor = (g: Grip) => { f.style.cursor = g.x && g.y ? g.x === g.y ? 'nwse-resize' : 'nesw-resize' : g.x ? 'ew-resize' : g.y ? 'ns-resize' : 'move'; };
    f.addEventListener('pointerdown', e => {
      if (held || e.button !== 0) return;
      e.preventDefault(); f.focus({ focusVisible: false } as FocusOptions); f.setPointerCapture(e.pointerId);
      held = { pointer: e.pointerId, grip: gripAt(e), from: displays.now, x: e.clientX, y: e.clientY };
    });
    f.addEventListener('pointermove', e => {
      if (!held) { cursor(gripAt(e)); return; }
      if (e.pointerId !== held.pointer) return;
      const { grip, from } = held, k = SIZE.w / glass.clientWidth, dx = (e.clientX - held.x) * k, dy = (e.clientY - held.y) * k;
      // Always counted from where the drag began, so that windows that made room come back when you move on.
      const a = grip.x || grip.y ? stretch(from, id, grip, dx, dy) : move(from, id, from[id].x + dx, from[id].y + dy);
      // Back at the start, a window that cannot follow is as it was.
      if (a || grip.x || grip.y) { displays.set(a ?? from); note = ''; refresh(); }
    });
    for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) f.addEventListener(end, e => { if (held && e.pointerId === held.pointer) { held = null; displays.save(); } });
  }

  function refresh() {
    const now = displays.now;
    layouts.forEach((b, i) => b.setAttribute('aria-pressed', String(i === displays.at)));
    for (const { id, name } of WINDOWS) {
      const p = now[id], f = frames[id];
      toggles[id].setAttribute('aria-pressed', String(p.on));
      f.hidden = !p.on;
      f.setAttribute('aria-label', `${name} window, ${Math.round(p.w)} by ${Math.round(p.h)}, ${Math.round(p.x)} from the left, ${Math.round(p.y)} from the top`);
      Object.assign(f.style, { left: `${p.x / SIZE.w * 100}%`, top: `${p.y / SIZE.h * 100}%`, width: `${p.w / SIZE.w * 100}%`, height: `${p.h / SIZE.h * 100}%` });
    }
    reset.disabled = !displays.changed;
    $('arr-note').textContent = note || (!now.page.on ? 'The radar window is hidden. It still comes up for a missile, after a bad hit, and for ten seconds when you choose one of its pages.'
      : !now.camera.on ? 'The target camera is hidden. Targets are still identified as before.' : 'In flight the radar window is only as tall as its page. The camera window shows only while you steer to a target, and the ILS needles on the approach.');
  }
  glass.style.aspectRatio = `${SIZE.w} / ${SIZE.h}`;
  glass.style.setProperty('--shape', String(SIZE.w / SIZE.h));
  const canvas = $<HTMLCanvasElement>('arr-map');
  Object.assign(canvas, { width: SIZE.w * 1.5, height: SIZE.h * 1.5 });
  return { refresh, picture: canvas.getContext('2d')! };
}
