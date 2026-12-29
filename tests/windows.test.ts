import { beforeEach, describe, expect, it } from 'vitest';
import { type Arrangement, BUILT_IN, Displays, EDGE, type Grip, LEAST, LEAST_RING, SIZE, WINDOWS, type Win, clash, hide, hop, inner, mirrored, move, parse, pull, ringIn, room, show, sound, stretch } from '../src/cockpit/windows';

const ids = WINDOWS.map(w => w.id), standard = BUILT_IN[0].at;
/** Everything can be read, nothing leaves the glass or covers anything else, and there is a map. */
function check(a: Arrangement, why = '') {
  for (const id of ids) {
    const p = a[id];
    if (!p.on) continue;
    expect(p.w, `${id} width ${why}`).toBeGreaterThanOrEqual(LEAST[id][0] - 1e-6); expect(p.h, `${id} height ${why}`).toBeGreaterThanOrEqual(LEAST[id][1] - 1e-6);
    expect(p.x, why).toBeGreaterThanOrEqual(EDGE - 1e-6); expect(p.y, why).toBeGreaterThanOrEqual(EDGE - 1e-6);
    expect(p.x + p.w, why).toBeLessThanOrEqual(SIZE.w - EDGE + 1e-6); expect(p.y + p.h, why).toBeLessThanOrEqual(SIZE.h - EDGE + 1e-6);
    for (const o of ids) if (o !== id && a[o].on) expect(clash({ x: p.x - 4, y: p.y - 4, w: p.w + 8, h: p.h + 8 }, a[o]), `${id} on ${o} ${why}`).toBe(false);
  }
  expect(ringIn(room(a)), why).toBeGreaterThanOrEqual(LEAST_RING);
}

describe('windows on the main display', () => {
  it('comes with layouts that work, on either side', () => {
    for (const b of BUILT_IN) { check(b.at, b.name); check(mirrored(b.at), `${b.name}, mirrored`); expect(mirrored(mirrored(b.at))).toEqual(b.at); }
  });
  it('keeps your jet in the middle of the free part of the map', () => {
    const r = room(standard);
    expect(r).toEqual({ x: 310, y: 0, w: 380, h: SIZE.h });
    // Without the radar window there is more map, further to the left.
    expect(room(hide(standard, 'page'))).toEqual({ x: 0, y: 0, w: 690, h: SIZE.h });
  });
  it('changes sides when the radar window is dragged across', () => {
    const a = move(standard, 'page', 690, 10)!;
    check(a);
    expect(a.page).toMatchObject({ x: 690, w: 300, h: 402 });
    // It ends at the edge of the glass, not beside the windows that have just left.
    expect(move(standard, 'page', 681, 14)).toEqual(a);
    for (const id of ['steer', 'camera'] as const) expect(a[id]).toMatchObject({ x: 10, w: standard[id].w, h: standard[id].h });
  });
  it('changes sides when the camera is dragged across', () => {
    const a = move(standard, 'camera', 12, 214)!;
    check(a);
    expect(a.camera).toMatchObject({ x: 10, y: 216 }); expect(a.page.x).toBe(690); expect(a.steer.x).toBe(10);
  });
  it('puts the camera above the steering window', () => {
    const a = move(standard, 'camera', 690, 10)!;
    check(a);
    expect(a.camera).toMatchObject({ x: 690, y: 10, h: 196 }); expect(a.steer.y).toBeGreaterThan(a.camera.y + a.camera.h); expect(a.steer.h).toBe(200);
  });
  it('cuts the steering window shorter for a taller camera, down to a limit', () => {
    const a = stretch(standard, 'camera', { x: 0, y: -1 }, 0, -28, false)!;
    check(a);
    expect(a.camera).toMatchObject({ y: 188, h: 224 }); expect(a.steer.h).toBe(172);
    // Pulled further, it stops at the limit, and is still free to grow to the side.
    const most = stretch(standard, 'camera', { x: -1, y: -1 }, -50, -90)!;
    check(most);
    expect(most.steer.h).toBeLessThan(LEAST.steer[1] + 1); expect(most.camera.w).toBeCloseTo(350, 0);
    expect(stretch(most, 'camera', { x: 0, y: -1 }, 0, -30)).toBeNull();
  });
  it('snaps to a small gap beside another window', () => {
    expect(move(hide(standard, 'page'), 'camera', 380, 205)!.camera).toMatchObject({ x: 384, y: 216 });
    const low = stretch(standard, 'camera', { x: 0, y: -1 }, 0, 40)!;
    expect(stretch(low, 'camera', { x: 0, y: -1 }, 0, -35)!.camera.y).toBe(216);
  });
  it('always leaves a map', () => {
    const wide = stretch(standard, 'page', { x: 1, y: 0 }, 350, 0)!;
    check(wide); expect(ringIn(room(wide))).toBeLessThan(LEAST_RING + 1);
    expect(sound({ ...standard, page: { ...standard.page, w: 680 } })).toBe(false);
  });
  it('gives a sound layout or none, wherever a window is dragged', () => {
    let moved = 0;
    for (const b of BUILT_IN) for (const from of [b.at, mirrored(b.at), hide(b.at, 'steer')]) for (const id of ids) {
      if (!from[id].on) continue;
      for (let x = -60; x < SIZE.w; x += 35) for (let y = -40; y < SIZE.h; y += 45) { const a = move(from, id, x, y); if (a) { check(a, `${b.name}: ${id} to ${x}, ${y}`); moved++; } }
      for (const gx of [-1, 0, 1] as const) for (const gy of [-1, 0, 1] as const) if (gx || gy) for (let d = -300; d <= 300; d += 60) { const a = stretch(from, id, { x: gx, y: gy } as Grip, d, -d / 2); if (a) check(a, `${b.name}: ${id} pulled ${gx} ${gy} by ${d}`); }
    }
    expect(moved).toBeGreaterThan(500);
  });
  it('moves from side to side with the arrow keys, and back', () => {
    for (const id of ids) {
      let a = standard, right = 0;
      const home = standard[id].x < SIZE.w / 2 ? 1 : -1;
      for (let n = hop(a, id, home, 0); n; n = hop(a, id, home, 0)) { check(n); a = n; if (++right > 5) break; }
      expect(right, id).toBeGreaterThan(0); expect(right, id).toBeLessThan(4);
      expect(home > 0 ? a[id].x + a[id].w : SIZE.w - a[id].x, id).toBeCloseTo(SIZE.w - EDGE);
    }
    expect(hop(standard, 'page', -1, 0)).toBeNull();
  });
  it('hides windows and finds room for them again', () => {
    for (const b of BUILT_IN) for (const id of ids) {
      const without = hide(b.at, id), a = show(without, id);
      check(without);
      expect(a, `${b.name}: ${id}`).not.toBeNull();
      check(a!); expect(a![id].on).toBe(true);
      if (b.at[id].on) expect(a).toEqual(b.at);
    }
    // Something else has taken its place in the meantime.
    const taken = stretch(hide(standard, 'camera'), 'steer', { x: 0, y: 1 }, 0, 202)!;
    expect(taken.steer.h).toBe(402);
    check(show(taken, 'camera')!); expect(show(taken, 'camera')!.camera.on).toBe(true);
  });
  it('widens a whole column when its edge is dragged in the cockpit', () => {
    const a = pull(standard, 'steer', 640)!;
    check(a);
    expect([a.steer, a.camera].map(p => [p.x, p.w])).toEqual([[640, 350], [640, 350]]); expect(a.page).toEqual(standard.page);
    expect(pull(standard, 'page', 100)!.page.w).toBe(LEAST.page[0]);
    expect(inner(pull(mirrored(standard), 'camera', 350)!.camera)).toBe(350);
    expect(pull(standard, 'page', 660)).toBeNull();
  });
});

