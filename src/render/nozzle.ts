import * as THREE from 'three';
import { type P, Shape } from './shape';
import { sunlit } from './light';
import { FLAME_AIR } from './afterburner';

const METAL = 0x4a4a4e, PALE = 0x5a5a5e, DARK = 0x15181c, SOOT = 0x1a1817, LINER = [0x2b2826, 0x363230];
const PETALS = 20, HINGE = 5.88, DEEP = 5.3;
/** Inner radius at the rear edge in metres, shut and wide open. */
const SHUT = 0.36, OPEN = 0.5;
/** How far it opens for the afterburner. */
const LIT = 0.85;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * How far the petals stand open, from 0 to 1, as on real fighters: wide at idle, where little thrust is wanted,
 * closing as the throttle goes forward, tightest at full dry power, and wide again for the much hotter gas of the afterburner.
 * `power` is from 0 to 1, or null when the engine is off.
 */
export const opening = (power: number | null, burning: boolean) => power === null ? 1 : burning ? LIT : 1 - clamp(power / 0.95);
/** How brightly the inside glows: a dull red at idle, a full red at dry power, orange in the afterburner. */
export const glowing = (power: number | null, burning: boolean) => power === null ? 0 : burning ? 1.6 : 0.32 + 0.45 * clamp(power);

/** The petals and the inside, with the rear edge `e` metres from the middle. The same triangles in the same order for every `e`. */
function build(y: number, e: number) {
  const b = new Shape(), E: P = [0, y, 0], end = e + 0.015, mid = lerp(0.585, end, 0.583) + 0.011;
  const p = (k: number, r: number, z: number): P => { const a = k / PETALS * Math.PI * 2; return [Math.cos(a) * r, y + Math.sin(a) * r, z]; };
  for (let k = 0; k < PETALS; k++) {
    const hue = k % 2 ? METAL : PALE;
    b.quad(p(k + 0.05, 0.585, HINGE), p(k + 0.95, 0.585, HINGE), p(k + 0.95, mid, 6.3), p(k + 0.05, mid, 6.3), hue);
    b.quad(p(k + 0.05, mid, 6.3), p(k + 0.95, mid, 6.3), p(k + 0.92, end, 6.6), p(k + 0.08, end, 6.6), hue);
    // The seals between them reach under the petals on both sides, so that the glow does not shine through the slits.
    b.quad(p(k - 0.14, 0.57, 5.9), p(k + 0.14, 0.57, 5.9), p(k + 0.14, mid - 0.012, 6.3), p(k - 0.14, mid - 0.012, 6.3), DARK);
    b.quad(p(k - 0.14, mid - 0.012, 6.3), p(k + 0.14, mid - 0.012, 6.3), p(k + 0.14, e + 0.008, 6.59), p(k - 0.14, e + 0.008, 6.59), DARK);
    // The rim, so that no light falls through between petals and lining
    b.quad(p(k, end, 6.597), p(k + 1, end, 6.597), p(k + 1, e, 6.58), p(k, e, 6.58), DARK);
  }
  const outside = b.triangles * 3;
  for (let k = 0; k < PETALS; k++) for (let i = 0; i < 3; i++) {
    const at = (t: number): [number, number] => [lerp(0.5, e, t), lerp(5.9, 6.58, t)], [r0, z0] = at(i / 3), [r1, z1] = at((i + 1) / 3);
    b.quad(p(k, r1, z1), p(k + 1, r1, z1), p(k + 1, r0, z0), p(k, r0, z0), LINER[k % 2]);
  }
  // The tube and the end of it, with the same corners as the lining, so that no gap shows between them
  const tube: [number, number][] = [[5.9, 0.5], [5.6, 0.46], [DEEP, 0.42], [DEEP, 0.36], [DEEP, 0.2], [DEEP, 0.1], [DEEP, 0]];
  for (let i = 1; i < tube.length; i++) for (let k = 0; k < PETALS; k++) { const [z0, r0] = tube[i - 1], [z1, r1] = tube[i]; b.quad(p(k, r0, z0), p(k + 1, r0, z0), p(k + 1, r1, z1), p(k, r1, z1), i < 3 ? LINER[0] : SOOT); }
  // The flame holder: two rings on spokes, dark against the glow behind them
  const holder = b.triangles * 3;
  for (const r of [0.16, 0.3]) b.lathe('z', E, [[5.45, r], [5.4, r + 0.03], [5.35, r]], METAL, 18);
  for (let k = 0; k < 8; k++) { const a = (k + 0.5) * Math.PI / 4, q = (r: number): P => [Math.cos(a) * r, y + Math.sin(a) * r, 5.38]; b.rod(q(0.08), q(0.42), 0.011, METAL, 4); }
  return { geometry: b.geometry(), outside, holder };
}

