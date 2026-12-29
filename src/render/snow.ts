import * as THREE from 'three';

let flake: THREE.CanvasTexture | null = null;
const round = () => {
  if (flake) return flake;
  const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }).getContext('2d')!, g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, '#fff'); g.addColorStop(0.45, '#fffc'); g.addColorStop(1, '#fff0'); c.fillStyle = g; c.fillRect(0, 0, 32, 32);
  return flake = new THREE.CanvasTexture(c.canvas);
};
/** Falling snow in a box. What leaves it on one side comes in on the other, so the box can move along with the eye. */
export class Snow {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private seeds: Float32Array;
  constructor(private count: number, private size: THREE.Vector3, metres = 0.05) {
    this.seeds = Float32Array.from({ length: count * 4 }, (_, i) => { const v = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return v - Math.floor(v); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: metres, map: round(), color: 0xc9d6ea, transparent: true, opacity: 0.8, depthWrite: false }));
    this.points.frustumCulled = false;
  }
  /** `at` is where the middle of the box stands in the snow's own world. */
  fall(time: number, at = { x: 0, y: 0, z: 0 }) {
    const { x: w, y: h, z: d } = this.size, p = this.points.geometry.attributes.position as THREE.BufferAttribute, s = this.seeds, wrap = (v: number, size: number) => v - size * Math.round(v / size);
    for (let i = 0; i < this.count; i++) {
      const a = s[i * 4], b = s[i * 4 + 1], c = s[i * 4 + 2], k = s[i * 4 + 3];
      p.setXYZ(i, wrap(a * w + time * (0.7 + k * 0.5) + 0.35 * Math.sin(time * (0.8 + k) + k * 40) - at.x, w), wrap(b * h - time * (1.1 + c * 0.7) - at.y, h), wrap(c * d + 0.35 * Math.cos(time * (0.7 + a) + a * 40) - at.z, d));
    }
    p.needsUpdate = true;
  }
}
