import { clamp } from '../sim/math';
import { displayBox, layout } from './layout';

/** The windows over the map on the main display: radar and weapons, steering, and the target camera. */
export type Win = 'page' | 'steer' | 'camera';
export interface Pane { x: number; y: number; w: number; h: number }
/** Where a window stands on the glass, counted from its upper left corner. Hidden windows keep their place. */
export interface Place extends Pane { on: boolean }
export type Arrangement = Record<Win, Place>;

export const WINDOWS: { id: Win; name: string }[] = [{ id: 'page', name: 'Radar and weapons' }, { id: 'steer', name: 'Steering' }, { id: 'camera', name: 'Target camera' }];
const IDS = WINDOWS.map(w => w.id);
/** Smaller than this, a window can no longer be read. */
export const LEAST: Record<Win, [w: number, h: number]> = { page: [290, 300], steer: [240, 170], camera: [200, 130] };

const box = displayBox(layout.display.path);
export const SIZE = { w: box.w, h: box.bottom - box.top };
/** Space between a window and the edge of the glass, and between two windows. */
export const EDGE = 10, GAP = 6;
/** The compass ring round your jet never gets smaller than this, so there is always a map. */
export const LEAST_RING = 70;
/** Windows jump to a line that is this close. */
const SNAP = 18;

const put = (x: number, y: number, w: number, h: number, on = true): Place => ({ x, y, w, h, on });
/** The layouts that come with the jet. Each can be changed, and put back. */
export const BUILT_IN: { id: string; name: string; at: Arrangement }[] = [
  { id: 'standard', name: 'Standard', at: { page: put(10, 10, 300, 402), steer: put(690, 10, 300, 200), camera: put(690, 216, 300, 196) } },
  { id: 'camera', name: 'Large camera', at: { page: put(10, 10, 290, 402), steer: put(600, 10, 390, 170), camera: put(600, 186, 390, 226) } },
  { id: 'radar', name: 'Large radar', at: { page: put(10, 10, 390, 402), steer: put(700, 10, 290, 200), camera: put(700, 216, 290, 196) } },
  { id: 'map', name: 'Large map', at: { page: put(10, 10, 300, 402, false), steer: put(750, 10, 240, 170), camera: put(750, 186, 240, 226) } },
];

/** While you search with the camera: its picture as large as it gets, beside the map. */
const SEARCHING: Arrangement = { page: put(10, 10, 290, 402, false), steer: put(10, 10, 240, 170, false), camera: put(300, 10, SIZE.w - 300 - EDGE, SIZE.h - EDGE * 2) };

export const clash = (a: Pane, b: Pane) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
/** Closer than the gap between two windows. Saved places are whole numbers, so a little less will do. */
const crowds = (a: Pane, b: Pane) => { const g = GAP - 1.5; return clash({ x: a.x - g, y: a.y - g, w: a.w + g * 2, h: a.h + g * 2 }, b); };
/** Large enough to read, and inside the glass. */
export function fit(id: Win, p: Place): Place {
  const w = clamp(p.w, LEAST[id][0], SIZE.w - EDGE * 2), h = clamp(p.h, LEAST[id][1], SIZE.h - EDGE * 2);
  return { x: clamp(p.x, EDGE, SIZE.w - EDGE - w), y: clamp(p.y, EDGE, SIZE.h - EDGE - h), w, h, on: p.on };
}
/** How large the compass ring can be here. */
export const ringIn = (p: Pane) => Math.min(p.w / 2 - 24, p.h / 2 - 42);
/** The part of the glass between the windows with the most room for the compass ring. Your jet is in the middle of it. */
export function room(a: Arrangement): Pane {
  const shown = IDS.map(id => a[id]).filter(p => p.on), xs = [0, SIZE.w, ...shown.flatMap(p => [p.x, p.x + p.w])], ys = [0, SIZE.h, ...shown.flatMap(p => [p.y, p.y + p.h])];
  let best: Pane = { x: 0, y: 0, w: 0, h: 0 };
  for (const x of xs) for (const right of xs) for (const y of ys) for (const foot of ys) {
    const p = { x, y, w: right - x, h: foot - y }, more = ringIn(p) - ringIn(best);
    if (p.w <= 0 || p.h <= 0 || more < 0 || (more === 0 && p.w * p.h <= best.w * best.h) || shown.some(q => clash(p, q))) continue;
    best = p;
  }
  return best;
}
/** Nothing covers or touches anything else, and there is a map. */
export const sound = (a: Arrangement) => ringIn(room(a)) >= LEAST_RING && !IDS.some((id, i) => IDS.slice(i + 1).some(o => a[id].on && a[o].on && crowds(a[id], a[o])));
export const mirrored = (a: Arrangement) => Object.fromEntries(IDS.map(id => [id, { ...a[id], x: SIZE.w - a[id].x - a[id].w }])) as Arrangement;

