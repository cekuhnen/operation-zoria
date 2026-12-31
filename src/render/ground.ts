import * as THREE from 'three';
import { CELL, hash2, heightSample, region } from '../sim/terrain';

/**
 * Softer light and a finer surface for the ground. Light and colour come from maps of the whole region, not from the triangles, so nothing
 * changes where the triangles get larger. The heights stay as they are: this is paint, and hits, crashes and radar know nothing of it.
 */
const SIDE = 1281, HALF = 640, GRAIN = 512;
const none = () => { const t = new THREE.DataTexture(new Uint8Array(4), 1, 1); t.needsUpdate = true; return t; };
export const GROUND = {
  /** 1 for this ground, 0 for plain triangles, as in the retro picture. */
  groundOn: { value: 0 },
  /** 1 where all the land lies under snow: there grey is thin snow, and bare rock shows only on steep slopes. */
  groundWinter: { value: 0 },
  /** How steeply the ground rises to the east and to the south at each point of the height grid. */
  groundSlope: { value: none() }, groundBase: { value: none() }, groundGrain: { value: none() },
};

/** Slopes at every grid point, taken across both neighbours, so that they change evenly from one to the next. */
export function slopes(height: (x: number, z: number) => number = heightSample, side = SIDE) {
  const half = (side - 1) / 2, h = new Float32Array(side * side), out = new Float32Array(side * side * 2);
  // The sea is flat: without this every shore would look like a slope under water.
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) h[j * side + i] = Math.max(0, height((i - half) * CELL, (j - half) * CELL));
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) {
    const w = Math.max(0, i - 1), e = Math.min(side - 1, i + 1), n = Math.max(0, j - 1), s = Math.min(side - 1, j + 1), o = (j * side + i) * 2;
    out[o] = (h[j * side + e] - h[j * side + w]) / ((e - w) * CELL); out[o + 1] = (h[s * side + i] - h[n * side + i]) / ((s - n) * CELL);
  }
  return { h, out };
}

/** A pattern that repeats without a seam: slopes east and south, height, and thin cracks. */
export function grain(n = GRAIN) {
  const wave = (x: number, y: number, f: number, seed: number) => {
    const u = x * f, v = y * f, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), at = (p: number, q: number) => hash2((p % f) + seed * 131, (q % f) + seed * 57);
    return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t;
  };
  const h = new Float32Array(n * n), crack = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let sum = 0, thin = 0;
    // Ridges rather than round bumps in the larger waves, as rain and ice cut them.
    for (let o = 0, f = 5, k = 0.5; o < 6; o++, f *= 2, k *= 0.52) { const w = wave(x / n, y / n, f, o); sum += k * (o < 3 ? 1 - Math.abs(w * 2 - 1) : w); thin += k * Math.abs(wave(x / n, y / n, f, o + 9) * 2 - 1); }
    h[y * n + x] = sum; crack[y * n + x] = thin;
  }
  const mean = h.reduce((a, b) => a + b, 0) / h.length, dull = crack.reduce((a, b) => a + b, 0) / crack.length, out = new Uint8Array(n * n * 4), put = (v: number) => Math.max(0, Math.min(255, Math.round(127.5 + v * 127.5)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const o = y * n + x, e = h[y * n + (x + 1) % n] - h[y * n + (x + n - 1) % n], s = h[(y + 1) % n * n + x] - h[(y + n - 1) % n * n + x];
    out.set([put(e * 9), put(s * 9), put((h[o] - mean) * 2.2), put((crack[o] - dull) * 2.6)], o * 4);
  }
  return out;
}

/** Make the maps for the region now loaded. `colour` is the ground colour by height and slope, for land without a known use. */
export function layGround(colour: (x: number, z: number, y: number, slope: number, r: number) => number, vary: (x: number, z: number) => number) {
  GROUND.groundWinter.value = region.winter ? 1 : 0;
  const { h, out } = slopes(), half = new Uint16Array(out.length), base = new Uint8Array(SIDE * SIDE * 4);
  for (let i = 0; i < out.length; i++) half[i] = THREE.DataUtils.toHalfFloat(out[i]);
  for (let j = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const o = j * SIDE + i, x = (i - HALF) * CELL, z = (j - HALF) * CELL, hex = colour(x, z, h[o], Math.abs(out[o * 2]) + Math.abs(out[o * 2 + 1]), Math.min(0.999, vary(x, z)));
    base[o * 4] = hex >> 16 & 255; base[o * 4 + 1] = hex >> 8 & 255; base[o * 4 + 2] = hex & 255; base[o * 4 + 3] = 255;
  }
  for (const u of [GROUND.groundSlope, GROUND.groundBase]) u.value.dispose();
  const s = GROUND.groundSlope.value = new THREE.DataTexture(half, SIDE, SIDE, THREE.RGFormat, THREE.HalfFloatType); s.minFilter = s.magFilter = THREE.LinearFilter; s.needsUpdate = true;
  const b = GROUND.groundBase.value = new THREE.DataTexture(base, SIDE, SIDE); b.colorSpace = THREE.SRGBColorSpace; b.generateMipmaps = true; b.minFilter = THREE.LinearMipmapLinearFilter; b.magFilter = THREE.LinearFilter; b.anisotropy = 8; b.needsUpdate = true;
  if (GROUND.groundGrain.value.image.width === 1) {
    const g = GROUND.groundGrain.value = new THREE.DataTexture(grain(), GRAIN, GRAIN); g.wrapS = g.wrapT = THREE.RepeatWrapping; g.generateMipmaps = true; g.minFilter = THREE.LinearMipmapLinearFilter; g.magFilter = THREE.LinearFilter; g.anisotropy = 8; g.needsUpdate = true;
  }
}

