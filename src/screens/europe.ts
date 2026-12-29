type LonLat = [number, number];
const list = (s: string): LonLat[] => s.trim().split(/\s+/).map(p => p.split(',').map(Number) as LonLat);

/**
 * A simplified coastline of Europe, placed by hand from known coordinates (degrees
 * east, north). It is a menu map, not survey data, and it shows no borders.
 */
export const LAND = [
  // Mainland: North Cape, east along the Arctic, Anatolia, Black Sea, Mediterranean, Atlantic, Baltic, Norway
  `25.7,71.1 28.5,71 31,70.3 30,69.7 33,69.4 36,69.1 41,67.7 41.2,66.7 38.5,66.1 34.8,66.6 32.5,67.1 34.7,65.5 34.8,64.5 37.5,63.9 38,64.8 40.4,64.7 40,65.6 42,66.4 44,66.1 44.2,68.2
   46,68 50,68.3 54,68.3 60,69 68,68.8 75,72 90,72 90,20 36,20 34.2,31.3 34.9,32.5 35.8,35 36.2,36.6 34,36.3 32.5,36.1 30.6,36.8 29.2,36.3 28.2,36.7 27.3,37 26.4,38.2 26.8,39 26.1,39.5 26.3,40 27.5,40.4 29,40.5 29.8,40.75 29.2,41.2 31.4,41.3 33.3,42 35.1,42 36.4,41.3 38.4,40.9 40.2,41 41.5,41.5 41.6,42.4 40,43.4 38,44.4 36.8,45.2
   37.7,46.6 39.2,47.1 37.5,47 35.3,46.4 34.9,46 35.3,45.4 36.5,45.4 35.4,45 34,44.4 33.4,44.6 32.5,45.4 33.6,46.1 32,46.3 31.5,46.6 30.75,46.45 29.7,45.3 28.7,44.2 27.95,43.2 27.6,42.5 28,41.9 29,41.3 28.9,41 27.4,40.8 26.4,40.2 26.1,40.7 24.5,40.9 24.3,40.2 23.4,40 22.9,40.5 22.7,39.9 23.2,39.2 24,38.3 24,37.7 23,37.9 23.4,37.3 23.1,36.5 22.4,36.5 21.7,36.9 21.3,37.7 21.7,38.3 20.8,38.9 20,39.7 19.4,40.4 19.5,41.7 18.5,42.4 16.5,43.4 15.2,44.2 14.4,45.2 13.9,44.8 13.6,45.6 12.3,45.4 12.4,44.3 13.6,43.5 14.2,42.4 16.1,41.8 18,40.7 18.4,39.9 17,40.5 16.6,39.7 17.1,39 16.1,38 15.8,38.2 16.1,39 15.6,40 14.2,40.8 12.3,41.7 10.5,42.9 10.2,43.9 8.8,44.4 7.5,43.8 6.2,43.1 4.5,43.4 3.1,43.1 3.1,42 1,41 -0.3,39.5 0.1,38.7 -0.7,37.7 -2.1,36.8 -4.4,36.7 -5.6,36 -6.4,36.7 -8.9,37 -8.8,38.4 -9.5,38.7 -8.8,40.5 -8.8,42 -9.2,43.1 -7.9,43.7 -4,43.4 -1.7,43.4 -1.2,44.7 -1.2,46 -2.5,47.3 -4.6,47.9 -4.7,48.5 -1.6,48.7 -1.8,49.7 0.1,49.4 0.2,49.7 1.6,50.2 1.7,50.9 3.4,51.4 4.4,52.3 4.8,53 7.1,53.6 8.6,53.9 8.8,54.4 8.2,55.5 8.2,56.7 9.6,57.2 10.6,57.7 10.4,56.9 10.9,56.4 10.2,55.9 9.6,55.3 9.9,54.8 10.9,54.4 11.1,54 12.5,54.4 13.7,54.2 14.3,53.9 16.5,54.5 18.4,54.8 18.8,54.3 20,54.9 21.1,55.6 21,56.8 21.7,57.6 22.6,57.7 23.5,57 24.2,57.1 24.4,58.3 23.5,58.8 23.5,59.2 25,59.5 28,59.5 29.8,59.9 30.2,60 28.7,60.6 27,60.5 25,60.15 22.9,59.9 21.4,60.8 21.4,61.8 21.3,62.9 22.9,63.8 25.3,65 24.7,65.7 22.2,65.7 21.4,64.6 18.9,63.3 17.6,62.4 17.2,60.8 18.6,60.1 19,59.7 17,58.6 16.6,57.3 16.4,56.5 15.8,56.1 14.4,55.9 14.3,55.5 12.95,55.4 12.6,56.2 11.9,57.6 11.1,59 10.7,59.85 10.3,59.1 8.3,58.1 6.8,58.1 5.6,58.8 5.1,60.2 5,61.8 6.5,62.8 9,63.6 10.5,64.5 12.3,65.8 13.1,67 15.2,68.1 17,69 19.5,70 23,70.8`,
  // Great Britain, Ireland, Iceland
  '-5.7,50.1 -3.5,50.3 -1.2,50.7 1.4,51.1 0.6,51.5 1.7,52.6 0.3,52.9 0.1,53.6 -1.4,55 -2.1,56 -3.2,56 -2.5,56.5 -1.9,57.5 -4,57.7 -3.1,58.6 -5,58.6 -5.8,57.4 -5.6,56.4 -4.8,55.5 -5.1,54.8 -3.2,54.9 -3,53.5 -4.6,53.3 -4.2,52.4 -5.2,51.8 -3,51.4 -4.3,51.1',
  '-6.2,53.3 -6.4,52.2 -8.5,51.6 -10.3,51.9 -9.5,53.2 -10,54.2 -8.4,54.5 -8.3,55.1 -6.2,55.2 -5.5,54.4',
  '-22.6,64 -20,63.5 -16.5,64 -13.7,65 -14.7,66.3 -18.5,66.1 -22.5,66.4 -24.2,65.5 -21.8,64.5',
  // Mediterranean islands and the African coast
  '12.5,37.9 15.6,38.2 15.1,36.7', '8.2,41 9.6,41.1 9.6,39.2 8.5,39', '8.6,42.4 9.4,43 9.4,41.5', '23.6,35.5 26.2,35.2 24.8,34.9', '32.3,35 34.4,35.6 33.7,34.9 32.7,34.6', '2.4,39.6 3.2,39.9 3.1,39.3',
  '-9.5,30 -6.5,34 -5.9,35.8 -2,35.1 3,36.9 10,37.3 11,36.9 10.3,34.5 11,33 15,32.3 20,31 25,31.7 30,31.2 32.5,31.2 34.2,31.3 36,20 -10,20',
  // Baltic and Danish islands, Lofoten and Vesteralen
  '11.1,55.7 12.5,56 12.4,55.3 11.2,55.2', '9.8,55.5 10.7,55.5 10.6,55.05 10,55.1', '18.1,57.3 18.25,57.65 18.8,57.95 19.3,57.95 18.8,57.4 18.3,56.95', '16.4,56.3 17.1,57.3 16.8,56.8', '21.9,58.4 23.2,58.6 22.9,58.3 22.1,57.95', '22.1,58.9 22.7,59.05 22.9,58.8',
  '12.9,67.85 14.2,68.3 14.3,68.7 15.5,69.2 16.1,68.9 15.9,68.4 14.8,68.2 13.6,68',
].map(list);
export const LAKES = ['30.9,60.9 32.6,61 32.8,60.2 31.3,59.95', '34.3,62.3 35.9,61.2 35.5,60.9 34.5,61.4', '12.5,58.6 13.4,59.3 14,58.9 13.1,58.4', '47,44.8 49,46.3 51.5,47 53,46.7 53,45.2 51,44.4 52.7,42 53.5,40 53.9,37 50,37.4 49.2,40.3 47.6,43'].map(list);
/** Mountain chains along their crests: how high (1 is the Alps), how wide in degrees of latitude, then the places. Placed by hand, like the coast. */
const chain = (high: number, wide: number, places: string) => ({ high, wide, line: list(places) });
export const CHAINS = [
  chain(1, 1.25, '6.8,44.2 6.7,45 7.3,45.9 8.6,46.5 10.2,46.7 11.8,47 13.2,47.1 14.8,47.3'), chain(0.55, 0.9, '14.8,47.3 15.8,47.6'),
  chain(0.8, 0.9, '-1.2,43 0.6,42.7 2.3,42.4'), chain(0.42, 0.9, '-8,42.8 -5,43 -3.4,43'), chain(0.42, 0.8, '-6.5,40.3 -4,40.8 -2.5,41.4'), chain(0.68, 0.7, '-5,36.8 -3.2,37.1 -1.8,38'),
  chain(0.55, 0.8, '8.6,44.4 10.6,44.2 12.6,43 13.6,42.3 14.6,41.5 16,40.2 16.3,39.2'), chain(0.3, 0.6, '2.5,44.3 3,45.3 3.4,46'), chain(0.24, 0.6, '6.9,47.8 7.2,48.4'), chain(0.24, 0.5, '8.2,47.9 8.4,48.6'),
  chain(0.28, 0.6, '12.5,50.4 14.5,50.8 16.5,50.2'), chain(0.24, 0.5, '12.9,49.2 13.9,48.7'),
  chain(0.62, 0.75, '18.2,49.2 20.1,49.2 21.8,49.2 23.4,48.7 24.5,48.2 25.2,47.5 25.7,46.5 25.9,45.7'), chain(0.68, 0.7, '25.9,45.5 24.6,45.6 23.3,45.4 22.5,45.2'), chain(0.35, 0.6, '22.7,46.4 23.2,46.8'),
  chain(0.55, 0.95, '14.5,45.7 16,44.5 17.8,43.6 19.2,42.9 20.3,42.3 21,41.3 21.3,40 21.8,39'), chain(0.5, 0.65, '22.8,43.3 24.5,42.8 26.5,42.8'), chain(0.66, 0.6, '23.3,42.1 24.4,41.6'), chain(0.42, 0.5, '22.2,38.6 22.3,37.2'),
  chain(0.72, 1.3, '7.4,59.6 7.6,60.6 8.2,61.6 9.2,62.4'), chain(0.5, 1.05, '9.2,62.4 12,63.6 14,65 15.6,66.4 17.2,67.6 18.8,68.4 20.6,69.2 23.5,69.8'), chain(0.42, 0.35, '13.3,68 14.4,68.3 15.4,68.7'),
  chain(0.4, 0.6, '-5.2,57.3 -4.6,56.9 -3.4,57.1'), chain(0.24, 0.5, '-3.2,54.5 -2.2,54.6 -2,53.5'), chain(0.26, 0.45, '-3.9,53 -3.7,52.2'), chain(0.24, 0.45, '-9.7,52 -8.9,51.9'), chain(0.55, 1, '-20,64.6 -17.2,64.5 -16.5,65'),
  chain(0.95, 0.75, '38.8,44 41,43.6 43,43.1 45,42.6 47.5,41.6'), chain(0.62, 1, '36.5,40.6 39.5,40.5 42,40.6'), chain(0.6, 0.9, '29.8,36.9 32.5,36.9 35,37.6 38,38.3 42.5,38.2'), chain(0.75, 0.9, '-7.8,31.2 -5,32.6 -2.5,33.8'), chain(0.42, 0.8, '-1,34.6 3,36 7.5,36.2'),
  chain(0.45, 0.4, '14.2,37.8 15,37.8'), chain(0.42, 0.4, '9.1,42.1 9.2,42.5'), chain(0.36, 0.4, '24,35.3 25,35.2'), chain(0.4, 1, '58.5,54 59.3,57.5 59.2,61 60.5,65'), chain(0.24, 0.5, '34,44.65 34.8,44.8'), chain(0.2, 0.7, '30.5,67.8 34,67.7'),
];

