import { soil } from './paving';
import { EJECTED, type Ejection } from './eject';
import { SEEKERS } from './weapons';
import { HARM_COST, HOME_COST, OVER_COST, OWN_COST } from './structures';
import { LEAD, Partner } from './partner';
import type { Together } from './together';
import { Strike } from './strike';
import { HUNT, SubHunt } from './hunt';
import { BOAT_LEVELS, Boats } from './boats';
import { COLUMN_LEVELS, Column } from './column';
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
import { Bridge, bridgeRules } from './bridge';
import { DEFENCE } from './groundFire';
import { HORNETS, Hornets, hornetRules } from './hornets';
import { RESCUE, Rescue, rescueRules } from './rescue';
import { DEFECTION, Defection } from './defection';
import { OWL, Owl } from './owl';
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
const OVER_HOUSES = 'Do not shoot targets down over houses: it costs points, and so does every building the wreck hits. Engage over open land.';
/** For every raid across the border: what the map does not show. */
const UNSEEN = 'Air defence positions are not confirmed and not on your map. A radar shows once your receiver hears it, up to 20 km away, and other targets once you see them, from about 9 km. ';
/**
 * How these texts are written: short orders in plain military English. They tell what reconnaissance could know. What may come is a
 * warning ("possible", "expect"), never its number, moment or direction, unless it was seen. Time is named only where it runs out.
 */
