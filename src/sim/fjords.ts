import { Route, type Spot, valley } from './route';
import { groundHeight } from './terrain';

/** The four ways through the real fjords of Lofoten and Vesteralen that a low jet can take to the command post. */
export type Way = 'west' | 'middle' | 'north' | 'east';
export const WAYS: Way[] = ['west', 'middle', 'north', 'east'];
const km = (...p: [number, number][]): Spot[] => p.map(([x, z]) => ({ x: x * 1000, z: z * 1000 }));
/** An invented command post on real open land between Gullesfjord and Kanstadfjorden, 2 km from the nearest mapped house. */
export const POST: Spot = { x: 51000, z: 12000 };
const END: [number, number] = [POST.x / 1000, POST.z / 1000], SOUTH: [number, number][] = [[22.5, 24.5], [22, 36], [38, 36], END], GULLES: [number, number][] = [[47.5, 8], END], TJELD: [number, number][] = [[78, 10], [70, 23], [60, 27], END];
/** `stops`: from far out at sea to the post. `gate`: which stop is the first between the islands. */
export const FJORDS: Record<Way, { name: string; through: string; stops: Spot[]; gate: number }> = {
  west: { name: 'West', through: 'Hadselfjord and Raftsund', stops: km([-52, -18], [-30, 10], [-7, 13], [9, 20.5], ...SOUTH), gate: 2 },
  middle: { name: 'Middle', through: 'Sortlandsund', stops: km([14, -86], [27, -50], [32.5, -18], [33.5, -3], [40, 2], END), gate: 2 },
  north: { name: 'North', through: 'Andfjord and Gullesfjord', stops: km([62, -98], [72, -62], [57, -20], ...GULLES), gate: 2 },
  east: { name: 'East', through: 'Tjeldsund', stops: km([92, -98], [88, -60], [83, -12], ...TJELD), gate: 2 },
};
/** Where two fjords really meet, so that a jet can go on by another way: at which stop it leaves the first one, and what comes after that. */
export const FORKS: { from: Way; to: Way; at: number; via: Spot[] }[] = [
  { from: 'west', to: 'middle', at: 2, via: km([9, 7], [24, 8], [33, 4], [40, 2], END) },
  { from: 'middle', to: 'west', at: 3, via: km([30, 2], [24, 12], ...SOUTH) },
  { from: 'middle', to: 'north', at: 2, via: km([42, -35], [52, -32], [57, -20], ...GULLES) },
  { from: 'north', to: 'middle', at: 2, via: km([52, -32], [42, -35], [32.5, -18], [33.5, -3], [40, 2], END) },
  { from: 'north', to: 'east', at: 2, via: km([66, -36], [82, -22], [83, -12], ...TJELD) },
  { from: 'east', to: 'north', at: 2, via: km([82, -24], [66, -36], [57, -20], ...GULLES) },
];
/** Metres above the ground, how far corners are rounded, and the steepest climb on the way. */
export const LOW = { height: 60, round: 900, slope: 0.25 };
export interface Lane { route: Route; /** Metres along it where each stop lies. */ at: number[] }
/** Worked out once: the fjords are the same on every flight. */
const lanes = new Map<string, Lane>();
function lane(key: string, stops: Spot[]): Lane {
  let l = lanes.get(key);
  if (!l) {
    const route = new Route(stops.slice(1).flatMap((to, i) => valley(stops[i], to).slice(i ? 1 : 0)), LOW);
    lanes.set(key, l = { route, at: stops.map(p => along(route, p)) });
  }
  return l;
}
/** The place on a route that is nearest to a spot, in metres from its start. With `from` only what lies near that is looked at, for whoever flies along it, and further round only if they have left it. */
export function along(r: Route, p: Spot, from?: number) {
  let best = from ?? 0, least = Infinity;
  const look = (a: number, b: number, step: number) => { for (let d = Math.max(0, a); d <= Math.min(r.length, b); d += step) { const q = r.at(d).pos, l = (q.x - p.x) ** 2 + (q.z - p.z) ** 2; if (l < least) { least = l; best = d; } } };
  if (from === undefined) { look(0, r.length, 300); return best; }
  look(from - 20, from + 60, 20);
  if (least > 600 ** 2) { least = Infinity; look(from - 1500, from + 3000, 60); }
  return best;
}
export const wayOf = (w: Way) => lane(w, FJORDS[w].stops);
/** The same way up to where the two meet, and then the other one. */
export const changed = (f: (typeof FORKS)[number]) => lane(`${f.from}>${f.to}`, [...FJORDS[f.from].stops.slice(0, f.at + 1), ...f.via]);

