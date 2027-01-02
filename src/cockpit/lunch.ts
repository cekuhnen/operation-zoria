import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { count } from '../render/release';

/** What somebody packed for the pilot: half a sandwich in greaseproof paper, and a small glass bottle of vodka. Sizes are in millimetres here, and in metres once built. */
type Finish = <T extends THREE.MeshStandardMaterial>(m: T, grain: number) => T;
/** What a surface is made of. The shader below paints each of them from its place in space, without a picture. */
const KIND = { plain: 0, bread: 1, ham: 2, cheese: 3, leaf: 4, tomato: 5, paper: 6, metal: 7 };
type Kind = keyof typeof KIND;

/** Half the length of the cut. The corner of the bread lies that deep below it. */
const HALF = 47;
/** How round that corner is. */
const ROUND = 9;

/** Smooth, irregular waves from -1 to 1, always the same for one seed. */
const wave = (t: number, seed: number) => (Math.sin(t * 1.0 + seed * 1.7) + Math.sin(t * 2.3 + seed * 4.1) * 0.6 + Math.sin(t * 4.7 + seed * 2.9) * 0.3) / 1.9;

/** A surface through a grid of points, `m` + 1 rows of `n` + 1, with soft shading. `tint` gives the colour at each. */
function skin(kind: Kind, rough: number, n: number, m: number, at: (i: number, j: number) => [number, number, number], tint: (i: number, j: number) => THREE.Color) {
  const pos: number[] = [], col: number[] = [], index: number[] = [];
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { pos.push(...at(i / n, j / m)); const c = tint(i / n, j / m); col.push(c.r, c.g, c.b); }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; index.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals();
  return made(g, kind, rough);
}
/** Adds to a shape what the shader needs: its material, and where each point was before the piece was laid in the box. */
function made(g: THREE.BufferGeometry, kind: Kind, rough: number, color?: number) {
  const n = g.index ? g.toNonIndexed() : g, many = n.attributes.position.count;
  n.deleteAttribute('uv');
  if (color !== undefined) { const c = new THREE.Color(color); n.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: many * 3 }, (_, i) => [c.r, c.g, c.b][i % 3]), 3)); }
  n.setAttribute('own', n.attributes.position.clone());
  n.setAttribute('stuff', new THREE.Float32BufferAttribute(Array.from({ length: many * 2 }, (_, i) => i % 2 ? rough : KIND[kind]), 2));
  return n;
}

