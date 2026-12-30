import { type Level, isLevel } from './levels';
import { HOME, KINDS, type Kind } from './loadout';
import { REGIONS, type Region } from './terrain';
import { type Campaign, type Outcome, type Story, goodCampaign, newCampaign, stateOf, storyOf } from './campaign';

export interface Result {
  kind: Kind; /** Only if flown away from this mission's usual region. */ place?: Region['id']; seed: number; level: Level; success: boolean; score: number; grade: string;
  /** Mission length in seconds, when it ended (ISO date), and how it ended. */
  seconds: number; date: string; note: string; drones: number; /** Missing in results from before there were dogfights. */ fighters?: number; /** The same for ground targets. */ ground?: number; /** Ships sunk, and submarines forced up. */ ships?: number; subs?: number; /** Drone boats stopped. */ boats?: number;
  /** Flown as part of a campaign, where the mission may be easier or harder than usual. */ campaign?: boolean;
}
export interface Pilot { id: string; name: string; level: Level; created: string; results: Result[]; /** The valley, the island, the border and the north, each kept on its own. */ campaign?: Campaign; island?: Campaign; border?: Campaign; north?: Campaign }
const SLOT = { valley: 'campaign', island: 'island', border: 'border', north: 'north' } as const;
type Store = Pick<Storage, 'getItem' | 'setItem'>;

/** Keeps the game's earlier name, so that pilots saved before the rename are still found. */
const KEY = 'meridian-pilots', VERSION = 1;
export const MAX_PILOTS = 6, MAX_RESULTS = 500, MAX_NAME = 20;
const number = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const text = (x: unknown): x is string => typeof x === 'string';

const goodResult = (r: Result | null) => !!r && KINDS.includes(r.kind) && (r.place === undefined || Object.hasOwn(REGIONS, r.place)) && isLevel(r.level) && typeof r.success === 'boolean'
  && number(r.seed) && number(r.score) && number(r.seconds) && number(r.drones) && (r.fighters === undefined || number(r.fighters)) && (['ground', 'ships', 'subs', 'boats'] as const).every(k => r[k] === undefined || number(r[k])) && (r.campaign === undefined || typeof r.campaign === 'boolean') && text(r.grade) && text(r.date) && text(r.note);
const goodPilot = (p: Pilot | null) => !!p && text(p.id) && text(p.name) && !!p.name.trim() && isLevel(p.level) && text(p.created) && Array.isArray(p.results);

/** Only what can be used, and whether anything had to be left out. */
function cleaned(list: Pilot[]): { pilots: Pilot[]; dropped: boolean } {
  let dropped = false;
  const pilots = list.filter(goodPilot).map(p => {
    const { campaign, island, border, north, ...rest } = p, q: Pilot = { ...rest, results: p.results.filter(goodResult) };
    // A damaged campaign is dropped, but never the pilot or the results.
    for (const [story, c] of [['valley', campaign], ['island', island], ['border', border], ['north', north]] as const) {
      if (c && goodCampaign(c) && storyOf(c) === story) q[SLOT[story]] = c; else if (c !== undefined) dropped = true;
    }
    dropped ||= q.results.length !== p.results.length;
    return q;
  });
  return { pilots, dropped: dropped || pilots.length !== list.length };
}

