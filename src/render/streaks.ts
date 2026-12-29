import * as THREE from 'three';
import { LONG, type Missile, ROCKETS } from '../sim/weapons';
import type { Effects } from './arms';
import type { Fire, Put } from './fire';
import { DITHER, HAZE } from './style';

const MOST = 4000;
/** What a motor leaves behind. Half the width in metres is `start` at the nozzle and `grow` a second wider at first, slower the larger `calm` is. `solid`: how dense. `flame`: its length and half its width; `back`: from the middle of the missile to the nozzle. */
export interface Smoke { start: number; grow: number; calm: number; solid: number; flame: [number, number]; back: number; /** Size of the cloud it leaves where it was fired from the ground, 1 for a large missile. */ cloud?: number }
/** Measured on launch photos, with the aircraft or the missile itself as the ruler. */
export const SMOKE = {
  /** 70 mm rocket from an F-16 and an A-10: half a metre wide, then 2 m. */
  rocket: { start: 0.3, grow: 1.2, calm: 0.3, solid: 0.8, flame: [1.5, 0.4], back: 0.8 },
  /** AIM-9 from an F-16: a long thin flame and hardly any smoke. */
  sidewinder: { start: 0.2, grow: 0.5, calm: 0.4, solid: 0.35, flame: [4.5, 0.3], back: 1.5 },
  /** Stinger from a vehicle: white and dense, half a metre wide at the missile and more than 2 m at the launcher. */
  stinger: { start: 0.3, grow: 1.8, calm: 0.6, solid: 0.8, flame: [1.5, 0.35], back: 1.4, cloud: 0.45 },
  /** AGM-65 from an A-10: a haze a little more than a metre wide. */
  maverick: { start: 0.4, grow: 0.9, calm: 0.7, solid: 0.4, flame: [2.8, 0.45], back: 1.3 },
  /** AGM-88 from an F-16: a flame longer than the missile, and little smoke. */
  harm: { start: 0.3, grow: 0.8, calm: 0.4, solid: 0.35, flame: [5.5, 0.5], back: 2.1 },
  /** Meteor from a Gripen E: a white cloud, 3 m wide at the jet and 8 m a little further back. */
  meteor: { start: 1.3, grow: 14, calm: 4, solid: 0.9, flame: [7, 0.7], back: 1.9 },
  /** AMRAAM from a Norwegian launcher: a long flame and a thin brownish trail. */
  amraam: { start: 0.4, grow: 1.4, calm: 0.5, solid: 0.45, flame: [6, 0.5], back: 1.8 },
  /** Ukrainian air defence missile: a flame twice as long as itself, and a broad cloud. */
  sam: { start: 1.6, grow: 6, calm: 0.9, solid: 0.8, flame: [12, 1.6], back: 2.8 },
} as const satisfies Record<string, Smoke>;
/** Smoke of what you, your friends and your air defence fire. */
export const smokeOf = (m: Pick<Missile, 'kind' | 'post'>): Smoke => m.post ? SMOKE.amraam : m.kind === 'ffar' ? SMOKE.rocket : m.kind === 'rdr' ? SMOKE.meteor : m.kind === 'ag' ? SMOKE.maverick : m.kind === 'arm' ? SMOKE.harm : SMOKE.sidewinder;
/** Smoke of what is fired at you. `heat`: the usual missiles of the mission are heat seekers. The heavy long-range one has a motor of the Meteor's size. */
export const smokeAtYou = (m: Pick<Missile, 'own'>, heat: boolean): Smoke => m.own?.by ? m.own.by === LONG ? SMOKE.meteor : SMOKE.amraam : m.own?.heat ?? heat ? SMOKE.stinger : SMOKE.sam;
/** Half the width of the smoke in metres, `age` seconds after it was left. */
export const spread = (age: number, s: Smoke = SMOKE.rocket) => s.start + s.grow * age / (1 + age * s.calm);
/** How solid it is: it needs a moment to form, and thins out at the end. */
export const solid = (age: number, s: Smoke = SMOKE.rocket, life: number = ROCKETS.smoke) => Math.min(1, 0.35 + age * 3) * Math.min(1, Math.max(0, life - age) / 2) * s.solid;
/** Once the motor is out: a thin haze, just enough to find the missile by. */
const HAZE_LEFT: Smoke = { start: 0.2, grow: 0.3, calm: 0.3, solid: 0.3, flame: [0, 0], back: 0 };
/** The same behind a missile from the ground, which you have to find in time. */
const HAZE_LAUNCHED: Smoke = { start: 0.8, grow: 1.2, calm: 0.3, solid: 0.75, flame: [0, 0], back: 0 };

