import { speedText } from '../input/units';
import type { Fix, Member, Other } from '../sim/intercept';
import type { Side } from '../sim/identity';
import type { Flight } from '../sim/flight';
import { type Vec3, len, v3 } from '../sim/math';
import { behind } from '../sim/lens';
import { RADAR, type Radar, type Track, relative, sourceOf } from '../sim/radar';
import { groundHeight } from '../sim/terrain';

/** Something on a display that is not you, whoever reported it. */
export interface Contact { id: number | null; name: string; pos: Vec3; vel: Vec3; /** Your own radar holds it now. If not, it comes from your eyes, the camera or a report. */ held: boolean; chosen: boolean; source: Fix['source'] | ''; found?: true; /** Whose radar sees it for you. */ link?: string; side?: Side; /** One of your own that needs help now. */ trouble?: boolean; /** Its name is written beside its mark on the radar page. */ tag?: true }
/** Red for an enemy, amber for what nobody knows, green for a friend, and amber too for a friend in need: that one always has a ring. Where everything is a target, the chosen one is red. */
export const hueOf = (t: { chosen?: boolean; side?: Side; trouble?: boolean }) => t.side === 'friend' ? t.trouble ? '#ffb84d' : '#8ff0c4' : t.side === 'hostile' || !t.side && t.chosen ? '#ff6a4d' : '#ffb84d';


/** Too far to the side for the radar page to show it. `turn` in degrees from the nose. */
export const outside = (turn: number) => Math.abs(turn) * Math.PI / 180 > RADAR.halfWidth + 0.05;

/** Is it in the air? That decides which radar page shows it, whatever kind of mission this is. A drone just above the trees flies too. */
export const flies = (t: { pos: Vec3; vel: Vec3 }) => len(t.vel) > 30 || t.pos.y - Math.max(0, groundHeight(t.pos.x, t.pos.z)) > 30;

/** What the displays call the source. A report by radio is not called GROUND, which reads like a target on the ground. Nobody sees a target on the ground behind the jet, but its place is known. */
export const sourceWord = (t: Pick<Contact, 'source' | 'pos' | 'vel' | 'found' | 'link'>, s: Flight) => t.link ?? (t.source === 'GROUND' ? t.found ? 'KNOWN' : 'REPORTED' : t.source === 'VISUAL' && !s.onGround && !flies(t) && behind(s, t.pos) ? 'KNOWN' : t.source);

/** Your own radar has it, not only the infrared sensor. */
const holds = (t: Track | null | undefined) => !!t && !t.ir;
/** An enemy in the air that you have at this moment, by eye or by a sensor. A report or a memory is not enough. */
export const holding = (f: Fix | null | undefined) => !!f && f.side === 'hostile' && !f.mark && f.source !== 'GROUND' && f.source !== 'SEARCH' && f.source !== 'FLY TO';
/** One list out of everything that is known: the chosen target, what you see, and what only the radar holds. */
export function gather(radar: Pick<Radar, 'tracks'> & { emits?: boolean }, others: Other[], fix: Fix | null, selected: number | null, offers: (id: number) => boolean = () => true): Contact[] {
  const out: Contact[] = [], had = new Set<number>();
  // A circle to search, or a point to fly to, is not a target.
  if (fix && fix.source !== 'SEARCH' && fix.source !== 'FLY TO') {
    if (selected !== null) had.add(selected);
    out.push({ id: selected, name: fix.name, pos: fix.pos, vel: fix.vel, held: fix.source === 'RADAR' || holds(radar.tracks[selected ?? 0]), chosen: true, source: fix.source, ...(fix.found ? { found: true as const } : {}), ...(fix.link ? { link: fix.link } : {}), ...(fix.side ? { side: fix.side } : {}) });
  }
  for (const o of others) {
    if (o.id !== undefined) { if (had.has(o.id)) continue; had.add(o.id); }
    // The chosen one is among the others while STEER leads to a place, or once the fight is over.
    const t = o.id === undefined ? null : radar.tracks[o.id], chosen = o.id !== undefined && o.id === selected;
    out.push({ id: o.id ?? null, name: o.name ?? '', pos: o.pos, vel: o.vel, held: o.id === undefined ? radar.emits !== false : holds(t), chosen, source: !chosen ? '' : t ? sourceOf(t) : 'VISUAL', ...(o.side ? { side: o.side } : {}), ...(o.trouble ? { trouble: true } : {}), ...(o.tag ? { tag: true as const } : {}) });
  }
  // Without weapons nothing can be chosen, and the list of others is complete already.
  if (selected !== null) radar.tracks.forEach((t, id) => { if (t && !had.has(id) && offers(id)) out.push({ id, name: '', pos: t.pos, vel: t.vel, held: holds(t), chosen: id === selected, source: sourceOf(t) }); });
  return out;
}

