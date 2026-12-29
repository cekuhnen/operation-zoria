import { shown } from './allies';
import { Beachhead, KINDS, type Mark, SHORES } from './beachhead';
import { type Edge, big, clock, count } from './border';
import type { Flight } from './flight';
import { DEFENCE } from './groundFire';
import type { Fix, Other } from './intercept';
import type { Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, len, norm, v3 } from './math';
import { type Friend, KORP, PAIR, type Raiders, Strikers } from './pair';
import type { Voice } from './radio';
import { groundHeight } from './terrain';
import { escape, said } from './underFire';
import { SEEKERS } from './weapons';
import type { Hunt } from './wingman';

const sub = (a: Vec3, b: Vec3) => v3(a.x - b.x, a.y - b.y, a.z - b.z), flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** At each of the two sites: `dumps`. `need`: how many of all of them must burn. `radars` and `guns` at yours; the other has one of each. `time`: seconds until they are hidden anyway, `drive`: after the first hit. */
export const FOUR_LEVELS: Record<Level, { dumps: number; need: number; radars: number; guns: number; time: number; drive: number }> = {
  cadet: { dumps: 3, need: 5, radars: 1, guns: 1, time: 960, drive: 240 },
  pilot: { dumps: 4, need: 7, radars: 2, guns: 2, time: 840, drive: 150 },
  veteran: { dumps: 4, need: 7, radars: 3, guns: 3, time: 780, drive: 130 },
};
export const FOUR = {
  /** Metres from your site at which they go in too. */ signal: 16000,
  /** How far from their site they wait. */ hold: 20000, /** And how far from every radar. */ clear: 12500,
  /** A hunter in the air silences the radars this near to its goal, in metres. */ hush: 11000,
};

/**
 * Two landing sites, too far apart for one pair of jets. Two Swedish Gripens from another field meet you, take the second site and go in when you do:
 * after the first hit both sites are warned, and whatever does not burn soon is driven into the forest. The situation is invented.
 */
export class Four extends Beachhead {
  phase: 'strike' | 'home' | 'done' | 'failed' = 'strike';
  readonly rules: (typeof FOUR_LEVELS)[Level];
  readonly calls: { from: Voice; text: string; urgent: boolean }[] = [];
  /** Seconds until whatever is left has been driven off. */
  left: number;
  readonly total: number;
  /** The middle of your site and of theirs. */
  readonly sites: [Vec3, Vec3];
  /** When the first hit warned both sites, or null. */
  alarm: number | null = null;
  /** Which site each target belongs to: 0 is yours. */
  readonly side: number[] = [];
  private readonly hold: Vec3;
  get pair() { return this.guests as Strikers; }
  protected get theirs() { return 'Korp'; }
  get lost() { return this.pair.jets.filter(j => j.lost).length; }

  constructor(seed: number, load: Loadout = loadout(4, false, 'gbu'), level: Level = 'pilot', edge: Pick<Edge, 'jets'> = {}) {
    super(seed, load, level);
    const r = this.rules = FOUR_LEVELS[level], mine = Math.floor(this.roll() * SHORES.length), other = (mine + 1 + Math.floor(this.roll() * (SHORES.length - 1))) % SHORES.length, places = [SHORES[mine], SHORES[other]];
    this.left = r.time;
    this.total = r.dumps * 2;
    this.shots = this.skill.stock;
    places.forEach((p, k) => {
      const [cx, cz] = p.dumps[0], a = this.roll() * Math.PI * 2, first = this.targets.length;
      for (let i = 0; i < r.dumps; i++) this.put('dump', p.dumps[i]);
      for (let i = 0; i < (k ? 1 : r.guns); i++) for (let q = 0; q < 12; q++) { const b = a + i * 2.1 + q * 0.5, x = cx + Math.sin(b) * 230, z = cz - Math.cos(b) * 230; if (groundHeight(x, z) > 1) { this.put('gun', [x, z]); break; } }
      // The nearest places for a radar, in any order: it has to protect the supplies.
      const spots = [...p.radars].sort((m, n) => Math.hypot(m[0] - cx, m[1] - cz) - Math.hypot(n[0] - cx, n[1] - cz)).slice(0, 4).map(at => ({ at, k: this.roll() })).sort((m, n) => m.k - n.k);
      for (const { at } of spots.slice(0, k ? 1 : r.radars)) this.put('radar', at);
      for (let i = first; i < this.targets.length; i++) this.side[i] = k;
    });
    const middle = (p: (typeof SHORES)[number]) => v3(p.dumps[0][0], groundHeight(...p.dumps[0]), p.dumps[0][1]);
    this.sites = [middle(places[0]), middle(places[1])];
    const safe = (p: (typeof SHORES)[number]) => places.every(q => q.radars.every(t => Math.hypot(t[0] - p.meet[0], t[1] - p.meet[1]) > 15000)), spot = [places[0], ...SHORES].find(safe)!.meet, meet = v3(spot[0], 2600, spot[1]), l = Math.hypot(meet.x, meet.z), b = this.sites[1], w = v3(places[1].meet[0] - b.x, 0, places[1].meet[1] - b.z), wl = Math.hypot(w.x, w.z);
    // On the way in from the meeting point, or as far to one side of it as your radars demand.
    const wait = (turn: number) => { const c = Math.cos(turn), n = Math.sin(turn); return v3(b.x + (w.x * c - w.z * n) / wl * FOUR.hold, 0, b.z + (w.x * n + w.z * c) / wl * FOUR.hold); };
    this.hold = [0, 0.25, -0.25, 0.5, -0.5, 0.75, -0.75].map(wait).find(h => this.up.every(t => Math.hypot(t.pos.x - h.x, t.pos.z - h.z) > FOUR.clear)) ?? wait(0);
    // Over the mountains from the south-east.
    this.guests = new Strikers(KORP, meet, norm(v3(-0.72, 0, -0.69)), 160 + l / 210);
    if (edge.jets !== undefined) this.guests.short(edge.jets);
  }

