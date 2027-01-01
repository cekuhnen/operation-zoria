import * as THREE from 'three';
import type { Vec3 } from '../sim/math';
import type { Breakup, Chunk, Fragile } from '../sim/breakup';
import { groundHeight, hash2, onWater } from '../sim/terrain';
import { piecesOf } from './arms';
import { SKINS } from './dronePieces';
import type { Put, Surface } from './fire';
import { solid } from './light';
import { Shape } from './shape';

/** Something that has just come off an aircraft, in the axes of its model. With a `mesh` it is a real piece of it, which lies around its own middle; without one it is a scrap of skin. */
export interface Shed { at: THREE.Vector3; /** The way it is thrown, in metres a second. */ out: THREE.Vector3; size: number; mesh?: THREE.Mesh }
interface Piece { born: number; pos: Vec3; vel: Vec3; turn: THREE.Quaternion; axis: THREE.Vector3; spin: number; slow: number; size: number; /** How narrow a scrap is. */ thin: number; tone: number; mesh?: THREE.Mesh; /** Of a jet on the ground: how high its middle lies there, how it is turned then, and since when. */ stays?: { y: number; since: number | null; turn: THREE.Quaternion }; /** Of a drone: it lands, and stays. */ part?: Part }
/** `burns`: until when it is on fire. `rest`: since when it lies still, and how. */
interface Part { kind: Fragile; chunk: Chunk; bounce: number; swirl: number; thin: number; burns: number; hops: number; seed: number; trail: { x: number; y: number; z: number; time: number }[]; rest: { time: number; turn: THREE.Quaternion } | null; grown: number }

const G = 9.81;
/** Scraps drawn at most, and seconds after which scraps and pieces are gone. Whole pieces are few and fall for longer. */
const MOST = 320, LIFE = { scrap: 5, piece: 25 };
/** Pieces of drones that lie on the ground at most: then the oldest goes. And from how far away they are still drawn there. */
const LYING = 90, NEAR = 3000;
/** The same for pieces of jets that stood on the ground, where the smallest go first, and how large they must be to stay at all. */
const STREWN = { most: 50, size: 1 };
/** How each piece falls. `slow`: how strongly the air brakes it, so that a wing sails down at about 20 m/s and an engine drops like a stone. `swirl`: metres it circles while it sails. `bounce`: what is left of its fall. */
const FALLS: Record<Chunk, { slow: number; spin: number; swirl: number; bounce: number }> = {
  tail: { slow: 0.24, spin: 6, swirl: 0, bounce: 0.22 }, nose: { slow: 0.12, spin: 4, swirl: 0, bounce: 0.18 }, body: { slow: 0.18, spin: 5, swirl: 0, bounce: 0.22 }, engine: { slow: 0.13, spin: 8, swirl: 0, bounce: 0.25 },
  left: { slow: 0.48, spin: 7, swirl: 1.6, bounce: 0.3 }, right: { slow: 0.48, spin: 7, swirl: 1.6, bounce: 0.3 }, leftfin: { slow: 0.75, spin: 11, swirl: 0.9, bounce: 0.35 }, rightfin: { slow: 0.75, spin: 11, swirl: 0.9, bounce: 0.35 }, prop: { slow: 0.55, spin: 24, swirl: 0.7, bounce: 0.4 },
};
const UP = new THREE.Vector3(0, 1, 0);
/** Bare metal outside, green primer inside. */
const TONES = [0xb4bbc0, 0x8f979d, 0x6a6f55, 0x3a3d3e].map(c => new THREE.Color(c));

/** Pieces of aircraft in the air. The wind of flight stops small ones at once, while a wing goes on for a long way. */
export class Debris {
  readonly group = new THREE.Group();
  private scraps: THREE.InstancedMesh;
  private list: Piece[] = [];
  /** Where each aircraft was last, for its speed. */
  private last = new Map<string, { pos: Vec3; time: number; vel: Vec3 }>();
  private n = 0;
  private now = 0;
  /** Breakups that are already in the air. */
  private known = new WeakSet<Breakup>();
  /** Where pieces have just struck the ground. */
  private dust: { x: number; y: number; z: number; time: number; size: number; tone: number }[] = [];

