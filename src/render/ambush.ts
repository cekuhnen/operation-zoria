import * as THREE from 'three';
import { PARTS } from '../sim/border';
import { WARMTH, heated, sparks } from './closeUp';
import { type P, Shape } from './shape';

const SOIL = [0x6a5d42, 0x77704a, 0x5f5339], TURF = [0x6b7a42, 0x76824a, 0x637240], NET = [0x59633f, 0x707048, 0x4f5a3a], CLOTH = 0x4d5540, HELMET = 0x434b37, TUBE = 0x3b4034, BURNT = 0x26221e;

/**
 * Two soldiers with a shoulder-fired missile in a hole in the ground, half under a net. From a jet there is hardly more to see than turned earth, and that is
 * the point. They look towards -z. In the heat picture they are a small, faint spot.
 */
export class Ambush {
  readonly group = new THREE.Group();
  private readonly crew: THREE.Object3D[];
  private readonly scorched: THREE.Mesh;
  constructor() {
    const ground = -PARTS.team.tall, b = new Shape(), n = new Shape(), people = new Shape(), burnt = new Shape(), N = 18;
    // A low ring of thrown-up earth, grass on the outside
    const ring = (i: number, out: number, up: number): P => { const a = i % N / N * Math.PI * 2, wave = 1 + 0.09 * Math.sin(i % N * 2.3) + 0.05 * Math.sin(i % N * 4.1); return [Math.sin(a) * 1.5 * out * wave, ground + up, Math.cos(a) * 1.15 * out * wave]; };
    const rows: [out: number, up: number][] = [[0.8, 0.03], [1, 0.34], [1.3, 0.38], [1.95, -0.3]];
    for (let i = 0; i < N; i++) {
      for (let k = 1; k < rows.length; k++) b.quad(ring(i, ...rows[k - 1]), ring(i, ...rows[k]), ring(i + 1, ...rows[k]), ring(i + 1, ...rows[k - 1]), k === 3 ? TURF[(i * 5) % 3] : SOIL[(i + k) % 3]);
      b.tri([0, ground + 0.03, 0], ring(i, 0.8, 0.03), ring(i + 1, 0.8, 0.03), SOIL[2]);
      burnt.tri([0, ground + 0.06, 0], ring(i, 1.02, 0.4), ring(i + 1, 1.02, 0.4), BURNT);
    }
    // The net over the back half, on two sticks
    const top = (x: number, z: number): P => [x, ground + 1.25 - 0.12 * x * x - 0.1 * (z - 0.6) ** 2 + 0.06 * Math.sin(z * 5 + x * 3), z];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i * 3 + j * 5) % 7) n.quad(top(-1.5 + i * 0.5, j * 0.45), top(-1.5 + i * 0.5, 0.45 + j * 0.45), top(-1 + i * 0.5, 0.45 + j * 0.45), top(-1 + i * 0.5, j * 0.45), NET[(i + j) % 3]);
    for (const x of [-1.3, 1.3]) b.rod([x, ground - 0.1, 0.1], [x, ground + 1.1, 0.1], 0.025, 0x6f5a3e, 5);
    // Head and shoulders of two people who crouch in it, one of them with the tube on the shoulder
    for (const [x, z, lean] of [[-0.35, -0.25, 0.1], [0.5, 0.25, -0.05]]) {
      people.rod([x, ground + 0.05, z + 0.12], [x + lean * 0.3, ground + 0.78, z], 0.2, CLOTH, 8, 0.17);
      people.rod([x + lean * 0.3, ground + 0.8, z], [x + lean * 0.3, ground + 0.98, z - 0.03], 0.1, CLOTH, 8);
      people.rod([x + lean * 0.3, ground + 0.94, z - 0.02], [x + lean * 0.3, ground + 1.08, z - 0.02], 0.145, HELMET, 9, 0.07);
    }
    people.rod([-0.14, ground + 0.72, 0.5], [-0.14, ground + 1.18, -1.0], 0.045, TUBE, 8);
    people.rod([-0.14, ground + 1.15, -0.92], [-0.14, ground + 1.2, -1.07], 0.06, TUBE, 8);
    const net = heated(n, WARMTH.cool), bank = heated(b, WARMTH.cool), dark = this.scorched = heated(burnt, WARMTH.mild);
    for (const m of [net, bank, dark]) (m.material as THREE.Material).side = THREE.DoubleSide;
    this.crew = [heated(people, WARMTH.warm), net, sparks([[0, ground + 1, 0]], 0x8a8a8a)];
    dark.visible = false;
    this.group.add(bank, dark, ...this.crew.slice(0, 2), new THREE.Group().add(this.crew[2]));
  }
  /** Afterwards only burnt earth is left. */
  update(_time: number, dead = false) { this.scorched.visible = dead; this.crew[0].visible = this.crew[1].visible = !dead; this.crew[2].parent!.visible = !dead; }
}
