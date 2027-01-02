import * as THREE from 'three';
import { Afterburner } from './afterburner';
import { Nozzle } from './nozzle';
import { solid } from './light';
import { type Loadout, RAILS, type Store, seat } from '../sim/loadout';
import { MUZZLE } from '../sim/weapons';
import { podMesh } from './pod';
import { storeMesh } from './stores';
import { Hinged, type Pair, both } from './hinged';
import { type Hole, type P, type Paint, type Row, Shape, type Surface, placed } from './shape';
import { curve } from './shape';
import { EYE, bowZ } from '../cockpit/seat';
import type { Airframe } from '../sim/airframe';
import { type Nation, home } from '../sim/nation';
import { flag } from './flags';
import { GripenDamage } from './gripenDamage';
import { NEUTRAL, type Surfaces, gearStages, moveSurfaces } from './surfaces';

const UPPER = 0x87929b, LOWER = 0xa4adb3, PANEL = 0x5b646c, DARK = 0x15181c, METAL = 0x4b4e55, GLASS = 0x2d4a5c;
/** How high the middle of the engine lies. */
const ENGINE = -0.34;
const BLUE = 0x2f6fc4, YELLOW = 0xf2cf3a, JOINT = 0x6b757e, RADOME = 0x949da4, TUB = 0x23282c, OLIVE = 0x4f5842, WHITE = 0xd5d8d6, TYRE = 0x1b1d1f, STRIP = 0xb9c4a0;
/** The canopy: place along z, half width, top, bottom, squareness. It is widest halfway up, and there it meets the body in its frame. */
const GLAZING: Row[] = [[-5.5, 0.04, 0.24, 0.1, 2.2], [-5.0, 0.38, 0.54, 0.12, 2.2], [-4.5, 0.48, 0.87, -0.03, 2.2], [-3.85, 0.52, 0.94, -0.1, 2.2], [-3.1, 0.44, 0.82, 0.02, 2.3], [-2.55, 0.335, 0.69, 0.15, 2.4]];
const CANOPY = curve(GLAZING as number[][]);
/** Where the windscreen ends and the part that opens begins, on this line of the glass: along the bow, which leans towards the nose at the top. Below the sill it goes straight down. */
const bowOn = (glass: Surface) => { const known = new Map<number, number>(); return (v: number) => { const q = Math.min(0.5, Math.max(0, v > 0.75 ? 0 : v)); let z = known.get(q); if (z === undefined) { z = -4.5; for (let i = 0; i < 8; i++) z = EYE.z + bowZ(glass(z, q)[1] - EYE.y); known.set(q, z); } return z; }; };
/** The opening the pilot sits in, on whole sides of the skin, and how deep it is. Behind it lies the flat deck, as far back as `end`. The skin itself is open from `side` on and all the way back, so that nothing of it stands in the 3D cockpit. */
const WELL = { z0: -4.95, z1: -3.35, end: -2.6, v: 6 / 32, side: 5 / 32, deep: 0.42 };
/** The air brakes: a piece of the fuselage side itself, from and to along z, and half its height in turns. */
const BRAKE = { z0: 4.3, z1: 5.4, v: 2 / 32, gap: 0.012, thick: 0.045, well: 0.14 };
/** The openings for the landing gear on whole sides of the skin: from and to along z, and round the belly in turns. The left main one is the mirror image of the right one. */
const BAY = { nose: { z0: -4.6, z1: -2.84, v0: 23 / 32, v1: 25 / 32 }, main: { z0: -0.32, z1: 1.55, v0: 26 / 32, v1: 29 / 32 }, deep: 0.3, gap: 0.008, thick: 0.03 };
const mainBay = (s: number): [number, number] => s > 0 ? [BAY.main.v0, BAY.main.v1] : [1.5 - BAY.main.v1, 1.5 - BAY.main.v0];

/** The cannon low on the left: a groove in the skin that deepens towards the muzzle, just ahead of the air intake. Two sides of the skin wide. `mouth`: where the muzzle is. */
const GUN_BAY = { z0: -5.2, z1: -3.1, v0: 19 / 32, v1: 21 / 32, mouth: MUZZLE.z, deep: 0.15 };

/** The air intakes: where the lip is, and the tunnel behind it as place along z, inner and outer wall, top and bottom. */
const INTAKE = { lip: -3.2, tunnel: [[-3.2, 0.851, 1.219, -0.018, -0.882], [-2.7, 0.86, 1.2, -0.03, -0.87], [-2.2, 0.905, 1.19, -0.05, -0.85], [-1.6, 0.965, 1.17, -0.1, -0.8]] };
/** Where the leading edge of the wing steps forward: outside the outer pylon. The flaps are split further in, at 2.65. */
const TOOTH = 3.15;

/** The furthest a wheel turns from one picture to the next, in radians. */
const FASTEST = 0.42;

/** The four sides around a field of a curved surface, between two depths below it. */
function rim(q: Shape, on: Surface, z0: number, z1: number, v0: number, v1: number, up: number, down: number, hex: number, n = 6) {
  for (const z of [z0, z1]) q.patch((d, v) => on(z, v, d), up, down, v0, v1, hex, { lift: 0, nv: n });
  for (const v of [v0, v1]) q.patch((d, z) => on(z, v, d), up, down, z0, z1, hex, { lift: 0, nv: n });
}
/** What the open air brake uncovers: a shallow well with ribs. `v` is 0 on the right side, 0.5 on the left. */
function brakeWell(q: Shape, hull: Surface, v: number) {
  const { z0, z1, well } = BRAKE, a = v - BRAKE.v, c = v + BRAKE.v;
  q.patch(hull, z0, z1, a, c, 0x343a3f, { lift: -well, nu: 6, nv: 6 });
  rim(q, hull, z0, z1, a, c, 0, -well, PANEL);
  for (const z of [4.52, 4.86, 5.18]) for (const [e, f] of [[a, v - 0.012], [v + 0.012, c]]) { q.patch(hull, z, z + 0.03, e, f, JOINT, { lift: -well + 0.04, nv: 3 }); rim(q, hull, z, z + 0.03, e, f, -well + 0.04, -well, JOINT, 3); }
}
/** The air brake: the same skin as around it, so that closed it only shows as a fine gap. */
function brakePanel(q: Shape, hull: Surface, v: number) {
  const { gap, thick } = BRAKE, z0 = BRAKE.z0 + gap, z1 = BRAKE.z1 - gap, w = BRAKE.v - gap / 4.5, a = v - w, c = v + w, upper = v ? [a, v] : [v, c], lower = v ? [v, c] : [a, v];
  q.patch(hull, z0, z1, upper[0], upper[1], UPPER, { lift: 0, nu: 6, nv: 4 }); q.patch(hull, z0, z1, lower[0], lower[1], LOWER, { lift: 0, nu: 6, nv: 4 });
  q.patch(hull, z0, z1, a, c, LOWER, { lift: -thick, nu: 6, nv: 6 });
  rim(q, hull, z0, z1, a, c, 0, -thick, PANEL);
  // Stiffeners on the back, and the bracket for the piston
  for (const [e, f, g, h] of [[z0 + 0.06, z1 - 0.06, v - 0.042, v - 0.036], [z0 + 0.06, z1 - 0.06, v + 0.036, v + 0.042], [4.7, 4.73, v - 0.036, v + 0.036], [5.24, 5.27, v - 0.036, v + 0.036]]) { q.patch(hull, e, f, g, h, JOINT, { lift: -thick - 0.03, nu: 4, nv: 2 }); rim(q, hull, e, f, g, h, -thick, -thick - 0.03, JOINT, 4); }
  for (const s of [-1, 1]) q.patch((d, z) => hull(z, v + s * 0.007, d), -thick, -thick - 0.06, 5.0, 5.1, METAL, { lift: 0 });
}

