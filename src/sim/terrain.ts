import { clamp, lerp, smooth } from './math';

/** World axes: +X east, -Z north, metres. The airfield is at the origin of every region. */
export const CELL = 156.25;
export const FIELD = { elevation: 14, halfWidth: 24, halfLength: 1400 };

/** An invented power station on real flat ground. It stands where the region now loaded has it. */
export const STATION = { x: 12000, z: 6000 };

export interface Waypoint { name: string; x: number; z: number }
/** A place to land. `lie`: the way it points, in radians clockwise from north. `long` and `wide`: how far from its middle the wheels may be, along and across. */
export interface Strip extends Waypoint { id: 'home' | 'road'; lie: number; halfLength: number; halfWidth: number; long: number; wide: number; readonly elevation: number }
export const AIRFIELD: Strip = { id: 'home', name: 'HOME', x: 0, z: 0, lie: 0, halfLength: FIELD.halfLength, halfWidth: FIELD.halfWidth, long: 2100, wide: 600, get elevation() { return FIELD.elevation; } };
/** Three kilometres of real straight road in the forest north of the airfield. That jets can use it is invented. */
export const ROAD: Strip = { id: 'road', name: 'ROAD BASE', x: 9514, z: -20833, lie: Math.atan2(2272, -1925), halfLength: 1250, halfWidth: 14, long: 1500, wide: 30, elevation: 253 };
/** How far the pavement of the road lies above the ground beside it, in metres: more than any road that is drawn there. */
export const RAISED = 1;
/** Where you take off and land now. A mission can move it. */
export let base: Strip = AIRFIELD;
export const useBase = (to: Strip) => { base = to; };
/** Metres along a strip from its middle, and to the right of its centre line. */
export function onStrip(o: Strip, x: number, z: number) { const s = Math.sin(o.lie), c = Math.cos(o.lie), dx = x - o.x, dz = z - o.z; return { along: dx * s - dz * c, right: dx * c + dz * s }; }
/** Places to steer to. The first is always where you land. */
export const waypoints = (): Waypoint[] => base === AIRFIELD ? region.waypoints : [base, ...region.waypoints.slice(1), region.waypoints[0]];
export interface Region {
  id: 'carpathians' | 'lofoten' | 'gotland' | 'odesa' | 'baltic' | 'lapland' | 'border'; name: string; elevation: number; sea: boolean;
  /** For the briefing. */
  place: string;
  /** Ukraine: a country at war, with its flash on the jets and few lit windows. */
  war?: boolean;
  /** Snow on the fields and roofs, ice on the lakes. */
  winter?: boolean;
  station?: { x: number; z: number };
  /** Directions the two groups of drones come from, seen from the power station. */
  drones?: [number, number];
  /** Unknown aircraft: the first of 35 degrees they come from, what they reach, and what they did if nobody stops them. */
  visitors?: { from: number; goal: string; breach: string };
  /** Height grid to load, made by tools/build-terrain.mjs. */
  file: string;
  waypoints: Waypoint[];
  /** A road that jets can land on. */
  road?: Strip;
}
export const REGIONS: Record<Region['id'], Region> = {
  carpathians: {
    id: 'carpathians', name: 'Carpathians, Ukraine (real terrain)', place: 'Carpathians, Ukraine', war: true, station: { x: 12000, z: 6000 }, drones: [60, 150], elevation: 428.7, sea: false, file: 'terrain/carpathians.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'POWER STN', x: 12000, z: 6000 }, { name: 'FRANKIVSK', x: 20110, z: -19350 }, { name: 'HOVERLA', x: 4698, z: 65386 }, { name: 'TATAR PASS', x: 2275, z: 50262 },
      { name: 'SYNEVYR', x: -55198, z: 14567 }, { name: 'DNISTER', x: 21580, z: -41366 },
    ],
  },
  lofoten: {
    id: 'lofoten', name: 'Lofoten, northern Norway (real terrain)', place: 'Lofoten, northern Norway', visitors: { from: 300, goal: 'Norwegian airspace', breach: 'entered Norwegian airspace' }, elevation: 30.2, sea: true, file: 'terrain/lofoten.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'HIGRAV', x: 7804, z: 32794 }, { name: 'SVOLVAER', x: -1301, z: 46402 },
      { name: 'REINE', x: -61415, z: 79977 }, { name: 'MOYSALEN', x: 34630, z: 13497 },
    ],
  },
  gotland: {
    id: 'gotland', name: 'Gotland, Sweden (real terrain)', place: 'Gotland, Sweden', visitors: { from: 120, goal: 'Swedish airspace', breach: 'entered Swedish airspace' }, elevation: 41.6, sea: true, file: 'terrain/gotland.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'VISBY', x: -10726, z: 9277 }, { name: 'SLITE', x: 19366, z: 1815 },
      { name: 'FARO', x: 39030, z: -21350 }, { name: 'KARLSO', x: -29973, z: 48592 }, { name: 'HOBURGEN', x: -20677, z: 89243 },
    ],
  },
  odesa: {
    id: 'odesa', name: 'Odesa coast, Ukraine (real terrain)', place: 'Odesa coast, Ukraine', war: true, station: { x: 5000, z: 13000 }, drones: [95, 140], elevation: 81, sea: true, file: 'terrain/odesa.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'POWER STN', x: 5000, z: 13000 }, { name: 'ODESA', x: 20314, z: 7959 }, { name: 'CHORNOMORSK', x: 14363, z: 28135 },
      { name: 'BILHOROD', x: -9486, z: 40474 }, { name: 'ROZDILNA', x: -29808, z: -32226 },
    ],
  },
  baltic: {
    id: 'baltic', name: 'Baltic states (real terrain)', place: 'Northern Latvia', visitors: { from: 262, goal: 'Latvian airspace', breach: 'entered Latvian airspace' }, elevation: 60, sea: true, file: 'terrain/baltic.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'RIGA', x: -34967, z: 37886 }, { name: 'SIGULDA', x: 10178, z: 15157 },
      { name: 'CESIS', x: 35522, z: -2472 }, { name: 'VALMIERA', x: 44748, z: -27975 }, { name: 'AINAZI', x: -19600, z: -63850 },
    ],
  },
  border: {
    id: 'border', name: 'Sumy border, Ukraine (real terrain)', place: 'Sumy border, Ukraine', war: true, elevation: 186.8, sea: false, file: 'terrain/border.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'SUMY', x: 50870, z: 1201 }, { name: 'KONOTOP', x: -61327, z: -35799 },
      { name: 'ROMNY', x: -42242, z: 18634 }, { name: 'RYLSK', x: 42565, z: -72255 }, { name: 'SUDZHA', x: 84195, z: -30315 },
    ],
  },
  lapland: {
    id: 'lapland', name: 'Finnish Lapland (real terrain)', place: 'Lapland, northern Finland', winter: true, visitors: { from: 62, goal: 'the middle of Lapland', breach: 'flew on into the middle of Lapland' }, elevation: 212, sea: false, road: ROAD, file: 'terrain/lapland.bin',
    waypoints: [
      { name: 'HOME', x: 0, z: 0 }, { name: 'SODANKYLA', x: -2649, z: 38256 }, { name: 'LOKKA', x: 42142, z: -14611 },
      { name: 'LUOSTO', x: 10450, z: 70154 }, { name: 'SAARISELKA', x: 32001, z: -73723 }, { name: 'LEVI', x: -77020, z: -2677 },
    ],
  },
};

