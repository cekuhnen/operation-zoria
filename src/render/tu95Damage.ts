import * as THREE from 'three';
import { type Airframe, type Mark, type Part, type State, TU95 } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import type { Shed } from './debris';
import { type P, Shape } from './shape';

const PRIMER = 0x6a6f55, INSIDE = 0x1b1c1b;
const PARTS: Part[] = ['radar', 'electrics', 'fuselage', 'left', 'right', 'fuel', 'hydraulics', 'tail', 'guns', 'engine', 'engine2', 'engine3', 'engine4'];
const PODS: [Part, number][] = [['engine', -13], ['engine2', -6.4], ['engine3', 6.4], ['engine4', 13]];
const MOST = 120;
/** The front edge of the wing, its length from front to back and its height, this far from the middle. */
const lead = (x: number) => -6.6 + (x - 1.3) * 0.74, chord = (x: number) => x < 12.6 ? 8.95 - (x - 1) * 0.2716 : 5.8 - (x - 12.6) * 0.2249, drop = (x: number) => 0.35 - x * 0.045;
interface Hurt { state(p: Part): State; lost: Part | null }
/** Where the body breaks: behind the wing, ahead of the fin. */
const STERN = 11.5;
/** Scraps of skin that one shell throws off, that a failing part does, and that a breaking wing or body does. */
const SCRAPS = { shell: 3, part: 10, break: 40 };
/** What has come off each bomber so far, and the last hole that was seen. The same model may show another one now, so this is kept with the bomber. */
const KNOWN = new WeakMap<Airframe, { gone: Uint8Array; states: string; lost: Part | null; mark: Mark | undefined }>();