/** Half a sandwich, its cut side up: x through the layers, y along the cut, z up. */
function sandwich() {
  const parts: THREE.BufferGeometry[] = [], shade = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), THREE.MathUtils.clamp(k, 0, 1));
  for (const [x, seed] of [[-21.5, 1], [9.3, 2]]) {
    // A slice with soft edges, pressed in a little by the hand that cut it
    const s = new THREE.Shape(), k = ROUND * Math.SQRT1_2, soft = 1.3, N = 40;
    s.moveTo(-k, -HALF + k); s.quadraticCurveTo(0, -HALF - k * 0.1, k, -HALF + k); s.lineTo(HALF, 0);
    for (let i = 1; i <= N; i++) { const y = HALF - HALF * 2 * i / N; s.lineTo(y, i === N ? 0 : -0.9 * Math.cos(y / HALF * 1.5) + 0.35 * wave(y * 0.35, seed)); }
    parts.push(made(new THREE.ExtrudeGeometry(s, { depth: 12.5 - 2 * soft, bevelEnabled: true, bevelSize: soft, bevelOffset: -soft, bevelThickness: soft, bevelSegments: 3, curveSegments: 10 }).translate(0, 0, x + soft)
      .applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(1, 0, 0))), 'bread', 0.95, 0xecd9ae));
  }
  /** One thin filling that stands between the slices. At `y` along the cut it lies at `x`, is `thick`, and rises `up` above the cut; `over` is how far it hangs out below the crust. */
  const leaf = (kind: Kind, rough: number, from: number, to: number, over: number, o: { x(y: number, top: number): number; thick(y: number): number; up(y: number): number; tint(y: number, top: number): THREE.Color }) => {
    const edge = [[-0.5, 0], [-0.5, 0.5], [-0.5, 0.85], [-0.38, 0.96], [0, 1], [0.38, 0.96], [0.5, 0.85], [0.5, 0.5], [0.5, 0]];
    parts.push(skin(kind, rough, edge.length - 1, Math.round((to - from) * 1.2), (i, j) => {
      const y = from + (to - from) * j, [a, h] = edge[Math.round(i * (edge.length - 1))], low = -HALF + Math.abs(y) - over, top = Math.max(low + 0.5, o.up(y)), high = h < 0.5 ? low : h === 0.5 ? Math.max(low + 0.2, top - 5) : top - (1 - h) * Math.min(3, o.thick(y) * 1.6);
      return [o.x(y, h) + a * o.thick(y), y, high];
    }, (i, j) => o.tint(from + (to - from) * j, edge[Math.round(i * (edge.length - 1))][1])));
  };
  const still = (c: number) => () => new THREE.Color(c);
  /** A salad leaf: thin and frilly at its edge. */
  const salad = (x: number, seed: number, sway: number) => leaf('leaf', 0.5, -HALF + 1, HALF - 1, 3, {
    x: (y, top) => x + sway * top * (0.7 * Math.sin(y * 0.72 + wave(y * 0.13, seed) * 2.4) + 0.3 * Math.sin(y * 1.55 + seed)), thick: y => 0.75 + 0.25 * wave(y * 0.4, seed),
    up: y => 1.0 + 1.5 * wave(y * 0.28, seed + 3), tint: (y, top) => shade(0xb9cf7c, 0x5f9a2c, top * (0.75 + 0.35 * wave(y * 0.5, seed))) });
  salad(-7.3, 5, 1.5);
  // Two slices of tomato, side by side
  for (const [a, b, seed] of [[-35, -2, 1], [0.5, 33, 2]]) leaf('tomato', 0.22, a, b, -2, { x: y => -3.6 + 0.3 * wave(y * 0.1, seed), thick: y => 4.4 * Math.sqrt(Math.max(0.05, 1 - ((y - (a + b) / 2) / ((b - a) / 2)) ** 6)), up: y => -0.6 + 0.4 * wave(y * 0.2, seed), tint: still(0xc8321e) });
  // Ham in thin, folded slices
  for (const [x, seed, c] of [[-0.3, 1, 0xdb8f88], [1.35, 2, 0xe2a198], [3.0, 3, 0xd6857e]]) leaf('ham', 0.38, -HALF + 2.5 + seed * 0.6, HALF - 4.6 + seed * 0.7, 0.5, { x: y => x + 0.55 * wave(y * 0.22, seed), thick: y => (1.45 + 0.3 * wave(y * 0.3, seed + 5)) * Math.min(1, 0.35 + (HALF - 2 - Math.abs(y)) * 0.3), up: y => 0.1 + 0.9 * wave(y * 0.19, seed + 8), tint: still(c) });
  leaf('cheese', 0.42, -HALF + 1.5, HALF - 2, 1.5, { x: y => 5.4 + 0.25 * wave(y * 0.07, 4), thick: () => 2.5, up: y => 0.25 + 0.3 * wave(y * 0.09, 6), tint: still(0xefb437) });
  salad(8.0, 9, 0.8);
  return mergeGeometries(parts)!;
}