const SIDE = 1281, HALF = 640;
let grid: Int16Array | null = null;
/** Heights already worked out on the grid points of this region, and which ones. Flying asks for the same few points again and again. */
let done = new Float64Array(0), known = new Uint8Array(0);
export let region = REGIONS.carpathians;

/** Switch region, given its height grid: decimetres, rows from the north-west. */
export function setRegion(next: Region, heights: ArrayBuffer) {
  if (heights.byteLength !== SIDE * SIDE * 2) throw new Error('The terrain file is missing or damaged');
  grid = new Int16Array(heights);
  done = new Float64Array(SIDE * SIDE);
  known = new Uint8Array(SIDE * SIDE);
  region = next;
  lakes = null;
  base = AIRFIELD;
  FIELD.elevation = next.elevation;
  if (next.station) Object.assign(STATION, next.station);
}

/** Real ground height. Exact on grid points, blended between, held level past the map edge. */
function survey(g: Int16Array, x: number, z: number) {
  const u = clamp(x / CELL + HALF, 0, SIDE - 1), v = clamp(z / CELL + HALF, 0, SIDE - 1);
  const i = Math.min(Math.floor(u), SIDE - 2), j = Math.min(Math.floor(v), SIDE - 2), a = j * SIDE + i;
  return lerp(lerp(g[a], g[a + 1], u - i), lerp(g[a + SIDE], g[a + SIDE + 1], u - i), v - j) / 10;
}

