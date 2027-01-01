import * as THREE from 'three';
import type { Airframe, Mark, Part, Plan, State } from '../sim/airframe';
import { hash2 } from '../sim/terrain';
import type { Afterburner } from './afterburner';
import type { Shed } from './debris';
import type { P } from './shape';
import { hole, soot } from './tu95Damage';

/** Colours below the skin. */
export const PRIMER = 0x6a6f55, INSIDE = 0x1b1c1b, METAL = 0x8d9294;
/** Holes drawn at most, and how far torn skin is pushed in. */
const MOST = 60, DEEP = 0.065;
export interface Hurt { state(p: Part): State; lost: Part | null }

/** Skin torn open over whatever lies below: the part, from which state on, the middle, the reach each way, and what runs out of it. */
export interface Tear { part: Part; from: 1 | 2; at: P; r: P; stain: 'soot' | 'fuel' | 'oil' }
/** Darkens the paint towards this tone: 1 is all the way. */
export type Mix = (k: number, tone: P) => void;
/** Something below the skin, and when it can be seen. */
export interface Bone { mesh: THREE.Mesh; seen(h: Hurt): boolean }
/** How one type of jet breaks. All places are in the axes of its model: the nose points to -z. */
export interface Look {
  plan: Plan; tears: Tear[];
  /** How fine the skin is cut where it may tear and where it only gets dirty: the longest edge in metres. */
  fine: number; rough: number;
  /** Is the metal gone altogether here, so that you see through? */
  torn(x: number, y: number, z: number, h: Hurt): boolean;
  /** Soot beyond what runs out of the tears. */
  grime(x: number, y: number, z: number, h: Hurt, mix: Mix): void;
  /** May it tear here, other than at the tears? */
  weak(x: number, y: number, z: number): boolean;
  /** Which parts can have anything to do with the look of this place, other than through the tears: rather too many than too few. */
  about(x: number, y: number, z: number): Part[];
  /** To which piece this bit of metal belongs when it flies off. */
  piece(x: number, y: number, z: number, h: Hurt): string;
  /** Where the tail breaks off, and where a wing does, on the right. */
  stern: P; root: P;
  bones(): Bone[];
}

/** Metres a stain runs back along the skin, and the colour it leaves at its darkest. */
export const STAIN: Record<Tear['stain'], { long: number; tone: P }> = { soot: { long: 1.7, tone: [0.13, 0.12, 0.11] }, fuel: { long: 3.2, tone: [0.42, 0.37, 0.27] }, oil: { long: 2.4, tone: [0.34, 0.17, 0.1] } };


/** Colours below the skin, ready for the corners. */
const TONE = Object.fromEntries(([['inside', INSIDE, 1], ['primer', PRIMER, 1], ['bare', METAL, 0.75]] as const).map(([n, hex, k]) => { const c = new THREE.Color(hex); return [n, [c.r * k, c.g * k, c.b * k]]; })) as Record<'inside' | 'primer' | 'bare', P>;

const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Uneven from place to place, from -0.5 to 0.5: the ragged line along which metal tears. */
export function rag(a: number, b: number, seed = 0, size = 0.2) {
  const x = a / size + 400, y = b / size + 400, i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), h = (p: number, q: number) => hash2(p + seed * 31, q);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v - 0.5;
}
/** How deep inside a tear of the skin this is: 0 at its edge and outside, 1 in its middle. */
export function gash(tears: Tear[], x: number, y: number, z: number, h: Hurt): number {
  let most = 0;
  for (const t of tears) {
    if (h.state(t.part) < t.from) continue;
    const d = Math.hypot((x - t.at[0]) / t.r[0], (y - t.at[1]) / t.r[1], (z - t.at[2]) / t.r[2]);
    if (d < 1.4) most = Math.max(most, 1 - d + rag(z, x + y, 6, 0.16) * 0.55);
  }
  return most;
}
/** What soot, fuel and oil leave of the paint here. */
function dirt(look: Look, tears: Tear[], x: number, y: number, z: number, h: Hurt, out: P): P {
  out[0] = out[1] = out[2] = 1;
  const mix: Mix = (k, tone) => { if (k > 0) for (const i of [0, 1, 2]) out[i] *= 1 + (tone[i] - 1) * Math.min(1, k); };
  for (const t of tears) {
    if (h.state(t.part) < t.from) continue;
    const { long, tone } = STAIN[t.stain], back = z - t.at[2], across = Math.hypot((x - t.at[0]) / t.r[0], (y - t.at[1]) / t.r[1]) / 1.25;
    if (back < -t.r[2] * 1.5 || back > long || across > 1.3) continue;
    mix((1.25 - across - Math.max(0, -back) / t.r[2] * 0.5 + rag(across * 0.6, z * 0.25, 7, 0.12) * 0.9) * (1 - Math.max(0, back) / long) * 1.2, tone);
  }
  look.grime(x, y, z, h, mix);
  return out;
}
/** Everything broken at once, for finding out where the skin may ever tear or get dirty. */
const WORST: Hurt = { state: () => 2, lost: null };
function limit(look: Look, x: number, y: number, z: number): number {
  if (look.weak(x, y, z)) return look.fine;
  for (const t of look.tears) if (Math.hypot((x - t.at[0]) / t.r[0], (y - t.at[1]) / t.r[1], (z - t.at[2]) / t.r[2]) < 1.4) return look.fine;
  const k = dirt(look, look.tears, x, y, z, WORST, [1, 1, 1]);
  return k[0] < 0.97 ? look.rough : Infinity;
}