/** The middle of the sheet of a wing or tailplane that this place belongs to, and how ragged its edge is. Whole sheets tear off, not slivers. */
function sheet(X: number, u: number, from: number, wide: number, seed: number): [x: number, odd: number] {
  const n = Math.floor((X - from) / wide);
  return [from + (n + 0.5) * wide, hash2(n * 13 + 700 + seed, Math.floor(12 * Math.max(0, Math.min(0.999, u)) ** 0.526) * 7 + 700) - 0.5];
}
/** Is the skin gone here? Edges are ragged, by up to `odd` (-0.5 to 0.5) metres or so. */
function gone(x: number, y: number, z: number, h: Hurt, odd: number): boolean {
  const X = Math.abs(x), side: Part = x < 0 ? 'left' : 'right';
  // With its back broken, the whole tail comes off.
  if (h.lost === 'fuselage' && z > STERN + odd && X < 9) return true;
  if (X > 14 && Math.abs(y - drop(X)) < 0.8) {
    const s = h.state(side), u = (z - lead(X)) / chord(X), [at, rag] = sheet(X, u, 12.6, 1.245, x < 0 ? 0 : 50);
    if (h.lost === side) return at > 15.4 + rag * 2.6;
    if (s && at > 15.8 + rag && at < 18.4 + rag * 2 && u > 0.5) return true;
    return s === 2 && (at > 22.6 + rag * 2.6 || at > 15.2 + rag * 2 && at < 20.2 + rag * 2.6 && u > 0.34);
  }
  if (z > 13 && y > 1.6 && X < 0.45) {
    const s = h.state('tail'), hinge = 13.1 + (y - 1) * 1.154 + (8.7 - (y - 1) * 0.94) * 0.68;
    return s > 0 && y > 4 + odd && y < 6.2 + odd && z > hinge || s === 2 && y > 5.7 + odd;
  }
  // One half of the tailplane goes with the fin.
  if (z > 17 && x < -2.8 && x > -8 && Math.abs(y - 0.55) < 0.4) { const [at, rag] = sheet(X, (z - 17.1 - (X - 0.5) * 0.657) / (4.6 - (X - 0.5) * 0.394), 0.5, 1.142, 90); return h.state('tail') === 2 && at > 4.6 + rag * 2.4; }
  if (X < 1.6 && z > -14 && z < 16) {
    const s = h.state('fuselage'), turn = Math.atan2(y, x);
    return s > 0 && z > 6.5 + odd && z < 9.4 + odd && turn > 0.1 + odd * 0.3 && turn < 1.2 + odd * 0.5 || s === 2 && (z > 5 + odd && z < 11 + odd && turn > -0.5 + odd * 0.4 && turn < 1.7 + odd * 0.5 || z > -9 + odd && z < -5.5 + odd && turn > 1.7 + odd * 0.4 && turn < 2.9 + odd * 0.4);
  }
  if (z < -15 && y < -0.45 && z < (h.state('radar') === 2 ? -17 : -19.4) + odd) return h.state('radar') > 0;
  return false;
}
/** Which piece this belongs to when it comes off. What comes off together stays together: a rudder, a flap, the end of a wing, the whole tail. */
function pieceOf(x: number, y: number, z: number, h: Hurt): string {
  const X = Math.abs(x), side = x < 0 ? 'left' : 'right';
  if (h.lost === 'fuselage' && z > STERN - 1 && X < 9) return 'stern';
  if (X > 14 && Math.abs(y - drop(X)) < 0.8) return h.lost === side ? side : `${side}${Math.floor((X - 12.6) / 2.49)}`;
  if (z > 13 && y > 1.6 && X < 0.45) return h.state('tail') === 1 ? 'rudder' : 'fin';
  if (z > 17 && X > 2.8) return 'plane';
  return z < -15 ? 'nose' : `skin${Math.floor(z / 2)}${y > 0}`;
}
/** How much of its colour is left under soot and oil, 1 for all of it. */
function clean(x: number, y: number, z: number, h: Hurt): number {
  let k = 1;
  for (const [part, at] of PODS) {
    const s = h.state(part), X = Math.abs(at), from = lead(X) - 3.4, wide = Math.abs(x - at);
    if (s && z > from && wide < 1.5 && Math.abs(y - drop(X)) < 1.6) k = Math.min(k, 1 - (s === 2 ? 0.92 : 0.7) * Math.min(1, (1.5 - wide) * 1.6) * Math.min(1, (z - from) / 1.5));
  }
  const round = (part: Part, z0: number, z1: number, here: boolean, most: number) => { const s = h.state(part); if (s && here && Math.abs(x) < 1.7 && z > z0 && z < z1) k = Math.min(k, 1 - most * (s === 2 ? 1 : 0.55)); };
  round('electrics', -18, -11.5, y > 0.2, 0.75); round('fuel', 0, 9, Math.abs(y) < 1.6, 0.5); round('hydraulics', 7, 17, y < 0.1, 0.65); round('guns', 21.5, 25, true, 0.8); round('radar', -22, -15, y < 0, 0.6);
  return k;
}

