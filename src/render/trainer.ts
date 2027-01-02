import * as THREE from 'three';
import { own } from './release';
import { solid } from './light';
import { Stuff } from './matter';
import { type P, type Row, Shape, type Surface, placed } from './shape';
import { type Pen, FONT, sheet } from './sheet';

/**
 * The squadron's own simulator: the cockpit section of a retired jet, cut off behind the seat and set on a trolley, with a big old screen
 * before it. The panel was refitted to look like the jet you fly: one wide display, a small one on each side, and a head-up display.
 * Measured from its own middle: x right, y up from the floor, z back.
 */
const DARK = 0x24282b, STEEL = 0x8a949b, FRAME = 0x59636a, OLIVE = 0x56613f, WHITE = 0xdedbcf, YELLOW = 0xe2b71f, RED = 0xa8281c, BLACK = 0x15181a;
/** The green coat that protects the bare metal inside a jet, and the grey of its panels. */
const PRIMER = 0x7f8a57, PRIMED = 0x6d7849, PANEL = 0x7d858b, TROLLEY = 0x46514f, HOOD = 0x1e2123;
/** The glass of the big screen. */
export const TUBE = { z: -1.02, wide: 1.18, low: 1.24, high: 1.98 };
/** Where the jet was cut, where the cockpit opens in front, and the upper edge of its walls, in turns from the right. */
export const CUT = 0.72;
const FRONT = -0.66, NOSE = -1.34, SILL = 0.075, BULKHEAD = 0.5;
/** The head-up display: how far forward it stands, and its top. It must stay below the line from the eye to the big screen. */
export const SIGHT = { z: -0.57, top: 1.29 };
const ROWS: Row[] = [[NOSE, 0.24, 0.8, 0.44, 2.4], [-1.05, 0.34, 0.9, 0.33, 2.7], [-0.7, 0.42, 0.97, 0.26, 3], [-0.2, 0.46, 1, 0.23, 3.2], [CUT, 0.47, 1, 0.22, 3.2]];