/** What the open gear doors uncover: a well with ribs. */
function gearBay(q: Shape, hull: Surface, z0: number, z1: number, v0: number, v1: number) {
  const { deep } = BAY, n = 5;
  q.patch(hull, z0, z1, v0, v1, 0x343a3f, { lift: -deep, nu: 6, nv: 4 });
  rim(q, hull, z0, z1, v0, v1, 0, -deep, PANEL);
  for (let k = 1; k < n; k++) { const z = z0 + (z1 - z0) * k / n; q.patch(hull, z, z + 0.03, v0, v1, JOINT, { lift: -deep + 0.03, nv: 4 }); rim(q, hull, z, z + 0.03, v0, v1, -deep + 0.03, -deep, JOINT, 4); }
}

/** The groove the rounds fly along, and the barrel at its end. */
function gunBay(q: Shape, hull: Surface) {
  const { z0, z1, v0, v1, mouth, deep } = GUN_BAY, mid = (v0 + v1) / 2, n = 12;
  // Shallow in front and rounded across, with a dark recess around the barrel.
  const depth = (z: number) => 0.004 + (deep - 0.004) * Math.min(1, (z - z0) / (mouth - z0)) ** 1.5;
  const floor: Surface = (z, v, lift = 0) => hull(z, v, lift - depth(z) * (0.45 + 0.55 * Math.sqrt(Math.max(0, 1 - ((v - mid) / (v1 - mid)) ** 2))));
  const soot: Paint = p => p[2] > mouth - 0.05 ? DARK : p[2] > mouth - 0.45 ? PANEL : p[2] > mouth - 0.9 ? JOINT : LOWER;
  q.patch(floor, z0, z1, v0, v1, soot, { lift: 0, nu: n * 2, nv: 6 });
  for (const v of [v0, v1]) q.patch((k, z) => { const a = hull(z, v), b = floor(z, v); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z]; }, 0, 1, z0, z1, soot, { lift: 0, nv: n * 2 });
  q.patch((k, v) => { const a = hull(z1, v), b = floor(z1, v); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, z1]; }, 0, 1, v0, v1, DARK, { lift: 0, nv: 6 });
  q.lathe('z', [MUZZLE.x, MUZZLE.y, 0], [[z1, 0.05], [mouth + 0.1, 0.05], [mouth + 0.09, 0.062], [mouth, 0.062], [mouth, 0.03, DARK], [mouth + 0.12, 0.028, DARK], [mouth + 0.12, 0]], METAL, 14);
}

/**
 * Gripen E, modelled by hand from published dimensions: 15.2 m long, 8.6 m span,
 * 4.5 m tall on its wheels, about 31 square metres of wing. Nose points to -Z.
 * Angles without a published figure are estimated by eye.
 */
export class Gripen {
  readonly group = new THREE.Group();
  private flags: Record<'ukraine' | 'sweden', THREE.Object3D>;
  /** Paint a nation's colours on the fin. */
  wear(nation: Nation) { this.flags.ukraine.visible = nation === 'ukraine'; this.flags.sweden.visible = nation === 'sweden'; }
  /** Moving parts, hinged where the real ones are. */
  readonly parts: { canard: Pair; inner: Pair; outer: Pair; slatIn: Pair; slatOut: Pair; brake: Pair; rudder: Hinged };
  private pistons: { group: THREE.Group; bar: THREE.Mesh; end: THREE.Vector3; panel: THREE.Mesh }[] = [];
  private angles: Surfaces = NEUTRAL;
  private pod = podMesh();
  /** One mesh per station and store, built when first needed. */
  private stores = RAILS.map(() => new Map<Store, THREE.Mesh>());
  private hung: (Store | null)[] = RAILS.map(() => null);
  setStores(l: Loadout) {
    l.rails.forEach((w, i) => {
      if (w === this.hung[i]) return;
      const old = this.hung[i], all = this.stores[i];
      if (old) all.get(old)!.visible = false;
      if (w && !all.has(w)) { const m = storeMesh(w), { x, y, z, roll } = seat(i, w); m.position.set(x, y, z); m.rotation.z = roll; all.set(w, m); this.group.add(m); }
      if (w) all.get(w)!.visible = true;
      this.hung[i] = w;
    });
    this.pod.visible = l.pod;
    if (this.damage.lost) this.drop();
  }
  /** Holes, torn skin and soot. */
  private damage!: GripenDamage;
  /** What has just come off it, for the world to let fall. */
  get shed() { return this.damage.shed; }
  /** Show what hits have done to it. Without an airframe it is whole. */
  hurt(f?: Airframe, burnt = false) { if (this.damage.show(f, burnt)) { this.nozzle.mesh.material.color.setScalar(f ? [1, 0.6, 0.35][f.state('engine')] : 1); this.nozzle.mesh.visible = this.damage.lost !== 'fuselage'; this.drop(); } }
  /** Work out ahead of time how its skin can tear. */
  prepare() { this.damage.prepare(); }
  /** What hung on a wing goes with it. */
  private drop() {
    const { lost } = this.damage;
    this.pistons.slice(0, 2).forEach(p => { p.group.visible = lost !== 'fuselage'; });
    this.hung.forEach((w, i) => { const m = w && this.stores[i].get(w); if (m) m.visible = !(lost === 'left' && m.position.x < -1.7 || lost === 'right' && m.position.x > 1.7); });
  }
  /** Seen from the seat, the glass around you is left out. */
  set fromSeat(on: boolean) { this.glass.visible = !on && !this.gone; }
  private glass = new THREE.Group();
  private pilot!: THREE.Mesh;
  private well!: THREE.Mesh;
  /** Parked on the ground, nobody sits in it yet. */
  set manned(on: boolean) { this.pilot.visible = on; }
  /** The legs with their wheels and struts. Out of sight once the doors are shut. */
  private gear = new THREE.Group();
  private legs: { part: Hinged; angle: number }[] = [];
  private doors: { part: Hinged; angle: number }[] = [];
  private wheels = -1;
  /** The wheels themselves, turning on their axles, and how fast their treads run in metres per second. */
  private rims: { mesh: THREE.Mesh; r: number }[] = [];
  private spin = 0;
  private last: THREE.Vector3 | null = null;
  private flame: Afterburner;
  readonly nozzle = new Nozzle(ENGINE);

