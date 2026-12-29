import { type Level, isLevel } from '../sim/levels';
import type { Json } from '../sim/shared';
import { SKY_NAMES, type Sky } from '../sim/skies';
import type { Kind } from '../sim/loadout';
import { Sortie } from '../sim/sortie';
import { REGIONS, type Region } from '../sim/terrain';

/** A direct line to one other browser. */
export interface Wire {
  /** `fast`: may arrive late or in another order. The others arrive in order. */
  send(fast: boolean, text: string): void;
  close(): void;
  onText: (text: string) => void;
  onGone: () => void;
}
/** The mission that both fly. */
export interface Shared { kind: Kind; place: Region['id']; seed: number; level: Level; sky: Sky }
/** Why the other player is no longer there. */
export type Farewell = 'left' | 'lost' | 'version';

/** Letters and digits that cannot be mistaken for each other. */
const SIGNS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ', LENGTH = 6;
export function newCode(dice: (n: number) => ArrayLike<number> = n => crypto.getRandomValues(new Uint32Array(n))) { return Array.from(dice(LENGTH), n => SIGNS[n % SIGNS.length]).join(''); }
/** What somebody typed, as a code: small letters and spaces do not matter. Null if it cannot be one. */
export function readCode(text: string) {
  const code = text.toUpperCase().replace(/[\s-]/g, '');
  return code.length === LENGTH && [...code].every(c => SIGNS.includes(c)) ? code : null;
}

/** No honest message is longer. */
const LONGEST = 200_000;
/** Seconds: how often to say that you are still there, how long a silence may be, and how long while the other page is not on the screen. */
const BEAT = 2, SILENCE = 12, PATIENCE = 150;
const whole = (x: Json | undefined): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 0 && x < 1e9;
function readTask(x: Json | undefined): Shared | null {
  if (!Array.isArray(x)) return null;
  const [kind, place, seed, level, sky] = x;
  if (typeof kind !== 'string' || !Sortie.shares(kind as Kind) || typeof place !== 'string' || !Object.hasOwn(REGIONS, place) || !whole(seed) || !isLevel(level) || typeof sky !== 'string' || !Object.hasOwn(SKY_NAMES, sky)) return null;
  return { kind: kind as Kind, place: place as Region['id'], seed, level, sky: sky as Sky };
}

/** What two players agree on before, between and after flights. Lead's computer decides; everything that comes in is checked before it is used. */
export class Room {
  /** Both have the same version of the game, so they can fly together. */
  joined = false;
  task: Shared | null = null;
  ready = false;
  friendReady = false;
  /** Counts the flights, so that nothing from an earlier one is taken for this one. 0 before the first. */
  flight = 0;
  /** Your own flight is not over yet. */
  flying = false;
  /** And the other player's. */
  friendFlying = false;
  paused = false;
  /** The other player's page is not on the screen, so their computer cannot fly. */
  friendAway = false;
  onChange = () => {};
  onTask = (_t: Shared) => {};
  /** `crew`: seconds until both jets are loaded. */
  onStart = (_crew: number) => {};
  onPause = (_on: boolean) => {};
  /** The other player has landed, or crashed at the end: their computer no longer flies. */
  onOver = () => {};
  onFlight = (_x: Json) => {};
  onGone = (_why: Farewell) => {};
  private crew = 0;
  private friendCrew = 0;
  private heard: number;
  private said = -Infinity;
  private over = false;

  constructor(readonly leads: boolean, private readonly wire: Wire, private readonly build: string, private readonly clock: () => number, /** Is this page hidden just now? */ private readonly hidden: () => boolean = () => false) {
    this.heard = clock();
    wire.onText = t => this.read(t);
    wire.onGone = () => this.end('lost');
    this.say(['hello', build]);
  }
  private say(x: Json[], fast = false) { if (this.over) return; if (!fast) this.said = this.clock(); this.wire.send(fast, JSON.stringify(x)); }
  private end(why: Farewell) {
    if (this.over) return;
    this.over = true; this.joined = false;
    this.wire.close();
    this.onGone(why);
  }

