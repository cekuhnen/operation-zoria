import { inUnits, withUnits } from '../input/units';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { type Vec3, clamp, v3 } from '../sim/math';
import PILOT from './pilot.json';
import { DESK, THROTTLE } from './seat';

type P = [number, number, number];
const at = (p: number[], side = 1) => v3(p[0] * side, p[1], p[2]);
/** The middle joint between two ends, for bones of these lengths, bent towards `pole`. Ends too far apart give a straight limb. */
export function bend(a: Vec3, b: Vec3, first: number, second: number, pole: Vec3): Vec3 {
  const A = new THREE.Vector3(a.x, a.y, a.z), way = new THREE.Vector3(b.x, b.y, b.z).sub(A), d = clamp(way.length(), Math.abs(first - second) + 1e-4, first + second - 1e-4);
  way.normalize();
  const along = (first * first - second * second + d * d) / (2 * d), out = new THREE.Vector3(pole.x, pole.y, pole.z);
  out.addScaledVector(way, -out.dot(way)).normalize();
  const p = A.addScaledVector(way, along).addScaledVector(out, Math.sqrt(Math.max(0, first * first - along * along)));
  return v3(p.x, p.y, p.z);
}
/** The shortest distance between two straight bones, each given by its ends. */
export function apart(a: Vec3, b: Vec3, c: Vec3, d: Vec3) {
  const A = vec(a), u = vec(b).sub(A), C = vec(c), v = vec(d).sub(C), w = A.clone().sub(C), uu = u.dot(u), uv = u.dot(v), vv = v.dot(v), uw = u.dot(w), vw = v.dot(w), k = uu * vv - uv * uv;
  let s = k > 1e-9 ? clamp((uv * vw - vv * uw) / k, 0, 1) : 0;
  const t = clamp((uv * s + vw) / vv, 0, 1); s = clamp((uv * t - uw) / uu, 0, 1);
  return A.addScaledVector(u, s).distanceTo(C.addScaledVector(v, t));
}
/** How far the bones of the right forearm and thigh stay apart, in metres, so that there is room for both with their clothes. */
export const ROOM = 0.138;
/** How far the elbow may lift for that, as a change of the direction it points to. More would look like a wing. */
const LIFT = 0.5;
const vec = (p: Vec3) => new THREE.Vector3(p.x, p.y, p.z);

