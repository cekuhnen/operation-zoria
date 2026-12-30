import * as THREE from 'three';

const SCREEN = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** How far away a point is, from either way of storing depth, and where it lies before the eye. */
const DEPTH = /* glsl */`
  uniform sampler2D depth; uniform vec2 range; uniform float logarithmic; uniform vec4 lens; varying vec2 at;
  float away(vec2 q) { float d = texture2D(depth, q).r; return logarithmic > 0.5 ? exp2(d * log2(range.y + 1.0)) - 1.0 : range.x * range.y / (d * (range.y - range.x) + range.x); }
  vec3 place(vec2 q) { float w = away(q); vec2 n = q * 2.0 - 1.0; return vec3((n + lens.zw) * w / lens.xy, -w); }`;

/**
 * Finishes the picture of a room: it darkens the places where things touch or meet, lets lamps glow a little,
 * and rolls off bright light as film does.
 */
class Film {
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private stage = new THREE.Scene();
  private raw: THREE.WebGLRenderTarget; private soft = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })); private shine = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  private size = new THREE.Vector2(); private had = '';
  private shared = { depth: { value: null as THREE.Texture | null }, range: { value: new THREE.Vector2() }, logarithmic: { value: 0 }, lens: { value: new THREE.Vector4() } };
  private pass(fragmentShader: string, uniforms: Record<string, THREE.IUniform> = {}) { return new THREE.ShaderMaterial({ vertexShader: SCREEN, fragmentShader, uniforms: { ...this.shared, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false }); }
  private corners = this.pass(/* glsl */`${DEPTH} uniform vec2 pixel;
    void main() {
      vec3 p = place(at); float w = -p.z; if (w > 30.0) { gl_FragColor = vec4(1.0); return; }
      vec3 r = place(at + vec2(pixel.x, 0.0)) - p, l = p - place(at - vec2(pixel.x, 0.0)), u = place(at + vec2(0.0, pixel.y)) - p, d = p - place(at - vec2(0.0, pixel.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
      vec2 g = mod(floor(gl_FragCoord.xy), 4.0); float turn = 6.2832 * mod(g.x * 5.0 + g.y * 11.0 + mod(g.x * g.y, 2.0) * 2.0, 16.0) / 16.0, shut = 0.0;
      for (int i = 0; i < 16; i++) { float k = (float(i) + 0.5) / 16.0, a = turn + float(i) * 2.39996, far_ = 0.55 * k * k + 0.012; vec2 s = vec2(cos(a), sin(a)) * far_ * lens.xy * 0.5 / w;
        vec3 v = place(at + s) - p; float q = dot(v, v); shut += max(0.0, dot(v, n) - 0.0025 * w) / (q + 0.0006) * far_ * (1.0 - smoothstep(0.2, 0.5, q)); }
      gl_FragColor = vec4(clamp(1.0 - shut / 16.0 * 1.5, 0.0, 1.0)); }`, { pixel: { value: new THREE.Vector2() } });
  private smooth = this.pass(/* glsl */`${DEPTH} uniform sampler2D map; uniform vec2 pixel;
    void main() { float w = away(at), sum = 0.0, all = 0.0; for (int i = -4; i <= 4; i++) { vec2 q = at + pixel * float(i); float k = (abs(i) == 4 ? 0.5 : 1.0) * max(0.0, 1.0 - abs(away(q) - w) / (0.02 * w + 0.01)) + 1e-5; sum += texture2D(map, q).r * k; all += k; } gl_FragColor = vec4(sum / all); }`, { map: { value: null }, pixel: { value: new THREE.Vector2() } });
  private glow = this.pass(/* glsl */`varying vec2 at; uniform sampler2D map; uniform vec2 pixel; uniform float cut;
    void main() { vec3 s = vec3(0.0); float all = 0.0; for (int i = -7; i <= 7; i++) { float k = exp(-float(i * i) * 0.035); vec3 c = min(texture2D(map, at + pixel * float(i)).rgb, 6.0); s += max(c - cut, 0.0) * k; all += k; } gl_FragColor = vec4(s / all, 1.0); }`, { map: { value: null }, pixel: { value: new THREE.Vector2() }, cut: { value: 1 } });
  private print = this.pass(/* glsl */`varying vec2 at; uniform sampler2D raw, soft, shine; uniform float corner, bloom;
    void main() {
      vec3 c = texture2D(raw, at).rgb; float shut = texture2D(soft, at).r, bright = max(c.r, max(c.g, c.b)); c *= mix(1.0, mix(shut, 1.0, smoothstep(0.7, 1.4, bright)), corner); c += texture2D(shine, at).rgb * bloom;
      vec2 e = at - 0.5; c *= 1.0 - 0.32 * dot(e, e);
      // Straight up to three quarters, then a soft shoulder; very bright light loses its colour.
      float top = max(c.r, max(c.g, c.b)); if (top > 0.72) { float t = 1.0 - 0.28 * 0.28 / (top - 0.72 + 0.28); c *= t / top; c = mix(c, vec3(t), 1.0 - 1.0 / (0.12 * (top - t) + 1.0)); }
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
      gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0; }`, { raw: { value: null }, soft: { value: null }, shine: { value: null }, corner: { value: 1 }, bloom: { value: 0.32 } });

  constructor() {
    this.raw = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }); this.raw.depthTexture = new THREE.DepthTexture(1, 1, THREE.FloatType);
    this.quad.frustumCulled = false; this.stage.add(this.quad);
  }
  dispose() { for (const t of [this.raw, ...this.soft, ...this.shine]) t.dispose(); for (const m of [this.corners, this.smooth, this.glow, this.print]) m.dispose(); this.quad.geometry.dispose(); }
  private run(r: THREE.WebGLRenderer, m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) { this.quad.material = m; r.setRenderTarget(to); r.render(this.stage, this.flat); }
  /** Draw a room. `corner` is how dark the places get where things meet. */
  draw(r: THREE.WebGLRenderer, paint: THREE.Scene[] | (() => void), camera: THREE.PerspectiveCamera, corner = 0.8) {
    r.getDrawingBufferSize(this.size); const { x: w, y: h } = this.size, key = `${w} ${h}`; if (w < 2 || h < 2) return;
    if (key !== this.had) { this.had = key; this.raw.setSize(w, h); for (const t of this.soft) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); for (const t of this.shine) t.setSize(Math.ceil(w / 6), Math.ceil(h / 6)); }
    const clear = r.autoClear, shadows = r.shadowMap.autoUpdate; r.autoClear = true;
    r.setRenderTarget(this.raw); if (typeof paint === 'function') paint(); else for (const [i, s] of paint.entries()) { if (i) { r.autoClear = false; r.clearDepth(); } r.render(s, camera); } r.autoClear = true; r.shadowMap.autoUpdate = false;
    const e = camera.projectionMatrix.elements, s = this.shared; s.depth.value = this.raw.depthTexture; s.range.value.set(camera.near, camera.far); s.logarithmic.value = +r.capabilities.logarithmicDepthBuffer; s.lens.value.set(e[0], e[5], e[8], e[9]);
    this.corners.uniforms.pixel.value.set(1 / w, 1 / h); this.run(r, this.corners, this.soft[0]);
    for (const [i, x, y] of [[0, 2 / w, 0], [1, 0, 2 / h]] as const) { this.smooth.uniforms.map.value = this.soft[i].texture; this.smooth.uniforms.pixel.value.set(x, y); this.run(r, this.smooth, this.soft[1 - i]); }
    for (const [i, map, x, y] of [[0, this.raw.texture, 6 / w, 0], [1, this.shine[0].texture, 0, 6 / h]] as const) { const u = this.glow.uniforms; u.map.value = map; u.pixel.value.set(x, y); u.cut.value = i ? 0 : 1.05; this.run(r, this.glow, this.shine[i]); }
    const u = this.print.uniforms; u.raw.value = this.raw.texture; u.soft.value = this.soft[0].texture; u.shine.value = this.shine[1].texture; u.corner.value = corner;
    this.run(r, this.print, null); r.autoClear = clear; r.shadowMap.autoUpdate = shadows;
  }
}
let film: Film | null = null;
/** Give back the memory for finishing pictures of rooms. It comes back with the next room. */
export function strikeFilm() { film?.dispose(); film = null; }
/** Draw a room, several scenes over each other, or whatever `scene` paints, and finish the picture. */
export function develop(r: THREE.WebGLRenderer, scene: THREE.Scene | THREE.Scene[] | (() => void), camera: THREE.PerspectiveCamera, corner?: number) { (film ??= new Film()).draw(r, Array.isArray(scene) || typeof scene === 'function' ? scene : [scene], camera, corner); }
/** Let a room light itself: its own picture, seen from the middle, becomes the soft light and the reflections. */
export function echo(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Vector3, strength = 1) {
  const g = new THREE.PMREMGenerator(r), auto = r.shadowMap.autoUpdate, old = scene.userData.echo as THREE.WebGLRenderTarget | undefined; r.shadowMap.autoUpdate = true;
  const t = g.fromScene(scene, 0.01, 0.05, 400, { size: 256, position: eye }); r.shadowMap.autoUpdate = auto; g.dispose(); old?.dispose(); scene.userData.echo = t; scene.environment = t.texture; scene.environmentIntensity = strength;
}
/** The same for a room with plain light from all sides: most of that light then really comes from its walls and windows. */
export function settle(r: THREE.WebGLRenderer, scene: THREE.Scene, eye: THREE.Vector3, all: THREE.HemisphereLight, keep = 0.35, strength = 0.8) { const full = all.intensity; scene.environmentIntensity = 0; echo(r, scene, eye, strength); all.intensity = full * keep; echo(r, scene, eye, strength); }
