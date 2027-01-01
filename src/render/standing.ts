import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import type { Shed } from './debris';
import type { JetDamage } from './jetDamage';
import { type P, Shape } from './shape';

const TYRE = 0x1c1d1f, HUB = 0x9aa0a2, STEEL = 0x8b9195, DOOR = 0x9fb3bc;
interface Leg { x: number; z: number; /** Where the leg leaves the body. */ top: number; r: number; /** Two wheels side by side, this far from the leg. */ twin?: number; /** Two wheels one behind the other, this far from the leg. */ tandem?: number }
/** Wheels, legs and doors of a parked jet. `y`: the ground below its middle. */
export function landingGear({ y, nose, main }: { y: number; nose: Leg; main: Leg }) {
  const b = new Shape();
  const wheel = (x: number, z: number, r: number, w: number) => { b.drum('x', [x, y + r, z], -w / 2, w / 2, r, TYRE, 18); b.drum('x', [x, y + r, z], -w / 2 - 0.01, w / 2 + 0.01, r * 0.5, HUB, 12); };
  const leg = (l: Leg, s: number) => {
    const x = s * l.x, from: P = [x, l.top, l.z], foot: P = [x, y + l.r, l.z];
    b.rod(from, foot, 0.09, STEEL, 8, 0.07);
    b.rod([x, l.top, l.z + 0.9], [x, (l.top + y + l.r) / 2, l.z], 0.045, STEEL, 6);
    const w = l.r * 0.55;
    if (l.tandem) { b.rod([x, y + l.r, l.z - l.tandem], [x, y + l.r, l.z + l.tandem], 0.07, STEEL, 6); for (const e of [-1, 1]) wheel(x + s * w * 0.8, l.z + e * l.tandem, l.r, w); }
    else if (l.twin) for (const e of [-1, 1]) wheel(x + e * l.twin, l.z, l.r, w);
    else wheel(x + (s ? s * w * 0.7 : 0), l.z, l.r, w);
    // The door beside the leg
    const o = s ? s * 0.35 : 0.3, h = (l.top - y) * 0.45;
    for (const e of s ? [1] : [-1, 1]) b.quad([x + o * e, l.top, l.z - 0.6], [x + o * e, l.top, l.z + 0.6], [x + o * e * 1.4, l.top - h, l.z + 0.5], [x + o * e * 1.4, l.top - h, l.z - 0.5], DOOR);
  };
  leg({ ...nose, x: 0 }, 0);
  for (const s of [-1, 1]) leg(main, s);
  return b;
}
/** Show a parked jet on its wheels, or what a fire has left of it: black, collapsed and lying on the ground. `low`: how far its body lies below its middle once the wheels are gone. */
export function settle(body: THREE.Object3D, gear: THREE.Object3D | null, parked: boolean, dead: boolean, low: number, ground = 2.4) {
  const burnt = dead && parked;
  if (gear) gear.visible = parked && !dead;
  if (body.userData.burnt === burnt) return;
  body.userData.burnt = burnt;
  body.scale.y = burnt ? 0.6 : 1;
  body.position.y = burnt ? low * 0.6 - ground : 0;
  body.rotation.z = burnt ? 0.05 : 0;
  body.traverse(c => { const m = (c as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; m?.color?.setHex(burnt ? 0x2b2724 : 0xffffff); });
}

const NONE: Shed[] = [];
/** A jet that may fly, or stand on an airfield. */
export class Standing {
  readonly group = new THREE.Group();
  /** The jet itself with its damage, without its wheels and its load. A fire crushes all of this together. */
  protected readonly hull = new THREE.Group();
  protected readonly body: THREE.Mesh;
  protected damage?: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed(): Shed[] { return this.damage?.shed ?? NONE; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe, burnt = false) { this.damage?.show(f, burnt); }
  private readonly gear: THREE.Mesh | null;
  constructor(shape: Shape, gear: Shape | null, private low: number) {
    this.body = shape.mesh();
    this.gear = gear && gear.mesh();
    if (this.gear) this.gear.visible = false;
    this.hull.add(this.body);
    this.group.add(this.hull, ...(this.gear ? [this.gear] : []));
  }
  update(_time: number, dead = false, _still = false, _empty = false, wheels = false) { settle(this.hull, this.gear, wheels || !this.gear, dead, this.low); }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
