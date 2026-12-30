import * as THREE from 'three';
import { heightSample } from '../sim/terrain';
import { Leisure } from './leisure';

const SIDE = 1281, CELL = 156.25, HALF = 640;
/** Metres after which the pattern of clouds repeats. */
export const SPAN = 96000;
const flat = (v: number) => { const t = new THREE.DataTexture(new Uint8Array([v]), 1, 1, THREE.RedFormat); t.needsUpdate = true; return t; };

/** Shared by everything the sun shines on. */
export const LIGHT = {
  sunEye: { value: new THREE.Vector3() },
  /** Height up to which each place lies in the shadow of the mountains. */
  sunHills: { value: flat(0) as THREE.DataTexture }, sunHilly: { value: 0 },
  /** How thick the clouds are above each place, and where the wind has moved them. */
  sunClouds: { value: flat(0) as THREE.DataTexture }, sunDrift: { value: new THREE.Vector2() },
  /** Sideways metres per metre of height towards the sun, height of the clouds, strength of their shadows. */
  sunSlant: { value: new THREE.Vector4() },
  /** Middle and reach of the fine shadows close to you. */
  sunSpot: { value: new THREE.Vector4() },
};
export const SUNLIGHT = /* glsl */`
  uniform vec3 sunEye; uniform sampler2D sunHills, sunClouds; uniform float sunHilly; uniform vec2 sunDrift; uniform vec4 sunSlant, sunSpot;
  float sunShade(vec3 rel) {
    vec3 p = rel + sunEye;
    float s = 1.0;
    if (sunHilly > 0.0) s = smoothstep(-30.0, 30.0, p.y - texture2D(sunHills, (p.xz / ${CELL} + ${HALF}.5) / ${SIDE}.0).r);
    float under = sunSlant.z - p.y;
    if (sunSlant.w > 0.0) s *= 1.0 - sunSlant.w * smoothstep(0.0, 150.0, under) * texture2D(sunClouds, (p.xz + sunSlant.xy * under - sunDrift) / ${SPAN}.0).r;
    return s;
  }`;