  constructor() {
    const b = new Shape(), flash = new Shape(), cross = new Shape();
    const upper: Paint = p => p[2] < -6.8 ? RADOME : UPPER, lower: Paint = p => p[2] < -6.8 ? RADOME : LOWER;
    // Fuselage: z, half width, top, bottom, squareness
    const hull = b.skin([[-8.6, 0.015, -0.435, -0.465, 2], [-7.75, 0.045, -0.39, -0.49, 2], [-7.6, 0.09, -0.34, -0.53, 2], [-6.8, 0.34, -0.12, -0.8, 2], [-5.7, 0.5, 0.12, -1.0, 2.2],
      [-5, 0.61, 0.34, -1.09, 3.4], [-4.4, 0.69, 0.42, -1.14, 4.2], [-3.6, 0.73, 0.43, -1.19, 3.6], [-3, 0.76, 0.43, -1.22, 3.5], [-1, 0.98, 0.41, -1.27, 3.2], [2.2, 1.04, 0.42, -1.22, 3], [4.6, 0.8, 0.32, -1.02, 2.5], [5.75, 0.62, 0.2, -0.88, 2]], [upper, lower], { sides: 32, back: false, holes: [...[0, 0.5].map((v): Hole => [BRAKE.z0, BRAKE.z1, v - BRAKE.v, v + BRAKE.v]), [WELL.z0, WELL.end, WELL.side, 0.5 - WELL.side], [BAY.nose.z0, BAY.nose.z1, BAY.nose.v0, BAY.nose.v1], [GUN_BAY.z0, GUN_BAY.z1, GUN_BAY.v0, GUN_BAY.v1], ...[-1, 1].map((s): Hole => [BAY.main.z0, BAY.main.z1, ...mainBay(s)])] });
    // The joints between its panels, all round and lengthwise
    // They leave out the openings for the landing gear.
    const [left, right] = [mainBay(-1), mainBay(1)];
    b.patch(hull, 0.4, 0.428, right[1], 1 + left[0], JOINT, { nv: 24 }); b.patch(hull, 0.4, 0.428, left[1], right[0], JOINT, { nv: 6 });
    for (const z of [-6.8, -5.75, -1.6, 2.2, 3.7]) b.patch(hull, z, z + 0.028, 0, 1, JOINT, { nv: 32 });
    // This one stops at the canopy.
    b.patch(hull, -3.0, -2.972, 0.34, BAY.nose.v0, JOINT, { nv: 14 }); b.patch(hull, -3.0, -2.972, BAY.nose.v1, 1.16, JOINT, { nv: 14 });
    for (const v of [0, 0.5]) b.patch(hull, 4.9, 4.928, v + BRAKE.v, v + 0.5 - BRAKE.v, JOINT, { nv: 12 });
    for (const v of [0.07, 0.43]) b.patch(hull, -5.7, 4.9, v, v + 0.0035, JOINT, { nu: 20 });
    for (const v of [0.6, 0.9]) { for (const [from, to] of v < 0.75 ? [[-5.7, GUN_BAY.z0], [GUN_BAY.z1, BAY.main.z0]] : [[-5.7, BAY.main.z0]]) b.patch(hull, from, to, v, v + 0.0035, JOINT, { nu: 12 }); b.patch(hull, BAY.main.z1, 4.9, v, v + 0.0035, JOINT, { nu: 8 }); }
    // Hatches, vents, the cannon, and warning strips
    for (const side of [0, 1]) {
      const at = (v: number) => side ? 0.5 - v : v;
      for (const [z, l, v, h] of [[-6.4, 0.55, 0.02, 0.06], [-5.2, 0.7, -0.05, 0.07], [3.0, 0.5, 0.02, 0.05], [3.8, 0.42, -0.06, 0.06]]) b.frame(hull, z, z + l, Math.min(at(v), at(v + h)), Math.max(at(v), at(v + h)), 0.022, 0.0035, JOINT, 3, 3);
      b.patch(hull, -4.95, -4.25, Math.min(at(-0.02), at(0.0)), Math.max(at(-0.02), at(0.0)), STRIP, { nu: 3, nv: 1 });
      b.patch(hull, 4.05, 4.65, Math.min(at(0.078), at(0.1)), Math.max(at(0.078), at(0.1)), DARK, { nu: 3 });
      brakeWell(b, hull, side ? 0.5 : 0);
      for (let k = 0; k < 4; k++) b.patch(hull, 3.05 + k * 0.13, 3.12 + k * 0.13, Math.min(at(0.1), at(0.15)), Math.max(at(0.1), at(0.15)), DARK, { nv: 3 });
    }
    gearBay(b, hull, BAY.nose.z0, BAY.nose.z1, BAY.nose.v0, BAY.nose.v1); for (const v of [left, right]) gearBay(b, hull, BAY.main.z0, BAY.main.z1, ...v);
    gunBay(b, hull);
    // The dark tray the pilot sits in, as wide as the canopy over it
    const across = (z: number, x: number) => { let a = 0, b = 0.25; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; if (hull(z, m)[0] > x) a = m; else b = m; } return a; }, tray = (z: number) => across(z, CANOPY(z)[0] - 0.02), rim = (z: number) => across(z, CANOPY(z)[0]);
    const deck = (z: number, v: number, lift?: number) => { const t = tray(z); return hull(z, t + (0.5 - 2 * t) * v, lift); };
    b.patch(deck, -5.15, WELL.z0, 0, 1, TUB, { nu: 3, nv: 10, lift: 0.008 });
    // The skin goes on up to the frame of the canopy. Inside it a dark sill, then the walls and floor of the opening, and the deck behind it. The 3D cockpit takes the place of these when you climb in.
    const well = new Shape();
    const down = (z: number, v: number, d: number): P => { const [x, y] = hull(z, v); return [x, y - d, z]; }, { z0, z1, end, v: edge, side: low, deep } = WELL;
    well.patch(deck, z1, end, 0, 1, TUB, { nu: 8, nv: 10, lift: 0.008 });
    for (const s of [0, 1]) {
      const v = (q: number) => s ? 0.5 - q : q, strip = (from: (z: number) => number, to: (z: number) => number): Surface => (z, k, lift) => hull(z, v(from(z) + (to(z) - from(z)) * (s ? 1 - k : k)), lift);
      b.patch(strip(() => low - 0.003, rim), z0, end, 0, 1, UPPER, { nu: 18, nv: 4, lift: 0.001 }); well.patch(strip(rim, tray), z0, end, 0, 1, UPPER, { nu: 18, lift: 0.001 });
      well.patch((z, k, lift) => hull(z, v(tray(z) + (edge - tray(z)) * (s ? 1 - k : k)), lift), z0, z1, 0, 1, TUB, { nu: 12, nv: 2, lift: 0.008 });
      well.patch((z, k) => down(z, v(edge), (s ? 1 - k : k) * deep), z0, z1, 0, 1, TUB, { nu: 12, lift: 0 }); well.patch((z, k) => down(z, v(edge), (s ? k : 1 - k) * deep), z0, z1, 0, 1, TUB, { nu: 12, lift: 0 });
    }
    well.patch((z, v) => down(z, v, deep), z0, z1, edge, 0.5 - edge, TUB, { nu: 8, nv: 6, lift: 0 });
    for (const z of [z0, z1]) for (const t of [0, 1]) well.patch((k, v) => down(z, v, (t ? 1 - k : k) * deep), 0, 1, edge, 0.5 - edge, TUB, { nv: 6, lift: 0 });
    this.well = well.mesh();
    // Spine from the canopy to the fin
    const spine = b.skin([[-2.6, 0.33, 0.69, 0.1, 2.4], [-1.6, 0.3, 0.69, 0.15, 2.4], [0.5, 0.25, 0.66, 0.2, 2.4], [3.4, 0.17, 0.6, 0.2, 2.2], [5.4, 0.08, 0.34, 0.14, 2]], UPPER, { sides: 18 });
    for (const z of [-1.7, -0.2, 1.3]) b.patch(spine, z, z + 0.025, 0.02, 0.48, JOINT, { nv: 10 });
    for (let k = 0; k < 5; k++) b.patch(spine, -1.35 + k * 0.12, -1.28 + k * 0.12, 0.17, 0.33, DARK, { nv: 4 });
    // Antennas: blades above and below, and small lamps
    b.foil([[0, 0.66, -0.6], [0, 0.66, -0.18]], [[0, 1.02, -0.24], [0, 1.02, -0.06]], [0.018, 0.008], PANEL, { up: [1, 0, 0], chord: 6, span: 1 });
    for (const [z, y, h] of [[-5.5, -1.0, -0.18], [2.9, -1.16, -0.16]]) b.foil([[0, y, z], [0, y, z + 0.32]], [[0, y + h, z + 0.16], [0, y + h, z + 0.34]], [0.015, 0.008], PANEL, { up: [1, 0, 0], chord: 4, span: 1 });
    // Infrared search sensor ahead of the windscreen
    b.lathe('z', [0, 0.12, -5.68], [[-0.2, 0.0], [-0.17, 0.06], [-0.1, 0.1], [0, 0.12], [0.1, 0.115, PANEL], [0.3, 0.05], [0.42, 0]], GLASS, 14);
    for (const [x, y] of [[0.09, -0.5], [-0.09, -0.5], [0.12, -0.38], [-0.12, -0.38]]) b.rod([x, y, -7.2], [x * 2.1, y - 0.02, -7.32], 0.012, METAL, 5);

