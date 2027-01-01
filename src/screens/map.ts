import { MAP_KM, drawMap, drawWaters } from '../cockpit/cockpit';
import type { Waters } from '../render/waters';
import { STATION, heightSample, region } from '../sim/terrain';
import type { LogEntry, Path } from '../sim/sortie';

const COLORS: Record<Path['who'], string> = { you: '#ffffff', wing: '#8ff0c4', bomber: '#ff6a4d', fighter: '#ffb84d', drone: '#ff6a4d', decoy: '#9aa7a0', jet: '#ffb84d', cruise: '#ffb84d', glide: '#ffb84d', ship: '#ff6a4d', sub: '#ffb84d', boat: '#ff6a4d', vehicle: '#ff6a4d', convoy: '#7cc4ff', friend: '#7cc4ff' };
/** Canvas pixels per drawing unit, so lines and names stay sharp on fine screens. */
const FINE = 2;
interface Spot { x: number; z: number }
let waters: Waters | null = null;
/** Rivers and lakes of the region now loaded. */
export const showWaters = (w: Waters | null) => { waters = w; };
let frontier: number[][] = [];
/** The line between two countries, where the region has one. */
export const showFrontier = (lines?: number[][]) => { frontier = lines ?? []; };
/** What a drawing becomes on the terrain table: the ground stays painted, but names, aircraft and missile ranges stand on it as real things. Places are parts of the picture, from 0 to 1. */
export interface Table {
  /** The middle of the picture in the world, and its size in metres. */
  area: { x: number; z: number; wide: number; deep: number };
  signs: { text: string; color: string; at: [number, number]; /** A model that stands there. */ piece?: 'launcher' | 'radar'; /** Metres above the sea, for something that happened in the air, and when. */ high?: number; time?: number }[];
  movers: { what: string; at: [number, number]; turn: number; color: string }[];
  /** Radius as a part of the picture's width. */
  domes: { at: [number, number]; r: number }[];
  /** After a flight: who flew where, how high in metres, and when. */
  tracks?: { who: Path['who']; craft?: Path['craft']; nation?: Path['nation']; color: string; points: { at: [number, number]; high: number; time: number }[] }[];
}
let table: Table | null = null, size: [number, number] = [1, 1];
/** Everything drawn meanwhile goes to the terrain table. */
export function onTable(draw: () => void): Table {
  const t = table = { area: { x: 0, z: 0, wide: 1, deep: 1 }, signs: [], movers: [], domes: [] };
  try { draw(); } finally { table = null; }
  return t;
}
const dome = (x: number, y: number, r: number) => { table?.domes.push({ at: [x / size[0], y / size[1]], r: r / size[0] }); };
/** Heights in metres and the paint there. The table is painted like a model, so its colours are those of the ground and not of a screen. */
const PAINTS = { sea: [[-60, 0x2c5d73], [0, 0x3d7a8c]], summer: [[1, 0x7d8f55], [250, 0x6b8350], [600, 0x74834f], [1000, 0x96905f], [1500, 0xa79f86], [2200, 0xe6e6e0]], coast: [[1, 0x7f9158], [120, 0x6d8452], [350, 0x858a62], [650, 0x9c9a86], [1000, 0xdedfda]], winter: [[1, 0xb9c6c4], [150, 0xcbd4d3], [400, 0xdde3e4], [900, 0xf2f4f4]] } as const;
function paintGround(c: CanvasRenderingContext2D, wide: number, high: number, place: (x: number, y: number) => Spot) {
  const image = document.createElement('canvas'); image.width = wide; image.height = high;
  const g = image.getContext('2d')!, d = g.createImageData(wide, high), land = PAINTS[region.winter ? 'winter' : region.sea ? 'coast' : 'summer'], edge = MAP_KM * 500;
  for (let j = 0, k = 0; j < high; j++) for (let i = 0; i < wide; i++, k += 4) {
    const p = place(i + 0.5, j + 0.5), h = heightSample(p.x, p.z), ramp: readonly (readonly [number, number])[] = h <= 0 ? PAINTS.sea : land;
    // Past the survey there is only the bare board.
    if (Math.abs(p.x) > edge || Math.abs(p.z) > edge) { d.data.set([124, 98, 66, 255], k); continue; }
    let n = 1; while (n < ramp.length - 1 && h > ramp[n][0]) n++;
    const [a, from] = ramp[n - 1], [b, to] = ramp[n], t = Math.min(1, Math.max(0, (h - a) / (b - a)));
    for (let q = 0; q < 3; q++) { const f = from >> 16 - q * 8 & 255; d.data[k + q] = f + ((to >> 16 - q * 8 & 255) - f) * t; }
    d.data[k + 3] = 255;
  }
  g.putImageData(d, 0, 0); c.drawImage(image, 0, 0, wide, high);
}
let base: { id: string; image: HTMLCanvasElement } | null = null;