/** Ribs and spars. They lie inside the skin, and come to light where that is gone. */
function bones(): Record<'wing' | 'stub' | 'body' | 'fin', THREE.Mesh> {
  const wing = new Shape(), stub = new Shape(), body = new Shape(), fin = new Shape();
  for (const s of [-1, 1]) {
    const at = (x: number, u: number, up = 0): P => [s * x, drop(x) + up, lead(x) + chord(x) * u];
    for (const u of [0.28, 0.62]) { wing.rod(at(14.6, u), at(21.6, u), 0.1, PRIMER, 6, 0.07); stub.rod(at(13.8, u), at(15.9 + u, u + 0.04, -0.12), 0.11, PRIMER, 6, 0.03); }
    for (let x = 15; x < 21.8; x += 0.75) wing.quad(at(x, 0.12, 0.05), at(x, 0.86, 0.02), at(x, 0.86, -0.02), at(x, 0.12, -0.05), PRIMER);
    for (const x of [14.1, 14.6]) stub.quad(at(x, 0.1, 0.12), at(x, 0.9, 0.03), at(x, 0.9, -0.03), at(x, 0.1, -0.12), INSIDE);
  }
  // Behind the skin of the body: darkness, with the frames in front of it.
  body.drum('z', [0, 0, 0], -11, 13, 1.12, INSIDE, 20);
  for (let z = -10.5; z < 13; z += 0.7) body.lathe('z', [0, 0, 0], [[z, 1.14], [z, 1.32], [z + 0.07, 1.32], [z + 0.07, 1.14]], PRIMER, 24);
  body.lathe('z', [0, -0.9, -17.6], [[-1.7, 0], [-1.5, 0.35], [-1.1, 0.5], [-1.05, 0]], PRIMER, 16);
  for (let y = 3.4; y < 5.8; y += 0.6) { const z = 13.1 + (y - 1) * 1.154; fin.rod([0, y, z + 1], [0, y, z + (8.7 - (y - 1) * 0.94) * 0.9], 0.05, PRIMER, 4); }
  const out = { wing: wing.mesh(), stub: stub.mesh(), body: body.mesh(), fin: fin.mesh() };
  for (const m of Object.values(out)) m.visible = false;
  return out;
}