export interface Place { id: 'carpathians' | 'lofoten' | 'gotland' | 'lapland' | 'baltic' | 'odesa' | 'border'; name: string; at: LonLat; built: boolean; /** Label to the left of the marker, where it has room. */ left?: boolean; text: string }
export const PLACES: Place[] = [
  { id: 'lofoten', name: 'Lofoten, Norway', at: [14.6, 68.65], built: true, left: true, text: 'Steep fjords, skerries and open sea. Unknown aircraft come down the coast from the north, and in an invented crisis bombers with cruise missiles, or landings that you and other jets must stop together.' },
  { id: 'lapland', name: 'Finnish Lapland', at: [26.65, 67.76], built: true, text: 'Midwinter: snowy forest, frozen lakes and low fells. In this invented crisis, aircraft cross the border from the east, and one of them wants to stay. When your runway is hit, a road in the forest takes its place, and in one long night everything comes at once.' },
  { id: 'gotland', name: 'Gotland', at: [18.5, 57.5], built: true, left: true, text: 'A low island in open sea, with nowhere to hide but the wave tops. In this invented crisis, ships, drone boats and a submarine come too close, an armoured column has landed, and a transport plane needs an escort.' },
  { id: 'baltic', name: 'Baltic states', at: [24.68, 57.29], built: true, text: 'Farmland, pine woods and a long sandy coast, with Riga to the south. Unarmed flights in an invented crisis: air policing, and a ship that hides who it is.' },
  { id: 'carpathians', name: 'Carpathians, Ukraine', at: [24.44, 48.75], built: true, left: true, text: 'Wooded ridges up to 2,000 m beside open farmland. A power station needs protecting from drones, and the sky from fighters. Enemy radars hide on the mountain meadows.' },
  { id: 'border', name: 'Sumy border', at: [34.07, 50.92], built: true, text: 'Wide fields, woods and shallow river valleys on both sides of the Ukrainian-Russian border. Across it lie the depots, trains, bridges, command posts and airfields that feed the attack. There are few hills to hide behind, so stay low.' },
  { id: 'odesa', name: 'Odesa coast', at: [30.47, 46.55], built: true, text: 'Open steppe above the Black Sea, with the city of Odesa on the coast. Drones, fighters and drone boats come in from the sea, and our bombers need an escort out over it.' },
];

