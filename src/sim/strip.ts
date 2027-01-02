import { CAMPAIGN, type Campaign, type Outcome, type Setup, crashLines } from './campaign';
import type { Edge } from './border';
import type { Kind } from './loadout';
import { STORES } from './loadout';
import { type Stock, type Threat, type Valley, describeStock, goodOrders } from './valley';

/**
 * The Border: ten autumn days near Sumy. Ukrainian troops want to free an occupied strip along the border before the mud stops everybody. Every day shows
 * more tasks than you can fly: you take one, Two may take another, and the rest happens without you. The strip, the troops and all of it are invented.
 */
export const STRIP = {
  days: 10,
  /** The strip is this many steps deep, each of `step` kilometres. `first`: steps that are free on the first day. */
  steps: 6, step: 2, first: 3,
  /** Bombers with glide bombs on the first day, the most there can be, how many come at once, and a new one every so many days. */
  bombers: 6, most: 8, wave: 4, more: 3,
  /** Evenings without glide bombs once the depot has burnt, and days until there is a new one. */
  quiet: 2, depot: 4,
  /** Days for which nobody directs radars and helicopters once the command post is gone, and until there is a new one. */
  deaf: 2, command: 4,
  /** The first day on which the airfield can be raided, and trains with armour. */
  field: 3, trains: [2, 4, 7],
  /** Days on which convoys use their bridge, and days until it is mended once it is cut. The first and the last day on which a pilot may have to get out over the strip. */
  bridge: [2, 5, 8], cut: 2, down: [4, 6],
  /** Dug-in vehicles more or fewer than usual, in all: the fewest and the most. Each one counts for much. */
  armour: [-2, 2],
  /** Jets that each of the two other groups has for all ten days. */ mates: 3,
  /** Chance that Two does it alone, that Two is hit there, and that such a hit brings the jet down. */
  two: { glide: 0.6, depot: 0.6, train: 0.65, command: 0.6, advance: 0.35, bridge: 0.5, hit: 0.3, lost: 0.4 } as Record<string, number>,
};
export const STRIP_STOCK: Stock = { ir: 8, rdr: 8, ag: 8, arm: 4, gbu: 8, sdb: 8 };
const LOADS: Stock[] = [{ ir: 4, ag: 4, rdr: 2 }, { gbu: 4, rdr: 4, arm: 2 }, { ir: 4, ag: 2, sdb: 4, rdr: 2 }];
export const stripDelivery = (day: number) => LOADS[(day - 1) % LOADS.length];

/** The border along the strip, from west to east, and the way back into Ukraine from there. Metres on the map of the region. */
const BORDER: [number, number][] = [[37000, -36000], [41000, -35800], [41300, -31200], [45000, -28200], [52000, -27800], [56000, -30000]], BACK = [-0.5, 0.866];
/** Where the troops stand when so many steps are free: 0 is the far edge of the strip, 6 the border. */
export const frontLine = (front: number): { x: number; z: number }[] => BORDER.map(([x, z]) => { const d = (STRIP.steps - front) * STRIP.step * 1000; return { x: x + BACK[0] * d, z: z + BACK[1] * d }; });

export interface Strip extends Valley {
  /** Steps of the strip that are free, 0 to 6. */ front: number;
  /** Bombers they still have, and evenings on which they have nothing to drop. */ bombers: number; quiet: number;
  /** The last glide bombs shook the troops: the next ones push them back. */ shaken: boolean;
  /** Dug-in vehicles more or fewer than usual. */ armour: number;
  /** Days on which their air defence is short of missiles, or without orders. */ short: number; deaf: number;
  /** Days the troops need before they can attack again. */ rest: number;
  /** MiG-29s and F-16s that still fly. */ migs: number; vipers: number;
  /** Days on which only half of everything gets over the river. */ cut: number;
  /** Who flew the jet of a pilot who hides behind the line today. */ down: '' | 'migs' | 'vipers';
  /** The troops know that nobody is left behind: they stand through one evening of glide bombs. */ trust: boolean;
}
const roll = (seed: number, day: number, n: number) => { const x = Math.sin((seed % 10007) * 12.9898 + day * 78.233 + n * 37.719) * 43758.5453; return x - Math.floor(x); };
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const kilometres = (front: number) => front * STRIP.step;
const WIDE = kilometres(STRIP.steps);
/** The last attack: near the border, or on the last day from wherever they stand. */
const isLast = (front: number, day: number) => front >= STRIP.steps - 1 || day >= STRIP.days;
const NAMES: Record<string, string> = { glide: 'glide bombers', depot: 'depot', train: 'train', command: 'command post', airfield: 'airfield', advance: 'advance', bridge: 'bridge' };

