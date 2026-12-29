import * as THREE from 'three';
import { type Sky, CLOUD, cloudBase, cloudTop } from '../sim/skies';
import { hash2, region } from '../sim/terrain';
import { LIGHT, SPAN } from './light';
import { DITHER, HAZE, srgb } from './style';

/** One round part of a cloud: x, height above the base, z, radius, and a number for variety. */
export type Puff = [number, number, number, number, number];
export interface Cloud { x: number; z: number; r: number; puffs: Puff[] }
/** Above every peak of the region, so no cloud cuts into a mountain. */
const BASE = { carpathians: 2500, lofoten: 1750, gotland: 1500, odesa: 1900, baltic: 1500, lapland: 1700, border: 1750 };
/** Fair-weather clouds: share of places taken, lit and shaded colour, strength of the shadows. */
const FAIR: Record<Exclude<Sky, 'cloud'>, { share: number; lit: number; shade: number; dark: number }> = {
  evening: { share: 0.34, lit: 0xffdfbd, shade: 0x9088a0, dark: 0.5 }, day: { share: 0.3, lit: 0xffffff, shade: 0x9fb1c6, dark: 0.5 }, night: { share: 0.3, lit: 0x35425a, shade: 0x161e2e, dark: 0.35 },
};
const wrap = (v: number) => v - SPAN * Math.round(v / SPAN);