export const inside = ([x, y]: LonLat, ring: LonLat[]) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < (xj - xi) * (y - yi) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};
export const isLand = (p: LonLat) => LAND.some(r => inside(p, r)) && !LAKES.some(r => inside(p, r));

/** Equal-area projection centred on the Baltic; returns 0 to 1 across the map. */
const RAD = Math.PI / 180, LON = 17 * RAD, LAT = 54.5 * RAD, SPAN = 4350 / 6371;
export function project([lon, lat]: LonLat): [number, number] {
  const a = lon * RAD - LON, b = lat * RAD, c = Math.sin(LAT) * Math.sin(b) + Math.cos(LAT) * Math.cos(b) * Math.cos(a), k = Math.sqrt(2 / (1 + c));
  return [0.5 + k * Math.cos(b) * Math.sin(a) / SPAN, 0.5 - k * (Math.cos(LAT) * Math.sin(b) - Math.sin(LAT) * Math.cos(b) * Math.cos(a)) / SPAN];
}

/** The place on the map for a point from 0 to 1 across it. */
export function unproject(u: number, v: number): LonLat {
  const x = (u - 0.5) * SPAN, y = (0.5 - v) * SPAN, r = Math.hypot(x, y) || 1e-9, c = 2 * Math.asin(Math.min(1, r / 2)), s = Math.sin(c), k = Math.cos(c);
  return [(LON + Math.atan2(x * s, r * Math.cos(LAT) * k - y * Math.sin(LAT) * s)) / RAD, Math.asin(k * Math.sin(LAT) + y * s * Math.cos(LAT) / r) / RAD];
}
