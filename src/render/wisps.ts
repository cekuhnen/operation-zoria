import * as THREE from 'three';
import type { Veil, Wisp } from '../sim/vapour';
import { VAPOUR } from '../sim/vapour';
import { CONTRAIL } from '../sim/contrails';
import { GUN_SMOKE } from '../sim/gunSmoke';
import { hash2 } from '../sim/terrain';
import type { Fire, Put } from './fire';
import { DITHER, HAZE } from './style';

const MOST = 9000;
/** A thin band in the air. Half its width in metres at the wing and how much it grows a second, how solid it is, its colour,
 * how ragged (0 to 1), and the least half width as an angle, so that it does not flicker when far away. */
export interface Band { start: number; grow: number; solid: number; life: number; tint: [number, number, number]; rough: number;
  /** How much coarser its grain is. */ coarse?: number; /** Every part is clear when you are nearer than its half width, and full at so many times that. Flat bands beside your eye would fill the picture. */ through?: number;
  /** Metres from the eye within which it is clear, and from which it is full, if not the usual. */ clear?: [number, number];
  /** What is left of it where you look along it. A burst of many lines would otherwise add up and hide the target. */ aligned?: number }
export const BANDS = {
  /** From the wing tips in a hard turn: fine, white and clear. */
  tips: { start: 0.035, grow: 0.07, solid: 0.62, life: VAPOUR.life, tint: [0.96, 0.98, 1], rough: 0.15 },
  /** Condensation trails high up: white, broad and soft, for a minute and a half. */
  high: { start: 1.4, grow: 0.75, solid: 0.95, life: CONTRAIL.life, tint: [1, 1, 1], rough: 0.7, coarse: 32, through: 5 },
  /** Behind cannon rounds: a fine white line that spreads. You look along it as you aim, so it stays thin and clear. */
  gun: { start: 0.05, grow: 0.16, solid: 0.42, life: GUN_SMOKE.life, tint: [0.95, 0.96, 0.97], rough: 0.8, coarse: 4, through: 3, clear: [5, 32], aligned: 0.15 },
  /** Leaking fuel: a broad yellowish spray. */
  fuel: { start: 0.09, grow: 0.6, solid: 0.72, life: 1.6, tint: [0.9, 0.84, 0.58], rough: 1.5 },
} as const satisfies Record<string, Band>;

/** A flat band twists into wedges where you look along it from inside. So near you it is clear there: `aside` is how many half widths your eye is from its line. */
const beside = (aside: number, d: number) => Math.max(ease((aside - 0.7) / 1.8), ease((d - 600) / 1200));
const ease = (v: number) => { const k = Math.min(1, Math.max(0, v)); return k * k * (3 - 2 * k); };