/** How much each corner glows: most in the ring where the gas comes out, less along the walls towards the rear edge, nothing outside. */
function heat(g: THREE.BufferGeometry, y: number, outside: number, holder: number) {
  const at = g.getAttribute('position'), out = new Float32Array(at.count);
  for (let i = outside; i < at.count; i++) {
    const r = Math.hypot(at.getX(i), at.getY(i) - y), z = at.getZ(i);
    out[i] = i >= holder ? 0.12 : z < DEEP + 0.01 ? r < 0.05 ? 0.08 : r < 0.15 ? 0.2 : r > 0.4 ? 0.62 : 1 : 0.62 * Math.pow(clamp((6.58 - z) / (6.58 - DEEP)), 2.6);
  }
  return new THREE.BufferAttribute(out, 1);
}

type Ends = { wide: THREE.BufferGeometry; shut: THREE.BufferGeometry; heat: THREE.BufferAttribute };
const made = new Map<number, Ends>();
function ends(y: number): Ends {
  let m = made.get(y);
  if (!m) { const w = build(y, OPEN), s = build(y, SHUT); made.set(y, m = { wide: w.geometry, shut: s.geometry, heat: heat(w.geometry, y, w.outside, w.holder) }); }
  return m;
}

/** The movable end of a jet engine: petals that open and close with the power, and the glow deep inside. */
export class Nozzle {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial>;
  /** How far it is open now, and how brightly it glows. */
  open = 1; glow = 0;
  private drawn = 1; private last = -Infinity; private ends: Ends; private hot = { value: 0 };

  /** `y`: how high the middle of the engine lies. */
  constructor(y: number) {
    const e = this.ends = ends(y), g = new THREE.BufferGeometry(), m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    for (const k of ['position', 'normal']) g.setAttribute(k, (e.wide.getAttribute(k) as THREE.BufferAttribute).clone());
    g.setAttribute('color', e.wide.getAttribute('color')); g.setAttribute('heat', e.heat);
    m.onBeforeCompile = s => {
      sunlit(s);
      Object.assign(s.uniforms, { hot: this.hot, heatCamera: FLAME_AIR.thermal });
      s.vertexShader = `attribute float heat; varying float vHeat;\n${s.vertexShader}`.replace('#include <begin_vertex>', '#include <begin_vertex>\n vHeat = heat;');
      s.fragmentShader = `varying float vHeat; uniform float hot, heatCamera;\n${s.fragmentShader}`.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { float h = vHeat * hot; totalEmissiveRadiance += mix(h * vec3(1.0, 0.045 + 0.14 * h * h, 0.012 + 0.05 * h * h), vec3(h), heatCamera); }`);
    };
    m.customProgramCacheKey = () => 'nozzle';
    this.mesh = new THREE.Mesh(g, m);
  }

  /** `power` from 0 to 1, or null when the engine is off. The petals take a moment to move, and metal cools more slowly than it heats up. */
  update(power: number | null, burning: boolean, time: number) {
    const dt = time - this.last, open = opening(power, burning), glow = glowing(power, burning);
    this.last = time;
    // Seen for the first time, or after a jump in time, it is already where it belongs.
    if (dt < 0 || dt > 0.5) { this.open = open; this.glow = glow; }
    else { this.open += clamp(open - this.open, -dt * 1.6, dt * 1.6); this.glow += clamp(glow - this.glow, -dt * 0.7, dt * 2); }
    this.hot.value = this.glow;
    if (Math.abs(this.open - this.drawn) > 0.002 || this.open !== this.drawn && this.open === open) this.shape();
  }
  private shape() {
    this.drawn = this.open;
    for (const k of ['position', 'normal']) {
      const to = this.mesh.geometry.getAttribute(k) as THREE.BufferAttribute, a = this.ends.shut.getAttribute(k).array, b = this.ends.wide.getAttribute(k).array;
      for (let i = 0; i < to.array.length; i++) to.array[i] = lerp(a[i], b[i], this.open);
      to.needsUpdate = true;
    }
  }
}