    // The fixed collar of the engine. The petals behind it move: see nozzle.ts.
    b.lathe('z', [0, ENGINE, 0], [[5.6, 0.6], [5.85, 0.6, METAL], [5.92, 0.575]], PANEL, 28);

    for (const s of [-1, 1]) {
      const p = (x: number, y: number, z: number): P => [s * x, y, z];
      // Air intakes: a thin lip that stands clear of the fuselage, so that the slow air along the skin passes between them. Its inner edge reaches furthest forward.
      b.through(([x, y, z]) => [x, y, z + (z < -1.8 ? (Math.abs(x) - 1.03) * 0.4 * Math.min(1, (-1.8 - z) / 1.2) : 0)], () => {
        const lip = INTAKE.lip, duct = b.skin([[lip, 0.2, 0, -0.9, 6, s * 1.035], [-2.7, 0.217, 0.07, -0.91, 6, s * 1.015], [-2.2, 0.24, 0.1, -0.92, 6, s * 0.985], [-1.2, 0.25, 0.06, -0.94, 5.5, s * 0.955], [0, 0.25, -0.01, -0.95, 5, s * 0.93], [1.8, 0.2, -0.06, -0.92, 4, s * 0.88], [3.1, 0.1, -0.15, -0.8, 3, s * 0.82]], [UPPER, LOWER], { sides: 24, front: false });
        // The tunnel stays outside the fuselage, which gets wider behind the lip: its inner wall swings out with it.
        const inside = INTAKE.tunnel.map(([z, inner, outer, top, bottom]): Row => [z, (outer - inner) / 2, top, bottom, 6, s * (outer + inner) / 2]);
        const tunnel = b.skin(inside, p => p[2] < lip + 0.12 ? 0x4a5157 : p[2] < lip + 0.35 ? 0x23272b : 0x0d0f11, { sides: 24, steps: 6, front: false, inside: true });
        b.patch((u, v) => { const a = duct(lip, v), c = tunnel(lip, v); return [a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u, lip - 0.012 * Math.sin(Math.PI * u)]; }, 0, 1, 0, 1, 0x9ca5ab, { lift: 0, nu: 2, nv: 48 });
        for (const z of [-2.4, -1.1, 0.6]) b.patch(duct, z, z + 0.025, s > 0 ? -0.25 : 0.25, s > 0 ? 0.25 : 0.75, JOINT, { nv: 12 });
        b.frame(duct, -0.9, 0.3, s > 0 ? -0.05 : 0.47, s > 0 ? 0.03 : 0.55, 0.022, 0.004, JOINT, 3, 2);
      });
      // Cropped delta with a dogtooth outside the outer pylon
      const y = -0.1, inner = b.foil([p(0.85, y, -1.18), p(0.85, y, 3.36)], [p(2.65, y - 0.06, 1.25), p(2.65, y - 0.06, 3.25)], [0.15, 0.08], [UPPER, LOWER], { part: [0.07, 0.83], part2: [0.11, 0.735], chord: 10, span: 6 });
      const ty = y - 0.08, middle = b.foil([p(2.65, y - 0.06, 1.25), p(2.65, y - 0.06, 3.25)], [p(TOOTH, ty, 1.93), p(TOOTH, ty, 3.216)], [0.08, 0.065], [UPPER, LOWER], { part: [0.11, 0.735], part2: [0.137, 0.66], chord: 10, span: 2 });
      const outer = b.foil([p(TOOTH, ty, 1.72), p(TOOTH, ty, 3.216)], [p(4.12, y - 0.12, 2.87), p(4.12, y - 0.12, 3.15)], [0.065, 0.035], [UPPER, LOWER], { part: [0.124, 0.69], part2: [0.156, 0.375], chord: 8, span: 4 });
      // Dark tooth where the leading edge steps forward
      b.quad(p(TOOTH + 0.004, ty + 0.025, 1.47), p(TOOTH + 0.004, ty + 0.03, 1.93), p(TOOTH + 0.004, ty - 0.03, 1.93), p(TOOTH + 0.004, ty - 0.025, 1.47), PANEL);
      for (const f of [inner.top, inner.bottom]) {
        for (const v of [0.3, 0.66, 0.985]) b.patch(f, 0, 1, v, v + 0.013, JOINT, { nu: 10 });
        for (const u of [0.06, 0.5, 0.93]) b.patch(f, u, u + 0.012, 0.1, 1, JOINT, { nv: 6 });
        b.frame(f, 0.58, 0.8, 0.38, 0.58, 0.01, 0.012, JOINT);
      }
      for (const f of [middle.top, middle.bottom]) b.patch(f, 0.5, 0.512, 0, 1, JOINT, { nv: 2 });
      for (const f of [outer.top, outer.bottom]) { b.patch(f, 0, 1, 0.45, 0.47, JOINT, { nu: 8 }); b.patch(f, 0.55, 0.57, 0, 0.45, JOINT, { nv: 4 }); b.patch(f, 0.35, 0.65, 0.84, 0.89, STRIP, { nu: 2 }); }
      // Fairings of the flap drives under the wing
      for (const [x, z] of [[1.5, 3.3], [2.45, 3.2], [3.4, 3.15]]) b.skin([[z - 0.75, 0.01, y - 0.1, y - 0.13], [z - 0.3, 0.06, y - 0.06, y - 0.24], [z + 0.15, 0.05, y - 0.06, y - 0.2], [z + 0.4, 0.01, y - 0.09, y - 0.12]], LOWER, { sides: 10, steps: 2, x: s * x });
      // Wingtip rail with the lamp through it, above and below because a missile hangs on its outer side, and warning receivers at both ends
      b.skin([[1.2, 0.035, y - 0.09, y - 0.15, 3], [1.5, 0.09, y - 0.04, y - 0.2, 3], [4.15, 0.09, y - 0.04, y - 0.2, 3], [4.45, 0.05, y - 0.07, y - 0.17, 3]], [PANEL, PANEL], { sides: 14, steps: 3, x: s * 4.21 });
      b.drum('y', p(4.2, y - 0.12, 2.6), -0.1, 0.1, 0.035, s < 0 ? 0xc23a30 : 0x2f9a58, 10);
      b.lathe('z', p(4.21, y - 0.12, 4.45), [[0, 0.05], [0.06, 0.035], [0.08, 0]], DARK, 10);
      // Weapon pylons: a slim body with a shoe at its foot
      for (const [x, z] of [[1.95, 1.1], [3.05, 2.2]]) {
        b.foil([p(x, y - 0.05, z), p(x, y - 0.05, Math.min(3.2, z + 1.6))], [p(x, y - 0.36, z + 0.2), p(x, y - 0.36, Math.min(3.15, z + 1.45))], [0.06, 0.05], PANEL, { up: [1, 0, 0], span: 1 });
        b.box(s * x, z + 0.75, 0.045, y - 0.5, y - 0.34, 0.65, JOINT);
        for (const d of [0.35, 1.1]) b.box(s * x, z + d, 0.09, y - 0.5, y - 0.46, 0.04, DARK);
      }
      // Two stations under the body
      b.box(s * 0.42, 1.2, 0.05, -1.36, -1.12, 0.65, PANEL);
    }
    // Single fin with an air scoop at its foot. The warning antenna sits below its tip, and above it the fin goes on narrower.
    const fin = b.foil([[0, 0.36, 1.45], [0, 0.36, 4.49]], [[0, 1.72, 3.56], [0, 1.72, 4.81]], [0.11, 0.055], UPPER, { up: [1, 0, 0], part: [0, 0.8], part2: [0, 0.73], chord: 10, span: 6 });
    b.foil([[0, 1.72, 3.95], [0, 1.72, 5.25]], [[0, 2.1, 4.5], [0, 2.1, 5.27]], [0.05, 0.025], UPPER, { up: [1, 0, 0], chord: 8, span: 2 });
    for (const f of [fin.top, fin.bottom]) {
      for (const v of [0.22, 0.52, 0.8]) b.patch(f, 0, 1, v, v + 0.014, JOINT, { nu: 10 });
      b.patch(f, 0.6, 0.612, 0.08, 1, JOINT, { nv: 6 }); b.frame(f, 0.66, 0.88, 0.28, 0.46, 0.012, 0.014, JOINT);
      b.patch(f, 0.3, 0.7, 0.86, 0.9, STRIP, { nu: 3 });
      // Ukrainian or Swedish colours on both sides of the fin
      flag(cross, f, 'sweden', 3.62, 1.2, 0.42);
      flash.patch(f, 0.18, 0.72, 0.67, 0.76, BLUE, { nu: 5, lift: 0.02 }); flash.patch(f, 0.18, 0.72, 0.58, 0.67, YELLOW, { nu: 5, lift: 0.02 });
    }
    b.skin([[3.55, 0.02, 1.75, 1.69], [3.75, 0.065, 1.8, 1.64], [4.8, 0.075, 1.81, 1.63], [5.3, 0.06, 1.79, 1.65], [5.42, 0.03, 1.75, 1.69]], PANEL, { sides: 14, steps: 3 });
    b.skin([[0.9, 0.04, 0.68, 0.5], [1.25, 0.11, 0.78, 0.4], [2.6, 0.09, 0.72, 0.3], [3.6, 0.02, 0.6, 0.3]], UPPER, { sides: 14, steps: 3 });
    b.lathe('z', [0, 0.7, 1.05], [[0, 0.045], [0.02, 0.0]], DARK, 10);
    b.drum('x', [0, 1.72, 5.4], -0.03, 0.03, 0.03, WHITE, 8);
    this.canopy();
    this.group.add(b.mesh(), this.well, this.glass);
    this.flags = { ukraine: flash.mesh(), sweden: cross.mesh() }; this.wear(home());
    this.group.add(this.flags.ukraine, this.flags.sweden, this.pod);

