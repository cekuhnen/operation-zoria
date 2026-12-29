import * as THREE from 'three';
import { type Sky, CLOUD, cloudBase, cloudTop } from '../sim/skies';
import { hash2 } from '../sim/terrain';
import { CLEAR, PALETTE, SUN } from './style';

export interface Look {
  fog: number; mid: number; top: number; glow: number; /** Colour of the sun or moon itself. */ disc: number; light: THREE.Vector3;
  sun: [number, number]; ambient: [number, number, number]; sea: number; seaLight: number; near: number; far: number;
  stars: number; /** Brightness of windows and lamps. */ lamps: number; /** How bright plain-coloured smoke and spray appear. */ smoke: number; /** Cockpit frame. */ panel: number;
}
const up = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
export const LOOKS: Record<Sky, Look> = {
  evening: { fog: PALETTE.fog, mid: PALETTE.skyMid, top: PALETTE.skyTop, glow: PALETTE.sun, disc: 0xfff2d1, light: SUN, sun: [0xffd7ad, 3], ambient: [0xaebbe0, 0x59504a, 1.7], sea: PALETTE.sea, seaLight: PALETTE.seaLight, near: CLEAR.near, far: CLEAR.far, stars: 0, lamps: 0, smoke: 1, panel: 1 },
  day: { fog: 0x9dbacd, mid: 0x6596c4, top: 0x2f66a8, glow: 0xfff6e0, disc: 0xffffff, light: up(-0.5, 0.75, 0.4), sun: [0xfff4e2, 3.2], ambient: [0xc4d8f0, 0x6a6452, 1.9], sea: 0x255f7e, seaLight: 0x4a8aa2, near: 9000, far: 75000, stars: 0, lamps: 0, smoke: 1, panel: 1.06 },
  night: { fog: 0x1a2436, mid: 0x111a30, top: 0x070b18, glow: 0x34445f, disc: 0xe9edf2, light: up(0.55, 0.5, -0.6), sun: [0x9db4e6, 0.75], ambient: [0x6f86b8, 0x2a2c36, 0.62], sea: 0x0d1a2a, seaLight: 0x24384e, near: 4000, far: 60000, stars: 1, lamps: 1, smoke: 0.35, panel: 0.42 },
  cloud: { fog: 0x9aa4ab, mid: 0x8d979f, top: 0x86919a, glow: 0x9aa4ab, disc: 0x9aa4ab, light: up(-0.3, 0.9, 0.2), sun: [0xe8edf2, 0.9], ambient: [0xc6ced6, 0x6a675f, 2.3], sea: 0x3c515c, seaLight: 0x5c727c, near: 1500, far: 19000, stars: 0, lamps: 0.55, smoke: 0.85, panel: 0.88 },
};
/** Above the clouds the sun is out. */
const ABOVE: Look = { ...LOOKS.day, fog: 0x93a9bc, mid: 0x5f8dbd };

/** The look at this height: it only changes with height when there is a cloud layer to climb through. */
export function lookAt(sky: Sky, y: number): Look {
  if (sky !== 'cloud') return LOOKS[sky];
  const low = LOOKS.cloud, inside = Math.min((y - cloudBase()) / CLOUD.edge, (cloudTop() - y) / CLOUD.edge);
  if (inside >= 1) return { ...low, fog: 0x828d96, near: 5, far: 170 };
  if (inside > 0) { const k = inside * inside * (3 - 2 * inside), out = y > (cloudBase() + cloudTop()) / 2 ? ABOVE : low; return { ...out, fog: out === low ? new THREE.Color(low.fog).lerp(new THREE.Color(0x828d96), k).getHex() : new THREE.Color(ABOVE.fog).lerp(new THREE.Color(0x828d96), k).getHex(), near: out.near * (1 - k) + 5 * k, far: 170 + (out.far - 170) * (1 - k) ** 3 }; }
  return y > cloudTop() ? ABOVE : low;
}

