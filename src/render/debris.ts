import * as THREE from 'three';
import type { Vec3 } from '../sim/math';
import { groundHeight, hash2 } from '../sim/terrain';
import { solid } from './light';
import { Shape } from './shape';

/** Something that has just come off an aircraft, in the axes of its model. With a `mesh` it is a real piece of it, which lies around its own middle; without one it is a scrap of skin. */
export interface Shed { at: THREE.Vector3; /** The way it is thrown, in metres a second. */ out: THREE.Vector3; size: number; mesh?: THREE.Mesh }
interface Piece { born: number; pos: Vec3; vel: Vec3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number; slow: number; size: number; /** How narrow a scrap is. */ thin: number; tone: number; mesh?: THREE.Mesh }

const G = 9.81;
/** Scraps drawn at most, and seconds after which scraps and pieces are gone. Whole pieces are few and fall for longer. */
const MOST = 320, LIFE = { scrap: 5, piece: 25 };
/** Bare metal outside, green primer inside. */
const TONES = [0xb4bbc0, 0x8f979d, 0x6a6f55, 0x3a3d3e].map(c => new THREE.Color(c));

/** Pieces of aircraft in the air. The wind of flight stops small ones at once, while a wing goes on for a long way. */
export class Debris {
  readonly group = new THREE.Group();
  private scraps: THREE.InstancedMesh;
  private list: Piece[] = [];
  /** Where each aircraft was last, for its speed. */
  private last = new Map<string, { pos: Vec3; time: number; vel: Vec3 }>();
  private n = 0;
  private now = 0;

  constructor() {
    const s = new Shape(), ring = [[-0.62, -0.2], [-0.2, -0.16], [-0.05, -0.46], [0.24, -0.2], [0.7, -0.3], [0.42, 0.02], [0.5, 0.36], [0.08, 0.18], [-0.3, 0.42], [-0.34, 0.1]];
    // Bent a little, so that it glints as it turns
    ring.forEach(([x, y], i) => { const [X, Y] = ring[(i + 1) % ring.length]; s.tri([0, 0, 0.08], [x, y, x * x * 0.4], [X, Y, X * X * 0.4], 0xffffff); });
    this.scraps = new THREE.InstancedMesh(s.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MOST);
    this.scraps.count = 0; this.scraps.frustumCulled = false; this.scraps.setColorAt(0, TONES[0]);
    this.group.add(solid(this.scraps, false, false));
  }

  /** Follow this aircraft, and take over what has come off it. */
  take(key: string, pos: Vec3, att: THREE.Quaternion, shed: Shed[], time: number) {
    const was = this.last.get(key), dt = was ? time - was.time : 0;
    // Its own speed goes with every piece.
    const vel = was && dt > 0 && dt < 0.5 ? { x: (pos.x - was.pos.x) / dt, y: (pos.y - was.pos.y) / dt, z: (pos.z - was.pos.z) / dt } : was && dt === 0 ? was.vel : { x: 0, y: 0, z: 0 };
    this.last.set(key, { pos: { ...pos }, time, vel });
    for (const s of shed.splice(0)) {
      const k = this.n++, odd = (i: number) => hash2(k * 7 + 300, i * 13 + 40), at = s.at.clone().applyQuaternion(att), out = s.out.clone().applyQuaternion(att), large = !!s.mesh;
      this.list.push({
        born: time, pos: { x: pos.x + at.x, y: pos.y + at.y, z: pos.z + at.z }, vel: { x: vel.x + out.x, y: vel.y + out.y, z: vel.z + out.z }, turn: large ? att.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(odd(1) * 6, odd(2) * 6, odd(3) * 6)),
        axis: new THREE.Vector3(odd(4) - 0.5, odd(5) - 0.5, odd(6) - 0.5).normalize(), spin: (large ? 5 / Math.max(1, s.size * 0.7) : 9 + 14 * odd(7)) * (odd(8) < 0.5 ? -1 : 1), slow: large ? Math.max(0.12, 0.75 / Math.max(1, s.size * 0.6)) : 0.9 + 0.7 * odd(9), size: s.size, thin: 0.35 + 0.75 * odd(11), tone: Math.floor(odd(10) * TONES.length), mesh: s.mesh,
      });
      if (s.mesh) this.group.add(solid(s.mesh, false, false));
    }
  }

  update(time: number, eye: THREE.Vector3) {
    // Another flight, or a replay: nothing of the old one is left.
    if (time < this.now) { for (const p of this.list) this.drop(p); this.list = []; this.last.clear(); }
    this.now = time;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), fresh = this.list.filter(p => !p.mesh).slice(-MOST);
    let n = 0;
    const place = (p: Piece) => {
      const t = time - p.born, f = (1 - Math.exp(-p.slow * t)) / p.slow;
      at.set(p.pos.x + p.vel.x * f, p.pos.y + p.vel.y * f - G / p.slow * (t - f), p.pos.z + p.vel.z * f);
      q.setFromAxisAngle(p.axis, p.spin * t).multiply(p.turn);
    };
    this.list = this.list.filter(p => {
      const old = time - p.born > (p.mesh ? LIFE.piece : LIFE.scrap);
      if (!old) place(p);
      if (old || at.y < groundHeight(at.x, at.z)) { this.drop(p); return false; }
      p.mesh?.position.copy(at).sub(eye); p.mesh?.quaternion.copy(q);
      return true;
    });
    for (const p of fresh) {
      if (time - p.born > LIFE.scrap) continue;
      place(p);
      this.scraps.setMatrixAt(n, m.compose(at.sub(eye), q, size.set(p.size, p.size * p.thin, p.size))); this.scraps.setColorAt(n++, TONES[p.tone]);
    }
    this.scraps.count = n;
    if (n) { this.scraps.instanceMatrix.needsUpdate = true; if (this.scraps.instanceColor) this.scraps.instanceColor.needsUpdate = true; }
    for (const [key, l] of this.last) if (time - l.time > 5) this.last.delete(key);
  }
  /** Pieces in the air now: large ones and scraps. */
  get count() { const large = this.list.filter(p => p.mesh).length; return { large, small: this.list.length - large }; }
  private drop(p: Piece) { if (p.mesh) { this.group.remove(p.mesh); p.mesh.geometry.dispose(); } }
}
