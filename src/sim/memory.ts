import { type Flight, axes } from './flight';
import type { Fix } from './intercept';
import { type Vec3, dot, len, v3 } from './math';
import { type Track, clearLine, sourceOf } from './radar';
import type { Side } from './identity';
import type { Trace } from './radarHunt';
import { groundHeight } from './terrain';

/** What a pilot sees with bare eyes: how far away by size, and how far off the nose, which is as far as the head and shoulders turn in the cockpit. */
export const EYES = { drone: 1500, helicopter: 4000, fighter: 5000, striker: 6000, bomber: 12000, turn: 150 * Math.PI / 180 };
export type Size = Exclude<keyof typeof EYES, 'turn'>;
/** Seconds until something lost from sight is forgotten. */
export const FADE = 60;

/** Can you turn your head far enough to look there? */
export function inView(s: Flight, at: Vec3) {
  const d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z);
  return dot(d, axes(s.att).fwd) >= Math.cos(EYES.turn) * len(d);
}
/** Do you see an aircraft here? Not behind the tail, not through a hill, and not from far away. */
export function eyesOn(s: Flight, at: Vec3, size: Size = 'drone') {
  return Math.hypot(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z) < EYES[size] && inView(s, at) && clearLine(s.pos, at);
}

/** Where drones were when you last knew it. A mark stays at that place and fades: nobody knows where the drone has gone since. */
export class Memory {
  private readonly last = new Map<number, { pos: Vec3; time: number }>();
  clear() { this.last.clear(); }
  /** `known`: where it is now as far as your own eyes and sensors tell. Null while they do not, `gone` once it no longer flies. */
  note(id: number, known: Vec3 | null | 'gone', time: number) {
    if (known === 'gone') this.last.delete(id); else if (known) this.last.set(id, { pos: { ...known }, time });
  }
  /** Seconds since you lost it, or null once it is forgotten or if you never knew of it. */
  age(id: number, time: number) { const m = this.last.get(id); return m && time - m.time < FADE ? time - m.time : null; }
  /** What STEER leads back to. */
  fix(id: number, name: string, time: number): Fix | null {
    const age = this.age(id, time);
    return age === null ? null : { source: 'SEARCH', name, pos: { ...this.last.get(id)!.pos }, vel: v3(), mark: { age, live: false } };
  }
  /** The same for the map. */
  trace(id: number, name: string, time: number, chosen: boolean): Trace | null {
    const age = this.age(id, time);
    return age === null ? null : { id, name, pos: { ...this.last.get(id)!.pos }, reach: 0, shape: [], age, live: false, fixed: false, chosen, fade: 1 - age / FADE };
  }
}

/** An enemy aircraft that somebody can know about. */
export interface Plane { pos: Vec3; vel: Vec3; size: Size }
export type Planes = readonly (readonly [id: number, plane: Plane | null])[];
/** Below this many metres above the ground a fighter hides from the radars on the ground: only every third report has it, unless a friend sees it. */
export const LOW = { height: 300, every: 3 };

/**
 * What you know about the enemy's aircraft. What your eyes or your radar have is exact. The rest is as old as the last report, or as the moment you lost it, whichever came later.
 * A mark stays where it was and fades. Only the one you chose is never forgotten, so that STEER can lead you back to it.
 */
export class Picture {
  private readonly own = new Map<number, { pos: Vec3; time: number; live: boolean }>();
  private readonly told = new Map<number, { pos: Vec3; vel: Vec3; time: number }>();
  private glance = 0;
  private round = 0;
  private since = 0;
  constructor(private readonly level: { report: number; fade: number }) {}

  /** What you see with your eyes or hold on radar now. Whoever is new has just been reported. */
  watch(s: Flight, planes: Planes, tracks: (Track | null)[], time: number, dt: number) {
    if ((this.glance -= dt) > 0) return;
    this.glance = 0.2;
    for (const [id, p] of planes) {
      if (!p) { this.own.delete(id); this.told.delete(id); continue; }
      if (!this.told.has(id)) this.hear(id, p, time);
      const track = tracks[id], pos = eyesOn(s, p.pos, p.size) ? p.pos : track?.pos, last = this.own.get(id);
      if (pos) this.own.set(id, { pos: { ...pos }, time, live: true }); else if (last) last.live = false;
    }
  }
  private hear(id: number, p: Plane, time: number) { this.told.set(id, { pos: { ...p.pos }, vel: { ...p.vel }, time }); }
  /** A report about all of them. `seen`: a friend has this one in sight. `all`: also those that fly low. */
  tell(planes: Planes, time: number, all = false, seen: (p: Plane) => boolean = () => false) {
    const low = this.round++ % LOW.every > 0 && !all;
    for (const [id, p] of planes) if (p && !(low && p.size === 'fighter' && p.pos.y - groundHeight(p.pos.x, p.pos.z) < LOW.height && !seen(p))) this.hear(id, p, time);
  }
  /** For missions without a rhythm of their own: watch, and hear a report from time to time. */
  step(s: Flight, planes: Planes, tracks: (Track | null)[], time: number, dt: number, seen?: (p: Plane) => boolean) {
    this.watch(s, planes, tracks, time, dt);
    if ((this.since += dt) >= this.level.report) { this.since = 0; this.tell(planes, time, false, seen); }
  }

  /** The newest place that is known, and whether you know it yourself. */
  private newest(id: number) {
    const own = this.own.get(id), told = this.told.get(id);
    return own && !(told && told.time > own.time) ? { ...own, mine: true, vel: v3() } : told ? { ...told, mine: false } : null;
  }
  place(id: number): Vec3 | null { return this.newest(id)?.pos ?? null; }
  /** Where the displays and STEER have the chosen one. */
  fix(s: Flight, id: number, p: Plane, track: Track | null | undefined, who: { name: string; side: Side }, time: number): Fix {
    if (eyesOn(s, p.pos, p.size)) return { source: 'VISUAL', ...who, pos: { ...p.pos }, vel: { ...p.vel } };
    if (track) return { source: sourceOf(track), ...who, pos: track.pos, vel: track.vel };
    if (!this.told.has(id) && !this.own.has(id)) this.hear(id, p, time);
    const n = this.newest(id)!;
    return n.mine ? { source: 'SEARCH', ...who, pos: { ...n.pos }, vel: v3(), mark: { age: time - n.time, live: false } } : { source: 'GROUND', ...who, pos: { ...n.pos }, vel: { ...n.vel } };
  }
  /** The mark on the map of one that neither your eyes nor your radar have. */
  trace(id: number, size: Size, who: { name: string; side: Side }, time: number, chosen: boolean): Trace | null {
    const n = this.newest(id);
    if (!n || this.own.get(id)?.live) return null;
    const age = time - n.time, fade = 1 - age / (size === 'fighter' || size === 'striker' ? this.level.fade : FADE);
    return fade <= 0 && !chosen ? null : { id, ...who, pos: { ...n.pos }, reach: 0, shape: [], age, live: false, fixed: false, chosen, fade: Math.max(0, fade) };
  }
}