/** Colours of the opening film above the clouds: deep night, first light, and the sun just up. */
const DAWN: { at: number; fog: number; mid: number; top: number; glow: number; sun: number; power: number; sky: number; ground: number; ambient: number; stars: number; lit: number; shade: number }[] = [
  { at: 0, fog: 0x1c2740, mid: 0x101a34, top: 0x060a18, glow: 0x8a4a4c, sun: 0x8f9fd0, power: 0.35, sky: 0x5f76ac, ground: 0x1c2233, ambient: 0.75, stars: 1, lit: 0x2c3a58, shade: 0x131b30 },
  { at: 0.6, fog: 0x46476a, mid: 0x2b3660, top: 0x0f1734, glow: 0xf0804a, sun: 0xd88a78, power: 0.7, sky: 0x8088b8, ground: 0x34324a, ambient: 0.95, stars: 0.7, lit: 0x6d6584, shade: 0x2c3150 },
  { at: 1, fog: 0x9a7f8e, mid: 0x5d6f9e, top: 0x22356a, glow: 0xffb45e, sun: 0xffb27a, power: 3, sky: 0xa8b0d4, ground: 0x6b5660, ambient: 1.35, stars: 0.12, lit: 0xf2b491, shade: 0x6a668c },
];
/** `k` runs from 0, night, to 1, sunrise; `side` points to the sun, seen from above. */
export function dawnLook(k: number, side: { x: number; z: number }, y = Infinity): Look & { cloud: number; cloudShade: number } {
  const i = k < DAWN[1].at ? 0 : 1, a = DAWN[i], b = DAWN[i + 1], n = Math.min(1, Math.max(0, (k - a.at) / (b.at - a.at)));
  const tint = (key: 'fog' | 'mid' | 'top' | 'glow' | 'sun' | 'sky' | 'ground' | 'lit' | 'shade') => new THREE.Color(a[key]).lerp(new THREE.Color(b[key]), n).getHex(), mix = (key: 'power' | 'ambient' | 'stars') => a[key] + (b[key] - a[key]) * n;
  // Climbing through the cloud, you see nothing.
  const deep = Math.min(1, Math.max(0, Math.min((y - cloudBase()) / CLOUD.edge, (cloudTop() - y) / CLOUD.edge))), thin = (1 - deep) ** 3;
  return {
    fog: tint('fog'), mid: tint('mid'), top: tint('top'), glow: tint('glow'), disc: 0xfff0cf, sun: [tint('sun'), mix('power')], ambient: [tint('sky'), tint('ground'), mix('ambient')],
    // The sun's edge comes over the clouds just after 0.6.
    light: up(side.x, -0.062 + 0.075 * Math.min(1, Math.max(0, (k - 0.55) / 0.45)), side.z),
    sea: LOOKS.night.sea, seaLight: LOOKS.night.seaLight, near: 5 + 8995 * thin, far: 90 + 79910 * thin, stars: mix('stars'), lamps: 1 - 0.7 * k, smoke: 0.5, panel: 0.6, cloud: tint('lit'), cloudShade: tint('shade'),
  };
}

/** Points of light: windows, street lamps, runway lights and lights on aircraft. `size` is in metres of glow. */
export class Lamps {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  constructor(/** Metres to move each light towards the viewer. */ pull = 0) {
    this.points = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { scale: { value: 1 }, power: { value: 1 }, fogFar: { value: 1 }, least: { value: 1.5 }, pull: { value: pull } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 tint; attribute float size; varying vec3 glow; uniform float scale, power, fogFar, least, pull;
        void main() {
          vec4 v = modelViewMatrix * vec4(position, 1.0); float d = length(v.xyz), px = size * scale / max(d, 1.0);
          // Lights sit inside houses: bring them out to the wall that faces you.
          v.xyz *= 1.0 - min(0.5, pull / max(d, 1.0));
          gl_Position = projectionMatrix * v; gl_PointSize = clamp(px, least, least * 7.0);
          // Smaller than a dot means fainter, not gone; haze hides the farthest.
          float seen = 1.0 - smoothstep(fogFar * 0.25, fogFar * 0.8, d);
          glow = tint * power * seen * clamp(sqrt(px / least), 0.16, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 glow; void main() {
          #include <logdepthbuf_fragment>
          float r = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(glow * (1.0 - smoothstep(0.35, 1.0, r)), 1.0);
        }`,
    }));
    this.points.frustumCulled = false;
    this.points.visible = false;
  }
  /** Seven numbers for each light: place, colour, size. */
  set(list: number[] | Float32Array) {
    const n = list.length / 7, p = new Float32Array(n * 3), t = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { p[i * 3 + k] = list[i * 7 + k]; t[i * 3 + k] = list[i * 7 + 3 + k]; } s[i] = list[i * 7 + 6]; }
    this.points.geometry.dispose();
    const g = this.points.geometry = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('tint', new THREE.BufferAttribute(t, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
  }
  draw(eye: THREE.Vector3 | null, power: number, far: number, lines: number) {
    const u = this.points.material.uniforms;
    this.points.visible = power > 0;
    if (eye) this.points.position.copy(eye).negate();
    u.power.value = power; u.fogFar.value = Math.abs(far); u.scale.value = lines * 1.07; u.least.value = Math.max(1, lines / 620);
  }
}
/** Window light: mostly warm, some cool. */
export function windowColor(x: number, z: number): [number, number, number] {
  const v = hash2(x * 3 + 1, z * 5 + 2);
  return v < 0.6 ? [1, 0.72, 0.38] : v < 0.85 ? [1, 0.85, 0.6] : v < 0.96 ? [0.75, 0.85, 1] : [1, 0.5, 0.25];
}
