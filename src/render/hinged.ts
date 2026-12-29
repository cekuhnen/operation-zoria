import * as THREE from 'three';
import { type P, Shape } from './shape';

/** A panel that turns about the line from one hinge point to another. */
export class Hinged {
  readonly mesh: THREE.Mesh;
  private axis: THREE.Vector3;
  constructor(from: P, to: P, build: (s: Shape) => void) {
    const s = new Shape();
    build(s);
    this.mesh = s.mesh();
    this.mesh.geometry.translate(-from[0], -from[1], -from[2]);
    this.mesh.position.set(...from);
    this.axis = new THREE.Vector3(...to).sub(this.mesh.position).normalize();
  }
  turn(angle: number) { this.mesh.quaternion.setFromAxisAngle(this.axis, angle); }
}
export type Pair = [left: Hinged, right: Hinged];

type Build = (q: Shape, p: (x: number, y: number, z: number) => P) => void;
/** The same panel on both sides. Every hinge runs from left to right, so the same sign means the same direction on both. */
export function both(a: P, c: P, build: Build): Pair {
  const side = (s: -1 | 1) => {
    const p = (x: number, y: number, z: number): P => [s * x, y, z], ends: [P, P] = [p(...a), p(...c)];
    return new Hinged(...(s > 0 ? ends : [ends[1], ends[0]]) as [P, P], q => build(q, p));
  };
  return [side(-1), side(1)];
}