/** Vapour and fuel behind the wings: soft bands that always face you, clear at their edges and towards their end. */
export class Wisps {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private place = new THREE.BufferAttribute(new Float32Array(MOST * 18), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** Across from -1 to 1, metres along, how solid, how ragged. */
  private look = new THREE.BufferAttribute(new Float32Array(MOST * 24), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  private tint = new THREE.BufferAttribute(new Float32Array(MOST * 18), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** Metres from the eye within which it is clear, and from which it is full. */
  private near = new THREE.BufferAttribute(new Float32Array(MOST * 12), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  private n = 0;
  constructor(/** Light and haze, shared with the smoke. */ uniforms: Fire['uniforms']) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.place); g.setAttribute('look', this.look); g.setAttribute('tint', this.tint); g.setAttribute('near', this.near);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 look; attribute vec3 tint; attribute vec2 near; varying vec3 rel, vTint; varying vec4 vLook; varying vec2 vNear;
        void main() {
          rel = position; vLook = look; vTint = tint; vNear = near;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 fog, warm; uniform float fogNear, fogFar, shade, thermal; uniform sampler2D grain;
        ${DITHER}${HAZE}
        varying vec3 rel, vTint; varying vec4 vLook; varying vec2 vNear;
        void main() {
          #include <logdepthbuf_fragment>
          if (thermal > 0.5) discard;
          float d = length(rel), k = texture2D(grain, vec2(vLook.y / 9.0, vLook.x * 0.35)).r * 0.6 + texture2D(grain, vec2(vLook.y / 2.6, vLook.x * 0.6 + 0.3)).r * 0.4 - 0.5;
          float a = smoothstep(1.0, 0.2, abs(vLook.x) + k * vLook.w) * (1.0 + k * vLook.w) * vLook.z * smoothstep(vNear.x, vNear.y, d);
          if (a < 0.01) discard;
          gl_FragColor = vec4(mix(vTint * (1.0 + k * 0.5 * vLook.w) * warm * shade, fog, haze(d)), clamp(a, 0.0, 1.0));
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  /** `least`: half of the thinnest line that the picture can show, as an angle. */
  line(points: readonly Wisp[], by: Band, eye: THREE.Vector3, least: number) {
    let along = 0, was: number[] | null = null;
    const [near, full] = by.clear ?? [6, 35];
    for (let i = 0; i < points.length && this.n < MOST; i++) {
      const p = points[i], a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, d = Math.hypot(x, y, z);
      const X = b.x - a.x, Y = b.y - a.y, Z = b.z - a.z, sx = y * Z - z * Y, sy = z * X - x * Z, sz = x * Y - y * X, l = Math.hypot(sx, sy, sz) || 1, aside = l / (Math.hypot(X, Y, Z) || 1);
      // Drawn wider than it is, a fine line gets fainter instead.
      const wide = by.start + by.grow * Math.max(0, p.age), w = Math.max(wide, d * least), old = Math.min(1, Math.max(0, p.age / by.life));
      const s = by.solid * p.much * (1 - old * old) * Math.sqrt(wide / w) * (by.through ? beside(aside / wide, d) : 1) * (by.aligned === undefined ? 1 : by.aligned + (1 - by.aligned) * ease((aside / (d || 1) - 0.01) / 0.09));
      if (i) along += Math.hypot(p.x - a.x, p.y - a.y, p.z - a.z);
      const run = (p.along ?? along) / (by.coarse ?? 1);
      const e = [x + sx / l * w, y + sy / l * w, z + sz / l * w, x - sx / l * w, y - sy / l * w, z - sz / l * w, run, s, by.through ? Math.max(near, wide) : 0.5, by.through ? Math.max(full, wide * by.through) : 4];
      if (was && (was[7] > 0.01 || s > 0.01)) {
        const o = this.n++ * 6;
        [[was, 0], [was, 1], [e, 1], [was, 0], [e, 1], [e, 0]].forEach(([v, side], j) => {
          const q = v as number[], k = (side as number) * 3;
          this.place.setXYZ(o + j, q[k], q[k + 1], q[k + 2]); this.look.setXYZW(o + j, side ? -1 : 1, q[6], q[7], by.rough); this.tint.setXYZ(o + j, ...by.tint); this.near.setXY(o + j, q[8], q[9]);
        });
      }
      was = e;
    }
  }
  end() {
    const { n, mesh } = this;
    if (n) for (const a of [this.place, this.look, this.tint, this.near]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 6 * a.itemSize); a.needsUpdate = true; }
    mesh.geometry.setDrawRange(0, n * 6);
    mesh.visible = n > 0;
  }
}

/** Mist that forms over the front of both wings, streams back and is gone at their rear edge. */
export function veil(v: Veil, eye: THREE.Vector3, time: number, put: Put) {
  const q = new THREE.Quaternion(v.att.x, v.att.y, v.att.z, v.att.w), at = new THREE.Vector3(), { root, end } = v.wing;
  for (const side of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) {
    const beat = time * 5 + j / 3 + hash2(i, 3) , turn = Math.floor(beat), k = beat - turn, odd = hash2(i * 7 + j + (side + 1) * 50, turn), out = (i + 0.3 + odd * 0.4) / 6;
    const mix = (n: number) => root[n] + (end[n] - root[n]) * out, front = mix(1), chord = Math.max(0.9, mix(2) - front), r = (0.3 + 0.16 * chord) * (0.8 + 0.4 * odd);
    at.set(mix(0) * side, mix(3) + 0.1 + r * 0.4, front + chord * (0.1 + 0.85 * k)).applyQuaternion(q);
    put(at.x + v.pos.x - eye.x, at.y + v.pos.y - eye.y, at.z + v.pos.z - eye.z, r, 0, v.much * 0.5 * Math.sin(Math.PI * Math.min(1, k * 1.1)), odd, 2);
  }
}