describe('saved layouts', () => {
  const store = new Map<string, string>();
  beforeEach(() => { store.clear(); Object.assign(globalThis, { localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } } }); });
  it('remembers each layout as you left it', () => {
    const d = new Displays(), mine = mirrored(standard);
    expect(d.now).toEqual(standard); expect(d.changed).toBe(false);
    d.set(mine); d.save();
    expect(d.next()).toBe('Large camera'); expect(d.now).toEqual(BUILT_IN[1].at);
    d.set(hide(d.now, 'page')); d.save();
    const later = new Displays();
    expect(later.name).toBe('Large camera'); expect(later.now.page.on).toBe(false); expect(later.now.camera).toEqual(BUILT_IN[1].at.camera);
    later.choose(0); expect(later.now).toEqual(mine);
    later.reset(); expect(later.now).toEqual(standard); expect(new Displays().now).toEqual(standard);
    expect(new Displays().choose(1) && new Displays().now.page.on).toBe(false);
  });
  it('enlarges the camera and goes back', () => {
    const d = new Displays();
    d.choose(3); expect(d.enlarge()).toBe('Large camera'); expect(d.enlarge()).toBe('Large map');
    d.choose(1); expect(new Displays().enlarge()).toBe('Standard');
  });
  it('ignores what makes no sense', () => {
    const save = (a: Arrangement) => Object.fromEntries(ids.map((id: Win) => [id, [a[id].x, a[id].y, a[id].w, a[id].h, +a[id].on]]));
    expect(parse(save(standard))).toEqual(standard);
    for (const bad of [null, 3, {}, { page: [1, 2] }, { ...save(standard), page: [10, 10, 'wide', 402, 1] }, { ...save(standard), page: [600, 10, 300, 402, 1] }]) expect(parse(bad)).toBeNull();
    for (const text of ['', 'nonsense', 'null', '7', '{"at":9}', '{"at":"x","own":{"standard":5}}', '{"own":null}']) { store.set('displays', text); expect(new Displays().now, text).toEqual(standard); }
  });
});
