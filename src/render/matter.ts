import * as THREE from 'three';
import { type P, Shape } from './shape';

/**
 * What the things in a room are made of. Every kind has its own sheen, its own fine relief and its own wear,
 * worked out from the place on the object, so that no pictures have to be loaded.
 */
export const KINDS = ['paint', 'block', 'enamel', 'metal', 'wood', 'upright', 'cloth', 'vinyl', 'concrete', 'lino', 'rubber', 'plastic', 'paper', 'gloss', 'tile'] as const;
export type Kind = typeof KINDS[number];

/** A shape that also knows what each part is made of. */
export class Stuff extends Shape {
  private kinds: number[] = []; private now = 0;
  override tri(a: P, b: P, c: P, hex: number) { const n = this.triangles; super.tri(a, b, c, hex); if (this.triangles > n) this.kinds.push(this.now, this.now, this.now); }
  /** Everything drawn inside `draw` is made of this. */
  of(kind: Kind, draw: () => void) { const old = this.now; this.now = KINDS.indexOf(kind); draw(); this.now = old; }
  /** Everything from here on is made of this. */
  become(kind: Kind) { this.now = KINDS.indexOf(kind); }
  override geometry() { const g = super.geometry(); g.setAttribute('kind', new THREE.Float32BufferAttribute(this.kinds, 1)); return g; }
}