/** The sheet of greaseproof paper around its lower half, opened and crumpled. */
function wrapper() {
  const wide = 23.5, white = new THREE.Color(0xe4dfcf);
  return skin('paper', 0.72, 56, 84, (i, j) => {
    // Across: up one side, under the sandwich, up the other side
    const y = (j * 2 - 1) * (HALF - 3), t = i * 2 - 1, s = Math.sign(t), a = Math.abs(t), low = -HALF - 1.5 + Math.sqrt(y * y + 30), top = Math.max(low + 2, -13 + 4 * wave(y * 0.16, s + 4) + 1.3 * wave(y * 0.7, s + 2));
    const climb = Math.max(0, (a - 0.5) * 2), crease = 0.9 * wave(y * 0.35 + climb * 2, s + 6) * climb + 2.4 * climb ** 3 * (0.6 + 0.6 * wave(y * 0.2, s + 9));
    return [s * (Math.min(1, a * 2) * wide + Math.max(0, crease)), y, low + (top - low) * climb];
  }, () => white);
}

/** The bottle: x across, y towards the cap, z up. It is a flat flask with round shoulders. */
const BOTTLE = { foot: -42, neck: 37, half: 26, deep: 12.5 };
/** Half its width and depth at `y`, and how square it is there: 2 is round. */
function girth(y: number): [number, number, number] {
  const { foot, half, deep } = BOTTLE, ease = (a: number, b: number) => THREE.MathUtils.smoothstep(y, a, b), up = ease(17, 33), heel = Math.sqrt(Math.max(0, 1 - Math.max(0, (foot + 4 - y) / 4) ** 2)), in_ = 1 - 0.14 * (1 - heel);
  return [(half + (7.6 - half) * up) * in_, (deep + (7.6 - deep) * up) * in_ - (1 - heel), 3.1 - 1.1 * up];
}
/** The point of its wall in the direction `a`, `less` inside the surface. */
function wall(y: number, a: number, less = 0): [number, number, number] {
  const [w, d, n] = girth(y), c = Math.cos(a), s = Math.sin(a), on = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / n);
  return [(w - less) * on(c), y, (d - less) * on(s)];
}
function glass(hollow = true) {
  const none = new THREE.Color(0xffffff), { foot, neck } = BOTTLE, round = (less: number, a: number, b: number) => skin('plain', 0.06, 72, 46, (i, j) => j === 0 ? [0, a, 0] : j === 1 ? [0, b, 0] : wall(a + (b - a) * (1 - Math.cos((j * 46 - 1) / 44 * Math.PI)) / 2, -i * Math.PI * 2, less), () => none);
  // The vodka inside, with the thick foot of the bottle below it, a bubble of air under the upper side, and the glass around
  if (!hollow) return round(0, foot, neck);
  const air = made(new THREE.SphereGeometry(1, 28, 14).scale(8.5, 10, 1.6).translate(3, 21, 8.4), 'plain', 0.06, 0xffffff);
  return mergeGeometries([round(2.2, foot + 5, neck - 2), air, round(0, foot, neck)])!;
}
/** An aluminium screw cap with fine ribs, and the ring that broke off when it was first opened. */
function cap() {
  const ribs = 44, N = ribs * 4, silver = new THREE.Color(0xb9bdc0), blue = new THREE.Color(0x1f3f74), line: [number, number, number][] = [[7.9, 33.5, 0], [8.6, 33.7, 0], [8.7, 35.8, 0], [8.1, 36.1, 0], [8.1, 36.8, 0], [8.7, 37, 0], [8.8, 38, 0], [8.8, 38.4, 1], [8.8, 45.5, 1], [8.8, 46, 0], [8.7, 47.3, 0], [8.1, 48.1, 0], [7, 48.4, 0], [0, 48.4, 0]];
  return skin('metal', 0.34, N, line.length - 1, (i, j) => { const [r, y, rib] = line[Math.round(j * (line.length - 1))], a = -i * Math.PI * 2, q = r - rib * 0.4 * (0.5 + 0.5 * Math.cos(a * ribs)); return [q * Math.cos(a), y, q * Math.sin(a)]; }, (_i, j) => Math.round(j * (line.length - 1)) < 4 ? silver : blue);
}
/** The paper label on the upper side, bent with the glass. */
function label(finish: Finish) {
  const w = 42, y0 = -32, y1 = 7, W = 672, H = 624, c = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d')!;
  c.fillStyle = '#eee7d3'; c.fillRect(0, 0, W, H);
  // Fibres, and a little wear at the edges
  for (let i = 0; i < 1500; i++) { const r = (k: number) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v); }; c.fillStyle = `rgba(${r(4) > 0.5 ? '255,255,255' : '120,95,50'},${0.05 + 0.07 * r(3)})`; c.fillRect(r(1) * W, r(2) * H, 3 + r(5) * 14, 2); }
  const blue = '#1f3f74', gold = '#b58a35';
  c.strokeStyle = blue; c.lineWidth = 9; c.strokeRect(20, 20, W - 40, H - 40); c.strokeStyle = gold; c.lineWidth = 3; c.strokeRect(34, 34, W - 68, H - 68);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  // Two ears of wheat
  c.fillStyle = gold; c.strokeStyle = gold; c.lineWidth = 4;
  for (const s of [-1, 1]) {
    c.save(); c.translate(W / 2, 216); c.rotate(s * 0.5); c.beginPath(); c.moveTo(0, 10); c.lineTo(0, -120); c.stroke();
    for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { c.beginPath(); c.ellipse(e * 11, -46 - i * 15, 6, 14, e * 0.5, 0, Math.PI * 2); c.fill(); }
    c.beginPath(); c.ellipse(0, -142, 6, 15, 0, 0, Math.PI * 2); c.fill(); c.restore();
  }
  c.fillStyle = blue; c.fillRect(20, 244, W - 40, 150);
  c.fillStyle = '#f4eedd'; c.font = 'bold 112px Georgia, "Times New Roman", serif'; c.fillText('ГОРІЛКА', W / 2, 324, W - 90);
  c.fillStyle = blue; c.font = 'bold 46px Georgia, "Times New Roman", serif'; c.fillText('ПШЕНИЧНА', W / 2, 452, W - 130);
  c.font = '36px Helvetica, Arial, sans-serif'; c.textAlign = 'left'; c.fillText('40 % об.', 66, 540); c.textAlign = 'right'; c.fillText('0,1 л', W - 66, 540);
  const map = new THREE.CanvasTexture(c.canvas); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8; count(c.canvas);
  const g = new THREE.PlaneGeometry(w, y1 - y0, 32, 12).translate(0, (y0 + y1) / 2, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const [a, d, n] = girth(p.getY(i)); p.setZ(i, d * (1 - Math.abs(p.getX(i) / a) ** n) ** (1 / n) + 0.15); }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, finish(new THREE.MeshStandardMaterial({ map, roughness: 0.62 }), 0.15)); mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** Everything but the glass: bread with its pores and crust, and what lies between. */
