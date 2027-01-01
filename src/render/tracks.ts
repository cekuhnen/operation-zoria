import * as THREE from 'three';
import type { Kind as Mission } from '../sim/loadout';
import type { Path } from '../sim/sortie';
import { solid } from './light';
import type { Kind } from './world';

/** A flown track over the terrain table: metres on the board, and when each point was reached. */
export interface Thread { who: Path['who']; craft?: Path['craft']; nation?: Path['nation']; color: string; points: THREE.Vector3[]; times: number[]; /** The ground under each point. */ ground: number[]; /** What flew there did not come home. */ lost?: boolean }

/** What moves along a track, and its length on the board in metres. Which aircraft it was depends on the mission. */
const MODEL: Record<Path['who'], [Kind, number]> = { you: ['gripen', 0.25], wing: ['gripen', 0.2], bomber: ['tu95', 0.42], fighter: ['su35', 0.24], drone: ['drone', 0.15], decoy: ['decoy', 0.13], jet: ['jet', 0.15], cruise: ['cruise', 0.16], glide: ['gbu', 0.12], ship: ['warship', 0.26], sub: ['submarine', 0.26], boat: ['boat', 0.14], vehicle: ['truck', 0.13], convoy: ['freighter', 0.26], friend: ['f16', 0.2] };
const IN: Partial<Record<Mission, Partial<Record<Path['who'], [Kind, number]>>>> = {
  ships: { ship: ['landing', 0.24] }, silent: { ship: ['silent', 0.24], convoy: ['freighter', 0.24] }, column: { vehicle: ['tank', 0.12] }, radars: { vehicle: ['radar', 0.17] }, train: { vehicle: ['locomotive', 0.18], fighter: ['gunship', 0.2] }, ghost: { vehicle: ['locomotive', 0.18] },
  bombers: { convoy: ['su24', 0.26] }, transport: { convoy: ['tp84', 0.34] }, defector: { convoy: ['mig31', 0.27] }, owl: { convoy: ['globaleye', 0.32], friend: ['cargojet', 0.4] }, corridor: { friend: ['f35', 0.2] }, airfield: { friend: ['mig29', 0.21] },
  glide: { bomber: ['su34', 0.27] }, geese: { friend: ['f35', 0.2] }, northwester: { friend: ['f35', 0.2] }, night: { friend: ['f35', 0.2] }, four: { friend: ['gripen', 0.2] }, advance: { bomber: ['su34', 0.27], fighter: ['helo', 0.2], convoy: ['apc', 0.12] }, bridge: { vehicle: ['cargo', 0.12] }, rescue: { friend: ['helo', 0.2], fighter: ['gunship', 0.2] }, hornets: { friend: ['hind', 0.2] }, shadow: { fighter: ['su57', 0.24] }, rooks: { bomber: ['redsu25', 0.24], friend: ['su25', 0.22] },
};
export const modelFor = (who: Path['who'], mission: Mission) => IN[mission]?.[who] ?? MODEL[who];

/** Where something was at a moment, which way it was heading (0 is up the board, clockwise) and how hard it was turning, in radians a second. Nothing before its first point. */
export function placeAt(t: Thread, time: number, into: THREE.Vector3): { heading: number; climb: number; turn: number; over: boolean } | null {
  const n = t.points.length; if (!n || time < t.times[0]) return null;
  let i = 0; while (i < n - 2 && t.times[i + 1] <= time) i++;
  const j = Math.min(n - 1, i + 1), span = t.times[j] - t.times[i], k = span > 0 ? Math.min(1, (time - t.times[i]) / span) : 1;
  into.lerpVectors(t.points[i], t.points[j], k);
  // Look back for the heading when it stood still.
  const way = (a: number) => { for (let q = Math.min(a, n - 2); q >= 0; q--) { const p = t.points[q], r = t.points[q + 1], x = r.x - p.x, z = r.z - p.z; if (Math.hypot(x, z) > 1e-4) return Math.atan2(x, -z); } return 0; };
  const a = way(i), b = way(i + 1), c = way(Math.max(0, i - 1)), half = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from)), p = t.points[i], r = t.points[j];
  return { heading: a + (k < 0.5 ? half(c, a) * (k - 0.5) : half(a, b) * (k - 0.5)), climb: Math.atan2(r.y - p.y, Math.hypot(r.x - p.x, r.z - p.z) || 1), turn: span > 0 ? half(c, b) / 2 / span : 0, over: time > t.times[n - 1] + 4 };
}

