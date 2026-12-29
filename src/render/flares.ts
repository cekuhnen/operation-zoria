import * as THREE from 'three';
import { FLARE_SMOKE, type FlareShow } from '../sim/flareSmoke';
import { hash2 } from '../sim/terrain';
import type { Fire } from './fire';
import { DITHER, HAZE } from './style';

const BANDS = 5000, STARS = 200;
const clamp = (v: number) => Math.min(1, Math.max(0, v));
/** Half the width of the smoke in metres. Measured on films of an F-16, with its wing as the ruler: a good metre behind the flare, about 3 m later. Where it left the aircraft there is a small cloud. */
export const wide = (age: number, hot: number) => (0.3 + 0.62 * age / (1 + age * 0.17)) * (1 + 1.1 * Math.max(0, 1 - hot / 0.3) * clamp(age * 2));
/** How dense the smoke is. */
export const dense = (age: number) => clamp(0.55 + age * 1.5) * clamp((FLARE_SMOKE.life - age) / (FLARE_SMOKE.life * 0.75)) ** 1.3 * 0.92;
/** How bright a flare burns: it catches at once and sinks at the end. */
export const burning = (age: number) => clamp(0.35 + age * 9) * clamp((FLARE_SMOKE.burn - age) / 0.6);

/** Flares, after films of real ones: a point of white fire with thin rays, and a rope of lumpy smoke that glows close behind it and hangs in the air when it is out. */
export class Flares {
  readonly group = new THREE.Group();
  private smoke: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private stars: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private place = new THREE.BufferAttribute(new Float32Array(BANDS * 18), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** Across from -1 to 1, metres along, how dense, how much it still glows. */
  private look = new THREE.BufferAttribute(new Float32Array(BANDS * 24), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  private spot = new THREE.InstancedBufferAttribute(new Float32Array(STARS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
  private glow = new THREE.InstancedBufferAttribute(new Float32Array(STARS * 2), 2).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;

  /** Used again for every point, so that a curtain of flares leaves nothing to clean up. */
  private a = [0, 0, 0]; private m = [0, 0, 0]; private b = [0, 0, 0]; private was = new Array<number>(9).fill(0); private e = new Array<number>(9).fill(0);
  constructor(/** Light and haze, shared with the other smoke. */ uniforms: Fire['uniforms']) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.place); g.setAttribute('look', this.look);
    this.smoke = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 look; varying vec3 rel; varying vec4 vLook;
        void main() {
          rel = position; vLook = look;
          gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 fog, sun, warm; uniform float fogNear, fogFar, shade, thermal; uniform sampler2D grain;
        ${DITHER}${HAZE}
        varying vec3 rel; varying vec4 vLook;
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(rel), n = texture2D(grain, vec2(vLook.y / 15.0, vLook.x * 0.13 + vLook.y / 110.0)).r, m = texture2D(grain, vec2(vLook.y / 5.5, vLook.x * 0.3)).r, k = n * 0.6 + m * 0.4;
          k = clamp(0.5 + (k - 0.5) * 1.7, 0.0, 1.0); k = mix(k, 0.5, smoothstep(300.0, 1300.0, d));
          float a = smoothstep(1.0, 0.35, abs(vLook.x) + (k - 0.5) * 1.25) * (1.0 + 0.9 * (k - 0.5)) * vLook.z;
          // It opens up right in front of the canopy.
          a *= smoothstep(3.0, 26.0, d);
          if (thermal > 0.5) a *= 0.08 + 0.9 * vLook.w;
          if (a < 0.01) discard;
          float lit = clamp(0.5 + 0.22 * sun.y - vLook.x * 0.16 + (k - 0.5) * 1.2, 0.0, 1.0);
          vec3 c = mix(vec3(0.43, 0.37, 0.31), vec3(0.92, 0.85, 0.75), lit) * warm * shade;
          // Lit from inside by the flare just ahead of it: white-hot, then yellow, then orange
          float h = clamp(vLook.w * (0.75 + 0.9 * (k - 0.3)), 0.0, 1.0);
          vec3 fire = mix(vec3(0.9, 0.58, 0.26), vec3(1.0, 0.82, 0.44), smoothstep(0.2, 0.6, h)); fire = mix(fire, vec3(1.0, 0.97, 0.85), smoothstep(0.7, 1.0, h));
          c = mix(c, fog, haze(d));
          c = mix(c, fire, smoothstep(0.0, 0.7, h) * 0.95);
          if (thermal > 0.5) c = vec3(mix(0.42, 1.0, vLook.w));
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
        }`,
    }));
    const quad = new THREE.PlaneGeometry(2, 2);
    quad.setAttribute('spot', this.spot); quad.setAttribute('glow', this.glow);
    this.stars = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      // Adds light instead of covering what is behind it
      transparent: true, depthWrite: false, uniforms, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 spot; attribute vec2 glow; varying vec2 uvs, vGlow; varying vec3 rel;
        void main() {
          vec3 mid = spot.xyz, back = -normalize(mid), right = normalize(cross(vec3(0.0, 1.0, 0.0001), back)), up = cross(back, right);
          uvs = position.xy; vGlow = glow; rel = mid + (right * position.x + up * position.y) * spot.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(rel, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform float shade, thermal; varying vec2 uvs, vGlow; varying vec3 rel;
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(uvs); if (r > 1.0) discard;
          float edge = 1.0 - smoothstep(0.55, 1.0, r), turn = atan(uvs.y, uvs.x) + vGlow.y * 6.283;
          // Eight thin rays, every second one longer
          float ray = pow(abs(cos(turn * 4.0)), 26.0) * (0.6 + 0.4 * cos(turn * 2.0 + vGlow.y * 40.0)) * smoothstep(0.9, 0.08, r);
          float core = smoothstep(0.19, 0.1, r), near = exp(-r * r * 34.0), wide = exp(-r * 4.6);
          float b = vGlow.x;
          vec3 c = vec3(1.0, 0.98, 0.9) * core * 1.4 + vec3(1.0, 0.84, 0.46) * (near * 0.95 + ray * 0.85) + vec3(1.0, 0.56, 0.18) * wide * mix(0.75, 0.42, clamp(shade, 0.0, 1.0));
          if (thermal > 0.5) c = vec3(core + near + wide * 0.4);
          gl_FragColor = vec4(c * b * edge, clamp(core + near * 0.75 + ray * 0.55, 0.0, 1.0) * b * edge);
        }`,
    }), STARS);
    this.smoke.frustumCulled = this.stars.frustumCulled = false;
    this.group.add(this.smoke, this.stars);
    this.update({ stars: [], smoke: [], late: 0 }, new THREE.Vector3(), 0, 0);
  }

  /** `least`: half of the thinnest line that the picture can show, as an angle. */
  update(show: FlareShow, eye: THREE.Vector3, time: number, least: number) {
    let n = 0;
    const place = this.place.array as Float32Array, look = this.look.array as Float32Array;
    // The oldest smoke is given up first when there is too much.
    for (let s = show.smoke.length - 1; s >= 0; s--) {
      const { points, odd } = show.smoke[s], many = points.length, tip = points[many - 1], lit = burning(tip.hot) * (tip.age ? 0 : 1);
      const put = (i: number, into: number[]) => {
        // The air stirs it, so an old trail is no longer a clean line.
        const p = points[i], drift = Math.min(4, p.age * 0.9);
        into[0] = p.x - eye.x + p.sway.x * drift; into[1] = p.y - eye.y + p.sway.y * drift + p.age * 0.25; into[2] = p.z - eye.z + p.sway.z * drift;
      };
      let a = this.a, m = this.m, b = this.b, was = this.was, e = this.e; put(0, m); put(0, a);
      for (let i = 0; i < many && n < BANDS; i++) {
        put(Math.min(i + 1, many - 1), b);
        const p = points[i], age = Math.max(0, p.age - show.late), [x, y, z] = m, X = b[0] - a[0], Y = b[1] - a[1], Z = b[2] - a[2];
        let sx = y * Z - z * Y, sy = z * X - x * Z, sz = x * Y - y * X; const l = Math.hypot(sx, sy, sz) || 1, d = Math.hypot(x, y, z) || 1, long = Math.hypot(X, Y, Z) || 1;
        // Billows: thick and thin places that grow with the smoke
        const real = wide(age, p.hot) * (1 + (p.lump - 0.45) * clamp(age * 1.5) * 0.7), w = Math.max(real, d * least * 1.6);
        sx *= w / l; sy *= w / l; sz *= w / l;
        // Along its length it would pile up into one solid spot and hide the target.
        const end = 0.3 + 0.7 * clamp((l / long / d - 0.02) / 0.16);
        e[0] = x + sx; e[1] = y + sy; e[2] = z + sz; e[3] = x - sx; e[4] = y - sy; e[5] = z - sz;
        e[6] = p.far + odd * 500; e[7] = dense(age) * Math.sqrt(real / w) * end * clamp(p.hot / 0.16); e[8] = lit && clamp(1 - (tip.far - p.far) / 38) * clamp(1 - age / 0.9) * lit;
        if (i && (was[7] > 0.01 || e[7] > 0.01)) {
          let o = n * 18, u = n++ * 24;
          for (let c = 0; c < 6; c++) {
            const v = c === 2 || c > 3 ? e : was, side = c === 1 || c === 2 || c === 4 ? 3 : 0;
            place[o++] = v[side]; place[o++] = v[side + 1]; place[o++] = v[side + 2];
            look[u++] = side ? -1 : 1; look[u++] = v[6]; look[u++] = v[7]; look[u++] = v[8];
          }
        }
        [was, e] = [e, was]; [a, m, b] = [m, b, a];
      }
    }
    if (n) for (const a of [this.place, this.look]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 6 * a.itemSize); a.needsUpdate = true; }
    this.smoke.geometry.setDrawRange(0, n * 6); this.smoke.visible = n > 0;

    const count = Math.min(STARS, show.stars.length);
    for (let i = 0; i < count; i++) {
      const s = show.stars[show.stars.length - count + i], x = s.x - eye.x, y = s.y - eye.y, z = s.z - eye.z, d = Math.hypot(x, y, z), beat = Math.floor(time * 24), flicker = hash2(beat + i * 13, Math.floor(s.odd * 997)), b = burning(s.age);
      // So bright that it stays a clear point of light many kilometres away
      this.spot.setXYZW(i, x, y, z, Math.max(3.1, d * 0.0085) * (0.82 + 0.36 * flicker) * (0.5 + 0.5 * b));
      this.glow.setXY(i, b * (0.88 + 0.12 * flicker), s.odd + (flicker - 0.5) * 0.05);
    }
    this.stars.count = count; this.stars.visible = count > 0;
    if (count) for (const a of [this.spot, this.glow]) { a.clearUpdateRanges(); a.addUpdateRange(0, count * a.itemSize); a.needsUpdate = true; }
  }
}