function food(finish: Finish) {
  const m = finish(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.3), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.vertexShader = `attribute vec3 own; attribute vec2 stuff; varying vec3 vOwn; varying vec2 vStuff;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vOwn = own; vStuff = stuff;');
    s.fragmentShader = `varying vec3 vOwn; varying vec2 vStuff; float foodHigh = 0.0, foodWet = 0.0;
      float foodCell(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float foodNoise(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0); i += 100.0;
        return mix(mix(mix(foodCell(i), foodCell(i + e.yxx), f.x), mix(foodCell(i + e.xyx), foodCell(i + e.yyx), f.x), f.y), mix(mix(foodCell(i + e.xxy), foodCell(i + e.yxy), f.x), mix(foodCell(i + e.xyy), foodCell(i + e.yyy), f.x), f.y), f.z); }
      // Holes of many sizes: 1 in the middle of one, 0 between them
      float foodHoles(vec3 p, float many) { vec3 i = floor(p); float deep = 0.0;
        for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) { vec3 c = i + vec3(x, y, z) + 100.0; float k = foodCell(c + 7.7); if (k > many) continue;
          vec3 o = vec3(foodCell(c), foodCell(c + 1.3), foodCell(c + 2.9)) * 0.7 + 0.15, d = c - 100.0 + o - p; float r = 0.2 + 0.4 * foodCell(c + 5.1); deep = max(deep, 1.0 - smoothstep(r * 0.45, r, length(d))); }
        return deep; }
      ${s.fragmentShader}`.replace('#include <color_fragment>', `#include <color_fragment>
        { int kind = int(vStuff.x + 0.5); vec3 p = vOwn;
          // Fine detail fades out where it would be smaller than a dot of the screen
          float dots = length(fwidth(p)), fine = 1.0 - smoothstep(0.5, 1.4, dots), tiny = 1.0 - smoothstep(0.2, 0.7, dots);
          if (kind == 1) {
            float u = (${HALF.toFixed(1)} + p.z + p.y) * 0.7071, v = (${HALF.toFixed(1)} + p.z - p.y) * 0.7071, r = ${ROUND.toFixed(1)};
            float rim = u < r && v < r ? r - length(vec2(r - u, r - v)) : min(u, v); rim += 0.5 * (foodNoise(p * 0.6) - 0.5);
            float big = foodHoles(p * vec3(0.42, 0.34, 0.42), 0.55) * fine, small = foodHoles(p * 1.05 + 9.0, 0.6) * tiny, soft = foodNoise(p * 0.22);
            float crumb = smoothstep(1.2, 3.2, rim);
            diffuseColor.rgb *= 0.93 + 0.14 * soft; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.61, 0.46), (big * 0.8 + small * 0.35) * crumb);
            vec3 baked = mix(vec3(0.16, 0.055, 0.014), vec3(0.47, 0.22, 0.065), smoothstep(-0.3, 1.5, rim + (foodNoise(p * 0.3) - 0.5)));
            diffuseColor.rgb = mix(baked, diffuseColor.rgb, smoothstep(0.9, 2.4, rim)); foodHigh = -(big * 0.5 + small * 0.2) * crumb + 0.25 * foodNoise(p * 2.0) * tiny;
          } else if (kind == 2) {
            // Ham: lean meat with pale streaks, moist
            float streak = smoothstep(0.58, 0.8, foodNoise(p * vec3(0.5, 0.16, 0.6))), fleck = foodNoise(p * 1.6);
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.86 + 0.24 * fleck), vec3(0.86, 0.62, 0.55), streak * 0.55); foodHigh = 0.2 * fleck * tiny; foodWet = 0.12 * fleck;
          } else if (kind == 3) {
            float eye = foodHoles(p * 0.19 + 3.0, 0.3); diffuseColor.rgb *= (0.95 + 0.1 * foodNoise(p * 0.3)) * (1.0 - 0.35 * eye); foodHigh = -0.8 * eye;
          } else if (kind == 4) {
            float vein = 1.0 - smoothstep(0.03, 0.12, abs(foodNoise(p * vec3(0.3, 0.34, 0.2)) - 0.5)); diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * foodNoise(p * 0.7)), vec3(0.50, 0.62, 0.26), vein * 0.5); foodHigh = 0.3 * vein;
          } else if (kind == 5) {
            // Tomato: firm red flesh, and pockets of jelly with pale seeds
            float jelly = smoothstep(0.5, 0.62, foodNoise(vec3(0.0, p.y * 0.17, p.z * 0.12) + 4.0)), seed = foodHoles(p * vec3(0.55, 0.42, 0.55), 0.55) * jelly * fine;
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.8 + 0.4 * foodNoise(p * 0.8)), vec3(0.52, 0.10, 0.018), jelly * 0.7); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.55, 0.22), seed * 0.5); foodHigh = seed * 0.4; foodWet = jelly * 0.1;
          } else if (kind == 6) {
            // Paper: sharp folds in all directions, and grease where the food touches it
            float a = abs(foodNoise(p * 0.13) - 0.5), b = abs(foodNoise(p * 0.27 + 20.0) - 0.5); foodHigh = 2.6 * a + 1.3 * b; diffuseColor.rgb *= 0.9 + 0.12 * smoothstep(0.0, 0.12, min(a, b)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.78, 0.6), smoothstep(0.6, 0.8, foodNoise(p * 0.1 + 50.0)) * 0.6);
          } else if (kind == 7) foodHigh = 0.05 * foodNoise(p * vec3(3.0, 0.4, 3.0)) * tiny;
        }`).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vStuff.y - foodWet, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vStuff.x > 6.5 ? 0.45 : 0.0;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { // The height above is in millimetres; the picture is drawn in metres.
          vec3 a = dFdx(-vViewPosition), b = dFdy(-vViewPosition), x = cross(b, normal), y = cross(normal, a); float size = dot(a, x);
          vec3 tilt = sign(size) * (dFdx(foodHigh) * x + dFdy(foodHigh) * y) * 0.001; normal = normalize(abs(size) * normal - tilt); }`);
  };
  m.customProgramCacheKey = () => 'lunch';
  return m;
}
/** Clear glass: dark where you look along the wall, a bright band beside that, and nearly nothing in the middle. */
function clear(finish: Finish) {
  const m = finish(new THREE.MeshStandardMaterial({ color: 0x9fb5b2, roughness: 0.09, transparent: true, depthWrite: false }), 0), before = m.onBeforeCompile;
  m.onBeforeCompile = (s, r) => {
    before.call(m, s, r);
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
      { float flat_ = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), rim = smoothstep(0.75, 0.2, flat_), band = smoothstep(0.62, 0.74, flat_) * smoothstep(0.92, 0.8, flat_), mirror = 0.07 + 0.55 * pow(1.0 - flat_, 3.0) + 0.16 * band;
        vec3 from = reflect(-normalize(vViewPosition), normal), sky = vec3(0.0);
        #if NUM_HEMI_LIGHTS > 0
          sky = getHemisphereLightIrradiance(hemisphereLights[0], from) * RECIPROCAL_PI * (0.45 + 1.5 * smoothstep(0.55, 0.9, dot(from, hemisphereLights[0].direction)));
        #endif
        vec3 shine = reflectedLight.directSpecular * 1.6 + sky * mirror; float lightest = max(shine.r, max(shine.g, shine.b));
        float body = 0.1 + 0.5 * rim; diffuseColor.a = clamp(body + lightest, 0.0, 1.0);
        outgoingLight = (shine + (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) * body * mix(0.8, 0.12, rim)) / diffuseColor.a; }
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'bottle';
  return m;
}

