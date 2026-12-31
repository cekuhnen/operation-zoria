import { Armed } from './armed';
import { type Flight, axes } from './flight';
import { type Fix, random } from './intercept';
import { LENS, lookThrough } from './lens';
import { LEVELS, type Level } from './levels';
import { type Loadout, loadout } from './loadout';
import { type Vec3, dot, len, v3 } from './math';
import { clearLine, sourceOf } from './radar';
import { groundHeight } from './terrain';

const DEG = Math.PI / 180;
const flat = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.z - b.z);
const ahead = (h: number) => v3(Math.sin(h), 0, -Math.cos(h));

export type ShipKind = 'freighter' | 'tanker' | 'ferry' | 'trawler';
const SHAPE: Record<ShipKind, { length: number; width: number; height: number; speed: [number, number]; word: string }> = {
  freighter: { length: 140, width: 21, height: 26, speed: [5, 7], word: 'cargo ship' },
  tanker: { length: 170, width: 26, height: 28, speed: [5, 7], word: 'tanker' },
  ferry: { length: 118, width: 20, height: 28, speed: [8, 9.5], word: 'ferry' },
  trawler: { length: 26, width: 8, height: 12, speed: [2, 4], word: 'fishing boat' },
};
/** An invented power cable across the Gulf of Riga, from coast to coast. */
export const CABLE = { from: { x: -17000, z: -12000 }, to: { x: -92500, z: 2000 } };
export const SILENT = {
  /** How far out along the cable the search area may lie, and how wide it is. */
  along: [0.28, 0.46], area: 17000, spread: 14000, gap: 5000, two: 2, speed: 6.5,
  /** A picture: how close, closer than that with the bare camera, below this height, and how far off its line you may be. */
  photo: { range: 700, pod: 1300, high: 400, off: 50 * DEG, pause: 0.7 },
  /** Your eyes and the camera tell what kind of ship it is; the camera only where the nose points. */
  tell: { eyes: 2500, range: 6500, pod: 10000, cone: 25 * DEG }, two_sees: 20000, safe: 60,
};
/** What a level changes: ships that send a signal, silent fishing boats, silent cargo ships beside the one you want, seconds until it reaches the cable, and how far your radar finds ships. */
export const SILENT_LEVELS: Record<Level, { open: number; boats: number; others: number; time: number; radar: number }> = {
  cadet: { open: 4, boats: 1, others: 1, time: 1080, radar: 24000 },
  pilot: { open: 5, boats: 1, others: 2, time: 900, radar: 20000 },
  veteran: { open: 5, boats: 2, others: 3, time: 780, radar: 15000 },
};
/** Invented ships. The words mean sun, gull, wave, amber, dawn, star, wind, birch, lark, fir, rain and moon. */
const NAMES = ['SAULE', 'KAIJA', 'VILNIS', 'DZINTARS', 'AUSMA', 'ZVAIGZNE', 'VEJS', 'BERZS', 'CIRULIS', 'EGLE', 'LIETUS', 'MENESS'];
/** Why an honest ship is silent. */
const EXCUSES = ['Our transmitter is broken. Thank you for checking', 'Sorry, we have had no power on the bridge since this morning', 'We did not know our signal was off. Switching it on'];

export interface Vessel {
  id: number; kind: ShipKind; name: string; pos: Vec3; vel: Vec3; heading: number; speed: number;
  /** Tells everyone who it is. */ signal: boolean; /** The one you are looking for. */ guilty: boolean;
  /** Seen by your radar, camera or eyes at least once: from then on the coastguard follows it. */ known: boolean;
  /** You know what kind of ship it is. */ told: boolean; /** Checked, and not the one. */ cleared: boolean;
  by: '' | 'VISUAL' | 'CAMERA';
}
export type End = 'stern' | 'bow' | 'side';

/**
 * One ship in the Gulf of Riga has switched off its signal and is heading for a power cable. Find it among the traffic, read
 * the stern from low level, and photograph the painted-over name and the anchor in the water. Unarmed, and nobody shoots. Invented.
 */
