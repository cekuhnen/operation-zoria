import { CAMPAIGN, type Campaign, type Setup, type State, type Step, crashLines } from './campaign';
import { LEVELS, type Level } from './levels';
import type { Kind, Loadout, Store } from './loadout';
import { LOW_LEVELS } from './lowRaid';
import { RAILS, STORES } from './loadout';
import { northState } from './north';
import { stripState } from './strip';
import { SITES } from './strike';

/**
 * The valley as a situation map. Every day shows more threats than you can meet: you fly against one, Two may take
 * another, and the rest happens without you. Everything here is invented.
 */
export const VALLEY = {
  days: 7,
  /** Percent of the power station for each drone that hits, and what is repaired overnight. */
  hit: { cadet: 6, pilot: 8, veteran: 9 } as Record<Level, number>, repair: 5,
  /** Drones that come whatever you do, from far behind the front, and the most in one night. */
  far: 1, most: 9,
  /** Share of an unmet raid that gets past the guns around the power station, usually and with fighters to escort it. */
  past: 0.6, escorted: 1,
  /** Evenings the fighters only watch before they start to bomb the power station, once each evening, as hard as one drone. */
  watch: 1,
  /** The same share for a low raid, which the guns hear too late. */
  hidden: 0.8,
  /** Chance of a surprise in the air, and what an extra transport brings. */
  surprise: 0.5, extra: { ir: 2, ag: 2 } as Stock,
  /** Drones Two stops alone, and on a low raid, where Two has to search first; chance that Two drives off fighters. Then the
   *  chances that Two is hit on each task, by debris in a raid, and how many of those hits bring the jet down. */
  two: { drones: 3, low: 2, fighters: 0.6, hit: { raid: 0.12, site: 0.35, fighters: 0.5 }, lost: 0.4 },
};

/** Weapons in store, one by one. Plain bombs, rockets and cannon rounds never run out, so they are not counted. */
export type Stock = Partial<Record<Store, number>>;
export const FIRST_STOCK: Stock = { ir: 8, rdr: 4, ag: 5, arm: 2, gbu: 4, sdb: 4 };
export const DELIVERIES: Stock[] = [{ ir: 4, ag: 2 }, { ir: 2, gbu: 2, arm: 1 }, { ir: 4, rdr: 2, ag: 2 }];
export const deliveryOn = (day: number) => DELIVERIES[(day - 1) % DELIVERIES.length];
const sum = (a: Stock, b: Stock, sign = 1): Stock => { const out = { ...a }; for (const [w, n] of Object.entries(b) as [Store, number][]) if (w in out) out[w] = Math.max(0, out[w]! + sign * n); return out; };
export const describeStock = (s: Stock) => (Object.entries(s) as [Store, number][]).filter(([, n]) => n).map(([w, n]) => `${n} ${n === 1 ? STORES[w].many.replace(/s$/, '') : STORES[w].many}`).join(', ');

/** The same load, without what the store cannot supply. Wingtips are filled first. */
export function withinStock(l: Loadout, stock: Stock | undefined): Loadout {
  if (!stock) return l;
  const left = { ...stock }, rails = [...l.rails];
  for (let i = RAILS.length - 1; i >= 0; i--) {
    const w = rails[i];
    if (!w || left[w] === undefined) continue;
    if (left[w]! < STORES[w].each) rails[i] = null; else left[w]! -= STORES[w].each;
  }
  return { ...l, rails };
}
/** What stays behind in the store when this load has been fitted. */
export function afterLoading(l: Loadout, stock: Stock): Stock {
  const left = { ...stock };
  for (const w of l.rails) if (w && left[w] !== undefined) left[w]! -= STORES[w].each;
  return left;
}

