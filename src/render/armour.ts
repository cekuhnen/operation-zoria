import * as THREE from 'three';
import { tall } from '../sim/column';
import { tallRadar } from '../sim/radarHunt';
import { cab, chassis, hatch, hook, hull, lamp, plate, shovel, smokes, stowage, tracks, wheels, whip } from './kit';
import { type P, Shape, camouflage, placed } from './shape';

const GREEN = 0x5a6442, DARK = 0x454e35, SAND = 0x7f7a55, BLACK = 0x1c1e1a, GLASS = 0x2d3a3c, METAL = 0x6d7268, CANVAS = 0x6b6a4a, GREY = 0x767b78, OLD = 0x6b4632;
const CAMO = camouflage([DARK, GREEN, GREEN, 0x74734a], 1.5), ROOF = camouflage([DARK, 0x4f5a3a, GREEN], 1.4);
/** Metres from the ground to the aiming point, which is the origin of each model. */
export const HEIGHTS = { tank: tall('tank'), apc: tall('apc'), cargo: tall('truck'), sam: tall('sam'), mast: tallRadar, flak: tall('flak'), pickup: tall('pickup') };

/** What every tracked hull carries: lamps, hooks, mudguards, a driver's hatch, tools, and cooling slats at the back. */
function fittings(b: Shape, w: number, y: number, z0: number, z1: number, deck: number) {
  for (const s of [-1, 1]) {
    b.box(s * w, (z0 + z1) / 2, 0.3, y + 1.03, y + 1.08, (z1 - z0) / 2, DARK);
    for (const [z, d] of [[z0, -1], [z1, 1]]) b.quad([s * (w - 0.3), y + 1.08, z], [s * (w + 0.3), y + 1.08, z], [s * (w + 0.3), y + 0.72, z + d * 0.28], [s * (w - 0.3), y + 0.72, z + d * 0.28], BLACK);
    lamp(b, s * (w - 0.25), y + 1.22, z0 + 0.28); hook(b, s * 0.75, y + 0.86, z0 - 0.02); hook(b, s * 0.75, y + 0.9, z1 + 0.02); b.box(s * (w - 0.35), z1 + 0.03, 0.08, y + 1.12, y + 1.2, 0.03, 0x9c3a2c);
  }
  hatch(b, 0.5, deck, z0 + 1.55, 0.26, DARK, 3);
  for (let k = 0; k < 7; k++) b.box(0, z1 - 1.75 + k * 0.2, w * 0.58, deck, deck + 0.05, 0.05, BLACK);
  shovel(b, [w + 0.05, y + 1.12, -0.3], [w + 0.05, y + 1.12, 0.8]); b.rod([-w - 0.05, y + 1.13, -1], [-w - 0.05, y + 1.13, 1.1], 0.03, METAL, 6);
}

/**
 * The vehicles of an armoured column, made up for this game and not copies of one real type. No markings and no crew to be seen.
 * They drive towards -z. Wrecks turn black, and a turret that was hit sits crooked.
 */
