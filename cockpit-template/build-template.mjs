// Rebuilds the template SVGs from cockpit-layout.json: node build-template.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const L = JSON.parse(readFileSync(new URL('cockpit-layout.json', import.meta.url)));
const [W, H] = L.size, w = L.warningLamps, s = L.safeArea;
const lamps = w.positions?.map(([x, y]) => ({ x, y }))
  ?? Array.from({ length: w.count }, (_, i) => ({ x: w.x + i * (w.w + w.gap), y: w.y }));
const sides = Object.values(L.sides ?? {}), zoneY = L.display.path.match(/\d+/g).map(Number)[1];
const svg = b => `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica, Arial, sans-serif">${b}</svg>\n`;
const save = (n, b) => writeFileSync(new URL(n, import.meta.url), svg(b));
// Panel with real holes: canopy and display are cut out by the even-odd rule.
const panel = f => `<path fill="${f}" fill-rule="evenodd" d="M0,0H${W}V${H}H0Z ${L.canopy.path} ${L.display.path} ${sides.map(([x, y, w, h]) => `M${x},${y}h${w}v${h}h${-w}Z`).join(' ')}"/>`;
const lampRects = a => lamps.map(p => `<rect x="${p.x}" y="${p.y}" width="${w.w}" height="${w.h}" rx="4" ${a}/>`).join('');
const dialRings = a => L.dials.map(d => `<circle cx="${d.center[0]}" cy="${d.center[1]}" r="${d.radius}" ${a}/>`).join('');
const t = (x, y, str, size = 22, fill = '#fff', anchor = 'middle') => `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${anchor}">${str}</text>`;

save('cockpit-blank.svg', panel('#2b2f33') + lampRects('fill="#1d2023"') + dialRings('fill="#1d2023"'));

const ticks = L.dials.map(d => [d.minAngle, 0, d.maxAngle].map(a => {
  const r = a * Math.PI / 180, [x, y] = d.center, p = k => `${x + Math.sin(r) * k},${y - Math.cos(r) * k}`;
  return `<path d="M${p(d.radius - 18)} L${p(d.radius)}" stroke="#ffc857" stroke-width="4"/>`;
}).join('') + `<path d="M${d.center[0] - 8},${d.center[1]}h16m-8,-8v16" stroke="#ffc857" stroke-width="2"/>`).join('');
save('cockpit-guide.svg',
  `<rect width="${W}" height="${H}" fill="#2b2f33"/>
  <path d="${L.canopy.path}" fill="#24566b"/><path d="${L.display.path}" fill="#1c6b57"/>
  ${L.display.zones.slice(1).map(z => `<path d="M${z.x},${zoneY}v268" stroke="#a9f0d6" stroke-width="3" stroke-dasharray="10 8"/>`).join('')}
  ${lampRects('fill="#6b3a2a" stroke="#ff9b71" stroke-width="2"')}${dialRings('fill="#4a4020" stroke="#ffc857" stroke-width="3"')}${ticks}
  <circle cx="${L.hud.center[0]}" cy="${L.hud.center[1]}" r="${L.hud.radius}" fill="none" stroke="#bfe9f7" stroke-width="3" stroke-dasharray="12 10"/>
  <path d="M${s.x},${s.y}V${s.y + s.h}M${s.x + s.w},${s.y}V${s.y + s.h}" stroke="#ff5d8f" stroke-width="3" stroke-dasharray="18 12"/>
  ${t(960, 40, 'CANOPY: leave transparent', 28)}${t(960, 262, 'Head-up display', 26)}${t(960, 294, 'drawn by the game, keep clear')}
  ${L.display.zones.map(z => t(z.x + z.w / 2, zoneY + 110, z.id.toUpperCase(), 32) + t(z.x + z.w / 2, zoneY + 143, 'leave transparent')).join('')}
  ${lamps.map((p, i) => t(p.x + w.w / 2, p.y + 23, `LAMP ${i + 1}`, 18)).join('')}
  ${L.dials.map(d => t(d.center[0], d.center[1] + 42, d.id.toUpperCase(), 20)).join('')}
  ${L.dials.length ? t(960, 965, 'Dials: paint faces,', 20) + t(960, 991, 'not needles', 20) : ''}
  ${Object.entries(L.sides ?? {}).map(([n, [x, y, w, h]]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#1c6b57"/>` + t(x + w / 2, y + 80, n.toUpperCase(), 20) + t(x + w / 2, y + 104, 'transparent', 16)).join('')}
  ${t(s.x + 14, 1050, 'Safe area: keep key parts between the pink lines', 20, '#ff9dbb', 'start')}
  ${t(120, 820, 'May be cropped', 20)}${t(1800, 820, 'May be cropped', 20)}`);