/** What the head-up display and the map show: the same contacts as the radar page. `framed` is the one that gets the bracket: what you steer to, or else the chosen target, so that it stays in sight while you steer elsewhere. On the approach the needles need the room, and at a place to fly to the bracket is taken, so there it is a plain mark like the others. */
export function marks<T extends Pick<Fix, 'pos' | 'vel' | 'name' | 'source'>>(list: Contact[], steered: T | null, landing: boolean): { framed: T | Contact | null; plain: Contact[] } {
  const framed = steered ?? (landing ? null : list.find(q => q.chosen) ?? null);
  return { framed, plain: framed && framed.source !== 'FLY TO' && framed.source !== 'SEARCH' ? list.filter(q => !q.chosen) : list };
}

/** The contact nearest to where the nose points, within `cone` radians. */
export function ahead(s: Flight, list: Contact[], cone = 0.5): Contact | null {
  let best: Contact | null = null, least = cone;
  for (const t of list) {
    if (t.id === null || t.side === 'friend') continue;
    const r = relative(s, t.pos), off = Math.acos(Math.cos(r.azimuth) * Math.cos(r.elevation));
    if (off < least) { least = off; best = t; }
  }
  return best;
}

/** One of your own, or a group of them: to find them, never to aim at. */
export interface Ally { name: string; /** What it flies, where that is known. */ type?: string; pos: Vec3; vel: Vec3; /** Known at this moment, and not only from the plan. */ live: boolean; /** It needs help now. */ trouble?: boolean; /** One mark stands for all of these. */ group?: Member[] }
/** Everybody on your side that can be found: your wingmen, whoever the displays show in green, and what only the plan knows. A group counts once, under its name in the plan. */
export function allies(wings: { who: { voice: string }; pos: Vec3; vel: Vec3 }[], seen: { name?: string; type?: string; pos: Vec3; vel: Vec3; side?: Side; trouble?: boolean; group?: Member[] }[], parties: { name: string; pos: Vec3 | null; side: 'friend' | 'enemy'; place?: true }[]): Ally[] {
  const ours = parties.filter(p => p.side === 'friend' && !p.place), out: Ally[] = [], add = (name: string, t: { type?: string; pos: Vec3; vel?: Vec3; trouble?: boolean; group?: Member[] }, live: boolean) => { if (!out.some(q => q.name === name)) out.push({ name, pos: t.pos, vel: t.vel ?? v3(), live, ...(t.type ? { type: t.type } : {}), ...(t.trouble ? { trouble: true } : {}), ...(t.group ? { group: t.group } : {}) }); };
  for (const w of wings) add(w.who.voice, { type: 'GRIPEN', pos: w.pos, vel: w.vel }, true);
  for (const o of seen) if (o.side === 'friend' && o.name) add(ours.find(p => o.name === p.name || o.name!.startsWith(`${p.name} `))?.name ?? o.name, o, true);
  for (const p of ours) if (p.pos) add(p.name, { pos: p.pos }, false);
  return out;
}

/** How many one mark stands for, as in 8x, or nothing. */
export const times = (a: Pick<Ally, 'group'>) => a.group?.length ? `${a.group.length}x` : '';
/** Its name on the displays, with how many there are. */
export const called = (a: Pick<Ally, 'name' | 'group'>) => `${a.name} ${times(a)}`.trim();

/** What it flies and how fast, as for a target. What is known only from the plan has no speed. */
export function aboutAlly(a: Ally): string {
  return [a.type ?? '', a.live && len(a.vel) > 1 ? speedText(len(a.vel)) : ''].filter(Boolean).join(' ');
}

export interface Spot<T> { x: number; y: number; reach: number; what: T; chosen: boolean }
/** Which of several marks a tap means: the nearest. Tapping a crowd again goes on to the next one in it. */
export function under<T>(spots: Spot<T>[], x: number, y: number): Spot<T> | null {
  const near = spots.map(p => ({ p, d: Math.hypot(p.x - x, p.y - y) })).filter(q => q.d < q.p.reach).sort((a, b) => a.d - b.d), at = near.findIndex(q => q.p.chosen);
  // Clearly on another mark than the chosen one: that one is meant.
  if (at > 0 && near[0].d + 8 < near[at].d) return near[0].p;
  return near.length ? near[(at + 1) % near.length].p : null;
}

/** Is it coming towards you, going away, or crossing? */
export function aspect(s: Pick<Flight, 'pos'>, t: { pos: Vec3; vel: Vec3 }): 'HOT' | 'COLD' | 'CROSSING' {
  const d = v3(s.pos.x - t.pos.x, s.pos.y - t.pos.y, s.pos.z - t.pos.z), k = (d.x * t.vel.x + d.y * t.vel.y + d.z * t.vel.z) / ((len(d) * len(t.vel)) || 1);
  return k > 0.5 ? 'HOT' : k < -0.5 ? 'COLD' : 'CROSSING';
}
