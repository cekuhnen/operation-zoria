import { type Quat, type Vec3, clamp, rotate, v3 } from '../sim/math';
import type { View } from '../render/world';
import { layout } from './layout';
import { BOW } from './seat';

/**
 * A simple model of the space around the pilot, in metres from the eye: x right, y up, z back.
 * It decides which parts of the painted cockpit the sun reaches; it knows nothing about the painting itself.
 */
export const ROOM = { wall: 0.47, panel: -0.75, floor: -0.62, back: 0.45, sill: -0.15, hood: -0.175, lip: 0.13, bow: (BOW.far + BOW.near) / 2, lean: BOW.lean, seat: 0.27, head: 0.14 };
const step = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** Which way the pilot looks for one point of the 1920x1080 stage. The other views are painted looking down a little. */
export function lookAlong(view: View, x: number, y: number, focal: number): Vec3 {
  const front = view === 'front', a = (x - (front ? layout.hud.center[0] : 960)) / focal, b = -(y - (front ? layout.hud.center[1] : view === 'rear' ? 459 : 294)) / focal;
  return view === 'left' ? v3(-1, b, -a) : view === 'right' ? v3(1, b, a) : view === 'rear' ? v3(-a, b, 1) : v3(a, b, -1);
}

/** How brightly the sun shines on what is seen in this direction: 0 is shadow, 1 is full sun. `s` points to the sun, in the jet's own axes. */
export function sunOn(d: Vec3, s: Vec3): number {
  const R = ROOM, walls: [number, Vec3][] = [[Math.abs(d.x) > 1e-6 ? R.wall / Math.abs(d.x) : Infinity, v3(-Math.sign(d.x), 0.15, 0)], [d.z < 0 ? R.panel / d.z : d.z > 0 ? R.back / d.z : Infinity, v3(0, 0.3, -Math.sign(d.z))], [d.y < 0 ? R.floor / d.y : Infinity, v3(0, 1, 0)]];
  const [t, n] = walls.reduce((a, b) => b[0] < a[0] ? b : a), p = v3(d.x * t, d.y * t, d.z * t);
  const facing = step(0, 0.35, n.x * s.x + n.y * s.y + n.z * s.z);
  if (!facing) return 0;
  // Posts and rails above the sill stand in the open.
  let sun = facing;
  if (p.y > R.sill + 0.03 && Math.abs(p.x) > R.wall - 0.01) return sun;
  // The side walls, up to the sill
  if (Math.abs(s.x) > 1e-3) { const k = (Math.sign(s.x) * R.wall - p.x) / s.x; if (k > 1e-3) sun *= step(R.sill - 0.03, R.sill + 0.03, p.y + s.y * k); }
  else if (s.y <= 0) sun = 0;
  // The hood over the panel, and the nose of the jet in front of it
  if (p.y < R.hood) {
    if (s.z < -1e-3) { const k = (R.panel - p.z) / s.z; if (k > -1e-6) sun *= step(R.hood - 0.02, R.hood + 0.02, p.y + s.y * Math.max(k, 0)); }
    if (s.y > 1e-3) { const z = p.z + s.z * (R.hood - p.y) / s.y; sun *= step(R.panel + R.lip - 0.02, R.panel + R.lip + 0.03, z); }
  }
  // The seat and your own helmet, and the closed deck behind them
  if (s.z > 1e-3) {
    const seat = (0.12 - p.z) / s.z;
    if (seat > 0) { const x = p.x + s.x * seat, y = p.y + s.y * seat, round = y > 0 ? Math.sqrt(Math.max(0, 1 - (y / R.head) ** 2)) * R.head : R.seat; sun *= y < R.head ? step(round - 0.02, round + 0.03, Math.abs(x)) : 1; }
    const deck = (R.back - p.z) / s.z;
    if (deck > 0) sun *= step(-0.12, -0.04, p.y + s.y * deck);
  }
  // The arch of the canopy frame draws a stripe
  const way = s.z + R.lean * s.y;
  if (Math.abs(way) > 1e-3) { const k = (R.bow - R.lean * p.y - p.z) / way; if (k > 0.02) { const r = Math.hypot(p.x + s.x * k, p.y + s.y * k); sun *= 1 - 0.85 * (1 - step(0.02, 0.05, Math.abs(r - 0.52))); } }
  return sun;
}

/** Direction to the sun in the jet's own axes. */
export const sunInside = (sun: Vec3, att: Quat): Vec3 => rotate({ x: -att.x, y: -att.y, z: -att.z, w: att.w }, sun);

const W = 96, H = 54;
const sheet = (w: number, h: number) => { const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h }); return canvas.getContext('2d')!; };
/** Paints light and shadow over whatever is already on a canvas, and nowhere else. */
export class Sunbeam {
  private dark = sheet(W, H);
  private bright = sheet(W, H);
  private mask = sheet(1, 1);
  paint(to: CanvasRenderingContext2D, view: View, s: Vec3, power: number, color: [number, number, number], focal: number, top: number) {
    const dark = this.dark.createImageData(W, H), bright = this.bright.createImageData(W, H), a = dark.data, b = bright.data;
    for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++, o += 4) {
      const v = sunOn(lookAlong(view, (i + 0.5) * 20, (j + 0.5) * 20, focal), s);
      a[o + 2] = 10; a[o + 3] = 255 * (1 - v) * 0.3 * power;
      for (let k = 0; k < 3; k++) b[o + k] = color[k] * v * 0.2 * power;
      b[o + 3] = 255;
    }
    this.dark.putImageData(dark, 0, 0); this.bright.putImageData(bright, 0, 0);
    const { width, height } = to.canvas, m = this.mask;
    if (m.canvas.width !== width || m.canvas.height !== height) { m.canvas.width = width; m.canvas.height = height; }
    // The light, cut to the shape of the painting, so that none of it falls on the sky.
    m.setTransform(width / 1920, 0, 0, width / 1920, 0, 0);
    m.globalCompositeOperation = 'copy'; m.imageSmoothingQuality = 'high'; m.drawImage(this.bright.canvas, 0, top, 1920, 1080);
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'destination-in'; m.drawImage(to.canvas, 0, 0);
    to.save();
    to.globalCompositeOperation = 'source-atop'; to.imageSmoothingQuality = 'high'; to.drawImage(this.dark.canvas, 0, top, 1920, 1080);
    // This brightens the material itself: pale edges flash, black stays black.
    to.setTransform(1, 0, 0, 1, 0, 0); to.globalCompositeOperation = 'color-dodge'; to.drawImage(m.canvas, 0, 0);
    to.restore();
  }
}
