import * as THREE from 'three';
import type { Cone } from '../sim/vapour';
import type { Fire } from './fire';
import { DITHER, HAZE } from './style';

/** Skins inside each other, steps along the jet and around it, and the most clouds at once. */
const SKINS = 12, ALONG = 14, AROUND = 56, MOST = 16;
/** Metres beyond which it is not drawn. */
const FAR = 7000;
/** The cloud: how many times as wide as the wings, and metres it begins behind the front of the wing root and ends behind the back edge of the wing. */
const SIZE = { wide: 1.9, front: 0.3, back: 1.6 };
/** The small one that sits on the back of the canopy, by kind of aircraft: height, where it begins and ends, and its radius. */
const CANOPY: Record<string, readonly [y: number, from: number, to: number, r: number] | undefined> = { gripen: [0.42, -3.5, -1.5, 1.05] };

/**
 * The cloud around a jet that goes through the speed of sound, after photographs: it begins narrow at the wing root, flares out like a bell and ends
 * at once in a flat, sharp edge behind the wing. It is built of thin skins inside each other. Seen from the side they add up to a white body;
 * from behind, along the skins, its middle stays clear, so the jet is never lost from sight.
 */
export class Cones {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Radius, front, back, how full. */
  private form = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  private time = { value: 0 };
  private m = new THREE.Matrix4();
  constructor(/** Light and haze, shared with the smoke. */ uniforms: Fire['uniforms']) {
    const g = new THREE.BufferGeometry(), at: number[] = [], index: number[] = [];
    for (let s = 0; s < SKINS; s++) for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= AROUND; j++) {
      at.push(j / AROUND, i / ALONG, (s + 1) / SKINS);
      if (i < ALONG && j < AROUND) { const a = s * (ALONG + 1) * (AROUND + 1) + i * (AROUND + 1) + j, b = a + AROUND + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('form', this.form); g.setIndex(index);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...uniforms, time: this.time },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 form; varying vec3 rel, vOut, vAt, vAxis; varying float vMuch, vSize;
        // The small cloud is round instead of flared, and has no sharp edge.
        // Where a skin is: x is its distance from the middle, y the place along the jet.
        vec2 bell(float v, float s) { float r = form.x * (0.32 + 0.68 * s); return vec2(mix(form.x * 0.1, r, pow(v, form.x < 2.0 ? 0.6 : 1.35)), mix(form.y, form.z + form.x * 0.07 * (1.0 - s * s), v)); }
        void main() {
          float a = position.x * 6.2831853, c = cos(a), n = sin(a); vec2 p = bell(position.y, position.z), d = bell(position.y + 0.02, position.z) - p;
          mat3 turn = mat3(instanceMatrix);
          rel = (instanceMatrix * vec4(c * p.x, n * p.x, p.y, 1.0)).xyz;
          vOut = turn * normalize(vec3(c * d.y, n * d.y, -d.x)); vAt = position; vAxis = turn[2]; vMuch = form.w; vSize = form.x;
          gl_Position = projectionMatrix * viewMatrix * vec4(rel, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 fog, sun, warm; uniform float fogNear, fogFar, shade, thermal, time; uniform sampler2D grain;
        ${DITHER}${HAZE}
        varying vec3 rel, vOut, vAt, vAxis; varying float vMuch, vSize;
        void main() {
          #include <logdepthbuf_fragment>
          if (thermal > 0.5) discard;
          float d = length(rel), u = vAt.x, v = vAt.y, s = vAt.z; vec3 n = normalize(vOut);
          // The air streams back through it: long streaks, and slower lumps that come and go. Whole numbers around, so that there is no seam.
          float streak = texture2D(grain, vec2(u * 6.0 + s * 0.37, v * 0.22 - time * 0.9)).r, lump = texture2D(grain, vec2(u * 2.0 - s * 0.21, v * 0.35 - time * 0.55 + s * 0.13)).r;
          float k = streak * 0.55 + lump * 0.45, along = dot(vAxis, rel / d); along *= along;
          // From the side the back edge is sharp. From behind the edges of the skins would show as rings, so there they run out unevenly.
          float full = smoothstep(0.0, 0.42, v) * smoothstep(1.0, vSize < 2.0 ? 0.3 : mix(0.965, 0.68, smoothstep(0.02, 0.5, along)), v + (k - 0.5) * 0.35 * smoothstep(0.02, 0.5, along));
          // While it builds up and tears off, the thin places open first.
          float solid = smoothstep(0.0, 0.4, k - 0.6 * (1.0 - vMuch) - 0.04);
          // A skin seen along its edge fades, or the cloud would have hard outlines. The outer ones are thinner.
          float a = (vSize < 2.0 ? 0.28 : 0.36) * mix(1.0, 0.75, along) * full * solid * smoothstep(0.02, 0.6, abs(dot(n, rel / d))) * mix(1.1, 0.7, s) * smoothstep(0.15, 0.6, d / vSize) * smoothstep(0.0, 0.25, vMuch);
          if (a < 0.004) discard;
          float lit = clamp(0.55 + 0.45 * dot(n, sun) + (k - 0.5) * 0.5, 0.0, 1.0);
          vec3 c = mix(vec3(0.62, 0.69, 0.75), vec3(0.97, 0.98, 1.0), lit) * warm * shade;
          gl_FragColor = vec4(mix(c, fog, haze(d)), a);
        }`,
    }), MOST);
    this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false;
  }
  update(cones: readonly Cone[], eye: THREE.Vector3, time: number) {
    let n = 0;
    this.time.value = time % 1000;
    const { m, form, mesh } = this, put = (r: number, from: number, to: number, much: number) => { if (n >= MOST) return; mesh.setMatrixAt(n, m); form.setXYZW(n++, r, from, to, much); };
    for (const c of cones) {
      const x = c.pos.x - eye.x, y = c.pos.y - eye.y, z = c.pos.z - eye.z;
      if (Math.hypot(x, y, z) > FAR) continue;
      const small = CANOPY[c.kind];
      m.makeRotationFromQuaternion(new THREE.Quaternion(c.att.x, c.att.y, c.att.z, c.att.w)).setPosition(x, y, z);
      put(c.wing.tip[0] * SIZE.wide * (0.75 + 0.25 * c.much), c.wing.root[1] + SIZE.front, c.wing.root[2] + SIZE.back, c.much);
      if (small) { m.multiply(new THREE.Matrix4().makeTranslation(0, small[0], 0)); put(small[3], small[1], small[2], c.much); }
    }
    mesh.count = n; mesh.visible = n > 0;
    if (n) mesh.instanceMatrix.needsUpdate = form.needsUpdate = true;
  }
}
