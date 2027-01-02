import type { Edge } from './border';
import { CAMPAIGN, type Campaign, type Outcome, type Setup, crashLines } from './campaign';
import { GEESE_LEVELS } from './geese';
import { ROAD_LEVELS } from './roadBase';
import { LEVELS } from './levels';
import { type Kind, STORES } from './loadout';
import { type Stock, type Valley, describeStock, goodOrders } from './valley';

/**
 * The North: ten days in an invented winter crisis. Troops have been landed in Lofoten and are trying to land on Gotland, their fighters fly over Lapland,
 * and their bombers go for the airfields. Norwegian and Finnish F-35s fly with the Swedish Gripens. Once nothing of theirs is left on the ground, everything
 * they still have comes in one long night. Nobody here attacks anything outside the Nordic countries. All of it is invented.
 */
export const NORTH = {
  days: 10,
  /** Landing sites in Lofoten on the first day, the most there can be on Gotland, and the first day on which the long night can come. */
  islands: 2, gotland: 2, night: 5,
  /** Bombers on the first day, and from how many on they come in a formation. */ bombers: 12, wave: 4,
  /** Days on which bombers, ships and the transport come. The seed moves the last two by a day. */
  raids: [2, 4, 6, 8, 10], ships: [2, 5, 8], transport: [3, 7], /** The day on which the fighters appear over Lapland. */ fighters: 3,
  /** Percent of the airfields' strength: for bombers that nobody stops, for one alone, for each hit you could not prevent, for a lost long night, and what is repaired overnight. */
  raid: 40, bear: 20, hit: 5, lost: 50, repair: 5,
  /** Jets that each of the two allied groups has for all ten days. */ falk: 4, haukka: 4, /** Swedish Gripens that can come over the mountains, and the day from which they can. */ korp: 2, swedes: 3,
  /** Days on which bombers go for the field in Lapland as well. Staying away costs nothing, but what you stop there stays away for good. What it costs to go and fail. */ road: [5, 7, 9], roadless: 25,
  /** What the transport brings beside the supplies for the island. */ extra: { ir: 2, rdr: 4 } as Stock,
  /** Chance that Two does it alone, that Two is hit there, and that such a hit brings the jet down. */
  two: { islands: 0.35, geese: 0.35, bear: 0.5, ships: 0.35, column: 0.55, fighters: 0.55, transport: 0.7, hit: 0.3, lost: 0.4 } as Record<string, number>,
};
export const NORTH_STOCK: Stock = { ir: 10, rdr: 10, ag: 6, arm: 4, gbu: 8, asm: 4, sdb: 8 };
const LOADS: Stock[] = [{ ir: 4, rdr: 4, gbu: 2 }, { ir: 2, rdr: 4, gbu: 4, asm: 2 }, { ir: 4, rdr: 2, ag: 4, arm: 2 }];
export const northDelivery = (day: number) => LOADS[(day - 1) % LOADS.length];

export interface North extends Valley {
  /** Landing sites that are left in Lofoten, and places on Gotland where they have come ashore. */ islands: number; gotland: number;
  bombers: number; /** Their fighters control the sky over Lapland. */ lapland: boolean;
  /** Days before the next attack in Lofoten is possible. */ rest: number;
  /** Gotland has been supplied, so the next landing fails without you. */ supplied: boolean;
  /** Norwegian and Finnish F-35s that still fly. */ falk: number; haukka: number; /** Swedish Gripens. */ korp: number;
  /** The radar station was lost in a long night. */ dark: boolean;
}
const roll = (seed: number, day: number, n: number) => { const x = Math.sin((seed % 10007) * 12.9898 + day * 78.233 + n * 37.719) * 43758.5453; return x - Math.floor(x); };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const NAMES: Record<string, string> = { islands: 'Lofoten', geese: 'the bombers', bear: 'the bomber', ships: 'the landing ships', column: 'the column', fighters: 'the fighters', transport: 'the transport', both: 'both landing sites', road: 'the road base' };
/** Worked out only when needed, since the files of the campaigns import each other. */
const won = (id: string) => ({
  islands: 'One landing site in Lofoten is without supplies. The troops there have given up.', ships: 'Nobody came ashore on Gotland.', column: 'The column on Gotland is destroyed. That beach is ours again.',
  fighters: 'The sky over Lapland is clear. Both Finnish F-35s can come when you need them.', both: 'Both landing sites in Lofoten burned at the same time. Nobody is left there.', road: 'The road in the forest held until our runway was open again.', transport: `The transport got through. Gotland can stop the next landing on its own, and there was more on board: ${describeStock(NORTH.extra)}.`,
} as Record<string, string>)[id];