  prepare(seconds: number) { this.left -= seconds; this.pair.prepare(seconds); }
  /** Dumps that burn, and dumps standing at one of the sites. */
  get burnt() { return this.total - this.dumps; }
  standing(side: number) { return this.targets.filter(t => t.what === 'dump' && !t.gone && this.side[t.id] === side); }
  /** Korp still means to deal with the other site. */
  private get covered() { return this.pair.able.length > 0 && this.pair.stage !== 'home'; }

  /** A hunter only silences the radars of the site it flies to. */
  get silent() { const r = this.eye; return this.weapons.flying.some(m => !m.spent && m.kind === 'arm' && m.age > 3 && (!r || !this.targets[m.target] || flat(this.targets[m.target].pos, r.pos) < FOUR.hush)); }
  protected get further(): Partial<Raiders> {
    return {
      radars: this.up.filter(t => this.side[t.id] === 1), dumps: this.standing(1), hold: this.hold, signal: this.alarm !== null || this.near,
      bomb: (j: Friend, at) => { const m = { id: 900 + this.dropped++, age: 0, target: at.id, spent: false, kind: 'gbu' as const, trail: [], wing: true, pair: true, pos: v3(j.pos.x, j.pos.y - 2, j.pos.z), vel: { ...j.vel } }; this.weapons.flying.push(m); return m; },
    };
  }
  private dropped = 0;
  /** You are on your way in. */
  private near = false;

