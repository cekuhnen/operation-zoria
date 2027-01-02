import * as THREE from 'three';
import type { Region } from '../sim/terrain';
import { sunlit } from './light';
import { Growth, type Tree, atlas, dice, tiers, tree, tuft } from './woods';

/**
 * Finer trees around the camera, as an extra over the simple ones in cover.ts. A tree has three shapes: simple far away,
 * medium from `MEDIUM` metres, and with single boughs from `NEAR` metres. Each new shape grows inside the old one, and only
 * then the old one shrinks away. Every tree does so at a distance of its own, so no line runs through the woods.
 */
export const NEAR = 400, MEDIUM = 1200;
/** Metres the camera may move before the lists of near and medium trees are made again, and by how much they reach too far for that. */
const STEP_NEAR = 40, STEP_MEDIUM = 100;

/** How far out near (x) and medium (y) trees stand at the moment. 0 is none, and the simple ones stand everywhere. */
const SWAP = { treeSwap: { value: new THREE.Vector2() } };
export type Stage = 'far' | 'medium' | 'near';
/** How large each shape of a tree is, from 0 to 1, at a distance. `own` is the tree's own number from 0 to 1. The shader does the same. */
export function sizes(d: number, own: number, near: number, medium: number): Record<Stage, number> {
  const turn = (edge: number) => { if (edge < 1) return 0; const e = edge * (0.8 + 0.2 * own), t = Math.min(1, Math.max(0, (d - e * 0.75) / (e * 0.25))); return 1 - t * t * (3 - 2 * t); }, one = (v: number) => Math.min(1, Math.max(0, v));
  const n = turn(near), m = turn(medium);
  return { far: 1 - one(m * 2 - 1), medium: one(m * 2) * (1 - one(n * 2 - 1)), near: one(n * 2) };
}
const HEAD = /* glsl */`
  uniform vec2 treeSwap;
  float treeTurn(float edge, float own, float d) { if (edge < 1.0) return 0.0; float e = edge * (0.8 + 0.2 * own); return 1.0 - smoothstep(e * 0.75, e, d); }`;
const SIZE: Record<Stage, string> = {
  far: '1.0 - clamp(treeTurn(treeSwap.y, own, away) * 2.0 - 1.0, 0.0, 1.0)',
  medium: 'clamp(treeTurn(treeSwap.y, own, away) * 2.0, 0.0, 1.0) * (1.0 - clamp(treeTurn(treeSwap.x, own, away) * 2.0 - 1.0, 0.0, 1.0))',
  near: 'clamp(treeTurn(treeSwap.x, own, away) * 2.0, 0.0, 1.0)',
};
interface Shader { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }
/** Metres up to which all trees have their full size, and where the last one ends. */
export interface Reach { full: number; end: number }
/** How much of its size a tree has left at a distance. `odd` is a number of its own from 0 to 1: one shrinks early, the next late. The shader does the same. */
export function left(d: number, odd: number, { full, end }: Reach) { const last = full + (end - full) * (0.4 + 0.6 * odd), t = Math.min(1, Math.max(0, (d - last + (end - full) * 0.4) / ((end - full) * 0.4))); return 1 - t * t * (3 - 2 * t); }
/** Let trees grow and shrink with distance. */
export function resize(s: Shader, stage: Stage, { full, end }: Reach) {
  Object.assign(s.uniforms, SWAP);
  // The turn of a tree gives it its own number: all its shapes stand in the same way.
  s.vertexShader = `${HEAD}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
    { float away = length((modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz), own = fract(instanceMatrix[0].x * 7.31 + instanceMatrix[0].z * 3.17),
        last = ${full.toFixed(1)} + ${(end - full).toFixed(1)} * (0.4 + 0.6 * fract(own * 13.7));
      transformed *= (1.0 - smoothstep(last - ${((end - full) * 0.4).toFixed(1)}, last, away)) * (${SIZE[stage]}); }`);
}
/** Shadows must grow and shrink with their trees, or a tree would stand in the shadow of its own other shape. */
export function shadowOf(stage: Stage, reach: Reach) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = s => { resize(s, stage, reach); if (stage !== 'far') cut(s, 'if (a < 0.45) discard;', '#include <map_fragment>'); };
  m.customProgramCacheKey = () => `shadow of ${stage} trees to ${reach.end}`;
  return m;
}
/** Cut boughs and leaves out of their picture. Far away it blurs, and what is left of each needle counts for more, so that no tree gets bald. */
function cut(s: Shader, then: string, at: string) {
  s.uniforms.boughs = { value: atlas() };
  s.vertexShader = `attribute vec3 hue; attribute vec2 stuff; varying vec3 vHue; varying vec2 vStuff, vBough;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHue = hue; vStuff = stuff; vBough = uv;');
  s.fragmentShader = `uniform sampler2D boughs; varying vec3 vHue; varying vec2 vStuff, vBough;\n${s.fragmentShader}`.replace(at, `${at}
    vec2 grain = vBough * 1024.0; float blur = max(0.0, 0.5 * log2(max(dot(dFdx(grain), dFdx(grain)), dot(dFdy(grain), dFdy(grain))))); vec4 bough = texture2D(boughs, vBough);
    { bool leaf = vStuff.x > 0.5 && vStuff.x < 1.5; float a = leaf ? bough.a * (1.0 + 0.13 * blur) : 1.0; ${then} }`);
}

/** Boughs and leaves in the light of the flight: soft edges, dark inside the crown, snow on top in winter. */
function boughs(winter: boolean, stage: 'near' | 'medium', reach: Reach) {
  // Soft edges need the alpha of the picture, and it stays behind in the canvas. The black behind the canvas in style.css keeps the page from
  // shining through there. Blending would do so too, but takes more than half of the time that these trees need.
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, blending: THREE.NoBlending });
  m.onBeforeCompile = s => {
    sunlit(s); resize(s, stage, reach);
    cut(s, `if (leaf) { diffuseColor.a = clamp((a - 0.42) / max(fwidth(a), 0.08) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.1) discard; }
      vec3 b = min(bough.rgb / max(bough.a, 0.02), 1.0); float open = vStuff.y, bark = 1.0 - step(0.5, vStuff.x);
      // Single light needles would sparkle from far away.
      b.r = mix(b.r, 0.5, min(0.85, blur * 0.3));
      if (leaf) diffuseColor.rgb = mix(diffuseColor.rgb * vHue * (0.35 + 1.35 * b.r), vec3(0.09, 0.065, 0.05) * (0.6 + b.r), b.g * 0.6); else diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), bark) * vHue;