    this.parts = {
      canard: both([1.2, 0.03, -2.0], [2.25, 0.13, -2.0], (q, p) => {
        const f = q.foil([p(1.2, 0.03, -3.02), p(1.2, 0.03, -1.4)], [p(2.25, 0.13, -1.45), p(2.25, 0.13, -0.95)], [0.055, 0.02], [UPPER, LOWER], { span: 4 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0.1, 0.9, 0.88, 0.91, JOINT, { nu: 5 }); q.patch(g, 0.72, 0.74, 0.08, 0.88, JOINT, { nv: 4 }); }
        q.drum('x', p(1.2, 0.03, -2.0), p(-0.1, 0, 0)[0], p(0.03, 0, 0)[0], 0.1, PANEL, 14);
      }),
      inner: both([1, -0.1, 3.35], [2.65, -0.16, 3.25], (q, p) => {
        const f = q.foil([p(1, -0.1, 3.37), p(1, -0.1, 4.25)], [p(2.62, -0.16, 3.27), p(2.62, -0.16, 4.1)], [0.15, 0.08], [UPPER, LOWER], { part: [0.83, 1], part2: [0.735, 1], chord: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.08, 0, 1, PANEL, { nv: 4 }); for (const v of [0.33, 0.66]) q.patch(g, 0.08, 1, v, v + 0.012, JOINT, { nu: 3 }); }
      }),
      outer: both([2.65, -0.16, 3.25], [4.12, -0.22, 3.15], (q, p) => {
        const f = q.foil([p(2.68, -0.16, 3.27), p(2.68, -0.16, 4.1)], [p(4.08, -0.22, 3.17), p(4.08, -0.22, 3.95)], [0.08, 0.035], [UPPER, LOWER], { part: [0.75, 1], part2: [0.3, 1], chord: 6 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.08, 0, 1, PANEL, { nv: 4 }); q.patch(g, 0.08, 1, 0.5, 0.514, JOINT, { nu: 3 }); }
      }),
      slatIn: both([0.95, -0.1, -1.05], [2.65, -0.16, 1.25], (q, p) => {
        const f = q.foil([p(0.95, -0.1, -1.45), p(0.95, -0.1, -1.05)], [p(2.65, -0.16, 0.9), p(2.65, -0.16, 1.25)], [0.15, 0.08], [UPPER, LOWER], { part: [0, 0.07], part2: [0, 0.11], chord: 6 });
        const g = q.foil([p(2.65, -0.16, 0.9), p(2.65, -0.16, 1.25)], [p(TOOTH, -0.18, 1.59), p(TOOTH, -0.18, 1.93)], [0.08, 0.065], [UPPER, LOWER], { part: [0, 0.11], part2: [0, 0.137], chord: 6, span: 2 });
        for (const { top } of [f, g]) q.patch(top, 0.93, 1, 0, 1, PANEL, { nv: 4, lift: 0.006 });
      }),
      slatOut: both([TOOTH, -0.18, 1.72], [4.12, -0.22, 2.87], (q, p) => { const f = q.foil([p(TOOTH, -0.18, 1.38), p(TOOTH, -0.18, 1.72)], [p(4.12, -0.22, 2.67), p(4.12, -0.22, 2.87)], [0.065, 0.035], [UPPER, LOWER], { part: [0, 0.124], part2: [0, 0.156], chord: 6 }); q.patch(f.top, 0.93, 1, 0, 1, PANEL, { nv: 4, lift: 0.006 }); }),
      // Air brakes: the piece missing from the fuselage side, hinged at its front edge
      brake: ([-1, 1] as const).map(s => {
        const x = hull(BRAKE.z0, s > 0 ? 0 : 0.5)[0];
        return new Hinged([x, -0.65, BRAKE.z0], [x, 0, BRAKE.z0], q => brakePanel(q, hull, s > 0 ? 0 : 0.5));
      }) as Pair,
      rudder: new Hinged([0, 0.4, 4.5], [0, 1.72, 4.81], q => {
        const f = q.foil([[0, 0.42, 4.52], [0, 0.42, 5.25]], [[0, 1.61, 4.8], [0, 1.61, 5.28]], [0.11, 0.058], UPPER, { up: [1, 0, 0], part: [0.8, 1], part2: [0.73, 1], chord: 5 });
        for (const g of [f.top, f.bottom]) { q.patch(g, 0, 0.09, 0, 1, PANEL, { nv: 4 }); for (const v of [0.35, 0.68]) q.patch(g, 0.09, 1, v, v + 0.014, JOINT, { nu: 3 }); }
      }),
    };
    this.group.add(...Object.values(this.parts).flat().map(h => h.mesh));
    // The piston of each air brake, from the bottom of its well to the back of the panel
    this.parts.brake.forEach((h, i) => { const v = i ? 0 : 0.5; this.piston(this.group, hull(4.62, v, -BRAKE.well + 0.03), hull(5.05, v, -BRAKE.thick - 0.04), h.mesh, 0.036, METAL); });