export interface Site { /** A to D, in the order they appear. */ name: string; place: number; since: number; launchers: number; /** Share of the usual air defence missiles. */ share: number }
export interface Threat { id: string; kind: Kind; /** Short, for the map and the buttons. */ name: string; title: string; text: string; /** If nobody goes. */ left: string; /** If Two goes alone. */ two: string; /** Why Two can never take it alone. */ never?: string; step: Step; place?: number }
export interface Orders { fly: string; /** `with` you, or the id of another threat. */ two: string }
export interface Valley extends State {
  day: number; sites: Site[]; fighters: boolean; stock: Stock;
  /** Two can fly today, and can go somewhere alone. Nobody flies alone two days running. */
  two: boolean; solo: boolean; /** Two has no jet and waits for a new one: shot down, or you crashed and fly Two's. */ waiting: boolean; /** Two was shot down on the last day. */ shot: boolean; threats: Threat[];
  /** What the last day changed. */
  news: string[];
}

const roll = (seed: number, day: number, n: number) => { const x = Math.sin((seed % 10007) * 12.9898 + day * 78.233 + n * 37.719) * 43758.5453; return x - Math.floor(x); };
/** When and where the other side sets up launch sites, and when its fighters come. With `ridges`, two of the sites stand behind ridges, but never the first. */
export function enemyPlan(seed: number, ridges = false) {
  const places = [0, 1, 2, 3, 4];
  for (let i = 4; i > 0; i--) { const j = Math.floor(roll(seed, 0, i) * (i + 1)); [places[i], places[j]] = [places[j], places[i]]; }
  if (ridges) {
    const behind = SITES.flatMap((s, i) => s.lane ? [i] : []), one = Math.floor(roll(seed, 0, 40) * behind.length), open = 1 + Math.floor(roll(seed, 0, 42) * 3);
    const two = (one + 1 + Math.floor(roll(seed, 0, 41) * (behind.length - 1))) % behind.length, slots = [1, 2, 3].filter(i => i !== open);
    places[slots[0]] = behind[one]; places[slots[1]] = behind[two];
  }
  const late = (n: number) => roll(seed, 0, 10 + n) < 0.5 ? 0 : 1;
  return { sites: [1, 2, 3 + late(0), 5 + late(1)].map((day, i) => ({ day, place: places[i], name: 'ABCD'[i] })), fighters: [2 + late(2), 5 + late(3)], /** Nights on which the raid comes in low. */ low: [3 + late(4), 6 + late(5)] };
}
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const raidSize = (sites: Site[]) => Math.min(VALLEY.most, Math.max(2, VALLEY.far + sites.reduce((n, s) => n + s.launchers, 0)));

/** Cruise missiles come instead of as many drones, so a low raid is no larger than any other. */
const cruiseIn = (n: number, level: Level) => Math.min(LOW_LEVELS[level].cruise, n > 3 ? 2 : 1);

/** A jet drone comes in larger raids, instead of the second cruise missile if there is one. Decoys are not counted, since they do no harm. */
const jetsIn = (n: number, level: Level) => n > 4 ? LOW_LEVELS[level].jets : 0;
/** Decoys, for this many real drones: at most as many as leaves about six to look at, but always one. */
const decoysIn = (n: number, level: Level) => Math.max(1, Math.min(LOW_LEVELS[level].decoys, Math.ceil(n / 2), 6 - n));
const list = (all: string[]) => all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all[0];