/** Paint and markings, drawn flat and then laid round the skin: across is the place along the jet, down is the way round from the keel. */
function skin(hull: Surface) {
  const N = 240, S = [0]; for (let k = 1; k <= N; k++) { const a = hull(0, (k - 1) / N - 0.25), b = hull(0, k / N - 0.25); S.push(S[k - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const round = S[N], way = (v: number) => { const q = Math.min(N, Math.max(0, (v + 0.25) * N)), i = Math.min(N - 1, Math.floor(q)); return S[i] + (S[i + 1] - S[i]) * (q - i); };
  const long = CUT - NOSE, dots = 760, canvas = document.createElement('canvas'), w = canvas.width = Math.round(long * dots), h = canvas.height = Math.round(round * dots), c = canvas.getContext('2d')!;
  // Splinter paint: straight edges between four colours
  const odd = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }, NX = 5, NY = 8, spot = (i: number, j: number): [number, number] => [(i + (odd(i * 7 + j * 31) - 0.5) * 0.8) / NX * w * 1.2 - w * 0.1, (j + (odd(i * 13 + j * 17 + 5) - 0.5) * 0.8) / NY * h * 1.2 - h * 0.1];
  for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) for (const t of [0, 1]) {
    const a = spot(i, j), b = spot(i + 1, j + 1), q = t ? spot(i + 1, j) : spot(i, j + 1); c.fillStyle = c.strokeStyle = ['#64733f', '#34462f', '#6f583a', '#272b22'][(i * 2 + j * 3 + t * (1 + (i + j) % 2)) % 4]; c.lineWidth = 2;
    c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.lineTo(...q); c.closePath(); c.fill(); c.stroke();
  }
  const X = (z: number) => (z - NOSE) * dots;
  // Sun and weather have bleached it in patches, and dirt has run down from the joints
  for (let k = 0; k < 90; k++) { const x = odd(k) * w, y = odd(k + 200) * h, r = (0.05 + 0.16 * odd(k + 400)) * dots, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, k % 2 ? '#c8c8a012' : '#0a0c0816'); g.addColorStop(1, '#00000000'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  // Joints with their rows of rivets
  const joint = (x0: number, y0: number, x1: number, y1: number) => { c.strokeStyle = '#12150fd0'; c.lineWidth = 2.6; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); c.strokeStyle = '#c4c9a838'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(x0 + 2.4, y0 + 2.4); c.lineTo(x1 + 2.4, y1 + 2.4); c.stroke(); const l = Math.hypot(x1 - x0, y1 - y0), n = Math.round(l / 20), nx = -(y1 - y0) / l * 9, ny = (x1 - x0) / l * 9; for (let k = 0; k < n; k++) for (const s of [-1, 1]) { const x = x0 + (x1 - x0) * (k + 0.5) / n + nx * s, y = y0 + (y1 - y0) * (k + 0.5) / n + ny * s; c.fillStyle = '#12150f90'; c.beginPath(); c.arc(x, y, 2, 0, 7); c.fill(); c.fillStyle = '#d6dabc40'; c.fillRect(x - 1.5, y - 1.8, 1.6, 1.2); } };
  for (const z of [-1.08, -0.68, -0.18, 0.3]) joint(X(z), 0, X(z), h);
  /** Draw at a height on one side of the jet, with x to the reader's right and y down, in metres. */
  const on = (s: number, z: number, y: number, draw: () => void) => { let best = 0, near = 9; for (let k = 0; k <= 120; k++) { const v = s > 0 ? -0.25 + k / 240 : 0.25 + k / 240, d = Math.abs(hull(0, v)[1] - y); if (d < near) { near = d; best = v; } } c.save(); c.translate(X(z), way(best) * dots); if (s > 0) c.rotate(Math.PI); c.scale(dots, dots); draw(); c.restore(); };
  const text = (t: string, x: number, y: number, size: number, hue: string) => { c.save(); c.translate(x, y); c.scale(size / 100, size / 100); c.fillStyle = hue; c.font = `bold 100px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, 0, 0); c.restore(); };
  const plate = (x: number, y: number, wide: number, high: number) => { c.strokeStyle = '#12150fc0'; c.lineWidth = 0.0035; c.strokeRect(x - wide / 2, y - high / 2, wide, high); c.strokeStyle = '#c4c9a830'; c.lineWidth = 0.0018; c.strokeRect(x - wide / 2 + 0.003, y - high / 2 + 0.003, wide, high); c.fillStyle = '#b9bdb0'; for (const p of [-1, 1]) for (const q of [-1, 1]) { c.beginPath(); c.arc(x + p * (wide / 2 - 0.013), y + q * (high / 2 - 0.013), 0.0045, 0, 7); c.fill(); } };
  for (const s of [-1, 1]) {
    for (const y of [0.4, 0.72]) on(s, 0, y, () => { c.save(); c.scale(1 / dots, 1 / dots); joint(-w, 0, w, 0); c.restore(); });
    on(s, 0.06, 0.55, () => plate(0, 0, 0.3, 0.19)); on(s, -0.42, 0.5, () => plate(0, 0, 0.24, 0.13));
    // Three crowns on blue, ringed in yellow
    on(s, 0.5, 0.57, () => { for (const [r, hue] of [[0.118, '#c9a227'], [0.1, '#1f4f8a']] as const) { c.fillStyle = hue; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill(); } c.fillStyle = '#d8b030'; for (const [x, y] of [[-0.04, -0.03], [0.04, -0.03], [0, 0.042]]) { c.beginPath(); for (const [p, q] of [[-0.022, 0.02], [-0.03, -0.014], [-0.013, 0.002], [0, -0.024], [0.013, 0.002], [0.03, -0.014], [0.022, 0.02]]) c.lineTo(x + p, y + q); c.fill(); } });
    // The seat can still be read off the skin: a warning triangle, and an arrow to the handle that frees the pilot
    on(s, 0.17, 0.785, () => { c.fillStyle = '#e4e1d6'; c.beginPath(); c.moveTo(-0.062, -0.043); c.lineTo(0.062, -0.043); c.lineTo(0, 0.058); c.fill(); c.fillStyle = '#b5281c'; c.beginPath(); c.moveTo(-0.05, -0.036); c.lineTo(0.05, -0.036); c.lineTo(0, 0.045); c.fill(); text('!', 0, -0.006, 0.042, '#e4e1d6'); });
    on(s, -0.16, 0.78, () => { c.fillStyle = '#d9a92a'; c.beginPath(); for (const [p, q] of [[-0.13, -0.026], [0.06, -0.026], [0.06, -0.045], [0.125, 0], [0.06, 0.045], [0.06, 0.026], [-0.13, 0.026]]) c.lineTo(p * -s, q); c.fill(); text('RESCUE', s * 0.03, 0.002, 0.034, '#1a1c16'); });
    on(s, -0.88, 0.66, () => text('07', 0, 0, 0.2, '#d8b030')); on(s, 0.06, 0.55, () => text('EXT PWR 28V', 0, 0.066, 0.016, '#d8d6c4'));
    // Boots and sleeves have worn the edge down to the metal
    for (let k = 0; k < 70; k++) on(s, FRONT + odd(k + 40) * (CUT - FRONT), 0.835 - 0.035 * odd(k + 90) ** 3, () => { c.fillStyle = k % 3 ? '#9aa09480' : '#7f8a5790'; c.fillRect(0, 0, 0.006 + 0.03 * odd(k), 0.002 + 0.005 * odd(k + 9)); });
  }
  for (let k = 0; k < 60; k++) { const x = X(CUT) - 3 - odd(k) * 14, y = odd(k + 70) * h; c.fillStyle = '#a4aaa4b0'; c.fillRect(x, y, 16, 3 + 12 * odd(k + 30)); }
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const pos: number[] = [], uv: number[] = [], index: number[] = [];
  const lay = (z0: number, z1: number, v0: number, v1: number, nu: number, nv: number) => {
    const first = pos.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const z = z0 + (z1 - z0) * i / nu, v = v0 + (v1 - v0) * j / nv; pos.push(...hull(z, v)); uv.push((z - NOSE) / long, 1 - way(v) / round); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = first + i * (nv + 1) + j, b = a + nv + 1; index.push(a, a + 1, b + 1, a, b + 1, b); }
  };
  lay(NOSE, FRONT, -0.25, 0.75, 20, 128); lay(FRONT, CUT, -0.25, SILL, 28, 64); lay(FRONT, CUT, 0.5 - SILL, 0.75, 28, 64);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide }));
}

/** A cable, a hose or a strap through these points. */
function line(b: Shape, points: P[], r: number, hex: number, { n = 24, ribs = 0 } = {}) {
  const pts = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))).getPoints(n).map(p => p.toArray() as P);
  for (let k = 1; k < pts.length; k++) b.rod(pts[k - 1], pts[k], ribs && k % 2 ? r * (1 - ribs) : r, hex, 10);
}

/** Walls, frames and the open end, where the wiring of the simulator goes in. */
function tub(b: Stuff, glow: Stuff, hull: Surface) {
  const open = 0.5 - SILL, whole = 1 + SILL - open, shell = (lift: number) => ((u, v, l = 0) => hull(u, v, lift + l)) as Surface;
  b.of('enamel', () => {
    b.patch(shell(-0.028), FRONT, CUT, open, 1 + SILL, PRIMER, { nu: 14, nv: 72, lift: 0 });
    // Frames across, stringers along
    for (const z of [-0.3, 0.02, 0.32]) for (const q of [0, 0.03]) b.patch((u, v) => hull(z + q, v, -0.028 - 0.03 * u), 0, 1, open, 1 + SILL, PRIMED, { nv: 72, lift: 0 });
    for (const z of [-0.3, 0.02, 0.32]) b.patch(shell(-0.058), z, z + 0.03, open, 1 + SILL, PRIMER, { nv: 72, lift: 0 });
    b.patch(shell(0), FRONT - 0.012, FRONT, SILL, 0.5 - SILL, 0x2b312a, { nv: 40, lift: 0.002 });
  });
  // The firewall ahead of the pedals
  const wall = Array.from({ length: 49 }, (_, k) => hull(-0.7, k / 48, -0.006)); b.of('enamel', () => { for (let k = 1; k < 49; k++) b.tri([0, 0.6, -0.7], wall[k - 1], wall[k], 0x4d5645); });
  // Places round the cut, evenly spaced
  const far = [0], M = 200; for (let k = 1; k <= M; k++) { const a = hull(CUT, open + whole * (k - 1) / M), e = hull(CUT, open + whole * k / M); far.push(far[k - 1] + Math.hypot(e[0] - a[0], e[1] - a[1])); }
  const even = (t: number) => { const i = Math.max(1, far.findIndex(d => d >= t * far[M])); return open + whole * (i - 1 + (t * far[M] - far[i - 1]) / (far[i] - far[i - 1])) / M; };
  // The cut: the bare edge of the skin, then the last frame with its holes and rivets
  b.of('metal', () => {
    b.patch((u, v) => hull(CUT + 0.001, v, -0.03 * u), 0, 1, open, 1 + SILL, 0xa9b2b4, { nv: 96, lift: 0 });
    for (const v of [SILL, open]) { const s = v === SILL ? 1 : -1; b.patch(hull, FRONT, CUT, v - 0.004, v + 0.004, STEEL, { nu: 18, lift: 0.006 }); for (let k = 0; k < 18; k++) b.rod(hull(FRONT + (CUT - FRONT) * k / 18, v, -0.012), hull(FRONT + (CUT - FRONT) * (k + 1) / 18, v, -0.012), 0.017, 0x7b858a, 10); for (const z of [-0.45, -0.05, 0.4]) { const p = hull(z, v, -0.03); b.box(p[0] - s * 0.014, z, 0.007, p[1] - 0.03, p[1] + 0.012, 0.016, 0x3b4246, undefined, 0.002); } }
  });
  b.of('enamel', () => { b.patch((u, v) => hull(CUT - 0.004, v, -0.028 - 0.06 * u), 0, 1, open, 1 + SILL, PRIMER, { nv: 96, lift: 0 }); b.patch(shell(-0.088), CUT - 0.03, CUT - 0.004, open, 1 + SILL, PRIMED, { nv: 96, lift: 0 }); });
  for (let k = 0; k < 22; k++) { const p = hull(CUT, even((k + 0.5) / 22), -0.06); b.of('rubber', () => b.drum('z', [p[0], p[1], CUT - 0.004], 0, 0.0012, 0.0165, 0x1d2016, 18)); b.of('metal', () => b.lathe('z', [p[0], p[1], CUT - 0.004], [[0, 0.0165], [0.004, 0.0185], [0, 0.021]], 0x8b9663, 18)); }
  b.of('metal', () => { for (let k = 0; k < 66; k++) { const p = hull(CUT, even((k + 0.5) / 66), -0.036); b.drum('z', [p[0], p[1], CUT - 0.004], 0, 0.003, 0.0036, 0x9aa3a0, 8); } });
  // The bulkhead behind the seat
  const edge = Array.from({ length: 49 }, (_, k) => hull(BULKHEAD, open + whole * k / 48, -0.028)), top = edge[0][1];
  b.of('enamel', () => {
    for (let k = 1; k < edge.length; k++) b.tri([0, 0.56, BULKHEAD], edge[k - 1], edge[k], PRIMER); b.tri([0, 0.56, BULKHEAD], edge[48], edge[0], PRIMER);
    b.box(0, BULKHEAD, edge[48][0], top - 0.03, top, 0.018, PRIMED, undefined, 0.004);
    for (const x of [-0.13, 0.13]) { b.box(x, BULKHEAD + 0.018, 0.018, 0.26, top - 0.03, 0.018, PRIMED, undefined, 0.003); b.box(x, BULKHEAD + 0.037, 0.03, 0.26, top - 0.03, 0.002, PRIMER, undefined, 0); }
    b.box(0, BULKHEAD + 0.012, 0.4, 0.375, 0.395, 0.012, PRIMED, undefined, 0.002);
    // Boxes of the simulator, screwed on where the jet once had its own
    b.box(-0.275, BULKHEAD + 0.075, 0.1, 0.44, 0.7, 0.065, 0x3a4144, 0x454d50, 0.006); b.box(0.275, BULKHEAD + 0.06, 0.1, 0.5, 0.74, 0.05, 0x8b908a, 0x989d96, 0.006); b.box(0, BULKHEAD + 0.03, 0.085, 0.56, 0.72, 0.024, 0x3a4144, undefined, 0.004);
  });
  const face = BULKHEAD + 0.141;
  b.of('metal', () => {
    for (const x of [-0.34, -0.21]) { b.rod([x, 0.5, face], [x, 0.5, face + 0.022], 0.005, STEEL, 8); b.rod([x, 0.64, face], [x, 0.64, face + 0.022], 0.005, STEEL, 8); b.rod([x, 0.495, face + 0.022], [x, 0.645, face + 0.022], 0.005, STEEL, 8); }
    for (let k = 0; k < 4; k++) b.lathe('z', [-0.05 + k * 0.034, 0.6, BULKHEAD + 0.054], [[0, 0.013], [0.012, 0.013], [0.012, 0.009, BLACK], [0.004, 0]], 0x9aa3a6, 16);
    for (const y of [0.475, 0.665]) b.lathe('z', [-0.275, y, face], [[0, 0.02], [0.016, 0.02], [0.016, 0]], 0x9aa3a6, 20);
    for (const x of [-0.13, 0.13]) for (let k = 0; k < 9; k++) b.drum('z', [x, 0.3 + k * 0.058, BULKHEAD + 0.039], 0, 0.003, 0.0045, 0x9aa3a0, 8);
  });
  b.of('plastic', () => { for (let k = 0; k < 7; k++) b.box(0.275, BULKHEAD + 0.111, 0.075, 0.53 + k * 0.019, 0.538 + k * 0.019, 0.002, DARK, undefined, 0); for (let k = 0; k < 5; k++) b.box(-0.055 + k * 0.0275, BULKHEAD + 0.06, 0.008, 0.655, 0.69, 0.007, k === 3 ? RED : BLACK, undefined, 0.002); });
  for (const [x, y, z, hue] of [[0.21, 0.71, BULKHEAD + 0.11, 0x8ff0c4], [0.235, 0.71, BULKHEAD + 0.11, 0xffb84d], [-0.275, 0.57, face, 0x8ff0c4]] as const) glow.drum('z', [x, y, z], 0, 0.004, 0.0065, hue, 10);
  // Wires in a bundle, tied together, and hoses, all leaving over the lower edge
  b.of('rubber', () => {
    for (let k = 0; k < 4; k++) line(b, [[-0.05 + k * 0.034, 0.6, BULKHEAD + 0.064], [-0.045 + k * 0.03, 0.55, BULKHEAD + 0.1], [0.01 + k * 0.012, 0.44, BULKHEAD + 0.075], [0.05 + k * 0.011, 0.34, BULKHEAD + 0.13], [0.09 + k * 0.011, 0.318, CUT - 0.02], [0.13 + k * 0.012, 0.25, CUT + 0.03], [0.17 + k * 0.012, 0.03, CUT + 0.05]], 0.0065, [0x1b1e20, 0x9c3a22, 0xb8b4a4, 0x2a4a6a][k]);
    line(b, [[-0.275, 0.475, face + 0.012], [-0.27, 0.44, face + 0.05], [-0.2, 0.36, face + 0.02], [-0.06, 0.33, BULKHEAD + 0.12], [0.05, 0.325, CUT - 0.03], [0.105, 0.25, CUT + 0.035], [0.15, 0.03, CUT + 0.06]], 0.011, 0x1b1e20, { n: 34 });
    line(b, [[-0.275, 0.665, face + 0.012], [-0.24, 0.69, face + 0.045], [-0.15, 0.71, face - 0.02], [-0.1, 0.69, BULKHEAD + 0.06]], 0.008, 0xa85a22);
    line(b, [[0.33, 0.5, BULKHEAD + 0.06], [0.33, 0.42, BULKHEAD + 0.075], [0.27, 0.35, BULKHEAD + 0.13], [0.22, 0.325, CUT - 0.01], [0.24, 0.23, CUT + 0.05], [0.3, 0.05, CUT + 0.07]], 0.024, 0x3f4648, { n: 60, ribs: 0.16 });
    for (const [p, r] of [[[0.029, 0.44, BULKHEAD + 0.075], 0.028], [[0.066, 0.34, BULKHEAD + 0.13], 0.028]] as const) b.drum('y', p as P, -0.005, 0.005, r, WHITE, 14);
    // On the floor they run along the trolley to the box that drives it all
    line(b, [[0.17, 0.02, CUT + 0.05], [0.36, 0.014, CUT + 0.08], [0.62, 0.014, 0.4], [0.66, 0.014, -0.3], [0.7, 0.014, -0.85], [0.72, 0.06, TUBE.z - 0.14]], 0.014, 0x1b1e20, { n: 40 });
    line(b, [[0.3, 0.05, CUT + 0.07], [0.42, 0.026, CUT + 0.04], [0.69, 0.026, 0.36], [0.74, 0.026, -0.3], [0.78, 0.026, -0.85], [0.79, 0.08, TUBE.z - 0.14]], 0.024, 0x3f4648, { n: 150, ribs: 0.16 });
  });
}

/** The ejection seat: two beams with the gun between them, the parachute behind the head, cushions, belts and handles. */
function chair(b: Stuff) {
  const lean = placed(0, 0.36, 0.2, 0.19), band = (at: P, turn: number, n = 28) => { for (let k = 0; k < n; k++) { const a = Math.PI * k / n, e = Math.PI * (k + 1) / n, q = (t: number): P => { const x = Math.cos(t) * 0.036, y = Math.sin(t) * 0.05; return [at[0] + x, at[1] + y * Math.cos(turn), at[2] + y * Math.sin(turn)]; }; b.rod(q(a), q(e), 0.007, k % 8 < 4 ? YELLOW : BLACK, 10); } };
  b.of('enamel', () => {
    b.box(0, 0.02, 0.215, 0.36, 0.47, 0.21, 0x33393a, undefined, 0.012); for (const s of [-1, 1]) b.box(s * 0.225, 0.03, 0.012, 0.38, 0.56, 0.2, 0x3d4445, undefined, 0.004);
    b.through(lean, () => {
      for (const s of [-1, 1]) { b.box(s * 0.125, 0.06, 0.022, -0.06, 0.88, 0.03, 0x525b5e, undefined, 0.004); b.box(s * 0.205, -0.02, 0.012, 0.08, 0.56, 0.06, 0x3d4445, undefined, 0.005); }
      b.box(0, 0.022, 0.21, 0, 0.6, 0.014, 0x33393a, undefined, 0.005); for (const y of [0.1, 0.34, 0.57]) b.box(0, 0.075, 0.14, y, y + 0.035, 0.014, 0x454d50, undefined, 0.003);
      // The parachute in its box
      b.box(0, 0.022, 0.172, 0.6, 0.85, 0.072, 0x465041, 0x505a4a, 0.028); b.box(0, 0.022, 0.176, 0.7, 0.716, 0.076, 0x343c32, undefined, 0.004);
    });
  });
  b.of('metal', () => b.through(lean, () => {
    // The gun that drives the seat up its rails, and the small one that pulls out the first parachute
    for (const s of [-1, 1]) { b.rod([s * 0.045, -0.06, 0.1], [s * 0.045, 0.62, 0.1], 0.019, 0x9aa3a6, 18); b.lathe('y', [s * 0.045, 0, 0.1], [[0.56, 0], [0.56, 0.026], [0.6, 0.026], [0.61, 0.012], [0.64, 0.012], [0.64, 0]], 0x7b858a, 18); b.lathe('y', [s * 0.198, 0, 0.045], [[0.5, 0], [0.5, 0.024], [0.6, 0.024, YELLOW], [0.625, 0.024, 0x9aa3a6], [0.8, 0.024], [0.815, 0.016], [0.84, 0.016], [0.84, 0]], 0x9aa3a6, 18); }
    for (const s of [-1, 1]) { b.rod([s * 0.135, 0.84, 0.05], [s * 0.135, 0.915, 0.045], 0.009, 0x7b858a, 10); b.rod([s * 0.135, 0.915, 0.045], [s * 0.135, 0.94, 0.043], 0.009, 0x9aa3a6, 10, 0.001); }
    for (const [x, y] of [[-0.09, 0.45], [0.09, 0.25]]) b.box(x, 0.094, 0.026, y, y + 0.04, 0.001, WHITE, undefined, 0);
    b.box(0, 0.095, 0.05, 0.765, 0.8, 0.0008, WHITE, undefined, 0); b.box(0, 0.0962, 0.046, 0.776, 0.789, 0.0006, RED, undefined, 0);
  }));
  b.of('vinyl', () => { b.through(lean, () => { b.box(0, -0.066, 0.12, 0.635, 0.81, 0.028, 0x4a2f20, undefined, 0.02); for (const s of [-1, 1]) b.box(s * 0.142, -0.066, 0.022, 0.65, 0.79, 0.04, 0x3f291c, undefined, 0.014); }); });
  b.of('cloth', () => {
    for (const s of [-1, 1]) b.box(s * 0.097, 0.0, 0.092, 0.47, 0.535, 0.19, OLIVE, undefined, 0.024);
    b.through(lean, () => {
      for (const [y0, y1] of [[0.13, 0.26], [0.268, 0.4], [0.408, 0.58]]) b.box(0, -0.018, 0.185, y0, y1, 0.03, OLIVE, undefined, 0.022);
      for (const s of [-1, 1]) { b.box(s * 0.075, -0.056, 0.022, 0.2, 0.62, 0.004, 0xa89663, undefined, 0.001); b.box(s * 0.075, -0.063, 0.029, 0.36, 0.4, 0.005, STEEL, undefined, 0.001); }
      // A pin with its red ribbon makes the seat safe
      const wave = (t: number): P => [0.1 + 0.012 * Math.sin(t * 5), 0.74 - t * 0.3, 0.112 + 0.012 * Math.sin(t * 7)]; for (let k = 0; k < 14; k++) { const a = wave(k / 14), e = wave((k + 1) / 14); b.quad([a[0] - 0.017, a[1], a[2]], [a[0] + 0.017, a[1], a[2] + 0.004], [e[0] + 0.017, e[1], e[2] + 0.004], [e[0] - 0.017, e[1], e[2]], 0xc03222); }
    });
    for (const s of [-1, 1]) b.rod([s * 0.2, 0.52, 0.12], [s * 0.03, 0.55, -0.03], 0.012, 0xa89663, 6);
  });
  b.of('rubber', () => { b.through(lean, () => { for (const s of [-1, 1]) band([s * 0.055, 0.84, -0.045], -0.9); }); band([0, 0.51, -0.2], -0.5); line(b, [[-0.2, 0.5, 0.2], [-0.27, 0.62, 0.17], [-0.24, 0.74, 0.12], [-0.17, 0.72, 0.08]], 0.014, 0x39403f, { n: 44, ribs: 0.18 }); });
}

/** What the wide display shows: the map with the route, and beside it the radar and the attitude. */
function display(c: Pen, w: number, h: number) {
  c.fillStyle = '#06100e'; c.fillRect(0, 0, w, h); const a = w * 0.3, z = w * 0.7;
  c.fillStyle = '#17384a'; c.fillRect(a, 0, z - a, h); c.fillStyle = '#3d5638'; c.beginPath(); c.moveTo(z, 0); for (let k = 0; k <= 40; k++) c.lineTo(w * (0.55 - 0.1 * k / 40 + 0.03 * Math.sin(k * 0.7) + 0.012 * Math.sin(k * 2.1)), h * k / 40); c.lineTo(z, h); c.fill();
  c.strokeStyle = '#ffb84d'; c.lineWidth = h * 0.02; c.beginPath(); for (const [x, y] of [[0.5, 0.85], [0.42, 0.55], [0.5, 0.25], [0.63, 0.2]]) c.lineTo(x * w, y * h); c.stroke(); c.fillStyle = '#f4f7f2'; c.beginPath(); c.moveTo(w * 0.5, h * 0.6); c.lineTo(w * 0.515, h * 0.72); c.lineTo(w * 0.485, h * 0.72); c.fill();
  c.strokeStyle = '#4fe0a4'; c.lineWidth = h * 0.012; for (const r of [0.25, 0.5, 0.75]) { c.beginPath(); c.arc(w * 0.15, h * 0.92, h * r, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); } c.beginPath(); for (const s of [-1, 1]) { c.moveTo(w * 0.15, h * 0.92); c.lineTo(w * 0.15 + s * h * 0.45, h * 0.3); } c.stroke(); c.fillStyle = '#ff6a4a'; for (const [x, y] of [[0.12, 0.35], [0.19, 0.45]]) c.fillRect(x * w, y * h, h * 0.06, h * 0.06);
  c.save(); c.beginPath(); c.arc(w * 0.85, h * 0.45, h * 0.33, 0, 7); c.clip(); c.translate(w * 0.85, h * 0.45); c.rotate(-0.12); c.fillStyle = '#3f86b8'; c.fillRect(-h, -h, h * 2, h); c.fillStyle = '#7a5a38'; c.fillRect(-h, 0, h * 2, h); c.strokeStyle = '#f4f7f2'; for (const y of [-0.16, 0, 0.16]) { c.beginPath(); c.moveTo(-h * (y ? 0.1 : 1), y * h); c.lineTo(h * (y ? 0.1 : 1), y * h); c.stroke(); } c.restore();
  c.fillStyle = '#8ff0c4'; for (let k = 0; k < 7; k++) c.fillRect(w * (0.05 + k * 0.135), h * 0.03, w * 0.075, h * 0.045); c.fillStyle = '#0a0f10'; for (const x of [a, z]) c.fillRect(x - w * 0.004, 0, w * 0.008, h);
}
const bars = (c: Pen, w: number, h: number) => { c.fillStyle = '#06100e'; c.fillRect(0, 0, w, h); for (let k = 0; k < 5; k++) { c.fillStyle = k === 1 ? '#ffb84d' : '#4fe0a4'; c.fillRect(w * (0.13 + k * 0.16), h * (0.75 - 0.1 * ((k * 3) % 5)), w * 0.09, h * (0.1 + 0.1 * ((k * 3) % 5))); } c.fillStyle = '#8ff0c4'; c.fillRect(w * 0.12, h * 0.1, w * 0.5, h * 0.06); };
const wheel = (c: Pen, w: number, h: number) => { c.fillStyle = '#06100e'; c.fillRect(0, 0, w, h); c.strokeStyle = '#4fe0a4'; c.lineWidth = w * 0.03; c.beginPath(); c.arc(w / 2, h * 0.55, w * 0.34, 0, 7); c.stroke(); c.strokeStyle = '#ffb84d'; c.beginPath(); c.moveTo(w * 0.5, h * 0.55); c.lineTo(w * 0.68, h * 0.34); c.stroke(); c.fillStyle = '#8ff0c4'; c.fillRect(w * 0.2, h * 0.08, w * 0.6, h * 0.06); };

/** The panel under its shield, the head-up display on top, and the consoles beside the seat. */
function office(b: Stuff, glow: Stuff, to: THREE.Group) {
  b.of('paint', () => {
    const shield: Row[] = [[-0.95, 0.2, 0.96, 0.78, 3], [-0.8, 0.33, 1.055, 0.76, 4], [-0.62, 0.385, 1.105, 0.74, 5.5], [-0.5, 0.39, 1.115, 0.74, 5.5]], gap: [number, number, number, number][] = [[-0.96, -0.49, 0.53, 0.97]];
    b.skin(shield, HOOD, { sides: 72, steps: 5, back: false, holes: gap }); b.skin(shield.map(([z, w, t, l, e]) => [z, w - 0.012, t - 0.012, l + 0.012, e]), 0x101214, { sides: 72, steps: 5, front: false, back: false, inside: true, holes: gap });
    const lip = curveOf(shield[3]); for (let k = 0; k < 36; k++) b.rod(lip(0.5 * k / 36), lip(0.5 * (k + 1) / 36), 0.008, 0x121416, 8);
  });
  const tilt = -0.2, panel = placed(0, 1.07, -0.6, tilt), put = (m: THREE.Mesh, x: number, y: number, z: number) => { const g = new THREE.Group(); g.position.set(0, 1.07, -0.6); g.rotation.x = tilt; m.position.set(x, y, z); g.add(m); to.add(g); };
  b.of('enamel', () => b.through(panel, () => { b.box(0, -0.012, 0.358, -0.44, 0, 0.012, PANEL, undefined, 0.003); for (const s of [-1, 1]) b.box(s * 0.302, 0.02, 0.058, -0.34, -0.055, 0.022, 0x4a5257, undefined, 0.006); }));
  b.of('plastic', () => b.through(panel, () => {
    b.box(0, 0.006, 0.237, -0.275, -0.018, 0.008, BLACK, undefined, 0.005); for (const s of [-1, 1]) { b.box(s * 0.302, 0.044, 0.05, -0.2, -0.085, 0.004, BLACK, undefined, 0.003); for (let k = 0; k < 4; k++) b.box(s * 0.302 + (k - 1.5) * 0.023, 0.045, 0.008, -0.235, -0.219, 0.005, k === 2 ? 0x9a6a20 : BLACK, undefined, 0.002); }
    for (let k = 0; k < 9; k++) b.box((k - 4) * 0.05, 0.004, 0.016, -0.305, -0.288, 0.006, BLACK, undefined, 0.002); b.drum('z', [-0.302, -0.29, 0.042], 0, 0.02, 0.02, DARK, 20, STEEL); b.box(0.302, 0.044, 0.018, -0.32, -0.265, 0.006, RED, undefined, 0.003);
  }));
  const wide = sheet(0.446, 0.228, 1024, true, display); wide.m.material.color.setScalar(0.9); put(wide.m, 0, -0.147, 0.0152); for (const [s, draw] of [[-1, bars], [1, wheel]] as const) put(sheet(0.086, 0.1, 256, true, draw).m, s * 0.302, -0.143, 0.0492);
  // The head-up display: the same shapes as in the 3D cockpit. A flat box, two plates cut out like an N, and the leaning glass with its arched rim
  const { z } = SIGHT, LEAN = 0.4, top = SIGHT.top - 0.011, foot = 1.13, glass = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.085, -0.084], [0.085, -0.084], ...Array.from({ length: 9 }, (_, k): [number, number] => { const u = 1 - k / 4; return [u * 0.085, (top - foot) / 2 + 0.011 * (1 - u * u)]; })].map(p => new THREE.Vector2(...p)))), new THREE.MeshStandardMaterial({ color: 0x9fd8b8, roughness: 0.05, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide })); glass.position.set(0, (foot + top) / 2, z); glass.rotation.x = LEAN; to.add(glass);
  const leaf = placed(0, (foot + top) / 2, z, LEAN), half = (top - foot) / 2;
  b.of('plastic', () => { b.box(0, z - 0.015, 0.106, 1.09, foot + 0.004, 0.08, 0x23282b, undefined, 0.004); b.box(0, z + 0.066, 0.092, 1.1, 1.126, 0.004, BLACK, undefined, 0.002); });
  b.of('metal', () => b.through(leaf, () => { for (const s of [-1, 1]) b.box(s * 0.09, -0.004, 0.005, -half, half, 0.004, 0x2b3034, undefined, 0.001); for (let k = 0; k < 8; k++) { const rim = (j: number): [number, number, number] => { const u = j / 4 - 1; return [u * 0.085, half + 0.011 * (1 - u * u), 0]; }; b.rod(rim(k), rim(k + 1), 0.0016, 0x2b3034, 6); } }));
  // The front legs, which curve towards the pilot at the top, and the rear posts
  b.of('metal', () => { for (const s of [-1, 1]) { const x = s * 0.09, tip = z + half * Math.sin(LEAN), leg: [number, number][] = [[foot, tip - 0.03], [foot + 0.05, tip - 0.03], [foot + 0.1, tip - 0.02], [top - 0.004, tip]]; leg.slice(1).forEach(([y, at], k) => { const [y0, z0] = leg[k], long = Math.hypot(y - y0, at - z0); b.through(placed(x, y0, z0, Math.atan2(at - z0, y - y0)), () => b.box(0, 0, 0.005, 0, long + 0.001, 0.005, 0x2b3034, undefined, 0.001)); }); b.box(x, z - half * Math.sin(LEAN) - 0.006, 0.005, foot, top - 0.006, 0.008, 0x2b3034, undefined, 0.001); } });
  glow.through(leaf, () => { const lit = 0x6fe8a8, dash = (x0: number, y0: number, x1: number, y1: number) => glow.rod([x0, y0, 0.002], [x1, y1, 0.002], 0.0011, lit, 4); for (const s of [-1, 1]) { dash(s * 0.018, 0, s * 0.06, 0); dash(s * 0.018, 0.034, s * 0.042, 0.034); dash(s * 0.018, -0.034, s * 0.042, -0.034); dash(s * 0.008, -0.012, s * 0.018, -0.012); dash(s * 0.008, -0.012, 0, -0.004); dash(s * 0.074, -0.03, s * 0.074, 0.03); } });
  // Consoles, throttle, stick, floor and pedals
  b.of('enamel', () => { b.box(0, -0.07, 0.3, 0.27, 0.285, 0.54, 0x3c4442, undefined, 0); for (const s of [-1, 1]) b.box(s * 0.325, -0.08, 0.072, 0.3, 0.63, 0.4, 0x4a5257, PANEL, 0.006); });
  b.of('plastic', () => {
    for (const s of [-1, 1]) for (let k = 0; k < 6; k++) { const at = -0.3 + k * 0.11; b.box(s * 0.325, at, 0.062, 0.63, 0.633, 0.049, k % 2 ? 0x2b3134 : 0x343b3f, undefined, 0); for (const q of [-1, 1]) b.drum('y', [s * 0.325 + q * 0.03, 0.633, at], 0, k % 3 ? 0.016 : 0.022, k % 2 ? 0.011 : 0.007, BLACK, 12, WHITE); if (k % 2) glow.box(s * 0.325, at + 0.028, 0.02, 0.633, 0.636, 0.006, k > 2 ? 0xffb84d : 0x6fe8a8, undefined, 0); }
    b.rod([-0.315, 0.63, -0.2], [-0.31, 0.73, -0.24], 0.012, STEEL, 10); b.box(-0.305, -0.245, 0.03, 0.72, 0.765, 0.045, 0x1b1e20, undefined, 0.014);
    b.rod([0, 0.285, -0.3], [0, 0.64, -0.27], 0.015, DARK, 12); b.through(placed(0, 0.68, -0.268, 0.14), () => { b.box(0, 0, 0.02, -0.055, 0.06, 0.025, 0x1b1e20, undefined, 0.011); b.box(0, 0, 0.027, 0.052, 0.078, 0.028, 0x1b1e20, undefined, 0.01); b.drum('y', [0.01, 0.078, 0], 0, 0.009, 0.006, RED, 10); });
    for (const s of [-1, 1]) b.through(placed(s * 0.12, 0.38, -0.56, -0.5), () => b.box(0, 0, 0.055, -0.06, 0.06, 0.01, 0x59636a, undefined, 0.003));
  });
}
/** The outline of a body at one of its rows. */
const curveOf = ([z, w, t, l, e = 2.4]: Row) => (v: number): P => { const a = v * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** (2 / e) * w, (t + l) / 2 + Math.sign(s) * Math.abs(s) ** (2 / e) * (t - l) / 2, z]; };

/** A welded trolley with saddles under the jet and braked wheels, and steps to climb in. */
function trolley(b: Stuff, hull: Surface) {
  const AT = [-0.85, 0.48];
  b.of('enamel', () => {
    for (const z of AT) {
      b.box(0, z, 0.5, 0.12, 0.175, 0.03, TROLLEY, undefined, 0.004); b.patch((u, v) => hull(z - 0.03 + 0.06 * u, v, 0.03), 0, 1, 0.61, 0.89, TROLLEY, { nv: 40, lift: 0 }); for (const u of [0, 1]) b.patch((q, v) => hull(z - 0.03 + 0.06 * u, v, 0.004 + 0.026 * q), 0, 1, 0.61, 0.89, TROLLEY, { nv: 40, lift: 0 });
      for (const s of [-1, 1]) { const p = hull(z, s > 0 ? 0.885 : 0.615, 0.02); b.rod([s * 0.44, 0.17, z], [p[0], p[1], z], 0.018, TROLLEY, 10); }
      if (z > 0) for (let k = 0; k < 12; k++) b.quad([-0.48 + k * 0.08, 0.123, z + 0.0306], [-0.44 + k * 0.08, 0.123, z + 0.0306], [-0.4 + k * 0.08, 0.172, z + 0.0306], [-0.44 + k * 0.08, 0.172, z + 0.0306], YELLOW);
    }
    for (const s of [-1, 1]) b.box(s * 0.38, (AT[0] + AT[1]) / 2, 0.024, 0.12, 0.17, (AT[1] - AT[0]) / 2, TROLLEY, undefined, 0.004);
    // Steps on the left, where pilots climb in
    for (const s of [-1, 1]) { const z = 0.08 + s * 0.17; for (const [x0, y0, x1, y1] of [[-1.02, 0, -0.62, 0.52], [-0.62, 0, -0.62, 0.52]]) b.rod([x0, y0, z], [x1, y1, z], 0.013, YELLOW, 10); }
  });
  b.of('metal', () => { for (const z of AT) for (const s of [-1, 1]) { b.drum('y', [s * 0.45, 0.11, z], -0.012, 0.012, 0.032, STEEL, 18); for (const q of [-1, 1]) b.box(s * 0.45 + q * 0.021, z, 0.003, 0.035, 0.105, 0.02, STEEL, undefined, 0); } for (const [x, y] of [[-0.9, 0.2], [-0.72, 0.42]]) b.box(x, 0.08, 0.085, y - 0.014, y, 0.18, 0x6d777b, 0x59636a, 0.003); });
  b.of('rubber', () => { for (const z of AT) for (const s of [-1, 1]) b.lathe('x', [s * 0.45, 0.05, z], [[-0.016, 0], [-0.016, 0.042], [-0.01, 0.05], [0.01, 0.05], [0.016, 0.042], [0.016, 0]], 0x191b1c, 26); for (const [x, y] of [[-0.9, 0.2], [-0.72, 0.42]]) b.box(x, 0.08, 0.075, y, y + 0.004, 0.17, 0x23272a, undefined, 0); });
}

/** The big screen in its heavy case on two posts, with cables down to a grey box. */
function screen(b: Stuff, glow: Stuff) {
  const { z, wide, low, high } = TUBE, w = wide / 2, y = (low + high) / 2, h = (high - low) / 2;
  b.of('enamel', () => {
    b.box(0, z - 0.2, w + 0.05, low - 0.07, high + 0.06, 0.16, 0x3a4140, 0x454d4c, 0.02); for (const s of [-1, 1]) { b.box(s * (w + 0.025), z - 0.02, 0.035, low - 0.06, high + 0.055, 0.045, 0x2a302f, undefined, 0.012); b.box(0, z - 0.02, w + 0.06, y + s * (h + 0.022) - 0.034, y + s * (h + 0.022) + 0.034, 0.045, 0x2a302f, undefined, 0.012); b.box(s * 0.44, z - 0.2, 0.035, 0, low - 0.05, 0.05, FRAME); b.box(s * 0.44, z - 0.2, 0.05, 0, 0.04, 0.26, FRAME); }
    b.box(0.72, z - 0.35, 0.13, 0, 0.42, 0.2, 0x8b908a, 0x989d96); for (let k = 0; k < 6; k++) b.box(0.72, z - 0.149, 0.09, 0.09 + k * 0.03, 0.1 + k * 0.03, 0.002, DARK, undefined, 0); glow.drum('z', [0.79, 0.36, z - 0.15], 0, 0.004, 0.008, 0x8ff0c4, 10);
  });
  b.of('rubber', () => line(b, [[0.3, low, z - 0.3], [0.42, low - 0.5, z - 0.34], [0.56, 0.45, z - 0.36], [0.72, 0.4, z - 0.33]], 0.011, 0x1b1e20));
}

export function trainer() {
  const b = new Stuff(), glow = new Stuff(), g = new THREE.Group(), hull = new Shape().skin(ROWS, 0);
  tub(b, glow, hull); chair(b); office(b, glow, g); trolley(b, hull); screen(b, glow);
  // The nose ends in a plate where the radar was
  b.of('metal', () => { const e = Array.from({ length: 33 }, (_, k) => hull(NOSE, k / 32)); for (let k = 1; k < 33; k++) b.tri([0, 0.62, NOSE], e[k], e[k - 1], 0x7c878b); });
  g.add(solid(skin(hull)), solid(b.mesh()), glow.mesh(true)); return g;
}
