import * as THREE from 'three';
import { hash2 } from '../sim/terrain';
import { DITHER, HAZE } from './style';

type V = { x: number; y: number; z: number };
/** One boat: `ahead` is where its bow points, `grow` how much larger than life it is drawn. */
export interface Runner { key: string; pos: V; ahead: { x: number; z: number }; still: boolean; grow: number }
/** White water left at one place: where, which way is right, when, how much of it, and how much larger than life. */
interface Left { x: number; z: number; rx: number; rz: number; at: number; much: number; grow: number }

export const WAKE = {
  /** Seconds until the last foam is gone, metres between two marks, and metres from the middle of the boat to its stern. */
  life: 13, step: 2.5, stern: 2.5,
  /** Metres a second at which it throws up the most. */
  full: 22,
  /** A larger jump than this in metres is a new boat, not a moving one. */
  jump: 80,
};
const MOST = 2400, DROPS = 150, ALL = DROPS * 16, G = 9.81;
/** Half the width of all the white water in metres, `age` seconds after the boat went by: its two bow waves run outwards. */
export const reach = (age: number) => 2.6 + 2.1 * age;

/**
 * The water behind fast boats. Foam stays where the boat left it, so a turn leaves a curve; there it spreads and falls apart into small triangles,
 * like the white caps of the sea around it.
 */
