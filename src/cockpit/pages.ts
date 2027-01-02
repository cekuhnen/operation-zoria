import { aboveText, speedOf, speedText } from '../input/units';
import { soundSpeed } from '../sim/barrier';
import type { Damage } from '../sim/damage';
import { type Flight, fuelFlow, running } from '../sim/flight';
import { hardest, heft } from '../sim/burden';
import { lowFuel } from '../sim/fuel';
import { DEFENCE, type Jam } from '../sim/groundFire';
import { RAILS, STORES, type Store } from '../sim/loadout';
import { type Vec3, clamp, len, v3 } from '../sim/math';
import { homeFuel, steer } from '../sim/nav';
import type { MissionPlan } from '../sim/plan';
import { RADAR, type Radar, type Search } from '../sim/radar';
import { groundHeight } from '../sim/terrain';
import { type Bearing, ago } from '../sim/listening';
import type { Trace } from '../sim/radarHunt';
import { type Threat, said } from '../sim/underFire';
import { SEEKERS, type Target, type Weapons } from '../sim/weapons';
import { OUTLINES } from '../render/forms';
import { type Ally, type Contact, type Spot, aboutAlly, aspect, called, flies, hueOf, outside, sourceWord, times } from './contacts';
import { OUTLINE, drawSystems } from './systems';

const MINT = '#8ff0c4', AMBER = '#ffb84d', DIM = '#3f7f69', RED = '#ff6a4d', FINE = '#1d4338', GLASS = '#0b1a18';
const DEG = 180 / Math.PI;
const mono = (px: number) => `bold ${px}px Menlo, Consolas, monospace`;

/** The pages of the radar window. The number row, from 6 on, opens the first five, and Enter the plan. */
export type Page = 'air' | 'ground' | 'threat' | 'weapons' | 'jet' | 'ahead' | 'plan';
export const PAGES: { id: Page; tab: string; name: string }[] = [
  { id: 'air', tab: 'AIR', name: 'Air radar' }, { id: 'ground', tab: 'GND', name: 'Ground radar' }, { id: 'threat', tab: 'THR', name: 'Threats' },
  { id: 'weapons', tab: 'WPN', name: 'Weapons' }, { id: 'jet', tab: 'JET', name: 'Your jet' }, { id: 'ahead', tab: 'FWD', name: 'Ground ahead' }, { id: 'plan', tab: 'PLN', name: 'Mission plan' },
];
/** What a tap on the display does. */
export type Tap = { page: Page } | { /** The other picture of the target camera: heat or colour. */ lens: true } | { /** Take the camera into your own hands, or put it away. */ camera: true } | { target: number } | { /** One of your own, to find it. */ ally: string } | { weapon: Store } | { /** Fire the extinguisher. */ extinguish: true } | { expand: true } | { search: true } | { /** The range of the radar page: 1 further, -1 closer. */ range: 1 | -1 } | { /** Let the range fit the target, or stop that. */ auto: true };
export interface Box { x: number; y: number; w: number; h: number }
export const TABS = 32;
/** Height of a page without its tabs, for a window of this width, or null for all there is. */
export const pageHeight = (p: Page, w: number) => p === 'air' || p === 'ground' ? w * 0.56 + 110 : p === 'ahead' ? 200 : null;

export interface PageState {
  s: Flight; heading: number; radar: Radar; lost: boolean; contacts: Contact[]; friends: { pos: Vec3; vel: Vec3 }[]; /** Your own side, and the one you want to find. */ allies: Ally[]; ally: string | null;
  arms: Weapons | null; /** What the weapons are pointed at, if it has been found. */ aim: Target | null; selected: number; /** The chosen target, while you only hear or remember it and so have no contact. */ recalled?: Trace | null;
  threats: Threat[]; watched: Threat | null; /** Radars on the ground that your receiver hears and can name. */ heard?: Bearing[]; aimed: number; flares: number | null; jam: { text: string; state: Jam['state'] } | null;
  damage: Damage; mates: { text: string; bad: boolean }[];
}

/** The radar's picture of the ground. The beam paints it ray by ray: slopes that face you are bright, water and what lies behind a hill stay dark. */
export class GroundPicture {
  private c: CanvasRenderingContext2D | null = null;
  private last = 0;
  private range = 0;
  static readonly SIZE = 200;
  clear() { this.c?.clearRect(0, 0, GroundPicture.SIZE * 2, GroundPicture.SIZE); this.range = 0; }
  paint(s: Flight, heading: number, beam: number, range: number) {
    const R = GroundPicture.SIZE, rays = 60, step = RADAR.halfWidth * 2 / rays;
    this.c ??= Object.assign(document.createElement('canvas'), { width: R * 2, height: R }).getContext('2d')!;
    // On a new scale the whole picture is painted at once, so that the page is never empty.
    const fresh = range !== this.range, ray = (b: number) => clamp(Math.floor((b + RADAR.halfWidth) / step), 0, rays - 1);
    const from = fresh ? 0 : Math.min(ray(this.last), ray(beam)), to = fresh ? rays - 1 : Math.max(ray(this.last), ray(beam));
    this.last = beam; this.range = range;
    if (fresh) this.c.clearRect(0, 0, R * 2, R);
    for (let i = from; i <= to; i++) this.ray(s, heading, -RADAR.halfWidth + i * step, step, range);
  }
  private ray(s: Flight, heading: number, a: number, step: number, range: number) {
    const c = this.c!, R = GroundPicture.SIZE, bins = 44, mid = heading + a + step / 2, dx = Math.sin(mid), dz = -Math.cos(mid);
    let top = -Infinity, before = groundHeight(s.pos.x, s.pos.z);
    for (let i = 0; i < bins; i++) {
      const d = (i + 0.5) / bins * range, h = groundHeight(s.pos.x + dx * d, s.pos.z + dz * d), up = (h - s.pos.y) / d, hidden = up < top - 0.002;
      top = Math.max(top, up);
      const light = hidden ? 0 : h <= 0 ? 0.08 : clamp(0.34 + (h - before) / (range / bins) * 1.6, 0.14, 0.85);
      before = h;
      c.fillStyle = `rgb(${Math.round(8 + light * 70)},${Math.round(20 + light * 130)},${Math.round(20 + light * 85)})`;
      c.beginPath(); c.arc(R, R, (i + 1) / bins * R, a - Math.PI / 2, a + step * 1.15 - Math.PI / 2); c.arc(R, R, i / bins * R, a + step * 1.15 - Math.PI / 2, a - Math.PI / 2, true); c.fill();
    }
  }
  draw(c: CanvasRenderingContext2D, cx: number, cy: number, r: number) { if (this.c) c.drawImage(this.c.canvas, cx - r, cy - r, r * 2, r); }
}