/** The skin of one mesh, cut finer where it can tear: place, normal and colour of each corner, and for each triangle the parts that can change it. */
interface Skin { pos: Float32Array; nor: Float32Array; col: Float32Array; parts: Uint16Array }
/** Cuts the skin of one mesh, a little at a time if need be. */
class Cutter {
  skin: Skin | null = null;
  private next = 0;
  private out: number[] = [];
  private seen = new Map<string, boolean>();
  constructor(private look: Look, private g: THREE.BufferGeometry, private at: THREE.Vector3) {}
  /** Go on until this time. True once it is finished. */
  work(until = Infinity): boolean {
    if (this.skin) return true;
    const { look, g, at, out, seen } = this, { fine, plan, tears } = look, p = g.getAttribute('position').array, n = g.getAttribute('normal').array, c = g.getAttribute('color').array;
    type V = number[];
    // Both triangles at an edge must agree on whether it is cut, so only the edge itself decides.
    const long = (a: V, b: V) => {
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d <= fine) return false;
      const [f, t] = a[0] - b[0] || a[1] - b[1] || a[2] - b[2] ? (a[0] < b[0] || a[0] === b[0] && (a[1] < b[1] || a[1] === b[1] && a[2] < b[2]) ? [a, b] : [b, a]) : [a, b], key = `${f[0]},${f[1]},${f[2]},${t[0]},${t[1]},${t[2]}`, was = seen.get(key);
      if (was !== undefined) return was;
      let yes = false;
      for (let k = 0, n = Math.ceil(d / fine / 0.48); k <= n && !yes; k++) { const q = k / n; yes = d > limit(look, f[0] + (t[0] - f[0]) * q, f[1] + (t[1] - f[1]) * q, f[2] + (t[2] - f[2]) * q); }
      seen.set(key, yes); return yes;
    };
    const half = (a: V, b: V) => a.map((v, i) => (v + b[i]) / 2);
    // Beside a long edge that needs no cut, slivers could be split for ever: they stop at some depth.
    const add = (a: V, b: V, d: V, deep: number) => {
      const x = long(a, b), y = long(b, d), z = long(d, a);
      if (!x && !y && !z || deep > 12) { out.push(...a, ...b, ...d); return; }
      const n = deep + 1;
      if (x && y && z) { const e = half(a, b), f = half(b, d), g = half(d, a); add(a, e, g, n); add(e, b, f, n); add(g, f, d, n); add(e, f, g, n); return; }
      // Turned so that the first edge is cut, and the last one is not.
      if (!x || z) { if (y && !x) add(b, d, a, deep); else add(d, a, b, deep); return; }
      const e = half(a, b);
      if (y) { const f = half(b, d); add(e, b, f, n); add(a, e, f, n); add(a, f, d, n); } else { add(a, e, d, n); add(e, b, d, n); }
    };
    const corner = (i: number): V => [p[i] + at.x, p[i + 1] + at.y, p[i + 2] + at.z, n[i], n[i + 1], n[i + 2], c[i], c[i + 1], c[i + 2]];
    for (; this.next < p.length; this.next += 9) {
      if (this.next % 180 === 0 && performance.now() > until) return false;
      const i = this.next; add(corner(i), corner(i + 3), corner(i + 6), 0);
    }
    const bit = new Map(plan.map((s, i) => [s.part, 1 << i])), about = (x: number, y: number, z: number) => {
      let m = 0;
      for (const q of look.about(x, y, z)) m |= bit.get(q) ?? 0;
      for (const t of tears) if (Math.abs(x - t.at[0]) < t.r[0] * 1.8 && Math.abs(y - t.at[1]) < t.r[1] * 1.8 && z > t.at[2] - t.r[2] * 1.8 && z < t.at[2] + STAIN[t.stain].long + 0.1) m |= bit.get(t.part) ?? 0;
      return m;
    };
    const count = out.length / 9, s: Skin = { pos: new Float32Array(count * 3), nor: new Float32Array(count * 3), col: new Float32Array(count * 3), parts: new Uint16Array(count / 3) };
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) { s.pos[i * 3 + k] = out[i * 9 + k]; s.nor[i * 3 + k] = out[i * 9 + 3 + k]; s.col[i * 3 + k] = out[i * 9 + 6 + k]; }
      s.parts[Math.floor(i / 3)] |= about(out[i * 9], out[i * 9 + 1], out[i * 9 + 2]);
    }
    this.skin = s; this.out = []; seen.clear();
    return true;
  }
}
/** Jets of one type have the same shape, so this is worked out once for each of their meshes. */
const SKINS = new Map<string, Cutter[]>();
/** When some of that was last done in flight. */
let worked = 0;