    this.landingGear(hull);

    this.flame = new Afterburner([[0, ENGINE, 6.58]], 0.44);
    this.group.add(this.gear, this.nozzle.mesh, this.flame.group);
    this.damage = new GripenDamage([this.group.children[0], this.flags.ukraine, this.flags.sweden, ...Object.values(this.parts).flat().map(h => h.mesh)] as THREE.Mesh[], hull);
    this.group.add(this.damage.group);
  }

  /** Canopy, frame, seat and pilot: left out when you sit there yourself. */
  private canopy() {
    const g = new Shape(), i = new Shape(), who = new Shape();
    // The same shape as the 3D cockpit has inside: see EYE, TAIL and HOOP in cockpit/seat.ts.
    const glass = g.skin(GLAZING, 0x5d7f8d, { sides: 28, steps: 5 });
    const bow = bowOn(glass);
    i.patch((z, v, lift) => glass(bow(v) + z, v, lift), 0, 0.055, -0.012, 0.512, PANEL, { nv: 18 }); i.patch(glass, -2.64, -2.585, -0.012, 0.512, PANEL, { nv: 18 });
    for (const v of [-0.012, 0.488]) i.patch(glass, -5.35, -2.6, v, v + 0.024, PANEL, { nu: 24 });
    // Seat with its head box and pull handle; pilot in olive with a pale helmet and dark visor
    i.through(placed(0, 0, -3.5, -0.3), () => { i.box(0, 0, 0.2, 0.0, 0.62, 0.07, DARK); i.box(0, -0.02, 0.14, 0.55, 0.76, 0.09, PANEL); for (const s of [-1, 1]) i.box(s * 0.2, 0.02, 0.025, 0.05, 0.7, 0.05, METAL); });
    who.skin([[-4.0, 0.05, 0.42, 0.2], [-3.85, 0.17, 0.5, 0.1], [-3.68, 0.2, 0.48, 0.1], [-3.55, 0.12, 0.4, 0.15]], OLIVE, { sides: 14, steps: 2 });
    for (const s of [-1, 1]) { who.rod([s * 0.18, 0.42, -3.75], [s * 0.25, 0.25, -4.0], 0.05, OLIVE, 8); who.rod([s * 0.25, 0.25, -4.0], [s * 0.17, 0.25, -4.3], 0.04, OLIVE, 8); }
    who.skin([[-3.98, 0.03, 0.62, 0.55], [-3.93, 0.09, 0.69, 0.49], [-3.82, 0.115, 0.735, 0.47], [-3.7, 0.1, 0.71, 0.48], [-3.65, 0.02, 0.62, 0.56]], p => p[2] < -3.87 ? p[1] > 0.57 ? 0x181c22 : 0x34393c : WHITE, { sides: 16, steps: 3 });
    // Panel cover and head-up display
    i.skin([[-5.0, 0.14, 0.38, 0.1], [-4.65, 0.29, 0.49, 0.1], [-4.45, 0.31, 0.49, 0.1]], TUB, { sides: 14, steps: 2 });
    // The same as in the 3D cockpit: a flat box, two plates cut out like an N, and a leaning glass with an arched rim. See BASE, SIGHT and PLATE in cockpit/seat.ts.
    i.box(0, -4.635, 0.19, 0.45, 0.492, 0.08, DARK);
    const arch = Array.from({ length: 7 }, (_, k): [number, number, number] => { const u = k / 3 - 1, up = 0.022 * (1 - u * u); return [u * 0.168, 0.72 + up * 0.89, -4.512 + up * 0.46]; });
    arch.slice(1).forEach((p, k) => { const q = arch[k]; i.quad([q[0], 0.48, -4.636], [p[0], 0.48, -4.636], p, q, 0x6f9a86); i.rod(q, p, 0.003, DARK, 4); });
    for (const s of [-1, 1]) { const x = s * 0.176, bar = (...line: [y: number, z: number][]) => line.slice(1).forEach(([y, z], k) => i.rod([x, ...line[k]], [x, y, z], 0.008, DARK, 4)); bar([0.47, -4.58], [0.56, -4.578], [0.65, -4.555], [0.722, -4.512], [0.49, -4.632], [0.47, -4.655]); bar([0.47, -4.655], [0.62, -4.655], [0.718, -4.615], [0.55, -4.615]); }
    const pane = g.mesh(), m = pane.material as THREE.MeshLambertMaterial;
    m.transparent = true; m.opacity = 0.42; m.depthWrite = false;
    this.pilot = who.mesh();
    this.glass.add(i.mesh(), this.pilot, pane);
  }

  /**
   * The canopy for climbing in: the windscreen stays, and the rest swings over to the pilot's left on hinges along the sill. The panes are apart from
   * the frames, so that they can be drawn last. While `boarding` is on, seat and tub are left out: the 3D cockpit stands there.
   */
  lid() { return lid(); }
  /** Nobody is in it any more: canopy, seat and pilot are gone, and only the windscreen stays. */
  set left(on: boolean) {
    if (this.gone === on) return;
    this.gone = on; this.glass.visible = !on;
    if (on && !this.screen) { const { frames, panes } = lid(); this.screen = new THREE.Group().add(frames.children[0], panes.children[0]); this.group.add(this.screen); }
    if (this.screen) this.screen.visible = on;
  }
  private gone = false;
  private screen: THREE.Group | null = null;
  set boarding(on: boolean) { this.well.visible = this.glass.visible = !on; }

  /** A piston from a fixed point on the jet to a point on a moving part. */
  private piston(into: THREE.Object3D, from: P, to: P, panel: THREE.Mesh, r: number, hex: number) {
    const sleeve = new Shape(), rod = new Shape(), group = new THREE.Group();
    sleeve.drum('z', [0, 0, 0], 0, 0.3, r, hex, 12); rod.drum('z', [0, 0, 0], 0, 1, r * 0.6, 0xb9c0c4, 10);
    const bar = rod.mesh();
    group.position.set(...from); group.add(sleeve.mesh(), bar); into.add(group);
    this.pistons.push({ group, bar, end: new THREE.Vector3(...to).sub(panel.position), panel });
  }

  /** The nose leg swings back, the main legs forward and inward. Each turns about one slanted hinge, and the doors are pieces of the skin itself. */
  private landingGear(hull: Surface) {
    // Around its own axle, so that it can roll
    const wheel = (g: Shape, r: number, w: number) => {
      g.lathe('x', [0, 0, 0], [[-w, 0, WHITE], [-w, r * 0.5, TYRE], [-w, r * 0.86], [-w * 0.55, r], [w * 0.55, r], [w, r * 0.86], [w, r * 0.5, WHITE], [w, 0]], TYRE, 24);
      for (const s of [-1, 1]) { g.drum('x', [0, 0, 0], s > 0 ? w : -w - 0.02, s > 0 ? w + 0.02 : -w, r * 0.17, METAL, 10); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.drum('x', [0, Math.cos(a) * r * 0.33, Math.sin(a) * r * 0.33], s > 0 ? w : -w - 0.008, s > 0 ? w + 0.008 : -w, r * 0.07, DARK, 6); } }
    };
    const leg = (from: P, axle: P, stowed: P, build: (g: Shape) => void, wheels: [x: number, z: number, r: number, w: number][]) => {
      const at = (p: P) => new THREE.Vector3(...p).sub(new THREE.Vector3(...from)).normalize(), a = at(axle), b = at(stowed), axis = a.clone().cross(b).normalize();
      const part = new Hinged(from, [from[0] + axis.x, from[1] + axis.y, from[2] + axis.z], build);
      this.legs.push({ part, angle: a.angleTo(b) }); this.gear.add(part.mesh);
      for (const [x, z, r, w] of wheels) {
        const g = new Shape(); wheel(g, r, w);
        const mesh = g.mesh(); mesh.position.set(x - from[0], -2.4 + r - from[1], z - from[2]);
        part.mesh.add(mesh); this.rims.push({ mesh, r });
      }
      return part.mesh;
    };
    // Nose leg: twin wheels, strut with a bright piston, steering arms and landing lamp
    const nose = leg([0, -0.95, -4.35], [0, -2.15, -4.3], [0, -0.86, -3.15], g => {
      g.rod([0, -0.95, -4.35], [0, -1.72, -4.3], 0.065, WHITE, 12); g.rod([0, -1.7, -4.3], [0, -2.15, -4.3], 0.042, 0xb9c0c4, 12); g.rod([-0.17, -2.15, -4.3], [0.17, -2.15, -4.3], 0.035, METAL, 10);
      g.rod([0, -1.72, -4.24], [0, -1.92, -4.12], 0.02, METAL, 6); g.rod([0, -1.92, -4.12], [0, -2.1, -4.25], 0.02, METAL, 6);
      g.drum('z', [0, -1.42, -4.46], -0.05, 0.05, 0.075, METAL, 12, 0xf3ecd0);
    }, [[-0.14, -4.3, 0.25, 0.06], [0.14, -4.3, 0.25, 0.06]]);
    this.piston(this.gear, [0, -1.0, -3.6], [0, -1.5, -4.3], nose, 0.035, WHITE);
    this.door(hull, BAY.nose.z0, BAY.nose.z1, BAY.nose.v0, 0.75, -1, 100); this.door(hull, BAY.nose.z0, BAY.nose.z1, 0.75, BAY.nose.v1, 1, 100);
    for (const s of [-1, 1] as const) {
      const q = (x: number, y: number, z: number): P => [s * x, y, z];
      // Main leg, leaning outwards
      const main = leg(q(0.75, -0.93, 1.25), q(1.42, -2.04, 1.3), q(0.57, -0.7, 0.05), g => {
        g.rod(q(0.75, -0.93, 1.25), q(1.3, -1.78, 1.3), 0.085, WHITE, 12); g.rod(q(1.27, -1.74, 1.3), q(1.35, -2.04, 1.3), 0.055, 0xb9c0c4, 12);
        g.rod(q(1.35, -2.04, 1.3), q(1.5, -2.04, 1.3), 0.05, METAL, 10); g.rod(q(1.22, -1.68, 1.42), q(1.34, -1.95, 1.5), 0.02, METAL, 6); g.rod(q(0.82, -1.05, 1.4), q(1.28, -1.85, 1.4), 0.014, DARK, 5);
      }, [[s * 1.42, 1.3, 0.36, 0.1]]);
      this.piston(this.gear, q(0.72, -1.0, 0.5), q(1.05, -1.4, 1.28), main, 0.04, WHITE);
      this.door(hull, BAY.main.z0, BAY.main.z1, ...mainBay(s), s, 112);
    }
    this.setWheels(1);
  }
  /** A door over a gear bay, hinged at its outer edge. */
  private door(hull: Surface, z0: number, z1: number, v0: number, v1: number, side: -1 | 1, degrees: number) {
    const v = side > 0 ? v1 : v0, part = new Hinged(hull(z0, v), hull(z1, v), g => {
      const { gap, thick } = BAY, a = z0 + gap, b = z1 - gap, c = v0 + (v0 === 0.75 ? 1e-6 : gap / 6), d = v1 - (v1 === 0.75 ? 1e-6 : gap / 6); // The belly is flat in the middle, where a small turn is a wide gap.
      g.patch(hull, a, b, c, d, LOWER, { lift: 0, nu: 6, nv: 4 }); g.patch(hull, a, b, c, d, WHITE, { lift: -thick, nu: 6, nv: 4 });
      rim(g, hull, a, b, c, d, 0, -thick, PANEL);
    });
    this.doors.push({ part, angle: side * degrees * Math.PI / 180 });
    this.group.add(part.mesh);
  }
  /** 0 is locked in, 1 locked out. */
  private setWheels(wheels: number) {
    if (wheels === this.wheels) return;
    this.wheels = wheels;
    const { doors, legs } = gearStages(wheels);
    this.gear.visible = wheels > 0;
    for (const d of this.doors) d.part.turn(d.angle * doors);
    for (const l of this.legs) l.part.turn(l.angle * (1 - legs));
    this.push();
  }

  /** `wheels` says where the landing gear is, from 0 (in) to 1 (out). `power` is from 0 (idle) to 1, or null when the engine is off. */
  update(wheels: number, burning: boolean, time: number, power: number | null = null) {
    this.setWheels(wheels);
    this.nozzle.update(power, burning, time);
    this.flame.update(burning && this.damage.lost !== 'fuselage', time);
  }

  /**
   * Turn the wheels by the way the jet has gone since the last picture. `pos` is its place in the world, `down` says whether it stands
   * on them. In the air they run on and slow down.
   */
  roll(pos: { x: number; y: number; z: number }, down: boolean, dt: number) {
    const now = new THREE.Vector3(pos.x, pos.y, pos.z), way = this.last ? now.clone().sub(this.last) : new THREE.Vector3();
    this.last = now;
    // Nothing turns while the game is paused.
    if (dt <= 0 || !down && way.lengthSq() === 0) return;
    if (!down) this.spin *= Math.exp(-dt / 3);
    // A longer way is a new start somewhere else, not a roll.
    else this.spin = way.length() < 60 ? way.dot(new THREE.Vector3(0, 0, -1).applyQuaternion(this.group.quaternion)) / dt : 0;
    // The six holes repeat every 60 degrees: more than half of that in one picture would look like rolling backwards.
    for (const { mesh, r } of this.rims) mesh.rotation.x = (mesh.rotation.x - THREE.MathUtils.clamp(this.spin * dt / r, -FASTEST, FASTEST)) % (Math.PI * 2);
  }

  /** Swing the moving parts towards these angles. */
  steer(want: Surfaces, dt: number) {
    const a = this.angles = moveSurfaces(this.angles, want, dt), t = this.parts;
    for (const i of [0, 1] as const) {
      t.canard[i].turn(a.canard[i]);
      t.inner[i].turn(a.inner[i]);
      t.outer[i].turn(a.outer[i]);
      t.slatIn[i].turn(-a.slat);
      t.slatOut[i].turn(-a.slat);
      t.brake[i].turn(i ? a.brake : -a.brake);
    }
    t.rudder.turn(a.rudder);
    this.push();
  }
  /** Keep the pistons on their panels. */
  private push() {
    for (const { group, bar, end, panel } of this.pistons) {
      const to = end.clone().applyQuaternion(panel.quaternion).add(panel.position).sub(group.position);
      group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), to.clone().normalize());
      bar.scale.z = to.length();
    }
  }

  /** Outline with the wheels down and no flame, for checking against the real aircraft. */
  size() { return new THREE.Box3().setFromObject(this.group.children[0]).union(new THREE.Box3().setFromObject(this.gear)).union(new THREE.Box3().setFromObject(this.nozzle.mesh)).getSize(new THREE.Vector3()); }
}