${/* The simple winter trees have the snow in their colour already, so what is under it must be darker. */ winter ? `if (bark < 0.5) diffuseColor.rgb *= 0.6;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.83, 0.88), leaf ? 0.55 * smoothstep(0.25, 0.95, b.b * 0.6 + 0.4 * open) * smoothstep(0.3, 0.9, open) : bark > 0.5 ? 0.15 : 0.3 * open * open);` : ''}
      diffuseColor.rgb *= 0.4 + 0.6 * open;`, '#include <color_fragment>');
    // The leaves have the normals of the crown they belong to, whichever side of them you see.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
  };
  m.customProgramCacheKey = () => `${stage} trees ${winter}`;
  return m;
}

type Kind = Exclude<Tree, 'shrub' | 'twigs'>;
/** What grows in each region: conifers first, then the rest, each with its share. */
export const KINDS: Record<Region['id'], [[Kind, number][], [Kind, number][]]> = {
  carpathians: [[['spruce', 1]], [['leaf', 1]]],
  lofoten: [[['spruce', 1]], [['birch', 1]]],
  gotland: [[['pine', 0.8], ['spruce', 0.2]], [['birch', 0.6], ['leaf', 0.4]]],
  odesa: [[['pine', 1]], [['leaf', 1]]],
  baltic: [[['pine', 0.55], ['spruce', 0.45]], [['birch', 0.6], ['leaf', 0.4]]],
  border: [[['pine', 1]], [['leaf', 0.7], ['birch', 0.3]]],
  lapland: [[['spruce', 0.6], ['pine', 0.4]], [['bare', 1]]],
};
export const kindOf = (id: Region['id'], needles: boolean, v: number): Kind => { const list = KINDS[id][needles ? 0 : 1]; let n = v * 97 % 1; for (const [k, share] of list) if ((n -= share) < 0) return k; return list[list.length - 1][0]; };

/** Width and height a 10 m tree is stretched to, to fill about the same space as the simple shapes, 22 and 17 m high. */
const STRETCH: Record<Kind, [number, number]> = { spruce: [2.4, 2.15], pine: [2.1, 2.1], leaf: [1.8, 1.8], birch: [2.1, 1.8], bare: [2, 1.8] };
export const FORMS: Record<Kind, number> = { spruce: 3, pine: 2, leaf: 2, birch: 2, bare: 2 };
/** Bring a tree to its size. Pines are a warmer green than the spruces they share their colour with. */
function grown(kind: Kind, g: THREE.BufferGeometry) {
  const [w, h] = STRETCH[kind], hue = g.attributes.hue, stuff = g.attributes.stuff;
  if (kind === 'pine') for (let i = 0; i < hue.count; i++) if (stuff.getX(i) > 0.5) hue.setXYZ(i, hue.getX(i) * 1.3, hue.getY(i) * 1.05, hue.getZ(i) * 0.7);
  return g.scale(w, h, w);
}
const shapes = new Map<string, THREE.BufferGeometry>();
const once = (key: string, make: () => THREE.BufferGeometry) => { let g = shapes.get(key); if (!g) shapes.set(key, g = make()); return g; };
/** A tree with single boughs. */
export const nearTree = (kind: Kind, form: number) => once(`${kind} ${form}`, () => grown(kind, tree(kind, form, 0).clone()));
/** A tree from half a kilometre away: the outline and the leaves are right, but there are only a few of them. */
export const mediumTree = (kind: Kind) => once(kind, () => grown(kind, medium(kind)));
function medium(kind: Kind) {
  const b = new Growth(), r = dice(kind.length * 17), V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), trunk = (top: number, wide: number, hue: [number, number, number]) => b.stem([[V(0, -0.3, 0), wide], [V(0, top, 0), wide * 0.4]], () => hue, 3, 0.7);
  if (kind === 'spruce') { tiers(b, 7, 2.2, 6, 6, 0.95); return b.geometry(); }
  /** Tufts all round a heart, and one in it. */
  const crown = (y: number, wide: number, high: number, count: number, size: number, cell: number) => {
    const heart = V(0, y, 0);
    for (let k = 0; k <= count; k++) { const up = k ? 1 - 2 * (k - 0.5) / count : 0, out = k ? Math.sqrt(1 - up * up) * wide : 0, a = k * 2.4; tuft(b, V(Math.cos(a) * out, y + up * high, Math.sin(a) * out), size * (0.85 + r() * 0.3), cell, r, heart, wide + size * 0.6, 2 + +(k % 2 === 0)); }
  };
  if (kind === 'pine') { trunk(8.5, 0.2, [0.27, 0.13, 0.07]); crown(7.4, 1.15, 1.25, 7, 1.05, 1); }
  else if (kind === 'leaf') { trunk(5, 0.22, [0.14, 0.12, 0.1]); crown(5.9, 1.7, 1.9, 8, 1.5, 2); }
  else if (kind === 'birch') { trunk(6, 0.17, [0.62, 0.6, 0.54]); crown(6, 1.15, 2.7, 8, 1.2, 2); }
  else {
    trunk(7, 0.17, [0.62, 0.6, 0.54]);
    for (let k = 0; k < 14; k++) { const t = k / 14, a = k * 2.4, y = 2.4 + t * 5, d = V(Math.cos(a), 0.7 + t * 0.9, Math.sin(a)).normalize(), l = 3.4 * (1 - t * 0.35), s = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(l * 0.4), p = V(0, y, 0), q = p.clone().addScaledVector(d, l), n = V(0, 1, 0); b.quad([p.clone().sub(s), q.clone().sub(s), q.clone().add(s), p.clone().add(s)], [n, n, n, n], [[0, 0], [1, 0], [1, 1], [0, 1]], 3, [1, 1, 1], 1, [0.8, 1, 1, 0.8]); }
  }
  return b.geometry();
}

/** Trees that stand together: their simple meshes, one for conifers and one for the rest, and the kind of each tree. */
export interface Grove { x: number; z: number; meshes: THREE.InstancedMesh[]; kinds: Uint8Array[] }
/** Every shape a tree near you can have, as numbers for `Grove.kinds`. */
export const SORTS = (Object.keys(FORMS) as Kind[]).flatMap(kind => Array.from({ length: FORMS[kind] }, (_, form) => ({ kind, form })));
export const sortOf = (id: Region['id'], needles: boolean, v: number) => { const kind = kindOf(id, needles, v), form = Math.floor(v * 53 % 1 * FORMS[kind]); return SORTS.findIndex(s => s.kind === kind && s.form === form); };

interface Ring { stage: 'near' | 'medium'; reach: number; step: number; pools: Map<string, THREE.InstancedMesh>; at: { x: number; y: number; z: number } | null; made: number }
export class FineTrees {
  /** 0 is only simple trees, 1 all of them at their full distance. */
  private grown = 0;
  private rings: Ring[] = [
    { stage: 'near', reach: NEAR, step: STEP_NEAR, pools: new Map(), at: null, made: -1 },
    { stage: 'medium', reach: MEDIUM, step: STEP_MEDIUM, pools: new Map(), at: null, made: -1 },
  ];
  private looks: Record<'near' | 'medium', { material: THREE.Material; shadow: THREE.Material }> | null = null;
  constructor(private winter: boolean, private block: number, private end: Reach) { SWAP.treeSwap.value.set(0, 0); }
  /** Move towards fine trees or back to simple ones, over about a second and a half. */
  ease(wanted: boolean, dt: number) {
    this.grown = Math.min(1, Math.max(0, this.grown + (wanted ? dt : -dt) / 1.5));
    const k = this.grown * this.grown * (3 - 2 * this.grown); SWAP.treeSwap.value.set(NEAR * k, MEDIUM * k);
  }
  /** `version` counts how often the groves have changed. */
  update(group: THREE.Group, groves: Iterable<Grove>, version: number, cam: { x: number; y: number; z: number }) {
    if (!this.grown) { for (const r of this.rings) this.clear(group, r); return; }
    for (const r of this.rings) {
      if (!r.at || r.made !== version || Math.hypot(cam.x - r.at.x, cam.y - r.at.y, cam.z - r.at.z) > r.step) { r.at = { ...cam }; r.made = version; this.gather(group, r, groves); }
      for (const m of r.pools.values()) m.position.set(r.at.x - cam.x, r.at.y - cam.y, r.at.z - cam.z);
    }
  }
  /** Copy the trees that are near enough into the meshes of this ring. */
  private gather(group: THREE.Group, r: Ring, groves: Iterable<Grove>) {
    const { x: cx, y: cy, z: cz } = r.at!, far = r.reach + r.step, found = new Map<string, { sort: number; from: THREE.InstancedMesh; i: number; x: number; z: number }[]>();
    for (const g of groves) {
      const ox = g.x * this.block - cx, oz = g.z * this.block - cz;
      if (Math.hypot(Math.max(ox, 0, -ox - this.block), Math.max(oz, 0, -oz - this.block)) > far) continue;
      g.meshes.forEach((from, n) => {
        const e = from.instanceMatrix.array, kinds = g.kinds[n];
        for (let i = 0; i < kinds.length; i++) {
          const x = e[i * 16 + 12] + ox, y = e[i * 16 + 13] - cy, z = e[i * 16 + 14] + oz;
          if (x * x + y * y + z * z > far * far) continue;
          const { kind, form } = SORTS[kinds[i]], key = r.stage === 'near' ? `${kind} ${form}` : kind, list = found.get(key), one = { sort: kinds[i], from, i, x: ox, z: oz };
          if (list) list.push(one); else found.set(key, [one]);
        }
      });
    }
    for (const [key, m] of r.pools) if (!found.has(key)) m.count = 0, m.visible = false;
    for (const [key, list] of found) {
      const m = this.pool(group, r, key, list[0].sort, list.length), e = m.instanceMatrix.array, c = m.instanceColor!.array;
      list.forEach(({ from, i, x, z }, n) => {
        const f = from.instanceMatrix.array, q = from.instanceColor!.array;
        for (let k = 0; k < 16; k++) e[n * 16 + k] = f[i * 16 + k];
        e[n * 16 + 12] += x; e[n * 16 + 13] -= cy; e[n * 16 + 14] += z;
        for (let k = 0; k < 3; k++) c[n * 3 + k] = q[i * 3 + k];
      });
      m.count = list.length; m.visible = true;
      for (const [a, size] of [[m.instanceMatrix, 16], [m.instanceColor!, 3]] as const) { a.clearUpdateRanges(); a.addUpdateRange(0, list.length * size); a.needsUpdate = true; }
    }
  }
  /** A mesh with room for this many trees. */
  private pool(group: THREE.Group, r: Ring, key: string, sort: number, count: number) {
    const old = r.pools.get(key); if (old && old.instanceMatrix.count >= count) return old;
    if (old) { group.remove(old); old.dispose(); }
    this.looks ??= { near: { material: boughs(this.winter, 'near', this.end), shadow: shadowOf('near', this.end) }, medium: { material: boughs(this.winter, 'medium', this.end), shadow: shadowOf('medium', this.end) } };
    const { kind, form } = SORTS[sort], look = this.looks[r.stage], room = 2 ** Math.ceil(Math.log2(Math.max(64, count * 1.2)));
    const m = new THREE.InstancedMesh(r.stage === 'near' ? nearTree(kind, form) : mediumTree(kind), look.material, room);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.customDepthMaterial = look.shadow; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    group.add(m); r.pools.set(key, m); return m;
  }
  private clear(group: THREE.Group, r: Ring) { for (const m of r.pools.values()) { group.remove(m); m.dispose(); } r.pools.clear(); r.at = null; }
  dispose(group: THREE.Group) { for (const r of this.rings) this.clear(group, r); if (this.looks) for (const l of Object.values(this.looks)) { l.material.dispose(); l.shadow.dispose(); } this.looks = null; SWAP.treeSwap.value.set(0, 0); }
}
