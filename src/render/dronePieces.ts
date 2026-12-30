import * as THREE from 'three';
import type { Chunk, Fragile } from '../sim/breakup';
import { Shape } from './shape';

/** One piece of a drone or cruise missile around its own middle, `mid` from the middle of the whole. `thin`: half its height when it lies flat. */
export interface Cut { geometry: THREE.BufferGeometry; mid: THREE.Vector3; size: number; thin: number }
/** Where the hull breaks: behind the warhead, and in front of the engine. The wings break just outside the hull. */
const BREAK = { nose: -0.8, tail: 1.12, wing: 0.267, fin: 1.206 };
/** The same on a cruise missile, on rings of its hull. Its engine pod hangs below. */
const CRUISE = { nose: -1.28, tail: 1.48, wing: 0.39, pod: -0.335 };

/** Which piece this place belongs to. The model looks along -z. */
function pieceOf(x: number, y: number, z: number, what: Fragile): Chunk {
  const out = Math.abs(x);
  if (what === 'cruise') {
    if (y < CRUISE.pod) return 'engine';
    // The hull narrows towards the tail, and the tailplanes begin outside it.
    if (z > 2.6 && out > 0.415 - (z - 2.4) * 0.1636) return x < 0 ? 'leftfin' : 'rightfin';
    if (z < 1 && z > -0.5 && out > CRUISE.wing) return x < 0 ? 'left' : 'right';
    return z < CRUISE.nose ? 'nose' : z > CRUISE.tail ? 'tail' : 'body';
  }
  if (out > BREAK.fin) return x < 0 ? 'leftfin' : 'rightfin';
  if (what === 'jet' && y > 0.245) return 'engine';
  if (out > BREAK.wing) return x < 0 ? 'left' : 'right';
  return z < BREAK.nose ? 'nose' : z > BREAK.tail && what !== 'jet' ? 'engine' : 'body';
}

/** What you see inside a break: a dark frame, ends of spars, a torn cable. Foam is pale inside. */
function insides(c: Chunk, what: Fragile) {
  const s = new Shape(), foam = what === 'decoy', dark = foam ? 0xe6dfc8 : 0x17191b, bar = foam ? 0xb08a58 : 0x9aa1a5;
  if (what === 'cruise') {
    const wall = (z: number) => s.lathe('z', [0, 0, 0], [[z, 0], [z, 0.325]], dark, 18), ribs = (z: number, way: number) => { for (let k = 0; k < 5; k++) { const a = k * 1.257 + 0.4; s.rod([Math.cos(a) * 0.27, Math.sin(a) * 0.24, z], [Math.cos(a) * 0.29, Math.sin(a) * 0.26, z + way * (0.12 + 0.05 * (k % 3))], 0.022, bar, 5); } };
    if (c === 'nose') wall(CRUISE.nose - 0.02);
    if (c === 'body') { wall(CRUISE.nose + 0.02); wall(CRUISE.tail - 0.02); ribs(CRUISE.tail, 1); }
    if (c === 'tail') { wall(CRUISE.tail + 0.02); ribs(CRUISE.tail, -1); }
    if (c === 'left' || c === 'right') { const e = c === 'left' ? -1 : 1; for (const z of [-0.1, 0.25]) s.rod([e * 0.42, 0.02, z], [e * 0.24, 0.03, z + 0.03], 0.025, bar, 5); }
    return s.triangles ? s.geometry() : null;
  }
  const wall = (z: number) => s.lathe('z', [0, 0.015, 0], [[z, 0], [z, 0.205]], dark, 14);
  if (c === 'nose' || c === 'body') wall(BREAK.nose + (c === 'nose' ? -0.01 : 0.01));
  if (what !== 'jet' && (c === 'engine' || c === 'body')) wall(BREAK.tail + (c === 'engine' ? 0.02 : -0.02));
  if (c === 'body') for (const e of [-1, 1]) for (const z of [-0.35, 0.55]) s.rod([e * 0.2, 0, z], [e * 0.36, 0.015 * e, z + 0.03], 0.022, bar, 5);
  if (c === 'left' || c === 'right') {
    const e = c === 'left' ? -1 : 1;
    s.box(e * 0.275, 0.16, 0.012, -0.06, 0.06, 0.95, dark);
    for (const [z, l] of [[-0.35, 0.12], [0.55, 0.19]]) s.rod([e * 0.28, 0, z], [e * (0.28 - l), 0.03, z - 0.02], 0.02, bar, 5);
  }
  if (c === 'engine' && what !== 'jet') for (const [x, y] of [[-0.09, 0.05], [0.07, -0.06]]) s.rod([x, y, BREAK.tail], [x * 1.4, y * 1.3, BREAK.tail - 0.17], 0.014, bar, 5);
  return s.triangles ? s.geometry() : null;
}