/** The canopy in two parts, the windscreen first and then the piece that opens, each as frames and panes. */
export function lid(): { frames: THREE.Group; panes: THREE.Group; swing(angle: number): void } {
  const frames = new THREE.Group(), panes = new THREE.Group(), hinge = new THREE.Vector3(-0.5, 0.4, 0), over = new Shape().skin(GLAZING, 0), bow = bowOn(over);
  const glazed = (g: Shape) => { const m = g.mesh(), k = m.material as THREE.MeshLambertMaterial; k.transparent = true; k.opacity = 0.42; k.depthWrite = false; return m; };
  /** From `a` (0) to the bow (1), and from the bow (0) to `z` (1). */
  const ahead = (a: number): Surface => (k, v, lift) => over(a + (bow(v) - a) * k, v, lift), behind = (z: number): Surface => (k, v, lift) => over(bow(v) + (z - bow(v)) * k, v, lift), along: Surface = (z, v, lift) => over(bow(v) + z, v, lift);
  const f = new Shape(), p = new Shape();
  p.patch(ahead(-5.5), 0, 1, 0, 1, 0x5d7f8d, { nu: 20, nv: 28, lift: 0 });
  f.patch(along, -0.05, -0.001, -0.012, 0.512, PANEL, { nv: 28 }); for (const v of [-0.012, 0.488]) f.patch(ahead(-5.35), 0, 1, v, v + 0.024, PANEL, { nu: 12 });
  const lf = new Shape(), lp = new Shape(), move = placed(-hinge.x, -hinge.y, 0), low = 0.5, turn = new THREE.Group(), clear = new THREE.Group();
  lf.through(move, () => lp.through(move, () => {
    // Only the upper half lifts off. A frame runs all round its edge, with a thickness you can see from below, and handles inside.
    lp.patch(behind(-2.55), 0, 1, 0, low, 0x5d7f8d, { nu: 24, nv: 28, lift: 0 });
    for (const [on, a, z] of [[along, 0.002, 0.065], [over, -2.64, -2.57]] as const) {
      for (const lift of [0.012, -0.022]) lf.patch(on, a, z, 0, low, PANEL, { nv: 28, lift });
      for (const q of [a, z]) lf.patch((k, v) => on(q, v, 0.012 - 0.034 * k), 0, 1, 0, low, 0x434b52, { nv: 28, lift: 0 });
    }
    for (const v of [0, low - 0.03]) { for (const lift of [0.012, -0.022]) lf.patch(behind(-2.57), 0, 1, v, v + 0.03, PANEL, { nu: 24, lift }); for (const q of [v, v + 0.03]) lf.patch((u, k) => behind(-2.57)(u, q, 0.012 - 0.034 * k), 0, 1, 0, 1, 0x434b52, { nu: 24, lift: 0 }); }
    for (const z of [-4.2, -3.6]) { const [x, y] = over(z, 0.03, -0.03); lf.rod([x, y, z - 0.05], [x, y, z + 0.05], 0.011, DARK, 10); }
  }));
  turn.position.copy(hinge); clear.position.copy(hinge); turn.add(lf.mesh()); clear.add(glazed(lp)); frames.add(solid(f.mesh()), solid(turn)); panes.add(glazed(p), clear);
  return { frames, panes, swing: angle => { turn.rotation.z = clear.rotation.z = angle; } };
}
