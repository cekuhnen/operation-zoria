import { soil } from './paving';
import { EJECTED, type Ejection } from './eject';
import { SEEKERS } from './weapons';
import { HARM_COST, HOME_COST, OVER_COST, OWN_COST } from './structures';
import { LEAD, Partner } from './partner';
import type { Together } from './together';
import { Strike } from './strike';
import { HUNT, SubHunt } from './hunt';
import { BOAT_LEVELS, Boats } from './boats';
import { COLUMN, COLUMN_LEVELS, Column } from './column';
import { SILENT, SilentShip } from './silent';
import { RADAR_LEVELS, RadarHunt } from './radarHunt';
import { Beachhead } from './beachhead';
import { CORRIDOR_LEVELS, Corridor } from './corridor';
import { FOUR_LEVELS, Four } from './four';
import { BorderRaid, big, count, TELL } from './border';
import { PAIR } from './pair';
import { depotRules, Depot, HIDDEN } from './depot';
import { trainRules, Train } from './train';
import { GHOST_LEVELS, Ghost } from './ghost';
import { commandRules, Command, RADIO, SMOKE } from './command';
import { Airfield, fieldRules } from './airfield';
import { GLIDE, glideRules, GlideHunt } from './glideHunt';
import { GEESE, WildGeese, geeseRules } from './geese';
import { HEAVY, Heavies } from './heavies';
import { NORTHWESTER, NORTHWESTER_LEVELS, Northwester } from './northwester';
import { LongNight, NIGHT, nightRules } from './longNight';
import { ADVANCE, advanceRules, Advance } from './advance';
import { Bridge, bridgeRules, SPAN } from './bridge';
import { DEFENCE } from './groundFire';
import { HORNETS, Hornets, hornetRules } from './hornets';
import { RESCUE, Rescue, rescueRules } from './rescue';
import { DEFECTION, Defection } from './defection';
import { OWL, Owl, UGGLA } from './owl';
import { DUEL, Duel } from './duel';
import { BOMBERS, ESCORT, Escort } from './escort';
import { TRANSPORT } from './transport';
import { BEAR, BearHunt } from './bearHunt';
import { GEAR_HEIGHT, axes, createFlight, type Flight } from './flight';
import { IDENTITY } from './identity';
import { Intercept, RULES } from './intercept';
import { LEVELS, type Level } from './levels';
import { type Sky, usualSky } from './skies';
import { Fuel, kilos, startFuel } from './fuel';
import { HOME, type Kind, type Loadout, allowed, describe, inWords, isArmed, loadingTime, wingLoad } from './loadout';
import { type Vec3, clamp, fromHeadingPitch, len, v3 } from './math';
import { bomberVelocity } from './bomber';
import { Radio } from './radio';
import type { Friend } from './pair';
import { Tower } from './tower';
import { UnderFire, said } from './underFire';
import { OUT, inPlace, linedUp, outbound, wayIn } from './parking';
import { NEAR, SHELTER, covered, slide, stand } from './shelter';
import { FORM, obstructed } from './taxi';
import { LANDING } from './landing';
import { type Hunt, type Order, THREE, TWO, Wingman } from './wingman';
import type { Outcome, Setup, Story } from './campaign';
import { type Orders, type Stock, afterLoading, withinStock } from './valley';
import type { Result } from './pilots';
import { RAID, Raid } from './raid';
import { LOW_LEVELS, LowRaid } from './lowRaid';
import { ROOKS, ROOK_LEVELS, Rooks } from './rooks';
import { FJORDS, type Station, WATCHED } from './fjords';
import { SHADOW, SHADOW_LEVELS, Shadow } from './shadow';
import type { Twist } from './armed';
import { ROADS, RoadBase, roadRules } from './roadBase';
import { AIRFIELD, REGIONS, ROAD, type Region, STATION, base, useBase } from './terrain';

/** `setup` and `step` are there only in a campaign. */
export interface Task { kind: Kind; /** Where, if not in this mission's usual region. */ place?: Region['id']; seed: number; level: Level; /** Time of day and weather, chosen in the briefing. */ sky?: Sky; setup?: Setup; /** Fly with a wingman. */ wing?: boolean; step?: { campaign: string; number: number; story?: Story; /** On a situation map: what you and Two do today. */ orders?: Orders } }
export interface LogEntry { time: number; text: string; pos: Vec3 }
export interface Point { x: number; z: number; /** Metres above the sea. */ y: number; time: number }
/** Orders for your wingmen, whom of them you mean, a question to Two, or a call to the helicopters or to Korp. */
export type Bidding = Order | 'search' | 'ask' | 'helos' | 'korp' | 'whom' | 'watch' | `watch ${Station}`;
/** These lines of the menu only open another list, or the same one for somebody else. */
export const leadsOn = (o: Bidding) => o === 'whom' || o === 'watch';
/** One line of the menu. `note` says what it means now, or why it cannot be given. */
export interface Choice { key: number; order: Bidding; text: string; note: string; can: boolean; /** Two is doing it. */ now: boolean }
export interface OrderList { title: string; state: string; choices: Choice[]; /** What the key gives when pressed again. */ usual: Bidding }
export interface Path { /** What it was, where the mission alone does not say. */ craft?: Friend['squad']['kind']; /** And whose. */ nation?: Friend['squad']['nation']; who: 'you' | 'wing' | 'bomber' | 'fighter' | 'drone' | 'decoy' | 'jet' | 'cruise' | 'glide' | 'ship' | 'sub' | 'boat' | 'convoy' | 'vehicle' | 'friend'; points: Point[] }
export interface Report {
  success: boolean; headline: string; score: number; grade: string;
  lines: { text: string; points: number }[]; facts: [string, string][]; events: LogEntry[]; paths: Path[]; duration: number;
}

/** The region a task is flown in. */
export const placeOf = (t: Pick<Task, 'kind' | 'place' | 'setup'>): Region['id'] => t.place ?? t.setup?.where ?? HOME[t.kind];
export const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
export { HOME_COST };
export const GRADES: [number, string][] = [[90, 'Outstanding'], [75, 'Very good'], [55, 'Good'], [0, 'Completed']];

/** Seconds until the jet can roll. A campaign can make the crew quicker or slower. */
export const crewTime = (task: Pick<Task, 'setup'> & { level?: Level }, load: Loadout) => Math.max(0, loadingTime(task.level === 'cadet' ? { ...load, full: false } : load) - (task.setup?.start ?? 0));

/** Lead stands no further south than this when Two comes onto the runway behind it. */
const ROOM = 1118;
/** How long the end waits for wingmen: seconds while you stand on the runway, at the end when all are down, and at most, and how near they must be in metres. */
const LINGER = { runway: 15, /** With everything off, and in your own place, where you may want to climb out first. */ after: 4, off: 45, /** Standing about somewhere, or in your own place with the engine running. */ still: 25, place: 90, most: 420, near: 40000 };

/** Who flies with you. Against this many bombers Three comes too. */
export const crews = (kind: Kind) => kind === 'geese' ? [TWO, THREE] : [TWO];
/** One mission from roll-out to debrief: it flies the mission rules and keeps the flight record. */
export class Sortie {
  readonly load: Loadout;
  readonly mission: Intercept | Raid | LowRaid | Duel | Strike | SubHunt | Boats | Column | SilentShip | RadarHunt | Corridor | Four | Depot | Train | Command | Airfield | Advance | Bridge | Rescue | Hornets | Rooks;
  readonly events: LogEntry[] = [];
  readonly radio = new Radio();
  readonly tower = new Tower(this.radio);
  /** Two, and on some missions Three. */
  readonly wings: Wingman[];
  get wing(): Wingman | null { return this.wings[0] ?? null; }
  readonly paths: Path[];
  private next = 0;
  private cue = 0;
  private airborne = false;
  private readonly tanks = new Fuel();
  private landed = false;

  /** The line to the other player, if two fly this mission. */
  link: Together | null = null;
  /** You watch the other player, because your own jet is lost. */
  get watching() { return this.mission instanceof UnderFire && this.mission.watching; }
  /** Two players: this mission lets a friend fly in place of the first wingman. */
  static shares(kind: Kind) { return kind === 'duel' || kind === 'geese'; }