export function valleyState(c: Campaign): Valley {
  const plan = enemyPlan(c.seed, c.ridges), HIT = VALLEY.hit[c.level];
  let station = 100, jets = CAMPAIGN.jets, sites: Site[] = [], fighters = false, stay = 0, two = true, out = 0, waiting = false, down = false, solo = true, stock = { ...FIRST_STOCK }, share = 1, news: string[] = [];
  const arrive = (day: number) => {
    for (const s of plan.sites) if (s.day === day) { sites.push({ name: s.name, place: s.place, since: day, launchers: 3, share }); if (day > 1) news.push(`New: launch site ${s.name}, with 3 launchers.`); }
    if (plan.fighters.includes(day) && !fighters) { fighters = true; news.push('New: Russian fighters are watching your airfield.'); }
  };
  /** What gets past the guns if nobody goes, and what Two stops alone. */
  const isLow = (day: number) => !!c.low && plan.low.includes(day), share0 = (day: number, escort = fighters) => escort ? VALLEY.escorted : isLow(day) ? VALLEY.hidden : VALLEY.past, twoStops = (day: number) => isLow(day) ? VALLEY.two.low : VALLEY.two.drones;
  arrive(1);
  let day = 1;
  for (const o of c.outcomes) {
    news = [];
    const flown = (id: string) => o.fly === id, sent = (id: string) => o.two === id;
    // Everything that comes tonight was made ready before today's strikes.
    const drones = raidSize(sites);
    // Fighters driven off today no longer escort tonight's raid.
    const beaten: boolean = fighters && (flown('fighters') && o.goal || sent('fighters') && roll(c.seed, day, 3) < VALLEY.two.fighters);
    const past = share0(day, fighters && !(o.bombs && beaten)), low = isLow(day);
    let hits: number, hurt = !!o.wing;
    if (flown('raid')) hits = o.hits + (o.goal ? 0 : Math.ceil((o.loose ?? 0) * past));
    else { const stopped = sent('raid') ? Math.min(drones, twoStops(day)) : 0; hits = Math.ceil((drones - stopped) * past); if (stopped) news.push(`Two stopped ${stopped} of ${drones}${low ? ' in the low raid' : ' drones'}.`); }
    hits = Math.min(hits, drones);
    station = Math.max(0, station - hits * HIT);
    news.push(low ? hits ? `The low raid hit the power station ${hits === 1 ? 'once' : `${hits} times`}: ${station}%.` : 'Nothing in the low raid reached the power station.' : hits ? `${plural(hits, 'drone')} hit the power station: ${station}%.` : 'No drone reached the power station.');
    for (const s of sites) {
      const was = s.launchers, id = `site${s.name}`;
      if (flown(id)) { s.launchers = Math.max(0, 3 - o.launchers); if (o.depot) { share = 0.5; for (const t of sites) t.share = 0.5; news.push('Without its ammunition depot, all their air defence is short of missiles.'); } }
      const brought = flown(id) && o.twist === 'missed' && s.launchers < 3;
      if (brought) { s.launchers++; news.push(`A truck brought a new launcher to site ${s.name}.`); }
      if (sent(id)) { s.launchers = Math.max(0, was - (roll(c.seed, day, 1) < 0.4 ? 2 : 1)); }
      if (s.launchers < was) news.push(s.launchers ? `Launch site ${s.name}: ${plural(s.launchers, 'launcher')} left.` : `Launch site ${s.name} is gone.`);
      else if (brought) news.push(`Launch site ${s.name}: ${plural(s.launchers, 'launcher')} left.`);
      else if (flown(id) || sent(id)) news.push(`Launch site ${s.name} was not harmed.`);
    }
    sites = sites.filter(s => s.launchers);
    if (fighters) {
      if (flown('fighters') && o.goal) news.push('The fighters are gone from your airfield.');
      if (sent('fighters')) news.push(beaten ? 'Two drove the fighters off.' : 'Two could not drive the fighters off.');
      fighters = !beaten;
      if (fighters && o.bombs && stay >= VALLEY.watch) { station = Math.max(0, station - HIT); news.push(`The fighters bombed the power station: ${station}%.`); }
    }
    stay = fighters ? stay + 1 : 0;
    // What the task did to Two. The jet may be lost, but never the pilot.
    const alone = !o.two || o.two === 'with' ? null : o.two === 'raid' || o.two === 'fighters' ? o.two : 'site';
    const hit = !!alone && (alone !== 'raid' || !!o.risk) && roll(c.seed, day, { site: 2, fighters: 4, raid: 6 }[alone]) < VALLEY.two.hit[alone];
    const shot = hit && !!o.risk && roll(c.seed, day, 5) < VALLEY.two.lost, lost = !!o.lost || shot;
    hurt ||= hit;
    if (o.crashed) jets--;
    stock = sum(stock, o.spent ?? {}, -1);
    if (flown('fighters') && o.twist === 'won') { stock = sum(stock, VALLEY.extra); news.push(`An extra transport landed: ${describeStock(VALLEY.extra)}.`); }
    // A damaged jet takes a day, a new one two. After a crash you fly Two's jet, or the one that was on its way to Two.
    const taken = !!o.crashed && !!o.swap && !lost, still = out > 1;
    down = lost;
    waiting = lost || taken || waiting && still;
    out = lost || taken ? 2 : Math.max(hurt ? 1 : 0, out - 1);
    two = !out;
    solo = two && (!o.two || o.two === 'with');
    if (lost) news.push(`${shot ? { raid: 'Debris from a drone brought Two down', site: 'The air defence at the launch site shot Two down', fighters: 'The fighters shot Two down' }[alone!] : 'Two was shot down'}, but Two got out unhurt. A new jet takes two days.`);
    else if (taken) { if (jets && station && day < VALLEY.days) news.push(still ? 'You take the jet that was on its way to Two, so Two waits two more days.' : 'You take over Two\'s jet. A new one for Two takes two days.'); }
    else if (waiting) news.push('Two is still waiting for a new jet.');
    else if (hurt) news.push(alone === 'raid' ? 'Debris from a drone damaged Two\'s jet, so Two cannot fly the next day.' : 'Two came home with a damaged jet and cannot fly the next day.');
    if (!jets || !station) { day++; break; }
    if (day < VALLEY.days) {
      if (fighters) news.push('No delivery: the transport cannot land while fighters watch the airfield.');
      else if (flown('raid') && o.twist === 'missed') news.push('Drones hit your weapons store, and the delivery due tonight burned with it.');
      else { const d = deliveryOn(day); stock = sum(stock, d); news.push(`Delivered: ${describeStock(d)}.`); }
      // After a crash the repair crew is out all night, looking for you.
      if (!o.crashed || !o.search) station = Math.min(100, station + VALLEY.repair);
      else if (station < 100) news.push('The repair crew was out all night searching for you, so the power station was not repaired.');
    }
    day++;
    if (day <= VALLEY.days) arrive(day);
  }
  const over = !jets || !station ? 'lost' : day > VALLEY.days ? 'won' : '', n = c.outcomes.length, dark = station < CAMPAIGN.weak;
  const start = -(fighters ? CAMPAIGN.watched : 0) - (dark ? CAMPAIGN.dark : 0);
  const state: Valley = { station, jets, start, over, next: null, average: n ? Math.round(c.outcomes.reduce((a, o) => a + o.score, 0) / n) : 0, day: Math.min(day, VALLEY.days), sites, fighters, stock, two, solo, waiting, shot: down, threats: [], news };
  if (over) return state;

  const slow = [...(fighters ? [`Enemy fighters watch your airfield, so the ground crew is ${CAMPAIGN.watched} seconds slower.`] : []), ...(dark ? [`Power cuts at your airfield: the ground crew is ${CAMPAIGN.dark} seconds slower.`] : []), ...(jets === 1 ? ['This is your last jet. If you lose it, the valley is lost.'] : [])];
  const add = (id: string, kind: Kind, name: string, title: string, text: string, left: string, two: string, setup: Partial<Setup>) => {
    const i = state.threats.length;
    // Not on the first day, not on the last, when nothing would follow from it, and no store to hit while no delivery comes.
    const surprise = day > 1 && day < VALLEY.days && !(id === 'raid' && fighters) && kind !== 'low' && roll(c.seed, day, 30 + i) < VALLEY.surprise;
    state.threats.push({ id, kind, name, title, text, left, two, place: setup.site, step: { number: day, kind, seed: c.seed + day * 7919 + i * 101, setup: { title, story: text, notes: [...slow], start, arms: stock, ...(surprise ? { surprise } : {}), ...setup } } });
  };
  const past = share0(day), drones = raidSize(sites), hits = Math.ceil(drones * past), rest = Math.ceil(Math.max(0, drones - twoStops(day)) * past);
  if (isLow(day)) {
    const jets = jetsIn(drones, c.level), cruise = Math.max(1, cruiseIn(drones, c.level) - jets), n = drones - cruise - jets, all = list([plural(n, 'drone'), ...(jets ? [plural(jets, 'jet drone')] : []), plural(cruise, 'cruise missile')]);
    add('raid', 'low', 'Low raid', `Low raid: ${plural(n, 'drone')}, ${jets ? `${plural(jets, 'jet')}, ` : ''}${plural(cruise, 'cruise missile')}`, `${all} are expected through the valleys tonight, below ground radar coverage. Only listening posts can report them, and decoys are mixed in.${sites.length ? ' Every launcher still standing makes the raid larger.' : ''}${fighters ? ' While the fighters are here, the guns around the station cannot help.' : ''}`,
      `About ${plural(hits, 'hit')}, ${hits * HIT}% damage. Hard to see`, `Two has to search, so stops only ${Math.min(drones, twoStops(day))}, about ${plural(rest, 'hit')} left. Small risk`, { drones: [Math.ceil(n / 2), Math.floor(n / 2)], jets, decoys: decoysIn(n, c.level), cruise, ...(fighters ? { guns: false } : {}), sky: 'evening' });
  } else add('raid', 'raid', 'Raid', `Raid by ${drones} drones`, `${plural(drones, 'attack drone')} are expected to attack the power station tonight.${sites.length ? ' Every launcher still standing sends one.' : ' They are launched from far behind the front.'}${fighters ? ' While the fighters are here, the guns around the station cannot help.' : ''}`,
    `About ${hits} hits, ${hits * HIT}% damage`, `Two stops ${Math.min(drones, VALLEY.two.drones)}, about ${plural(rest, 'hit')} left. Small risk`, { drones: [Math.ceil(drones / 2), Math.floor(drones / 2)], sky: 'night' });
  for (const s of sites) add(`site${s.name}`, 'strike', `Launch site ${s.name}`, `Launch site ${s.name}, ${plural(s.launchers, 'launcher')}`, `Invading Russian troops have ${s.launchers < 3 ? `${plural(s.launchers, 'launcher')} left` : 'set up three drone launchers'} in open fields${SITES[s.place].lane ? ' behind a ridge' : ''}. What you destroy today cannot fire tomorrow.${s.share < 1 ? ' The air defence there is short of missiles.' : ''}`,
    `${plural(s.launchers, 'drone')} more in every raid`, 'Two destroys 1 or 2 launchers. Some risk', { site: s.place, stock: s.share, launchers: s.launchers, sky: day % 2 ? 'day' : 'evening' });
  if (fighters) {
    const foes = LEVELS[c.level].foes;
    add('fighters', 'duel', 'Fighters', foes === 1 ? 'A fighter over the valley' : `${foes} fighters over the valley`, `${foes === 1 ? 'A Russian Su-35 is' : 'Two Russian Su-35s are'} patrolling near your airfield. Until they are driven off, no transport can land with new weapons, and Two cannot operate alone. ${stay >= VALLEY.watch ? 'They bomb the power station every evening until they are driven off.' : 'If they are still here tomorrow evening, they will start to bomb the power station.'}`,
      `${stay >= VALLEY.watch ? `Bombs tonight, ${HIT}% damage` : 'Bombs from tomorrow evening'}. No delivery, unmet raids hit harder`, 'A fair chance to drive them off. High risk', { sky: 'day' });
  }
  state.next = state.threats[0].step;
  return state;
}