/** Loose groups of clouds with clear sky between them. The pattern repeats after SPAN metres. */
export function layOut(share: number): Cloud[] {
  const out: Cloud[] = [], n = 40, room = SPAN / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    // Whole areas of the sky are fuller or emptier than others.
    const area = hash2((i >> 2) + 31, (j >> 2) + 57), v = hash2(i * 13 + 5, j * 17 + 3);
    if (v > share * (0.35 + area * 1.3)) continue;
    const r = 330 + hash2(i + 71, j + 9) ** 2 * 900, x = (i + 0.2 + hash2(i, j + 99) * 0.6) * room, z = (j + 0.2 + hash2(i + 99, j) * 0.6) * room, puffs: Puff[] = [], count = Math.round(7 + r / 110);
    for (let k = 0; k < count; k++) {
      const s = i * 4096 + j * 64 + k, a = k * 2.4 + hash2(s, 1) * 0.9, d = Math.sqrt((k + 0.3) / count), size = r * (0.62 - d * 0.28) * (0.8 + hash2(s, 2) * 0.4);
      puffs.push([Math.sin(a) * d * r, size * 0.45 + (1 - d * d) * r * 0.42 * hash2(s, 3), Math.cos(a) * d * r * 0.8, size, hash2(s, 4)]);
    }
    out.push({ x, z, r, puffs });
  }
  return out;
}
/** Seen from the sun: how thick the clouds are above each square, for their shadows on the ground. */
export function shadowMap(clouds: Cloud[], side = 1024) {
  const sum = new Float32Array(side * side), k = side / SPAN;
  for (const c of clouds) for (const [x, , z, r] of c.puffs) {
    const u = (c.x + x) * k - 0.5, v = (c.z + z) * k - 0.5, w = r * k;
    for (let j = Math.ceil(v - w); j <= v + w; j++) for (let i = Math.ceil(u - w); i <= u + w; i++) {
      const d = Math.hypot(i - u, j - v) / w;
      if (d < 1) sum[(j + side) % side * side + (i + side) % side] += (1 - d * d) * 1.3;
    }
  }
  return Uint8Array.from(sum, v => 255 * (1 - Math.exp(-v * 1.6)));
}
/** Soft repeating noise, for ragged edges. */
export function grain(side = 128) {
  const out = new Uint8Array(side * side), at = (x: number, y: number, n: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), h = (a: number, b: number) => hash2((a + n) % n + n * 7, (b + n) % n); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) { let s = 0, w = 0.5; for (const n of [4, 8, 16, 32]) { s += w * at(i / side * n, j / side * n, n); w /= 2; } out[j * side + i] = 255 * s / 0.9375; }
  const t = new THREE.DataTexture(out, side, side, THREE.RedFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const REACH = SPAN / 2, WIND = 8;
/** All clouds: single ones in fair weather, one closed layer with soft bulges under low cloud. */
export class Clouds {
  readonly group = new THREE.Group();
  readonly uniforms = { fogNear: { value: 0 }, fogFar: { value: 1 }, fog: { value: new THREE.Vector3() }, eye: { value: new THREE.Vector3() }, light: { value: new THREE.Vector3() }, dark: { value: new THREE.Vector3() }, time: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, grain: { value: grain() }, floorAt: { value: 0 }, /** Metres between the hollows and tops of the closed layer, seen from above. 0 draws it flat, which is quicker. */ relief: { value: 0 }, reach: { value: REACH } };
  private sheets = new THREE.Group();
  private puffs: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private place: THREE.InstancedBufferAttribute;
  private odd: THREE.InstancedBufferAttribute;
  private clouds: Cloud[] = [];
  private kind = '';
  /** Heights between which there are clouds. */
  band: [number, number] = [0, 0];
  private sorted = { at: new THREE.Vector3(1e9, 0, 0), n: 0, dir: new THREE.Vector3() };
  constructor() {
    const head = `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 eye, fog, light, dark, sun; uniform float fogNear, fogFar, time, floorAt, reach; uniform sampler2D grain;
      ${DITHER}${HAZE}`;
    const sheet = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: this.uniforms,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 rel; void main() { vec4 w = modelMatrix * vec4(position, 1.0); rel = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${head}
        varying vec3 rel; uniform float relief;
        float at(vec2 p, float lod) { return smoothstep(0.24, 0.74, textureLod(grain, p / 9000.0, lod).r * 0.62 + textureLod(grain, p / 2300.0 + 0.3, lod + 2.0).r * 0.28 + textureLod(grain, p / 640.0 + 0.7, lod + 3.8).r * 0.1); }
        float bulge(vec2 p, float d) { return texture2D(grain, p / 21000.0).r * 0.55 + texture2D(grain, p / 5200.0 + 0.3).r * 0.3 + texture2D(grain, p / 1300.0 + 0.7).r * 0.15 * (1.0 - smoothstep(3000.0, 12000.0, d)); }
        void main() {
          #include <logdepthbuf_fragment>
          vec2 p = rel.xz + eye.xz - vec2(time * ${WIND}.0, 0.0); float d = length(rel);
          if (relief > 0.0 && rel.y < 0.0) {
            // Follow the line of sight down into the hollows until it meets the cloud.
            float foot = d * d / -rel.y * 0.0009, lod = max(0.0, log2(foot / 70.0)), down = 0.0, gap = 0.0, was = 0.0, pace = relief / 28.0;
            vec2 slide = rel.xz / -rel.y; slide *= min(1.0, 30.0 / length(slide));
            for (int i = 0; i < 28; i++) { gap = (1.0 - at(p + slide * down, lod)) * relief - down; if (gap <= 0.0) break; was = gap; down += pace; }
            if (gap < 0.0) down -= pace * -gap / max(was - gap, 0.001);
            vec2 q = p + slide * down; float h = at(q, lod), rise = h - at(q + normalize(sun.xz) * 220.0, lod);
            float v = clamp(0.12 + h * 0.5 + rise * 1.5, 0.0, 1.0);
            gl_FragColor = vec4(mix(mix(dark, light, v), fog, haze(d)), 1.0);
            return;
          }
          float n = bulge(p, d);
          // Light falls from one side, so the bulges have a bright and a dark flank.
          float slope = n - bulge(p + sun.xz * 260.0, d), v = clamp(0.5 + (n - 0.5) * 1.6 + slope * 5.0, 0.0, 1.0);
          gl_FragColor = vec4(mix(mix(dark, light, v), fog, haze(d)), 1.0);
        }`,
    });
    const g = new THREE.PlaneGeometry(170000, 170000, 4, 4).rotateX(-Math.PI / 2);
    for (let i = 0; i < 2; i++) { const p = new THREE.Mesh(g, sheet); p.frustumCulled = false; this.sheets.add(p); }

    const most = 24000, quad = new THREE.PlaneGeometry(2, 2);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.odd = new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    quad.setAttribute('place', this.place); quad.setAttribute('odd', this.odd);
    this.puffs = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 place; attribute float odd; varying vec3 rel; varying vec2 uvs; varying vec3 vRight, vUp, vBack; varying float vOdd, vFade, vSize; uniform float reach;
        void main() {
          vec3 mid = (modelMatrix * vec4(place.xyz, 1.0)).xyz; float d = length(mid);
          // Upright and facing you, whatever way the jet is banked.
          vBack = -mid / max(d, 1.0); vRight = normalize(cross(vec3(0.0, 1.0, 0.0001), vBack)); vUp = cross(vBack, vRight);
          uvs = position.xy; vOdd = odd; vSize = place.w;
          // Nothing pops: thin out far away, and right in front of your eyes.
          vFade = (1.0 - smoothstep(reach * 0.8, reach * 0.98, length(mid.xz))) * smoothstep(0.15, 1.1, d / place.w);
          rel = mid + (vRight * position.x + vUp * position.y) * place.w;
          gl_Position = projectionMatrix * viewMatrix * vec4(rel, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `${head}
        varying vec3 rel; varying vec2 uvs; varying vec3 vRight, vUp, vBack; varying float vOdd, vFade, vSize;
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(uvs);
          if (r > 1.0 || vFade <= 0.0) discard;
          vec2 q = uvs * 0.32 + vec2(vOdd * 7.3, vOdd * 3.1); float n = texture2D(grain, q).r, m = texture2D(grain, q * 2.7 + 0.4).r;
          float y = rel.y + eye.y - floorAt;
          // Round and ragged, with a flat, dark underside
          float a = smoothstep(0.0, 0.42, 1.0 - r - (n * 0.7 + m * 0.3) * 0.62 + 0.1) * smoothstep(-20.0, 90.0, y + (n - 0.5) * 80.0) * vFade;
          vec3 normal = normalize(vRight * (uvs.x + (n - 0.5) * 0.9) + vUp * (uvs.y + (m - 0.5) * 0.9) + vBack * sqrt(max(0.05, 1.0 - r * r)));
          float v = clamp(0.38 + 0.5 * dot(normal, sun) + 0.35 * smoothstep(0.0, 700.0, y) - 0.12, 0.0, 1.0);
          gl_FragColor = vec4(mix(mix(dark, light, v), fog, haze(length(rel))), a * 0.94);
        }`,
    }), 0);
    this.puffs.count = 0;
    this.puffs.frustumCulled = false; this.puffs.renderOrder = -1;
    this.group.add(this.sheets, this.puffs);
  }
  /** Prepare for this time of day and weather. */
  setSky(sky: Sky, sun: THREE.Vector3) {
    const key = `${sky} ${region.id}`, slant = LIGHT.sunSlant.value;
    this.uniforms.sun.value.copy(sun);
    const low = sky === 'cloud', fair = low ? null : FAIR[sky], base = low ? cloudTop() : BASE[region.id];
    this.band = low ? [cloudBase(), cloudTop()] : [base - 100, base + 900];
    this.sheets.visible = low;
    slant.set(sun.x / sun.y, sun.z / sun.y, base, fair?.dark ?? 0);
    this.uniforms.floorAt.value = base;
    if (fair) { this.uniforms.light.value = srgb(fair.lit); this.uniforms.dark.value = srgb(fair.shade); }
    if (key === this.kind) return;
    this.kind = key; this.sorted.at.x = 1e9;
    if (low) { this.clouds = []; return; }
    this.clouds = layOut(fair!.share);
    LIGHT.sunClouds.value.dispose();
    const side = 1024, t = LIGHT.sunClouds.value = new THREE.DataTexture(shadowMap(this.clouds, side), side, side, THREE.RedFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  }
  update(eye: THREE.Vector3, time: number, foggy: boolean) {
    const low = this.sheets.visible, base = LIGHT.sunSlant.value.z, drift = (time * WIND) % SPAN;
    this.group.visible = !foggy;
    this.uniforms.eye.value.copy(eye); this.uniforms.time.value = time;
    LIGHT.sunDrift.value.set(drift, 0);
    if (foggy) return;
    this.sheets.children[0].position.y = cloudBase() - eye.y; this.sheets.children[1].position.y = cloudTop() - eye.y;
    // Single puffs on the closed layer would be cut off by it in straight lines.
    this.puffs.visible = !low;
    if (low) return;
    const s = this.sorted;
    // Far clouds must be painted before near ones. The order changes slowly, so a few times a second is enough.
    if (--s.n <= 0 || s.at.distanceTo(eye) > 400) { s.n = 12; s.at.copy(eye); s.dir.set(drift, 0, 0); this.sort(eye, drift, base); }
    this.puffs.position.set(s.at.x - eye.x + drift - s.dir.x, -eye.y, s.at.z - eye.z);
  }
  private sort(eye: THREE.Vector3, drift: number, base: number) {
    const reach = this.uniforms.reach.value, near = this.clouds.map(c => { const x = wrap(c.x + drift - eye.x), z = wrap(c.z - eye.z); return { c, x, z, d: Math.hypot(x, z, base - eye.y) }; }).filter(q => Math.hypot(q.x, q.z) < reach).sort((a, b) => b.d - a.d);
    const p = this.place.array as Float32Array, o = this.odd.array as Float32Array; let n = 0;
    const put = (x: number, z: number, q: Puff) => { if (n * 4 + 4 > p.length) return; p.set([x + q[0], base + q[1], z + q[2], q[3]], n * 4); o[n++] = q[4]; };
    let i = 0;
    for (; i < near.length && near[i].d > 6000; i++) for (const q of near[i].c.puffs) put(near[i].x, near[i].z, q);
    // Neighbouring clouds overlap close by, so there every puff is sorted on its own.
    near.slice(i).flatMap(({ c, x, z }) => c.puffs.map(q => ({ x, z, q, d: Math.hypot(x + q[0], base + q[1] - eye.y, z + q[2]) }))).sort((a, b) => b.d - a.d).forEach(k => put(k.x, k.z, k.q));
    this.puffs.count = n;
    for (const a of [this.place, this.odd]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
export const fairShare = (clouds: Cloud[]) => clouds.reduce((n, c) => n + Math.PI * c.r * c.r * 0.8, 0) / SPAN / SPAN;
export { CLOUD };