/** What the pilot's hands and feet do: stick and rudder from -1 to 1, throttle from 0 to 1. */
export interface Handling { pitch: number; roll: number; yaw: number; throttle: number }
/** How far the stick leans at the end of its travel, in radians. It is short, as in a jet that is flown by wire. */
const TILT = 0.1;
/** How the stick and the throttle stand. The hands go where these go. */
export function handles(h: Handling) {
  const t = clamp(h.throttle, 0, 1), one = new THREE.Vector3(1, 1, 1), turn = (x: number, z: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, 0, z));
  return {
    stick: new THREE.Matrix4().compose(new THREE.Vector3(...PILOT.stick as P), turn(h.pitch * TILT, -h.roll * TILT), one),
    throttle: new THREE.Matrix4().compose(new THREE.Vector3(-DESK.x, DESK.y, THROTTLE.idle + (THROTTLE.full - THROTTLE.idle) * t), turn(0.2 - 0.4 * t, 0), one),
  };
}
/** How far each pedal is pushed forward, left and right, in metres. */
export const pedals = (yaw: number): [number, number] => { const right = clamp(yaw, -1, 1) * 0.03; return [-right, right]; };
/** A limb: its root, its middle joint and its end. */
export type Limb = [Vec3, Vec3, Vec3];
/** Where the pilot's joints are, in metres from the eye. The bones never change their length. Left first, then right. */
export function joints(h: Handling): { arms: [Limb, Limb]; legs: [Limb, Limb] } {
  const { stick, throttle } = handles(h), push = pedals(h.yaw);
  const leg = (s: number, i: number): Limb => {
    const root = at(PILOT.hip, s), end = at(PILOT.ankle, s); end.z -= push[i];
    return [root, bend(root, end, PILOT.thigh, PILOT.shin, at(PILOT.knee, s)), end];
  };
  const legs: [Limb, Limb] = [leg(-1, 0), leg(1, 1)], [hip, knee] = legs[1];
  const arm = (s: number): Limb => {
    const root = at(PILOT.shoulder, s), w = new THREE.Vector3(...(s > 0 ? PILOT.onStick : PILOT.onThrottle) as P).applyMatrix4(s > 0 ? stick : throttle), end = v3(w.x, w.y, w.z);
    if (s < 0) return [root, bend(root, end, PILOT.upper, PILOT.fore, at(PILOT.elbow.left)), end];
    // The elbow hangs, and lifts only as far as the forearm needs to stay above the thigh.
    const [x, y, z] = PILOT.elbow.right, elbow = (lift: number) => bend(root, end, PILOT.upper, PILOT.fore, v3(x, y + lift, z)), free = (lift: number) => apart(elbow(lift), end, hip, knee) >= ROOM;
    let low = 0, high = free(0) ? 0 : LIFT;
    if (high) for (let i = 0; i < 14; i++) { const lift = (low + high) / 2; if (free(lift)) high = lift; else low = lift; }
    return [root, elbow(high), end];
  };
  return { arms: [arm(-1), arm(1)], legs };
}
/** The pose the model was made in. */
export const REST: Handling = { pitch: 0, roll: 0, yaw: 0, throttle: PILOT.rest.throttle };