export function stripState(c: Campaign): Strip {
  let front = STRIP.first, bombers = STRIP.bombers, quiet = 0, shaken = false, armour = 0, short = 0, deaf = 0, rest = 0, depot = 0, command = 1, migs = STRIP.mates, vipers = STRIP.mates, jets = CAMPAIGN.jets, day = 1, freed = false, cut = 0, down_: Strip['down'] = '', trust = false;
  let two = true, solo = true, waiting = false, down = false, out = 0, stock: Stock = { ...STRIP_STOCK }, news: string[] = [];
  const change = (s: Stock, sign: number) => { stock = { ...stock }; for (const [w, n] of Object.entries(s) as [keyof Stock, number][]) if (w in stock) stock[w] = Math.max(0, stock[w]! + sign * n); };
  const trains = () => STRIP.trains.includes(day), flies = () => bombers >= 2 && !quiet, last = () => isLast(front, day);
  /** What there is to do today: the bombers and the advance whenever they are possible, and of the raids only those that somebody has found. */
  const today = (): string[] => {
    const must = [...(flies() ? ['glide'] : []), ...(!rest || day === STRIP.days ? ['advance'] : []), ...(trains() ? ['train'] : [])], may = ['depot', 'command', 'airfield'];
    const turn = Math.floor(roll(c.seed, 0, 1) * 3) + day, open = [0, 1, 2].map(i => may[(turn + i) % 3]).filter(k => k === 'depot' ? !depot : k === 'command' ? !command : day >= STRIP.field && bombers >= 2);
    if (!must.length && !open.length) return ['train'];
    // What came to the game later stands last, so that campaigns begun before it stay as they were.
    return [...must, ...open.slice(0, day === STRIP.days ? 0 : Math.max(1, 4 - must.length)), ...(down_ ? ['rescue'] : STRIP.bridge.includes(day) && !cut ? ['bridge'] : [])];
  };
  const over_ = STRIP.down[0] + Math.floor(roll(c.seed, 0, 7) * (STRIP.down[1] - STRIP.down[0] + 1));
  for (const o of c.outcomes) {
    news = [];
    const flown = (id: string) => o.fly === id, sent = (id: string) => o.two === id, alone = o.two && o.two !== 'with' ? o.two : '', open = today(), final = last();
    /** Was it done, by you or by Two? */
    const done = (id: string) => flown(id) ? o.goal : sent(id) && roll(c.seed, day, 1) < STRIP.two[id];
    if (alone) news.push(done(alone) ? `Two did it alone: ${NAMES[alone]}.` : `Two could not do it alone: ${NAMES[alone]}.`);
    const gone = Math.min(bombers, (flown('airfield') || flown('glide') ? o.burnt ?? 0 : 0) + (sent('glide') && done('glide') ? 1 : 0));
    if (gone) { bombers -= gone; news.push(`${plural(gone, 'bomber')} destroyed. They have ${bombers} left.`); }
    // What was done today already helps this evening.
    if (depot) depot--; if (command) command--;
    if (done('depot')) { quiet = STRIP.quiet; short = STRIP.depot - 1; depot = STRIP.depot; news.push(`The depot burns: no glide bombs for ${STRIP.quiet} evenings, and their air defence is short of missiles.`); }
    if (done('command')) { deaf = STRIP.deaf + 1; command = STRIP.command; news.push(`Nobody directs them now: fewer radars and no helicopters for ${STRIP.deaf} days.`); }
    if (open.includes('train')) {
      if (done('train')) { armour = Math.max(STRIP.armour[0], armour - 1); news.push('The train never arrived. Fewer tanks are dug in now.'); }
      else if (cut) news.push('A train brought tanks, but they stand in front of the broken bridge.');
      else { armour = Math.min(STRIP.armour[1], armour + 1); news.push('A train brought tanks. More of them are dug in now.'); }
    }
    if (done('bridge')) { cut = STRIP.cut + 1; news.push(`The bridge is cut: for ${STRIP.cut} days only half of their supplies gets through.`); }
    if (down_) {
      if (done('rescue')) {
        const back = down_ === 'migs' ? migs < STRIP.mates : vipers < STRIP.mates;
        if (back) { if (down_ === 'migs') migs++; else vipers++; }
        trust = true;
        news.push(`The pilot is home${back ? ` and flies again: one more ${down_ === 'migs' ? 'MiG-29' : 'F-16'}` : ''}. Our troops have heard of it: nobody is left behind.`);
      } else news.push('The pilot was taken prisoner.');
      down_ = '';
    }
    if (flown('advance') || sent('advance')) {
      const won = done('advance');
      if (won && final) { freed = true; front = STRIP.steps; news.push('Our troops have reached the border.'); }
      else if (won) { front = Math.min(STRIP.steps - 1, front + 1); rest = 2; if (armour > 0) armour--; news.push(`Our troops freed another ${STRIP.step} km. They need a day of rest.`); }
      else { rest = 2; news.push(`${final ? 'The last attack' : 'The advance'} failed.${day < STRIP.days ? ' The troops need a day before they can try again.' : ''}`); }
    }
    if (!freed && flies0(open) && !done('glide') && !quiet) {
      const held: boolean = trust || shaken && cut > 0;
      if (trust) { trust = false; news.push('Glide bombs hit our troops, but they stand firm. They know that nobody is left behind.'); }
      else if (shaken && cut) news.push('Glide bombs again, but too few to push our troops back. Half of them wait on the other side of the river.');
      else if (shaken) { front--; news.push(`Glide bombs again: our troops fell back ${STRIP.step} km.`); } else news.push('Glide bombs hit our troops. They held, but another evening like this will push them back.');
      shaken = held ? shaken : !shaken;
    } else if (open.includes('glide') && done('glide')) { shaken = false; news.push('No glide bombs fell on our troops.'); }
    if (o.mates) { if (flown('glide')) vipers = Math.max(0, vipers - o.mates); else migs = Math.max(0, migs - o.mates); down_ = flown('glide') ? 'vipers' : 'migs'; news.push(`${flown('glide') ? 'The F-16s' : 'The MiG-29s'} lost ${plural(o.mates, 'jet')}. ${flown('glide') ? vipers : migs} left.`); }
    // Two and the jets, by the same rules as in the valley.
    const hit = !!alone && roll(c.seed, day, 2) < STRIP.two.hit, shot = hit && roll(c.seed, day, 5) < STRIP.two.lost, lost = !!o.lost || shot, taken = !!o.crashed && !lost, still = out > 1;
    if (o.crashed) jets--;
    change(o.spent ?? {}, -1);
    down = lost;
    waiting = lost || taken || waiting && still;
    out = lost || taken ? 2 : Math.max(o.wing || hit ? 1 : 0, out - 1);
    two = !out;
    solo = two && !alone;
    const over = !jets || front <= 0 || freed || day >= STRIP.days;
    if (lost) news.push('Two was shot down but got out unhurt. A new jet takes two days.');
    else if (taken && !over) news.push(still ? 'You take the jet that was on its way to Two, so Two waits two more days.' : 'You take over Two\'s jet. A new one for Two takes two days.');
    else if (waiting && !over) news.push('Two is still waiting for a new jet.');
    else if (o.wing || hit) news.push('Two came home with a damaged jet and cannot fly the next day.');
    if (over) { day++; break; }
    const d = stripDelivery(day);
    change(d, 1);
    news.push(`Delivered: ${describeStock(d)}.`);
    if (rest) rest--; if (short && !done('depot')) short--; if (deaf) deaf--; if (quiet) quiet--; if (cut) cut--;
    day++;
    if (day === over_ && !down_) down_ = 'migs';
    if (day >= STRIP.days) down_ = '';
    if (down_) news.push(`${down_ === 'migs' ? 'A MiG-29' : 'An F-16'} pilot had to get out over the strip and is hiding there.`);
    if (day % STRIP.more === 1 && bombers < STRIP.most) { bombers++; news.push('A new bomber has arrived at their airfield.'); }
  }
  const n = c.outcomes.length, over = freed ? 'won' : !jets || front <= 0 || day > STRIP.days ? 'lost' : '';
  const v: Strip = { station: Math.round(Math.max(0, front) / STRIP.steps * 100), jets, start: 0, over, next: null, average: n ? Math.round(c.outcomes.reduce((a, o) => a + o.score, 0) / n) : 0, day: Math.min(day, STRIP.days), sites: [], fighters: false, stock, two, solo, waiting, shot: down, threats: [], news, front: Math.max(0, front), bombers, quiet, shaken, armour, short, deaf, rest, migs, vipers, cut, down: down_, trust };
  if (over) return v;
  const edge: Edge = { ...(short || cut ? { stock: 0.5 } : {}), ...(deaf ? { deaf: true, calm: true } : {}) }, both = (n: number) => Math.min(2, n);
  const shared = [...(short ? ['Their air defence is short of missiles since the depot burnt.'] : cut ? ['Their air defence is short of missiles since the bridge was cut.'] : []), ...(deaf ? ['Without their command post they have fewer radars, and orders come late.'] : []), ...(jets === 1 ? ['This is your last jet. If you lose it, the campaign is lost.'] : [])];
  const others = (n: number, name: string) => n >= 2 ? [] : [n ? `Only one ${name} can still come.` : `No ${name} is left to help you.`];
  const put = (id: string, kind: Kind, name: string, title: string, text: string, left: string, alone: string | null, more: Edge, notes: string[] = [], sky: Setup['sky'] = 'day') => {
    const t: Threat = { id, kind, name, title, text, left, two: alone ?? '', ...(alone === null ? { never: id === 'airfield' ? 'The airfield is too well defended for Two alone' : id === 'rescue' ? 'The helicopter crew needs you there' : 'The last attack needs you' } : {}),
      step: { number: day, kind, seed: c.seed + day * 7919 + v.threats.length * 101, setup: { title, story: text, notes: [...notes, ...shared], start: 0, arms: stock, edge: { ...edge, ...more }, sky } } };
    v.threats.push(t);
  };
  const back = shaken ? `The troops fall back ${STRIP.step} km tonight` : 'The troops hold tonight, but not a second time', thick = armour > 0 ? [`Trains have brought tanks: ${plural(armour, 'more vehicle')} dug in than usual.`] : armour < 0 ? ['A train never arrived, so fewer tanks are dug in.'] : [];
  for (const id of today()) {
    if (id === 'glide') { const m = Math.min(cut ? STRIP.wave / 2 : STRIP.wave, bombers); put(id, 'glide', 'Glide bombers', `${plural(m, 'glide bomber')} on the way`, `${plural(m, 'Su-34')} ${m === 1 ? 'is' : 'are'} expected to attack our troops in the strip. Their glide bombs fly 46 km, out of reach of our ground defences. Estimated enemy strength: ${plural(bombers, 'bomber')}.`, back, 'A fair chance to turn them away. Some risk', { bombers: m, jets: both(vipers) }, others(vipers, 'F-16')); }
    if (id === 'advance') {
      const final = last(), far = Math.max(0, STRIP.steps - 1 - front);
      if (final) put(id, 'advance', 'Last attack', 'The last attack', `${far ? `This is the last day before the rain. Our troops have ${WIDE - kilometres(front)} km to go and will attack along the whole depth, against strong defences.` : 'Our troops are in position for the final attack towards the border.'} If they get through today, the strip is free.${migs ? ' The MiG-29s will suppress the radar.' : ''}`, day === STRIP.days ? 'Nobody attacks, and the mud comes' : 'The troops wait for another day', null, { site: 3, armour: Math.max(0, 1 + armour + Math.min(1, far)), last: true, jets: both(migs) }, thick);
      else put(id, 'advance', 'Advance', 'Cover the advance', `Our troops are ready to liberate the next ${STRIP.step} km of the strip. Three lines of dug-in tanks and carriers block the way. The attack depends on air support.`, 'The troops stay where they are', 'A small chance. High risk', { site: Math.max(0, Math.min(3, front - 2)), armour }, thick);
    }
    if (id === 'train') put(id, 'train', 'Train', 'A train with tanks', 'A military train is bringing tanks to reinforce the lines in the strip. It is under way today and will be unloaded tomorrow.', 'More tanks in their lines', 'Two often manages this. Some risk', {});
    if (id === 'depot') put(id, 'depot', 'Depot', 'The depot with the glide bombs', `This depot supplies all enemy glide bombs in the sector, and the missiles of their air defence. Its destruction grounds the bombers for ${STRIP.quiet} evenings.`, 'It goes on supplying them', 'A fair chance. Some risk', {}, [], 'evening');
    if (id === 'command') put(id, 'command', 'Command post', 'Who gives the orders', `A hidden field command post directs the radars and helicopters over the strip. Its destruction disrupts both for ${STRIP.deaf} days.`, 'Radars and helicopters stay well directed', 'A fair chance. Some risk', {});
    if (id === 'airfield') { const m = Math.min(5, bombers); put(id, 'airfield', 'Airfield', 'Where the bombers sleep', `The glide bombers are based at an airfield across the border. Estimated strength: ${bombers}. Losses are permanent, but one replacement arrives every ${STRIP.more} days.`, 'They keep all their bombers', null, { bombers: m, jets: both(migs) }, others(migs, 'MiG-29'), 'evening'); }
    if (id === 'bridge') put(id, 'bridge', 'Bridge', 'A bridge over the Seim', `All enemy supplies for the strip cross the river on a floating bridge. Its destruction halves them for ${STRIP.cut} days: at most ${STRIP.wave / 2} bombers can fly, no tanks arrive, and their air defence runs short of missiles.`, 'The convoys go on driving', 'An even chance. Some risk', {}, [], 'evening');
    if (id === 'rescue') put(id, 'rescue', 'Rescue', 'Bring them home', `${down_ === 'migs' ? 'A MiG-29' : 'An F-16'} pilot has ejected over the strip and is hiding in a field. A rescue helicopter is ready but requires an escort. A successful rescue raises morale: the troops will hold through one evening of glide bombs${(down_ === 'migs' ? migs : vipers) < STRIP.mates ? ', and one more jet can fly with you' : ''}.`, 'The pilot is taken prisoner', null, {});
  }
  v.next = v.threats[0].step;
  return v;
}
/** The bombers came out this evening if they were on the list this morning. */
const flies0 = (open: string[]) => open.includes('glide');

const whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
/** A saved campaign must be one that could have been flown. */
export function goodStrip(c: Campaign): boolean {
  return c.outcomes.length <= STRIP.days && c.outcomes.every((o, i) => {
    const v = stripState({ ...c, outcomes: c.outcomes.slice(0, i) }), t = v.threats.find(x => x.id === o.fly);
    return !v.over && !!t && t.kind === o.kind && goodOrders(v, { fly: o.fly!, two: o.two! }) && (o.burnt === undefined || whole(o.burnt) && o.burnt <= STRIP.most) && (o.mates === undefined || whole(o.mates) && o.mates <= 2)
      && (o.spent === undefined || !!o.spent && typeof o.spent === 'object' && Object.entries(o.spent).every(([w, n]) => w in STORES && whole(n)));
  });
}
export function stripAftermath(after: Campaign): string[] {
  const s = stripState(after), o: Outcome = after.outcomes.at(-1)!;
  return [...crashLines(o, s), ...s.news, ...(s.over ? [`${stripEnding(after).title}.`] : [])];
}
export function stripEnding(c: Campaign): { title: string; text: string } {
  const s = stripState(c), km = kilometres(s.front);
  if (s.over === 'won') return s.jets === CAMPAIGN.jets
    ? { title: 'The strip is free', text: `After ${c.outcomes.length} days our troops stand at the border again, and every jet of yours came home. The war is not over, but the villages behind them are out of reach of the guns.` }
    : { title: 'Back at the border', text: `After ${c.outcomes.length} days our troops stand at the border again. ${s.jets} of ${CAMPAIGN.jets} jets are left. The war is not over, but the villages behind them are out of reach of the guns.` };
  if (!s.jets) return { title: 'No jet left to fly', text: `You got out every time, but your last jet is gone. Our troops hold ${km} of ${WIDE} km and have to go on without you.` };
  if (!s.front) return { title: 'The strip is lost', text: 'The glide bombs were too many. Our troops had to leave the last piece of the strip.' };
  return { title: 'The mud came first', text: `The rain has turned the fields to mud, and nobody can attack any more. ${km} of ${WIDE} km are free. The rest has to wait for the spring.` };
}