/** What has come off each jet so far, and what was last seen of it. The same model may show another one now, so this is kept with the jet. */
interface Known { states: string; lost: Part | null; mark: Mark | undefined }
const KNOWN = new WeakMap<Airframe, Known>();
/** Where each hole lies on the skin, or nothing if the round met none. */
const PLACES = new WeakMap<Mark, Place | null>();
/** `room`: soot has room around it. Near an edge it would hang in the air. */
interface Place { at: THREE.Vector3; out: THREE.Vector3; room: boolean }

/** What hits have done to a jet, as seen from outside: holes where rounds and splinters went in, skin torn open or off, soot, fuel and oil. */
export class JetDamage {
  readonly group = new THREE.Group();
  /** What has just come off it. The world takes it from here and lets it fall. */
  readonly shed: Shed[] = [];
  /** The tail has broken off, and which wing has. */
  lost: Part | null = null;
  private readonly parts: Part[];
  /** The states of a new jet. */
  private readonly fresh: string;
  private clean: THREE.BufferGeometry[];
  /** The finer skin as it looks now, made at the first hit, and the state of the parts that it shows. */
  private worn: THREE.BufferGeometry[] = [];
  private drawn: { states: string; lost: Part | null; burnt?: boolean };
  private inner: Bone[] | null = null;
  private holes!: THREE.InstancedMesh;
  private burns!: THREE.InstancedMesh;
  private shown = '';
  private frame: Airframe | undefined;
  private last: Mark | undefined;
  /** Some holes still have to be found on the skin. That takes time, so only a few are done for each picture. */
  private waiting = false;

  /**
   * `kin`: a name for all jets that share this shape and these colours. `meshes`: the body first, then everything on it that has skin of its own, all in their places at rest.
   * `hung`: what hangs below the wings and goes with them. `flame`: goes out with its engine.
   */
  constructor(private kin: string, private look: Look, private meshes: THREE.Mesh[], private hung: THREE.Object3D[] = [], private flame?: Afterburner) {
    this.clean = meshes.map(m => m.geometry); this.parts = look.plan.map(s => s.part); this.fresh = this.parts.map(() => '0').join('');
    this.drawn = { states: this.fresh, lost: null };
  }
  private states(f: Airframe) { return this.parts.map(p => f.state(p)).join(''); }
  /** A jet in these states. */
  private as(states: string, lost: Part | null): Hurt { const m = Object.fromEntries(this.parts.map((p, i) => [p, +states[i] as State])) as Partial<Record<Part, State>>; return { state: p => m[p] ?? 0, lost }; }

  /** Work out the finer skin ahead of time, so that the first hit does not cause a stutter. True once it is ready. `ms`: for no longer than this. */
  prepare(ms = Infinity): boolean {
    let list = SKINS.get(this.kin);
    if (!list) SKINS.set(this.kin, list = this.meshes.map((m, i) => new Cutter(this.look, this.clean[i], m.position)));
    const until = ms === Infinity ? ms : performance.now() + ms;
    return list.every(c => c.work(until));
  }
  private get skins() { return SKINS.get(this.kin)!.map(c => c.skin!); }

