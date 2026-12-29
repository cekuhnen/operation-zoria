// Paints the game's own cockpit from cockpit-layout.json: node paint-cockpit.mjs
// Writes one SVG for each view, one with only the lettering that glows at night, and the throttle lever.
// Turn them into PNG files of the same name with a clear background: 1920x1080, the lever 360x460.
// An original design with the general arrangement of a modern single-seat jet. No real panel is traced.
import { readFileSync, writeFileSync } from 'node:fs';
const L = JSON.parse(readFileSync(new URL('cockpit-layout.json', import.meta.url)));
const W = 1920, H = 1080;
const across = (id, stops, x2 = 1, y2 = 0) => `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join('')}</linearGradient>`;
const down = (id, ...stops) => across(id, stops, 0, 1);
const bow = [[0, '#0d0f11'], [.1, '#1a1e21'], [.5, '#353b40'], [.76, '#626b73'], [.86, '#4a5259'], [.93, '#1b1f22'], [1, '#0b0d0e']];
const DEFS = `<defs>
${down('hood', [0, '#3c4146'], [.2, '#24282c'], [1, '#141619'])}
${down('face', [0, '#5d656a'], [.35, '#4e565b'], [1, '#33393d'])}
${down('plate', [0, '#4b5257'], [1, '#33393d'])}
${down('sill', [0, '#4a5157'], [.14, '#2d3236'], [1, '#111315'])}
${down('rail', [0, '#98a2a9'], [.35, '#6f797f'], [1, '#434a4f'])}
${down('key', [0, '#3b4146'], [.5, '#262a2e'], [1, '#1a1d20'])}
${down('steel', [0, '#c3cacd'], [.45, '#7d868c'], [1, '#3d4348'])}
${down('red', [0, '#8d5145'], [.4, '#6e3329'], [1, '#4a1f18'])}
${down('cloth', [0, '#5f6b58'], [.5, '#4a5545'], [1, '#2f372c'])}
${down('strap', [0, '#6f6a55'], [1, '#4b4838'])}
${down('grip', [0, '#3a3f44'], [.3, '#22262a'], [1, '#0e1012'])}
${across('bowL', bow)}${across('bowR', bow.map(([o, c]) => [+(1 - o).toFixed(2), c]).reverse())}
${across('round', [[0, '#0d0f10'], [.35, '#454c52'], [.55, '#59626a'], [1, '#121416']])}
<radialGradient id="cap" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#596168"/><stop offset=".6" stop-color="#2b3034"/><stop offset="1" stop-color="#141719"/></radialGradient>
<radialGradient id="lens" cx=".5" cy=".4" r=".7"><stop offset="0" stop-color="#2e6a58"/><stop offset=".6" stop-color="#12312a"/><stop offset="1" stop-color="#070d0b"/></radialGradient>
<filter id="soft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
<filter id="wide" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="20"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="2" seed="4" result="n"/><feColorMatrix in="n" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  .42 0 0 0 -.17" result="w"/><feComposite in="w" in2="SourceAlpha" operator="in" result="g"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/></feMerge></filter>
</defs>`;
const write = (n, b, w = W, h = H) => writeFileSync(new URL(`${n}.svg`, import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${DEFS}${b}</svg>\n`);

const rect = (x, y, w, h, fill, r = 0, more = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${more}/>`;
const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
const line = (d, color, width, more = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${more}`);
const oval = (x, y, rx, ry, fill, more = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${more}/>`;
const shade = (d, a = .55, f = 'soft') => path(d, '#000', `opacity="${a}" filter="url(#${f})"`);
const shadeBox = (x, y, w, h, a = .5) => rect(x, y, w, h, '#000', 10, `opacity="${a}" filter="url(#soft)"`);

// Lettering is painted, and collected a second time for the picture that glows in the dark.
let lit = '', flip = false;
const glow = s => { lit += s('#8ff0c4'); return s('#c9d0d2'); };
const label = (x, y, text, size = 13, anchor = 'middle') => glow(c => `<text transform="translate(${x} ${y})${flip ? ' scale(-1 1)' : ''}" font-family="Helvetica, Arial, sans-serif" font-weight="700" letter-spacing="1" font-size="${size}" text-anchor="${anchor}" fill="${c}" opacity=".85">${text}</text>`);
const mark = (d, w = 2.5) => glow(c => line(d, c, w, 'opacity=".85"'));

const screw = (x, y, r = 6, turn = (x * 7 + y * 3) % 180) => oval(x, y + 1.5, r + 1.5, r + 1.5, '#15181a') + oval(x, y, r, r, 'url(#steel)') + `<g transform="rotate(${turn} ${x} ${y})">${rect(x - r * .7, y - 1, r * 1.4, 2, '#23272a')}</g>`;
const rivet = (x, y) => oval(x, y + 1, 3.4, 3.4, '#0c0e10') + oval(x, y, 2.8, 2.8, '#59626a') + oval(x - .8, y - .9, 1.2, 1.1, '#aab3b9');
/** Rivets at even steps along a line of points. */
const row = (pts, step) => { let s = '', left = step / 2; for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], n = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; left < n; left += step) s += rivet(a[0] + (b[0] - a[0]) * left / n, a[1] + (b[1] - a[1]) * left / n); left -= n; } return s; };
const curve = (a, q, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(k => u * u * a[k] + 2 * u * t * q[k] + t * t * b[k]); });
const key = (x, y, w, h, icon) => rect(x - 1, y - 1, w + 2, h + 4, '#08090a', 5) + rect(x + 1, y + 1, w - 2, h - 2, 'url(#key)', 4) + rect(x + 4, y + 2, w - 8, 2, '#7a848b', 1) + (icon ? mark(icon(x + w / 2, y + h / 2)) : '');
const ICONS = [(x, y) => `M${x - 6},${y + 4} L${x},${y - 5} L${x + 6},${y + 4}`, (x, y) => `M${x - 6},${y - 4} L${x},${y + 5} L${x + 6},${y - 4}`, (x, y) => `M${x - 6},${y} L${x + 6},${y}`, (x, y) => `M${x - 6},${y} L${x + 6},${y} M${x},${y - 6} L${x},${y + 6}`, (x, y) => `M${x - 5},${y - 5} L${x + 5},${y - 5} L${x + 5},${y + 5} L${x - 5},${y + 5} Z`, (x, y) => `M${x},${y - 6} L${x + 6},${y} L${x},${y + 6} L${x - 6},${y} Z`];
const stripes = (x, y, w, h) => { let s = ''; for (let i = -h; i < w; i += 24) s += path(`M${x + i},${y + h} L${x + i + 12},${y + h} L${x + i + 12 + h},${y} L${x + i + h},${y} Z`, '#191917'); const id = `s${Math.round(x)}_${Math.round(y)}`; return `<clipPath id="${id}">${rect(x, y, w, h, '#fff', 3)}</clipPath>` + rect(x - 2, y - 2, w + 4, h + 5, '#0c0e10', 4) + `<g clip-path="url(#${id})">${rect(x, y, w, h, '#d9a932')}${s}${rect(x, y, w, h * .25, '#fff', 0, 'opacity=".25"')}${rect(x, y + h * .75, w, h * .25, '#000', 0, 'opacity=".3"')}</g>`; };
const bezel = (x, y, w, h, t) => shadeBox(x - t - 4, y - t + 4, w + t * 2 + 8, h + t * 2 + 10, .6) + rect(x - t - 4, y - t - 4, w + t * 2 + 8, h + t * 2 + 8, '#0a0c0d', 14) + rect(x - t - 1, y - t - 1, w + t * 2 + 2, h + t * 2 + 2, '#5c656b', 12) + rect(x - t + 1, y - t + 1, w + t * 2 - 2, h + t * 2 - 2, 'url(#key)', 10) + rect(x - 6, y - 6, w + 12, h + 12, '#050606', 5);
const conduit = (d, w = 12) => line(d, '#000', w + 6, 'opacity=".45"') + line(d, '#1c2023', w) + line(d, '#495157', w * .35, `transform="translate(0 ${-w * .18})"`);
/** A knob standing on a surface seen at an angle: `k` squashes the circle, `tall` is its height. */
const knob = (x, y, r, k = 1, tall = 0, turn = 0) => {
  const a = turn * Math.PI / 180, top = y - tall;
  let s = oval(x + 3, y + 5, r + 6, (r + 6) * k, '#000', 'opacity=".5" filter="url(#soft)"') + oval(x, y, r + 4, (r + 4) * k, '#0c0e0f');
  if (tall) s += path(`M${x - r},${y} L${x - r},${top} L${x + r},${top} L${x + r},${y} A${r},${r * k} 0 0 1 ${x - r},${y} Z`, 'url(#round)');
  for (let i = 0; tall && i < 9; i++) { const c = Math.cos(Math.PI * (i + .5) / 9); s += line(`M${x + c * r},${top + 4 + r * k * Math.sin(Math.PI * (i + .5) / 9)} l0,${tall - 5}`, '#0b0d0e', 1.5); }
  return s + oval(x, top, r, r * k, 'url(#cap)', 'stroke="#6f797f" stroke-width="1.5"') + line(`M${x + Math.sin(a) * r * .2},${top - Math.cos(a) * r * .2 * k} L${x + Math.sin(a) * r * .85},${top - Math.cos(a) * r * .85 * k}`, '#e4e0d2', 4);
};
/** Little lever switch in its round collar. */
const toggle = (x, y, up = true) => oval(x, y, 11, 9, '#0b0d0e') + oval(x, y - 1, 8, 6.5, 'url(#steel)') + line(`M${x},${y - 1} L${x},${y + (up ? -20 : 14)}`, '#8b949a', 6) + line(`M${x - 1.5},${y - 1} L${x - 1.5},${y + (up ? -20 : 14)}`, '#d8dddf', 2) + oval(x, y + (up ? -20 : 14), 5, 5, '#c3cacd');

