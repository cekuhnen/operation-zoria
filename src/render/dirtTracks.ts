import * as THREE from 'three';
import { groundHeight, hash2 } from '../sim/terrain';

type Way = readonly (readonly [number, number])[];
/** Half the width of the worn strip, and how far its two ruts lie from the middle. */
const HALF = 3.4, RUT = 1.05, STEP = 7, LIFT = 0.22, FAR = 26000;
/** Across the track: metres from the middle, how dark, and how much of the ground it covers. */
const ACROSS: [at: number, tone: number, cover: number][] = [[-HALF, 1, 0], [-2, 1, 0.75], [-RUT - 0.35, 0.95, 0.9], [-RUT, 0.62, 1], [-RUT + 0.35, 0.95, 0.85], [0, 1.1, 0.55], [RUT - 0.35, 0.95, 0.85], [RUT, 0.62, 1], [RUT + 0.35, 0.95, 0.9], [2, 1, 0.75], [HALF, 1, 0]];
const EARTH = new THREE.Color(0x8b7a58);

/** A curve through the corners, in even steps: nobody drives round a sharp bend in a field. */
function drive(way: Way): [number, number][] {
  const curve = new THREE.CatmullRomCurve3(way.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / STEP))).map(p => [p.x, p.z]);
}

/** Tracks worn into the fields by lorries, laid over the ground like a skin. All of a place is one mesh. */
export class DirtTracks {
  readonly group = new THREE.Group();
  private mesh: THREE.Mesh | null = null;
  private now: readonly Way[] | null = null;
  private at = new THREE.Vector3();

  /** Built once for each place. */
  lay(ways: readonly Way[] | null) {
    if (ways === this.now) return;
    this.now = ways;
    if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh = null; }
    if (!ways) return;
    const [ox, oz] = ways[0][0], oy = groundHeight(ox, oz), pos: number[] = [], col: number[] = [], index: number[] = [], n = ACROSS.length;
    this.at.set(ox, oy, oz);
    ways.forEach((way, w) => {
      const line = drive(way), base = pos.length / 3;
      line.forEach(([x, z], i) => {
        const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / l, rz = (b[0] - a[0]) / l;
        for (const [k, [off, tone, cover]] of ACROSS.entries()) {
          // Its edge wanders, as the drivers avoid the worst mud.
          const wide = Math.abs(off) >= 2 ? off * (0.8 + 0.45 * hash2(i * 3 + w * 101, k)) : off, X = x + rx * wide, Z = z + rz * wide, shade = tone * (0.9 + 0.2 * hash2(i + w * 57, k + 20));
          pos.push(X - ox, groundHeight(X, Z) - oy + LIFT, Z - oz); col.push(EARTH.r * shade, EARTH.g * shade, EARTH.b * shade, cover);
          if (i && k) { const q = base + i * n + k; index.push(q - n - 1, q - n, q, q - n - 1, q, q - 1); }
        }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(index); g.computeVertexNormals();
    this.mesh = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    this.mesh.receiveShadow = true; this.mesh.renderOrder = -6;
    this.group.add(this.mesh);
  }
  update(eye: THREE.Vector3) {
    if (!this.mesh) return;
    this.group.position.copy(this.at).sub(eye);
    const far = this.group.position.length();
    this.mesh.visible = far < FAR;
    // From further away the ground is drawn more coarsely.
    this.mesh.position.y = Math.max(0, far - 5000) * 0.0012;
  }
}