/** One threat with your orders worked in, ready to be briefed. */
export function stepFor(v: Valley, orders: Orders): Step | null {
  const t = v.threats.find(x => x.id === orders.fly);
  if (!t) return null;
  const alone = !v.two || orders.two !== 'with', other = v.threats.find(x => x.id === orders.two);
  const notes = [...t.step.setup.notes];
  if (!v.two) notes.push(v.waiting ? 'Your wingman is waiting for a new jet, so you fly this one alone.' : 'Your wingman\'s jet is still being repaired, so you fly this one alone.');
  else if (other) notes.push(`Two is on another task today: ${other.title}.`);
  return { ...t.step, setup: { ...t.step.setup, notes, ...(alone ? { wing: false } : {}) } };
}
/** Why Two cannot take this threat alone today, or nothing if Two can. */
export const twoCannot = (v: Valley, id: string): string => !v.two ? v.waiting ? 'Two is waiting for a new jet' : 'Two\'s jet is being repaired today' : !v.solo ? 'Two flew alone yesterday and stays with you today'
  : v.threats.find(t => t.id === id)?.never ? v.threats.find(t => t.id === id)!.never! : v.fighters && id !== 'fighters' ? 'While fighters are over the valley, Two can only go alone against them' : '';
export const goodOrders = (v: Valley, o: Orders) => v.threats.some(t => t.id === o.fly) && (o.two === 'with' || o.two !== o.fly && v.threats.some(t => t.id === o.two) && !twoCannot(v, o.two));

const whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
/** A saved campaign must be one that could have been flown. */
export function goodValley(c: Campaign): boolean {
  return c.outcomes.length <= VALLEY.days && c.outcomes.every((o, i) => {
    const v = valleyState({ ...c, outcomes: c.outcomes.slice(0, i) }), t = v.threats.find(x => x.id === o.fly);
    return !v.over && !!t && t.kind === o.kind && goodOrders(v, { fly: o.fly!, two: o.two! }) && (o.loose === undefined || whole(o.loose)) && (o.risk === undefined || o.risk === true) && (o.bombs === undefined || o.bombs === true) && (o.swap === undefined || o.swap === true) && (o.search === undefined || o.search === true) && (o.twist === undefined || !!t.step.setup.surprise && (o.twist === 'won' || o.twist === 'missed'))
      && (o.spent === undefined || !!o.spent && typeof o.spent === 'object' && Object.entries(o.spent).every(([w, n]) => w in STORES && whole(n)));
  });
}

export function valleyAftermath(after: Campaign): string[] {
  const s = valleyState(after), o = after.outcomes.at(-1)!;
  return [...crashLines(o, s), ...s.news, ...(s.over ? [`${valleyEnding(after).title}.`] : [])];
}
export function valleyEnding(c: Campaign): { title: string; text: string } {
  const s = valleyState(c);
  if (s.over === 'won') return s.station >= 70 && s.jets === CAMPAIGN.jets
    ? { title: 'The valley kept its light', text: `New air defences have reached the valley. The power station is at ${s.station}% and every jet came home. The war is not over, but tonight nobody here sits in the dark.` }
    : { title: 'The valley held', text: `New air defences have reached the valley. The power station is at ${s.station}% and ${s.jets} of ${CAMPAIGN.jets} jets are left. The war is not over, but the lights are on.` };
  if (!s.jets) return { title: 'No jet left to fly', text: 'You got out every time, but your last jet is gone. Others will have to defend the valley.' };
  return { title: 'The valley went dark', text: 'One raid too many got through and the power station has stopped. Repairs will take all winter.' };
}
/** Where a campaign with a situation map stands. */
export const dayOf = (c: Campaign): Valley => c.story === 'border' ? stripState(c) : c.story === 'north' ? northState(c) : valleyState(c);
/** One line for each day flown. */
export function diary(c: Campaign): { title: string; done: boolean; text: string }[] {
  return c.outcomes.map((o, i) => {
    const v = dayOf({ ...c, outcomes: c.outcomes.slice(0, i) }), gone = dayOf({ ...c, outcomes: c.outcomes.slice(0, i + 1) }).shot, name = (id?: string) => v.threats.find(t => t.id === id)?.name ?? '';
    return { title: `Day ${i + 1}: ${name(o.fly)}`, done: o.goal, text: `${o.goal ? 'done' : 'lost'}${o.crashed ? ', jet lost' : ''}${o.two && o.two !== 'with' ? `. Two: ${name(o.two)[0].toLowerCase()}${name(o.two).slice(1)}` : ''}${gone ? o.two && o.two !== 'with' ? ', shot down' : '. Two: shot down' : ''}` };
  });
}
