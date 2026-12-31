import * as THREE from 'three';
import { type Bone, BONES, Body, REST, type Trigger, bend, handles, joints, pose } from '../cockpit/body';
import PILOT from '../cockpit/pilot.json';
import { type Vec3, v3 } from '../sim/math';
import { own } from './release';

/** The floor, below the eyes of somebody who stands. */
export const FLOOR = -1.62;
/** Where the right hand holds the handle: like the stick in the jet, only higher up. It is turned a little to the left, so that the mug stands before the chest. */
const HOLD = { at: [0.105, -0.63, -0.265], turn: 0.3 } as const;
/** The mug, seen from the line the fist closes round: its middle, its foot, how wide and how high it is. */
export const CUP = { x: -0.064, z: -0.061, y: 0.182, r: 0.041, high: 0.094 };
/** How far the finger that otherwise lies on the trigger closes round the handle, in radians. */
const CLOSE = 0.35;
/** The pedal the boots were modelled on leans by this much; on a floor they are flat. */
const FLAT = -PILOT.pedal.tilt;

const vec = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z), one = new THREE.Vector3(1, 1, 1);
/** Where the handle of the mug is, in metres from the eye. */
export const handle = () => new THREE.Matrix4().compose(new THREE.Vector3(...HOLD.at), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), HOLD.turn), one);
/** The joints of a pilot who stands at ease: the right arm holds a mug, the left one hangs. Left first, then right. */
export function standing() {
  const side = (p: number[], s: number) => v3(p[0] * s, p[1], p[2]);
  const leg = (s: number) => { const root = side(PILOT.hip, s), end = v3(s * 0.12, FLOOR + 0.125, 0.1); return [root, bend(root, end, PILOT.thigh, PILOT.shin, v3(s * 0.2, 0, -1)), end] as [Vec3, Vec3, Vec3]; };
  const w = new THREE.Vector3(...PILOT.onStick as [number, number, number]).applyMatrix4(handle()), right = side(PILOT.shoulder, 1), left = side(PILOT.shoulder, -1), hand = v3(w.x, w.y, w.z), low = v3(-0.265, -0.8, 0.02);
  return { arms: [[left, bend(left, low, PILOT.upper, PILOT.fore, v3(-0.35, 0, 1)), low], [right, bend(right, hand, PILOT.upper, PILOT.fore, v3(0.55, -1, 0.5)), hand]] as [[Vec3, Vec3, Vec3], [Vec3, Vec3, Vec3]], legs: [leg(-1), leg(1)] as [[Vec3, Vec3, Vec3], [Vec3, Vec3, Vec3]] };
}
/** Where every bone of the seated model goes when it stands. */
export function stand(t: Trigger): Record<Bone, THREE.Matrix4> {
  const rest = joints(REST), now = standing(), seated = pose(REST, 0, t), into = Object.fromEntries(BONES.map(b => [b, new THREE.Matrix4()])) as Record<Bone, THREE.Matrix4>;
  const bone = (name: Bone, [from, to]: Vec3[], [a, b]: Vec3[]) => into[name].compose(vec(from), new THREE.Quaternion().setFromUnitVectors(vec(b).sub(vec(a)).normalize(), vec(to).sub(vec(from)).normalize()), one);
  (['L', 'R'] as const).forEach((s, i) => {
    const arm = now.arms[i], leg = now.legs[i], ra = rest.arms[i], rl = rest.legs[i], f = leg[2];
    bone(`upper${s}`, arm, ra); bone(`fore${s}`, arm.slice(1), ra.slice(1)); bone(`thigh${s}`, leg, rl); bone(`shin${s}`, leg.slice(1), rl.slice(1));
    into[`foot${s}`].makeRotationFromEuler(new THREE.Euler(FLAT, i ? -0.16 : 0.16, 0, 'YXZ')).setPosition(f.x, f.y, f.z);
  });
  // The left hand stays in line with its forearm. The right one holds the handle as it holds the stick.
  into.handL.copy(into.foreL).multiply(seated.foreL.clone().invert()).multiply(seated.handL);
  const grip = handle(), still = handles(REST).stick, { x, y, z } = t.at; into.handR.copy(grip);
  into.trigger.copy(grip).multiply(still.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationAxis(t.axis, CLOSE)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)).multiply(still);
  return into;
}