// ---- Front
const D = (() => { const n = L.display.path.match(/\d+/g).map(Number); return { x: n[0], y: n[1], w: n[4] - n[0], h: n[7] - n[1] }; })();
const [eng, hor] = [L.sides.engine, L.sides.horizon], lamps = L.warningLamps, cx = L.hud.center[0];
const both = s => s + `<g transform="matrix(-1 0 0 1 1920 0)">${s}</g>`;
let f = '';
// Side walls with their stiffening ribs, a cable run and an air outlet, below the canopy rail
f += both(path('M0,730 L214,676 L330,640 L420,1080 L0,1080 Z', 'url(#sill)')
  + [60, 128].map(x => shade(`M${x},${735 - x * .25} l12,0 l0,360 l-12,0 Z`, .4) + path(`M${x},${742 - x * .25} l9,-2 l0,360 l-9,0 Z`, '#3b4247') + path(`M${x},${742 - x * .25} l2,0 l0,360 l-2,0 Z`, '#6a747a')).join('')
  + conduit('M-10,806 Q90,790 150,800 Q196,812 200,900') + conduit('M-10,832 Q80,816 134,826 Q176,838 180,930', 8)
  + [[46, 804], [140, 803]].map(([x, y]) => rect(x - 7, y - 14, 14, 44, 'url(#plate)', 3) + rivet(x, y - 8) + rivet(x, y + 24)).join('')
  + shadeBox(14, 872, 142, 208, .6) + rect(12, 868, 144, 230, '#0b0d0e', 10) + rect(15, 871, 138, 230, 'url(#plate)', 8) + rect(20, 872, 128, 2, '#98a2a9') + screw(27, 885, 5) + screw(141, 885, 5)
  // Ball-shaped air outlet
  + oval(84, 956, 50, 50, '#0a0c0d') + oval(84, 954, 46, 46, 'url(#steel)') + oval(84, 955, 39, 39, '#0d0f10') + oval(84, 955, 36, 36, 'url(#cap)') + [-18, -6, 6, 18].map(k => line(`M${84 - Math.sqrt(900 - k * k)},${955 + k} L${84 + Math.sqrt(900 - k * k)},${955 + k}`, '#08090a', 5)).join('')
  + path('M0,730 L214,676 L214,694 L0,750 Z', 'url(#rail)') + path('M0,750 L214,694 L214,700 L0,756 Z', '#0a0c0d') + row([[0, 740], [214, 685]], 36));
