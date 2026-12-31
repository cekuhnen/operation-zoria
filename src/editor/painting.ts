import * as THREE from 'three';
import { Head } from '../cockpit/head';
import { layout } from '../cockpit/layout';
import { HOOD, MIRROR_EDGE, PANEL, mirrorZ, toStage } from '../cockpit/seat';
import { v3 } from '../sim/math';
import { COLD } from '../sim/startup';

/**
 * Takes the painted cockpit from the 3D one. The panel is set upright first, so that its screens appear as plain
 * rectangles exactly where the layout has them; everything else is the same model.
 */
Object.assign(PANEL, { y: -0.1875, z: -0.701, tilt: 0 });
// Upright, the panel's top corners stand higher, so the shoulders of the shield move out to cover them.
for (const line of [HOOD.edge, HOOD.mid]) line[2] = [0.36, -0.2, line[2][2]];
const { Room } = await import('../cockpit/room');
type Look = 'front' | 'left' | 'right' | 'rear';
const W = 1920, H = 1080, FINE = 2, $ = (id: string) => document.getElementById(id)!;

const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true });
renderer.setSize(W * FINE, H * FINE, false); renderer.setClearColor(0, 0);
renderer.shadowMap.enabled = true;
const room = new Room();
room.body.visible = false;
const light = new THREE.HemisphereLight(0xdfe8ee, 0x5a5f62, 2.1);

/** Covers what is behind it and leaves the picture open there. */
const open = new THREE.ShaderMaterial({ blending: THREE.NoBlending, side: THREE.DoubleSide,
  vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvoid main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);\n#include <logdepthbuf_vertex>\n}',
  fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvoid main() {\n#include <logdepthbuf_fragment>\ngl_FragColor = vec4(0.0); }' });
/** Everything solid, and the lettering. The pilot's own head and the clear glass keep what they are. */
const meshes: THREE.Mesh[] = [room.letters];
room.scene.traverse(o => { if (o instanceof THREE.Mesh && o.visible && o.material.depthWrite) meshes.push(o); });
const live = new Set<THREE.Texture>([room.main.map, room.engine.map, room.horizon.map]);
for (const m of meshes) if ((m.material instanceof THREE.MeshBasicMaterial && m.material.map && live.has(m.material.map)) || m.material instanceof THREE.ShaderMaterial) m.material = open;
room.lamps.c.fillStyle = '#0d1012'; room.lamps.c.fillRect(room.lamps.x, room.lamps.y, room.lamps.w, room.lamps.h);

/** Beside a painting the world is drawn level, so there the pilot looks down less than in 3D. Otherwise the rail would hide the ground. */
function level(head: Head, look: Look) { if (look === 'left' || look === 'right') head.pose.pitch = -12 * Math.PI / 180; }
/** `up` moves the picture up, to take what is below its edge. */
function shoot(look: Look, up = 0): HTMLCanvasElement {
  const head = new Head(), middle = head.middle;
  head.middle = hud => middle.call(head, hud) - up;
  head.turn(look, 0, true);
  level(head, look);
  // The painted cockpit has one flat picture for behind, so there the pilot still looks straight back.
  if (look === 'rear') Object.assign(head.pose, { yaw: Math.PI, pitch: -4 * Math.PI / 180, x: -0.1, y: 0, z: -0.1 });
  room.update({ sway: head.lean, sun: { dir: v3(-0.35, 0.85, 0.4), power: 0.5, color: [255, 244, 226] }, light: 1, throttle: 0.5, stick: { pitch: 0, roll: 0 }, fresh: false, picture: null, switches: COLD });
  renderer.clear();
  room.draw(renderer, light, new THREE.Vector3(0, 1, 0), head, [], new THREE.Texture());
  const to = Object.assign(document.createElement('canvas'), { width: W, height: H }), c = to.getContext('2d')!;
  c.imageSmoothingQuality = 'high'; c.drawImage(renderer.domElement, 0, 0, W, H);
  return to;
}
/** Draw with other materials for a moment. */
function as(materials: (m: THREE.Mesh) => THREE.Material, body: () => HTMLCanvasElement) {
  const was = meshes.map(m => m.material);
  for (const m of meshes) m.material = materials(m);
  const result = body();
  meshes.forEach((m, i) => { m.material = was[i]; });
  return result;
}
/** Only the green of the lettering, on nothing. */
function glow(look: Look) {
  const map = (room.letters.material as THREE.MeshStandardMaterial).map, flat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }), dot = new THREE.MeshBasicMaterial({ color: 0x8df5b4 });
  const to = as(m => m === room.letters ? flat : m.material instanceof THREE.MeshStandardMaterial && m.material.emissive.getHex() === 0x4dff9a ? dot : open, () => shoot(look)), c = to.getContext('2d')!, p = c.getImageData(0, 0, W, H), d = p.data;
  for (let i = 0; i < d.length; i += 4) { const a = Math.max(0, Math.min(1, (d[i + 1] - d[i]) / 100)) * d[i + 3] * 0.85; d[i] = 0x8f; d[i + 1] = 0xf0; d[i + 2] = 0xc4; d[i + 3] = a; }
  c.putImageData(p, 0, 0);
  return to;
}