  /** `grow`: how much larger than it is something small is drawn, this far away. */
  constructor(private grow: (kind: Fragile, metres: number) => number = () => 1, private surface: (x: number, z: number) => Surface = () => 'earth') {
    const s = new Shape(), ring = [[-0.62, -0.2], [-0.2, -0.16], [-0.05, -0.46], [0.24, -0.2], [0.7, -0.3], [0.42, 0.02], [0.5, 0.36], [0.08, 0.18], [-0.3, 0.42], [-0.34, 0.1]];
    // Bent a little, so that it glints as it turns
    ring.forEach(([x, y], i) => { const [X, Y] = ring[(i + 1) % ring.length]; s.tri([0, 0, 0.08], [x, y, x * x * 0.4], [X, Y, X * X * 0.4], 0xffffff); });
    this.scraps = new THREE.InstancedMesh(s.geometry(), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), MOST);
    this.scraps.count = 0; this.scraps.frustumCulled = false; this.scraps.setColorAt(0, TONES[0]);
    this.group.add(solid(this.scraps, false, false));
  }

  /** Follow this aircraft, and take over what has come off it. `ground`: how high the ground is below one that stands there, and whether it burnt. Its pieces stay. */
  take(key: string, pos: Vec3, att: THREE.Quaternion, shed: Shed[], time: number, ground?: { y: number; burnt: boolean }) {
    const was = this.last.get(key), dt = was ? time - was.time : 0;
    // Its own speed goes with every piece.
    const vel = was && dt > 0 && dt < 0.5 ? { x: (pos.x - was.pos.x) / dt, y: (pos.y - was.pos.y) / dt, z: (pos.z - was.pos.z) / dt } : was && dt === 0 ? was.vel : { x: 0, y: 0, z: 0 };
    this.last.set(key, { pos: { ...pos }, time, vel });
    for (const s of shed.splice(0)) {
      const k = this.n++, odd = (i: number) => hash2(k * 7 + 300, i * 13 + 40), at = s.at.clone().applyQuaternion(att), out = s.out.clone().applyQuaternion(att), large = !!s.mesh;
      this.list.push({
        born: time, pos: { x: pos.x + at.x, y: pos.y + at.y, z: pos.z + at.z }, vel: { x: vel.x + out.x, y: vel.y + out.y, z: vel.z + out.z }, turn: large ? att.clone() : new THREE.Quaternion().setFromEuler(new THREE.Euler(odd(1) * 6, odd(2) * 6, odd(3) * 6)),
        axis: new THREE.Vector3(odd(4) - 0.5, odd(5) - 0.5, odd(6) - 0.5).normalize(), spin: (large ? 5 / Math.max(1, s.size * 0.7) : 9 + 14 * odd(7)) * (odd(8) < 0.5 ? -1 : 1), slow: large ? Math.max(0.12, 0.75 / Math.max(1, s.size * 0.6)) : 0.9 + 0.7 * odd(9), size: s.size, thin: 0.35 + 0.75 * odd(11), tone: Math.floor(odd(10) * TONES.length), mesh: s.mesh,
      });
      if (!s.mesh) continue;
      this.group.add(solid(s.mesh, !!ground, false));
      if (!ground || s.size < STREWN.size) continue;
      const box = new THREE.Box3().setFromBufferAttribute(s.mesh.geometry.getAttribute('position') as THREE.BufferAttribute);
      // A fin or a rudder falls over on its side.
      const wide = box.getSize(new THREE.Vector3()), side = wide.x < wide.y * 0.6;
      this.list.at(-1)!.stays = { y: ground.y + (side ? box.max.x : -box.min.y * 0.9), since: null, turn: att.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), side ? Math.PI / 2 : (odd(10) - 0.5) * 0.3)) };
      if (ground.burnt) (s.mesh.material as THREE.MeshLambertMaterial).color.setHex(0x2b2724);
    }
  }

  /** A drone comes apart: its own pieces fly on from here. Some wings sail down in circles, others tumble and fall faster. */
  crumble(b: Breakup, time: number, eye: THREE.Vector3) {
    if (this.known.has(b)) return;
    this.known.add(b);
    // Where it happened is part of the draw: the first hit of a flight does not look like the first hit of the last one.
    const own = b.id * 31 + Math.round(b.pos.x * 8 + b.pos.z * 3);
    const att = new THREE.Quaternion(b.att.x, b.att.y, b.att.z, b.att.w), g = this.grow(b.kind, Math.hypot(b.pos.x - eye.x, b.pos.y - eye.y, b.pos.z - eye.z)), cuts = piecesOf(b.kind), foam = b.kind === 'decoy' ? 2 : b.kind === 'cruise' ? 0.65 : 1, lazy = b.kind === 'cruise' ? 0.65 : 1;
    const fast = Math.hypot(b.vel.x, b.vel.y, b.vel.z) || 1, flat = Math.hypot(b.vel.x, b.vel.z) / fast, floor = b.how === 'ground' ? b.pos.y + 0.4 : -Infinity;
    /** How far everything flies onwards out of this impact: it stays in a heap, or is strewn along the way. */
    const onwards = 0.4 + 1.4 * hash2(own, 77);
    /** Where it starts and how fast. Out of the ground it jumps onwards, further after a shallow impact; out of a fireball in all directions. */
    const start = (odd: (k: number) => number, at: THREE.Vector3, light: number) => {
      const a = odd(1) * Math.PI * 2, from = at.clone().multiplyScalar(g).applyQuaternion(att), out = new THREE.Vector3();
      let keep = 1;
      if (b.how === 'air') out.copy(at).setZ(0).normalize().multiplyScalar((2 + 7 * odd(2)) * b.force).add(new THREE.Vector3((odd(3) - 0.5) * 4, -1 + 6 * odd(4), 1 + 7 * odd(5))).applyQuaternion(att);
      else if (b.how === 'blast') { const h = odd(2) * 2 - 0.8, r = Math.sqrt(Math.max(0, 1 - h * h)); out.set(Math.cos(a) * r, h, Math.sin(a) * r).multiplyScalar((8 + 20 * odd(3)) * light * b.force); keep = 0.7 + 0.3 * odd(4); }
      else { out.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar((1.5 + 7 * odd(2)) * light * b.force); out.y = (4 + 10 * odd(3)) * light * b.force; keep = (0.12 + 0.4 * odd(4)) * flat * onwards; }
      return { pos: { x: b.pos.x + from.x, y: Math.max(floor, b.pos.y + from.y), z: b.pos.z + from.z }, vel: { x: b.vel.x * keep + out.x, y: (b.how === 'ground' ? 0 : b.vel.y * keep) + out.y, z: b.vel.z * keep + out.z } };
    };
    for (const chunk of b.chunks) {
      const cut = cuts.get(chunk); if (!cut) continue;
      const seed = this.n++, odd = (k: number) => hash2(own + seed * 7 + 500, k * 13 + 70), f = FALLS[chunk], sails = f.swirl > 0 && odd(25) < 0.7;
      const mesh = new THREE.Mesh(cut.geometry, b.how === 'air' ? SKINS.clean : SKINS.burnt), burns = b.hot && (chunk === 'engine' || chunk === 'body' || chunk === 'tail' || odd(9) < 0.45);
      this.list.push({
        born: time, ...start(odd, cut.mid, sails ? 1.25 : 0.85), turn: att.clone(), axis: sails ? new THREE.Vector3((odd(5) - 0.5) * 0.9, 1, (odd(6) - 0.5) * 0.9).normalize() : new THREE.Vector3(1, (odd(5) - 0.5) * 0.8, (odd(6) - 0.5) * 0.8).normalize(),
        spin: f.spin * lazy * (0.35 + 1.4 * odd(7)) * (odd(8) < 0.5 ? -1 : 1), slow: f.slow * foam * (sails || !f.swirl ? 0.75 + 0.5 * odd(10) : 0.6 + 0.2 * odd(10)), size: cut.size, thin: 1, tone: 0, mesh,
        part: { kind: b.kind, chunk, bounce: f.bounce * (0.5 + odd(26)), swirl: sails ? f.swirl * (0.4 + 1.5 * odd(27)) : 0, thin: cut.thin, burns: burns ? time + 5 + 9 * odd(11) : 0, hops: 0, seed, trail: [], rest: null, grown: g },
      });
      this.group.add(solid(mesh, true, false));
    }
    for (let i = 0; i < b.scraps; i++) {
      const seed = this.n++, odd = (k: number) => hash2(own + seed * 5 + 900, k * 13 + 90);
      this.list.push({
        born: time, ...start(odd, new THREE.Vector3((odd(20) - 0.5) * 1.6, 0, (odd(21) - 0.5) * 2), 1.5), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(odd(12) * 6, odd(13) * 6, odd(14) * 6)), axis: new THREE.Vector3(odd(15) - 0.5, odd(16) - 0.5, odd(17) - 0.5).normalize(),
        spin: 9 + 14 * odd(18), slow: 0.8 + 0.7 * odd(19), size: (0.08 + 0.26 * odd(22) ** 2) * Math.min(4, g), thin: 0.35 + 0.75 * odd(23), tone: Math.floor(odd(24) * TONES.length),
      });
    }
    const lying = this.list.filter(p => p.part);
    if (lying.length > LYING) { const old = new Set(lying.slice(0, lying.length - LYING)); for (const p of old) this.drop(p); this.list = this.list.filter(p => !old.has(p)); }
  }

  /** It meets the ground: it jumps on, or stays where it is. Water takes it. False once it is gone. */
  private land(p: Piece, part: Part, at: THREE.Vector3, q: THREE.Quaternion, time: number): boolean {
    const t = time - p.born, left = Math.exp(-p.slow * t), ground = groundHeight(at.x, at.z), wet = ground <= 0 || onWater(at.x, at.z), fall = p.vel.y * left - G / p.slow * (1 - left), on = wet ? 'water' : this.surface(at.x, at.z);
    this.dust.push({ x: at.x, y: ground, z: at.z, time, size: Math.min(2.2, p.size * 0.6) * Math.min(1, 0.3 + Math.abs(fall) / 25) * Math.min(3, Math.max(1, part.grown)), tone: on === 'water' || on === 'snow' ? 1.9 : on === 'rock' ? 0.9 : 0.6 });
    if (wet) { this.drop(p); return false; }
    const up = Math.abs(fall) * part.bounce, vx = p.vel.x * left * 0.5, vz = p.vel.z * left * 0.5;
    at.y = ground; p.pos = { x: at.x, y: ground, z: at.z }; p.turn = q.clone(); p.born = time;
    if (part.hops++ < 3 && (up > 1.2 || Math.hypot(vx, vz) > 5)) { p.vel = { x: vx, y: Math.max(1.5, up), z: vz }; p.spin *= 0.75; p.axis.set(vz, 0.3, -vx).normalize(); part.swirl = 0; return true; }
    // Flat on the slope, whichever way round it came
    const e = 0.8, slope = new THREE.Vector3(groundHeight(at.x - e, at.z) - groundHeight(at.x + e, at.z), 2 * e, groundHeight(at.x, at.z - e) - groundHeight(at.x, at.z + e)).normalize(), ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
    const lie = new THREE.Quaternion().setFromUnitVectors(UP, slope).multiply(new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(-ahead.x, -ahead.z)));
    const roll = part.chunk.endsWith('fin') && part.kind !== 'cruise' ? Math.PI / 2 : part.chunk === 'prop' ? 0 : (hash2(part.seed, 5) - 0.5) * 0.3 + (hash2(part.seed, 6) < 0.5 ? Math.PI : 0);
    lie.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
    if (part.chunk === 'prop') lie.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2));
    part.rest = { time, turn: lie };
    return true;
  }

  /** Flames and smoke behind burning pieces, and dust where they strike. `eye` is where you are. */
  smoke(put: Put, eye: THREE.Vector3, time: number) {
    for (const p of this.list) {
      const s = p.part; if (!s || !s.burns) continue;
      const wide = Math.min(4, s.grown);
      for (const [k, o] of s.trail.entries()) {
        const old = time - o.time, odd = hash2(k + Math.round(o.time * 50), s.seed), left = 1 - old / 1.6; if (left <= 0) continue;
        // Something fast leaves gaps between the places it was seen at: they are filled, so that it is one trail.
        const q = s.trail[k + 1] ?? o, r = (0.22 + 0.75 * old) * wide * (0.75 + 0.5 * odd), n = Math.min(5, Math.max(1, Math.ceil(Math.hypot(q.x - o.x, q.y - o.y, q.z - o.z) / (r * 1.3))));
        for (let i = 0; i < n; i++) { const f = i / n; put(o.x + (q.x - o.x) * f - eye.x + old * 0.8, o.y + (q.y - o.y) * f - eye.y + old * 1.1, o.z + (q.z - o.z) * f - eye.z, r, o.time < s.burns ? 1.2 - old * 3.4 : 0, 0.75 * left, (odd + i * 0.31) % 1, 0.06); }
      }
      const at = s.rest && p.pos; if (!at) continue;
      // It burns out where it lies.
      const dying = Math.min(1, (s.burns + 14 - time) / 8); if (dying <= 0) continue;
      for (let k = 0; k < 7; k++) { const a = time * 0.45 + k / 7, f = a % 1, odd = hash2(k + s.seed * 9, Math.floor(a)); put(at.x - eye.x + f * f * 2.5 + (odd - 0.5) * 0.5, at.y - eye.y + 0.2 + f * 4.5, at.z - eye.z + (odd - 0.5) * 0.6, 0.3 + f * 1.1, (1 - f * 2.6) * dying, (1 - f) * 0.7 * dying, odd, 0.08); }
    }
    this.dust = this.dust.filter(d => time - d.time < 1.8);
    for (const d of this.dust) {
      const t = time - d.time, spread = 1 - Math.exp(-t * 4);
      for (let k = 0; k < 6; k++) { const odd = hash2(k + Math.round(d.x * 9), Math.round(d.z * 9)), a = k * 1.05 + odd * 2; put(d.x - eye.x + Math.cos(a) * d.size * spread + t * 0.8, d.y - eye.y + d.size * (0.2 + spread * (0.3 + odd * 0.9)), d.z - eye.z + Math.sin(a) * d.size * spread, d.size * (0.3 + 0.55 * spread), 0, 0.6 * (1 - t / 1.8), odd, d.tone); }
    }
  }

  /** The target camera looks closely, so pieces get their real size back, or a little more. Returns how to undo it. */
  closer(most: (kind: Fragile) => number) {
    const were = this.list.filter(p => p.part).map(p => [p.mesh!, p.mesh!.scale.x, most(p.part!.kind)] as const);
    for (const [m, was, top] of were) m.scale.setScalar(Math.min(was, top));
    return () => { for (const [m, was] of were) m.scale.setScalar(was); };
  }

  update(time: number, eye: THREE.Vector3) {
    // Another flight, or a replay: nothing of the old one is left.
    if (time < this.now) { for (const p of this.list) this.drop(p); this.list = []; this.dust = []; this.last.clear(); }
    this.now = time;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), size = new THREE.Vector3(), fresh = this.list.filter(p => !p.mesh).slice(-MOST);
    let n = 0;
    const place = (p: Piece) => {
      const t = time - p.born, f = (1 - Math.exp(-p.slow * t)) / p.slow;
      at.set(p.pos.x + p.vel.x * f, p.pos.y + p.vel.y * f - G / p.slow * (t - f), p.pos.z + p.vel.z * f);
      // A wing sails down in circles.
      if (p.part?.swirl) { const w = p.part.swirl * Math.min(1, t * 0.7); at.x += w * Math.sin(t * 3.1 + p.part.seed) - w * Math.sin(p.part.seed); at.z += w * Math.cos(t * 3.1 + p.part.seed) - w * Math.cos(p.part.seed); }
      q.setFromAxisAngle(p.axis, p.spin * t).multiply(p.turn);
    };
    const strewn = this.list.filter(p => p.stays);
    if (strewn.length > STREWN.most) { const old = new Set(strewn.sort((a, b) => a.size - b.size).slice(0, strewn.length - STREWN.most)); for (const p of old) this.drop(p); this.list = this.list.filter(p => !old.has(p)); }
    this.list = this.list.filter(p => {
      if (p.stays && p.mesh) { this.lie(p, p.stays, p.mesh, place, at, q, time, eye); return true; }
      if (p.part) return this.follow(p, p.part, place, at, q, time, eye);
      const old = time - p.born > (p.mesh ? LIFE.piece : LIFE.scrap);
      if (!old) place(p);
      if (old || at.y < groundHeight(at.x, at.z)) { this.drop(p); return false; }
      p.mesh?.position.copy(at).sub(eye); p.mesh?.quaternion.copy(q);
      return true;
    });
    for (const p of fresh) {
      if (time - p.born > LIFE.scrap) continue;
      place(p);
      this.scraps.setMatrixAt(n, m.compose(at.sub(eye), q, size.set(p.size, p.size * p.thin, p.size))); this.scraps.setColorAt(n++, TONES[p.tone]);
    }
    this.scraps.count = n;
    if (n) { this.scraps.instanceMatrix.needsUpdate = true; if (this.scraps.instanceColor) this.scraps.instanceColor.needsUpdate = true; }
    for (const [key, l] of this.last) if (time - l.time > 5) this.last.delete(key);
  }
  /** One piece of a jet that stands on the ground: it drops beside it, and lies there. */
  private lie(p: Piece, s: NonNullable<Piece['stays']>, m: THREE.Mesh, place: (p: Piece) => void, at: THREE.Vector3, q: THREE.Quaternion, time: number, eye: THREE.Vector3) {
    if (s.since === null) {
      place(p);
      if (at.y <= s.y && time > p.born) { s.since = time; p.pos = { x: at.x, y: s.y, z: at.z }; p.turn = q.clone(); this.dust.push({ x: at.x, y: s.y, z: at.z, time, size: Math.min(2.2, p.size * 0.4), tone: 0.6 }); }
    }
    if (s.since !== null) { at.set(p.pos.x, s.y, p.pos.z); q.copy(p.turn).slerp(s.turn, Math.min(1, (time - s.since) * 4)); }
    m.visible = s.since === null || Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z) < NEAR * 2;
    m.position.copy(at).sub(eye); m.quaternion.copy(q);
  }
  /** One piece of a drone, in the air or on the ground. */
  private follow(p: Piece, s: Part, place: (p: Piece) => void, at: THREE.Vector3, q: THREE.Quaternion, time: number, eye: THREE.Vector3) {
    if (!s.rest) {
      place(p);
      if (at.y < groundHeight(at.x, at.z) && !this.land(p, s, at, q, time)) return false;
    }
    if (s.rest) { at.set(p.pos.x, p.pos.y, p.pos.z); q.copy(p.turn).slerp(s.rest.turn, Math.min(1, (time - s.rest.time) * 5)); }
    const m = p.mesh!, far = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z), settled = s.rest ? Math.min(1, time - s.rest.time) : 0, g = this.grow(s.kind, far);
    // In the air it is as large as the drone it came from. On the ground that would look wrong beside houses.
    s.grown = g + (Math.min(g, 2) - g) * settled;
    if (s.burns && !s.rest && (!s.trail.length || time - s.trail.at(-1)!.time > 0.045)) s.trail.push({ x: at.x, y: at.y, z: at.z, time });
    while (s.trail.length && time - s.trail[0].time > 1.6) s.trail.shift();
    m.visible = !s.rest || far < NEAR;
    m.scale.setScalar(s.grown); m.quaternion.copy(q); m.position.copy(at).sub(eye); m.position.y += s.thin * s.grown * settled;
    return true;
  }
  /** Pieces of drones: in the air, and lying on the ground. */
  get pieces() { const all = this.list.filter(p => p.part), lie = all.filter(p => p.part!.rest).length; return { flying: all.length - lie, lying: lie }; }
  /** Pieces in the air now: large ones and scraps. */
  get count() { const large = this.list.filter(p => p.mesh).length; return { large, small: this.list.length - large }; }
  private drop(p: Piece) { if (p.mesh) { this.group.remove(p.mesh); if (!p.part) p.mesh.geometry.dispose(); } }
}
