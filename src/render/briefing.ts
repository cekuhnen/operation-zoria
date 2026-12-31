import * as THREE from 'three';
import { release } from './release';
import type { Sky } from '../sim/skies';
import { GRIPEN, type Part, type State } from '../sim/airframe';
import { type Kind as Mission, type Loadout, loadout } from '../sim/loadout';
import { hash2, region } from '../sim/terrain';
import type { Table } from '../screens/map';
import { home } from '../sim/nation';
import { Gripen } from './gripen';
import { develop, settle } from './film';
import { solid } from './light';
import { Stuff, dress, matter } from './matter';
import { Outdoors } from './outdoors';
import { type P, placed } from './shape';
import { lookAt } from './sky';
import { NEUTRAL } from './surfaces';
import { type Free, TerrainTable, look } from './table';

const DARK = 0x24292d, STEEL = 0x7c8791, FRAME = 0x59636a, OLIVE = 0x55603f, RED = 0xa63c2e, WHITE = 0xe4e1d6, BLUE = 0x3d5a73, PALE = 0x7f8b88;
const WALL = -5.2, SIDE = 6.2, ROOF = 7, FAR = 15, PANE = { wide: 3.1, low: 1.25, high: 4.3 };

/** The briefing room of the alert building. It never changes, but for what is outside the window. */
function room() {
  const b = new Stuff(), glow = new Stuff(), RIM = 1.16, DEEP = 0.4, back = WALL - DEEP;
  b.of('lino', () => b.quad([-SIDE, 0, WALL], [-SIDE, 0, FAR], [SIDE, 0, FAR], [SIDE, 0, WALL], 0x656d6e));
  const bands = (draw: (lo: number, hi: number, hue: number) => void) => { for (const [lo, hi, hue] of [[0, RIM - 0.025, 0x647a74], [RIM - 0.025, RIM + 0.025, 0x2f3d38], [RIM + 0.025, ROOF, 0xd3d3cb]] as const) draw(lo, hi, hue); };
  b.of('block', () => {
    const wall = (x0: number, x1: number, y0: number, y1: number) => bands((lo, hi, hue) => { const a = Math.max(lo, y0), c = Math.min(hi, y1); if (c > a) b.quad([x0, a, WALL], [x1, a, WALL], [x1, c, WALL], [x0, c, WALL], hue); });
    wall(-SIDE, -PANE.wide, 0, ROOF); wall(PANE.wide, SIDE, 0, ROOF); wall(-PANE.wide, PANE.wide, 0, PANE.low); wall(-PANE.wide, PANE.wide, PANE.high, ROOF); for (const x of [-SIDE, SIDE]) bands((lo, hi, hue) => b.quad([x, lo, FAR], [x, lo, WALL], [x, hi, WALL], [x, hi, FAR], hue)); bands((lo, hi, hue) => b.quad([-SIDE, lo, FAR], [SIDE, lo, FAR], [SIDE, hi, FAR], [-SIDE, hi, FAR], hue));
  });
  // The window sits in a thick cast wall, in a steel frame, with a blackout blind rolled up above it
  b.of('concrete', () => {
    b.quad([-SIDE, ROOF, WALL], [SIDE, ROOF, WALL], [SIDE, ROOF, FAR], [-SIDE, ROOF, FAR], 0xa6a59b);
    for (const x of [-PANE.wide, PANE.wide]) b.quad([x, PANE.low, back], [x, PANE.low, WALL], [x, PANE.high, WALL], [x, PANE.high, back], 0xb9b7aa); for (const y of [PANE.low, PANE.high]) b.quad([-PANE.wide, y, back], [-PANE.wide, y, WALL], [PANE.wide, y, WALL], [PANE.wide, y, back], 0xb9b7aa);
    for (const [x0, x1, y0, y1] of [[-SIDE, -PANE.wide, 0, ROOF], [PANE.wide, SIDE, 0, ROOF], [-PANE.wide, PANE.wide, 0, PANE.low], [-PANE.wide, PANE.wide, PANE.high, ROOF]]) b.quad([x0, y0, back], [x1, y0, back], [x1, y1, back], [x0, y1, back], 0x8a897f);
  });
  b.become('enamel');
  for (const y of [PANE.low, PANE.high]) b.box(0, back + 0.08, PANE.wide, y - 0.06, y + 0.06, 0.05, 0x4d5856, undefined, 0.012); for (const x of [-PANE.wide, -PANE.wide / 3, PANE.wide / 3, PANE.wide]) b.box(x, back + 0.08, x ** 2 > 4 ? 0.07 : 0.045, PANE.low, PANE.high, 0.05, 0x4d5856, undefined, 0.012);
  b.box(0, WALL + 0.07, PANE.wide + 0.14, PANE.high + 0.06, PANE.high + 0.26, 0.08, 0x5b6663, undefined, 0.014); b.box(0, WALL + 0.02, PANE.wide + 0.08, PANE.low - 0.05, PANE.low, 0.07, 0x5b6663, undefined, 0.008);
  // Two flat radiators under it, with their pipe
  for (const x of [-1.6, 1.6]) { b.box(x, WALL + 0.12, 1.2, 0.2, 0.86, 0.03, WHITE, undefined, 0.01); for (let k = 0; k < 46; k++) b.box(x - 1.14 + k * 0.0507, WALL + 0.152, 0.016, 0.25, 0.81, 0.005, 0xd2cfc3, undefined, 0); } b.rod([-SIDE, 0.14, WALL + 0.06], [SIDE, 0.14, WALL + 0.06], 0.018, WHITE, 10);
  // Steel cupboards for the secret maps, an extinguisher, and conduit to the clock
  for (const x of [-5.5, -4.55]) { b.box(x, WALL + 0.27, 0.46, 0.05, 1.98, 0.25, 0x6f7c78, undefined, 0.008); for (const q of [-1, 1]) b.box(x + q * 0.228, WALL + 0.528, 0.222, 0.09, 1.94, 0.008, 0x76847f, undefined, 0.004); b.of('metal', () => { b.box(x + 0.05, WALL + 0.545, 0.012, 0.98, 1.16, 0.012, 0xa9afb0, undefined, 0.003); }); for (let k = 0; k < 5; k++) for (const q of [-1, 1]) b.box(x + q * 0.228, WALL + 0.537, 0.12, 1.74 + k * 0.028, 1.75 + k * 0.028, 0.0008, 0x1c211f, undefined, 0); }
  b.lathe('y', [-3.72, 0.55, WALL + 0.11], [[0, 0], [0, 0.074], [0.02, 0.08], [0.44, 0.08], [0.5, 0.056], [0.52, 0.026], [0.56, 0.026, 0x9a9c98], [0.57, 0]], 0xa8281c, 34); b.lathe('y', [-3.72, 0.67, WALL + 0.11], [[0, 0.0815], [0.18, 0.0815]], 0xd9d6c9, 34); b.of('rubber', () => { let f: P = [-3.7, 1.1, WALL + 0.13]; for (let k = 1; k <= 20; k++) { const t = k / 20, to: P = [-3.7 + 0.1 * Math.sin(t * 1.95), 1.1 - 0.42 * t ** 1.6, WALL + 0.14]; b.rod(f, to, 0.01, 0x1a1c1e, 10); f = to; } });
  b.of('metal', () => { b.rod([-4.2, 3.27, WALL + 0.015], [-4.2, ROOF, WALL + 0.015], 0.012, 0xa2a9ab, 10); b.rod([3.45, 0.4, WALL + 0.015], [3.45, ROOF, WALL + 0.015], 0.012, 0xa2a9ab, 10); });
  // Shelf with folders, and the radio under it
  b.box(4.65, WALL + 0.18, 1.1, 2.2, 2.24, 0.17, PALE); for (const x of [3.75, 5.55]) b.box(x, WALL + 0.12, 0.02, 2.0, 2.2, 0.1, FRAME, undefined, 0);
  for (let k = 0; k < 14; k++) { const h = 0.3 + (k * 7 % 3) * 0.02; b.box(3.72 + k * 0.095, WALL + 0.18, 0.04, 2.24, 2.24 + h, 0.12, [BLUE, OLIVE, RED, WHITE, 0x6b4a1c][k * 3 % 5], undefined, 0.006); b.box(3.72 + k * 0.095, WALL + 0.303, 0.025, 2.38, 2.46, 0.003, WHITE, undefined, 0); }
  b.box(4.65, WALL + 0.4, 1.15, 0.78, 0.83, 0.36, PALE); for (const x of [3.6, 5.7]) for (const z of [0.12, 0.68]) b.box(x, WALL + z, 0.03, 0, 0.78, 0.03, FRAME);
  b.box(4.5, WALL + 0.34, 0.42, 0.83, 1.22, 0.2, OLIVE); for (let k = 0; k < 3; k++) b.drum('z', [4.2 + k * 0.14, 0.95, WALL + 0.54], 0, 0.03, 0.04, DARK, 16, STEEL); b.box(4.75, WALL + 0.545, 0.11, 0.9, 1.15, 0.006, DARK, undefined, 0); for (let k = 0; k < 6; k++) b.box(4.75, WALL + 0.553, 0.1, 0.92 + k * 0.038, 0.935 + k * 0.038, 0.003, STEEL, undefined, 0);
  glow.box(4.27, WALL + 0.545, 0.14, 1.06, 1.14, 0.005, 0xffc46a, undefined, 0); b.rod([4.88, 1.22, WALL + 0.25], [4.98, 2.1, WALL + 0.16], 0.007, DARK, 5);
  b.lathe('y', [5.35, 0.83, WALL + 0.45], [[0, 0], [0, 0.05], [0.11, 0.05], [0.11, 0.043, 0x3a2a1c], [0.095, 0]], WHITE, 20);
  // Clock
  b.lathe('z', [-4.2, 3.0, WALL], [[0, 0.27], [0.05, 0.27], [0.06, 0.245, WHITE], [0.05, 0]], DARK, 32); for (let k = 0; k < 12; k++) b.through(placed(-4.2, 3.0, WALL + 0.062, 0, 0, k * Math.PI / 6), () => b.box(0, 0, k % 3 ? 0.006 : 0.011, 0.185, 0.22, 0.002, DARK, undefined, 0));
  for (const [a, l, w] of [[-0.9, 0.12, 0.012], [1.5, 0.18, 0.008]]) b.through(placed(-4.2, 3.0, WALL + 0.066, 0, 0, a), () => b.box(0, 0, w, -0.03, l, 0.002, DARK, undefined, 0));
  // Folding chairs, left as they were
  for (const [x, z, turn] of [[-3.3, -2.6, 0.35], [-1.5, -3.1, 0.1], [0.4, -3.0, -0.08], [2.3, -2.9, -0.3], [3.9, -1.9, -0.8]]) b.through(placed(x, 0, z, 0, turn, 0), () => {
    b.box(0, 0, 0.21, 0.44, 0.465, 0.2, OLIVE, undefined, 0.01); b.through(placed(0, 0.68, -0.215, -0.14), () => b.box(0, 0, 0.21, 0, 0.24, 0.012, OLIVE, undefined, 0.006));
    for (const s of [-1, 1]) { b.rod([s * 0.225, 0.01, 0.2], [s * 0.225, 0.93, -0.25], 0.013, STEEL, 8); b.rod([s * 0.205, 0.01, -0.26], [s * 0.205, 0.45, 0.17], 0.013, STEEL, 8); }
    b.rod([-0.225, 0.93, -0.25], [0.225, 0.93, -0.25], 0.013, STEEL, 8); b.rod([-0.205, 0.12, -0.16], [0.205, 0.12, -0.16], 0.01, STEEL, 6);
  });
  const g = new THREE.Group(); g.add(solid(b.mesh()), glow.mesh(true));
  return g;
}
/** How your jet came home: what still hangs under it, and the worst that happened to each part. */
export interface Homecoming { mission: Mission; lost: boolean; stores: Loadout; hits: ReadonlyMap<Part, State> }
/** Skin torn by splinters: a few ragged tears with bare metal along one edge, small punctures round them, and soot blown back by the wind. */
function tear() {
  const N = 256, canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
  const c = canvas.getContext('2d')!, q = (n: number) => hash2(n * 13 + 5, n * 7 + 1);
  for (let k = 0; k < 26; k++) {
    const x = 118 + (q(k) - 0.35) * 70, y = 128 + (q(k + 40) - 0.5) * 62, r = 14 + q(k + 80) * 26, g = c.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, '#1b181540'); g.addColorStop(1, '#1b181500'); c.save(); c.translate(x, y); c.scale(1.9, 0.8); c.fillStyle = g; c.fillRect(-r, -r, r * 2, r * 2); c.restore();
  }
  const rip = (x: number, y: number, long: number, wide: number, turn: number, seed: number) => {
    const edge = (off: number, hue: string) => { c.save(); c.translate(x + off, y + off); c.rotate(turn); c.fillStyle = hue; c.beginPath(); for (let k = 0; k < 18; k++) { const a = k / 18 * Math.PI * 2, f = 0.55 + 0.75 * q(seed + k); c.lineTo(Math.cos(a) * long * f, Math.sin(a) * wide * f); } c.fill(); c.restore(); };
    edge(-1.4, '#a9a69c'); edge(0, '#0c0b0a');
  };
  for (const [x, y, l, w, t] of [[112, 124, 15, 6, 0.5], [138, 140, 10, 5, -0.4], [128, 104, 7, 4, 1.1]]) rip(x, y, l, w, t, x);
  for (let k = 0; k < 17; k++) rip(118 + (q(k + 200) - 0.5) * 110, 128 + (q(k + 230) - 0.5) * 100, 1.4 + q(k + 260) * 2.6, 1.2 + q(k + 290) * 1.8, k, k * 3);
  const map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map, roughness: 0.9, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
}
/** Cut a mark on the fin off at the rear edge of the rudder and at the top, or its soot would hang in the air there. */
function trim(m: THREE.Mesh, jet: THREE.Object3D) {
  if (jet.worldToLocal(m.position.clone()).y < 0.42) return;
  m.updateMatrix(); const p = m.geometry.getAttribute('position'), uv = m.geometry.getAttribute('uv');
  // The four corners in turn, each with its place on the jet
  let shape = [0, 1, 3, 2].map(i => { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); return { v, uv: new THREE.Vector2(uv.getX(i), uv.getY(i)), at: jet.worldToLocal(v.clone().applyMatrix4(m.matrix)) }; });
  // How far a point lies inside each edge. The rear one leans back a little towards the top, and lies 4 cm in: the mark stands off the skin, so from the window it would still show behind it.
  for (const inside of [(q: THREE.Vector3) => 5.21 + (q.y - 0.42) * 0.027 - q.z, (q: THREE.Vector3) => 2.08 - q.y]) shape = shape.flatMap((a, i) => {
    const b = shape[(i + 1) % shape.length], from = inside(a.at), to = inside(b.at), t = from / (from - to), kept = from >= 0 ? [a] : [];
    return from >= 0 === to >= 0 ? kept : [...kept, { v: a.v.clone().lerp(b.v, t), uv: a.uv.clone().lerp(b.uv, t), at: a.at.clone().lerp(b.at, t) }];
  });
  const g = new THREE.BufferGeometry().setFromPoints(shape.map(c => c.v)); g.setAttribute('uv', new THREE.Float32BufferAttribute(shape.flatMap(c => [c.uv.x, c.uv.y]), 2));
  g.setIndex(shape.slice(2).flatMap((_, i) => [0, i + 2, i + 1])); g.computeVertexNormals(); m.geometry.dispose(); m.geometry = g;
}
/** The skin of the jet outside: the same material as in the room, seen through the mist of the day. */
function misty(u: Record<'mistHue' | 'mistFar', THREE.IUniform>) {
  const m = matter({ low: [-SIDE, 0, WALL], high: [SIDE, ROOF, FAR], eye: EYE }), make = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => { make(s, r); Object.assign(s.uniforms, u); s.fragmentShader = `uniform vec3 mistHue; uniform float mistFar;\n${s.fragmentShader}`.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, mistHue, 1.0 - exp(-length(vViewPosition) / mistFar));'); };
  m.customProgramCacheKey = () => 'matter in mist'; return m;
}
/** Where the jet stands, as the view outside counts it. */
const PARKED = { x: 2.6, z: 27, yaw: 2.2 - Math.PI };
/** Your shelter behind it, with its doors open. */
const SHELTERED = { x: 0, z: 72, turn: 0.35 };
const EYE: P = [0, 2, 0.6], KINDS = { metal: [STEEL], cloth: [OLIVE], paper: [WHITE], rubber: [DARK] };
/** The briefing: a leaning table with the real ground on it, in the alert building beside the runway. Nobody else is there yet. Your orders are on paper beside it. */
export class BriefingRoom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.1, 400);
  private table = new TerrainTable();
  private view: Outdoors | null = null;
  private seen = '';
  private lamp = new THREE.SpotLight(0xffe6c0, 4.6, 0, 0.62, 0.75, 0);
  private daylight = new THREE.SpotLight(0xffffff, 1, 0, 0.8, 0.8, 0);
  /** Your jet waits outside the window. */
  private jet = new Gripen(); private mist = { mistHue: { value: new THREE.Color() }, mistFar: { value: 900 } }; private skin = misty(this.mist);
  /** Everything outside has its own light, so it is a scene of its own, drawn before the room. */
  private yard = new THREE.Scene(); private sun: THREE.DirectionalLight | null = null; private dark = new THREE.Color(0x14120e);
  private ambient = new THREE.HemisphereLight(0xffffff, 0x777777, 1);
  private stuff = matter({ low: [-SIDE, 0, WALL], high: [SIDE, ROOF, FAR], eye: EYE }); private relit = true; private bright = 1;
  private time = 0; private holes: THREE.Mesh[] = []; private torn: THREE.MeshStandardMaterial | null = null;
  /** Motion off. */
  still = false;

  /** Give back all memory. The room is built anew for the next visit. */
  dispose() { release(this.scene, this.yard); }
  constructor() {
    this.yard.background = this.dark; this.yard.add(this.jet.group);
    // Low light from the upper left, as on every map: hills then look like hills.
    this.lamp.position.set(-4.6, 5.4, -2.6); this.lamp.target.position.set(0, 1.2, 0); this.lamp.castShadow = true; this.lamp.shadow.mapSize.set(2048, 2048); this.lamp.shadow.camera.near = 1.5; this.lamp.shadow.camera.far = 14; this.lamp.shadow.normalBias = 0.012; this.lamp.shadow.bias = -0.0005;
    this.daylight.position.set(1, 4.5, -9); this.daylight.target.position.set(0, 1, 0);
    this.jet.update(1, false, 0); this.jet.steer(NEUTRAL, 10); this.jet.manned = false; this.jet.group.position.set(-1.6, 1.95, -23); this.jet.group.rotation.y = 2.2;
    // Lamps under the roof, behind you: they give the steel its shine
    const tubes = new Stuff(); for (const x of [-2.6, 2.6]) tubes.box(x, 1.5, 0.95, 5.0, 5.06, 0.1, 0xffffff, undefined, 0); const glow = tubes.mesh(true); (glow.material as THREE.MeshBasicMaterial).color.setScalar(3); this.scene.add(glow); this.lamp.color.setHex(0xfff3e2);
    this.scene.add(room(), this.table.group, this.ambient, this.lamp, this.lamp.target, this.daylight, this.daylight.target);
  }

  /** Light and the view from the window for this sky and place. */
  dress(sky: Sky, lost = false) {
    const key = `${sky} ${region.id} ${lost}`; if (key === this.seen) return;
    this.seen = key;
    this.view?.dispose(); this.view = new Outdoors(sky, { jet: lost ? undefined : PARKED, home: SHELTERED, net: { wide: 6.4, deep: 2.6, high: 5.7, low: 5.2, hem: 0.42 } }); this.view.rotation.y = Math.PI; this.view.position.set(1, -0.4, 4); this.yard.add(this.view);
    this.sun = this.view.lamps(new THREE.Vector3(PARKED.x, 2.2, PARKED.z), 9.5); this.mist.mistHue.value.copy(this.view.mist.haze); this.mist.mistFar.value = this.view.mist.far;
    this.jet.wear(home());
    const day = lookAt(sky, 0);
    this.daylight.color.setHex(day.sun[0]); this.daylight.intensity = day.sun[1] * 0.3;
    this.ambient.color.setHex(day.ambient[0]).lerp(new THREE.Color(0xfff6ea), 0.6); this.ambient.groundColor.setHex(0x85857f); this.bright = 1.35 + day.ambient[2] * 0.25; this.relit = true;
  }

  /** Lay out a mission. `paint` is the picture for the ground. After the flight, `back` tells how your jet came home. */
  open(t: Table, paint: HTMLCanvasElement, sky: Sky, back?: Homecoming) {
    this.dress(sky, back?.lost); this.table.open(t, paint, back);
    this.jet.group.visible = !back?.lost; this.jet.setStores(back?.stores ?? loadout(0));
    for (const m of this.holes) { m.removeFromParent(); m.geometry.dispose(); } this.holes = [];
    dress(this.scene, this.stuff, KINDS, 'enamel'); solid(dress(this.jet.group, this.skin, KINDS, 'enamel')); if (this.sun) this.sun.shadow.needsUpdate = true;
    if (back && !back.lost && back.hits.size) this.wound(back.hits);
  }
  /** After the flight: show it up to this moment. */
  play(time: number) { this.table.play(time); }
  /** Torn and burnt skin where parts of the jet were hit, as far as you can see them from the window. */
  private wound(hits: ReadonlyMap<Part, State>) {
    const g = this.jet.group, eye = new THREE.Vector3(0, 2.3, WALL), ray = new THREE.Raycaster(), at = new THREE.Vector3(), seen = (o: THREE.Object3D | null): boolean => !o || o.visible && seen(o.parent);
    g.updateMatrixWorld(true);
    for (const { part, at: [x, y, z], r } of GRIPEN) {
      const state = hits.get(part) ?? 0; if (!state) continue;
      for (let k = 0; k < state * 2; k++) {
        const q = (n: number) => hash2(k * 7 + n, Math.round(z * 10)) - 0.5;
        at.set(x + q(1) * r, y + q(2) * r * 0.8, -z + q(3) * r * 1.6).applyMatrix4(g.matrixWorld); ray.set(eye, at.clone().sub(eye).normalize());
        const hit = ray.intersectObject(g, true).find(h => h.face && seen(h.object) && !((h.object as THREE.Mesh).material as THREE.Material).transparent);
        if (!hit || hit.point.distanceTo(at) > r * 1.5) continue;
        const wide = (0.8 + hash2(k, 9) * 0.5) * (state === 2 ? 1.35 : 1), m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), this.torn ??= tear());
        const n = hit.face!.normal.clone().transformDirection(hit.object.matrixWorld); if (n.dot(ray.ray.direction) > 0) n.negate();
        m.position.copy(hit.point).addScaledVector(n, 0.015); m.lookAt(m.position.clone().add(n)); m.rotateZ((hash2(k, 4) - 0.5) * 0.7 + (n.x < 0 ? Math.PI : 0)); if (part === 'tail') trim(m, g); this.yard.add(m); this.holes.push(m);
      }
    }
  }
  places() { return this.table.places(this.camera); }
  get names() { return this.table.names; }

  /** The graphics chip has lost its memory: draw the light and the shadows of the room again. */
  relight() { this.relit = true; }
  draw(r: THREE.WebGLRenderer, dt: number, free: Free, sizes: { w: number; h: number }[]) {
    this.time += dt; look(this.camera, this.table.view(free), this.still ? 0 : this.time);
    this.table.fit(sizes, this.camera, JSON.stringify(free));
    const auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = true;
    if (this.relit) {
      this.relit = false; this.ambient.intensity = this.bright;
      // The room lights itself with what comes in through the window, so the view stands in it for that moment.
      const view = this.view!; this.scene.background = this.dark; this.scene.add(view); for (const o of view.children) if (o instanceof THREE.Light) o.visible = false;
      settle(r, this.scene, new THREE.Vector3(...EYE), this.ambient);
      for (const o of view.children) o.visible = true; this.yard.add(view); this.scene.background = null; this.sun!.shadow.needsUpdate = true;
    }
    develop(r, [this.yard, this.scene], this.camera);
    r.shadowMap.autoUpdate = auto;
  }
}
