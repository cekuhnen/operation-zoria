import * as THREE from 'three';
import type { Scar } from '../sim/scars';
import { fragile } from '../sim/breakup';
import { groundHeight, hash2 } from '../sim/terrain';
import type { Surface } from './fire';
import { felled, swept } from './clearings';
import type { Planted } from './cover';
import { type P, type Paint, Shape, placed } from './shape';
import { timber } from './timber';

/** For each kind of ground: fresh earth thrown out of a hole, the inside of the hole, and ground that has burnt. */
const SOIL: Record<Exclude<Surface, 'water' | 'metal' | 'wall'>, [thrown: number, inside: number, burnt: number]> = { earth: [0x5f4c38, 0x3a2e23, 0x17130f], rock: [0x77726a, 0x4a4742, 0x1d1b19], snow: [0x5d5146, 0x3b322a, 0x1d1a18] };
/** Length, span, depth of the wing at its root, height of the fin and radius of the body in metres, and the paint. */
const FRAMES: Record<NonNullable<Scar['of']>, [long: number, span: number, chord: number, fin: number, body: number, hue: number]> = {
  drone: [3.5, 2.5, 1.6, 0.5, 0.25, 0x6d7072], decoy: [3, 2.4, 1.2, 0.4, 0.2, 0xb9b5a8], jet: [3.5, 3, 1.6, 0.6, 0.28, 0x4d5052], cruise: [7.4, 3, 0.7, 0.7, 0.32, 0x8b9195],
  helo: [14.4, 7.2, 1.4, 2.2, 1, 0x555f4a], hind: [17.5, 6.6, 1.6, 2.4, 1, 0x5b6650],
  su57: [20.1, 14.1, 7, 2.1, 1.1, 0x566c78], su35: [22, 15.3, 6, 4, 1.1, 0x71828f], f35: [15.7, 10.7, 5.5, 3, 1.2, 0x6e767c], f16: [15, 10, 4.6, 3.2, 0.95, 0x8d979d], mig29: [17.3, 11.4, 5, 3, 1.1, 0x8b9599], redmig29: [17.3, 11.4, 5, 3, 1.1, 0x8b9599], su34: [23.3, 14.7, 6, 4, 1.4, 0x5d7f92], su25: [14.4, 14.4, 3, 2.6, 0.95, 0x8a9698], redsu25: [14.4, 14.4, 3, 2.6, 0.95, 0x6f6a4c], mig31: [22.7, 13.5, 6, 4, 1.3, 0x7f878c], su24: [22.5, 17.6, 4.5, 4, 1.2, 0x8f979a], gripen: [15.2, 8.6, 4.6, 3, 0.75, 0x87929b], tp84: [29.8, 40.4, 4.6, 9, 2, 0x6f7a70], globaleye: [30.3, 28.7, 5, 4.6, 1.35, 0xa3adb2], cargojet: [54.9, 47.6, 9, 8.5, 2.55, 0xe3e5e4], tu95: [46, 50, 8, 7, 1.45, 0xa7afb5],
};
const NEAR = 6000, FAR = 16000;
/** What makes this one differ from the next: its number and where it is, so that the first of each flight is another one too. */
const own = (s: Scar) => s.id + Math.round(Math.abs(s.pos.x) * 3 + Math.abs(s.pos.z));

