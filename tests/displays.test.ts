import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Cockpit, CockpitState } from '../src/cockpit/cockpit';
import { Head } from '../src/cockpit/head';
import { createFlight } from '../src/sim/flight';
import type { GlideHunt } from '../src/sim/glideHunt';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Shadow } from '../src/sim/shadow';
import { Sortie } from '../src/sim/sortie';
import { useRegion } from './heights';

/** A canvas that draws nothing, but remembers what was asked of it. */
type Sheet = { width: number; height: number; style: Record<string, string>; calls: string[]; options?: { willReadFrequently?: boolean } };
function canvas(): Sheet {
  const el: Sheet & { getContext?: unknown } = { width: 300, height: 150, style: {}, calls: [] };
  let k = 1;
  const own: Record<string, unknown> = {
    canvas: el, setTransform: (a: number) => { k = a; }, getTransform: () => ({ a: k }), measureText: (t: string) => ({ width: t.length * 10 }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
    createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), createPattern: () => null,
  };
  const c = new Proxy(own, { get: (o, key: string) => key in o ? o[key] : (...a: unknown[]) => { el.calls.push(key === 'drawImage' ? `drawImage ${a.slice(1).join(' ')}` : key); }, set: (o, key: string, v) => { o[key] = v; return true; } });
  el.getContext = (_: string, options?: Sheet['options']) => { el.options ??= options; return c; };
  return el;
}

describe('the displays of the 3D cockpit', () => {
  let cockpit: Cockpit, front: Sheet, make: () => Cockpit;
  const away = { on: 0 };
  const state = () => { const head = new Head(); if (away.on) head.drag(away.on * Math.PI / 180, 0); return ({
    throttle: 0.6, view: 'front', dt: 0.016, radar: { range: 40, contacts: [], sweep: 0 }, fix: null, others: [], selected: null, aim: null, arms: null, stick: { pitch: 0, roll: 0 }, light: 1,
    head, gaze: { x: 0, y: 0, z: 0, w: 1 },
  }) as unknown as CockpitState; };
  /** Draw so many pictures and say how often the main display and the small ones were painted. */
  const fly = (c: Cockpit, n: number) => {
    const s = createFlight('air'), p = c as unknown as Record<'screens' | 'engine' | 'horizon', (...a: unknown[]) => void>, seen = { screens: 0, engine: 0, horizon: 0 }, each: number[] = [];
    const spies = (['screens', 'engine', 'horizon'] as const).map(k => vi.spyOn(p, k).mockImplementation(() => { seen[k]++; }));
    for (let i = 0; i < n; i++) { const was = seen.screens + seen.engine; c.draw(s, { stall: false, terrain: false, gear: false }, state()); each.push(seen.screens + seen.engine - was); }
    spies.forEach(x => x.mockRestore()); return { ...seen, each };
  };
  beforeAll(async () => {
    vi.stubGlobal('document', { createElement: canvas, createElementNS: () => ({ addEventListener() {}, removeEventListener() {} }) }); vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} closePath() {} arc() {} rect() {} addPath() {} });
    vi.stubGlobal('Image', class { complete = false; });
    useRegion('lofoten');
    const { Cockpit } = await import('../src/cockpit/cockpit');
    make = () => { front = canvas(); const c = new Cockpit(canvas() as never, canvas() as never, front as never); c.setPixelated(false); vi.spyOn(c.room, 'update').mockImplementation(() => {}); return c; };
    cockpit = make();
  });
  afterAll(() => { vi.unstubAllGlobals(); });

  it('are all painted in every picture on a computer', () => { expect(fly(cockpit, 6)).toEqual({ screens: 6, engine: 6, horizon: 6, each: [2, 2, 2, 2, 2, 2] }); });
  it('take turns on a tablet, so that no picture waits for all of them', () => {
    const c = make(); c.spare();
    expect(fly(c, 8)).toEqual({ screens: 4, engine: 4, horizon: 4, each: [1, 1, 1, 1, 1, 1, 1, 1] });
    // From ordinary memory they reach the graphics chip faster.
    for (const s of [c.room.main, c.room.engine, c.room.horizon]) expect((s.c.canvas as unknown as Sheet).options?.willReadFrequently).toBe(true);
    expect((cockpit.room.main.c.canvas as unknown as Sheet).options?.willReadFrequently).toBeFalsy();
  });
  it('leave the empty sheet in front alone, and wipe it once after the helmet has drawn on it', () => {
    const c = make(), sheet = front, wiped = (n: number) => { sheet.calls.length = 0; fly(c, n); return sheet.calls.filter(x => x === 'clearRect').length; };
    away.on = 0; wiped(1); expect(wiped(5)).toBe(0);
    away.on = 60; expect(wiped(3)).toBe(2); expect(sheet.calls).toContain('fillText');
    away.on = 0; expect(wiped(5)).toBe(1); expect(sheet.calls).not.toContain('fillText');
  });
  it.each(['shadow', 'glide'] as const)('draw the area of a report on the map, wherever you are: %s', kind => {
    useRegion(kind === 'glide' ? 'border' : 'lofoten');
    const run = new Sortie({ kind, seed: 2, level: 'pilot', wing: false }, loadout(4)), m = run.mission as Shadow | GlideHunt, s = createFlight('air'), c = make(); let near = 0;
    for (let i = 0; i < 60 * 500 && near < 5; i++) {
      s.pos = v3(-60000, 3000, 60000); run.step(s, 1 / 60); if (i % 60) continue;
      for (const { pos } of m.circles) for (const off of [0, 3000, 90000]) {
        s.pos = v3(pos.x + off, 3000, pos.z); near++;
        // An error here would stop the picture before the cockpit is drawn.
        c.draw(s, { stall: false, terrain: false, gear: false }, { ...state(), circles: m.circles, bands: m instanceof Shadow ? m.bands : [] } as CockpitState);
      }
    }
    expect(near).toBeGreaterThan(0); useRegion('lofoten');
  });
});