/** The bones, in the order of tools/pilot/parts.py. */
export const BONES = ['torso', 'upperL', 'foreL', 'handL', 'upperR', 'foreR', 'handR', 'trigger', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'] as const;
export type Bone = typeof BONES[number];
const RESTING = joints(REST);
/** How far the trigger finger closes when firing, in radians: a few millimetres at its tip. */
export const SQUEEZE = 0.08;
/** The finger on the trigger bends in its middle joint: where that is with the stick at rest, and round which line. */
export interface Trigger { at: THREE.Vector3; axis: THREE.Vector3 }
/** Where every bone is. Each one turns the short way from where it was in the resting pose. `pull` is how far the trigger finger is bent, in radians. */
export function pose(h: Handling, pull: number, t: Trigger): Record<Bone, THREE.Matrix4> {
  const { arms, legs } = joints(h), { stick, throttle } = handles(h), one = new THREE.Vector3(1, 1, 1), into = Object.fromEntries(BONES.map(b => [b, new THREE.Matrix4()])) as Record<Bone, THREE.Matrix4>;
  const bone = (name: Bone, from: Vec3, to: Vec3, a: Vec3, b: Vec3) => into[name].compose(vec(from), new THREE.Quaternion().setFromUnitVectors(vec(b).sub(vec(a)).normalize(), vec(to).sub(vec(from)).normalize()), one);
  (['L', 'R'] as const).forEach((s, i) => {
    const [a, b, c] = arms[i], [ra, rb, rc] = RESTING.arms[i], [d, e, f] = legs[i], [rd, re, rf] = RESTING.legs[i];
    bone(`upper${s}`, a, b, ra, rb); bone(`fore${s}`, b, c, rb, rc); bone(`thigh${s}`, d, e, rd, re); bone(`shin${s}`, e, f, re, rf);
    into[`foot${s}`].makeTranslation(f.x, f.y, f.z);
  });
  into.handL.copy(throttle); into.handR.copy(stick);
  const { x, y, z } = t.at, still = handles(REST).stick;
  into.trigger.copy(stick).multiply(still.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeRotationAxis(t.axis, pull)).multiply(new THREE.Matrix4().makeTranslation(-x, -y, -z)).multiply(still);
  return into;
}
/** What tools/pilot/pack.py writes ahead of the points. */
export interface Head {
  points: number; triangles: number; low: P; high: P; made: Record<string, unknown>;
  extra: { trigger: P; trigger_axis: P; /** Where something is strapped on: the place, out of the cloth, and along the limb. */ watch: [P, P, P]; card: [P, P, P] };
}
/** Read the model file: a short text about it, and then its points. */
export function read(data: ArrayBuffer) {
  const long = new Uint32Array(data, 0, 1)[0], head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as Head, n = head.points;
  let from = 4 + long;
  const next = <T>(Kind: new (d: ArrayBuffer, from: number, n: number) => T, count: number, bytes: number) => { const a = new Kind(data, from, count); from += count * bytes; return a; };
  return { head, place: next(Uint16Array, n * 4, 2), normal: next(Int16Array, n * 4, 2), uv: next(Uint16Array, n * 2, 2), bone: next(Uint8Array, n * 4, 1), weight: next(Uint8Array, n * 4, 1), index: next(Uint16Array, head.triangles * 3, 2) };
}

/** The triangles of the body without its right hand and that hand's glove. All of these have their colours in the first tile of the picture, a quarter wide and half high. */
export function handless(m: ReturnType<typeof read>) {
  const hand = (i: number) => m.uv[i * 2] < 65535 / 4 && m.uv[i * 2 + 1] < 65535 / 2, kept: number[] = [];
  for (let t = 0; t < m.index.length; t += 3) if (!hand(m.index[t])) kept.push(m.index[t], m.index[t + 1], m.index[t + 2]);
  return new Uint16Array(kept);
}
/** Fetch a model made by tools/pilot, with its two pictures. `kind` begins the names of those. */
export async function fetchModel(from: string, file: string, kind: string) {
  const picture = async (name: string, colour: boolean) => {
    const t = await new THREE.TextureLoader().loadAsync(from + kind + name);
    t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
    return t;
  };
  const [data, map, normalMap] = await Promise.all([fetch(from + file).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer(); }), picture('colour.webp', true), picture('normal.webp', false)]);
  const m = read(data), { low, high } = m.head, g = new THREE.BufferGeometry(), place = new Float32Array(m.head.points * 3);
  for (let i = 0; i < m.head.points; i++) for (let k = 0; k < 3; k++) place[i * 3 + k] = low[k] + m.place[i * 4 + k] / 65535 * (high[k] - low[k]);
  g.setAttribute('position', new THREE.BufferAttribute(place, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2, true)); g.setIndex(new THREE.BufferAttribute(m.index, 1));
  // You can see into the end of a sleeve, so the cloth has two sides.
  return { m, g, material: new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.86, side: THREE.DoubleSide }) };
}

