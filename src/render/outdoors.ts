import * as THREE from 'three';
import { forget, own } from './release';
import { SHELTER } from '../sim/shelter';
import type { Sky } from '../sim/skies';
import { type Region, hash2, region } from '../sim/terrain';
import { type P, Shape } from './shape';
import { BACK, FRONT, Hangar, mound } from './shelter';
import { type Bulk, type Spark, type Strip, airbase, beside, lightUp } from './airbase';
import { lookAt } from './sky';
import { type Tree, atlas, dice, painted, tree } from './woods';

/** Where the view begins, and where the taxiway ends in the distance. Metres, away from the room along +z. */
const FROM = 10.5, END = 116, SHORE = 300;
/** The lie of a net: how wide to each side, how far out, how high at the building and at its outer edge, and how far its edge hangs down. */
export interface Net { wide: number; deep: number; high: number; low: number; hem: number }
const NET: Net = { wide: 7.2, deep: 6.4, high: 5.75, low: 4.75, hem: 0.8 };
/** The part of the ground whose shadows are painted. */
const SHADE = { x: 64, from: 8, to: 136 };
/** The same, coarser, for the large buildings of the whole base. */
const WIDE = { x: 200, to: 240 };
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return (hash2(i, j) * (1 - u) + hash2(i + 1, j) * u) * (1 - v) + (hash2(i, j + 1) * (1 - u) + hash2(i + 1, j + 1) * u) * v; };
const rough = (x: number, y: number) => noise(x, y) * 0.6 + noise(x * 2.3 + 9, y * 2.3 + 4) * 0.28 + noise(x * 5.1, y * 5.1 + 7) * 0.12;

/** What grows where: kinds with their share, the height of the wood, the colour of the grass, and the hills behind it as height above distance. */
interface Land { trees: [Tree, number][]; high: number; grass: [number, number]; hills: number; jagged: number; open?: number }
const LANDS: Record<Region['id'], Land> = {
  carpathians: { trees: [['spruce', 0.8], ['leaf', 0.2]], high: 15, grass: [0x5c6b30, 0x8a8248], hills: 0.085, jagged: 0.25 },
  lofoten: { trees: [['birch', 0.75], ['spruce', 0.25]], high: 7, grass: [0x5f6d3a, 0x857c4c], hills: 0.115, jagged: 1, open: 0.4 },
  gotland: { trees: [['pine', 0.75], ['spruce', 0.15], ['birch', 0.1]], high: 12.5, grass: [0x69703c, 0x9a8f58], hills: 0.012, jagged: 0 },
  odesa: { trees: [['leaf', 1]], high: 9.5, grass: [0x77753c, 0xa89658], hills: 0.012, jagged: 0, open: 0.2 },
  baltic: { trees: [['pine', 0.4], ['spruce', 0.3], ['birch', 0.3]], high: 14, grass: [0x5b6b34, 0x868048], hills: 0.015, jagged: 0 },
  border: { trees: [['leaf', 0.6], ['pine', 0.25], ['birch', 0.15]], high: 12, grass: [0x6a6f36, 0x96894e], hills: 0.02, jagged: 0 },
  lapland: { trees: [['spruce', 0.45], ['pine', 0.35], ['bare', 0.2]], high: 10, grass: [0x8a7f5c, 0x9c8c62], hills: 0.05, jagged: 0.1 },
};
/** The base by the shelter in the opening film and at the ready room, in deep snow. */
const SNOWED: Land = { trees: [['spruce', 0.6], ['pine', 0.25], ['bare', 0.15]], high: 13, grass: [0x8a7f5c, 0x9c8c62], hills: 0.055, jagged: 0.1 };
const GREEN: Record<Tree, number[]> = { spruce: [0x394b27, 0x42522b, 0x324526], pine: [0x4a6238, 0x546b3f, 0x455b3a], leaf: [0x46592a, 0x516430, 0x3f532a], birch: [0x586a32, 0x62713a, 0x4f6331], bare: [0x6b5c50, 0x75655a, 0x5f5248], shrub: [0x4f672f, 0x5f7436, 0x6d7a3d], twigs: [0x70594a, 0x7c6350, 0x64503f] };

const COMMON = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform vec3 sunWay, sunLight, skyLight, landLight, haze, tint; uniform float far_, snow; varying vec3 vAt, vN, vEye;
  float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float f2(vec2 p) { return n2(p) * 0.5 + n2(p * 2.1 + 7.3) * 0.27 + n2(p * 4.3 + 1.7) * 0.15 + n2(p * 8.9 + 3.1) * 0.08; }
  /** Detail finer than a pixel fades out instead of shimmering. */
  float seen(float size, float px) { return 1.0 - smoothstep(size * 0.35, size, px); }
  vec3 sent(vec3 c) { float d = length(vEye); return mix(c, haze, 1.0 - exp(-d / far_)) * tint; }`;
const VERTEX = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vAt, vN, vEye;`;
const PLACE = /* glsl */`vAt = p; vec4 seenAt = modelViewMatrix * vec4(p, 1.0); vEye = seenAt.xyz; gl_Position = projectionMatrix * seenAt;
  #include <logdepthbuf_vertex>
`;

type Light = Record<'sunWay' | 'sunLight' | 'skyLight' | 'landLight' | 'haze' | 'tint' | 'far_' | 'snow', THREE.IUniform>;
const paint = (u: Record<string, THREE.IUniform>, vertexShader: string, fragmentShader: string, more: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERTEX + vertexShader, fragmentShader: COMMON + fragmentShader, side: THREE.DoubleSide, ...more });

/** Trees, undergrowth: pictures of boughs on many small faces, with soft edges. */
const wood = (u: Light) => paint({ ...u, atlas: { value: atlas() } }, /* glsl */`
  attribute vec3 hue; attribute vec2 stuff; varying vec2 vUv; varying vec3 vHue, vLeaf, vSun; varying vec2 vStuff; uniform vec3 sunWay;
  void main() { vec3 p = (instanceMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(instanceMatrix) * normal); vUv = uv; vHue = hue; vStuff = stuff; vLeaf = instanceColor; vSun = normalMatrix * sunWay; ${PLACE} }`, /* glsl */`
  uniform sampler2D atlas; varying vec2 vUv; varying vec3 vHue, vLeaf, vSun; varying vec2 vStuff;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 c, n = normalize(vN); float cover = 1.0, open = vStuff.y, thin = 0.0, white = 0.0;
    if (vStuff.x > 0.5) {
      // Far away the picture blurs: what is left of each needle then counts for more, so that no tree gets bald.
      vec2 q = vUv * 1024.0; float lod = max(0.0, 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); vec4 t = texture2D(atlas, vUv); float a = t.a * (1.0 + 0.13 * lod);
      cover = clamp((a - 0.42) / max(fwidth(a), 0.08) + 0.5, 0.0, 1.0); if (cover < 0.03) discard;
      t.rgb /= max(t.a, 0.02); c = mix(vLeaf * vHue * (0.2 + 1.35 * t.r), vec3(0.09, 0.065, 0.05) * (0.6 + t.r), t.g * 0.85); thin = 1.0 - t.g;
      white = snow * smoothstep(0.15, 0.75, t.b * 0.45 + n2(vAt.xz * 1.9 + vAt.y) * 0.7) * smoothstep(0.35, 0.8, n.y) * smoothstep(0.25, 0.7, open);
    } else { float s = n2(vec2(atan(n.x, n.z) * 9.0, vAt.y * 2.6)); c = vHue * (0.55 + 0.75 * s); if (vHue.r > 0.5) c *= 1.0 - 0.75 * smoothstep(0.62, 0.7, n2(vec2(atan(n.x, n.z) * 1.6, vAt.y * 9.0))); white = snow * 0.7 * smoothstep(0.45, 0.6, n2(vec2(vAt.y * 3.0, vAt.x)) * step(0.2, n.x)); }
    c = mix(c, vec3(0.8, 0.83, 0.88), white);
    float to = dot(n, sunWay), lit = clamp(to * 0.72 + 0.28, 0.0, 1.0) * smoothstep(0.2, 0.85, open), through = thin * (1.0 - white) * pow(clamp(dot(normalize(vEye), normalize(vSun)), 0.0, 1.0), 4.0);
    vec3 light = sunLight * (lit + 0.5 * through * open) + mix(landLight, skyLight, n.y * 0.5 + 0.5) * open * open;
    gl_FragColor = vec4(sent(c * light), cover);
  }`, { alphaToCoverage: true });

