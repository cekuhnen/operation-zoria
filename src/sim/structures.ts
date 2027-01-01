import { Airframe, GRIPEN } from './airframe';
import type { Hole, Scenery, Struck } from './weapons';
import { type Block, type Meeting, type Solid, beside, block, drum, meet, turned } from './solid';
import { type Vec3, v3 } from './math';
import { SHELTER, SHELTERS } from './shelter';
import { FIELD, STATION, type Strip, groundHeight, region } from './terrain';

type Make = 'wall' | 'fuel' | 'metal' | 'earth';
/** One building that is not a target of the mission. */
export interface Building extends Solid {
  id: number; name: string; /** On the ground, at its middle. */ pos: Vec3; make: Make;
  /** What one cannon round does to it, where 1 ruins it. Nothing gets through earth and thick concrete. */ round: number;
  /** 1 is whole, 0 is a ruin. */ left: number; /** Your own side's. */ ours: boolean; /** Seconds since it was ruined, or null. */ since: number | null;
  /** Where the last round went in, for smoke. */ wound: Vec3 | null;
  /** A vehicle or a parked jet: how large its explosion is. */ bang?: number;
  /** Which of the parked jets it is, and what has been hit on it, for the picture. */ jet?: number; frame?: Airframe;
  /** A real house from the map: which one. Below zero: one of the detailed town. */ home?: number;
  /** The last damage came from something that fell on it, shot down by you or by somebody else. */ fell?: 'yours' | 'others';
}
/** One house of the map. Its outline is only worked out when something comes close. */
export interface Home { key: number; name: string; pos: Vec3; /** From its middle to its furthest corner. */ wide: number; tall: number; heading: number; round: number; readonly blocks: Block[] }
/** Tells which real houses stand in a square. */
export interface Town { near(x0: number, z0: number, size: number): Home[] }
let town: Town | null = null;
/** The houses of the region now loaded, or none. */
export const useTown = (t: Town | null) => { town = t; };
/** Points lost for each civilian building destroyed, each one damaged, each building of your own side destroyed, and each drone shot down over houses. */
export const HOME_COST = 5, HARM_COST = 2, OWN_COST = 5, OVER_COST = 5;
/** People live where at least so many homes stand within this many metres: about as far as a drone falls from its usual height. */
export const LIVED = { homes: 5, reach: 300 };
/** What a crash does to the building it hits, in cannon rounds: with the warhead still in it, or only foam and an engine. */
const CRASHES = { warhead: 110, foam: 15 };
const SQUARE = 250, /** No house is wider than this from its middle. */ WIDEST = 120;
interface Square { all: { h: Home; b: Building }[]; top: number }

/** What stands on wheels: across, along (north is less), how far it is turned to the left, and what it is. Drawn from the same lists. */
export type Lorry = readonly [x: number, z: number, turn: number, what: 'fuel' | 'fire' | 'cargo'];
export const LORRIES: readonly Lorry[] = [[229.5, 172, Math.PI, 'fire'], [240.5, 190, Math.PI / 2, 'fire'], [306, 392, 0.5, 'fuel'], [344, 262, 0, 'fuel'], [344, 274, 0, 'fuel'], [332, 505, 2.2, 'cargo'], [342, 640, 0, 'cargo'], [342, 652, 0, 'cargo']];
export const STATION_LORRIES: readonly Lorry[] = [0, 1, 2, 3, 4].map(k => [88 + (k % 2) * 6, -72 + k * 9, k % 2 ? 0 : Math.PI, k % 2 ? 'cargo' : 'fuel'] as const);
/** At the road base, in each of its two bays. */
export const BAYS = [[-560, 1], [420, -1]] as const;
export const BAY_LORRIES: readonly Lorry[] = [[-2, -20, 0.1, 'fuel'], [1, -6, 0, 'cargo'], [-3, 19, 0.5, 'cargo']];
export const JETS: readonly (readonly [x: number, z: number, turn: number])[] = [[296, 360, Math.PI / 2], [296, 430, Math.PI / 2]];
export const CARS = [330, 337, 344, 358], CARS_Z = 60;
const CARGO = [block(0, 2.7, 1.15, 1, 0.5, 2.85), block(0, -1.25, 1.22, 2.55, 0.4, 2.5)], TANKER = [CARGO[0], block(0, -1.25, 1.22, 2.55, 0.5, 2.95)];
/** How high the middle of a Gripen is when it stands on its wheels. */
export const JET_TALL = 2.45;
/** A Gripen on its wheels, above the ground. */
const JET = [block(0, 1.4, 0.95, 7.2, 1.25, 2.85), block(0, 4, 0.45, 1.6, 2.8, 3.6), block(0, -2.6, 2.6, 2.7, 2.2, 2.6), block(0, -3.2, 4.2, 1.7, 2.2, 2.6), block(0, -4.6, 0.12, 1.5, 2.8, 6)];
export const RUIN = { /** Below this it is badly damaged and smokes. */ hurt: 0.5, /** Fire jumps to the next tank within this distance, after so many seconds. */ near: 20, spread: 2.5 };
export const badly = (b: Building) => b.left <= RUIN.hurt;

