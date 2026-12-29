import * as THREE from 'three';
import { turned } from '../sim/solid';
import { type Building, SUNK, badly } from '../sim/structures';
import { hash2 } from '../sim/terrain';
import type { Hole } from '../sim/weapons';

const MOST = 256;
/** What rounds leave in walls: a dark hole with chipped edges. */
export class Holes {
  readonly mesh: THREE.InstancedMesh;
  private last: Hole | undefined;
  private count = -1;
  private origin = { x: 0, y: 0, z: 0 };
  constructor() {
    const pos: number[] = [], col: number[] = [], n = 11, dark = [0.012, 0.01, 0.009], soot = [0.05, 0.045, 0.04], chip = [0.36, 0.33, 0.28];
    const p = (i: number, r: number) => { const a = (i % n) / n * Math.PI * 2, k = r * (0.72 + 0.5 * hash2(i % n, Math.round(r * 10))); return [Math.cos(a) * k, Math.sin(a) * k, 0]; };
    const tri = (...c: [number[], number[]][]) => { for (const [q, hue] of c) { pos.push(...q); col.push(...hue); } };
    for (let i = 0; i < n; i++) {
      tri([[0, 0, 0], dark], [p(i, 0.5), dark], [p(i + 1, 0.5), dark]);
      tri([p(i, 0.5), soot], [p(i, 1), chip], [p(i + 1, 1), chip]); tri([p(i, 0.5), soot], [p(i + 1, 1), chip], [p(i + 1, 0.5), soot]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => i % 3 === 2 ? 1 : 0), 3));
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MOST);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  update(holes: readonly Hole[], eye: THREE.Vector3) {
    const last = holes.at(-1);
    if (last !== this.last || holes.length !== this.count) {
      this.last = last; this.count = holes.length;
      if (last) this.origin = last.pos;
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1), way = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
      holes.slice(-MOST).forEach((h, i) => {
        way.set(h.normal.x, h.normal.y, h.normal.z); q.setFromUnitVectors(z, way);
        at.set(h.pos.x - this.origin.x, h.pos.y - this.origin.y, h.pos.z - this.origin.z).addScaledVector(way, 0.09);
        this.mesh.setMatrixAt(i, m.compose(at, q, size.setScalar(h.size)));
      });
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.count = Math.min(MOST, holes.length);
    }
    this.mesh.position.set(this.origin.x - eye.x, this.origin.y - eye.y, this.origin.z - eye.z);
  }
}

/** One mesh with many buildings in it, and where its own zero lies in the world. */
interface Block { mesh: THREE.Mesh; at: { x: number; y: number; z: number }; /** How far the mesh itself is turned. */ turn?: number }
/** Changes buildings that are part of one large mesh: badly damaged ones are blackened, ruined ones have fallen in. */
export class Ruins {
  /** How each building is drawn now, for the list of this mission. */
  private drawn = new Map<number, 1 | 2>();
  private list: readonly Building[] | null = null;
  private whole = new Map<THREE.Mesh, { pos: Float32Array; col: Float32Array }>();

  /** `town` finds the meshes that a building of the detailed town is part of. */
  update(list: readonly Building[], blocks: Block[], town: (b: Building) => Block[]) {
    // Another flight, or no mission: everything stands again.
    if (list !== this.list) {
      this.list = list; this.drawn.clear();
      for (const [mesh, o] of this.whole) { const { position: p, color: c } = mesh.geometry.attributes; (p.array as Float32Array).set(o.pos); (c.array as Float32Array).set(o.col); p.needsUpdate = c.needsUpdate = true; }
      this.whole.clear();
    }
    for (const b of list) {
      const now = b.since !== null ? 2 : badly(b) ? 1 : 0;
      if (!now || this.drawn.get(b.id) === now) continue;
      this.drawn.set(b.id, now);
      // Plain houses are copies of one shape, and jets are models of their own.
      if (b.home !== undefined ? b.home >= 0 : b.jet !== undefined) continue;
      for (const k of b.home !== undefined ? town(b) : blocks) this.spoil(b, now, k);
    }
  }
  private spoil(b: Building, state: 1 | 2, { mesh, at, turn = 0 }: Block) {
    const o = turned({ x: b.pos.x - at.x, y: 0, z: b.pos.z - at.z }, -turn), x = o.x, y = b.pos.y - at.y, z = -o.z, heading = b.heading + turn;
    // A lorry is crushed less wildly than a hangar, and what stands close to a house is not part of it.
    const small = b.bang !== undefined, room = small ? 0.4 : b.home !== undefined ? 0.25 : 1.4, foot = small ? 0.25 : 0.9, wild = small ? 0.3 : 1.6,  size = Math.max(...b.blocks.map(q => Math.hypot(q.at[0], q.at[2]) + Math.hypot(q.half[0], q.half[2]))) + 2;
    const { position: p, color: c } = mesh.geometry.attributes, pos = p.array as Float32Array, col = c.array as Float32Array;
    let old = this.whole.get(mesh), changed = false;
    for (let i = 0; i < pos.length; i += 3) {
      if (Math.abs(pos[i] - x) > size || Math.abs(pos[i + 2] - z) > size) continue;
      if (!old) this.whole.set(mesh, old = { pos: pos.slice(), col: col.slice() });
      const X = old.pos[i], Y = old.pos[i + 1], Z = old.pos[i + 2], up = Y - y, q = turned({ x: X - x, y: 0, z: Z - z }, heading);
      // Pavement and grass around it stay as they are.
      if (up < foot || !b.blocks.some(({ at: a, half: h }) => Math.abs(q.x - a[0]) < h[0] + room && Math.abs(q.z - a[2]) < h[2] + room)) continue;
      const odd = hash2(Math.round(X * 3), Math.round(Z * 3 + Y * 5)), soot = state === 2 ? 0.16 + 0.22 * odd : 0.4 + 0.45 * odd;
      for (let k = 0; k < 3; k++) col[i + k] = old.col[i + k] * soot;
      if (state === 2) { pos[i] = X + (odd - 0.5) * wild; pos[i + 1] = y + up * SUNK * (0.45 + 0.75 * odd); pos[i + 2] = Z + (hash2(Math.round(Z * 3), Math.round(X * 3)) - 0.5) * wild; }
      changed = true;
    }
    if (changed) p.needsUpdate = c.needsUpdate = true;
  }
}

