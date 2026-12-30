import * as THREE from 'three';
import { release } from './release';
import { BACK as BACK_SEAT, EYE } from '../cockpit/seat';
import type { Room } from '../cockpit/room';
import { type Loadout, RAILS, type Store, seat } from '../sim/loadout';
import type { Sky } from '../sim/skies';
import { region } from '../sim/terrain';
import { home } from '../sim/nation';
import { Gripen, podMesh } from './gripen';
import { develop, echo, settle } from './film';
import { solid } from './light';
import { dress as clothe, matter } from './matter';
import { Snow } from './snow';
import { type P, Shape, curve, placed } from './shape';
import { Outdoors } from './outdoors';
import { lookAt } from './sky';
import { storeMesh } from './stores';
import { NEUTRAL } from './surfaces';

/** The jet stands with its wheels on the floor, nose towards you. */
const UP = 2.4;
/** The station after the eight rails: the sensor pod. */
export const POD_AT = RAILS.length;
const POD = { x: 0.95, y: -1.17, z: -1.16 };
type Thing = Store | 'pod';
/** Where the middle of what hangs on a station is. */
const station = (i: number, w: Thing | null = null) => i === POD_AT || w === 'pod' ? { ...POD, roll: 0 } : seat(i, w ?? 'ir');
const things = (l: Loadout): (Thing | null)[] => [...l.rails, l.pod ? 'pod' : null];
const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const CONCRETE = 0x8d8b84, STEEL = 0x7c8791, DARK = 0x24292d, FRAME = 0x59636a, YELLOW = 0xd8b34a, RED = 0xa63c2e, OLIVE = 0x55603f, WHITE = 0xe4e1d6;
const CLAD = [0x66736a, 0x616e66, 0x6b786e], WIDE = 9, HIGH = 7.2, FRONT = -24, BACK = 10.5, DOOR = { wide: 5.4, high: 5.3 };
const arch = (t: number): [number, number] => { const a = Math.PI * t; return [-Math.cos(a) * WIDE, Math.sin(a) ** 0.75 * HIGH]; };

