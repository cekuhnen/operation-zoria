import type { Edge } from './border';
import type { Flight } from './flight';
import { shown } from './allies';
import { Beachhead, KINDS, type Mark, SHORES, type Spot, type What } from './beachhead';
export { SHORES } from './beachhead';
import { DEFENCE } from './groundFire';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, norm, v3 } from './math';
import { FALK, PAIR, Pair } from './pair';
import type { Voice } from './radio';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import { SEEKERS } from './weapons';
import type { Hunt } from './wingman';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z);
const clock = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`;

/** `time`: seconds until the supplies are off the beach. `stay`: how long the corridor holds. `sleepers`: radars that stay silent until it is open. */
export const CORRIDOR_LEVELS: Record<Level, { dumps: number; guns: number; radars: number; sleepers: number; time: number; stay: number }> = {
  cadet: { dumps: 3, guns: 1, radars: 2, sleepers: 0, time: 1080, stay: 420 },
  pilot: { dumps: 4, guns: 2, radars: 2, sleepers: 1, time: 930, stay: 330 },
  veteran: { dumps: 4, guns: 3, radars: 3, sleepers: 1, time: 840, stay: 270 },
};
/** Seconds after the corridor opens until a sleeper switches on by itself, and from how close it cannot resist. */
const SLEEP = { least: 50, more: 90, near: 6000 };

/**
 * Two F-35s open a corridor through the air defence of a landing site, and you and Two bomb the supplies behind it.
 * The corridor closes again after a while, and sooner if a radar wakes that nobody knew of. The situation is invented.
 */
export class Corridor extends Beachhead {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  protected get theirs() { return 'the F-35s'; }
  get pair() { return this.guests as Pair; }
  readonly rules: (typeof CORRIDOR_LEVELS)[Level];
  /** Seconds until the supplies are gone from the beach. */
  left: number;
  readonly total: number;
  readonly site: Vec3;
  /** When the corridor opened for the first time, or null. */
  openedAt: number | null = null;
  /** Seconds for which it was open. */
  openFor = 0;
  readonly calls: { from: Voice; text: string; urgent: boolean }[] = [];
  private nap: number;
  private wasOpen = false;
  /** Parachutes of the F-35 pilots are the rescue helicopter's business; only the count matters here. */
  get lost() { return this.pair.jets.filter(j => j.lost).length; }

  constructor(seed: number, load: Loadout = loadout(4, false, 'gbu'), level: Level = 'pilot', edge: Pick<Edge, 'jets'> = {}) {
    super(seed, load, level);
    const r = this.rules = CORRIDOR_LEVELS[level], place = SHORES[Math.floor(this.roll() * SHORES.length)];
    this.left = r.time;
    this.total = r.dumps;
    this.shots = this.skill.stock;
    this.nap = SLEEP.least + this.roll() * SLEEP.more;
    const put = (what: What, at: Spot, asleep?: Mark['asleep']) => this.put(what, at, asleep);
    for (let i = 0; i < r.dumps; i++) put('dump', place.dumps[i]);
    put('ship', place.ship);
    const [cx, cz] = place.dumps[0], a = this.roll() * Math.PI * 2;
    // Guns stand between the dumps, never in the water.
    for (let i = 0; i < r.guns; i++) for (let k = 0; k < 12; k++) { const at: Spot = [cx + Math.sin(a + i * 2.1 + k * 0.5) * 230, cz - Math.cos(a + i * 2.1 + k * 0.5) * 230]; if (groundHeight(...at) > 1) { put('gun', at); break; } }
    const spots = place.radars.map(p => ({ p, k: this.roll() })).sort((p, q) => p.k - q.k).map(q => q.p);
    for (const p of spots.splice(0, r.radars)) put('radar', p);
    for (const p of spots.splice(0, r.sleepers)) put('radar', p, 'sleeper');
    put('radar', spots.sort((p, q) => Math.hypot(p[0] - cx, p[1] - cz) - Math.hypot(q[0] - cx, q[1] - cz))[0], 'reserve');
    this.site = v3(cx, groundHeight(cx, cz), cz);
    const meet = v3(place.meet[0], 2600, place.meet[1]), l = Math.hypot(meet.x, meet.z);
    // They come from the mainland in the south-east, across your own way out.
    this.guests = new Pair(FALK, meet, norm(v3(-0.55, 0, -0.84)), 160 + l / 210);
    if (edge.jets !== undefined) this.guests.short(edge.jets);
  }

  /** The other side does not wait while the ground crew works, and neither do the F-35s. */
  prepare(seconds: number) { this.left -= seconds; this.pair.prepare(seconds); }

  /** Nothing guides missiles at you. */
  get open() { return this.openedAt !== null && !this.up.length; }
  /** Seconds until a new radar arrives. */
  get closes() { return this.openedAt === null ? null : this.openedAt + this.rules.stay - this.time; }

  /** Two carries bombs, and keeps them until there is a corridor or the F-35s have given up. */
  get hunt(): Hunt {
    const h = super.hunt, hold = this.openedAt === null && this.pair.working && this.up.length > 0;
    return { ...h, seeker: SEEKERS.gbu, ...(hold ? { targets: h.targets.map(() => null), none: 'The corridor is not open yet. Staying with you' } : {}) };
  }
  /** STEER leads to the meeting point until the F-35s go in. Q chooses a target before that. */
  get meeting() { return this.phase === 'strike' && this.awaits(this.picked); }
  fix(s: Flight): Fix | null {
    if (this.meeting) return this.tryst;
    const t = this.targets[this.selected];
    return !this.there(t) ? null : { source: this.inSight(s, t) ? 'VISUAL' : 'GROUND', name: KINDS[t.what].name, pos: { ...t.pos }, vel: { ...t.vel } };
  }
  others(s: Flight): Other[] {
    // Radars are known from the start; the rest once you see it.
    return [...this.targets.filter(t => this.there(t) && (this.meeting || t.id !== this.selected) && (t.what === 'radar' || this.inSight(s, t))).map(t => ({ id: t.id, name: KINDS[t.what].name, pos: t.pos, vel: t.vel })),
      ...shown(this.pair.jets, s)];
  }

  /** Sleepers wake, the corridor opens, and in the end a new radar closes it. */
  private corridor(s: Flight, dt: number) {
    const up = this.up.length, p = this.pair;
    if (this.openedAt === null && !up) {
      this.openedAt = this.time;
      this.log.push('The corridor is open');
      if (p.able.length) { if (p.stage !== 'home') p.stage = 'watch'; p.say(`Corridor open. You have ${this.rules.stay >= 420 ? 'seven' : this.rules.stay >= 330 ? 'five' : 'four'} minutes`, true); }
      else this.calls.push({ from: 'GROUND', text: 'All known radars are down. The corridor is open', urgent: true });
    } else if (this.open && !this.wasOpen) { this.log.push('The corridor is open again'); if (p.able.length && p.stage === 'watch') p.say('Radar down. The corridor is open again', true); }
    this.wasOpen = this.open;
    if (this.openedAt === null) return;
    if (this.open) this.openFor += dt;
    const since = this.time - this.openedAt;
    for (const t of this.targets) {
      if (!t.asleep || t.gone) continue;
      const near = (q: Vec3) => len(sub(q, t.pos)) < SLEEP.near;
      if (t.asleep === 'reserve' ? since < this.rules.stay : since < this.nap && !(since > 20 && (!s.onGround && near(s.pos) || p.jets.some(j => j.flying && near(j.pos))))) continue;
      const late = t.asleep === 'reserve';
      t.asleep = undefined;
      t.radar = true;
      this.wasOpen = false;
      this.log.push(late ? 'A new radar closed the corridor' : 'A hidden radar switched on');
      if (this.phase !== 'strike' && late) continue;
      const north = Math.abs(t.pos.z - this.site.z) > Math.abs(t.pos.x - this.site.x) ? t.pos.z < this.site.z ? 'north' : 'south' : t.pos.x > this.site.x ? 'east' : 'west';
      if (late) this.calls.push({ from: 'GROUND', text: `A new radar is on, ${north} of the landing site. The corridor is closed. Get low`, urgent: true });
      else if (p.able.length && p.stage === 'watch') p.say(`New radar, ${north} of the landing site. Get low. ${p.weapons ? 'We are on it' : 'We have no hunters left'}`, true);
      else this.calls.push({ from: 'GROUND', text: `A hidden radar is on, ${north} of the landing site. Get low`, urgent: true });
    }
    if (p.stage === 'watch' && since > this.rules.stay) p.leave('We are low on fuel and going home. Good luck');
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    if (this.phase === 'strike') this.left -= dt;
    this.choose(s, dt);
    this.defend(s, dt);
    this.assist(s, this.site, dt);
    for (const c of this.pair.calls.splice(0)) this.calls.push({ from: 'FALK', ...c });
    const alive = this.alive();
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map(t => t ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : null), dt);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.strike(dt);
    this.corridor(s, dt);
    this.suffer(s, dt);
    if (s.crashed) return;
    const now = this.targets[this.selected];
    if (!this.there(now) && !this.meeting) this.picked = false;
    if (!this.there(now) || (!this.picked && now.what !== 'dump' && this.dumps)) this.select(this.best(s));
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    if (!this.dumps) { this.phase = 'home'; if (this.pair.stage !== 'home') this.pair.leave('All supplies are burning. Good work. We are going home'); }
    else if (this.left <= 0) { this.phase = 'failed'; this.failure = `${this.dumps === 1 ? 'One supply dump was' : `${this.dumps} supply dumps were`} moved off the beach before you could stop it`; }
  }
  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Get low or behind a hill, turn hard, drop chaff (H)')}`;
    if (r && r.range < DEFENCE.range * 1.3) return `Radar sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 120) return `The supplies leave the beach in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  /** What the F-35s are doing, for the line of text at the top. */
  get status(): string {
    const p = this.pair, n = this.up.length, radars = n === 1 ? 'one radar is' : `${n} radars are`;
    if (this.open) return `Corridor open${this.closes! > 0 ? ` for ${clock(this.closes!)}` : ''}`;
    if (this.openedAt !== null) return `Corridor closed: ${radars} on. ${p.stage === 'watch' && p.weapons ? 'Falk is on it. ' : ''}Stay low`;
    if (!p.working) return `No corridor: ${radars} still on. Go in low, or turn back`;
    if (p.stage === 'inbound') return `Meet Falk at MEET. They arrive in ${clock(p.due)}`;
    if (p.stage === 'wait') return `Falk is waiting for you at MEET, ${clock(PAIR.wait - p.waited)} more`;
    return `Falk is attacking, ${radars} on. Stay behind them until the corridor is open`;
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return this.ship.gone ? 'Supplies and landing ship destroyed. Return home and land' : 'Supplies destroyed. STEER now shows the landing ship. Hit it too, or press E to go home';
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return `${this.status}. Take off and follow STEER`;
    return `${this.status}\nSupply dumps left: ${this.dumps}. They are moved in ${clock(this.left)}`;
  }
}