f += label(84, 1034, 'AIR') + label(1836, 1034, 'AIR') + both(knob(84, 1064, 13));
// Canopy bow: outer frame, rubber seal, a rivet line and a hand grip on each post
f += both(shade('M268,0 L372,0 Q306,300 322,660 L338,716 L206,716 L206,676 Q190,320 268,0 Z', .35)
  + path('M268,0 L366,0 Q298,300 314,660 L330,700 L214,700 L214,676 Q196,320 268,0 Z', 'url(#bowL)')
  + line('M357,0 Q289,300 305,664', '#07080a', 7) + line('M352,0 Q284,300 300,664', '#7a848b', 1.5, 'opacity=".7"') + line('M282,0 Q210,320 226,690', '#6a747a', 1.5, 'opacity=".5"')
  + row(curve([300, 0], [229, 310], [243, 690]), 34)
  + path('M250,330 L272,326 L271,520 L249,520 Z', '#0b0d0f', 'opacity=".6"') + line('M262,338 Q288,350 286,424 Q286,498 262,510', '#000', 20, 'opacity=".5" transform="translate(4 7)"') + line('M262,338 Q288,350 286,424 Q286,498 262,510', '#1b1f22', 17) + line('M260,338 Q283,350 281,424 Q281,498 260,510', '#6a747a', 3) + screw(258, 332, 7) + screw(258, 516, 7));