/** Put one window here. Windows in its way are cut shorter or go where it came from. `lost` is how much smaller they got. */
function giveWay(from: Arrangement, id: Win, to: Place): { a: Arrangement; lost: number } | null {
  const a = { ...from, [id]: to }, old = from[id], others = IDS.filter(o => o !== id && from[o].on), hit = others.filter(o => crowds(to, from[o]));
  const done: Pane[] = [to, ...others.filter(o => !hit.includes(o)).map(o => from[o])];
  let lost = 0;
  for (const o of hit.sort((p, q) => from[q].w * from[q].h - from[p].w * from[p].h)) {
    const p = from[o], right = to.x + to.w + GAP, foot = to.y + to.h + GAP;
    const ways: Pane[] = [{ ...p, w: to.x - GAP - p.x }, { ...p, x: right, w: p.x + p.w - right }, { ...p, h: to.y - GAP - p.y }, { ...p, y: foot, h: p.y + p.h - foot }];
    if (old.on) {
      // At its own size if there is room beside that place, or else as large as the place.
      for (const w of new Set([p.w, Math.min(p.w, old.w)])) for (const h of new Set([p.h, Math.min(p.h, old.h)])) {
        const x1 = old.x + old.w - w, y1 = old.y + old.h - h;
        for (const x of [clamp(p.x, Math.min(old.x, x1), Math.max(old.x, x1)), old.x, x1]) for (const y of [clamp(p.y, Math.min(old.y, y1), Math.max(old.y, y1)), old.y, y1]) ways.push({ x, y, w, h });
      }
    }
    const inside = (q: Pane) => q.x >= EDGE && q.y >= EDGE && q.x + q.w <= SIZE.w - EDGE && q.y + q.h <= SIZE.h - EDGE;
    const less = (q: Pane) => p.w - q.w + p.h - q.h;
    const [best] = ways.filter(q => inside(q) && q.w >= LEAST[o][0] && q.h >= LEAST[o][1] && !done.some(d => crowds(d, q))).sort((q, r) => less(q) - less(r));
    if (!best) return null;
    a[o] = { x: best.x, y: best.y, w: best.w, h: best.h, on: true };
    lost += less(best); done.push(best);
  }
  return sound(a) ? { a, lost } : null;
}

/** How far to go to the closest line, for a left or upper edge at `from` and a right or lower one at `to`. */
type Lines = { from: number[]; to: number[] };
function nearest(from: number | null, to: number | null, glass: Lines, others: Lines) {
  // The edge of the glass counts most: the other windows may have moved away by the time you get there.
  for (const l of [glass, others]) {
    let best = 0, near = SNAP;
    for (const [at, on] of [[from, l.from], [to, l.to]] as const) if (at !== null) for (const v of on) if (Math.abs(v - at) < near) { near = Math.abs(v - at); best = v - at; }
    if (near < SNAP) return best;
  }
  return 0;
}
/** In line with another window, or beside it with a small gap. */
function lines(a: Arrangement, id: Win) {
  const others = IDS.filter(o => o !== id && a[o].on).map(o => a[o]);
  return { x: [{ from: [EDGE], to: [SIZE.w - EDGE] }, { from: others.flatMap(o => [o.x, o.x + o.w + GAP]), to: others.flatMap(o => [o.x + o.w, o.x - GAP]) }] as [Lines, Lines],
    y: [{ from: [EDGE], to: [SIZE.h - EDGE] }, { from: others.flatMap(o => [o.y, o.y + o.h + GAP]), to: others.flatMap(o => [o.y + o.h, o.y - GAP]) }] as [Lines, Lines] };
}