/** Where the rows of lamps hang, from the tail of the jet to its nose. */
const ROWS = [6, 2, -2, -6, -10];
/** Everything in the shelter that never moves. */
function room() {
  const b = new Shape(), n = 28;
  // The floor ends in the doorway: the ground outside begins there at the same height, and two surfaces in one place flicker.
  for (let i = 0; i < 7; i++) for (let j = 0; j < 13; j++) { const x = -9 + i * 18 / 7, z = FRONT + j * 2.7, to = Math.min(z + 2.67, BACK), w = 18 / 14 - 0.015; b.quad([x, 0, z], [x, 0, to], [x + 2 * w, 0, to], [x + 2 * w, 0, z], [0x77766f, 0x7b7a73, 0x73726c][(i * 5 + j * 3) % 3]); }
  b.quad([-9, -0.02, FRONT], [-9, -0.02, BACK], [9, -0.02, BACK], [9, -0.02, FRONT], 0x55544f);
  // Lines for the wheels, and the outline nobody walks into while the engine runs
  b.quad([-0.08, 0.006, FRONT], [-0.08, 0.006, BACK], [0.08, 0.006, BACK], [0.08, 0.006, FRONT], YELLOW);
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) { const z = -9 + k * 1.6; b.quad([s * 5.2 - 0.06, 0.006, z], [s * 5.2 - 0.06, 0.006, z + 0.9], [s * 5.2 + 0.06, 0.006, z + 0.9], [s * 5.2 + 0.06, 0.006, z], WHITE); }
  // Old stains under the engine and the wheels
  for (const [x, z, r] of [[0.3, 4.6, 0.7], [-0.5, 5.6, 0.45], [1.5, 1.7, 0.35], [-1.4, 0.9, 0.3], [0.2, -3.6, 0.3]]) for (let k = 0; k < 12; k++) { const p = (q: number): P => { const a = q * Math.PI / 6, w = r * (0.8 + 0.25 * Math.sin(q % 12 * 2.4 + x * 9)); return [x + Math.cos(a) * w, 0.004, z + Math.sin(a) * w]; }; b.tri([x, 0.004, z], p(k + 1), p(k), 0x5f5e58); }
  // Ribbed steel arch with frames
  for (let k = 0; k < n; k++) {
    const [x0, y0] = arch(k / n), [x1, y1] = arch((k + 1) / n), l = Math.hypot(x0 + x1, y0 + y1) / 2, ix = -(x0 + x1) / 2 / l * 0.07, iy = -(y0 + y1) / 2 / l * 0.07, mx = (x0 + x1) / 2 + ix, my = (y0 + y1) / 2 + iy;
    b.quad([x0, y0, FRONT], [mx, my, FRONT], [mx, my, BACK], [x0, y0, BACK], CLAD[k % 3]); b.quad([mx, my, FRONT], [x1, y1, FRONT], [x1, y1, BACK], [mx, my, BACK], CLAD[k % 3]);
    for (let z = -22.5; z < BACK; z += 3) b.rod([x0 * 0.985, y0 * 0.985, z], [x1 * 0.985, y1 * 0.985, z], 0.09, FRAME, 6);
  }
  for (const t of [0.24, 0.38, 0.62, 0.76]) { const [x, y] = arch(t); b.rod([x * 0.975, y * 0.975, FRONT], [x * 0.975, y * 0.975, BACK], 0.05, FRAME, 6); }
  for (const s of [-1, 1]) b.box(s * 8.85, (FRONT + BACK) / 2, 0.25, 0, 0.9, (BACK - FRONT) / 2, CONCRETE, undefined, 0);
  // A wall with an open door at both ends: the jet comes in at the back and leaves at the front.
  const end = () => {
    // Hazard stripes round the door
  for (let k = 0; k < n; k++) {
    const [x0, y0] = arch(k / n), [x1, y1] = arch((k + 1) / n), cut = (a: number, c: number, y: (x: number) => number) => { if (c - a < 1e-6) return; const foot = Math.abs(a + c) / 2 < DOOR.wide ? DOOR.high : 0; b.quad([a, foot, BACK], [c, foot, BACK], [c, Math.max(foot, y(c)), BACK], [a, Math.max(foot, y(a)), BACK], CLAD[(k + 1) % 3]); };
    const y = (x: number) => y0 + (y1 - y0) * (x - x0) / (x1 - x0), stops = [x0, ...[-DOOR.wide, DOOR.wide].filter(q => q > x0 && q < x1), x1];
    for (let i = 1; i < stops.length; i++) cut(stops[i - 1], stops[i], y);
  }
  const stripes = (at: (u: number, v: number) => P, long: number) => { for (let k = 0; k < Math.round(long / 0.3); k++) { const u = k * 0.3, hue = k % 2 ? DARK : YELLOW; b.quad(at(u, 0), at(u + 0.3, 0), at(u + 0.45, 1), at(u + 0.15, 1), hue); } };
  for (const s of [-1, 1]) { b.box(s * (DOOR.wide + 0.2), BACK - 0.05, 0.24, 0, DOOR.high + 0.45, 0.12, DARK, undefined, 0); stripes((u, v) => [s * (DOOR.wide + v * 0.36 + 0.02), u, BACK - 0.19], DOOR.high); }
  b.box(0, BACK - 0.05, DOOR.wide + 0.44, DOOR.high, DOOR.high + 0.45, 0.12, DARK, undefined, 0); stripes((u, v) => [u - DOOR.wide, DOOR.high + 0.04 + v * 0.36, BACK - 0.19], DOOR.wide * 2 - 0.3);
  // The door itself, rolled up
  b.drum('x', [0, DOOR.high + 0.85, BACK - 0.5], -DOOR.wide, DOOR.wide, 0.34, STEEL, 18);
  };
  end(); b.through(placed(0, 0, FRONT + BACK, 0, Math.PI), end);
  // Cable trays
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) { const y = 1.5 + k * 0.09; b.rod([s * 8.4, y, FRONT], [s * 8.4, y, BACK], 0.022, k ? DARK : RED, 5); }
    // Weapons waiting on a rack
    for (const z of [5.6, 7.6]) for (const q of [6.6, 7.7]) { b.rod([s * q, 0, z], [s * q, 1.75, z], 0.04, FRAME, 6); for (const h of [0.55, 1.15]) b.rod([s * 6.5, h, z], [s * 7.8, h, z], 0.03, FRAME, 6); }
  }
  // Tool cabinets on the right wall, a workbench, a board with papers, fire extinguishers
  for (const [x, z, hue] of [[7.5, 2.2, RED], [7.5, 0.9, 0x3d5a73]] as const) { b.box(x, z, 0.35, 0.12, 1.25, 0.55, hue); for (let k = 0; k < 6; k++) { b.box(x - 0.36, z, 0.012, 0.22 + k * 0.17, 0.35 + k * 0.17, 0.5, hue, undefined, 0); b.box(x - 0.39, z, 0.012, 0.3 + k * 0.17, 0.32 + k * 0.17, 0.3, STEEL, undefined, 0); } for (const q of [-0.45, 0.45]) b.drum('x', [x, 0.07, z + q], -0.25, 0.25, 0.07, DARK, 10); }
  b.box(7.2, 9.9, 1.1, 0.85, 0.95, 0.4, 0x8a6f48); for (const q of [6.3, 8.1]) b.box(q, 9.9, 0.05, 0, 0.85, 0.35, FRAME); b.box(7.1, 9.95, 0.25, 0.95, 1.2, 0.18, 0x3d5a73); b.box(7.7, 9.9, 0.12, 0.95, 1.12, 0.12, YELLOW);
  b.box(7.1, 10.4, 0.8, 1.6, 2.5, 0.03, 0x7a6243, undefined, 0); for (let k = 0; k < 7; k++) b.box(6.55 + (k % 4) * 0.36, 10.36, 0.13, 1.68 + (k > 3 ? 0.44 : 0), 2.02 + (k > 3 ? 0.42 : 0), 0.01, [WHITE, 0xcfd8dc, 0xe5d9a8][k % 3], undefined, 0);
  for (const x of [-6.35, 6.0]) { b.lathe('y', [x, 0, 10.1], [[0.05, 0], [0.05, 0.11], [0.62, 0.11], [0.7, 0.05, DARK], [0.78, 0.05], [0.78, 0]], RED, 14); b.box(x, 10.38, 0.16, 1.3, 1.62, 0.02, RED, undefined, 0); }
  // Lamps under the roof, chocks, crates
  for (const x of [-3.6, 3.6]) for (let z = -10; z < 10; z += 4) { const y = 6.05; b.box(x, z, 0.16, y, y + 0.12, 0.95, FRAME, undefined, 0); for (const q of [-0.8, 0.8]) b.rod([x, y + 0.1, z + q], [x, y + 0.75, z + q], 0.012, DARK, 4); }
  for (const s of [-1, 1]) for (const q of [-0.47, 0.47]) b.box(s * 1.42, 1.3 + q, 0.2, 0, 0.17, 0.09, YELLOW);
  for (const [x, z, y] of [[-7.4, 8.9, 0], [-6.7, 9.2, 0], [-7.2, 9, 0.56]]) b.box(x, z, 0.33, y, y + 0.55, 0.42, OLIVE);
  const g = new THREE.Group(), rows: THREE.Mesh[] = [];
  for (const z of ROWS) { const glow = new Shape(); for (const x of [-3.6, 3.6]) glow.box(x, z, 0.12, 6.03, 6.05, 0.9, 0xfff3d8, undefined, 0); rows.push(glow.mesh(true)); }
  g.add(solid(b.mesh()), ...rows); g.userData.rows = rows;
  for (const [w, x, h, z] of [['ir', 7.0, 0.72, 6.6], ['rdr', 7.4, 1.35, 6.6], ['ag', -7.0, 0.72, 6.6], ['gbu', -7.3, 1.42, 6.6]] as [Store, number, number, number][]) { const m = solid(storeMesh(w)); m.position.set(x, h, z); g.add(m); }
  return g;
}