export class SilentShip extends Armed {
  phase: 'search' | 'identify' | 'home' | 'done' | 'failed' = 'search';
  readonly ships: Vessel[] = [];
  readonly target: Vessel;
  readonly area: { pos: Vec3; reach: number };
  readonly rules: (typeof SILENT_LEVELS)[Level];
  readonly photoRange: number;
  /** The two pictures that prove it. */
  readonly shots = { stern: false, bow: false };
  /** Pictures taken, and ships without a signal that you or Two have checked. */
  pictures = 0;
  tips = SILENT.two;
  foundAt = 0;
  closest = Infinity;
  /** Seconds until it reaches the cable. */
  left: number;
  /** Words from a ship, for the radio. */
  readonly calls: string[] = [];
  /** What pictures showed since the last step, for the flight log. */
  private notes: string[] = [];
  private wait = 0;
  private look = 0;

  constructor(readonly seed: number, load: Loadout = loadout(0), level: Level = 'pilot', /** A closed layer of cloud hides them from above. */ private overcast = false) {
    super(load, LEVELS[level], 'ship');
    const r = random(seed), rules = this.rules = SILENT_LEVELS[level], { from, to } = CABLE, names = [...NAMES];
    const run = Math.hypot(to.x - from.x, to.z - from.z), line = v3((to.x - from.x) / run, 0, (to.z - from.z) / run), name = () => names.splice(Math.floor(r() * names.length), 1)[0];
    this.photoRange = load.pod ? SILENT.photo.pod : SILENT.photo.range;
    this.left = rules.time;
    const out = run * (SILENT.along[0] + r() * (SILENT.along[1] - SILENT.along[0])), mid = v3(from.x + line.x * out, 0, from.z + line.z * out);
    this.area = { pos: mid, reach: SILENT.area };
    const add = (kind: ShipKind, pos: Vec3, heading: number, speed: number, signal: boolean, guilty = false) => {
      const f = ahead(heading), v: Vessel = { id: this.ships.length, kind, name: name(), pos, heading, speed, vel: v3(f.x * speed, 0, f.z * speed), signal, guilty, known: signal, told: signal, cleared: false, by: '' };
      this.ships.push(v);
      return v;
    };
    /** Clear water all the way, and never through another ship. */
    const free = (pos: Vec3, h: number, speed: number, gap: number) => {
      const f = ahead(h), at = (t: number) => v3(pos.x + f.x * speed * t, 0, pos.z + f.z * speed * t);
      if (this.ships.some(o => flat(o.pos, pos) < gap)) return false;
      for (let t = 0; t <= 1800; t += 60) { const p = at(t); if (groundHeight(p.x, p.z) > 0 || this.ships.some(o => Math.hypot(o.pos.x + o.vel.x * t - p.x, o.pos.z + o.vel.z * t - p.z) < 500)) return false; }
      return true;
    };
    const across = Math.atan2(line.x, -line.z) + Math.PI / 2;
    const place = (make: () => [Vec3, number, number], gap: number): [Vec3, number, number] => { let p = make(); for (let i = 0; i < 400 && !free(...p, gap); i++) p = make(); return p; };
    // It comes from either side and crosses the cable in exactly the time there is.
    this.target = add('freighter', ...place(() => {
      const h = across + (r() < 0.5 ? Math.PI : 0) + (r() - 0.5) * 70 * DEG, f = ahead(h), k = (r() - 0.5) * 9000, d = SILENT.speed * rules.time;
      return [v3(mid.x + line.x * k - f.x * d, 0, mid.z + line.z * k - f.z * d), h, SILENT.speed];
    }, 0), false, true);
    const anywhere = (kind: ShipKind) => () => { const a = r() * Math.PI * 2, d = Math.sqrt(r()) * SILENT.spread, [low, high] = SHAPE[kind].speed; return [v3(mid.x + Math.sin(a) * d, 0, mid.z + Math.cos(a) * d), r() * Math.PI * 2, low + r() * (high - low)] as [Vec3, number, number]; };
    for (let i = 0; i < rules.others; i++) add('freighter', ...place(anywhere('freighter'), SILENT.gap), false);
    for (let i = 0; i < rules.boats; i++) add('trawler', ...place(anywhere('trawler'), SILENT.gap), false);
    for (let i = 0; i < rules.open; i++) { const kind = (['ferry', 'freighter', 'tanker', 'trawler', 'freighter'] as const)[i % 5]; add(kind, ...place(anywhere(kind), 2500), true); }
    // Nothing is chosen until something is found.
    this.selected = -1;
  }

  /** They sail on while the jet is still being loaded. */
  prepare(seconds: number) { this.sail(seconds); this.left -= seconds; }
  private sail(dt: number) { for (const v of this.ships) { v.pos.x += v.vel.x * dt; v.pos.z += v.vel.z * dt; } }

