import * as THREE from 'three';
import { SUNLIGHT, LIGHT } from './light';
import { CALM, SHORE, calmMap, shoreMap } from './shore';
import { type Look, LOOKS } from './sky';
import { region } from '../sim/terrain';
import type { WaterData } from './waters';
import { CLEAR, DITHER, HAZE, PALETTE, SUN, srgb } from './style';

/** How far out the bottom shows through, in metres, and its colour: white sand between steep rocks, pale limestone, river silt. */
const SHOALS: Partial<Record<typeof region.id, [reach: number, color: number]>> = { lofoten: [85, 0x4c949a], gotland: [210, 0x66a09a], baltic: [230, 0x6f8c80], odesa: [260, 0x7a9484] };
const still = (data = new Uint8Array(1), side = 1) => { const t = new THREE.DataTexture(data, side, side, THREE.RedFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const noShore = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255]), 1, 1, THREE.RGFormat); t.needsUpdate = true; return t; };

/**
 * The open sea: one flat sheet. Its waves are painted, not built: every pixel works out which triangle of an
 * imagined low-poly swell it lies on, and how that triangle leans towards the sun and the sky.
 * The wind blows towards +X, as it does for the clouds.
 */
export class Sea {
  readonly uniforms = {
    fogNear: { value: CLEAR.near }, fogFar: { value: CLEAR.far }, ...LIGHT, eye: { value: new THREE.Vector3() }, time: { value: 0 },
    /** Colours of the sky from the horizon upwards: the water mirrors them. */
    fog: { value: srgb(PALETTE.fog) }, mid: { value: srgb(PALETTE.skyMid) }, top: { value: srgb(PALETTE.skyTop) },
    deep: { value: srgb(PALETTE.sea) }, light: { value: srgb(PALETTE.seaLight) }, foam: { value: srgb(PALETTE.seaLight) },
    sun: { value: SUN }, glow: { value: srgb(PALETTE.sun) }, /** Strength of the glitter below the sun or moon. */ shine: { value: 1 },
    /** Distance to the coast, and the last point of that map (0: none). */ shore: { value: noShore() }, shoreEnd: { value: 0 }, shoal: { value: new THREE.Vector3() }, shoalReach: { value: 100 },
    /** Where the sea is a sheltered lagoon. */ lagoons: { value: still() },
  };
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  /** Lakes and rivers, for the triangles that lie on the land: the same light and sky, but calm, without swell, foam or coast. */
  readonly inland = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: `#define INLAND\n${FRAGMENT}`, side: THREE.DoubleSide });
  constructor() {
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(180000, 180000, 8, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    this.mesh.frustumCulled = false;
    // After the land and everything on it, so that no hidden water is worked out.
    this.mesh.renderOrder = 1;
  }
  /** The coast of the region now set in the simulation. `wet`: is there a lake or river here? */
  regionChanged(wet?: (x: number, z: number) => boolean, lakes: WaterData['lakes'] = []) {
    const u = this.uniforms;
    this.mesh.visible = region.sea;
    u.shore.value.dispose(); u.lagoons.value.dispose();
    u.lagoons.value = region.sea ? still(calmMap(lakes), CALM.side) : still();
    if (!region.sea) { u.shore.value = noShore(); u.shoreEnd.value = 0; return; }
    // Two bytes for each distance, read back in the shader: every graphics card can do that.
    const t = u.shore.value = new THREE.DataTexture(new Uint8Array(shoreMap(undefined, wet).buffer), SHORE.side, SHORE.side, THREE.RGFormat);
    t.unpackAlignment = 2; t.needsUpdate = true;
    u.shoreEnd.value = SHORE.side - 1; u.shoalReach.value = SHOALS[region.id]?.[0] ?? 200;
  }
  /** Colours for this sky. `shine` is 0 when no sun or moon reaches the water. */
  paint(look: Look, shine: number) {
    const u = this.uniforms;
    u.fog.value = srgb(look.fog); u.mid.value = srgb(look.mid); u.top.value = srgb(look.top);
    u.deep.value = srgb(look.sea); u.light.value = srgb(look.seaLight);
    // Foam is white, in the light there is.
    u.foam.value = srgb(look.seaLight).lerp(new THREE.Vector3(0.93, 0.95, 0.95).lerp(srgb(look.fog), 0.25), 0.15 + 0.65 * look.smoke);
    // The bottom is only as bright as the sea around it.
    const bright = (hex: number) => srgb(hex).dot(new THREE.Vector3(0.3, 0.59, 0.11));
    u.shoal.value = srgb(SHOALS[region.id]?.[1] ?? 0x6fb0a6).multiplyScalar(Math.min(1, bright(look.seaLight) / bright(LOOKS.day.seaLight)) ** 1.3);
    u.sun.value = look.light; u.glow.value = srgb(look.glow).lerp(srgb(look.disc), 0.4 + 0.3 * look.stars); u.shine.value = shine * (1 + 0.5 * look.stars);
  }
  move(eye: THREE.Vector3, time: number) { this.mesh.position.y = -eye.y; this.uniforms.eye.value.copy(eye); this.uniforms.time.value = time; }
}