/** What is printed on the mug, on the side towards whoever drinks from it. */
function print() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1024, height: 256 }), c = canvas.getContext('2d')!;
  c.fillStyle = '#b3261c'; c.fillRect(0, 0, 1024, 256); c.fillStyle = '#f2efe4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 92px Arial, Helvetica, sans-serif';
  c.fillText('REMOVE', 512, 78); c.fillText('BEFORE FLIGHT', 512, 180);
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
}
/** An enamel mug, with its foot at 0. `towards` is the direction of its handle and `face` that of its print, both as turns about the upright axis. */
function mug(towards: number, face: number) {
  const g = new THREE.Group(), { r, high } = CUP, add = (geometry: THREE.BufferGeometry, m: THREE.MeshStandardMaterial) => { const q = new THREE.Mesh(geometry, m); q.castShadow = q.receiveShadow = true; g.add(q); return q; };
  const enamel = new THREE.MeshStandardMaterial({ color: 0xdedbcf, roughness: 0.28 }), rim = new THREE.MeshStandardMaterial({ color: 0x27364a, roughness: 0.3 });
  add(new THREE.LatheGeometry([[0, 0], [r - 0.004, 0], [r - 0.001, 0.003], [r, 0.008], [r, high - 0.004], [r - 0.003, high - 0.004], [r - 0.003, 0.004], [0, 0.004]].map(p => new THREE.Vector2(...p as [number, number])), 48), enamel);
  add(new THREE.TorusGeometry(r - 0.0012, 0.0022, 10, 48).rotateX(Math.PI / 2).translate(0, high - 0.003, 0), rim);
  add(new THREE.CircleGeometry(r - 0.003, 40).rotateX(-Math.PI / 2).translate(0, high - 0.017, 0), new THREE.MeshStandardMaterial({ color: 0x1d0f08, roughness: 0.06 }));
  const wide = 2.1; add(new THREE.CylinderGeometry(r + 0.0004, r + 0.0004, 0.05, 40, 1, true, -wide / 2, wide).rotateY(face).translate(0, high * 0.53, 0), new THREE.MeshStandardMaterial({ map: print(), roughness: 0.32 }));
  const far = Math.hypot(CUP.x, CUP.z), line = new THREE.CatmullRomCurve3([[r - 0.002, 0.079], [far - 0.012, 0.083], [far, 0.07], [far, 0.03], [far - 0.012, 0.017], [r - 0.002, 0.021]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
  add(new THREE.TubeGeometry(line, 40, 0.0048, 10).rotateY(towards), rim);
  return g;
}

/**
 * The pilot's own body, standing with a mug of coffee: what you find when you look down at the window of the ready room.
 * Nobody tells you. The origin is the eye.
 */
export class Coffee {
  readonly group = new THREE.Group();
  private body = new Body(m => m, stand);
  private steam: THREE.Sprite[] = [];
  private top = new THREE.Vector3(CUP.x, CUP.y + CUP.high - 0.01, CUP.z).applyMatrix4(handle());

  constructor(puff: THREE.Texture) {
    const hold = new THREE.Group(), cup = mug(Math.atan2(CUP.z, -CUP.x), Math.atan2(-this.top.x, -this.top.z) - HOLD.turn); cup.position.set(CUP.x, CUP.y, CUP.z); hold.add(cup); hold.applyMatrix4(handle());
    // Nobody sees his own head, but the lamps do.
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); skull.position.z = 0.1; skull.castShadow = true;
    this.group.add(this.body.group, hold, skull);
    for (let k = 0; k < 4; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false })); this.steam.push(s); this.group.add(s); }
  }
  /** The model has arrived. */
  get here() { return this.body.group.children.length > 0; }
  update(clock: number) {
    this.steam.forEach((s, k) => { const q = (clock * 0.2 + k / 4) % 1; s.position.copy(this.top); s.position.x += 0.012 * Math.sin(q * 6 + k * 2); s.position.y += q * 0.16; s.scale.setScalar(0.03 + q * 0.07); s.material.opacity = 0.3 * Math.sin(q * Math.PI); });
  }
}