/** The weapons page shows the jet between these places, in metres from its middle. */
const NOSE = -1.7, TAIL = 5.7;
/** What each way of searching is called on the display. */
/** Names that would lie on top of each other: the same one is written once with how many there are, and another one goes below it. */
export function apart(names: [number, number, string][]) {
  const out: [x: number, y: number, name: string, n: number][] = [], over = (x: number, y: number) => out.filter(q => Math.abs(q[0] - x) < 70 && Math.abs(q[1] - y) < 15);
  for (const [x, y, text] of [...names].sort((a, b) => a[1] - b[1])) {
    let at = y;
    const same = () => over(x, at).find(q => q[2] === text);
    while (over(x, at).length && !same()) at += 15;
    const had = same();
    if (had) had[3]++; else out.push([x, at, text, 1]);
  }
  return out;
}
const SEARCH: Record<Search, string> = { wide: 'WIDE', narrow: 'NARROW', silent: 'SILENT' };
/** What the radar that follows you is doing. */
export const watchWord = (t: Threat, aimed: number, seen = 'RADAR') => t.air ? aimed > 0 ? 'LOCKED ON YOU' : 'FIGHTER RADAR' : aimed > 0 ? 'RADAR AIMING' : seen;
/** Which signal matters most. */
const URGENT = ['LAUNCH', 'TRACK', 'SEARCH'];
/** The ranges of the radar pages, in kilometres, and the one each starts with. */
export const RANGES = { air: [5, 10, 20, 40, 90], ground: [5, 10, 20, 40] };
type Kind = keyof typeof RANGES;
/** How wide the close look is, in metres. */
export const CLOSE: Record<Kind, number> = { air: 6000, ground: 1500 };
/** The same for a column of your own, which is much shorter: the narrowest that holds all of it. */
export const COLUMN = [500, 1000, 1500];
/** How far the radar pages look. The pilot sets it by hand. Only a target that the pilot has chosen, or has switched AUTO on for, sets it by itself, until the range is changed by hand, AUTO is switched off or the target is another one. */
export class Reach {
  private own: Record<Kind, number> = { air: 90, ground: 40 };
  private now: Record<Kind, number> = { ...this.own };
  /** The chosen target that sets the range. */
  private on: number | null = null;
  get auto() { return this.on !== null; }
  reset() { this.own = { air: 90, ground: 40 }; this.now = { ...this.own }; this.on = null; }
  /** The pilot has chosen this target. */
  fit(id: number) { this.on = id; }
  /** AUTO off by hand: the range stays as it shows now. */
  hold() { this.own = { ...this.now }; this.on = null; }
  /** One step further or closer than what shows now. Returns the new range. */
  step(kind: Kind, by: 1 | -1) {
    const all = RANGES[kind];
    this.own[kind] = this.now[kind] = all[clamp(all.indexOf(this.now[kind]) + by, 0, all.length - 1)];
    this.on = null;
    return this.own[kind];
  }
  /** The range to show, with what the weapons point at and how far away that is in metres, if it is on this page. */
  show(kind: Kind, selected: number, distance: number | null) {
    if (this.on !== null && this.on !== selected) this.on = null;
    if (this.on === null) return this.now[kind] = this.own[kind];
    // Out of sight for a moment, it leaves the range as it is.
    if (distance !== null) this.now[kind] = RANGES[kind].find(k => distance < k * 900) ?? RANGES[kind].at(-1)!;
    return this.now[kind];
  }
}
/** Draws the pages, and remembers where things on them can be tapped. */
export class Pages {
  spots: Spot<Tap>[] = [];
  /** The radar page looks closely at the area round the target. */
  expand = false;
  readonly ground = new GroundPicture();
  readonly reach = new Reach();

  /** The row of tabs along the bottom of the window. Pages that make no sense on this flight are dark. */
  tabs(c: CanvasRenderingContext2D, p: Box, shown: Page, has: (p: Page) => boolean) {
    const w = p.w / PAGES.length, y = p.y + p.h - TABS;
    c.font = mono(17); c.textAlign = 'center'; c.textBaseline = 'middle';
    PAGES.forEach(({ id, tab }, i) => {
      const x = p.x + i * w, on = id === shown;
      c.fillStyle = on ? MINT : '#12302a'; c.fillRect(x + 1, y, w - 2, TABS);
      c.fillStyle = on ? GLASS : has(id) ? MINT : FINE; c.fillText(tab, x + w / 2, y + TABS / 2 + 1, w - 6);
    });
  }
  /** The tab under this point. */
  tabAt(p: Box, x: number, y: number): Page | null {
    return y < p.y + p.h - TABS - 4 || y > p.y + p.h || x < p.x || x > p.x + p.w ? null : PAGES[Math.min(PAGES.length - 1, Math.floor((x - p.x) / p.w * PAGES.length))].id;
  }