const VERTEX = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 rel;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0); rel = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
    #include <logdepthbuf_vertex>
  }`;

const FRAGMENT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 rel;
  uniform vec3 eye, fog, mid, top, deep, light, foam, sun, glow, shoal; uniform float time, fogNear, fogFar, shine, shoreEnd, shoalReach; uniform sampler2D shore, lagoons;
  ${DITHER}${HAZE}${SUNLIGHT}
  // Smallest triangles in metres, and how much the whole sea leans on average (squared).
  #ifdef INLAND
    const float FINE = 2.5, FIRST = 1.0;
  #else
    const float FINE = 5.0, FIRST = 0.0;
  #endif
  const float ROUGH = 0.030;
  // 0 on the open sea, 1 on lakes, rivers and lagoons
  float calm = 1.0;
  float cell(vec2 p) { p = mod(p, 1021.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + 1.0), f.x), f.y); }

  // Height of the swell at one corner, in units of the triangle size. Longer waves run faster, as at sea.
  float swell(vec2 g, vec2 at, float size) {
    float w = time * sqrt(9.8 / size), r = cell(g);
    // Ripples only: each corner bobs by itself.
    float ripple = 0.085 * sin(w * (0.4 + 0.4 * r) + r * 40.0);
    if (calm >= 1.0) return ripple;
    // Crests bend and come in groups, or they would stand in rows like a ploughed field.
    float bend = 1.9 * sin(dot(at, vec2(0.11, 0.37)) + 0.9) + 1.5 * sin(dot(at, vec2(-0.23, 0.17))), group = 0.65 + 0.35 * sin(dot(at, vec2(0.19, -0.27)) - w * 0.2);
    return mix(group * (0.23 * sin(dot(at, vec2(0.95, 0.30)) + bend - w * 0.998) + 0.13 * sin(dot(at, vec2(1.25, -0.85)) - bend * 0.7 - w * 1.23 + 1.7))
      + 0.12 * sin(w * (0.7 + 0.5 * r) + r * 40.0), ripple, calm);
  }
  // Which way the triangle under this point leans.
  vec2 facet(vec2 p, float size) {
    p /= size;
    vec2 i = floor(p + (p.x + p.y) * 0.366025), a = i - (i.x + i.y) * 0.211325, f = p - a;
    vec2 o = f.x > f.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0), e1 = o - 0.211325, e2 = vec2(0.57735);
    float h = swell(i, a, size), h1 = swell(i + o, a + e1, size) - h, h2 = swell(i + 1.0, a + e2, size) - h;
    return vec2(h1 * e2.y - h2 * e1.y, h2 * e1.x - h1 * e2.x) / (e1.x * e2.y - e1.y * e2.x);
  }
  // White caps: each patch of sea may have one, which breaks, spreads and falls apart, then another somewhere else.
  // bit is the middle of a small triangle and a random number for it: foam is made of whole triangles.
  float caps(vec2 p, vec3 bit, float size, float many, float blur) {
    vec2 i = floor(p / size); vec2 b = floor(bit.xy / size) == i ? bit.xy : p;
    float r = cell(i + 31.0), turn = time / (5.0 + 4.0 * r) + r * 17.0, n = mod(floor(turn), 997.0), age = fract(turn);
    if (cell(i + n * 3.0 + 5.0) > many) return 0.0;
    vec2 c = vec2(0.36 + 0.2 * cell(i + n + 11.0) + 0.08 * age, 0.35 + 0.3 * cell(i + n + 19.0)), d = b - (i + c) * size, e = p - (i + c) * size;
    float grown = smoothstep(0.0, 0.15, age), left = 1.0 - smoothstep(0.3, 1.0, age);
    // A crest across the wind that leaves a ragged patch behind it
    vec2 half_ = vec2(1.0 + 2.2 * age, (2.0 + 4.5 * cell(i + n + 23.0)) * (0.4 + 0.6 * grown));
    d.x += d.y * d.y * 0.04; e.x += e.y * e.y * 0.04;
    float near = step(bit.z, 1.5 * left * (1.0 - dot(d / half_, d / half_)));
    float far = left * 0.8 * (1.0 - smoothstep(0.2, 1.0 + blur * 0.4, length(e / (half_ + blur * 0.5)))) * min(1.0, half_.x / blur);
    return mix(near, far, smoothstep(0.35, 0.9, blur));
  }
  float mark(vec2 i) { vec2 b = texelFetch(shore, ivec2(i), 0).rg * 255.0; return (b.x + b.y * 256.0) * 0.1 - ${SHORE.inland}.0; }
  // Metres to the coast, on the triangles of the land itself. out_ points out to sea.
  float coast(vec2 p, out vec2 out_) {
    vec2 q = clamp(p / ${SHORE.cell} + ${SHORE.half}.0, 0.0, shoreEnd - 0.01), i = floor(q), f = q - i;
    float b = mark(i + vec2(1, 0)), c = mark(i + vec2(0, 1));
    if (f.x + f.y <= 1.0) { float a = mark(i); out_ = vec2(b - a, c - a); return a + dot(out_, f); }
    float e = mark(i + 1.0); out_ = vec2(e - c, e - b); return e - dot(out_, 1.0 - f);
  }
  // How much of the water is white at this distance from the coast: a ragged edge, and rollers coming in.
  float surf(vec2 p, float d, float force, float blur) {
    float rag = soft(p / 23.0 + vec2(time * 0.05, 0.0)), wash = sin(time * 0.9 + rag * 9.0), wide = (5.0 + 9.0 * rag + 2.5 * wash) * force;
    float edge = (1.0 - smoothstep(wide * 0.5 - blur * 0.5, wide * 1.3 + blur * 0.8, d)) * min(1.0, 1.4 * wide / max(blur, 0.1));
    float roll = d / 30.0 + time / 7.0 + rag * 0.5, n = floor(roll), at = fract(roll);
    float crest = smoothstep(0.0, 0.08, at) * (1.0 - smoothstep(0.1, 0.34, at)) * smoothstep(0.42, 0.62, soft(p / 60.0 + n * 7.3)) * (1.0 - smoothstep(30.0, 95.0, d / force)) * (1.0 - smoothstep(5.0, 16.0, blur));
    return max(edge, crest * 0.8);
  }
  void main() {
    #include <logdepthbuf_fragment>
    float d = length(rel);
    vec2 p = rel.xz + eye.xz, px = dFdx(rel.xz), py = dFdy(rel.xz);
    vec3 v = rel / max(d, 0.001);
    #ifndef INLAND
    calm = texture2D(lagoons, (p / ${CALM.cell}.0 + ${CALM.half}.5) / ${CALM.side}.0).r;
    #endif
    // Metres of water in one pixel, along its long side and on average
    float along = max(length(px), length(py)), mean = sqrt(abs(px.x * py.y - px.y * py.x));

    // Triangles grow with distance so that they never get smaller than a few pixels, then calm down into plain colour.
    float size = max(FINE, max(mean * 9.0, along * 4.0)), level = log2(size / FINE), low = floor(level), k = smoothstep(0.25, 0.75, level - low);
    // Seen almost edge-on they would shimmer, so they calm down sooner there.
    float strong = (1.0 - smoothstep(4.0, 8.2, log2(size))) * (1.0 - 0.75 * smoothstep(1.0, 12.0, along));
    // The clearer mirror of calm water shows every ripple, so there they fade earlier still.
    strong *= 1.0 - 0.7 * calm * smoothstep(0.4, 3.0, along);
    vec2 lean = vec2(0.0);
    if (strong > 0.0) {
      float s = FINE * exp2(low);
      if (k < 1.0) lean += facet(p + (low - FIRST) * 37.0, s) * (1.0 - k);
      if (k > 0.0) lean += facet(p + (low - FIRST + 1.0) * 37.0, s * 2.0) * k;
    }

    // Gusts roughen the water in long patches that wander downwind.
    vec2 g = p - vec2(time * 6.0, 0.0);
    float gust = soft(g / vec2(1500.0, 620.0)) * 0.6 + soft(g / vec2(520.0, 210.0) + 40.0) * 0.4;
    gust = mix(smoothstep(0.3, 0.72, gust), 0.5, smoothstep(60.0, 260.0, along));
    lean *= strong * (0.55 + 0.6 * gust);

    vec3 n = normalize(vec3(-lean.x, 1.0, -lean.y));
    float lit = sunShade(rel);
    // The water itself: lighter where a wave leans towards the sun.
    float side = dot(n, sun) - sun.y;
    vec3 c = mix(deep, light, clamp(0.22 + 1.5 * side - 0.16 * (gust - 0.5), 0.0, 1.0)) * (1.0 + 0.5 * min(side, 0.0));
    // Fresh water is greener and duller than the sea.
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(0.80, 1.06, 0.98), 0.55 * calm);
    #ifndef INLAND
    // Near the coast the bottom shows through, with darker weed on it in places.
    vec2 off = vec2(0.0); float land = 1e4;
    if (shoreEnd > 0.0) {
      land = coast(p, off);
      if (land < ${SHORE.reach}.0 - 1.0) {
        float reach = shoalReach * (0.45 + 1.1 * soft(p / 640.0 + 3.0)), show = exp(-max(land, 0.0) / reach) * (1.0 - smoothstep(700.0, ${SHORE.reach}.0, land));
        float weed = smoothstep(0.55, 0.75, soft(p / 95.0)) * (1.0 - smoothstep(20.0, 60.0, along)) * smoothstep(15.0, 60.0, land);
        c = mix(c, shoal * (1.0 + 0.8 * side) * (1.0 - 0.25 * weed), 0.78 * show * (1.0 - calm));
      }
    }
    #endif
    // The sky in it. Rough water never becomes a full mirror, not even towards the horizon.
    // Never above 1, or the powers below get a negative number and the triangle turns black when seen from straight above.
    float face = clamp(-dot(v, n), 0.0, 1.0); face = min(1.0, sqrt(face * face + 0.03 * (1.0 - strong * strong))); float mirror = 0.02 + 0.60 * pow(1.0 - face, 5.0) * (1.0 - 0.3 * gust);
    // Calm water is the better mirror.
    mirror = mix(mirror, 0.04 + 0.80 * pow(1.0 - face, 3.6), calm);
    if (fogFar > 0.0) mirror = banded(mirror, 14.0);
    float up = clamp(reflect(v, n).y, 0.0, 1.0) + 0.10, h = smoothstep(0.0, 0.75, up);
    c = mix(c, h < 0.35 ? mix(fog, mid, h / 0.35) : mix(mid, top, (h - 0.35) / 0.65), mirror);
    c *= mix(0.62, 1.0, lit);
    // Glitter: how far this triangle is from the lean that would throw the sun at you. Ripples too small to see blur it.
    if (shine > 0.0) {
      vec3 half_ = normalize(sun - v); vec2 miss = -half_.xz / max(half_.y, 0.05) - lean;
      float rough = ROUGH * (1.0 - 0.6 * calm) * (0.7 + 0.6 * gust), fine = mix(rough, rough * 0.28, strong);
      float spark = exp(-dot(miss, miss) / fine) * mix(0.6, 1.0, strong) * smoothstep(0.0, 0.05, sun.y);
      spark *= 0.35 + 0.65 * pow(1.0 - clamp(dot(half_, sun), 0.0, 1.0), 1.5);
      if (fogFar > 0.0) spark = banded(spark, 8.0);
      c = mix(c, glow, clamp(spark * shine * lit, 0.0, 1.0));
    }
    #ifndef INLAND
    // Foam, only where it is bigger than a speck
    float seen = 1.0 - smoothstep(1.2, 4.0, mean), line = land < 110.0 ? 1.0 - smoothstep(9.0, 24.0, mean) : 0.0; seen *= 1.0 - calm; line *= 1.0 - calm;
    if (seen > 0.0 || line > 0.0) {
      float many = 0.03 + 0.30 * gust * gust, blur = clamp(along * 0.7, 0.12, 3.0), w = 0.0;
      vec2 q = p / 1.5, i = floor(q + (q.x + q.y) * 0.366025), a = i - (i.x + i.y) * 0.211325, f = q - a; float o = step(f.y, f.x);
      vec3 bit = vec3((a + (mix(vec2(-0.211325, 0.788675), vec2(0.788675, -0.211325), o) + 0.57735) / 3.0) * 1.5, cell(i * 2.0 + o));
      if (seen > 0.0) w = seen * max(caps(p, bit, 34.0, many, blur), caps(p + 500.0, vec3(bit.xy + 500.0, bit.z), 57.0, many, blur));
      if (line > 0.0) {
        // Coasts that face the wind get the most.
        float force = 0.85 - 0.4 * off.x / max(length(off), 0.01), fine = smoothstep(0.35, 0.9, blur), s = 0.0; vec2 ignore;
        if (fine < 1.0) s += step(bit.z, 1.15 * surf(bit.xy, coast(bit.xy, ignore), force, 0.0)) * (1.0 - fine);
        if (fine > 0.0) s += surf(p, land, force, along) * fine;
        w = max(w, s * line);
      }
      c = mix(c, foam * mix(0.7, 1.0, lit), w * 0.85);
    }
    #endif
    gl_FragColor = vec4(mix(c, fog, haze(d)), 1.0);
  }`;