/** Real places where somebody listens. That they have a radio is invented. */
export const EARS: { name: string; at: Spot }[] = ([
  ['Melbu', 8.2, 16.6], ['Stokmarknes', 12.7, 9.3], ['Raften', 21.7, 28.1], ['Skrova', 2.5, 53.9], ['Offersoya', 42.4, 37.9], ['Alsvag', 27.6, -28.1], ['Sortland', 33.1, -5], ['Sigerfjord', 36.8, 0.3],
  ['Risoyhamn', 42.2, -35.9], ['Andenes', 62, -74.9], ['Kinn', 53.2, -32.2], ['Gapoy', 55.9, -20.4], ['Flesnes', 53.4, -2.5], ['Grotavaer', 67.5, -35.1], ['Lundenes', 79.9, -25.3], ['Harstad', 79, -16.7], ['Sandtorg', 77.5, 9.4], ['Lodingen', 56.5, 26.7],
  ['Slovra', 11.2, 26.3], ['Holandshamn', 20, 38.9], ['Rinoya', 46.9, 30.5], ['Kvitnes', 25.4, 8.7], ['Bremnes', 31.9, -21], ['Skjoldehamn', 36.4, -25.7], ['Elgsnes', 67.6, -29.7], ['Royknes', 55, -15.6], ['Dale', 71.3, -32.3], ['Fauskevag', 80.3, -1.6], ['Ramsund', 78, 17.6], ['Kilstad', 73.8, 24.9],
] as [string, number, number][]).map(([name, x, z]) => ({ name, at: { x: x * 1000, z: z * 1000 } }));
/** Where you or Two can wait, each with a good view into one of the ways. */
export const STATIONS: Record<'raftsund' | 'sortland' | 'gullesfjord' | 'tjeldsund' | 'post', { name: string; at: Spot }> = {
  raftsund: { name: 'RAFTSUND', at: { x: 22000, z: 22000 } }, sortland: { name: 'SORTLAND', at: { x: 34000, z: 0 } }, gullesfjord: { name: 'GULLESFJ', at: { x: 52000, z: -8000 } }, tjeldsund: { name: 'TJELDSUND', at: { x: 76000, z: 4000 } }, post: { name: 'POST', at: POST },
};
export type Station = keyof typeof STATIONS;
/** The same places as people say them, and the fjord that each of them watches. */
export const WATCHED: Record<Station, string> = { raftsund: 'Raftsund', sortland: 'Sortland', gullesfjord: 'Gullesfjord', tjeldsund: 'Tjeldsund', post: 'the command post' };
export const WATCH: Record<Way, Station> = { west: 'raftsund', middle: 'sortland', north: 'gullesfjord', east: 'tjeldsund' };
const bands = new Map<Way, Spot[]>();
/** A way as the maps draw it: from the open sea to the post, a point every 1.5 km. */
export function bandOf(w: Way): Spot[] {
  let b = bands.get(w);
  if (!b) { const { route, at } = wayOf(w); b = []; for (let d = at[1]; d < route.length; d += 1500) { const { x, z } = route.at(d).pos; b.push({ x, z }); } b.push({ ...POST }); bands.set(w, b); }
  return b;
}
export const ground = (p: Spot) => groundHeight(p.x, p.z);