/** Move a window. The others make room, or change sides with it. Null where there is no room. */
export function move(from: Arrangement, id: Win, x: number, y: number, snap = true): Arrangement | null {
  let to = fit(id, { ...from[id], x, y });
  if (snap) { const l = lines(from, id); to = fit(id, { ...to, x: to.x + nearest(to.x, to.x + to.w, ...l.x), y: to.y + nearest(to.y, to.y + to.h, ...l.y) }); }
  const here = giveWay(from, id, to);
  if (here && !here.lost) return here.a;
  const other = giveWay(mirrored(from), id, to);
  return (!here || (other && other.lost < here.lost) ? other : here)?.a ?? null;
}
/** Which edges of a window are held: -1 for the left or upper one, 1 for the right or lower one. */
export interface Grip { x: -1 | 0 | 1; y: -1 | 0 | 1 }
/** Move the held edges of a window, as far as there is room. The opposite ones stay. Null if nothing changes. */
export function stretch(from: Arrangement, id: Win, grip: Grip, dx: number, dy: number, snap = true): Arrangement | null {
  const p = from[id], l = lines(from, id), [w, h] = LEAST[id];
  const at = (dx: number, dy: number, snap: boolean) => {
    let { x, y } = p, right = p.x + p.w, foot = p.y + p.h;
    if (grip.x < 0) { x += dx; x = clamp(x + (snap ? nearest(x, null, ...l.x) : 0), EDGE, right - w); }
    if (grip.x > 0) { right += dx; right = clamp(right + (snap ? nearest(null, right, ...l.x) : 0), x + w, SIZE.w - EDGE); }
    if (grip.y < 0) { y += dy; y = clamp(y + (snap ? nearest(y, null, ...l.y) : 0), EDGE, foot - h); }
    if (grip.y > 0) { foot += dy; foot = clamp(foot + (snap ? nearest(null, foot, ...l.y) : 0), y + h, SIZE.h - EDGE); }
    return giveWay(from, id, { x, y, w: right - x, h: foot - y, on: true })?.a ?? null;
  };
  let a = at(dx, dy, snap);
  if (!a) {
    // Something is in the way: first as wide as possible, then as tall as possible.
    const most = (part: (k: number) => Arrangement | null) => { let low = 0, high = 1; for (let i = 0; i < 9; i++) { const k = (low + high) / 2; if (part(k)) low = k; else high = k; } return low; };
    const wide = most(k => at(dx * k, 0, false)) * dx, tall = most(k => at(wide, dy * k, false)) * dy;
    a = at(wide, tall, false);
  }
  const q = a?.[id];
  return q && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y), Math.abs(q.w - p.w), Math.abs(q.h - p.h)) >= 2 ? a : null;
}
/** The next place in this direction: the edge of the glass, or its middle. For the arrow keys. */
export function hop(from: Arrangement, id: Win, dx: number, dy: number): Arrangement | null {
  const p = from[id], stops = (size: number, all: number) => [EDGE, (all - size) / 2, all - EDGE - size];
  const next = (at: number, d: number, s: number[]) => d ? (d > 0 ? s.filter(v => v > at + 1) : s.filter(v => v < at - 1).reverse()) : [at];
  for (const x of next(p.x, dx, stops(p.w, SIZE.w))) for (const y of next(p.y, dy, stops(p.h, SIZE.h))) { const a = move(from, id, x, y, false); if (a) return a; }
  return null;
}
export const hide = (a: Arrangement, id: Win): Arrangement => ({ ...a, [id]: { ...a[id], on: false } });
/** Bring a hidden window back: to its old place if that is free, or else wherever it fits. */
export function show(a: Arrangement, id: Win): Arrangement | null {
  const [w, h] = LEAST[id], usual = BUILT_IN[0].at, far = SIZE.w - EDGE - w, low = SIZE.h - EDGE - h;
  const places = [a[id], usual[id], mirrored(usual)[id], put(far, low, w, h), put(EDGE, low, w, h), put(far, EDGE, w, h), put(EDGE, EDGE, w, h), put((SIZE.w - w) / 2, low, w, h)];
  const found = places.map(p => giveWay(a, id, fit(id, { ...p, on: true }))).filter(f => !!f);
  return found.sort((p, q) => p.lost - q.lost)[0]?.a ?? null;
}

