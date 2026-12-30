import * as THREE from 'three';
import { own, release } from './release';
import { PLACES, type Place } from '../screens/europe';
import type { Table } from '../screens/map';
import { home } from '../sim/nation';
import { Gripen } from './gripen';
import { develop, settle } from './film';
import { solid } from './light';
import { dress, matter } from './matter';
import { RELIEF, europe, rim } from './relief';
import { Shape, placed } from './shape';
import { NEUTRAL } from './surfaces';
import { type Framing, type Free, TerrainTable, frame, look } from './table';

const WALL = -5.2, LEFT = -7, RIGHT = 20, ROOF = 6.6, MAP = 3.3, TABLE = 13;
const DARK = 0x24292d, STEEL = 0x7c8791, FRAME = 0x59636a, OLIVE = 0x55603f, RED = 0xa63c2e, WHITE = 0xe4e1d6, YELLOW = 0xd8b34a, PALE = 0x7f8b88, CASE = 0x4c5a58;
/** One day or mission on the board behind the table. */
export type Sheet = 'done' | 'lost' | 'now' | 'later';
/** What the wall behind the table shows of a campaign. */
export interface Standing { sheets: Sheet[]; jets: number; of: number; meter: number; name: string }

/** Everything that never moves. */
function room() {
  const b = new Shape(), glow = new Shape(), long = RIGHT - LEFT;
  // Floor of dark tiles, and the way to walk
  for (let i = 0; i < long; i++) for (let j = 0; j < 13; j++) b.quad([LEFT + i, 0, WALL + j], [LEFT + i, 0, WALL + j + 0.985], [LEFT + i + 0.985, 0, WALL + j + 0.985], [LEFT + i + 0.985, 0, WALL + j], [0x4b5250, 0x505755, 0x474e4c][(i * 7 + j * 5) % 3]);
  b.quad([LEFT, -0.01, WALL], [LEFT, -0.01, 8], [RIGHT, -0.01, 8], [RIGHT, -0.01, WALL], 0x2c3130);
  for (const z of [3.1, 3.2]) b.quad([LEFT, 0.004, z], [LEFT, 0.004, z + 0.04], [RIGHT, 0.004, z + 0.04], [RIGHT, 0.004, z], YELLOW);
  // Cast concrete: big panels with the marks of the bolts that held the moulds
  for (let i = 0; i < long / 1.5; i++) for (let j = 0; j < 4; j++) {
    const x = LEFT + (i + 0.5) * 1.5, y = j * 1.65, hue = [0x7d837d, 0x838983, 0x787e78, 0x808680][(i * 5 + j * 3) % 4];
    b.box(x, WALL - 0.1, 0.743, y + 0.007, y + 1.643, 0.1, hue, undefined, 0.012);
    for (const q of [-0.45, 0.45]) for (const h of [0.35, 1.3]) b.drum('z', [x + q, y + h, WALL], -0.004, 0.003, 0.026, 0x5d635e, 12);
  }
  b.quad([LEFT, 0, WALL - 0.19], [RIGHT, 0, WALL - 0.19], [RIGHT, ROOF, WALL - 0.19], [LEFT, ROOF, WALL - 0.19], 0x3a3f3c);
  b.quad([LEFT, ROOF, WALL - 0.2], [RIGHT, ROOF, WALL - 0.2], [RIGHT, ROOF, 8], [LEFT, ROOF, 8], 0x5a605b);
  for (const x of [LEFT, RIGHT]) b.quad([x, 0, WALL - 0.2], [x, 0, 8], [x, ROOF, 8], [x, ROOF, WALL - 0.2], 0x737973);
  // Pipes and a cable tray under the roof, with brackets
  for (const [y, r, hue] of [[6.25, 0.1, 0x8a8f86], [6.02, 0.055, 0x3f6a5a], [5.9, 0.035, RED]] as const) b.rod([LEFT, y, WALL + 0.16], [RIGHT, y, WALL + 0.16], r, hue, 14);
  for (let x = LEFT + 1; x < RIGHT; x += 2.25) b.box(x, WALL + 0.12, 0.025, 5.82, 6.38, 0.12, FRAME, undefined, 0);
  // Two pillars between the map and the table, with a band of stripes at the foot
  for (const x of [5.6, 7.9]) {
    b.box(x, -2.4, 0.32, 0, ROOF, 0.32, 0x858b85, undefined, 0.05);
    for (let k = 0; k < 8; k++) for (const [ax, az, dx, dz] of [[-0.325, 0.325, 1, 0], [-0.325, -0.325, 0, 1], [0.325, 0.325, 0, -1]]) { const u = k * 0.08125, at = (q: number, y: number): [number, number, number] => [x + ax + dx * Math.min(0.65, q), y, -2.4 + az + dz * Math.min(0.65, q)]; b.quad(at(u, 0.9), at(u + 0.08125, 0.9), at(u + 0.08125, 1.25), at(u, 1.25), k % 2 ? DARK : YELLOW); }
  }
  b.box(6.75, WALL + 0.22, 0.42, 0.5, 2.05, 0.2, 0x5f6a66); b.box(6.75, WALL + 0.43, 0.38, 0.56, 1.99, 0.012, 0x6a7571, undefined, 0.008); b.rod([7.05, 1.2, WALL + 0.47], [7.05, 1.38, WALL + 0.47], 0.016, DARK, 8);
  for (let k = 0; k < 5; k++) b.box(6.75, WALL + 0.447, 0.2, 1.62 + k * 0.05, 1.64 + k * 0.05, 0.004, DARK, undefined, 0);
  // The long desk under the map
  b.box(0, WALL + 0.62, 3.3, 0.72, 0.77, 0.46, 0x9ba19a); b.box(0, WALL + 0.24, 3.2, 0.1, 0.72, 0.03, CASE, undefined, 0); for (const x of [-3.2, -1.1, 1.1, 3.2]) b.box(x, WALL + 0.62, 0.035, 0, 0.72, 0.42, CASE);
  // Telephones, each with its handset on the rest and a coiled cord
  for (const [x, hue] of [[-1.55, 0x2b2f31], [-1.05, RED], [1.75, 0x2b2f31]] as const) b.through(placed(x, 0.77, WALL + 0.62, 0, 0.12, 0), () => {
    b.loft([[-0.13, 0.115, 0.085, 0], [-0.05, 0.115, 0.09, 0], [0.12, 0.12, 0.035, 0]], hue, hue);
    for (let k = 0; k < 12; k++) b.box(-0.045 + (k % 3) * 0.045, 0.0 + Math.floor(k / 3) * 0.03, 0.014, 0.05 - Math.floor(k / 3) * 0.009, 0.082 - Math.floor(k / 3) * 0.0098, 0.009, WHITE, undefined, 0.003);
    for (const s of [-1, 1]) b.lathe('y', [s * 0.105, 0, -0.085], [[0.085, 0], [0.085, 0.036], [0.115, 0.034], [0.135, 0.02], [0.14, 0]], hue, 18);
    b.rod([-0.1, 0.13, -0.085], [0.1, 0.13, -0.085], 0.0165, hue, 12);
    let from: [number, number, number] = [-0.12, 0.1, -0.08]; for (let k = 1; k < 46; k++) { const a = k * 1.3, t = k / 46, to: [number, number, number] = [-0.14 - 0.1 * Math.sin(t * Math.PI) + 0.011 * Math.cos(a), 0.1 - 0.092 * Math.min(1, t * 2.4) + 0.011 * Math.sin(a), -0.08 + t * 0.16]; b.rod(from, to, 0.0035, hue, 4); from = to; }
  });
  // Papers, folders, a mug, pencils in a tin, and two desk lamps
  for (const [x, z, a, hue] of [[-0.45, 0.62, 0.1, WHITE], [-0.38, 0.66, -0.12, 0xf1eee2], [0.15, 0.58, 0.05, 0xb9a26a], [0.72, 0.64, -0.2, WHITE], [2.45, 0.62, 0.15, 0x6d7f8c]] as const) b.through(placed(x, 0.772 + (hue === 0xf1eee2 ? 0.003 : 0), WALL + z, 0, a, 0), () => { b.box(0, 0, 0.105, 0, hue === WHITE || hue === 0xf1eee2 ? 0.003 : 0.018, 0.148, hue, undefined, 0); if (hue === WHITE) for (let k = 0; k < 9; k++) b.box(-0.01, -0.1 + k * 0.023, 0.075 - (k % 3) * 0.008, 0.003, 0.0036, 0.0025, 0x6b7075, undefined, 0); });
  b.lathe('y', [1.2, 0.77, WALL + 0.6], [[0, 0], [0, 0.042], [0.095, 0.042], [0.095, 0.036, 0x3a2a1c], [0.08, 0]], 0x3d6a86, 24); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI; b.rod([1.24 + Math.sin(a) * 0.03, 0.8 + k * 0.01, WALL + 0.6], [1.24 + Math.sin(a + 0.52) * 0.03, 0.81 + k * 0.01, WALL + 0.6], 0.006, 0x3d6a86, 6); }
  b.lathe('y', [-0.8, 0.77, WALL + 0.42], [[0, 0], [0, 0.04], [0.1, 0.04], [0.1, 0.036, DARK], [0.02, 0]], OLIVE, 20); for (let k = 0; k < 5; k++) b.rod([-0.8 + Math.sin(k * 2) * 0.012, 0.79, WALL + 0.42 + Math.cos(k * 2) * 0.012], [-0.8 + Math.sin(k * 2) * 0.034, 0.94, WALL + 0.42 + Math.cos(k * 2) * 0.034], 0.004, [RED, YELLOW, 0x3d5a73, WHITE, DARK][k], 6);
  for (const x of [-2.6, 2.95]) { b.lathe('y', [x, 0.77, WALL + 0.45], [[0, 0], [0, 0.09], [0.02, 0.085], [0.03, 0]], DARK, 24); b.rod([x, 0.79, WALL + 0.45], [x, 1.16, WALL + 0.42], 0.01, STEEL, 8); b.lathe('y', [x, 1.14, WALL + 0.5], [[0, 0.13], [0.02, 0.128], [0.075, 0.06], [0.09, 0.02], [0.09, 0]], 0x2f5a4a, 28); glow.lathe('y', [x, 1.142, WALL + 0.5], [[0, 0], [0, 0.118]], 0xffe2a8, 24); }
  // Long lamps over the map and over the table
  for (const [x, w] of [[0, 1.9], [TABLE, 1.9]]) { b.box(x, WALL + 1.05, w, 6.06, 6.16, 0.12, DARK); glow.box(x, WALL + 1.05, w - 0.05, 6.045, 6.06, 0.09, 0xfff1cf, undefined, 0); for (const s of [-0.8, 0.8]) b.rod([x + w * s, 6.16, WALL + 1.05], [x + w * s, ROOF, WALL + 1.05], 0.012, DARK, 6); }
  // Consoles with round scopes: beside the map and beside the table
  for (const x of [-4.6, 4.05, 9.9, 16.4]) b.through(placed(x, 0, WALL + 0.72), () => glow.through(placed(x, 0, WALL + 0.72), () => {
    b.box(0, 0, 0.46, 0, 0.78, 0.4, CASE); b.box(0, 0.12, 0.46, 0.78, 0.83, 0.5, 0x5b6a67); b.box(0, -0.16, 0.46, 0.83, 1.72, 0.24, CASE);
    b.lathe('z', [0, 1.36, 0.08], [[0, 0.25, DARK], [0.03, 0.25], [0.035, 0.215], [0.01, 0.205, 0x0d2a22], [0.01, 0]], DARK, 40);
    for (const r of [0.065, 0.13, 0.195]) glow.lathe('z', [0, 1.36, 0.092], [[0, r - 0.0018], [0.001, r + 0.0018]], 0x3fae86, 48); glow.box(0, 0.093, 0.0012, 1.165, 1.555, 0.0005, 0x2c7d61, undefined, 0); glow.box(0, 0.093, 0.195, 1.359, 1.3614, 0.0005, 0x2c7d61, undefined, 0);
    for (const [q, h] of [[0.05, 1.45], [-0.1, 1.41], [0.11, 1.28]]) glow.drum('z', [q, h, 0.094], 0, 0.002, 0.007, 0xb6ffd9, 10);
    for (let k = 0; k < 7; k++) { b.drum('z', [-0.33 + k * 0.11, 0.99, 0.08], 0, 0.028, 0.026, DARK, 18, STEEL); if (k % 3 === 0) glow.drum('z', [-0.33 + k * 0.11, 1.06, 0.08], 0, 0.006, 0.009, k ? 0xffb84d : 0x8ff0c4, 10); }
    for (let j = 0; j < 3; j++) for (let k = 0; k < 11; k++) b.box(-0.3 + k * 0.06, 0.28 + j * 0.075, 0.022, 0.83, 0.845, 0.025, [WHITE, 0xbfc5bd, 0x9aa39c][(j + k) % 3], undefined, 0.004);
  }));
  // The shelf behind the table for the models of your jets
  b.box(TABLE - 1.0, WALL + 0.24, 2.0, 2.58, 2.62, 0.24, PALE); for (const x of [-2.8, -1, 0.8]) b.box(TABLE + x, WALL + 0.12, 0.02, 2.36, 2.58, 0.12, FRAME, undefined, 0);
  const g = new THREE.Group(); g.add(solid(b.mesh()), glow.mesh(true));
  return g;
}
const painted = (w: number, h: number) => { const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const map = own(new THREE.CanvasTexture(canvas)); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; return { c: canvas.getContext('2d')!, map }; };
const picture = (map: THREE.Texture, w: number, h: number) => solid(new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ roughness: 0.9, map })), false);