/** Prepare a canvas showing the region around the given places, and return its scale. */
function start(canvas: HTMLCanvasElement, spots: Spot[]) {
  if (base?.id !== region.id) base = { id: region.id, image: drawMap() };
  const c = canvas.getContext('2d')!, W = canvas.width / FINE, H = canvas.height / FINE;
  c.setTransform(FINE, 0, 0, FINE, 0, 0);
  const xs = spots.map(p => p.x), zs = spots.map(p => p.z), low = [Math.min(...xs), Math.min(...zs)], high = [Math.max(...xs), Math.max(...zs)];
  const k = Math.min((W - 130) / Math.max(high[0] - low[0], 25000), (H - 110) / Math.max(high[1] - low[1], 19000));
  let cx = (low[0] + high[0]) / 2, cz = (low[1] + high[1]) / 2;
  if (table) {
    // Show no more bare board than necessary: stay over the surveyed ground, as long as every place stays in the picture.
    const end = MAP_KM * 500, slide = (c: number, half: number, a: number, b: number) => a < -end || b > end || half > end ? c : Math.max(half - end, Math.min(end - half, c));
    cx = slide(cx, W / 2 / k, low[0], high[0]); cz = slide(cz, H / 2 / k, low[1], high[1]);
  }
  const at = (p: Spot): [number, number] => [W / 2 + (p.x - cx) * k, H / 2 + (p.z - cz) * k];
  size = [W, H];
  if (table) { table.area = { x: cx, z: cz, wide: W / k, deep: H / k }; paintGround(c, W, H, (x, y) => ({ x: cx + (x - W / 2) / k, z: cz + (y - H / 2) / k })); }
  else { c.fillStyle = region.sea ? 'rgb(14,42,48)' : 'rgb(31,78,60)'; c.fillRect(0, 0, W, H);
    const [x, y] = at({ x: -MAP_KM * 500, z: -MAP_KM * 500 }), all = MAP_KM * 1000 * k; c.drawImage(base.image, x, y, all, all); }
  if (waters) { c.save(); c.translate(W / 2 - cx * k, H / 2 - cz * k); c.scale(k, k); drawWaters(c, waters, 1 / k); c.restore(); }
  // Darken the ground a little so lines and labels stand out.
  if (!table) { c.fillStyle = '#0b1a1855'; c.fillRect(0, 0, W, H); }
  c.lineJoin = 'round'; c.textBaseline = 'middle';
  if (frontier.length) {
    c.strokeStyle = '#e8d9a8'; c.lineWidth = 2; c.setLineDash([12, 4, 3, 4]); c.beginPath();
    for (const l of frontier) for (let i = 0; i + 1 < l.length; i += 2) { const p = at({ x: l[i], z: l[i + 1] }); if (i) c.lineTo(...p); else c.moveTo(...p); }
    c.stroke(); c.setLineDash([]);
  }
  const bar = [50, 20, 10, 5].find(n => n * 1000 * k < W * 0.3) ?? 5;
  c.strokeStyle = c.fillStyle = table ? '#fffbe8' : '#8ff0c4'; c.lineWidth = 3; c.beginPath(); c.moveTo(16, H - 16); c.lineTo(16 + bar * 1000 * k, H - 16); c.stroke();
  if (table) label(c, `${bar} km`, 16 + bar * 500 * k, H - 16, '#fffbe8'); else print(c, `${bar} km`, 16, H - 32, '#8ff0c4', 'left');
  print(c, 'N', W - 22, 34, '#8ff0c4'); c.beginPath(); c.moveTo(W - 22, 8); c.lineTo(W - 29, 22); c.lineTo(W - 15, 22); c.fill();
  // Home runway, and the power station where there is one
  const [hx, hy] = at({ x: 0, z: 0 });
  c.fillStyle = '#ffffff'; c.fillRect(hx - 3, hy - 9, 6, 18); label(c, 'HOME', hx, hy + 22, '#ffffff', 'center', [hx, hy]);
  if (region.station) { const [sx, sy] = at(STATION); c.fillStyle = '#ffb84d'; c.fillRect(sx - 7, sy - 7, 14, 14); if (sy < H - 8) label(c, 'POWER STATION', sx, sy + (sy > H - 40 ? -20 : 20), '#ffb84d', 'center', [sx, sy]); }
  return { c, at };
}
/** A name beside a place. On the table it becomes a sign that stands at `foot`, the place itself. */
function label(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'center', foot: [number, number] = [x, y]) {
  if (table) table.signs.push({ text, color, at: [foot[0] / size[0], foot[1] / size[1]] }); else print(c, text, x, y, color, align);
}
function print(c: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, align: CanvasTextAlign = 'center') {
  c.font = `bold ${table ? 19 : 15}px Menlo, Consolas, monospace`; c.textAlign = align;
  if (table) { c.fillStyle = '#fffbe8'; c.fillText(text, x, y); return; }
  const w = c.measureText(text).width, left = align === 'left' ? x : x - w / 2;
  c.fillStyle = '#0b1a18cc'; c.fillRect(left - 4, y - 10, w + 8, 20); c.fillStyle = color; c.fillText(text, x, y);
}
function arrow(c: CanvasRenderingContext2D, x: number, y: number, a: number, color: string, k = 1, what = '') {
  if (table) { table.movers.push({ what, at: [x / size[0], y / size[1]], turn: a, color }); return; }
  c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); c.fillStyle = color; c.strokeStyle = '#0b1a18'; c.lineWidth = 2;
  c.beginPath(); c.moveTo(0, -12); c.lineTo(8, 9); c.lineTo(-8, 9); c.closePath(); c.stroke(); c.fill(); c.restore();
}

/** Where the other side is now, and where it is heading. */
export function drawPlan(canvas: HTMLCanvasElement, groups: { name: string; from: Spot; to: Spot }[], /** The way of our own aircraft. */ ours?: { name: string; from: Spot; to: Spot; end: string }) {
  const { c, at } = start(canvas, [{ x: 0, z: 0 }, ...(ours ? [ours.from, ours.to] : []), ...groups.flatMap(g => [g.from, g.to])]);
  if (ours) {
    const [x, y] = at(ours.from), [tx, ty] = at(ours.to), blue = '#7cc4ff';
    c.strokeStyle = blue; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(tx, ty); c.stroke();
    c.fillStyle = blue; c.beginPath(); c.arc(tx, ty, 7, 0, 7); c.fill();
    arrow(c, x, y, Math.atan2(tx - x, -(ty - y)), blue, 1.3, ours.name);
    label(c, ours.name, Math.max(x, 60), y + 26, blue, 'center', [x, y]); label(c, ours.end, tx, ty + 24, blue, 'center', [tx, ty]);
  }
  for (const g of groups) {
    const [x, y] = at(g.from), [tx, ty] = at(g.to), a = Math.atan2(tx - x, -(ty - y));
    c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(x, y); c.lineTo(tx - Math.sin(a) * 24, ty + Math.cos(a) * 24); c.stroke(); c.setLineDash([]);
    arrow(c, x, y, a, '#ff6a4d', 1.3, g.name);
    label(c, g.name, Math.min(Math.max(x, 60), canvas.width / FINE - 70), y + (y > canvas.height / FINE - 60 ? -26 : 26), '#ff9a84', 'center', [x, y]);
  }
}