/** Add the shadows of mountains and clouds to a material that the sun lights. */
export function sunlit(s: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) {
  Object.assign(s.uniforms, LIGHT);
  s.vertexShader = `varying vec3 vSunRel;\n${s.vertexShader}`.replace('#include <project_vertex>', `#include <project_vertex>
    { vec4 at = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        at = instanceMatrix * at;
      #endif
      vSunRel = (modelMatrix * at).xyz; }`);
  const info = 'getDirectionalLightInfo( directionalLight, directLight );', near = /directLight\.color \*= (\( directLight\.visible && receiveShadow \) \? getShadow\([^;]*?) : 1\.0;/;
  const chunk = THREE.ShaderChunk.lights_fragment_begin, at = chunk.indexOf(info), head = chunk.slice(0, at), tail = chunk.slice(at);
  s.fragmentShader = `varying vec3 vSunRel;\n${SUNLIGHT}\n${s.fragmentShader}`.replace('#include <lights_fragment_begin>',
    () => head + tail.replace(info, `${info}\n directLight.color *= sunShade(vSunRel);`)
      // The fine shadows fade out at the edge of their area instead of ending at a line.
      .replace(near, (_, q) => `float fineShadow = ${q} : 1.0; directLight.color *= mix(fineShadow, 1.0, smoothstep(0.7, 0.95, length(vSunRel - sunSpot.xyz) / max(sunSpot.w, 1.0)));`));
}
/** Everything drawn with sunlight gets these shadows without having to ask. */
export function installSunlight() { THREE.MeshLambertMaterial.prototype.onBeforeCompile = sunlit; }

/**
 * For each point of the height grid: up to which height it lies in shadow. It walks away from the sun,
 * so that every point only has to look at its neighbour on the sunny side.
 */
export function hillShadow(sun: { x: number; y: number; z: number }, height: (x: number, z: number) => number = heightSample, side = SIDE) {
  const half = (side - 1) / 2, h = new Float32Array(side * side), top = new Float32Array(side * side).fill(-1000);
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) h[j * side + i] = height((i - half) * CELL, (j - half) * CELL);
  const across = Math.abs(sun.x) >= Math.abs(sun.z), main = across ? sun.x : sun.z, other = across ? sun.z : sun.x;
  if (Math.abs(main) < 1e-3) return top;
  const step = Math.sign(main), lean = other / Math.abs(main), fall = CELL * sun.y / Math.abs(main), at = (m: number, o: number) => across ? o * side + m : m * side + o;
  for (let n = 1; n < side; n++) {
    const m = step > 0 ? side - 1 - n : n, next = m + step;
    for (let o = 0; o < side; o++) {
      const q = Math.min(side - 1.001, Math.max(0, o + lean)), a = Math.floor(q), f = q - a, p = at(next, a), r = at(next, a + 1);
      top[at(m, o)] = Math.max(h[p], top[p]) * (1 - f) + Math.max(h[r], top[r]) * f - fall;
    }
  }
  return top;
}
let made = '';
/** Work out the shadows of the mountains, once for each region and position of the sun. */
export function shadeHills(key: string, sun: THREE.Vector3 | null) {
  LIGHT.sunHilly.value = sun ? 1 : 0;
  if (!sun || key === made) return;
  made = key;
  const top = hillShadow(sun), data = new Uint16Array(top.length);
  // A little lower than the hill itself, or gentle slopes would darken themselves.
  for (let i = 0; i < top.length; i++) data[i] = THREE.DataUtils.toHalfFloat(Math.max(-1000, top[i] - 30));
  LIGHT.sunHills.value.dispose();
  const t = LIGHT.sunHills.value = new THREE.DataTexture(data, SIDE, SIDE, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
}

const MAP = 4096;
/** The sun's own camera: shadows of trees, houses and aircraft around you. */
export class NearShadows {
  private high = false;
  private leisure = new Leisure(5, 5);
  /** Off for as long as the computer cannot keep up. */
  get on() { return this.allowed && this.leisure.full; }
  /** The player wants them. Without them there is more time for everything else. */
  allowed = true;
  constructor(private sun: THREE.DirectionalLight, private renderer: THREE.WebGLRenderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    sun.castShadow = true;
    sun.shadow.mapSize.set(MAP, MAP);
  }
  /** Follow the eye. The area moves in whole shadow pixels, so that resting shadows do not crawl. */
  update(eye: THREE.Vector3, ahead: THREE.Vector3, dir: THREE.Vector3, ground: number, wanted: boolean, dt: number) {
    const up = Math.max(0, eye.y - ground), near = wanted && up < 2600;
    // A computer that cannot keep up drops only these shadows, until it can. Where there are none, its speed says nothing about them.
    if (near && document.visibilityState === 'visible') this.leisure.step(dt);
    const draw = near && this.on;
    this.renderer.shadowMap.autoUpdate = draw;
    LIGHT.sunSpot.value.w = 0;
    if (!draw) return;
    this.high = up > (this.high ? 850 : 1000);
    // On the ground you look at your own jet, so there the shadows are finest.
    const parked = up < 25, reach = parked ? 350 : this.high ? 3000 : 1800, pixel = reach * 2 / MAP;
    const level = new THREE.Vector3(ahead.x, 0, ahead.z), mid = eye.clone().addScaledVector(level, reach * (parked ? 0.3 : 0.8) * Math.min(1, level.length() * 2) / Math.max(0.01, level.length()));
    mid.y = ground;
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), over = new THREE.Vector3().crossVectors(dir, right);
    for (const axis of [right, over]) { const d = mid.dot(axis); mid.addScaledVector(axis, Math.round(d / pixel) * pixel - d); }
    mid.sub(eye);
    this.sun.target.position.copy(mid); this.sun.position.copy(mid).addScaledVector(dir, 4000);
    this.sun.target.updateMatrixWorld();
    const c = this.sun.shadow.camera;
    // A margin of a few shadow pixels, in metres: less gives stripes, more cuts off thin wings.
    this.sun.shadow.normalBias = pixel * 1.4; this.sun.shadow.bias = -pixel * 2.4 / 7000;
    if (c.right !== reach) { c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 500; c.far = 7500; c.updateProjectionMatrix(); }
    LIGHT.sunSpot.value.set(mid.x, mid.y, mid.z, reach);
  }
}
/** Let everything in here throw shadows, and catch them. Aircraft only throw them: on their thin wings the fine shadows would show as stripes. */
export function solid<T extends THREE.Object3D>(o: T, casts = true, catches = true): T { o.traverse(c => { const m = (c as THREE.Mesh).material; if (m instanceof THREE.MeshLambertMaterial || m instanceof THREE.MeshStandardMaterial) { c.castShadow = casts; c.receiveShadow = catches; } }); return o; }