/** The ground: concrete, grass or snow, by how far it is from the edge of the pavement. */
const ground = (u: Light, shade: THREE.Texture, land: Land, white: boolean, wide: THREE.Texture | null = null) => paint({ ...u, shade: { value: shade }, wide: { value: wide }, base: { value: +!!wide }, grass: { value: new THREE.Color(land.grass[0]) }, straw: { value: new THREE.Color(land.grass[1]) }, white: { value: +white } }, /* glsl */`
  attribute float edge; varying float vEdge; varying vec3 vUp; void main() { vec3 p = position; vN = normal; vUp = normalMatrix * normal; vEdge = edge; ${PLACE} }`, /* glsl */`
  uniform sampler2D shade, wide; uniform vec3 grass, straw; uniform float white, base; varying float vEdge; varying vec3 vUp;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = vAt.xz; vec3 n = normalize(vN); if (n.y < 0.0) n = -n; float px = max(length(dFdx(p)), length(dFdy(p))) * 0.7, edge = max(vEdge, p.y - ${END}.0), broad = f2(p * 0.16), mid = f2(p * 1.3), fine = mix(0.5, f2(p * 9.0), seen(0.12, px)), dust = mix(0.5, n2(p * 95.0), seen(0.02, px));
    vec2 q = p / vec2(3.75, 5.0); vec2 j = abs(fract(q) - 0.5); float ajoin = max(1.0 - smoothstep(0.004, 0.004 + px / 3.75 + 0.002, 0.5 - j.x), 1.0 - smoothstep(0.003, 0.003 + px / 5.0 + 0.0015, 0.5 - j.y)) * seen(0.09, px), slab = h2(floor(q));
    // Cast slabs, each a little different, with tar in the joints, oil, and rubber where wheels run
    vec3 hard = vec3(0.235, 0.232, 0.22) * (0.82 + 0.22 * slab + 0.36 * (broad - 0.5) + 0.3 * (mid - 0.5) + 0.22 * (fine - 0.5) + 0.2 * (dust - 0.5)); hard *= 1.0 - 0.55 * ajoin;
    float crack = (1.0 - smoothstep(0.0, 0.012 + px * 0.6, abs(n2(p * 0.7 + 3.0 * n2(p * 0.4)) - 0.5))) * smoothstep(0.55, 0.7, n2(p * 0.23 + 5.0)); hard *= 1.0 - 0.35 * crack * seen(0.2, px);
    float wheel = exp(-pow((abs(p.x) - 1.25) * 3.2, 2.0)) + 0.7 * exp(-pow(p.x * 4.2, 2.0)); hard *= 1.0 - 0.2 * wheel * (0.6 + 0.8 * mid); hard *= 1.0 - 0.45 * smoothstep(0.66, 0.8, n2(p * 0.9 + 11.0)) * smoothstep(4.0, 0.0, abs(p.x));
    float mark = (1.0 - smoothstep(0.075, 0.075 + px, abs(p.x))) * (0.55 + 0.45 * smoothstep(0.3, 0.6, mid + 0.4 * fine)); if (white > 0.5) mark *= 0.15; vec3 yellow = vec3(0.55, 0.36, 0.06); hard = mix(hard, yellow, mark * 0.85); hard = mix(hard, yellow * 0.9, 0.7 * (1.0 - white) * (1.0 - smoothstep(0.07, 0.07 + px, abs(edge + 0.6))) * smoothstep(0.35, 0.6, mid));
    // Grass: mown beside the pavement, higher and drier farther out, with bare earth at the edge
    float dry = smoothstep(0.38, 0.72, f2(p * 0.11 + 4.0) + 0.25 * (mid - 0.5)), blade = mix(0.5, n2(p * vec2(60.0, 34.0)), seen(0.035, px)); vec3 soft = mix(grass, straw, dry * 0.75) * (0.62 + 0.45 * mid + 0.5 * (fine - 0.5) + 0.55 * (blade - 0.5)); soft = mix(soft, vec3(0.16, 0.125, 0.085) * (0.7 + 0.6 * fine), (1.0 - smoothstep(0.05, 0.55, edge - 0.6 * mid)) * 0.8 + 0.45 * smoothstep(0.68, 0.78, n2(p * 0.5 + 2.0)));
    // The edge itself is broken: grass creeps over the concrete
    float over = smoothstep(-0.02, 0.05, edge + 0.32 * (mid - 0.42) + 0.14 * (fine - 0.5)); vec3 c = mix(hard, soft, over); float wet = 0.0;
    if (white > 0.5) {
      vec3 pure = vec3(0.79, 0.82, 0.87) * (0.93 + 0.08 * mid + 0.1 * (fine - 0.5)); vec2 g = vec2(f2(p * 2.6 + 0.12) - f2(p * 2.6), f2(p * 2.6 + vec2(0.0, 0.31)) - f2(p * 2.6)) * 1.5 * seen(0.6, px); n = normalize(n + vec3(g.x, 0.0, g.y));
      // Ploughed: a thin packed film stays, streaked along the way the blade went, open where wheels ran
      float streak = f2(vec2(p.x * 3.4, p.y * 0.16)), film = smoothstep(0.34, 0.62, streak * 0.55 + broad * 0.4 + 0.22 * fine + 0.1 - 0.42 * min(1.0, wheel) - 0.1 * mark); wet = (1.0 - film) * (1.0 - over); vec3 packed_ = pure * mix(vec3(0.62, 0.66, 0.72), vec3(0.86), streak);
      c = mix(mix(hard * 0.55, packed_, film * 0.9), pure * (1.0 - 0.22 * (1.0 - smoothstep(0.2, 2.2, edge)) * (0.4 + fine)), smoothstep(-0.7, 0.0, edge + 0.7 * (mid - 0.5)));
    } else wet = 0.25 * smoothstep(0.55, 0.75, broad) * (1.0 - over);
    vec2 at = vec2(p.x / ${(SHADE.x * 2).toFixed(1)} + 0.5, (p.y - ${SHADE.from}.0) / ${SHADE.to - SHADE.from}.0), in_ = step(abs(at - 0.5), vec2(0.5)); vec3 dark = mix(vec3(1.0), texture2D(shade, at).rgb, in_.x * in_.y);
    if (base > 0.5) dark = min(dark, texture2D(wide, vec2(p.x / ${(WIDE.x * 2).toFixed(1)} + 0.5, p.y / ${WIDE.to}.0)).rgb);
    vec3 light = sunLight * max(0.0, dot(n, sunWay)) * dark.r + mix(landLight, skyLight, 0.5 + 0.5 * n.y) * dark.g; c *= light;
    vec3 v = normalize(vEye); float up = abs(dot(v, normalize(vUp))); c += haze * wet * 0.55 * pow(1.0 - up, 4.0) * dark.g;
    if (white > 0.5) c += sunLight * 0.7 * step(0.9965, n2(p * 210.0)) * seen(0.012, px) * dark.r * (1.0 - wet);
    gl_FragColor = vec4(sent(c), 1.0);
  }`);