/** A pad with a flight card, for the pilot's left thigh: z is up from the leg, and y runs towards the knee, so that the pilot can read it. */
function flightCard(finish: (m: THREE.MeshStandardMaterial) => THREE.Material) {
  const g = new THREE.Group(), w = 0.108, h = 0.15;
  const part = (color: number, rough: number, metal: number, geometry: THREE.BufferGeometry) => { const m = new THREE.Mesh(geometry, finish(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }))); m.castShadow = m.receiveShadow = true; g.add(m); };
  part(0x23271f, 0.8, 0, new RoundedBoxGeometry(w, h, 0.007, 3, 0.003).translate(0, 0, 0.0035));
  part(0x8d949a, 0.4, 0.4, new RoundedBoxGeometry(0.046, 0.013, 0.006, 3, 0.002).translate(0, h / 2 - 0.009, 0.0098));
  part(0x15171a, 0.6, 0, new THREE.CylinderGeometry(0.0036, 0.0036, 0.105, 12).translate(w / 2 + 0.003, -0.012, 0.006));
  const c = Object.assign(document.createElement('canvas'), { width: 480, height: 680 }).getContext('2d')!, line = (y: number, x = 24, to = 456) => { c.beginPath(); c.moveTo(x, y); c.lineTo(to, y); c.stroke(); };
  const map = new THREE.CanvasTexture(c.canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const write = () => {
    c.fillStyle = '#d8d3bf'; c.fillRect(0, 0, 480, 680);
    c.fillStyle = c.strokeStyle = '#23282b'; c.lineWidth = 2.5;
    const text = (s: string, x: number, y: number, size = 25, bold = false) => { c.font = `${bold ? 'bold ' : ''}${size}px Menlo, Consolas, monospace`; c.fillText(inUnits(s), x, y); };
    text('ZORIA 1', 24, 78, 40, true); text('GRIPEN E', 312, 74, 26); line(98);
    [['TAKE-OFF', 'Tower: ask', 'Full power', '140 kt: pull'], ['LANDING', 'Tower: ask', 'Gear down', 'Arrow in block']].forEach(([title, ...rows], i) => {
      const x = 24 + i * 226;
      text(title, x, 138, 26, true); rows.forEach((r, k) => { c.strokeRect(x, 160 + k * 40, 17, 17); text(r, x + 27, 177 + k * 40, 21); });
    });
    line(290); text('ENGINE FIRE', 24, 328, 26, true); text('Throttle back, then bottle', 24, 362, 23); line(388);
    text('NOTES', 24, 424, 26, true); c.lineWidth = 1; for (let y = 470; y < 660; y += 42) line(y);
    // A few words in pencil
    c.strokeStyle = '#4a5058'; c.lineWidth = 3; c.lineJoin = c.lineCap = 'round';
    for (const [y, from, to] of [[462, 34, 250], [504, 34, 330], [546, 34, 190]]) { c.beginPath(); for (let x = from, i = 0; x < to; x += 7, i++) { const up = i % 9 === 8 ? null : Math.sin(i * 2.3 + y) * 7 + Math.sin(i * 1.1) * 5; if (up === null) c.moveTo(x + 7, y - 6); else c.lineTo(x, y - 8 + up); } c.stroke(); }
    map.needsUpdate = true;
  };
  withUnits(write);
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.096, 0.136).translate(0, -0.004, 0.0074), finish(new THREE.MeshStandardMaterial({ map, roughness: 0.9 })));
  paper.receiveShadow = true; g.add(paper);
  return g;
}
/** A watch, worn over the left cuff: z is out of the wrist, y towards the hand. */
function watch(finish: (m: THREE.MeshStandardMaterial) => THREE.Material) {
  const g = new THREE.Group(), part = (color: number, rough: number, metal: number, geometry: THREE.BufferGeometry) => { const m = new THREE.Mesh(geometry, finish(new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }))); m.castShadow = m.receiveShadow = true; g.add(m); };
  part(0x2b2e30, 0.45, 0.3, new THREE.LatheGeometry([[0, 0], [0.019, 0], [0.0205, 0.002], [0.0205, 0.0085], [0.0188, 0.0108], [0.0172, 0.0108], [0.0166, 0.0098], [0, 0.0098]].map(p => new THREE.Vector2(...p as [number, number])), 40).rotateX(Math.PI / 2));
  part(0x6d7478, 0.4, 0.4, new THREE.CylinderGeometry(0.0022, 0.0022, 0.004, 12).rotateZ(Math.PI / 2).translate(0.0222, 0, 0.0055));
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }).getContext('2d')!;
  c.fillStyle = '#0c0f10'; c.fillRect(0, 0, 128, 128); c.translate(64, 64); c.strokeStyle = '#dfe6d2'; c.lineCap = 'round';
  for (let i = 0; i < 12; i++) { c.lineWidth = i % 3 ? 3 : 6; c.beginPath(); c.moveTo(0, -56); c.lineTo(0, i % 3 ? -49 : -44); c.stroke(); c.rotate(Math.PI / 6); }
  for (const [turn, long, wide] of [[5.35, 28, 6], [1.05, 42, 4]]) { c.save(); c.rotate(turn); c.lineWidth = wide; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, -long); c.stroke(); c.restore(); }
  const map = new THREE.CanvasTexture(c.canvas); map.colorSpace = THREE.SRGBColorSpace;
  g.scale.setScalar(0.86);
  g.add(new THREE.Mesh(new THREE.CircleGeometry(0.0166, 32).translate(0, 0, 0.0101), finish(new THREE.MeshStandardMaterial({ map, roughness: 0.35 }))));
  return g;
}