/** A copy of the pilots in a file, to keep somewhere else or to take to another device. */
export interface Backup { game: 'operation-zoria'; version: number; saved: string; current: string; pilots: Pilot[]; /** Lessons done in the simulator. */ lessons: string[] }
/** Read a backup, or say in plain words why it cannot be used. */
export function readBackup(raw: string): Backup | string {
  let b: Backup;
  try { b = JSON.parse(raw) as Backup; } catch { return 'This file is not a backup of Operation Zoria, or it is damaged'; }
  if (b?.game !== 'operation-zoria' || !Array.isArray(b.pilots)) return 'This file is not a backup of Operation Zoria';
  if (!number(b.version) || b.version > VERSION) return 'This backup is from a newer version of the game';
  return { game: b.game, version: b.version, saved: text(b.saved) ? b.saved : '', current: text(b.current) ? b.current : '', pilots: cleaned(b.pilots).pilots, lessons: Array.isArray(b.lessons) ? b.lessons.filter(text) : [] };
}
const latest = (p: Pilot) => p.results.reduce((d, r) => r.date > d ? r.date : d, p.created);
/** The same pilot from two places: every flight of both. Of two different campaigns, the one of whoever flew last stays. */
function joined(mine: Pilot, theirs: Pilot): Pilot {
  const flights = new Map([...theirs.results, ...mine.results].map(r => [`${r.date} ${r.kind} ${r.seed}`, r])), newer = latest(theirs) > latest(mine) ? theirs : mine, older = newer === mine ? theirs : mine;
  const both: Pilot = { ...mine, level: newer.level, results: [...flights.values()].sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0).slice(-MAX_RESULTS) };
  for (const slot of Object.values(SLOT)) {
    const a = newer[slot], b = older[slot], c = a && b && a.id === b.id && b.outcomes.length > a.outcomes.length ? b : a ?? b;
    if (c) both[slot] = c;
  }
  return both;
}
/** All pilots of both lists. The order of the first one stays. */
export const together = (mine: Pilot[], theirs: Pilot[]): Pilot[] => [...mine.map(p => { const q = theirs.find(t => t.id === p.id); return q ? joined(p, q) : p; }), ...theirs.filter(t => !mine.some(p => p.id === t.id))];

/** Pilots and their flights, kept in this browser. Nothing is sent anywhere. */
export class PilotLog {
  pilots: Pilot[] = [];
  current: Pilot | null = null;
  /** Something the player should know about saving, in plain words. */
  problem = '';
  private readOnly = false;

  constructor(private store: Store | null) {
    if (!store) this.problem = 'This browser does not allow saving, so results last until you close the page.';
    this.read();
  }

  private read() {
    if (!this.store || this.readOnly) return;
    let raw: string | null;
    try { raw = this.store.getItem(KEY); } catch { this.fail(); return; }
    if (raw === null) return;
    let dropped = false;
    try {
      const data = JSON.parse(raw) as { version: number; current: string; pilots: Pilot[] };
      if (data.version > VERSION) {
        this.readOnly = true;
        this.problem = 'The saved log is from a newer version of the game. It is left untouched, and new results are not saved.';
        return;
      }
      const { pilots, dropped: lost } = cleaned(data.pilots);
      dropped = lost;
      this.pilots = pilots;
      this.current = pilots.find(p => p.id === (this.current?.id ?? data.current)) ?? null;
    } catch { dropped = true; this.pilots = []; this.current = null; }
    if (dropped) {
      // Never throw away what could not be read: keep the original beside the new log.
      try { this.store.setItem(`${KEY}-damaged-${Date.now()}`, raw); this.write(); } catch { this.fail(); return; }
      this.problem = 'Part of the saved log could not be read. A copy of the original was kept in this browser.';
    }
  }
  private write() {
    if (!this.store || this.readOnly) return;
    try { this.store.setItem(KEY, JSON.stringify({ version: VERSION, current: this.current?.id ?? '', pilots: this.pilots })); } catch { this.fail(); }
  }
  private fail() { this.store = null; this.problem = 'Saving failed: the browser storage is full or blocked. Results last until you close the page.'; }
  /** Read again before every change, so two open tabs do not overwrite each other. */
  private change(edit: () => void) { this.read(); edit(); this.write(); this.changed(); }
  /** Called after every change, for the backup. */
  changed: () => void = () => {};