/** Blades of grass, or dry stalks standing out of the snow. */
const blades = (u: Light, shade: THREE.Texture) => paint({ ...u, shade: { value: shade } }, /* glsl */`
  varying vec3 vHue; varying float vHigh; void main() { vec3 p = (instanceMatrix * vec4(position, 1.0)).xyz; vN = vec3(0.0, 1.0, 0.0); vHue = instanceColor; vHigh = uv.y; ${PLACE} }`, /* glsl */`
  uniform sampler2D shade; varying vec3 vHue; varying float vHigh;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 at = vec2(vAt.x / ${(SHADE.x * 2).toFixed(1)} + 0.5, (vAt.z - ${SHADE.from}.0) / ${SHADE.to - SHADE.from}.0); vec3 dark = texture2D(shade, at).rgb;
    gl_FragColor = vec4(sent(vHue * (0.45 + 0.75 * vHigh) * (sunLight * max(0.15, sunWay.y) * dark.r + skyLight * dark.g * (0.55 + 0.45 * vHigh))), 1.0); }`);
/** Sky, drifting cloud, the hills on the horizon and the far edge of the woods. */
const heaven = (u: Light, look: ReturnType<typeof lookAt>, sky: Sky, land: Land, white: boolean) => paint({ ...u, low: { value: new THREE.Color(look.fog) }, mid_: { value: new THREE.Color(look.mid) }, top: { value: new THREE.Color(look.top) }, glow: { value: new THREE.Color(look.glow) }, kind: { value: ['day', 'evening', 'night', 'cloud'].indexOf(sky) }, hills: { value: land.hills }, belt_: { value: land.high / 14 }, jagged: { value: land.jagged }, white: { value: +white }, leaf: { value: new THREE.Color(GREEN[land.trees[0][0]][0]) } }, /* glsl */`void main() { vec3 p = position; vN = normal; ${PLACE} }`, /* glsl */`
  uniform vec3 low, mid_, top, glow, leaf; uniform float kind, hills, jagged, white, belt_;
  float ridge(float x, float s) { return f2(vec2(x * 2.6, s)) * 0.72 + (f2(vec2(x * 11.0, s + 3.0)) - 0.5) * (0.1 + 0.3 * jagged) + (f2(vec2(x * 60.0, s + 5.0)) - 0.5) * (0.03 + 0.1 * jagged) + 0.14; }
  void main() {
    #include <logdepthbuf_fragment>
    float t = vAt.y / ${SHORE}.0, x = atan(vAt.x, vAt.z); vec3 c = mix(low, mid_, smoothstep(0.03, 0.27, t)); c = mix(c, top, smoothstep(0.2, 0.62, t));
    vec3 d = normalize(vAt); float near = max(0.0, dot(d, sunWay)); if (kind < 1.5) c += glow * (0.22 * pow(near, 6.0) + 0.5 * pow(near, 90.0));
    vec2 q = d.xz / (max(d.y, 0.0) + 0.13); float puff = f2(q * vec2(0.8, 1.7) + 3.0), more = f2(q * vec2(0.8, 1.7) + 3.0 + sunWay.xz * 0.16);
    if (kind > 2.5) c *= 0.86 + 0.3 * puff; else { float veil = smoothstep(0.5, 0.78, puff) * smoothstep(0.02, 0.12, t); vec3 cloud = kind < 0.5 ? mix(vec3(0.5, 0.56, 0.64), vec3(0.95), clamp(0.55 + 5.0 * (puff - more), 0.0, 1.0)) : kind < 1.5 ? mix(vec3(0.27, 0.24, 0.36), vec3(0.95, 0.5, 0.34), clamp(0.45 + 5.0 * (puff - more), 0.0, 1.0)) : low * 1.15; c = mix(c, cloud, veil * (kind < 1.5 ? 0.6 : 0.5));
      if (kind > 1.5) { vec2 s = d.xy / d.z * 170.0; float star = h2(floor(s)); c += vec3(0.75, 0.82, 1.0) * step(0.992, star) * smoothstep(0.4, 0.05, length(fract(s) - 0.5)) * (1.0 - veil) * smoothstep(0.04, 0.2, t) * fract(star * 977.0); } }
    vec3 light = sunLight * 0.45 + skyLight * 0.7; float px = fwidth(t) + 1e-5;
    for (int i = 0; i < 2; i++) { float s = i == 0 ? 4.0 : 9.0, high = hills * (i == 0 ? 1.0 : 0.62) * (0.35 + ridge(x, s)), in_ = 1.0 - smoothstep(high - px, high + px, t); vec2 r = vec2(x * 46.0 + t * 30.0, t * 80.0 + s); float side = f2(r * 0.5) - f2(r * 0.5 + vec2(0.35, -0.2)); float bare = max(white * 0.75, jagged * smoothstep(0.35, 0.7, t / max(high, 0.01) + 0.4 * (f2(r) - 0.5)) * 0.8); vec3 hill = mix(leaf * (0.7 + 0.6 * f2(r * 2.0)), mix(vec3(0.3, 0.29, 0.28), vec3(0.78, 0.81, 0.86), white), bare * (0.6 + 0.5 * f2(r))) * light * clamp(0.85 + side * 2.4, 0.4, 1.4); c = mix(c, mix(hill, haze, i == 0 ? 0.72 : 0.5), in_); }
    // The woods at the far end, as a dark edge of many tops
    float cell_ = floor(x * 150.0), spire = 1.0 - 2.0 * abs(fract(x * 150.0) - 0.5), tops = (0.026 + 0.014 * n2(vec2(x * 9.0, 2.0)) + 0.008 * h2(vec2(cell_, 1.0)) * spire) * belt_ + 0.005 * n2(vec2(x * 420.0, t * 300.0)); vec3 belt = leaf * (0.45 + 0.5 * n2(vec2(x * 190.0, t * 260.0))) * light; belt = mix(belt, vec3(0.7) * light, white * 0.3 * n2(vec2(x * 160.0, t * 400.0))); c = mix(c, mix(belt, haze, 1.0 - exp(-230.0 / far_)), 1.0 - smoothstep(tops - px, tops + px, t));
    gl_FragColor = vec4(c * tint, 1.0);
  }`, { depthWrite: false });

