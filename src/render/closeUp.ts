import * as THREE from 'three';

/** Colours of the heat picture: cold sky, grey ground, bright machines. The same by day and night. */
export const HEAT = { sky: 0x2b2f31, cloud: 0x4c5154, sea: 0x1b1e20, wave: 0x2c3033, sun: 1.2, ambient: 0.95, glow: 0xb4b4b4 };

/** Which picture the target camera shows: 1 is heat, 0 is colour. The display in the 3D cockpit reads it too. */
export const LENS_HEAT = { value: 1 };

/** The grey of the heat picture, or the slightly pale colours of the day camera, with dark corners and fine lines. */
export const GRADE = /* glsl */`
      varying vec2 at; uniform sampler2D shot; uniform float rows, heat;
      void main() {
        vec3 c = texture2D(shot, at).rgb;
        float v = dot(c, vec3(0.3, 0.59, 0.11)), g = v;
        v = smoothstep(0.06, 0.92, v);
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
    depthTest: false, depthWrite: false, uniforms: { shot: { value: this.shot }, rows: { value: 1 }, heat: LENS_HEAT },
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