export function northState(c: Campaign): North {
  const K = NORTH, late = (n: number) => roll(c.seed, 0, n) < 0.5 ? 0 : 1, ships = K.ships.map((d, i) => d + late(i)), cargo = K.transport.map((d, i) => d + late(5 + i));
  let station = 100, islands = K.islands, gotland = 0, bombers = K.bombers, lapland = false, rest = 0, supplied = false, falk = K.falk, haukka = K.haukka, korp = K.korp, dark = false, survived = false, jets = CAMPAIGN.jets, day = 1;
  let two = true, solo = true, waiting = false, down = false, out = 0, stock: Stock = { ...NORTH_STOCK }, news: string[] = [];
  const change = (s: Stock, sign: number) => { stock = { ...stock }; for (const [w, n] of Object.entries(s) as [keyof Stock, number][]) if (w in stock) stock[w] = Math.max(0, stock[w]! + sign * n); };
  const today = (): string[] => {
    // Nothing of theirs is left on the ground: they send all they have, and nothing else matters that night.
    if (!islands && !gotland && day >= K.night) return ['night'];
    const all = [...(K.raids.includes(day) && bombers ? [bombers >= K.wave ? 'geese' : 'bear'] : []), ...(ships.includes(day) ? ['ships'] : []), ...(islands && !rest ? ['islands'] : []), ...(gotland ? ['column'] : []), ...(lapland ? ['fighters'] : []), ...(cargo.includes(day) && !supplied ? ['transport'] : [])];
    // The tasks that came later stand at the end, so that every campaign saved before them stays as it was.
    const extra = [...(islands === 2 && !rest && !gotland && korp >= 2 && day >= K.swedes ? ['both'] : []), ...(K.road.includes(day) && bombers >= 3 ? ['road'] : [])];
    return [...(all.length ? all : ['transport']), ...extra].slice(0, 5);
  };
  for (const o of c.outcomes) {
    news = [];
    const flown = (id: string) => o.fly === id, sent = (id: string) => o.two === id, alone = o.two && o.two !== 'with' ? o.two : '', open = today();
    /** Was it done, by you or by Two? */
    const done = (id: string) => flown(id) ? o.goal : sent(id) && roll(c.seed, day, 1) < K.two[id];
    if (alone) news.push(done(alone) ? `Two did it alone: ${NAMES[alone]}.` : `Two could not do it alone: ${NAMES[alone]}.`);
    const raid = (['geese', 'bear', 'night'] as const).find(id => open.includes(id));
    if (raid) {
      const ok = done(raid), gone = Math.min(bombers, flown(raid) ? o.burnt ?? 0 : ok ? 1 : 0), harm = ok ? flown(raid) ? o.hits * K.hit : 0 : raid === 'night' ? K.lost : raid === 'bear' ? K.bear : K.raid;
      bombers -= gone;
      if (gone) news.push(`${plural(gone, 'bomber')} shot down or too badly damaged to come back. They have ${bombers} left.`);
      station = Math.max(0, station - harm);
      news.push(harm ? `${raid === 'night' ? 'The airfields were hit all night' : 'Cruise missiles hit the airfields'}: ${station}% left.` : 'Nothing hit the airfields.');
      if (raid === 'night') { dark = !!o.dark; survived = ok; }
    }
    if (flown('road')) {
      const gone = Math.min(bombers, o.burnt ?? 0), harm = o.goal ? o.hits * K.hit : K.roadless;
      bombers -= gone;
      if (gone) news.push(`${plural(gone, 'bomber')} stopped over Lapland. They have ${bombers} left.`);
      if (harm) { station = Math.max(0, station - harm); news.push(`The field in Lapland was hit: the airfields are at ${station}%.`); }
    }
    for (const id of ['transport', 'fighters', 'islands', 'column', 'both', 'road']) if (done(id)) news.push(won(id));
    if (done('transport')) { supplied = true; change(K.extra, 1); }
    if (done('fighters')) lapland = false;
    if (flown('islands') || sent('islands')) {
      if (done('islands')) islands--; else news.push('The landing site in Lofoten still has its supplies.');
      rest = 2;
    }
    if (flown('both')) { if (o.goal) islands = 0; else news.push('Enough supplies are left at both landing sites.'); rest = 2; }
    if (done('column')) gotland--;
    if (open.includes('ships')) {
      if (done('ships')) news.push(won('ships'));
      else if (supplied) { supplied = false; news.push('A landing on Gotland failed: the defenders had what they needed.'); }
      else { gotland = Math.min(K.gotland, gotland + 1); news.push('Troops have come ashore on Gotland.'); }
    }
    if (o.mates && flown('both')) { korp = Math.max(0, korp - o.mates); news.push(`The Swedish Gripens lost ${plural(o.mates, 'jet')}. They cannot come again.`); }
    else if (o.mates) { if (flown('night')) haukka = Math.max(0, haukka - o.mates); else falk = Math.max(0, falk - o.mates); news.push(`The ${flown('night') ? 'Finnish' : 'Norwegian'} F-35s lost ${plural(o.mates, 'jet')}. ${flown('night') ? haukka : falk} left.`); }
    // Two and the jets, by the same rules as in the other campaigns.
    const hit = !!alone && roll(c.seed, day, 2) < K.two.hit, shot = hit && roll(c.seed, day, 5) < K.two.lost, lost = !!o.lost || shot, taken = !!o.crashed && !lost, still = out > 1;
    if (o.crashed) jets--;
    change(o.spent ?? {}, -1);
    down = lost;
    waiting = lost || taken || waiting && still;
    out = lost || taken ? 2 : Math.max(o.wing || hit ? 1 : 0, out - 1);
    two = !out;
    solo = two && !alone;
    const over = !jets || !station || survived || day >= K.days;
    if (lost) news.push('Two was shot down but got out unhurt. A new jet takes two days.');
    else if (taken && !over) news.push(still ? 'You take the jet that was on its way to Two, so Two waits two more days.' : 'You take over Two\'s jet. A new one for Two takes two days.');
    else if (waiting && !over) news.push('Two is still waiting for a new jet.');
    else if (o.wing || hit) news.push('Two came home with a damaged jet and cannot fly the next day.');
    if (over) { day++; break; }
    const d = northDelivery(day);
    change(d, 1);
    news.push(`Delivered: ${describeStock(d)}.`);
    station = Math.min(100, station + K.repair);
    if (rest) rest--;
    day++;
    if (day === K.fighters) { lapland = true; news.push('Their fighters now control the sky over Lapland.'); }
  }
  const n = c.outcomes.length, over = !jets || !station ? 'lost' : survived ? 'won' : day > K.days ? 'lost' : '', weak = station < CAMPAIGN.weak;
  const v: North = { station, jets, start: weak ? -CAMPAIGN.dark : 0, over, next: null, average: n ? Math.round(c.outcomes.reduce((a, o) => a + o.score, 0) / n) : 0, day: Math.min(day, K.days), sites: [], fighters: false, stock, two, solo, waiting, shot: down, threats: [], news, islands, gotland, bombers, lapland, rest, supplied, falk, haukka, korp, dark };
  if (over) return v;
  const both = (n: number) => Math.min(2, n), foes = LEVELS[c.level].foes, last = day === K.days;
  const shared = [...(weak ? [`The airfields are badly hit: your ground crew is ${CAMPAIGN.dark} seconds slower.`] : []), ...(jets === 1 ? ['This is your last jet. If you lose it, the campaign is lost.'] : [])];
  const help = falk >= 2 ? [] : [falk ? 'Only one Norwegian F-35 can still come.' : 'No Norwegian F-35 is left to help you.'];
  const put = (id: string, kind: Kind, name: string, title: string, text: string, left: string, alone: string | null, more: Partial<Setup> = {}, notes: string[] = []) => {
    v.threats.push({ id, kind, name, title, text, left, two: alone ?? '', ...(alone === null ? { never: id === 'both' ? 'Two sites at once are too much for Two alone' : id === 'road' ? 'The road base needs you both' : 'Tonight you need each other' } : {}),
      step: { number: day, kind, seed: c.seed + day * 7919 + v.threats.length * 101, setup: { title, story: text, notes: [...notes, ...shared], start: v.start, arms: stock, ...more } } });
  };
  const edge = (e: Edge) => ({ edge: e });
  for (const id of today()) {
    if (id === 'geese') { const m = Math.min(GEESE_LEVELS[c.level].waves.reduce((a, b) => a + b, 0), bombers); put(id, 'geese', 'Bombers', `${m} bombers over the sea`, `${m} Tu-95s with cruise missiles are on their way to the airfields in northern Norway. You operate from Lofoten today. Estimated enemy strength: ${plural(bombers, 'bomber')}.`, `The airfields lose ${K.raid}%`, 'A small chance. High risk', edge({ bombers: m, jets: both(falk) }), help); }
    if (id === 'bear') put(id, 'bear', 'Bomber', 'One more bomber', `Estimated enemy strength: ${plural(bombers, 'bomber')}. One is inbound to your airfield in Lofoten with fighter escort.`, `The airfields lose ${K.bear}%`, 'An even chance. High risk');
    if (id === 'ships') put(id, 'ships', 'Landing', 'Ships off Gotland', 'Three landing ships, escorted by a warship, are heading for an undefended beach on Gotland.', supplied ? 'Gotland can stop this one alone' : 'They come ashore on Gotland', 'A small chance. High risk', { site: (c.seed + day) % 5, sky: day % 2 ? 'cloud' : 'day' });
    if (id === 'islands') put(id, 'corridor', 'Lofoten', islands > 1 ? 'A landing in Lofoten' : 'The last landing in Lofoten', `${islands > 1 ? 'Enemy troops hold two landing sites in Lofoten.' : 'One landing site in Lofoten is left.'} Without supplies the troops there cannot hold. ${falk ? 'The F-35s suppress the radars, you attack the supplies.' : 'The Norwegian F-35s have no jet left, so you suppress the radars as well.'}${islands > 1 && day < K.swedes && korp >= 2 ? ` From day ${K.swedes} on, two Swedish Gripens are available for a simultaneous attack on both sites.` : ''}`, last ? 'They stay in Lofoten' : 'They stay, and dig in', 'A small chance. High risk', edge({ jets: both(falk) }), help);
    if (id === 'column') put(id, 'column', 'Gotland', 'A column on Gotland', `Enemy troops have landed on Gotland${gotland > 1 ? ' at two places' : ''}, and an armoured column is moving inland. It must be stopped before it reaches the villages.`, 'They stay on Gotland', 'An even chance. Some risk');
    if (id === 'fighters') put(id, 'duel', 'Lapland', foes === 1 ? 'A fighter over Lapland' : `${foes} fighters over Lapland`, `${foes === 1 ? 'A Russian Su-35 controls' : 'Russian Su-35s control'} the sky over Finnish Lapland. Until they are driven off, the Finnish F-35s are tied down at home, and only one can support you elsewhere.`, 'Only one Finnish F-35 for you', 'An even chance. High risk', { where: 'lapland', sky: 'evening' });
    if (id === 'transport') put(id, 'transport', 'Transport', 'Supplies for Gotland', 'A transport is bringing supplies to the defenders of Gotland, and weapons for you. Enemy fighters are expected to intercept it.', 'It turns around', 'A good chance. Some risk');
    if (id === 'both') put(id, 'four', 'Lofoten, both', 'Both landings at once', 'With Gotland secure, two Swedish Gripens are available for a simultaneous attack on both landing sites in Lofoten. If it fails, both remain in enemy hands.', last ? 'They stay in Lofoten' : 'They stay, and dig in', null, edge({ jets: korp }), ['It is harder than one site at a time, but it can save you days.']);
    if (id === 'road') { const m = Math.min(ROAD_LEVELS[c.level].waves.reduce((a, b) => a + b, 0), bombers); put(id, 'road', 'Road base', 'Bombers over Lapland', `${m} Tu-95s are on their way to our airfield in Lapland. Finnish forces can defend it without you, but every bomber stopped there weakens later attacks. A road base in the forest is prepared in case the runway is hit.`, 'The Finns meet them. Nothing is lost', null, edge({ bombers: m }), [`If you go and the field is lost, the airfields lose ${K.roadless}%.`]); }
    if (id === 'night') put(id, 'night', 'The long night', 'The long night', `All landings have been driven out. Intelligence expects a final combined attack on the airfields tonight, with drones, cruise missiles and all remaining bombers. If the airfields are operational in the morning, the campaign is won.`, `The airfields lose ${K.lost}%`, null, edge({ bombers: Math.max(1, Math.ceil(bombers / 2)), jets: lapland ? Math.min(1, haukka) : both(haukka) }), lapland ? ['Their fighters still control the sky over Lapland, so only one Finnish F-35 can come.'] : bombers <= 4 ? [`You have already stopped ${K.bombers - bombers} of their ${K.bombers} bombers for good. Few are left for tonight.`] : []);
  }
  v.next = v.threats[0].step;
  return v;
}
const whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
/** A saved campaign must be one that could have been flown. */
export function goodNorth(c: Campaign): boolean {
  return c.outcomes.length <= NORTH.days && c.outcomes.every((o, i) => {
    const v = northState({ ...c, outcomes: c.outcomes.slice(0, i) }), t = v.threats.find(x => x.id === o.fly);
    return !v.over && !!t && t.kind === o.kind && goodOrders(v, { fly: o.fly!, two: o.two! }) && (o.burnt === undefined || whole(o.burnt) && o.burnt <= NORTH.bombers) && (o.mates === undefined || whole(o.mates) && o.mates <= 2) && (o.dark === undefined || o.dark === true)
      && (o.spent === undefined || !!o.spent && typeof o.spent === 'object' && Object.entries(o.spent).every(([w, n]) => w in STORES && whole(n)));
  });
}
export function northAftermath(after: Campaign): string[] {
  const s = northState(after), o: Outcome = after.outcomes.at(-1)!;
  return [...crashLines(o, s), ...s.news, ...(s.over ? [`${northEnding(after).title}.`] : [])];
}
export function northEnding(c: Campaign): { title: string; text: string } {
  const s = northState(c), n = c.outcomes.length, station = s.dark ? ' The radar station on the hill is gone, and will be built again in the spring.' : '';
  if (s.over === 'won') return s.jets === CAMPAIGN.jets && s.station >= 70
    ? { title: 'Morning in the north', text: `After ${n} days nothing of theirs is left on our land, and every jet of yours came home. The airfields are at ${s.station}%.${station} Snow ploughs are out on the runway, and the first ferry has left for Lofoten.` }
    : { title: 'The north held', text: `After ${n} days nothing of theirs is left on our land. The airfields are at ${s.station}%, and ${s.jets} of ${CAMPAIGN.jets} jets are left.${station} Tonight everybody sleeps.` };
  if (!s.jets) return { title: 'No jet left to fly', text: 'You got out every time, but your last jet is gone. Others will have to defend the north.' };
  if (!s.station) return { title: 'No runway left', text: 'The airfields were hit too often. The jets that are left fly on from roads far in the south, and the north is open.' };
  const at = [s.islands ? 'in Lofoten' : '', s.gotland ? 'on Gotland' : ''].filter(Boolean).join(' and ');
  return { title: at ? 'They are here to stay' : 'One night too many', text: at ? `A second fleet has arrived, and their troops ${at} are too many to drive out now. It will take far longer than ten days.` : 'The last night broke the airfields, and a second fleet is on its way.' };
}