/** A hole with its edges bent outwards, one metre in size and facing along z, and the soot around it. */
export function hole() {
  const b = new Shape(), n = 11, r = (k: number) => 0.75 + 0.5 * hash2(k % n * 7, 3);
  const p = (k: number, f: number, z: number): P => { const a = k / n * Math.PI * 2; return [Math.cos(a) * f, Math.sin(a) * f, z]; };
  for (let k = 0; k < n; k++) { b.tri([0, 0, 0], p(k, r(k), 0), p(k + 1, r(k + 1), 0), 0x0b0b0b); b.tri(p(k, r(k), 0), p(k + 1, r(k + 1), 0), p(k + 0.5, 1.12 + 0.3 * hash2(k, 9), 0.22), k % 3 ? 0x8d9294 : 0x4a4d4e); }
  return b.geometry();
}
export function soot() {
  const n = 18, pos: number[] = [], col: number[] = [], put = (k: number, r: number, a: number) => { const t = k / n * Math.PI * 2, f = r * (0.7 + 0.5 * hash2(k % n, 5)); pos.push(Math.cos(t) * f, Math.sin(t) * f, 0); col.push(0.05, 0.045, 0.04, a); };
  for (let k = 0; k < n; k++) { put(k, 0, 0.9); put(k, 4.5, 0); put(k + 1, 4.5, 0); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

/** What hits have done to the bomber: holes where rounds went in, skin torn off broken parts, soot and oil. */
export class Tu95Damage {
  readonly group = new THREE.Group();
  private pos: Float32Array;
  private col: Float32Array;
  /** The whole aircraft, for finding where a round went in. It is never drawn. */
  private whole: THREE.Mesh;
  private inner = bones();
  private holes: THREE.InstancedMesh;
  private burns: THREE.InstancedMesh;
  private shown = '';
  private frame: Airframe | undefined;
  private last: unknown = null;
  private ray = new THREE.Raycaster();
  /** What has just come off it. The world takes it from here and lets it fall. */
  readonly shed: Shed[] = [];

  constructor(private body: THREE.Mesh) {
    const g = body.geometry;
    this.pos = (g.getAttribute('position').array as Float32Array).slice(); this.col = (g.getAttribute('color').array as Float32Array).slice();
    this.whole = new THREE.Mesh(g.clone(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    const near = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, vertexColors: true };
    this.holes = new THREE.InstancedMesh(hole(), new THREE.MeshLambertMaterial(near), MOST);
    this.burns = new THREE.InstancedMesh(soot(), new THREE.MeshBasicMaterial({ ...near, transparent: true, depthWrite: false }), MOST);
    for (const m of [this.holes, this.burns]) { m.count = 0; m.frustumCulled = false; }
    this.group.add(...Object.values(this.inner), this.burns, this.holes);
  }

  /** True if a part changed since the last time. The same model may show another bomber now. */
  show(f?: Airframe): boolean {
    const key = f ? PARTS.map(p => f.state(p)).join('') + (f.lost ?? '') : '', other = f !== this.frame, changed = key !== this.shown;
    this.frame = f;
    if (f && !KNOWN.has(f) && !f.faults.length && !f.lost) KNOWN.set(f, { gone: new Uint8Array(this.pos.length / 9), states: PARTS.map(() => 0).join(''), lost: null, mark: undefined });
    if (changed) { this.shown = key; this.tear(f); }
    if (f) this.scatter(f);
    const last = f?.marks.at(-1) ?? null;
    if (changed || other || last !== this.last) { this.last = last; this.pierce(f); }
    return changed;
  }
  private tear(f?: Airframe) {
    const p = this.body.geometry.getAttribute('position') as THREE.BufferAttribute, c = this.body.geometry.getAttribute('color') as THREE.BufferAttribute, P = p.array as Float32Array, C = c.array as Float32Array;
    P.set(this.pos); C.set(this.col);
    p.needsUpdate = c.needsUpdate = true;
    const off = f?.lost === 'left' || f?.lost === 'right';
    this.inner.body.visible = !!f; this.inner.fin.visible = !!f && f.lost !== 'fuselage'; this.inner.wing.visible = !!f && !off; this.inner.stub.visible = off;
    if (!f) return;
    const known = KNOWN.get(f), now = new Uint8Array(P.length / 9), fresh = new Map<string, number[]>();
    for (let i = 0; i < P.length; i += 9) {
      const x = (P[i] + P[i + 3] + P[i + 6]) / 3, y = (P[i + 1] + P[i + 4] + P[i + 7]) / 3, z = (P[i + 2] + P[i + 5] + P[i + 8]) / 3;
      if (gone(x, y, z, f, hash2(Math.round(x * 5) + 900, Math.round(z * 4 + y * 9) + 900) - 0.5)) {
        now[i / 9] = 1;
        if (known && !known.gone[i / 9]) { const n = pieceOf(x, y, z, f), l = fresh.get(n); if (l) l.push(i); else fresh.set(n, [i]); }
        P.fill(P[i], i, i + 9); for (let k = i; k < i + 9; k += 3) { P[k + 1] = P[i + 1]; P[k + 2] = P[i + 2]; }
        continue;
      }
      for (let k = i; k < i + 9; k += 3) { const q = clean(P[k], P[k + 1], P[k + 2], f); if (q < 1) { C[k] *= q; C[k + 1] *= q * 0.96; C[k + 2] *= q * 0.92; } }
    }
    for (const list of fresh.values()) this.loosen(list);
    // Seen for the first time with holes in it already: those pieces fell long ago.
    KNOWN.set(f, { ...known ?? { states: PARTS.map(p => f.state(p)).join(''), lost: f.lost, mark: f.marks.at(-1) }, gone: now });
  }
  /** These triangles of the whole aircraft as one piece, thrown clear of it. */
  private loosen(list: number[]) {
    const pos = new Float32Array(list.length * 9), col = new Float32Array(list.length * 9), nor = new Float32Array(list.length * 9), N = this.whole.geometry.getAttribute('normal').array as Float32Array;
    list.forEach((from, i) => { pos.set(this.pos.subarray(from, from + 9), i * 9); col.set(this.col.subarray(from, from + 9), i * 9); nor.set(N.subarray(from, from + 9), i * 9); });
    const g = new THREE.BufferGeometry(), box = new THREE.Box3(), mid = new THREE.Vector3(), wide = new THREE.Vector3();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    box.setFromArray(pos).getCenter(mid); g.translate(-mid.x, -mid.y, -mid.z);
    const size = box.getSize(wide).length(), odd = (k: number) => hash2(list[0] + 40, k * 11 + 60) - 0.5;
    if (size < 0.3) return;
    this.shed.push({ at: mid, out: new THREE.Vector3(odd(1) * 5 + Math.sign(mid.x) * 2, 2.5 + odd(2) * 5, 6 + odd(3) * 5), size, mesh: new THREE.Mesh(g, this.body.material) });
  }
  /** Scraps of skin from here. The wind of flight takes them backwards. */
  private scraps(at: THREE.Vector3, n: number, spread: number, seed: number) {
    for (let k = 0; k < n; k++) {
      const r = (i: number) => hash2(seed + k * 17, i * 7 + 20) - 0.5;
      this.shed.push({ at: at.clone().add(new THREE.Vector3(r(1), r(2) * 0.4, r(3)).multiplyScalar(spread)), out: new THREE.Vector3(r(4) * 22, r(5) * 22, 4 + (r(6) + 0.5) * 16), size: 0.22 + 0.75 * (r(7) + 0.5) ** 2 });
    }
  }
  /** Everything that has come off since this bomber was last drawn, by any model. */
  private scatter(f: Airframe) {
    const known = KNOWN.get(f), states = PARTS.map(p => f.state(p)).join(''), mark = f.marks.at(-1);
    if (known) {
      if (mark !== known.mark) {
        const from = known.mark ? f.marks.lastIndexOf(known.mark) : -1;
        for (const m of f.marks.slice(from + 1).slice(-6)) this.scraps(new THREE.Vector3(m.at.x, m.at.y, -m.at.z), SCRAPS.shell, 0.8, Math.round(m.at.x * 97 + m.at.z * 31) + f.marks.length * 5 + 2000);
      }
      if (states !== known.states) PARTS.forEach((p, i) => { const s = TU95.find(q => q.part === p); if (s && states[i] > known.states[i]) this.scraps(new THREE.Vector3(s.at[0], s.at[1], -s.at[2]), SCRAPS.part, s.r * 1.4, i * 211 + 900); });
      if (f.lost && !known.lost) this.scraps(f.lost === 'fuselage' ? new THREE.Vector3(0, 0, STERN) : new THREE.Vector3(f.lost === 'left' ? -15 : 15, -0.3, 5), SCRAPS.break, 5, 5100);
    }
    KNOWN.set(f, { gone: known?.gone ?? new Uint8Array(this.pos.length / 9), states, lost: f.lost, mark });
  }
  private pierce(f?: Airframe) {
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), out = new THREE.Vector3(0, 0, 1), from = new THREE.Vector3(), way = new THREE.Vector3(), size = new THREE.Vector3();
    let n = 0;
    for (const k of f?.marks ?? []) {
      if (n >= MOST) break;
      // The model looks along -z.
      way.set(k.way.x, k.way.y, -k.way.z).normalize(); from.set(k.at.x, k.at.y, -k.at.z).addScaledVector(way, -2);
      this.ray.set(from, way); this.ray.far = 6;
      const hit = this.ray.intersectObject(this.whole, false)[0];
      if (!hit?.face || gone(hit.point.x, hit.point.y, hit.point.z, f!, 0)) continue;
      const normal = hit.face.normal; if (normal.dot(way) > 0) normal.negate();
      const odd = hash2(Math.round(k.at.x * 50) + 5000, Math.round(k.at.z * 50) + 5000), r = 0.14 + 0.14 * odd;
      turn.setFromUnitVectors(out, normal).multiply(spin.setFromAxisAngle(out, odd * 40));
      m.compose(hit.point.addScaledVector(normal, 0.025), turn, size.setScalar(r)); this.burns.setMatrixAt(n, m);
      m.compose(hit.point.addScaledVector(normal, 0.01), turn, size); this.holes.setMatrixAt(n++, m);
    }
    this.holes.count = this.burns.count = n;
    this.holes.instanceMatrix.needsUpdate = this.burns.instanceMatrix.needsUpdate = true;
  }
}