  // Nothing here is ever attacked.
  protected alive() { return []; }
  protected get ready() { return true; }
  /** Q goes through the ships without a signal that are found and not yet checked. */
  protected flying() { return this.ships.map(v => this.phase === 'search' ? this.open(v) : v.guilty); }
  protected best(s: Flight) { return this.ships.filter(v => this.open(v)).sort((a, b) => this.effort(s, a.pos, a.id) - this.effort(s, b.pos, b.id))[0]?.id ?? -1; }
  private open(v: Vessel) { return !v.signal && v.known && !v.cleared; }
  protected shown(i: number) { return this.ships[i]?.pos ?? null; }
  next(s?: Flight) {
    if (!this.flying().some(Boolean)) this.news = 'No ship without a signal found yet. Search the circle';
    else super.next(s);
  }

  /** What a picture of this ship would show from here, or why there would be none. */
  view(s: Flight, v: Vessel): { range: number; end: End; no: string } {
    const d = v3(s.pos.x - v.pos.x, s.pos.y - 6, s.pos.z - v.pos.z), range = len(d), along = dot(v3(d.x, 0, d.z), ahead(v.heading)) / (Math.hypot(d.x, d.z) || 1), edge = Math.cos(SILENT.photo.off);
    const end: End = along < -edge ? 'stern' : along > edge ? 'bow' : 'side';
    const behind = -dot(d, axes(s.att).fwd) / range < Math.cos(LENS.turn);
    const no = s.onGround ? 'You can only take pictures in flight' : range > this.photoRange ? `Too far for a picture: ${(range / 1000).toFixed(1)} km. Come within ${this.photoRange} m`
      : s.pos.y > SILENT.photo.high ? 'Too high for a picture. Go below 1,300 feet' : behind ? 'The ship is behind you' : !clearLine(s.pos, v3(v.pos.x, 6, v.pos.z)) ? 'Something is in the way' : '';
    return { range, end, no };
  }
  /** What the camera should look at once you are close behind or ahead of the chosen ship: that end of it. */
  detail(s: Flight): { pos: Vec3; size: number } | null {
    const v = this.ships[this.selected];
    if (!v || v.kind === 'trawler') return null;
    const { range, end } = this.view(s, v), f = ahead(v.heading), d = SHAPE[v.kind].length / 2 * (end === 'bow' ? 1 : -1);
    return end === 'side' || range > this.photoRange * 1.6 ? null : { pos: v3(v.pos.x + f.x * d, end === 'bow' ? 5 : 7, v.pos.z + f.z * d), size: end === 'bow' ? 24 : 14 };
  }
  /** Close enough to the search area for a closer map. */
  near(s: Flight) { return !s.onGround && flat(s.pos, this.area.pos) < SILENT.area + 6000; }
  /** The ship a picture would be of: the chosen one, or whichever is closest if that one is far off. */
  private subject(s: Flight) {
    const v = this.ships[this.selected], reach = this.photoRange * 2.5;
    if (v && flat(v.pos, s.pos) < reach) return v;
    return this.ships.filter(o => flat(o.pos, s.pos) < reach).sort((a, b) => flat(a.pos, s.pos) - flat(b.pos, s.pos))[0] ?? null;
  }
  /** Take a picture. */
  launch(s: Flight): string {
    if (this.phase !== 'search' && this.phase !== 'identify') return 'You have all the pictures you need. Return home';
    if (this.wait > 0) return '';
    const v = this.subject(s);
    if (!v) return `No ship close enough for a picture. Come within ${this.photoRange} m`;
    const { end, no } = this.view(s, v);
    if (no) return no;
    this.wait = SILENT.photo.pause;
    this.pictures++;
    v.known = v.told = true;
    if (v.guilty) this.evidence(end);
    else if (v.signal || v.cleared) this.news = `That is the ${v.name}. Nothing wrong with this one`;
    else if (v.kind === 'trawler') this.clear(v, 'A fishing boat. Not the one');
    else if (end === 'stern') { this.clear(v, `The stern reads ${v.name}. The harbour knows this ship`); this.calls.push(`This is ${v.name}. ${EXCUSES[v.id % EXCUSES.length]}`); this.notes.push(`Checked the ${v.name}`); }
    else this.news = end === 'bow' ? 'Picture of the bow. Both anchors are up, but the name is on the stern' : 'Picture of its side. The name is on the stern: come from behind';
    return '';
  }
  private evidence(end: End) {
    if (end === 'side') { this.news = this.phase === 'search' ? 'Picture of its side. The name is on the stern: come from behind' : 'Picture of its side. That proves nothing'; return; }
    const first = this.phase === 'search', again = this.shots[end];
    this.shots[end] = true;
    if (first) { this.phase = 'identify'; this.foundAt = this.time; this.deselected = false; this.selected = this.target.id; }
    if (again) { this.news = `You have the ${end} already. Now the ${end === 'stern' ? 'bow' : 'stern'}`; return; }
    this.notes.push(end === 'stern' ? 'Photographed the painted-over name' : 'Photographed the anchor in the water');
    if (this.shots.stern && this.shots.bow) { this.phase = 'home'; this.news = 'Both pictures are clear. The coastguard has them, and the ship is stopping'; return; }
    this.news = end === 'stern' ? 'The name is painted over. This is the one! Now photograph the bow from ahead' : 'Its anchor hangs in the water. This is the one! Now photograph the stern from behind';
  }
  private clear(v: Vessel, news: string) {
    v.cleared = true;
    this.news = news;
    if (this.selected === v.id) this.selected = -1;
  }
  /** Now you know what kind of ship it is. The one you want is a cargo ship, so a fishing boat is ruled out at once. */
  private tell(v: Vessel) {
    v.told = true;
    if (v.kind === 'trawler') this.clear(v, 'That one is a fishing boat. Not the one'); else this.news = 'A cargo ship without a signal. Read the name on its stern';
  }
  /** Two has a camera as well, and looks at the nearest ship you know nothing about. */
  ask(from: Vec3): string {
    if (!this.tips) return 'I have no more to tell. Staying with you';
    const v = this.ships.filter(o => this.open(o) && !o.told && flat(o.pos, from) < SILENT.two_sees).sort((a, b) => flat(a.pos, from) - flat(b.pos, from))[0];
    if (!v) return this.ships.some(o => this.open(o)) ? 'I cannot read a name from here. Go in low, from behind' : 'I see no silent ship from here';
    this.tips--;
    const bearing = Math.round((Math.atan2(v.pos.x - from.x, from.z - v.pos.z) / DEG + 360) % 360) % 360, where = `bearing ${String(bearing).padStart(3, '0')}`;
    this.tell(v);
    this.news = '';
    return v.kind === 'trawler' ? `The one ${where} is a fishing boat. Forget it` : `The one ${where} is a cargo ship. Worth a look`;
  }