  /** Add a pilot and make them current. Returns a reason if it cannot. */
  create(name: string, level: Level): string {
    const clean = name.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
    if (!clean) return 'Type a name first';
    let why = '';
    this.change(() => {
      if (this.pilots.length >= MAX_PILOTS) { why = `There is room for ${MAX_PILOTS} pilots. Remove one first`; return; }
      if (this.pilots.some(p => p.name.toLowerCase() === clean.toLowerCase())) { why = 'There is already a pilot with that name'; return; }
      this.current = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: clean, level, created: new Date().toISOString(), results: [] };
      this.pilots.push(this.current);
    });
    return why;
  }
  choose(id: string | null) { this.change(() => { this.current = this.pilots.find(p => p.id === id) ?? null; }); }
  setLevel(level: Level) { this.change(() => { if (this.current) this.current.level = level; }); }
  remove(id: string) { this.change(() => { this.pilots = this.pilots.filter(p => p.id !== id); if (this.current?.id === id) this.current = null; }); }
  add(result: Result) { this.change(() => { if (this.current) this.current.results = [...this.current.results, result].slice(-MAX_RESULTS); }); }
  campaign(story: Story): Campaign | undefined { return this.current?.[SLOT[story]]; }
  /** Start a campaign for the current pilot, in place of an earlier one with the same story. */
  startCampaign(story: Story = 'valley') { this.change(() => { if (this.current) this.current[SLOT[story]] = newCampaign(this.current.level, undefined, story); }); }
  /**
   * Enter the mission just flown. Says no if the campaign has moved on since that mission began,
   * for example in another tab. `step` counts from 1.
   */
  advance(id: string, step: number, outcome: Outcome, story: Story = 'valley'): boolean {
    let ok = false;
    this.change(() => {
      const c = this.campaign(story);
      if (!c || c.id !== id || c.outcomes.length !== step - 1 || stateOf(c).over) return;
      this.current![SLOT[story]] = { ...c, outcomes: [...c.outcomes, outcome] };
      ok = true;
    });
    return ok;
  }
  get saving() { return !!this.store && !this.readOnly; }
  backup(lessons: string[]): Backup { return { game: 'operation-zoria', version: VERSION, saved: new Date().toISOString(), current: this.current?.id ?? '', pilots: this.pilots, lessons }; }
  /** Bring in the pilots of a backup. Nothing that is here already is lost. Says what happened. */
  restore(b: Backup): { added: string[]; updated: string[]; /** There was no room for these. */ left: string[] } {
    const done = { added: [] as string[], updated: [] as string[], left: [] as string[] };
    this.change(() => {
      const mine = this.pilots, next = together(mine, b.pilots).filter((p, i) => {
        if (i < mine.length) { if (b.pilots.some(q => q.id === p.id)) done.updated.push(p.name); return true; }
        if (mine.length + done.added.length >= MAX_PILOTS) { done.left.push(p.name); return false; }
        done.added.push(p.name); return true;
      });
      // Two pilots with one name could not be told apart.
      next.forEach((p, i) => { const same = (name: string) => next.some((q, j) => j < i && q.name.toLowerCase() === name.toLowerCase()); if (i >= mine.length && same(p.name)) { let n = 2; while (same(`${p.name.slice(0, MAX_NAME - 2)} ${n}`)) n++; p.name = `${p.name.slice(0, MAX_NAME - 2)} ${n}`; } });
      this.pilots = next;
      this.current = next.find(p => p.id === (this.current?.id ?? b.current)) ?? null;
    });
    return done;
  }
}

export const best = (p: Pilot | null, kind: Kind, place: Region['id'] = HOME[kind]) => p?.results.filter(r => r.kind === kind && (r.place ?? HOME[kind]) === place && r.success && !r.campaign).reduce<Result | null>((a, r) => !a || r.score > a.score ? r : a, null) ?? null;
export function totals(p: Pilot) {
  const done = p.results.filter(r => r.success);
  return { flown: p.results.length, completed: done.length, drones: p.results.reduce((n, r) => n + r.drones, 0), fighters: p.results.reduce((n, r) => n + (r.fighters ?? 0), 0), ground: p.results.reduce((n, r) => n + (r.ground ?? 0), 0), ships: p.results.reduce((n, r) => n + (r.ships ?? 0), 0), subs: p.results.reduce((n, r) => n + (r.subs ?? 0), 0), boats: p.results.reduce((n, r) => n + (r.boats ?? 0), 0), minutes: Math.round(p.results.reduce((n, r) => n + r.seconds, 0) / 60),
    average: done.length ? Math.round(done.reduce((n, r) => n + r.score, 0) / done.length) : 0 };
}