const is = (k: Kind) => `k == ${KINDS.indexOf(k)}`;
const GRAIN = /* glsl */`
  varying float vKind; varying vec3 vAt, vLie, vWorldAt; uniform vec3 roomLow, roomHigh, roomEye;
  float mHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
  float mNoise(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(mHash(i), mHash(i + vec3(1,0,0)), f.x), mix(mHash(i + vec3(0,1,0)), mHash(i + vec3(1,1,0)), f.x), f.y), mix(mix(mHash(i + vec3(0,0,1)), mHash(i + vec3(1,0,1)), f.x), mix(mHash(i + vec3(0,1,1)), mHash(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float mCloud(vec3 p) { return mNoise(p) * 0.55 + mNoise(p * 2.3 + 7.1) * 0.3 + mNoise(p * 5.1 + 3.7) * 0.15; }
  // Detail that is finer than a pixel fades out instead of shimmering
  float mSeen(float size, float pixel) { return 1.0 - smoothstep(size * 0.3, size * 0.9, pixel); }
  float mLine(float x, float half_, float pixel) { float d = abs(fract(x + 0.5) - 0.5); return 1.0 - smoothstep(half_, half_ + max(pixel, 1e-4), d); }
  struct Matter { vec3 tint; float rough; float metal; float high; };
  Matter matter(int k, vec3 p, vec3 n, float px) {
    Matter m = Matter(vec3(1.0), 0.7, 0.0, 0.0); vec3 a = abs(n); vec2 q = a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy;
    float broad = mCloud(p * 1.7), mid = mCloud(p * 9.0);
    if (${is('paint')}) { m.high = 0.00016 * mNoise(p * 330.0) * mSeen(0.003, px); m.tint *= 0.95 + 0.1 * broad; m.rough = 0.74 + 0.14 * mid; }
    else if (${is('block')}) {
      // Painted blocks, 40 by 20 cm, laid in bond. The paint has nearly filled the joints.
      float row = floor(q.y / 0.2); vec2 c = vec2(q.x / 0.4 + mod(row, 2.0) * 0.5, q.y / 0.2); float j = max(mLine(c.x, 0.010, px / 0.4), mLine(c.y, 0.02, px / 0.2)) * mSeen(0.022, px * 0.6);
      float one = mHash(vec3(floor(c.x), row, 4.0)); m.tint *= (0.93 + 0.07 * one + 0.07 * broad) * (1.0 - 0.17 * j); m.rough = 0.5 + 0.2 * mid;
      m.high = -0.0032 * j + (0.0011 * mCloud(p * 120.0) * mSeen(0.009, px)) + 0.0007 * mNoise(p * 26.0);
      float foot = 1.0 - smoothstep(0.0, 0.28, p.y + 0.12 * mid); m.tint *= 1.0 - 0.28 * foot;
    }
    else if (${is('enamel')}) {
      float chip = 0.7 * smoothstep(0.84, 0.87, mCloud(p * 31.0)) * smoothstep(0.55, 0.75, mNoise(p * 5.0)); float rub = smoothstep(0.62, 0.9, mNoise(vec3(q.x * 9.0, q.y * 160.0, 3.0))) * mSeen(0.006, px);
      m.tint *= (0.94 + 0.1 * broad) * mix(1.0, 0.5, chip); m.rough = 0.36 + 0.16 * mid + 0.1 * rub; m.metal = 0.6 * chip; m.high = 0.00005 * mNoise(p * 420.0) * mSeen(0.0025, px) - 0.0004 * chip;
    }
    else if (${is('metal')}) { float s = mNoise(vec3(q.x * 14.0, q.y * 900.0, 1.0)); m.metal = 0.85; m.rough = 0.36 + 0.2 * mid + 0.08 * s * mSeen(0.002, px); m.tint *= 0.86 + 0.2 * broad; }
    else if (${is('wood')} || ${is('upright')}) {
      vec2 g = ${is('upright')} ? vec2(q.y, q.x) : q; float warp = mNoise(vec3(g.x * 1.3, g.y * 7.0, 2.0)) * 0.06; float ring = mNoise(vec3(g.x * 0.9, (g.y + warp) * 85.0, 5.0)), pore = mNoise(vec3(g.x * 22.0, g.y * 900.0, 9.0));
      m.tint *= 0.8 + 0.26 * ring + 0.08 * broad - 0.1 * pore * mSeen(0.002, px); m.rough = 0.48 + 0.2 * mid; m.high = 0.0002 * ring * mSeen(0.012, px) - 0.0001 * pore * mSeen(0.0018, px);
    }
    else if (${is('cloth')}) { float w = sin(q.x * 3400.0) * sin(q.y * 3400.0) * mSeen(0.0016, px); m.tint *= 0.84 + 0.22 * mid + 0.08 * w; m.rough = 0.96; m.high = 0.00016 * w + 0.004 * mCloud(p * 13.0); }
    else if (${is('vinyl')}) {
      float pebble = mNoise(p * 520.0) * mSeen(0.002, px), fold = 1.0 - smoothstep(0.0, 0.05, abs(mCloud(p * 14.0) - 0.5)); m.tint *= 0.9 + 0.14 * broad - 0.12 * fold; m.rough = 0.44 + 0.2 * mid; m.high = 0.00013 * pebble - 0.0007 * fold;
    }
    else if (${is('concrete')}) {
      // Cast in shuttering: broad stains, the joints between the boards, and small pits where air was caught
      float pit = a.y > 0.7 ? 0.0 : smoothstep(0.88, 0.93, mNoise(p * 58.0)) * mSeen(0.012, px), run = mCloud(vec3(q.x * 5.0, q.y * 0.6, 8.0)), j = a.y > 0.7 ? 0.0 : max(mLine(q.y / 0.61, 0.004, px / 0.61), mLine(q.x / 2.44, 0.001, px / 2.44)) * mSeen(0.02, px);
      m.tint *= (0.76 + 0.3 * broad + 0.16 * run) * (1.0 - 0.4 * pit) * (1.0 - 0.22 * j) * (0.95 + 0.1 * mid); m.rough = 0.84; m.high = -0.002 * pit - 0.0016 * j + 0.0009 * mCloud(p * 70.0) * mSeen(0.012, px);
    }
    else if (${is('lino')}) {
      // Sheets two metres wide, polished by boots, with black heel marks
      float fleck = mCloud(vec3(q * vec2(60.0, 110.0), 2.0)), j = mLine(q.x / 2.0, 0.0012, px / 2.0), wornAt = mCloud(vec3(q * 0.9, 6.0)); vec2 s = mat2(0.8, 0.6, -0.6, 0.8) * q; float heel = smoothstep(0.79, 0.86, mNoise(vec3(s.x * 9.0 + 3.0 * mNoise(vec3(q * 2.0, 3.0)), s.y * 46.0 + 14.0 * mNoise(vec3(q * 1.1, 5.0)), 1.0))) * smoothstep(0.58, 0.8, mNoise(vec3(q * 1.7, 7.0)));
      m.tint *= (0.88 + 0.2 * mix(0.5, fleck, mSeen(0.02, px)) + 0.06 * wornAt) * (1.0 - 0.45 * j) * (1.0 - 0.16 * heel); m.rough = 0.34 + 0.26 * wornAt + 0.14 * mid + 0.12 * heel; m.high = -0.0008 * j + 0.0009 * mNoise(vec3(q * 3.0, 4.0));
    }
    else if (${is('rubber')}) { m.rough = 0.88; m.tint *= 0.85 + 0.3 * mid; }
    else if (${is('plastic')}) { m.rough = 0.42 + 0.14 * mid; m.tint *= 0.97 + 0.05 * broad; m.high = 0.00006 * mNoise(p * 700.0) * mSeen(0.0016, px); }
    else if (${is('paper')}) { m.rough = 0.92; m.tint *= 0.95 + 0.07 * mid; }
    else if (${is('gloss')}) { m.rough = 0.07 + 0.08 * mid; }
    else if (${is('tile')}) { vec2 c = q / 0.6; float j = max(mLine(c.x, 0.009, px / 0.6), mLine(c.y, 0.009, px / 0.6)), hole = smoothstep(0.72, 0.8, mNoise(p * 110.0)) * mSeen(0.008, px); m.tint *= (0.92 + 0.08 * mHash(vec3(floor(c), 2.0)) + 0.06 * broad) * (1.0 - 0.35 * hole) * (1.0 - 0.25 * j); m.rough = 0.95; m.high = -0.003 * j - 0.0012 * hole; }
    return m;
  }`;