/** The ladder to the cockpit, on the jet's right: the canopy opens to the left. It leans on the sill with two padded hooks. */
const STEPS = 8, RISE = 0.31, LADDER = { x: 1.33, z: -4.15, lean: 0.2, high: 2.78 };
function ladder() {
  const b = new Shape(), { high } = LADDER;
  b.through(placed(LADDER.x, 0, LADDER.z, 0, 0, LADDER.lean), () => {
    for (const s of [-1, 1]) {
      b.box(0, s * 0.2, 0.034, 0.03, high, 0.013, YELLOW, undefined, 0.004); b.box(0, s * 0.2, 0.045, 0, 0.07, 0.022, DARK, undefined, 0.006);
      // Hand rails that go on above the last step, and the hooks over the sill
      b.rod([0.05, high - 1.0, s * 0.225], [0.09, high - 0.9, s * 0.235], 0.013, STEEL, 10); b.rod([0.09, high - 0.9, s * 0.235], [0.09, high - 0.08, s * 0.235], 0.013, STEEL, 10); b.rod([0.09, high - 0.08, s * 0.235], [0.02, high - 0.01, s * 0.21], 0.013, STEEL, 10);
      b.rod([0, high - 0.02, s * 0.2], [-0.13, high + 0.055, s * 0.2], 0.016, STEEL, 10); b.rod([-0.13, high + 0.055, s * 0.2], [-0.2, high + 0.0, s * 0.2], 0.022, DARK, 12);
      b.rod([-0.03, 1.75, s * 0.2], [-0.16, 1.75, s * 0.2], 0.012, STEEL, 8); b.drum('x', [-0.16, 1.75, s * 0.2], -0.03, 0.01, 0.034, DARK, 16);
    }
    // Flat steps with a ribbed grip
    for (let k = 1; k <= STEPS; k++) { const y = k * RISE; b.through(placed(0, y, 0, 0, 0, -LADDER.lean), () => { b.box(0.005, 0, 0.05, -0.012, 0.012, 0.19, STEEL, undefined, 0.003); for (let q = 0; q < 5; q++) b.box(-0.031 + q * 0.018, 0, 0.004, 0.012, 0.0165, 0.18, DARK, undefined, 0); }); }
    b.box(0.036, 0, 0.002, 1.5, 1.6, 0.1, 0xa63c2e, undefined, 0);
  });
  return solid(b.mesh());
}

/** A low lift on wheels that carries one weapon and raises it to its station. */
class Lift {
  readonly group = new THREE.Group();
  private bed: THREE.Mesh;
  private arms: THREE.Mesh[] = [];
  readonly beacon: THREE.Mesh;
  height = LOW;
  load: THREE.Object3D | null = null;
  constructor() {
    const b = new Shape();
    b.box(0, 0, 0.4, 0.16, 0.28, 0.95, YELLOW); for (const s of [-1, 1]) for (const z of [-0.75, 0.75]) b.lathe('x', [s * 0.46, 0.14, z], [[-0.05, 0], [-0.05, 0.14, DARK], [0.05, 0.14], [0.05, 0.07, STEEL], [0.05, 0]], DARK, 14);
    for (let k = 0; k < 5; k++) b.box(-0.405, -0.7 + k * 0.35, 0.006, 0.18, 0.26, 0.09, DARK, undefined, 0);
    // It drives itself: a bumper with stripes, sensor eyes in front and behind, and a lamp on a short mast
    for (const s of [-1, 1]) { b.box(0, s * 0.99, 0.42, 0.1, 0.25, 0.04, DARK); for (let k = 0; k < 4; k++) b.box(-0.31 + k * 0.205, s * 1.034, 0.05, 0.12, 0.23, 0.004, YELLOW, undefined, 0); b.drum('z', [s * 0.3, 0.3, s * 0.93], -0.04, 0.04, 0.035, STEEL, 12, DARK); }
    b.box(0.33, -0.86, 0.055, 0.28, 0.4, 0.07, DARK); b.rod([0.33, 0.4, -0.86], [0.33, 0.58, -0.86], 0.012, STEEL, 6); b.box(-0.3, -0.84, 0.07, 0.28, 0.36, 0.09, 0x3d5a73);
    const lamp = new Shape(); lamp.lathe('y', [0.33, 0.58, -0.86], [[0, 0], [0, 0.038], [0.055, 0.036], [0.075, 0.02], [0.08, 0]], 0xffa52e, 14); this.beacon = lamp.mesh(true);
    const t = new Shape(); t.box(0, 0, 0.3, -0.06, 0, 0.85, STEEL); for (const z of [-0.55, 0.55]) for (const s of [-1, 1]) { t.quad([s * 0.05, 0, z - 0.05], [s * 0.05, 0, z + 0.05], [s * 0.2, 0.13, z + 0.05], [s * 0.2, 0.13, z - 0.05], DARK); t.box(s * 0.2, z, 0.02, 0, 0.13, 0.06, DARK); }
    this.bed = t.mesh();
    for (let k = 0; k < 4; k++) { const a = new Shape(); a.drum('y', [0, 0, 0], 0, 1, 0.025, STEEL, 8); this.arms.push(a.mesh()); }
    this.group.add(b.mesh(), this.bed, ...this.arms); solid(this.group); this.group.add(this.beacon); this.set(LOW);
  }
  set(height: number) {
    this.height = height; this.bed.position.y = height;
    // Crossed arms on both sides that open as the bed rises
    const rise = height - 0.34, reach = Math.sqrt(Math.max(0.01, 1.5 * 1.5 - rise * rise)) / 2;
    this.arms.forEach((m, i) => { const s = i < 2 ? -0.3 : 0.3, f = i % 2 ? 1 : -1, way = V(0, rise, -2 * reach * f); m.position.set(s, 0.28, reach * f); m.scale.set(1, way.length(), 1); m.quaternion.setFromUnitVectors(V(0, 1, 0), way.normalize()); });
    if (this.load) this.load.position.set(0, height + CRADLE, 0);
  }
  take(o: THREE.Object3D | null) { if (this.load) this.group.remove(this.load); this.load = o; if (o) { o.rotation.set(0, 0, 0); o.position.set(0, this.height + CRADLE, 0); this.group.add(o); } }
}
const LOW = 0.42, CRADLE = 0.22;

