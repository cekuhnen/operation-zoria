import { describe, expect, it } from 'vitest';
import { STEP } from '../src/sim/flight';
import { type Vec3, len, qmul, rotate, v3 } from '../src/sim/math';
import { type Flyer, VAPOUR, Vapour, dampness } from '../src/sim/vapour';

const wet = () => 1;
/** A level turn at 250 m/s with so many G for so many seconds. Plus turns right. */
function turn(g: number, damp: (p: Vec3) => number = wet, more: Partial<Flyer> = {}, seconds = 2) {
  const v = new Vapour(), side = Math.sign(g) || 1, load = Math.max(1, Math.abs(g)), bank = Math.acos(1 / load) * side, rate = 9.81 * Math.sqrt(load * load - 1) / 250 * side;
  let heading = 0, f: Flyer = { key: 'you', kind: 'gripen', pos: v3(0, 1000, 0), att: { x: 0, y: 0, z: 0, w: 1 }, ...more };
  const on = () => { heading += rate * STEP; f = { ...f, pos: v3(f.pos.x + Math.sin(heading) * 250 * STEP, 1000, f.pos.z - Math.cos(heading) * 250 * STEP), att: qmul({ x: 0, y: Math.sin(-heading / 2), z: 0, w: Math.cos(heading / 2) }, { x: 0, y: 0, z: Math.sin(-bank / 2), w: Math.cos(bank / 2) }) }; };
  for (let t = 0; t < seconds; t += STEP) { v.step([f], STEP, damp); on(); }
  return { v, f, on, shown: v.show([f], 1) };
}
const strongest = (s: ReturnType<Vapour['show']>) => Math.max(0, ...s.lines.flat().map(p => p.much));