describe('the map on the main display', () => {
  /** Move over the land and compare where the stored map lies with where it belongs. */
  function moving(metres: number, steps: number, k = 0.02) {
    vi.stubGlobal('document', { createElement: canvas });
    const glass = canvas() as unknown as { getContext(k: string): CanvasRenderingContext2D } & Sheet, c = glass.getContext('2d'), s = createFlight('air'), lands: [number, number][] = []; c.setTransform(1.5, 0, 0, 1.5, 0, 0);
    const self = { chart: null as null | { x: number; z: number }, map: {}, soft: false, pixelated: false, land: (_c: unknown, _k: number, x: number, y: number) => { lands.push([x, y]); } };
    let worst = 0, bare = 0;
    for (let i = 0; i < steps; i++) {
      s.pos.x += metres; s.pos.z -= metres / 2; glass.calls.length = 0;
      (Proto.prototype as unknown as { drawChart(...a: unknown[]): void }).drawChart.call(self, c, s, k, 900, 800);
      const [x, y, w, h] = glass.calls.find(q => q.startsWith('drawImage'))!.split(' ').slice(1).map(Number), [lx, ly] = lands.at(-1)!;
      worst = Math.max(worst, Math.abs(x + lx - (900 - s.pos.x * k)), Math.abs(y + ly - (800 - s.pos.z * k)));
      if (x > BOX.x || y > BOX.top || x + w < BOX.x + BOX.w || y + h < BOX.bottom) bare++;
    }
    vi.unstubAllGlobals(); return { drawn: lands.length, worst, bare };
  }
  let Proto: typeof Cockpit, BOX: { x: number; top: number; w: number; bottom: number };
  beforeAll(async () => { Proto = (await import('../src/cockpit/cockpit')).Cockpit; BOX = (await import('../src/cockpit/seat')).BOX; });

  it('is drawn once and then only moved, always to the right place and without a bare edge', () => {
    // 250 m/s for a minute at 60 pictures a second
    const { drawn, worst, bare } = moving(250 / 60, 3600);
    expect(drawn).toBeLessThan(5); expect(worst).toBeLessThan(1e-6); expect(bare).toBe(0);
  });
  it('is also right after a jump', () => { const { drawn, worst, bare } = moving(20000, 5); expect(drawn).toBe(5); expect(worst).toBeLessThan(1e-6); expect(bare).toBe(0); });
});
