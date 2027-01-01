import * as THREE from 'three';
import type { Nation } from '../sim/nation';
import { heightSample } from '../sim/terrain';
import type { Table } from '../screens/map';
import { solid } from './light';
import { MATTER } from './matter';
import { Shape } from './shape';
import { type Kind, MODELS } from './world';
import type { Kind as Mission } from '../sim/loadout';
import { Replay, modelFor } from './tracks';

/** The board in metres, how far it leans towards you, and where its middle is. */
export const BOARD = { wide: 4, deep: 3.5, lean: 0.6, high: 1.35 };
/** How far above the hills the highest flight goes, metres. */
const AIR = 0.5;
const NX = 240, NZ = 210, RELIEF = 0.34, THICK = 0.1;
const WOOD = 0x55625f, PALE = 0x8d9895, DARK = 0x24292d, STEEL = 0x7c8791, RED = 0xa63c2e, WHITE = 0xe4e1d6, BLUE = 0x3d5a73, YELLOW = 0xd8b34a;

/** What stands on the table for a name, and its length there in metres. Something unknown stays a plain arrow. */
const FLYING: [RegExp, Kind, number][] = [[/^TU-95/, 'tu95', 0.52], [/^SU-57/, 'su57', 0.38], [/^SU-34/, 'su34', 0.36], [/^SU-25/, 'redsu25', 0.28], [/^F-16/, 'f16', 0.28], [/^MIG-29/i, 'mig29', 0.3], [/^F-35/, 'f35', 0.28], [/^JAS-39/, 'gripen', 0.27], [/^BOMBERS/, 'su24', 0.36], [/^TRANSPORT/, 'tp84', 0.44], [/^UGGLA/, 'globaleye', 0.42], [/^FIGHTER/, 'su35', 0.36], [/^ITS MISSILES/, 'cruise', 0.2], [/^GROUP/, 'drone', 0.2]];
const STANDING: [RegExp, Kind, number][] = [[/^HOME/, 'gripen', 0.27], [/^LAUNCHERS/, 'launcher', 0.23], [/^WARSHIP/, 'warship', 0.3], [/^LANDING SHIPS/, 'landing', 0.28], [/^COLUMN/, 'tank', 0.22], [/^(TRAIN|RAILWAY)/, 'locomotive', 0.24], [/^OUR TROOPS/, 'apc', 0.21], [/^BRIDGE/, 'bridge', 0.3], [/^PILOT/, 'canopy', 0.2], [/^CONVOYS/, 'cargo', 0.22], [/^LELEKA/, 'helo', 0.26], [/^SHERSHEN/, 'hind', 0.26], [/^CARGO SHIP/, 'freighter', 0.28]];
export const pieceFor = (name: string, flies: boolean) => (flies ? FLYING : STANDING).find(([r]) => r.test(name)) ?? null;

/** The stand under the board, its rim, and what lies on the rim. In the board's own frame: y is up from it. */
function stand() {
  const b = new Shape(), w = BOARD.wide / 2, d = BOARD.deep / 2;
  for (const s of [-1, 1]) { b.box(s * (w + 0.07), 0, 0.065, -THICK - 0.06, 0.035, d + 0.135, WOOD); b.box(0, s * (d + 0.07), w, -THICK - 0.06, 0.035, 0.065, WOOD); }
  b.box(0, 0, w, -THICK - 0.06, -THICK, d, PALE, undefined, 0);
  // A ledge along the near side, with pencils, a ruler and an eraser
  b.box(0, d + 0.23, w + 0.13, -0.06, -0.035, 0.11, PALE); b.box(0, d + 0.335, w + 0.13, -0.06, 0.0, 0.012, WOOD, undefined, 0);
  for (const [x, hue, long] of [[-1.5, RED, 0.2], [-1.22, BLUE, 0.17], [-0.96, 0x2f6b46, 0.21]] as const) { const y = -0.024, z = d + 0.3; b.rod([x, y, z], [x + long, y, z], 0.01, hue, 6); b.rod([x + long, y, z], [x + long + 0.03, y, z], 0.01, 0xd9b98a, 6, 0.002); }
  b.box(0.75, d + 0.25, 0.34, -0.035, -0.03, 0.025, YELLOW, undefined, 0); b.box(1.45, d + 0.25, 0.05, -0.035, 0.0, 0.025, WHITE);
  return solid(b.mesh());
}
/** The legs stand upright on the floor, under the leaning board. */
function legs() {
  const b = new Shape(), w = BOARD.wide / 2 - 0.2;
  for (const s of [-1, 1]) for (const q of [-1, 1]) { const z = q * 1.35 * Math.cos(BOARD.lean), top = BOARD.high - THICK - 0.1 - q * 1.35 * Math.sin(BOARD.lean); b.box(s * w, z, 0.055, 0, top, 0.055, WOOD); }
  for (const s of [-1, 1]) b.box(s * w, 0, 0.03, 0.2, 0.3, 1.24, WOOD); b.box(0, -1.24, w, 0.22, 0.32, 0.03, WOOD);
  return solid(b.mesh());
}