// Lower panel and the shadow the hood throws on it
f += path('M214,700 L420,600 L1500,600 L1706,700 L1740,1080 L180,1080 Z', 'url(#face)');
f += both(line('M214,700 L180,1080', '#0a0c0d', 5) + line('M218,700 L185,1080', '#879197', 1.5) + line('M424,706 L424,1080', '#1f2326', 3) + line('M426,706 L426,1080', '#79838a', 1) + screw(232, 730, 5) + screw(210, 1060, 6) + screw(440, 1062, 6));
f += line('M470,1067 L1450,1067', '#1f2326', 3) + line('M470,1069 L1450,1069', '#79838a', 1);
f += shade('M250,690 L420,596 L1500,596 L1670,690 L1560,716 L1500,650 L420,650 L360,716 Z', .75, 'wide');
// The hood: matt cover with a stitched seam and a rolled edge
f += path('M300,664 L420,560 L590,536 L1330,536 L1500,560 L1620,664 L1560,650 L1506,604 L414,604 L360,650 Z', 'url(#hood)');
f += path('M420,560 L590,536 L1330,536 L1500,560 L1620,664 L1612,666 L1498,568 L1330,544 L590,544 L422,568 L308,666 L300,664 Z', '#6d767c') + line('M424,560 L590,537 L1330,537 L1496,560', '#a9b2b7', 1.5);
f += line('M340,648 L432,574 L592,552 L1328,552 L1488,574 L1580,648', '#8b949a', 2, 'stroke-dasharray="7 6" opacity=".55"');
// Wells for the warning lamps
for (const [x, y] of lamps.positions) f += rect(x - 5, y - 5, lamps.w + 10, lamps.h + 10, '#060708', 6) + rect(x - 4, y + lamps.h + 3, lamps.w + 8, 1.5, '#6d767c') + rect(x, y, lamps.w, lamps.h, '#1d2124', 3) + rect(x + 2, y + 1, lamps.w - 4, 9, '#434b50', 3, 'opacity=".6"');
// Main display in its bezel, with a few large keys on each side
f += bezel(D.x, D.y, D.w, D.h, 16);
for (let i = 0; i < 6; i++) f += key(D.x - 54, D.y + 30 + i * 64, 30, 40, ICONS[i]) + key(D.x + D.w + 24, D.y + 30 + i * 64, 30, 40, ICONS[i]);
f += [[D.x - 38, D.y + 8], [D.x + D.w + 38, D.y + 8]].map(p => screw(...p)).join('');
// Side screens, each on its own plate
for (const [s, right] of [[eng, false], [hor, true]]) {
  const [x, y, w, h] = s;
  f += shadeBox(x - 24, y - 58, w + 44, h + 146, .6) + rect(x - 24, y - 64, w + 44, h + 148, '#0d0f10', 9) + rect(x - 22, y - 62, w + 40, h + 144, 'url(#plate)', 8) + rect(x - 16, y - 61, w + 28, 2, '#a3adb3') + bezel(x, y, w, h, 10);
  f += [[x - 8, y - 46], [x + w + 4, y - 46], [x - 10, y + h + 70], [x + w + 6, y + h + 70]].map(p => screw(...p, 5)).join('');
  for (let i = 0; i < 3; i++) f += key(x + 4 + i * 46, y + h + 22, 38, 26, ICONS[(i + (right ? 3 : 0))]);
  f += label(x + w / 2, y + h + 74, right ? 'STANDBY' : 'ENGINE', 12);
  // A guarded handle on the left, a red guard on the right
  f += right ? shadeBox(x + 30, y - 48, 78, 28, .7) + rect(x + 28, y - 54, 82, 30, '#0c0e10', 5) + rect(x + 30, y - 52, 78, 26, 'url(#red)', 4) + rect(x + 36, y - 50, 66, 2, '#f0a392') : stripes(x + 30, y - 52, 78, 26);
}
// Head-up display: housing on the hood, the lens that throws the picture, and the glass on two arms
f += shade(`M${cx - 140},610 L${cx - 130},556 L${cx + 130},556 L${cx + 140},610 Z`, .8);
f += path(`M${cx - 126},604 L${cx - 126},560 L${cx - 108},532 L${cx + 108},532 L${cx + 126},560 L${cx + 126},604 Z`, '#0a0c0d') + path(`M${cx - 120},601 L${cx - 120},563 L${cx - 105},537 L${cx + 105},537 L${cx + 120},563 L${cx + 120},601 Z`, 'url(#plate)') + path(`M${cx - 105},537 L${cx + 105},537 L${cx + 111},548 L${cx - 111},548 Z`, 'url(#lens)') + line(`M${cx - 104},536 L${cx + 104},536`, '#b4bdc1', 2);
f += rect(cx - 62, 556, 124, 36, '#060708', 5) + rect(cx - 59, 559, 118, 30, '#0c1a16', 3) + mark(`M${cx - 46},574 L${cx + 46},574 M${cx},567 L${cx},581`) + [-106, -84, 66, 88].map((x, i) => key(cx + x, 560, 18, 26, (a, b) => i % 2 ? `M${a - 4},${b} L${a + 4},${b}` : `M${a - 4},${b} L${a + 4},${b} M${a},${b - 4} L${a},${b + 4}`)).join('');
for (const e of [-1, 1]) {
  const p = (x, y) => `${cx + e * x},${y}`;
  f += path(`M${p(206, 556)} L${p(242, 556)} L${p(293, 356)} L${p(277, 349)} Z`, '#0b0d0e') + path(`M${p(211, 554)} L${p(236, 554)} L${p(290, 357)} L${p(279, 352)} Z`, 'url(#plate)') + path(`M${p(211, 554)} L${p(216, 554)} L${p(282, 353)} L${p(279, 352)} Z`, '#a3adb3');
  f += rect(cx + e * 224 - 24, 544, 48, 16, '#0b0d0e', 4) + rect(cx + e * 224 - 22, 545, 44, 11, 'url(#plate)', 3) + screw(cx + e * 224 - 12, 550, 3.5) + screw(cx + e * 224 + 12, 550, 3.5) + rivet(cx + e * 277, 380) + rivet(cx + e * 269, 408);
  f += rect(cx + e * 284 - 5, 322, 10, 36, 'url(#plate)', 2);
}
// Mirrors, each on a short arm from the canopy frame
for (const [i, [x, y, w, h]] of (L.mirrors ?? []).entries()) {
  const e = i ? -1 : 1, foot = i ? x + w - 46 : x + 46;
  f += shadeBox(x - 8, y + 2, w + 18, h + 18, .6) + path(`M${foot - 15},${y + h + 4} L${foot + 15},${y + h + 4} L${foot + 11 - e * 6},${y + h + 48} L${foot - 11 - e * 6},${y + h + 48} Z`, 'url(#plate)', 'stroke="#0a0c0d" stroke-width="3"') + screw(foot - e * 5, y + h + 36, 4.5);
  f += rect(x - 12, y - 12, w + 24, h + 24, '#07080a', 26) + rect(x - 9, y - 9, w + 18, h + 18, 'url(#plate)', 23) + line(`M${x + 14},${y - 7} L${x + w - 14},${y - 7}`, '#a3adb3', 2) + rect(x - 4, y - 4, w + 8, h + 8, '#050606', 19);
}
const pane = `M${cx - 284},352 L${cx - 284},50 Q${cx - 284},14 ${cx - 248},14 L${cx + 248},14 Q${cx + 284},14 ${cx + 284},50 L${cx + 284},352`;
const glass = path(pane + ' Z', '#9fe8cf', 'opacity=".025"') + line(pane, '#0d1a17', 7, 'opacity=".35"') + line(pane, '#c9f2e5', 2.5, 'opacity=".45"') + path(`M${cx - 276},120 L${cx - 276},52 Q${cx - 274},24 ${cx - 246},22 L${cx - 170},22 Z`, '#fff', 'opacity=".05"');
const holes = `<mask id="open"><rect width="${W}" height="${H}" fill="#fff"/>${rect(D.x, D.y, D.w, D.h, '#000', 6)}${[eng, hor].map(s => rect(...s, '#000', 4)).join('')}${(L.mirrors ?? []).map(s => rect(...s, '#000', 16)).join('')}</mask>`;
const save = (n, body, extra = '') => { write(`cockpit-${n}`, extra + body); write(`cockpit-${n}-glow`, lit); lit = ''; };
save('panel', `${holes}<g mask="url(#open)"><g filter="url(#grain)">${f}</g>${glass}</g>`);

