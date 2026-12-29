import * as THREE from 'three';
import { layout } from '../cockpit/layout';
import { MIRROR_EDGE, mirrorZ, toStage } from '../cockpit/seat';
import { v3 } from '../sim/math';
import { Leisure } from './leisure';

/** How far each mirror looks to its own side of straight back, how far up, and how wide it sees, in degrees. */
export const MIRROR = { aside: 13, up: 3, wide: 32 };
interface Spot { x: number; y: number; w: number; h: number }

/** Left and right are swapped, the glass takes a little light away, and its rounded edge a little more. */
export const MIRROR_GLASS = /* glsl */`
      varying vec2 at; uniform sampler2D shot;
      void main() {
        vec2 q = abs(at - 0.5) * 2.0;
        float edge = 1.0 - 0.45 * smoothstep(0.75, 1.0, max(q.x, q.y));
        gl_FragColor = vec4(texture2D(shot, vec2(1.0 - at.x, at.y)).rgb * vec3(0.86, 0.9, 0.93) * edge, 1.0);
      }`;

/** The outline of a mirror as the pilot sees it, white on black, in the part of the painting that `layout.mirrors` gives it. */
function outline(i: number) {
  const [x, y, w, h] = layout.mirrors![i], c = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d')!;
  c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
  c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = 8; c.lineJoin = 'round'; c.beginPath();
  for (const [u, v] of MIRROR_EDGE) { const [a, b] = toStage(v3(i ? u : -u, v, mirrorZ(u, v))); c.lineTo(a - x, b - y); }
  // A little too large: the painted rim lies over its edge.
  c.closePath(); c.fill(); c.stroke();
  return new THREE.CanvasTexture(c.canvas);
}

/** Two mirrors on the canopy frame, as smooth as the view ahead. Each keeps its last picture, so a slow computer can draw them in turn. */
export class Mirrors {
  /** Whether both are drawn in every picture. */
  readonly leisure = new Leisure(2, 3);
  readonly camera = new THREE.PerspectiveCamera(20, 2, 0.5, 90000);
  private shots = [new THREE.FramebufferTexture(1, 1), new THREE.FramebufferTexture(1, 1)];
  private drawn = [false, false];
  private next = 0;
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private scene = new THREE.Scene();
  /** What was on the screen before, kept for the corners around each mirror. */
  private under = new THREE.FramebufferTexture(1, 1);
  private masks = layout.mirrors?.map((_, i) => outline(i)) ?? [];
  private glass = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { shot: { value: this.shots[0] }, under: { value: this.under }, mask: { value: null as THREE.Texture | null } },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: MIRROR_GLASS.replace('void main() {', 'uniform sampler2D under, mask; void main() {').replace(/\}\s*$/, 'gl_FragColor = mix(texture2D(under, at), gl_FragColor, texture2D(mask, at).r); }'),
  });
  constructor() { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.glass); m.frustumCulled = false; this.scene.add(m); }
  /** What each mirror showed last, the left one first. */
  get textures(): THREE.Texture[] { return this.shots; }
  /** The view changed, or the jet jumped: old pictures no longer fit. */
  forget() { this.drawn = [false, false]; }
  /** Left mirror first. Positions are canvas pixels from the bottom left. */
  draw(r: THREE.WebGLRenderer, world: THREE.Scene, spots: Spot[], jet: THREE.Quaternion) {
    const auto = r.shadowMap.autoUpdate, clear = r.autoClear;
    r.shadowMap.autoUpdate = false; r.setScissorTest(true);
    spots.forEach(({ x, y, w, h }, i) => {
      r.setViewport(x, y, w, h); r.setScissor(x, y, w, h);
      if (this.under.image.width !== w || this.under.image.height !== h) { this.under.dispose(); this.under = new THREE.FramebufferTexture(w, h); }
      r.copyFramebufferToTexture(this.under, new THREE.Vector2(x, y));
      const old = this.shots[i].image, fits = old.width === w && old.height === h;
      if (this.leisure.full || i === this.next || !this.drawn[i] || !fits) {
        const c = this.camera, turn = (180 + (i ? 1 : -1) * MIRROR.aside) * Math.PI / 180;
        c.aspect = w / h; c.fov = 2 * Math.atan(Math.tan(MIRROR.wide * Math.PI / 360) / c.aspect) * 180 / Math.PI;
        c.quaternion.copy(jet).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(MIRROR.up * Math.PI / 180, turn, 0, 'YXZ')));
        // Seen from the mirror itself, which looks past the spine of the jet
        c.position.set((i ? 1 : -1) * 0.42, 0.1, -0.62).applyQuaternion(jet);
        c.updateProjectionMatrix();
        r.autoClear = true; r.render(world, c);
        if (!fits) { this.shots[i].dispose(); this.shots[i] = new THREE.FramebufferTexture(w, h); }
        r.copyFramebufferToTexture(this.shots[i], new THREE.Vector2(x, y));
        this.drawn[i] = true;
      }
      Object.assign(this.glass.uniforms.shot, { value: this.shots[i] }); this.glass.uniforms.under.value = this.under; this.glass.uniforms.mask.value = this.masks[i];
      r.autoClear = false; r.render(this.scene, this.flat);
    });
    this.next ^= 1;
    r.autoClear = clear; r.shadowMap.autoUpdate = auto;
    r.setScissorTest(false); r.setViewport(0, 0, r.domElement.width, r.domElement.height);
  }
}
