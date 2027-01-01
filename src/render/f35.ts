import * as THREE from 'three';
import type { Airframe } from '../sim/airframe';
import { type Nation, host } from '../sim/nation';
import { enemyDamage } from './enemyDamage';
import { flag } from './flags';
import type { JetDamage } from './jetDamage';
import { type P, Shape, camouflage } from './shape';

const SKIN = 0x6e767c, PATCH = 0x646c72, UNDER = 0x767e84, EDGE = 0x838b90, DARK = 0x15181c, METAL = 0x4b4a48, GLASS = 0x6b5a34, SEAM = 0x5b6369;

/**
 * F-35A, modelled by hand from published dimensions: 15.7 m long, 10.7 m span, 4.4 m high on its wheels, tailplanes 6.9 m across.
 * One engine, two fins that lean outwards, weapons inside. Sweep and body shape are estimated by eye. A small Norwegian or Finnish flag on the outside of each fin, no unit markings.
 */
export class F35 {
  readonly group = new THREE.Group();
  private body = new THREE.Group();
  private flags: Record<'norway' | 'finland', THREE.Mesh>;
  private damage: JetDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe) { this.damage.show(f); }
  /** Paint a nation's flag on the fins. */
  wear(nation: Nation) { this.flags.norway.visible = nation === 'norway'; this.flags.finland.visible = nation === 'finland'; }

  constructor() {
    const b = new Shape(), norway = new Shape(), finland = new Shape(), top = camouflage([SKIN, PATCH, SKIN], 3.2);
    // Nose with a sharp edge running round it, wide shoulders behind the cockpit, one round engine at the back
    const hull = b.skin([[-7.85, 0.02, -0.18, -0.24, 2], [-7.1, 0.32, 0.08, -0.44, 1.7], [-6, 0.62, 0.36, -0.62, 1.7], [-4.6, 0.95, 0.6, -0.82, 1.9], [-3, 1.25, 0.8, -0.98, 2.3], [-0.5, 1.45, 0.86, -1.06, 2.8], [2.6, 1.35, 0.76, -1.02, 2.7], [4.8, 0.95, 0.6, -0.86, 2.3], [6.2, 0.68, 0.48, -0.74, 2]], [top, UNDER], { sides: 32, steps: 5, back: false });
    for (const z of [-6.5, -4.7, -2.2, 0.4, 3, 4.9]) b.patch(hull, z, z + 0.04, 0, 1, EDGE, { nv: 32 });
    // Doors of the two weapon bays, saw-toothed on the real jet
    for (const v of [0.66, 0.76]) b.frame(hull, -2.6, 1.7, v, v + 0.08, 0.05, 0.005, SEAM, 8, 3);
    // The faceted sensor window under the nose
    b.skin([[-6.9, 0.05, -0.4, -0.48, 2], [-6.5, 0.2, -0.42, -0.72, 1.5], [-5.9, 0.16, -0.5, -0.76, 1.5], [-5.5, 0.03, -0.6, -0.68, 2]], 0x2b3038, { sides: 10, steps: 2 });
    // Hump behind the cockpit
    b.skin([[-4.3, 0.42, 0.98, 0.4], [-3, 0.6, 1.12, 0.4], [-0.5, 0.62, 1.06, 0.4], [2.5, 0.4, 0.82, 0.3], [4.6, 0.15, 0.6, 0.3]], top, { sides: 20 });

    const g = new Shape(), glass = g.skin([[-6.25, 0.04, 0.36, 0.2, 2], [-5.75, 0.33, 0.78, 0.2, 2.1], [-5.1, 0.45, 1.08, 0.3, 2.1], [-4.5, 0.46, 1.12, 0.35, 2.2], [-3.95, 0.42, 1.02, 0.4, 2.3]], GLASS, { sides: 24 });
    b.patch(glass, -5.3, -5.22, 0, 0.5, PATCH, { nv: 16, lift: 0.014 });
    b.skin([[-5.0, 0.05, 0.7, 0.4], [-4.8, 0.2, 0.76, 0.4], [-4.55, 0.18, 0.72, 0.4]], 0x3f4a3a, { sides: 12, steps: 2 });
    b.skin([[-5.0, 0.03, 0.86, 0.8], [-4.88, 0.13, 0.98, 0.7], [-4.66, 0.13, 0.98, 0.7], [-4.55, 0.03, 0.86, 0.78]], 0x23282c, { sides: 12, steps: 2 });

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Intakes swept back beside the cockpit, with the smooth bump on the body in place of a splitter plate
      b.through(([x, y, z]) => [x, y, z < -2.4 ? z + (Math.abs(x) - 1) * 0.7 : z], () => {
        b.skin([[-3.9, 0.34, 0.4, -0.72, 3.4], [-3, 0.42, 0.58, -0.86, 3.4], [-1, 0.5, 0.68, -0.96, 3], [2, 0.42, 0.6, -0.9, 2.6], [4.4, 0.15, 0.3, -0.6, 2.2]], [top, UNDER], { sides: 24, x: s * 1.3, front: false });
        b.skin([[-3.9, 0.3, 0.36, -0.68, 3.4], [-3, 0.28, 0.3, -0.62, 3], [-1.8, 0.05, 0, -0.3, 2.4]], DARK, { sides: 24, x: s * 1.3, front: false, inside: true });
      });
      b.skin([[-4.3, 0.03, 0.05, -0.15, 2], [-3.8, 0.2, 0.28, -0.5, 2], [-3.2, 0.12, 0.2, -0.4, 2]], SKIN, { sides: 12, steps: 2, x: s * 1.0 });
      // A sharp ledge from the intake lip into the wing
      b.foil([p(1.3, 0.12, -3.3), p(1.3, 0.12, 4.6)], [p(1.95, 0.08, -2.0), p(1.95, 0.08, 4.2)], [0.14, 0.17], [top, UNDER], { chord: 12, span: 2 });
      const wing = b.foil([p(1.9, 0.08, -2.05), p(1.9, 0.08, 3.75)], [p(5.35, 0.0, 0.78), p(5.35, 0.0, 2.3)], [0.17, 0.05], [top, UNDER], { chord: 12, span: 6 });
      for (const f of [wing.top, wing.bottom]) { b.patch(f, 0, 0.05, 0, 1, EDGE, { nv: 6 }); b.patch(f, 0.74, 0.75, 0.04, 0.95, SEAM, { nv: 6 }); b.patch(f, 0.12, 0.128, 0.02, 0.98, SEAM, { nv: 6 }); b.patch(f, 0.74, 1, 0.56, 0.566, SEAM, { nu: 3 }); }
      b.drum('x', p(5.35, 0, 1.4), -0.03, 0.03, 0.045, s < 0 ? 0xc23a30 : 0x2f9a58, 8);
      // Booms beside the engine carry the fins and the tailplanes, which reach out behind the nozzle
      b.skin([[2.4, 0.3, 0.42, -0.45, 2.6], [4.6, 0.3, 0.32, -0.42, 2.8], [6.6, 0.2, 0.16, -0.3, 2.6], [7, 0.05, 0, -0.14, 2]], [top, UNDER], { sides: 16, x: s * 1.18 });
      const tail = b.foil([p(1.3, -0.05, 4.75), p(1.3, -0.05, 7.35)], [p(3.43, -0.08, 6.35), p(3.43, -0.08, 7.8)], [0.1, 0.035], [top, UNDER], { chord: 9, span: 4 });
      for (const f of [tail.top, tail.bottom]) b.patch(f, 0, 0.06, 0, 1, EDGE, { nv: 4 });
      const fin = b.foil([p(1.15, 0.3, 2.75), p(1.15, 0.3, 5.75)], [p(2.1, 2.55, 5.05), p(2.1, 2.55, 6.4)], [0.12, 0.045], top, { up: [s * 0.92, -0.39, 0], chord: 10, span: 6 });
      for (const f of [fin.top, fin.bottom]) { b.patch(f, 0, 0.05, 0, 1, EDGE, { nv: 6 }); b.patch(f, 0.7, 0.71, 0.08, 0.92, SEAM, { nv: 5 }); }
      flag(norway, fin.top, 'norway', 4.45, 1.2, 0.42); flag(finland, fin.top, 'finland', 4.45, 1.2, 0.42);
    }
    // One large nozzle with a toothed edge
    b.lathe('z', [0, -0.13, 0], [[6.0, 0.66], [6.5, 0.63, METAL], [7.15, 0.52]], 0x6b6862, 30);
    b.lathe('z', [0, -0.13, 0], [[7.15, 0.52], [6.5, 0.42, DARK], [6.3, 0]], 0x2b2826, 24);
    for (let k = 0; k < 15; k++) { const q = (t: number, r: number, z: number): P => { const a = (k + t) / 15 * Math.PI * 2; return [Math.cos(a) * r, -0.13 + Math.sin(a) * r, z]; }; b.tri(q(0, 0.52, 7.14), q(1, 0.52, 7.14), q(0.5, 0.48, 7.32), METAL); }
    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.62; m.depthWrite = false;
    this.flags = { norway: norway.mesh(), finland: finland.mesh() }; this.wear(host());
    const shell = b.mesh();
    this.damage = enemyDamage('f35', [shell, this.flags.norway, this.flags.finland]);
    this.body.add(shell, this.flags.norway, this.flags.finland, pane, this.damage.group);
    this.group.add(this.body);
  }
  size() { return new THREE.Box3().setFromObject(this.body).getSize(new THREE.Vector3()); }
}