  /** Two carries bombs, and leaves the other site to Korp. */
  get hunt(): Hunt {
    const h = super.hunt, waits = this.awaits(false);
    return { ...h, seeker: SEEKERS.gbu, targets: h.targets.map((t, i) => waits || this.covered && this.side[i] === 1 ? null : t), none: waits ? 'We meet Korp first. Staying with you' : 'Nothing left at our site. Staying with you' };
  }
  protected best(s: Flight) {
    const cost = (t: Mark) => len(sub(t.pos, s.pos)) * { dump: 0.2, ship: 0.6, radar: 1, gun: 2 }[t.what] * (this.enough(t) ? 50 : 1) * (this.covered && this.side[t.id] === 1 ? 40 : 1);
    return this.targets.filter(t => this.there(t)).sort((a, b) => cost(a) - cost(b))[0]?.id ?? -1;
  }
  get meeting() { return this.phase === 'strike' && this.awaits(this.picked); }
  fix(s: Flight): Fix | null {
    if (this.meeting) return this.tryst;
    const t = this.targets[this.selected];
    return !t || !this.there(t) ? null : { source: this.inSight(s, t) ? 'VISUAL' : 'GROUND', name: KINDS[t.what].name, pos: { ...t.pos }, vel: { ...t.vel } };
  }
  others(s: Flight): Other[] {
    return [...this.targets.filter(t => this.there(t) && (this.meeting || t.id !== this.selected) && (t.what === 'radar' || this.inSight(s, t))).map(t => ({ id: t.id, name: KINDS[t.what].name, pos: t.pos, vel: t.vel })), ...shown(this.pair.jets, s)];
  }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.upkeep(s, dt);
    if (this.phase === 'strike') this.left -= dt;
    this.near = !s.onGround && this.pair.met && flat(s.pos, this.sites[0]) < FOUR.signal;
    this.choose(s, dt);
    this.defend(s, dt);
    this.assist(s, this.sites[1], dt);
    for (const c of this.pair.calls.splice(0)) this.calls.push({ from: 'KORP', ...c });
    const alive = this.alive(), was = this.dumps;
    this.radar.primary = this.selected;
    this.radar.step(s, alive.map(t => t ? { pos: t.pos, vel: t.vel, range: 20000, heat: 0.35 } : null), dt);
    for (const h of this.weapons.step(s, alive, this.selected, dt)) this.wound(h);
    this.intercept();
    this.incoming(s, dt);
    this.strike(dt);
    if (this.alarm === null && this.targets.some(t => t.gone)) this.warn();
    this.suffer(s, dt);
    if (s.crashed) return;
    const now = this.targets[this.selected];
    if (!now || !this.there(now)) this.picked = false;
    if (!now || !this.there(now) || !this.picked && (now.what !== 'dump' && this.dumps || was !== this.dumps)) this.select(this.best(s));
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'strike') return;
    if (this.burnt >= this.rules.need) { this.phase = 'home'; this.log.push('Enough supplies are burning'); this.pair.leave('That is enough. We are going home. Good work'); }
    else if (this.left <= 0) { this.phase = 'failed'; this.failure = `${this.dumps === 1 ? 'One supply dump was' : `${big(count(this.dumps))} supply dumps were`} driven off. ${this.burnt ? `Only ${count(this.burnt)}` : 'None'} of ${count(this.total)} burned, and ${count(this.rules.need)} were needed`; }
  }
  /** The first hit is seen and heard at both sites. */
  private warn() {
    this.alarm = this.time;
    this.log.push('Both sites were warned');
    if (this.phase !== 'strike') return;
    this.left = Math.min(this.left, this.rules.drive);
    this.calls.push({ from: 'GROUND', text: `Both sites are warned. They drive the rest away in ${clock(this.left)}`, urgent: true });
  }

  alert(s: Flight): string {
    if (this.crew) return this.crew;
    const m = this.threat(s), r = this.watched(s);
    if (m) return `Missile, ${said(m)}, ${(m.range / 1000).toFixed(1)} km. ${escape(m, 'Get low or behind a hill, turn hard, drop chaff (H)')}`;
    if (r && r.range < DEFENCE.range * 1.3) return `Radar sees you from ${r.clock} o'clock, ${(r.range / 1000).toFixed(1)} km. ${this.tip(s)}`;
    if (this.phase === 'strike' && this.left < 60) return `The supplies are driven off in ${Math.ceil(this.left)} s`;
    return s.onGround ? '' : this.plight;
  }
  /** What Korp is doing, for the line of text at the top. */
  get status(): string {
    const p = this.pair, n = this.standing(1).length, rest = n ? `${big(count(n))} dump${n === 1 ? '' : 's'} left at the other site` : 'The other site is burning';
    if (!this.covered) return p.sent ? `${rest}. Korp ${p.able.length ? 'is on the way home' : 'is out of the fight'}` : `Korp cannot come today. ${rest}`;
    if (p.stage === 'inbound') return `Meet Korp at MEET. They arrive in ${clock(p.due)}`;
    if (p.stage === 'wait') return `Korp is waiting for you at MEET, ${clock(PAIR.wait - p.waited)} more`;
    return p.going ? `Korp is attacking. ${rest}` : p.met ? 'Korp goes in when you do. Follow STEER to your site' : 'Korp is waiting near the other site, but not for long';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return `Enough supplies are burning.${this.dumps ? ` ${big(count(this.dumps))} left, if you dare.` : ''} Return home and land`;
    if (this.phase !== 'strike') return '';
    if (s.onGround && !s.flown) return `${this.status}. Take off and follow STEER`;
    const n = this.rules.need - this.burnt;
    return `${this.status}\n${big(count(n))} more dump${n === 1 ? '' : 's'} must burn, ${count(this.standing(0).length)} left at your site. ${this.alarm === null ? 'Not warned yet' : 'Driven off'}${this.alarm === null ? `. ${clock(this.left)} left` : ` in ${clock(this.left)}`}`;
  }
}