/** Buildings that stop rounds and take damage from them, as they are drawn. */
export class Structures implements Scenery {
  readonly list: Building[] = [];
  /** What has just been ruined, and what was hit for the first time. The mission reads and clears them. */
  readonly ruined: Building[] = [];
  readonly struck: Building[] = [];
  private known = new Set<number>();
  private fuses: { b: Building; wait: number }[] = [];
  private readonly town = town;
  private squares = new Map<string, Square>();
  private cells = new Map<string, boolean>();

  constructor(private readonly holes: { patch(of: object): void }) {
    this.home();
    if (region.station) this.station();
    if (region.road) this.road(region.road);
  }
  add(name: string, pos: Vec3, blocks: Block[], round: number, make: Make = 'wall', ours = true, heading = 0): Building {
    const b: Building = { id: this.list.length, name, pos, blocks, heading, make, round, left: 1, ours, since: null, wound: null };
    this.list.push(b);
    return b;
  }
  /** A lorry. About ten rounds are enough, and one full of fuel blows up. */
  lorry(pos: Vec3, heading: number, what: Lorry[3], ours = true) {
    const fuel = what === 'fuel', b = this.add(fuel ? 'fuel lorry' : what === 'fire' ? 'fire engine' : 'lorry', pos, fuel || what === 'fire' ? TANKER : CARGO, 0.1, fuel ? 'fuel' : 'metal', ours, heading);
    b.bang = fuel ? 26 : 13;
    return b;
  }
  /** Two bays beside the road, seen along it. */
  private road(o: Strip) {
    const s = Math.sin(o.lie), c = Math.cos(o.lie);
    for (const [z0, e] of BAYS) for (const [lx, lz, turn, what] of BAY_LORRIES) {
      const x = e * (o.halfWidth + 27) + e * lx, z = z0 + e * lz;
      this.lorry(v3(o.x + x * c - z * s, o.elevation, o.z + x * s + z * c), o.lie - turn - (e > 0 ? 0 : Math.PI), what);
    }
  }
  /** The airfield of `render/base.ts`. Everything there faces north, so ahead is -z. */
  private home() {
    const at = (x: number, z: number) => v3(x, FIELD.elevation, z);
    for (let i = 0; i < 4; i++) this.add('hangar', at(390, 320 + i * 120), [block(0, 0, 34, 40, -1, 6), block(0, 0, 34, 34, 6, 14), block(0, 0, 34, 20, 14, 20)], 0.008);
    this.add('control tower', at(300, 150), [block(0, 0, 11, 9, -1, 7.5), drum(0, 0, 4.8, 7.5, 26), drum(0, 0, 7, 26, 33.4)], 0.025);
    this.add('office building', at(345, 90), [block(0, 0, 22, 11, -1, 8.4)], 0.012);
    this.add('office building', at(395, 95), [block(0, 0, 12, 16, -1, 11.6)], 0.012);
    this.add('fire station', at(232, 150), [block(0, 0, 20, 10, -1, 7), block(16, 7, 2.6, 2.6, 7, 13)], 0.015);
    for (const k of [-1, 0, 1]) this.add('fuel tank', at(398 + k * 13.5, 170), [drum(0, 0, 5.45, -1, 8.6)], 0.09, 'fuel');
    this.add('radar tower', at(405, 40), [block(0, 0, 2.6, 2.6, -1, 14.5), drum(0, 0, 3.6, 14.5, 21)], 0.04);
    for (const z of SHELTERS) this.add('shelter', at(SHELTER.x - (SHELTER.front + SHELTER.back) / 2, z), [block(0, 0, 18.5, 14, -1, 5), block(0, 0, 18.5, 8, 5, 9)], 0, 'earth');
    for (const [x, z, turn, what] of LORRIES) this.lorry(at(x, z), -turn, what);
    for (const x of CARS) this.add('car', at(x, CARS_Z), [block(0, 0, 0.95, 2.2, 0.35, 0.95), block(0, -0.2, 0.82, 1.2, 0.95, 1.5)], 0.2, 'metal').bang = 10;
    JETS.forEach(([x, z, turn], i) => { const b = this.add('parked jet', at(x, z), JET, 0.1, 'fuel', true, -turn); b.bang = 30; b.jet = i; b.frame = new Airframe(GRIPEN); });
  }
  /** The power station of `render/base.ts`. */
  private station() {
    const y = groundHeight(STATION.x, STATION.z), at = (x: number, z: number) => v3(STATION.x + x, y, STATION.z + z);
    for (const z of [-55, 45]) this.add('cooling tower', at(-95, z), [[0, 14, 40], [14, 30, 34], [30, 46, 29.5], [46, 80, 26.5], [80, 92, 27.5]].map(([a, b, r]) => drum(0, 0, r, a, b)), 0.002);
    this.add('turbine hall', at(25, 0), [block(0, 0, 23, 65, -3, 38)], 0.005);
    this.add('boiler house', at(62, 0), [block(0, 0, 14, 55, -3, 24)], 0.006);
    for (const z of [-30, 30]) this.add('chimney', at(95, z), [[-3, 30, 5.7], [30, 60, 5.1], [60, 100, 4.4]].map(([a, b, r]) => drum(0, 0, r, a, b)), 0.006);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) this.add('transformer', at(-20 + i * 24, 95 + j * 18), [block(0, 0, 3.4, 3.4, 0, 7.5)], 0.12, 'fuel');
    for (const z of [-45, -28]) this.add('water tank', at(-30, z), [drum(0, 0, 6.5, 0, 11.2)], 0.04);
    this.add('office building', at(-20, -78), [block(0, 0, 17, 8, 0, 11.3)], 0.012);
    for (const [x, z, turn, what] of STATION_LORRIES) { const p = at(x, z); p.y += 0.45; this.lorry(p, -turn, what); }
  }
  /** The real houses in one square. They join the list once they are hit. */
  private square(i: number, j: number): Square {
    const key = `${i},${j}`;
    let q = this.squares.get(key);
    if (!q) {
      const all = this.town!.near(i * SQUARE, j * SQUARE, SQUARE).map(h => ({ h, b: { id: -1, name: h.name, pos: h.pos, get blocks() { return h.blocks; }, heading: h.heading, make: 'wall', round: h.round, left: 1, ours: false, since: null, wound: null, home: h.key } as Building }));
      this.squares.set(key, q = { all, top: all.reduce((t, { h }) => Math.max(t, h.pos.y + h.tall), -Infinity) });
    }
    return q;
  }
  /** Houses that may lie within a box, lowest point `y`. */
  private *homes(x0: number, x1: number, z0: number, z1: number, y: number) {
    if (!this.town) return;
    const c = (v: number) => Math.floor(v / SQUARE);
    for (let i = c(x0 - WIDEST); i <= c(x1 + WIDEST); i++) for (let j = c(z0 - WIDEST); j <= c(z1 + WIDEST); j++) {
      const q = this.square(i, j);
      if (y > q.top) continue;
      for (const { h, b } of q.all) if (y <= h.pos.y + h.tall && h.pos.x + h.wide > x0 && h.pos.x - h.wide < x1 && h.pos.z + h.wide > z0 && h.pos.z - h.wide < z1) yield b;
    }
  }

  meet(from: Vec3, to: Vec3): (Meeting & Struck) | null {
    let best: (Meeting & Struck) | null = null;
    const reach = (b: Building) => {
      const m = meet(sub(from, b.pos), sub(to, b.pos), b.since === null ? b : low(b));
      if (m && (!best || m.k < best.k)) best = { ...m, of: b, metal: b.make === 'fuel' || b.make === 'metal', ...(b.frame ? { rough: true } : {}), hit: at => { if (b.since === null) b.frame?.round(seen(b, at), turned(sub(to, from), b.heading), b.round); this.hurt(b, b.round, at); } };
    };
    for (const b of this.list) {
      // What is left of a tank is too little to stop anything. Houses follow below.
      if (b.home !== undefined || (b.since !== null && b.make === 'fuel' && !b.bang)) continue;
      // Most are far away, and only the length of one step matters.
      if (Math.abs(from.x - b.pos.x) > 120 || Math.abs(from.z - b.pos.z) > 120) continue;
      reach(b);
    }
    // High up there is nothing to look for.
    if (this.town && Math.min(from.y, to.y) < groundHeight(to.x, to.z) + 150) for (const b of this.homes(Math.min(from.x, to.x), Math.max(from.x, to.x), Math.min(from.z, to.z), Math.max(from.z, to.z), Math.min(from.y, to.y))) reach(b);
    return best;
  }
  /** Do people live below this point? */
  lived(x: number, z: number): boolean {
    if (!this.town) return false;
    // Every 50 m is close enough, and each place is counted only once.
    const i = Math.round(x / 50), j = Math.round(z / 50), key = `${i},${j}`, known = this.cells.get(key);
    if (known !== undefined) return known;
    const cx = i * 50, cz = j * 50, r = LIVED.reach, c = (v: number) => Math.floor(v / SQUARE);
    let n = 0;
    for (let a = c(cx - r); a <= c(cx + r); a++) for (let b = c(cz - r); b <= c(cz + r); b++) for (const { h } of this.square(a, b).all) if (h.name !== 'shed' && h.name !== 'barn' && Math.hypot(h.pos.x - cx, h.pos.z - cz) < r) n++;
    this.cells.set(key, n >= LIVED.homes);
    return n >= LIVED.homes;
  }
  /** Seconds until something that flies straight on has no homes below it any more: 0 if there are none now, Infinity if it takes over a minute. */
  homesFor(pos: Vec3, vel: Vec3) {
    for (let t = 0; t <= 60; t++) if (!this.lived(pos.x + vel.x * t, pos.z + vel.z * t)) return t;
    return Infinity;
  }
  /** One step of something that falls. Returns where it hit a building, if it did. */
  crash(from: Vec3, to: Vec3, warhead: boolean, who: 'yours' | 'others'): Vec3 | null {
    const m = this.meet(from, to);
    if (!m) return null;
    const b = m.of as Building, at = v3(from.x + (to.x - from.x) * m.k, from.y + (to.y - from.y) * m.k, from.z + (to.z - from.z) * m.k);
    const by = b.round * (warhead ? CRASHES.warhead : CRASHES.foam);
    if (b.since === null) b.frame?.burst(seen(b, at), by, by * 0.3);
    this.hurt(b, by, at, who);
    return at;
  }
  /** A bomb, missile or rocket goes off, or something that `fell` does. */
  blast(pos: Vec3, size: number, fell?: 'yours' | 'others') {
    const r = size * 0.6, around = pos.y < groundHeight(pos.x, pos.z) + 150 ? [...this.homes(pos.x - r, pos.x + r, pos.z - r, pos.z + r, pos.y - r)] : [];
    for (const b of [...this.list.filter(q => q.home === undefined), ...around]) {
      if (b.make === 'earth' || b.since !== null) continue;
      const d = beside(sub(pos, b.pos), b);
      if (d >= size * 0.6) continue;
      const by = (1 - d / (size * 0.6)) * size * (b.make === 'fuel' || b.make === 'metal' ? 0.12 : b.round > 0.01 ? 0.03 : 0.012);
      b.frame?.burst(seen(b, pos), by, by * 0.3);
      this.hurt(b, by, { ...pos }, fell);
    }
  }
  private hurt(b: Building, by: number, at: Vec3, fell?: 'yours' | 'others') {
    if (b.since !== null) return;
    b.fell = fell;
    if (b.id < 0) { b.id = this.list.length; this.list.push(b); }
    if (!this.known.has(b.id)) { this.known.add(b.id); this.struck.push(b); }
    if (!by) return;
    b.wound = { ...at };
    b.left = Math.max(0, b.left - by);
    if (b.left < 1e-6) this.ruin(b);
    // As long as it stands, its wings and its tail stay on.
    else for (const p of ['fuselage', 'left', 'right'] as const) b.frame?.hold(p, 0.05);
  }
  private ruin(b: Building) {
    b.left = 0; b.since = 0;
    this.ruined.push(b);
    this.holes.patch(b);
    if (b.make === 'fuel') for (const q of this.list) if (q !== b && q.make === 'fuel' && q.since === null && Math.hypot(q.pos.x - b.pos.x, q.pos.z - b.pos.z) < RUIN.near) { q.fell = b.fell; this.fuses.push({ b: q, wait: RUIN.spread }); }
  }
  step(dt: number) {
    for (const b of this.list) if (b.since !== null) b.since += dt;
    for (const f of this.fuses) f.wait -= dt;
    for (const f of this.fuses.filter(q => q.wait <= 0)) { this.fuses.splice(this.fuses.indexOf(f), 1); if (f.b.since === null) this.ruin(f.b); }
  }
  /** How many real houses you have destroyed. */
  get homesLost() { return this.list.filter(b => b.home !== undefined && b.since !== null && b.fell !== 'others').length; }
  /** How many you have damaged that still stand. */
  get homesHurt() { return this.list.filter(b => b.home !== undefined && b.since === null && b.left < 1 && b.fell !== 'others').length; }
  /** How many buildings and vehicles of your own side you have destroyed. */
  get ownLost() { return this.list.filter(b => b.ours && b.since !== null && b.fell !== 'others').length; }
  /** Smoke and flames over what is badly damaged. */
  get burning(): (Vec3 & { size: number; heat: number; solid: number; seed: number })[] {
    // Of many burning houses the latest are enough.
    const houses = this.list.filter(b => b.home !== undefined && badly(b)).slice(-12);
    return [...this.list.filter(b => b.home === undefined && badly(b)), ...houses].map(b => {
      const fuel = b.make === 'fuel', out = b.since === null ? 0 : Math.min(1, Math.max(0, (b.since - (fuel ? 240 : 60)) / 120)), at = b.since === null && b.wound ? b.wound : v3(b.pos.x, b.pos.y + 2, b.pos.z);
      return { ...at, size: b.since === null ? 0.12 : b.bang ? (fuel ? 0.35 : 0.2) : fuel ? 0.6 : 0.4, heat: b.since === null && !fuel ? 0.2 : 1 - out, solid: 0.9 - 0.3 * out, seed: 5000 + b.id * 11 };
    });
  }
}
const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
/** A place as a parked jet sees it, from its middle. */
const seen = (b: Building, p: Vec3) => { const o = turned(sub(p, b.pos), b.heading); return v3(o.x, o.y - JET_TALL, o.z); };
/** What is left of a ruin's height, as it is drawn. */
export const SUNK = 0.4;
const low = (b: Building): Solid => ({ heading: b.heading, blocks: b.blocks.map(q => ({ ...q, at: [q.at[0], q.at[1] * SUNK, q.at[2]], half: [q.half[0], q.half[1] * SUNK, q.half[2]], ...(q.faces ? { faces: q.faces.map((v, i) => i % 3 === 1 ? v * SUNK : v) } : {}) })) });
export type { Hole };