/** The climb into the seat: time in seconds, where the eye is, what it looks at, the angle of view, and how far the jet still sits above the middle of the picture. */
const SEAT = V(EYE.x, UP + EYE.y, EYE.z), CLIMB: number[][] = [
  [0, 1.15, 2.75, -19, 0, 1.65, 1, 21.5, 1], [0.3, 1.2, 2.72, -18.2, 0.05, 1.68, 0, 22.5, 0.9], [1.5, 2.6, 1.78, -7.4, 0.8, 2.2, -4.0, 48, 0], [2.05, 2.25, 1.8, -4.9, 0.75, 2.72, -4.1, 52, 0],
  [3.3, 1.42, 3.5, -4.35, 0.05, 2.62, -4.45, 56, 0], [4.05, 0.5, 3.72, -4.0, 0.0, 2.72, -4.75, 58, 0], [4.7, 0.02, 3.2, -3.88, 0, 2.86, -6, 61, 0], [5.1, SEAT.x, SEAT.y, SEAT.z, 0, SEAT.y, -10, 63.7, 0]];
/** The way up the ladder: for each moment where the eye is, where it looks, how wide, and how much of the arming picture is left. */
export const path = curve(CLIMB), LAST = CLIMB[CLIMB.length - 1][0];

type Phase = 'in' | 'up' | 'fix' | 'down' | 'out';
interface Job { at: number; /** What it brings; null comes to take something away. */ brings: Thing | null; /** What it handles, brought or taken. */ what: Thing | null; phase: Phase; t: number }
/** One lift for each side of the jet. */
class Team {
  readonly lift = new Lift();
  job: Job | null = null;
  constructor(readonly side: 1 | -1) { this.rest(); }
  rest() { this.job = null; this.lift.take(null); this.lift.set(LOW); this.lift.group.visible = false; }
}
/** Which way the lift goes: in from the side, then straight back under its station. */
function way(i: number, t: number, w: Thing | null = null) {
  const { x, z } = station(i, w), s = x < 0 ? -1 : 1, low = i < 2 || i === POD_AT, a = [s * 6.6, low ? -2.9 : -3.4], b = [x, low ? -2.7 : -2.9], k = 1 - t;
  const at = (n: 0 | 1, c: number) => k * k * a[n] + 2 * k * t * b[n] + t * t * c, go = (n: 0 | 1, c: number) => 2 * k * (b[n] - a[n]) + 2 * t * (c - b[n]);
  return { x: at(0, x), z: at(1, z), yaw: Math.atan2(go(0, x), go(1, z)) };
}
const long = (i: number) => { let n = 0, p = way(i, 0); for (let k = 1; k <= 12; k++) { const q = way(i, k / 12); n += Math.hypot(q.x - p.x, q.z - p.z); p = q; } return n; };
/** Metres a second, and seconds for the work at the station. */
const DRIVE = 2, WORK = { up: 0.9, fix: 0.7, down: 0.7 };

/** Where the fuel goes in, on the left side of the air intake, and where it comes from. */
const FILLER = V(-1.21, UP - 0.46, -0.72), PUMP = { x: -5.75, z: 3.1 }, RINGS = 132, SIDES = 10;
/** The boom that brings the hose: a carriage on a rail under the roof, with a tube that comes down between the canard and the wing. */
const RAIL = { y: 4.9, z: FILLER.z, from: -6.4, to: -1.2, park: -5.1 }, HOSE = 4.6;

const MID: P = [0, 3, -4], KINDS = { paint: [0x66736a, 0x616e66, 0x6b786e], concrete: [0x77766f, 0x7b7a73, 0x73726c, 0x55544f, CONCRETE], metal: [STEEL, 0xb9c0c4], rubber: [DARK, 0x26282a, 0x5f5e58], wood: [0x8a6f48, 0x7a6243], paper: [0xcfd8dc, 0xe5d9a8] };
/** The arming screen's own place: a shelter with your jet, lifts that bring the weapons, and a boom with the fuel hose. Nobody is to be seen: the crew chief talks to you by radio. It is separate from the world outside, so that it costs nothing in flight. */
export class ArmingBay {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(21.5, 16 / 9, 0.3, 400);
  private jet = new Gripen();
  private view: Outdoors | null = null;
  private seen = '';
  private lamp = new THREE.SpotLight(0xffecd0, 3.6, 0, 0.75, 0.6, 0);
  private daylight = new THREE.SpotLight(0xffffff, 2, 0, 0.6, 0.8, 0);
  private ambient = new THREE.HemisphereLight(0xffffff, 0x777777, 1);
  readonly teams = [new Team(-1), new Team(1)];
  private stuff = matter({ low: [-WIDE, 0, FRONT], high: [WIDE, HIGH, BACK], eye: MID }); private relit = true; private bright = 1;
  private hall: THREE.Group; private steps: THREE.Object3D;
  private carriage: THREE.Mesh; private tube: THREE.Mesh;
  private nozzle: THREE.Mesh; private needle: THREE.Mesh; private lit: THREE.Mesh;
  private hose: THREE.Mesh;
  /** What hangs on the jet now, and what you chose. */
  private on: (Thing | null)[] = things({ rails: RAILS.map(() => null), pod: false });
  private want = [...this.on];
  /** Where the boom is, from 0 at the wall to 1 plugged in, and how full the extra tanks are. */
  private reach = 0; private filled = 0; private full = false;
  private time = 0;
  /** How much of the picture the board covers from below, from 0 to 1. */
  board = 0.36;
  /** Motion off: everything is in its place at once. */
  still = false;