/** One piece of net that repeats without a seam: knotted cord, with strips of cloth cut like leaves drawn through it. */
let woven: THREE.Texture | null = null;
function weave() {
  if (woven) return woven;
  const S = 1024; woven = painted(S, g => {
  const r = dice(9), N = 24, q = S / N; g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = 'rgb(105,0,255)'; g.lineWidth = 3; for (let k = -N; k <= N * 2; k++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(k * q, 0); g.lineTo(k * q + s * S, S); g.stroke(); }
  g.fillStyle = 'rgb(120,0,255)'; for (let i = 0; i <= N * 2; i++) for (let j = 0; j <= N * 2; j++) if ((i + j) % 2 === 0) { g.beginPath(); g.arc(i * q / 2, j * q / 2, 3.4, 0, 7); g.fill(); }
  // Red is light and shade in the cloth, green which of its colours it has.
  for (let k = 0; k < 165; k++) {
    const x = r() * S, y = r() * S, hue = Math.floor(noise(x / 210, y / 210) * 3.6 + r() * 0.9) / 4, a = r() * 6.28, n = 5 + Math.floor(r() * 3), size = 30 + r() * 30, lit = 0.55 + r() * 0.4, points: [number, number][] = [];
    for (let i = 0; i < n; i++) { const w = a + i / n * 6.283, long = size * (0.75 + r() * 0.6); points.push([Math.cos(w - 0.26) * size * 0.3, Math.sin(w - 0.26) * size * 0.3], [Math.cos(w - 0.13) * long, Math.sin(w - 0.13) * long], [Math.cos(w + 0.16) * long * 0.92, Math.sin(w + 0.16) * long * 0.92]); }
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { if (Math.abs(x + dx - S / 2) > S / 2 + 90 || Math.abs(y + dy - S / 2) > S / 2 + 90) continue; g.save(); g.translate(x + dx, y + dy); const f = g.createLinearGradient(-size, -size, size, size); f.addColorStop(0, `rgb(${lit * 255 | 0},${hue * 255 | 0},0)`); f.addColorStop(0.55, `rgb(${lit * 190 | 0},${hue * 255 | 0},0)`); f.addColorStop(1, `rgb(${lit * 235 | 0},${hue * 255 | 0},0)`); g.fillStyle = f; g.beginPath(); points.forEach(([u, v], i) => i ? g.lineTo(u, v) : g.moveTo(u, v)); g.closePath(); g.fill(); g.restore(); }
  }
  }); woven.wrapS = woven.wrapT = THREE.RepeatWrapping; woven.premultiplyAlpha = true; woven.anisotropy = 8; return woven;
}
const netting = (u: Light) => paint({ ...u, weave: { value: weave() } }, /* glsl */`varying vec2 vUv; void main() { vec3 p = position; vN = normal; vUv = uv; ${PLACE} }`, /* glsl */`
  uniform sampler2D weave; varying vec2 vUv;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 q = vUv * 1024.0; float lod = max(0.0, 0.5 * log2(max(dot(dFdx(q), dFdx(q)), dot(dFdy(q), dFdy(q))))); vec4 t = texture2D(weave, vUv); float a = t.a * (1.0 + 0.1 * lod), cover = clamp((a - 0.45) / max(fwidth(a), 0.08) + 0.5, 0.0, 1.0); if (cover < 0.03) discard; t.rgb /= max(t.a, 0.02);
    vec3 cloth = t.g < 0.13 ? vec3(0.085, 0.115, 0.045) : t.g < 0.38 ? vec3(0.13, 0.155, 0.06) : t.g < 0.63 ? vec3(0.055, 0.08, 0.04) : vec3(0.2, 0.165, 0.09); vec3 c = mix(cloth * (0.45 + 0.85 * t.r), vec3(0.06, 0.06, 0.04), t.b); vec3 n = normalize(vN); if (n.y < 0.0) n = -n;
    // From below, the light comes through the cloth; folds that turn away stay darker.
    float to = dot(n, sunWay); gl_FragColor = vec4(sent(c * (sunLight * (0.22 + 0.55 * max(0.0, to)) + mix(landLight, skyLight, 0.35 + 0.4 * n.y) * 0.75)), cover);
  }`, { alphaToCoverage: true });
/** Poles, ropes and lamps: plain colours in the same light. */
const plain = (u: Light) => paint(u, /* glsl */`attribute vec3 hue; varying vec3 vHue; void main() { vec3 p = position; vN = normal; vHue = hue; ${PLACE} }`, /* glsl */`varying vec3 vHue; void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vN); gl_FragColor = vec4(vHue.r > 1.5 ? vHue * 0.12 * vec3(0.35, 0.8, 5.0) : sent(vHue * (0.8 + 0.3 * n2(vAt.xy * 40.0)) * (sunLight * max(0.0, dot(n, sunWay)) + mix(landLight, skyLight, n.y * 0.5 + 0.5))), 1.0); }`);