  /** `party`: two players. Whether this computer flies everybody without a player, and seconds until both jets are loaded. */
  constructor(readonly task: Task, load: Loadout, readonly party: { leads: boolean; crew: number } | null = null) {
    const arms = task.setup?.arms;
    this.load = withinStock(allowed(task.kind, load), arms);
    useBase(AIRFIELD);
    this.mission = task.kind === 'shadow' ? new Shadow(task.seed, this.load, task.level) : task.kind === 'rooks' ? new Rooks(task.seed, this.load, task.level) : task.kind === 'hornets' ? new Hornets(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'four' ? new Four(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'road' ? new RoadBase(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'depot' ? new Depot(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'ghost' ? new Ghost(task.seed, this.load, task.level) : task.kind === 'train' ? new Train(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'command' ? new Command(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'airfield' ? new Airfield(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'glide' ? new GlideHunt(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'geese' ? new WildGeese(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'northwester' ? new Northwester(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'night' ? new LongNight(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'advance' ? new Advance(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'bridge' ? new Bridge(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'rescue' ? new Rescue(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'raid' ? new Raid(task.seed, this.load, task.level, task.setup?.drones, task.setup?.surprise) : task.kind === 'low' ? new LowRaid(task.seed, this.load, task.level, (task.sky ?? usualSky(task)) === 'cloud', task.setup) : task.kind === 'bombers' || task.kind === 'transport' ? new Escort(task.seed, this.load, task.level, task.kind === 'transport' ? TRANSPORT : BOMBERS) : task.kind === 'defector' ? new Defection(task.seed, this.load, task.level) : task.kind === 'owl' ? new Owl(task.seed, this.load, task.level) : task.kind === 'bear' ? new BearHunt(task.seed, this.load, task.level) : task.kind === 'duel' ? new Duel(task.seed, this.load, task.level, task.setup?.surprise) : task.kind === 'strike' || task.kind === 'ships' ? new Strike(task.seed, this.load, task.level, task.setup, task.kind === 'ships') : task.kind === 'boats' ? new Boats(task.seed, this.load, task.level, (task.sky ?? usualSky(task)) === 'cloud') : task.kind === 'column' ? new Column(task.seed, this.load, task.level) : task.kind === 'radars' ? new RadarHunt(task.seed, this.load, task.level, (task.sky ?? usualSky(task)) === 'cloud') : task.kind === 'corridor' ? new Corridor(task.seed, this.load, task.level, task.setup?.edge) : task.kind === 'silent' ? new SilentShip(task.seed, this.load, task.level, (task.sky ?? usualSky(task)) === 'cloud') : task.kind === 'sub' ? new SubHunt(task.seed, this.load, task.level, task.setup?.site) : new Intercept(task.seed, task.kind === 'escorts', this.load.pod, task.level, placeOf(task));
    if (arms && !(this.mission instanceof Intercept)) this.mission.weapons.store = afterLoading(this.load, arms);
    // The other side does not wait while the ground crew works.
    this.mission.prepare(Math.max(party?.crew ?? 0, crewTime(task, this.load)));
    this.wings = party ? crews(task.kind).map((who, i) => !i || !party.leads ? new Partner(this.radio, i ? who : party.leads ? who : LEAD, isArmed(task.kind), this.fuel, !i) : new Wingman(this.radio, isArmed(task.kind), this.fuel, who)) : task.wing ? crews(task.kind).map(who => new Wingman(this.radio, isArmed(task.kind), this.fuel, who)) : [];
    if (this.mission instanceof Intercept) this.mission.wing = this.wing; else {
      this.mission.carries = wingLoad(task.kind, !!task.setup?.edge) ?? this.mission.carries;
      this.mission.wings = [...this.wings];
      for (const w of this.wings) if (!w.remote) w.load(this.mission.carries);
    }
    this.mission.radar.overcast = (task.sky ?? usualSky(task)) === 'cloud';
    this.paths = [{ who: 'you', points: [] }, ...this.targets().map(t => ({ who: t.who, points: [], ...(t.craft ? { craft: t.craft, nation: t.nation } : {}) }))];
  }

  /** Before you roll: your wingmen stand beside you on every mission, and you take off together. */
  lineUp(s: Flight) {
    if (this.party && s.onGround) {
      this.beside(s);
      this.wings.forEach((w, i) => w.park(i && !this.party!.leads ? { ...s, pos: { ...this.wings[0].pos } } : s));
      return;
    }
    if (s.onGround) for (const w of this.wings) w.park(s);
  }

  /** The second player's jet stands where Two always stands, and its shelter is Two's as well. */
  private beside(s: Flight) {
    if (!this.party || this.party.leads) return;
    const two = new Wingman(this.radio, true); two.park(s);
    s.pos = { ...two.pos, y: s.pos.y }; s.berth = two.berth;
  }
  /** You are still on the way to the runway. The mission, and every clock in it, begins once you are lined up there. */
  holding = false;
  /** Two players: Lead's computer says that the mission has begun. */
  begun = false;
  /** Begin in the shelter, everybody else in theirs. */
  depart(s: Flight) {
    for (const w of this.wings) w.shelter();
    Object.assign(s, { pos: stand(GEAR_HEIGHT, s.berth), vel: v3(), att: fromHeadingPitch(-Math.PI / 2, 0), door: 0 });
    this.holding = true;
  }
  /** Straight to the runway, as if you had taxied there. */
  hurry(s: Flight) {
    const { pos, vel, att } = createFlight('runway');
    Object.assign(s, { pos, vel, att, door: undefined });
    // A friend may still be on the way, and is seen where they really are.
    if (this.party) { this.beside(s); for (const w of this.wings) if (!w.remote) w.park(s); } else this.lineUp(s);
  }

  /** Kilograms on board when you roll out. */
  get fuel() { return startFuel(this.task.level, this.load); }
  /** What to know about the fuel now, if anything. */
  fuelNote(s: Flight) { return this.tanks.note(s); }

  private targets(): { who: Path['who']; pos: Vec3; gone: boolean; craft?: Path['craft']; nation?: Path['nation'] }[] {
    return [...this.enemies(), ...this.wings.map(w => ({ who: 'wing' as const, pos: w.pos, gone: w.down }))];
  }
  private enemies(): { who: Path['who']; pos: Vec3; gone: boolean; craft?: Path['craft']; nation?: Path['nation'] }[] {
    const m = this.mission;
    // Ground targets do not move, so they need no track.
    if (m instanceof Strike) return m.sea ? m.sites.map(t => ({ who: 'ship', pos: t.pos, gone: t.gone })) : [];
    if (m instanceof Corridor || m instanceof Four) return m.pair.jets.map(j => ({ who: 'friend', pos: j.pos, gone: !j.flying }));
    if (m instanceof Train) return [...m.cars.map((c, i) => ({ who: 'vehicle' as const, pos: c.pos, gone: c.gone || i > 0 && i < m.cars.length - 1 })), ...m.flyers.map(f => ({ who: 'fighter' as const, pos: f.pos, gone: !!f.gone })), ...(m instanceof Ghost ? m.scramble.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone })) : [])];
    if (m instanceof Airfield) return [...m.pair.jets.map(j => ({ who: 'friend' as const, pos: j.pos, gone: !j.flying })), ...m.scramble.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone }))];
    if (m instanceof Advance) return [...(m.pair?.jets ?? []).map(j => ({ who: 'friend' as const, pos: j.pos, gone: !j.flying })), ...m.troops.map(t => ({ who: 'convoy' as const, pos: t.pos, gone: t.gone })), ...m.flyers.map(f => ({ who: f.what === 'helo' ? 'fighter' as const : 'bomber' as const, pos: f.pos, gone: !!f.gone }))];
    if (m instanceof Bridge) return m.targets.filter(t => t.what === 'lorry').map(t => ({ who: 'vehicle' as const, pos: t.pos, gone: t.gone || !!t.away }));
    if (m instanceof Rescue) return [{ who: 'friend', pos: m.helo.pos, gone: m.helo.lost }, ...m.flyers.map(f => ({ who: 'fighter' as const, pos: f.pos, gone: !!f.gone }))];
    if (m instanceof Hornets) return [...m.hinds.map(h => ({ who: 'friend' as const, pos: h.pos, gone: h.lost })), ...m.hunters.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone }))];
    if (m instanceof BorderRaid) return [];
    if (m instanceof Boats) return [{ who: 'convoy', pos: m.ship.pos, gone: false }, ...m.boats.map(b => ({ who: 'boat' as const, pos: b.pos, gone: !!b.gone }))];
    if (m instanceof Column) return m.vehicles.map(v => ({ who: 'vehicle', pos: v.pos, gone: v.gone }));
    if (m instanceof RadarHunt) return m.units.filter(u => u.what === 'radar').map(u => ({ who: 'vehicle', pos: u.pos, gone: u.gone }));
    if (m instanceof SubHunt) return [{ who: 'sub', pos: m.sub.pos, gone: false }];
    if (m instanceof SilentShip) return m.ships.map(v => ({ who: v.guilty ? 'ship' : 'convoy', pos: v.pos, gone: false }));
    // Afterwards you see the way it really took. Its missiles have a place from the start, and a track only once they fly.
    if (m instanceof Shadow) return [...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone || !m.present(b) })), ...Array.from({ length: m.fighters.length * m.rules.load }, (_, i) => ({ who: 'cruise' as const, pos: m.darts57[i]?.pos ?? m.command.pos, gone: !m.darts57[i] || !!m.darts57[i].gone }))];
    // Afterwards you may see who flew below the cargo flight all the time.
    if (m instanceof Owl) return [{ who: 'convoy', pos: m.owl.pos, gone: m.owl.state === 'lost' }, { who: 'friend', pos: m.ally.pos, gone: !!m.ally.gone }, ...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone || !m.present(b) }))];
    if (m instanceof Escort) return [...m.bombers.map(b => ({ who: 'convoy' as const, pos: b.pos, gone: b.state === 'lost' })), ...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone || !m.shows(b) }))];
    // The cruise missiles have a place from the start, and a track only once they fly.
    if (m instanceof BearHunt) return [{ who: 'bomber', pos: m.bear.pos, gone: !!m.bear.gone }, ...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone })), ...Array.from({ length: BEAR.cruise.count }, (_, i) => ({ who: 'cruise' as const, pos: m.cruise[i]?.pos ?? m.bear.pos, gone: !m.cruise[i] || !!m.cruise[i].gone }))];
    // What the bombers launch has a place from the start, and a track only once it flies.
    if (m instanceof Heavies) return [...m.covers.flatMap(g => g.jets).map(j => ({ who: 'friend' as const, pos: j.pos, gone: !j.flying, craft: j.squad.kind, nation: j.squad.nation })), ...m.bears.map(b => ({ who: 'bomber' as const, pos: b.pos, gone: !!b.gone })), ...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone })), ...Array.from({ length: m.most }, (_, i) => { const f = m.flyers[i]; return { who: f?.what ?? 'cruise' as const, pos: f?.pos ?? m.bears[0].pos, gone: !f || !!f.gone || !m.inbound.includes(f) }; })];
    if (m instanceof GlideHunt) return [...m.covers.flatMap(g => g.jets).map(j => ({ who: 'friend' as const, pos: j.pos, gone: !j.flying })), ...m.bombers.map(b => ({ who: 'bomber' as const, pos: b.pos, gone: !!b.gone })), ...m.fighters.map(b => ({ who: 'fighter' as const, pos: b.pos, gone: !!b.gone })), ...m.bombs.map(f => ({ who: 'glide' as const, pos: f?.pos ?? m.goal, gone: !f || !!f.gone }))];
    if (m instanceof Duel) return m.fighters.map(b => ({ who: 'fighter', pos: b.pos, gone: !!b.gone }));
    if (m instanceof Rooks) return m.rooks.map(b => ({ who: b.ours ? 'friend' as const : 'bomber' as const, pos: b.pos, gone: !!b.gone }));
    if (m instanceof LowRaid) return m.flyers.map(f => ({ who: f.what, pos: f.pos, gone: !!f.gone }));
    return m instanceof Raid ? m.drones.map(d => ({ who: 'drone', pos: d.pos, gone: !!d.gone }))
      : [{ who: 'bomber', pos: m.bomber.pos, gone: false }, ...(m.escorts?.pair ?? []).map(f => ({ who: 'fighter' as const, pos: f.pos, gone: false }))];
  }
  /** Who your orders go to where two fly with you, or nobody in particular: then both. */
  private chosen: Wingman | null = null;
  private get called() { const up = this.wings.filter(w => !w.down && !w.remote && !w.landed); return this.chosen && up.includes(this.chosen) ? [this.chosen] : up; }
  /** The menu asks where Two should wait. */
  private placing = false;
  /** Where Two was sent to watch last. */
  private post: Station | null = null;
  /** The menu opens with the first list again. */
  first() { this.placing = false; }
  /** The places that Two can watch. */
  private places(w: Wingman): OrderList {
    const all: [Station, string][] = [['raftsund', 'The way in from the west'], ['sortland', 'The way through the middle'], ['gullesfjord', 'The way in from the north'], ['tjeldsund', 'The way round the east'], ['post', 'The last chance to see it']], at = w.order === 'look' ? this.post : null;
    return { title: `Where should ${w.who.name} wait?`, state: w.doing, usual: `watch ${at ?? 'tjeldsund'}`, choices: all.map(([p, note], i) => ({ key: i + 1, order: `watch ${p}`, text: WATCHED[p][0].toUpperCase() + WATCHED[p].slice(1), note: w.hurt ? 'Too badly damaged' : note, can: !w.hurt, now: p === at })) };
  }
  /** What you can order now. The numbers stay the same on every mission; what makes no sense on this one is left out. */
  orders(s: Flight): OrderList {
    const m = this.mission, all = this.called, w = all[0] ?? this.wings.find(q => !q.remote && !q.landed) ?? null, choices: Choice[] = [], fit = all.filter(q => !q.hurt), hurt = !!w && !fit.length, both = all.length > 1, name = both ? 'They' : w?.who.name;
    if (this.placing && w && !w.down && m instanceof Shadow && m.phase === 'defend') return this.places(w);
    const rails = w && !fit.some(q => q.missiles) ? 'No missiles left' : '', spare = !(m instanceof Intercept) && !!m.hunt.gun && fit.some(q => q.rounds > 0);
    /** Without missiles the cannon is left, where there is something for it. */
    const cannon = (can: boolean) => !rails || can ? '' : spare ? `Only the cannon left, for ${(m as { hunt: Hunt }).hunt.soft ?? 'cruise missiles'}` : rails;
    const add = (key: number, order: Bidding, text: string, no = '', note = '') => { const free = order === 'helos' || order === 'korp' || order === 'whom'; choices.push({ key, order, text, note: hurt && !free ? 'Too badly damaged' : no || note, can: !no && (!hurt || free), now: fit.length > 0 && fit.every(q => q.order === order) }); };
    let usual: Bidding = m instanceof Northwester ? 'korp' : 'helos', ask = false;
    if (w && !w.down) {
      const hunt = m instanceof Intercept ? null : m.hunt, look = m.inspect(), fix = m.fix(s), far = fix && Math.hypot(fix.pos.x - s.pos.x, fix.pos.y - s.pos.y, fix.pos.z - s.pos.z);
      const target = fix && far !== null ? `${fix.name || 'Contact'}, ${far < 9950 ? (far / 1000).toFixed(1) : Math.round(far / 1000)} km` : '';
      if (w.armed && hunt) {
        const mark = m instanceof Intercept ? -1 : m.selected;
        add(1, 'attack', 'Attack at will', cannon(fit.some(q => q.able(hunt))) || (!hunt.targets.some(Boolean) ? 'Nothing to attack yet' : fit.some(q => q.able(hunt)) || !fit.length ? '' : 'Nothing left that fits these targets'), both ? 'They choose the targets' : `${name} chooses the targets`);
        add(2, 'target', 'Attack my target', fit.some(q => q.takes(hunt, mark)) ? '' : target && hunt.tough?.(mark) ? 'That takes a missile or a bomb, and none is left' : target && !look && fit.some(q => q.rounds > 0) && !hunt.one(mark) ? `${name} ${both ? 'have' : 'has'} no contact with it` : cannon(false) || (look ? '' : target ? `${name} cannot attack that one` : 'You have no target'), look ? `${target}. ${both ? 'One of them' : name} looks first` : target);
      }
      if (!(m instanceof SubHunt || m instanceof SilentShip)) add(3, 'look', 'Identify my target', look ? '' : target ? 'Nothing unknown about it' : 'You have no target', target);
      if (w.armed && m instanceof UnderFire) add(4, 'cover', 'Protect me', rails, both ? 'They attack whoever attacks you' : `${name} attacks whoever attacks you`);
      add(5, 'hold', 'Wait here', '', both ? 'They circle where they are now' : `${name} circles where it is now`);
      add(6, 'join', 'Come back to me', '', both ? 'On both your wings' : `On your ${w.who.side < 0 ? 'left' : 'right'} wing`);
      add(7, 'home', 'Fly home', '', base !== AIRFIELD ? both ? 'They circle over the airfield' : `${name} circles over the airfield` : both ? 'They land and stay there' : `${name} lands and stays there`);
      if (m instanceof Rooks) add(8, 'search', m.circles.length > 1 ? 'Search the other area' : 'Search with me', m.sweep() ? '' : m.called ? 'Nothing to search now' : 'No report yet', m.circles.length > 1 ? `${name} looks where you do not` : `${name} takes the other half of the area`);
      if (m instanceof Shadow) { add(8, 'watch', 'Watch a fjord', m.phase === 'defend' ? '' : 'The fight is over', w.order === 'look' && this.post ? `Now ${WATCHED[this.post]}. Choose another place` : 'Choose the place next'); if (w.order === 'look' && !choices.find(c => c.order === 'look')!.can) { choices.find(c => c.order === 'look')!.now = false; choices.at(-1)!.now = true; } }
      if (m instanceof Ghost && !m.found) add(8, 'search', 'Search the railway', m.sweep() ? '' : 'Not now', `${name} starts at the other end`);
      if (m instanceof Owl && m.cargo) add(8, 'search', 'Look at the cargo flight', m.sweep() ? '' : 'It has been looked at', `${name} flies over to Cargo 71`);
      ask = (m instanceof SubHunt || m instanceof SilentShip) && m.phase === 'search';
      if (ask) add(8, 'ask', m instanceof SubHunt ? 'Suggest a spot for a buoy' : 'Tell me what you see', '', m instanceof SubHunt ? 'A helicopter flies there' : 'Two reads the name of a ship near you');
      if (this.wings.filter(q => !q.down && !q.remote && !q.landed).length > 1) add(9, 'whom', both ? 'Speak to Two only' : w === this.wings[0] ? `Speak to ${this.wings[1].who.name} only` : 'Speak to both', '', both ? 'Now both listen' : `Now only ${name} listens`);
      const can = (o: Bidding) => choices.some(c => c.order === o && c.can);
      usual = ask ? 'ask' : m instanceof Shadow && can('attack') && all.every(q => q.order !== 'attack') ? 'attack' : m instanceof Shadow && can('watch') && all.every(q => q.order === 'join') ? 'watch' : all.some(q => q.order !== 'join') ? 'join' : can('attack') ? 'attack' : (m instanceof Rooks || m instanceof Ghost) && can('search') ? 'search' : !w.armed && can('look') ? 'look' : 'join';
    }
    if (m instanceof Hornets && m.phase === 'strike') add(9, 'helos', m.down ? 'Helicopters: go on' : 'Helicopters: land and wait', '', m.down ? 'They stand on the ground' : 'Hidden from fighters');
    if (m instanceof Northwester && m.korp.sent) add(9, 'korp', m.korp.forward ? 'Korp: back to the coast' : 'Korp: come forward to me', m.onCall ? '' : 'Korp is out of the fight', m.korp.forward ? 'It guards the coast again' : 'Then nobody guards the coast');
    const hunted = !(m instanceof Intercept);
    const state = (q: Wingman) => `${q.doing}${q.down || !q.armed ? '' : `. ${q.missiles ? inWords(q.left) : 'No missiles'} left${!q.missiles && q.rounds > 0 && hunted ? ', but the cannon' : ''}`}`;
    return { title: all.length ? `Orders for ${all.map(q => q.who.name).join(' and ')}` : 'Orders', state: !w ? this.party ? 'Your friend decides alone' : 'You are flying alone' : both ? all.map(q => `${q.who.name}: ${state(q)}`).join('\n') : state(w), choices, usual };
  }
  /** Say an order from the menu aloud, before anybody answers: who is meant, then the words of the menu. */
  private speak(order: Bidding) {
    const c = this.orders(this.last).choices.find(c => c.order === order);
    if (!c?.can || leadsOn(order)) return;
    if (order.startsWith('watch ')) { this.radio.say('YOU', `${this.called.map(w => w.who.name).join(' and ')}, watch ${WATCHED[order.slice(6) as Station]}`, true, 0); return; }
    // The lines for the helicopters and Korp name them already.
    const text = c.text.includes(': ') ? c.text.replace(': ', ', ') : `${this.called.map(w => w.who.name).join(' and ')}, ${c.text[0].toLowerCase()}${c.text.slice(1)}`;
    this.radio.say('YOU', text, true, 0);
  }
  /** Mark a spot for the helicopters of the submarine hunt, and tell them. Says why not, if that cannot be. */
  mark(s: Flight): string {
    const m = this.mission;
    if (!(m instanceof SubHunt)) return '';
    const what = m.store, had = m.stock[what], no = m.launch(s);
    if (m.stock[what] < had) this.radio.say('YOU', `Helicopters, drop a ${what} on my mark`, true, 0);
    return no;
  }
  /** Carry out an order from the menu. */
  give(order: Bidding) {
    const m = this.mission;
    this.speak(order);
    if (order === 'helos') { if (m instanceof Hornets) m.shelter(); return; }
    if (order === 'korp') { if (m instanceof Northwester) m.summon(); return; }
    if (order === 'ask') { this.order(); return; }
    if (order === 'search') { this.search(); return; }
    if (order === 'watch') { this.placing = true; return; }
    this.placing = false;
    if (order.startsWith('watch ')) { const w = this.called[0]; if (w && m instanceof Shadow) { this.post = order.slice(6) as Station; w.tell('look', { hunt: null, mark: -1, look: m.watchOver(this.post) }); } return; }
    if (order === 'whom') { this.chosen = this.wings[this.chosen ? this.wings.indexOf(this.chosen) + 1 : 0] ?? null; return; }
    const brief = { hunt: m instanceof Intercept ? null : m.hunt, mark: m instanceof Intercept ? -1 : m.selected, look: m.inspect() }, shoots = order === 'attack' || order === 'target' || order === 'cover';
    // Who cannot do it stays quiet as long as somebody else can.
    const all = this.called, able = all.filter(w => !w.hurt && (!shoots || w.missiles > 0 || order === 'attack' && w.able(brief.hunt) || order === 'target' && w.takes(brief.hunt, brief.mark))), at = m.fix(this.last)?.pos, off = (w: Wingman) => at ? len({ x: w.pos.x - at.x, y: w.pos.y - at.y, z: w.pos.z - at.z }) : 0;
    let who = able.length ? able : all.slice(0, 1);
    // One pair of eyes is enough: whoever is nearer takes the look.
    if (brief.look && (order === 'look' || order === 'target')) who = [...who].sort((a, b) => off(a) - off(b)).slice(0, 1);
    who.forEach((w, i) => w.tell(order as Order, brief, i > 0));
  }
  /** Two looks for them in another area than you. */
  private search() {
    const m = this.mission, w = this.called[0], look = m instanceof Rooks || m instanceof Owl || m instanceof Ghost ? m.sweep() : null;
    if (w && look) w.tell('look', { hunt: null, mark: -1, look });
  }
  /** Where you were a moment ago. */
  private last: Flight = createFlight('air');
  /** The usual order without the menu: attack, or come back. */
  order() {
    const m = this.mission, all = this.called, w = all[0];
    if (!w) return;
    if (m instanceof SubHunt && m.phase === 'search') this.radio.say('TWO', this.suggest(m), true, 1);
    else if ((m instanceof Rooks || m instanceof Ghost) && w.order === 'join' && !w.hurt && !m.hunt.targets.some(Boolean) && m.sweep()) this.search();
    else if (m instanceof SilentShip && m.phase === 'search') this.radio.say('TWO', m.ask(w.pos), true, 1);
    else {
      const h = m instanceof Intercept ? null : m.hunt, out = all.filter(q => q.order === 'attack'), able = all.filter(q => !q.hurt && (q.missiles > 0 || q.able(h)));
      (out.length ? out : able.length ? able : [w]).forEach((q, i) => q.command(!!h?.targets.some(Boolean), m instanceof LowRaid && !m.left ? undefined : h?.none, i > 0, h));
    }
  }
  private offered = false;
  /** Something for the cannon is there, and whoever is on your wing has only the cannon left: you hear once that this is enough for them. */
  private offer(m: Sortie['mission']) {
    if (this.offered || m instanceof Intercept || !this.wings.some(w => !w.missiles && w.rounds > 0)) return;
    const h = m.hunt, w = this.wings.find(q => !q.hurt && !q.missiles && q.order === 'join' && q.able(h));
    if (!w) return;
    this.offered = true;
    this.radio.say(w.who.voice, 'I still have my cannon. Give me the word (J) and I go for the ' + (h.soft ?? 'cruise missiles'), true, 60);
  }
  /** In a submarine hunt Two suggests the next spot, twice. */
  private suggest(m: SubHunt) {
    if (!m.tips) return 'Nothing more to suggest. Staying with you';
    if (!m.stock.buoy) return 'The helicopters have no buoys right now';
    m.tips--;
    m.call('buoy', m.help(), true);
    return 'I have marked a good spot. A helicopter is on its way';
  }
  private note(s: Flight, text: string) { this.events.push({ time: this.mission.time, text, pos: { ...s.pos } }); }
  private record(s: Flight) {
    const time = this.mission.time;
    this.paths[0].points.push({ x: s.pos.x, z: s.pos.z, y: s.pos.y, time });
    this.targets().forEach((t, i) => { if (!t.gone) this.paths[i + 1].points.push({ x: t.pos.x, z: t.pos.z, y: t.pos.y, time }); });
  }

  step(s: Flight, dt: number) {
    slide(s, dt);
    for (const w of this.wings) this.doorOf(w, dt);
    if (this.holding) {
      // Who loses the jet on the way with a friend there does not start the clock: the friend goes on.
      if ((!s.crashed || this.link) && !this.out && !this.formed(s, dt)) { this.last = s; this.escort(s, dt); this.talk(s, dt); this.link?.step(s, dt); return; }
      this.holding = false;
    }
    const m = this.mission, was = m.log.length;
    const twist = m instanceof Intercept ? 'none' : m.twist, phase = m.phase, left = m instanceof Strike || m instanceof Column || m instanceof BorderRaid ? m.left : 0, hits = m instanceof Raid || m instanceof LowRaid || m instanceof Boats ? m.arrived : m instanceof Column ? m.through : 0;
    // The narrow search looks where the chosen target is thought to be.
    this.cue -= dt;
    if (this.cue <= 0) { this.cue = 0.2; m.radar.cue = m.radar.mode === 'narrow' ? m.fix(s)?.pos ?? null : null; }
    m.lingers = this.linger(s, dt);
    m.step(s, dt);
    if (this.safe && s.crashed) { s.crashed = null; this.enough = true; }
    if (this.out) { this.escort(s, dt); this.radio.step(dt); return; }
    this.link?.overhear();
    this.last = s;
    this.escort(s, dt);
    this.offer(m);
    this.log(s, dt, { was, twist, phase, left, hits });
    this.link?.step(s, dt);
  }
  /** You are lined up, and so is everybody else. If you take off without them, or a wingman takes too long, it begins as well. With a friend Lead's computer decides, and it waits for the friend. */
  private formed(s: Flight, dt: number) {
    const mate = this.link && !this.link.partner.down ? this.link.partner : null;
    this.lined = !s.crashed && linedUp(s);
    if (mate && !this.party!.leads) return this.begun;
    if (mate && !mate.grounded || this.lined && (!s.onGround || len(s.vel) > FORM.go)) return true;
    if (!this.lined && !(s.crashed && mate) || mate && !linedUp(mate.body)) { this.late = 0; return false; }
    this.late += dt;
    return !this.wings.some(w => w.taxi) || this.late > FORM.most;
  }
  private lined = false;
  private late = 0;
  /** What to read while you stand on the runway and they are still coming. */
  get joining() {
    const late = this.holding && this.lined ? this.wings.filter(w => w.taxi || w.remote && !w.down && !linedUp(w.body)) : [], s = this.last;
    if (!late.length) return '';
    if (this.party?.leads && late[0].human && s.pos.z > ROOM && s.pos.z < OUT.line) return 'Roll forward a little, to make room for Two';
    return `Wait here for ${late.map(w => w.who.name).join(' and ')}, or just take off. Then the mission begins`;
  }
  /** On the way out your friend is close in front of you. */
  behind(s: Flight) {
    const w = this.link?.partner, { fwd } = axes(s.att);
    return w && !w.down && w.grounded && outbound(s) && !covered(s.pos, s.berth) && obstructed(s.pos, Math.atan2(fwd.x, -fwd.z), [w]) ? `${w.who.name} is right in front of you. Keep your distance` : '';
  }
  /** The doors of a wingman's shelter: open for its engine and when it comes home, shut behind it. */
  private doorOf(w: Wingman, dt: number) {
    // The other computer says how far the doors of its jets are open.
    if (w.remote) return;
    const near = w.grounded && Math.hypot(w.pos.x - SHELTER.x, w.pos.z - w.berth) < (w.taxi ? SHELTER.clear : NEAR);
    const open = near && !w.down && (w.taxi ? w.taxi.awake : w.landing?.stage === 'taxi');
    w.door = clamp(w.door + (open ? dt : -dt) / SHELTER.slide, 0, 1);
  }
  /** The tower and the radio, and what the tower did not like. */
  private talk(s: Flight, dt: number) {
    const rules = this.tower.broken.length;
    this.tower.step(s, dt);
    this.radio.step(dt);
    for (const text of this.tower.broken.slice(rules)) this.note(s, text);
  }
  private escort(s: Flight, dt: number) {
    const m = this.mission, open = !(m instanceof RoadBase && m.closed), over = !this.out && s.onGround && s.flown && (m.phase === 'home' || m.phase === 'done');
    for (const w of this.wings) {
      w.open = open;
      w.recall(over);
      const rest = this.wings.filter(q => q !== w && !q.down), h = m instanceof Intercept ? null : m.hunt;
      w.step(s, h && rest.length ? { ...h, taken: rest.filter(q => q.engaged).map(q => q.target) } : h, [...this.others(), ...rest.map(q => ({ who: q, radius: 40 }))], dt);
    }
  }
  /** Whether the end of the mission may wait for wingmen who are still coming in. The game sets this. */
  waits = false;
  private enough = false;
  private idle = 0;
  private dark = 0;
  private waited = 0;
  /** You have stopped at home after the mission: whatever happens on the ground now, it counts as won. */
  private safe = false;
  /** What to read while the end waits, or nothing. */
  ending = '';
  /** You are climbing out of the jet. That is not interrupted. */
  climbing = false;
  /** You have seen enough. */
  leave() { this.enough = true; }
  /** Everything is done and you are down at home: does the mission wait for the others? Standing on the runway you keep them in the air, so there it soon ends. */
  private linger(s: Flight, dt: number): boolean {
    const W = LINGER, late = this.wings.filter(w => !w.down && !w.remote && w.landing?.stage !== 'parked' && w.open && Math.hypot(w.pos.x, w.pos.z) < W.near);
    this.ending = '';
    if (!this.waits || this.enough || this.out || s.crashed || this.mission.phase !== 'home' || base !== AIRFIELD || !s.onGround || !s.flown) { this.idle = this.waited = this.dark = 0; if (!s.onGround) this.safe = false; return false; }
    const blocks = Math.abs(s.pos.x) < LANDING.wide && Math.abs(s.pos.z) < LANDING.long;
    const still = len(s.vel) < 1, off = s.awake <= 0, there = inPlace(s);
    if (len(s.vel) === 0 && !this.safe) { this.safe = true; if (this.mission instanceof UnderFire) this.mission.damage.fire = null; }
    if (off && there && !this.dark) this.note(s, 'Parked and switched off');
    this.waited += dt;
    this.dark = off ? this.dark + dt : 0;
    this.idle = still && (!late.length || blocks) ? this.idle + dt : 0;
    if (this.climbing) return true;
    if (this.waited > W.most || (late.length ? this.idle > W.runway : this.dark > (there ? W.off : W.after) || this.idle > (there ? W.place : W.still))) return false;
    const names = late.map(w => w.who.name).join(' and ');
    const way = off && !there ? 'Everything is off' : wayIn(s);
    this.ending = !late.length ? `${way}\nPress Enter for the debriefing`
      : blocks ? `${names} ${late.length > 1 ? 'want' : 'wants'} to land too. Roll off the runway to let them in${len(s.vel) < 1 ? `: ${Math.ceil(W.runway - this.idle)} s` : ''}\n${way}\nPress Enter for the debriefing`
      : `${way}\n${late.map(w => `${w.who.name}: ${w.doing.toLowerCase()}`).join('. ')}\nPress Enter for the debriefing`;
    return true;
  }
  private lame = false;
  private log(s: Flight, dt: number, { was, twist, phase, left, hits }: { was: number; twist: Twist; phase: string; left: number; hits: number }) {
    const m = this.mission;
    if (!s.onGround && !this.airborne) { this.airborne = true; this.note(s, 'Took off'); }
    if (this.tanks.step(s, m.phase === 'done' || m.phase === 'failed', dt)) {
      this.radio.say('GROUND', Math.hypot(s.pos.x - base.x, s.pos.z - base.z) < 10000 ? 'You are low on fuel. Land now' : `You have just enough fuel to get ${base === AIRFIELD ? 'home' : 'to the road'}. Come back now`, true, 30);
      this.note(s, `Only enough fuel left to get ${base === AIRFIELD ? 'home' : 'to the road'}`);
    }
    this.listen(s, phase, left, hits, dt);
    this.surprise(twist);
    this.talk(s, dt);
    for (const text of m.log.slice(was)) this.note(s, text);
    if (s.broken && !this.lame) { this.lame = true; this.note(s, `The wheels broke on the ${soil()}`); }
    if (this.airborne && s.onGround && len(s.vel) === 0) { if (!this.landed) this.note(s, 'Landed'); this.landed = true; }
    else if (!s.onGround) this.landed = false;
    if (m.time >= this.next || s.crashed || m.phase === 'done' || m.phase === 'failed') { this.record(s); this.next = m.time + 2; }
  }

  /** You left the jet. Nobody speaks to it any more, and your wingmen stay near you. */
  out: Ejection | null = null;
  eject(s: Flight, out: Ejection) {
    this.out = out;
    this.note(s, EJECTED);
    this.record(s);
    const w = this.mission instanceof Intercept ? null : this.mission.weapons;
    w?.cease();
    // On the runway they simply stay beside the empty jet.
    const up = s.onGround ? [] : this.wings.filter(q => !q.down && !q.landed), eyes = up[0];
    for (const q of up) q.wait();
    this.radio.say(eyes?.who.voice ?? 'GROUND', eyes ? 'I see you, you are out of the jet. I stay here until the helicopter comes' : s.onGround ? 'We see you. The crash crew is on its way' : 'You are off our screens. A rescue helicopter is on its way', true, 0);
  }

  /** Your own jet is lost, but the other player is still in the air: from now on you watch. False if there is nobody to watch. */
  bailOut(s: Flight) {
    const m = this.mission;
    if (!this.link || this.watching || !(m instanceof Duel) || m.phase !== 'defend') return false;
    this.note(s, s.crashed ?? 'Your jet was lost');
    this.record(s);
    m.bailOut(s);
    const alone = this.link.partner.down || !this.link.partner.met;
    if (alone) this.bothLost(m);
    this.link.finish();
    return !alone;
  }
  private bothLost(m: Duel) { m.phase = 'failed'; m.failure = 'Both of you were shot down'; }
  /** One step while you watch. Everybody sees the other player's jet where yours would be. */
  watch(s: Flight, dt: number) {
    const m = this.mission, p = this.link?.partner;
    if (!(m instanceof Duel) || !p) return;
    // You lost your jet before the mission began: the friend goes on to the runway.
    if (this.holding && !p.down && !this.formed(s, dt)) { this.escort(p.body, dt); this.radio.step(dt); this.link!.step(s, dt); return; }
    this.holding = false;
    const { phase, twist } = m, was = m.log.length;
    m.step(p.body, dt);
    this.link!.overhear();
    this.escort(p.body, dt);
    this.listen(p.body, phase, 0, 0, dt);
    this.surprise(twist);
    this.radio.step(dt);
    for (const text of m.log.slice(was)) this.note(p.body, text);
    if (m.time >= this.next) { this.targets().forEach((t, i) => { if (!t.gone) this.paths[i + 1].points.push({ x: t.pos.x, z: t.pos.z, y: t.pos.y, time: m.time }); }); this.next = m.time + 2; }
    this.link!.step(s, dt);
    // Nobody is left in the air.
    if (p.down && m.phase === 'defend') { this.bothLost(m); this.link!.finish(); }
  }

  /** Aircraft the wingman must not fly into. */
  private others() {
    const m = this.mission;
    if (m instanceof Intercept) return [{ who: { pos: m.bomber.pos, vel: bomberVelocity(m.bomber) }, radius: 90 }, ...(m.escorts?.pair ?? []).map(f => ({ who: f, radius: 40 }))];
    if (m instanceof Shadow) return [...m.fighters.filter(b => !b.gone && m.present(b)), ...m.inbound].map(b => ({ who: b, radius: 40 }));
    if (m instanceof BearHunt) return [...(m.bear.gone ? [] : [{ who: m.bear, radius: 90 }]), ...m.fighters.filter(b => !b.gone).map(b => ({ who: b, radius: 40 })), ...m.inbound.map(c => ({ who: c, radius: 40 }))];
    if (m instanceof Corridor || m instanceof Four) return m.pair.jets.filter(j => j.flying).map(j => ({ who: j, radius: 60 }));
    if (m instanceof Ghost) return m.scramble.up.map(b => ({ who: b, radius: 40 }));
    if (m instanceof Train) return m.flown.map(f => ({ who: f, radius: 40 }));
    if (m instanceof Airfield) return [...m.pair.jets.filter(j => j.flying).map(j => ({ who: j, radius: 60 })), ...m.scramble.up.map(b => ({ who: b, radius: 40 }))];
    if (m instanceof Advance) return [...(m.pair?.jets ?? []).filter(j => j.flying).map(j => ({ who: j, radius: 60 })), ...m.flown.map(f => ({ who: f, radius: 40 }))];
    if (m instanceof Hornets) return [...m.living.map(h => ({ who: h, radius: 40 })), ...m.hunters.up.map(b => ({ who: b, radius: 40 }))];
    if (m instanceof Rescue) return [...(m.helo.lost ? [] : [{ who: m.helo, radius: 40 }]), ...m.flown.map(f => ({ who: f, radius: 40 }))];
    if (m instanceof Heavies) return [...m.covers.flatMap(g => g.jets).filter(j => j.flying).map(j => ({ who: j, radius: 60 })), ...m.bears.filter(b => !b.gone).map(b => ({ who: b, radius: 90 })), ...[...m.fighters.filter(b => !b.gone), ...m.inbound].map(b => ({ who: b, radius: 40 }))];
    if (m instanceof Rooks) return m.rooks.filter(b => !b.gone).map(b => ({ who: b, radius: 40 }));
    if (m instanceof GlideHunt) return [...m.covers.flatMap(g => g.jets).filter(j => j.flying).map(j => ({ who: j, radius: 60 })), ...[...m.bombers, ...m.fighters].filter(b => !b.gone).map(b => ({ who: b, radius: 40 }))];
    return m instanceof Strike || m instanceof SubHunt || m instanceof Boats || m instanceof Column || m instanceof SilentShip || m instanceof RadarHunt || m instanceof BorderRaid ? [] : [...m.hunt.targets, m instanceof Duel && !m.ally.gone ? m.ally : null, ...(m instanceof Escort ? m.bombers.filter(b => b.state !== 'lost') : [])].flatMap(t => t ? [{ who: t, radius: 40 }] : []);
  }
  private greeted = false;
  private warned = -1;
  /** Calls that follow from what just happened. */
  private listen(s: Flight, phase: string, left: number, hits: number, dt: number) {
    const m = this.mission, ground = (t: string, urgent = false) => this.radio.say('GROUND', t, urgent, 60);
    if (!this.greeted && this.airborne) {
      this.greeted = true;
      const f = m.fix(s);
      if (f) {
        const dx = f.pos.x - s.pos.x, dz = f.pos.z - s.pos.z, bearing = Math.round((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360) % 360;
        ground(`${m instanceof Heavies ? f.source === 'FLY TO' ? 'Meeting point' : m instanceof LongNight ? 'First contact' : 'Bombers' : m instanceof Advance ? f.source === 'FLY TO' && m.pair ? 'Meeting point' : 'Our troops' : m instanceof Bridge ? 'Bridge' : m instanceof Rescue ? 'Rescue helicopter' : m instanceof Hornets ? 'Our helicopters,' : m instanceof Depot ? 'Depot' : m instanceof Ghost ? 'The railway,' : m instanceof Train ? 'Train' : m instanceof Command ? 'Search area,' : m instanceof Airfield || m instanceof GlideHunt ? f.source === 'FLY TO' ? 'Meeting point' : m instanceof Airfield ? 'Airfield' : f.source === 'SEARCH' ? 'Search area,' : 'Bombers' : m instanceof Beachhead ? f.source === 'FLY TO' ? 'Meeting point' : 'Landing site' : m instanceof Strike ? m.sea ? 'Ships' : 'Target' : m instanceof SubHunt || m instanceof SilentShip ? 'Search area' : m instanceof Boats ? 'Drone boats' : m instanceof Column ? 'Column' : m instanceof RadarHunt ? 'Search area,' : m instanceof LowRaid ? 'Engines heard,' : m instanceof Shadow ? f.source === 'FLY TO' ? `Wait near ${WATCHED[m.waits]},` : f.source === 'SEARCH' ? 'Jet heard,' : 'Contact' : m instanceof Rooks ? f.source === 'FLY TO' ? 'The front' : 'Jets heard,' : m instanceof Defection ? 'Contacts' : m instanceof BearHunt ? 'Bomber' : m instanceof Escort && f.source === 'FLY TO' ? m.job.words.Them : 'Contact'} bearing ${String(bearing).padStart(3, '0')}, ${Math.round(Math.hypot(dx, dz) / 1000)} kilometres`);
      }
    }
    if (m instanceof Strike && m.phase === 'strike') for (const [t, words] of [[120, 'two minutes'], [60, 'one minute']] as const) if (left > t && m.left <= t) ground(`${m.words.soon} in ${words}`);
    if (m instanceof Column && m.phase === 'strike') {
      for (const [t, words] of [[120, 'two minutes'], [60, 'one minute']] as const) if (left > t && m.left <= t) ground(`The column reaches the villages in ${words}`);
      if (m.through > hits) ground('An armoured vehicle got through', true);
    }
    if (m instanceof RadarHunt) {
      for (const c of m.calls.splice(0)) if (this.airborne) this.radio.say(c.from ?? 'GROUND', c.text, c.urgent, 60);
    }
    if (m instanceof SubHunt && phase === 'search' && m.phase === 'identify') this.radio.say(this.wing ? 'TWO' : 'GROUND', 'Submarine on the surface', true, 60);
    if (m instanceof Escort) for (const c of m.calls.splice(0)) this.radio.say(c.from, c.text, c.urgent, 8);
    if (m instanceof Corridor || m instanceof Four) {
      for (const c of m.calls.splice(0)) this.radio.say(c.from, c.text, c.urgent, 8);
    }
    if (m instanceof BorderRaid) {
      for (const c of m.calls.splice(0)) if (c.from) this.radio.say(c.from, c.text, c.urgent, 8); else if (this.airborne) ground(c.text, c.urgent);
      if (m.phase === 'strike') for (const [t, words] of [[120, 'two minutes'], [60, 'one minute']] as const) if (left > t && m.left <= t) ground(`${m instanceof Bridge ? 'The second convoy reaches the bridge' : m instanceof Rescue ? `${m.searchers.length ? 'The searchers' : 'Others'} reach the pilot` : m instanceof Train && m.rolling ? 'The train reaches the town' : 'The other engine arrives'} in ${words}`);
    }
    if (m instanceof SilentShip) for (const c of m.calls.splice(0)) this.radio.say('SHIP', c);
    if (m instanceof GlideHunt || m instanceof Heavies) for (const c of m.calls.splice(0)) this.radio.say(c.from ?? 'GROUND', c.text, c.urgent, 8);
    if (m instanceof BearHunt) for (const c of m.calls.splice(0)) ground(c.text, c.urgent);
    if (m instanceof Shadow) for (const c of m.calls.splice(0)) this.radio.say(c.from ?? 'GROUND', c.text, c.urgent, 8);
    if (m instanceof Rooks && this.airborne) for (const c of m.calls.splice(0)) this.radio.say(c.from ?? 'GROUND', c.text, c.urgent, 8);
    if (m instanceof LowRaid) for (const c of m.calls.splice(0)) if (this.airborne) ground(c.text, c.urgent);
    if ((m instanceof Raid || m instanceof LowRaid) && m.arrived > hits) ground('The power station is hit', true);
    if (m instanceof Boats && m.arrived > hits) ground(`The ${m.ship.name} is hit`, true);
    if (phase !== 'home' && m.phase === 'home') ground('Well done. Come home, and call the tower (L) to land');
    // Your wingman watches your back: one call for each missile.
    const eyes = this.watching ? null : this.wings.find(w => w.watches && !w.human);
    if (m instanceof UnderFire && eyes) {
      const t = m.threat(s), n = m.missiles.reduce((a, x) => x.target === 0 && !x.spent ? Math.max(a, x.id) : a, -1);
      if (t && n > this.warned) { this.warned = n; this.radio.say(eyes.who.voice, `Missile on you, ${said(t)}`, true, 0); }
    }
    // A fighter behind you that you cannot see: Two says so if near enough, or else the ground.
    const behind = m instanceof UnderFire && !this.watching ? m.behind(s, dt) : null;
    if (behind) {
      const near = eyes && Math.hypot(eyes.pos.x - s.pos.x, eyes.pos.y - s.pos.y, eyes.pos.z - s.pos.z) < 8000;
      this.radio.say(near ? eyes.who.voice : 'GROUND', behind, true, 0);
    }
  }

  /** The radio brings a surprise, and says how it ended. */
  private surprise(was: Twist) {
    const m = this.mission;
    if (m instanceof Intercept || m.twist === was || m.phase === 'failed') return;
    const w = this.wing, able = !!w?.watches && w.missiles > 0, now = m.twist as 'open' | 'won' | 'missed';
    const words = m instanceof Raid ? { open: 'Two more drones, heading for our weapons store. Your decision', won: 'The weapons store is safe. Thank you', missed: 'They hit the store. No delivery tonight' }
      : m instanceof Strike ? { open: 'A truck is bringing them a new launcher. Stop it if you can', won: 'The truck is stopped. Good work', missed: 'The truck got through with a new launcher' }
      : { open: 'An extra transport is waiting. It can land if you clear the sky in four minutes', won: 'The sky is clear. The transport is coming in', missed: 'The transport is low on fuel and has turned back' };
    this.radio.say('GROUND', words[now], true, 60);
    if (now === 'open' && able && !(m instanceof Duel)) this.radio.say('TWO', w.order === 'attack' ? 'I heard it. I will go for them next' : 'Give me the word (J) and I will take care of it', false, 60);
  }

  report(s: Flight): Report {
    const m = this.mission, success = m.phase === 'done' && !this.out, lines: Report['lines'] = [], facts: Report['facts'] = [];
    const add = (text: string, points: number) => lines.push({ text, points: Math.round(points) });
    const events = [...this.events];
    // Whoever watched to the end has this in the log already.
    if (s.crashed && !this.watching && !this.out) events.push({ time: m.time, text: s.crashed, pos: { ...s.pos } });
    else if (m.failure) events.push({ time: m.time, text: m.failure, pos: { ...s.pos } });

    if (m instanceof Raid) {
      const down = m.main.filter(d => d.gone === 'shot').length, used = m.weapons.used;
      add(`${down} of ${m.main.length} drones stopped`, down / m.main.length * 60);
      add(m.arrived ? `Power station hit ${m.arrived === 1 ? 'once' : `${m.arrived} times`}` : 'Power station untouched', m.arrived || !success ? 0 : 15);
      // Missiles cost far more than cannon rounds, so using few of them counts.
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(10 - used.missiles * 2, 0, 10) : 0);
      facts.push(['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)]);
    } else if (m instanceof LowRaid) {
      const of = (what: string) => m.flyers.filter(f => f.what === what), cruise = of('cruise'), jets = of('jet'), drones = of('drone'), decoys = of('decoy'), n = m.flyers.length - decoys.length, down = (l: typeof m.flyers) => l.filter(f => f.gone === 'shot').length, used = m.weapons.used;
      add(`${down(drones)} of ${drones.length} drones stopped`, down(drones) / n * 60);
      if (jets.length) add(`${down(jets)} of ${jets.length} jet drone${jets.length === 1 ? '' : 's'} stopped`, down(jets) / n * 60);
      add(`${down(cruise)} of ${cruise.length} cruise missile${cruise.length === 1 ? '' : 's'} stopped`, down(cruise) / n * 60);
      add(m.arrived ? `Power station hit ${m.arrived === 1 ? 'once' : `${m.arrived} times`}` : 'Power station untouched', m.arrived || !success ? 0 : 15);
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(14 - used.missiles * 2, 0, 10) : 0);
      facts.push(['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ...(decoys.length ? [['Decoys', `${m.wasted} of ${decoys.length} shot down`] as [string, string]] : []), ['Gun team', m.shot.team ? 'Stopped one drone' : this.task.setup?.guns === false ? 'Kept down by enemy fighters' : m.team.spent ? 'Fired without stopping a drone' : 'Did not have to fire'], ['Cannon rounds fired', String(used.rounds)]);
    } else if (m instanceof Owl) {
      const down = m.shot.gun + m.shot.missile + m.shot.wing, n = m.fighters.length, used = m.weapons.used, b = m.owl, hid = m.lurkers.length, who = `${big(count(hid))} fighter${hid > 1 ? 's' : ''} below the cargo flight`;
      add(!success ? 'The radar plane is not safe' : m.kept ? 'The radar plane is back on its post' : 'The radar plane is safe, but had to leave its post', success ? m.kept ? 35 : 20 : 0);
      add(m.found ? `${who} found in time` : m.sprungAt ? `${who} not found before they attacked` : 'The attack never came', m.found ? 10 : 0);
      add(b.state === 'lost' ? 'The radar plane was lost' : b.frame.whole ? 'The radar plane was never hit' : b.hurt ? 'The radar plane was badly damaged' : 'The radar plane was lightly damaged', success ? b.frame.whole ? 10 : b.hurt ? 3 : 7 : 0);
      add(`${down + m.driven + m.quit} of ${n} fighters shot down or driven off`, (down + m.driven + m.quit) / n * 20);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 10 : 0);
      if (m.own) add('You hit the radar plane or the cargo flight', success ? -25 : 0);
      facts.push(['Uggla', b.state === 'lost' ? 'Shot down, but all seven aboard jumped safely' : m.kept ? 'Watches the sea again' : b.state === 'safe' ? 'Under the cover of your airfield' : 'Still in the air'], ['Cargo 71', m.ally.gone === 'shot' ? 'Shot down, but its pilots got out' : m.begunAt ? 'Flew on to Copenhagen, with a story to tell' : 'Never came into the picture'],
        ...(m.found ? [['Who found the fighters', { eyes: 'You, by eye', camera: 'You, with the camera', radar: 'You, on your radar', two: 'Your wingman' }[m.found]] as [string, string]] : []),
        ['Times its radar went dark', String(m.blinded)], ['Missiles fired at the radar plane', String(m.aimed)], ['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Defection) {
      const down = m.shot.gun + m.shot.missile + m.shot.wing, n = m.fighters.length, used = m.weapons.used, b = m.bombers[0], whole = b.frame.whole ? 10 : b.hurt ? 3 : 7;
      add(success ? 'The defector is safe' : 'The defector is not safe', success ? 35 : 0);
      add(m.metAt ? `Recognised after ${clock(m.metAt)}` : 'Never recognised', m.metAt ? 10 : 0);
      add(b.state === 'lost' ? 'His jet was lost' : b.frame.whole ? 'His jet was never hit' : b.hurt ? 'His jet was badly damaged' : 'His jet was lightly damaged', success ? whole : 0);
      add(`${down + m.driven} of ${n} MiG-29s shot down or driven off`, (down + m.driven) / n * 20);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 10 : 0);
      if (m.blind) add(`Fired at unidentified aircraft ${m.blind === 1 ? 'once' : `${m.blind} times`}`, success ? -Math.min(20, m.blind * 10) : 0);
      if (m.own) add('You hit the defector', success ? -25 : 0);
      facts.push(['The defector', b.state === 'lost' ? 'Shot down, but he ejected safely' : m.parked ? 'Landed at your airfield' : b.state === 'safe' ? 'Safe, and about to land' : 'Still in the air'], ['Missiles fired at him', String(m.aimed)], ['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Escort) {
      const down = m.shot.gun + m.shot.missile + m.shot.wing, n = m.fighters.length, used = m.weapons.used, home = m.bombers.filter(b => b.state === 'safe').length;
      const one = m.job.cargo, own = one ? 'transport' : 'bomber';
      add(one ? `Transport ${home ? 'brought home' : 'not brought home'}` : `${home} of ${m.bombers.length} bombers brought home`, success ? home / m.bombers.length * 30 : 0);
      add(one ? m.launches ? 'Supplies dropped' : 'Supplies not dropped' : `${m.launches} of ${m.bombers.length} bombers launched their missiles`, m.launches / m.bombers.length * 25);
      add(`${down + m.driven} of ${n} fighters shot down or driven off`, (down + m.driven) / n * 20);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 10 : 0);
      if (m.own) add(one ? 'You hit our own transport' : 'You hit one of our own bombers', success ? -25 : 0);
      facts.push(...m.bombers.map(b => [one ? 'Transport' : `Bomber ${b.id + 1}`, b.state === 'lost' ? one ? 'Shot down, but the crew jumped safely' : 'Shot down, but the crew ejected safely' : b.state === 'flying' ? `Still in the air${b.hurt ? ', badly damaged' : ''}` : b.hurt ? 'Came home badly damaged' : b.frame.whole ? 'Came home untouched' : 'Came home with light damage'] as [string, string]), [`Missiles fired at the ${own}${one ? '' : 's'}`, String(m.aimed)], ['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof BearHunt) {
      const down = m.shot.gun + m.shot.missile + m.shot.wing, n = m.fighters.length, used = m.weapons.used, fell = m.bear.gone === 'shot', stopped = m.cruise.filter(c => c.gone === 'shot').length;
      add(fell ? 'Bomber shot down' : m.turned ? 'The bomber lost too much fuel and turned back' : m.escaped ? 'The bomber got away' : 'The bomber was not stopped', fell ? 40 : m.turned ? 30 : 0);
      add(!m.launches ? fell || m.turned ? 'It launched nothing' : 'It had not launched yet' : `${stopped} of ${m.launches} cruise missiles stopped`, success ? m.launches ? 15 : 25 : 0);
      add(`${down + m.driven} of ${n} fighters shot down or driven off`, (down + m.driven) / n * 10);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 10 : 0);
      facts.push(['The bomber', fell ? `Shot down by ${{ gun: 'cannon', missile: 'missile', wing: 'your wingman', '': 'you' }[m.downed]}. The crew jumped safely` : `${m.engines} of 4 engines working`], ['Missiles its flares fooled', String(m.lured)], ['Bursts from its tail gun', String(m.bursts)], ['Fighters shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Heavies) {
      const n = m.bears.length, f = m.felled, down = f.gun + f.missile + f.wing, back = m.bears.filter(b => b.gone !== 'shot' && b.load > 0 && b.state === 'home').length, shot = m.bears.filter(b => b.gone === 'shot').length, used = m.weapons.used, foes = m.shot, u = m.stopped, air = m.places[0], mates = this.wings.length > 1 ? 'Two and Three' : 'Two';
      const real = m.flyers.filter(q => q.what !== 'decoy' && !(m instanceof RoadBase && q.what === 'drone')), halted = real.filter(q => q.gone === 'shot').length, night = m instanceof LongNight;
      add(`${shot + back} of ${n} bombers stopped`, (shot + back) / n * (night ? 25 : 40));
      if (real.length) add(`${halted} of ${real.length} ${night ? 'drones and missiles' : 'cruise missiles'} stopped`, halted / real.length * (night ? 25 : 10)); else add('Not one cruise missile was launched', success ? 10 : 0);
      add(air.hits ? `The airfield was hit ${air.hits === 1 ? 'once' : air.hits === 2 ? 'twice' : `${air.hits} times`}` : 'The airfield was never hit', success && !air.hits ? 5 : 0);
      if (m instanceof RoadBase) {
        add(m.lost ? 'The road is lost' : m.places[1].hits ? 'The road was hit, but still works' : 'The road was never hit', success && !m.lost ? m.places[1].hits ? 3 : 5 : 0);
        facts.push(['Landings on the road', m.landings ? String(m.landings) : 'None'], ['The road', m.found ? 'A drone found it' : 'They never found it'], ['Drones looking for it', `${m.flyers.filter(q => q.what === 'drone' && q.gone === 'shot').length} of ${m.rules.scouts} shot down`]);
      } else if (m.places[1]) add(m.places[1].hits > m.places[1].stands ? 'The radar station is lost' : 'The radar station still works', success && m.places[1].hits <= m.places[1].stands ? 5 : 0);
      const north = m instanceof Northwester ? m : null;
      if (north) {
        const sent = north.covers.reduce((q, g) => q + g.sent, 0), lost = north.covers.flatMap(g => g.jets).filter(j => j.lost).length;
        add(!sent ? 'No other pair could come' : lost ? `${sent - lost} of ${sent} friendly jets came through` : `All ${count(sent)} friendly jets came through`, success ? sent ? (sent - lost) / sent * 10 : 10 : 0);
      } else if (!(m instanceof RoadBase)) { const [came, points] = matesHome(m.cover.sent, m.cover.sent - m.cover.jets.filter(j => j.lost).length, 'F-35'); add(came, success ? points : 0); }
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * (m instanceof RoadBase ? 20 : 15) : 0);
      facts.push(['Bombers', `${down} shot down by you and ${mates}, ${back} turned back`], ['Cruise missiles launched', String(m.launches)], ['Stopped on the way', `${u.gun + u.missile} by you, ${u.wing} by ${mates}, ${north ? `${u.pair} by Korp` : `${u.post} from the ground`}`], ['Their fighters', `${foes.gun + foes.missile} by you, ${foes.wing} by ${mates}${m instanceof RoadBase ? '' : `, ${foes.pair} by ${north ? 'the other pairs' : 'the F-35s'}`}`], ...north ? pairFacts(north) : !m.cover.sent ? [] : [['The F-35s', m.cover.met ? m instanceof WildGeese ? 'Met you, then went ahead' : 'Went in with you' : m.cover.stage === 'inbound' || m.cover.stage === 'wait' ? 'Did not go in' : 'Went in without you'] as [string, string]], ['Missiles, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Rooks) {
      const all = m.rooks.filter(b => !b.ours && b.gone !== 'later'), n = Math.max(1, all.length), u = m.shot, down = u.gun + u.missile + u.wing, stopped = all.filter(b => !b.dropped && (b.gone === 'shot' || b.gone === 'left' || b.state === 'home')).length, used = m.weapons.used;
      add(`${stopped} of ${all.length} Su-25s stopped`, stopped / n * 50);
      add(m.drops ? `${big(count(m.drops))} reached our troops` : 'None of them reached our troops', m.drops || !success ? 0 : 15);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(15 - Math.max(0, used.missiles - n) * 3, 0, 15) : 0);
      if (m.blind) add(`Fired at unidentified aircraft ${m.blind === 1 ? 'once' : `${m.blind} times`}`, success ? -Math.min(20, m.blind * 10) : 0);
      if (m.own) add('You hit one of our own aircraft', success ? -25 : 0);
      facts.push(['Su-25s', `${down} shot down, ${m.turned} turned back`], ['Shot down', `${u.gun} by cannon, ${u.missile} by missile, ${u.wing} by Two`], ['First contact', m.contact === null ? 'You never found them' : `${clock(m.contact)} after the first report`], ['Missiles, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof GlideHunt) {
      const n = m.bombers.length, f = m.felled, down = f.gun + f.missile + f.wing, stopped = m.bombers.filter(b => !b.dropped && (b.gone === 'shot' || b.state === 'home')).length, used = m.weapons.used, foes = m.shot;
      // Whose bombs were all shot down has done no harm, but it got through: that is worth half.
      const caught = m.bombers.filter(b => b.dropped && !b.struck && !m.inbound.some(f => f.of === b.id)).length, b = m.stopped;
      add(`${stopped} of ${n} bombers stopped${caught ? `, and all bombs of ${count(caught)} more shot down` : ''}`, (stopped + caught / 2) / n * 45);
      add(m.drops ? `The bombs of ${count(m.drops)} bomber${m.drops === 1 ? '' : 's'} hit the position` : 'No bomb fell on the position', m.drops || !success ? 0 : 10);
      const [came, points] = matesHome(m.cover.sent, m.cover.sent - m.cover.jets.filter(j => j.lost).length, 'F-16');
      add(came, success ? points : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['Bombers', `${down} shot down, ${m.turned} turned back`], ['Their fighters', `${foes.gun + foes.missile} by you, ${foes.wing} by Two, ${foes.pair} by the F-16s, ${foes.post} from the ground`], ...m.bombers.some(q => q.dropped) ? [['Glide bombs shot down', `${b.gun + b.missile} by you, ${b.wing} by Two`] as [string, string]] : [], ...!m.cover.sent ? [] : [['The F-16s', m.cover.met ? 'Went in with you' : m.cover.stage === 'inbound' || m.cover.stage === 'wait' ? 'Did not go in' : 'Went in without you'] as [string, string]], ['Missiles, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Shadow) {
      const n = m.fighters.length, hits = m.command.hits, kept = m.jets.filter(j => !j.fired).length, flown = m.darts57.length, { gun, missile, wing } = m.shot, used = m.weapons.used, heard = m.reports.filter(r => r.dir && r.told <= m.clock), wrong = heard.filter(r => r.of < 0).length;
      add(hits > m.rules.stands ? 'The command post was destroyed' : hits ? 'The command post was hit, but it still works' : 'The command post was never hit', success ? hits ? 20 : 35 : 0);
      add(kept === n ? n > 1 ? 'Neither Su-57 could fire at it' : 'The Su-57 never fired at it' : n > 1 && kept ? 'One of the two Su-57s fired at it' : n > 1 ? 'Both Su-57s fired at it' : 'The Su-57 fired at it', success ? kept / n * 15 : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(15 - Math.max(0, used.missiles - 2) * 3, 0, 15) : 0);
      m.jets.forEach((j, i) => {
        const b = m.fighters[i], [first, ...then] = j.ways.map(w => FJORDS[w].through), end = b.gone === 'left' ? 'It got away' : b.gone ? 'It was shot down' : j.mode === 'later' ? '' : 'It was still flying';
        facts.push([n > 1 ? `Su-57, number ${i + 1}` : 'The Su-57', j.mode === 'later' ? 'Had not come yet' : `Came through ${first}${then.length ? `, heard your radar and went on through ${then.join(', then ')}` : ''}. ${end}`]);
      });
      facts.push(['First contact', m.found === null ? 'You never had it yourself' : `${clock(Math.max(0, m.found - m.loaded))} after you were loaded`], ['Shot down', `${missile} by missile, ${gun} by cannon, ${wing} by Two`], ['Calls from the ground', `${heard.length}${wrong ? `, ${wrong} about our own jets` : ''}`], ['Its missiles', flown ? `${m.stopped} of ${flown} stopped` : 'None fired'], ['Missiles, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Duel) {
      const down = m.shot.gun + m.shot.missile + m.shot.wing, n = m.fighters.length, used = m.weapons.used;
      add(`${down + m.driven} of ${n} fighters shot down or driven off`, (down + m.driven) / n * 50);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(15 - used.missiles * 2.5, 0, 15) : 0);
      if (m.blind) add(`Fired at unidentified aircraft ${m.blind === 1 ? 'once' : `${m.blind} times`}`, success ? -Math.min(20, m.blind * 10) : 0);
      if (m.own) add('You hit one of our own aircraft', success ? -25 : 0);
      facts.push(['Shot down', `${m.shot.missile} by missile, ${m.shot.gun} by cannon`], ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Strike) {
      const used = m.weapons.used;
      add(`${m.total - m.launchers} of ${m.total} ${m.words.long} ${m.sea ? 'stopped' : 'destroyed'}`, (m.total - m.launchers) / m.total * 50);
      add(m.sea ? m.second ? 'Warship sunk too' : 'Warship still afloat' : m.second ? 'Ammunition depot destroyed too' : 'Ammunition depot left standing', m.second ? 15 : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push([m.sea ? 'Ships sunk' : 'Targets destroyed', `${m.destroyed} of ${m.sites.filter(t => t.trip !== 'later').length}`], ['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ...(used.rockets ? [['Rockets fired', String(used.rockets)] as [string, string]] : []), ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Four) {
      const used = m.weapons.used, p = m.pair, mine = m.targets.filter(t => t.what === 'dump' && t.gone && m.side[t.id] === 0).length;
      add(`${m.burnt} of ${m.total} supply dumps destroyed, ${m.rules.need} needed`, Math.min(1, m.burnt / m.total) * 50);
      add(p.met ? 'You met Korp' : 'Korp had to go alone', p.met && success ? 5 : 0);
      const [came, points] = matesHome(p.sent, p.sent - m.lost, 'Gripen');
      add(came, success ? points : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['The two sites', `${mine} dumps burned at yours, ${m.burnt - mine} at the other`], ['The alarm', m.alarm === null ? 'Never sounded' : `After ${clock(m.alarm)}`], ['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Corridor) {
      const used = m.weapons.used, down = m.total - m.dumps, safe = 2 - m.lost;
      add(`${down} of ${m.total} supply dumps destroyed`, down / m.total * 45);
      add(m.ship.gone ? 'Landing ship sunk too' : 'Landing ship still afloat', m.ship.gone ? 10 : 0);
      if (m.pair.sent < 2) { const [came, points] = matesHome(m.pair.sent, m.pair.sent - m.lost, 'F-35'); add(came, success ? points : 0); }
      else add(safe === 2 ? 'Both F-35s came through' : safe ? 'One F-35 was lost' : 'Both F-35s were lost', success ? safe * 5 : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['Corridor', m.openedAt === null ? 'Never opened' : `Opened after ${clock(m.openedAt)}, open for ${clock(m.openFor)}`], ['The F-35s', `${m.pair.met ? 'Went in with you' : m.pair.stage === 'inbound' || m.pair.stage === 'wait' ? 'Did not go in' : 'Went in without you'}, ${m.pair.sent * 2 - m.pair.jets.reduce((n, j) => n + (j.id < m.pair.sent ? j.weapons : 0), 0)} of ${m.pair.sent * 2} hunters fired`], ['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof BorderRaid) {
      const used = m.weapons.used;
      if (m instanceof Depot) {
        add(`${m.total - m.standing} of ${m.total} full bays destroyed`, (m.total - m.standing) / m.total * 50);
        facts.push(['Set off by another bay', String(m.chained)]);
      } else if (m instanceof Train) {
        if (m instanceof Ghost) add(m.launcher.gone ? 'Missile launcher destroyed' : m.launcher.known ? 'Launcher found, but not destroyed' : 'Missile launcher never found', m.launcher.gone ? 40 : m.launcher.known ? 15 : 0);
        else { add(`${m.burnt} loaded wagons destroyed, ${m.rules.need} needed`, Math.min(1, m.burnt / m.rules.need) * 40); add(m.engine.gone ? 'Engine destroyed' : 'The engine got away', m.engine.gone ? 10 : 0); }
        if (m instanceof Ghost) {
          const foes = m.scramble.shot, down = foes.gun + foes.missile;
          add(m.sentAt === null ? 'Found before they sent fighters' : 'You searched too long, and they sent fighters', success && m.sentAt === null ? 10 : 0);
          facts.push(['Train found', m.foundAt === null ? 'Never' : `After ${clock(m.foundAt)}, by ${{ you: 'you', two: 'Two', pantsir: 'its own radar' }[m.finder!]}`], ['Its radio', m.heard ? `Heard ${m.heard === 1 ? 'once' : `${m.heard} times`}` : 'Never heard'], ['The empty train', m.emptied ? 'Ruled out' : 'Never seen'], ['The Pantsir', m.pantsir.gone ? 'Destroyed' : m.awake ? 'Still there' : 'Never switched on'], ['Their fighters', m.sentAt === null ? 'Not sent' : `${m.scramble.fighters.length} sent${down ? `, ${down} shot down` : ''}`]);
        } else facts.push(['Loaded wagons that got through', String(m.through)], ...(m.flyers.length ? [['Their helicopters', `${m.flyers.filter(f => f.gone === 'shot').length} of ${m.flyers.length} shot down`] as [string, string]] : []));
        if (!(m instanceof Ghost)) facts.push(['The train', m.stoppedAt === null ? 'Never stopped' : `Stopped after ${clock(m.stoppedAt)}`]);
      } else if (m instanceof Command) {
        add(m.post.known ? 'Command post found' : 'Command post never found', m.post.known ? 15 : 0);
        add(m.confirmed ? 'Destroyed, and you saw it' : m.post.gone ? 'Destroyed, but nobody looked' : 'Command post still works', m.confirmed ? 35 : m.post.gone ? 20 : 0);
        facts.push(['Its radio', m.reach >= RADIO.wide ? 'Never heard' : `Located to within ${distance(m.reach)}`], ['Looks after a hit', String(m.looks)]);
      }
      if (m instanceof Airfield) {
        const foes = m.scramble.shot;
        add(`${m.burnt} bombers destroyed, ${m.rules.need} needed`, Math.min(1, m.burnt / m.rules.need) * 40);
        const [came, points] = matesHome(m.pair.sent, m.pair.sent - m.pair.jets.filter(j => j.lost).length, 'MiG-29');
        add(came, success ? points : 0);
        facts.push(['The alarm', m.alarm === null ? 'Never sounded' : `After ${clock(m.alarm)}`], ['Their fighters', `${m.started} of ${m.alerts.length} took off${foes.gun + foes.missile ? `, ${foes.gun + foes.missile} shot down` : ''}`], ['The runway', m.cut ? 'Cut' : 'Open'], ...!m.pair.sent ? [] : [['The MiG-29s', `${m.pair.met ? 'Went in with you' : m.pair.stage === 'inbound' || m.pair.stage === 'wait' ? 'Did not go in' : 'Went in without you'}, ${m.pair.sent * 2 - m.pair.jets.slice(0, m.pair.sent).reduce((n, j) => n + j.weapons, 0)} of ${m.pair.sent * 2} hunters fired`] as [string, string]]);
      }
      if (m instanceof Advance) {
        const { need } = m.rules, down = m.felled.gun + m.felled.missile, helos = m.flyers.filter(f => f.what === 'helo'), dug = Object.values(m.shot).reduce((a, b) => a + b, 0);
        add(success ? `${m.able.length} of ${m.troops.length} vehicles came through` : `${m.arrived} vehicles came through, ${need} needed`, success ? 20 + m.able.length / m.troops.length * 25 : 0);
        add(m.met ? 'You were there when they set off' : 'They had to set off without you', m.met && success ? 5 : 0);
        facts.push(['Dug-in vehicles left', String(m.dug.length)], ['Aircraft shot down', String(down + m.felled.wing + m.felled.pair)], ['Attack helicopters', helos.length ? `${helos.filter(f => f.gone !== 'later').length} came, ${helos.filter(f => f.gone === 'shot').length} shot down` : 'None today'], ['Missile teams', `${big(count(m.teams.reduce((n, t) => n + m.rules.stings - t.left, 0)))} missiles fired, ${m.teams.filter(t => t.mark.gone).length} of ${m.teams.length} destroyed`], ['Targets on the ground', `${dug} destroyed`]);
      }
      if (m instanceof Bridge) {
        const all = m.rules.first + m.rules.second, held = m.stuck + m.burnt;
        add(m.cutAt === null ? 'The bridge still stands' : `Bridge cut after ${clock(m.cutAt)}`, m.cutAt === null ? 0 : 45);
        add(`${Math.min(all, held)} of ${all} lorries stopped`, success ? Math.min(1, held / all) * 20 : 0);
        facts.push(['Lorries that got across', String(m.crossed)], ['Lorries destroyed', String(m.burnt)]);
      }
      if (m instanceof Rescue) {
        const { felled } = m, down = felled.gun + felled.missile + felled.wing;
        add(m.state === 'safe' ? 'The pilot is back' : m.aboard ? 'The pilot was picked up, but did not get home' : 'The pilot was not picked up', success ? 45 : 0);
        add(m.helo.lost ? 'The rescue helicopter was lost' : m.hits ? `The rescue helicopter was hit ${m.hits === 1 ? 'once' : `${m.hits} times`}` : 'The rescue helicopter was never hit', success ? Math.max(0, 20 - m.hits * 6) : 0);
        facts.push(['Rescue helicopter', m.met ? m.backAt === null ? 'Did not come back' : `Back after ${clock(m.backAt)}` : 'Never met you'], ['Searchers', `${m.rules.parties.reduce((a, b) => a + b, 0) - m.searchers.length} of ${m.rules.parties.reduce((a, b) => a + b, 0)} stopped`], ['Attack helicopters', m.rules.hunters ? `${m.flyers.filter(f => f.gone !== 'later').length} came, ${down} shot down` : 'None today'], ...(m.rules.hidden ? [['Hidden gun', m.found ? 'You found it' : 'You did not find it'] as [string, string]] : []));
      }
      if (m instanceof Hornets) {
        const { shot } = m.hunters, n = m.living.length, down = shot.gun + shot.missile + shot.wing;
        add(`${m.rules.sites - m.sites.length} of ${m.rules.sites} radars destroyed`, (m.rules.sites - m.sites.length) / m.rules.sites * 25);
        add(n === HORNETS.count ? 'All four helicopters came through' : `${big(count(n))} of four helicopters ${n === 1 ? 'was' : 'were'} left`, success ? n / HORNETS.count * 30 : 0);
        add(`${big(count(down + m.hunters.driven))} of ${count(m.told.length)} fighters shot down or driven off`, success && m.told.length ? (down + m.hunters.driven) / m.told.length * 15 : 0);
        facts.push(['Shershen', m.met ? m.backAt === null ? 'Did not come back' : `Back after ${clock(m.backAt)}` : 'Never met you'], ['Radars destroyed by them', String(m.byThem)], ['Fighters', `${m.told.length} came, ${down} shot down, ${m.hunters.driven} driven off`], ...(m.gunWas === 'none' ? [] : [['Hidden gun', { hidden: 'Never found', found: 'Still there', round: 'They went round it', gone: 'Destroyed' }[m.gunWas]] as [string, string]]));
      }
      if (m instanceof Hornets) { /* Neither time nor wooden targets count here. */ }
      else if (m instanceof Bridge || m instanceof Rescue) { if (success) add(m.left > 120 ? 'With time to spare' : 'Just in time', m.left > 120 ? 15 : 5); }
      else if (m instanceof Ghost) {
        add(m.pantsir.gone ? 'Pantsir destroyed' : 'The Pantsir is still there', success && m.pantsir.gone ? 10 : 0);
        add(m.wasted ? `${big(count(m.wasted))} wrong wagon${m.wasted === 1 ? '' : 's'} hit` : 'You hit no wrong wagon', success ? Math.max(0, 10 - m.wasted * 5) : 0);
      }
      else if (!(m instanceof Advance)) add(m.wasted ? `${big(count(m.wasted))} ${m instanceof Airfield ? 'wooden jet' : m instanceof Depot ? 'empty bay' : m instanceof Train ? 'wooden tank' : 'abandoned camp'}${m.wasted === 1 ? '' : 's'} hit` : 'Nothing wasted on the wrong target', success ? Math.max(0, 15 - m.wasted * 7) : 0);
      else add(m.lost ? `The troops lost ${count(m.lost)} vehicle${m.lost === 1 ? '' : 's'}` : 'The troops lost nobody', success ? Math.max(0, 15 - m.lost * 5) : 0);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ...(used.rockets ? [['Rockets fired', String(used.rockets)] as [string, string]] : []), ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Boats) {
      const used = m.weapons.used, n = m.boats.length, down = m.shot.gun + m.shot.missile + m.shot.wing;
      add(`${down} of ${n} drone boats stopped`, down / n * 50);
      add(m.arrived ? `The ${m.ship.name} was hit ${m.arrived === 1 ? 'once' : `${m.arrived} times`}` : `The ${m.ship.name} was never hit`, m.arrived || !success ? 0 : 15);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 10 : 0);
      add(`${used.missiles} missile${used.missiles === 1 ? '' : 's'} used`, success ? clamp(14 - used.missiles * 2, 0, 10) : 0);
      facts.push(['Stopped', `${m.shot.gun} by cannon, ${m.shot.missile} by missile${used.rockets ? ' or rocket' : ''}`], ...(used.rockets ? [['Rockets fired', String(used.rockets)] as [string, string]] : []), ['Cannon rounds fired', String(used.rounds)], ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof Column) {
      const used = m.weapons.used, down = m.total - m.armoured - m.through, others = m.vehicles.length - m.total;
      add(`${down} of ${m.total} tanks and armoured carriers stopped`, down / m.total * 50);
      add(`${m.extra} of ${others} trucks and escorts stopped too`, m.extra / others * 15);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['Stopped', `${m.shot.gun} by cannon, ${m.shot.missile} by missile or bomb`], ['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ...(used.rockets ? [['Rockets fired', String(used.rockets)] as [string, string]] : []), ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof RadarHunt) {
      const used = m.weapons.used, down = m.total - m.standing.length, others = m.units.length - m.total;
      add(`${down} of ${m.total} radars put out of action`, down / m.total * 50);
      add(`${m.extra} of ${others} guns and pickups stopped too`, m.extra / others * 15);
      add(m.struck ? `Your jet was hit: ${m.damage.story}` : 'Your jet was never hit', success ? m.damage.kept * 20 : 0);
      facts.push(['Stopped', `${m.shot.gun} by cannon, ${m.shot.missile} by missile or bomb`], ['Missiles or bombs, and rounds', `${used.missiles} and ${used.rounds}`], ...(used.rockets ? [['Rockets fired', String(used.rockets)] as [string, string]] : []), ['Enemy missiles avoided', String(m.dodged)]);
    } else if (m instanceof SubHunt) {
      const used = m.used, up = m.phase !== 'search' && m.phase !== 'failed', shot = m.phase === 'home' || m.phase === 'done';
      add(m.foundAt ? `Submarine found after ${clock(m.foundAt)}` : 'Submarine never found', m.foundAt ? 20 : 0);
      add(up ? 'Forced to the surface' : 'Never surfaced', up ? 35 : 0);
      add(shot ? 'Photographed' : 'No photographs', shot ? 20 : 0);
      add(`${used} warning charge${used === 1 ? '' : 's'} used`, success ? clamp(10 - (used - m.need) * 2.5, 0, 10) : 0);
      facts.push(['Buoys marked', String(m.buoys.filter(b => !b.two).length)], ['Charges close to it', `${m.hits} of ${used}`]);
    } else if (m instanceof SilentShip) {
      const { stern, bow } = m.shots, silent = m.ships.filter(v => !v.signal && !v.guilty), safe = m.closest >= SILENT.safe;
      add(m.foundAt ? `Silent ship found after ${clock(m.foundAt)}` : 'Silent ship never found', m.foundAt ? 25 : 0);
      add(stern ? 'Painted-over name photographed' : 'No picture of the stern', stern ? 20 : 0);
      add(bow ? 'Anchor in the water photographed' : 'No picture of the bow', bow ? 20 : 0);
      add(success ? `Cable safe with ${clock(m.left)} to spare` : m.phase === 'failed' ? 'Cable torn' : 'Ship not yet stopped by the coastguard', success ? clamp(m.left / 240, 0, 1) * 10 : 0);
      if (Number.isFinite(m.closest)) add(safe ? 'Kept a safe distance from every ship' : `Too close to a ship: ${Math.round(m.closest)} m`, success && safe ? 10 : 0);
      facts.push(['Other ships checked', `${silent.filter(v => v.cleared).length} of ${silent.length} without a signal`], ['Pictures taken', String(m.pictures)]);
    } else {
      add(m.known ? `Identified after ${clock(m.identifiedAt)}` : 'Never identified', m.known ? 20 + clamp((600 - m.identifiedAt) / 300, 0, 1) * 10 : 0);
      add(m.signalled ? 'Signalled and turned away' : 'Never signalled', m.signalled ? 25 : 0);
      add(m.escorted >= RULES.escortTime ? 'Escorted out' : 'Not escorted out', m.escorted >= RULES.escortTime ? 20 : 0);
      if (Number.isFinite(m.closest)) {
        const safe = m.closest >= 60;
        if (success || !safe) add(safe ? 'Kept a safe distance from the bomber' : `Too close to the bomber: ${Math.round(m.closest)} m`, success && safe ? 10 : 0);
        facts.push(['Closest to the bomber', distance(m.closest)]);
      }
      if (m.escorts) facts.push(['Closest fighter', distance(m.escorts.closest)], ['Times crowded', String(m.escorts.passes)]);
    }
    const twist = this.twist;
    if (twist) facts.push(m instanceof Raid ? ['Your weapons store', twist === 'won' ? 'Saved' : 'Hit'] : m instanceof Strike ? ['Truck with a new launcher', twist === 'won' ? 'Stopped' : 'Got through'] : ['Extra transport', twist === 'won' ? 'Landed' : 'Turned back']);
    for (const w of this.wings) facts.push([this.wings.length > 1 ? w.who.name : 'Your wingman', w.down ? 'Shot down, but ejected safely' : w.hurt ? `${w.landed ? 'Landed safely with damage' : this.out || m.phase === 'failed' ? 'Was flying home with damage' : 'Flew home safely with damage'}: ${w.damage.story}` : m instanceof SubHunt ? (n => `Suggested ${n} spot${n === 1 ? '' : 's'}`)(HUNT.two - m.tips) : m instanceof SilentShip && m.tips < SILENT.two ? `Looked at ${SILENT.two - m.tips} ship${SILENT.two - m.tips === 1 ? '' : 's'} for you` : isArmed(this.task.kind) ? `${w.kills} ${w.kills === 1 ? 'target' : 'targets'} with ${2 - w.missiles} ${m instanceof Beachhead || m instanceof Command ? 'bombs' : 'missiles'}` : 'Flew beside you']);
    if (this.out) facts.push(['You ejected', this.out.story]);
    const { broken, granted } = this.tower;
    if (broken.length || granted) facts.push(['Control tower', broken.length ? [...new Set(broken)].join('. ') : 'You always asked first']);
    const rate = s.touchdown * 196.85;
    if (success) add(rate < 300 ? 'Smooth landing' : rate < 600 ? 'Firm landing' : 'Hard landing', rate < 300 ? 15 : rate < 600 ? 8 : 0);
    facts.push(['Load', (isArmed(this.task.kind) ? describe(this.load) || 'Cannon only' : 'Unarmed') + (this.load.pod ? ', sensor pod' : '')], ['Ground crew time', clock(crewTime(this.task, this.load))], ['Fuel left', kilos(s.fuel)], ['Mission time', clock(m.time)]);
    if (success) facts.push(['Touchdown', `${rate.toFixed(0)} feet per minute`]);

    const homes = m instanceof Intercept ? 0 : m.structures.homesLost;
    let earned = Math.max(0, lines.reduce((n, l) => n + l.points, 0));
    const pay = (text: string, cost: number) => { const p = Math.min(earned, cost); earned -= p; add(text, -p); };
    if (s.broken) pay('The wheels broke beside the runway', 15);
    // Lost missions pay for them too, but no score falls below zero.
    if (homes) pay(homes === 1 ? 'A civilian building was destroyed' : `${homes} civilian buildings were destroyed`, homes * HOME_COST);
    // Drones come over towns and villages, so there you also answer for where they fall.
    if (m instanceof Raid || m instanceof LowRaid) {
      const over = m.overHomes, { homesHurt: hurt, ownLost: own } = m.structures;
      if (over) pay(over === 1 ? 'One shot down over houses' : `${over} shot down over houses`, over * OVER_COST);
      if (hurt) pay(hurt === 1 ? 'A civilian building was damaged' : `${hurt} civilian buildings were damaged`, hurt * HARM_COST);
      if (own) pay(own === 1 ? 'One of our own buildings or vehicles was destroyed' : `${own} of our own buildings and vehicles were destroyed`, own * OWN_COST);
    }
    const score = lines.reduce((n, l) => n + l.points, 0);
    const headline = success ? 'Mission complete' : this.watching && m.phase !== 'failed' && m.phase !== 'defend' ? 'Your jet was lost, but your friend finished the job' : s.crashed ? `Mission lost. ${s.crashed}` : `Mission lost. ${m.failure}`;
    return { success, headline, score, grade: success ? GRADES.find(([n]) => score >= n)![1] : 'Not completed', lines, facts, events, paths: this.paths, duration: m.time };
  }

  /** The line that goes into the pilot's log. */
  result(r: Report, date = new Date()): Result {
    const m = this.mission;
    const { kind, seed, level, step, place } = this.task;
    return { kind, ...(place && place !== HOME[kind] ? { place } : {}), seed, level, ...(step ? { campaign: true } : {}), success: r.success, score: r.score, grade: r.grade, seconds: Math.round(r.duration), date: date.toISOString(),
      note: r.success ? r.grade : this.out ? EJECTED : r.events.at(-1)?.text ?? r.headline, drones: m instanceof Raid ? m.shot.gun + m.shot.missile : m instanceof LowRaid ? m.mine : 0, ...(m instanceof Strike ? m.sea ? { ships: m.destroyed } : { ground: m.destroyed } : {}), ...(m instanceof Beachhead ? { ground: m.targets.filter(t => t.gone && !t.theirs && t.what !== 'ship').length } : {}), ...(m instanceof BorderRaid ? { ground: m.shot.gun + m.shot.missile } : {}), ...(m instanceof Hornets ? { fighters: m.hunters.shot.gun + m.hunters.shot.missile } : {}), ...(m instanceof Column || m instanceof RadarHunt ? { ground: m.shot.gun + m.shot.missile } : {}), ...(m instanceof Boats ? { boats: m.shot.gun + m.shot.missile } : {}), ...(m instanceof SubHunt ? { subs: m.hits >= m.need ? 1 : 0 } : {}), ...(m instanceof Heavies ? { fighters: m.shot.gun + m.shot.missile + m.felled.gun + m.felled.missile, drones: m.stopped.gun + m.stopped.missile } : m instanceof GlideHunt ? { fighters: m.shot.gun + m.shot.missile + m.felled.gun + m.felled.missile } : m instanceof Rooks ? { fighters: m.shot.gun + m.shot.missile } : m instanceof Duel ? { fighters: m.shot.gun + m.shot.missile } : m instanceof Airfield || m instanceof Ghost ? { fighters: m.scramble.shot.gun + m.scramble.shot.missile } : m instanceof Advance || m instanceof Rescue ? { fighters: m.felled.gun + m.felled.missile } : {}) };
  }

  /** How the surprise ended, if there was one. What was still open when the flight ended was not stopped. */
  private get twist() { const m = this.mission; return m instanceof Intercept || m.twist === 'none' || m.twist === 'waiting' ? undefined : m.twist === 'won' ? 'won' as const : 'missed' as const; }
  /** Near the border: bombers destroyed by anybody, and jets that the other group lost. */
  private get losses(): Pick<Outcome, 'burnt' | 'mates'> {
    const m = this.mission, gone = (jets: { lost: boolean }[]) => jets.filter(j => j.lost).length;
    if (m instanceof GlideHunt) return { burnt: m.bombers.filter(b => b.gone === 'shot').length, mates: gone(m.cover.jets) };
    if (m instanceof Heavies) return { burnt: m.bears.filter(b => b.gone === 'shot' || b.load > 0 && b.state === 'home').length, mates: gone(m.covers.flatMap(g => g.jets)), ...(m instanceof LongNight && m.dark ? { dark: true as const } : {}) };
    if (m instanceof BearHunt) return { burnt: m.bear.gone === 'shot' ? 1 : 0 };
    if (m instanceof Corridor || m instanceof Four) return { mates: gone(m.pair.jets) };
    if (m instanceof Airfield) return { burnt: m.burnt, mates: gone(m.pair.jets) };
    return m instanceof Advance && m.pair ? { mates: gone(m.pair.jets) } : {};
  }
  /** What a campaign remembers of this flight. */
  outcome(s: Flight, r: Report): Outcome {
    const m = this.mission;
    return { kind: this.task.kind, score: r.score, goal: m.phase === 'home' || m.phase === 'done', crashed: !!s.crashed,
      hits: m instanceof Raid || m instanceof LowRaid ? m.arrived : m instanceof Heavies ? m.places[0].hits : 0, launchers: m instanceof Strike ? 3 - m.launchers : 0, depot: m instanceof Strike && m.second, ...(this.wing?.hurt ? { wing: true } : {}), ...(this.wing?.down ? { lost: true } : {}), ...this.losses, ...(this.task.step?.orders ? { ...this.task.step.orders, risk: true as const, bombs: true as const, swap: true as const, search: true as const, loose: m instanceof Raid ? m.left - m.late : m instanceof LowRaid ? m.left : 0, ...(this.twist ? { twist: this.twist } : {}), spent: this.spent(s) } : {}) };
  }
  /** Weapons that will not go back into the store: all that were launched, and with a lost jet all it carried. */
  private spent(s: Flight): Stock {
    if (this.mission instanceof Intercept) return {};
    const w = this.mission.weapons, out: Stock = { ...w.spent };
    if (s.crashed) for (const [k, n] of Object.entries(w.aboard) as [keyof Stock, number][]) out[k] = (out[k] ?? 0) + n!;
    return out;
  }
}
const distance = (m: number) => m < 2000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(1)} km`;

/** The words for the briefing. Everything here is invented; no real unit, person or event is described. */
export interface Briefing { title: string; place: string; situation: string; task: string[]; rules: string; expect: string }
/** How each pair fared in the large battle, and whether you came when one called. */
function pairFacts(m: Northwester): [string, string][] {
  const lost = (g: { jets: { lost: boolean }[] }) => { const n = g.jets.filter(j => j.lost).length; return n ? `. ${big(count(n))} jet${n > 1 ? 's' : ''} lost` : ''; }, k = m.korp;
  return [...m.holders.map((g): [string, string] => [`${g.squad.name}, ${g.side}`, !g.sent ? 'Did not come' : `${g.state === 'clear' ? `Cleared its side${g.aided ? ' with your help' : ''}` : g.state === 'gone' ? 'Left the fight, its fighters came for you' : g.aided ? 'Held its side with your help' : 'Held its side'}${lost(g)}`]),
    ['Korp, coast', !k.sent ? 'Did not come' : `${k.summoned ? `Came forward ${k.summoned === 1 ? 'once' : k.summoned === 2 ? 'twice' : `${k.summoned} times`}` : 'Stayed at the coast'}${lost(k)}`],
    ['Calls for help', m.asked ? `You answered ${m.helped} of ${m.asked}` : 'Nobody had to ask']];
}
/** How the other group fared, in words and points. Nobody can lose points for jets that never set out. */
const matesHome = (sent: number, safe: number, type: string): [string, number] => !sent ? [`No ${type} was left to come`, 10]
  : sent === 1 ? [safe ? `The ${type} came through` : `The ${type} was lost`, safe * 10] : [safe === 2 ? `Both ${type}s came through` : safe ? `One ${type} was lost` : `Both ${type}s were lost`, safe * 5];
const OVER_HOUSES = 'Do not shoot one down over houses: it costs points, and so does every building the wreck hits. Wait until open land is below it.';
/** For every raid across the border: what the map does not show. */
const UNSEEN = 'Radars and guns are not on your map. A radar shows once your receiver hears it, up to 20 km away, and everything else once you see it, from about 9 km. ';
export function briefing(task: Pick<Task, 'kind' | 'level' | 'setup' | 'step' | 'place'>): Briefing {
  const b = usual(task), { setup, step } = task;
  return setup ? { ...b, title: `${step ? `${step.orders ? 'Day' : 'Mission'} ${step.number}: ` : ''}${setup.title}`, place: `${b.title}, ${b.place}`, situation: setup.story } : b;
}
function usual(task: Pick<Task, 'kind' | 'level' | 'setup' | 'place'>): Briefing {
  const { kind, level, setup } = task, { hits, foes } = LEVELS[level], where = placeOf(task), place = REGIONS[where].place;
  if (kind === 'raid') return {
    title: 'Drone raid', place,
    situation: where === 'odesa' ? 'Ground radar has found two groups of three attack drones coming in low over the Black Sea. They are heading for the power station near your airfield.' : 'Ground radar has found two groups of three attack drones flying low towards the power station east of your airfield.',
    task: ['Take off and follow STEER to the first group', hits ? `Stop the drones: the station can take ${hits} hit${hits > 1 ? 's' : ''}, not ${hits + 1}` : 'Stop every drone: the station cannot take a hit', 'Return and land. Landing mid-raid rearms and refuels you'],
    rules: `You may fire at the drones without asking. ${OVER_HOUSES} Bring back missiles if the cannon will do.`,
    expect: 'Drones fly at about 97 knots, 160 m above the ground. They do not turn away or shoot back.',
  };
  if (kind === 'low') {
    const n = setup?.cruise ?? LOW_LEVELS[level].cruise, fast = LOW_LEVELS[level].jets === 1 ? 'a jet drone' : 'two jet drones', jets = setup?.jets ?? 1, missiles = n === 1 ? 'a cruise missile' : 'two cruise missiles';
    return {
      title: 'Low raid', place,
      situation: `Two groups of drones are ${where === 'odesa' ? 'coming in just above the Black Sea' : 'creeping through the valleys'} towards the power station near your airfield, too low for ground radar. Listening posts have heard their engines. Some are decoys. Expect ${fast} and ${missiles} later in the raid.`,
      task: ['Follow STEER to a circle on the map. The drones are inside it, and it grows until they are heard again', 'Find them with radar, target camera and eyes, and shoot them down. Leave decoys alone. Q changes the target or the circle', `Stop ${missiles} too: you get about three minutes' warning`, `${hits ? `The station can take ${hits} hit${hits > 1 ? 's' : ''}, not ${hits + 1}` : 'The station cannot take a hit'}. Return and land. Landing mid-raid rearms and refuels you`],
      rules: `You may fire without asking. ${OVER_HOUSES} ${setup?.guns === false ? 'The gun team beside the power station cannot help while enemy fighters are near.' : 'A gun team beside the power station may stop one slow drone.'}`,
      expect: `From above, your radar loses them against the ground: they show up late, and come and go. Fly as low as they do and they stand out against the sky${where === 'odesa' ? '' : ', but then hills hide them'}. A decoy looks like a drone until your camera is within 2.5 km, or 4.5 km with the sensor pod. Drones fly at 97 knots, ${jets ? 'jet drones at 194, ' : ''}cruise missiles at 380${LOW_LEVELS[level].flares ? ', and those drop flares against your missiles' : ''}.`,
    };
  }
  if (kind === 'strike') return {
    title: 'Ground strike', place: 'Carpathians, Ukraine',
    situation: 'Invading Russian troops have set up three drone launchers in open fields near your airfield, for the next raid on our towns. Our scouts have seen them, but know only roughly where they stand. There is no time limit.',
    task: [setup?.launchers === 1 ? 'Destroy the last launcher' : setup?.launchers === 2 ? 'Destroy both launchers' : 'Destroy all three launchers', 'If you dare: destroy the ammunition depot nearby as well', 'Return and land. Landing early rearms, refuels and repairs you'],
    rules: 'The targets stand in open farmland, far from any house. Fire only at the marked vehicles and the depot.',
    expect: 'STEER leads to the area where the scouts saw the launchers. Nothing shows on your radar at first. Point the nose at the area with the radar on: it finds them from 15 km, if no hill is in between. Your eyes find them from about 9 km. The depot has to be found the same way. A radar guides missiles at you, and guns fire at anything close. Nobody has found those either, but your receiver hears their radars early if no hill is in between: SAM RADAR or GUN, and SEARCH, TRACK or LAUNCH. First you get a beam on the map. Fly across it, and it becomes a place. The radar cannot see you low down or behind a hill, so fly low and climb only to listen or shoot. Take your time to find a way in behind the hills. A radar hunter silences it, which makes height safe for bombs. Chaff (H) helps a little. Switch on the jammer (O) when it starts aiming: it slows it for 12 seconds, then has to cool down, and does nothing within 3 km.',
  };
  if (kind === 'ships') return {
    title: 'Ship strike', place: 'Gotland, Sweden',
    situation: 'An invented crisis: Russian ships have ignored every warning and entered Swedish waters. Three landing ships are heading for an empty beach on Gotland, with a warship to protect them.',
    task: ['Stop all three landing ships before they reach the beach', 'If you dare: sink the warship as well. It takes one anti-ship missile, or two smaller ones', 'Return and land. Landing early rearms, refuels and repairs you'],
    rules: 'Fire only at the marked ships. The beach is empty, and no other ships are near.',
    expect: 'The warship guides missiles at you and its guns fire at anything close. There are no hills at sea: stay below about 150 feet until you shoot, then turn away. The warship may shoot down anti-ship missiles, so do not send just one. Chaff (H) helps a little. Switch on the jammer (O) when it starts aiming: it slows it for 12 seconds, then has to cool down, and does nothing within 3 km.',
  };
  if (kind === 'boats') {
    const [a, b] = BOAT_LEVELS[level].groups, ferry = where === 'gotland', ship = ferry ? 'supply ferry' : 'cargo ship', armed = BOAT_LEVELS[level].armed;
    return {
      title: 'Drone boats', place,
      situation: `${ferry ? 'An invented crisis: ' : ''}${ferry ? 'a' : 'A'} ${ship} is on its way to ${ferry ? 'Slite with goods for the island and no passengers on board' : 'port with an empty hold, to load grain'}. Two groups of fast boats without a crew, full of explosives, are racing towards it over the open ${ferry ? 'Baltic' : 'Black Sea'}: ${a + b} in all.`,
      task: ['Follow STEER to the circle on the map and look for white wakes. Q changes the target or the circle', `${hits ? `Stop the boats: the ship can take ${hits} hit${hits > 1 ? 's' : ''}, not ${hits + 1}` : 'Stop every boat: the ship cannot take a hit'}`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'Nobody is aboard the boats, so you may fire without asking. Keep clear of the ship.',
      expect: `The cannon is the best weapon: go in low, fire short bursts within 1.3 km and watch the water. Boats swing left and right when you come close. ${armed === 1 ? 'One boat carries' : 'Two boats carry'} heat-seeking missiles, and nothing warns you before the launch. Keep the afterburner off near them and drop flares (H).`,
    };
  }
  if (kind === 'column') {
    const { order, missiles, through } = COLUMN_LEVELS[level], n = (what: string) => order.filter(o => o === what).length, tanks = n('tank'), carriers = n('apc'), trucks = n('truck'), teams = n('pickup');
    const many = (k: number, one: string) => `${['no', 'one', 'two', 'three', 'four', 'five'][k]} ${one}${k === 1 ? '' : 's'}`;
    return {
      title: 'Armoured column', place,
      situation: `An invented crisis: Russian troops have landed on an empty beach in the night. ${many(tanks, 'tank').replace(/^./, c => c.toUpperCase())}, ${many(carriers, 'armoured carrier')} and ${many(trucks, 'supply truck')} are driving along a forest road 25 km east of your airfield. The road is closed, and the few people who live near it are safe.`,
      task: ['Follow STEER to the column. Q changes the target', through ? `Stop the tanks and carriers before they reach the villages: ${through === 1 ? 'one' : through} may get through, not ${through + 1}` : 'Stop every tank and carrier before it reaches the villages', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'There are no houses along this road. Fire only at the marked vehicles. Trucks and escorts count for your score.',
      expect: `Tanks need a missile, a bomb, or cannon fire into the engine from behind. Carriers take several good cannon hits, trucks a short burst. Stop the first vehicle and the others leave the road for ${COLUMN.halt} seconds. High up, a radar guides missiles at you: chaff (H) and the jammer (O) help. Low down, ${teams === 1 ? 'a pickup carries' : 'each of two pickups carries'} ${missiles === 1 ? 'one shoulder-fired heat seeker' : 'two shoulder-fired heat seekers'}. Only a smoke trail warns you. Pass once and fast, afterburner off, and drop flares (H). The jammer does nothing against heat seekers.`,
    };
  }
  if (kind === 'radars') {
    const { radars, guns, missiles } = RADAR_LEVELS[level], n = (k: number) => ['no', 'one', 'two', 'three'][k];
    return {
      title: 'Radar hunt', place,
      situation: `Invading Russian troops have put ${n(radars)} air defence radars on high meadows in the Gorgany mountains. Two rescue helicopters with medicine for a village that is cut off cannot fly while a radar is on. They wait until you are done: there is no time limit.`,
      task: ['Follow STEER to the search area, climb above the ridges for a moment and listen', 'Fly across the direction of a radar until its mark is small. Q chooses a mark', `Put ${radars === 2 ? 'both' : `all ${n(radars)}`} out of action`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'The meadows are far from any house. Fire only at the vehicles. Guns and pickups count for your score.',
      expect: `Nobody knows where they stand. One is nearly always on, and your warning receiver gives its direction if no mountain is in between: a narrow beam on the map. Directions from two places cross and give the distance. What you find stays on the map with its age, and grows while the radar may have moved. Blue ground on the map hides you from the radars you know of, at your present height. Fire a missile at a radar and it switches off, folds its antenna and drives to another place${radars > 2 ? ', while the next one takes over' : ', and the other one takes over'}. From close by, your missile usually gets there before it leaves. A radar hunter can lose a radar that has switched off, a ground missile does not. Find one that is off with your eyes or the target camera, inside its mark. A radar hunter only needs to hear its target, everything else needs the exact place. Behind a mountain they cannot see you, but you do not hear them either. ${guns === 1 ? 'A gun guards' : `${n(guns).replace(/^./, c => c.toUpperCase())} guns guard`} the meadows, and a pickup has ${missiles === 1 ? 'one shoulder-fired heat seeker' : `${n(missiles)} shoulder-fired heat seekers`}: flares (H), afterburner off. The jammer (O) works against radars only.`,
    };
  }
  if (kind === 'four') {
    const { dumps, need, radars, guns } = FOUR_LEVELS[level], korp = Math.min(2, setup?.edge?.jets ?? 2), all = dumps * 2;
    return {
      title: 'Four from two fields', place,
      situation: `An invented crisis: Russian troops have landed on two empty shores north-east of your airfield. One air defence protects both, and it cannot look everywhere at once, so they are attacked at the same time. ${korp ? `${korp > 1 ? 'Two Swedish Gripens, call sign Korp, come' : 'One Swedish Gripen, call sign Korp, comes'} over the mountains from another airfield. You and Two take one place, and Korp takes the other.` : 'The Swedish Gripens cannot come today, so you and Two have to manage both.'}`,
      task: [korp ? 'Take off and follow STEER to the meeting point. Korp waits 90 seconds, then goes without you' : 'Take off and follow STEER to the first site', ...(korp ? ['Fly on to your site. Korp goes in when you are 16 km from it'] : []), `${big(count(need))} of the ${count(all)} supply dumps must burn, ${count(dumps)} stand at each place. J sends Two, who carries two guided bombs and two radar hunters`, 'Take the time you need: the supplies cannot leave. Landing rearms, refuels and repairs you, and then you can go back', 'Return and land when enough is burning'],
      rules: `The shores are far from any house. Fire only at the marked targets.${korp ? ` Korp ${korp > 1 ? '1 and Korp 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${radars > 1 ? 'Two radars guard' : 'A radar guards'} your site, with ${guns > 1 ? `${count(guns)} guns` : 'a gun'}. ${radars > 1 ? 'They guide' : 'It guides'} missiles at whoever comes high, so fire a radar hunter first or stay low between the hills until you are close. Then drop your bombs from above 1,500 m, out of reach of the guns. There is no time limit, so hunt the radars from behind the hills and come in from where they cannot see you. Watch your fuel.${korp ? ` While the radars look at you, they do not look at Korp. Korp has only two bombs ${korp > 1 ? 'in each jet' : ''}: if they miss, STEER takes you to what is left over there.`.replace(' :', ':') : ''}`,
    };
  }
  if (kind === 'corridor') {
    const { dumps, radars, sleepers, stay } = CORRIDOR_LEVELS[level], n = (k: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][k], falk = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'Clear the way', place,
      situation: `An invented crisis: Russian troops have landed on an empty shore north-east of your airfield. ${n(radars).replace(/^./, c => c.toUpperCase())} air defence radars protect the place. Two Norwegian F-35s, call sign Falk, are on their way from another airfield to put them out of action. You and Two carry the bombs. The supplies cannot leave the beach: there is no time limit.`,
      task: [...(falk ? ['Take off and follow STEER to the meeting point. Falk waits 90 seconds, then goes in without you', 'Stay behind Falk, out of the radars\' reach, until you hear that the corridor is open'] : ['Take off and follow STEER. No F-35 comes today, so the radars are yours too: bring radar hunters, or stay low between the hills']), `Destroy all ${n(dumps)} supply dumps. J sends Two, who carries two guided bombs and two radar hunters. If you dare: sink the landing ship too, which takes two bombs`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'The shore is far from any house. Fire only at the marked targets.' + (falk > 1 ? ' Falk 1 and Falk 2 are green on your displays.' : falk ? ' Falk 1 is green on your displays.' : ''),
      expect: `Drop your bombs from above 1,500 m, out of reach of the guns. ${falk ? 'The corridor makes' : 'Once every radar is down,'} that height ${falk ? '' : 'is '}safe for about ${stay === 330 ? 'five and a half' : stay === 270 ? 'four and a half' : 'seven'} minutes, then a new radar arrives. You can go on after that, but low down, or destroy that one too. ${sleepers ? 'A radar nobody knows of may switch on earlier: get low at once. ' : ''}${falk ? `Falk has only ${falk > 1 ? 'four' : 'two'} radar hunters. If they miss, go in low between the hills, or bring hunters of your own.` : ''}`,
    };
  }
  if (kind === 'depot') {
    const { bays, full, radars, guns, bait } = depotRules(level, setup?.edge);
    return {
      title: 'The depot', place,
      situation: `Russian glide bombs and shells for the attack on Sumy come from a temporary depot across the border. It lies hidden along the edge of a wood: ${count(bays)} bays behind low walls of earth, but only ${count(full)} are full. The scouts know roughly where. There is no time limit.`,
      task: ['Take off, stay low and follow STEER to the depot', 'Find the bays. Look for dirt tracks that leave the road: they lead along the trees to the bays', `Check each bay with the target camera. Keep it in the picture for ${HIDDEN.time} seconds until it says FULL or EMPTY. Q changes the bay`, `Destroy all ${count(full)} full ones. Fly at the bay low, hold X, and pull up when told: the bomb flies on by itself while you turn away`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'The depot is military and lies more than a kilometre and a half from any house. Bomb only what the camera has shown to be full: an unchecked bay is not released for attack, and a hit on an empty one costs points.',
      expect: `${UNSEEN}The bays show from about ${HIDDEN.shows.eyes / 1000} km. A full one has stacks and crates under its net, in an empty one the net lies on the ground. ${bait ? `A lorry is no proof: ${bait === 1 ? 'one stands' : `${count(bait)} stand`} beside an empty bay. ` : ''}The camera can tell from 6 km, with the sensor pod from 10 km, your own eyes cannot. When a full bay goes up, shells fly for half a minute: stay 500 m away. It may take the next one with it. ${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} protect the place, and there are few hills: below about 100 m the radars lose you. Two (J) can check a bay for you, and attacks only those known to be full.`,
    };
  }
  if (kind === 'train') {
    const { cars, helos, stings, radars, need, time, relief } = trainRules(level, setup?.edge), n = (w: string) => cars.filter(c => c === w).length, wooden = n('dummy');
    return {
      title: 'The train', place,
      situation: `A Russian military train is bringing tanks, fuel and ammunition to the front. ${helos ? `The army knows that it is a target, so ${helos > 1 ? 'attack helicopters guard' : 'an attack helicopter guards'} it. ` : ''}It is on open line now, far from any station, and reaches the next town in ${clock(time)} minutes. There it is out of bounds.`,
      task: ['Take off, stay low and follow STEER to the train', ...(helos ? [`Decide what to do about the ${helos > 1 ? 'helicopters' : 'helicopter'}: shoot ${helos > 1 ? 'them' : 'it'} down first, send Two (J), or make one fast pass`] : []), 'Stop the engine first: then everything behind it stands still', `Destroy ${count(need)} loaded wagons. Q changes the target. Two (J) has ${helos ? 'four ground missiles and two heat seekers' : 'four missiles'}`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'This is a freight train of the army, with nobody else on board. Fire only on open line. In the town it is safe from you, and so are the people there.',
      expect: `${UNSEEN}${helos ? `${big(count(helos))} attack helicopter${helos > 1 ? 's fly' : ' flies'} low beside the train and turn${helos > 1 ? '' : 's'} on you when you come near. ${helos > 1 ? 'Each has' : 'It has'} ${stings > 1 ? `${count(stings)} heat seekers` : 'one heat seeker'} that reach${stings > 1 ? '' : 'es'} about 3 km, straight ahead only: fire from further away, or drop flares (H) and turn hard. ` : ''}The train runs at 54 km/h. A destroyed wagon holds up all those behind it, while the part in front rolls on. Once it stands, another engine comes within ${count(relief / 60)} minutes. Ammunition and fuel burn well and often take the next wagon with them, so stay 300 m away. Cannon stops the engine and opens fuel wagons, but armour needs a missile or bomb. ${wooden ? `${big(count(wooden))} of the tanks are made of wood: ARMOUR? means nobody has looked closely yet. ` : ''}${n('flakcar') === 1 ? 'One wagon has' : `${big(count(n('flakcar')))} wagons have`} guns, and ${radars === 1 ? 'a radar watches' : `${count(radars)} radars watch`} the line.`,
    };
  }
  if (kind === 'ghost') {
    const { cars, spans } = GHOST_LEVELS[level], n = (w: string) => cars.filter(c => c === w).length, foes = LEVELS[level].foes, guns = n('flakcar');
    return {
      title: 'The ghost train', place,
      situation: `A Russian supply train is hiding a missile launcher that is meant for Ukrainian cities. Last night partisans blew up the rails, so the train cannot leave. But nobody knows exactly where it is: somewhere on two lines, ${count(Math.round((spans[0] + spans[1]) / 1000))} kilometres in all. Yesterday evening somebody saw a train in the circle on your map. It may be the right one, or an old empty one.`,
      task: ['Take off and follow STEER to the circle. Your map shows both pieces of railway', 'Find the train: look for its smoke, or climb and listen for its radio. J sends Two to search from the other end', 'Look at the covered wagons, through the camera or close by, and find the launcher. Q changes the wagon', 'Destroy the launcher. Nothing else on the train matters. Then return and land'],
      rules: 'This is a train of the army, with nobody else on board. It hides only where no house is near. Wrong wagons cost you points.',
      expect: `The train talks on the radio for a few seconds about every two minutes. High up you hear it and get a circle on your map, smaller the nearer you are. But people along the line report you, and low down they need longer. If you search for too long, ${foes > 1 ? `${count(foes)} fighters come` : 'a fighter comes'}. The engine smokes while it drives: you can see that from about 7 km, but a train that stands under its nets only from 5 km. The sensor pod sees further. The Pantsir on one of the wagons keeps its radar off until you are close. Then get low or behind a hill at once.${guns ? ` ${guns === 1 ? 'Another wagon has' : `${big(count(guns))} more wagons have`} guns.` : ''} ${big(count(n('sheetcar') + 1))} wagons are covered with sheets: COVERED? means nobody has looked yet. The camera can tell from 3.5 km, with the sensor pod from 6 km. The launcher has eight large wheels and one long ridge, lorries make two humps. Stay 300 m away when it burns.`,
    };
  }
  if (kind === 'command') {
    const { old, tracks, radars, guns, warm } = commandRules(level, setup?.edge);
    return {
      title: 'The command post', place,
      situation: `A field command post across the border directs the radars and guns in front of Sumy. It hides where vans can hide: backed into the edge of a wood, under nets. Nobody knows which wood. All we have is a circle ${(RADIO.wide * 2 / 1000).toFixed(0)} km wide. There is no time limit.`,
      task: ['Take off and follow STEER to the circle on your map', 'Shift+F gives you the camera, and the jet circles by itself. Search the edges of the woods and the dirt tracks for warm spots and nets', 'Mark what you find with Space, and keep the camera on it until you know what it is. Marks stay on your map', 'Attack the post with a bomb, rockets or a missile, then look again: the job is done when you have seen that it is destroyed', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: `The woods are more than a kilometre from any house. Attack only the post.${old ? ' A hit on a camp they have left costs you points.' : ''}`,
      expect: `Nobody points the post out to you: it is on your map only when you have marked it. In the heat picture its generator and running engines are bright, the vans are lukewarm, and the nets are nearly as cool as the trees. The camera cannot see through leaves: look from the open side of the wood, or steeply from above. ${warm > 1 ? `${big(count(warm))} other things are warm too` : 'Something else is warm too'}: a rock in the sun, deer or a burnt-out truck. The camera can tell from ${TELL.camera / 1000} km, with the sensor pod from ${TELL.pod / 1000} km, and then you can circle out of reach of the radars. ${big(count(tracks))} dirt track${tracks === 1 ? ' leads' : 's lead'} to nothing.${old ? ` They have also left ${old === 1 ? 'an old camp' : `${count(old)} old camps`} behind, with nets on the ground. ${old === 1 ? 'It is' : 'They are'} cold.` : ''} The post talks on the radio for ${RADIO.on} seconds, then is silent for ${RADIO.off}. High up you hear it and the circle gets smaller, but then the radars see you too. Vans and tents are soft: one plain bomb or a good burst of rockets is enough. After a hit, smoke hides them for ${SMOKE} seconds. ${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} protect it, and the gun${guns === 1 ? ' stands' : 's stand'} near the post: if you are fired at, it is not far. Two (J) attacks the post once you have found it.`,
    };
  }
  if (kind === 'bridge') {
    const { first, second, escort, radars, guns, time, between } = bridgeRules(level, setup?.edge);
    return {
      title: 'The bridge', place,
      situation: `The Russian army has laid a floating bridge over the river Seim. Everything for the front near Sumy crosses it in convoys. A first convoy with ${count(first)} lorries is on its way there now. A second one with ${count(second)} follows, and must not get across. It reaches the bridge about ${clock(time)} minutes after you line up.`,
      task: ['Take off, stay low and follow STEER to the bridge', 'Cut the bridge before the second convoy is there. It takes two heavy bombs that hit', 'Two (J) carries two heavy bombs as well, and two radar hunters', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'It is an army bridge, and only army lorries use it. No house stands within 2 km of it.',
      expect: `${UNSEEN}The first convoy is about ${count(Math.round(between / 60))} minutes ahead of the second. Each brings ${escort === 1 ? 'a gun vehicle' : `${count(escort)} gun vehicles`}. Come early, and both convoys are stuck on the wrong side, but you attack into the guns of the first one. Between the two it is quieter: then only ${guns === 1 ? 'the gun' : `the ${count(guns)} guns`} beside the bridge ${guns === 1 ? 'is' : 'are'} there. ${big(count(radars))} radar${radars === 1 ? ' watches' : 's watch'} the river. A convoy that loses a vehicle stops for ${SPAN.halt} seconds, ${clock(SPAN.most)} minutes at most, so the cannon can buy you time. Only heavy bombs break the bridge.`,
    };
  }
  if (kind === 'rescue') {
    const { parties, seen, hidden, radars, hunters, time } = rescueRules(level, setup?.edge), all = parties.reduce((a, b) => a + b, 0);
    return {
      title: 'Bring them home', place,
      situation: `A Ukrainian pilot had to eject over the occupied strip and is hiding in an open field. ${big(count(all))} vehicles are searching for them, on two ways, and the first arrives ${time / 60} minutes after you line up. A rescue helicopter, call sign Leleka, waits behind our lines. It cannot go in without you.`,
      task: ['Take off and follow STEER to Leleka', `Silence the ${seen === 1 ? 'gun' : 'guns'} on its way in`, 'Stop the searchers before they reach the pilot', `Protect Leleka while it lands, waits ${RESCUE.load} seconds and flies back`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'No house stands within 2.5 km of the field. The pilot lights white smoke when Leleka comes near. Leleka and the pilot are green on your displays, and your weapons cannot be pointed at them.',
      expect: `Your displays show only the guns that Leleka knows of. A radar shows once your receiver hears it, up to 20 km away, and the searchers once you see them, from about 9 km. Leleka flies low and slowly, and stops in front of a gun that it knows of. ${hidden ? 'Another gun may stand near its way that nobody has seen: fly ahead and look, or it will find Leleka first. ' : ''}${hunters ? `Once it goes in, ${hunters === 1 ? 'an attack helicopter comes' : `${count(hunters)} attack helicopters come`} from the far side. ${hunters === 1 ? 'It fires' : 'They fire'} at Leleka from about ${(RESCUE.hunter.stand / 1000).toFixed(1)} km, and a helicopter that has to run from your missile misses. Each also has one heat seeker for you. ` : ''}${big(count(radars))} radar${radars === 1 ? ' watches' : 's watch'} the field from further back, so stay low. The cannon is enough for the searchers. Two (J) attacks guns and searchers and leaves the helicopters to you.`,
    };
  }
  if (kind === 'hornets') {
    const { sites, waves, quiet, gun } = hornetRules(level, setup?.edge), known = quiet ? sites - 1 : sites, fighters = waves.reduce((a, b) => a + b, 0);
    return {
      title: 'Hornets', place,
      situation: `${big(count(sites))} Russian air defence radars close the sky across the border. Four of our Mi-24 attack helicopters, call sign Shershen, the hornets, will creep in below their view and destroy them one after the other. Russian fighters will come for the helicopters. Keeping them away is your job.`,
      task: ['Take off, follow STEER and meet Shershen behind the border', 'Turn on the fighters that come for them. Driving one off is as good as shooting it down', 'Hold J to tell Shershen to land and wait, and again to go on. A short press still gives Two its order', `Bring at least ${count(HORNETS.need)} of the four back, with every radar destroyed`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'The radars stand on open land, 2.2 km or more from the nearest house. Shershen is green on your displays, and your weapons cannot be pointed at it. The blue line on the map is its way.',
      expect: `Each radar guides missiles inside a red circle of ${(DEFENCE.range / 1000).toFixed(1)} km. The fighters know that and wait inside the circles between their attacks, so fight them outside, or go in below the radar's view. Each radar that falls opens that sky for you. ${big(count(fighters))} Su-35s come in ${count(waves.length)} groups, and you hear of each more than 40 seconds before it can shoot. On the ground the helicopters are hard to find. There is no time limit. Each helicopter carries missiles for one radar${sites === 3 ? ', so there is only one to spare' : ''}. ${gun ? 'A hidden gun may stand near the last part of their way: destroy it, or they have to go round it. ' : ''}${quiet ? `Only ${count(known)} radars are known. There may be another that is still silent. ` : ''}Shershen sets off when you are there, or ${HORNETS.patience} seconds after you could have been. Two (J) hunts the fighters, but does not follow them into a circle.`,
    };
  }
  if (kind === 'airfield') {
    const { parked, mock, need, radars, guns, scramble } = fieldRules(level, setup?.edge), yavir = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The airfield', place,
      situation: `The Su-34 bombers that attack Sumy stand at an airfield across the border. There is no time limit. ${big(count(radars))} radar${radars === 1 ? ' protects' : 's protect'} the place. ${yavir ? `${yavir > 1 ? 'Two Ukrainian MiG-29s' : 'A Ukrainian MiG-29'}, call sign Yavir, ${yavir > 1 ? 'come' : 'comes'} from another field to put ${radars === 1 ? 'it' : 'them'} out of action. You and Two take the bombers.` : `The MiG-29s have no jet left, so the ${radars === 1 ? 'radar is' : 'radars are'} yours as well.`}`,
      task: [yavir ? `Take off and follow STEER to the meeting point. Yavir waits ${PAIR.wait} seconds, then goes in without you` : 'Take off, stay low and follow STEER to the airfield', yavir ? 'Stay low until the radars are down' : `Destroy the ${radars === 1 ? 'radar' : 'radars'} first, or stay below ${radars === 1 ? 'its' : 'their'} view`, `Destroy ${count(need)} of the ${count(parked)} bombers. Q changes the target. Two (J) has four ground missiles and keeps them for jets you have looked at`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: `The airfield is military, and no house stands within 1,800 m of it.${yavir ? ` Yavir ${yavir > 1 ? '1 and Yavir 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${UNSEEN}${mock ? `${big(count(mock))} of the parked jets ${mock === 1 ? 'is' : 'are'} made of wood. Look at them through the camera first: a real one stands on wheels and has bombs under its wings. ` : ''}The alarm sounds when a radar has followed you for a few seconds, or when something burns. Then ${foes === 1 ? 'an Su-35 takes' : 'two Su-35s take'} off ${scramble} seconds later. Burn ${foes === 1 ? 'it' : 'them'} at the end of the runway first, or put a heavy bomb on RUNWAY: then nobody takes off. Burning fuel spreads to the jets beside it. ${big(count(guns))} gun${guns === 1 ? ' stands' : 's stand'} on the field, so drop from above 1,500 m once the radars are gone.`,
    };
  }
  if (kind === 'shadow') {
    const r = SHADOW_LEVELS[level], two = r.jets > 1;
    return {
      title: 'Shadow in the fjord', place,
      situation: `An invented crisis: ${two ? 'two Su-57 stealth jets, one after the other,' : 'a Su-57 stealth jet'} will come in from the sea to destroy a command post between the fjords. Satellite navigation is jammed here, so a missile fired from far away would miss: the jet has to come close and see the post. It flies low between the mountains, and no radar on the ground holds it for long.`,
      task: [`Take off and choose a fjord to watch. The map shows the ${count(r.ways)} ways it may take. STEER leads to a good place between them`, 'Send Two to another fjord: J, then 8', `Find ${two ? 'them' : 'it'} and get behind ${two ? 'them' : 'it'}. Shooting down or driving away both count`, r.stands ? 'Stop every missile you can. The post can stand one hit, not two' : 'Stop every missile. The post cannot stand a single hit', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'Our own jets keep away from you. Whatever your sensors find in the fjords is hostile, and you may fire at once. The fjords are real. The post is invented and stands on open land.',
      expect: `The jet needs about ten minutes to get here. Coast radar may see it for a moment, and then people in the villages hear it pass.${r.late > 20 ? ` Their calls reach you ${r.late} seconds late,` : ' Their calls reach you quickly,'} so look further on along its way${r.wrong ? ', and some calls are about one of our own jets' : ''}. From the front your radar sees it only when you are near, from the side and behind much earlier. The infrared sensor sees it too, without giving you away.${r.changes ? ' It hears your radar, and may go on through another fjord where two of them meet.' : ''} When it opens its weapon doors to fire, every radar sees it. That is about ${Math.round(SHADOW.fire / 1000)} km from the post, and then its missiles need less than a minute.${r.brave ? ' With you close behind, it may give up its attack and turn on you. It carries missiles for that, and sees your radar from far away.' : ''}`,
    };
  }
  if (kind === 'rooks') {
    const r = ROOK_LEVELS[level];
    return {
      title: 'Rooks', place,
      situation: `Russian Su-25s, which their pilots call rooks, attack our troops near the border. They come in pairs, about ${ROOKS.height} metres above the ground, so no radar on the ground can follow them. Our troops hold ${count(ROOKS.positions)} positions. Nobody knows which one is next, or from where. This attack is invented.`,
      task: ['Take off and fly to the front (STEER). People on the ground call when they hear engines', 'Go to the area they name and search it with radar, camera and eyes', `Stop the Su-25s before they reach our troops. The troops can stand ${count(r.allow)} attack${r.allow === 1 ? '' : 's'}, not ${count(r.allow + 1)}`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: r.friend ? 'We fly the Su-25 too, and one of ours may be on its way home. Its transponder may be broken. So look before you shoot: the camera and your eyes tell whose it is, the radar does not.' : 'None of our own aircraft are near the border today, so you may fire without asking.',
      expect: `A report gives a rough area and a direction. The circle on your map grows until somebody hears them again. Some reports are old, and say so. From high up you see further, but against the ground they hardly show. Low down they stand out against the sky, but hills hide them. Two (J) searches another area, or the other half of yours. When they notice you, they swerve low over the ground and drop flares, and the one you do not chase may turn on you. Each carries ${r.missiles === 1 ? 'a heat seeker' : `${count(r.missiles)} heat seekers`} and a cannon, so do not fly in front of one. They are slower than you, but heavily armoured: one hit may not be enough. One that is badly hit throws its bombs away and turns back, and that counts. A second pair may come from somewhere else.`,
    };
  }
  if (kind === 'glide') {
    const { waves, allow, patience } = glideRules(level, setup?.edge), n = waves.reduce((a, b) => a + b, 0), kalyna = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The glide bombers', place,
      situation: `${big(count(n))} Su-34${n === 1 ? ' is' : 's are'} on ${n === 1 ? 'its' : 'their'} way to bomb a position of our troops near the border${waves.length > 1 ? ', in two waves' : ''}. Their glide bombs fly ${GLIDE.line / 1000} km, so the bombers never come close. ${foes === 1 ? 'An Su-35 protects' : 'Two Su-35s protect'} them. ${kalyna ? `${kalyna > 1 ? 'Two Ukrainian F-16s' : 'A Ukrainian F-16'}, call sign Kalyna, ${kalyna > 1 ? 'come' : 'comes'} from another field to take on the fighters. You take the bombers.` : 'The F-16s have no jet left, so you and Two are alone against all of them.'}`,
      task: [`Take off and follow STEER${kalyna ? ' to the meeting point' : ''}. Climb on the way`, 'Search the reported area with your radar. Q chooses a target once you have found them', `Stop the bombers before they drop. The troops can stand the bombs of ${count(allow)} bomber${allow === 1 ? '' : 's'}, not of ${count(allow + 1)}`, 'Shoot from far away with radar missiles, and keep your radar on the bomber. Two (J) goes after the fighters', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: `Nobody else flies here today, so you may fire without asking.${kalyna ? ` Kalyna ${kalyna > 1 ? '1 and Kalyna 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `The radars on the ground see them from far away and report an area every ${GLIDE.report.every} seconds. It is a dashed circle on your map, which grows until the next report. Your radar page stays empty until your own radar finds them. The bombers fly at 30,000 feet. A missile reaches much further when you fire it from high up and fast. A bomber turns away from your missile, and comes back later. That costs it time: after ${patience} seconds in all it gives up and goes home. So a missile that misses can still help. ${kalyna ? `Kalyna has only ${kalyna > 1 ? 'four' : 'two'} missiles and cannot fight close in. Its radars can tell a bomber from a fighter from ${GLIDE.read.range / 1000} km away. Kalyna tells you, and then your radar page shows SU-34 or SU-35 beside each contact you have. They fly close together: choose one and press [EXP] on that page to see which is which. Until then they all read HOSTILE. ` : ''}If bombs fall, there is a last chance: they glide for about three minutes, and a missile or the cannon can bring them down. Your radar sees something so small only from ${GLIDE.bomb.seen / 1000} km. If a fighter comes after you, turn back towards our own air defence near the border: it has ${count(glideRules(level, setup?.edge).battery)} missiles left. Expect radar missiles if you fly straight at the fighters.`,
    };
  }
  if (kind === 'geese') {
    const { waves, guards, carry, stands, battery } = geeseRules(level, setup?.edge), n = waves.reduce((a, b) => a + b, 0), falk = Math.min(2, setup?.edge?.jets ?? 2), foes = guards.reduce((a, b) => a + b, 0);
    return {
      title: 'Wild geese', place,
      situation: `An invented crisis: ${count(n)} Tu-95 bomber${n === 1 ? ' is' : 's are'} coming in over the sea${waves.length > 1 ? ' in two waves' : ''}, with orders to destroy your airfield. Each carries ${carry === 1 ? 'one cruise missile' : `${count(carry)} cruise missiles`}. ${foes === 1 ? 'An Su-35 flies' : `${big(count(foes))} Su-35s fly`} ahead of them. ${falk ? `${falk > 1 ? 'Two Norwegian F-35s' : 'A Norwegian F-35'}, call sign Falk, ${falk > 1 ? 'come' : 'comes'} from another field. You meet over the sea. Then ${falk > 1 ? 'they go' : 'it goes'} ahead into a dogfight with the fighters, and you, Two and Three take the bombers.` : 'The F-35s have no jet left, so you, Two and Three are alone against all of them.'}`,
      task: [`Take off with Two and Three and follow STEER${falk ? ' to the meeting point' : ''}`, ...(falk ? ['Hold there while Falk goes ahead. Move up behind the dogfight when Falk says so, and wait for the call'] : []), `Stop the bombers before they are ${GEESE.line / 1000} km from your airfield, where they launch`, `Stop what they have launched. The airfield can stand ${count(stands)} hit${stands === 1 ? '' : 's'}, not ${count(stands + 1)}`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: `The attack is confirmed, so you may fire without asking. Nobody else flies here today.${falk ? ` Falk ${falk > 1 ? '1 and Falk 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${falk ? `Missiles from far away rarely hit a fighter that sees them coming, so Falk has to get behind them and use the cannon. That takes time, and Falk can lose. The dogfight stays ahead of the bombers, and Falk calls you closer to it. The next call, for the bombers, comes when the fighters are gone, or ${Math.round(GEESE.last / 60)} minutes before the first launch at the latest. If you cannot wait, choose a bomber with Q. ` : ''}You need not shoot every bomber down. One missile hit of any kind is enough: the bomber drops its missiles into nothing and goes home. So give each bomber one missile, and send Two and Three (J) after others. Without missiles they can still shoot down cruise missiles with the cannon. Bombers jam your radar and drop flares. Their tail guns reach ${BEAR.gun.range / 1000} km behind them, so attack from the side or from ahead. ${waves.length > 1 ? 'Between the waves there is just enough time to land and rearm. ' : ''}Our air defence at the airfield has ${count(battery)} missile${battery === 1 ? '' : 's'} left.`,
    };
  }
  if (kind === 'northwester') {
    const r = NORTHWESTER_LEVELS[level], n = r.waves.reduce((a, b) => a + b, 0), foes = r.ahead + r.beside.reduce((a, b) => a + b, 0), K = NORTHWESTER;
    return {
      title: 'Northwester', place,
      situation: `An invented crisis: ${count(n)} Tu-95 bombers are coming in over the sea in two waves, with orders to destroy your airfield. Each carries ${count(r.carry)} cruise missiles. ${big(count(foes))} Su-35s protect them: ${count(r.ahead)} clear the way, the others stay with the bombers. Four pairs of ours meet them. Falk, two Norwegian F-35s, holds the left. Haukka, two Finnish F-35s, holds the right. Korp, two Swedish Gripens, guards the coast. You and Two take the bombers in the middle.`,
      task: ['Take off with Two, follow STEER and meet Falk over the sea. You fly out together', `Stay in the middle and stop the bombers before they are ${K.line / 1000} km from your airfield, where they launch`, `If a pair calls for help, decide: come within ${K.help / 1000} km of it in time and it stays in the fight, or stay with the bombers`, 'Hold J to call Korp forward to you, and again to send it back to the coast', 'Fly home together and land. Landing early rearms, refuels and repairs you'],
      rules: 'The attack is confirmed, so you may fire without asking. Falk, Haukka and Korp are green on your displays, one symbol for each pair until it is near. A pair that needs help turns amber.',
      expect: `Falk's dogfight is in sight on your left. Haukka fights far away on your right. A pair that calls can hold for ${r.holds} more seconds. If nobody comes it goes home, and its fighters look for you. A pair that has cleared its side comes to help you. Korp stops cruise missiles at the coast. While it is with you it takes on the fighters around you, and nobody guards the coast. The airfield can stand ${count(r.stands)} hit${r.stands === 1 ? '' : 's'}, not ${count(r.stands + 1)}. One missile hit of any kind sends a bomber home, so give each bomber one, and send Two (J) after others. Attack from the side or from ahead: the tail guns reach ${BEAR.gun.range / 1000} km. The second wave comes from further north, ${clock(r.gap)} after the first. Press Enter for the plan and the state of each pair.`,
    };
  }
  if (kind === 'road') {
    const r = roadRules(level, setup?.edge), n = r.waves.reduce((a, b) => a + b, 0), way = Math.round(Math.hypot(ROAD.x, ROAD.z) / 1000);
    return {
      title: 'Road base', place,
      situation: `An invented crisis: ${count(n)} Tu-95 bombers${r.waves.length > 1 ? ' in two waves' : ''} are on their way to finish your airfield, with ${r.foes === 1 ? 'an Su-35' : 'two Su-35s'} beside them. If your runway is hit while you are in the air, you still have a place to go: a straight piece of road in the forest, ${way} km north-east. Lorries with fuel and missiles are waiting there under nets.`,
      task: ['Take off and follow STEER to the first bombers', `Stop them before they are ${ROADS.line / 1000} km away, where they launch ${r.carry === 2 ? 'two' : count(r.carry)} cruise missiles each`, `Shoot down the ${r.scouts > 1 ? 'drones that look' : 'drone that looks'} for the road`, 'Land where the ground tells you to. The crew there rearms, refuels and repairs you between the waves', `The airfield can stand ${count(r.stands)} hit${r.stands === 1 ? '' : 's'}, not ${count(r.stands + 1)}`],
      rules: 'The road is closed to all other traffic, and nobody lives near it. Nobody else flies here today, so you may fire without asking.',
      expect: `The road is ${ROAD.halfWidth * 2} m wide, less than half as wide as your runway. Press E until STEER shows ${ROAD.name}. When you come near it, ask to land (L): the guidance works there as it does at home. Come in slowly, touch down early and brake at once. If a drone sees the road, every third missile flies there, and one hit may be all it can stand. Never wait there longer than you must. Two (J) takes what you do not. Our air defence at the airfield has ${count(r.battery)} missile${r.battery === 1 ? '' : 's'} left.`,
    };
  }
  if (kind === 'night') {
    const r = nightRules(level, setup?.edge), haukka = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The long night', place,
      situation: `An invented crisis: everything comes at once tonight. First ${count(r.drones + r.decoys)} drones, some of them only decoys. Then cruise missiles. Then ${count(r.bombers)} Tu-95 bomber${r.bombers === 1 ? '' : 's'} with ${r.foes === 1 ? 'an Su-35' : `${count(r.foes)} Su-35s`}. They are after your airfield and the radar station on a hill north-east of it.`,
      task: [`Keep the airfield working. It can stand ${count(r.airfield)} hit${r.airfield === 1 ? '' : 's'}, not ${count(r.airfield + 1)}`, 'Protect the radar station if you can. Without it, reports from the ground come late', 'Use the quiet minutes: land, and the crew rearms, refuels and repairs you', `Stop the bombers before they are ${NIGHT.line / 1000} km away. ${haukka ? `${haukka > 1 ? 'Two Finnish F-35s' : 'A Finnish F-35'}, call sign Haukka, ${haukka > 1 ? 'come' : 'comes'} for their fighters` : 'The F-35s have no jet left tonight'}`],
      rules: 'Nobody else flies here tonight, so you may fire without asking. All of this land is empty forest.',
      expect: `You cannot stop everything, so choose. A decoy carries nothing: from ${HEAVY.tell / 1000} km away you can see it, and then you can let it fly. Drones are slow and fall to the cannon, so save your missiles. A cruise missile is fast: be ahead of it. A bomber that is hit by a missile goes home. Two (J) takes what you do not. Our air defence has ${count(r.battery)} missiles left, and spends them on decoys too.`,
    };
  }
  if (kind === 'advance') {
    const { helos: waves, raiders, radars, guns, troops, need, armour, teams } = advanceRules(level, setup?.edge), last = !!setup?.edge?.last, dug = armour.reduce((a, b) => a + b, 0), n = waves.reduce((a, b) => a + b, 0);
    return {
      title: 'Cover the advance', place,
      situation: `Ukrainian troops are going to free a piece of occupied land near the border. ${big(count(troops))} vehicles have to cross ${(ADVANCE.long / 1000).toFixed(1)} km of open fields, and about ${count(dug)} tanks and carriers are dug in across their way, in three lines. There is no time limit.${last && setup?.edge?.jets ? ` ${setup.edge.jets > 1 ? 'The MiG-29s of Yavir come' : 'A MiG-29 of Yavir comes'} too and ${setup.edge.jets > 1 ? 'take' : 'takes'} on the radars.` : ''}`,
      task: [`Take off and follow STEER to ${last && setup?.edge?.jets ? 'the meeting point, then to ' : ''}the troops. They wait for you ${ADVANCE.wait} seconds once they are ready`, 'Destroy the armour that the troops mark for you. They stop in front of each line until it is silent', n ? 'Keep the attack helicopters and the bombers off them' : 'Keep the bombers off them', `At least ${count(need)} vehicles have to get through`, 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'No house stands within 1,500 m of these fields. The troops are green on your displays, and your weapons cannot be pointed at them.',
      expect: `${UNSEEN}Each line lies under nets. You see it only from close by, so wait until the troops mark it. Without you near them, the troops cannot break a line. ${n ? `${big(count(n))} helicopter${n > 1 ? 's' : ''} will come in very low from the far side${waves.length > 1 ? ', in two waves' : ''}. They stop about ${(ADVANCE.helo.stand / 1000).toFixed(1)} km away and fire missiles that need them all the way: if a helicopter has to run, its missile misses. Each has one heat seeker for you, so do not fly straight at it from the front. Heat seekers and the cannon work well against them. ` : ''}${raiders > 1 ? 'Two bombers come' : 'A bomber comes'} in low and fast. ${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} protect the lines, so stay low until you attack, or destroy the radar first. ${teams > 1 ? `${big(count(teams))} teams of soldiers with shoulder-fired missiles hide` : 'A team of soldiers with shoulder-fired missiles hides'} beside the lines. Only the smoke warns you. They need time to aim, so pass fast, and not twice over the same place. The cannon does nothing to a dug-in tank. Two (J) attacks marked armour and leaves the aircraft to you.`,
    };
  }
  if (kind === 'sub') return {
    title: 'Submarine hunt', place: 'Gotland, Sweden',
    situation: 'An invented crisis: a foreign submarine is hiding under water in Swedish waters near Gotland. Two navy helicopters are searching one area of sea, and you are their eyes from above.',
    task: ['Put the cross on the water and press X: a navy helicopter drops a listening buoy there. Three that hear the submarine give its place', 'Then mark the submarine itself: the helicopters drop warning charges until it surfaces', 'Fly past low to photograph it, then land'],
    rules: 'Nobody is to be hurt. The charges are a warning, meant to go off close to the submarine and not on it.',
    expect: 'Each buoy shows its distance to the submarine as a circle on the map: look where the circles cross. The submarine moves slowly, and runs after a near miss. Q switches between buoys and charges. Your jet carries only a camera pod.',
  };
  if (kind === 'silent') return {
    title: 'Silent ship', place,
    situation: 'An invented crisis: a cargo ship in the Gulf of Riga has switched off its identity signal and does not answer the radio. It is heading for the power cable on the sea bed. The coastguard needs proof before it may board.',
    task: ['Follow STEER to the circle and find the ships that send no signal. Q changes the ship', 'Fly up low behind each cargo ship and read the name on its stern. Press X for a picture', 'Photograph the right ship from behind and from ahead before it reaches the cable, then land'],
    rules: 'This is peacetime. You fly unarmed. Stay at least 60 m away from every ship.',
    expect: 'Ships that send a signal are green on the map, with their names. Those without one are amber, and most are harmless: a fishing boat, or a ship with a broken transmitter. A camera picture needs you below 1,300 feet and within 1,300 m with the sensor pod, or 700 m without it. The ship you want has something to hide on its stern, and something in the water at its bow.',
  };
  if (kind === 'owl') {
    const n = UGGLA.early![level];
    return {
      title: 'The owl', place,
      situation: `An invented crisis: one of the first S 106 GlobalEye radar planes circles over the sea ${OWL.out / 1000} km north-east of your airfield. Its call sign is Uggla, the Swedish word for owl. From up there it sees every aircraft from the Gulf of Finland to Kaliningrad, and nobody can prepare an attack without being seen. Somebody would like it to go blind.`,
      task: ['Take off, follow STEER and climb to Uggla. It waits for you, there is no hurry', 'Stay near it. Whoever wants to stop it has to come close, because decoys and jamming protect it from missiles fired from far away', 'Keep attackers off it. If it has to switch its radar off and dive, stay between it and them until it can climb back to its post', 'Return and land. Landing early rearms, refuels and repairs you'],
      rules: 'Civil aircraft fly here every day, and Uggla knows all of them. Whoever it calls a fighter is hostile, and you may fire at once.',
      expect: `Fly on its radar: switch your own off (full stop). While you are in the air and its radar is on, everything it sees is on your displays, marked UGGLA, and it even guides your radar missiles. Nobody hears you, so you can come very near before a fighter notices. ${n > 1 ? `${big(count(n))} fighters` : 'A fighter'} may only want to pull you away: whether you go after ${n > 1 ? 'them' : 'it'} is your decision, but somebody has to stay with Uggla. It knows what flies and where, but not what it looks like. That is what you and Two are for: if something seems odd, fly there and look, or send Two (J, then 8). Without its radar you need your own again.`,
    };
  }
  if (kind === 'defector') {
    const first = DEFECTION.early[level], later = DEFECTION.later[level], n = (k: number) => ['no', 'one', 'two', 'three', 'four'][k];
    return {
      title: 'The defector', place,
      situation: 'An invented crisis: a Russian pilot has had enough. Alone in a two-seat MiG-31, he has turned west and wants to land at your airfield. Ground radar sees one contact coming from the east. He dares not use the radio until he sees you. We call him Guest.',
      task: ['Take off and follow STEER to the contact. Make sure that it is him: he carries no missiles and rocks his wings when you come near', 'Fly beside him. Russian MiG-29s will come to stop him, in two groups. Shoot them down or drive them off', `Bring him home. Your airfield covers him from ${DEFECTION.safe / 1000} km. He lands first, then you. Landing early rearms, refuels and repairs you, but he does not wait`],
      rules: 'Look before you fire at the first contact. If you shoot him down, all is lost. The MiG-29s are hostile, and you may fire at them at once.',
      expect: `The radar only reads that he flies a MiG-31. The camera shows you that it is him from ${IDENTITY.camera / 1000} km, or ${IDENTITY.pod / 1000} km with the sensor pod, your eyes from ${IDENTITY.eyes / 1000} km. After that you have a little time beside him. First ${n(first)} MiG-29${first > 1 ? 's come' : ' comes'}, then ${n(later)} more from the other side. They are short-range fighters from a base near the border: heat seekers and a cannon, nothing that reaches far. Meet them before they are behind him. One with you close to it turns on you and leaves him alone, and J sends Two after them. Of those that come together, one goes for you and the others for him. They carry jammers, so your radar missile locks only from about ${Math.round(DEFECTION.mig.jammer[level] * SEEKERS.rdr.max / 1000)} km, and they dodge well: get close, or fire a second one while they turn. They have little fuel and travel without afterburner, so you can catch them. He has flares, but no weapons.`,
    };
  }
  if (kind === 'bear') return {
    title: 'Stop the bomber', place,
    situation: `An invented crisis: Russia has sent a bombing mission against your airfield. One Tu-95 with ${BEAR.cruise.count} cruise missiles is coming in from the north-west over the sea, with ${foes === 1 ? 'one Su-35' : 'two Su-35s'} to protect it. Everybody who works here is in the shelters, and nobody else can get there in time.`,
    task: [`Shoot the bomber down before it reaches its launch line, ${BEAR.line / 1000} km from your airfield`, 'If it launches, protect the airfield: stop every cruise missile. It launches them one after the other, and a bomber that is down launches no more', 'Return and land. Landing early rearms, refuels and repairs you, but the bomber does not wait'],
    rules: 'The attack is confirmed, so you may fire at the bomber, its missiles and its fighters without asking. Nobody else flies here today.',
    expect: `Two good hits bring it down, or one and the cannon. Every engine you stop slows it down and gives you time. Heat seekers go for the engines, but it drops flares. It jams your radar: a radar missile locks only from about 15 km. Its tail gun reaches ${BEAR.gun.range / 1000} km behind it, so attack from the side, from below or from ahead. ${foes === 1 ? 'The fighter comes for you' : 'One fighter comes for you, the other stays close to the bomber'}. Expect radar missiles if you fly straight in. You need not fight: go round with your radar silent (full stop), or let Two (J) keep them busy.`,
  };
  if (kind === 'bombers') {
    const later = ESCORT.later[level];
    return {
      title: 'Bomber escort', place,
      situation: 'Russian landing ships are gathering far out on the Black Sea. Two of our Su-24 bombers will launch cruise missiles at them from a safe distance. Fighters will try to stop them, and you are their only cover.',
      task: ['Take off and follow STEER to the bombers. They pass over your airfield and do not wait', 'Keep the fighters off them until they have launched, 57 km out, and all the way back to the coast', `${hits ? 'One bomber may be lost, not both' : 'Both bombers must come home'}. Then return and land. Landing early rearms, refuels and repairs you`],
      rules: 'Nobody else flies here today, so whoever comes in from the sea is an enemy. Watch your fire near the bombers.',
      expect: `${foes === 1 ? 'A Su-35 comes' : 'Two Su-35s come'} from ahead on the way out, and ${later === 1 ? 'another waits' : 'two more wait'} in the south for the way back. They want the bombers, not you: get within ${ESCORT.draw / 1000} km of one, or behind it, and it must turn on you. After a while it goes back to the bombers, so stay after it, but do not chase it far away while another slips past. Two (J) goes for fighters that attack the bombers. The bombers have flares, but they cannot turn hard. A badly damaged one flies home slowly and needs you beside it.`,
    };
  }
  if (kind === 'transport') {
    const early = TRANSPORT.early![level];
    return {
      title: 'Transport escort', place,
      situation: 'An invented crisis: no ship can reach Gotland, and the soldiers in the north-east of the island are running out of supplies. A Tp 84 Hercules is bringing five pallets from the mainland and will drop them by parachute on an open meadow. It carries a crew of five and no passengers.',
      task: ['Take off and follow STEER to the transport. It passes your airfield and does not wait', 'Keep the fighters off it until it has dropped its load, 32 km away in the north-east, and all the way back to your airfield', 'There is only one transport, and it must come home. Then return and land. Landing early rearms, refuels and repairs you'],
      rules: 'Nobody else flies here today, so whoever comes in from the sea is an enemy. Watch your fire near the transport.',
      expect: `${early === 1 ? 'A Su-35 comes' : 'Two Su-35s come'} in from the sea ahead before the drop${early === 1 ? '' : ', the second one some way behind the first'}, and another from the south-east on the way back. They want the transport, not you: get within ${TRANSPORT.draw / 1000} km of one, or behind it, and it must turn on you. After a while it goes back to the transport. The transport flies at only 270 knots and comes down low for the drop, so do not try to stay beside it: weave above it, or go out to meet the fighters. It is tough and goes on when it is hit, but it cannot dodge, and one good missile after another brings it down. Two (J) goes for fighters that attack it.`,
    };
  }
  if (kind === 'duel') return {
    title: 'Dogfight', place,
    situation: `${where === 'lapland' ? 'An invented crisis: ' : ''}${where === 'lapland' ? 'ground' : 'Ground'} radar has found ${foes === 1 ? 'a Russian Su-35' : 'two Russian Su-35s'} coming ${{ odesa: 'in from the Black Sea towards your airfield', lapland: 'over the snowy forests towards your airfield from the east' }[where as string] ?? 'over the farmland towards your airfield from the east'}.${where === 'lapland' ? ' They have ignored every warning and opened fire on the patrol before you. Its pilot is safe.' : ''}`,
    task: ['Take off and follow STEER', foes === 1 ? 'Shoot the fighter down, or damage it until it leaves' : 'Shoot the fighters down, or damage them until they leave', 'Return and land. Landing mid-fight rearms, refuels and repairs you'],
    rules: 'Identify before you fire. One of our own Gripens is flying home through the same sky, and ground radar cannot tell who is who. Close to home and low down you are covered: the fighters will not follow you there.',
    expect: 'Your radar asks a contact who it is. Only friends can answer, but a damaged one may stay silent too. Up close the radar, the camera or your eyes tell what it is. They hear your radar from far away, and a radar missile locking on warns them. With the radar silent (full stop) you can come up behind them on the infrared sensor and use heat seekers. Missiles lose speed: a LONG SHOT can be outrun, so wait for LOCK. They use cannon and heat-seeking missiles. Turn round and run from a distant one. When it is close, turn hard across its path and drop flares (H) with the afterburner off.',
  };
  const guarded = kind === 'escorts';
  return {
    title: guarded ? 'Intercept with escorts' : `${{ gotland: 'Gotland', baltic: 'Baltic', lapland: 'Lapland' }[where as string] ?? 'Norway'} intercept`, place,
    situation: `${{ gotland: 'An unknown large aircraft is approaching from the south-east', baltic: 'An invented crisis: an unknown large aircraft is approaching over the Baltic Sea from the west', lapland: 'An invented crisis: an unknown large aircraft has crossed the border from the east and is flying on over Lapland' }[where as string] ?? 'An unknown large aircraft is approaching from the north-west'} without answering calls.${guarded ? ' Two smaller aircraft are flying beside it.' : ''}`,
    task: ['Find it on radar and fly close enough to identify it', 'Move up off its left wing and rock your wings three times', `Escort it out for ${RULES.escortTime} seconds, then land`],
    rules: 'This is peacetime. You fly unarmed: identify, signal and escort, nothing more.',
    expect: guarded ? 'The fighters will shadow you and fly very close. Hold steady and do not turn into them.' : 'It should hold its course and height until you signal it.',
  };
}

const NO_LIMIT = 'There is no time limit.';
/** Minutes on the clock after rolling out with this load, in words for the arming screen. */
export function timeLeft(task: Task, load: Loadout): string {
  const m = new Sortie(task, load).mission;
  if (m instanceof Raid) {
    const first = Math.min(...m.main.map(d => Math.hypot(d.pos.x - STATION.x, d.pos.z - STATION.z))) / RAID.speed;
    return `The first drone reaches the power station ${clock(first)} after you line up.`;
  }
  if (m instanceof LowRaid) return `The first drone reaches the power station ${clock(Math.min(...m.flyers.filter(f => !f.gone && f.what !== 'decoy').map(f => m.timeTo(f))))} after you line up.`;
  if (m instanceof Strike) return m.sea ? `${m.words.soon} ${clock(m.left)} after you line up.` : NO_LIMIT;
  if (m instanceof Four) return `${m.pair.sent ? `Korp reaches the meeting point ${clock(m.pair.due)} after you line up, and waits 90 seconds. ` : ''}The supplies stay where they are: no time limit.`;
  if (m instanceof Corridor && !m.pair.sent) return NO_LIMIT;
  if (m instanceof Corridor) return `The F-35s reach the meeting point ${clock(m.pair.due)} after you line up, and wait 90 seconds.`;
  if (m instanceof Advance) return `The troops are ready ${clock(m.due)} after you line up, and wait ${ADVANCE.wait} seconds for you. There is no time limit after that.`;
  if (m instanceof Airfield) return `${m.pair.sent ? `${big(m.pair.called)} ${m.pair.sent > 1 ? 'reach' : 'reaches'} the meeting point ${clock(m.pair.due)} after you line up. ` : ''}${NO_LIMIT}`;
  if (m instanceof LongNight) return `The first drone arrives ${clock(Math.min(...m.danger.map(f => m.arrives(f))))} after you line up.`;
  if (m instanceof Northwester) return `Falk reaches the meeting point ${clock(m.falk.due)} after you line up, and waits 90 seconds. The first bomber reaches its launch line after ${clock(m.toLine)}.`;
  if (m instanceof Heavies) return `The first bomber reaches its launch line ${clock(m.toLine)} after you line up.`;
  if (m instanceof Shadow) return `Nobody knows when it comes. It can fire at the post ${clock(Math.max(0, m.soonest))} after you line up at the earliest.`;
  if (m instanceof Rooks) return `They can be over our troops ${clock(m.reaches)} after you line up.`;
  if (m instanceof GlideHunt) return `The first bomber can drop its bombs ${clock(m.toLine)} after you line up.`;
  if (m instanceof Depot) return NO_LIMIT;
  if (m instanceof Ghost) return 'The train cannot leave, but search for too long and they send fighters.';
  if (m instanceof Bridge) return `The second convoy reaches the bridge ${clock(m.left)} after you line up, the first one after ${clock(m.ahead)}.`;
  if (m instanceof Hornets) return `Shershen sets off without you ${clock(m.due)} after you line up. ${NO_LIMIT}`;
  if (m instanceof Rescue) return `The searchers reach the pilot ${clock(m.left)} after you line up.`;
  if (m instanceof Train) return `The train reaches the next town ${clock(m.left)} after you line up.`;
  if (m instanceof Command) return NO_LIMIT;
  if (m instanceof Column) return `The first armoured vehicle gets through ${clock(m.left)} after you line up.`;
  if (m instanceof RadarHunt) return NO_LIMIT;
  if (m instanceof Boats) return `The first boat reaches the ${m.ship.name} ${clock(Math.min(...m.boats.map(b => m.timeTo(b))))} after you line up.`;
  if (m instanceof SubHunt) return `The submarine slips away ${clock(m.left)} after you line up.`;
  if (m instanceof SilentShip) return `The silent ship reaches the cable ${clock(m.left)} after you line up.`;
  if (m instanceof Owl) return 'No hurry: the radar plane is on its post, and begins to look for trouble once you are with it.';
  if (m instanceof Defection) return `The defector needs ${clock(m.toCover)} more to reach the cover of your airfield when you line up. The sooner you are beside him, the further out you meet the MiG-29s.`;
  if (m instanceof Escort && m.job.cargo) return m.passing > 0 ? `The transport passes your airfield ${clock(m.passing)} after you line up.` : 'The transport will already be on its way to the drop zone when you line up.';
  if (m instanceof Escort) return m.passing > 0 ? `The bombers pass over your airfield ${clock(m.passing)} after you line up.` : 'The bombers will already be on their way out to sea when you line up.';
  if (m instanceof BearHunt) return `The bomber reaches its launch line ${clock(m.toLine)} after you line up.`;
  if (m instanceof Duel) {
    const b = m.fighters[0], left = (Math.hypot(b.pos.x, b.pos.z) - DUEL.hold) / DUEL.cruise;
    return left < 5 ? 'The fighters will already be near your airfield when you line up.' : `The fighter${m.fighters.length > 1 ? 's reach' : ' reaches'} your area ${clock(left)} after you line up.`;
  }
  return `The aircraft reaches ${m.visitors.goal} ${clock((Math.hypot(m.bomber.pos.x, m.bomber.pos.z) - RULES.border) / RULES.inbound)} after you line up.`;
}