export class Wakes {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private trails = new Map<string, Left[]>();
  private now = 0;
  private place = new THREE.BufferAttribute(new Float32Array(MOST * 6), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** To the right, one metre long. */
  private side = new THREE.BufferAttribute(new Float32Array(MOST * 4), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** Metres across, age, how much, how much larger than life. */
  private look = new THREE.BufferAttribute(new Float32Array(MOST * 8), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** The most that anything is enlarged; the target camera shows things nearer to their real size. */
  readonly most = { value: 100 };
  /** Water in the air: small triangles that fly up behind the jet and off the bow, and fall back. */
  readonly drops: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private from = new THREE.BufferAttribute(new Float32Array(ALL * 9), 3).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** From there to the drop, and how much larger than life. */
  private flown = new THREE.BufferAttribute(new Float32Array(ALL * 12), 4).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  /** From the drop to this corner, as you see it. */
  private corner = new THREE.BufferAttribute(new Float32Array(ALL * 6), 2).setUsage(THREE.DynamicDrawUsage) as THREE.BufferAttribute;
  constructor(/** Light, haze and place, shared with the sea. */ sea: Record<string, THREE.IUniform>) {
    const g = new THREE.BufferGeometry(), index: number[] = [];
    for (let i = 0; i < MOST - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setAttribute('position', this.place); g.setAttribute('side', this.side); g.setAttribute('look', this.look); g.setIndex(index); g.setDrawRange(0, 0);
    const { eye, fog, foam, fogNear, fogFar } = sea;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { eye, fog, foam, fogNear, fogFar, most: this.most }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }));
    const d = new THREE.BufferGeometry();
    d.setAttribute('position', this.from); d.setAttribute('flown', this.flown); d.setAttribute('corner', this.corner); d.setDrawRange(0, 0);
    this.drops = new THREE.Mesh(d, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { fog, foam, fogNear, fogFar, most: this.most }, vertexShader: DROP_VERTEX, fragmentShader: DROP_FRAGMENT }));
    this.mesh.frustumCulled = this.drops.frustumCulled = false; this.mesh.renderOrder = -4;
  }
  /** The marks of one boat, oldest first. */
  trail(key: string): readonly Readonly<Left>[] { return this.trails.get(key) ?? []; }

  update(boats: readonly Runner[], eye: V, time: number) {
    // Another flight, or a jump in time
    if (time < this.now || time - this.now > 5) this.trails.clear();
    this.now = time;
    for (const b of boats) this.follow(b, time);
    for (const [key, t] of this.trails) {
      let old = 0; while (old < t.length && time - t[old].at > WAKE.life) old++;
      t.splice(0, old); if (!t.length) this.trails.delete(key);
    }
    this.lay(eye, time);
    this.spray(boats, eye, time);
  }
  private follow(b: Runner, time: number) {
    const l = Math.hypot(b.ahead.x, b.ahead.z) || 1, ax = b.ahead.x / l, az = b.ahead.z / l, back = WAKE.stern * b.grow;
    const here: Left = { x: b.pos.x - ax * back, z: b.pos.z - az * back, rx: -az, rz: ax, at: time, much: 0, grow: b.grow };
    let t = this.trails.get(b.key), last = t?.at(-1);
    if (last && Math.hypot(here.x - last.x, here.z - last.z) > WAKE.jump) t = last = undefined;
    if (!t) {
      if (b.still) { this.trails.delete(b.key); return; }
      // It was under way before you saw it: a straight trail behind it.
      this.trails.set(b.key, t = []);
      for (let age = WAKE.life; age > 0; age -= WAKE.step / WAKE.full) t.push({ ...here, x: here.x - ax * WAKE.full * age, z: here.z - az * WAKE.full * age, at: time - age, much: 1 });
      t.push({ ...here, much: 1 });
      return;
    }
    if (!last || time <= last.at) return;
    // The last mark moves with the stern until it is far enough from the one before.
    const fixed = t.at(-2), from = fixed ?? last, gone = Math.hypot(here.x - from.x, here.z - from.z);
    const speed = gone / (time - from.at);
    here.much = b.still ? 0 : Math.min(1, speed / WAKE.full);
    if (fixed && Math.hypot(last.x - fixed.x, last.z - fixed.z) < WAKE.step && time - fixed.at < 0.5) t[t.length - 1] = here; else t.push(here);
  }
  /** Each drop follows from the time alone. It starts where the boat was then, so in a turn the spray bends as well. */
  private spray(boats: readonly Runner[], eye: V, time: number) {
    const p = this.from.array, o = this.flown.array, c = this.corner.array;
    let n = 0;
    boats.forEach((b, k) => {
      const t = this.trails.get(b.key);
      if (!t || b.still) return;
      for (let i = 0; i < DROPS && n < ALL; i++) {
        const jet = i % 5 < 3, life = 0.55 + 0.6 * hash2(i * 7 + k * 911, 3), turn = time / life + hash2(i * 7 + k * 911, 5), round = Math.floor(turn) % 9973, age = (turn % 1) * life;
        const rnd = (q: number) => hash2(i * 13 + k * 911, round * 17 + q);
        let j = t.length - 1; while (j > 0 && t[j].at > time - age) j--;
        const m = t[j], next = t[Math.min(j + 1, t.length - 1)], f = next.at > m.at ? Math.min(1, Math.max(0, (time - age - m.at) / (next.at - m.at))) : 0;
        if (rnd(1) > next.much) continue;
        const side = i % 2 ? 1 : -1, ax = m.rz, az = -m.rx, size = (jet ? 0.13 : 0.1) + 0.2 * rnd(2);
        // As high as it can go and still be back in the water in time
        const up = G / 2 * life * (0.85 + 0.15 * rnd(3)), out = jet ? (rnd(4) - 0.5) * 2.4 * age : side * (0.8 + (1.6 + 2 * rnd(4)) * age), on = (jet ? 0 : 1 + 3.5 * rnd(5)) + age * (2 + 4 * rnd(6));
        const x = m.x + (next.x - m.x) * f - eye.x, z = m.z + (next.z - m.z) * f - eye.z, y = Math.max(0.05, up * age - G / 2 * age * age), spin = rnd(7) * 6.28 + age * 5;
        for (let e = 0; e < 3; e++) {
          const v = n * 3 + e, a = spin + e * 2.1 + rnd(8 + e) * 0.7;
          p[v * 3] = x; p[v * 3 + 1] = 0.25 - eye.y; p[v * 3 + 2] = z;
          o[v * 4] = m.rx * out + ax * on; o[v * 4 + 1] = y; o[v * 4 + 2] = m.rz * out + az * on; o[v * 4 + 3] = m.grow;
          c[v * 2] = Math.cos(a) * size; c[v * 2 + 1] = Math.sin(a) * size;
        }
        n++;
      }
    });
    this.drops.geometry.setDrawRange(0, n * 3);
    if (n) for (const a of [this.from, this.flown, this.corner]) a.needsUpdate = true;
  }
  private lay(eye: V, time: number) {
    const p = this.place.array, s = this.side.array, k = this.look.array;
    let n = 0;
    const put = (m: Left, much: number, wide: number) => {
      for (const e of [-1, 1]) {
        const i = n * 2 + (e > 0 ? 1 : 0);
        p[i * 3] = m.x - eye.x; p[i * 3 + 1] = 0.25 - eye.y; p[i * 3 + 2] = m.z - eye.z;
        s[i * 2] = m.rx; s[i * 2 + 1] = m.rz;
        k[i * 4] = e * wide; k[i * 4 + 1] = time - m.at; k[i * 4 + 2] = much; k[i * 4 + 3] = m.grow;
      }
      n++;
    };
    for (const t of this.trails.values()) {
      if (t.length < 2 || n + t.length + 2 > MOST) continue;
      // Bands without any width join one trail to the next.
      put(t[0], 0, 0);
      for (const m of t) put(m, m.much, reach(time - m.at));
      put(t[t.length - 1], 0, 0);
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, n - 1) * 6);
    if (n) for (const a of [this.place, this.side, this.look]) a.needsUpdate = true;
  }
}

