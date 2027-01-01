import * as THREE from 'three';
import type { Shape } from './shape';

/** Colours of the heat picture: cold sky, grey ground, bright machines. The same by day and night. */
export const HEAT = { sky: 0x2b2f31, cloud: 0x4c5154, sea: 0x1b1e20, wave: 0x2c3033, sun: 1.2, ambient: 0.95, glow: 0xb4b4b4, search: 1.25 };

/** How bright things of different warmth are in the heat picture. Whatever says nothing about itself glows like a running machine. */
export const WARMTH = { cool: 0x000000, mild: 0x2c2c2c, warm: 0x484848, hot: 0xf0f0f0 };
/** A shape with a warmth of its own. */
export function heated(s: Shape, warmth: number) { const m = s.mesh(); (m.material as THREE.Material).userData.warmth = warmth; return m; }

/** A hot thing far away still shows as a dot in the heat picture, because its glow spreads over the sensor. Only that picture turns it on, and trees still hide it. */
export function sparks(places: [number, number, number][], hue: number) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(places.flat(), 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color: hue, size: 3, sizeAttenuation: false }));
  p.visible = false; p.userData.spark = true;
  return p;
}

/** Which picture the target camera shows: 1 is heat, 0 is colour. The display in the 3D cockpit reads it too. */
export const LENS_HEAT = { value: 1 };
/** How much the dark greys of the heat picture are lifted, from 0 to 1: when you search the ground, it must be readable, and warm things must still be brighter than a pale field. */
export const LENS_LIFT = { value: 0 };

/** The grey of the heat picture, or the slightly pale colours of the day camera, with dark corners and fine lines. */
export const GRADE = /* glsl */`
      varying vec2 at; uniform sampler2D shot; uniform float rows, heat, lift;
      void main() {
        vec3 c = texture2D(shot, at).rgb;
        float v = dot(c, vec3(0.3, 0.59, 0.11)), g = v;
        v = mix(smoothstep(0.06, 0.92, v), pow(smoothstep(0.0, 0.92, v), 0.62), lift);
        vec2 q = at - 0.5;
        float edge = (1.0 - 0.55 * dot(q, q) * 2.0) * (0.95 + 0.05 * cos(at.y * rows * 3.14159));
        vec3 warm = mix(vec3(0.02, 0.045, 0.04), vec3(0.9, 1.0, 0.94), v * edge), day = mix(vec3(g), c, 0.9) * edge;
        gl_FragColor = vec4(heat > 0.5 ? warm : day, 1.0);
      }`;

/** Turns the corner of the picture that was just drawn into the picture of a targeting camera. No second copy leaves the graphics card. */
export class CloseUp {
  readonly camera = new THREE.PerspectiveCamera(5, 1, 0.5, 90000);
  private shot = new THREE.FramebufferTexture(1, 1);
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private scene = new THREE.Scene();
  private grade = new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, uniforms: { shot: { value: this.shot }, rows: { value: 1 }, heat: LENS_HEAT, lift: LENS_LIFT },
    vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: GRADE,
  });
  constructor() { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.grade); m.frustumCulled = false; this.scene.add(m); }
  /** The picture as it was drawn last, before the camera's own look is added. */
  get texture(): THREE.Texture { return this.shot; }
  /** Draw `scene` into this part of the canvas, in canvas pixels from the bottom left. `behind` is the colour where nothing is drawn. */
  draw(r: THREE.WebGLRenderer, scene: THREE.Scene, x: number, y: number, w: number, h: number, behind: THREE.ColorRepresentation = HEAT.sky) {
    const auto = r.shadowMap.autoUpdate, clear = r.autoClear;
    r.shadowMap.autoUpdate = false;
    r.setViewport(x, y, w, h); r.setScissor(x, y, w, h); r.setScissorTest(true);
    r.setClearColor(behind, 1);
    r.render(scene, this.camera);
    if (this.shot.image.width !== w || this.shot.image.height !== h) { this.shot.dispose(); this.shot = this.grade.uniforms.shot.value = new THREE.FramebufferTexture(w, h); }
    this.grade.uniforms.rows.value = h > 120 ? h / 2 : 0;
    r.copyFramebufferToTexture(this.shot, new THREE.Vector2(x, y));
    r.autoClear = false;
    r.render(this.scene, this.flat);
    r.autoClear = clear; r.shadowMap.autoUpdate = auto;
    r.setScissorTest(false); r.setViewport(0, 0, r.domElement.width, r.domElement.height);
  }
}