/** The mark on the ground, as a skin laid over it. The hole is drawn with the light and shade of a real bowl, because the ground itself cannot be dug up. */
function mark(s: Scar, on: Exclude<Surface, 'water' | 'metal' | 'wall'>, lift: number) {
  const hole = s.what === 'crater' ? s.size : s.what === 'wreck' ? s.size * 0.28 : 0, wide = s.what === 'crater' ? s.size * 3.4 : s.size * 1.7;
  const [thrown, inside, burnt] = SOIL[on].map(h => new THREE.Color(h)), rnd = (a: number, b: number) => hash2(own(s) * 71 + a, b * 17 + 3);
  const sides = 40, rows = hole ? [0, 0.3, 0.6, 0.85, 1, 1.12, 1.35].map(f => f * hole) : [0], from = rows.at(-1)!;
  for (let k = 1; k <= 6; k++) rows.push(from + (wide - from) * k / 6);
  const pos: number[] = [], col: number[] = [], nor: number[] = [], index: number[] = [], c = new THREE.Color();
  // Earth and fire reach out in uneven tongues.
  const tongue = Array.from({ length: sides }, (_, i) => 0.55 + 0.45 * (0.6 * rnd(i, 1) + 0.4 * rnd(Math.floor(i / 3), 2)));
  rows.forEach((r, k) => {
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, f = hole ? r / hole : 9, uneven = r * (1 + (rnd(i, 3) - 0.5) * (f > 0 && f < 1.4 ? 0.12 : 0.2));
      // A crash throws everything onwards.
      const ahead = s.what === 'wreck' && f > 1 ? Math.max(0, Math.cos(a - s.way)) * (r - hole) * 0.7 : 0;
      const x = Math.sin(a) * uneven + Math.sin(s.way) * ahead, z = -Math.cos(a) * uneven - Math.cos(s.way) * ahead;
      const rim = hole && f > 0.8 && f < 1.4 ? hole * (f === 1 ? 0.13 : f < 1 ? 0.03 : f < 1.2 ? 0.1 : 0.02) : 0;
      pos.push(x, groundHeight(s.pos.x + x, s.pos.z + z) - s.pos.y + lift + rim, z);
      // Inside, the surface leans towards the middle like a bowl; outside the rim it falls away.
      const lean = !hole ? 0 : f <= 0.86 ? -f * 1.15 : f <= 1 ? -0.5 : f < 1.4 ? 0.45 : 0, l = Math.hypot(lean, 1);
      nor.push(Math.sin(a) * lean / l, 1 / l, -Math.cos(a) * lean / l);
      const t = Math.min(1, Math.max(0, (r - from) / (wide - from))), soot = s.what === 'crater' ? 0.35 * (1 - t) : 1;
      if (hole && f <= 0.86) c.copy(inside).multiplyScalar(0.5 + 0.6 * f); else c.copy(thrown);
      c.lerp(burnt, soot * (s.what === 'crater' ? 1 : hole && f < 1.4 ? 0.6 : 0.95 - 0.3 * t)).multiplyScalar(0.85 + 0.3 * rnd(i, 10 + k));
      const edge = t <= 0 ? 1 : Math.max(0, Math.min(1, (tongue[i] - t) / 0.4));
      col.push(c.r, c.g, c.b, k === rows.length - 1 ? 0 : edge * 0.94);
      if (k) { const n = (i + 1) % sides, p = (k - 1) * sides, q = k * sides; index.push(p + i, q + n, q + i, p + i, p + n, q + n); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(index);
  const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true;
  return m;
}

/** What is left of an aircraft: a broken body, wings torn off, the tail that often survives, engines, and torn sheets strewn onwards. */
function wreckage(s: Scar) {
  const [long, span, chord, fin, body, hue] = FRAMES[s.of!], b = new Shape(), rnd = (a: number, k: number) => hash2(own(s) * 53 + a * 7, k * 29 + 11);
  const soot = [0x16140f, 0x24211e, 0x35322e], bare = new THREE.Color(hue).lerp(new THREE.Color(0x1c1a18), 0.6).getHex();
  // Burnt in patches; some of the paint is still there.
  const paint: Paint = ([x, y, z]) => { const v = 0.5 + 0.28 * Math.sin(x / body * 0.9 + own(s) % 97 + Math.sin(z / body * 0.7) * 1.4) + 0.22 * Math.sin(z / body * 1.1 + y / body + own(s) % 97 * 2); return v < 0.72 ? soot[Math.floor(v * 4)] : bare; };
  const sin = Math.sin(s.way), cos = Math.cos(s.way);
  /** Put a piece so far on, so far to the right, turned and tilted, resting on the ground there. */
  const lay = (ahead: number, right: number, high: number, turn: number, pitch: number, roll: number, draw: () => void) => {
    const x = sin * ahead + cos * right, z = -cos * ahead + sin * right;
    b.through(placed(x, groundHeight(s.pos.x + x, s.pos.z + z) - s.pos.y + high, z, pitch, -s.way + turn, roll), draw);
  };
  const tube = (l: number, r: number) => b.skin([[-l / 2, r * 0.75, r * 0.6, -r * 0.8, 2.3], [-l * 0.1, r, r, -r, 2.1], [l * 0.3, r * 0.95, r * 0.8, -r, 2.2], [l / 2, r * 0.7, r * 0.9, -r * 0.5, 2.4]], paint, { sides: 18, steps: 6 });
  // The wings, fins and engine of a drone lie where they fell (debris.ts). Its hull lies on its side, stands in the ground, or has burst in two.
  const loose = fragile(s.of!), end = loose ? rnd(9, 9) : 1, any = (k: number, most: number) => (rnd(k, 10) - 0.5) * 2 * most;
  if (!loose) lay(long * 0.12, long * 0.05, body * 0.45, 0.35 + rnd(1, 1) * 0.4, -0.08, 0.5, () => tube(long * 0.34, body));
  else if (s.bare) { /* It fell in pieces, and its nose is in the hole. */ }
  else if (end < 0.3) lay(any(1, 0.5), any(2, 0.5), long * 0.1, any(3, 0.7), -0.5 - rnd(4, 10) * 0.7, any(5, 1.5), () => tube(long * (0.28 + rnd(6, 10) * 0.12), body));
  else if (end < 0.6) { lay(long * 0.05, any(1, long * 0.2), body * 0.45, any(2, 1.5), -0.06, any(3, 1), () => tube(long * 0.22, body)); lay(long * (0.35 + rnd(4, 10) * 0.7), any(5, long * 0.4), body * 0.35, any(6, 3), 0.05, any(7, 2), () => tube(long * 0.18, body * 0.9)); }
  else lay(long * rnd(1, 10) * 0.4, any(2, long * 0.15), body * 0.45, any(3, 1.3), -0.08, any(4, 1), () => tube(long * (0.28 + rnd(5, 10) * 0.16), body));
  if (!loose) lay(long * 0.75, -long * 0.14, body * 0.3, -0.9 + rnd(2, 1), 0.05, 1.2, () => tube(long * 0.2, body * 0.85));
  // The tail, with its fin still up
  if (!loose) lay(-long * 0.28, -long * 0.06, body * 0.55, -0.25 + rnd(3, 1) * 0.5, 0.14, 0.22, () => {
    tube(long * 0.24, body * 0.8);
    b.foil([[0, body * 0.5, -chord * 0.35], [0, body * 0.5, chord * 0.35]], [[0, body * 0.5 + fin * 0.85, chord * 0.2], [0, body * 0.5 + fin * 0.8, chord * 0.55]], [fin * 0.05, fin * 0.02], paint, { up: [1, 0, 0], chord: 10, span: 10 });
  });
  if (!loose) for (const e of [-1, 1]) lay(long * (0.1 + rnd(4, e + 2) * 0.35), e * span * (0.2 + rnd(5, e + 2) * 0.12), chord * 0.05, e * (0.5 + rnd(6, e + 2) * 0.8), 0.03, e * 0.09, () =>
    b.foil([[0, 0, -chord * 0.45], [0, 0, chord * 0.45]], [[e * span * 0.33, 0, chord * 0.1], [e * span * 0.3, 0, chord * 0.5]], [chord * 0.06, chord * 0.03], paint, { chord: 12, span: 16 }));
  const engines = loose ? 0 : s.of === 'tu95' || s.of === 'tp84' ? 4 : ['su35', 'su57', 'mig31', 'su24', 'su34', 'mig29', 'redmig29', 'su25', 'redsu25', 'globaleye', 'cargojet'].includes(s.of!) ? 2 : 1;
  for (let k = 0; k < engines; k++) lay(long * (0.5 + rnd(k, 7) * 0.7), span * (rnd(k, 8) - 0.5) * 0.7, body * 0.3, rnd(k, 9) * 6, 0, 0, () => b.drum('z', [0, 0, 0], -body * 1.2, body * 1.2, body * 0.42, 0x2b2724, 12, 0x14120f));
  // Torn sheets
  for (let k = 0; k < 34; k++) {
    const a = (rnd(k, 12) - 0.5) * 2.6, d = s.size * (0.25 + 1.6 * rnd(k, 13) ** 1.4), l = body * (0.25 + 0.7 * rnd(k, 14)), w = l * (0.4 + 0.5 * rnd(k, 15)), at = (x: number, y: number, z: number): P => [x, y, z];
    lay(Math.cos(a) * d, Math.sin(a) * d, l * 0.15, rnd(k, 16) * 6, (rnd(k, 17) - 0.5) * 1.1, (rnd(k, 18) - 0.5) * 1.1, () => b.quad(at(-w, 0, -l), at(w * 0.8, l * 0.2, -l * 0.7), at(w, 0, l * 0.8), at(-w * 0.5, l * 0.15, l), rnd(k, 19) < 0.6 ? soot[k % 3] : bare));
  }
  const m = b.mesh();
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Craters, burnt ground and wrecks. Each is built once, when it appears. */
export class Scars {
  readonly group = new THREE.Group();
  private made = new Map<Scar, { mark: THREE.Mesh | null; wreck: THREE.Mesh | null; trees: readonly Planted[]; timber: THREE.Mesh | null }>();
  /** `paved`: how high a road or the runway lies above the ground at a point. `trees`: those a new crater or wreck has felled, where the earlier ones left any. */
  constructor(private surface: (x: number, z: number) => Surface, private paved: (x: number, z: number) => number, private trees: (s: Scar, before: readonly Scar[]) => readonly Planted[] = () => []) {}
  /** Trunks and stumps around a crater or a wreck. A later hole close by swallows what lay there. */
  private lay(s: Scar) {
    const m = this.made.get(s)!;
    if (m.timber) { this.remove(m.timber); m.timber = null; }
    const b = m.trees.length ? timber(s, m.trees, [...this.made.keys()].filter(o => swept(o))) : null;
    if (b) { m.timber = b.mesh(); m.timber.castShadow = m.timber.receiveShadow = true; this.group.add(m.timber); }
  }
  private remove(o: THREE.Mesh) { this.group.remove(o); o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
  /** High enough to lie on top of the highest road that crosses it. */
  private over(s: Scar) {
    let high = 0;
    const wide = s.what === 'crater' ? s.size * 2.5 : s.size * 1.4, n = Math.ceil(wide / 5);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) high = Math.max(high, this.paved(s.pos.x + i * wide / n, s.pos.z + j * wide / n));
    return high + 0.12;
  }
  /** True if something was added or taken away. */
  update(list: readonly Scar[], eye: THREE.Vector3): boolean {
    let changed = false;
    if (this.made.size) { const now = new Set(list); for (const [s, m] of this.made) if (!now.has(s)) { for (const o of [m.mark, m.wreck, m.timber]) if (o) this.remove(o); this.made.delete(s); changed = true; } }
    for (const [i, s] of list.entries()) {
      let m = this.made.get(s);
      if (!m) {
        const on = this.surface(s.pos.x, s.pos.z), dry = on !== 'water' && on !== 'metal' && on !== 'wall';
        // A lake or river closes over it.
        this.made.set(s, m = { mark: dry ? mark(s, on, this.over(s)) : null, wreck: dry && s.of ? wreckage(s) : null, trees: dry && swept(s) ? this.trees(s, list.slice(0, i)) : [], timber: null });
        // Trunks reach some 25 m beyond the trees that fell.
        if (swept(s)) for (const o of this.made.keys()) if (o === s || Math.hypot(o.pos.x - s.pos.x, o.pos.z - s.pos.z) < felled(o).r + swept(s) + 25) this.lay(o);
        // Later marks lie over earlier ones.
        if (m.mark) { m.mark.renderOrder = -5; this.group.add(m.mark); }
        if (m.wreck) this.group.add(m.wreck);
        changed = true;
      }
      const x = s.pos.x - eye.x, y = s.pos.y - eye.y, z = s.pos.z - eye.z, far = Math.hypot(x, y, z);
      // Far away the ground is drawn more coarsely, so the mark is raised a little to stay above it.
      if (m.mark) { m.mark.visible = far < FAR; m.mark.position.set(x, y + Math.max(0, far - 5000) * 0.0012, z); }
      for (const o of [m.wreck, m.timber]) if (o) { o.visible = far < NEAR; o.position.set(x, y, z); }
    }
    return changed;
  }
}