const hash = (x: number, y: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const hash2 = hash;

export function noise(x: number, y: number) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(hash(ix, iy), hash(ix + 1, iy), u), lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u), v);
}

/** Smooth height, sampled only on grid points so physics and mesh agree. */
export function heightSample(x: number, z: number) {
  const ax = Math.abs(x), az = Math.abs(z);
  const h = grid ? survey(grid, x, z) : 0;
  // Real ground is left alone; only the airfield itself is levelled.
  const flat = (1 - smooth(700, 2000, ax)) * (1 - smooth(2300, 3600, az));
  const home = lerp(h, FIELD.elevation, flat), r = region.road;
  if (!r || Math.hypot(x - r.x, z - r.z) > 3400) return home;
  const { along, right } = onStrip(r, x, z);
  return lerp(home, r.elevation - RAISED, (1 - smooth(300, 900, Math.abs(right))) * (1 - smooth(1700, 2700, Math.abs(along))));
}

/** heightSample on a grid point. */
function corner(i: number, j: number) {
  const a = i + HALF, b = j + HALF;
  if (!grid || !(a >= 0 && a < SIDE && b >= 0 && b < SIDE)) return heightSample(i * CELL, j * CELL);
  const k = b * SIDE + a;
  if (!known[k]) { done[k] = heightSample(i * CELL, j * CELL); known[k] = 1; }
  return done[k];
}

/** Ground or sea height, using the same triangles as the nearest terrain mesh, or a coarser one of this cell size. */
export function groundHeight(x: number, z: number, cell = CELL) {
  const gx = Math.floor(x / cell), gz = Math.floor(z / cell);
  const u = x / cell - gx, v = z / cell - gz;
  const fine = cell === CELL, at = (i: number, j: number) => fine ? corner(i, j) : heightSample(i * cell, j * cell);
  const b = at(gx + 1, gz), c = at(gx, gz + 1);
  let h: number;
  if (u + v <= 1) { const a = at(gx, gz); h = a + (b - a) * u + (c - a) * v; }
  else { const d = at(gx + 1, gz + 1); h = d + (c - d) * (1 - u) + (b - d) * (1 - v); }
  return Math.max(h, 0);
}

let lakes: { at(x: number, z: number): boolean } | null = null;
/** Lakes and rivers of the region now loaded. Without them only the sea is water. */
export const useLakes = (w: typeof lakes) => { lakes = w; };
/** Open water: the sea, a lake or a river. Ice is not. */
export const onWater = (x: number, z: number) => groundHeight(x, z) <= 0 || !region.winter && !!lakes?.at(x, z);

const within = (o: Strip, x: number, z: number, wide: number, long: number) => { const p = onStrip(o, x, z); return Math.abs(p.right) <= wide && Math.abs(p.along) <= long; };
/** What wheels stand on: the ground, or the pavement of the road. */
export const footing = (x: number, z: number) => region.road && within(region.road, x, z, region.road.wide, region.road.long) ? region.road.elevation : groundHeight(x, z);
/** Beside the road where jets land no tree stands. */
export const beside = (x: number, z: number) => !!region.road && within(region.road, x, z, 80, 1750);
export const strips = () => region.road ? [AIRFIELD, region.road] : [AIRFIELD];
export const landable = (x: number, z: number) => strips().some(o => within(o, x, z, o.wide, o.long));
export const onRunway = (x: number, z: number) => strips().some(o => within(o, x, z, o.halfWidth, o.halfLength));
