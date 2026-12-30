import * as THREE from 'three';
import { solid } from './light';
import { Stuff } from './matter';
import { FONT, sheet } from './sheet';
import type { P } from './shape';

/** The wall with the doors: where its face lies, how thick it is, and half the width and the height of a doorway. */
export interface Wall { z: number; deep: number; half: number; high: number; rail: number }
const PALE = 0xd9d9d2, DADO = 0x647a74, LINE = 0x2f3d38, FLOOR = 0x656d6e, ROOF = 0xb4b4ac, YELLOW = 0xc29a24, LOCKER = 0x6f7c78, DARK = 0x24282b, STEEL = 0x9aa1a3;
/** How high the passages are, and how far they lead away. */
const HIGH = 2.5, LONG = 7.5;

/**
 * What lies behind the two doors of the ready room. Both lead away from the window, where the wings of the building stand: on the left the lockers,
 * on the right a hallway to operations. They light themselves, because the lamps of the room do not reach them.
 */
export function halls(wall: Wall, left: number, right: number) {
  const b = new Stuff(), glow = new Stuff(), g = new THREE.Group(), front = wall.z - wall.deep, lamps: P[] = [];
  for (const [x, s, out] of [[left, -1, 1.7], [right, 1, 1.16]] as const) {
    const near = x - s * 0.6, far = x + s * LONG, back = front - out, step = 0.5, n = Math.round(Math.abs(far - near) / step);
    const bands = [[0, wall.rail - 0.02, DADO], [wall.rail - 0.02, wall.rail + 0.02, LINE], [wall.rail + 0.02, 1.9, PALE], [1.9, HIGH, PALE]] as const;
    // In short pieces, so that the light of the lamps falls off along them
    b.of('block', () => {
      for (let k = 0; k < n; k++) { const a = near + (far - near) * k / n, c = near + (far - near) * (k + 1) / n; for (const [lo, hi, hue] of bands) { b.quad([a, lo, back], [c, lo, back], [c, hi, back], [a, hi, back], hue); if (Math.min(a, c) > x + wall.half - 0.01 || Math.max(a, c) < x - wall.half + 0.01) b.quad([a, lo, front], [c, lo, front], [c, hi, front], [a, hi, front], hue); } }
      for (const e of [near, far]) for (const [lo, hi, hue] of bands) b.quad([e, lo, back], [e, lo, front], [e, hi, front], [e, hi, back], hue);
      // What is left of the front wall beside and over the doorway, seen from inside
      for (const [a, c] of [[x - (s < 0 ? 0.9 : 0.6), x - wall.half], [x + wall.half, x + (s < 0 ? 0.6 : 0.9)]]) for (const [lo, hi, hue] of bands) b.quad([a, lo, front - 0.001], [c, lo, front - 0.001], [c, hi, front - 0.001], [a, hi, front - 0.001], hue);
    });
    b.of('lino', () => { for (let k = 0; k < n; k++) { const a = near + (far - near) * k / n, c = near + (far - near) * (k + 1) / n; b.quad([a, 0, back], [a, 0, front], [c, 0, front], [c, 0, back], FLOOR); } b.quad([x - wall.half, 0, front], [x - wall.half, 0, wall.z], [x + wall.half, 0, wall.z], [x + wall.half, 0, front], FLOOR); });
    b.of('tile', () => { for (let k = 0; k < n; k++) { const a = near + (far - near) * k / n, c = near + (far - near) * (k + 1) / n; b.quad([a, HIGH, back], [a, HIGH, front], [c, HIGH, front], [c, HIGH, back], ROOF); } });
    // The doorway through the thick wall
    b.of('concrete', () => { for (const q of [-1, 1]) b.quad([x + q * wall.half, 0, front], [x + q * wall.half, 0, wall.z], [x + q * wall.half, wall.high, wall.z], [x + q * wall.half, wall.high, front], 0xb9b7aa); b.quad([x - wall.half, wall.high, front], [x + wall.half, wall.high, front], [x + wall.half, wall.high, wall.z], [x - wall.half, wall.high, wall.z], 0xb9b7aa); });
    b.of('rubber', () => { b.box((near + far) / 2, back + 0.006, LONG / 2 + 0.3, 0, 0.1, 0.006, 0x2a2e2d, undefined, 0); });
    for (let k = 0; k < 4; k++) { const q = x + s * (0.35 + k * 2.1), z = (front + back) / 2; b.of('enamel', () => b.box(q, z, 0.5, HIGH - 0.06, HIGH, 0.08, 0xc9ccc6, undefined, 0.004)); glow.box(q, z, 0.47, HIGH - 0.072, HIGH - 0.06, 0.06, 0xfff1d8, undefined, 0); lamps.push([q, HIGH - 0.1, z]); }
  }
  // The yellow lines on the floor come through the door and turn right with the hallway
  b.of('paint', () => {
    const y = 0.002, w = 0.03, line = (x0: number, z0: number, x1: number, z1: number) => b.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], YELLOW), l = right - wall.half + 0.04, r = right + wall.half - 0.04, inner = front - 0.2, outer = front - 0.92;
    line(l - w, outer - w, l + w, wall.z); line(r - w, inner - w, r + w, wall.z); for (let k = 0; k < 14; k++) { const at = (a: number) => a + (right + LONG - a) * k / 14, to = (a: number) => a + (right + LONG - a) * (k + 1) / 14; line(at(l), outer - w, to(l), outer + w); line(at(r), inner - w, to(r), inner + w); }
  });
  // Opposite the door a sign; along the hallway a handrail, a cable tray, and the door of operations at its end
  const back = front - 1.16, end = right + LONG;
  b.of('metal', () => {
    b.rod([right + 0.72, 0.95, back + 0.07], [end - 0.3, 0.95, back + 0.07], 0.019, STEEL, 14); for (let k = 0; k < 6; k++) { const x = right + 0.85 + k * 1.2; b.rod([x, 0.95, back + 0.07], [x, 0.9, back], 0.007, STEEL, 8); b.drum('z', [x, 0.9, back], 0, 0.004, 0.026, STEEL, 16); }
    b.box((right + end) / 2, back + 0.16, LONG / 2, 2.3, 2.312, 0.1, STEEL, undefined, 0); for (const q of [0.06, 0.26]) b.box((right + end) / 2, back + q, LONG / 2, 2.3, 2.35, 0.003, STEEL, undefined, 0);
  });
  b.of('rubber', () => { for (let k = 0; k < 5; k++) b.rod([right - 0.5, 2.325, back + 0.09 + k * 0.034], [end, 2.325, back + 0.09 + k * 0.034], 0.011, [0x1f2224, 0x35506b, 0x1f2224, 0x6b6f70, 0x1f2224][k], 8); });
  b.of('enamel', () => { const z = (front + back) / 2; b.box(end - 0.02, z, 0.02, 0, 2.1, 0.5, 0x3f4b48, undefined, 0.004); b.box(end - 0.045, z, 0.012, 0.01, 2.05, 0.45, 0x6d7a76, undefined, 0.003); }); glow.box(end - 0.06, (front + back) / 2 + 0.16, 0.003, 1.2, 1.75, 0.1, 0xb9b098, undefined, 0);
  const sign = sheet(0.36, 0.17, 1024, false, (c, w, h) => { c.fillStyle = '#e4e1d6'; c.fillRect(0, 0, w, h); c.fillStyle = '#27364a'; c.fillRect(0, 0, w, h * 0.12); c.fillRect(0, h * 0.88, w, h * 0.12); c.font = `bold ${h * 0.42}px ${FONT}`; c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('OPS', w * 0.08, h * 0.51); c.lineWidth = h * 0.075; c.strokeStyle = '#27364a'; c.beginPath(); c.moveTo(w * 0.62, h * 0.5); c.lineTo(w * 0.91, h * 0.5); c.moveTo(w * 0.81, h * 0.31); c.lineTo(w * 0.92, h * 0.5); c.lineTo(w * 0.81, h * 0.69); c.stroke(); });
  sign.m.position.set(right + 0.47, 1.62, back + 0.008); g.add(sign.m);
  // Steel lockers along the wall opposite the other door
  {
    const wide = 0.36, deep = 0.24, z = front - 1.7 + deep; b.of('enamel', () => {
      for (let k = 0; k < 9; k++) {
        const x = left + 0.42 - k * wide, face = z + deep; b.box(x, z, wide / 2 - 0.002, 0.1, 1.95, deep, LOCKER, undefined, 0.003); b.box(x, z, wide / 2 - 0.01, 0, 0.1, deep - 0.03, DARK, undefined, 0); b.box(x, face + 0.006, wide / 2 - 0.008, 0.115, 1.935, 0.006, 0x7c8984, undefined, 0.003);
        for (const y of [0.3, 1.68]) for (let j = 0; j < 5; j++) b.box(x, face + 0.0125, 0.09, y + j * 0.028, y + 0.01 + j * 0.028, 0.001, DARK, undefined, 0);
        b.box(x + 0.13, face + 0.022, 0.009, 1.0, 1.12, 0.012, STEEL, undefined, 0.003); b.box(x, face + 0.0125, 0.045, 1.5, 1.535, 0.001, 0xe4e1d6, undefined, 0);
      }
    });
  }
  // The light of the lamps, laid into the colours once and for all
  const geometry = b.geometry(), p = geometry.getAttribute('position'), c = geometry.getAttribute('color');
  for (let i = 0; i < p.count; i++) { let light = 0.75; for (const [x, y, z] of lamps) light += 2.1 / (1.1 + (p.getX(i) - x) ** 2 + 0.5 * (p.getY(i) - y) ** 2 + (p.getZ(i) - z) ** 2); c.setXYZ(i, c.getX(i) * light, c.getY(i) * light, c.getZ(i) * light * 0.95); }
  const body = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), shine = glow.mesh(true); (shine.material as THREE.MeshBasicMaterial).color.setScalar(2.6);
  sign.m.material.color.setScalar(1.6); g.add(solid(body), shine); g.name = 'halls'; return g;
}