/** The edge of a window that faces the map. It can be dragged in the cockpit. */
export const inner = (p: Pane) => p.x + p.w / 2 < SIZE.w / 2 ? p.x + p.w : p.x;
/** Drag that edge. Windows whose edges are in line with it stay in line. */
export function pull(from: Arrangement, id: Win, to: number): Arrangement | null {
  const at = inner(from[id]), left = at !== from[id].x, a = { ...from };
  for (const o of IDS) {
    const p = from[o];
    if (!p.on || Math.abs(inner(p) - at) > 2 || (inner(p) !== p.x) !== left) continue;
    const x = left ? p.x : Math.min(Math.max(to, EDGE), p.x + p.w - LEAST[o][0]), right = left ? Math.max(Math.min(to, SIZE.w - EDGE), p.x + LEAST[o][0]) : p.x + p.w;
    a[o] = { ...p, x, w: right - x };
  }
  return sound(a) ? a : null;
}

type Saved = { at?: unknown; own?: Record<string, unknown> };
/** An arrangement as it was saved, or null if it makes no sense on this display. */
export function parse(v: unknown): Arrangement | null {
  const a = {} as Arrangement;
  for (const id of IDS) {
    const p = (v as Record<string, unknown> | null)?.[id];
    if (!Array.isArray(p) || p.length !== 5 || !p.every(n => typeof n === 'number' && isFinite(n))) return null;
    a[id] = fit(id, put(p[0], p[1], p[2], p[3], !!p[4]));
  }
  return sound(a) ? a : null;
}
const KEY = 'displays';

/** The four layouts as you have changed them, and which one is in use. */
export class Displays {
  at = 0;
  private own: Record<string, Arrangement> = {};
  /** Where a tap on the large camera goes back to. */
  private back = 0;
  constructor() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Saved | null;
      if (typeof v?.at === 'number' && BUILT_IN[v.at]) this.at = v.at;
      for (const { id } of BUILT_IN) { const a = parse(v?.own?.[id]); if (a) this.own[id] = a; }
    } catch { /* storage is optional */ }
  }
  /** You are searching with the camera while the jet circles by itself. Your own layout comes back afterwards. */
  searching = false;
  get now(): Arrangement { return this.searching ? SEARCHING : this.own[BUILT_IN[this.at].id] ?? BUILT_IN[this.at].at; }
  get name() { return BUILT_IN[this.at].name; }
  get changed() { return !!this.own[BUILT_IN[this.at].id]; }
  /** Change the layout in use. Call `save` once the change is finished. */
  set(a: Arrangement) { if (!this.searching) this.own[BUILT_IN[this.at].id] = a; }
  reset() { delete this.own[BUILT_IN[this.at].id]; this.save(); }
  choose(i: number) { this.at = i; this.save(); return this.name; }
  next() { return this.choose((this.at + 1) % BUILT_IN.length); }
  /** Tap the camera: the layout with the large picture, and back again. */
  enlarge() {
    const big = BUILT_IN.findIndex(b => b.id === 'camera');
    if (this.at === big) return this.choose(this.back === big ? 0 : this.back);
    this.back = this.at;
    return this.choose(big);
  }
  save() {
    const own = Object.fromEntries(Object.entries(this.own).map(([k, a]) => [k, Object.fromEntries(IDS.map(id => { const p = a[id]; return [id, [p.x, p.y, p.w, p.h].map(n => Math.round(n)).concat(+p.on)]; }))]));
    try { localStorage.setItem(KEY, JSON.stringify({ at: this.at, own })); } catch { /* storage is optional */ }
  }
}
