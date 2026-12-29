import { type Vec3, clamp } from '../sim/math';
import { groundHeight } from '../sim/terrain';

/** Half the width of the ground on the scope, in metres, and the seconds of one turn of the beam. */
const REACH = 80000, TURN = 2.4, W = 1280, H = 720, R = 240, CX = W / 2, CY = 316;
const GREEN = '143,240,196', AMBER = '255,184,77';
/** Where the beam points, clockwise from north, in turns. It passes north-west for the first time after about a second. */
const beam = (t: number) => t / TURN + 0.42;
/** The contact comes down the coast from the north; far quicker than a real one, or nobody would see it move. */
export const contactAt = (t: number): Vec3 => ({ x: -34000 + 900 * t, y: 0, z: -56000 + 6500 * t });
/** When the beam has met the contact, in seconds. */
export function passes(until: number) {
  const out: number[] = [];
  for (let t = 0.02; t <= until; t += 0.02) { const p = contactAt(t), a = (Math.atan2(p.x, -p.z) / Math.PI / 2 + 1) % 1; if (Math.floor(beam(t) - a) > Math.floor(beam(t - 0.02) - a)) out.push(t); }
  return out;
}

/** A radar scope in the dark, with the true coast of the region now loaded. */
export class Scope {
  private c: CanvasRenderingContext2D;
  private coast: HTMLCanvasElement | null = null;
  constructor(canvas: HTMLCanvasElement) { canvas.width = W; canvas.height = H; this.c = canvas.getContext('2d')!; }
  /** The shoreline, traced once from the height data. */
  private trace() {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = canvas.getContext('2d')!, n = 300, size = 2 * REACH / n, level = 2.5, h = new Float32Array((n + 1) ** 2);
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) h[j * (n + 1) + i] = groundHeight(-REACH + i * size, -REACH + j * size) - level;
    c.beginPath(); c.arc(CX, CY, R, 0, 7); c.clip(); c.beginPath();
    const px = (i: number, j: number): [number, number] => [CX + (i / n * 2 - 1) * R, CY + (j / n * 2 - 1) * R];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const at = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], v = at.map(([x, y]) => h[y * (n + 1) + x]), cut: [number, number][] = [];
      for (let k = 0; k < 4; k++) { const a = v[k], b = v[(k + 1) % 4]; if (a > 0 !== b > 0) { const f = a / (a - b), [p, q] = [at[k], at[(k + 1) % 4]]; cut.push(px(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)); } }
      for (let k = 0; k + 1 < cut.length; k += 2) { c.moveTo(...cut[k]); c.lineTo(...cut[k + 1]); }
    }
    c.strokeStyle = `rgba(${GREEN},0.5)`; c.lineWidth = 1.1; c.stroke();
    return canvas;
  }
  /** Another region has another coast. */
  forget() { this.coast = null; }
  prepare() { this.coast ??= this.trace(); }
  draw(t: number) {
    this.prepare();
    const c = this.c, on = clamp(t / 0.7, 0, 1), now = beam(t) * Math.PI * 2, spot = (p: Vec3): [number, number] => [CX + p.x / REACH * R, CY + p.z / REACH * R];
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    // The camera leans in, slowly.
    const near = 1 + 0.012 * t; c.translate(CX, CY); c.scale(near, near); c.translate(-CX, -CY);
    c.globalAlpha = on;
    const glass = c.createRadialGradient(CX, CY, 0, CX, CY, R); glass.addColorStop(0, '#0c211d'); glass.addColorStop(1, '#07110f');
    c.fillStyle = glass; c.beginPath(); c.arc(CX, CY, R, 0, 7); c.fill();
    c.drawImage(this.coast!, 0, 0);
    c.lineWidth = 1; c.strokeStyle = `rgba(${GREEN},0.16)`;
    for (const k of [0.25, 0.5, 0.75]) { c.beginPath(); c.arc(CX, CY, R * k, 0, 7); c.stroke(); }
    c.beginPath(); c.moveTo(CX - R, CY); c.lineTo(CX + R, CY); c.moveTo(CX, CY - R); c.lineTo(CX, CY + R); c.stroke();
    c.strokeStyle = `rgba(${GREEN},0.6)`; c.lineWidth = 1.5; c.beginPath(); c.arc(CX, CY, R, 0, 7); c.stroke();
    c.fillStyle = `rgba(${GREEN},0.6)`; c.font = '13px Menlo, Consolas, monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let d = 0; d < 360; d += 10) { const a = d * Math.PI / 180, s = Math.sin(a), k = -Math.cos(a), long = d % 30 ? 6 : 12; c.beginPath(); c.moveTo(CX + s * R, CY + k * R); c.lineTo(CX + s * (R + long), CY + k * (R + long)); c.stroke(); if (d % 30 === 0) c.fillText(String(d).padStart(3, '0'), CX + s * (R + 27), CY + k * (R + 27)); }
    // The beam, and the light it leaves behind
    c.save(); c.translate(CX, CY); c.rotate(now - Math.PI / 2);
    const trail = c.createConicGradient(0, 0, 0); trail.addColorStop(0, `rgba(${GREEN},0)`); trail.addColorStop(0.7, `rgba(${GREEN},0)`); trail.addColorStop(1, `rgba(${GREEN},0.3)`);
    c.fillStyle = trail; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.strokeStyle = `rgba(${GREEN},0.9)`; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(R, 0); c.stroke(); c.restore();
    // The home field
    c.strokeStyle = `rgba(${GREEN},0.9)`; c.strokeRect(CX - 4, CY - 4, 8, 8);
    // The contact shines when the beam meets it and then fades; its older places stay as faint dots.
    const seen = passes(t);
    seen.forEach((at, i) => {
      const [x, y] = spot(contactAt(at)), age = t - at, last = i === seen.length - 1, light = last ? 0.45 + 0.55 * Math.exp(-age * 1.6) : 0.3;
      c.fillStyle = `rgba(${AMBER},${light})`; c.shadowColor = `rgb(${AMBER})`; c.shadowBlur = last ? 18 * light : 0;
      c.beginPath(); c.arc(x, y, last ? 5 : 3, 0, 7); c.fill(); c.shadowBlur = 0;
      if (!last) return;
      c.strokeStyle = c.fillStyle; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x - 9, y - 9); c.lineTo(x - 26, y - 26); c.lineTo(x - 96, y - 26); c.stroke();
      c.font = 'bold 14px Menlo, Consolas, monospace'; c.textAlign = 'left'; c.fillText('UNKNOWN', x - 94, y - 37);
    });
    c.globalAlpha = 1;
  }
}
