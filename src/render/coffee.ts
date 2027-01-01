import * as THREE from 'three';
import { type Bone, BONES, Body, REST, bend, fetchModel, joints, pose } from '../cockpit/body';
import PILOT from '../cockpit/pilot.json';
import { type Vec3, v3 } from '../sim/math';
import MUG from './mug.json';
import { own } from './release';

/** The floor, below the eyes of somebody who stands. */
export const FLOOR = -1.6;
/** The boots were modelled on a pedal. Turned by this much their soles are flat on the floor. */
const FLAT = -0.85;

type P = [number, number, number];
const vec = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z), one = new THREE.Vector3(1, 1, 1);
/** The middle of the mug, seen from the upright bar of its handle. */
export const MIDDLE = -MUG.gap - MUG.radius;
/** Where the handle of the mug is, in metres from the eye. The mug's own frame: the bar of its handle at zero, the mug towards -z. */
export const handle = () => new THREE.Matrix4().compose(new THREE.Vector3(...MUG.at as P), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), MUG.turn), one);
/** The joints of a pilot who stands at ease: the right arm holds a mug, the left one hangs. Left first, then right. */
export function standing() {
  const side = (p: number[], s: number) => v3(p[0] * s, p[1], p[2]);
  const leg = (s: number) => { const root = side(PILOT.hip, s), end = v3(s * 0.12, FLOOR + 0.0964, 0.1); return [root, bend(root, end, PILOT.thigh, PILOT.shin, v3(s * 0.2, 0, -1)), end] as [Vec3, Vec3, Vec3]; };
  const w = new THREE.Vector3(...MUG.wrist as P).applyMatrix4(handle()), right = side(PILOT.shoulder, 1), left = side(PILOT.shoulder, -1), hand = v3(w.x, w.y, w.z), low = v3(-0.265, -0.8, 0.02);
  return { arms: [[left, bend(left, low, PILOT.upper, PILOT.fore, v3(-0.35, 0, 1)), low], [right, bend(right, hand, PILOT.upper, PILOT.fore, v3(MUG.elbow[0], MUG.elbow[1], MUG.elbow[2])), hand]] as [[Vec3, Vec3, Vec3], [Vec3, Vec3, Vec3]], legs: [leg(-1), leg(1)] as [[Vec3, Vec3, Vec3], [Vec3, Vec3, Vec3]] };
}
/** Where every bone of the seated model goes when it stands. Its right hand, closed round the stick, is not shown. */
export function stand(): Record<Bone, THREE.Matrix4> {
  const rest = joints(REST), now = standing(), seated = pose(REST, 0, { at: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0) }), into = Object.fromEntries(BONES.map(b => [b, new THREE.Matrix4()])) as Record<Bone, THREE.Matrix4>;
  const bone = (name: Bone, [from, to]: Vec3[], [a, b]: Vec3[]) => into[name].compose(vec(from), new THREE.Quaternion().setFromUnitVectors(vec(b).sub(vec(a)).normalize(), vec(to).sub(vec(from)).normalize()), one);
  (['L', 'R'] as const).forEach((s, i) => {
    const arm = now.arms[i], leg = now.legs[i], ra = rest.arms[i], rl = rest.legs[i], f = leg[2];
    bone(`upper${s}`, arm, ra); bone(`fore${s}`, arm.slice(1), ra.slice(1)); bone(`thigh${s}`, leg, rl); bone(`shin${s}`, leg.slice(1), rl.slice(1));
    into[`foot${s}`].makeRotationFromEuler(new THREE.Euler(FLAT, i ? -0.16 : 0.16, 0, 'YXZ')).setPosition(f.x, f.y, f.z);
  });
  // The hands stay in line with their forearms.
  for (const q of ['L', 'R'] as const) into[`hand${q}`].copy(into[`fore${q}`]).multiply(seated[`fore${q}`].clone().invert()).multiply(seated[`hand${q}`]);
  into.trigger.copy(into.handR);
  return into;
}