/** The part of the picture that no paper covers, from 0 to 1. */
export interface Free { left: number; right: number; top: number; bottom: number }
/** Where the camera stands, and how its picture is moved and scaled. */
export interface Framing { at: THREE.Vector3; to: THREE.Vector3; k: number; x: number; y: number }
const probe = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400), v = new THREE.Vector3();
/** Frame these points so that they fill a share of the free part of the picture. */
export function frame(at: THREE.Vector3, to: THREE.Vector3, points: THREE.Vector3[], free: Free, wide = 0.96, high = 0.92): Framing {
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  probe.position.copy(at); probe.lookAt(to); probe.updateMatrixWorld();
  for (const p of points) { v.copy(p).project(probe); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, -v.y); y1 = Math.max(y1, -v.y); }
  const k = Math.min((free.right - free.left) * wide / ((x1 - x0) / 2), (free.bottom - free.top) * high / ((y1 - y0) / 2));
  return { at, to, k, x: ((x0 + x1) / 2 + 1) / 2 * k - (free.left + free.right) / 2, y: ((y0 + y1) / 2 + 1) / 2 * k - (free.top + free.bottom) / 2 };
}
/** Put the camera there. The slow sway comes on top, so that what stands in the room does not swim against the paper. */
export function look(c: THREE.PerspectiveCamera, f: Framing, sway = 0) {
  c.position.copy(f.at); c.position.x += 0.12 * Math.sin(sway * 0.19); c.position.y += 0.05 * Math.sin(sway * 0.27); c.lookAt(f.to);
  c.setViewOffset(1920 * f.k, 1080 * f.k, f.x * 1920, f.y * 1080, 1920, 1080); c.updateMatrixWorld();
}

/** A leaning table with real ground on it, with signs on pins and small models. */
export class TerrainTable {
  readonly group = new THREE.Group();
  private board = new THREE.Group();
  /** Everything on the board that belongs to one drawing. */
  private laid = new THREE.Group();
  private pins: THREE.InstancedMesh | null = null;
  private signs: { foot: THREE.Vector3; text: string; color: string; low: number; high: number; /** When it happened on the flight. */ time: number }[] = [];
  private models: THREE.Vector3[] = [];
  private fitted = ''; private v = new THREE.Vector3(); private replay: Replay | null = null;
  /** Something moved, so the shadows have to be drawn again. */
  fresh = true;
  constructor() { this.board.position.y = BOARD.high; this.board.rotation.x = BOARD.lean; this.board.add(stand(), this.laid); this.group.add(legs(), this.board); }

