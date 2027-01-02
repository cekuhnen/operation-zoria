import * as THREE from 'three';
import { count } from '../render/release';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FOV, fovAt } from '../render/world';
import { GRADE, LENS_HEAT, LENS_LIFT } from '../render/closeUp';
import { MIRROR_GLASS } from '../render/mirrors';
import { type Vec3, clamp, v3 } from '../sim/math';
import { GEAR_HEIGHT } from '../sim/flight';
import { lampPositions, layout } from './layout';
import type { Head } from './head';
import { COLD, Covers, FLYING, type Switch, type Switches } from '../sim/startup';
import { Body, handles, pedals } from './body';
import PILOT from './pilot.json';
import { lunch } from './lunch';
import { lid } from '../render/gripen';
import { ladder } from '../render/ladder';
import { SWING } from '../sim/climbOut';
import { BASE, BOW, BOX, HOOD, KEYS, CORNER, FACE, NOSE, TAIL, HOOP, LINER, wallAt, MIRROR_EDGE, mirrorZ, DESK, EYE, HEADREST, REAR, THROTTLE, PANEL, PLATE, SCREEN, SIGHT, SILL, SLOPE, WALL, arched, onBow, onPanel, toStage } from './seat';

type Paint = 'panel' | 'dark' | 'black' | 'hood' | 'metal' | 'key' | 'frame' | 'red' | 'olive' | 'strap' | 'paper' | 'yellow' | 'dot';
const PAINTS: Record<Paint, [color: number, rough: number, metal: number]> = {
  panel: [0x868d93, 0.6, 0.1], dark: [0x272c30, 0.7, 0.1], black: [0x0d1012, 0.8, 0], hood: [0x1e2123, 0.92, 0],
  metal: [0xa7afb5, 0.38, 0.35], key: [0x1f2427, 0.5, 0], frame: [0x2b3034, 0.45, 0.2], red: [0x9c3a2e, 0.5, 0],
  olive: [0x5d6b4c, 0.95, 0], strap: [0x82745a, 0.9, 0], paper: [0xd9d2b8, 0.9, 0], yellow: [0xd9a02c, 0.6, 0], dot: [0x2f8f5c, 0.5, 0],
};
const SHARP = 1.5;
/** How high the middle of the jet is above the floor when it stands on its wheels. */
const UP = GEAR_HEIGHT;
/** The line about which the canopy opens, along the left sill: the same one as in `lid` of render/gripen.ts. */
const HINGE = { x: -0.5 - EYE.x, y: 0.4 - EYE.y };
/** The handle that opens the canopy, on the right wall below the rail: its height, how far back, the size of its plate, how far that leans back, how far the lever turns to each side, its length, and how far from the bearing its slot runs. */
const OPENER = { y: -0.29, z: -0.12, w: 0.17, h: 0.092, lean: 0.22, turn: 0.85, long: 0.1, slot: 0.03 };
/** The covered buttons on the panels above the small screens: on which side, where across, and what is written below. `v` is how high they sit. */
export const BUTTONS: Record<Switch, { side: -1 | 1; x: number; name: string }> = { power: { side: -1, x: -0.01, name: 'POWER' }, engine: { side: -1, x: 0.035, name: 'ENGINE' }, fire: { side: 1, x: -0.035, name: 'FIRE EXT' }, weapons: { side: 1, x: 0.01, name: 'WEAPONS' } };
/** The colours of their lamps, and of a name that is not lit. */
const GREEN = 0x4dff9a, AMBER = 0xffb84d, RED = 0xff3b2a, UNLIT = 0x8d9994;
/** The colour in which a name is lit, or null while it is not. */
export function lit(k: Switch, w: Switches): number | null {
  if (k === 'engine') return w.engineLit === 'off' ? null : w.engineLit === 'starting' ? AMBER : GREEN;
  if (k === 'fire') return w.fireLit === 'off' ? null : w.fireLit === 'working' ? AMBER : RED;
  return (k === 'power' ? w.powerLit : w.weapons) ? GREEN : null;
}
const BUTTON = { v: 0.0965, keys: Object.keys(BUTTONS) as Switch[] };
/** A canvas that is drawn in the coordinates of the 1920x1080 stage, but only holds one part of it. */
function sheet(x: number, y: number, w: number, h: number) {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * SHARP), height: Math.round(h * SHARP) }), c = canvas.getContext('2d')!;
  c.setTransform(SHARP, 0, 0, SHARP, -x * SHARP, -y * SHARP);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; count(canvas);
  return { c, map, x, y, w, h, soft: false };
}
export type Sheet = ReturnType<typeof sheet>;
/** Paint a sheet on a new canvas from now on, and send it to the graphics chip as a new picture. */
function renew(s: Sheet) {
  // Its proper size, because the old canvas may have lost even that.
  const old = s.c.canvas, c = Object.assign(document.createElement('canvas'), { width: Math.round(s.w * SHARP), height: Math.round(s.h * SHARP) }).getContext('2d', { willReadFrequently: s.soft })!;
  c.setTransform(SHARP, 0, 0, SHARP, -s.x * SHARP, -s.y * SHARP); old.width = old.height = 0;
  s.c = c; count(c.canvas); s.map.dispose(); s.map.image = c.canvas; s.map.needsUpdate = true;
}
/** Where the mirrors are drawn before they are copied onto their glass. The panel covers this part of the picture. */
const BEHIND_PANEL = [{ x: 620, y: 700, w: 168, h: 280 }, { x: 1000, y: 700, w: 168, h: 280 }];

const flatVertex = `#include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
  }`;
const flatFragment = (body: string) => `#include <common>\n#include <logdepthbuf_pars_fragment>\n${body.replace('void main() {', 'void main() {\n#include <logdepthbuf_fragment>\n')}`;