  /** Five times a second: what radar, eyes and camera find. */
  private sense(s: Flight) {
    const fwd = axes(s.att).fwd, reach = this.weapons.load.pod ? SILENT.tell.pod : SILENT.tell.range;
    for (const v of this.ships) {
      const at = v3(v.pos.x, 6, v.pos.z), d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z), range = len(d);
      v.by = '';
      if (!s.onGround && range < reach) {
        const sees = lookThrough(s, at, SHAPE[v.kind].length, this.overcast).blind, nose = dot(d, fwd) / range > Math.cos(SILENT.tell.cone);
        if (nose && !sees) v.by = 'CAMERA';
        if (range < SILENT.tell.eyes && clearLine(s.pos, at) && sees !== 'CLOUD') v.by = 'VISUAL';
      }
      const was = v.known;
      if (v.by || this.radar.tracks[v.id]) v.known = true;
      if (v.by && !v.told && this.phase === 'search') this.tell(v);
      else if (!was && v.known) this.news = 'Contact: a ship without a signal';
    }
    if (this.phase === 'search' && this.selected < 0 && !this.deselected) { this.selected = this.best(s); }
  }

  /** What the map shows: everyone who sends a signal, and the honest ones you have checked. */
  get honest() { return this.ships.filter(v => v.signal || v.cleared); }
  /** The part of the sea still to search. */
  get circles() { return this.phase === 'search' ? [{ pos: this.area.pos, reach: Math.max(SILENT.area, flat(this.target.pos, this.area.pos) + 500) }] : []; }
  fix(_s: Flight): Fix | null {
    if (this.phase === 'home' || this.phase === 'done') return null;
    const v = this.ships[this.selected];
    if (!v) return { source: 'SEARCH', name: 'AREA', pos: { ...this.area.pos }, vel: v3() };
    const name = this.phase === 'identify' ? 'SILENT SHIP' : v.told ? 'CARGO SHIP' : 'NO SIGNAL';
    const held = this.radar.tracks[v.id];
    return { source: v.by || (held ? sourceOf(held) : 'GROUND'), name, pos: v3(v.pos.x, 6, v.pos.z), vel: { ...v.vel } };
  }
  others(_s: Flight) { return this.phase === 'search' ? this.ships.filter(v => this.open(v) && v.id !== this.selected).map(v => ({ id: v.id, name: v.told ? 'CARGO SHIP' : 'NO SIGNAL', pos: v3(v.pos.x, 6, v.pos.z), vel: v.vel })) : []; }

  step(s: Flight, dt: number) {
    if (this.phase === 'done' || this.phase === 'failed') return;
    this.time += dt;
    this.log.push(...this.notes.splice(0));
    this.wait -= dt;
    this.sail(dt);
    // Caught: it gives up before the cable.
    if (this.phase === 'home') { const t = this.target, f = ahead(t.heading); t.speed = Math.max(0, t.speed - 0.1 * dt); t.vel = v3(f.x * t.speed, 0, f.z * t.speed); }
    this.radar.primary = this.selected;
    this.radar.step(s, this.ships.map(v => ({ pos: v3(v.pos.x, 6, v.pos.z), vel: v.vel, range: this.rules.radar * (v.kind === 'trawler' ? 0.6 : 1), heat: v.kind === 'trawler' ? 0.4 : 0.7 })), dt);
    if (this.touches(s)) return;
    this.look -= dt;
    if (this.look <= 0) { this.look = 0.2; this.sense(s); }
    if (s.crashed) return;
    if (this.rearm(s, dt, this.phase === 'home')) this.phase = 'done';
    if (this.phase !== 'search' && this.phase !== 'identify') return;
    this.left -= dt;
    if (this.left <= 0) { this.phase = 'failed'; this.failure = this.foundAt ? 'The ship tore the cable before you had both pictures' : 'The silent ship tore the cable with its anchor'; }
  }
  /** How close you come to a hull, and whether you hit one. */
  private touches(s: Flight) {
    if (s.onGround || s.pos.y > 300) return false;
    for (const v of this.ships) {
      const { length, width, height } = SHAPE[v.kind], f = ahead(v.heading), d = v3(s.pos.x - v.pos.x, 0, s.pos.z - v.pos.z), a = dot(d, f), side = Math.abs(d.x * -f.z + d.z * f.x);
      const x = Math.max(0, Math.abs(a) - length / 2), z = Math.max(0, side - width / 2), y = Math.max(0, s.pos.y - height), gap = Math.hypot(x, y, z);
      this.closest = Math.min(this.closest, gap);
      if (gap < 4) { this.stop(s, 'You flew into a ship'); return true; }
    }
    return false;
  }

  alert(_s: Flight): string {
    return (this.phase === 'search' || this.phase === 'identify') && this.left < 150 ? `The ship reaches the cable in ${Math.ceil(this.left)} s` : '';
  }
  objective(s: Flight): string {
    if (this.phase === 'home') return 'Return home and land';
    if (this.phase !== 'search' && this.phase !== 'identify') return '';
    const left = `${Math.floor(this.left / 60)}:${String(Math.floor(this.left % 60)).padStart(2, '0')} until the cable`;
    if (s.onGround) return `A silent ship is heading for the power cable. Take off and follow STEER. ${left}`;
    const v = this.ships[this.selected], cue = v && this.cue(s, v);
    if (this.phase === 'identify') return `This is the one. ${cue || `Still needed: a picture of the ${this.shots.stern ? 'bow, from ahead' : 'stern, from behind'}`}. ${left}`;
    if (!v) return `Search the circle for ships without a signal. ${left}`;
    return `${cue || (v.told ? 'Cargo ship without a signal. Fly up low behind it and read the name' : 'Ship without a signal. Get closer to see what it is')}. ${left}`;
  }
  /** Once a picture is nearly possible: what is in view, or what is still wrong. */
  private cue(s: Flight, v: Vessel): string {
    const { range, end, no } = this.view(s, v), need: End = this.phase === 'identify' && this.shots.stern ? 'bow' : 'stern';
    if (range > this.photoRange * 1.6) return '';
    if (no) return s.pos.y > SILENT.photo.high ? 'Too high: go below 1,300 feet' : '';
    return end === need ? `${end === 'stern' ? 'Stern' : 'Bow'} in view: press X for a picture` : '';
  }
}
