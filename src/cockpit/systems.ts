import type { Part } from '../sim/airframe';
import { type Damage, LABEL } from '../sim/damage';

const MINT = '#8ff0c4', AMBER = '#ffb84d', DIM = '#3f7f69', RED = '#ff6a4d', FINE = '#1d4338';
const mono = (px: number) => `bold ${px}px Menlo, Consolas, monospace`;

/** The Gripen from above in metres, nose up. The same outline as on the arming screen. */
export const OUTLINE = 'M0-7.4 .5-5.6.75-3 1-3 2.15-1.6 2.15-1.1 1-1.3 1.05-1.2 2.65.9 4.12 2.85V3.95L1.1 4.25.75 5.6.55 6.4H-.55L-.75 5.6-1.1 4.25-4.12 3.95V2.85L-2.65.9-1.05-1.2-1-1.3-2.15-1.1V-1.6L-1-3-.75-3-.5-5.6Z';
/** Which area of the outline each part fills: x, y, width, height. Later ones lie on top. The canards move with the hydraulics. */
const AREAS: [Part, number, number, number, number][] = [
  ['hydraulics', -2.3, -3, 4.6, 2], ['left', -4.2, -1.3, 3.3, 5.7], ['right', 0.9, -1.3, 3.3, 5.7],
  ['radar', -0.9, -7.4, 1.8, 2], ['electrics', -0.9, -5.4, 1.8, 2.3], ['fuselage', -0.95, -3.1, 1.9, 2.4], ['fuel', -0.95, -0.7, 1.9, 2],
  ['hydraulics', -0.95, 1.3, 1.9, 1.5], ['engine', -1.1, 2.8, 2.2, 3.6], ['tail', -0.2, 3, 0.4, 3],
];
/** Where the names go: on which side, and beside which point of the jet. */
const NAMES: Partial<Record<Part, [-1 | 1, number]>> = { radar: [-1, -6.4], electrics: [1, -4.4], fuselage: [-1, -2.6], fuel: [1, -1.6], left: [-1, 0], right: [1, 0.3], hydraulics: [-1, 5.6], tail: [1, 5.3], engine: [1, 6.6] };

/** Damage page of the left display: the jet from above, with what is hit in amber and what has failed in red. */
export function drawSystems(c: CanvasRenderingContext2D, x: number, title: number, w: number, bottom: number, d: Damage, time: number, mates: { text: string; bad: boolean }[] = []) {
  const top = title + 24, foot = bottom - 74, k = Math.min((foot - top) / 14.2, w / 14), cx = x + w / 2, cy = top + 7.6 * k, blink = Math.floor(time * 4) % 2 === 0;
  const color = (p: Part) => [MINT, AMBER, RED][d.state(p)];
  c.font = mono(20); c.textAlign = 'left'; c.fillStyle = MINT; c.fillText('JET', x + 18, title);
  const word = d.fire !== null ? 'FIRE' : d.grave ? 'GO HOME' : d.faults.length ? 'DAMAGED' : 'ALL OK';
  c.textAlign = 'right'; c.fillStyle = d.grave ? RED : d.faults.length ? AMBER : MINT; c.fillText(word, x + w - 16, title);
  // Your wingmen's jets, only once something on them is broken.
  mates.forEach((mate, i) => { c.font = mono(15); c.textAlign = 'left'; c.fillStyle = mate.bad ? RED : AMBER; c.fillText(mate.text, x + 18, title + 24 + i * 19); });

  const shape = new Path2D(OUTLINE);
  c.save(); c.translate(cx, cy); c.scale(k, k);
  c.save(); c.clip(shape);
  c.fillStyle = FINE; c.fillRect(-5, -8, 10, 15);
  for (const [p, ax, ay, aw, ah] of AREAS) if (d.state(p)) { c.fillStyle = color(p); c.fillRect(ax, ay, aw, ah); }
  if (d.fire !== null && blink) { c.fillStyle = '#ffe2a0'; c.fillRect(-1.1, 2.8, 2.2, 3.6); }
  c.restore();
  // Seams between the parts, and the fin seen from above.
  c.strokeStyle = DIM; c.lineWidth = 1.5 / k; c.save(); c.clip(shape); c.beginPath();
  for (const y of [-5.4, -3.1, -0.7, 1.3, 2.8]) { c.moveTo(-1, y); c.lineTo(1, y); }
  for (const e of [-1, 1]) { c.moveTo(e, -1.3); c.lineTo(e, 4.3); }
  c.moveTo(0, 3); c.lineTo(0, 6); c.stroke(); c.restore();
  c.strokeStyle = MINT; c.lineWidth = 3 / k; c.stroke(shape);
  c.restore();

  c.font = mono(17);
  for (const p of d.faults) {
    const at = NAMES[p];
    if (!at) continue;
    c.textAlign = at[0] < 0 ? 'left' : 'right'; c.fillStyle = color(p); c.fillText(LABEL[p], at[0] < 0 ? x + 14 : x + w - 14, cy + at[1] * k);
  }
  // What it costs you, in the order it matters.
  const lines: [string, string][] = [];
  if (d.fire !== null) lines.push(['THROTTLE BACK', RED], d.smothered > 0 ? [`HELD DOWN ${Math.ceil(d.smothered)} S`, AMBER] : d.bottle ? ['[EXTINGUISHER]', RED] : ['EXTING. EMPTY', AMBER]);
  if (d.leak) lines.push([`LEAK ${Math.round(d.leak * 60)} KG/MIN`, d.leak > 6 ? RED : AMBER]);
  const engine = d.state('engine');
  if (engine) lines.push([`POWER ${engine === 2 ? 45 : 70}% MAX`, color('engine')]);
  if (d.radarLost) lines.push([d.state('electrics') === 2 ? 'NO LOCK, NO RADAR' : 'NO RADAR', RED]);
  if (!lines.length && d.state('electrics')) lines.push(['SLOW LOCK', AMBER]);
  if (lines.length < 2 && (['left', 'right', 'hydraulics', 'fuselage'] as const).some(p => d.state(p) === 2)) lines.push(['TURN GENTLY', RED]);
  c.textAlign = 'center'; c.font = mono(19);
  lines.slice(0, 2).forEach(([text, hue], i) => { c.fillStyle = hue; c.fillText(text, cx, bottom - 50 + i * 26); });
}