const RETURN = 'Return to base and land. You may land earlier to rearm, refuel and repair';
/** Where no such war is going on. */
const FICTION = ' Fictional scenario.';
const JAMMING = 'Use chaff (H) against radar missiles. Switch on the jammer (O) when the radar tracks you: it delays a launch for 12 seconds, then has to cool down, and has no effect within 3 km.';
export function briefing(task: Pick<Task, 'kind' | 'level' | 'setup' | 'step' | 'place'>): Briefing {
  const b = usual(task), { setup, step } = task;
  return setup ? { ...b, title: `${step ? `${step.orders ? 'Day' : 'Mission'} ${step.number}: ` : ''}${setup.title}`, place: `${b.title}, ${b.place}`, situation: setup.story } : b;
}
function usual(task: Pick<Task, 'kind' | 'level' | 'setup' | 'place'>): Briefing {
  const { kind, level, setup } = task, { hits, foes } = LEVELS[level], where = placeOf(task), place = REGIONS[where].place;
  if (kind === 'raid') return {
    title: 'Drone raid', place,
    situation: `Ground radar is tracking two groups of three attack drones at low level${where === 'odesa' ? ', inbound over the Black Sea' : ''}. Their target is the power station ${where === 'odesa' ? 'near' : 'east of'} your airfield.`,
    task: ['Take off and follow STEER to intercept the first group', hits ? `Defend the power station. It can withstand ${count(hits)} hit${hits > 1 ? 's' : ''}, not ${count(hits + 1)}` : 'Defend the power station. It cannot withstand a single hit', RETURN],
    rules: `Weapons free against the drones. ${OVER_HOUSES} Use the cannon where possible and save your missiles.`,
    expect: 'The drones fly at about 97 knots, 160 m above the ground. They do not evade and are not armed against aircraft.',
  };
  if (kind === 'low') {
    const n = setup?.cruise ?? LOW_LEVELS[level].cruise, jets = setup?.jets ?? 1, missiles = n === 1 ? 'a cruise missile' : 'cruise missiles';
    return {
      title: 'Low raid', place,
      situation: `Listening posts report two groups of drones ${where === 'odesa' ? 'inbound just above the Black Sea' : 'moving through the valleys'}, below ground radar coverage. Their target is the power station near your airfield. Decoys are mixed in. ${jets ? 'Jet drones and' : 'An attack with'} ${missiles} may follow.`,
      task: ['Follow STEER to the reported area. The circle on your map grows until the drones are heard again', 'Find them with radar, target camera and eyes, and shoot them down. Ignore decoys. Q changes the target or the circle', 'Intercept any cruise missile. Ground control will warn you', `${hits ? `Defend the power station. It can withstand ${count(hits)} hit${hits > 1 ? 's' : ''}, not ${count(hits + 1)}` : 'Defend the power station. It cannot withstand a single hit'}. Then return to base and land. You may land earlier to rearm, refuel and repair`],
      rules: `Weapons free. ${OVER_HOUSES} ${setup?.guns === false ? 'The gun team at the power station cannot support you while enemy fighters are near.' : 'A gun team at the power station engages slow drones that come close.'}`,
      expect: `From above, your radar loses low targets against the ground. At their height they stand out against the sky${where === 'odesa' ? '' : ', but hills block your view'}. Your camera tells a decoy from a drone within 2.5 km, or 4.5 km with the sensor pod. Drones fly at 97 knots, ${jets ? 'jet drones at 194, ' : ''}cruise missiles at 380${LOW_LEVELS[level].flares ? ' and may drop flares' : ''}.`,
    };
  }
  if (kind === 'strike') return {
    title: 'Ground strike', place: 'Carpathians, Ukraine',
    situation: 'Invading Russian troops have set up three drone launchers in open fields near your airfield to attack our towns. Scouts have reported the area, but not the exact positions.',
    task: [setup?.launchers === 1 ? 'Find and destroy the last launcher' : setup?.launchers === 2 ? 'Find and destroy both launchers' : 'Find and destroy all three launchers', 'Secondary target: the ammunition depot nearby', RETURN],
    rules: 'The targets stand in open farmland, clear of all houses. Engage only the marked vehicles and the depot.',
    expect: `STEER leads to the reported area. Point the nose at it with the radar on: launchers and depot show from 15 km if no hill is in between, and to your eyes from about 9 km. A SAM radar and anti-aircraft guns protect the site. Their positions are unknown, but your receiver hears their radars early: SAM RADAR or GUN, and SEARCH, TRACK or LAUNCH. The first contact is a beam on the map. Fly across it to fix the position. Stay low or behind hills, and climb only to listen or fire. A radar hunter silences the SAM radar and opens the way for an attack from height. ${JAMMING}`,
  };
  if (kind === 'ships') return {
    title: 'Ship strike', place: 'Gotland, Sweden',
    situation: `Three Russian landing ships, escorted by a warship, have entered Swedish waters and ignored all warnings. They are heading for an undefended beach on Gotland.${FICTION}`,
    task: ['Stop all three landing ships before they reach the beach', 'Secondary target: the warship. It takes one anti-ship missile, or two smaller ones', RETURN],
    rules: 'Engage only the marked ships. The beach is clear, and no other ships are in the area.',
    expect: `The warship carries air defence missiles and guns. The open sea offers no cover: stay below about 150 feet until you fire, then turn away. The warship can shoot down anti-ship missiles, so fire more than one. ${JAMMING}`,
  };
  if (kind === 'boats') {
    const [a, b] = BOAT_LEVELS[level].groups, ferry = where === 'gotland';
    return {
      title: 'Drone boats', place,
      situation: `${ferry ? 'A supply ferry is on its way to Slite with goods for the island and no passengers on board' : 'A cargo ship is on its way to port with an empty hold, to load grain'}. Two groups of unmanned boats loaded with explosives, ${count(a + b)} in all, are closing in on it across the open ${ferry ? 'Baltic' : 'Black Sea'}.${ferry ? FICTION : ''}`,
      task: ['Follow STEER to the reported area and look for white wakes. Q changes the target or the circle', `${hits ? `Protect the ship. It can withstand ${count(hits)} hit${hits > 1 ? 's' : ''}, not ${count(hits + 1)}` : 'Protect the ship. It cannot withstand a single hit'}`, RETURN],
      rules: 'The boats are unmanned: weapons free. Keep your fire clear of the ship.',
      expect: 'The cannon is the most effective weapon: attack low, with short bursts from within 1.3 km, and mind your height over the water. The boats evade when you come close. Some may carry heat-seeking missiles, and nothing warns you before a launch. Keep the afterburner off near them and use flares (H).',
    };
  }
  if (kind === 'column') {
    const { order, through } = COLUMN_LEVELS[level], n = (what: string) => order.filter(o => o === what).length, tanks = n('tank'), carriers = n('apc'), trucks = n('truck');
    const many = (k: number, one: string) => `${['no', 'one', 'two', 'three', 'four', 'five'][k]} ${one}${k === 1 ? '' : 's'}`;
    return {
      title: 'Armoured column', place,
      situation: `Russian troops landed on an undefended beach during the night. Reconnaissance reports ${many(tanks, 'tank')}, ${many(carriers, 'armoured carrier')} and ${many(trucks, 'supply truck')} with escorts, moving inland on a forest road 25 km east of your airfield. The road is closed to civilians.${FICTION}`,
      task: ['Follow STEER to the column. Q changes the target', through ? `Stop the tanks and carriers before they reach the villages. No more than ${through === 1 ? 'one' : through} may get through` : 'Stop every tank and carrier before it reaches the villages', RETURN],
      rules: 'There are no houses along this road. Engage only the marked vehicles. Trucks and escorts are secondary targets.',
      expect: 'Tanks require a missile, a bomb, or cannon fire into the engine from behind. Carriers withstand several cannon hits, trucks only a short burst. The column scatters when its leading vehicle is stopped. It has its own air defence radar: use chaff (H) and the jammer (O). Shoulder-fired heat seekers are likely, and only a smoke trail gives them away. Make single fast passes with the afterburner off, and use flares (H). The jammer has no effect on heat seekers.',
    };
  }
  if (kind === 'radars') {
    const { radars, guns } = RADAR_LEVELS[level], n = (k: number) => ['no', 'one', 'two', 'three'][k];
    return {
      title: 'Radar hunt', place,
      situation: `Invading Russian troops have placed ${n(radars)} air defence radars on high meadows in the Gorgany mountains. Two rescue helicopters with medicine for a village that is cut off cannot fly until the radars are destroyed.`,
      task: ['Follow STEER to the search area, climb above the ridges for a moment and listen', 'Fly across the direction of a radar to narrow down its position. Q chooses a mark', `Destroy ${radars === 2 ? 'both radars' : `all ${n(radars)} radars`}`, RETURN],
      rules: 'The meadows are far from any house. Engage only the vehicles. Guns and pickups are secondary targets.',
      expect: `The positions are unknown. Your warning receiver gives the direction of an active radar if no mountain is in between, and directions from two places give its position. Contacts stay on the map with their age. Blue ground on the map is hidden from all known radars at your present height. The radars are mobile: when fired at, one may switch off and change position while another takes over. Fire from close range to hit before it leaves. A radar hunter may lose a radar that has switched off, a ground missile does not. Use your eyes or the target camera to find a silent one. ${guns === 1 ? 'A gun protects' : `${big(n(guns))} guns protect`} the area, and shoulder-fired heat seekers are possible: use flares (H) and keep the afterburner off. The jammer (O) works against radars only.`,
    };
  }
  if (kind === 'four') {
    const { dumps, need, radars, guns } = FOUR_LEVELS[level], korp = Math.min(2, setup?.edge?.jets ?? 2), all = dumps * 2;
    return {
      title: 'Four from two fields', place,
      situation: `Russian troops have landed on two undefended shores north-east of your airfield. Both sites share one air defence, and a simultaneous attack will divide it. ${korp ? `${korp > 1 ? 'Two Swedish Gripens, call sign Korp, join' : 'One Swedish Gripen, call sign Korp, joins'} you from another airfield. You and Two attack the first site, Korp attacks the second.` : 'The Swedish Gripens are not available. You and Two attack both sites.'}${FICTION}`,
      task: [korp ? 'Take off and follow STEER to the meeting point. Korp waits 90 seconds, then proceeds without you' : 'Take off and follow STEER to the first site', ...(korp ? ['Proceed to your site. Korp attacks when you are 16 km from it'] : []), `Destroy ${count(need)} of the ${count(all)} supply dumps, ${count(dumps)} at each site. J sends Two, who carries two guided bombs and two radar hunters`, RETURN],
      rules: `The shores are far from any house. Engage only the marked targets.${korp ? ` Korp ${korp > 1 ? '1 and Korp 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${radars > 1 ? 'Two SAM radars' : 'A SAM radar'} and ${guns > 1 ? `${count(guns)} guns` : 'a gun'} protect your site. Silence the ${radars > 1 ? 'radars' : 'radar'} with radar hunters, or approach low behind the hills. Then bomb from above 1,500 m, out of reach of the guns. Monitor your fuel.${korp ? ` Korp carries ${korp > 1 ? 'only two bombs in each jet' : 'only two bombs'}: be prepared to finish the second site. STEER leads you to the remaining targets.` : ''}`,
    };
  }
  if (kind === 'corridor') {
    const { dumps, radars } = CORRIDOR_LEVELS[level], n = (k: number) => ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'][k], falk = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'Clear the way', place,
      situation: `Russian troops have landed on an undefended shore north-east of your airfield, protected by ${n(radars)} air defence radars. ${falk ? `${falk > 1 ? 'Two Norwegian F-35s' : 'A Norwegian F-35'}, call sign Falk, will suppress the radars and open a corridor. You and Two carry the bombs.` : 'No F-35 is available: you and Two attack both the radars and the supplies.'}${FICTION}`,
      task: [...(falk ? ['Take off and follow STEER to the meeting point. Falk waits 90 seconds, then proceeds without you', 'Hold behind Falk, out of reach of the radars, until the corridor is reported open'] : ['Take off and follow STEER. Suppress the radars with radar hunters, or approach low behind the hills']), `Destroy all ${n(dumps)} supply dumps. J sends Two, who carries two guided bombs and two radar hunters. Secondary target: the landing ship, which takes two bombs`, RETURN],
      rules: 'The shore is far from any house. Engage only the marked targets.' + (falk > 1 ? ' Falk 1 and Falk 2 are green on your displays.' : falk ? ' Falk 1 is green on your displays.' : ''),
      expect: `Once the radars are silent, bomb from above 1,500 m, out of reach of the guns. The corridor will not stay open for long: the enemy is expected to bring up a replacement radar. Further radars may be in the area, switched off. If one comes on, go low at once. ${falk ? `Falk carries only ${falk > 1 ? 'four' : 'two'} radar hunters. Be prepared to go in low, or bring radar hunters of your own.` : ''}`.trim(),
    };
  }
  if (kind === 'depot') {
    const { bays, full, radars, guns, bait } = depotRules(level, setup?.edge);
    return {
      title: 'The depot', place,
      situation: `Glide bombs and shells for the Russian attack on Sumy are supplied from a temporary depot across the border. It is hidden along the edge of a wood: ${count(bays)} bays behind earth walls, of which ${count(full)} are in use. Only the approximate area is known.`,
      task: ['Take off, stay low and follow STEER to the area', 'Locate the bays. Dirt tracks that leave the road lead along the trees to them', `Check each bay with the target camera. Keep it in the picture for ${HIDDEN.time} seconds until it reads FULL or EMPTY. Q changes the bay`, `Destroy all ${count(full)} full bays. Approach low, hold X, and pull up when told: the bomb flies on while you turn away`, RETURN],
      rules: 'The depot is a military target, more than 1.5 km from any house. Bomb only bays confirmed as full. Unchecked bays are not released for attack, and a hit on an empty one costs points.',
      expect: `${UNSEEN}The bays are visible from about ${HIDDEN.shows.eyes / 1000} km. A full bay has stacks and crates under its net, in an empty one the net lies on the ground. ${bait ? 'Lorries may be parked beside empty bays as a deception. ' : ''}The camera confirms from 6 km, with the sensor pod from 10 km. Keep 500 m away from an exploding bay. ${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} are reported in the area. The terrain offers little cover: stay below about 100 m to avoid the radars. Two (J) can check a bay, and attacks only those confirmed as full.`,
    };
  }
  if (kind === 'train') {
    const { cars, helos, radars, need, time } = trainRules(level, setup?.edge), wooden = cars.includes('dummy');
    return {
      title: 'The train', place,
      situation: `A Russian military train is moving tanks, fuel and ammunition to the front${helos ? ', with attack helicopters reported as escort' : ''}. It is on open line, clear of any station, and reaches the next town in about ${Math.floor(time / 60)} minutes. Once there, it may no longer be attacked.`,
      task: ['Take off, stay low and follow STEER to the train', ...(helos ? ['Deal with the escort: shoot it down, assign it to Two (J), or make a single fast pass'] : []), 'Stop the engine first to bring the train to a halt', `Destroy ${count(need)} loaded wagons. Q changes the target. Two (J) carries ${helos ? 'four ground missiles and two heat seekers' : 'four missiles'}`, RETURN],
      rules: 'The train is a military target with no civilians on board. Engage only on open line. Once it reaches the town, all attacks stop.',
      expect: `${UNSEEN}${helos ? 'The helicopters fly low beside the train and will turn on you when you come near. Their heat seekers reach about 3 km, straight ahead only: engage from further away, or use flares (H) and turn hard. ' : ''}The train runs at 54 km/h. A destroyed wagon stops all those behind it, while the part in front rolls on. A relief engine may be sent. Ammunition and fuel wagons burn fiercely: keep 300 m away. The cannon is effective against the engine and fuel wagons, armour requires a missile or bomb. ${wooden ? 'Some of the tanks may be wooden decoys: ARMOUR? means not yet confirmed. ' : ''}Expect guns on the train and ${radars === 1 ? 'a radar' : 'radars'} along the line.`,
    };
  }
  if (kind === 'ghost') {
    const { spans } = GHOST_LEVELS[level];
    return {
      title: 'The ghost train', place,
      situation: `A Russian supply train is hiding a missile launcher intended for attacks on Ukrainian cities. Partisans blew up the rails last night, and the train is trapped somewhere on two lines, ${count(Math.round((spans[0] + spans[1]) / 1000))} kilometres in all. Yesterday evening a train was sighted in the area marked on your map. The sighting is unconfirmed.`,
      task: ['Take off and follow STEER to the marked area. Your map shows both lines', 'Locate the train: look for smoke, or climb and listen for its radio. J sends Two to search from the other end', 'Identify the launcher among the covered wagons, through the camera or close by. Q changes the wagon', 'Destroy the launcher. Other wagons are not targets. Then return to base and land'],
      rules: 'The train is a military target with no civilians on board, and no house is near its hiding places. Hits on wrong wagons cost points.',
      expect: 'The train uses its radio briefly from time to time. At height you hear it and get a circle on your map, smaller the nearer you are. Observers along the line will report you sooner at height than low down, and a long search may draw enemy fighters. The smoke of the engine is visible from about 7 km, a train under nets from 5 km, and further with the sensor pod. Expect air defence on the train, possibly a Pantsir that keeps its radar off until you are close: be ready to go low or behind a hill. COVERED? means a wagon is not yet identified. The camera identifies from 3.5 km, with the sensor pod from 6 km. The launcher has eight large wheels and one long ridge, lorries make two humps. Keep 300 m away when it burns.',
    };
  }
  if (kind === 'command') {
    const { old, radars, guns } = commandRules(level, setup?.edge);
    return {
      title: 'The command post', place,
      situation: `A Russian field command post across the border directs the radars and guns facing Sumy. Its vans are hidden under nets at the edge of a wood. Its position is unknown: signals intelligence places it within a circle ${(RADIO.wide * 2 / 1000).toFixed(0)} km wide.`,
      task: ['Take off and follow STEER to the circle on your map', 'Shift+F gives you the camera, and the jet circles by itself. Search the edges of the woods and the dirt tracks for warm spots and nets', 'Mark what you find with Space, and keep the camera on it until it is identified. Marks stay on your map', 'Attack the post with a bomb, rockets or a missile, then confirm its destruction', RETURN],
      rules: `The woods are more than a kilometre from any house. Engage only the post.${old ? ' A hit on an abandoned camp costs points.' : ''}`,
      expect: `The post appears on your map only once you have marked it. In the heat picture its generator and running engines are bright, the vans lukewarm, and the nets nearly as cool as the trees. The camera cannot see through leaves: look from the open side of the wood, or steeply from above. Expect false heat sources and tracks that lead nowhere.${old ? ' Abandoned camps are possible. They are cold, with nets on the ground.' : ''} The camera identifies from ${TELL.camera / 1000} km, with the sensor pod from ${TELL.pod / 1000} km, out of reach of the radars. The post uses its radio at intervals: at height you hear it and the circle gets smaller, but the radars see you too. Vans and tents are soft targets: one plain bomb or a good burst of rockets is enough. Smoke hides the result for ${SMOKE} seconds. ${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} are reported in the area. Two (J) attacks the post once you have found it.`,
    };
  }
  if (kind === 'bridge') {
    const { first, second, radars, guns, time } = bridgeRules(level, setup?.edge);
    return {
      title: 'The bridge', place,
      situation: `A Russian floating bridge over the river Seim carries all supplies for the front near Sumy. A convoy of ${count(first)} lorries is approaching it. A second convoy of ${count(second)} follows and must not cross. It is expected at the bridge in about ${Math.floor(time / 60)} minutes.`,
      task: ['Take off, stay low and follow STEER to the bridge', 'Destroy the bridge before the second convoy arrives. It takes two direct hits with heavy bombs', 'Two (J) carries two heavy bombs and two radar hunters in support', RETURN],
      rules: 'The bridge is a military target, used only by army lorries. No house stands within 2 km of it.',
      expect: `${UNSEEN}${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} are reported at the river, and the convoys are escorted by gun vehicles. A convoy halts for a while when it loses a vehicle, so an attack with the cannon can delay it. Only heavy bombs break the bridge.`,
    };
  }
  if (kind === 'rescue') {
    const { parties, seen, radars, time } = rescueRules(level, setup?.edge), all = parties.reduce((a, b) => a + b, 0);
    return {
      title: 'Bring them home', place,
      situation: `A Ukrainian pilot has ejected over the occupied strip and is hiding in an open field. ${big(count(all))} enemy vehicles are searching for them and could reach the field in about ${Math.floor(time / 60)} minutes. A rescue helicopter, call sign Leleka, is holding behind our lines and will not go in without escort.`,
      task: ['Take off and follow STEER to Leleka', `Silence the known ${seen === 1 ? 'gun' : 'guns'} on its route`, 'Stop the search parties before they reach the pilot', `Protect Leleka during the approach, the pick-up of about ${RESCUE.load} seconds and the flight back`, RETURN],
      rules: 'No house stands within 2.5 km of the field. The pilot marks the position with white smoke when Leleka comes near. Leleka and the pilot are green on your displays, and your weapons cannot be pointed at them.',
      expect: `${setup?.edge?.calm ? '' : 'Enemy attack helicopters may be in the area, hunting for our rescue helicopter. They carry heat seekers. '}Your displays show only the guns already reported, and there may be others: scout the route ahead of Leleka. It flies low and slowly, and stops in front of a known gun. A radar shows once your receiver hears it, up to 20 km away, and the search parties once you see them, from about 9 km. ${radars === 1 ? 'A radar is' : `${big(count(radars))} radars are`} reported behind the field, so stay low. The cannon is sufficient against the search parties. Two (J) attacks guns and vehicles and leaves aircraft to you.`,
    };
  }
  if (kind === 'hornets') {
    const { sites, quiet } = hornetRules(level, setup?.edge), known = quiet ? sites - 1 : sites;
    return {
      title: 'Hornets', place,
      situation: `${big(count(known))} Russian air defence radars have been located across the border. Four of our Mi-24 attack helicopters, call sign Shershen, will approach below their coverage and destroy them one after the other. Russian fighters are expected to respond. You provide the escort.`,
      task: ['Take off, follow STEER and meet Shershen behind the border', 'Engage any fighters that threaten the helicopters. Driving one off is sufficient', 'Hold J to order Shershen to land and wait, and again to proceed. A short press still gives Two its order', `All radars must be destroyed, and at least ${count(HORNETS.need)} of the four helicopters must return`, RETURN],
      rules: 'The radars stand on open land, at least 2.2 km from the nearest house. Shershen is green on your displays, and your weapons cannot be pointed at it. The blue line on the map is its route.',
      expect: `Each radar guides missiles inside a red circle of ${(DEFENCE.range / 1000).toFixed(1)} km. Engage fighters outside the circles, or enter below radar coverage. Su-35s are likely, and may use the circles as cover. Each destroyed radar opens more sky for you. On the ground the helicopters are hard to find. Their missiles are limited: be prepared to attack a radar yourself. Intelligence may be incomplete, and further guns or radars along the route are possible. Two (J) engages fighters, but does not follow them into a circle.`,
    };
  }
  if (kind === 'airfield') {
    const { parked, mock, need, radars, guns } = fieldRules(level, setup?.edge), yavir = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The airfield', place,
      situation: `The Su-34 bombers that attack Sumy are based at an airfield across the border, protected by ${count(radars)} radar${radars === 1 ? '' : 's'}. ${yavir ? `${yavir > 1 ? 'Two Ukrainian MiG-29s' : 'A Ukrainian MiG-29'}, call sign Yavir, will suppress the ${radars === 1 ? 'radar' : 'radars'}. You and Two attack the bombers.` : `The MiG-29s have no jet left, so you attack the ${radars === 1 ? 'radar' : 'radars'} as well.`}`,
      task: [yavir ? `Take off and follow STEER to the meeting point. Yavir waits ${PAIR.wait} seconds, then proceeds without you` : 'Take off, stay low and follow STEER to the airfield', yavir ? `Stay low until the ${radars === 1 ? 'radar is' : 'radars are'} reported down` : `Destroy the ${radars === 1 ? 'radar' : 'radars'} first, or stay below ${radars === 1 ? 'its' : 'their'} coverage`, `Destroy ${count(need)} of the ${count(parked)} bombers. Q changes the target. Two (J) carries four ground missiles and attacks only jets you have identified`, RETURN],
      rules: `The airfield is a military target, and no house stands within 1,800 m of it.${yavir ? ` Yavir ${yavir > 1 ? '1 and Yavir 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${UNSEEN}${mock ? 'Some of the parked jets may be wooden decoys. Identify them through the camera: a real one stands on wheels and carries bombs under its wings. ' : ''}Su-35s are based at the field and may take off once the alarm is raised. Destroy them on the ground, or put a heavy bomb on RUNWAY to keep them there. Burning fuel spreads to jets parked nearby. ${big(count(guns))} gun${guns === 1 ? ' protects' : 's protect'} the field: bomb from above 1,500 m once the radars are silent.`,
    };
  }
  if (kind === 'shadow') {
    const r = SHADOW_LEVELS[level], two = r.jets > 1;
    return {
      title: 'Shadow in the fjord', place,
      situation: `Intelligence expects an attack by ${two ? 'two Su-57 stealth jets' : 'a Su-57 stealth jet'} on a command post between the fjords. Satellite navigation is jammed in the area, so the attacker has to come close to aim. It will approach from the sea, low between the mountains, where ground radar cannot track it.${FICTION}`,
      task: [`Take off and choose a fjord to watch. The map shows the ${count(r.ways)} likely routes. STEER leads to a good position between them`, 'Send Two to another fjord: J, then 8', `Find ${two ? 'the attackers' : 'the attacker'} and get behind ${two ? 'them' : 'it'}. Driving ${two ? 'them' : 'it'} off is sufficient`, r.stands ? 'Intercept any missile fired at the post. It can withstand one hit, not two' : 'Intercept any missile fired at the post. It cannot withstand a single hit', RETURN],
      rules: 'Our own jets stay clear of the area. Weapons free against any contact in the fjords. The post stands on open land.',
      expect: `Coast radar and observers in the villages will report what they see and hear. ${r.late > 20 ? 'Their reports may be late' : 'Their reports come quickly'}${r.wrong ? ' or mistaken' : ''}: search further along the route. From the front your radar detects a stealth jet only at short range, from the side and behind much earlier. The infrared sensor detects it without giving you away.${r.changes ? ' It hears your radar and may change its route.' : ''} It becomes visible to radar when it opens its weapon doors, about ${Math.round(SHADOW.fire / 1000)} km from the post.${r.brave ? ' It also carries missiles against aircraft and may turn on you.' : ''}`,
    };
  }
  if (kind === 'rooks') {
    const r = ROOK_LEVELS[level];
    return {
      title: 'Rooks', place,
      situation: `Russian Su-25 attack jets, known as rooks, are striking our troops near the border. They operate in pairs, about ${ROOKS.height} metres above the ground and below ground radar coverage. Our troops hold ${count(ROOKS.positions)} positions. Further attacks are expected, target and direction unknown.${FICTION}`,
      task: ['Take off and fly to the front (STEER). Observers on the ground report engine noise', 'Search the reported area with radar, camera and eyes', `Stop the Su-25s before they reach our troops. The troops can withstand ${count(r.allow)} attack${r.allow === 1 ? '' : 's'}, not ${count(r.allow + 1)}`, RETURN],
      rules: r.friend ? 'Identify before you fire. Our own Su-25s operate in the area, and one may have a defective transponder. Confirm with the camera or your eyes: the radar cannot tell them apart.' : 'None of our own aircraft are near the border: weapons free.',
      expect: 'Each report gives an approximate area and a direction. The circle on your map grows until the next report, and some reports may be out of date. From height you see further, but the jets hardly show against the ground. Low down they stand out against the sky, but hills hide them. Two (J) searches another area, or the other half of yours. The Su-25s evade at low level, use flares and may turn on you with heat seekers and cannon: do not fly in front of one. They are slower than you but heavily armoured, and one hit may not be enough. A badly damaged one drops its bombs and turns back, which is sufficient. Further pairs are possible.',
    };
  }
  if (kind === 'glide') {
    const { waves, allow, battery } = glideRules(level, setup?.edge), n = waves.reduce((a, b) => a + b, 0), kalyna = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The glide bombers', place,
      situation: `${big(count(n))} Su-34 bomber${n === 1 ? ' is' : 's are'} expected to attack a position of our troops near the border, escorted by Su-35s. Their glide bombs fly ${GLIDE.line / 1000} km, so they release out of reach of our ground defences. ${kalyna ? `${kalyna > 1 ? 'Two Ukrainian F-16s' : 'A Ukrainian F-16'}, call sign Kalyna, will engage the fighters. You take the bombers.` : 'The F-16s have no jet left. You and Two face the whole formation.'}`,
      task: [`Take off and follow STEER${kalyna ? ' to the meeting point' : ''}. Climb on the way`, 'Search the reported area with your radar. Q chooses a target once you have found them', `Stop the bombers before they release. The troops can withstand the bombs of ${count(allow)} bomber${allow === 1 ? '' : 's'}, not of ${count(allow + 1)}`, 'Engage at long range with radar missiles, and keep your radar on the target. Two (J) engages the fighters', RETURN],
      rules: `No other friendly aircraft are in the area: weapons free.${kalyna ? ` Kalyna ${kalyna > 1 ? '1 and Kalyna 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `Ground radar reports an area at intervals. It is a dashed circle on your map, which grows until the next report. Your radar page stays empty until your own radar finds them. The bombers fly at 30,000 feet. Fire from high up and fast: your missiles reach much further. A bomber under attack turns away and may try again, but it will not do so for ever, so even a miss costs it time. ${kalyna ? `Kalyna carries only ${kalyna > 1 ? 'four' : 'two'} missiles and avoids close combat. Its radars tell a bomber from a fighter from ${GLIDE.read.range / 1000} km away, and your radar page then shows SU-34 or SU-35 beside each contact you have. They fly close together: choose one and press [EXP] on that page to separate them. Until then they all read HOSTILE. ` : ''}Released bombs can still be shot down with a missile or the cannon, but your radar detects them only from ${GLIDE.bomb.seen / 1000} km. If a fighter pursues you, withdraw towards our air defence near the border, which has ${count(battery)} missiles left. Expect radar missiles if you fly straight at the fighters.`,
    };
  }
  if (kind === 'geese') {
    const { waves, carry, stands, battery } = geeseRules(level, setup?.edge), n = waves.reduce((a, b) => a + b, 0), falk = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'Wild geese', place,
      situation: `${big(count(n))} Tu-95 bomber${n === 1 ? ' is' : 's are'} inbound over the sea with orders to destroy your airfield. Each carries ${carry === 1 ? 'one cruise missile' : `${count(carry)} cruise missiles`}. Su-35s fly ahead as escort. ${falk ? `${falk > 1 ? 'Two Norwegian F-35s' : 'A Norwegian F-35'}, call sign Falk, will engage the fighters. You, Two and Three take the bombers.` : 'The F-35s have no jet left. You, Two and Three face the whole formation.'}${FICTION}`,
      task: [`Take off with Two and Three and follow STEER${falk ? ' to the meeting point' : ''}`, ...(falk ? ['Hold there while Falk goes ahead. Move up behind the dogfight when Falk tells you to, and wait for the call'] : []), `Stop the bombers before their launch line, ${GEESE.line / 1000} km from your airfield`, `Intercept any cruise missile. The airfield can withstand ${count(stands)} hit${stands === 1 ? '' : 's'}, not ${count(stands + 1)}`, RETURN],
      rules: `The attack is confirmed: weapons free. No other friendly aircraft are in the area.${falk ? ` Falk ${falk > 1 ? '1 and Falk 2 are' : '1 is'} green on your displays.` : ''}`,
      expect: `${falk ? 'Long-range missiles rarely hit a fighter that is aware of them, so Falk will close in and use the cannon. Falk calls you forward when the way to the bombers is open. If you cannot wait, choose a bomber with Q. ' : ''}One missile hit of any kind is enough to turn a bomber back. Spread your missiles, and assign other bombers to Two and Three (J). Without missiles they can still engage cruise missiles with the cannon. The bombers jam your radar and drop flares. Their tail guns reach ${BEAR.gun.range / 1000} km behind them: attack from the side or from ahead. ${waves.length > 1 ? 'A further wave is possible: use any pause to land and rearm. ' : ''}Our air defence at the airfield has ${count(battery)} missile${battery === 1 ? '' : 's'} left.`,
    };
  }
  if (kind === 'northwester') {
    const r = NORTHWESTER_LEVELS[level], n = r.waves.reduce((a, b) => a + b, 0), K = NORTHWESTER;
    return {
      title: 'Northwester', place,
      situation: `A large Russian formation is inbound over the sea with orders to destroy your airfield: ${count(n)} Tu-95 bombers with ${count(r.carry)} cruise missiles each, and a strong escort of Su-35s. Four allied pairs will meet them. Falk, two Norwegian F-35s, holds the left. Haukka, two Finnish F-35s, holds the right. Korp, two Swedish Gripens, guards the coast. You and Two take the bombers in the centre.${FICTION}`,
      task: ['Take off with Two, follow STEER and meet Falk over the sea. You fly out together', `Hold the centre and stop the bombers before their launch line, ${K.line / 1000} km from your airfield`, `If a pair calls for help, decide: come within ${K.help / 1000} km of it in time to keep it in the fight, or stay with the bombers`, 'Hold J to call Korp forward to you, and again to send it back to the coast', RETURN],
      rules: 'The attack is confirmed: weapons free. Falk, Haukka and Korp are green on your displays, one symbol for each pair until it is near. A pair that needs help turns amber.',
      expect: `A pair that calls for help cannot hold for long. If it has to withdraw, its opponents will turn on you. A pair that has cleared its side comes to support you. Korp intercepts cruise missiles at the coast. While it is with you, the coast is unguarded. The airfield can withstand ${count(r.stands)} hit${r.stands === 1 ? '' : 's'}, not ${count(r.stands + 1)}. One missile hit of any kind turns a bomber back: spread your missiles, and assign others to Two (J). Attack from the side or from ahead: the tail guns reach ${BEAR.gun.range / 1000} km. The bombers may come in more than one wave. Press Enter for the plan and the state of each pair.`,
    };
  }
  if (kind === 'road') {
    const r = roadRules(level, setup?.edge), n = r.waves.reduce((a, b) => a + b, 0), way = Math.round(Math.hypot(ROAD.x, ROAD.z) / 1000);
    return {
      title: 'Road base', place,
      situation: `${big(count(n))} Tu-95 bomber${n === 1 ? '' : 's'} with Su-35 escort ${n === 1 ? 'is' : 'are'} on the way to destroy your airfield. If the runway is hit while you are airborne, you will operate from a road base: a straight piece of road in the forest, ${way} km north-east. Lorries with fuel and missiles are standing by there under nets.${FICTION}`,
      task: ['Take off and follow STEER to the first bombers', `Stop them before their launch line, ${ROADS.line / 1000} km from your airfield. Each carries ${count(r.carry)} cruise missile${r.carry === 1 ? '' : 's'}`, 'Shoot down any drone that searches for the road base', 'Land where ground control directs you. The crew there rearms, refuels and repairs you', `Defend the airfield. It can withstand ${count(r.stands)} hit${r.stands === 1 ? '' : 's'}, not ${count(r.stands + 1)}`],
      rules: 'The road is closed to all traffic, and nobody lives near it. No other friendly aircraft are in the area: weapons free.',
      expect: `The road is ${ROAD.halfWidth * 2} m wide, less than half the width of your runway. Press E until STEER shows ${ROAD.name}, and ask to land (L) when you are near: the guidance works as it does at home. Approach slowly, touch down early and brake at once. If a drone reports the road base, expect cruise missiles there too: keep your stay short. Two (J) engages bombers you do not. Our air defence at the airfield has ${count(r.battery)} missile${r.battery === 1 ? '' : 's'} left.`,
    };
  }
  if (kind === 'night') {
    const r = nightRules(level, setup?.edge), haukka = Math.min(2, setup?.edge?.jets ?? 2);
    return {
      title: 'The long night', place,
      situation: `Intelligence expects a large combined attack tonight: drones, decoys, cruise missiles, and ${count(r.bombers)} Tu-95 bomber${r.bombers === 1 ? '' : 's'} with ${r.foes === 1 ? 'an Su-35' : `${count(r.foes)} Su-35s`}. The targets are your airfield and the radar station on a hill north-east of it.${FICTION}`,
      task: [`Keep the airfield operational. It can withstand ${count(r.airfield)} hit${r.airfield === 1 ? '' : 's'}, not ${count(r.airfield + 1)}`, 'Protect the radar station. Without it, reports from the ground come late', 'Use any pause to land, rearm, refuel and repair', `Stop the bombers before their launch line, ${NIGHT.line / 1000} km from your airfield. ${haukka ? `${haukka > 1 ? 'Two Finnish F-35s' : 'A Finnish F-35'}, call sign Haukka, will engage their fighters` : 'The F-35s have no jet left tonight'}`],
      rules: 'No other friendly aircraft are in the area: weapons free. The land around the airfield is uninhabited forest.',
      expect: `You will not be able to stop everything: set priorities. Decoys carry no warhead. You can identify one from ${HEAVY.tell / 1000} km and let it pass. Drones are slow: use the cannon and save your missiles. Cruise missiles are fast: position yourself ahead of them. One missile hit turns a bomber back. Two (J) engages targets you do not. Our air defence has ${count(r.battery)} missiles left, and may spend them on decoys.`,
    };
  }
  if (kind === 'advance') {
    const { helos, radars, guns, troops, need, armour } = advanceRules(level, setup?.edge), last = !!setup?.edge?.last, dug = armour.reduce((a, b) => a + b, 0);
    return {
      title: 'Cover the advance', place,
      situation: `Ukrainian troops are about to liberate a section of occupied land near the border. ${big(count(troops))} vehicles have to cross ${(ADVANCE.long / 1000).toFixed(1)} km of open fields. Reconnaissance reports about ${count(dug)} tanks and carriers dug in across their route, in three lines.${last && setup?.edge?.jets ? ` ${setup.edge.jets > 1 ? 'The MiG-29s of Yavir' : 'A MiG-29 of Yavir'} will suppress the radars.` : ''}`,
      task: [`Take off and follow STEER to ${last && setup?.edge?.jets ? 'the meeting point, then to ' : ''}the troops. Once ready, they wait ${ADVANCE.wait} seconds for you`, 'Destroy the armour that the troops mark for you. They halt in front of each line until it is silent', 'Protect the troops from air attack', `At least ${count(need)} vehicles must get through`, RETURN],
      rules: 'No house stands within 1,500 m of these fields. The troops are green on your displays, and your weapons cannot be pointed at them.',
      expect: `${UNSEEN}The armour is hidden under nets and visible only from close by: wait until the troops mark it. Without your support they cannot break a line. ${helos.length ? 'Enemy attack helicopters and low-flying bombers may try to stop the advance. Heat seekers and the cannon are effective against helicopters, but they also carry heat seekers: do not approach one head-on. ' : 'Low-flying bombers may try to stop the advance. '}${big(count(radars))} radar${radars === 1 ? '' : 's'} and ${guns === 1 ? 'a gun' : `${count(guns)} guns`} are reported near the lines: stay low until you attack, or destroy the ${radars === 1 ? 'radar' : 'radars'} first. Soldiers with shoulder-fired missiles may be hidden nearby, and only smoke gives a launch away: pass fast, and not twice over the same place. The cannon has no effect on dug-in tanks. Two (J) attacks marked armour and leaves aircraft to you.`,
    };
  }
  if (kind === 'sub') return {
    title: 'Submarine hunt', place: 'Gotland, Sweden',
    situation: `A foreign submarine is operating submerged in Swedish waters near Gotland. Two navy helicopters are searching the area. You direct them from above.${FICTION}`,
    task: ['Put the cross on the water and press X: a navy helicopter drops a listening buoy there. Three contacts fix the position of the submarine', 'Then mark the submarine itself: the helicopters drop warning charges until it surfaces', 'Photograph it in a low pass, then return to base and land'],
    rules: 'No lethal force. The charges are a warning, set to go off close to the submarine and not on it.',
    expect: 'Each buoy shows its distance to the submarine as a circle on the map: look where the circles cross. The submarine moves slowly, and may change course after a near miss. Q switches between buoys and charges. Your jet carries only a camera pod.',
  };
  if (kind === 'silent') return {
    title: 'Silent ship', place,
    situation: `A cargo ship in the Gulf of Riga has switched off its identity signal and does not answer the radio. It is heading for the power cable on the sea bed. The coastguard requires evidence before it may board.${FICTION}`,
    task: ['Follow STEER to the search area and locate the ships that send no signal. Q changes the ship', 'Fly up low behind each cargo ship and read the name on its stern. Press X for a picture', 'Photograph the suspect ship from behind and from ahead before it reaches the cable, then return to base and land'],
    rules: 'Peacetime rules apply. You fly unarmed. Keep at least 60 m away from every ship.',
    expect: 'Ships that send a signal are green on the map, with their names. Those without one are amber, and most are harmless: fishing boats, or ships with a defective transmitter. A usable picture requires you below 1,300 feet and within 1,300 m with the sensor pod, or 700 m without it. Examine stern and bow closely for anything irregular.',
  };
  if (kind === 'owl') {
    return {
      title: 'The owl', place,
      situation: `An S 106 GlobalEye radar plane, call sign Uggla, is on station over the sea ${OWL.out / 1000} km north-east of your airfield. It monitors all air traffic from the Gulf of Finland to Kaliningrad, and no attack can be prepared unseen while it is there. Intelligence considers it a likely target.${FICTION}`,
      task: ['Take off, follow STEER and climb to join Uggla', 'Stay near it. Decoys and jamming protect it from long-range missiles, so an attacker has to come close', 'Keep attackers away. If Uggla has to switch off its radar and dive, stay between it and them until it can return to its station', RETURN],
      rules: 'Civil aircraft use this airspace, and Uggla tracks all of them. Contacts it declares as fighters are hostile: weapons free.',
      expect: 'Keep your own radar silent (full stop) and use the picture from Uggla. While you are airborne and its radar is on, its contacts are on your displays, marked UGGLA, and it guides your radar missiles. You can approach a fighter unnoticed this way. Enemy fighters may try to draw you away: do not leave Uggla unprotected. Uggla sees position and course, but cannot identify a contact by sight. If something seems irregular, take a look yourself, or send Two (J, then 8). If its radar is off, use your own.',
    };
  }
  if (kind === 'defector') {
    return {
      title: 'The defector', place,
      situation: `A Russian pilot is defecting. He is alone in a two-seat MiG-31, flying west, and intends to land at your airfield. Ground radar holds one contact approaching from the east. He will keep radio silence until he sees you. His call sign is Guest.${FICTION}`,
      task: ['Take off and follow STEER to the contact. Confirm that it is Guest: he carries no missiles and rocks his wings when you come near', 'Escort him. Russian fighters are expected to intercept: shoot them down or drive them off', `Bring him home. Your airfield covers him from ${DEFECTION.safe / 1000} km. He lands first, then you. You may land earlier to rearm, refuel and repair, but he does not wait`],
      rules: 'Identify the first contact before you fire. If Guest is shot down, the mission has failed. Weapons free against the fighters that pursue him.',
      expect: `Radar identifies only the type, MiG-31. The camera confirms that it is Guest from ${IDENTITY.camera / 1000} km, or ${IDENTITY.pod / 1000} km with the sensor pod, your eyes from ${IDENTITY.eyes / 1000} km. MiG-29s from a base near the border are the most likely threat, possibly in several groups and from more than one direction. They carry heat seekers and a cannon, but no long-range missiles. Engage them before they get behind Guest: one with you close to it turns on you and leaves him alone. J sends Two after them. Their jammers limit a radar lock to about ${Math.round(DEFECTION.mig.jammer[level] * SEEKERS.rdr.max / 1000)} km, and they evade well: close in, or fire a second missile while they turn. They are short of fuel and avoid the afterburner, so you can catch them. Guest has flares, but no weapons.`,
    };
  }
  if (kind === 'bear') return {
    title: 'Stop the bomber', place,
    situation: `Russia has launched a bombing mission against your airfield. One Tu-95 with ${count(BEAR.cruise.count)} cruise missiles is inbound from the north-west over the sea, with ${foes === 1 ? 'one Su-35' : 'two Su-35s'} as escort. Airfield personnel are in the shelters, and no other jets can arrive in time.${FICTION}`,
    task: [`Shoot down the bomber before its launch line, ${BEAR.line / 1000} km from your airfield`, 'If it launches, intercept every cruise missile. It fires them one after the other, so keep attacking the bomber too', `${RETURN}, but the bomber does not wait`],
    rules: 'The attack is confirmed: weapons free against the bomber, its missiles and its escort. No other friendly aircraft are in the area.',
    expect: `The bomber takes two good hits, or one and the cannon. Every engine you stop slows it down. Heat seekers home on the engines, but it drops flares. It jams your radar: a radar missile locks only from about 15 km. Its tail gun reaches ${BEAR.gun.range / 1000} km behind it: attack from the side, from below or from ahead. Expect the escort to engage you with radar missiles if you fly straight in. You may avoid it: go round with your radar silent (full stop), or let Two (J) keep it busy.`,
  };
  if (kind === 'bombers') {
    return {
      title: 'Bomber escort', place,
      situation: 'Russian landing ships are assembling far out on the Black Sea. Two of our Su-24 bombers will attack them with cruise missiles from a safe distance. Enemy fighters are expected, and you are the only escort.',
      task: ['Take off and follow STEER to the bombers. They pass over your airfield and do not wait', 'Protect them until they launch, 57 km out, and all the way back to the coast', `${hits ? 'One bomber may be lost, not both' : 'Both bombers must come home'}. ${RETURN}`],
      rules: 'No other friendly aircraft are in the area: contacts from the sea are hostile. Check your line of fire near the bombers.',
      expect: `Su-35s are the most likely threat, on the way out as well as on the way home. Their target is the bombers, not you: get within ${ESCORT.draw / 1000} km of one, or behind it, to force it to turn on you. Stay after it, or it will go back to the bombers, but do not let yourself be drawn far away. Two (J) engages fighters that attack the bombers. The bombers carry flares, but cannot turn hard. A badly damaged one flies home slowly and needs close escort.`,
    };
  }
  if (kind === 'transport') {
    return {
      title: 'Transport escort', place,
      situation: `Gotland is cut off by sea, and the troops in the north-east of the island are running short of supplies. A Tp 84 Hercules with a crew of five will drop five pallets by parachute on an open meadow. Enemy fighters are expected.${FICTION}`,
      task: ['Take off and follow STEER to the transport. It passes your airfield and does not wait', 'Protect it until it has dropped its load, 32 km away in the north-east, and all the way back to your airfield', `The transport must come home. ${RETURN}`],
      rules: 'No other friendly aircraft are in the area: contacts from the sea are hostile. Check your line of fire near the transport.',
      expect: `Su-35s are the most likely threat, before the drop as well as on the way back. Their target is the transport, not you: get within ${TRANSPORT.draw / 1000} km of one, or behind it, to force it to turn on you. Left alone, it goes back to the transport. The transport flies at only 270 knots and descends for the drop: weave above it, or meet the fighters further out. It is robust and continues when hit, but it cannot evade. Two (J) engages fighters that attack it.`,
    };
  }
  if (kind === 'duel') return {
    title: 'Dogfight', place,
    situation: `Ground radar is tracking ${foes === 1 ? 'a Russian Su-35' : 'two Russian Su-35s'} ${{ odesa: 'inbound from the Black Sea towards your airfield', lapland: 'inbound from the east over the snowy forests towards your airfield' }[where as string] ?? 'inbound from the east over the farmland towards your airfield'}.${where === 'lapland' ? ` They have ignored all warnings and fired on the previous patrol. Its pilot is safe.${FICTION}` : ''}`,
    task: ['Take off and follow STEER', foes === 1 ? 'Shoot the fighter down, or damage it until it withdraws' : 'Shoot the fighters down, or damage them until they withdraw', RETURN],
    rules: 'Identify before you fire. One of our own Gripens is returning through the same airspace, and ground radar cannot tell them apart. Close to home and low down you are covered by our air defence, and the fighters will not follow you.',
    expect: 'Your radar interrogates each contact. Only friends can answer, but a damaged one may stay silent too. At close range the radar, the camera or your eyes identify the type. The fighters hear your radar from far away, and a radar missile lock warns them. With the radar silent (full stop) you can approach from behind on the infrared sensor and use heat seekers. Missiles lose speed: a LONG SHOT can be outrun, so wait for LOCK. The enemy has cannon and heat-seeking missiles. Turn and run from a distant missile. Against a close one, turn hard across its path and use flares (H) with the afterburner off.',
  };
  const guarded = kind === 'escorts';
  return {
    title: guarded ? 'Intercept with escorts' : `${{ gotland: 'Gotland', baltic: 'Baltic', lapland: 'Lapland' }[where as string] ?? 'Norway'} intercept`, place,
    situation: `${{ gotland: 'An unidentified large aircraft is approaching from the south-east', baltic: 'An unidentified large aircraft is approaching over the Baltic Sea from the west', lapland: 'An unidentified large aircraft has crossed the border from the east and is flying on over Lapland' }[where as string] ?? 'An unidentified large aircraft is approaching from the north-west'}. It does not answer radio calls.${guarded ? ' Two smaller aircraft are flying beside it.' : ''}${where === 'baltic' || where === 'lapland' ? FICTION : ''}`,
    task: ['Locate it on radar and close in to identify it', 'Move up off its left wing and rock your wings three times', `Escort it out for ${RULES.escortTime} seconds, then return to base and land`],
    rules: 'Peacetime rules apply. You fly unarmed: identify, signal and escort only.',
    expect: guarded ? 'The fighters are likely to shadow you at close range. Hold steady and do not turn into them.' : 'The aircraft is expected to hold course and height until you signal it.',
  };
}

