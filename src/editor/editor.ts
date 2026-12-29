import { LAMPS, type Layout, displayPath, displayPoints, lampPositions, layout as saved } from '../cockpit/layout';

type Pair = [number, number];
const $ = <T extends Element>(id: string) => document.getElementById(id) as unknown as T;
const svg = $<SVGSVGElement>('view'), status = $<HTMLElement>('status');
const field = (id: string) => $<HTMLInputElement>(id);
const pngs = import.meta.glob<string>('../../cockpit-template/cockpit-{panel,blank}.png', { eager: true, query: '?url', import: 'default' });
const current = Object.entries(pngs).find(([p]) => p.includes('panel'))?.[1] ?? Object.values(pngs)[0];

let layout: Layout = fresh();
let imageUrl = current;
let newPanel: string | null = null;

/** Lamps get individual positions here, so each can be moved on its own. */
function fresh(): Layout {
  const l = structuredClone(saved);
  l.warningLamps.positions = lampPositions(l.warningLamps).map(p => [...p]);
  l.painted ??= { dialMarks: false, lampNames: false };
  return l;
}

interface Handle { name: string; at: Pair; move: (x: number, y: number) => void }
const polar = (c: Pair, r: number, deg: number): Pair => { const a = (deg - 90) * Math.PI / 180; return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]; };
const angle = (c: Pair, x: number, y: number) => Math.round(Math.atan2(x - c[0], c[1] - y) * 180 / Math.PI);

function handles(): Handle[] {
  const pts = displayPoints(layout.display.path);
  const corner = ['top left', 'top curve', 'top right', 'bottom right', 'bottom curve', 'bottom left'];
  const lamps = layout.warningLamps;
  return [
    ...pts.map((at, i): Handle => ({ name: `Display ${corner[i]}`, at, move: (x, y) => {
      const p = displayPoints(layout.display.path); p[i] = [x, y]; layout.display.path = displayPath(p);
    } })),
    ...layout.dials.flatMap((d): Handle[] => [
      { name: `${d.id} dial centre`, at: d.center, move: (x, y) => { d.center = [x, y]; } },
      { name: `${d.id} dial size`, at: polar(d.center, d.radius, 0), move: (x, y) => { d.radius = Math.max(20, Math.round(Math.hypot(x - d.center[0], y - d.center[1]))); } },
      { name: `${d.id} needle at empty`, at: polar(d.center, d.radius + 14, d.minAngle), move: (x, y) => { d.minAngle = Math.min(angle(d.center, x, y), d.maxAngle - 10); } },
      { name: `${d.id} needle at full`, at: polar(d.center, d.radius + 14, d.maxAngle), move: (x, y) => { d.maxAngle = Math.max(angle(d.center, x, y), d.minAngle + 10); } },
    ]),
    ...lamps.positions!.map((at, i): Handle => ({ name: `Lamp ${i + 1}, ${LAMPS[i]}`, at, move: (x, y) => { lamps.positions![i] = [x, y]; } })),
    ...Object.entries(layout.sides ?? {}).map(([n, s]): Handle => ({ name: `Side screen, ${n}`, at: [s[0], s[1]], move: (x, y) => { s[0] = x; s[1] = y; } })),
    { name: 'Head-up display centre', at: layout.hud.center, move: (x, y) => { layout.hud.center = [x, y]; } },
  ];
}

function make(tag: string, attrs: Record<string, string | number>, text = '') {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  e.textContent = text;
  return e;
}

let list: Handle[] = [];
function draw(focus = -1) {
  const l = layout.warningLamps, value = Number(field('needle').value);
  list = handles();
  svg.replaceChildren(
    make('path', { d: layout.display.path, fill: '#0b1a18' }),
    make('image', { href: imageUrl, width: 1920, height: 1080, preserveAspectRatio: 'none' }),
    make('path', { d: layout.display.path, fill: 'none', stroke: '#8ff0c4', 'stroke-width': 3 }),
    make('circle', { cx: layout.hud.center[0], cy: layout.hud.center[1], r: layout.hud.radius, fill: 'none', stroke: '#8ff0c4', 'stroke-width': 3, 'stroke-dasharray': '12 10' }),
    ...layout.dials.flatMap(d => {
      const tip = polar(d.center, d.radius - 18, d.minAngle + (d.maxAngle - d.minAngle) * value);
      return [
        make('circle', { cx: d.center[0], cy: d.center[1], r: d.radius, fill: 'none', stroke: '#8ff0c4', 'stroke-width': 3 }),
        make('line', { x1: d.center[0], y1: d.center[1], x2: tip[0], y2: tip[1], stroke: '#f0785a', 'stroke-width': 6 }),
      ];
    }),
    ...Object.values(layout.sides ?? {}).map(([x, y, width, height]) => make('rect', { x, y, width, height, fill: 'none', stroke: '#8ff0c4', 'stroke-width': 3 })),
    ...l.positions!.flatMap(([x, y], i) => [
      make('rect', { x, y, width: l.w, height: l.h, fill: '#ffb84d55', stroke: '#ffb84d', 'stroke-width': 2 }),
      make('text', { x: x + l.w / 2, y: y + l.h / 2 + 6, fill: '#fff', 'font-size': 17, 'text-anchor': 'middle' }, LAMPS[i]),
    ]),
    ...list.map((h, i) => {
      const e = make('circle', { cx: h.at[0], cy: h.at[1], r: 11, class: 'handle', tabindex: 0, role: 'button', 'aria-label': h.name, 'data-i': i });
      e.append(make('title', {}, h.name));
      return e;
    }),
  );
  if (focus >= 0) svg.querySelector<SVGElement>(`[data-i="${focus}"]`)?.focus();
}