  /** Lead chooses what to fly. */
  choose(t: Shared) { if (!this.leads) return; this.task = t; this.ready = this.friendReady = false; if (this.joined) this.tellTask(); this.onChange(); }
  private tellTask() { const t = this.task; if (t) this.say(['task', [t.kind, t.place, t.seed, t.level, t.sky]]); }
  /** You are ready to take off, or not any more. `crew`: seconds that loading your jet takes. */
  setReady(on: boolean, crew = 0) {
    this.ready = on; this.crew = crew;
    this.say(['ready', on, crew]);
    this.onChange();
    this.begin();
  }
  private begin() { if (this.leads && this.joined && this.ready && this.friendReady) this.start(); }
  /** Both to the runway. Lead may also do this in the middle of a flight. */
  start() {
    if (!this.leads || !this.joined || !this.task) return;
    this.launch(this.flight + 1);
    this.say(['start', this.flight, Math.max(this.crew, this.friendCrew), this.task.sky]);
    this.onStart(Math.max(this.crew, this.friendCrew));
  }
  private launch(flight: number) { this.flight = flight; this.flying = this.friendFlying = true; this.ready = this.friendReady = this.paused = false; }
  /** Pausing holds both flights. Going on needs both pages on the screen. False if that has to wait. */
  pause(on: boolean): boolean {
    if (!this.flying || !this.friendFlying) return true;
    if (!this.leads) { this.say(['wish', on, this.hidden()]); return on; }
    if (!on && (this.friendAway || this.hidden())) return false;
    this.paused = on;
    this.say(['pause', on, this.hidden()]);
    return true;
  }
  /** This page came back on the screen, or left it. */
  look() { if (this.joined) this.say(['away', this.hidden()]); }
  /** Your own flight is over. */
  land() { this.paused = false; if (this.flying) { this.flying = false; this.say(['over', this.flight]); } }
  send(fast: boolean, x: Json) { this.say(['x', x], fast); }
  leave() { if (this.over) return; this.say(['bye']); this.over = true; this.joined = false; const { wire } = this; setTimeout(() => wire.close(), 300); }
  /** About once a second: say that you are still there, and notice when the other one is not. */
  beat() {
    if (this.over) return;
    const now = this.clock();
    if (now - this.said >= BEAT) this.say(['beat']);
    if (now - this.heard > (this.friendAway || this.hidden() ? PATIENCE : SILENCE)) this.end('lost');
  }

  private read(text: string) {
    if (this.over || typeof text !== 'string' || text.length > LONGEST) return;
    let x: Json;
    try { x = JSON.parse(text) as Json; } catch { return; }
    if (!Array.isArray(x)) return;
    this.heard = this.clock();
    if (x[0] === 'hello') {
      if (this.joined) return;
      if (x[1] !== this.build) { this.end('version'); return; }
      this.joined = true;
      if (this.leads) this.tellTask();
      if (this.hidden()) this.look();
      this.onChange();
      return;
    }
    if (x[0] === 'bye') { this.end('left'); return; }
    if (!this.joined) return;
    switch (x[0]) {
      case 'x': if (this.flying) this.onFlight(x[1]); return;
      case 'task': {
        const t = this.leads ? null : readTask(x[1]);
        if (t) { this.task = t; this.ready = this.friendReady = false; this.onTask(t); this.onChange(); }
        return;
      }
      case 'ready':
        this.friendReady = x[1] === true; this.friendCrew = typeof x[2] === 'number' ? Math.min(600, Math.max(0, x[2])) : 0;
        this.onChange(); this.begin();
        return;
      case 'start':
        if (this.leads || !whole(x[1]) || x[1] <= this.flight || !this.task || typeof x[2] !== 'number') return;
        if (typeof x[3] === 'string' && Object.hasOwn(SKY_NAMES, x[3])) this.task.sky = x[3] as Sky;
        this.launch(x[1]); this.onStart(Math.min(600, Math.max(0, x[2])));
        return;
      case 'wish':
        if (!this.leads || !this.flying) return;
        this.friendAway = x[2] === true;
        // Both must be there to go on. Otherwise the second player hears that it stays as it is.
        if (x[1] === true || !this.friendAway && !this.hidden()) { this.paused = x[1] === true; this.onPause(this.paused); }
        this.say(['pause', this.paused, this.hidden()]);
        return;
      case 'pause':
        if (this.leads || !this.flying) return;
        this.friendAway = x[2] === true;
        if (x[1] !== true && this.hidden()) { this.say(['wish', true, true]); return; }
        this.paused = x[1] === true; this.onPause(this.paused);
        return;
      case 'away': this.friendAway = x[1] === true; this.onChange(); return;
      case 'over': if (this.friendFlying && x[1] === this.flight) { this.friendFlying = false; if (this.flying) this.onOver(); this.onChange(); } return;
    }
  }
}