/**
 * The pilot's own body in the 3D cockpit: you see it when you look down or to the side. The model is made by tools/pilot, in the pose `REST`.
 * The hands hold the stick and the throttle and go where these go; elbows, knees and feet follow. It sits below the forward view, so it hides no display.
 * The game works without it too: the cockpit is then just empty.
 */
export class Body {
  readonly group = new THREE.Group();
  private bones = BONES.map(() => new THREE.Bone());
  private worn: { group: THREE.Group; bone: Bone; at: THREE.Matrix4 }[] = [];
  private trigger: Trigger = { at: new THREE.Vector3(), axis: new THREE.Vector3(1, 0, 0) };
  /** How far the trigger finger is bent now. */
  private pull = 0;

  /** `finish` gives a material the light and grain of the rest of the cockpit. `still`: the pose of a body that is not at the controls. It has no right hand, because the one of this model is closed round the stick. */
  constructor(private finish: (m: THREE.MeshStandardMaterial) => THREE.Material, private still?: () => Record<Bone, THREE.Matrix4>) {
    void this.load(`${import.meta.env.BASE_URL}pilot/`).catch(e => console.warn('The pilot could not be loaded', e));
  }

  private async load(from: string) {
    const { m, g, material } = await fetchModel(from, 'body.bin', ''), { extra } = m.head;
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(m.weight, 4, true)); if (this.still) g.setIndex(new THREE.BufferAttribute(handless(m), 1));
    const mesh = new THREE.SkinnedMesh(g, this.finish(material));
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    this.trigger.at.set(...extra.trigger); this.trigger.axis.set(...extra.trigger_axis);
    const rest = pose(REST, 0, this.trigger);
    mesh.bind(new THREE.Skeleton(this.bones, BONES.map(b => rest[b].clone().invert())), new THREE.Matrix4());
    // The bones are placed in the body's own space, so that the body can stand anywhere.
    mesh.bindMode = THREE.DetachedBindMode;
    this.group.add(mesh);
    // Things that are strapped on: a flight card on the left thigh and a watch on the left wrist.
    for (const [group, bone, [p, out, along]] of [[flightCard(this.finish), 'thighL', extra.card], [watch(this.finish), 'foreL', extra.watch]] as const) {
      const z = new THREE.Vector3(...out), y = new THREE.Vector3(...along), x = new THREE.Vector3().crossVectors(y, z).normalize();
      const size = group.scale.x;
      group.matrixAutoUpdate = false; this.group.add(group);
      this.worn.push({ group, bone, at: rest[bone].clone().invert().multiply(new THREE.Matrix4().makeBasis(x, y, z).scale(new THREE.Vector3(size, size, size)).setPosition(...p)) });
    }
    this.show(this.still?.() ?? rest);
  }

  private show(now: Record<Bone, THREE.Matrix4>) {
    BONES.forEach((b, i) => this.bones[i].matrixWorld.copy(now[b]));
    for (const w of this.worn) w.group.matrix.multiplyMatrices(now[w.bone], w.at);
  }
  /** Follow the controls. */
  update(h: Handling, firing: boolean) {
    this.pull += ((firing ? SQUEEZE : 0) - this.pull) * 0.4;
    this.show(pose(h, this.pull, this.trigger));
  }
  /** The painted cockpit is taken without the pilot. */
  set visible(on: boolean) { this.group.visible = on; }
}