const EYE: [number, number, number] = [6.5, 2.4, 0.6], KINDS = { concrete: [0x7d837d, 0x838983, 0x787e78, 0x808680, 0x5a605b, 0x737973, 0x858b85], lino: [0x4b5250, 0x505755, 0x474e4c], metal: [STEEL], paper: [WHITE, 0xf1eee2, 0xb9a26a, 0x6d7f8c], plastic: [DARK, 0x2b2f31, 0x9ba19a, 0xbfc5bd, 0x9aa39c], paint: [YELLOW] };
/** The operations room, deep in the rock: Europe on the wall to choose a region, and a few steps to the right the terrain table of a campaign. Nobody is there. */
export class OperationsRoom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 100);
  readonly table = new TerrainTable();
  private lamps = new Map<Place['id'], { at: THREE.Vector3; glass: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; halo: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }>();
  private glint = new THREE.PointLight(0xffc05a, 0, 1.4, 1.6);
  private lights: THREE.SpotLight[];
  private hands: { hand: THREE.Mesh; zone: string; turn: number }[] = [];
  private days = painted(1400, 260); private dial = painted(512, 512);
  private jets: { model: Gripen; stand: THREE.Mesh }[] = [];
  private stays: THREE.Vector3[]; private shown = ''; private minute = -1;
  /** How far the camera has gone from the map, at 0, to the table, at 1. */
  private all = new THREE.HemisphereLight(0xe9eeec, 0x7a7f7a, 1.9); private lit = false; private stuff = matter({ low: [LEFT, 0, WALL], high: [RIGHT, ROOF, 8], eye: EYE });
  private walk = 0; private time = 0; private fresh = true; private chosen: Place['id'] | null = null;
  /** Motion off. */
  still = false;

  /** Give back all memory. The room is built anew for the next visit. */
  dispose() { release(this.scene); }
  constructor() {
    this.scene.background = new THREE.Color(0x101413);
    const wall = new THREE.Group(), model = europe(); wall.position.set(0, MAP, WALL + 0.1); wall.add(model.mesh, rim()); this.scene.add(room(), wall, this.table.group);
    this.table.group.position.x = TABLE;
    // A small lamp for every region
    for (const p of PLACES) {
      const at = model.spot(p.at).add(wall.position), b = new Shape(), g = new Shape(), h = new Shape();
      b.lathe('z', [0, 0, 0], [[-0.02, 0], [-0.02, 0.046], [0.014, 0.046], [0.02, 0.034], [0.012, 0]], 0xb99a55, 24); g.lathe('z', [0, 0, 0], [[0.012, 0.032], [0.034, 0.029], [0.048, 0.018], [0.053, 0]], 0xffffff, 24); h.lathe('z', [0, 0, 0.012], [[0, 0.05], [0.001, 0.09]], 0xffffff, 40);
      const base = solid(b.mesh()), glass = g.mesh(true) as unknown as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>, halo = h.mesh(true) as unknown as typeof glass; halo.material.transparent = true; halo.material.opacity = 0.5;
      for (const m of [base, glass, halo]) { m.position.copy(at); this.scene.add(m); }
      this.lamps.set(p.id, { at, glass, halo });
    }
    // Clocks to the left of the map: the time in Oslo, in Kyiv, and Greenwich time
    const names = painted(256, 768), face = new Shape(); names.c.fillStyle = '#d9d6ca'; names.c.fillRect(0, 0, 256, 768); names.c.fillStyle = '#24292d'; names.c.font = 'bold 74px Menlo, Consolas, monospace'; names.c.textAlign = 'center'; names.c.textBaseline = 'middle';
    [['OSLO', 'Europe/Oslo'], ['KYIV', 'Europe/Kyiv'], ['GMT', 'UTC']].forEach(([name, zone], i) => {
      const x = -2.95, y = 4.75 - i * 1.0; names.c.fillText(name, 128, 128 + i * 256);
      face.lathe('z', [x, y, WALL], [[0, 0.29], [0.07, 0.29], [0.085, 0.265, WHITE], [0.07, 0]], DARK, 40); for (let k = 0; k < 12; k++) face.through(placed(x, y, WALL + 0.088, 0, 0, k * Math.PI / 6), () => face.box(0, 0, k % 3 ? 0.006 : 0.012, 0.195, 0.235, 0.002, DARK, undefined, 0));
      const card = names.map.clone(); card.repeat.set(1, 0.18); card.offset.set(0, (2 - i) / 3 + 0.077); card.needsUpdate = true; const m = picture(card, 0.42, 0.227 * 1); m.position.set(x, y - 0.44, WALL + 0.012); this.scene.add(m);
      for (const [long, wide, turn] of [[0.13, 0.012, 720], [0.2, 0.008, 60]]) { const s = new Shape(); s.box(0, 0, wide, -0.03, long, 0.002, DARK, undefined, 0); const hand = s.mesh(); hand.position.set(x, y, WALL + (turn === 60 ? 0.1 : 0.095)); this.scene.add(hand); this.hands.push({ hand, zone, turn }); }
    });
    this.scene.add(solid(face.mesh()));
    // Behind the table: a sheet for every day, the models of the jets, and a dial
    const back = new Shape(); back.box(TABLE - 0.0, WALL + 0.03, 2.86, 3.28, 4.42, 0.03, 0x3a4a3f, undefined, 0.01); back.box(TABLE, WALL + 0.07, 2.9, 3.24, 3.28, 0.07, PALE); back.lathe('z', [TABLE + 1.95, 2.84, WALL], [[0, 0.4], [0.1, 0.4], [0.12, 0.37, FRAME], [0.1, 0.36], [0.1, 0]], DARK, 48); this.scene.add(solid(back.mesh()));
    const sheets = picture(this.days.map, 5.6, 1.04); sheets.position.set(TABLE, 3.85, WALL + 0.065); const dial = new THREE.Mesh(new THREE.CircleGeometry(0.36, 48), new THREE.MeshStandardMaterial({ roughness: 0.9, map: this.dial.map })); dial.position.set(TABLE + 1.95, 2.84, WALL + 0.105); this.scene.add(sheets, dial);
    for (let i = 0; i < 3; i++) {
      const jet = new Gripen(), s = new Shape(), x = TABLE - 2.4 + i * 1.35, z = WALL + 0.27; jet.update(0, false, 0); jet.steer(NEUTRAL, 10); jet.manned = false; solid(jet.group); jet.group.scale.setScalar(0.054); jet.group.position.set(x, 2.82, z); jet.group.rotation.set(0.1, 1.05, 0, 'YXZ');
      s.lathe('y', [x, 2.62, z], [[0, 0], [0, 0.1], [0.02, 0.095], [0.03, 0]], 0x3a2d20, 28); s.rod([x, 2.64, z], [x, 2.8, z], 0.007, STEEL, 8); const stand = solid(s.mesh()); this.jets.push({ model: jet, stand }); this.scene.add(jet.group, stand);
    }
    // Light falls from the upper left on both, as on every map
    const lamp = (x: number, y: number, z: number, tx: number, ty: number, tz: number, power: number, wide: number) => { const l = new THREE.SpotLight(0xfff5e6, power * 1.25, 0, wide, 0.7, 0); l.position.set(x, y, z); l.target.position.set(tx, ty, tz); l.castShadow = true; l.shadow.mapSize.set(2048, 2048); l.shadow.camera.near = 1; l.shadow.camera.far = 16; l.shadow.normalBias = 0.012; l.shadow.bias = -0.0005; l.shadow.autoUpdate = false; this.scene.add(l, l.target); return l; };
    this.lights = [lamp(-3.6, 6.3, -0.9, 0, 2.9, WALL, 3.9, 0.72), lamp(TABLE - 4.6, 5.4, -2.6, TABLE, 1.2, 0, 3.9, 0.66)];
    const wash = new THREE.SpotLight(0xfff5e6, 2.8, 0, 0.8, 0.9, 0); wash.position.set(TABLE + 0.5, 6, 1); wash.target.position.set(TABLE, 3, WALL);
    this.scene.add(this.all, wash, wash.target, this.glint);
    const h = RELIEF.size / 2 + 0.18; this.stays = [-1, 1].flatMap(x => [-1, 1].map(y => new THREE.Vector3(x * h, MAP + y * h, WALL + 0.1)));
    this.choose(PLACES[0].id);
    dress(this.scene, this.stuff, KINDS, 'enamel');
  }

  /** Light the lamp of a region. */
  choose(id: Place['id']) {
    if (id === this.chosen) return;
    this.chosen = id;
    for (const [k, l] of this.lamps) { const on = k === id; l.glass.material.color.setHex(on ? 0xfff0b8 : 0xc98a3a); l.halo.material.color.setHex(0xffd27a); l.halo.visible = on; if (on) this.glint.position.copy(l.at).add(new THREE.Vector3(0, 0, 0.22)); }
    this.glint.intensity = 0.9;
  }
  /** Where the regions are in the picture, from 0 to 1. */
  regions() { return PLACES.map(p => { const q = this.lamps.get(p.id)!.at.clone().project(this.camera); return { x: (q.x + 1) / 2, y: (1 - q.y) / 2 }; }); }

  lay(t: Table | null, paint: HTMLCanvasElement) { if (t) { this.table.open(t, paint); dress(this.table.group, this.stuff, KINDS, 'enamel'); } else this.table.clear(); }
  /** Bring the wall behind the table up to date. */
  post(s: Standing) {
    const key = JSON.stringify(s); if (key === this.shown) return;
    this.shown = key; this.fresh = true;
    const { c } = this.days, w = 1400 / Math.max(7, s.sheets.length); c.fillStyle = '#3a4a3f'; c.fillRect(0, 0, 1400, 260); c.textAlign = 'center'; c.textBaseline = 'middle';
    s.sheets.forEach((d, i) => {
      const x = (1400 - w * s.sheets.length) / 2 + i * w + 12, wide = w - 24;
      c.fillStyle = '#0003'; c.fillRect(x + 5, 21, wide, 226); c.fillStyle = d === 'later' ? '#b9b7a9' : '#f1ecdc'; c.fillRect(x, 14, wide, 226); c.fillStyle = d === 'now' ? '#d9822b' : d === 'later' ? '#7d8078' : '#4b5a55'; c.fillRect(x, 14, wide, 44);
      c.fillStyle = '#f1ecdc'; c.font = 'bold 28px Menlo, Consolas, monospace'; c.fillText(s.name, x + wide / 2, 38); c.fillStyle = d === 'later' ? '#80827a' : '#24292d'; c.font = `bold ${s.sheets.length > 9 ? Math.min(128, wide * 0.72) : 128}px Menlo, Consolas, monospace`; c.fillText(String(i + 1), x + wide / 2, 152);
      c.lineWidth = 15; c.lineCap = 'round'; c.strokeStyle = d === 'done' ? '#2f8a5bd0' : '#b83a2ad0'; c.beginPath();
      if (d === 'done') { c.moveTo(x + wide * 0.19, 154); c.lineTo(x + wide * 0.41, 194); c.lineTo(x + wide * 0.84, 92); c.stroke(); } else if (d === 'lost') { c.moveTo(x + 36, 92); c.lineTo(x + wide - 36, 206); c.moveTo(x + wide - 36, 92); c.lineTo(x + 36, 206); c.stroke(); }
    });
    this.days.map.needsUpdate = true;
    const g = this.dial.c, a = (q: number) => Math.PI * (0.75 + 1.5 * q); g.fillStyle = '#ece7d8'; g.fillRect(0, 0, 512, 512); g.lineCap = 'butt'; g.lineWidth = 34;
    for (const [from, to, hue] of [[0, 0.3, '#b83a2a'], [0.3, 0.6, '#d9a03a'], [0.6, 1, '#4b8a63']] as const) { g.strokeStyle = hue; g.beginPath(); g.arc(256, 262, 196, a(from), a(to)); g.stroke(); }
    g.strokeStyle = '#24292d'; g.lineWidth = 5; for (let k = 0; k <= 10; k++) { const q = a(k / 10), r = k % 5 ? 158 : 146; g.beginPath(); g.moveTo(256 + Math.cos(q) * r, 262 + Math.sin(q) * r); g.lineTo(256 + Math.cos(q) * 178, 262 + Math.sin(q) * 178); g.stroke(); }
    g.fillStyle = '#24292d'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'bold 78px Menlo, Consolas, monospace'; g.fillText(`${s.meter}%`, 256, 400); const q = a(s.meter / 100); g.lineWidth = 13; g.beginPath(); g.moveTo(256 - Math.cos(q) * 34, 262 - Math.sin(q) * 34); g.lineTo(256 + Math.cos(q) * 164, 262 + Math.sin(q) * 164); g.stroke(); g.beginPath(); g.arc(256, 262, 22, 0, 7); g.fill();
    this.dial.map.needsUpdate = true;
    this.jets.forEach((j, i) => { j.stand.visible = i < s.of; j.model.group.visible = i < s.jets; });
  }
  private tick() {
    const now = new Date(), minute = Math.floor(now.getTime() / 60000); if (minute === this.minute) return;
    this.minute = minute;
    for (const { hand, zone, turn } of this.hands) {
      let m = now.getUTCHours() * 60 + now.getUTCMinutes();
      try { const [h, q] = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hour12: false }).format(now).split(':').map(Number); m = h * 60 + q; } catch { /* An old browser may not know the zone; Greenwich time then. */ }
      hand.rotation.z = -m / turn * Math.PI * 2;
    }
  }
  /** Draw the map or the table. `free` is what the paper beside it leaves uncovered. */
  draw(r: THREE.WebGLRenderer, dt: number, at: 'map' | 'table', free: Free, sizes: { w: number; h: number }[]) {
    this.time += dt; this.tick(); for (const j of this.jets) j.model.wear(home());
    const goal = +(at === 'table'); this.walk = this.still ? goal : this.walk + Math.sign(goal - this.walk) * Math.min(Math.abs(goal - this.walk), dt / 0.7);
    const t = this.walk * this.walk * (3 - 2 * this.walk), a = frame(new THREE.Vector3(0.9, MAP - 0.1, 5.6), new THREE.Vector3(0.12, MAP - 0.08, WALL), this.stays, free, 0.9, 0.84), b = this.table.view({ ...free, top: 0.17, bottom: 1 }), mix = (p: number, q: number) => p + (q - p) * t;
    // Fit the signs as they will be when the camera has arrived.
    if (goal) { look(this.camera, b); this.table.fit(sizes, this.camera, JSON.stringify(free)); }
    const f: Framing = { at: a.at.lerp(b.at, t), to: a.to.lerp(b.to, t), k: mix(a.k, b.k), x: mix(a.x, b.x), y: mix(a.y, b.y) };
    look(this.camera, f, this.still ? 0 : this.time);
    if (this.fresh || this.table.fresh) { for (const l of this.lights) l.shadow.needsUpdate = true; this.fresh = this.table.fresh = false; }
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = true;
    if (!this.lit) { this.lit = true; settle(r, this.scene, new THREE.Vector3(...EYE), this.all, 0.5, 1.1); }
    develop(r, this.scene, this.camera);
    r.shadowMap.autoUpdate = auto;
  }
}