const SIDES = 6, FINE = 3;
/** A thread through the points. The triangles follow the flight, so showing only the first ones shows the flight up to then. */
function thread(t: Thread, r: number) {
  const curve = new THREE.CatmullRomCurve3(t.points, false, 'centripetal'), steps = (t.points.length - 1) * FINE, pos: number[] = [], nor: number[] = [], index: number[] = [], sheet: number[] = [], low: number[] = [];
  const at = new THREE.Vector3(), ahead = new THREE.Vector3(1, 0, 0), next = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3(), line: THREE.Vector3[] = [];
  for (let i = 0; i <= steps; i++) line.push(curve.getPoint(i / steps));
  for (let i = 0; i <= steps; i++) {
    at.copy(line[i]); next.copy(line[Math.min(steps, i + 1)]).sub(line[Math.max(0, i - 1)]); if (next.lengthSq() > 1e-10) ahead.copy(next).normalize();
    side.set(-ahead.z, 0, ahead.x); if (side.lengthSq() < 1e-6) side.set(1, 0, 0); side.normalize(); up.crossVectors(side, ahead).normalize();
    for (let k = 0; k < SIDES; k++) { const a = k / SIDES * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), x = side.x * c + up.x * s, y = side.y * c + up.y * s, z = side.z * c + up.z * s; pos.push(at.x + x * r, at.y + y * r, at.z + z * r); nor.push(x, y, z); if (i < steps) { const q = i * SIDES + k, n = i * SIDES + (k + 1) % SIDES; index.push(q, n, q + SIDES, n, n + SIDES, q + SIDES); } }
    const g = t.ground, u = i / FINE, j = Math.min(g.length - 1, Math.floor(u)), foot = g[j] + (g[Math.min(g.length - 1, j + 1)] - g[j]) * (u - j);
    sheet.push(at.x, at.y, at.z, at.x, Math.min(at.y, foot), at.z); if (i < steps) { const q = i * 2; low.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
  }
  const make = (p: number[], i: number[], n?: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(i); return g; };
  return { tube: make(pos, index, nor), sheet: make(sheet, low), steps };
}

/** The flight just flown, standing in the air over the terrain table. Your own track has a pale curtain down to the ground, so that you see how high you were. */
export class Replay {
  readonly group = new THREE.Group();
  private runs: { t: Thread; steps: number; tube: THREE.BufferGeometry | null; sheet: THREE.BufferGeometry | null; model: THREE.Object3D; flies: boolean }[] = [];
  private v = new THREE.Vector3();
  constructor(threads: Thread[], model: (t: Thread) => THREE.Object3D) {
    for (const t of threads) {
      if (!t.points.length) continue;
      const own = t.who === 'you', hue = new THREE.Color(t.color), holder = model(t), flies = !['ship', 'sub', 'boat', 'vehicle'].includes(t.who) && t.points.some((p, i) => p.y > t.ground[i] + 0.03);
      const run = { t, steps: 0, tube: null as THREE.BufferGeometry | null, sheet: null as THREE.BufferGeometry | null, model: holder, flies };
      if (t.points.length > 1) {
        const g = thread(t, own ? 0.0085 : 0.0055); run.tube = g.tube; run.steps = g.steps;
        const m = solid(new THREE.Mesh(g.tube, new THREE.MeshLambertMaterial({ color: hue, emissive: hue, emissiveIntensity: 0.3 }))); m.receiveShadow = false; m.frustumCulled = false; this.group.add(m);
        if (own) { run.sheet = g.sheet; const s = new THREE.Mesh(g.sheet, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })); s.frustumCulled = false; this.group.add(s); }
      }
      this.group.add(holder); this.runs.push(run);
    }
  }
  /** Show the flight up to this moment. */
  show(time: number) {
    for (const { t, steps, tube, sheet, model, flies } of this.runs) {
      let i = 0; while (i < t.times.length - 1 && t.times[i + 1] <= time) i++;
      const span = (t.times[i + 1] ?? 0) - t.times[i], n = time < t.times[0] ? 0 : Math.min(steps, Math.round((i + (span > 0 ? Math.min(1, (time - t.times[i]) / span) : 0)) * FINE));
      tube?.setDrawRange(0, n * SIDES * 6); sheet?.setDrawRange(0, n * 6);
      const p = placeAt(t, time, this.v);
      model.visible = !!p && !(p.over && t.who !== 'you') && !(t.lost && time >= t.times[t.times.length - 1]);
      if (p) { model.position.copy(this.v); model.rotation.set(flies ? Math.max(-0.5, Math.min(0.5, p.climb)) : 0, -p.heading, flies ? -Math.max(-1.1, Math.min(1.1, p.turn * 5)) : 0, 'YXZ'); }
    }
  }
}