/** The cockpit as a real space around the pilot's eye, drawn over the world. */
export class Room {
  readonly spots = BEHIND_PANEL;
  readonly main = sheet(BOX.x, BOX.top, BOX.w, BOX.bottom - BOX.top);
  readonly engine: Sheet;
  readonly horizon: Sheet;
  readonly lamps: Sheet;
  /** Which warning lamps are drawn lit now. */
  lampsLit = '';
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.03, 12);
  /** Where the head is, away from its resting place. */
  head: Vec3 = v3(0, 0, 0);
  private sun = new THREE.DirectionalLight();
  private sky = new THREE.HemisphereLight();
  private spill = new THREE.PointLight(0x8ff0c4, 0, 1.2);
  private flood = new THREE.PointLight(0xa8d8d0, 0, 2.4);
  private parts = new Map<Paint, THREE.BufferGeometry[]>();
  /** The small green lights on keys and frames. They need power too. */
  private keylights: THREE.MeshStandardMaterial[] = [];
  private glow: { value: number } = { value: 0 };
  private picture: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private glass: THREE.ShaderMaterial[] = [];
  private words = new Words();
  /** All lettering, as one mesh. */
  readonly letters: THREE.Mesh;
  readonly throttle = new THREE.Group();
  private stick = new THREE.Group();
  private skull!: THREE.Mesh;
  /** What belongs to the canopy: its bow, the mirrors and the hoop behind, and the rail beside the windscreen. Out of sight while the canopy is open. */
  private bow = new THREE.Group();
  /** What stays when the canopy opens: the hoop behind it, and the rail beside the windscreen. */
  private rest = new THREE.Group();
  /** The bow with its mirrors turns over to the left about hinges along the sill, and the frames and panes of the canopy with it. */
  private top = new THREE.Group();
  private outer: { swing(angle: number): void; group: THREE.Group; glass: THREE.Material[]; ladder: THREE.Object3D } | null = null;
  private pedals = [new THREE.Group(), new THREE.Group()];
  /** The pilot, as you see yourself. */
  readonly body: Body;

  constructor() {
    const { engine, horizon } = layout.sides!;
    this.engine = sheet(engine[0] - 8, engine[1] - 8, engine[2] + 16, engine[3] + 16);
    this.horizon = sheet(horizon[0] - 8, horizon[1] - 8, horizon[2] + 16, horizon[3] + 16);
    const lamps = lampPositions(layout.warningLamps), xs = lamps.map(p => p[0]), ys = lamps.map(p => p[1]), x = Math.min(...xs), y = Math.min(...ys);
    this.lamps = sheet(x, y, Math.max(...xs) - x + layout.warningLamps.w, Math.max(...ys) - y + layout.warningLamps.h);
    this.picture = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { shot: { value: null }, rows: { value: 0 }, heat: LENS_HEAT, lift: LENS_LIFT }, vertexShader: flatVertex, fragmentShader: flatFragment(GRADE) }));
    this.panel();
    this.hood();
    for (const side of [-1, 1] as const) { this.corner(side); this.wall(side); this.liner(side); }
    this.frame(true);
    this.sight();
    this.left(); this.right(); for (const side of [-1, 1] as const) this.slope(side);
    this.seat();
    this.shell();
    this.build(this.scene);
    this.working(); this.locker(); this.opener();
    this.frame(false); for (const side of [-1, 1] as const) this.mirror(side); this.build(this.bow);
    this.hoop(); for (const side of [-1, 1] as const) this.folds(side, true); this.build(this.rest);
    this.top.position.set(HINGE.x, HINGE.y, 0); this.bow.position.set(-HINGE.x, -HINGE.y, 0); this.top.add(this.bow); this.scene.add(this.top, this.rest);
    this.grip(); this.build(this.throttle);
    this.handle(); this.build(this.stick);
    this.pedals.forEach((g, i) => { this.pedal(i ? 1 : -1); this.build(g); });
    this.scene.add(this.throttle, this.stick, ...this.pedals);
    this.body = new Body(m => this.finish(m, 0.35));
    this.scene.add(this.body.group);
    this.letters = this.words.mesh(this.glow, m => this.finish(m, 0));
    this.scene.add(this.letters);
    const s = this.sun.shadow;
    this.sun.castShadow = true; s.mapSize.set(2048, 2048); s.bias = -0.0006; s.normalBias = 0.005;
    Object.assign(s.camera, { left: -1.15, right: 1.15, top: 1.15, bottom: -1.15, near: 0.1, far: 5 }); s.camera.updateProjectionMatrix();
    this.spill.position.set(0, -0.3, -0.52); this.flood.position.set(0, 0.2, 0.1);
    this.scene.add(this.sun, this.sun.target, this.sky, this.spill, this.flood);
  }

  /** Turn all parts collected so far into one mesh for each paint. */
  private build(into: THREE.Object3D) {
    for (const [name, list] of this.parts) {
      const [color, roughness, metalness] = PAINTS[name], m = new THREE.Mesh(mergeGeometries(list)!, this.finish(new THREE.MeshStandardMaterial({ color, roughness, metalness }), name === 'hood' ? 1.6 : 1));
      if (name === 'dot') { m.material.emissive.set(0x4dff9a); this.keylights.push(m.material); }
      for (const g of list) g.dispose();
      m.castShadow = m.receiveShadow = true;
      into.add(m);
    }
    this.parts.clear();
  }

  /** Fine grain on every surface, and less daylight the deeper down it is. */
  private finish<T extends THREE.MeshStandardMaterial>(m: T, grain: number): T {
    m.onBeforeCompile = s => {
      s.uniforms.grain = { value: grain };
      s.vertexShader = `varying vec3 vRoom;\n${s.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\n vRoom = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      s.fragmentShader = `varying vec3 vRoom; uniform float grain;
        float roomCell(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        ${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
          { float fine = roomCell(floor(vRoom * 1100.0)), broad = sin(vRoom.x * 41.0 + sin(vRoom.y * 57.0) * 2.0) * sin(vRoom.y * 33.0 + vRoom.z * 29.0);
            diffuseColor.rgb *= 1.0 + grain * (0.16 * (fine - 0.5) + 0.05 * broad); }`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          { float open = mix(0.28, 1.0, smoothstep(-0.7, -0.14, vRoom.y));
            if (vRoom.z < -0.665 && vRoom.y < -0.165) open *= mix(0.55, 1.0, smoothstep(0.0, 0.1, -0.165 - vRoom.y));
            reflectedLight.indirectDiffuse *= open; }`);
    };
    m.customProgramCacheKey = () => 'room';
    return m;
  }

  private add(paint: Paint, g: THREE.BufferGeometry, at?: THREE.Matrix4) {
    let n = g.index ? g.toNonIndexed() : g;
    if (at) n = n.applyMatrix4(at);
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal') n.deleteAttribute(k);
    if (!this.parts.has(paint)) this.parts.set(paint, []);
    this.parts.get(paint)!.push(n);
  }
  /** A box with soft edges, its middle at x, y, z of the frame `at`. */
  private box(paint: Paint, at: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, d: number, soft = 0.002) {
    this.add(paint, new RoundedBoxGeometry(w, h, d, 2, Math.min(soft, w / 2.1, h / 2.1, d / 2.1)), at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)));
  }
  /** A frame around an opening of w by h. */
  private ring(paint: Paint, at: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, rim: number, high: number, round = 0.006) {
    const outline = (p: THREE.Shape | THREE.Path, a: number, b: number, r: number) => { p.moveTo(-a + r, -b); p.lineTo(a - r, -b); p.quadraticCurveTo(a, -b, a, -b + r); p.lineTo(a, b - r); p.quadraticCurveTo(a, b, a - r, b); p.lineTo(-a + r, b); p.quadraticCurveTo(-a, b, -a, b - r); p.lineTo(-a, -b + r); p.quadraticCurveTo(-a, -b, -a + r, -b); };
    const s = new THREE.Shape(), hole = new THREE.Path(), bevel = Math.min(rim * 0.3, 0.003);
    outline(s, w / 2 + rim - bevel, h / 2 + rim - bevel, round); outline(hole, w / 2 + bevel, h / 2 + bevel, round * 0.5); s.holes.push(hole);
    this.add(paint, new THREE.ExtrudeGeometry(s, { depth: high - bevel, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 }), at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)));
  }
  private screw(at: THREE.Matrix4, x: number, y: number, z: number, turn: number, r = 0.0036) {
    const m = at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationZ(turn));
    this.add('metal', new THREE.CylinderGeometry(r * 0.8, r, 0.0024, 14).rotateX(Math.PI / 2), m);
    this.add('black', new THREE.BoxGeometry(r * 1.5, r * 0.3, 0.0006).translate(0, 0, 0.0013), m);
  }
  /** A flat piece cut to an outline, `z` to `z + deep` above the frame `at`. */
  private slab(paint: Paint, at: THREE.Matrix4, outline: [number, number][], z: number, deep: number) {
    const s = new THREE.Shape(outline.map(p => new THREE.Vector2(...p))), bevel = 0.002;
    this.add(paint, new THREE.ExtrudeGeometry(s, { depth: deep - bevel, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2 }), at.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, z)));
  }
  /** A black frame round a screen, with a row of small lit keys along the top and down both sides. */
  private bezel(at: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, rim: number, high: number, across: number, down: number, below = false) {
    this.ring('black', at, x, y, z, w, h, rim, high, 0.005);
    const size = rim * 0.62, spot = (u: number, v: number) => {
      this.box('key', at, x + u, y + v, z + high, size, size, 0.003, 0.001);
      this.add('dot', new THREE.CylinderGeometry(size * 0.23, size * 0.23, 0.0012, 10).rotateX(Math.PI / 2), at.clone().multiply(new THREE.Matrix4().makeTranslation(x + u, y + v, z + high + 0.0018)));
    };
    for (let i = 0; i < across; i++) for (const s of below ? [-1, 1] : [1]) spot(((i + 0.5) / across - 0.5) * w, s * (h + rim) / 2);
    for (let i = 0; i < down; i++) for (const s of [-1, 1]) spot(s * (w + rim) / 2, ((i + 0.5) / down - 0.5) * h);
  }
  private tube(paint: Paint, points: [number, number, number][], r: number, side = 1) {
    this.add(paint, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(side * x, y, z))), 40, r, 8));
  }
  /** A solid with flat faces: four corners in front, going round, and the same four at the back. */
  private solid(paint: Paint, front: Vec3[], back: Vec3[]) {
    const p = [...front, ...back], mid = p.map(q => new THREE.Vector3(q.x, q.y, q.z)).reduce((a, q) => a.add(q)).divideScalar(8), pos: number[] = [];
    for (const f of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      const [a, b, c, d] = f.map(i => new THREE.Vector3(p[i].x, p[i].y, p[i].z)), out = b.clone().sub(a).cross(c.clone().sub(a)).dot(a.clone().sub(mid)) > 0;
      for (const q of out ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) pos.push(q.x, q.y, q.z);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    this.add(paint, g);
  }
  private rod(paint: Paint, a: Vec3, b: Vec3, r: number) {
    const from = new THREE.Vector3(a.x, a.y, a.z), way = new THREE.Vector3(b.x, b.y, b.z).sub(from), long = way.length();
    this.add(paint, new THREE.CylinderGeometry(r, r, long, 8).translate(0, long / 2, 0), new THREE.Matrix4().compose(from, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.normalize()), new THREE.Vector3(1, 1, 1)));
  }
  private glowing = new Map<Sheet, THREE.MeshBasicMaterial>();
  /** How bright each display is, from 0 to 1. They are all at 1 in the game; the opening film wakes them one after another. */
  shine(main: number, engine: number, horizon: number, lamps: number) { for (const [s, k] of [[this.main, main], [this.engine, engine], [this.horizon, horizon], [this.lamps, lamps]] as const) this.glowing.get(s)?.color.setScalar(k); }
  /** A lit picture on a flat glass. */
  private lit(s: Sheet, at: THREE.Matrix4, x: number, y: number, z: number, w: number, h: number, part?: { x: number; y: number; w: number; h: number }) {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    if (part) for (let i = 0; i < uv.count; i++) uv.setXY(i, (part.x - s.x + uv.getX(i) * part.w) / s.w, 1 - (part.y - s.y + (1 - uv.getY(i)) * part.h) / s.h);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: s.map, transparent: s === this.main }));
    m.applyMatrix4(at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z)));
    this.scene.add(m); this.glowing.set(s, m.material);
    return m;
  }

  /** The panel's own frame: x right, y up along the panel, z out towards the pilot. */
  private readonly plate = new THREE.Matrix4().makeTranslation(0, PANEL.y, PANEL.z).multiply(new THREE.Matrix4().makeRotationX(-PANEL.tilt));

  private panel() {
    const at = this.plate, y = -SCREEN.down, { w, h } = SCREEN;
    this.box('dark', at, 0, -0.175, -0.018, 0.69, 0.35, 0.02);
    // A light grey plate, with room for a column of keys on both sides of the display
    this.slab('panel', at, [[-0.347, -0.36], [0.347, -0.36], [0.347, -0.01], [0.29, 0.022], [0.165, 0.022], [0.165, 0], [-0.165, 0], [-0.165, 0.022], [-0.29, 0.022], [-0.347, -0.01]], -0.011, 0.014);
    this.box('black', at, 0, y, 0.0032, w + 0.012, h + 0.012, 0.002, 0.001);
    this.bezel(at, 0, y, 0.003, w, h, 0.0165, 0.009, 22, 11);
    this.lit(this.main, at, 0, y, 0.0062, w, h).renderOrder = 2;
    this.picture.applyMatrix4(at); this.picture.visible = false; this.scene.add(this.picture);
    for (const side of [-1, 1]) for (const [u, v] of [[0.278, 0.018], [0.195, 0.018], [0.2, -0.305]]) this.screw(at, side * u, v, 0.0035, side + v * 40);
    // Left of the display a column of lit keys, right of it a slotted vent. Both are shapes only.
    this.box('black', at, -0.3325, -0.062, 0.0035, 0.0215, 0.098, 0.003, 0.0012);
    for (let i = 0; i < 6; i++) { this.box('key', at, -0.3325, -0.0215 - i * 0.0162, 0.0065, 0.0155, 0.0135, 0.005, 0.0016); this.box('dot', at, -0.3325, -0.0215 - i * 0.0162, 0.0093, 0.007, 0.0018, 0.0008, 0.0002); }
    for (let i = 0; i < 10; i++) this.box('black', at, 0.3325, -0.0165 - i * 0.0101, 0.0032, 0.0205, 0.005, 0.002, 0.0008);
    this.words.put('stripes', at, 0.25, 0.012, 0.0036, 0.012);
    // Under the display: a box between the knees, and one on each pedestal
    this.box('panel', at, 0, -0.345, 0.012, 0.2, 0.085, 0.05, 0.004);
    for (const i of [-1, 1]) for (const v of [-0.316, -0.374]) this.screw(at, i * 0.088, v, 0.0375, i + v * 9);
  }
  /** The middle of the slope in front of a console: x to the right, y up the slope, z out of it. With it its corners there: inner and outer at the fold, then outer and inner at the console. */
  private ramp(side: -1 | 1) {
    const { fold, half, to } = SLOPE, right = new THREE.Vector3(Math.cos(DESK.tip), side * Math.sin(DESK.tip), 0), top = new THREE.Vector3(side * fold.x, fold.y, fold.z), low = new THREE.Vector3(side * DESK.x, DESK.y, to);
    const corners = [[top, -half], [top, half], [low, DESK.w / 2], [low, -DESK.w / 2]].map(([p, k]) => (p as THREE.Vector3).clone().addScaledVector(right, side * (k as number)));
    const up = top.clone().sub(low); up.addScaledVector(right, -up.dot(right)).normalize();
    const at = new THREE.Matrix4().makeBasis(right, up, right.clone().cross(up)).setPosition(top.clone().add(low).multiplyScalar(0.5)), back = at.clone().invert();
    return { at, corners, flat: corners.map((p): [number, number] => { const q = p.clone().applyMatrix4(back); return [q.x, q.y]; }) };
  }
  /** That outline made smaller: by `sides` on the left and right, and by `ends` above and below. */
  private inset(flat: [number, number][], side: number, sides: number, ends: number) {
    const [ri, ro, bo, bi] = flat, across = (a: [number, number], b: [number, number], y: number) => a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), top = ri[1] - ends, low = bi[1] + ends;
    return [[across(ri, bi, top) + side * sides, top], [across(ro, bo, top) - side * sides, top], [across(ro, bo, low) - side * sides, low], [across(ri, bi, low) + side * sides, low]] as [number, number][];
  }
  /** Joins a pedestal to its console: grey sheet folded in two steps and getting wider, closed towards the legs, and dark sheet out to the side panel. On the right there is a lid in it. */
  private slope(side: -1 | 1) {
    const { at, corners: [ri, ro, bo, bi], flat } = this.ramp(side), face = this.plates[side], on = (x: number, y: number, z = 0) => new THREE.Vector3(side * x, y, z).applyMatrix4(face);
    const ti = on(-FACE.x, -0.102), to = on(FACE.x, -0.102), I = new THREE.Vector3(0, -0.006, -0.004), sunk = (p: THREE.Vector3) => p.clone().add(I);
    this.solid('panel', [ti, to, ro, ri], [ti, to, ro, ri].map(sunk));
    const s = new THREE.Shape(flat.map(p => new THREE.Vector2(...p)));
    if (side > 0) s.holes.push(new THREE.Path(this.inset(flat, side, 0.014, 0.014).map(p => new THREE.Vector2(...p))));
    this.add('panel', new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0012, bevelOffset: -0.0012, bevelThickness: 0.0012, bevelSegments: 2 }).translate(0, 0, -0.0052), at);
    for (const [x, y] of this.inset(flat, side, 0.0065, 0.0065)) this.screw(at, x, y, 0.0008, x * 40 + y * 60, 0.0026);
    // Down to the floor on the side of the legs, and on the far side
    const down = (p: THREE.Vector3) => p.clone().setY(-0.84), into = (p: THREE.Vector3, k: number) => p.clone().setX(p.x + side * k);
    for (const [a, b] of [[ti, ri], [ri, bi]]) this.solid('panel', [a, b, down(b), down(a)], [a, b, down(b), down(a)].map(p => into(p, 0.005)));
    // Out to the side panel and never above its edge, from beside the small screen down to the console
    const line = ({ y, z }: THREE.Vector3) => { const i = Math.max(1, LINER.findIndex(p => p[2] >= z)), [a, b] = [LINER[i - 1], LINER[i]], k = clamp((z - a[2]) / (b[2] - a[2]), 0, 1), on = (j: 0 | 1) => a[j] + (b[j] - a[j]) * k; return new THREE.Vector3(side * (on(0) + 0.004), Math.min(y, on(1) - 0.014), z); };
    const outer = [on(FACE.x - 0.002, FACE.low - 0.012, -0.006), on(FACE.x - 0.002, -0.102, -0.006), into(ro, -0.002), into(bo, -0.002)].map((p, i) => i < 2 ? p : p.setY(p.y - 0.005));
    for (let i = 0; i < 3; i++) { const [a, b] = [outer[i], outer[i + 1]], sheet = [a, b, line(b), line(a)]; this.solid('frame', sheet, sheet.map(sunk)); }
  }

  /** The lid in the slope on the right, hinged on the side of the wall, and what somebody keeps under it. */
  private lid = new THREE.Group();
  private lunch = new THREE.Group();
  private open = false;
  /** The corners of the lid, for a click on it. */
  readonly hatch: Vec3[] = [];
  /** Open the lid or shut it. Returns whether it is open now. */
  lift() { return this.open = !this.open; }
  private swing(angle: number) { this.lid.rotation.y = angle < 0.002 ? 0 : angle; this.lunch.visible = this.lid.rotation.y > 0; }
  private locker() {
    const { at, flat } = this.ramp(1), rim = this.inset(flat, 1, 0.0105, 0.0105), [ri, ro, bo, bi] = rim, deep = 0.062;
    for (const [x, y] of rim) { const p = new THREE.Vector3(x, y, 0).applyMatrix4(at); this.hatch.push(v3(p.x, p.y, p.z)); }
    // The lid, in a frame that lies along its hinge
    const hinge = new THREE.Matrix4().makeRotationZ(Math.atan2(bo[0] - ro[0], ro[1] - bo[1])).setPosition((ro[0] + bo[0]) / 2, (ro[1] + bo[1]) / 2, 0.003), local = hinge.clone().invert();
    this.slab('panel', local, rim, 0.0008, 0.005);
    this.slab('dark', local, this.inset(flat, 1, 0.017, 0.017), -0.004, 0.004);
    const long = Math.hypot(ro[0] - bo[0], ro[1] - bo[1]), latch = local.clone().multiply(new THREE.Matrix4().makeRotationZ(Math.atan2(bi[0] - ri[0], ri[1] - bi[1])).setPosition((ri[0] + bi[0]) / 2, (ri[1] + bi[1]) / 2, 0));
    this.box('black', latch, 0.012, 0, 0.0056, 0.015, 0.034, 0.002, 0.0008); this.box('metal', latch, 0.0105, 0, 0.0072, 0.006, 0.026, 0.004, 0.0015);
    for (const y of [-0.32, 0.32]) this.add('metal', new THREE.CylinderGeometry(0.0032, 0.0032, 0.024, 12), new THREE.Matrix4().makeTranslation(0, y * long, 0.0012));
    this.build(this.lid);
    const seat = new THREE.Group(); seat.applyMatrix4(at.clone().multiply(hinge)); seat.add(this.lid); this.scene.add(seat);
    // The box under it, lined with felt
    const hole = this.inset(flat, 1, 0.0135, 0.0135), none = new THREE.Matrix4(), wide = this.inset(flat, 1, 0.0105, 0.0105);
    const ring = new THREE.Shape(wide.map(p => new THREE.Vector2(...p))); ring.holes.push(new THREE.Path(hole.map(p => new THREE.Vector2(...p))));
    this.add('dark', new THREE.ExtrudeGeometry(ring, { depth: deep, bevelEnabled: false }).translate(0, 0, -deep - 0.004));
    this.slab('olive', none, wide, -deep - 0.006, 0.004);
    this.build(this.lunch); this.lunch.add(lunch((m, grain) => this.finish(m, grain))); this.lunch.applyMatrix4(at); this.scene.add(this.lunch); this.swing(0);
  }

  private hood() {
    // One folded black sheet. It stands free around the panel, and runs on into the nose of the jet.
    const { lip, face } = HOOD, runs = [HOOD.edge, HOOD.mid, HOOD.nose, HOOD.tip];
    // The same line on the inside of the sheet
    const inner = (line: typeof HOOD.edge) => line.map(([x, y, z], i) => {
      const n = [line[i - 1] && [line[i - 1], line[i]], line[i + 1] && [line[i], line[i + 1]]].filter(Boolean).map(([a, b]) => { const u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v); return [v / l, -u / l]; });
      const nx = n.reduce((q, e) => q + e[0], 0) / n.length, ny = n.reduce((q, e) => q + e[1], 0) / n.length, k = face / (nx * nx + ny * ny);
      return [i ? x + nx * k : 0, y + ny * k, z];
    });
    const inside = runs.map(inner);
    for (const s of [-1, 1]) for (let i = 0; i < HOOD.edge.length - 1; i++) {
      const cut = (j: number) => [runs[j][i], runs[j][i + 1], inside[j][i + 1], inside[j][i]].map(([x, y, z]) => v3(s * x, y, z));
      for (let j = 0; j < runs.length - 1; j++) this.solid(i < 2 ? 'hood' : 'frame', cut(j), cut(j + 1));
      // Its rolled edge catches the light. Beyond the third fold it belongs to the side panel.
      if (i > 2) continue;
      const [a, b] = [i, i + 1].map(k => { const p = HOOD.edge[k], q = inside[0][k]; return v3(s * (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, p[2]); });
      this.rod('panel', i ? a : v3(s * KEYS.w / 2, a.y, lip), b, 0.0026);
      if (i > 1) this.rod('frame', v3(a.x, a.y, a.z - 0.004), v3(b.x, b.y, b.z - 0.004), 0.0065);
    }
    // The key block in the middle of the shield. Its lit keys are the four warning lamps, in one row.
    const I = new THREE.Matrix4(), { y, z, w: wide, h: high } = KEYS, spots = lampPositions(layout.warningLamps), s = this.lamps;
    this.box('key', I, 0, y, z - 0.03, wide, high, 0.06, 0.003);
    const last = spots.length - 1, a = spots[0][0], b = spots[last][0] + layout.warningLamps.w, w = 0.212, k = w / (b - a), tall = layout.warningLamps.h * k;
    this.box('black', I, 0, y, z, w + 0.004, tall + 0.0015, 0.002, 0.0008);
    this.lit(s, I, 0, y, z + 0.0013, w, tall, { x: a, y: spots[0][1], w: b - a, h: layout.warningLamps.h });
    for (let i = 0; i < last; i++) this.box('key', I, ((spots[i][0] + layout.warningLamps.w + spots[i + 1][0]) / 2 - (a + b) / 2) * k, y, z + 0.002, 0.0026, tall + 0.0005, 0.004, 0.0008);
    for (const side of [-1, 1]) {
      // Small keys on both sides of the lamps, shapes only
      for (let i = 0; i < 3; i++) for (const row of [-1, 1]) { const x = side * (w / 2 + 0.0135 + i * 0.0175), v = y + row * 0.0066; this.box('frame', I, x, v, z + 0.0008, 0.015, 0.011, 0.003, 0.001); this.box('dot', I, x, v + 0.0008, z + 0.0024, 0.006, 0.0016, 0.0008, 0.0002); }
      this.add('black', new THREE.CylinderGeometry(0.0085, 0.0085, 0.022, 20).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(side * (wide / 2 + 0.01), y - 0.006, z - 0.012));
    }
  }

  /** Moves something towards the eye without changing how it looks from there. */
  private readonly nearer = new THREE.Matrix4().makeScale(CORNER.near, CORNER.near, CORNER.near);
  /** The small screens lie parallel to the main display, each on a pedestal that stands in front of the panel. Above each of them is a small panel with covered switches, shapes only. */
  private corner(side: -1 | 1) {
    const p = onPanel(side * (PANEL.tilt ? CORNER.x : 0.377), CORNER.down, 0.022), s = side < 0 ? this.engine : this.horizon;
    const at = new THREE.Matrix4().makeTranslation(p.x, p.y, p.z).multiply(new THREE.Matrix4().makeRotationX(-PANEL.tilt)).premultiply(this.nearer), w = 0.09, h = w * s.h / s.w;
    // The body of the pedestal is of the same grey metal and runs back to the panel, so that both look like one piece. It narrows on the way, so that it never covers the main display.
    const body = (z: number, inner: number, top: number) => [[inner, top], [-0.055, top], [-0.055, -0.47], [inner, -0.47]].map(([x, y]) => { const q = new THREE.Vector3(-side * x, y, z).applyMatrix4(at); return v3(q.x, q.y, q.z); });
    this.solid('panel', body(-0.018, 0.055, 0.082), body(-0.11, 0.01, 0.062));
    // The outer top corner is cut off, to fit under the shield.
    this.slab('panel', at, ([[-FACE.x, -0.102], [FACE.x, -0.102], [FACE.x, FACE.low], [FACE.flat, FACE.top], [-FACE.x, FACE.top]] as [number, number][]).map(([x, y]) => [side * x, y]), -0.022, 0.022);
    this.box('black', at, 0, 0, 0.0003, w + 0.006, h + 0.006, 0.002, 0.001);
    this.bezel(at, 0, 0, 0, w, h, 0.0095, 0.007, 5, 6, true);
    this.lit(s, at, 0, 0, 0.0022, w, h);
    // Above the screen, on the left: POWER and ENGINE. On the right: the fire extinguisher and the weapons. The buttons under the covers all work.
    const v = BUTTON.v; this.plates[side] = at;
    for (const k of BUTTON.keys) {
      const { x, name, side: on } = BUTTONS[k]; if (on !== side) continue;
      this.label(k, name, at, x, 0.0745, 0.0006, 0.0078);
      const p = new THREE.Vector3(x, v, 0.006).applyMatrix4(at); this.switches[k] = v3(p.x, p.y, p.z);
      this.box('black', at, x, v, 0.0012, 0.0225, 0.0285, 0.003, 0.001);
    }
    for (const i of [-1, 1]) this.screw(at, i * 0.0515, -0.095, 0.0008, i * 2, 0.0026);
  }

  /** Black walls. Along them run a bright rod and two cables, and above them the canopy rail with two rows of round bolts. */
  private wall(side: -1 | 1) {
    const I = new THREE.Matrix4(), x = side * WALL;
    this.box('hood', I, side * (WALL + 0.015), -0.56, -0.25, 0.03, 0.7, 0.7, 0.004);
    this.box('frame', I, side * (WALL + 0.012), SILL + 0.006, -0.25, 0.056, 0.022, 0.7, 0.001);
    this.box('frame', I, side * (WALL + 0.004), SILL - 0.021, -0.25, 0.03, 0.03, 0.7, 0.001);
    const bolt = (y: number, z: number, r: number) => {
      this.add('black', new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.002, 14).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(side * (wallAt(z) - 0.0115), y, z));
      this.add('metal', new THREE.CylinderGeometry(r * 0.7, r, 0.004, 14).rotateZ(side * Math.PI / 2), new THREE.Matrix4().makeTranslation(side * (wallAt(z) - 0.0125), y, z));
    };
    this.folds(side, false);
    const [, from, to] = NOSE;
    for (let i = 1; i < 12; i++) { const k = i / 12, [x, y, z] = from.map((v, j) => v + (to[j] - v) * k); this.add('metal', new THREE.SphereGeometry(0.0036, 10, 8), new THREE.Matrix4().makeTranslation(side * (x - 0.011), y - (i % 2 ? 0.014 : 0.027), z)); }
    for (let z = -0.558; z < REAR - 0.04; z += 0.042) { bolt(SILL - 0.014, z, 0.0042); bolt(SILL - 0.029, z + 0.021, 0.0033); }
    for (const z of [0.42, 0.7]) this.box('frame', I, side * (wallAt(z) - 0.006), -0.52, z, 0.016, 0.54, 0.018, 0.003);
    const along = (off: number, y: number, ...zs: number[]) => zs.map((z): [number, number, number] => [side * (wallAt(z) - off), y, z]);
    this.tube('metal', [...along(0.02, SILL + 0.024, 1.24, 1.05, 0.85, 0.65, 0.45, 0.2), [x - side * 0.02, SILL + 0.024, -0.3], [x - side * 0.022, SILL + 0.02, -0.56]], 0.0045);
    for (const z of [-0.5, -0.2, 0.1, 0.4, 0.7, 1]) this.box('key', I, side * (wallAt(z) - 0.016), SILL + 0.021, z, 0.022, 0.016, 0.02, 0.003);
    this.tube('black', [...along(0.014, -0.268, 0.75, 0.55, 0.35), [x - side * 0.018, -0.268, 0.1], [x - side * 0.018, -0.272, -0.45], [x - side * 0.018, -0.29, -0.62], [x - side * 0.075, -0.36, -0.78]], 0.006);
    this.tube('key', [...along(0.012, -0.282, 0.75, 0.55, 0.35), [x - side * 0.016, -0.282, 0.1], [x - side * 0.016, -0.286, -0.45], [x - side * 0.016, -0.305, -0.62], [x - side * 0.075, -0.39, -0.78]], 0.005);
    // Where the canopy locks: a small cylinder, and an oval hole in the plate ahead of it
    this.add('metal', new THREE.CylinderGeometry(0.0095, 0.0095, 0.05, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(side * (WALL - 0.024), SILL - 0.002, -0.4));
    this.add('black', new THREE.CylinderGeometry(0.0105, 0.0105, 0.012, 20).rotateX(Math.PI / 2), new THREE.Matrix4().makeTranslation(side * (WALL - 0.024), SILL - 0.002, -0.4));
    this.box('dark', I, side * (WALL - 0.014), SILL - 0.05, -0.5, 0.004, 0.044, 0.1, 0.0018);
    this.add('black', new THREE.CylinderGeometry(0.015, 0.015, 0.002, 28).rotateZ(Math.PI / 2).scale(1, 0.8, 1.9), new THREE.Matrix4().makeTranslation(side * (WALL - 0.0165), SILL - 0.05, -0.5));
  }

  /** Where the walls close in ahead of the canopy and behind the seat; with `nose`, only the outer part beside the windscreen, which is wider than the jet's skin there. */
  private folds(side: -1 | 1, nose: boolean) {
    // Ahead of the canopy the wall and its rail close in towards the nose, so the shield stands free between them. Behind the seat they close in to the spine.
    for (const line of nose ? [NOSE] : [NOSE, TAIL]) for (let i = 0; i < line.length - 1; i++) {
      const strip = (paint: Paint, near: number, far: number, top: number, low: number) => { const [a, b] = [line[i], line[i + 1]].map(([x, y, z]) => [[near, top], [far, top], [far, low], [near, low]].map(([u, v]) => v3(side * (x + u), Math.max(y + v, -0.91), z))); this.solid(paint, a, b); };
      if (nose) { strip('frame', -0.016, 0.04, 0.017, -0.005); strip('hood', 0.004, 0.03, 0, -0.7); continue; }
      strip('hood', 0, line === TAIL ? 0.03 : 0.004, 0, -0.7); if (line === TAIL) strip('frame', -0.016, 0.04, 0.017, -0.005); strip('frame', -0.011, 0.019, -0.006, -0.036);
    }
  }

  /** The side panel: one long black plate from the shield beside the display to behind the seat, with a shelf between it and the canopy rail. */
  private liner(side: -1 | 1) {
    const line = new THREE.CatmullRomCurve3(LINER.map(([x, y, z]) => new THREE.Vector3(x, y, z)), false, 'centripetal'), at = line.getSpacedPoints(48);
    /** A smooth strip between two edges, facing `out`. */
    const strip = (paint: Paint, a: THREE.Vector3[], b: THREE.Vector3[], out: THREE.Vector3) => {
      const pos = a.flatMap((p, i) => [side * p.x, p.y, p.z, side * b[i].x, b[i].y, b[i].z]), index: number[] = [], m = Math.floor(a.length / 2), v = (p: THREE.Vector3) => p.clone().setX(side * p.x);
      const turn = v(b[m]).sub(v(a[m])).cross(v(a[m + 1]).sub(v(a[m]))).dot(out.clone().setX(side * out.x)) > 0;
      for (let i = 0; i < a.length - 1; i++) { const q = i * 2; index.push(...turn ? [q, q + 1, q + 2, q + 1, q + 3, q + 2] : [q, q + 2, q + 1, q + 1, q + 2, q + 3]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
      this.add(paint, g);
    };
    strip('frame', at, at.map(p => p.clone().setY(-0.74)), new THREE.Vector3(-1, 0, 0));
    const back = at.filter(p => p.z >= HOOD.edge[4][2] - 1e-3);
    strip('hood', back, back.map(p => new THREE.Vector3(wallAt(p.z) + 0.01, p.y, p.z)), new THREE.Vector3(0, 1, 0));
    // The rolled edge of the shield goes on along it.
    const edge = (r: number, dy: number, paint: Paint) => this.add(paint, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at.map(p => new THREE.Vector3(side * p.x, p.y + dy, p.z))), 96, r, 8));
    edge(0.0065, -0.006, 'frame'); edge(0.0026, -0.002, 'panel');
    const inward = new THREE.Matrix4().makeRotationY(-side * Math.PI / 2);
    for (const z of [-0.44, -0.3, -0.16, -0.02, 0.12, 0.26]) { const p = at.reduce((a, q) => Math.abs(q.z - z) < Math.abs(a.z - z) ? q : a); this.screw(inward.clone().setPosition(side * (p.x - 0.001), p.y - 0.035, p.z), 0, 0, 0, z * 40, 0.0032); }
  }

  /** The round bow of the windscreen, and just behind it the wider bow of the canopy. A dark web between them carries the mirrors. */
  private frame(windscreen: boolean) {
    const N = 90, low = -0.05, turn = (i: number) => low + (Math.PI - 2 * low) * i / N, spot = (t: number, w: number, deep = 0) => { const p = onBow(t, w), k = 1 - deep / p.z; return new THREE.Vector3(p.x * k, p.y * k, p.z * k); };
    const hoop = (w: number) => new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => spot(turn(i * N / 40), w)));
    const inner = hoop(0), outer = hoop(1);
    if (windscreen) {
      this.beam('frame', inner, 0.021, 0.0105, 0.004, 0, BOW.y); this.beam('metal', inner, 0.0015, 0.011, 0.0005, 0.0165, BOW.y);
      return;
    }
    this.beam('frame', outer, 0.02, 0.0095, 0.004, 0, BOW.y);
    const pos: number[] = [], index: number[] = [];
    for (let i = 0; i <= N; i++) {
      pos.push(...spot(turn(i), 0, 0.02).toArray(), ...spot(turn(i), 1, 0.02).toArray());
      if (i < N) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const web = new THREE.BufferGeometry(); web.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); web.setIndex(index); web.computeVertexNormals();
    this.add('dark', web);
    // On the web: x across it, y along it, z towards the pilot
    const place = (t: number) => {
      const y = spot(t + 0.01, 0.5, 0.02).sub(spot(t - 0.01, 0.5, 0.02)).normalize(), x = spot(t, 1, 0.02).sub(spot(t, 0, 0.02)), z = x.cross(y).normalize();
      if (z.z < 0) z.negate();
      return new THREE.Matrix4().makeBasis(y.clone().cross(z), y, z).setPosition(spot(t, 0.5, 0.02));
    };
    for (const s of [0, 1]) {
      const from = (deg: number) => place(s ? Math.PI - deg * Math.PI / 180 : deg * Math.PI / 180), latch = from(9);
      // A tall latch under the mirror, and a small one near the top
      this.box('frame', latch, 0, 0, 0.004, 0.026, 0.084, 0.012, 0.004); this.box('black', latch, 0, 0.004, 0.0102, 0.011, 0.062, 0.002, 0.0008); this.screw(latch, 0, -0.035, 0.0108, s, 0.003);
      const high = from(74); this.box('frame', high, 0, 0, 0.006, 0.03, 0.05, 0.016, 0.004); this.box('black', high, 0, 0, 0.0142, 0.012, 0.03, 0.002, 0.0008);
      for (const deg of [1, 60, 66, 84]) for (const x of [-0.014, 0.014]) this.screw(from(deg), x, 0, 0.001, deg + x * 90, 0.0034);
    }
  }
  /** The hoop at the end of the canopy, and the bulkhead under it. The spine of the jet goes on from here. */
  private hoop() {
    const arch = (w: number, top: number, z: number) => Array.from({ length: 33 }, (_, i) => { const t = Math.PI * i / 32; return new THREE.Vector3(-Math.cos(t) * w, SILL + Math.sin(t) ** 0.8 * (top - SILL), z); });
    const rear = new THREE.CatmullRomCurve3(arch(HOOP.w, HOOP.top, HOOP.z));
    this.beam('frame', rear, 0.024, 0.012, 0.004, 0, SILL);
    this.beam('black', rear, 0.005, 0.008, 0.002, -0.028, SILL);
    const wall = new THREE.Shape(arch(HOOP.w - 0.004, HOOP.top - 0.004, 0).map(p => new THREE.Vector2(p.x, p.y)));
    wall.lineTo(HOOP.w, -0.5); wall.lineTo(-HOOP.w, -0.5);
    const back = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, HOOP.z + 0.004);
    // A little ahead of the end of the spine, which is seen here too when you climb out.
    this.add('dark', new THREE.ShapeGeometry(wall), back);
    for (const x of [-0.18, 0, 0.18]) this.box('frame', back, x, -0.1, 0.004, 0.02, 0.24 - Math.abs(x) * 0.35, 0.012, 0.003);
    for (const s of [-1, 1]) this.box('metal', new THREE.Matrix4(), s * (HOOP.w - 0.018), -0.185, HOOP.z - 0.05, 0.026, 0.04, 0.08, 0.006);
  }
  /** Along a beam: which way is across it (towards the pilot) and which way is out of the cockpit. */
  private axes(curve: THREE.Curve<THREE.Vector3>, t: number, middle: number) {
    const along = curve.getTangentAt(t), out = curve.getPointAt(t).setZ(0).add(new THREE.Vector3(0, -middle, 0));
    out.addScaledVector(along, -out.dot(along)).normalize();
    const across = new THREE.Vector3().crossVectors(along, out).normalize();
    if (across.z < 0) across.negate();
    return { across, out };
  }
  private beam(paint: Paint, curve: THREE.Curve<THREE.Vector3>, a: number, b: number, cut: number, shift: number, middle = -0.06) {
    const N = 90, ring = [[-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut], [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut]];
    const at = Array.from({ length: N + 1 }, (_, i) => ({ p: curve.getPointAt(i / N), ...this.axes(curve, i / N, middle) }));
    ring.forEach((from, k) => {
      const to = ring[(k + 1) % ring.length], pos: number[] = [], index: number[] = [];
      for (const { p, across, out } of at) for (const [u, v] of [from, to]) pos.push(...p.clone().addScaledVector(across, u + shift).addScaledVector(out, v).toArray());
      for (let i = 0; i < N; i++) { const q = i * 2; index.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
      this.add(paint, g);
    });
  }

  /** A tall mirror shaped like a drop, set into the web between the two bows. */
  private mirror(side: -1 | 1) {
    const at = (x: number, y: number, up = 0) => new THREE.Vector3(side * x, y, mirrorZ(x, y) + up);
    const edge = new THREE.CatmullRomCurve3(MIRROR_EDGE.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal').getPoints(96);
    this.add('key', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edge.slice(0, -1).map(p => at(p.x, p.y)), true), 160, 0.0052, 8, true));
    const g = new THREE.ShapeGeometry(new THREE.Shape(edge.map(p => new THREE.Vector2(side * p.x, p.y)))), p = g.attributes.position, uv = g.attributes.uv;
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); uv.setXY(i, (x - min.x) / (max.x - min.x), (y - min.y) / (max.y - min.y)); p.setZ(i, mirrorZ(x, y) + 0.002); }
    const m = new THREE.ShaderMaterial({ uniforms: { shot: { value: null } }, vertexShader: flatVertex, fragmentShader: flatFragment(MIRROR_GLASS), side: THREE.DoubleSide });
    this.glass.push(m); this.bow.add(new THREE.Mesh(g, m));
  }

  /** The head-up display: a flat box on the shield, two plates cut out like an N, and two arched glasses between them. The marks on it are drawn at infinity, so they are not part of this. */
  private sight() {
    const I = new THREE.Matrix4(), { w, top, front, low, back } = BASE, half = w / 2, slope = (low - top) / (front - back), on = (z: number) => top + (front - z) * slope;
    // The box. Its front edge is rolled and stands out over the key block.
    const cut = (z: number, deep: number) => [v3(-half, on(z), z), v3(half, on(z), z), v3(half, on(z) - deep, z), v3(-half, on(z) - deep, z)];
    this.solid('hood', cut(front - 0.003, 0.005), cut(back, 0.03)); this.rod('frame', v3(-half, top - 0.0028, front - 0.003), v3(half, top - 0.0028, front - 0.003), 0.0028);
    for (const s of [-1, 1]) this.solid('frame', [v3(s * half, on(-0.655), -0.655), v3(s * (half - 0.006), on(-0.655), -0.655), v3(s * (half - 0.006), -0.18, -0.655), v3(s * half, -0.18, -0.655)], [v3(s * half, low, back), v3(s * (half - 0.006), low, back), v3(s * (half - 0.006), -0.19, back), v3(s * half, -0.19, back)]);
    const lid = new THREE.Matrix4().makeRotationX(-Math.PI / 2 + Math.atan(slope)).setPosition(0, on(-0.76), -0.76);
    // The projector lies sunk in the box, under a green pane.
    this.box('black', lid, 0, 0, 0, 0.25, 0.05, 0.0012, 0.0005);
    for (const s of [-1, 1]) for (const y of [-0.114, 0.026]) this.screw(lid, s * (half - 0.008), y, 0.0004, s + y * 50, 0.0024);
    // Both plates: cut from the side, then set upright along the jet.
    const { thick, leg, bend, tip, rest, holes } = PLATE, s = new THREE.Shape(), bevel = 0.0012;
    s.moveTo(leg[0], leg[1]); s.bezierCurveTo(bend[0][0], bend[0][1], bend[1][0], bend[1][1], tip[0], tip[1]); for (const [a, y] of rest) s.lineTo(a, y); s.closePath();
    for (const h of holes) s.holes.push(new THREE.Path(h.map(([a, y]) => new THREE.Vector2(a, y))));
    for (const side of [-1, 1]) {
      const inner = SIGHT.foot.x;
      // The shape's x runs ahead and its depth to the right.
      this.add('frame', new THREE.ExtrudeGeometry(s, { depth: thick - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 16 }).translate(0, 0, bevel).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2)), I.clone().makeTranslation(side > 0 ? inner : -inner - thick, 0, 0));
      for (const y of [-0.1, 0]) this.screw(I, side * (inner + thick / 2), y, y < -0.05 ? -0.6515 : -0.6385, y * 30, 0.0026);
      this.box('panel', I, side * (inner + thick / 2), on(-0.73) + 0.008, -0.727, thick + 0.004, 0.016, 0.03, 0.002);
    }
    const pane = (top: Vec3, foot: Vec3, opacity: number, rim: number) => {
      const edge = arched(top, foot), pos = edge.flatMap(p => [p.x, p.y, p.z, p.x, foot.y, foot.z]), index = edge.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index);
      const clear = (shape: THREE.BufferGeometry, paint: THREE.Material) => { const m = new THREE.Mesh(shape, paint); m.renderOrder = 3; this.scene.add(m); }, look = { color: 0x9fffd4, transparent: true, depthWrite: false };
      clear(g, new THREE.MeshBasicMaterial({ ...look, opacity, side: THREE.DoubleSide }));
      const line = new THREE.CatmullRomCurve3(edge.map(p => new THREE.Vector3(p.x, p.y, p.z)));
      // The thin rim of the second glass takes the light of the sky, so that it never looks like a mark of the display at night.
      if (rim) clear(new THREE.TubeGeometry(line, 48, 0.0011, 6), new THREE.MeshStandardMaterial({ ...look, opacity: rim })); else this.add('frame', new THREE.TubeGeometry(line, 48, 0.0021, 8));
    };
    pane(SIGHT.tip, SIGHT.foot, 0.03, 0); pane(PLATE.second[0], PLATE.second[1], 0.02, 0.3);
  }

  /** The top of a side console as the pilot sees it when looking there: x to the right, y away from the pilot, z up. */
  private desk(side: -1 | 1) {
    const along = new THREE.Vector3(0, 0, side), away = new THREE.Vector3(side * Math.cos(DESK.tip), Math.sin(DESK.tip), 0);
    return new THREE.Matrix4().makeBasis(along, away, new THREE.Vector3().crossVectors(along, away)).setPosition(side * DESK.x, DESK.y, 0);
  }
  private console(side: -1 | 1) {
    const at = this.desk(side), mid = (SLOPE.to + DESK.to) / 2 * side, long = DESK.to - SLOPE.to;
    this.box('dark', at, mid, 0, -0.16, long, DESK.w, 0.32, 0.006);
    return at;
  }
  /** A cover plate on a console, held by four screws. */
  private cover(at: THREE.Matrix4, x: number, w: number, title = '') {
    this.face(at, x, 0, w, DESK.w - 0.022);
    if (title) this.words.put(title, at, x, DESK.w / 2 - 0.025, 0.0043, 0.0085);
  }
  private face(at: THREE.Matrix4, x: number, y: number, w: number, h: number) {
    this.box('panel', at, x, y, 0.001, w - 0.004, h, 0.006, 0.0025);
    for (const i of [-1, 1]) for (const j of [-1, 1]) this.screw(at, x + i * (w / 2 - 0.009), y + j * (h / 2 - 0.007), 0.0042, x * 30 + i + j * 2, 0.0026);
  }
  /** Small black keys in rows, each with a green light. */
  private keys(at: THREE.Matrix4, x: number, y: number, across: number, down: number, step: number) {
    for (let i = 0; i < across; i++) for (let j = 0; j < down; j++) {
      const u = x + (i - (across - 1) / 2) * step, v = y + (j - (down - 1) / 2) * step;
      this.box('key', at, u, v, 0.0055, step * 0.74, step * 0.74, 0.005, 0.0015);
      this.box('dot', at, u, v, 0.0082, step * 0.3, step * 0.09, 0.0008, 0.0002);
    }
  }
  /** A switch under a hinged yellow cover. */
  private guard(at: THREE.Matrix4, x: number, y: number, w: number, h: number) {
    this.box('black', at, x, y, 0.005, w + 0.006, h + 0.006, 0.003, 0.001);
    this.box('yellow', at, x, y, 0.011, w, h, 0.011, 0.003);
    this.words.put('stripes', at, x, y, 0.0168, w / 3.1);
  }
  private knob(at: THREE.Matrix4, x: number, y: number, turn: number, name = '') {
    const m = at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.004));
    this.add('black', new THREE.CylinderGeometry(0.0135, 0.0145, 0.004, 24).rotateX(Math.PI / 2), m);
    this.add('key', new THREE.CylinderGeometry(0.0098, 0.0115, 0.017, 24).rotateX(Math.PI / 2).translate(0, 0, 0.0095), m);
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; this.add('black', new THREE.BoxGeometry(0.0012, 0.0012, 0.012).translate(Math.cos(a) * 0.0109, Math.sin(a) * 0.0109, 0.008), m); }
    this.add('paper', new THREE.BoxGeometry(0.0016, 0.0075, 0.0008).translate(0, 0.0045, 0.0182), m.clone().multiply(new THREE.Matrix4().makeRotationZ(turn)));
    for (let i = 0; i < 11; i++) { const a = (-40 + i * 26) * Math.PI / 180; this.add('dot', new THREE.CylinderGeometry(0.0011, 0.0011, 0.0008, 8).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.0172, Math.sin(a) * 0.0172, 0.0004), m); }
    if (name) this.words.put(name, at, x, y - 0.0255, 0.0043, 0.0068);
  }
  private toggle(at: THREE.Matrix4, x: number, y: number, up: boolean) {
    this.add('metal', new THREE.CylinderGeometry(0.006, 0.0065, 0.004, 6).rotateX(Math.PI / 2), at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.005)));
    const m = at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, 0.006)).multiply(new THREE.Matrix4().makeRotationX(up ? 1.1 : 2.04));
    this.add('metal', new THREE.CylinderGeometry(0.0026, 0.0016, 0.019, 10).translate(0, 0.0095, 0), m);
    this.add('metal', new THREE.SphereGeometry(0.003, 10, 8).translate(0, 0.019, 0), m);
  }

  /** Left, from the front: the throttle in its slot, a block of keys, and the lights. Forward is on the right-hand side here. */
  /** Where the working buttons are, for a click on them. */
  readonly switches = {} as Record<Switch, Vec3>;
  private plates = {} as Record<-1 | 1, THREE.Matrix4>;
  /** The names below them, each lit by itself. */
  private names = {} as Record<Switch, THREE.MeshStandardMaterial>;
  /** Where each name stands, for the painted cockpit. */
  readonly signs = {} as Record<Switch, THREE.Mesh>;
  private timing = new Covers();
  /** One such name: grey letters on a black label, with a lamp behind them. */
  private label(k: Switch, name: string, at: THREE.Matrix4, x: number, y: number, z: number, size: number) { this.signs[k] = this.sign(name, at, x, y, z, size); this.names[k] = this.signs[k].material as THREE.MeshStandardMaterial; }
  private sign(name: string, at: THREE.Matrix4, x: number, y: number, z: number, size: number) {
    const c = document.createElement('canvas').getContext('2d')!, font = 'bold 60px Helvetica, Arial, sans-serif';
    c.font = font; const w = c.canvas.width = Math.ceil(c.measureText(name).width) + 24, h = c.canvas.height = 64;
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.font = font; c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(name, 12, h / 2 + 3);
    const map = new THREE.CanvasTexture(c.canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const m = this.finish(new THREE.MeshStandardMaterial({ map, emissiveMap: map, color: UNLIT, emissive: UNLIT, roughness: 0.7 }), 0), mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * w / h, size), m);
    mesh.applyMatrix4(at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))); mesh.receiveShadow = true;
    this.scene.add(mesh); return mesh;
  }
  /** Where the handle of the canopy is, for a click on it: the corners of its plate. */
  readonly release: Vec3[] = [];
  private opening!: { name: THREE.MeshStandardMaterial; lever: THREE.Group };
  /** The handle that opens the canopy, on the wall to your right: a striped lever that you pull back. */
  private opener() {
    const { y, z, w, h, lean, turn, long } = OPENER, lever = new THREE.Group(), all = new THREE.Group(), low = -h / 2 + 0.034, flat = new THREE.Matrix4();
    const at = new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeRotationX(-lean)).setPosition(wallAt(z) - 0.034, y, z);
    // A box behind it, over the cables
    this.box('dark', at, 0, 0, -0.0185, w - 0.012, h - 0.01, 0.036, 0.003);
    // The plate, with the slot cut through it in which the pin of the lever runs. The slot is wider at both ends, where the pin drops in and holds.
    const edge = 0.0012, ring = (r: number, from: number, to: number) => Array.from({ length: 25 }, (_, i) => { const q = from + (to - from) * i / 24; return new THREE.Vector2(Math.sin(q) * r, low + Math.cos(q) * r); });
    const end = turn + 0.11, notch = turn - 0.11, a = w / 2 - edge, b = h / 2 - edge, r = 0.005, plate = new THREE.Shape();
    plate.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    plate.holes.push(new THREE.Path([...ring(OPENER.slot + 0.0078, -end, -notch), ...ring(OPENER.slot + 0.0045, -notch, notch), ...ring(OPENER.slot + 0.0078, notch, end), ...ring(OPENER.slot - 0.0045, end, -end)]));
    this.add('panel', new THREE.ExtrudeGeometry(plate, { depth: 0.0045 - edge * 2, bevelEnabled: true, bevelSize: edge, bevelThickness: edge, bevelSegments: 2, curveSegments: 6 }).translate(0, 0, edge), at.clone());
    this.slab('black', at, [...ring(OPENER.slot + 0.011, -end - 0.1, end + 0.1), ...ring(OPENER.slot - 0.008, end + 0.1, -end - 0.1)].map(p => [p.x, p.y]), -0.0015, 0.0022);
    for (const x of [-1, 1]) for (const y of [-1, 1]) this.screw(at, x * (w / 2 - 0.008), y * (h / 2 - 0.008), 0.005, x + y * 7);
    // The bearing: a turned boss on a flange
    const disc = (paint: Paint, m: THREE.Matrix4, x: number, y: number, z: number, top: number, foot: number, deep: number, sides = 28) => this.add(paint, new THREE.CylinderGeometry(top, foot, deep, sides).rotateX(Math.PI / 2).translate(x, y, z + deep / 2), m);
    disc('frame', at, 0, low, 0.0045, 0.0158, 0.0165, 0.0025); disc('metal', at, 0, low, 0.007, 0.0105, 0.0105, 0.005);
    this.build(all);
    // The lever, forged in one piece: an eye round the bearing, a blade that grows narrower, and a bend outwards so that a glove gets behind the grip
    const eye = new THREE.Shape(), bend = new THREE.Shape(), soft = { bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0009, bevelSegments: 2, curveSegments: 20 };
    eye.moveTo(0.0045, 0.0385).lineTo(0.0068, 0.0085).absarc(0, 0, 0.0109, 0.9, Math.PI - 0.9, true).lineTo(-0.0045, 0.0385);
    this.add('metal', new THREE.ExtrudeGeometry(eye, { depth: 0.0032, ...soft }).translate(0, 0, 0.0009), flat);
    bend.moveTo(0.036, 0.0009).lineTo(0.039, 0.0009).lineTo(0.05, 0.0135).lineTo(0.06, 0.0135).lineTo(0.06, 0.0175).lineTo(0.0478, 0.0175).lineTo(0.036, 0.0041);
    this.add('metal', new THREE.ExtrudeGeometry(bend, { depth: 0.009, ...soft }).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))).translate(-0.0045, 0, 0), flat);
    // Washer, nut and the end of the bolt, and the pin that runs in the slot
    disc('frame', flat, 0, 0, 0.005, 0.0076, 0.0076, 0.0009); disc('metal', flat, 0, 0, 0.0059, 0.0054, 0.0058, 0.0036, 6); disc('frame', flat, 0, 0, 0.0095, 0.0026, 0.003, 0.0014, 16);
    disc('frame', flat, 0, OPENER.slot, -0.0115, 0.0028, 0.0028, 0.0125, 14); disc('metal', flat, 0, OPENER.slot, 0.005, 0.0031, 0.0036, 0.0013, 16);
    // The grip between a collar and an end cap
    const on = (y: number) => new THREE.Matrix4().makeTranslation(0, y, 0.0155);
    this.add('frame', new THREE.CylinderGeometry(0.0078, 0.007, 0.004, 24).scale(1, 1, 0.9), on(0.0535));
    this.stripes(on(0.0545), long - 0.0545);
    this.add('metal', new THREE.CylinderGeometry(0.0022, 0.003, 0.0012, 16), on(long + 0.0004));
    this.build(lever);
    const seat = new THREE.Group(); seat.applyMatrix4(at.clone().multiply(new THREE.Matrix4().makeTranslation(0, low, 0.012))); seat.add(lever); this.scene.add(all, seat);
    this.opening = { name: this.sign('CANOPY', at, 0, -h / 2 + 0.0125, 0.0053, 0.0105).material as THREE.MeshStandardMaterial, lever };
    for (const [name, x] of [['SHUT', -1], ['OPEN', 1]] as const) this.sign(name, at, x * (w / 2 - 0.022), low + 0.002, 0.0053, 0.0072);
    for (const [x, y] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { const p = new THREE.Vector3(x * w / 2, y * h / 2, 0.01).applyMatrix4(at); this.release.push(v3(p.x, p.y, p.z)); }
  }
  /** A moulded grip along y: a flat oval with soft ends, a little fuller in the middle. Its warning stripes are painted on: slanting bands that share one smooth surface. */
  private stripes(at: THREE.Matrix4, long: number) {
    const wide = 0.0083, thick = 0.84, slant = 1, band = 0.0068, rows = 8, sides = 48, flat = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k;
    const radius = (y: number) => { const t = Math.min(1, Math.max(0, y / long)), e = Math.min(1, t * long / 0.0018, (1 - t) * long / 0.0045); return wide * (0.92 + 0.08 * Math.sin(t * Math.PI)) * (0.62 + 0.38 * Math.sqrt(Math.max(0, 1 - (1 - e) ** 2))); };
    const point = (start: number, q: number) => {
      const y = Math.min(long, Math.max(0, start + slant * flat(Math.cos(q), 0.72) * wide));
      const r = radius(y), rise = (radius(Math.min(long, y + 1e-5)) - radius(Math.max(0, y - 1e-5))) / 2e-5;
      return { p: [flat(Math.cos(q), 0.72) * r, y, flat(Math.sin(q), 0.72) * r * thick], n: new THREE.Vector3(flat(Math.cos(q), 1.28), -rise, flat(Math.sin(q), 1.28) / thick).normalize().toArray() };
    };
    const over = wide * slant, count = Math.ceil((long + over * 2) / band);
    for (let k = 0; k < count; k++) {
      const p: number[] = [], n: number[] = [], index: number[] = [], g = new THREE.BufferGeometry();
      for (let j = 0; j <= rows; j++) for (let i = 0; i <= sides; i++) { const v = point(-over + (k + j / rows) * band, i / sides * Math.PI * 2); p.push(...v.p); n.push(...v.n); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < sides; i++) { const a = j * (sides + 1) + i, b = a + sides + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(index);
      this.add(k % 2 ? 'yellow' : 'black', g, at);
    }
  }
  /** The canopy: how far it is open and how far the ladder is up, from 0 to 1, how far its handle is pulled, and whether that would work now. It has a battery of its own. */
  canopy(o: { pull: number; open: number; ladder: number; /** How dark the glass is. */ tint: number; lit: 'off' | 'ready' | 'moving' }) {
    const { name, lever } = this.opening, color = o.lit === 'off' ? null : o.lit === 'ready' ? GREEN : AMBER;
    name.emissive.setHex(color ?? UNLIT); name.emissiveIntensity = color === null ? 0.16 + this.glow.value * 0.12 : 1;
    lever.rotation.z = OPENER.turn * (1 - 2 * o.pull);
    this.top.rotation.z = SWING * o.open;
    if (!o.open && !o.ladder) { if (this.outer) this.outer.group.visible = false; return; }
    const { group, swing, glass, ladder: steps } = this.outer ??= this.shroud();
    group.visible = true; swing(SWING * o.open); for (const m of glass) m.opacity = o.tint;
    // Somebody puts it up from below: you see the hooks come over the sill.
    steps.visible = o.ladder > 0; steps.position.set(-EYE.x + 0.22 * (1 - o.ladder), -EYE.y - UP - 0.75 * (1 - o.ladder), -EYE.z);
  }
  /** The frames and panes of the canopy as the jet has them outside, and the ladder. Made when the canopy first opens. */
  private shroud() {
    const { frames, panes, swing } = lid(), group = new THREE.Group(), skin = new THREE.Group(), steps = new THREE.Group().add(ladder()), glass: THREE.Material[] = [];
    for (const o of [frames, panes, steps]) o.traverse(c => { const m = c as THREE.Mesh; if (!m.isMesh) return; const old = m.material as THREE.MeshLambertMaterial, clear = old.transparent; m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: clear ? 0.2 : 0.55, metalness: 0.1, side: old.side, transparent: clear, opacity: old.opacity, depthWrite: !clear }); if (clear) glass.push(m.material); old.dispose(); });
    skin.add(frames, panes); skin.position.set(-EYE.x, -EYE.y, -EYE.z);
    group.add(skin, steps); this.scene.add(group);
    return { swing, group, glass, ladder: steps };
  }
  private covers = { power: new THREE.Group(), engine: new THREE.Group(), fire: new THREE.Group(), weapons: new THREE.Group() };
  private bulb(color: number, emissive: number) { return new THREE.MeshStandardMaterial({ color, emissive, roughness: 0.4 }); }
  private bulbs = { power: this.bulb(0x24483a, 0x4dff9a), engine: this.bulb(0x24483a, 0x4dff9a), fire: this.bulb(0x5a1f1a, 0xff3b2a), weapons: this.bulb(0x24483a, 0x4dff9a) };
  /** The parts of the buttons that move: a cover hinged at the top, and a button under each. */
  private working() {
    const flat = new THREE.Matrix4(), half = 0.01225;
    for (const k of BUTTON.keys) {
      const panel = new THREE.Group(), g = this.covers[k], { x: across, side } = BUTTONS[k]; panel.applyMatrix4(this.plates[side]);
      g.position.set(across, BUTTON.v + half, 0.002);
      this.box('yellow', flat, 0, -half, 0.0035, 0.0185, 0.0245, 0.0075, 0.0025);
      for (let i = -1; i < 3; i++) { const x = -0.0085 + i * 0.0058, cut = (q: number) => clamp(q, -0.0085, 0.0085); this.slab('black', flat, [[cut(x), -half - 0.003], [cut(x + 0.003), -half - 0.003], [cut(x + 0.0088), -half + 0.003], [cut(x + 0.0058), -half + 0.003]], 0.0068, 0.0025); }
      this.build(g);
      const bulb = new THREE.Mesh(new RoundedBoxGeometry(0.0145, 0.0185, 0.004, 2, 0.001), this.finish(this.bulbs[k], 0.4));
      bulb.position.set(across, BUTTON.v, 0.0035);
      panel.add(g, bulb);
      this.scene.add(panel);
    }
    this.flip(FLYING);
  }
  /** A hand on one of the buttons: the cover comes first. */
  touch(k: Switch) { return this.timing.touch(k); }
  /** All covers shut at once, for another flight. */
  shut() { this.timing.reset(); this.open = false; this.swing(0); for (const k of BUTTON.keys) this.covers[k].rotation.x = 0; }
  /** Move them towards where they belong, and light the names. In a still picture, without time, they are shut. */
  private flip(w: Switches, dt?: number) {
    if (dt === undefined) this.shut();
    else { this.swing(this.lid.rotation.y + ((this.open ? 1.5 : 0) - this.lid.rotation.y) * (1 - Math.exp(-dt * 7))); const near = 1 - Math.exp(-dt * 11), open = this.timing.step(w, dt); for (const k of BUTTON.keys) { const r = this.covers[k].rotation; r.x += ((open[k] ? -1.95 : 0) - r.x) * near; } }
    for (const k of BUTTON.keys) { const m = this.names[k], color = lit(k, w); m.emissive.setHex(color ?? UNLIT); m.emissiveIntensity = color === null ? 0.16 + this.glow.value * 0.12 : 1; }
    this.bulbs.power.emissiveIntensity = w.powerLit ? 0.9 : 0; this.bulbs.weapons.emissiveIntensity = w.weapons * 0.9;
    this.bulbs.engine.emissiveIntensity = w.engineLit === 'off' ? 0 : 0.9; this.bulbs.engine.emissive.setHex(w.engineLit === 'starting' ? AMBER : GREEN);
    this.bulbs.fire.emissiveIntensity = w.fireLit === 'off' ? 0 : 0.9; this.bulbs.fire.emissive.setHex(w.fireLit === 'working' ? AMBER : RED);
  }

  private left() {
    const at = this.console(-1), { idle, full } = THROTTLE;
    this.cover(at, -0.033, 0.182);
    for (const [y, w] of [[0.06, 0.148], [0.036, 0.148]] as const) { this.box('black', at, -0.033, y, 0.0045, w, 0.017, 0.003, 0.001); for (let i = 0; i < 6; i++) this.box('dot', at, -0.033 + (i - 2.5) * 0.023, y, 0.0062, 0.012, 0.0022, 0.0006, 0.0002); }
    this.keys(at, -0.052, -0.03, 5, 5, 0.0185);
    this.knob(at, 0.026, -0.008, 0.6); this.knob(at, 0.026, -0.052, -0.4);
    const mid = -(idle + full) / 2, long = idle - full;
    this.cover(at, mid, long + 0.055);
    this.box('black', at, mid, 0.004, 0.0035, long + 0.022, 0.017, 0.003, 0.001);
    for (const y of [-0.007, 0.015]) this.box('metal', at, mid, y, 0.005, long + 0.026, 0.003, 0.003, 0.001);
    for (let i = 0; i <= 8; i++) this.box('paper', at, -idle + long * i / 8, 0.034, 0.0043, 0.0014, i % 4 ? 0.006 : 0.01, 0.0006, 0.0002);
    this.words.put('IDLE', at, -idle + 0.008, 0.053, 0.0043, 0.0095); this.words.put('POWER', at, mid, 0.053, 0.0043, 0.0095); this.words.put('MAX', at, -full - 0.006, 0.053, 0.0043, 0.0095);
    // Outside lights: three switches and a red push button
    this.cover(at, -0.183, 0.106, 'LIGHTS');
    [-0.213, -0.183, -0.153].forEach((x, i) => { this.toggle(at, x, 0.016, i !== 1); this.words.put(['LAND', 'TAXI', 'FORM'][i], at, x, -0.008, 0.0043, 0.0066); });
    const red = new THREE.Matrix4().makeTranslation(-0.183, -0.046, 0.004).premultiply(at);
    this.add('black', new THREE.CylinderGeometry(0.0145, 0.0155, 0.004, 28).rotateX(Math.PI / 2), red);
    this.add('red', new THREE.CylinderGeometry(0.0105, 0.0115, 0.012, 28).rotateX(Math.PI / 2).translate(0, 0, 0.005), red);
    // Inside lights
    this.cover(at, -0.299, 0.118);
    this.knob(at, -0.326, 0.05, 1.1, 'PANEL'); this.knob(at, -0.272, 0.05, -0.5, 'FLOOD');
    this.toggle(at, -0.326, -0.03, true); this.words.put('TEST', at, -0.326, -0.056, 0.0043, 0.0066);
    this.guard(at, -0.272, -0.036, 0.026, 0.04);
  }
  /** The throttle: a wide grip for the whole hand, on a short arm. */
  private grip() {
    const I = new THREE.Matrix4();
    this.box('frame', I, 0, 0.022, 0, 0.012, 0.07, 0.022, 0.003);
    const at = new THREE.Matrix4().makeTranslation(0.006, 0.071, 0).multiply(new THREE.Matrix4().makeRotationZ(0.22));
    this.box('key', at, 0, 0, 0, 0.046, 0.046, 0.094, 0.015);
    this.box('black', at, 0, 0.004, 0.0005, 0.0475, 0.007, 0.0955, 0.003);
    // On the side that faces the pilot: buttons for the thumb, and grooves for the fingers on top
    this.add('red', new THREE.CylinderGeometry(0.0062, 0.0066, 0.006, 20).rotateZ(Math.PI / 2), at.clone().multiply(new THREE.Matrix4().makeTranslation(0.0235, 0.0145, 0.024)));
    this.add('metal', new THREE.CylinderGeometry(0.0058, 0.0066, 0.007, 20).rotateZ(Math.PI / 2), at.clone().multiply(new THREE.Matrix4().makeTranslation(0.0235, 0.0145, 0)));
    this.box('metal', at, 0.023, 0.0145, -0.024, 0.005, 0.009, 0.018, 0.0015);
    for (const z of [-0.027, -0.009, 0.009, 0.027]) this.box('black', at, 0.0215, -0.01, z, 0.004, 0.018, 0.0022, 0.001);
  }

  /** Right: a narrow strip beside the seat, and a second panel along the wall that is tipped further towards the pilot. Forward is on the left-hand side here. */
  private right() {
    const at = this.console(1), y = -0.046, h = 0.084;
    this.face(at, -0.222, y, 0.33, h);
    this.knob(at, -0.358, y + 0.004, 1.2); this.knob(at, -0.314, y + 0.004, -0.4);
    this.words.put('ring', at, -0.257, y, 0.0044, 0.052); this.knob(at, -0.257, y, 0.7);
    this.guard(at, -0.2, y, 0.026, 0.046);
    for (const [i, x] of [-0.165, -0.142, -0.119].entries()) this.toggle(at, x, y + 0.008, i !== 1);
    this.words.put('BACKUP', at, -0.142, y - 0.022, 0.0043, 0.0085);
    this.guard(at, -0.084, y, 0.032, 0.036);
    this.face(at, 0.037, y, 0.18, h);
    this.knob(at, 0, y + 0.01, 1.4, 'TEMP'); this.knob(at, 0.054, y + 0.01, 0.5, 'DEFOG');
    this.box('black', at, 0.102, y, 0.004, 0.026, 0.05, 0.003, 0.0012);
    this.face(at, 0.25, y, 0.236, h);
    for (let i = 0; i < 5; i++) this.box('black', at, 0.165 + i * 0.018, y, 0.004, 0.007, 0.055, 0.002, 0.001);
    // The panel along the wall
    const out = at.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.003, 0.004)).multiply(new THREE.Matrix4().makeRotationX(0.5)), v = 0.052, tall = 0.1;
    this.box('dark', out, -0.0, v, -0.03, 0.75, tall + 0.004, 0.056, 0.003);
    this.face(out, -0.268, v, 0.232, tall);
    // Four keys under one clear cover
    this.box('black', out, -0.33, v + 0.006, 0.005, 0.068, 0.068, 0.004, 0.002);
    this.keys(out, -0.33, v + 0.006, 2, 2, 0.028);
    this.ring('metal', out, -0.33, v + 0.006, 0.005, 0.064, 0.064, 0.003, 0.009, 0.004);
    for (let i = 0; i < 4; i++) { this.toggle(out, -0.272 + i * 0.03, v + 0.024, i !== 2); this.toggle(out, -0.272 + i * 0.03, v - 0.02, i % 2 === 0); }
    this.words.put('AVIONICS', out, -0.227, v + 0.002, 0.0043, 0.0085);
    this.face(out, -0.02, v, 0.254, tall);
    this.box('black', out, -0.075, v, 0.0045, 0.09, 0.05, 0.003, 0.002);
    for (let i = 0; i < 4; i++) this.box('dot', out, -0.105 + i * 0.02, v + 0.012, 0.0062, 0.012, 0.0022, 0.0006, 0.0002);
    this.knob(out, 0.012, v + 0.008, 0.3); this.guard(out, 0.066, v, 0.028, 0.048);
    this.face(out, 0.241, v, 0.258, tall);
    for (const x of [0.17, 0.24, 0.31]) this.box('black', out, x, v, 0.0042, 0.05, 0.06, 0.002, 0.001);
    // The hose of the pilot's mask
    const socket = new THREE.Vector3(0.31, y, 0).applyMatrix4(at);
    this.add('metal', new THREE.TorusGeometry(0.019, 0.0045, 10, 28), new THREE.Matrix4().makeTranslation(0.31, y, 0.006).premultiply(at));
    const hose = new THREE.CatmullRomCurve3([socket, new THREE.Vector3(0.312, -0.44, 0.305), new THREE.Vector3(0.295, -0.38, 0.28), new THREE.Vector3(0.262, -0.36, 0.23), new THREE.Vector3(0.225, -0.4, 0.18), new THREE.Vector3(0.19, -0.47, 0.1)]);
    this.add('black', new THREE.TubeGeometry(hose, 60, 0.0125, 12));
    for (let i = 0; i < 62; i++) {
      const p = hose.getPointAt(i / 62), turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), hose.getTangentAt(i / 62));
      this.add('key', new THREE.TorusGeometry(0.0128, 0.0021, 6, 18), new THREE.Matrix4().compose(p, turn, new THREE.Vector3(1, 1, 1)));
    }
  }
  /** The stick between the knees: a rubber boot, a column, and a shaped grip with a round control on each side of its head. */
  private handle() {
    const I = new THREE.Matrix4(), round = (points: [number, number][]) => new THREE.LatheGeometry(points.map(p => new THREE.Vector2(...p)), 32);
    const boot: [number, number][] = [];
    for (let i = 0; i <= 32; i++) { const t = i / 32; boot.push([0.052 * (1 - t) + 0.016 * t + 0.003 * Math.cos(t * Math.PI * 10), t * 0.07]); }
    this.add('black', round(boot));
    this.tube('key', [[0, 0.05, 0], [0, 0.11, -0.012], [0, 0.17, -0.004], [0, 0.2, 0]], 0.0145);
    const at = new THREE.Matrix4().makeTranslation(0, 0.18, 0).multiply(new THREE.Matrix4().makeRotationX(-0.12)).multiply(new THREE.Matrix4().makeScale(0.95, 1.35, 1.25));
    this.add('key', round([[0, 0], [0.024, 0], [0.0265, 0.003], [0.025, 0.007], [0.019, 0.013], [0.0165, 0.024], [0.0178, 0.036], [0.0165, 0.048], [0.0172, 0.06], [0.019, 0.07], [0.018, 0.078], [0, 0.079]]), at);
    const head = new THREE.Matrix4().makeTranslation(0, 0.29, -0.014).multiply(new THREE.Matrix4().makeRotationX(0.55));
    this.box('key', head, 0, 0, 0, 0.074, 0.028, 0.046, 0.012);
    for (const s of [-1, 1]) {
      const spot = head.clone().multiply(new THREE.Matrix4().makeTranslation(s * 0.028, 0.014, -0.002));
      this.add('black', new THREE.CylinderGeometry(0.0155, 0.017, 0.009, 28), spot);
      this.add('metal', new THREE.CylinderGeometry(0.006, 0.0068, 0.008, 18).translate(0, 0.007, 0), spot);
    }
    this.add('red', new THREE.CylinderGeometry(0.005, 0.0054, 0.006, 18), head.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.015, 0.013)));
    this.box('red', I, 0, 0.245, -0.036, 0.009, 0.026, 0.009, 0.003);
  }

  /** The seat: a tall black box with ribbed cushions behind the head, low enough to see the fin over it, and the deck behind. */
  private seat() {
    const I = new THREE.Matrix4(), { top, z } = HEADREST;
    // Its own frame: x to the right for someone looking back (the pilot's left), z towards the pilot
    const at = new THREE.Matrix4().makeTranslation(0, top, z).multiply(new THREE.Matrix4().makeRotationY(Math.PI)).multiply(new THREE.Matrix4().makeRotationX(-0.12));
    this.box('hood', at, 0, -0.15, -0.06, 0.232, 0.3, 0.11, 0.012);
    this.box('frame', at, 0, -0.006, -0.06, 0.2, 0.014, 0.12, 0.005);
    // Upright ribs, in two cushions with a gap between them
    for (const [v, high] of [[-0.085, 0.125], [-0.222, 0.13]]) {
      this.box('black', at, 0, v, -0.002, 0.196, high + 0.008, 0.01, 0.004);
      for (let i = 0; i < 7; i++) this.box('key', at, (i - 3) * 0.0268, v, 0.005, 0.0262, high, 0.022, 0.0095);
    }
    for (const s of [-1, 1]) {
      this.box('metal', at, s * 0.12, -0.2, -0.045, 0.01, 0.38, 0.03, 0.002);
      for (let i = 0; i < 6; i++) this.box('black', at, s * 0.12, -0.05 - i * 0.045, -0.0298, 0.0035, 0.014, 0.001, 0.0004);
      for (const v of [-0.012, -0.292]) this.screw(at, s * 0.106, v, -0.0045, s + v * 50);
      // The straps run down over the ribs and then over the cushion.
      const strap: [number, number][] = [[-0.187, 0.018], [-0.288, 0.018], [-0.326, 0.0245], [-0.5, 0.0245]];
      for (let i = 1; i < strap.length; i++) { const [[v, d], [w, e]] = [strap[i - 1], strap[i]]; this.box('strap', at.clone().multiply(new THREE.Matrix4().makeRotationX(Math.atan2(d - e, v - w)).setPosition(s * 0.058, (v + w) / 2, (d + e) / 2)), 0, 0, 0, 0.03, Math.hypot(v - w, d - e) + 0.003, 0.004, 0.0012); }
      this.ring('metal', at, s * 0.058, -0.25, 0.02, 0.024, 0.012, 0.006, 0.006, 0.003);
      // Gas cylinders and hoses beside the box
      const tank = at.clone().multiply(new THREE.Matrix4().makeTranslation(s * 0.156, -0.2, -0.045));
      this.add('hood', new THREE.CylinderGeometry(0.0195, 0.0195, 0.2, 24), tank);
      this.add('metal', new THREE.CylinderGeometry(0.009, 0.0125, 0.03, 18).translate(0, 0.113, 0), tank);
      for (const v of [-0.06, 0.06]) this.add('metal', new THREE.CylinderGeometry(0.0204, 0.0204, 0.01, 24).translate(0, v, 0), tank);
      this.tube('black', [[s * 0.156, top - 0.09, z + 0.035], [s * 0.166, top - 0.055, z + 0.05], [s * 0.19, top - 0.09, z + 0.07], [s * 0.2, top - 0.2, z + 0.08], [s * 0.24, top - 0.25, z + 0.12]], 0.0065);
    }
    // Red labels on the pilot's left
    for (const v of [-0.05, -0.105]) { this.box('red', at, 0.117, v, -0.03, 0.002, 0.024, 0.04, 0.0008); this.box('red', at, 0.107, v, -0.0042, 0.011, 0.024, 0.0016, 0.0006); }
    // The back of the seat, wider than the box
    this.box('hood', at, 0, -0.55, -0.05, 0.44, 0.46, 0.08, 0.03);
    this.box('olive', at, 0, -0.44, 0.002, 0.36, 0.25, 0.04, 0.018);
    for (const s of [-1, 1]) this.box('olive', I, s * 0.096, -0.765, 0.02, 0.188, 0.09, 0.42, 0.03);
    this.box('hood', I, 0, -0.835, 0.03, 0.44, 0.1, 0.46, 0.02);
    for (const s of [-1, 1]) this.box('hood', I, s * 0.215, -0.775, 0.05, 0.022, 0.12, 0.42, 0.008);
    // The handle that fires the seat, at its front edge
    this.box('key', I, 0, -0.775, -0.212, 0.075, 0.05, 0.03, 0.006);
    const pull = new THREE.Matrix4().makeTranslation(0, -0.742, -0.218).multiply(new THREE.Matrix4().makeRotationX(-0.5));
    for (let i = 0; i < 12; i++) this.add(i % 2 ? 'black' : 'yellow', new THREE.TorusGeometry(0.034, 0.0062, 10, 5, Math.PI / 6), pull.clone().multiply(new THREE.Matrix4().makeRotationZ(i * Math.PI / 6)));
    // The black deck behind it, with ribs, slots and the canopy's lifting gear
    const deck = [0.36, 0.5, 0.7, 0.9, 1.1, HOOP.z].map(z => [[-1, -0.25], [1, -0.25], [1, -0.29], [-1, -0.29]].map(([s, y]) => v3(s * (wallAt(z) + 0.01), y, z)));
    for (let i = 0; i < deck.length - 1; i++) this.solid('hood', deck[i], deck[i + 1]);
    // The bulkhead behind the seat closes the space under the deck.
    this.box('dark', I, 0, -0.58, 0.385, 0.99, 0.62, 0.02, 0.002);
    this.box('frame', I, 0, -0.24, 0.76, 0.24, 0.05, 0.6, 0.008);
    for (let i = 0; i < 8; i++) this.box('hood', I, 0, -0.213, 0.52 + i * 0.07, 0.22, 0.014, 0.014, 0.003);
    for (const s of [-1, 1]) {
      // The boxes beside it follow the wall.
      const lid = new THREE.Matrix4().makeRotationY(-s * 0.13).setPosition(s * 0.255, 0, 0.7);
      this.box('key', lid, 0, -0.236, 0, 0.17, 0.04, 0.46, 0.006);
      for (let i = 0; i < 5; i++) { this.box('black', lid, 0, -0.2155, -0.18 + i * 0.085, 0.12, 0.002, 0.03, 0.0008); this.box('frame', lid, 0, -0.213, -0.138 + i * 0.085, 0.15, 0.008, 0.01, 0.002); }
      this.tube('metal', [[s * 0.155, -0.225, 0.46], [s * 0.16, -0.205, 0.7], [s * 0.21, -0.195, 1], [s * 0.3, -0.185, 1.25]], 0.007);
      // The bracket on the deck that holds its front end
      this.box('frame', I, s * 0.155, -0.232, 0.46, 0.024, 0.04, 0.034, 0.004); this.add('metal', new THREE.CylinderGeometry(0.0055, 0.0055, 0.03, 14).rotateZ(Math.PI / 2), new THREE.Matrix4().makeTranslation(s * 0.155, -0.225, 0.46));
      this.tube('black', [[s * 0.43, -0.262, 0.36], [s * 0.4, -0.23, 0.46], [s * 0.38, -0.225, 0.7], [s * 0.32, -0.23, 1.05]], 0.009);
      for (const q of [0.5, 1.02]) this.screw(new THREE.Matrix4().makeRotationX(-Math.PI / 2), s * 0.118, -q, -0.2145, q * 9 + s, 0.004);
    }
  }

  /** What the forward view never shows, but what keeps the sun out: the floor, the seat and the pilot's own head. */
  private shell() {
    const I = new THREE.Matrix4();
    this.box('dark', I, 0, -0.9, -0.1, 1.1, 0.04, 2.2);
    this.box('dark', I, 0, -0.6, REAR, 2 * HOOP.w, 0.6, 0.03);
    this.box('dark', I, 0, -0.75, -1.17, 0.7, 0.4, 0.03);
    // The footwell under the panel, with the rudder pedals
    this.box('dark', I, 0, -0.55, -0.93, 0.8, 0.03, 0.46);
    for (const s of [-1, 1]) {
      this.box('dark', I, s * 0.36, -0.73, -0.93, 0.12, 0.36, 0.46, 0.01);
      this.box('panel', I, s * 0.13, -0.879, -0.45, 0.15, 0.008, 0.42, 0.003);
      for (let i = 0; i < 9; i++) this.box('dark', I, s * 0.13, -0.8745, -0.62 + i * 0.042, 0.13, 0.004, 0.012, 0.0015);
      for (const z of [-0.64, -0.26]) for (const x of [-0.066, 0.066]) this.screw(new THREE.Matrix4().makeRotationX(-Math.PI / 2), s * 0.13 + x, -z, -0.8745, x * 40 + z, 0.004);
    }
    this.box('frame', I, 0, -0.84, -0.6, 0.075, 0.09, 0.5, 0.012);
    // The post that carries the stick, high enough for the forearm to pass over the thigh
    const [sx, sy, sz] = PILOT.stick, tall = sy + 0.004 + 0.88;
    this.box('frame', I, sx, sy + 0.004 - tall / 2, sz, 0.088, tall, 0.088, 0.014);
    this.box('key', I, sx, sy, sz, 0.112, 0.012, 0.112, 0.005);
    // Your own head: it never shows, but its shadow falls on the panel.
    this.skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    this.skull.castShadow = true;
    this.scene.add(this.skull);
  }

  /** A rudder pedal and its rod. It slides forward when it is pushed. */
  private pedal(s: number) {
    const I = new THREE.Matrix4(), [x, y, z] = PILOT.pedal.at, pedal = new THREE.Matrix4().makeTranslation(s * x, y, z).multiply(new THREE.Matrix4().makeRotationX(PILOT.pedal.tilt));
    this.box('metal', pedal, 0, 0, 0, 0.115, 0.15, 0.012, 0.004);
    for (let i = -3; i <= 3; i++) this.box('black', pedal, 0, i * 0.019, 0.007, 0.098, 0.007, 0.006, 0.002);
    this.box('frame', I, s * x, y - 0.015, z - 0.1, 0.03, 0.03, 0.2, 0.004);
  }

  /** The stage height above which the head-up display is free of the shield. */
  get rim() { return Math.min(toStage(v3(0, BASE.top, BASE.front), this.head)[1], toStage(v3(0, KEYS.y + KEYS.h / 2, KEYS.z), this.head)[1]); }

  /** Move the head and the light. The sun points out of the jet, in the jet's own axes. */
  update(o: { sway: Vec3; sun: { dir: Vec3; power: number; color: [number, number, number] } | null; light: number; throttle: number; stick: { pitch: number; roll: number; yaw?: number }; firing?: boolean; /** The switches that start the jet, and how much time has passed. */ switches?: Switches; dt?: number; /** The displays give light. */ awake?: number; fresh: boolean; picture: { x: number; y: number; w: number; h: number } | null }) {
    this.head = o.sway;
    this.camera.position.set(o.sway.x, o.sway.y, o.sway.z);
    const power = o.sun?.power ?? 0, night = clamp((0.75 - o.light) / 0.3, 0, 1);
    this.sun.intensity = power * (night ? 1.1 : 3.4);
    if (o.sun && power) {
      this.sun.color.setRGB(o.sun.color[0] / 255, o.sun.color[1] / 255, o.sun.color[2] / 255, THREE.SRGBColorSpace);
      this.sun.position.set(o.sun.dir.x, o.sun.dir.y, o.sun.dir.z).multiplyScalar(2.2).add(new THREE.Vector3(0, -0.2, -0.1));
      this.sun.target.position.set(0, -0.2, -0.1);
    }
    this.glow.value = night;
    this.spill.intensity = 0.012 * night * (o.awake ?? 1); this.flip(o.switches ?? FLYING, o.dt);
    for (const m of this.keylights) m.emissiveIntensity = o.awake ?? 1; this.flood.intensity = 0.09 * night;
    // Right rudder pushes the right pedal forward, and the left one comes back.
    const how = { pitch: o.stick.pitch, roll: o.stick.roll, yaw: o.stick.yaw ?? 0, throttle: o.throttle }, at = handles(how), push = pedals(how.yaw);
    for (const [g, m] of [[this.throttle, at.throttle], [this.stick, at.stick]] as const) m.decompose(g.position, g.quaternion, g.scale);
    this.pedals.forEach((g, i) => { g.position.z = -push[i]; });
    this.body.update(how, !!o.firing);
    if (o.fresh) this.main.map.needsUpdate = this.engine.map.needsUpdate = this.horizon.map.needsUpdate = true;
    this.picture.visible = !!o.picture;
    if (o.picture) {
      const { x, y, w, h } = o.picture, k = SCREEN.w / BOX.w;
      const m = this.picture; m.scale.set(w * k, h * k, 1);
      m.position.copy(new THREE.Vector3((x + w / 2 - BOX.x - BOX.w / 2) * k, -SCREEN.down - (y + h / 2 - (BOX.top + BOX.bottom) / 2) * k, 0.0056).applyMatrix4(this.plate));
      m.material.uniforms.rows.value = h / 2;
    }
  }

  /** Keep the three displays in ordinary memory: a tablet sends them to the graphics chip much faster from there. */
  soften() { for (const s of [this.main, this.engine, this.horizon]) s.soft = true; this.renew(); }
  /** New canvases for the three displays, after one was found empty. They are painted with the next picture. */
  renew() { for (const s of [this.main, this.engine, this.horizon]) renew(s); }
  /** The main display on the finished picture, each side from 0 to 1. Null unless all of it can be seen. */
  onScreen() {
    const { w, h } = SCREEN, xs: number[] = [], ys: number[] = [];
    this.camera.updateMatrixWorld();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const p = new THREE.Vector3(x * w * 0.45, -SCREEN.down + y * h * 0.45, 0.0062).applyMatrix4(this.plate).project(this.camera); if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) return null; xs.push(p.x / 2 + 0.5); ys.push(0.5 - p.y / 2); }
    const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  /** The displays and warning lamps are off until the jet has power. */
  sleep() { this.lampsLit = 'off'; for (const { c, map } of [this.main, this.engine, this.horizon, this.lamps]) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.fillStyle = '#07090a'; c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore(); map.needsUpdate = true; } }
  /** Draw the empty cockpit into a scene that is already drawn, as part of it. The camera is given from the pilot's eye, with the same lens and depth as in that scene. */
  within(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, light: THREE.HemisphereLight, lamp: { dir: Vec3; power: number; color: [number, number, number] }, out: { body: boolean; light: number } | null = null) {
    this.update({ sway: v3(0, 0, 0), sun: lamp, light: out?.light ?? 1, throttle: 0, stick: { pitch: 0, roll: 0 }, switches: COLD, awake: out ? 0 : 1, fresh: false, picture: null });
    this.sky.color.copy(light.color); this.sky.groundColor.copy(light.groundColor).lerp(light.color, 0.25); this.sky.intensity = light.intensity; this.sky.position.set(0, 1, 0);
    const auto = r.shadowMap.autoUpdate, clear = r.autoClear;
    this.skull.visible = false; if (!out) this.bow.visible = this.rest.visible = false; if (!out?.body) this.body.visible = false;
    r.shadowMap.autoUpdate = true; r.autoClear = false;
    r.render(this.scene, camera);
    this.bow.visible = this.rest.visible = this.body.visible = this.skull.visible = true; r.shadowMap.autoUpdate = auto; r.autoClear = clear;
  }

  /** Draw over the finished world. `up` is the sky's direction in the jet's own axes. */
  draw(r: THREE.WebGLRenderer, light: THREE.HemisphereLight, up: THREE.Vector3, head: Pick<Head, 'q' | 'zoom' | 'middle'>, mirrors: THREE.Texture[], zoom: THREE.Texture) {
    this.sky.color.copy(light.color); this.sky.groundColor.copy(light.groundColor).lerp(light.color, 0.25); this.sky.intensity = light.intensity;
    this.sky.position.copy(up);
    this.glass.forEach((g, i) => { g.uniforms.shot.value = mirrors[i]; });
    this.picture.material.uniforms.shot.value = zoom;
    const { x, y, z, w } = head.q;
    this.camera.quaternion.set(x, y, z, w);
    this.skull.position.set(0, 0, 0.1).applyQuaternion(this.camera.quaternion).add(this.camera.position);
    this.camera.fov = fovAt(head.zoom);
    this.camera.setViewOffset(1920, 1080, 0, 540 - head.middle(layout.hud.center[1]), 1920, 1080);
    const auto = r.shadowMap.autoUpdate, clear = r.autoClear;
    r.shadowMap.autoUpdate = this.sun.intensity > 0; r.autoClear = false;
    r.clearDepth();
    r.render(this.scene, this.camera);
    r.autoClear = clear; r.shadowMap.autoUpdate = auto;
  }
}