/** The inside of the room, for reflections that lie where the lamps and windows really are. */
export interface Walls { low: P; high: P; eye: P }

/** The name of the material that a whole room shares: nobody may throw it away with a single part. */
export const MATTER = 'matter';
/** One material for everything in a room. */
export function matter({ low, high, eye }: Walls) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { roomLow: { value: new THREE.Vector3(...low) }, roomHigh: { value: new THREE.Vector3(...high) }, roomEye: { value: new THREE.Vector3(...eye) } });
    s.vertexShader = `attribute float kind; varying float vKind; varying vec3 vAt, vLie, vWorldAt;\n${s.vertexShader}`.replace('#include <project_vertex>', '#include <project_vertex>\n vKind = kind; vAt = position; vLie = normal; vWorldAt = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${GRAIN}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 mdx = dFdx(vAt), mdy = dFdy(vAt); float mpx = max(length(mdx), length(mdy)); Matter stuff = matter(int(vKind + 0.5), vAt, vLie, mpx); diffuseColor.rgb *= stuff.tint;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(stuff.rough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = stuff.metal;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
          vec3 slope = sign(det) * (dFdx(stuff.high) * r1 + dFdy(stuff.high) * r2); float limit = abs(det) * 0.9; float l = length(slope); if (l > limit) slope *= limit / l; normal = normalize(abs(det) * normal - slope); }`)
      .replace('#include <envmap_physical_pars_fragment>', THREE.ShaderChunk.envmap_physical_pars_fragment.replace('reflectVec = inverseTransformDirection( reflectVec, viewMatrix );', `reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
        { vec3 a = (roomHigh - vWorldAt) / reflectVec, b = (roomLow - vWorldAt) / reflectVec, f = max(a, b); float t = min(min(f.x, f.y), f.z); if (t > 0.0) reflectVec = normalize(vWorldAt + reflectVec * t - roomEye); }`));
  };
  m.name = MATTER; m.customProgramCacheKey = () => 'matter';
  return m;
}

/** What a model built without kinds is made of, by its colours. */
export type Table = Partial<Record<Kind, number[]>>;
/** Give every plainly coloured mesh in here real materials. Pictures and lamps stay as they are. */
export function dress<T extends THREE.Object3D>(root: T, m: THREE.Material, table: Table = {}, rest: Kind = 'paint'): T {
  const known: [THREE.Color, number][] = Object.entries(table).flatMap(([k, l]) => l.map(h => [new THREE.Color(h), KINDS.indexOf(k as Kind)] as [THREE.Color, number]));
  root.traverse(o => {
    const mesh = o as THREE.Mesh; if (!(mesh.material instanceof THREE.MeshLambertMaterial) || mesh.material.map || !mesh.material.vertexColors || mesh.material.transparent) return;
    const g = mesh.geometry, c = g.getAttribute('color');
    if (!g.getAttribute('kind')) {
      const out = new Float32Array(c.count), memo = new Map<number, number>();
      for (let i = 0; i < c.count; i++) { const r = c.getX(i), e = c.getY(i), b = c.getZ(i), key = Math.round(r * 2000) * 4e6 + Math.round(e * 2000) * 2001 + Math.round(b * 2000); let k = memo.get(key); if (k === undefined) { k = known.find(([q]) => Math.abs(q.r - r) + Math.abs(q.g - e) + Math.abs(q.b - b) < 0.002)?.[1] ?? KINDS.indexOf(rest); memo.set(key, k); } out[i] = k; }
      g.setAttribute('kind', new THREE.BufferAttribute(out, 1));
    }
    mesh.material.dispose(); mesh.material = m;
  });
  return root;
}