  private title(c: CanvasRenderingContext2D, p: Box, left: string, right: string, hue = MINT, first = MINT) {
    c.font = mono(19); c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = first; c.fillText(left, p.x + 12, p.y + 20);
    c.textAlign = 'right'; c.fillStyle = hue; c.fillText(right, p.x + p.w - 12, p.y + 20);
  }
  private row(c: CanvasRenderingContext2D, p: Box, y: number, left: string, right = '', hue = MINT, other = hue) {
    c.font = mono(18); c.textAlign = 'left'; c.fillStyle = hue; c.fillText(left, p.x + 12, y);
    const used = c.measureText(left).width;
    c.textAlign = 'right'; c.fillStyle = other; if (right) c.fillText(right, p.x + p.w - 12, y, Math.max(40, p.w - 34 - used));
  }
  /** The plan of the mission, and what everybody is doing at this moment. Friends come first, the enemy where there is room. */
  plan(c: CanvasRenderingContext2D, p: Box, plan: MissionPlan) {
    const { limit, steps, at } = plan, end = p.y + p.h - TABS - 6, wide = p.w - 24;
    this.title(c, p, 'PLAN', limit ? `${Math.floor(limit.seconds / 60)}:${String(Math.floor(limit.seconds % 60)).padStart(2, '0')}` : '', limit && limit.seconds < 60 ? RED : AMBER);
    if (limit) { c.font = mono(14); c.textAlign = 'right'; c.fillStyle = DIM; c.fillText(limit.text.toUpperCase(), p.x + p.w - 76, p.y + 21, p.w - 150); }
    // What is behind you matters least: only the last step before this one stays.
    const from = Math.max(0, Math.min(at - 1, steps.length - 4)), shown = steps.slice(from, from + 5);
    let y = p.y + 48;
    c.textAlign = 'left';
    for (const q of shown) {
      const now = q.state === 'now', x = p.x + 12;
      if (now) { c.fillStyle = '#12302a'; c.fillRect(p.x + 5, y - 12, p.w - 10, 24); }
      c.strokeStyle = c.fillStyle = now ? AMBER : q.state === 'next' ? MINT : DIM; c.lineWidth = 3;
      c.beginPath();
      if (now) { c.moveTo(x, y - 7); c.lineTo(x + 11, y); c.lineTo(x, y + 7); c.fill(); }
      else if (q.state === 'done') { c.moveTo(x, y); c.lineTo(x + 4, y + 5); c.lineTo(x + 11, y - 6); c.stroke(); }
      else if (q.state === 'missed') { c.moveTo(x + 1, y - 5); c.lineTo(x + 10, y + 5); c.moveTo(x + 10, y - 5); c.lineTo(x + 1, y + 5); c.stroke(); }
      else { c.lineWidth = 2; c.strokeRect(x + 2, y - 4, 8, 8); }
      c.font = mono(17); c.fillText(q.text.toUpperCase(), x + 20, y, wide - 20);
      y += 24;
    }
    y -= 4; c.fillStyle = FINE; c.fillRect(p.x + 12, y - 6, wide, 2); y += 10;
    for (const q of plan.parties) {
      const enemy = q.side === 'enemy', hue = enemy ? q.bad ? RED : DIM : q.bad ? AMBER : MINT;
      if (y + (enemy || q.brief ? 6 : 24) > end) break;
      c.font = mono(17); c.textAlign = 'left'; c.fillStyle = hue; c.fillText(q.name, p.x + 12, y);
      const used = c.measureText(q.name).width;
      c.font = mono(15);
      // The enemy takes one line, and so do pairs in a large battle. Others on your own side get two.
      if (enemy || q.brief) { c.textAlign = 'right'; c.fillStyle = q.trouble ? AMBER : q.bad || q.brief ? '#d9f5e8' : DIM; c.fillText(q.does, p.x + p.w - 12, y, wide - used - 12); y += 23; continue; }
      if (q.where) { c.textAlign = 'right'; c.fillStyle = DIM; c.fillText(q.where.toUpperCase(), p.x + p.w - 12, y, wide - used - 10); }
      c.font = mono(16); c.textAlign = 'left'; c.fillStyle = '#d9f5e8'; c.fillText(q.does, p.x + 12, y + 19, wide);
      y += 42;
    }
    // What was last said on the radio, where there is room: on the screen it is gone after a few seconds.
    if (!plan.heard || y + 40 > end) return;
    c.fillStyle = FINE; c.fillRect(p.x + 12, y - 10, wide, 2); y += 8;
    c.font = mono(15); c.textAlign = 'left'; c.fillStyle = DIM;
    const rows: string[] = [''];
    for (const word of `${plan.heard.from}: ${plan.heard.text}`.split(' ')) { const t = `${rows.at(-1)} ${word}`.trim(); if (c.measureText(t).width > wide && rows.at(-1)) rows.push(word); else rows[rows.length - 1] = t; }
    const fit = Math.max(1, Math.floor((end - y + 8) / 19));
    rows.slice(0, fit).forEach((t, i) => c.fillText(i === fit - 1 && rows.length > fit ? `${t} ...` : t, p.x + 12, y + i * 19, wide));
  }
  /** Moving things are arrows and others squares, except those of which it is known which way they face, solid while your own radar holds them. */
  private mark(c: CanvasRenderingContext2D, x: number, y: number, t: { vel: Vec3; faces?: number }, turn: number, hue: string, held = true, size = 1) {
    c.save(); c.translate(x, y); c.scale(size, size); c.lineWidth = 2.5; c.strokeStyle = hue; c.fillStyle = held ? hue : GLASS; c.beginPath();
    if (t.faces !== undefined || len(t.vel) > 1) { c.rotate((t.faces ?? Math.atan2(t.vel.x, -t.vel.z)) - turn); c.moveTo(0, -12); c.lineTo(8, 8); c.lineTo(-8, 8); c.closePath(); } else c.rect(-6, -6, 12, 12);
    c.fill(); c.stroke(); c.restore();
  }
  /** An arrow with a shaft, so that it is not taken for a contact: the chosen target is that way, outside the radar. */
  private pointer(c: CanvasRenderingContext2D, x: number, y: number, turn: number, hue: string) {
    c.save(); c.translate(x, y); c.rotate(turn); c.strokeStyle = hue; c.lineWidth = 4; c.beginPath();
    c.moveTo(0, 16); c.lineTo(0, -14); c.moveTo(-9, -4); c.lineTo(0, -15); c.lineTo(9, -4); c.stroke(); c.restore();
  }
  private corners(c: CanvasRenderingContext2D, x: number, y: number, hue: string) {
    c.strokeStyle = hue; c.lineWidth = 2.5; c.beginPath();
    for (const i of [-1, 1]) for (const j of [-1, 1]) { c.moveTo(x + i * 17, y + j * 9); c.lineTo(x + i * 17, y + j * 17); c.lineTo(x + i * 9, y + j * 17); }
    c.stroke();
  }