/** The smoke of rockets and missiles: soft bands that face the camera and are as wide as the smoke really is. Puffs would take a thousand for each rocket. */
export class Streaks {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private place = new THREE.BufferAttribute(new Float32Array(MOST * 18), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** Across from -1 to 1, metres along, how solid, and how many metres it passes beside you. */
  private look = new THREE.BufferAttribute(new Float32Array(MOST * 24), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  private n = 0;
  constructor(/** Light and haze, shared with the other smoke. */ uniforms: Fire['uniforms']) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.place); g.setAttribute('look', this.look);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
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
          float d = length(rel), n = texture2D(grain, vec2(vLook.y / 41.0, vLook.x * 0.11 + vLook.y / 170.0)).r, m = texture2D(grain, vec2(vLook.y / 13.0, vLook.x * 0.3)).r, k = n * 0.6 + m * 0.4;
          // From afar the folds are finer than a pixel.
          k = mix(k, 0.5, smoothstep(150.0, 700.0, d));
          // Smoke right in front of the canopy would hide everything, so it opens up there.
          float a = smoothstep(1.0, 0.25, abs(vLook.x) + (k - 0.5) * 0.9) * (0.65 + 0.7 * (k - 0.5) + 0.35) * vLook.z * smoothstep(3.0, 30.0, d);
          // Looking along it you see next to nothing of it, or a stream of rockets would hide what you aim at.
          a *= mix(0.1, 1.0, smoothstep(0.012, 0.085, vLook.w / d));
          // The camera sees heat, and that passes through thin smoke.
          if (thermal > 0.5) a *= 0.06;
          if (a < 0.01) discard;
          float lit = clamp(0.6 + 0.25 * sun.y + (k - 0.5) * 0.9, 0.0, 1.0);
          vec3 c = mix(vec3(0.55, 0.57, 0.6), vec3(0.95, 0.94, 0.92), lit) * warm * shade;
          c = mix(c, fog, haze(d));
          if (thermal > 0.5) c = vec3(0.42);
          gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));
        }`,
    }));
    this.mesh.frustumCulled = false;
  }
  begin() { this.n = 0; }
  rocket(r: Effects['rockets'][number], eye: THREE.Vector3, time: number, put: Put) {
    const last = r.trail.at(-1), all: Effects['rockets'][number]['trail'] = r.lit && last ? [...r.trail, { pos: r.pos, age: 0, life: last.life, far: (last.far ?? 0) + Math.hypot(r.pos.x - last.pos.x, r.pos.y - last.pos.y, r.pos.z - last.pos.z) }] : r.trail;
    // Wide smoke has larger billows. Seen along its length, small ones would look like stripes across it.
    // A trail from the ground is kept a few pixels wide, however far away it is.
    const least = r.from ? 0.0038 : 0.0014, left = r.from ? HAZE_LAUNCHED : HAZE_LEFT;
    const billow = 1 / Math.max(1, spread(1, r.smoke) / 1.4);
    for (let i = 1; i < all.length; i++) {
      const p = all[i - 1], q = all[i], x = p.pos.x - eye.x, y = p.pos.y - eye.y, z = p.pos.z - eye.z, X = q.pos.x - p.pos.x, Y = q.pos.y - p.pos.y, Z = q.pos.z - p.pos.z;
      const sx = y * Z - z * Y, sy = z * X - x * Z, sz = x * Y - y * X, l = Math.hypot(sx, sy, sz) || 1, long = Math.hypot(X, Y, Z) || 1, near = -(x * X + y * Y + z * Z) / (X * X + Y * Y + Z * Z || 1);
      // Parted where you pass it, because far smoke is kept a little wider than it is.
      const cuts = near > 0 && near < 1 ? [0, near, 1] : [0, 1];
      const ends = cuts.map(k => { const a = x + X * k, b = y + Y * k, c = z + Z * k, d = Math.hypot(a, b, c) || 1, age = p.age + (q.age - p.age) * k, from = k < 1 ? p : q, by = from.faint ? left : r.smoke, w = Math.max(spread(age, by), d * least) / l; return { a, b, c, w, far: (p.far ?? 0) + ((q.far ?? 0) - (p.far ?? 0)) * k, s: solid(age, by, from.life) }; });
      for (let e = 1; e < ends.length && this.n < MOST; e++) {
        let o = this.n * 18, u = this.n++ * 24;
        for (const [v, side] of [[ends[e - 1], 1], [ends[e - 1], -1], [ends[e], -1], [ends[e - 1], 1], [ends[e], -1], [ends[e], 1]] as const) {
          (this.place.array as Float32Array).set([v.a + sx * v.w * side, v.b + sy * v.w * side, v.c + sz * v.w * side], o);
          (this.look.array as Float32Array).set([side, v.far * billow, v.s, r.yours ? l / long : 1e6], u);
          o += 3; u += 4;
        }
      }
    }
    if (!r.lit) return;
    // The flame: white-hot at the nozzle, yellow at its tip, and still a point of light from afar
    const x = r.pos.x - eye.x, y = r.pos.y - eye.y, z = r.pos.z - eye.z, v = Math.hypot(r.vel.x, r.vel.y, r.vel.z) || 1, far = Math.hypot(x, y, z);
    const { flame: [long, wide], back } = r.smoke, n = Math.min(10, Math.max(3, Math.ceil(long / wide / 1.2)));
    for (let k = 0; k < n; k++) {
      const t = k / (n - 1), at = back + long * t * (0.9 + 0.1 * Math.sin(time * 47 + k));
      put(x - r.vel.x / v * at, y - r.vel.y / v * at, z - r.vel.z / v * at, Math.max(wide * (1 - t * 0.45), far * 0.0035 * (1 - t * 0.6)), 1.75 - t * 0.85, 1 - t * 0.4, (k * 0.31 + time * 3) % 1, 1);
    }
  }
  end() {
    const { n, mesh } = this;
    if (n) for (const a of [this.place, this.look]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 6 * a.itemSize); a.needsUpdate = true; }
    mesh.geometry.setDrawRange(0, n * 6);
    mesh.visible = n > 0;
  }
}