describe('vapour in hard turns', () => {
  it('leaves nothing in level flight and gentle turns', () => {
    for (const g of [1, 3, 4.8]) expect(turn(g).shown).toEqual({ lines: [], veils: [] });
  });
  it('trails from both wing tips from 5 G on, stronger the harder you pull', () => {
    const at = [6, 7, 8, 9].map(g => turn(g).shown);
    for (const s of at) expect(s.lines).toHaveLength(2);
    const much = at.map(strongest);
    for (let i = 1; i < 4; i++) expect(much[i]).toBeGreaterThan(much[i - 1] + 0.1);
    expect(much[3]).toBeGreaterThan(0.95);
  });
  it('begins exactly at the tips', () => {
    const { f, shown } = turn(8);
    for (const [i, side] of [-1, 1].entries()) { const p = rotate(f.att, v3(4.21 * side, -0.22, 4.3)), e = shown.lines[i].at(-1)!; expect(len(v3(e.x - f.pos.x - p.x, e.y - f.pos.y - p.y, e.z - f.pos.z - p.z))).toBeLessThan(0.01); }
  });
  it('is bent, not a stick, and to the inside of the turn', () => {
    for (const g of [8, -8]) {
      const { f, shown } = turn(g), [line] = shown.lines, root = line.at(-1)!, to = (p: Vec3) => rotate({ x: -f.att.x, y: -f.att.y, z: -f.att.z, w: f.att.w }, v3(p.x - root.x, p.y - root.y, p.z - root.z));
      const p = to([...line].reverse().find(q => to(q).z > 20)!);
      // The way the lift points is the inside.
      expect(p.y).toBeGreaterThan(5);
    }
  });
  it('mists the wings only above 7 G', () => {
    expect(turn(6.8).shown.veils).toHaveLength(0);
    expect(turn(8.6).shown.veils[0].much).toBeGreaterThan(0.9);
  });
  it('fades once you ease off', () => {
    const { v, f } = turn(9); let g = f; const to = rotate(f.att, v3(0, 0, -250));
    for (let t = 0; t < VAPOUR.life + 0.6; t += STEP) { v.step([g], STEP, wet); g = { ...g, pos: v3(g.pos.x + to.x * STEP, g.pos.y + to.y * STEP, g.pos.z + to.z * STEP) }; if (t > 0.5) expect(v.show([g], 1).veils).toHaveLength(0); }
    expect(v.show([g], 1).lines).toHaveLength(0);
  });
  it('holds for enemies too, but not for wrecks and drones', () => {
    for (const kind of ['su35', 'su57', 'mig29', 'redmig29', 'f35', 'f16', 'su34', 'su25', 'redsu25']) expect(turn(8, wet, { key: 'x', kind }).shown.lines).toHaveLength(2);
    expect(turn(8, wet, { dead: true }).shown.lines).toHaveLength(0); expect(turn(8, wet, { kind: 'drone' }).shown.lines).toHaveLength(0);
  });
  it('needs damp air: low over the sea or beside clouds', () => {
    const clouds = [1650, 2650] as const;
    expect(turn(9, () => 0).shown).toEqual({ lines: [], veils: [] });
    expect(dampness(500, true, clouds)).toBe(1); expect(dampness(500, false, clouds)).toBeLessThan(dampness(500, true, clouds));
    expect(dampness(2700, false, clouds)).toBeGreaterThan(0.8); expect(dampness(4500, true, clouds)).toBeLessThan(0.3); expect(dampness(7000, true, clouds)).toBe(0);
  });
  it('shows the true curve from afar', () => {
    const { v, f } = turn(8), off = (eye: Vec3 | null) => { const [l] = v.show([f], 1, eye).lines, r = l.at(-1)!, p = [...l].reverse().find(q => len(v3(q.x - r.x, q.y - r.y, q.z - r.z)) > 30)!; return rotate({ x: -f.att.x, y: -f.att.y, z: -f.att.z, w: f.att.w }, v3(p.x - r.x, p.y - r.y, p.z - r.z)).y; };
    expect(off(f.pos)).toBeGreaterThan(5); expect(off(null)).toBeLessThan(2); expect(off(v3(f.pos.x + 1000, f.pos.y, f.pos.z))).toBeCloseTo(off(null));
  });
  it('does not take a jump for a turn', () => {
    const { v, f } = turn(1), g = { ...f, pos: v3(9000, 3000, 9000) };
    for (let i = 0; i < 5; i++) { v.step([g], STEP, wet); expect(v.show([g], 1)).toEqual({ lines: [], veils: [] }); }
  });
  it('moves without trembling between the steps', () => {
    const { v, f, on } = turn(8); void on; let a = f; const pts: Vec3[] = [];
    // The same steady turn goes on. Four pictures for each step.
    const spin = 9.81 * Math.sqrt(63) / 250 * STEP, half = { x: 0, y: Math.sin(-spin / 2), z: 0, w: Math.cos(spin / 2) };
    let vel = rotate(f.att, v3(0, 0, -250));
    for (let i = 0; i < 40; i++) {
      v.step([a], STEP, wet); vel = rotate(half, vel);
      const b = { ...a, pos: v3(a.pos.x + vel.x * STEP, a.pos.y + vel.y * STEP, a.pos.z + vel.z * STEP), att: qmul(half, a.att) };
      for (const k of [0, 0.25, 0.5, 0.75]) {
        const mix = (p: number, q: number) => p + (q - p) * k, at = { x: mix(a.att.x, b.att.x), y: mix(a.att.y, b.att.y), z: mix(a.att.z, b.att.z), w: mix(a.att.w, b.att.w) }, c = { ...a, pos: v3(mix(a.pos.x, b.pos.x), mix(a.pos.y, b.pos.y), mix(a.pos.z, b.pos.z)), att: at };
        const line = v.show([c], k).lines[0], r = line.at(-1)!, rel = line.map(p => rotate({ x: -at.x, y: -at.y, z: -at.z, w: at.w }, v3(p.x - r.x, p.y - r.y, p.z - r.z)));
        let n = rel.length - 1; while (rel[n].z < 15) n--;
        const p = rel[n], q = rel[n + 1], m = (15 - q.z) / (p.z - q.z); if (i > 5) pts.push(v3(q.x + (p.x - q.x) * m, q.y + (p.y - q.y) * m, 0));
      }
      a = b;
    }
    for (let i = 1; i < pts.length; i++) expect(len(v3(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, 0))).toBeLessThan(0.08);
  });
});