const VERTEX = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec2 side; attribute vec4 look; uniform float most; varying vec3 rel; varying vec2 vSide; varying vec3 vLook;
  void main() {
    float grow = min(look.w, most);
    rel = position + vec3(side.x, 0.0, side.y) * look.x * grow; vSide = side / grow; vLook = look.xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(rel, 1.0);
    #include <logdepthbuf_vertex>
  }`;

const FRAGMENT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 rel; varying vec2 vSide; varying vec3 vLook;
  uniform vec3 eye, fog, foam; uniform float fogNear, fogFar;
  ${DITHER}${HAZE}
  float cell(vec2 p) { p = mod(p, 1021.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + 1.0), f.x), f.y); }
  // How much of the water is white, so many metres from the middle of the trail.
  float white(float across, float age, vec2 p) {
    float a = abs(across), rag = soft(p / 4.5), wide = 1.2 + 0.75 * sqrt(age);
    // Churned water from the jet, which lasts, and the two bow waves, which run outwards and are soon gone
    float churn = (1.0 - smoothstep(0.45, 1.0, a / (wide * (0.75 + 0.5 * rag)))) * pow(max(0.0, 1.0 - age / ${WAKE.life}.0), 1.4);
    float wave = (1.0 - smoothstep(0.2, 1.0, abs(a - 1.5 - 1.7 * age) / (0.7 + 0.3 * age))) * exp(-age / 2.0) * smoothstep(0.15, 0.6, rag + 0.35 * exp(-age));
    return max(churn, 0.85 * wave);
  }
  void main() {
    #include <logdepthbuf_fragment>
    vec2 p = rel.xz + eye.xz, px = dFdx(rel.xz), py = dFdy(rel.xz);
    float along = max(length(px), length(py)), fine = smoothstep(0.35, 0.9, along * 0.7), w = 0.0;
    if (fine < 1.0) {
      // Whole small triangles, as in the sea's own foam
      vec2 q = p / 0.9, i = floor(q + (q.x + q.y) * 0.366025), a = i - (i.x + i.y) * 0.211325, f = q - a; float o = step(f.y, f.x);
      vec2 bit = (a + (mix(vec2(-0.211325, 0.788675), vec2(0.788675, -0.211325), o) + 0.57735) / 3.0) * 0.9;
      w += step(cell(i * 2.0 + o) + 0.02, 1.25 * white(vLook.x + dot(bit - p, vSide), vLook.y, bit)) * (1.0 - fine);
    }
    if (fine > 0.0) w += min(1.0, 1.35 * white(vLook.x, vLook.y, p)) * fine;
    w *= 0.88 * vLook.z;
    if (w < 0.01) discard;
    gl_FragColor = vec4(mix(foam, fog, haze(length(rel))), w);
  }`;

const DROP_VERTEX = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec4 flown; attribute vec2 corner; uniform float most; varying float far;
  void main() {
    float grow = min(flown.w, most);
    vec4 at = viewMatrix * vec4(position + flown.xyz * grow, 1.0); at.xy += corner * grow; far = length(at.xyz);
    gl_Position = projectionMatrix * at;
    #include <logdepthbuf_vertex>
  }`;
const DROP_FRAGMENT = /* glsl */`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying float far; uniform vec3 fog, foam; uniform float fogNear, fogFar;
  ${DITHER}${HAZE}
  void main() {
    #include <logdepthbuf_fragment>
    gl_FragColor = vec4(mix(foam, fog, haze(far)), 1.0);
  }`;