/** What is printed on the mug, on the side towards whoever drinks from it. */
function print() {
  const canvas = Object.assign(document.createElement('canvas'), { width: 768, height: 768 }), c = canvas.getContext('2d')!;
  c.fillStyle = '#b3261c'; c.fillRect(0, 0, 768, 768); c.fillStyle = '#f2efe4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 176px Arial, Helvetica, sans-serif';
  ['REMOVE', 'BEFORE', 'FLIGHT'].forEach((t, i) => c.fillText(t, 384, 164 + i * 224, 690));
  const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return map;
}
/** The middle line of the handle, from the mug and back to it. tools/pilot closes the hand round the same line. */
export function handleLine() {
  const { arm: a, corner: c, gap } = MUG, bow = Array.from({ length: 5 }, (_, i) => { const q = Math.PI / 2 * (1 - i / 4); return new THREE.Vector3(0, a - c + c * Math.sin(q), c * Math.cos(q) - c); });
  const upper = [new THREE.Vector3(0, a, -gap - 0.003), ...bow], path = new THREE.CurvePath<THREE.Vector3>(), all = [...upper, ...upper.map(p => p.clone().setY(-p.y)).reverse()];
  all.slice(1).forEach((p, i) => path.add(new THREE.LineCurve3(all[i], p)));
  return path;
}
/** An enamel mug, large enough for a gloved hand, in its own frame. `face`: the side its print is on, as a turn about the upright axis. */
function mug(face: number) {
  const g = new THREE.Group(), r = MUG.radius, high = MUG.half * 2, low = -MUG.half, add = (geometry: THREE.BufferGeometry, m: THREE.MeshStandardMaterial) => { const q = new THREE.Mesh(geometry, m); q.castShadow = q.receiveShadow = true; g.add(q); };
  const enamel = new THREE.MeshStandardMaterial({ color: 0xdedbcf, roughness: 0.28 }), rim = new THREE.MeshStandardMaterial({ color: 0x27364a, roughness: 0.3 }), put = (q: THREE.BufferGeometry, y: number) => q.translate(0, low + y, MIDDLE);
  add(put(new THREE.LatheGeometry([[0, 0], [r - 0.004, 0], [r - 0.001, 0.003], [r, 0.008], [r, high - 0.004], [r - 0.003, high - 0.004], [r - 0.003, 0.004], [0, 0.004]].map(p => new THREE.Vector2(...p as [number, number])), 48), 0), enamel);
  add(put(new THREE.TorusGeometry(r - 0.0012, 0.0022, 10, 48).rotateX(Math.PI / 2), high - 0.003), rim);
  add(put(new THREE.CircleGeometry(r - 0.003, 40).rotateX(-Math.PI / 2), high - 0.017), new THREE.MeshStandardMaterial({ color: 0x1d0f08, roughness: 0.06 }));
  const wide = 1.15; add(put(new THREE.CylinderGeometry(r + 0.0004, r + 0.0004, 0.06, 40, 1, true, -wide / 2, wide).rotateY(face), high * 0.47), new THREE.MeshStandardMaterial({ map: print(), roughness: 0.32 }));
  add(new THREE.TubeGeometry(handleLine(), 90, MUG.bar, 12), rim);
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
  private hand = new THREE.Group();
  private top = new THREE.Vector3(0, MUG.half - 0.01, MIDDLE).applyMatrix4(handle());

  constructor(puff: THREE.Texture) {
    // The print looks at whoever drinks, but past the hand.
    const cup = mug(Math.atan2(-this.top.x, -this.top.z) - MUG.turn - 0.35); cup.applyMatrix4(handle()); void this.grip().catch(e => console.warn('The hand with the mug could not be loaded', e));
    // Nobody sees their own head, but the lamps do.
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); skull.position.z = 0.1; skull.castShadow = true;
    this.group.add(this.body.group, cup, this.hand, skull);
    for (let k = 0; k < 4; k++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false })); this.steam.push(s); this.group.add(s); }
  }
  /** The right hand is a model of its own, made round the handle of this mug in this very place. */
  private async grip() { const { g, material } = await fetchModel(`${import.meta.env.BASE_URL}pilot/`, 'mug.bin', 'mug-'), m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; this.hand.add(m); }
  /** Both models have arrived. */
  get here() { return this.body.group.children.length > 0 && this.hand.children.length > 0; }
  update(clock: number) {
    this.steam.forEach((s, k) => { const q = (clock * 0.2 + k / 4) % 1; s.position.copy(this.top); s.position.x += 0.012 * Math.sin(q * 6 + k * 2); s.position.y += q * 0.16; s.scale.setScalar(0.03 + q * 0.07); s.material.opacity = 0.3 * Math.sin(q * Math.PI); });
  }
}