const inside = (v: number, max: number) => Math.round(Math.min(max, Math.max(0, v)));
function moveTo(i: number, x: number, y: number) {
  list[i].move(inside(x, 1920), inside(y, 1080));
  draw(i);
  status.textContent = `${list[i].name}: ${list[i].at.map(Math.round).join(', ')}`;
}

let dragging = -1;
const indexOf = (t: EventTarget | null) => Number((t as Element | null)?.closest?.('.handle')?.getAttribute('data-i') ?? -1);
svg.addEventListener('pointerdown', e => {
  dragging = indexOf(e.target);
  if (dragging >= 0) { svg.setPointerCapture(e.pointerId); e.preventDefault(); draw(dragging); }
});
svg.addEventListener('pointermove', e => {
  if (dragging < 0) return;
  const r = svg.getBoundingClientRect();
  moveTo(dragging, (e.clientX - r.left) / r.width * 1920, (e.clientY - r.top) / r.height * 1080);
});
for (const end of ['pointerup', 'pointercancel'] as const) svg.addEventListener(end, () => { dragging = -1; });
svg.addEventListener('keydown', e => {
  const i = indexOf(e.target), by = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, Pair>)[e.key];
  if (i < 0 || !by) return;
  e.preventDefault();
  const k = e.shiftKey ? 10 : 1;
  moveTo(i, list[i].at[0] + by[0] * k, list[i].at[1] + by[1] * k);
});

/** Spot the usual export mistakes before the art reaches the game. */
async function check(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const notes: string[] = [];
  if (img.naturalWidth !== 1920 || img.naturalHeight !== 1080) notes.push(`The image is ${img.naturalWidth}x${img.naturalHeight}. It will be stretched to 1920x1080.`);
  const canvas = document.createElement('canvas');
  canvas.width = 1920; canvas.height = 1080;
  const c = canvas.getContext('2d')!;
  c.drawImage(img, 0, 0, 1920, 1080);
  const solid = (x: number, y: number) => c.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] > 20;
  const p = displayPoints(layout.display.path), mid = (a: Pair, b: Pair, t: number): Pair => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const samples = [0.2, 0.5, 0.8].map(t => mid(mid(p[0], p[2], t), mid(p[5], p[3], t), 0.5));
  if (samples.some(([x, y]) => solid(x, y))) notes.push('The display area is painted over. Make it transparent.');
  if (Object.values(layout.sides ?? {}).some(([x, y, w, h]) => solid(x + w / 2, y + h / 2))) notes.push('A side screen is painted over. Make it transparent.');
  if (solid(...layout.hud.center)) notes.push('The canopy is painted over. Make it transparent.');
  return notes.join('\n') || 'The image size and openings look right.';
}

field('file').onchange = () => {
  const file = field('file').files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async () => {
    try {
      const url = String(reader.result), notes = await check(url);
      imageUrl = newPanel = url;
      draw();
      status.textContent = notes;
    } catch { status.textContent = 'That file could not be read as an image.'; }
  };
  reader.readAsDataURL(file);
};

function syncFields() {
  field('lampW').value = String(layout.warningLamps.w);
  field('lampH').value = String(layout.warningLamps.h);
  field('marks').checked = layout.painted!.dialMarks;
  field('names').checked = layout.painted!.lampNames;
}
const size = (id: string, lo: number, hi: number, set: (v: number) => void) => {
  field(id).onchange = () => { const v = Number(field(id).value); set(Math.round(Math.min(hi, Math.max(lo, v || lo)))); syncFields(); draw(); };
};
size('lampW', 20, 400, v => { layout.warningLamps.w = v; });
size('lampH', 10, 200, v => { layout.warningLamps.h = v; });
field('marks').onchange = () => { layout.painted!.dialMarks = field('marks').checked; };
field('names').onchange = () => { layout.painted!.lampNames = field('names').checked; };
field('needle').oninput = () => draw();

$<HTMLButtonElement>('reset').onclick = () => {
  layout = fresh(); imageUrl = current; newPanel = null; field('file').value = '';
  syncFields(); draw(); status.textContent = 'Back to the last saved layout.';
};
$<HTMLButtonElement>('save').onclick = async () => {
  try {
    const res = await fetch('/__cockpit', { method: 'POST', body: JSON.stringify({ layout, panel: newPanel }) });
    // Vite reloads this page once the files change, so leave a note for afterwards.
    if (res.ok) sessionStorage.setItem('saved', '1');
    status.textContent = res.ok ? 'Saved. The game now uses this cockpit.' : `Not saved: ${await res.text()}`;
  } catch { status.textContent = 'Not saved. Is the development server running?'; }
};

syncFields();
draw();
if (sessionStorage.getItem('saved')) { sessionStorage.removeItem('saved'); status.textContent = 'Saved. The game now uses this cockpit.'; }