const NAMES = ['position', 'color', 'normal'] as const;
/** Cut a finished model into its pieces, along the edges of its own sheets. */
export function cutUp(whole: THREE.BufferGeometry, what: Fragile, prop: THREE.Mesh | null): Map<Chunk, Cut> {
  const from = Object.fromEntries(NAMES.map(n => [n, whole.getAttribute(n).array as Float32Array])) as Record<typeof NAMES[number], Float32Array>, P = from.position;
  const lists = new Map<Chunk, Record<typeof NAMES[number], number[]>>(), of = (c: Chunk) => { let l = lists.get(c); if (!l) lists.set(c, l = { position: [], color: [], normal: [] }); return l; };
  for (let i = 0; i < P.length; i += 9) {
    const l = of(pieceOf((P[i] + P[i + 3] + P[i + 6]) / 3, (P[i + 1] + P[i + 4] + P[i + 7]) / 3, (P[i + 2] + P[i + 5] + P[i + 8]) / 3, what));
    for (const n of NAMES) for (let k = i; k < i + 9; k++) l[n].push(from[n][k]);
  }
  const out = new Map<Chunk, Cut>(), add = (c: Chunk, g: THREE.BufferGeometry, mid: THREE.Vector3) => {
    g.computeBoundingBox();
    const size = g.boundingBox!.getSize(new THREE.Vector3());
    out.set(c, { geometry: g, mid, size: size.length(), thin: Math.min(size.x, size.y) / 2 });
  };
  for (const [c, l] of lists) {
    const extra = insides(c, what);
    if (extra) for (const n of NAMES) for (const v of extra.getAttribute(n).array) l[n].push(v);
    const g = new THREE.BufferGeometry(), mid = new THREE.Vector3();
    for (const n of NAMES) g.setAttribute(n, new THREE.Float32BufferAttribute(l[n], 3));
    g.computeBoundingBox(); g.boundingBox!.getCenter(mid); g.translate(-mid.x, -mid.y, -mid.z);
    add(c, g, mid);
  }
  if (prop) add('prop', prop.geometry, prop.position.clone());
  return out;
}

/** Torn off cleanly, or thrown out of a fire. Every piece shares these. */
export const SKINS = { clean: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), burnt: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, color: 0x4a443f }) };

/** What is left of a model once pieces have come off. The pieces are made when they are first needed. */
export class Remains {
  private rest: Map<Chunk, THREE.Mesh> | null = null;
  constructor(private group: THREE.Object3D, private whole: THREE.Mesh, private cuts: () => Map<Chunk, Cut>) {}
  tear(torn?: readonly Chunk[]) {
    const broken = !!torn?.length;
    this.whole.visible = !broken;
    if (broken && !this.rest) {
      this.rest = new Map();
      for (const [c, cut] of this.cuts()) if (c !== 'prop') { const m = new THREE.Mesh(cut.geometry, SKINS.clean); m.position.copy(cut.mid); m.castShadow = true; this.rest.set(c, m); this.group.add(m); }
    }
    for (const [c, m] of this.rest ?? []) m.visible = broken && !torn!.includes(c);
  }
}