/** Fixed targets, with a ring showing how far the air defence reaches. */
export function drawTargets(canvas: HTMLCanvasElement, targets: { name: string; at: Spot; main: boolean }[], ring: { at: Spot; range: number; name?: string }, /** Something long to protect. */ cable?: { from: Spot; to: Spot; name: string }, /** The way the targets drive. */ road?: Spot[], /** A way in that hills hide. */ lane?: Spot[] | null) {
  const r = ring.range, { c, at } = start(canvas, [{ x: 0, z: 0 }, ...targets.map(t => t.at), ...lane ?? [], { x: ring.at.x - r, z: ring.at.z - r }, { x: ring.at.x + r, z: ring.at.z + r }]);
  const [x, y] = at(ring.at), [edge] = at({ x: ring.at.x + r, z: ring.at.z });
  if (!cable && ring.name !== 'SEARCH AREA') dome(x, y, edge - x);
  if (cable) { const a = at(cable.from), b = at(cable.to); c.strokeStyle = '#7cc4ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); label(c, cable.name, x, y + 20, '#7cc4ff'); }
  if (road) { c.strokeStyle = '#ffb84d'; c.lineWidth = 4; c.beginPath(); road.forEach((p, i) => { if (i) c.lineTo(...at(p)); else c.moveTo(...at(p)); }); c.stroke(); }
  c.fillStyle = '#ff6a4d22'; c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.arc(x, y, edge - x, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
  label(c, ring.name ?? 'MISSILE RANGE', x, lane ? y + (edge - x) + 16 : y - (edge - x) + 18, '#ff9a84', 'center', [x, y + (lane ? edge - x : x - edge)]);
  if (lane) {
    c.strokeStyle = '#7cc4ff'; c.lineWidth = 3; c.beginPath(); lane.forEach((p, i) => { if (i) c.lineTo(...at(p)); else c.moveTo(...at(p)); }); c.stroke();
    const [lx, ly] = at(lane[Math.floor(lane.length / 2)]); label(c, 'HIDDEN VALLEY', Math.min(Math.max(lx, 70), canvas.width / FINE - 70), ly - 18, '#7cc4ff', 'center', [lx, ly]);
  }
  for (const t of targets) {
    const [tx, ty] = at(t.at);
    c.fillStyle = t.main ? '#ff6a4d' : '#ffb84d'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.fillRect(tx - 8, ty - 8, 16, 16); c.strokeRect(tx - 8, ty - 8, 16, 16);
    // Two targets close together get their names on opposite sides.
    const above = targets.some(o => o !== t && at(o.at)[1] > ty && Math.hypot(at(o.at)[0] - tx, at(o.at)[1] - ty) < 60);
    label(c, t.name, tx, ty + (above ? -24 : 24), t.main ? '#ff9a84' : '#ffb84d', 'center', [tx, ty]);
  }
}

/** A raid across the border: each radar with its reach, and what is known of the target. */
export function drawRaid(canvas: HTMLCanvasElement, o: { target: { name: string; at: Spot; /** It is somewhere in a circle this wide. */ reach?: number; ours?: boolean }; radars: Spot[]; range: number; /** A line it moves along, and where that ends. */ road?: { way: Spot[]; end: string; /** It is a way of our own. */ ours?: boolean } }) {
  const r = o.range, { c, at } = start(canvas, [{ x: 0, z: 0 }, o.target.at, ...(o.target.reach ? [-1, 1].map(q => ({ x: o.target.at.x + q * o.target.reach!, z: o.target.at.z + q * o.target.reach! })) : []), ...o.road?.way ?? [], ...o.radars.flatMap(p => [{ x: p.x - r, z: p.z - r }, { x: p.x + r, z: p.z + r }])]);
  for (const p of o.radars) {
    const [x, y] = at(p), [edge] = at({ x: p.x + r, z: p.z }); dome(x, y, edge - x);
    c.fillStyle = '#ff6a4d18'; c.strokeStyle = '#ff6a4d'; c.lineWidth = 2; c.setLineDash([8, 7]); c.beginPath(); c.arc(x, y, edge - x, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ff6a4d'; c.beginPath(); c.moveTo(x, y - 7); c.lineTo(x + 7, y + 6); c.lineTo(x - 7, y + 6); c.fill();
  }
  // Names stand outside the rings, where nothing covers them.
  const low = o.radars.map(p => at({ x: p.x, z: p.z + r })).sort((a, b) => b[1] - a[1])[0];
  if (low) label(c, 'MISSILE RANGE', low[0], low[1] + 16, '#ff9a84', 'center', low);
  if (o.road) {
    const hue = o.road.ours ? '#7cc4ff' : '#ffb84d'; c.strokeStyle = hue; c.lineWidth = 4; c.beginPath(); o.road.way.forEach((p, i) => { if (i) c.lineTo(...at(p)); else c.moveTo(...at(p)); }); c.stroke();
    const [x, y] = at(o.road.way[o.road.way.length - 1]); c.fillStyle = hue; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); if (o.road.end) label(c, o.road.end, x - 14 - c.measureText(o.road.end).width / 2 - 8, y, hue, 'center', [x, y]);
  }
  const [x, y] = at(o.target.at), wide = o.target.reach ? Math.max(9, at({ x: o.target.at.x + o.target.reach, z: 0 })[0] - x) : 8;
  c.strokeStyle = c.fillStyle = o.target.ours ? '#7cc4ff' : '#ffffff'; c.lineWidth = 3;
  if (o.target.reach) { c.fillStyle = '#ffffff2a'; c.beginPath(); c.arc(x, y, wide, 0, 7); c.fill(); c.stroke(); } else c.fillRect(x - 8, y - 8, 16, 16);
  c.font = 'bold 15px Menlo, Consolas, monospace';
  label(c, o.target.name, Math.min(x + wide + 10, canvas.width / FINE - c.measureText(o.target.name).width - 8), y, o.target.ours ? '#7cc4ff' : '#ffffff', 'left', [x, y]);
  sides(c, at);
}
/** Pieces of railway with a break at each end, and something on one of them that nobody has found yet. The circle: where it may have been seen. */
export function drawStretch(canvas: HTMLCanvasElement, ways: Spot[][], seen: { at: Spot; reach: number } | null) {
  const { c, at } = start(canvas, [{ x: 0, z: 0 }, ...ways.flat(), ...(seen ? [-1, 1].map(q => ({ x: seen.at.x + q * seen.reach, z: seen.at.z + q * seen.reach })) : [])]), hue = '#ffb84d', long = [...ways].sort((a, b) => b.length - a.length)[0], ends = ways.flatMap(w => [w[0], w[w.length - 1]]);
  c.strokeStyle = hue; c.lineWidth = 5; c.lineJoin = 'round';
  for (const way of ways) { c.beginPath(); way.forEach((p, i) => { if (i) c.lineTo(...at(p)); else c.moveTo(...at(p)); }); c.stroke(); }
  c.font = 'bold 15px Menlo, Consolas, monospace';
  // A cross where the rails are broken. Its name is written once where two of them lie close together.
  const named: [number, number][] = [];
  for (const p of ends) {
    const [x, y] = at(p); c.strokeStyle = '#ff6a4d'; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 8, y - 8); c.lineTo(x + 8, y + 8); c.moveTo(x + 8, y - 8); c.lineTo(x - 8, y + 8); c.stroke();
    if (named.some(q => Math.hypot(q[0] - x, q[1] - y) < 70)) continue;
    named.push([x, y]); label(c, 'BREAK', x - 14 - c.measureText('BREAK').width / 2 - 8, y, '#ff9a84', 'center', [x, y]);
  }
  if (seen) {
    const [x, y] = at(seen.at), r = at({ x: seen.at.x + seen.reach, z: seen.at.z })[0] - x;
    c.strokeStyle = '#ffffff'; c.fillStyle = '#ffffff2a'; c.lineWidth = 3; c.setLineDash([8, 7]); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
    label(c, 'TRAIN SEEN HERE?', Math.min(x + r + 10, canvas.width / FINE - c.measureText('TRAIN SEEN HERE?').width - 8), y, '#ffffff', 'left', [x, y]);
  }
  const [x, y] = at(long[long.length >> 1]);
  label(c, 'RAILWAY', Math.min(x + 18, canvas.width / FINE - c.measureText('RAILWAY').width - 8), y, hue, 'left', [x, y]);
  sides(c, at);
}
/** Whether the way from home to a place crosses the border: an odd number of times means it is on the other side. */
export function across(p: Spot, lines = frontier) {
  let n = 0;
  for (const f of lines) for (let i = 0; i + 3 < f.length; i += 2) {
    const [ax, az, bx, bz] = [f[i], f[i + 1], f[i + 2], f[i + 3]], side = (x: number, z: number) => p.x * z - p.z * x > 0, beside = (x: number, z: number) => (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0;
    if (side(ax, az) !== side(bx, bz) && beside(0, 0) !== beside(p.x, p.z)) n++;
  }
  return n % 2 === 1;
}
/** Which country is which, written on the ground where there is room: wholly on the right side of the border, and clear of the signs. */
function sides(c: CanvasRenderingContext2D, at: (p: Spot) => [number, number]) {
  if (!frontier.length) return;
  const [W, H] = size, [ox, oy] = at({ x: 0, z: 0 }), k = at({ x: 1, z: 0 })[0] - ox, back = (x: number, y: number) => ({ x: (x - ox) / k, z: (y - oy) / k });
  const line = frontier.flatMap(f => Array.from({ length: f.length >> 1 }, (_, i) => at({ x: f[i * 2], z: f[i * 2 + 1] }))).filter(([x, y]) => x > -60 && y > -60 && x < W + 60 && y < H + 60), busy = (table?.signs ?? []).map(q => [q.at[0] * W, q.at[1] * H - 20]);
  c.font = 'bold 21px Menlo, Consolas, monospace'; c.textAlign = 'center'; c.fillStyle = '#fff6d8';
  for (const [name, theirs] of [['U K R A I N E', false], ['R U S S I A', true]] as const) {
    const half = c.measureText(name).width / 2 + 8, off = (x: number, y: number) => ([px, py]: number[]) => Math.hypot(Math.max(0, Math.abs(px - x) - half), Math.max(0, Math.abs(py - y) - 14));
    let best = 0, to: [number, number] | null = null;
    for (let y = 50; y < H - 60; y += 14) for (let x = half + 8; x < W - half - 8; x += 14) {
      if ([-half, 0, half].some(q => across(back(x + q, y)) !== theirs)) continue;
      const edge = Math.min(60, ...line.map(off(x, y))), room = Math.min(70, ...busy.map(off(x, y)));
      if (edge < 8 || room < 12) continue;
      const score = 1000 + edge + room - Math.hypot(x - W / 2, y - H / 2) * 0.25 - Math.min(...line.map(off(x, y))) * 0.2;
      if (score > best) { best = score; to = [x, y]; }
    }
    if (to) c.fillText(name, ...to);
  }
}

/** Our troops and the way they want to go, the lines dug in across it, and how far each radar shoots. */
export function drawAdvance(canvas: HTMLCanvasElement, o: { from: Spot; to: Spot; lines: { a: Spot; b: Spot }[]; radars: Spot[]; range: number }) {
  const r = o.range, { c, at } = start(canvas, [{ x: 0, z: 0 }, o.from, o.to, ...o.radars.flatMap(p => [{ x: p.x - r, z: p.z - r }, { x: p.x + r, z: p.z + r }])]), blue = '#7cc4ff';
  for (const p of o.radars) {
    const [x, y] = at(p), [edge] = at({ x: p.x + r, z: p.z }); dome(x, y, edge - x);
    c.fillStyle = '#ff6a4d18'; c.strokeStyle = '#ff6a4d'; c.lineWidth = 2; c.setLineDash([8, 7]); c.beginPath(); c.arc(x, y, edge - x, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ff6a4d'; c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 8, y + 7); c.lineTo(x - 8, y + 7); c.fill();
  }
  const low = o.radars.map(p => at({ x: p.x, z: p.z - r })).sort((a, b) => a[1] - b[1])[0];
  if (low) label(c, 'MISSILE RANGE', low[0], Math.max(14, low[1] - 14), '#ff9a84', 'center', low);
  const [fx, fy] = at(o.from), [tx, ty] = at(o.to), a = Math.atan2(tx - fx, -(ty - fy));
  c.strokeStyle = blue; c.lineWidth = 4; c.beginPath(); c.moveTo(fx, fy); c.lineTo(tx, ty); c.stroke(); arrow(c, tx, ty, a, blue, 1.1);
  c.strokeStyle = '#ff6a4d'; c.lineWidth = 4;
  for (const l of o.lines) { c.beginPath(); c.moveTo(...at(l.a)); c.lineTo(...at(l.b)); c.stroke(); }
  c.fillStyle = blue; c.fillRect(fx - 7, fy - 7, 14, 14);
  label(c, 'OUR TROOPS', fx, fy + (ty > fy ? -24 : 24), blue, 'center', [fx, fy]);
  sides(c, at);
}

/** Two groups that meet and attack together: both ways in, the meeting point, and how far each radar shoots. */
export function drawJoint(canvas: HTMLCanvasElement, o: { from: Spot; meet: Spot; site: Spot; radars: Spot[]; range: number; /** What the others fly, and what the target is called. */ names: [others: string, site: string]; /** Another target, for the others. */ second?: { at: Spot; name: string } }) {
  const r = o.range, { c, at } = start(canvas, [{ x: 0, z: 0 }, o.meet, o.site, ...(o.second ? [o.second.at] : []), ...o.radars.flatMap(p => [{ x: p.x - r, z: p.z - r }, { x: p.x + r, z: p.z + r }])]), blue = '#7cc4ff';
  for (const p of o.radars) {
    const [x, y] = at(p), [edge] = at({ x: p.x + r, z: p.z }); dome(x, y, edge - x);
    c.fillStyle = '#ff6a4d18'; c.strokeStyle = '#ff6a4d'; c.lineWidth = 2; c.setLineDash([8, 7]); c.beginPath(); c.arc(x, y, edge - x, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
    c.fillStyle = '#ff6a4d'; c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 8, y + 7); c.lineTo(x - 8, y + 7); c.fill();
  }
  const line = (a: Spot, b: Spot, color: string, dash: number[] = []) => { c.strokeStyle = color; c.lineWidth = 3; c.setLineDash(dash); c.beginPath(); c.moveTo(...at(a)); c.lineTo(...at(b)); c.stroke(); c.setLineDash([]); };
  line({ x: 0, z: 0 }, o.meet, '#ffffff'); if (o.names[0]) line(o.from, o.meet, blue); if (o.second) line(o.names[0] ? o.meet : o.site, o.second.at, blue, [10, 8]); line(o.meet, o.site, '#ffffff', [10, 8]);
  const [mx, my] = at(o.meet), [fx, fy] = at(o.from), a = Math.atan2(mx - fx, -(my - fy));
  if (o.names[0]) { arrow(c, mx - Math.sin(a) * 46, my + Math.cos(a) * 46, a, blue, 1.2, o.names[0]); label(c, o.names[0], mx - Math.sin(a) * 76, my + Math.cos(a) * 76, blue, 'center', [mx - Math.sin(a) * 46, my + Math.cos(a) * 46]); }
  c.fillStyle = '#8ff0c4'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.beginPath(); c.arc(mx, my, 9, 0, 7); c.fill(); c.stroke(); label(c, 'MEET', mx, my - 24, '#8ff0c4', 'center', [mx, my]);
  const [x, y] = at(o.site); c.fillStyle = '#ffb84d'; c.fillRect(x - 8, y - 8, 16, 16); c.strokeRect(x - 8, y - 8, 16, 16); label(c, o.names[1], x, y + 24, '#ffb84d', 'center', [x, y]);
  if (o.second) { const [p, q] = at(o.second.at); c.fillStyle = '#ffb84d'; c.strokeStyle = '#0b1a18'; c.fillRect(p - 8, q - 8, 16, 16); c.strokeRect(p - 8, q - 8, 16, 16); label(c, o.second.name, p, q + 24, blue, 'center', [p, q]); }
  sides(c, at);
}

/** Bombers with glide bombs: the way they come, the line where they drop, whom they aim at, and where you meet the others, if anybody comes. */
export function drawGlide(canvas: HTMLCanvasElement, o: { from: Spot; goal: Spot; line: number; meet: Spot | null; way: Spot; /** The bombers, the friends, and what they aim at. */ names: [string, string, string]; /** What happens at the line. */ act: string; /** Something else they aim at. */ also?: { at: Spot; name: string } }) {
  const d = Math.hypot(o.from.x - o.goal.x, o.from.z - o.goal.z), u = { x: (o.from.x - o.goal.x) / d, z: (o.from.z - o.goal.z) / d }, on = (m: number) => ({ x: o.goal.x + u.x * m, z: o.goal.z + u.z * m });
  const far = on(o.line * 1.45), { c, at } = start(canvas, [{ x: 0, z: 0 }, o.goal, far, ...(o.also ? [o.also.at] : [])]), [gx, gy] = at(o.goal), [fx, fy] = at(far), [lx, ly] = at(on(o.line)), a = Math.atan2(lx - fx, -(ly - fy)), blue = '#7cc4ff', wide = Math.hypot(lx - gx, ly - gy), mid = Math.atan2(ly - gy, lx - gx);
  c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(fx, fy); c.lineTo(lx, ly); c.stroke();
  c.setLineDash([]); c.beginPath(); c.arc(gx, gy, wide, mid - 0.45, mid + 0.45); c.stroke();
  arrow(c, fx, fy, a, '#ff6a4d', 1.3, o.names[0]); label(c, o.names[0], fx, fy + 28, '#ff9a84', 'center', [fx, fy]);
  label(c, o.act, gx + Math.cos(mid + 0.45) * wide - 20, gy + Math.sin(mid + 0.45) * wide + 16, '#ff9a84');
  if (o.meet) {
  const [mx, my] = at(o.meet), b = Math.atan2(o.way.x, -o.way.z);
  c.strokeStyle = '#ffffff'; c.beginPath(); c.moveTo(...at({ x: 0, z: 0 })); c.lineTo(mx, my); c.stroke();
  arrow(c, mx - Math.sin(b) * 40, my + Math.cos(b) * 40, b, blue, 1.2, o.names[1]); label(c, o.names[1], mx - Math.sin(b) * 92, my + Math.cos(b) * 92, blue, 'center', [mx - Math.sin(b) * 40, my + Math.cos(b) * 40]);
  c.fillStyle = '#8ff0c4'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.beginPath(); c.arc(mx, my, 9, 0, 7); c.fill(); c.stroke(); label(c, 'MEET', mx, my - 24, '#8ff0c4', 'center', [mx, my]);
  }
  if (o.also) { const [x, y] = at(o.also.at); c.fillStyle = blue; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.fillRect(x - 8, y - 8, 16, 16); c.strokeRect(x - 8, y - 8, 16, 16); label(c, o.also.name, x, y - 24, blue, 'center', [x, y]); }
  c.fillStyle = blue; c.fillRect(gx - 8, gy - 8, 16, 16); c.strokeRect(gx - 8, gy - 8, 16, 16); label(c, o.names[2], gx, gy + 24, blue, 'center', [gx, gy]);
  sides(c, at);
}

/** A large battle: who holds the left, the middle, the right and the coast, where you meet, and where the bombers come from. */
export function drawFlanks(canvas: HTMLCanvasElement, o: { line: number; meet: Spot; coast: readonly [Spot, Spot]; /** Directions the waves come from, the first one first. */ waves: Spot[]; ways: { name: string; what: string; to: Spot }[]; guard: string }) {
  const home = { x: 0, z: 0 }, far = o.waves.map(w => ({ x: w.x * o.line * 1.4, z: w.z * o.line * 1.4 })), { c, at } = start(canvas, [home, ...far, ...o.ways.map(w => w.to), ...o.coast]), blue = '#7cc4ff', red = '#ff6a4d', [hx, hy] = at(home);
  // The launch line, across everything they can come from
  const turns = o.waves.map(w => Math.atan2(w.z, w.x)), first = turns[0], off = turns.map(a => Math.atan2(Math.sin(a - first), Math.cos(a - first))), wide = at({ x: o.line, z: 0 })[0] - hx, from = first + Math.min(...off) - 0.3, to = first + Math.max(...off) + 0.3;
  c.strokeStyle = red; c.lineWidth = 3; c.beginPath(); c.arc(hx, hy, wide, from, to); c.stroke();
  far.forEach((p, i) => {
    const w = o.waves[i], [x, y] = at(p), [lx, ly] = at({ x: w.x * o.line, z: w.z * o.line }), a = Math.atan2(lx - x, -(ly - y));
    c.strokeStyle = red; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(x, y); c.lineTo(lx, ly); c.stroke(); c.setLineDash([]);
    arrow(c, x, y, a, red, 1.3, 'TU-95s'); label(c, o.waves.length > 1 ? `WAVE ${i + 1}` : 'BOMBERS', x, y - 26, '#ff9a84', 'center', [x, y]);
  });
  label(c, 'THEY LAUNCH HERE', hx + Math.cos(to) * wide, hy + Math.sin(to) * wide + 14, '#ff9a84');
  // Broad arrows for whoever goes out
  for (const w of o.ways) {
    const [x, y] = at(w.to), a = Math.atan2(x - hx, -(y - hy)), s = Math.sin(a), k = -Math.cos(a), yours = w.what === 'JAS-39', hue = yours ? '#ffffff' : blue, back = Math.hypot(x - hx, y - hy), on = (out: number, side: number): [number, number] => [hx + s * out - k * side, hy + k * out + s * side];
    c.fillStyle = `${hue}66`; c.strokeStyle = hue; c.lineWidth = 2; c.beginPath();
    c.moveTo(...on(back * 0.3, -5)); c.lineTo(...on(back - 22, -8)); c.lineTo(...on(back - 22, -17)); c.lineTo(...on(back, 0)); c.lineTo(...on(back - 22, 17)); c.lineTo(...on(back - 22, 8)); c.lineTo(...on(back * 0.3, 5)); c.closePath(); c.fill(); c.stroke();
    const [px, py] = on(back * 0.62, 0);
    if (table) arrow(c, px, py, a, hue, 1.2, w.what);
    label(c, w.name, Math.min(Math.max(x, 70), size[0] - 70), y - 16, hue, 'center', table ? [px, py] : [x, y]);
  }
  // Whoever stays at the coast
  const [p, q] = o.coast.map(at);
  c.strokeStyle = blue; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.moveTo(...p); c.lineTo(...q); c.stroke(); c.lineCap = 'butt';
  label(c, o.guard, q[0], q[1] + 20, blue, 'center', q);
  const [mx, my] = at(o.meet); c.fillStyle = '#8ff0c4'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.beginPath(); c.arc(mx, my, 9, 0, 7); c.fill(); c.stroke(); label(c, 'MEET', mx, my + 22, '#8ff0c4', 'center', [mx, my]);
}

/** Positions of our troops, and an attack that can come from anywhere beyond them. */
export function drawPosts(canvas: HTMLCanvasElement, posts: { name: string; at: Spot }[]) {
  const mid = { x: posts.reduce((n, p) => n + p.at.x, 0) / posts.length, z: posts.reduce((n, p) => n + p.at.z, 0) / posts.length }, far = [15, 45, 75].map(a => a * Math.PI / 180);
  const out = (a: number, d: number) => ({ x: mid.x + Math.sin(a) * d, z: mid.z - Math.cos(a) * d }), { c, at } = start(canvas, [{ x: 0, z: 0 }, ...posts.map(p => p.at), ...far.map(a => out(a, 46000))]);
  // Faint, broken arrows: nobody knows which it will be.
  c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([8, 9]);
  for (const a of far) { const [x0, y0] = at(out(a, 42000)), [x1, y1] = at(out(a, 22000)), w = Math.atan2(y1 - y0, x1 - x0); c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); for (const e of [-0.45, 0.45]) { c.moveTo(x1, y1); c.lineTo(x1 - Math.cos(w + e) * 16, y1 - Math.sin(w + e) * 16); } c.stroke(); }
  c.setLineDash([]);
  const [tx, ty] = at(out(far[1], 45000)); label(c, 'FROM WHERE?', tx, ty - 14, '#ff9a84', 'center', [tx, ty]);
  for (const p of posts) { const [x, y] = at(p.at); c.fillStyle = '#7cc4ff'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.fillRect(x - 7, y - 7, 14, 14); c.strokeRect(x - 7, y - 7, 14, 14); label(c, p.name, x, y + 22, '#7cc4ff', 'center', [x, y]); }
}

/** The ways somebody may come through, as broad bands, with a place to watch each of them, and what they are after. */
export function drawWays(canvas: HTMLCanvasElement, ways: { name: string; at: Spot; line: Spot[] }[], goal: { name: string; at: Spot }) {
  const { c, at } = start(canvas, [{ x: 0, z: 0 }, goal.at, ...ways.flatMap(w => w.line)]), [gx, gy] = at(goal.at);
  c.lineCap = 'round';
  for (const [width, color] of [[16, '#ff6a4d55'], [3, '#ff6a4d']] as const) for (const w of ways) { c.strokeStyle = color; c.lineWidth = width; c.setLineDash(width > 3 ? [] : [10, 9]); c.beginPath(); w.line.forEach((p, i) => { if (i) c.lineTo(...at(p)); else c.moveTo(...at(p)); }); c.stroke(); }
  c.setLineDash([]); c.lineCap = 'butt';
  for (const w of ways) { const [x, y] = at(w.line[0]), [nx, ny] = at(w.line[2] ?? w.line[1]); arrow(c, x, y, Math.atan2(nx - x, y - ny), '#ff6a4d', 1.3, 'SU-57'); }
  for (const w of ways) { const [x, y] = at(w.at); c.fillStyle = '#8ff0c4'; c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill(); label(c, w.name, x, y - 18, '#8ff0c4', 'center', [x, y]); }
  c.fillStyle = '#7cc4ff'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.fillRect(gx - 8, gy - 8, 16, 16); c.strokeRect(gx - 8, gy - 8, 16, 16); label(c, goal.name, gx, gy + 24, '#7cc4ff', 'center', [gx, gy]);
}

/** One of our own aircraft that circles over a place. */
export function drawPost(canvas: HTMLCanvasElement, o: { name: string; at: Spot; reach: number; what: string }) {
  const r = o.reach * 1.4, { c, at } = start(canvas, [{ x: 0, z: 0 }, { x: o.at.x - r, z: o.at.z - r }, { x: o.at.x + r, z: o.at.z + r }]), blue = '#7cc4ff';
  const [x, y] = at(o.at), [edge] = at({ x: o.at.x + o.reach, z: o.at.z }), wide = edge - x;
  c.fillStyle = `${blue}22`; c.strokeStyle = blue; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.arc(x, y, wide, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
  const a = Math.PI / 4, px = x + Math.cos(a) * wide, py = y + Math.sin(a) * wide;
  arrow(c, px, py, a + Math.PI, blue, 1.3, o.name);
  label(c, o.name, px, py + 26, blue, 'center', [px, py]); label(c, o.what, x, y - wide - 14, blue, 'center', [x, y - wide]);
}

/** Where something was heard: it is somewhere inside each circle. */
export function drawHeard(canvas: HTMLCanvasElement, circles: { name: string; at: Spot; reach: number; /** How far it can shoot. */ range?: number }[], /** Something of ours to protect, in place of the power station. */ ship?: { name: string; at: Spot }) {
  const { c, at } = start(canvas, [{ x: 0, z: 0 }, ship?.at ?? STATION, ...circles.flatMap(o => { const r = o.range ?? o.reach; return [{ x: o.at.x - r, z: o.at.z - r }, { x: o.at.x + r, z: o.at.z + r }]; })]);
  for (const o of circles) if (o.range) { const [x, y] = at(o.at), [edge] = at({ x: o.at.x + o.range, z: o.at.z }); dome(x, y, edge - x); c.fillStyle = '#ff6a4d14'; c.strokeStyle = '#ff6a4d88'; c.lineWidth = 2; c.setLineDash([4, 7]); c.beginPath(); c.arc(x, y, edge - x, 0, 7); c.fill(); c.stroke(); c.setLineDash([]); }
  for (const o of circles) {
    const [x, y] = at(o.at), [edge] = at({ x: o.at.x + o.reach, z: o.at.z }), r = Math.max(8, edge - x);
    c.fillStyle = '#ff6a4d33'; c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
    label(c, o.name, Math.min(Math.max(x, 60), canvas.width / FINE - 70), y + r + (y + r > canvas.height / FINE - 50 ? -r * 2 - 16 : 18), '#ff9a84', 'center', [x, y]);
  }
  if (ship) { const [x, y] = at(ship.at); c.fillStyle = '#7cc4ff'; c.strokeStyle = '#0b1a18'; c.lineWidth = 2; c.fillRect(x - 8, y - 8, 16, 16); c.strokeRect(x - 8, y - 8, 16, 16); label(c, ship.name, x, y - 24, '#7cc4ff', 'center', [x, y]); }
}

/** A threat on the campaign's situation table: what stands or flies there, if anything. */
export interface Threatened extends Spot { name: string; color: string; piece?: 'launcher' | 'radar'; flies?: string }
/** The campaign's situation: our places, the raids and where they are heading, and the threats, in this order as the last signs. */
export function drawFront(canvas: HTMLCanvasElement, spots: Threatened[], raids: (Spot & { /** Heard somewhere in a circle this wide, not seen. */ reach?: number })[], /** A strip of land to free: where the troops stand, and its two edges. */ strip?: { now: Spot[]; far: Spot[]; near: Spot[] }) {
  const goal = region.station ? STATION : { x: 0, z: 0 }, { c, at } = start(canvas, [{ x: 0, z: 0 }, goal, ...spots, ...raids, ...(strip ? [...strip.far, ...strip.near] : [])]), [sx, sy] = at(goal);
  if (strip) {
    const line = (l: Spot[], on = false) => l.forEach((p, i) => { if (i || on) c.lineTo(...at(p)); else c.moveTo(...at(p)); });
    for (const [a, b, color] of [[strip.near, strip.now, '#3f7fd05c'], [strip.now, strip.far, '#ff5a3c5c']] as const) { c.fillStyle = color; c.beginPath(); line(a); line([...b].reverse(), true); c.closePath(); c.fill(); }
    c.strokeStyle = '#ff6a4d'; c.lineWidth = 5; c.beginPath(); line(strip.now); c.stroke();
  }
  c.strokeStyle = '#ff6a4d'; c.lineWidth = 3; c.setLineDash([10, 8]);
  for (const r of raids) { const [x, y] = at(r), a = Math.atan2(sx - x, y - sy); c.beginPath(); c.moveTo(x, y); c.lineTo(sx - Math.sin(a) * 22, sy + Math.cos(a) * 22); c.stroke(); }
  c.setLineDash([]);
  for (const r of raids) {
    const [x, y] = at(r);
    if (!r.reach) { arrow(c, x, y, Math.atan2(sx - x, y - sy), '#ff6a4d', 1.2, 'GROUP'); continue; }
    c.fillStyle = '#ff6a4d33'; c.setLineDash([6, 5]); c.beginPath(); c.arc(x, y, Math.max(11, at({ x: r.x + r.reach, z: r.z })[0] - x), 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
  }
  for (const s of spots) {
    const [x, y] = at(s), [hx, hy] = at({ x: 0, z: 0 });
    if (s.flies) arrow(c, x, y, Math.atan2(hx - x, y - hy), '#ff6a4d', 1.2, s.flies);
    if (table) table.signs.push({ text: s.name, color: s.color, at: [x / size[0], y / size[1]], piece: s.piece }); else label(c, s.name, x, y + 24, s.color);
  }
}

/** Everyone's track up to a moment, with numbered events along yours. */
/** The whole flight for the table: every track, and a numbered sign where something happened. Things that happened one after another in the same place share a sign. */
export function drawTracks(canvas: HTMLCanvasElement, all: Path[], events: LogEntry[]) {
  // Bombers come from far beyond the surveyed ground. Showing that would leave little room for the fight itself.
  const end = MAP_KM * 500, paths = all.map(p => p.who === 'you' ? p : { ...p, points: p.points.filter(q => Math.abs(q.x) < end && Math.abs(q.z) < end) });
  const { at } = start(canvas, [{ x: 0, z: 0 }, ...paths.flatMap(p => p.points)]);
  if (!table) return;
  const on = (p: Spot): [number, number] => { const [x, y] = at(p); return [x / size[0], y / size[1]]; };
  table.tracks = paths.map(p => ({ who: p.who, craft: p.craft, nation: p.nation, color: COLORS[p.who], points: p.points.map(q => ({ at: on(q), high: q.y, time: q.time })) }));
  let last: { at: [number, number]; from: number } | null = null;
  events.forEach((e, i) => {
    const spot = on(e.pos), sign = table!.signs.at(-1)!;
    if (last && Math.hypot(spot[0] - last.at[0], spot[1] - last.at[1]) < 0.035) { sign.text = `${last.from}-${i + 1}`; return; }
    last = { at: spot, from: i + 1 };
    table!.signs.push({ text: String(i + 1), color: '#8ff0c4', at: spot, high: e.pos.y, time: e.time });
  });
}
/** Whose tracks are whose, for the words beside the table. */
export function trackNames(paths: Path[]) {
  const names: Record<Path['who'], string> = { you: 'You', wing: paths.filter(p => p.who === 'wing' && p.points.length).length > 1 ? 'Two and Three' : 'Two', bomber: 'Bombers', fighter: 'Fighters', drone: 'Drones', decoy: 'Decoys', jet: 'Jet drones', cruise: 'Cruise missiles', glide: 'Glide bombs', ship: 'Ships', sub: 'Submarine', boat: 'Drone boats', vehicle: 'Vehicles', convoy: 'Under your protection', friend: 'Friends' };
  const seen = new Map<string, string[]>();
  for (const p of paths) if (p.points.length) { const l = seen.get(COLORS[p.who]) ?? []; if (!l.includes(names[p.who])) l.push(names[p.who]); seen.set(COLORS[p.who], l); }
  return [...seen].map(([color, l]) => ({ color, text: l.join(', ') }));
}