  /** The nose radar from above. In the air it shows how high things are; on the ground it paints the land as well. */
  radar(c: CanvasRenderingContext2D, p: Box, o: PageState, kind: 'air' | 'ground') {
    const { s, heading, radar } = o, here = (q: { pos: Vec3; vel: Vec3 }) => flies(q) === (kind === 'air'), list = o.contacts.filter(here), t = list.find(q => q.chosen) ?? null;
    const m = !t && o.recalled && here({ pos: o.recalled.pos, vel: v3() }) ? o.recalled : null;
    const see = (q: { pos: Vec3 }) => steer(s.pos, heading, { name: '', x: q.pos.x, z: q.pos.z });
    const where = t && see(t), about = m && see(m), rows = p.y + p.h - TABS;
    // A group of your own that you look for comes before the target: you chose it by hand.
    const group = o.allies.find(q => q.name === o.ally && here(q) && q.group?.length) ?? null;
    if (this.expand && (group || t)) { this.close(c, p, o, group ?? t!, list, kind, group ? null : t); return; }
    const r = Math.min(p.w * 0.56, p.h - TABS - 104), cx = p.x + p.w / 2, cy = rows - 62;
    const scale = this.reach.show(kind, o.selected, (where ?? about)?.distance ?? null);
    const ray = (a: number, k = 1): [number, number] => [cx + Math.sin(a) * r * k, cy - Math.cos(a) * r * k];
    const quiet = !radar.emits;
    if (kind === 'ground' && quiet) this.ground.clear();
    if (kind === 'ground' && !quiet && !s.onGround) { this.ground.paint(s, heading, radar.beam, scale * 1000); this.ground.draw(c, cx, cy, r); }
    c.lineWidth = 2.5; c.strokeStyle = DIM; c.beginPath(); c.moveTo(...ray(-RADAR.halfWidth)); c.lineTo(cx, cy); c.lineTo(...ray(RADAR.halfWidth)); c.stroke();
    for (const k of [0.5, 1]) { c.beginPath(); c.arc(cx, cy, r * k, -Math.PI / 2 - RADAR.halfWidth, -Math.PI / 2 + RADAR.halfWidth); c.stroke(); }
    // The strip of the narrow search.
    if (radar.mode === 'narrow') {
      const from = radar.middle - radar.half, to = radar.middle + radar.half;
      c.strokeStyle = MINT; c.fillStyle = '#8ff0c414'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(...ray(from)); c.arc(cx, cy, r, from - Math.PI / 2, to - Math.PI / 2); c.closePath(); c.fill(); c.stroke();
    }
    if (!quiet) { c.strokeStyle = MINT; c.beginPath(); c.moveTo(cx, cy); c.lineTo(...ray(radar.beam)); c.stroke(); }
    // Where your weapon reaches the target: from the near arc to the far one.
    const reach = o.arms && o.aim && where && o.arms.reach(s, o.aim);
    if (reach && Math.abs(where.turn / DEG) < RADAR.halfWidth) {
      const a = where.turn / DEG - Math.PI / 2;
      c.strokeStyle = MINT; c.lineWidth = 4;
      for (const m of reach) if (m > 0 && m < scale * 1000) { c.beginPath(); c.arc(cx, cy, m / 1000 / scale * r, a - 0.22, a + 0.22); c.stroke(); }
      // Filled up to where the target can no longer run from a missile.
      const sure = o.arms!.sure(s, o.aim!);
      if (sure !== null && sure > reach[0]) { const out = Math.min(1, sure / 1000 / scale) * r, near = Math.min(out, reach[0] / 1000 / scale * r); c.fillStyle = '#8ff0c440'; c.beginPath(); c.arc(cx, cy, out, a - 0.22, a + 0.22); c.arc(cx, cy, near, a + 0.22, a - 0.22, true); c.fill(); }
    }
    const put = (q: { pos: Vec3; vel: Vec3 }, hue: string, held: boolean, size: number): [number, number] | null => {
      const at = see(q), a = at.turn / DEG, k = at.distance / 1000 / scale;
      if (k > 1 || outside(at.turn)) return null;
      const [x, y] = ray(a, k); this.mark(c, x, y, q, heading, hue, held, size); return [x, y];
    };
    for (const f of o.friends) if (here(f)) put(f, MINT, true, 0.75);
    // As on the map and the head-up display: hollow in a dashed ring, because your radar does not show it.
    if (m && about) {
      const hue = hueOf(m), k = about.distance / 1000 / scale;
      if (outside(about.turn)) { if (!s.onGround) this.pointer(c, ...ray(Math.sign(about.turn) * (RADAR.halfWidth + 0.24), 0.62), about.turn / DEG, hue); }
      else if (k <= 1) {
        const [x, y] = ray(about.turn / DEG, k);
        c.strokeStyle = hue; c.lineWidth = 2.5; c.strokeRect(x - 6, y - 6, 12, 12); c.setLineDash([6, 5]); c.beginPath(); c.arc(x, y, 18, 0, 7); c.stroke(); c.setLineDash([]);
        this.spots.push({ x, y, reach: 26, what: { target: m.id }, chosen: true });
      }
    }
    // Your missiles and bombs belong to the page with the target.
    if (t || !o.contacts.some(q => q.chosen)) for (const m of o.arms?.flying ?? []) if (!m.spent) { const at = see(m), k = at.distance / 1000 / scale; if (k < 1) { c.fillStyle = '#fff'; c.beginPath(); c.arc(...ray(at.turn / DEG, k), 3.5, 0, 7); c.fill(); } }
    const names: [number, number, string][] = [];
    for (const q of [...list].sort((a, b) => +a.chosen - +b.chosen)) {
      const at = put(q, hueOf(q), q.held, q.chosen ? 1 : 0.8);
      if (!at) continue;
      if (q.chosen) this.corners(c, ...at, hueOf(q));
      if (q.tag) names.push([at[0], at[1] + 30, q.name]);
      if (q.trouble) { c.strokeStyle = hueOf(q); c.lineWidth = 2.5; c.beginPath(); c.arc(...at, 16, 0, 7); c.stroke(); }
      if (q.id !== null && q.side !== 'friend') this.spots.push({ x: at[0], y: at[1], reach: 26, what: { target: q.id }, chosen: q.chosen });
      if (kind === 'air' && q.chosen) {
        const left = at[0] > cx;
        c.font = mono(15); c.textAlign = left ? 'right' : 'left'; c.fillStyle = hueOf(q); c.fillText(aboveText(q.pos.y - s.pos.y), at[0] + (left ? -20 : 20), at[1]);
      }
    }
    c.font = mono(14); c.textAlign = 'center'; c.fillStyle = hueOf({ side: 'hostile' });
    for (const [x, y, text, n] of apart(names)) c.fillText(n > 1 ? `${n} ${text}` : text, x, y);
    // Your own can be tapped too. That finds them and leaves the target alone.
    for (const f of o.allies) {
      const to = see(f), k = to.distance / 1000 / scale;
      if (!here(f) || k > 1 || outside(to.turn)) continue;
      const [x, y] = ray(to.turn / DEG, k), chosen = f.name === o.ally;
      if (chosen) this.corners(c, x, y, MINT);
      if (f.group) { c.font = mono(16); c.textAlign = x > cx ? 'right' : 'left'; c.fillStyle = MINT; c.fillText(times(f), x + (x > cx ? -22 : 22), y); }
      if (chosen || f.live) this.spots.push({ x, y, reach: 26, what: { ally: f.name }, chosen });
    }
    if (t && where && !s.onGround && outside(where.turn)) this.pointer(c, ...ray(Math.sign(where.turn) * (RADAR.halfWidth + 0.24), 0.62), where.turn / DEG, hueOf(t));
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(cx, cy - 12); c.lineTo(cx + 9, cy + 8); c.lineTo(cx - 9, cy + 8); c.fill();
    this.title(c, p, `${kind === 'air' ? 'AIR' : 'GND'} [${SEARCH[radar.mode]}]`, t || group ? `${scale} KM [EXP]` : `${scale} KM`, MINT, quiet ? AMBER : MINT);
    this.spots.push({ x: p.x + 85, y: p.y + 20, reach: 50, what: { search: true }, chosen: false });
    if (t || group) this.spots.push({ x: p.x + p.w - 45, y: p.y + 20, reach: 42, what: { expand: true }, chosen: false });
    // The range is set in the two corners below the picture.
    const ends = RANGES[kind];
    for (const by of [-1, 1] as const) {
      const x = by < 0 ? p.x + 34 : p.x + p.w - 34, y = cy - 2, last = scale === (by < 0 ? ends[0] : ends.at(-1));
      c.font = mono(16); c.textAlign = 'center'; c.fillStyle = last ? FINE : MINT; c.fillText(by < 0 ? '[- KM]' : '[+ KM]', x, y);
      this.spots.push({ x, y, reach: 30, what: { range: by }, chosen: false });
    }
    // Filled while the range fits the target, dark while there is no target on this page that it could fit.
    const auto = this.reach.auto;
    if (auto) { c.fillStyle = MINT; c.fillRect(p.x + p.w - 72, p.y + 36, 62, 20); }
    c.font = mono(16); c.textAlign = 'center'; c.fillStyle = auto ? GLASS : t || m ? MINT : FINE; c.fillText('[AUTO]', p.x + p.w - 41, p.y + 47);
    this.spots.push({ x: p.x + p.w - 41, y: p.y + 46, reach: 32, what: { auto: true }, chosen: false });
    c.font = mono(19);
    if (o.lost) { c.textAlign = 'center'; c.fillStyle = RED; c.fillText('RADAR LOST', cx, cy - r * 0.3); if (!radar.dead) { c.fillStyle = AMBER; c.fillText('INFRARED ONLY', cx, cy - r * 0.3 + 24); } }
    else if (s.onGround) { c.textAlign = 'center'; c.fillStyle = DIM; c.fillText('STANDBY', cx, cy - r * 0.3); }
    if (m) this.memory(c, p, o, m); else this.about(c, p, o, t, list.filter(q => q.side !== 'friend').length, kind);
  }
  /** The same two lines about a chosen target that you only hear or remember. */
  private memory(c: CanvasRenderingContext2D, p: Box, o: PageState, m: Trace) {
    const y = p.y + p.h - TABS - 36, word = o.aim && o.arms?.status(o.s, o.aim, o.selected);
    this.row(c, p, y, m.name || 'CONTACT', `~${(Math.hypot(m.pos.x - o.s.pos.x, m.pos.y - o.s.pos.y, m.pos.z - o.s.pos.z) / 1000).toFixed(1)} KM`, hueOf(m), AMBER);
    this.row(c, p, y + 23, m.live ? 'HEARD NOW' : `KNOWN ${ago(m)}`, word ? `${o.arms!.seeker.label} ${word}` : '', m.live ? MINT : AMBER, word === 'LOCK' ? RED : AMBER);
  }
  /** Two lines about the chosen target, and what the selected weapon says to it. */
  private about(c: CanvasRenderingContext2D, p: Box, o: PageState, t: Contact | null, n: number, kind: 'air' | 'ground') {
    const y = p.y + p.h - TABS - 36;
    if (!t) {
      const mate = o.allies.find(q => q.name === o.ally && flies(q) === (kind === 'air'));
      if (mate) {
        const at = steer(o.s.pos, o.heading, { name: '', x: mate.pos.x, z: mate.pos.z });
        this.row(c, p, y, called(mate), `${(at.distance / 1000).toFixed(1)} KM`);
        const away = !o.s.onGround && outside(at.turn);
        this.row(c, p, y + 23, aboutAlly(mate), away ? 'OUTSIDE RADAR' : mate.live && kind === 'air' ? aspect(o.s, mate) : '', MINT, away ? AMBER : MINT);
        return;
      }
      this.row(c, p, y + 10, n ? `${n} CONTACT${n > 1 ? 'S' : ''}, NONE CHOSEN` : 'NO CONTACT', '', DIM);
      return;
    }
    const d = Math.hypot(t.pos.x - o.s.pos.x, t.pos.y - o.s.pos.y, t.pos.z - o.s.pos.z) / 1000, speed = len(t.vel);
    this.row(c, p, y, t.name || 'CONTACT', t.source === 'IR' ? `IR ABOUT ${Math.round(d)} KM` : `${t.held ? 'RADAR' : sourceWord(t, o.s)} ${d.toFixed(1)} KM`, hueOf(t), t.held ? MINT : AMBER);
    const away = !o.s.onGround && outside(steer(o.s.pos, o.heading, { name: '', x: t.pos.x, z: t.pos.z }).turn);
    const what = away ? 'OUTSIDE RADAR' : t.source === 'IR' ? 'HEAT ONLY' : kind === 'air' ? `${aspect(o.s, t)} ${speedOf(speed).toFixed(0)}` : speed > 1 ? speedText(speed) : 'STILL';
    const word = o.arms?.status(o.s, o.aim, o.selected);
    this.row(c, p, y + 23, what, word ? word === 'NO WEAPON' ? word : `${o.arms!.seeker.label} ${word}` : '', MINT, word === 'LOCK' || word === 'DROP' ? RED : AMBER);
  }
  /** The close look, 1.5 km across on the ground, 500 m for a column of your own, and 6 km in the air, with the target or a group of your own in the middle, to tell apart what stands close together. */
  private close(c: CanvasRenderingContext2D, p: Box, o: PageState, mid: Contact | Ally, list: Contact[], kind: 'air' | 'ground', t: Contact | null) {
    const own = 'group' in mid && mid.group || [mid], of = (k: 'x' | 'z') => own.reduce((n, q) => n + q.pos[k], 0) / own.length, x0 = of('x'), z0 = of('z');
    const groups = o.allies.filter(q => q.group && flies(q) === (kind === 'air'));
    const far = Math.max(...own.map(q => Math.max(Math.abs(q.pos.x - x0), Math.abs(q.pos.z - z0)))), wide = own.length > 1 || 'group' in mid ? COLUMN.find(m => far < m * 0.42) ?? CLOSE[kind] : CLOSE[kind], line = wide / 3, top = p.y + 38, r = Math.min(p.w / 2 - 14, (p.h - TABS - 100) / 2), cx = p.x + p.w / 2, cy = top + r, k = r * 2 / wide, sin = Math.sin(o.heading), cos = Math.cos(o.heading);
    c.save(); c.beginPath(); c.rect(cx - r, cy - r, r * 2, r * 2); c.clip();
    c.fillStyle = '#17392f'; c.fillRect(cx - r, cy - r, r * 2, r * 2);
    c.strokeStyle = '#2b5c4c'; c.lineWidth = 2; c.beginPath(); for (const i of [-1, 0, 1]) { c.moveTo(cx + i * line * k, cy - r); c.lineTo(cx + i * line * k, cy + r); c.moveTo(cx - r, cy + i * line * k); c.lineTo(cx + r, cy + i * line * k); } c.stroke();
    const place = (q: { pos: Vec3 }): [number, number] | null => { const dx = q.pos.x - x0, dz = q.pos.z - z0, x = cx + (dx * cos + dz * sin) * k, y = cy + (-dx * sin + dz * cos) * k; return Math.abs(x - cx) > r || Math.abs(y - cy) > r ? null : [x, y]; };
    // Here each vehicle of a group has its own mark, instead of one for all.
    for (const q of groups.flatMap(g => g.group!)) { const at = place(q); if (at) this.mark(c, ...at, q, o.heading, MINT, o.radar.emits, wide < CLOSE[kind] ? 0.8 : 0.55); }
    const names: [number, number, string][] = [];
    for (const q of [...list].sort((a, b) => +a.chosen - +b.chosen)) {
      if (q.side === 'friend' && groups.some(g => g.name === q.name)) continue;
      const at = place(q);
      if (!at) continue;
      const [x, y] = at;
      this.mark(c, x, y, q, o.heading, hueOf(q), q.held, q.chosen ? 1 : 0.8);
      if (q.chosen) this.corners(c, x, y, hueOf(q));
      if (q.tag) names.push([x, y + 30, q.name]);
      if (q.id !== null && q.side !== 'friend') this.spots.push({ x, y, reach: 26, what: { target: q.id }, chosen: q.chosen });
    }
    c.font = mono(14); c.textAlign = 'center'; c.fillStyle = hueOf({ side: 'hostile' });
    for (const [x, y, text, n] of apart(names)) c.fillText(n > 1 ? `${n} ${text}` : text, x, y);
    c.restore();
    this.title(c, p, 'CLOSE LOOK', `${wide / 1000} KM  [EXP]`);
    this.spots.push({ x: p.x + p.w - 45, y: p.y + 20, reach: 42, what: { expand: true }, chosen: false });
    this.about(c, p, o, t, list.filter(q => q.side !== 'friend').length, kind);
  }

