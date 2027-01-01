import { type Vec3, clamp, dot, len, lerp, norm, rotate, scale, v3 } from './math';
import type { Flyer, Wisp } from './vapour';

/** White trails behind engines in the cold air high up. They change only what you see: no radar, missile or pilot uses them.
 * `cold`: metres at which they begin and are at their fullest. Real ones often need 8 km, in arctic winter much less; here all the fights that are high up should show them.
 * `life`: seconds until they are gone. `forms`: seconds behind the engine until the steam has frozen, so there is a gap behind the jet. */
export const CONTRAIL = { cold: [4000, 5000], life: 90, forms: [0.1, 0.5],
  /** Behind a large aircraft the outer trails are drawn into the inner ones within about so many seconds. */ joins: 5,
  /** A point every so many seconds while fresh. After `fresh` seconds only those are kept that a bend (radians) or a long gap needs. */ every: 0.1, fresh: 1, bend: 0.07, gap: 1.5 } as const;

/** Where the engines are: metres to the side, up, and back from the middle, and to which side their trails move. */
interface Engine { at: readonly [number, number, number]; to: number }
const one = (back: number): Engine[] => [{ at: [0, 0, back], to: 0 }];
const BEAR: Engine[] = [-13, -6.4, 6.4, 13].map(x => ({ at: [x, -0.2, 6], to: Math.sign(x) * 8 }));
const ENGINES: Record<string, Engine[] | undefined> = {
  gripen: one(6.5), f16: one(6.5), f35: one(6.5), mig29: one(7.5), redmig29: one(7.5), su35: one(9.5), su57: one(8.75), su34: one(10), su25: one(4.6), redsu25: one(4.6), su24: one(10), mig31: one(10), tu95: BEAR,
  tp84: [-7.3, 7.3].map(x => ({ at: [x, 1.7, 0], to: x })), globaleye: [-2.46, 2.46].map(x => ({ at: [x, 0.28, 9.3], to: x })), cargojet: [-7.9, 7.9].map(x => ({ at: [x, -2.75, 0], to: x })),
};
export const coldness = (y: number) => clamp((y - CONTRAIL.cold[0]) / (CONTRAIL.cold[1] - CONTRAIL.cold[0]), 0, 1);

/** Where the aircraft was, which way was right, which way it flew, how strong the trail is, and metres flown. */
interface Mark { pos: Vec3; right: Vec3; up: Vec3; way: Vec3; born: number; much: number; run: number }
interface Trail { key: string; engines: Engine[]; marks: Mark[]; /** So many marks are thinned out already. */ settled: number; pos: Vec3; seen: number; open: boolean }

export class Contrails {
  private trails: Trail[] = [];
  private now = 0;
  private count = 0;
  private dt = 1 / 60;
  clear() { this.trails = []; }

  /** Once for every step of the simulation, with where everyone is as it begins. */
  step(all: readonly Flyer[], dt: number) {
    this.count++; this.now += dt; this.dt = dt;
    for (const f of all) {
      const engines = ENGINES[f.kind];
      if (!engines) continue;
      const much = f.dead ? 0 : coldness(f.pos.y);
      let t = this.trails.find(t => t.open && t.key === f.key);
      if (t && (!much || t.seen !== this.count - 1 || Math.hypot(f.pos.x - t.pos.x, f.pos.y - t.pos.y, f.pos.z - t.pos.z) > 1500 * dt)) { t.open = false; t = undefined; }
      if (!much) continue;
      if (!t) this.trails.push(t = { key: f.key, engines, marks: [], settled: 0, pos: { ...f.pos }, seen: this.count, open: true });
      const last = t.marks.at(-1);
      if (!last || this.now - last.born >= CONTRAIL.every - dt / 2) {
        const gone = last ? v3(f.pos.x - last.pos.x, f.pos.y - last.pos.y, f.pos.z - last.pos.z) : v3();
        t.marks.push({ pos: { ...f.pos }, right: rotate(f.att, v3(1, 0, 0)), up: rotate(f.att, v3(0, 1, 0)), way: last && len(gone) > 0.1 ? norm(gone) : rotate(f.att, v3(0, 0, -1)), born: this.now, much, run: (last?.run ?? 0) + len(gone) });
      }
      t.pos = { ...f.pos }; t.seen = this.count;
    }
    for (const t of this.trails) {
      const { marks } = t;
      if (t.seen !== this.count) t.open = false;
      while (t.settled < marks.length && this.now - marks[t.settled].born > CONTRAIL.fresh) {
        const m = marks[t.settled], kept = marks[t.settled - 1];
        // The last mark of a trail that has ended stays, or the trail would get shorter.
        const plain = kept && t.settled < marks.length - 1 && m.born - kept.born < CONTRAIL.gap && dot(m.way, kept.way) > Math.cos(CONTRAIL.bend) && Math.abs(m.much - kept.much) < 0.1;
        if (plain) marks.splice(t.settled, 1); else t.settled++;
      }
      while (marks.length && this.now - marks[0].born > CONTRAIL.life) { marks.shift(); t.settled = Math.max(0, t.settled - 1); }
    }
    this.trails = this.trails.filter(t => t.open || t.marks.length > 1);
  }

  /** What to draw with everyone where the picture has them, `part` of a step (0 to 1) after the last one remembered. */
  show(all: readonly Flyer[], part: number): Wisp[][] {
    const out: Wisp[][] = [], now = this.now - this.dt * (1 - part);
    for (const t of this.trails) {
      const f = t.open ? all.find(f => f.key === t.key && !f.dead) : undefined, end = t.marks.at(-1);
      if (!end) continue;
      const marks = f ? [...t.marks, { ...end, pos: f.pos, right: rotate(f.att, v3(1, 0, 0)), up: rotate(f.att, v3(0, 1, 0)), born: now, run: end.run + Math.hypot(f.pos.x - end.pos.x, f.pos.y - end.pos.y, f.pos.z - end.pos.z) }] : t.marks;
      if (marks.length < 2) continue;
      for (const { at: [x, y, back], to } of t.engines) out.push(marks.map(m => {
        const age = Math.max(0, now - m.born), aside = lerp(to, x, Math.exp(-age / CONTRAIL.joins * 2)), r = scale(m.right, aside), formed = clamp((age - CONTRAIL.forms[0]) / (CONTRAIL.forms[1] - CONTRAIL.forms[0]), 0, 1);
        return { x: m.pos.x + r.x + m.up.x * y - m.way.x * back, y: m.pos.y + r.y + m.up.y * y - m.way.y * back, z: m.pos.z + r.z + m.up.z * y - m.way.z * back, age, much: m.much * formed, along: m.run };
      }));
    }
    return out;
  }
}
