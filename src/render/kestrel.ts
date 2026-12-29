// Our earlier fictional jet. Not used at the moment; kept as a possible second aircraft.
import * as THREE from 'three';
import { Shape } from './shape';

const TEAL = 0x1f5560, TEAL_DARK = 0x17424c, CORAL = 0xf0785a, METAL = 0x4b4e55, GLASS = 0xd99a3d, PALE = 0x8fa9a8;

/** Kestrel K-2: our own twin-engine cranked delta with canards. Nose points to -Z. */
export class Kestrel {
  readonly group = new THREE.Group();
  private gear: THREE.Mesh;
  private flames: THREE.Mesh;

  constructor() {
    const body = new Shape();
    // Fuselage sections: z, half width, top, bottom
    body.loft([[-9.6, 0.05, 0.02, -0.06], [-7.6, 0.45, 0.38, -0.42], [-5, 0.75, 0.6, -0.62], [-2.4, 1.35, 0.75, -0.72],
      [2, 1.75, 0.8, -0.75], [5.5, 1.6, 0.62, -0.62], [7.4, 1.35, 0.45, -0.5]], TEAL, TEAL_DARK);
    body.loft([[-6.3, 0.05, 0.5, 0.35], [-5.2, 0.45, 1.15, 0.4], [-3.9, 0.48, 1.3, 0.5], [-1.6, 0.3, 0.95, 0.5]], GLASS, GLASS);
    body.loft([[-1.7, 0.28, 0.96, 0.5], [2.5, 0.3, 1.05, 0.5], [6.4, 0.12, 0.7, 0.4]], TEAL_DARK, TEAL_DARK);
    for (const s of [-1, 1]) {
      // Cranked delta: steep inner panel, shallower outer panel, coral tip band
      body.quad([s * 1.1, 0, -3.4], [s * 3.1, -0.02, 1.3], [s * 3.1, -0.02, 5.4], [s * 1.4, 0, 5.8], TEAL);
      body.quad([s * 3.1, -0.02, 1.3], [s * 5, -0.12, 3.5], [s * 5, -0.12, 5.1], [s * 3.1, -0.02, 5.4], TEAL);
      body.quad([s * 5, -0.12, 3.5], [s * 5.7, -0.16, 4.3], [s * 5.7, -0.16, 5], [s * 5, -0.12, 5.1], CORAL);
      body.quad([s * 0.7, 0.3, -5.2], [s * 2.3, 0.42, -3.7], [s * 2.3, 0.42, -3.1], [s * 0.8, 0.3, -3.5], PALE);
      // Single pair of outward-canted fins
      body.quad([s * 1.3, 0.5, 3.4], [s * 2, 2.7, 6.1], [s * 2, 2.7, 7.3], [s * 1.35, 0.4, 6.9], TEAL_DARK);
      body.quad([s * 1.86, 2.25, 5.55], [s * 2, 2.7, 6.1], [s * 2, 2.7, 7.3], [s * 1.87, 2.25, 7.2], CORAL);
      // Coral stripe down the spine edge, intakes
      body.quad([s * 0.5, 0.62, -4.6], [s * 0.72, 0.6, -4.6], [s * 1.0, 0.76, 5], [s * 0.78, 0.8, 5], CORAL);
      body.quad([s * 0.8, -0.05, -3], [s * 1.6, -0.05, -2.3], [s * 1.6, -0.85, -2.1], [s * 0.8, -0.85, -2.8], 0x15181c);
      body.ring(s * 0.68, 0, 7.2, 0.6, 8.7, 0.48, METAL);
    }
    this.group.add(body.mesh());

    const gear = new Shape();
    for (const [x, z] of [[0, -5], [-1.7, 2.4], [1.7, 2.4]]) {
      gear.quad([x - 0.1, -0.5, z], [x + 0.1, -0.5, z], [x + 0.1, -2, z], [x - 0.1, -2, z], PALE);
      gear.quad([x, -0.5, z - 0.1], [x, -0.5, z + 0.1], [x, -2, z + 0.1], [x, -2, z - 0.1], PALE);
      for (const w of [-0.15, 0.15]) gear.quad([x + w, -1.6, z - 0.4], [x + w, -1.6, z + 0.4], [x + w, -2.4, z + 0.4], [x + w, -2.4, z - 0.4], 0x15181c);
    }
    this.gear = gear.mesh();
    const fire = new Shape();
    for (const s of [-1, 1]) {
      fire.ring(s * 0.68, 0, 8.6, 0.42, 13.5, 0.02, 0xff9a4d);
      fire.ring(s * 0.68, 0, 8.6, 0.24, 11, 0.02, 0xffe9b8);
    }
    this.flames = fire.mesh(true);
    this.group.add(this.gear, this.flames);
  }

  update(gearDown: boolean, burning: boolean, time: number) {
    this.gear.visible = gearDown;
    this.flames.visible = burning;
    this.flames.scale.z = 1 + Math.sin(time * 70) * 0.03;
  }
}