  /** You in the middle, your nose up: missiles with their way to you, the radar that sees you and how far it shoots. */
  threat(c: CanvasRenderingContext2D, p: Box, o: PageState) {
    const { s, heading } = o, [first] = o.threats, foot = p.y + p.h - TABS, r = Math.min(p.w / 2 - 16, (p.h - TABS - 122) / 2), cx = p.x + p.w / 2, cy = p.y + 42 + r;
    const near = first?.range ?? o.watched?.range ?? Math.min(12000, ...o.contacts.map(q => Math.hypot(q.pos.x - s.pos.x, q.pos.z - s.pos.z))), scale = [2, 4, 8, 16].find(k => near < k * 900) ?? 25, k = r / scale / 1000;
    const sin = Math.sin(heading), cos = Math.cos(heading), at = (q: Vec3): [number, number] => { const dx = q.x - s.pos.x, dz = q.z - s.pos.z; return [cx + (dx * cos + dz * sin) * k, cy + (-dx * sin + dz * cos) * k]; };
    const blink = Math.floor(s.time * 6) % 2 === 0;
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
    if (o.watched) {
      const [x, y] = at(o.watched.pos);
      c.fillStyle = '#ffb84d18'; c.strokeStyle = AMBER; c.lineWidth = 2.5; c.setLineDash([8, 7]);
      if (!o.watched.air && !o.watched.rough) { c.beginPath(); c.arc(x, y, DEFENCE.range * k, 0, 7); c.fill(); c.stroke(); }
      c.beginPath(); c.moveTo(x, y); c.lineTo(cx, cy); c.stroke(); c.setLineDash([]);
      // Of a radar that you only hear, just the direction is known.
      if (!o.watched.rough) { c.fillStyle = AMBER; c.fillRect(x - 7, y - 7, 14, 14); }
    }
    for (const f of o.friends) this.mark(c, ...at(f.pos), f, heading, MINT, true, 0.75);
    for (const q of o.contacts) { this.mark(c, ...at(q.pos), q, heading, AMBER, q.held, 0.75); if (q.id !== null) { const [x, y] = at(q.pos); if (Math.hypot(x - cx, y - cy) < r) this.spots.push({ x, y, reach: 24, what: { target: q.id }, chosen: q.chosen }); } }
    for (const m of o.threats) {
      const [x, y] = at(m.pos), hue = m.heat ? RED : '#ff9ad5';
      // Solid for a heat seeker, dashed for one that a radar guides.
      c.strokeStyle = c.fillStyle = hue; c.lineWidth = m === first ? 4 : 2.5; c.setLineDash(m.heat ? [] : [9, 7]); c.beginPath(); c.moveTo(x, y); c.lineTo(cx, cy); c.stroke(); c.setLineDash([]);
      if (m !== first || blink || (m.time ?? 9) > 6) { c.beginPath(); c.arc(x, y, m === first ? 9 : 6, 0, 7); c.fill(); }
    }
    c.restore();
    c.strokeStyle = DIM; c.lineWidth = 2.5; for (const q of [0.5, 1]) { c.beginPath(); c.arc(cx, cy, r * q, 0, 7); c.stroke(); }
    c.beginPath(); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; c.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); c.lineTo(cx + Math.sin(a) * (r - (i % 3 ? 7 : 13)), cy - Math.cos(a) * (r - (i % 3 ? 7 : 13))); } c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(cx, cy - 13); c.lineTo(cx + 9, cy + 9); c.lineTo(cx, cy + 4); c.lineTo(cx - 9, cy + 9); c.fill();
    const heard = [...o.heard ?? []].filter(b => b.mode).sort((a, b) => URGENT.indexOf(a.mode!) - URGENT.indexOf(b.mode!));
    this.rim(c, cx, cy, r, heading, heard);
    this.title(c, p, first ? o.threats.length > 1 ? `${o.threats.length} MISSILES` : 'MISSILE' : 'THREATS', `${scale} KM`, MINT);
    const y = foot - 66;
    if (first) {
      this.row(c, p, y, `${first.heat ? 'HEAT' : 'RADAR'} ${(first.range / 1000).toFixed(1)} KM`, first.time != null ? `${Math.ceil(first.time)} S` : 'PASSING', first.heat ? RED : '#ff9ad5', (first.time ?? 9) < 5 ? RED : AMBER);
      this.row(c, p, y + 23, said(first).toUpperCase(), first.outrun ? 'RUN FROM IT' : first.heat ? s.burning ? 'BURNER OFF!' : 'FLARES, TURN' : 'GO LOW, TURN', AMBER);
    } else if (o.watched) {
      this.row(c, p, y, watchWord(o.watched, o.aimed, 'RADAR SEES YOU'), o.watched.rough ? said(o.watched).toUpperCase() : `${(o.watched.range / 1000).toFixed(1)} KM`, AMBER);
      if (o.watched.air) this.row(c, p, y + 23, o.aimed > 0 ? 'KEEP IT IN FRONT' : 'IT IS LOOKING', '', AMBER);
      else { c.fillStyle = FINE; c.fillRect(p.x + 12, y + 16, p.w - 24, 12); c.fillStyle = AMBER; c.fillRect(p.x + 12, y + 16, (p.w - 24) * clamp(o.aimed, 0, 1), 12); }
    } else if (heard.length) {
      const turn = Math.round((heard[0].angle - heading) / (Math.PI / 6)), clock = ((turn + 11) % 12 + 12) % 12 + 1;
      this.row(c, p, y, `${heard[0].name} ${heard[0].mode}`, `${clock} O'CLOCK`, AMBER);
      this.row(c, p, y + 23, 'NOTHING AIMS AT YOU', heard.length > 1 ? `${heard.length} HEARD` : '', DIM);
    } else this.row(c, p, y + 10, 'NOTHING AIMS AT YOU', '', DIM);
    this.row(c, p, y + 46, `FLR+CHF ${o.flares ?? 0}`, o.jam?.text ?? '', o.flares ? MINT : AMBER, o.jam?.state === 'ready' || o.jam?.state === 'on' ? MINT : AMBER);
  }

  /** On the rim, the directions in which the receiver hears radars, with names. Names that would lie on each other go inwards. */
  private rim(c: CanvasRenderingContext2D, cx: number, cy: number, r: number, heading: number, heard: Bearing[]) {
    const taken: [number, number][] = [];
    c.save(); c.font = mono(16); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const b of heard) {
      const a = b.angle - heading, x = Math.sin(a), y = -Math.cos(a), hue = b.mode === 'LAUNCH' ? RED : AMBER;
      c.strokeStyle = hue; c.lineWidth = b.mode === 'SEARCH' ? 4 : 8; c.beginPath(); c.moveTo(cx + x * r, cy + y * r); c.lineTo(cx + x * (r - 18), cy + y * (r - 18)); c.stroke();
      const text = `${b.name} ${b.mode}`, half = c.measureText(text).width / 2;
      // A name at the side stays inside the ring.
      let tx = cx + x * (r - 32 - half * Math.abs(x)), ty = cy + y * (r - 32);
      for (let i = 0; i < 6 && taken.some(([u, v]) => Math.abs(u - tx) < half * 2 && Math.abs(v - ty) < 18); i++) ty += y > 0 ? -18 : 18;
      taken.push([tx, ty]);
      c.strokeStyle = GLASS; c.lineWidth = 4; c.strokeText(text, tx, ty); c.fillStyle = hue; c.fillText(text, tx, ty);
    }
    c.restore();
  }

  /** One station's weapons in outline, nose up. What has been launched stays as an empty outline. */
  private store(c: CanvasRenderingContext2D, w: Store, x: number, y: number, k: number, left: number, hue: string, next: boolean, single = false) {
    const { path, at } = OUTLINES[w], shape = new Path2D(path);
    (single ? [0] : at).forEach((dx, i) => {
      c.save(); c.translate(x + dx * k, y); c.scale(k, k); c.lineJoin = 'round';
      if (left > i) { c.strokeStyle = GLASS; c.lineWidth = 5 / k; c.stroke(shape); c.fillStyle = hue; c.fill(shape); if (next) { c.strokeStyle = '#fff'; c.lineWidth = 2 / k; c.stroke(shape); } }
      else { c.fillStyle = GLASS; c.fill(shape); c.strokeStyle = DIM; c.lineWidth = 1.5 / k; c.stroke(shape); }
      c.restore();
    });
  }
  /** What hangs where, what is left of it, and why the selected weapon can or cannot be launched. */
  weapons(c: CanvasRenderingContext2D, p: Box, o: PageState) {
    const w = o.arms!, kinds = [...new Set(w.load.rails.filter((k): k is Store => !!k))], foot = p.y + p.h - TABS, line = 27, list = foot - (kinds.length + 2) * line - 8;
    const word = w.status(o.s, o.aim, o.selected), top = p.y + 34, k = Math.min((list - top - 6) / (TAIL - NOSE), (p.w - 12) / 9.6), cx = p.x + p.w / 2, cy = top - NOSE * k;
    this.title(c, p, 'WEAPONS', w.empty && !kinds.length ? 'CANNON' : word, word === 'LOCK' || word === 'DROP' ? RED : AMBER);
    // Only the part of the jet that carries something, so that the weapons are large. Nose and tail fade out.
    const fade = (hue: string) => { const g = c.createLinearGradient(0, NOSE, 0, TAIL); for (const [at, see] of [[0, '00'], [0.17, 'ff'], [0.87, 'ff'], [1, '00']] as const) g.addColorStop(at, hue + see); return g; };
    c.save(); c.beginPath(); c.rect(p.x, top, p.w, list - top); c.clip(); c.translate(cx, cy); c.scale(k, k);
    const shape = new Path2D(OUTLINE); c.fillStyle = fade(FINE); c.fill(shape); c.strokeStyle = fade(DIM); c.lineWidth = 2.5 / k; c.stroke(shape); c.restore();
    const next = w.away ? -1 : w.rails.indexOf(w.kind);
    RAILS.forEach((rail, i) => {
      const was = w.load.rails[i];
      if (!was) return;
      const x = cx + rail.x * k * (rail.at === 'belly' ? 1.5 : 1), y = cy + rail.z * k, left = w.onRail(i), { long } = OUTLINES[was];
      this.store(c, was, x, y, k, left, !w.away && w.rails[i] === w.kind ? AMBER : MINT, i === next);
      // The outline can be tapped along its whole length, and a little beside it.
      for (let d = -long / 2; d <= long / 2; d += 0.4) this.spots.push({ x, y: y + d * k, reach: 16, what: { weapon: was }, chosen: false });
      if (STORES[was].each > 1 && left) { c.font = mono(14); c.textAlign = 'center'; c.fillStyle = '#fff'; c.fillText(String(left), x, y + long / 2 * k + 11); }
    });
    kinds.forEach((kind, i) => {
      const y = list + line * (i + 0.5), on = !w.away && kind === w.kind, n = w.count(kind), k = SEEKERS[kind];
      if (on) { c.fillStyle = FINE; c.fillRect(p.x + 4, y - line / 2 + 1, p.w - 8, line - 2); }
      this.row(c, p, y, `${on ? '>' : ' '}${STORES[kind].short.padEnd(STORES[kind].short.length > 3 ? 5 : 4)}${n}`, k.free ? 'ON THE CROSS' : k.glide ? `GLIDE ${k.glide}:1` : `${k.min / 1000}-${k.max / 1000} KM`, !n ? DIM : on ? AMBER : MINT, !n ? DIM : MINT);
      // The same outline lying down, so that you can tell which is which on the jet.
      c.save(); c.translate(p.x + (STORES[kind].short.length > 3 ? 138 : 122), y); c.rotate(-Math.PI / 2); this.store(c, kind, 0, 0, 17, n, on ? AMBER : MINT, false, true); c.restore();
      // The row is wide, so it is covered with several spots.
      for (let x = p.x + 20; x < p.x + p.w; x += 30) this.spots.push({ x, y, reach: 20, what: { weapon: kind }, chosen: false });
    });
    this.row(c, p, list + line * (kinds.length + 0.5), ` GUN ${w.rounds}`, o.flares === null ? '' : `FLR+CHF ${o.flares}`, w.rounds ? MINT : DIM, MINT);
    const b = w.burden;
    this.row(c, p, list + line * (kinds.length + 1.5), ` LOAD ${Math.round(b.kg / 10) * 10} KG`, `MAX ${hardest(heft(b, 'gripen', o.s.fuel)).toFixed(1)} G`, b.kg ? MINT : DIM, MINT);
  }

  /** Your jet: what is broken, and how long the fuel lasts. */
  jet(c: CanvasRenderingContext2D, p: Box, o: PageState) {
    const { s } = o, foot = p.y + p.h - TABS, y = foot - 74, flow = fuelFlow(s.power, s.burning) * 60 * +running(s), speed = len(s.vel), home = homeFuel(s.pos), low = lowFuel(s);
    drawSystems(c, p.x, p.y + 20, p.w, y - 14, o.damage, s.time, o.mates);
    if (o.damage.fire !== null && o.damage.bottle) for (let x = p.x + 30; x < p.x + p.w; x += 40) this.spots.push({ x, y: y - 38, reach: 30, what: { extinguish: true }, chosen: false });
    this.row(c, p, y, `FUEL ${Math.round(s.fuel / 10) * 10} KG`, flow ? `${Math.round(flow)}/MIN` : s.fuel > 0 ? 'ENGINE OFF' : 'EMPTY', low ? RED : MINT, s.burning ? AMBER : MINT);
    this.row(c, p, y + 22, `LASTS ${flow ? Math.floor(s.fuel / flow) : s.fuel > 0 ? '--' : 0} MIN`, `HOME ${Math.round(home.distance / 1000)} KM`, low ? RED : MINT, MINT);
    this.row(c, p, y + 44, low ? 'GO HOME: FUEL' : `NEED ${Math.ceil(home.need / 50) * 50} KG`, `M ${(speed / soundSpeed(s.pos.y)).toFixed(2)}  ${s.g.toFixed(1)} G`, low ? RED : MINT, MINT);
  }
}