// ---- Left and right: canopy rail, side wall and a console seen from above
/** A flat surface seen at an angle: u runs along it, v from the wall towards the pilot. */
const [A, B, C, E] = [[470, 902], [1500, 866], [1660, 1110], [300, 1130]];
const on = (u, v) => [0, 1].map(i => (A[i] * (1 - u) + B[i] * u) * (1 - v) + (E[i] * (1 - u) + C[i] * u) * v);
const slab = (u, v, w, h, fill, more = '') => path('M' + [[u, v], [u + w, v], [u + w, v + h], [u, v + h]].map(q => on(...q).map(n => n.toFixed(1)).join(',')).join(' L') + ' Z', fill, more);
/** One instrument plate on the console. */
const plate = (u, v, w, h, name) => slab(u + .002, v + .025, w, h, '#000', 'opacity=".6" filter="url(#soft)"') + slab(u - .002, v - .012, w + .004, h + .03, '#0a0c0d') + slab(u, v, w, h, 'url(#plate)') + slab(u, v, w, .018, '#a3adb3')
  + [[u + .01, v + .06], [u + w - .01, v + .06], [u + .01, v + h - .06], [u + w - .01, v + h - .06]].map(q => screw(...on(...q), 4.5)).join('') + (name ? label(...on(u + w / 2, v + .115), name, 14) : '');