/** Goes before the land cover, which tells it the kind of ground close by. */
export const GROUND_HEAD = /* glsl */`
  uniform float groundOn, groundWinter; uniform sampler2D groundSlope, groundBase, groundGrain;
  // Kind and shade of the land here, and how much of that can be told from this far away
  float landKind = 0.0, landShade = 0.0, landNear = 0.0;
  vec3 groundUp = vec3(0.0, 1.0, 0.0);
  vec4 grainAt(float metres, float turn) { float c = cos(turn), s = sin(turn); vec4 g = texture2D(groundGrain, mat2(c, -s, s, c) * vPlace / metres) * 2.0 - 1.0; g.xy = mat2(c, s, -s, c) * g.xy; return g; }
  vec2 groundAt() { return (vPlace / ${CELL} + ${HALF}.5) / ${SIDE}.0; }
  /** Gullies and ribs that run down the slope, whichever way it faces. */
  vec4 gullies(vec2 lie, float metres) {
    float side = smoothstep(0.25, 0.75, lie.x * lie.x / max(dot(lie, lie), 1e-6));
    vec4 p = texture2D(groundGrain, vPlace / metres * vec2(1.0, 0.34)) * 2.0 - 1.0, q = texture2D(groundGrain, vPlace / metres * vec2(0.34, 1.0) + 0.37) * 2.0 - 1.0;
    p.y *= 0.34; q.x *= 0.34; return mix(p, q, side);
  }
  /** Colour by height, for land without a known use. Its borders are bent a little, so that they do not follow the squares of the map. */
  vec3 groundTint() { vec2 bend = (texture2D(groundGrain, vPlace / 1700.0).zw * 2.0 - 1.0) * 130.0; return texture2D(groundBase, groundAt() + bend / ${CELL * SIDE}).rgb; }
  /** Colour and direction of the ground. Every pattern is a picture with smaller copies, so it fades out evenly with distance. */
  vec3 groundWork(vec3 c) {
    vec2 lie = texture2D(groundSlope, groundAt()).xy; float steep = length(lie), foot = max(length(dFdx(vPlace)), length(dFdy(vPlace)));
    // Bare ground is rough, and so is everything steep.
    float bare = landKind == 6.0 || landKind == 0.0 ? 1.0 : landKind == 4.0 ? 0.5 : 0.0, crag = smoothstep(0.25, 0.75, steep);
    float rough = mix(crag, max(crag * 0.7, bare * (0.35 + 0.65 * crag)), landNear), wood = landKind == 1.0 ? landNear : 0.0, field = landKind == 2.0 ? landNear : 0.0;
    float high = smoothstep(0.12, 0.6, steep);
    vec4 a = gullies(lie, 2300.0), b = grainAt(710.0, 1.3), d = grainAt(131.0, 2.2), e = grainAt(23.0, 0.9);
    // Gullies and ribs on the slopes, then rock, then stones and grass
    lie = lie * 1.2 + a.xy * 0.95 * high + b.xy * (0.06 + 0.6 * rough) * (1.0 - field) + d.xy * (0.05 + 0.5 * rough + 0.25 * wood) * (1.0 - 0.8 * field) + e.xy * (0.1 + 0.4 * rough + 0.3 * wood) * (1.0 - 0.5 * field);
    // Snow lies in the hollows and slides off what is steep, with a clear edge
    float light = dot(c, vec3(0.3, 0.6, 0.1)), snow = (light - 0.13) / 0.6, grey = smoothstep(0.75, 0.95, c.b / max(c.r, 0.01));
    float lies = snow - a.z * 0.45 * high - b.z * 0.3 - d.z * 0.16 - max(0.0, steep - 0.75) * 0.5, soft = 0.07 + foot / 500.0;
    c = mix(c, mix(vec3(0.114, 0.127, 0.175), vec3(0.76, 0.79, 0.88), smoothstep(0.45 - soft, 0.45 + soft, lies)), grey * smoothstep(0.03, 0.12, snow) * mix(1.0, smoothstep(0.35, 0.6, steep), groundWinter));
    c *= 1.0 + a.z * 0.16 * high + b.z * (0.12 + 0.12 * rough) * (1.0 - 0.6 * field) + d.z * (0.1 + 0.14 * rough) + e.z * 0.12;
    // Dark cracks in rock
    c *= 1.0 - rough * (0.3 * (1.0 - smoothstep(-0.7, 0.1, b.w)) + 0.22 * (1.0 - smoothstep(-0.7, 0.1, d.w)));
    // Rows on ploughed and sown land, each field in its own direction
    if (field > 0.0 && foot < 9.0) {
      float turn = landShade * 2.4, along = dot(vPlace, vec2(cos(turn), sin(turn)));
      c *= 1.0 + field * (0.09 * sin(along * 1.571) * (1.0 - smoothstep(0.6, 1.8, foot)) - 0.13 * smoothstep(0.93, 1.0, cos(along * 0.2618)) * (1.0 - smoothstep(3.0, 9.0, foot)));
    }
    groundUp = normalize(vec3(-lie.x, 1.0, -lie.y));
    return max(c, 0.0);
  }`;