  /** True if something about it changed. An undamaged jet costs nothing. `burnt`: it will be black all over, so only what is missing counts. */
  show(f?: Airframe, burnt = false): boolean {
    const hurt = !!f && !f.whole, key = hurt ? this.states(f) + (f.lost ?? '') + (burnt ? ' burnt' : '') : '', other = f !== this.frame, changed = key !== this.shown, last = hurt ? f.marks.at(-1) : undefined;
    this.frame = f;
    if (f && !hurt) {
      KNOWN.set(f, { states: this.fresh, lost: null, mark: undefined });
      // While it still flies unharmed, a little is prepared with each picture, whatever the number of jets.
      const now = performance.now(); if (now - worked > 12 && !this.prepare(3)) worked = performance.now();
    }
    if (!changed && !other && last === this.last) { if (this.waiting) this.pierce(f); return false; }
    if (hurt) { this.prepare(); this.build(); }
    this.lost = hurt ? f.lost : null;
    if (changed || other) this.tear(hurt ? f : undefined, burnt);
    this.shown = key; this.last = last;
    if (changed || other) this.drop(f);
    if (hurt) this.scatter(f);
    if (this.inner) this.pierce(hurt ? f : undefined);
    return true;
  }

  /** What hung on a wing goes with it, and a dead engine has no flame. */
  private drop(f?: Airframe) {
    const { lost } = this, root = this.look.root[0];
    for (const m of this.hung) m.visible = !(lost === 'left' && m.position.x < -root || lost === 'right' && m.position.x > root);
    this.flame?.quench(lost === 'fuselage' ? [true, true] : [f?.state('engine') === 2, f?.state('engine2') === 2]);
  }
  /** Ribs, spars and what else lies below the skin. Made at the first hit. */
  private build() {
    if (this.inner) return;
    this.inner = this.look.bones();
    const near = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, vertexColors: true };
    this.holes = new THREE.InstancedMesh(hole(), new THREE.MeshLambertMaterial(near), MOST);
    this.burns = new THREE.InstancedMesh(soot(), new THREE.MeshBasicMaterial({ ...near, transparent: true, depthWrite: false }), MOST);
    for (const q of [this.holes, this.burns]) { q.count = 0; q.frustumCulled = false; }
    this.group.add(...this.inner.map(b => b.mesh), this.burns, this.holes);
  }

  private tear(f?: Airframe, burnt = false) {
    const { look, parts: names } = this, states = f ? this.states(f) : this.fresh, lost = f?.lost ?? null, now = this.as(states, lost), k: P = [1, 1, 1];
    for (const b of this.inner ?? []) b.mesh.visible = !!f && b.seen(now);
    if (!f || states === this.fresh) { this.meshes.forEach((m, k) => { m.geometry = this.clean[k]; }); return; }
    if (!this.worn.length) this.worn = this.skins.map((s, n) => {
      const g = new THREE.BufferGeometry(), at = this.meshes[n].position.toArray();
      g.setAttribute('position', new THREE.BufferAttribute(s.pos.map((v, c) => v - at[c % 3]), 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(s.col.slice(), 3));
      // As large as the whole jet, whatever is missing when it is first drawn.
      if (!this.clean[n].boundingSphere) this.clean[n].computeBoundingSphere(); g.boundingSphere = this.clean[n].boundingSphere!.clone();
      return g;
    });
    // Only what a changed part has to do with is worked out again: this happens in the middle of a fight.
    const known = KNOWN.get(f), was = this.drawn, before = known && this.as(known.states, known.lost), fresh = new Map<string, [mesh: number, triangle: number][]>(), skins = this.skins, tears = look.tears.filter(t => now.state(t.part) >= t.from);
    let changed = 0;
    names.forEach((_, n) => { if (states[n] !== was.states[n] || known && states[n] !== known.states[n]) changed |= 1 << n; });
    if (lost !== was.lost || known && lost !== known.lost) for (const p of [lost, was.lost, known?.lost]) if (p) changed |= 1 << names.indexOf(p);
    if (burnt !== !!was.burnt) changed = ~0;
    this.drawn = { states, lost, burnt };
    this.meshes.forEach((mesh, index) => {
      const { pos, nor, col, parts } = skins[index], g = this.worn[index], P = g.getAttribute('position') as THREE.BufferAttribute, C = g.getAttribute('color') as THREE.BufferAttribute, to = P.array as Float32Array, hue = C.array as Float32Array, at = mesh.position;
      let touched = false;
      for (let t = 0; t < parts.length; t++) {
        if (!(parts[t] & changed)) continue;
        touched = true;
        const i = t * 9, x = (pos[i] + pos[i + 3] + pos[i + 6]) / 3, y = (pos[i + 1] + pos[i + 4] + pos[i + 7]) / 3, z = (pos[i + 2] + pos[i + 5] + pos[i + 8]) / 3;
        if (look.torn(x, y, z, now)) {
          if (before && !look.torn(x, y, z, before)) { const n = look.piece(x, y, z, now), l = fresh.get(n); if (l) l.push([index, t]); else fresh.set(n, [[index, t]]); }
          for (let c = i; c < i + 9; c += 3) { to[c] = x - at.x; to[c + 1] = y - at.y; to[c + 2] = z - at.z; }
          continue;
        }
        if (burnt) { for (let c = i; c < i + 9; c += 3) for (let q = 0; q < 3; q++) { to[c + q] = pos[c + q] - at.getComponent(q); hue[c + q] = col[c + q]; } continue; }
        const wide = gash(tears, x, y, z, now);
        // Below the torn skin: frames across, a stringer here and there, and darkness between them. Bent bare metal along the edge.
        const below = wide > 0.2 ? ((z + 20) % 0.3 < 0.07 || (y + x * 0.7 + 20) % 0.34 < 0.05 ? TONE.primer : TONE.inside) : wide > 0.05 ? TONE.bare : null;
        for (let c = i; c < i + 9; c += 3) {
          const X = pos[c], Y = pos[c + 1], Z = pos[c + 2], w = gash(tears, X, Y, Z, now), push = w <= 0 ? 0 : w < 0.1 ? 0.018 * w / 0.1 : 0.018 - (DEEP + 0.018) * clamp((w - 0.1) / 0.12);
          to[c] = X + nor[c] * push - at.x; to[c + 1] = Y + nor[c + 1] * push - at.y; to[c + 2] = Z + nor[c + 2] * push - at.z;
          if (below) { hue[c] = below[0]; hue[c + 1] = below[1]; hue[c + 2] = below[2]; continue; }
          dirt(look, tears, X, Y, Z, now, k);
          for (let q = 0; q < 3; q++) hue[c + q] = col[c + q] * k[q];
        }
      }
      if (touched) P.needsUpdate = C.needsUpdate = true;
      mesh.geometry = g;
    });
    for (const [name, list] of fresh) this.loosen(name, list);
  }

  /** These triangles of the whole jet as one piece, thrown clear of it. */
  private loosen(name: string, list: [mesh: number, triangle: number][]) {
    const pos: number[] = [], nor: number[] = [], col: number[] = [];
    const { skins } = this;
    // A flag that is not worn does not fall either.
    for (const [mesh, t] of list) { if (!this.meshes[mesh].visible) continue; const s = skins[mesh]; for (let c = t * 9; c < t * 9 + 9; c++) { pos.push(s.pos[c]); nor.push(s.nor[c]); col.push(s.col[c]); } }
    if (!pos.length) return;
    const box = new THREE.Box3().setFromArray(pos), mid = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
    if (size < 0.2) return;
    const g = new THREE.BufferGeometry(), odd = (k: number) => hash2(name.length * 17 + list.length, k * 11 + 60) - 0.5;
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.translate(-mid.x, -mid.y, -mid.z);
    this.shed.push({ at: mid, out: new THREE.Vector3(odd(1) * 4 + Math.sign(mid.x) * 2, 2 + odd(2) * 4, 6 + odd(3) * 5), size, mesh: new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })) });
  }
  private scraps(at: THREE.Vector3, n: number, spread: number, seed: number) {
    for (let k = 0; k < n; k++) {
      const r = (i: number) => hash2(seed + k * 17, i * 7 + 20) - 0.5;
      this.shed.push({ at: at.clone().add(new THREE.Vector3(r(1), r(2) * 0.4, r(3)).multiplyScalar(spread)), out: new THREE.Vector3(r(4) * 16, r(5) * 16, 4 + (r(6) + 0.5) * 12), size: 0.12 + 0.4 * (r(7) + 0.5) ** 2 });
    }
  }
  /** Scraps of skin for everything new since this jet was last drawn, by any model. */
  private scatter(f: Airframe) {
    const { stern, root } = this.look, known = KNOWN.get(f), states = this.states(f), mark = f.marks.at(-1);
    if (known) {
      if (mark !== known.mark) {
        const from = known.mark ? f.marks.lastIndexOf(known.mark) : -1;
        for (const m of f.marks.slice(from + 1).slice(-6)) this.scraps(new THREE.Vector3(m.at.x, m.at.y, -m.at.z), 2, 0.4, Math.round(m.at.x * 97 + m.at.z * 31) + 2000);
      }
      if (states !== known.states) this.look.plan.forEach((s, i) => { if (states[i] > known.states[i]) this.scraps(new THREE.Vector3(s.at[0], s.at[1], -s.at[2]), 7, s.r, i * 211 + 900); });
      if (f.lost && !known.lost) this.scraps(f.lost === 'fuselage' ? new THREE.Vector3(...stern) : new THREE.Vector3(f.lost === 'left' ? -root[0] : root[0], root[1], root[2]), 24, 2, 5100);
    }
    KNOWN.set(f, { states, lost: f.lost, mark });
  }

  /** Where a round went into the skin. Hits are judged generously, so one that only just missed is moved to the nearest metal. */
  private place(m: Mark) {
    let spot = PLACES.get(m);
    if (spot !== undefined) return spot;
    const body = new THREE.Mesh(this.clean[0], new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })), ray = new THREE.Raycaster(), at = new THREE.Vector3(m.at.x, m.at.y, -m.at.z), way = new THREE.Vector3(m.way.x, m.way.y, -m.way.z).normalize();
    spot = null;
    for (const w of [way, new THREE.Vector3(0, way.y > 0 ? 1 : -1, 0), new THREE.Vector3(at.x > 0 ? -1 : 1, 0, 0)]) {
      ray.set(at.clone().addScaledVector(w, -4), w); ray.far = 7;
      const hit = ray.intersectObject(body, false)[0]; if (!hit?.face) continue;
      const out = hit.face.normal.clone(); if (out.dot(w) > 0) out.negate();
      const side = new THREE.Vector3(out.y, out.z, out.x).cross(out).normalize(), over = side.clone().cross(out);
      const covers = (r: number) => [side, over].every(d => [-r, r].every(k => { ray.set(hit.point.clone().addScaledVector(d, k).addScaledVector(out, 0.3), out.clone().negate()); ray.far = 0.6; return ray.intersectObject(body, false).length > 0; }));
      if (!covers(0.1)) continue;
      spot = { at: hit.point.clone(), out, room: covers(0.28) }; break;
    }
    PLACES.set(m, spot);
    return spot;
  }
  private pierce(f?: Airframe) {
    const m = new THREE.Matrix4(), turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), ahead = new THREE.Vector3(0, 0, 1), size = new THREE.Vector3(), p = new THREE.Vector3();
    let n = 0, dark = 0, search = 1;
    this.waiting = false;
    for (const k of f?.marks ?? []) {
      if (n >= MOST) break;
      if (!PLACES.has(k) && search-- <= 0) { this.waiting = true; continue; }
      const s = this.place(k);
      if (!s || this.look.torn(s.at.x, s.at.y, s.at.z, f!) || gash(this.look.tears, s.at.x, s.at.y, s.at.z, f!) > 0) continue;
      const odd = hash2(Math.round(k.at.x * 50) + 5000, Math.round(k.at.z * 50) + 5000), r = 0.045 + 0.05 * odd;
      turn.setFromUnitVectors(ahead, s.out).multiply(spin.setFromAxisAngle(ahead, odd * 40));
      m.compose(p.copy(s.at).addScaledVector(s.out, 0.02), turn, size.setScalar(r)); if (s.room) this.burns.setMatrixAt(dark++, m);
      m.compose(p.copy(s.at).addScaledVector(s.out, 0.014), turn, size); this.holes.setMatrixAt(n++, m);
    }
    this.holes.count = n; this.burns.count = dark;
    this.holes.instanceMatrix.needsUpdate = this.burns.instanceMatrix.needsUpdate = true;
  }
}