const side = left => {
  flip = !left;
  const wall = x => 792 - x * 90 / 1920;
  let s = path('M0,790 L1920,700 L1920,1080 L0,1080 Z', 'url(#sill)');
  // Quilted lining between the ribs
  for (const [a, b] of [[60, 520], [560, 1040], [1080, 1560]]) {
    const q = [[a, wall(a) + 46], [b, wall(b) + 46], [b, wall(b) + 116], [a, wall(a) + 122]], d = 'M' + q.map(p => p.join(',')).join(' L') + ' Z';
    s += shade(d, .6) + path(d, '#2f353a', 'stroke="#0b0d0e" stroke-width="3"') + line(`M${a + 8},${wall(a) + 51} L${b - 8},${wall(b) + 51}`, '#6a747a', 2);
    for (let x = a + 46; x < b - 10; x += 46) s += line(`M${x},${wall(x) + 52} L${x},${wall(x) + 114}`, '#15181a', 3) + line(`M${x + 3},${wall(x) + 52} L${x + 3},${wall(x) + 114}`, '#4f585e', 1.5);
  }
  for (const x of [30, 530, 1050, 1570, 1880]) s += path(`M${x},${wall(x) + 22} l22,-1 l0,320 l-22,0 Z`, 'url(#plate)', 'stroke="#0b0d0e" stroke-width="2"') + rivet(x + 11, wall(x) + 40) + rivet(x + 11, wall(x) + 84) + rivet(x + 11, wall(x) + 128);
  s += conduit('M-20,934 Q300,930 460,918 T1000,896 T1500,868 T1940,842', 14) + conduit('M-20,958 Q300,950 470,936 T1000,914 T1520,886 T1940,864', 9);
  // Canopy rail: rubber seal, bright edge, rivets and two locking hooks
  s += path('M0,786 L1920,696 L1920,726 L0,816 Z', 'url(#rail)') + line('M0,788 L1920,698', '#0a0c0d', 7) + line('M0,794 L1920,704', '#c3cacd', 1.5) + line('M0,817 L1920,727', '#08090a', 4) + row([[0, 807], [1920, 717]], 40);
  for (const x of [330, 1330]) { const y = wall(x); s += shadeBox(x - 8, y + 2, 96, 40, .6) + path(`M${x},${y - 2} l84,-4 l4,34 l-92,4 Z`, '#0b0d0e') + path(`M${x + 4},${y + 1} l76,-3.6 l3,27 l-82,4 Z`, 'url(#steel)') + path(`M${x + 24},${y + 8} l34,-2 l0,11 l-34,2 Z`, '#0b0d0e') + screw(x + 14, y + 14, 4) + screw(x + 70, y + 11, 4); }
  // Bow, with its seal and rivets
  s += shade('M1690,0 L1806,0 Q1878,360 1858,730 L1722,734 Q1754,350 1690,0 Z', .35) + path('M1700,0 L1800,0 Q1870,360 1850,712 L1730,718 Q1764,350 1700,0 Z', 'url(#bowR)') + line('M1709,0 Q1773,350 1739,716', '#07080a', 7) + line('M1715,0 Q1779,350 1745,716', '#7a848b', 1.5, 'opacity=".7"') + row(curve([1768, 0], [1836, 356], [1810, 712]), 34);
  s += path('M1722,700 L1858,694 L1866,730 L1714,738 Z', '#0b0d0e') + path('M1726,703 L1854,697 L1861,727 L1719,734 Z', 'url(#plate)') + screw(1742, 719) + screw(1838, 714);
  // Console
  s += shade('M440,880 L1530,846 L1700,1090 L260,1100 Z', .8) + slab(-.012, -.03, 1.024, 1.1, '#0a0c0d') + slab(0, 0, 1, 1, 'url(#face)') + slab(0, 0, 1, .012, '#a3adb3');
  if (left) {
    s += plate(.03, .08, .2, .74, 'LIGHTS') + [[.075, 'PANEL', -60], [.185, 'FLOOR', 20]].map(([u, t, a]) => knob(...on(u, .48), 25, .72, 18, a) + label(...on(u, .75), t, 12)).join('');
    // The slot of the throttle: the lever itself moves, so the game draws it
    s += plate(.26, .08, .44, .74) + slab(.29, .3, .38, .2, '#050606') + slab(.29, .3, .38, .03, '#2a2f33') + slab(.295, .38, .37, .05, '#1c2023') + [0, .25, .5, .75, 1].map(k => mark(`M${on(.305 + k * .35, .54).join(',')} L${on(.305 + k * .35, .6).join(',')}`, 3)).join('') + label(...on(.305, .74), 'IDLE', 13) + label(...on(.48, .74), 'POWER', 13) + label(...on(.655, .74), 'MAX', 13);
    s += plate(.73, .08, .24, .74, 'RADIO') + slab(.75, .28, .2, .2, '#050606') + slab(.755, .3, .19, .16, '#0c1a16') + mark(`M${on(.775, .385).join(',')} L${on(.86, .385).join(',')} M${on(.885, .385).join(',')} L${on(.92, .385).join(',')}`, 4) + [.775, .85, .925].map(u => toggle(...on(u, .68), u !== .85)).join('');
  } else {
    s += plate(.03, .08, .27, .74, 'OXYGEN') + oval(...on(.095, .5), 40, 27, '#0a0c0d') + oval(...on(.095, .5), 35, 23, 'url(#steel)') + oval(...on(.095, .5), 26, 17, '#0a0c0d') + toggle(...on(.2, .5)) + toggle(...on(.25, .5), false) + label(...on(.225, .75), 'FLOW', 12);
    s += plate(.33, .08, .37, .74, 'CABIN AIR') + [[.4, 'TEMP', -30], [.515, 'FLOW', 30], [.63, 'DEFOG', 80]].map(([u, t, a]) => knob(...on(u, .48), 27, .72, 18, a) + label(...on(u, .76), t, 12)).join('');
    // Folder pocket with a map sticking out
    const pocket = [on(.75, .18), on(.96, .18)], [[a, y], [b, y2]] = pocket;
    s += plate(.73, .08, .25, .74) + path(`M${a + 8},${y + 30} L${a + 2},${y - 62} L${b - 26},${y2 - 72} L${b - 12},${y2 + 24} Z`, '#c9c4ae') + path(`M${a + 14},${y - 48} L${b - 34},${y2 - 58} L${b - 30},${y2 - 20} L${a + 18},${y - 12} Z`, '#8fa383') + line(`M${a + 20},${y - 30} q30,-22 62,-4 t62,-14`, '#5f86a0', 4) + line(`M${a + 40},${y - 46} q30,24 80,26`, '#a5694b', 3) + shade(`M${a},${y + 10} L${b},${y2 + 10} L${b},${y2 + 40} L${a},${y + 40} Z`, .5) + path(`M${a - 6},${y + 12} L${b + 4},${y2 + 12} L${b + 34},${y2 + 104} L${a + 10},${y + 112} Z`, 'url(#cloth)') + line(`M${a},${y + 22} L${b},${y2 + 22} `, '#1f251d', 2, 'stroke-dasharray="7 6"');
    // The pilot's oxygen hose, coming up from the console
    const hose = `M${on(.095, .5).join(',')} C${on(.1, .5)[0] - 10},880 400,850 330,930 S250,1060 236,1110`;
    s += line(hose, '#000', 48, 'opacity=".5" filter="url(#soft)"') + line(hose, '#15181a', 40) + line(hose, '#4c545a', 34, 'stroke-dasharray="5 7" style="stroke-linecap:butt"') + line(hose, '#7d868c', 8, 'stroke-dasharray="5 7" opacity=".6" transform="translate(-6 -6)" style="stroke-linecap:butt"');
  }
  const b = left ? stripes(386, 838, 124, 32) : '';
  if (left) s += b + label(448, 888, 'CANOPY', 12); else s += shadeBox(600, 832, 120, 40, .6) + rect(596, 828, 124, 36, '#0c0e10', 6) + rect(599, 830, 118, 31, 'url(#red)', 5) + rect(606, 832, 104, 2, '#f0a392');
  s = `<g filter="url(#grain)">${s}</g>`;
  // Faint light caught in the curve of the glass
  s += path('M0,40 Q700,120 1660,20 L1674,70 Q760,190 0,96 Z', '#fff', 'opacity=".035"') + path('M0,120 Q700,206 1684,96 L1688,112 Q760,226 0,136 Z', '#fff', 'opacity=".03"');
  // The nose is to the right when you look left, and to the left when you look right.
  const m = '<g transform="matrix(-1 0 0 1 1920 0)">';
  if (!left) { lit = `${m}${lit}</g>`; s = `${m}${s}</g>`; }
  flip = false;
  return s;
};
save('left', side(true)); save('right', side(false));