  /** Give back all memory. The room is built anew for the next visit. */
  dispose() { release(this.scene, this.panes, this.set?.group, this.ahead); }
  constructor() {
    this.scene.background = new THREE.Color(0x14181a);
    this.jet.group.position.y = UP; this.jet.update(1, false, 0); this.jet.steer(NEUTRAL, 10); this.jet.manned = false; solid(this.jet.group, true, false);
    this.lamp.position.set(4.5, 10, -11); this.lamp.target.position.set(0, 0.5, 1.5); this.lamp.castShadow = true; this.lamp.shadow.mapSize.set(2048, 2048); this.lamp.shadow.camera.near = 3; this.lamp.shadow.camera.far = 30; this.lamp.shadow.normalBias = 0.03; this.lamp.shadow.bias = -0.0008;
    this.daylight.position.set(-5, 6, 24); this.daylight.target.position.set(0, 1.5, 0);
    // The nozzle with its collar points to +x, and its elbow is where the tube ends.
    const n = new Shape(); n.lathe('x', [0, 0, 0], [[-0.09, 0], [-0.09, 0.06, FRAME], [0.12, 0.06, YELLOW], [0.16, 0.085], [0.24, 0.085, STEEL], [0.26, 0.055], [0.42, 0.05], [0.44, 0.075, DARK], [0.5, 0.075], [0.5, 0]], FRAME, 20); n.lathe('y', [0, 0, 0], [[-0.085, 0], [-0.085, 0.05], [0, 0.085], [0.16, 0.085], [0.18, 0.06], [0.18, 0]], FRAME, 20);
    this.nozzle = n.mesh();
    const w = new Shape(); w.box(0, 0, 0.2, 0.02, 0.2, 0.16, YELLOW); w.box(0, 0, 0.13, -0.28, 0.02, 0.12, FRAME); for (const s of [-1, 1]) for (const q of [-0.13, 0.13]) w.drum('z', [q, 0.13, s * 0.17], -0.03, 0.03, 0.06, DARK, 14); w.lathe('y', [0, 0, 0], [[-1.0, 0], [-1.0, 0.075, STEEL], [-0.28, 0.075], [-0.28, 0]], STEEL, 20);
    this.carriage = w.mesh();
    const u = new Shape(); u.lathe('y', [0, 0, 0], [[0, 0], [0, 0.052, 0xb9c0c4], [2.4, 0.052], [2.4, 0]], 0xb9c0c4, 18); this.tube = u.mesh();
    const beam = new Shape(), span = (RAIL.from + RAIL.to) / 2, half = (RAIL.to - RAIL.from) / 2; for (const h of [0, 0.2]) beam.box(span, RAIL.z, half, RAIL.y + 0.07 + h, RAIL.y + 0.09 + h, 0.07, FRAME, undefined, 0); beam.box(span, RAIL.z, half, RAIL.y + 0.09, RAIL.y + 0.27, 0.012, FRAME, undefined, 0);
    for (const q of [-5.6, -3.6, -1.5]) beam.rod([q, RAIL.y + 0.28, RAIL.z], [q, HIGH * Math.sin(Math.acos(-q / WIDE)) ** 0.75, RAIL.z], 0.03, FRAME, 6);
    const p = new Shape(), { x, z } = PUMP;
    p.box(x, z, 0.5, 0.18, 1.35, 0.42, 0xc9b98a); p.box(x, z, 0.53, 0.12, 0.22, 0.46, DARK); p.box(x, z, 0.52, 1.35, 1.42, 0.44, FRAME); p.drum('y', [x + 0.05, 1.42, z + 0.1], 0, 0.28, 0.13, FRAME, 14);
    for (const s of [-1, 1]) for (const q of [-0.3, 0.3]) p.drum('x', [x + s * 0.5, 0.14, z + q], -0.05, 0.05, 0.14, DARK, 12);
    p.drum('z', [x, 1.02, z - 0.42], -0.05, 0, 0.21, DARK, 24, WHITE); p.box(x, z - 0.43, 0.3, 0.42, 0.62, 0.01, RED, undefined, 0); p.rod([x + 0.3, 0.45, z - 0.42], [x + 0.3, 0.45, z - 0.6], 0.06, STEEL, 10);
    for (let k = 0; k <= 8; k++) { const a = -2.2 + k * 0.55; p.box(x - Math.sin(a) * 0.165, z - 0.474, 0.008, 1.02 + Math.cos(a) * 0.165 - 0.012, 1.02 + Math.cos(a) * 0.165 + 0.012, 0.003, DARK, undefined, 0); }
    const e = new Shape(); e.box(0, 0, 0.011, -0.03, 0.14, 0.004, RED, undefined, 0); this.needle = e.mesh(); this.needle.position.set(x, 1.02, z - 0.482);
    const l = new Shape(); l.drum('z', [x - 0.36, 1.2, z - 0.42], -0.03, 0, 0.04, 0x8ff0a0, 12); this.lit = l.mesh(true);
    const g = new THREE.BufferGeometry(), index: number[] = [], hue = new Float32Array(RINGS * SIDES * 3), black = new THREE.Color(0x26282a), band = new THREE.Color(YELLOW);
    for (let i = 0; i < RINGS; i++) for (let k = 0; k < SIDES; k++) { (i % 12 === 0 ? band : black).toArray(hue, (i * SIDES + k) * 3); if (i) { const a = (i - 1) * SIDES, c = i * SIDES, q = (k + 1) % SIDES; index.push(a + k, c + k, a + q, a + q, c + k, c + q); } }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(hue, 3)); g.setIndex(index);
    this.hose = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide })); this.hose.frustumCulled = false;
    this.hall = room(); this.steps = ladder();
    this.scene.add(this.hall, this.steps, this.jet.group, solid(p.mesh()), this.needle, this.lit, solid(this.nozzle), solid(this.carriage), solid(this.tube), solid(beam.mesh()), solid(this.hose), this.ambient, this.lamp, this.lamp.target, this.daylight, this.daylight.target, ...this.teams.map(t => t.lift.group));
  }

  /** Light and view through the door for this mission's sky and place. */
  private dress(sky: Sky) {
    const key = `${sky} ${region.id}`; if (key === this.seen) return;
    this.seen = key;
    this.view?.dispose(); this.scene.add(this.view = new Outdoors(sky, { sun: [-0.6, 0.55] }));
    const look = lookAt(sky, 0);
    this.daylight.color.setHex(look.sun[0]); this.daylight.intensity = look.sun[1] * 0.4;
    this.ambient.color.setHex(look.ambient[0]).lerp(new THREE.Color(0xfff4e6), 0.5); this.ambient.groundColor.setHex(0x7a7872); this.bright = 1.15 + look.ambient[2] * 0.25; this.relit = true;
    this.jet.wear(home());
  }
  /** Show the screen for a mission. The load is on already, except one pair under the wings: that is just being brought. */
  open(l: Loadout, sky: Sky) {
    this.strike(); this.dress(sky); this.shut();
    this.want = things(l); this.full = !!l.full;
    this.on = [...this.want];
    for (const t of this.teams) t.rest();
    if (!this.still) for (const pair of [[4, 5], [2, 3], [6, 7]]) if (pair.some(i => this.want[i])) { for (const i of pair) this.on[i] = null; break; }
    this.reach = this.filled = +this.full;
    this.hang(); this.step(0);
  }
  /** You chose something else. The crew starts on it at once, and you do not have to wait for them. */
  choose(l: Loadout) {
    this.want = things(l); this.full = !!l.full;
    if (this.still) { this.on = [...this.want]; this.reach = this.filled = +this.full; for (const t of this.teams) t.rest(); this.hang(); }
  }
  /** Is this station still being worked on? */
  busy(i: number) { return this.on[i] !== this.want[i]; }
  get fuelling() { return this.full && this.filled < 1; }
  get done() { return this.on.every((w, i) => w === this.want[i]) && this.teams.every(t => !t.job) && this.reach === +this.full; }
  /** What hangs on the jet at this moment. */
  get mounted(): Loadout { return { rails: this.on.slice(0, POD_AT) as Loadout['rails'], pod: !!this.on[POD_AT] }; }
  private hang() { this.jet.setStores(this.mounted); solid(this.jet.group, true, false); clothe(this.jet.group, this.stuff, KINDS, 'paint'); clothe(this.scene, this.stuff, KINDS, 'enamel'); }

  step(dt: number) {
    this.time += dt;
    for (const t of this.teams) this.work(t, dt);
    this.fuel(dt);
  }
  private make(w: Thing) { const m = w === 'pod' ? podMesh() : storeMesh(w); if (w === 'pod') { m.geometry.translate(0, 1.52, 0.16); m.visible = true; } return clothe(solid(m), this.stuff, { rubber: KINDS.rubber }, 'paint'); }

  private work(t: Team, dt: number) {
    const mine = (i: number) => (station(i).x < 0) === (t.side < 0), left = this.on.map((_, i) => i).filter(i => mine(i) && this.busy(i));
    if (!t.job && left.length) {
      // What hangs there comes off first; then the new one is brought.
      const at = left[0], brings = this.on[at] ? null : this.want[at];
      t.job = { at, brings, what: brings ?? this.on[at], phase: 'in', t: 0 };
      t.lift.group.visible = true; t.lift.set(LOW); t.lift.take(brings && this.make(brings));
    }
    const j = t.job;
    if (!j) return;
    // More to do, more haste.
    const w = j.what, s = station(j.at, w), high = UP + s.y - CRADLE, pace = Math.min(1.7, 1.1 + 0.2 * (left.length - 1)), move = j.phase === 'in' || j.phase === 'out';
    j.t = Math.min(1, j.t + dt * pace / (move ? long(j.at) / DRIVE : WORK[j.phase as 'up']));
    const p = way(j.at, smooth(move ? j.phase === 'in' ? j.t : 1 - j.t : 1), w);
    t.lift.group.position.set(p.x, 0, p.z); t.lift.group.rotation.y = p.yaw;
    if (j.phase === 'up') t.lift.set(LOW + (high - LOW) * smooth(j.t)); else if (j.phase === 'down') t.lift.set(high + (LOW - high) * smooth(j.t));
    t.lift.beacon.visible = (this.time * 1.6 + (t.side > 0 ? 0.5 : 0)) % 1 < 0.55;
    if (j.t < 1) return;
    const next = (phase: Phase) => { j.phase = phase; j.t = 0; };
    if (j.phase === 'in') next('up'); else if (j.phase === 'up') next('fix');
    else if (j.phase === 'fix') { if (j.brings) t.lift.take(null); else if (w) t.lift.take(this.make(w)); this.on[j.at] = j.brings; this.hang(); next('down'); }
    else if (j.phase === 'down') next('out');
    else t.rest();
  }
  /** The carriage rolls out, the tube comes down, and the nozzle pushes home. Back the other way round. */
  private fuel(dt: number) {
    const goal = +this.full;
    this.reach += Math.sign(goal - this.reach) * Math.min(Math.abs(goal - this.reach), dt / 4.2);
    const r = this.reach, roll = smooth(r / 0.55), low = smooth((r - 0.5) / 0.35), push = smooth((r - 0.86) / 0.14), home = FILLER.x - 0.46;
    this.filled = r === 1 && this.full ? Math.min(1, this.filled + dt / 6) : r < 0.8 ? Math.max(0, this.filled - dt) : this.filled;
    const x = RAIL.park + (home - 0.24 - RAIL.park) * roll + 0.24 * push, y = 3.75 + (FILLER.y - 3.75) * low;
    this.carriage.position.set(x, RAIL.y, RAIL.z); this.nozzle.position.set(x, y, RAIL.z); this.tube.position.set(x, y + 0.1, RAIL.z);
    this.needle.rotation.z = -2.2 + 4.4 * (0.12 + 0.86 * this.filled); this.lit.visible = this.fuelling && Math.sin(this.time * 9) > -0.3;
    this.lay(x, y);
  }
  /** The hose climbs from the pump to the rail, hangs in a bow to the carriage, and runs down the tube. While fuel flows, it swells a little on its way. */
  private lay(x: number, y: number) {
    const z = RAIL.z + 0.13, a = RAIL.from + 0.25, d = x - a, bow = Math.min(1.25, 0.12 + Math.sqrt(Math.max(0, HOSE - d) * Math.max(d, 0.5)) * 0.42), top = RAIL.y - 0.05;
    const pts = [V(PUMP.x + 0.3, 0.45, PUMP.z - 0.58), V(PUMP.x + 0.28, 0.3, PUMP.z - 0.95), V(PUMP.x - 0.35, 0.6, PUMP.z - 1.7), V(a - 0.25, 2.4, z + 0.9), V(a - 0.1, top - 0.3, z + 0.15), V(a + d * 0.22, top - bow * 0.75, z), V(a + d * 0.5, top - bow, z), V(a + d * 0.8, top - bow * 0.7, z), V(x - 0.16, top - 0.22, z), V(x - 0.13, (top + y) / 2, z), V(x - 0.14, y + 0.3, z - 0.02), V(x - 0.08, y + 0.02, RAIL.z + 0.03)];
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pos = this.hose.geometry.getAttribute('position') as THREE.BufferAttribute, nor = this.hose.geometry.getAttribute('normal') as THREE.BufferAttribute, run = this.fuelling && this.reach === 1;
    const p = V(0, 0, 0), t = V(0, 0, 0), u = V(0, 0, 1), v = V(0, 0, 0);
    for (let i = 0; i < RINGS; i++) {
      const q = i / (RINGS - 1); c.getPoint(q, p); c.getTangent(q, t);
      // Carry the ring along without twisting it.
      u.addScaledVector(t, -u.dot(t)).normalize(); v.crossVectors(t, u);
      const r = 0.04 + (i % 12 === 0 ? 0.008 : 0) + (run ? 0.014 * Math.max(0, Math.sin(q * 40 - this.time * 7)) : 0);
      for (let s = 0; s < SIDES; s++) { const a = s / SIDES * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), n = i * SIDES + s; nor.setXYZ(n, u.x * x + v.x * y, u.y * x + v.y * y, u.z * x + v.z * y); pos.setXYZ(n, p.x + nor.getX(n) * r, p.y + nor.getY(n) * r, p.z + nor.getZ(n) * r); }
    }
    pos.needsUpdate = nor.needsUpdate = true;
  }

  /** The front door shows the same country, and the canopy opens. Both are made when you first climb in. */
  private lid: ReturnType<Gripen['lid']> | null = null;
  private panes = new THREE.Scene(); private ahead: THREE.Object3D | null = null; private climbing = 0;
  private eye = new THREE.PerspectiveCamera(); private light = new THREE.HemisphereLight();
  /** Leave the board and climb into the jet. */
  climb(cockpit: Room) {
    if (!this.lid) {
      this.lid = this.jet.lid(); this.jet.group.add(this.lid.frames);
      this.panes.add(this.lid.panes, this.light); this.lid.panes.position.y = UP;
    }
    if (this.ahead) this.ahead.removeFromParent();
    this.ahead = new THREE.Group(); const far = this.view!.twin(); far.rotation.y = Math.PI; far.position.z = FRONT + BACK; this.ahead.add(far); this.scene.add(this.ahead);
    this.light.copy(this.ambient); this.climbing = 0; cockpit.sleep();
  }
  /** One picture of the climb. It returns how dark it is: 1 when you sit and it is over. */
  ascend(r: THREE.WebGLRenderer, dt: number, cockpit: Room): number {
    this.step(dt); this.climbing += dt;
    const t = Math.min(LAST, this.climbing), c = this.camera, [x, y, z, lx, ly, lz, fov, up] = path(t), near = c.near, far = c.far;
    // Your weight shifts a little with every step.
    const on = smooth((t - 2.05) / 0.3) * (1 - smooth((t - 3.1) / 0.3)), step = (y - 1.8) / RISE * Math.PI;
    c.position.set(x, y + on * 0.022 * Math.abs(Math.sin(step)), z + on * 0.02 * Math.sin(step)); c.lookAt(lx, ly, lz);
    const k = this.board > 0.42 ? 1.25 : 1, shift = this.board > 0.42 ? 0.31 : 0.347, scale = 1 + (k - 1) * up;
    c.fov = fov; c.near = 0.04; c.far = 400; c.setViewOffset(1920, 1080, -960 * (scale - 1), (540 - shift * 1080 * k) * up + (540 - BACK_SEAT.middle) * smooth((t - 4.2) / 0.9), 1920 * scale, 1080 * scale); c.updateMatrixWorld();
    this.lid!.swing(1.32 * smooth((t - 0.15) / 1.5)); this.jet.boarding = true; this.lid!.frames.visible = true;
    const auto = r.shadowMap.autoUpdate, clear = r.autoClear; this.glow(r); develop(r, () => {
    r.shadowMap.autoUpdate = true; r.render(this.scene, c); r.shadowMap.autoUpdate = auto;
    // The cockpit has its own scene, measured from the pilot's eye. The same lens and depths make it part of this one.
    const e = this.eye; e.copy(c); e.position.sub(SEAT); e.updateMatrixWorld();
    const lamp = this.lamp.position; cockpit.within(r, e, this.ambient, { dir: { x: lamp.x / 12, y: lamp.y / 12, z: (lamp.z - SEAT.z) / 12 }, power: 0.42, color: [255, 236, 208] });
    r.autoClear = false; r.render(this.panes, c); r.autoClear = clear;
    }, c);
    c.fov = 21.5; c.near = near; c.far = far; c.updateProjectionMatrix();
    return smooth((this.climbing - LAST + 0.35) / 0.35);
  }
  private set: { rows: THREE.PointLight[]; door: THREE.Group; slats: THREE.Mesh[]; snow: Snow; group: THREE.Group } | null = null;
  private filming = false; private dusk = false;
  /**
   * The opening film: `lit` rows of lamps are on, from the tail to the nose, and the front door is `open` from 0 to 1.
   * From in front you see the lamps come on over the jet, from behind the door rolls up on a night with snow.
   */
  film(r: THREE.WebGLRenderer, o: { from: 'front' | 'behind'; at: number; lit: number; open: number; load: Loadout; time: number }) {
    if (!this.set) {
      const rows = ROWS.map(z => { const l = new THREE.PointLight(0xffe0b4, 0, 17, 1.1); l.position.set(0, 5.7, z); return l; }), door = new THREE.Group(), slats: THREE.Mesh[] = [];
      for (let k = 0; k < 24; k++) { const b = new Shape(); b.box(0, 0, DOOR.wide, 0, 0.215, 0.03, k % 2 ? STEEL : 0x74808a, undefined, 0); b.box(0, 0.035, DOOR.wide, 0, 0.02, 0.012, FRAME, undefined, 0); if (!k) b.box(0, 0.04, DOOR.wide, 0, 0.12, 0.03, YELLOW, undefined, 0); const m = b.mesh(); slats.push(m); door.add(m); }
      // The door behind the jet stays shut.
      const shut = new THREE.Group(); for (const [k, m] of slats.entries()) { const c = m.clone(); c.position.y = k * 0.222; shut.add(c); } shut.position.z = BACK - 0.3;
      door.position.z = FRONT + 0.3;
      const snow = new Snow(4200, V(26, 12, 40), 0.1); snow.points.position.set(0, 5, FRONT - 24);
      const group = new THREE.Group(); group.add(...rows, solid(door), solid(shut), snow.points);
      // It has snowed here, whatever the season of the region is.
      const ahead = new Outdoors('night', { fresh: true, sun: [0.4, 0.6] }); ahead.colour(0xc4d0ee); ahead.rotation.y = Math.PI; ahead.position.z = FRONT + BACK; group.add(ahead);
      this.set = { rows, door, slats, snow, group };
    }
    const s = this.set, V3 = (a: number[], b: number[], k: number) => V(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
    if (!this.filming) {
      this.filming = true; this.shut(); this.dress('night');
      for (const t of this.teams) t.rest();
      this.scene.add(s.group); clothe(this.scene, this.stuff, KINDS, 'enamel');
      this.on = things(o.load); this.hang(); this.reach = this.filled = 0; this.full = false; this.fuel(0);
      this.view!.visible = false;
      this.dusk = false;
    }
    const on = (i: number) => { const t = o.lit - i; return t <= 0 ? 0 : t < 0.12 ? 0.7 : t < 0.22 ? 0.15 : Math.min(1, 0.6 + t * 0.5); }, all = ROWS.reduce((n, _, i) => n + on(i), 0) / ROWS.length;
    (this.hall.userData.rows as THREE.Mesh[]).forEach((m, i) => { (m.material as THREE.MeshBasicMaterial).color.setScalar(0.07 + 0.93 * on(i)); s.rows[i].intensity = 5.5 * on(i); });
    this.lamp.intensity = 1.1 * all; this.ambient.color.setHex(0x8fa3c4).lerp(new THREE.Color(0xffe8cc), all * 0.8); this.ambient.groundColor.setHex(0x23262b); this.ambient.intensity = 0.1 + 0.42 * all;
    // Once, with every lamp on, the shelter lights itself; from then on that light follows the lamps.
    if (!this.dusk) { this.dusk = true; const { intensity } = this.lamp, rows = s.rows.map(l => l.intensity); this.lamp.intensity = 1.1; for (const l of s.rows) l.intensity = 5.5; echo(r, this.scene, V(...MID)); this.lamp.intensity = intensity; s.rows.forEach((l, i) => { l.intensity = rows[i]; }); }
    this.scene.environmentIntensity = 0.7 * all;
    this.daylight.position.set(-3, 7, FRONT - 22); this.daylight.target.position.set(0, 0.5, -6); this.daylight.color.setHex(0x9db8ee); this.daylight.intensity = 2.2 * o.open;
    // The slats go up one after another and vanish on the drum.
    s.slats.forEach((m, k) => { m.position.y = k * 0.222 + o.open * (DOOR.high + 0.1); m.visible = m.position.y < DOOR.high + 0.62; });
    s.snow.fall(o.time); this.steps.visible = o.from === 'front';
    const c = this.camera, k = o.at / 3.4, [eye, look, fov] = o.from === 'front' ? [V3([-3.4, 1.15, -15.2], [-2.5, 1.3, -14.2], k), V3([0.5, 2.7, 0], [0.3, 2.5, -3], k), 46] as const : [V3([5.5, 1.35, 1.2], [5.0, 1.5, -0.4], k), V3([0.1, 2.5, -24], [0.1, 2.5, -24], k), 46] as const;
    c.clearViewOffset(); c.fov = fov; c.far = 400; c.position.copy(eye); c.lookAt(look); c.updateProjectionMatrix(); c.updateMatrixWorld();
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = true; develop(r, this.scene, c); r.shadowMap.autoUpdate = auto;
    c.fov = 21.5; c.updateProjectionMatrix();
  }
  /** The film is over: everything back for the arming screen, which dresses the shelter again. */
  strike() {
    if (!this.filming) return;
    this.filming = false; this.seen = ''; this.set!.group.removeFromParent(); this.steps.visible = true;
    for (const m of this.hall.userData.rows as THREE.Mesh[]) (m.material as THREE.MeshBasicMaterial).color.setScalar(1);
    this.lamp.intensity = 3.6; this.daylight.position.set(-5, 6, 24); this.daylight.target.position.set(0, 1.5, 0);
  }
  /** Back to the closed jet, for the next arming. */
  private shut() { this.jet.boarding = false; if (this.lid) this.lid.frames.visible = false; if (this.ahead) this.ahead.visible = false; }

  /** Light the shelter by its own walls and the open door, whenever the sky has changed. */
  private glow(r: THREE.WebGLRenderer) { if (!this.relit) return; this.relit = false; this.ambient.intensity = this.bright; settle(r, this.scene, V(...MID), this.ambient, 0.55, 1); }
  /** Aim the camera. The picture is moved up to leave room for the board below. */
  private aim() {
    const t = this.still ? 0 : this.time, c = this.camera;
    c.position.set(1.15 + 0.2 * Math.sin(t * 0.21), 2.75 + 0.06 * Math.sin(t * 0.33), -19); c.lookAt(0, 1.65, 1);
    // On small screens the board is higher, so the picture shows a little more and sits higher.
    const k = this.board > 0.42 ? 1.25 : 1, y = this.board > 0.42 ? 0.31 : 0.347;
    c.setViewOffset(1920, 1080, -960 * (k - 1), 540 - y * 1080 * k, 1920 * k, 1080 * k); c.updateMatrixWorld();
  }
  /** Where the label of each station belongs, from 0 to 1 across and down the whole picture. */
  labels() {
    return Array.from({ length: POD_AT + 1 }, (_, i) => {
      const s = station(i), p = (i === POD_AT ? V(1.35, 0.95, -1.9) : i < 2 ? V(s.x, 0.5, -0.4) : V(s.x, UP + 0.62, s.z)).project(this.camera);
      return { x: p.x / 2 + 0.5, y: 0.5 - p.y / 2 };
    });
  }
  draw(r: THREE.WebGLRenderer, dt: number) {
    if (dt) this.step(this.still ? 0 : dt);
    this.aim();
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = true;
    this.glow(r); develop(r, this.scene, this.camera);
    r.shadowMap.autoUpdate = auto;
  }
}
