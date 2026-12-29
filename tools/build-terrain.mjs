// Turns Copernicus GLO-90 tiles into the game's height grids.
// Usage: tools/fetch-tiles.sh <folder> <south> <north> <west> <east>
//        node tools/build-terrain.mjs <folder> <region>
import { writeFileSync } from 'node:fs';
import { metresPerDegree, metresPerDegreeExact, openDem } from './dem.mjs';

const REGIONS = {
  // tiles 47 49 23 25
  carpathians: { lat: 48.748, lon: 24.436, scale: metresPerDegree, places: { HOVERLA: [48.160, 24.500], SYNEVYR: [48.617, 23.684], 'TATAR PASS': [48.296, 24.467], DNISTER: [49.12, 24.73] } },
  // tiles 56 58 16 20
  gotland: { lat: 57.7233, lon: 18.475, scale: metresPerDegreeExact, sea: true, places: { VISBY: [57.6400, 18.2950], SLITE: [57.7070, 18.8000], FARO: [57.9150, 19.1300], KARLSO: [57.2870, 17.9720], HOBURGEN: [56.9220, 18.1280] } },
  // tiles 67 69 10 17
  lofoten: { lat: 68.65, lon: 14.6, scale: metresPerDegreeExact, sea: true, places: { HIGRAV: [68.356, 14.792], SVOLVAER: [68.234, 14.568], REINE: [67.933, 13.089], MOYSALEN: [68.529, 15.452], VESTFJORD: [68.0, 14.0] } },
  // tiles 45 47 29 32
  odesa: { lat: 46.5541, lon: 30.4677, scale: metresPerDegreeExact, sea: true, places: { ODESA: [46.4825, 30.7326], CHORNOMORSK: [46.3010, 30.6550] } },
  // tiles 56 58 22 27
  baltic: { lat: 57.2898, lon: 24.6849, scale: metresPerDegreeExact, sea: true, places: { RIGA: [56.9496, 24.1050], SIGULDA: [57.1537, 24.8537], AINAZI: [57.8630, 24.3600] } },
  // tiles 50 51 32 35
  border: { lat: 50.9185, lon: 34.0747, scale: metresPerDegreeExact, places: { SUMY: [50.9077, 34.7981], KONOTOP: [51.2403, 33.2026], ROMNY: [50.7510, 33.4740], RYLSK: [51.5680, 34.6800], SUDZHA: [51.1910, 35.2720] } },
  // tiles 66 68 24 29
  lapland: { lat: 67.7590, lon: 26.6527, scale: metresPerDegreeExact, places: { SODANKYLA: [67.4160, 26.5900], LOKKA: [67.8900, 27.6500], LUOSTO: [67.1300, 26.9000] } },
};
const [dir, id] = process.argv.slice(2), r = REGIONS[id];
if (!dir || !r) throw new Error(`Usage: node tools/build-terrain.mjs <folder> <${Object.keys(REGIONS).join('|')}>`);

const CELL = 156.25, SIDE = 1281, height = openDem(dir), m = r.scale(r.lat);
const at = (x, z) => {
  const h = height(r.lat - z / m.lat, r.lon + x / m.lon);
  // Sea goes a little below zero, so shores slope into the water instead of lying level with it.
  return r.sea && h <= 0.3 ? -4 : h;
};
const grid = new Int16Array(SIDE * SIDE); // decimetres, row by row from the north-west
let low = Infinity, high = -Infinity, wet = 0;
for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
  const h = at((i - 640) * CELL, (j - 640) * CELL);
  low = Math.min(low, h); high = Math.max(high, h); if (h < 0) wet++;
  grid[j * SIDE + i] = Math.round(h * 10);
}
writeFileSync(new URL(`../public/terrain/${id}.bin`, import.meta.url), Buffer.from(grid.buffer));
let sum = 0, n = 0;
for (let z = -2300; z <= 2300; z += 100) for (let x = -700; x <= 700; x += 100) { sum += at(x, z); n++; }
console.log(id, { low: low.toFixed(0), high: high.toFixed(0), sea: `${(wet / grid.length * 100).toFixed(0)}%`, airfield: (sum / n).toFixed(1) });
for (const [name, [la, lo]] of Object.entries(r.places)) {
  const x = Math.round((lo - r.lon) * m.lon), z = Math.round((r.lat - la) * m.lat);
  console.log(name, 'x', x, 'z', z, 'h', at(x, z).toFixed(0));
}