/** What is left of plain houses: burnt walls of uneven height around a heap of rubble. */
export class Rubble {
  readonly mesh: THREE.InstancedMesh;
  private count = 0;
  private list: readonly Building[] | null = null;
  private origin = { x: 0, y: 0, z: 0 };
  constructor() {
    const pos: number[] = [], col: number[] = [], thick = 0.07, hue = new THREE.Color();
    const quad = (a: number[], b: number[], c: number[], d: number[], hex: number) => { hue.setHex(hex); for (const p of [a, b, c, a, c, d]) { pos.push(...p); col.push(hue.r, hue.g, hue.b); } };
    const n = 9, wall = (at: (u: number, up: number, inward: number) => number[], salt: number, gable: boolean) => {
      const top = (k: number) => 0.14 + 0.42 * hash2(k, salt) + (gable ? 0.45 * (1 - Math.abs(k / n * 2 - 1)) : 0);
      for (let k = 0; k < n; k++) {
        const u0 = k / n * 2 - 1, u1 = (k + 1) / n * 2 - 1, a = top(k), b = top(k + 1), c = [0x5a5049, 0x4a423c, 0x655a50][(k + salt) % 3];
        quad(at(u0, -0.4, 0), at(u1, -0.4, 0), at(u1, b, 0), at(u0, a, 0), c); quad(at(u0, -0.4, thick), at(u1, -0.4, thick), at(u1, b, thick), at(u0, a, thick), 0x2a2522); quad(at(u0, a, 0), at(u1, b, 0), at(u1, b, thick), at(u0, a, thick), 0x3a332e);
        if (hash2(k, salt + 7) > 0.55) quad(at(u0 + 0.05, 0.12, -0.012), at(u1 - 0.05, 0.12, -0.012), at(u1 - 0.05, Math.min(a, b) - 0.03, -0.012), at(u0 + 0.05, Math.min(a, b) - 0.03, -0.012), 0x171412);
      }
    };
    wall((u, y, i) => [1 - i, y, u], 1, false); wall((u, y, i) => [-1 + i, y, u], 2, false); wall((u, y, i) => [u, y, 1 - i], 3, true); wall((u, y, i) => [u, y, -1 + i], 4, true);
    const m = 8, heap = (i: number, j: number) => { const u = i / m * 2 - 1, v = j / m * 2 - 1; return [u * 0.94, 0.05 + 0.26 * hash2(i + 20, j) * (1.2 - 0.7 * Math.max(Math.abs(u), Math.abs(v))), v * 0.94]; };
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) quad(heap(i, j), heap(i, j + 1), heap(i + 1, j + 1), heap(i + 1, j), [0x453c36, 0x322c28, 0x5a4a40, 0x28231f][Math.floor(hash2(i, j + 40) * 4)]);
    // Charred beams that fell across it
    for (let k = 0; k < 6; k++) { const u = hash2(k, 50) * 1.4 - 0.7, v = -0.8 + k * 0.3, l = (hash2(k, 51) - 0.5) * 0.8, y = 0.2 + hash2(k, 52) * 0.35; for (const [a, b] of [[0, 0.05], [0.05, 0]]) quad([-0.85, 0.12, v + a], [u, y, v + l + a], [u, y + 0.04, v + l + b], [-0.85, 0.16, v + b], 0x14110f); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    this.mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true }), MOST);
    this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  update(list: readonly Building[], eye: THREE.Vector3) {
    const fallen = list.filter(b => b.home !== undefined && b.home >= 0 && b.since !== null);
    if (list !== this.list || fallen.length !== this.count) {
      this.list = list; this.count = fallen.length;
      const last = fallen.at(-1), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      if (last) this.origin = last.pos;
      fallen.slice(-MOST).forEach((b, i) => { const [w, h, d] = b.blocks[0].half; this.mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.pos.x - this.origin.x, b.pos.y - this.origin.y, b.pos.z - this.origin.z), q.setFromAxisAngle(up, -b.heading), new THREE.Vector3(w, h * 1.1, d))); });
      this.mesh.instanceMatrix.needsUpdate = true;
      this.mesh.count = Math.min(MOST, fallen.length);
    }
    this.mesh.position.set(this.origin.x - eye.x, this.origin.y - eye.y, this.origin.z - eye.z);
  }
}