// ---- The throttle lever, standing on the point 180,430
let t = shade('M150,440 L160,250 L215,250 L215,440 Z', .5) + path('M160,436 L166,230 L206,230 L204,436 Q182,446 160,436 Z', 'url(#round)', 'stroke="#08090a" stroke-width="3"');
t += shade('M60,130 Q60,90 110,84 L270,70 Q312,70 318,116 L326,190 Q326,236 280,246 L120,258 Q76,258 70,214 Z', .5);
t += path('M56,126 Q56,86 104,80 L262,64 Q306,64 314,108 L324,182 Q326,226 280,236 L122,250 Q74,250 68,208 Z', '#07080a') + path('M61,128 Q61,92 106,85 L262,69 Q301,69 309,110 L318,182 Q320,220 278,231 L122,245 Q79,245 73,206 Z', 'url(#grip)') + path('M68,120 Q74,94 108,90 L262,75 Q290,75 299,96 Q200,98 68,120 Z', '#7d868c', 'opacity=".55"');
t += [0, 1, 2, 3].map(i => line(`M${96 + i * 46},${244 - i * 3} q-16,-26 -4,-58`, '#050606', 5) + line(`M${100 + i * 46},${242 - i * 3} q-16,-26 -4,-56`, '#4f585e', 1.5)).join('');
t += oval(118, 132, 20, 17, '#07080a') + oval(118, 129, 15, 12, 'url(#red)') + oval(180, 126, 22, 18, '#07080a') + oval(180, 122, 16, 13, 'url(#cap)', 'stroke="#7d868c" stroke-width="1.5"') + line('M174,122 L186,122 M180,117 L180,127', '#c9d0d2', 2) + rect(222, 108, 52, 24, '#07080a', 8) + rect(226, 110, 44, 18, 'url(#steel)', 6) + [234, 242, 250, 258].map(x => line(`M${x},113 l0,12`, '#2c3135', 2.5)).join('');
write('lever', `<g filter="url(#grain)">${t}</g>`, 360, 460);

