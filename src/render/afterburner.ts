import * as THREE from 'three';
import type { P } from './shape';
import { DITHER, HAZE } from './style';

/** What the air does to every flame: haze, how dark it is around (0 to 1), and whether a heat camera is looking. */
export const FLAME_AIR = { fogNear: { value: 9000 }, fogFar: { value: -75000 }, dark: { value: 0 }, thermal: { value: 0 } };

/** Length of the flame, and of one shock cell, in nozzle radii. */
const LONG = 21, CELL = 2.35, WIDE = 1.3;

const HEAD = `#include <common>
  #include <logdepthbuf_pars_vertex>`;
const PAINT = `#include <common>
  #include <logdepthbuf_pars_fragment>
  uniform float fogNear, fogFar, dark, thermal, power, time;
  ${DITHER}${HAZE}`;

/** The hot gas: every pixel looks through it and adds up the light, so it is right from the side, from behind and from inside. */
const plume = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, side: THREE.BackSide,
  // Light is added, and a little of what is behind is covered, or the flame would vanish against a bright sky.
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  vertexShader: `${HEAD}
    varying vec3 spot, from; varying float far;
    void main() {
      spot = position; from = (inverse(modelViewMatrix) * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      vec4 v = modelViewMatrix * vec4(position, 1.0); far = length(v.xyz);
      gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `${PAINT}
    varying vec3 spot, from; varying float far;
    const int STEPS = 30;
    float swirl(vec3 p) { return sin(p.x * 3.1 + p.z * 1.7) * sin(p.y * 3.7 - p.z * 1.1) + 0.5 * sin(p.z * 3.9 + p.x * 5.3 - p.y * 4.1); }
    vec3 gas(vec3 p) {
      float len = ${LONG.toFixed(1)} * (0.35 + 0.65 * power), x = p.z / len;
      if (x < 0.0 || x > 1.0) return vec3(0.0);
      float n = swirl(vec3(p.xy, p.z - mod(time * 45.0, 628.3185))), cell = p.z / ${CELL} * (1.0 + 0.012 * p.z), t = fract(cell);
      // The edge swells and narrows once in every cell, and frays towards the end.
      float r = length(p.xy) / ((1.0 - 0.42 * x) * (0.95 + 0.1 * sin(t * PI)) * (1.0 + n * 0.12 * x));
      float inside = 1.0 - smoothstep(0.55, 1.05, r), fade = 1.0 - x;
      // Shock diamonds: slanting shock waves cross on the axis and bounce off the edge.
      float d = 1.0 - abs(2.0 * t - 1.0) - r * 0.95, keep = exp(-1.7 * x) * smoothstep(1.0, 0.75, x);
      float diamond = smoothstep(0.0, 0.5, d) * keep, wave = exp(-d * d * 90.0) * inside * keep;
      float heart = exp(-r * r * 5.0) * exp(-p.z * 0.42);
      vec3 body = mix(vec3(1.0, 0.36, 0.1), vec3(0.3, 0.26, 0.85), smoothstep(0.25, 0.95, x + n * 0.05));
      return body * inside * fade * (0.42 + 0.1 * n)
        + vec3(1.0, 0.5, 0.24) * diamond * 2.1
        + vec3(1.0, 0.42, 0.2) * wave * 0.45
        + vec3(1.0, 0.86, 0.8) * heart * 1.7;
    }
    void main() {
      #include <logdepthbuf_fragment>
      vec3 dir = normalize(spot - from);
      // Where the line of sight enters and leaves the round space around the flame
      float a = dot(dir.xy, dir.xy), b = dot(from.xy, dir.xy), c = dot(from.xy, from.xy) - ${(WIDE * WIDE).toFixed(3)}, near = 0.0, end = length(spot - from);
      if (a > 1e-6) { float h = b * b - a * c; if (h < 0.0) discard; near = max(near, (-b - sqrt(h)) / a); }
      if (abs(dir.z) > 1e-5) near = max(near, min(-from.z / dir.z, (${LONG.toFixed(1)} - from.z) / dir.z));
      float pace = max(0.0, end - near) / float(STEPS); vec3 sum = vec3(0.0);
      for (int i = 0; i < STEPS; i++) sum += gas(from + dir * (near + (float(i) + 0.5) * pace));
      sum *= pace * power * mix(1.7, 1.3, dark) * (1.0 + 0.05 * sin(time * 70.0));
      vec3 light = 1.0 - exp(-sum);
      if (thermal > 0.5) light = vec3(max(light.r, max(light.g, light.b)));
      light *= 1.0 - haze(far);
      gl_FragColor = vec4(light, max(light.r, light.b) * mix(0.6, 0.35, dark));
    }`,
});

/** A soft shine around the nozzle. It hardly shows by day and is the brightest thing in the sky at night. */
const shine = (uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({
  uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: `${HEAD}
    varying vec2 at; varying float far;
    void main() {
      at = position.xy; vec4 v = modelViewMatrix * vec4(0.0, 0.0, 0.6, 1.0); far = length(v.xyz);
      v.xy += position.xy * 6.0 * length(modelViewMatrix[0].xyz);
      gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: `${PAINT}
    varying vec2 at; varying float far;
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(at); if (r > 1.0) discard;
      float g = (1.0 - r) * (1.0 - r) * (0.35 + 0.65 * exp(-r * 7.0)) * power * mix(0.1, 0.75, dark) * (1.0 - haze(far)) * (1.0 - thermal);
      gl_FragColor = vec4(vec3(1.0, 0.58, 0.3) * g, 1.0);
    }`,
});

/** Afterburner flames with shock diamonds. Each nozzle is the middle of its rear edge; the gas flows towards +Z. */
export class Afterburner {
  readonly group = new THREE.Group();
  private own = { power: { value: 0 }, time: { value: 0 } };
  private last = 0;
  constructor(nozzles: P[], /** Inner radius of the nozzle at its rear edge. */ radius: number) {
    const uniforms = { ...FLAME_AIR, ...this.own }, hull = new THREE.CylinderGeometry(WIDE * 1.03, WIDE * 1.03, LONG, 20).rotateX(Math.PI / 2).translate(0, 0, LONG / 2), gas = plume(uniforms), glow = shine(uniforms);
    for (const p of nozzles) {
      const flame = new THREE.Mesh(hull, gas), halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glow);
      halo.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 9);
      halo.renderOrder = 1; flame.renderOrder = 2;
      for (const m of [flame, halo]) { m.position.set(...p); m.scale.setScalar(radius); this.group.add(m); }
    }
    this.group.visible = false;
  }
  /** Nothing burns behind these nozzles, in the order in which they were given. */
  quench(out: boolean[]) { this.group.children.forEach((m, i) => { m.visible = !out[i >> 1]; }); }
  /** It lights with a quick surge and dies away, instead of switching on and off. */
  update(burning: boolean, time: number) {
    const dt = Math.min(0.1, Math.max(0, time - this.last)), p = this.own.power;
    this.last = time;
    p.value = burning ? Math.min(1, p.value + dt * 3) : Math.max(0, p.value - dt * 5);
    this.own.time.value = time % 1000;
    this.group.visible = p.value > 0;
  }
}