export class Armour {
  readonly group = new THREE.Group();
  private turret: THREE.Mesh | null = null;
  private meshes: THREE.Mesh[] = [];
  private sway = 0;
  private dish: THREE.Mesh | null = null;
  /** An antenna on a mast that can be raised and folded: 1 is up. */
  private mast: THREE.Mesh | null = null;
  private raised = 1;
  private then = 0;
  constructor(private what: keyof typeof HEIGHTS) {
    const b = new Shape(), t = new Shape(), y = -HEIGHTS[what];
    let at: P | null = null;
    if (what === 'tank') {
      tracks(b, 1.45, y, 3.4, 6, DARK);
      hull(b, 1.16, [[-3.5, y + 0.75, y + 0.95], [-2.2, y + 0.5, y + 1.35], [2.4, y + 0.5, y + 1.35], [3.4, y + 0.7, y + 1.25]], CAMO, ROOF);
      for (const s of [-1, 1]) plate(b, [[s * 1.16, y + 1.09, -3.1], [s * 1.16, y + 1.09, 3.3], [s * 1.16, y + 1.33, 2.6], [s * 1.16, y + 1.33, -2.2]], CAMO, 12, 1);
      fittings(b, 1.45, y, -3.25, 3.35, y + 1.35);
      for (const s of [-1, 1]) {
        // Side skirts in sections, stowage bins on the mudguards, fuel drums on the back
        for (let k = 0; k < 6; k++) plate(b, [[s * 1.77, y + 0.55, -2.95 + k * 0.98], [s * 1.77, y + 0.55, -2 + k * 0.98], [s * 1.77, y + 1.08, -2 + k * 0.98], [s * 1.77, y + 1.08, -2.95 + k * 0.98]], k % 5 ? CAMO : DARK, 3, 2);
        for (const [z, d] of [[-1.5, 0.55], [0, 0.7], [1.6, 0.6]]) b.box(s * 1.5, z, 0.2, y + 1.08, y + 1.34, d, z ? GREEN : DARK);
        b.through(placed(s * 0.62, y + 1.12, 3.75), () => { b.lathe('x', [0, 0, 0], [[-0.5, 0, DARK], [-0.5, 0.24, SAND], [-0.18, 0.24], [-0.16, 0.26], [-0.14, 0.24], [0.14, 0.24], [0.16, 0.26], [0.18, 0.24], [0.5, 0.24, DARK], [0.5, 0]], SAND, 16); for (const x of [-0.3, 0.3]) b.box(x, -0.18, 0.03, -0.28, -0.2, 0.25, METAL); });
      }
      // Reactive blocks on the sloped nose, a splash board, a log for soft ground
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) b.through(placed(-0.93 + i * 0.37, y + 1.0 + j * 0.125, -3.33 + j * 0.4, 0.3), () => b.box(0, 0, 0.17, 0, 0.09, 0.18, (i + j) % 3 ? GREEN : DARK));
      b.rod([-1.1, y + 0.78, 3.55], [1.1, y + 0.78, 3.55], 0.13, 0x6f5a3e, 10);
      // Low rounded turret, thickest in front, with blocks, sights, hatches, a roof gun and a basket
      const tur = t.skin([[-1.95, 0.7, 0.46, 0.08, 3], [-1.5, 1.18, 0.62, 0.02, 3], [-0.7, 1.48, 0.73, 0, 3], [0.6, 1.42, 0.75, 0, 3], [1.4, 1.1, 0.68, 0.03, 3], [1.75, 0.75, 0.55, 0.1, 3]], CAMO, { sides: 28, steps: 4 });
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) t.through(placed(s * (0.62 + i * 0.27), 0.13 + j * 0.24, -1.95 + i * i * 0.075 + i * 0.12, 0.18, -s * (0.25 + i * 0.2)), () => t.box(0, 0, 0.14, 0, 0.21, 0.09, (i + j) % 2 ? GREEN : SAND));
      for (const z of [-0.6, 0.5]) t.patch(tur, z, z + 0.02, 0.05, 0.45, DARK, { nv: 10 });
      hatch(t, 0.55, 0.72, 0.05, 0.3, DARK, 7); hatch(t, -0.55, 0.72, 0.1, 0.28, DARK, 3);
      t.box(-0.5, -0.85, 0.2, 0.62, 0.9, 0.22, GREEN); t.box(-0.5, -1.08, 0.13, 0.68, 0.84, 0.01, GLASS); t.box(0.45, -0.65, 0.11, 0.7, 0.98, 0.12, SAND, DARK); t.box(0.45, -0.78, 0.07, 0.8, 0.94, 0.01, GLASS);
      t.rod([0.95, 0.72, 0.1], [0.95, 1.02, 0.1], 0.035, METAL, 6); t.box(0.95, 0.05, 0.06, 1, 1.13, 0.33, BLACK); t.rod([0.95, 1.08, -0.2], [0.95, 1.1, -1.15], 0.022, BLACK, 8); t.box(0.82, 0.1, 0.07, 0.95, 1.12, 0.1, DARK);
      for (const s of [-1, 1]) smokes(t, s * 1.36, 0.32, -0.75, 6, DARK);
      stowage(t, 0.1, 0.12, 1.92, SAND, Math.PI); t.railing([[-1.0, 0.1, 1.55], [-0.95, 0.1, 2.15], [0.95, 0.1, 2.15], [1.0, 0.1, 1.55]], 0.4, 0.3, METAL, 0.018); whip(t, -0.95, 0.6, 1.1, 2.4); whip(t, 0.95, 0.6, 1.1, 1.7);
      // Gun: mantlet, thermal sleeve with clamps, smoke extractor, muzzle with its mirror
      t.skin([[-2.25, 0.18, 0.55, 0.2, 3], [-1.85, 0.36, 0.64, 0.1, 3], [-1.6, 0.4, 0.66, 0.08, 3]], DARK, { sides: 16, steps: 2 });
      t.lathe('z', [0, 0.38, 0], [[-5.35, 0.055, BLACK], [-5.35, 0.1, DARK], [-5.2, 0.105], [-5.2, 0.092], [-4.3, 0.1, METAL], [-4.28, 0.112], [-4.22, 0.112, DARK], [-4.2, 0.1], [-3.85, 0.105], [-3.78, 0.165, GREEN], [-3.2, 0.165, DARK], [-3.12, 0.115], [-2.6, 0.12, METAL], [-2.58, 0.132], [-2.52, 0.132, DARK], [-2.5, 0.12], [-2.0, 0.14]], DARK, 16); t.box(0, -5.28, 0.03, 0.48, 0.54, 0.04, METAL);
      at = [0, y + 1.35, -0.3]; this.sway = 0.5;
    } else if (what === 'apc') {
      wheels(b, 1.25, y, 0.56, [-2.5, -1, 0.9, 2.4], DARK);
      hull(b, 1.02, [[-3.6, y + 0.95, y + 1.2], [-2.4, y + 0.5, y + 1.3], [3.3, y + 0.5, y + 1.3], [3.55, y + 0.7, y + 1.2]], CAMO, ROOF);
      // Sides lean in above the wheels
      const line: [number, number, number][] = [[-3.7, 1.25, 1.27], [-2.45, 1.95, 1.0], [3.3, 2.05, 1.0], [3.6, 1.9, 1.05]];
      for (let i = 1; i < line.length; i++) { const [z0, h0, w0] = line[i - 1], [z1, h1, w1] = line[i], n = Math.max(2, Math.round((z1 - z0) / 0.4)); for (const s of [-1, 1]) { plate(b, [[s * 1.38, y + 1.18, z0], [s * 1.38, y + 1.18, z1], [s * w1, y + h1, z1], [s * w0, y + h0, z0]], CAMO, n, 3); b.quad([s * 1.38, y + 1.18, z0], [s * 1.38, y + 1.18, z1], [s * 1.0, y + 1.1, z1], [s * 1.0, y + 1.1, z0], BLACK); } plate(b, [[-w0, y + h0, z0], [-w1, y + h1, z1], [w1, y + h1, z1], [w0, y + h0, z0]], ROOF, n, 5); }
      plate(b, [[-1.05, y + 1.9, 3.6], [1.05, y + 1.9, 3.6], [1.38, y + 1.18, 3.6], [-1.38, y + 1.18, 3.6]], CAMO, 5, 2); b.quad([-1.27, y + 1.25, -3.7], [1.27, y + 1.25, -3.7], [1.0, y + 0.95, -3.6], [-1.0, y + 0.95, -3.6], GREEN);
      // Folded trim board on the nose, windows with raised shutters, lamps in cages
      b.through(placed(0, y + 1.52, -3.18, 0.51), () => { b.box(0, 0, 0.95, 0, 0.05, 0.42, DARK); for (const x of [-0.6, 0, 0.6]) b.box(x, 0, 0.03, 0.05, 0.09, 0.4, METAL); });
      for (const s of [-1, 1]) {
        b.through(placed(s * 0.52, y + 1.9, -2.55, 0.5), () => { b.box(0, 0, 0.32, 0, 0.05, 0.2, GLASS); b.box(0, 0.24, 0.34, 0.02, 0.32, 0.03, GREEN); });
        lamp(b, s * 1.05, y + 1.4, -3.62, 0.1); hook(b, s * 0.6, y + 0.95, -3.62); hook(b, s * 0.6, y + 0.85, 3.55); smokes(b, s * 1.12, y + 1.85, 1.9, 4, DARK);
        // Side door, firing ports, exhaust box, rail
        const wall = (z: number, h: number, o = 0.02): P => [s * (1.38 - (h - 1.18) * 0.45 + o), y + h, z];
        b.quad(wall(-0.35, 1.25), wall(0.35, 1.25), wall(0.35, 1.9), wall(-0.35, 1.9), DARK); for (const z of [-1.5, 1, 1.9]) { b.drum('x', wall(z, 1.62), s > 0 ? -0.02 : -0.03, s > 0 ? 0.03 : 0.02, 0.09, METAL, 10); b.box(wall(z, 1.8)[0], z, 0.03, y + 1.76, y + 1.86, 0.09, GLASS); }
        b.box(s * 1.2, 2.75, 0.14, y + 1.5, y + 1.75, 0.5, OLD); b.rod([s * 1.2, y + 1.65, 3.2], [s * 1.2, y + 1.65, 3.7], 0.06, BLACK, 10); b.rod(wall(-2, 1.95, 0.06), wall(2.2, 1.97, 0.06), 0.018, METAL, 5);
        b.drum('y', [s * 0.45, y + 0.72, 3.62], -0.2, 0.2, 0.14, METAL, 12);
      }
      for (const [x, z] of [[-0.5, 1.3], [0.5, 1.3], [0.55, -1.75], [-0.55, -1.75]]) hatch(b, x, y + 2.0, z, 0.27, DARK); for (let k = 0; k < 6; k++) b.box(0, 2.35 + k * 0.17, 0.7, y + 2.03, y + 2.08, 0.045, BLACK); stowage(b, 0, y + 2.04, 1.95, SAND); whip(b, -0.9, y + 2, 2, 2.2);
      t.lathe('y', [0, 0, 0], [[-0.04, 0.78, DARK], [0.05, 0.78, SAND], [0.12, 0.72], [0.4, 0.56], [0.48, 0.42], [0.5, 0]], SAND, 24); hatch(t, 0.15, 0.48, 0.15, 0.22, DARK); t.box(-0.32, -0.35, 0.09, 0.4, 0.62, 0.1, GREEN); t.box(-0.32, -0.46, 0.06, 0.48, 0.58, 0.01, GLASS);
      t.lathe('z', [0, 0.25, 0], [[-2.6, 0.03, BLACK], [-2.6, 0.06], [-2.35, 0.06], [-2.35, 0.038], [-1.2, 0.045], [-1.2, 0.08, DARK], [-0.6, 0.11]], BLACK, 12); t.rod([0.17, 0.25, -0.6], [0.17, 0.25, -1.25], 0.025, BLACK, 8);
      at = [0, y + 2, -0.4]; this.sway = 0.9;
    } else if (what === 'cargo') {
      chassis(b, y, -4, 4.3, [-2.9, 1.3, 2.7], 1.05, DARK);
      wheels(b, 1.08, y, 0.55, [-2.9, 1.3, 2.7], DARK);
      cab(b, 1.2, y + 1.1, -4.15, 2.15, 1.6, CAMO, DARK);
      b.box(0, 1.3, 1.25, y + 1.12, y + 1.26, 3.05, DARK);
      for (const s of [-1, 1]) for (let k = 0; k < 5; k++) { b.box(s * 1.24, -1.12 + k * 1.21, 0.03, y + 1.26, y + 1.82, 0.57, k % 2 ? GREEN : DARK); b.box(s * 1.28, -0.55 + k * 1.21, 0.025, y + 1.14, y + 1.86, 0.04, METAL); }
      b.box(0, 4.36, 1.22, y + 1.26, y + 1.82, 0.03, GREEN); for (const s of [-0.7, 0.7]) b.box(s, 4.4, 0.03, y + 1.2, y + 1.86, 0.02, METAL);
      // A canvas cover that sags between its hoops, tied down along the sides
      const bow: [number, number][] = [[-1.27, 1.7], [-1.27, 2.2], [-1.24, 2.55], [-1.05, 2.82], [-0.7, 2.96], [0, 3.02], [0.7, 2.96], [1.05, 2.82], [1.24, 2.55], [1.27, 2.2], [1.27, 1.7]], n = 20, sag = (i: number) => 1 - 0.035 * Math.abs(Math.sin(i / n * Math.PI * 5));
      for (let i = 0; i < n; i++) for (let k = 1; k < bow.length; k++) { const p = (a: number, [x, h]: [number, number]): P => [x * sag(a), y + 1.7 + (h - 1.7) * sag(a), -1.72 + a * 6.05 / n]; b.quad(p(i, bow[k]), p(i, bow[k - 1]), p(i + 1, bow[k - 1]), p(i + 1, bow[k]), Math.floor(i / 4) % 2 ? CANVAS : 0x72704e); }
      for (const z of [-1.72, 4.33]) for (let k = 1; k < bow.length - 1; k++) b.tri([bow[0][0], y + bow[0][1], z], [bow[k][0], y + bow[k][1], z], [bow[k + 1][0], y + bow[k + 1][1], z], z < 0 ? CANVAS : BLACK);
      b.quad([-1.2, y + 2.95, 4.35], [1.2, y + 2.95, 4.35], [1.2, y + 2.5, 4.4], [-1.2, y + 2.5, 4.4], CANVAS);
      for (const s of [-1, 1]) for (let k = 0; k < 9; k++) b.rod([s * 1.29, y + 1.72, -1.4 + k * 0.7], [s * 1.3, y + 1.5, -1.3 + k * 0.7], 0.012, 0xb7a77c, 4);
      b.lathe('z', [-0.6, y + 1.9, -1.88], [[-0.1, 0, DARK], [-0.1, 0.28, BLACK], [-0.12, 0.34], [-0.08, 0.5], [0.08, 0.5], [0.12, 0.34], [0.1, 0]], BLACK, 18); b.rod([1.0, y + 1.2, -1.88], [1.0, y + 2.9, -1.88], 0.06, OLD, 10);
    } else if (what === 'mast') {
      tracks(b, 1.4, y, 3.3, 6, DARK);
      hull(b, 1.12, [[-3.6, y + 0.75, y + 1], [-2.7, y + 0.5, y + 1.5], [3.2, y + 0.5, y + 1.5], [3.5, y + 0.7, y + 1.4]], CAMO, ROOF);
      for (const s of [-1, 1]) plate(b, [[s * 1.55, y + 1.09, -2.9], [s * 1.55, y + 1.09, 3.3], [s * 1.5, y + 1.5, 3.2], [s * 1.5, y + 1.5, -2.65]], CAMO, 14, 2);
      plate(b, [[-1.5, y + 1.5, -2.65], [-1.5, y + 1.5, 3.2], [1.5, y + 1.5, 3.2], [1.5, y + 1.5, -2.65]], ROOF, 12, 6); fittings(b, 1.4, y, -3.15, 3.25, y + 1.5);
      // Crew cabin with armoured windows and roof hatches
      hull(b, 1.25, [[-2.9, y + 1.45, y + 1.75], [-2.65, y + 1.45, y + 2.4], [-1.35, y + 1.45, y + 2.4]], CAMO, ROOF);
      for (const s of [-1, 1]) { b.quad([s * 0.08, y + 1.84, -2.9], [s * 1.12, y + 1.84, -2.9], [s * 1.08, y + 2.24, -2.75], [s * 0.08, y + 2.24, -2.75], GLASS); b.box(s * 1.26, -2.0, 0.015, y + 1.95, y + 2.25, 0.3, GLASS); b.box(s * 1.26, -1.95, 0.01, y + 1.55, y + 2.34, 0.45, DARK); hatch(b, s * 0.55, y + 2.4, -1.95, 0.26, DARK, 3); }
      whip(b, 1.05, y + 2.4, -1.5, 2.2);
      // Two closed missile tubes on each side
      for (const s of [-1, 1]) for (const up of [1.72, 2.12]) { b.lathe('z', [s * 1.25, y + up, 0], [[-1.12, 0, DARK], [-1.12, 0.2], [-1.0, 0.2, SAND], [-1.0, 0.185], [0.6, 0.185, METAL], [0.6, 0.2], [0.68, 0.2, SAND], [0.68, 0.185], [2.5, 0.185, DARK], [2.5, 0.2], [2.62, 0.2], [2.62, 0]], SAND, 16); for (const z of [-0.4, 1.9]) b.box(s * 1.25, z, 0.23, y + up - 0.24, y + up - 0.12, 0.06, METAL); }
      b.box(0, 2.3, 0.7, y + 1.5, y + 2.05, 0.8, GREY, DARK); for (const s of [-1, 1]) for (let k = 0; k < 5; k++) b.box(s * 0.71, 1.85 + k * 0.2, 0.012, y + 1.6, y + 1.95, 0.05, BLACK); b.box(0, 0.6, 0.34, y + 1.5, y + 1.72, 0.34, DARK);
      const m = new Shape(), d = new Shape();
      // The mast hangs from its top, so that it sinks into the hull
      m.lattice([0, -3.4, 0], 3.4, 0.16, 0.13, 8, 0.028, METAL); m.box(0, 0, 0.2, -0.12, 0, 0.2, DARK); m.rod([0.1, -3.3, 0.1], [0.1, 0, 0.1], 0.025, BLACK, 5); m.drum('y', [0, 0, 0], 0, 0.08, 0.15, METAL, 12);
      for (let i = 0; i < 14; i++) for (let j = 0; j < 6; j++) d.box(-1.625 + i * 0.25, -0.1, 0.11, -0.75 + j * 0.25 + 0.015, -0.75 + j * 0.25 + 0.235, 0.015, (i + j) % 2 ? SAND : 0x76714e, undefined, 0);
      d.box(0, 0, 1.75, -0.75, 0.75, 0.08, DARK); for (const s of [-1.6, -0.8, 0, 0.8, 1.6]) d.box(s, 0.14, 0.05, -0.75, 0.75, 0.07, METAL); for (const h of [-0.6, 0.6]) d.rod([-1.7, h, 0.2], [1.7, h, 0.2], 0.035, METAL, 6); d.box(0, 0.2, 0.4, -0.35, 0.3, 0.12, DARK); d.box(0, 0, 1.2, 0.77, 0.92, 0.05, SAND);
      this.mast = m.mesh(); this.dish = d.mesh();
      this.mast.add(this.dish);
      this.meshes.push(this.mast, this.dish);
      this.group.add(this.mast);
      this.lift(1, 0);
    } else if (what === 'sam' || what === 'flak') {
      tracks(b, 1.4, y, 3.1, 6, DARK);
      hull(b, 1.12, [[-3.3, y + 0.75, y + 1], [-2.4, y + 0.5, y + 1.5], [3, y + 0.5, y + 1.5], [3.2, y + 0.7, y + 1.4]], CAMO, ROOF);
      for (const s of [-1, 1]) { plate(b, [[s * 1.55, y + 1.09, -2.6], [s * 1.55, y + 1.09, 3.1], [s * 1.5, y + 1.5, 3], [s * 1.5, y + 1.5, -2.35]], CAMO, 13, 2); b.box(s * 1.56, 1.6, 0.03, y + 1.15, y + 1.42, 0.7, DARK); }
      plate(b, [[-1.5, y + 1.5, -2.35], [-1.5, y + 1.5, 3], [1.5, y + 1.5, 3], [1.5, y + 1.5, -2.35]], ROOF, 11, 6); fittings(b, 1.4, y, -2.95, 3.05, y + 1.5);
      t.drum('y', [0, 0, 0.1], -0.02, 0.1, 1.15, DARK, 28); t.box(0, 0.2, 1, 0.06, 0.8, 1.2, CAMO, DARK, 0.14); hatch(t, 0.5, 0.79, 0.35, 0.27, DARK, 5); hatch(t, -0.5, 0.79, 0.35, 0.27, DARK); whip(t, -0.85, 0.8, 1.25, 2); stowage(t, 0, 0.15, 1.55, SAND, Math.PI);
      if (what === 'sam') {
        // Four closed tubes on each side, and the antenna behind
        for (const s of [-1, 1]) { for (const [dx, dy] of [[0, 0], [0.42, 0], [0, 0.42], [0.42, 0.42]]) t.lathe('z', [s * (1.2 + dx), 0.55 + dy, 0], [[-1.66, 0, DARK], [-1.62, 0.13], [-1.6, 0.195], [-1.45, 0.195, SAND], [-1.45, 0.175], [0, 0.175, METAL], [0, 0.19], [0.08, 0.19, SAND], [0.08, 0.175], [1.4, 0.175, DARK], [1.4, 0.195], [1.52, 0.195], [1.52, 0]], SAND, 16); for (const z of [-0.9, 0.7]) t.box(s * 1.41, z, 0.42, 0.32, 1.18, 0.05, DARK); t.box(s * 1.41, -0.1, 0.12, 0.7, 0.82, 0.6, DARK); }
        // Tracking face in front with its camera
        t.through(placed(0, 0.48, -1.12, -0.15), () => { t.box(0, 0, 0.5, -0.3, 0.32, 0.07, GREY); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) t.box(-0.375 + i * 0.15, -0.08, 0.062, -0.26 + j * 0.14, -0.14 + j * 0.14, 0.01, 0x8a8f8b, undefined, 0); }); t.box(0.7, -1.05, 0.13, 0.62, 0.86, 0.12, GREEN); t.drum('z', [0.7, 0.74, -1.17], -0.03, 0, 0.08, GLASS, 12);
        t.lattice([0, 0.8, 0.9], 0.62, 0.15, 0.1, 2, 0.022, METAL); t.drum('y', [0, 1.4, 0.9], 0, 0.1, 0.14, DARK, 14);
        const d = new Shape();
        // A curved net of bars with ribs and a feed horn
        const bend = (x: number) => -0.2 * (x / 1.3) ** 2, p = (x: number, h: number): P => [x, h, bend(x) - Math.abs(h) * 0.12];
        for (let i = 0; i < 12; i++) { const x0 = -1.3 + i * 2.6 / 12, x1 = x0 + 2.6 / 12; for (let j = 0; j < 6; j++) { const h = -0.35 + j * 0.14; d.quad(p(x0, h - 0.045), p(x1, h - 0.045), p(x1, h + 0.045), p(x0, h + 0.045), j % 2 ? SAND : 0x76714e); } }
        for (let i = 0; i <= 6; i++) { const x = -1.3 + i * 2.6 / 6; d.rod([x, -0.38, bend(x) + 0.03], [x, 0.38, bend(x) + 0.03], 0.022, DARK, 5); }
        d.rod([-1.3, 0, bend(1.3) + 0.06], [0, 0, 0.12], 0.025, METAL, 5); d.rod([1.3, 0, bend(1.3) + 0.06], [0, 0, 0.12], 0.025, METAL, 5); d.box(0, 0.1, 0.18, -0.3, 0.2, 0.1, DARK); d.rod([0, -0.28, 0], [0, -0.2, -0.75], 0.02, METAL, 5); d.box(0, -0.78, 0.1, -0.26, -0.13, 0.06, DARK);
        const dish = d.mesh();
        dish.position.set(0, 1.75, 0.9);
        this.dish = dish;
      } else {
        for (const s of [-1, 1]) {
          for (const dy of [0.35, 0.6]) t.lathe('z', [s * 1.15, dy, 0], [[-2.75, 0.03, BLACK], [-2.75, 0.075], [-2.5, 0.06], [-2.5, 0.042], [-1.2, 0.052, METAL], [-1.2, 0.07], [-1.12, 0.07, BLACK], [-1.12, 0.055], [-0.7, 0.085, DARK], [0.3, 0.09]], BLACK, 12);
          t.box(s * 1.15, 0.5, 0.18, 0.15, 0.8, 0.7, SAND, DARK); for (let k = 0; k < 4; k++) t.box(s * 1.34, 0.1 + k * 0.25, 0.012, 0.25, 0.7, 0.07, DARK); t.box(s * 1.15, -0.95, 0.03, 0.28, 0.68, 0.04, METAL); smokes(t, s * 1.0, 0.3, -0.75, 4, DARK);
        }
        t.box(0, 1.1, 0.1, 0.8, 0.95, 0.1, METAL); t.lathe('z', [0, 1.28, 1.1], [[-0.24, 0.5, GREY], [-0.1, 0.42], [0, 0.24], [0.04, 0]], GREY, 20); t.rod([0, 1.28, 1.1], [0, 1.28, 0.78], 0.025, METAL, 6); t.lathe('z', [0, 0.5, -1.05], [[-0.16, 0, 0x8a8f8b], [-0.12, 0.2], [0, 0.28], [0.08, 0.28]], GREY, 18); t.box(-0.6, -1.02, 0.12, 0.45, 0.7, 0.05, GLASS);
      }
      at = [0, y + 1.5, 0]; this.sway = 1.1;
    } else {
      wheels(b, 0.8, y, 0.38, [-1.6, 1.5], METAL, 0.13);
      b.box(0, 0, 0.55, y + 0.38, y + 0.56, 2.3, BLACK); for (const z of [-1.6, 1.5]) b.rod([-0.8, y + 0.39, z], [0.8, y + 0.39, z], 0.045, BLACK, 8);
      // Body sides with wheel arches cut out
      const body: [number, number][] = [[-2.6, 0.92], [-2.45, 1.0], [-1.3, 1.1], [2.5, 1.02]], topAt = (z: number) => { let i = 1; while (i < 3 && z > body[i][0]) i++; const [z0, h0] = body[i - 1], [z1, h1] = body[i]; return h0 + (h1 - h0) * (z - z0) / (z1 - z0); }, low = (z: number) => Math.max(0.45, ...[-1.6, 1.5].map(c => Math.abs(z - c) < 0.5 ? 0.38 + Math.sqrt(0.25 - (z - c) ** 2) : 0));
      for (const s of [-1, 1]) { for (let k = 0; k < 51; k++) { const z0 = -2.6 + k * 0.1, z1 = z0 + 0.1; b.quad([s * 0.9, y + low(z0), z0], [s * 0.9, y + low(z1), z1], [s * 0.9, y + topAt(z1), z1], [s * 0.9, y + topAt(z0), z0], SAND); if (low(z0) > 0.45 || low(z1) > 0.45) b.quad([s * 0.9, y + low(z0), z0], [s * 0.9, y + low(z1), z1], [s * 0.6, y + low(z1), z1], [s * 0.6, y + low(z0), z0], BLACK); } }
      hull(b, 0.9, [[-2.6, y + 0.5, y + 0.92], [-2.45, y + 0.5, y + 1.0], [-1.3, y + 0.9, y + 1.1]], SAND, SAND); b.box(0, 2.48, 0.9, y + 0.5, y + 1.02, 0.03, SAND);
      // Cabin: pillars, glass all round, roof, mirrors, door lines and handles
      const z = [-1.35, -0.75, 0.42, 0.55], P2 = (s: number, h: number, q: number, o = 0): P => [s * (0.84 - (h - 1.1) * 0.12 + o), y + h, q];
      hull(b, 0.8, [[z[0], y + 1.05, y + 1.1], [z[1], y + 1.05, y + 1.66], [z[2], y + 1.05, y + 1.68], [z[3], y + 1.05, y + 1.6]], SAND, SAND);
      b.quad([-0.7, y + 1.17, -1.32], [0.7, y + 1.17, -1.32], [0.68, y + 1.6, -0.84], [-0.68, y + 1.6, -0.84], GLASS); b.quad([-0.65, y + 1.18, 0.57], [0.65, y + 1.18, 0.57], [0.62, y + 1.56, 0.58], [-0.62, y + 1.56, 0.58], GLASS);
      for (const s of [-1, 1]) {
        b.quad(P2(s, 1.14, -1.12), P2(s, 1.14, -0.2), P2(s, 1.58, -0.2, 0.02), P2(s, 1.58, -0.72, 0.02), GLASS); b.quad(P2(s, 1.14, -0.12), P2(s, 1.14, 0.4), P2(s, 1.58, 0.36, 0.02), P2(s, 1.58, -0.12, 0.02), GLASS);
        for (const q of [-1.05, -0.16, 0.45]) b.rod([s * 0.905, y + 0.55, q], [s * 0.905, y + 1.08, q], 0.008, BLACK, 3); for (const q of [-0.3, 0.32]) b.box(s * 0.91, q, 0.012, y + 0.96, y + 0.99, 0.06, BLACK);
        b.box(s * 1.0, -1.0, 0.09, y + 1.14, y + 1.28, 0.03, BLACK); lamp(b, s * 0.68, y + 0.78, -2.62, 0.09); b.box(s * 0.82, 2.52, 0.05, y + 0.7, y + 0.95, 0.02, 0x9c3a2c); b.box(s * 0.88, 0, 0.05, y + 0.4, y + 0.46, 1.0, BLACK);
        b.rod([s * 0.72, y + 1.05, 0.72], [s * 0.72, y + 1.75, 0.72], 0.03, BLACK, 6);
      }
      b.rod([-0.72, y + 1.75, 0.72], [0.72, y + 1.75, 0.72], 0.03, BLACK, 6); for (const x of [-0.4, -0.14, 0.14, 0.4]) lamp(b, x, y + 1.82, 0.7, 0.07);
      b.box(0, -2.68, 0.86, y + 0.45, y + 0.6, 0.06, BLACK); for (let k = 0; k < 4; k++) b.box(0, -2.61, 0.48, y + 0.66 + k * 0.06, y + 0.69 + k * 0.06, 0.02, BLACK); b.box(0, 2.6, 0.8, y + 0.42, y + 0.54, 0.06, BLACK);
      // Load bed with ribs, spare wheel, cans and boxes
      b.box(0, 1.5, 0.8, y + 0.72, y + 0.78, 0.95, BLACK); for (const s of [-1, 1]) b.box(s * 0.84, 1.52, 0.06, y + 0.78, y + 1.07, 0.98, SAND); b.box(-0.55, 2.1, 0.2, y + 0.78, y + 1.12, 0.3, 0x4f5b3a); for (const q of [0.8, 1.02]) b.box(0.6, q, 0.14, y + 0.78, y + 1.18, 0.08, 0x4a5336); b.lathe('y', [0.45, y + 0.8, 1.95], [[0, 0], [0, 0.34, BLACK], [0.08, 0.36], [0.18, 0.34], [0.18, 0.2, METAL], [0.12, 0]], BLACK, 16);
      // Launch tubes on a stand in the back
      t.drum('y', [0, -0.27, 0], 0, 0.06, 0.24, METAL, 14); t.rod([0, -0.25, 0], [0, 0.7, 0], 0.06, METAL, 10); t.box(0, 0, 0.2, 0.64, 0.72, 0.14, METAL);
      for (const s of [-0.14, 0.14]) t.lathe('z', [s, 0.82, 0], [[-0.98, 0, BLACK], [-0.98, 0.095, DARK], [-0.85, 0.095], [-0.85, 0.078], [0.7, 0.078, BLACK], [0.7, 0.095], [0.82, 0.095], [0.82, 0]], DARK, 14); t.box(0.02, 0.1, 0.06, 0.92, 1.06, 0.14, GREY); t.rod([0, 0.68, 0.35], [0, 0.42, 0.5], 0.025, BLACK, 6); t.box(-0.32, -0.1, 0.05, 0.75, 0.92, 0.12, GLASS);
      at = [0, y + 1.05, 1.5]; this.sway = 1.3;
    }
    const body = b.mesh();
    this.meshes.push(body);
    this.group.add(body);
    if (!at) return;
    this.turret = t.mesh();
    this.turret.position.set(...at);
    if (this.dish) { this.turret.add(this.dish); this.meshes.push(this.dish); }
    this.meshes.push(this.turret);
    this.group.add(this.turret);
  }
  /** Put the antenna up, or lay it flat on the roof. */
  private lift(up: number, turn: number) {
    this.mast!.position.set(0, -HEIGHTS.mast + 2.3 + up * 3, 0.6);
    this.dish!.position.y = 0.3 + up * 0.5;
    this.dish!.rotation.set((1 - up) * Math.PI / 2, turn, 0, 'YXZ');
  }
  update(time: number, dead = false, still = false) {
    if (this.mast) {
      const dt = Math.min(0.1, Math.max(0, time - this.then)), goal = still ? 0 : 1;
      this.then = time;
      this.raised += Math.min(dt / 4, Math.abs(goal - this.raised)) * Math.sign(goal - this.raised);
      this.lift(this.raised, dead ? 0.4 : this.raised > 0.95 ? time * 1.6 : 0);
    }
    for (const m of this.meshes) (m.material as THREE.MeshLambertMaterial).color.setHex(dead ? 0x3a3532 : 0xffffff);
    if (!this.turret) return;
    if (!dead) this.turret.rotation.set(0, Math.sin(time * 0.35 + this.what.length) * this.sway, 0);
    else this.turret.rotation.set(0.12, this.turret.rotation.y, 0.16);
    if (this.dish && !this.mast && !dead) this.dish.rotation.y = time * 2.2;
  }
}