  /** Lay out a drawing. `paint` is the picture for the ground. After a flight, `flown` tells which mission it was and whether your jet is lost. */
  open(t: Table, paint: HTMLCanvasElement, flown?: { mission: Mission; lost: boolean }) {
    this.clear();
    const { area } = t, X = (u: number) => (u - 0.5) * BOARD.wide, Z = (v: number) => (v - 0.5) * BOARD.deep;
    const g = new THREE.PlaneGeometry(BOARD.wide, BOARD.deep, NX, NZ); g.rotateX(-Math.PI / 2);
    const p = g.getAttribute('position') as THREE.BufferAttribute, raw = (x: number, z: number) => { const a = area.x + x / BOARD.wide * area.wide, c = area.z + z / BOARD.deep * area.deep; return Math.abs(a) > 100000 || Math.abs(c) > 100000 ? 0 : Math.max(0, heightSample(a, c)); };
    let top = 1; for (let i = 0; i < p.count; i++) { const h = raw(p.getX(i), p.getZ(i)); p.setY(i, h); top = Math.max(top, h); }
    // Real ground looks flat at this size, so hills are made taller, but never more than eight times.
    const tall = Math.min(RELIEF / top, 8 * BOARD.wide / area.wide), ground = (x: number, z: number) => raw(x, z) * tall;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * tall);
    g.computeVertexNormals();
    const picture = new THREE.CanvasTexture(paint); picture.colorSpace = THREE.SRGBColorSpace; picture.anisotropy = 8;
    const land = solid(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: picture, roughness: 0.85 })));
    // The cut edge of the model
    const cut = new Shape(), edge = (x: number, z: number, x2: number, z2: number) => { const a = ground(x, z), c = ground(x2, z2); cut.quad([x, -THICK, z], [x2, -THICK, z2], [x2, c, z2], [x, a, z], 0xa58a5f); };
    const w = BOARD.wide / 2, d = BOARD.deep / 2;
    for (let i = 0; i < NX; i++) { const a = -w + i * BOARD.wide / NX, c = a + BOARD.wide / NX; edge(a, d, c, d); edge(c, -d, a, -d); }
    for (let i = 0; i < NZ; i++) { const a = -d + i * BOARD.deep / NZ, c = a + BOARD.deep / NZ; edge(w, c, w, a); edge(-w, a, -w, c); }
    this.laid.add(land, solid(cut.mesh(), false));

    // The air above the hills is squeezed, so that a high flight still fits over the table. Low down, heights are those of the ground.
    const air = (high: number) => high <= top ? high * tall : top * tall + AIR * (1 - Math.exp(-(high - top) * tall / AIR));
    if (t.tracks) {
      const made = new Map<string, THREE.Group>(), model = (kind: Kind, long: number, nation?: Nation) => { const key = `${kind} ${nation}`; let g = made.get(key); if (!g) { g = this.model(kind, long, nation); made.set(key, g); return g; } return g.clone(); };
      this.replay = new Replay(t.tracks.map(p => {
        const ground0 = p.points.map(q => ground(X(q.at[0]), Z(q.at[1])));
        return { who: p.who, craft: p.craft, nation: p.nation, color: p.color, times: p.points.map(q => q.time), ground: ground0, points: p.points.map((q, i) => new THREE.Vector3(X(q.at[0]), Math.max(air(q.high), ground0[i] + 0.012), Z(q.at[1]))), lost: p.who === 'you' && !!flown?.lost };
      }), t => { const g = new THREE.Group(); const [kind, long] = t.craft ? [t.craft, 0.2] as const : modelFor(t.who, flown?.mission ?? 'duel'); g.add(model(kind, long, t.nation)); return g; });
      this.replay.show(Infinity); this.laid.add(this.replay.group);
    }
    const inside = (x: number, z: number): [number, number] => [Math.max(-w + 0.04, Math.min(w - 0.04, x)), Math.max(-d + 0.04, Math.min(d - 0.04, z))];
    // How far missiles reach: a low glass dome over the ground
    for (const o of t.domes) {
      const r = o.r * BOARD.wide, x = X(o.at[0]), z = Z(o.at[1]), y = ground(x, z), high = Math.min(0.6, r * 0.45);
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6a4d, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }));
      m.scale.set(r, high, r); m.position.set(x, y, z); this.laid.add(m); this.piece('radar', 0.2, x, y, z, 0);
    }
    const flying: { x: number; z: number; y: number }[] = [];
    for (const o of t.movers) {
      const [x, z] = inside(X(o.at[0]), Z(o.at[1])), y = ground(x, z), found = pieceFor(o.what, true), high = 0.3, rod = new Shape();
      rod.rod([0, 0, 0], [0, high, 0], 0.006, STEEL, 8); rod.lathe('y', [0, 0, 0], [[-0.01, 0], [-0.01, 0.045], [0.012, 0.04], [0.016, 0]], DARK, 20);
      const m = solid(rod.mesh()); m.position.set(x, y, z); this.laid.add(m);
      if (found) this.piece(found[1], found[2], x, y + high, z, -o.turn);
      else {
        const a = new Shape(), hue = parseInt(o.color.slice(1), 16), at: [number, number][] = [[0, -0.15], [0.1, 0.1], [0, 0.05], [-0.1, 0.1]];
        for (let k = 0; k < 4; k++) { const [p0, p1] = [at[k], at[(k + 1) % 4]]; a.quad([p0[0], 0, p0[1]], [p0[0], 0.03, p0[1]], [p1[0], 0.03, p1[1]], [p1[0], 0, p1[1]], hue); }
        for (const y0 of [0, 0.03]) { a.tri([at[0][0], y0, at[0][1]], [at[2][0], y0, at[2][1]], [at[1][0], y0, at[1][1]], hue); a.tri([at[0][0], y0, at[0][1]], [at[3][0], y0, at[3][1]], [at[2][0], y0, at[2][1]], hue); }
        const s = solid(a.mesh()); s.position.set(x, y + high, z); s.rotation.y = -o.turn; this.laid.add(s);
      }
      flying.push({ x, z, y: high + 0.17 }); this.models.push(new THREE.Vector3(x, y + high, z));
    }
    this.signs = t.signs.map(s => {
      const [x, z] = inside(X(s.at[0]), Z(s.at[1])), y = ground(x, z), found = s.piece ? [0, s.piece, 0.23] as const : pieceFor(s.text, false), up = flying.find(f => Math.hypot(f.x - x, f.z - z) < 0.02);
      // After a flight your jet is where you flew it.
      if (found && !(t.tracks && found[1] === 'gripen')) this.piece(found[1], found[2], x, y, z, found[1] === 'gripen' ? 0 : 0.6);
      if (s.text === 'POWER STATION') {
        const b = new Shape(); for (const [q, e] of [[-0.05, -0.02], [0.045, -0.035]]) b.lathe('y', [q, 0, e], [[0, 0.042], [0.045, 0.031], [0.08, 0.028], [0.1, 0.031], [0.1, 0.024, DARK], [0.09, 0]], WHITE, 20); b.box(0, 0.045, 0.085, 0, 0.035, 0.028, 0xc9c2ae);
        const m = solid(b.mesh()); m.position.set(x, y, z); this.laid.add(m);
      }
      return { foot: new THREE.Vector3(x, y, z), text: s.text, color: s.color, low: s.high !== undefined ? Math.max(0.12, air(s.high) - y + 0.07) : up ? up.y : / km$/.test(s.text) ? 0.09 : 0.2, high: 0, time: s.time ?? -1 };
    });
    const pin = new THREE.CylinderGeometry(0.0055, 0.0055, 1, 8); pin.translate(0, 0.5, 0);
    this.pins = new THREE.InstancedMesh(pin, new THREE.MeshStandardMaterial({ color: 0xf2ecd8, roughness: 0.5 }), Math.max(1, this.signs.length)); this.pins.frustumCulled = false; this.laid.add(this.pins);
    this.fitted = ''; this.fresh = true;
  }
  /** Put a small model on the board, `long` metres in its longest direction. */
  private piece(kind: Kind, long: number, x: number, y: number, z: number, turn: number) { const m = this.model(kind, long); m.position.set(x, y, z); m.rotation.y = turn; this.laid.add(m); }
  private model(kind: Kind, long: number, nation?: Nation) {
    const m = MODELS[kind](), holder = new THREE.Group(); m.update?.(0); if (nation) { m.jet?.wear(nation); m.wear?.(nation); } holder.add(solid(m.group));
    const box = new THREE.Box3().setFromObject(m.group), size = box.getSize(new THREE.Vector3()), k = long / Math.max(size.x, size.z);
    m.group.position.y -= box.min.y; holder.scale.setScalar(k); return holder;
  }
  /** After a flight: show it up to this moment. */
  play(time: number) {
    if (time === this.now) return;
    this.now = time; this.replay?.show(time); this.plant(); this.fresh = true;
  }
  private now = Infinity;
  /** Stand the pins on the ground, but not those of something that has not happened yet. */
  private plant() {
    if (!this.pins) return;
    const m = new THREE.Matrix4();
    this.signs.forEach((s, i) => { const on = s.time > this.now + 0.01 ? 0 : 1; m.makeScale(on, on * Math.max(0.001, s.high), on).setPosition(s.foot); this.pins!.setMatrixAt(i, m); });
    this.pins.instanceMatrix.needsUpdate = true;
  }
  /** Leave the board bare. */
  clear() {
    this.laid.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.geometry.dispose(); for (const q of [m.material].flat()) { if (q.name === MATTER) continue; (q as THREE.MeshLambertMaterial).map?.dispose(); q.dispose(); } });
    this.pins?.dispose(); this.laid.clear(); this.signs = []; this.models = []; this.pins = null; this.replay = null; this.now = Infinity; this.fresh = true;
  }

  /** The outer corners, and how high things on it reach. */
  corners() {
    this.group.updateMatrixWorld(true);
    return [-1, 1].flatMap(x => [-1, 1].flatMap(z => [0, 0.45].map(y => new THREE.Vector3(x * (BOARD.wide / 2 + 0.13), y, z * (BOARD.deep / 2 + 0.2)).applyMatrix4(this.board.matrixWorld))));
  }
  /** Where the camera stands to look at it. */
  view(free: Free, far = 9, up = 0.2) {
    const to = new THREE.Vector3(0, BOARD.high, 0).add(this.group.position), at = to.clone().add(new THREE.Vector3(0, Math.sin(up) * far, Math.cos(up) * far));
    return frame(at, to, this.corners(), free);
  }
  private top(s: { foot: THREE.Vector3 }, high: number, c: THREE.Camera) { const q = this.v.set(s.foot.x, s.foot.y + high, s.foot.z).applyMatrix4(this.board.matrixWorld).project(c); return { x: (q.x + 1) / 2, y: (1 - q.y) / 2 }; }
  /** Make pins longer until no sign covers another one or an aircraft. Sizes are parts of the picture. */
  fit(sizes: { w: number; h: number }[], c: THREE.Camera, key: string) {
    key += JSON.stringify(sizes); if (key === this.fitted || sizes.length !== this.signs.length || !this.pins) return;
    this.fitted = key; this.fresh = true;
    const models = this.models.map(foot => { const q = this.top({ foot }, 0, c); return { x: q.x, y: q.y + 0.022, w: 0.03, h: 0.035 }; }), all = this.signs.map((_, i) => i);
    // The first signs get the short pins, so try several orders and keep the one with the shortest pins.
    const from = (f: (s: { foot: THREE.Vector3 }) => number) => [...all].sort((a, b) => f(this.signs[a]) - f(this.signs[b]));
    let best: number[] = [], least = Infinity;
    for (const order of [from(s => s.foot.z), from(s => -s.foot.z), from(s => s.foot.x), from(s => -s.foot.x), all, [...all].reverse()]) {
      const done = [...models], high: number[] = []; let worst = 0;
      for (const i of order) {
        const s = this.signs[i], size = sizes[i]; let up = s.low, at = this.top(s, up, c);
        for (let n = 0; n < 40 && done.some(o => Math.abs(o.x - at.x) < (o.w + size.w) / 2 && Math.abs(o.y - at.y) < (o.h + size.h) / 2); n++) at = this.top(s, up += 0.04, c);
        done.push({ ...at, ...size }); high[i] = up; worst += (up - s.low) ** 2;
      }
      // From the back to the front looks most natural, so another order has to be clearly better.
      if (worst < least) { least = best.length ? worst : worst * 0.6; best = high; }
    }
    this.signs.forEach((s, i) => { s.high = best[i]; }); this.plant();
  }
  /** Where each sign belongs, from 0 to 1 across and down the whole picture. */
  places(c: THREE.Camera) { return this.signs.map(s => this.top(s, s.high, c)); }
  get names() { return this.signs.map(({ text, color }) => ({ text, color })); }

}