/** All lettering and signs, on one picture. It glows in the dark. */
class Words {
  private c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }).getContext('2d')!;
  private x = 0;
  private y = 0;
  private known = new Map<string, [number, number, number, number]>();
  private list: THREE.BufferGeometry[] = [];
  /** `size` is the height in metres. */
  put(name: string, at: THREE.Matrix4, x: number, y: number, z: number, size: number) {
    const [u, v, w, h] = this.known.get(name) ?? this.paint(name), g = new THREE.PlaneGeometry(size * w / h, size).toNonIndexed(), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (u + uv.getX(i) * w) / 1024, 1 - (v + (1 - uv.getY(i)) * h) / 1024);
    this.list.push(g.applyMatrix4(at.clone().multiply(new THREE.Matrix4().makeTranslation(x, y, z))));
  }
  private paint(name: string): [number, number, number, number] {
    const c = this.c, word = /^[A-Z ]+$/.test(name), h = 64;
    c.font = 'bold 60px Helvetica, Arial, sans-serif';
    const w = word ? Math.ceil(c.measureText(name).width) + 24 : name === 'stripes' ? 190 : 64, tall = h;
    if (this.x + w > 1024) { this.x = 0; this.y += 80; }
    const { x, y } = this;
    c.save(); c.beginPath(); c.rect(x, y, w, tall); c.clip(); c.translate(x, y);
    // Lit lettering stands on its own black label.
    if (word) { c.fillStyle = '#0d1012'; c.fillRect(0, 0, w, h); }
    c.fillStyle = '#8df5b4'; c.textBaseline = 'middle';
    if (word) c.fillText(name, 12, h / 2 + 3);
    else if (name === 'ring') { for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#b8382c' : '#e6e6e0'; c.beginPath(); c.moveTo(32, 32); c.arc(32, 32, 31, i * Math.PI / 8, (i + 1) * Math.PI / 8); c.fill(); } }
    else { c.fillStyle = '#d9a02c'; c.fillRect(0, 0, w, h); c.fillStyle = '#16181a'; for (let i = -1; i < 6; i++) { c.beginPath(); c.moveTo(i * 40, h); c.lineTo(i * 40 + 20, h); c.lineTo(i * 40 + 60, 0); c.lineTo(i * 40 + 40, 0); c.fill(); } }
    c.restore();
    this.x += w + 8;
    const spot: [number, number, number, number] = [x, y, w, tall];
    this.known.set(name, spot);
    return spot;
  }
  mesh(glow: { value: number }, finish: (m: THREE.MeshStandardMaterial) => THREE.MeshStandardMaterial) {
    const map = new THREE.CanvasTexture(this.c.canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const m = finish(new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0x8ff0c4, roughness: 0.7, transparent: true, depthWrite: false })), mesh = new THREE.Mesh(mergeGeometries(this.list)!, m);
    mesh.receiveShadow = true; mesh.renderOrder = 1;
    mesh.onBeforeRender = () => { m.emissiveIntensity = 0.22 + glow.value * 0.33; };
    return mesh;
  }
}