/** The lunch, in the frame of the slope above the box. */
export function lunch(finish: Finish) {
  const group = new THREE.Group(), mm = new THREE.Matrix4().makeScale(0.001, 0.001, 0.001);
  const bread = new THREE.Matrix4().makeRotationZ(0.12).setPosition(-0.029, -0.004, -0.013).multiply(new THREE.Matrix4().makeRotationY(-0.24)).multiply(mm), flask = new THREE.Matrix4().makeRotationZ(0.07).setPosition(0.034, -0.014, -0.047).multiply(new THREE.Matrix4().makeScale(0.00092, 0.00092, 0.00092));
  const solid = new THREE.Mesh(mergeGeometries([sandwich().applyMatrix4(bread), wrapper().applyMatrix4(bread), cap().applyMatrix4(flask)])!, food(finish)); solid.castShadow = solid.receiveShadow = true;
  const bottle = new THREE.Mesh(glass().applyMatrix4(flask), clear(finish)), paper = label(finish); bottle.receiveShadow = true; paper.applyMatrix4(flask);
  // The glass is drawn after the label, which lies on its outside.
  bottle.renderOrder = 1;
  // Its shadow comes from a flat, unseen copy at its lower side. The glass itself would draw stripes of shadow on its own inside.
  const flat = new THREE.Mesh(glass(false).scale(0.97, 0.99, 0.25).translate(0, 0, -8).applyMatrix4(flask), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); flat.castShadow = true;
  group.add(solid, paper, flat, bottle);
  return group;
}