/** Lamps so far away that only their light is seen. */
const glints = (u: Light) => paint(u, /* glsl */`attribute vec3 hue; attribute float size; varying vec3 vHue; void main() { vec3 p = position; vN = vec3(0.0, 1.0, 0.0); vHue = hue; ${PLACE} gl_PointSize = max(2.5, size * 1000.0 * projectionMatrix[1][1] / gl_Position.w); }`, /* glsl */`varying vec3 vHue; void main() {
    #include <logdepthbuf_fragment>
    float r = length(gl_PointCoord - 0.5) * 2.0; if (r > 1.0) discard; gl_FragColor = vec4(vHue * exp(-3.5 * r * r) * exp(-length(vEye) / far_) * tint, 1.0); }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

/** Your shelter: its concrete and steel, or the earth over it, with grass or snow. It stands in the same light and mist. */
const built = (u: Light, land: Land, earth: boolean) => paint({ ...u, earth: { value: +earth }, grass: { value: new THREE.Color(land.grass[0]) }, straw: { value: new THREE.Color(land.grass[1]) } }, /* glsl */`
  attribute vec3 color; varying vec3 vHue; void main() { vec3 p = position; vN = normal; vHue = color; ${PLACE} }`, /* glsl */`
  uniform vec3 grass, straw; uniform float earth; varying vec3 vHue;
  void main() {
    #include <logdepthbuf_fragment>
    vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), pure = vec3(0.79, 0.82, 0.87), c; vec2 p = vec2(vAt.x + vAt.z * 0.6, vAt.y + vAt.z * 0.8); float px = max(length(dFdx(p)), length(dFdy(p))), broad = f2(p * 0.22), mid = f2(p * 1.4), fine = mix(0.5, f2(p * 7.0), seen(0.15, px));
    if (earth > 0.5) {
      vec2 g = vec2(f2(p * 0.9 + vec2(0.3, 0.0)) - f2(p * 0.9), f2(p * 0.9 + vec2(0.0, 0.3)) - f2(p * 0.9)) * 1.6; n = normalize(n + vec3(g.x, 0.0, g.y));
      c = mix(grass, straw, smoothstep(0.35, 0.7, broad + 0.3 * (mid - 0.5)) * 0.75) * (0.55 + 0.5 * mid + 0.6 * (fine - 0.5)); c = mix(c, vec3(0.16, 0.125, 0.085), 0.5 * smoothstep(0.66, 0.78, n2(p * 0.7 + 2.0)));
      // Snow slides off where the sides are steep, and stalks look out of it
      c = mix(c, pure * (0.9 + 0.12 * mid), snow * smoothstep(0.12, 0.34, n.y + 0.35 * (mid - 0.5)));
    } else if (vHue.r > 1.5) { gl_FragColor = vec4(sent((vHue - 1.5) * (0.75 + 0.5 * mid)), 1.0); return; }
    else {
      // Rain has run down the concrete, and the boards it was cast in have left their joints
      float run = n2(vec2(p.x * 2.3, p.y * 0.18)), joint = (1.0 - smoothstep(0.02, 0.02 + px, abs(fract(vAt.y / 1.25) - 0.5) * 1.25)) * seen(0.25, px);
      c = vHue * (0.72 + 0.3 * broad + 0.22 * mid + 0.2 * (fine - 0.5)) * (1.0 - 0.3 * smoothstep(0.5, 0.85, run)) * (1.0 - 0.2 * joint); c = mix(c, pure, snow * smoothstep(0.35, 0.6, n.y));
    }
    float open = mix(0.6, 1.0, smoothstep(0.0, 2.5, vAt.y));
    gl_FragColor = vec4(sent(c * (sunLight * max(0.0, dot(n, sunWay)) + mix(landLight, skyLight, n.y * 0.5 + 0.5) * open)), 1.0);
  }`);

/** From this far away, in the light outside, the room behind the doors has to be a little brighter to look lit. */
const GLOW = new THREE.Color(2.1, 1.85, 1.5);
/** Where a shelter stands with its doors open: the middle of its doorway, and how far it is turned from looking straight at you. */
export interface Home { x: number; z: number; turn: number }
/** A place on the ground as the jet in that shelter sees it: to the side, and behind it. */
const within = (h: Home, x: number, z: number): [number, number] => { const c = Math.cos(h.turn), s = Math.sin(h.turn), dx = x - h.x, dz = z - h.z; return [dx * c - dz * s, dx * s + dz * c + FRONT - SHELTER.thick]; };
/** The other way round. */
const from = (h: Home, x: number, z: number): [number, number] => { const c = Math.cos(h.turn), s = Math.sin(h.turn), q = z - FRONT + SHELTER.thick; return [h.x + x * c + q * s, h.z - x * s + q * c]; };

export interface Outside { /** Your shelter, number three, with light inside. The pavement leads up to its doors. */ home?: Home; /** Metres from the middle to the edge of the pavement. */ pave?: number; /** Snow lies here, whatever the season of the region is. */ fresh?: boolean; /** Your jet, standing on the pavement: it throws a shadow. */ jet?: { x: number; z: number; yaw: number }; /** The rest of the base stands round your shelter, for a window at which you can look about. */ base?: boolean; /** What you see of your own building from outside, drawn into this shape. */ own?: (b: Shape) => void; /** How the net hangs, where a country at war needs one. */ net?: Net; /** Where the sun stands from here, to the side and ahead. */ sun?: [side: number, ahead: number] }

/** The view through a window or an open door. It has its own light, so that no lamp of the room falls on it. */
export class Outdoors extends THREE.Group {
  private light: Light; private own: { dispose(): void }[] = []; private net: Net;
  constructor(sky: Sky, { fresh = false, pave = 6, jet, net = NET, sun = [0.8, -0.25], home, base = false, own: mine }: Outside = {}) {
    super(); this.net = net;
    const look = lookAt(sky, 0), white = fresh || !!region.winter, land = fresh ? SNOWED : LANDS[region.id], high = sky === 'evening' ? 0.3 : sky === 'night' ? 0.55 : sky === 'cloud' ? 1.4 : 0.75, way = new THREE.Vector3(sun[0], high, sun[1]).normalize(), of = (hex: number, k: number) => new THREE.Color(hex).multiplyScalar(k);
    this.light = {
      sunWay: { value: way }, sunLight: { value: of(sky === 'night' ? 0xa9b8d8 : look.sun[0], look.sun[1] * 0.42) }, skyLight: { value: of(sky === 'night' ? 0x7c86a0 : look.ambient[0], look.ambient[2] * (sky === 'night' ? 0.34 : 0.4)).lerp(new THREE.Color(0.5, 0.5, 0.5), sky === 'night' ? 0 : 0.6) }, landLight: { value: of(white ? look.ambient[0] : look.ambient[1], look.ambient[2] * (white ? 0.24 : 0.26)) },
      haze: { value: new THREE.Color(look.fog) }, tint: { value: new THREE.Color(1, 1, 1) }, far_: { value: sky === 'cloud' ? 300 : 900 }, snow: { value: +white },
    };
    const wide = (z: number) => Math.max(pave + (jet ? 7 * (1 - smooth(9, 21, Math.abs(z - jet.z))) : 0), home ? 13 * smooth(home.z - 18, home.z - 3, z) : 0);
    const all = base && home ? airbase((a, q) => from(home, a, q + FRONT - SHELTER.thick)) : null;
    /** From 0, where a shelter stands, to 1. */
    const clear = (x: number, z: number) => { if (!home) return 1; const [a, b] = within(home, x, z), out = Math.max(Math.abs(a) - 11, FRONT - 2 - b, b - BACK); return smooth(0, 4, out) * (all ? smooth(3, 10, all.room(x, z)) : 1); };
    /** No tree grows on it, or stands in front of it. */
    const bare = (x: number, z: number) => { if (!home) return true; const [a, b] = within(home, x, z); if (all) return b > BACK + 12 && a > -30 && all.room(x, z) > 8; return Math.abs(a) > 18 || b > BACK + 12 || b < FRONT - 30; };
    /** Height of the ground beside the pavement. */
    const lift = (e: number, x: number, z: number) => {
      if (e <= 0 || z > END) return 0;
      return swell(e, x, z) * clear(x, z);
    };
    const swell = (e: number, x: number, z: number) => {
      // An airfield is flat, and the wood round it far away.
      const far = smooth(18, 70, e) * (0.4 + 1.6 * rough(x * 0.03, z * 0.03)) * (all ? 0.15 : 1);
      if (!white) return -0.05 - 0.3 * smooth(0.3, 3, e) * (1 - smooth(3.5, 9, e)) + 0.22 * (rough(x * 0.22, z * 0.22) - 0.4) * smooth(0.6, 5, e) + far;
      const crest = fresh ? 0.62 : 0.4, lump = rough(x * 0.9 + 3, z * 0.9), bank = smooth(0, 1.05, e) * (1 - 0.72 * smooth(1.2, 3.2, e)); return bank * crest * (0.5 + 0.85 * lump) + 0.16 * smooth(1, 5, e) * rough(x * 0.16, z * 0.16) + far;
    };
    const r = dice(3), spots: { kind: Tree; x: number; y: number; z: number; size: number; near: boolean }[] = [];
    const plant = (kind: Tree, x: number, z: number, size: number) => { const e = Math.abs(x) - wide(z); spots.push({ kind, x, y: lift(e, x, z), z, size, near: Math.hypot(x, z) < 78 }); };
    const pick = () => { let n = r(); for (const [k, s] of land.trees) { if ((n -= s) <= 0) return k; } return land.trees[0][0]; };
    // The edge of the wood swings in and out. Three or four rows stand in front; behind them it is dark.
    for (const [z0, step, reach] of [[36, 4, 46], [48, 3.8, 58], [55, 3.6, 66], [62, 3.6, 74], [70, 3.8, 82], [79, 4.2, 92], [90, 4.8, 104], [104, 5.6, 112], [119, 4, 124], [126, 4.4, 130], [134, 5, 136]]) for (let x = -reach; x <= reach; x += step) {
      const px = x + (r() - 0.5) * step, pz = z0 + (r() - 0.5) * 7 + 9 * (noise(px * 0.05 + 2, z0 * 0.1) - 0.5), free = pz > END + 1 ? -1 : wide(pz) + (z0 < 40 ? 13 : z0 < 50 ? 8 : 5.5) + 4 * noise(pz * 0.09, 3); if (Math.abs(px) < free || r() < (land.open ?? 0.06) || !bare(px, pz)) continue;
      plant(pick(), px, pz, land.high * (0.62 + r() * 0.55) / 10); if (r() < 0.55 && z0 < 100) plant(white ? 'twigs' : 'shrub', px + (r() - 0.5) * 4, pz - 1.8 - r() * 2, 0.5 + r() * 0.55); if (r() < 0.2 && land.trees[0][0] === 'spruce') plant('spruce', px + (r() - 0.5) * 5, pz - 2.5, 0.2 + r() * 0.24);
    }
    if (all) for (const [k, reach] of [[0, 214], [1, 222], [2, 230]]) for (let a = -1.45; a < 1.45; a += 0.021) { const q = a + (r() - 0.5) * 0.02, d = reach + (r() - 0.5) * 8 + 14 * noise(a * 5, k), x = Math.sin(q) * d, z = FROM + Math.cos(q) * d; if (all.room(x, z) > 9) plant(pick(), x, z, land.high * (0.75 + r() * 0.6) / 10); }
    const shade = own(this.shadows(spots, way, sky, jet, home)), m = wood(this.light); this.own.push(m, { dispose: () => forget(shade) });
    const sets = new Map<string, typeof spots>(); spots.forEach((s, i) => { const key = `${s.kind} ${i % (s.kind === 'spruce' ? 3 : 2)} ${s.near}`; const l = sets.get(key); if (l) l.push(s); else sets.set(key, [s]); });
    const o = new THREE.Object3D(), hue = new THREE.Color();
    for (const [key, list] of sets) {
      const [kind, form] = key.split(' '), i = new THREE.InstancedMesh(tree(kind as Tree, +form, list[0].near ? 2 : 1), m, list.length); i.frustumCulled = false;
      list.forEach((s, k) => { o.position.set(s.x, s.y, s.z); o.rotation.set((r() - 0.5) * 0.05, r() * 6.283, (r() - 0.5) * 0.05); const w = s.size * (0.88 + r() * 0.24); o.scale.set(w, s.size, w); o.updateMatrix(); i.setMatrixAt(k, o.matrix); i.setColorAt(k, hue.setHex(GREEN[s.kind][k % 3]).multiplyScalar(0.85 + r() * 0.35)); });
      this.own.push(i); this.add(i);
    }
    const cast = all && own(this.cast(all.bulks, way)); if (cast) this.own.push({ dispose: () => forget(cast) });
    const hard = this.lay(wide, lift, shade, land, white, cast); this.sow(wide, lift, shade, land, white, all ? (x, z) => all.room(x, z) > 1 : undefined); this.vault(look, sky, land, white); this.fittings(wide, lift, !!region.war && !fresh, sky, home ? home.z - 6 : END, all?.room);
    if (home) this.shelter(home, land);
    if (mine) { const b = new Shape(); mine(b); this.put(lightUp(b.geometry()), built(this.light, land, false)); }
    if (all && home) { this.pave(all.strips, hard, (x, z) => Math.abs(x) - wide(z)); this.sparks(all.sparks); this.put(all.geometry(), built(this.light, land, false)); for (const b of all.berths) this.shelter({ ...b, turn: home.turn }, land, b.number); }
    if (region.war && !fresh) this.hang();
  }
  /**
   * The same light as lamps, for a real model that stands out here: sun or moon with shadows round `at`, and the light of sky and ground.
   * All places are as this view sees them, so the lamps belong into it.
   */
  lamps(at: THREE.Vector3, reach: number) {
    const v = this.light, above = (v.skyLight.value as THREE.Color).clone(), low = (v.haze.value as THREE.Color).clone(), most = (q: THREE.Color) => Math.max(q.r, q.g, q.b);
    // Upright sides see the horizon more than the sky overhead, so they take on some of its colour.
    above.lerp(low.multiplyScalar(most(above) / most(low)), 0.45);
    const sun = new THREE.DirectionalLight(v.sunLight.value as THREE.Color, Math.PI), sky = new THREE.HemisphereLight(above, v.landLight.value as THREE.Color, Math.PI), c = sun.shadow.camera;
    sun.target.position.copy(at); sun.position.copy(at).addScaledVector(v.sunWay.value as THREE.Vector3, 40); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 40 - reach * 1.5; c.far = 40 + reach * 1.5; sun.shadow.normalBias = 0.02; sun.shadow.bias = -0.002; sun.shadow.radius = 1.5;
    // The model stands still, so its shadows are drawn once, and again only when somebody asks.
    sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; this.own.push(sun); this.add(sun, sun.target, sky); return sun;
  }
  /** The mist between you and such a model. The game's own fog is drawn in dots, which would show this close. */
  get mist() { return { haze: this.light.haze.value as THREE.Color, far: this.light.far_.value as number }; }
  /** Colour everything, as at night in the opening film. */
  colour(hex: number) { (this.light.tint.value as THREE.Color).setHex(hex); }
  private put(g: THREE.BufferGeometry, m: THREE.Material) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; this.own.push(g, m); this.add(o); return o; }

  /** Shadows on the ground from above: red for the sun, green for the light of the sky. */
  private shadows(trees: { kind: Tree; x: number; z: number; size: number }[], way: THREE.Vector3, sky: Sky, jet: Outside['jet'], home?: Home) {
    const W = 2048, t = painted(W, g => {
    const k = W / (SHADE.x * 2), far = [-way.x / way.y, -way.z / way.y], X = (x: number) => (x + SHADE.x) * k, Y = (z: number) => (z - SHADE.from) * k; g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, W); g.globalCompositeOperation = 'multiply';
    const soft = sky === 'cloud' ? 200 : 0, sunny = (a: number) => `rgba(${soft},255,255,${a})`, r = dice(21);
    for (const t of trees) {
      const small = t.kind === 'shrub' || t.kind === 'twigs', H = (small ? 2 : 10) * t.size, w = (small ? 1.2 : t.kind === 'spruce' ? 1.9 : 2.3) * t.size, x = X(t.x), y = Y(t.z); g.fillStyle = `rgba(255,${small ? 150 : 95},255,0.8)`; const f = g.createRadialGradient(x, y, 0, x, y, w * k * 1.25); f.addColorStop(0, g.fillStyle); f.addColorStop(1, 'rgba(255,95,255,0)'); g.fillStyle = f; g.beginPath(); g.arc(x, y, w * k * 1.25, 0, 7); g.fill();
      g.fillStyle = sunny(t.kind === 'bare' || t.kind === 'twigs' ? 0.16 : 0.34); const n = 10; for (let i = 0; i < n; i++) { const u = (i + 0.3) / n, wide = t.kind === 'spruce' ? w * (1 - u) + 0.2 : u < 0.35 && !small ? 0.2 : w * Math.sin(Math.min(1, (1 - u) * 1.3 + 0.15) * 1.8) * 0.9; g.beginPath(); g.ellipse(x + far[0] * H * u * k + (r() - 0.5) * wide * k * 0.5, y + far[1] * H * u * k + (r() - 0.5) * wide * k * 0.5, wide * k * (0.8 + r() * 0.35), wide * k * (0.7 + r() * 0.35), r() * 3, 0, 7); g.fill(); }
    }
    if (region.war) for (let i = 0; i < 900; i++) { const x = (r() - 0.5) * this.net.wide * 2, z = FROM + r() * this.net.deep; g.fillStyle = sunny(0.5); g.beginPath(); g.ellipse(X(x + far[0] * 5), Y(z + far[1] * 5), k * (0.1 + r() * 0.28), k * (0.08 + r() * 0.2), r() * 3, 0, 7); g.fill(); }
    if (region.war) { g.fillStyle = 'rgba(255,170,255,1)'; g.fillRect(X(-this.net.wide), Y(FROM), this.net.wide * 2 * k, this.net.deep * k); }
    if (home) {
      // The shelter as many upright arches, one behind the other, each with its shadow. All in one path, so that nothing is counted twice.
      const across = (cast: number) => { g.beginPath(); for (let z = FRONT; z < BACK + 2; z += 0.4) for (let i = 0; i <= 24; i++) { const a = i / 24 * Math.PI, h = Math.sin(a) ** 0.8 * 9.9 * cast, [x, q] = from(home, -Math.cos(a) * 15.3, z); g[i ? 'lineTo' : 'moveTo'](X(x + far[0] * h), Y(q + far[1] * h)); } g.fill(); };
      const foot = () => { g.beginPath(); for (const [x, z] of [[-15.3, FRONT - 1], [15.3, FRONT - 1], [15.3, BACK + 6], [-15.3, BACK + 6]]) { const [u, v] = from(home, x, z); g.lineTo(X(u), Y(v)); } g.fill(); };
      g.filter = 'blur(3px)'; g.fillStyle = `rgb(${soft},255,255)`; across(1); g.filter = 'blur(16px)'; g.fillStyle = 'rgb(255,140,255)'; foot(); g.filter = 'none';
    }
    if (jet) {
      const a = Math.cos(jet.yaw), b = Math.sin(jet.yaw), at = (x: number, z: number, h: number): [number, number] => [X(jet.x + x * a + z * b + far[0] * h), Y(jet.z - x * b + z * a + far[1] * h)];
      const half: [number, number][] = [[0, -7.4], [0.45, -5.6], [0.75, -4], [1.1, -3.2], [2.3, -1.9], [2.35, -1.5], [1.15, -1.2], [4.2, 3.1], [4.2, 4.2], [1.2, 4.5], [0.75, 6.3], [0, 6.5]], body = (h: number) => { g.beginPath(); for (const [x, z] of [...half, ...half.slice().reverse().map(([x, z]) => [-x, z])]) g.lineTo(...at(x, z, h)); g.fill(); };
      g.filter = 'blur(3px)'; g.fillStyle = `rgb(${soft},255,255)`; body(1.7); g.beginPath(); for (const [z, h] of [[2.2, 2.4], [5.2, 4.6], [6.4, 4.6], [6.1, 2.4]]) g.lineTo(...at(0, z, h)); g.fill();
      g.filter = 'blur(14px)'; g.fillStyle = 'rgb(255,120,255)'; body(0); g.filter = 'blur(2px)'; g.fillStyle = 'rgb(120,70,255)'; for (const [x, z] of [[0, -3.4], [-1.3, 1.3], [1.3, 1.3]]) { g.beginPath(); g.arc(...at(x, z, 0), 0.34 * k, 0, 7); g.fill(); } g.filter = 'none';
    }
    }); t.flipY = false; t.anisotropy = 4; return t;
  }

  /** The ground in strips along the pavement, fine near its edge. */
  private lay(wide: (z: number) => number, lift: (e: number, x: number, z: number) => number, shade: THREE.Texture, land: Land, white: boolean, cast: THREE.Texture | null) {
    const out = [0, 0.25, 0.5, 0.8, 1.1, 1.5, 1.9, 2.4, 3, 3.8, 5, 7, 10, 14, ...(cast ? Array.from({ length: 42 }, (_, k) => 18 + k * 4) : [20, 28, 40, 60, 95, 160]), 260], cols = [...out.slice().reverse().map(e => [-1, e]), [-0.5, -1], [0, -1], [0.5, -1], ...out.map(e => [1, e])], rows: number[] = []; for (let z = FROM; z < SHORE; z += z < 70 ? 0.45 : z < 125 ? 1.6 : 12) rows.push(z); rows.push(SHORE);
    const p: number[] = [], e: number[] = [], index: number[] = [];
    for (const z of rows) for (const [s, d] of cols) { const w = wide(z), x = d < 0 ? s * w : s * (w + d), q = d < 0 ? Math.abs(x) - w : d; p.push(x, lift(q, x, z), z); e.push(q); }
    const n = cols.length; for (let i = 1; i < rows.length; i++) for (let k = 1; k < n; k++) { const a = (i - 1) * n + k, b = i * n + k; index.push(a - 1, b - 1, a, a, b - 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1)); g.setIndex(index); g.computeVertexNormals();
    const m = ground(this.light, shade, land, white, cast); this.put(g, m); return m;
  }
  /** More pavement, a few centimetres over the ground: its edge fades into the snow or grass like that of the taxiway. */
  private pave(strips: Strip[], m: THREE.Material, main: (x: number, z: number) => number) {
    const p: number[] = [], e: number[] = [], index: number[] = [];
    for (const [n, s] of strips.entries()) {
      const ux = s.to[0] - s.from[0], uz = s.to[1] - s.from[1], long = Math.hypot(ux, uz), across = [-s.half - 0.6, -s.half, -s.half + 2, s.half - 2, s.half, s.half + 0.6], steps = Math.ceil(long / 1.5), first = p.length / 3;
      for (let i = 0; i <= steps; i++) for (const q of across) { const d = i / steps, x = s.from[0] + ux * d - uz / long * q, z = s.from[1] + uz * d + ux / long * q; p.push(x, 0.03 + n * 0.006, z);
        // Where two pavements meet there is no edge between them.
        e.push(Math.min(Math.abs(q) - s.half, main(x, z), ...strips.filter(o => o !== s).map(o => beside(o, x, z)))); }
      for (let i = 1; i <= steps; i++) for (let k = 1; k < 6; k++) { const a = first + (i - 1) * 6 + k, b = a + 6; index.push(a - 1, a, b - 1, a, b, b - 1); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(e, 1)); g.setIndex(index); this.put(g, m);
  }
  private sparks(all: Spark[]) {
    const g = new THREE.BufferGeometry(), set = (k: string, v: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); set('position', all.flatMap(s => s.at), 3); set('hue', all.flatMap(s => s.hue), 3); set('size', all.map(s => s.size), 1);
    const m = glints(this.light), o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 2; this.own.push(g, m); this.add(o);
  }
  /** The long shadows of the large buildings, and the darker ground at their feet. */
  private cast(bulks: Bulk[], way: THREE.Vector3) {
    const W = 1024, far = [-way.x / way.y, -way.z / way.y], X = (x: number) => (x / (WIDE.x * 2) + 0.5) * W, Y = (z: number) => z / WIDE.to * W, t = painted(W, g => {
      g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, W); g.globalCompositeOperation = 'multiply';
      // One path for all, so that nothing is counted twice
      const all = (reach: number) => { g.beginPath(); for (const { foot, high } of bulks) for (let i = 0; i <= reach * 24; i++) { const h = high * i / 24; foot.forEach(([x, z], k) => g[k ? 'lineTo' : 'moveTo'](X(x + far[0] * h), Y(z + far[1] * h))); g.closePath(); } g.fill('nonzero'); };
      g.filter = 'blur(1.5px)'; g.fillStyle = 'rgb(0,255,255)'; all(1); g.filter = 'blur(7px)'; g.fillStyle = 'rgb(255,130,255)'; all(0); g.filter = 'none';
    }); t.flipY = false; return t;
  }
  /** Tufts beside the pavement, where you look closest. */
  private sow(wide: (z: number) => number, lift: (e: number, x: number, z: number) => number, shade: THREE.Texture, land: Land, white: boolean, free: (x: number, z: number) => boolean = () => true) {
    const r = dice(41), p: number[] = [], t: number[] = [];
    for (let k = 0; k < 7; k++) { const a = r() * 6.283, d = r() * 0.07, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.006 + r() * 0.005, h = 0.6 + r() * 0.4, bend = 0.12 + r() * 0.3, q = a + (r() - 0.5), u = Math.cos(q), v = Math.sin(q), s = (at: number): P => [x + u * bend * at * at, h * at, z + v * bend * at * at]; const m = s(0.55), top = s(1); p.push(x - v * w, 0, z + u * w, x + v * w, 0, z - u * w, m[0] + v * w * 0.8, m[1], m[2] - u * w * 0.8, x - v * w, 0, z + u * w, m[0] + v * w * 0.8, m[1], m[2] - u * w * 0.8, m[0] - v * w * 0.8, m[1], m[2] + u * w * 0.8, m[0] - v * w * 0.8, m[1], m[2] + u * w * 0.8, m[0] + v * w * 0.8, m[1], m[2] - u * w * 0.8, ...top); t.push(0, 0, 0, 0, 0, 0.55, 0, 0, 0, 0.55, 0, 0.55, 0, 0.55, 0, 0.55, 0, 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2));
    const count = white ? 900 : 9000, m = new THREE.InstancedMesh(g, blades(this.light, shade), count), o = new THREE.Object3D(), a = new THREE.Color(land.grass[0]), b = new THREE.Color(land.grass[1]), hue = new THREE.Color();
    for (let k = 0; k < count; k++) { const s = r() < 0.5 ? -1 : 1, z = FROM + 2 + r() ** 1.5 * 62, e = (white ? 1.6 : 0.02) + r() ** 2.2 * 16, x = s * (wide(z) + e), h = (white ? 0.2 + r() * 0.5 : 0.07 + 0.13 * r() + 0.3 * smooth(3, 9, e) * r()); o.position.set(x, lift(e, x, z) - 0.02, z); o.rotation.y = r() * 6.283; o.scale.set(0.7 + h, h, 0.7 + h); if (!free(x, z)) o.scale.setScalar(0); o.updateMatrix(); m.setMatrixAt(k, o.matrix); m.setColorAt(k, hue.copy(a).lerp(b, white ? 0.7 : Math.min(1, noise(x * 0.12, z * 0.12) * 0.9 + r() * 0.35)).multiplyScalar(0.8 + r() * 0.4)); }
    m.frustumCulled = false; this.own.push(g, m.material as THREE.Material, m); this.add(m);
  }
  private vault(look: ReturnType<typeof lookAt>, sky: Sky, land: Land, white: boolean) {
    const g = new THREE.CylinderGeometry(SHORE, SHORE, 330, 72, 1, true, -1.35, 2.7); g.translate(0, 135, 0); const o = this.put(g, heaven(this.light, look, sky, land, white)); o.renderOrder = -1;
  }
  /** Blue lamps along the taxiway; and the poles, pegs and ropes of the net. */
  private fittings(wide: (z: number) => number, lift: (e: number, x: number, z: number) => number, net: boolean, sky: Sky, end: number, room: (x: number, z: number) => number = () => 1) {
    const p: number[] = [], n: number[] = [], c: number[] = [];
    const rod = (a: P, b: P, r0: number, r1: number, hue: P, sides = 10) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), s = new THREE.Vector3(Math.abs(d.y) > 0.9 ? 1 : 0, Math.abs(d.y) > 0.9 ? 0 : 1, 0).cross(d).normalize(), t = d.clone().cross(s); for (let k = 0; k < sides; k++) { const q = [k, k + 1].map(i => { const w = i / sides * 6.2832; return s.clone().multiplyScalar(Math.cos(w)).addScaledVector(t, Math.sin(w)); }); for (const [i, end] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const o = end ? b : a, w = end ? r1 : r0, v = q[i]; p.push(o[0] + v.x * w, o[1] + v.y * w, o[2] + v.z * w); n.push(v.x, v.y, v.z); c.push(...hue); } } };
    const lit = sky === 'day' ? 0 : 1; for (let z = 16; z < end; z += 15) for (const s of [-1, 1]) { const e = 0.75, x = s * (wide(z) + e), y = lift(e, x, z); if (room(x, z) < 0.5) continue; rod([x, y - 0.05, z], [x, y + 0.3, z], 0.022, 0.022, [0.45, 0.3, 0.05]); rod([x, y + 0.3, z], [x, y + 0.34, z], 0.06, 0.06, [0.05, 0.05, 0.05]); rod([x, y + 0.34, z], [x, y + 0.45, z], 0.05, 0.028, lit ? [2, 2, 2] : [0.03, 0.08, 0.3]); }
    if (net) for (const [u, v] of [[-0.93, 0.97], [-0.31, 0.98], [0.31, 0.98], [0.93, 0.97]] as const) {
      const [x, y, z] = this.sag(u, v); if (Math.abs(u) > 0.5) { rod([x, -0.1, z], [x, y - 0.02, z], 0.035, 0.03, [0.1, 0.12, 0.07]); rod([x, y - 0.06, z], [x, y, z], 0.17, 0.2, [0.07, 0.08, 0.05], 14); rod([x, y, z], [x + Math.sign(u) * 2.1, -0.1, z + 1.6], 0.008, 0.008, [0.2, 0.18, 0.12], 5); }
    }
    if (net) for (const v of [0, 0.985]) for (let k = 0; k < 40; k++) rod(this.sag(k / 20 - 1, v), this.sag((k + 1) / 20 - 1, v), 0.011, 0.011, [0.13, 0.12, 0.08], 5);
    const g = new THREE.BufferGeometry(); for (const [k, v] of [['position', p], ['normal', n], ['hue', c]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(v, 3)); this.put(g, plain(this.light));
  }
  /** The shelter you start from and come home to, as it is on the airfield. Its lamps light the room behind the doors. The others are shut. */
  private shelter(home: Home, land: Land, number = 3) {
    const [x, z] = from(home, 0, 0), b = new Shape(), soil = new Shape(), hangar = new Hangar(), hard = built(this.light, land, false), at = hangar.group;
    mound(b, x, 0, z, number, home.turn, soil); this.put(b.geometry(), hard); this.put(soil.geometry(), built(this.light, land, true));
    // The floor lies just above the pavement, which goes on under it.
    at.position.set(x, 0.05, z); at.rotation.y = home.turn; hangar.update(+(number === 3), true); this.add(at); at.updateMatrixWorld(true);
    const leaves: THREE.Mesh[] = []; at.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; this.own.push(m.geometry); if (m.material instanceof THREE.MeshLambertMaterial) leaves.push(m); else { const lit = (m.material as THREE.MeshBasicMaterial).clone(); lit.color.multiply(GLOW); m.material = lit; this.own.push(lit); } });
    // The outsides of the doors stand in the light of the sky, like the concrete.
    for (const m of leaves) { this.put(m.geometry.clone().applyMatrix4(m.matrixWorld), hard); m.removeFromParent(); }
    if (number !== 3) at.removeFromParent();
  }
  /** Where the net hangs: `u` across from -1 to 1, `v` outwards from 0 to 1. It is held at the building, and by poles at its outer edge. */
  private sag(u: number, v: number): P {
    const held = Math.min(Math.abs(Math.abs(u) - 0.93), 0.93 - Math.min(0.93, Math.abs(u))), across = 0.42 * smooth(0, 0.93, held) * v, down = 0.55 * Math.sin(v * Math.PI) * (0.6 + 0.4 * Math.cos(u * 2)), rope = 0.1 * Math.abs(Math.sin(u * 9.4)) * (1 - v);
    return [u * this.net.wide, this.net.high + (this.net.low - this.net.high) * v - across - down - rope, FROM + 0.15 + v * this.net.deep];
  }
  /** The camouflage net against eyes from above: two layers of cloth on cord, and a ragged edge that hangs down. */
  private hang() {
    const p: number[] = [], t: number[] = [], index: number[] = [], I = 96, J = 46;
    for (const layer of [0, 1]) { const base = p.length / 3; for (let j = 0; j <= J; j++) for (let i = 0; i <= I; i++) {
      const hem = this.net.hem, u = i / I * 2 - 1, v = j / J * 1.2, top = this.sag(u, Math.min(1, v)), over = Math.max(0, v - 1), drop = over * 5 * hem * (0.45 + 0.55 * noise(u * 9 + layer * 5, 1)), fold = 0.17 * (rough(u * 11 + layer * 7, v * 9) - 0.5) + 0.05 * (noise(u * 40, v * 34 + layer * 3) - 0.5);
      p.push(top[0] + 0.1 * (noise(u * 17, v * 17 + layer) - 0.5), top[1] - drop + fold - layer * 0.07, top[2] + (over ? fold * 1.4 : 0) + over * 0.6); t.push(top[0] / 2.6 + layer * 0.37, (v * this.net.deep + layer * 1.31) / 2.6); if (i && j) { const a = base + (j - 1) * (I + 1) + i, b = a + I + 1; index.push(a - 1, b - 1, a, a, b - 1, b); }
    } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(index); g.computeVertexNormals(); this.put(g, netting(this.light));
  }
  /** The same view once more, for the other end of the shelter. It takes no memory of its own. */
  twin() {
    const g = new THREE.Group();
    for (const o of this.children as THREE.Mesh[]) { let c: THREE.Mesh; if (o instanceof THREE.InstancedMesh) { const i = c = new THREE.InstancedMesh(o.geometry, o.material, 0); i.instanceMatrix = o.instanceMatrix; i.instanceColor = o.instanceColor; i.count = o.count; } else c = new THREE.Mesh(o.geometry, o.material); c.frustumCulled = false; c.renderOrder = o.renderOrder; g.add(c); }
    return g;
  }
  /** The trees and pictures themselves are kept, because the other windows show them too. */
  dispose() { this.removeFromParent(); for (const o of this.own) o.dispose(); }
}