const art: Record<string, HTMLCanvasElement> = {}, inLever = new Set<THREE.Object3D>();
room.throttle.traverse(o => inLever.add(o));
/** Where the foot of the lever stands in the left view, with this much power. */
const foot = (throttle: number) => {
  const head = new Head(); head.turn('left', 0, true); level(head, 'left');
  room.update({ sway: head.lean, sun: null, light: 1, throttle, stick: { pitch: 0, roll: 0 }, fresh: false, picture: null, switches: COLD });
  room.camera.updateMatrixWorld();
  const p = room.throttle.position.clone().project(room.camera);
  return [Math.round((p.x + 1) * W / 2), Math.round((1 - p.y) * H / 2)];
};
for (const look of ['front', 'left', 'right', 'rear'] as const) {
  room.throttle.visible = look !== 'left';
  const name = `cockpit-${look === 'front' ? 'panel' : look}`;
  art[name] = shoot(look); art[`${name}-glow`] = glow(look);
}
room.throttle.visible = true;
/** The lever stands on the low console, so its foot is below the left view. From here on `foot` measures in the picture moved up by this much. */
const UP = 600;
const whole = as(m => inLever.has(m) ? m.material as THREE.Material : open, () => shoot('left', UP)), [fx, fy] = foot(0.5), SIZE = 0.72;
art.lever = Object.assign(document.createElement('canvas'), { width: 360, height: 460 });
const lc = art.lever.getContext('2d')!;
lc.imageSmoothingQuality = 'high'; lc.drawImage(whole, 180 - fx / SIZE, 430 - fy / SIZE, W / SIZE, H / SIZE);

/** The box round everything that is see-through near this point: where a screen really is in the painting. */
function hole(x: number, y: number) {
  const d = art['cockpit-panel'].getContext('2d')!.getImageData(0, 0, W, H).data, clear = (x: number, y: number) => x >= 0 && x < W && y >= 0 && y < H && d[(y * W + x) * 4 + 3] < 8;
  let l = x, r = x, t = y, b = y;
  while (clear(l - 1, y)) l--; while (clear(r + 1, y)) r++; while (clear(x, t - 1)) t--; while (clear(x, b + 1)) b++;
  return [l, t, r - l + 1, b - t + 1];
}
const edge = MIRROR_EDGE.map(([x, y]) => toStage(v3(x, y, mirrorZ(x, y)))), xs = edge.map(p => p[0]), ys = edge.map(p => Math.max(0, p[1]));
const [e, h] = [layout.sides!.engine, layout.sides!.horizon];
/** The box round each name below the covered buttons: x, y, width, height. The game writes them itself, because they light up. */
const lean = (() => { const head = new Head(); head.turn('front', 0, true); return head.lean; })();
const names = Object.fromEntries(Object.entries(room.signs).map(([k, m]) => {
  const b = new THREE.Box3().setFromObject(m), z = (b.min.z + b.max.z) / 2, [l, t] = toStage(v3(b.min.x, b.max.y, z), lean), [r, u] = toStage(v3(b.max.x, b.min.y, z), lean);
  return [k, [l, t, r - l, u - t].map(Math.round)];
}));
$('numbers').textContent = JSON.stringify({ names, display: hole(960, 800), engine: hole(e[0] + 60, e[1] + 90), horizon: hole(h[0] + 60, h[1] + 90), mirror: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(Math.round), lever: [foot(0), foot(1)].map(([x, y]) => [x, y + UP]) });
for (const [name, canvas] of Object.entries(art)) { canvas.id = name; const box = document.createElement('figure'), text = document.createElement('figcaption'); text.textContent = name; box.append(text, canvas); $('views').append(box); }
$('save').onclick = async () => {
  try {
    const res = await fetch('/__cockpit', { method: 'POST', body: JSON.stringify({ art: Object.fromEntries(Object.entries(art).map(([k, c]) => [k, c.toDataURL('image/png')])) }) });
    $('status').textContent = res.ok ? 'Saved. The game now uses these pictures.' : `Not saved: ${await res.text()}`;
  } catch { $('status').textContent = 'Not saved. Is the development server running?'; }
};
$('status').textContent = 'Ready.';