// ---- Rear: headrest, canopy frame and the deck behind the seat. The jet beyond it is the real 3D model.
let r = both(path('M0,900 L560,772 L980,772 L980,1080 L0,1080 Z', 'url(#sill)')
  + [[60, 430]].map(([x, w], i) => { const y = 930 + i * 78; return shade(`M${x},${y} l${w},-96 l0,54 l-${w},96 Z`, .5) + path(`M${x},${y} l${w},-96 l0,54 l-${w},96 Z`, '#2f353a', 'stroke="#0b0d0e" stroke-width="3"') + line(`M${x + 6},${y + 3} l${w - 12},-93`, '#6a747a', 2); }).join('')
  + conduit('M-10,1062 Q300,990 520,944 T760,912', 14) + conduit('M-10,1088 Q300,1016 530,970 T760,936', 9)
  + path('M0,896 L560,768 L980,768 L980,794 L560,794 L0,926 Z', 'url(#rail)') + line('M0,897 L560,769 L980,769', '#0a0c0d', 7) + line('M0,904 L560,776 L980,776', '#c3cacd', 1.5) + line('M0,927 L560,795 L980,795', '#08090a', 4) + row([[0, 917], [560, 786], [700, 786]], 38)
  + shade('M322,0 L426,0 Q506,360 566,780 L466,804 Q392,360 322,0 Z', .35) + path('M330,0 L420,0 Q500,360 560,776 L470,796 Q400,360 330,0 Z', 'url(#bowL)') + line('M411,0 Q491,360 551,776', '#07080a', 7) + line('M405,0 Q485,360 545,776', '#7a848b', 1.5, 'opacity=".7"') + row(curve([364, 0], [440, 360], [506, 780]), 34)
  // Canopy hinge at the foot of the post
  + shadeBox(456, 764, 124, 56, .6) + path('M452,776 L578,752 L590,800 L464,826 Z', '#0b0d0e') + path('M457,780 L574,757 L584,797 L468,820 Z', 'url(#plate)') + oval(522, 788, 17, 17, '#0b0d0e') + oval(522, 787, 14, 14, 'url(#steel)') + oval(522, 787, 6, 6, '#23272a') + screw(476, 798, 5) + screw(566, 778, 5));
// Seat: two rails, the padded headrest, the parachute box, and the shoulder straps
r += both(shade('M676,1080 L700,650 L760,650 L740,1080 Z', .6) + path('M690,1080 L712,618 L738,618 L722,1080 Z', 'url(#steel)', 'stroke="#0b0d0e" stroke-width="3"') + [700, 780, 860, 940, 1020].map(y => rect(712 - (y - 618) * .045, y, 14, 22, '#0b0d0e', 3)).join(''));
r += shade('M690,1080 L712,650 Q716,584 770,578 L1150,578 Q1204,584 1208,650 L1230,1080 Z', .6) + path('M718,1080 L730,652 Q734,594 782,588 L1138,588 Q1186,594 1190,652 L1202,1080 Z', '#090b0c') + path('M724,1080 L736,654 Q740,600 784,594 L1136,594 Q1180,600 1184,654 L1196,1080 Z', 'url(#plate)') + line('M752,612 Q762,600 786,598 L1134,598 Q1158,600 1168,612', '#a3adb3', 2);
r += screw(762, 630) + screw(1158, 630) + stripes(790, 612, 110, 30) + stripes(1020, 612, 110, 30) + rect(916, 610, 88, 34, '#0b0d0e', 5) + rect(919, 612, 82, 28, 'url(#key)', 4) + label(960, 632, 'SEAT', 14);
const pad = 'M800,664 Q802,656 812,656 L1108,656 Q1118,656 1120,664 L1132,828 Q1132,846 1112,848 L808,848 Q788,846 788,828 Z';
r += shade(pad, .7) + path(pad, 'url(#cloth)', 'stroke="#141811" stroke-width="4"') + line('M812,664 L1108,664', '#93a08a', 2) + [880, 960, 1040].map(x => line(`M${x},662 Q${x + (x - 960) * .05},750 ${x + (x - 960) * .06},844`, '#262d23', 5) + line(`M${x + 4},664 Q${x + 4 + (x - 960) * .05},750 ${x + 4 + (x - 960) * .06},842`, '#7c8a74', 1.5)).join('') + line('M800,752 L1124,752', '#262d23', 5) + line('M800,756 L1124,756', '#7c8a74', 1.5);
r += shadeBox(770, 866, 380, 214, .7) + rect(764, 862, 392, 240, '#0a0c0d', 12) + rect(768, 866, 384, 240, 'url(#cloth)', 10) + line('M784,884 L1136,884', '#1f251d', 2, 'stroke-dasharray="8 6"') + line('M768,960 L1152,960', '#262d23', 4);
r += both(shade('M806,1080 L828,846 L884,846 L876,1080 Z', .6) + path('M812,1080 L832,840 L882,840 L872,1080 Z', 'url(#strap)', 'stroke="#23211a" stroke-width="2"') + line('M819,1076 L838,846', '#8f8a72', 1.5, 'stroke-dasharray="6 5"') + line('M865,1076 L876,846', '#8f8a72', 1.5, 'stroke-dasharray="6 5"') + rect(808, 936, 82, 52, '#0b0d0e', 8) + rect(811, 938, 76, 46, 'url(#steel)', 7) + rect(826, 950, 46, 20, '#14171a', 4));
r = `<g filter="url(#grain)">${r}</g>` + path('M440,0 Q960,90 1480,0 L1480,34 Q960,140 446,34 Z', '#fff', 'opacity=".035"');
save('rear', r);