/** What runs out after rolling out with this load, in words for the arming screen. Empty where nothing does. */
export function timeLeft(task: Task, load: Loadout): string {
  const m = new Sortie(task, load).mission;
  if (m instanceof Raid) {
    const first = Math.min(...m.main.map(d => Math.hypot(d.pos.x - STATION.x, d.pos.z - STATION.z))) / RAID.speed;
    return `The first drone reaches the power station ${clock(first)} after you line up.`;
  }
  if (m instanceof LowRaid) return `The first drone reaches the power station ${clock(Math.min(...m.flyers.filter(f => !f.gone && f.what !== 'decoy').map(f => m.timeTo(f))))} after you line up.`;
  if (m instanceof Strike) return m.sea ? `${m.words.soon} ${clock(m.left)} after you line up.` : '';
  if (m instanceof Four) return m.pair.sent ? `Korp reaches the meeting point ${clock(m.pair.due)} after you line up, and waits 90 seconds.` : '';
  if (m instanceof Corridor && !m.pair.sent) return '';
  if (m instanceof Corridor) return `The F-35s reach the meeting point ${clock(m.pair.due)} after you line up, and wait 90 seconds.`;
  if (m instanceof Advance) return `The troops are ready ${clock(m.due)} after you line up, and wait ${ADVANCE.wait} seconds for you.`;
  if (m instanceof Airfield) return m.pair.sent ? `${big(m.pair.called)} ${m.pair.sent > 1 ? 'reach' : 'reaches'} the meeting point ${clock(m.pair.due)} after you line up.` : '';
  if (m instanceof LongNight) return `The first drone arrives ${clock(Math.min(...m.danger.map(f => m.arrives(f))))} after you line up.`;
  if (m instanceof Northwester) return `Falk reaches the meeting point ${clock(m.falk.due)} after you line up, and waits 90 seconds. The first bomber reaches its launch line after ${clock(m.toLine)}.`;
  if (m instanceof Heavies) return `The first bomber reaches its launch line ${clock(m.toLine)} after you line up.`;
  if (m instanceof Shadow) return `The time of the attack is unknown. It can fire at the post ${clock(Math.max(0, m.soonest))} after you line up at the earliest.`;
  if (m instanceof Rooks) return `The first attack can reach our troops ${clock(m.reaches)} after you line up.`;
  if (m instanceof GlideHunt) return `The first bomber can drop its bombs ${clock(m.toLine)} after you line up.`;
  if (m instanceof Depot || m instanceof Ghost || m instanceof Command || m instanceof RadarHunt || m instanceof Owl) return '';
  if (m instanceof Bridge) return `The second convoy reaches the bridge ${clock(m.left)} after you line up, the first one after ${clock(m.ahead)}.`;
  if (m instanceof Hornets) return `Shershen sets off without you ${clock(m.due)} after you line up.`;
  if (m instanceof Rescue) return `The searchers can reach the pilot ${clock(m.left)} after you line up.`;
  if (m instanceof Train) return `The train reaches the next town ${clock(m.left)} after you line up.`;
  if (m instanceof Column) return `The first armoured vehicle gets through ${clock(m.left)} after you line up.`;
  if (m instanceof Boats) return `The first boat reaches the ${m.ship.name} ${clock(Math.min(...m.boats.map(b => m.timeTo(b))))} after you line up.`;
  if (m instanceof SubHunt) return `The submarine slips away ${clock(m.left)} after you line up.`;
  if (m instanceof SilentShip) return `The silent ship reaches the cable ${clock(m.left)} after you line up.`;
  if (m instanceof Defection) return `The defector needs ${clock(m.toCover)} more to reach the cover of your airfield when you line up.`;
  if (m instanceof Escort && m.job.cargo) return m.passing > 0 ? `The transport passes your airfield ${clock(m.passing)} after you line up.` : 'The transport will already be on its way to the drop zone when you line up.';
  if (m instanceof Escort) return m.passing > 0 ? `The bombers pass over your airfield ${clock(m.passing)} after you line up.` : 'The bombers will already be on their way out to sea when you line up.';
  if (m instanceof BearHunt) return `The bomber reaches its launch line ${clock(m.toLine)} after you line up.`;
  if (m instanceof Duel) {
    const b = m.fighters[0], left = (Math.hypot(b.pos.x, b.pos.z) - DUEL.hold) / DUEL.cruise;
    return left < 5 ? 'The fighters will already be near your airfield when you line up.' : `The fighter${m.fighters.length > 1 ? 's reach' : ' reaches'} your area ${clock(left)} after you line up.`;
  }
  return `The aircraft reaches ${m.visitors.goal} ${clock((Math.hypot(m.bomber.pos.x, m.bomber.pos.z) - RULES.border) / RULES.inbound)} after you line up.`;
}
