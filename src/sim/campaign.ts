import type { Edge } from './border';
import { LEVELS, type Level, isLevel } from './levels';
import type { Kind } from './loadout';
import { ISLAND_LENGTH, ISLAND_PLAN, islandAftermath, islandEnding, islandState } from './island';
import { NORTH, goodNorth, northAftermath, northEnding, northState } from './north';
import type { Sky } from './skies';
import type { Region } from './terrain';
import { STRIP, goodStrip, stripAftermath, stripEnding, stripState } from './strip';
import { type Stock, goodValley, valleyAftermath, valleyEnding, valleyState } from './valley';

/** What a mission left behind. Everything else in a campaign follows from these, so only they are saved. */
export interface Outcome {
  kind: Kind; score: number;
  /** The mission's main goal was reached, even if the jet was lost on the way home. */
  goal: boolean; crashed: boolean;
  /** Drones that hit the power station, launchers destroyed, and whether the depot was destroyed. */
  hits: number; launchers: number; depot: boolean;
  /** Your wingman was hit and is out of the next mission. */
  wing?: boolean;
  /** Your wingman's jet was shot down, so a new one has to come: out of two missions. */
  lost?: boolean;
  /** On a situation map: which threat you met, what Two did, drones still flying when it ended, and weapons used up. */
  fly?: string; two?: string; loose?: number; spent?: Stock;
  /** Flown since Two can lose the jet on a task alone. Days saved before that keep the result they had. */
  risk?: true;
  /** Flown since fighters bomb the power station, and driving them off helps the same evening. Earlier days keep their result. */
  bombs?: true;
  /** Flown since you take over Two's jet after a crash. Earlier crashes keep their result. */
  swap?: true;
  /** Flown since a crash also costs the power station that night's repairs. Earlier crashes keep their result. */
  search?: true;
  /** Near the border and in the north: bombers destroyed, or damaged for a long time, and jets that the other group lost. */
  burnt?: number; /** The radar station was lost. */ dark?: true; mates?: number;
  /** How a surprise in the air ended, if there was one. */
  twist?: 'won' | 'missed';
}
/** Which campaign: a valley in Ukraine, the island of Gotland, the border near Sumy, or the whole north. */
export type Story = 'valley' | 'island' | 'border' | 'north';
export const STORIES: Story[] = ['valley', 'border', 'island', 'north'];
/** Campaigns from before there were two have no `story`: they are the valley. */
export interface Campaign { id: string; seed: number; level: Level; story?: Story; /** The valley as a situation map. Valley campaigns begun before that keep their fixed list of missions. */ map?: true; /** Two raids come in low, with cruise missiles. Campaigns begun before that never see them. */ low?: true; /** Two of the four launch sites stand behind ridges. Campaigns begun before that keep their open fields. */ ridges?: true; outcomes: Outcome[] }
/** Is it planned day by day on a situation map? */
export const hasMap = (c: Pick<Campaign, 'story' | 'map'>) => !!c.map || c.story === 'border' || c.story === 'north';
export const storyOf = (c: Pick<Campaign, 'story'>): Story => c.story ?? 'valley';

/** How a campaign changes one mission. Free missions have none of this. */
export interface Setup {
  title: string; story: string;
  /** What earlier missions changed here, in plain words. */
  notes: string[];
  /** Seconds the ground crew is quicker (or slower, below zero) than usual. */
  start: number;
  /** Drones in each of the two groups. */
  drones?: [number, number];
  /** Low raid: how many jet drones, decoys and cruise missiles, and whether the gun team can help. */
  jets?: number; decoys?: number; cruise?: number; guns?: boolean;
  /** Which launch site, beach or waters, and the share of missiles the air defence has. */
  site?: number; stock?: number;
  /** What earlier days changed at a place near the border. */
  edge?: Edge;
  /** Launchers still standing at a site hit before, and the weapons in store at home. */
  launchers?: number; arms?: Stock;
  /** Seconds less until the other side is there. */
  early?: number;
  /** Set when a mission is flown somewhere else than usual, or has a sky of its own. */
  where?: Region['id']; sky?: Sky;
  /** The radio will bring news in mid-mission. Never told in the briefing. */
  surprise?: boolean;
  /** False when your wingman has no jet to fly. */
  wing?: boolean;
}
export interface Step { number: number; kind: Kind; seed: number; setup: Setup }
export interface State {
  /** Health of what you defend in percent (the power station, or the island's defence), and jets left. */
  station: number; jets: number;
  /** Seconds won or lost by the ground crew. */
  start: number;
  over: '' | 'won' | 'lost'; next: Step | null; average: number;
}

export const CAMPAIGN = { jets: 3, hit: 15, raid: 50, repair: 10, practice: 20, watched: 45, dark: 30, weak: 60 };
const PLAN: { kind: Kind; title: string }[] = [
  { kind: 'intercept', title: 'First watch' }, { kind: 'escorts', title: 'Not alone' },
  { kind: 'raid', title: 'Home' }, { kind: 'strike', title: 'Where they come from' },
  { kind: 'raid', title: 'What is left of them' }, { kind: 'duel', title: 'Open sky' },
  { kind: 'strike', title: 'The last launch site' }, { kind: 'raid', title: 'One more night' },
];
/** The eighth mission is only flown if the last launch site survives. */
export const LENGTH = PLAN.length - 1;
const planOf = (story: Story) => story === 'island' ? ISLAND_PLAN : PLAN;
export const lengthOf = (story: Story) => story === 'border' ? STRIP.days : story === 'north' ? NORTH.days : story === 'island' ? ISLAND_LENGTH : LENGTH;
export const titleOf = (n: number, story: Story = 'valley') => planOf(story)[n - 1].title;
export const kindOf = (n: number, story: Story = 'valley') => planOf(story)[n - 1].kind;

export const newCampaign = (level: Level, seed = Math.floor(Math.random() * 1e6), story: Story = 'valley'): Campaign => ({ id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, seed, level, ...(story === 'valley' ? { map: true as const, low: true, ridges: true as const } : { story }), outcomes: [] });

const whole = (x: unknown) => Number.isInteger(x) && (x as number) >= 0;
/** Why your wingman cannot fly the next mission, or nothing. A damaged jet is ready after one mission, a new one after two. */
export const noWing = (done: Outcome[]) => done.at(-1)?.lost || done.at(-2)?.lost ? 'Your wingman is waiting for a new jet, so you fly this one alone.' : done.at(-1)?.wing ? 'Your wingman\'s jet is still being repaired, so you fly this one alone.' : '';
export const wingNews = (o: Outcome) => o.lost ? 'Your wingman was shot down but got out unhurt. A new jet will take two missions to arrive.' : 'Your wingman got home with a damaged jet and will miss the next mission.';
/** Saved campaigns are checked, since a wrong one could stop the pilot from flying on. */
export function goodCampaign(c: Campaign | null | undefined): boolean {
  if (c?.story !== undefined && !STORIES.includes(c.story)) return false;
  if (c && hasMap(c)) return typeof c.id === 'string' && whole(c.seed) && isLevel(c.level) && (!c.story || !c.map) && (c.low === undefined || c.low === true) && (c.ridges === undefined || c.ridges === true) && Array.isArray(c.outcomes)
    && c.outcomes.every(o => !!o && whole(o.score) && typeof o.goal === 'boolean' && typeof o.crashed === 'boolean' && whole(o.hits) && whole(o.launchers) && o.launchers <= 3 && typeof o.depot === 'boolean' && (o.wing === undefined || typeof o.wing === 'boolean') && (o.lost === undefined || typeof o.lost === 'boolean')) && (c.map ? goodValley(c) : c.story === 'north' ? goodNorth(c) : goodStrip(c));
  const plan = planOf(c?.story ?? 'valley');
  return !!c && typeof c.id === 'string' && whole(c.seed) && isLevel(c.level) && Array.isArray(c.outcomes) && c.outcomes.length <= plan.length
    && c.outcomes.every((o, i) => !!o && o.kind === plan[i].kind && whole(o.score) && typeof o.goal === 'boolean' && typeof o.crashed === 'boolean' && whole(o.hits) && whole(o.launchers) && o.launchers <= 3 && typeof o.depot === 'boolean' && (o.wing === undefined || typeof o.wing === 'boolean') && (o.lost === undefined || typeof o.lost === 'boolean'))
    // Nothing can follow the mission that ended it.
    && !c.outcomes.some((_, i) => i > 0 && !!stateOf({ ...c, outcomes: c.outcomes.slice(0, i) }).over);
}

/** Work out where a campaign stands from the missions flown so far. */
export function stateOf(c: Campaign): State {
  if (storyOf(c) === 'island') return islandState(c);
  if (storyOf(c) === 'border') return stripState(c);
  if (storyOf(c) === 'north') return northState(c);
  if (c.map) return valleyState(c);
  let station = 100, jets = CAMPAIGN.jets;
  const done = c.outcomes, n = done.length;
  for (const [i, o] of done.entries()) {
    if (i) station = Math.min(100, station + CAMPAIGN.repair);
    if (o.kind === 'raid') station = Math.max(0, station - (o.goal ? o.hits * CAMPAIGN.hit : CAMPAIGN.raid));
    if (o.crashed) jets--;
  }
  const practice = done.slice(0, 2).filter(o => o.goal).length, lostSky = done[5] && !done[5].goal, dark = station < CAMPAIGN.weak;
  const start = practice * CAMPAIGN.practice - (lostSky ? CAMPAIGN.watched : 0) - (dark ? CAMPAIGN.dark : 0);
  const over = n === LENGTH && done[6].goal || n === PLAN.length && done[7].goal ? 'won' : !jets || !station || n === PLAN.length ? 'lost' : '';
  const average = n ? Math.round(done.reduce((a, o) => a + o.score, 0) / n) : 0;
  const state: State = { station, jets, start, over, next: null, average };
  if (over) return state;

  const notes: string[] = [], setup: Setup = { title: PLAN[n].title, story: '', notes, start: n < 2 ? 0 : start };
  if (n === 0) setup.story = 'You are a Ukrainian pilot, learning the Gripen with the Norwegian air force. You are on alert tonight: an unidentified large aircraft is approaching from the north-west and does not answer radio calls.';
  if (n === 1) {
    setup.story = 'Another unidentified aircraft is approaching, this time with two smaller ones beside it. This is your last alert duty in Norway before you return home.';
    notes.push(done[0].goal ? 'You turned the first one around, so they have sent fighters along.' : 'The first one got through unchallenged, so now they come with fighters.');
  }
  if (n >= 2) {
    if (practice) notes.push(`Your watch${practice > 1 ? 'es' : ''} in Norway drilled your ground crew: ${practice * CAMPAIGN.practice} seconds quicker.`);
    if (lostSky) notes.push(`Enemy fighters still watch your airfield, so the crew works in short bursts: ${CAMPAIGN.watched} seconds slower.`);
    if (dark) notes.push(`The damaged power station means power cuts at your airfield: ${CAMPAIGN.dark} seconds slower.`);
  }
  const alone = noWing(done);
  if (alone) { setup.wing = false; notes.push(alone); }
  const launchers = (o: Outcome) => 3 - o.launchers, count = (k: number) => k === 1 ? 'One launcher' : k === 2 ? 'Two launchers' : 'All three launchers';
  if (n === 2) {
    setup.story = 'You have returned to the Carpathians. A first small drone raid is inbound to the power station that supplies this valley.';
    setup.drones = [2, 2];
  }
  if (n === 3) {
    setup.story = 'The drones came from launchers that invading Russian troops have set up in open fields. Destroy them before they are used again.';
    notes.push('Every launcher you destroy means one drone fewer in the next raid. Without the depot, the last launch site gets half as many air defence missiles.');
  }
  if (n === 4) {
    const left = launchers(done[3]), k = 3 + left;
    setup.story = 'Another raid has been launched at the power station.';
    setup.drones = [Math.ceil(k / 2), Math.floor(k / 2)];
    notes.push(left ? `${count(left)} survived your strike, so ${k} drones are coming instead of 3.` : 'You destroyed every launcher, so only 3 drones are coming instead of 6.');
  }
  if (n === 5) {
    setup.story = `The drone raids have not achieved their aim, and enemy fighters are now moving against your airfield. Ground radar is tracking ${LEVELS[c.level].foes === 1 ? 'a Russian Su-35' : 'two Russian Su-35s'} inbound from the east.`;
    notes.push('If you win, your crew can work in peace before the last strike.');
  }
  if (n === 6) {
    setup.story = 'One launch site remains within reach of the valley. Its destruction ends the raids. If it fires, a final large raid must be expected.';
    if (done[3].depot) { setup.stock = 0.5; notes.push('You destroyed the ammunition depot, so this air defence has only half its missiles.'); }
    else notes.push('The first ammunition depot survived, so this air defence is fully supplied.');
  }
  if (n === 7) {
    const left = launchers(done[6]), k = 3 + left;
    setup.story = 'The last launch site has fired. The power station must survive this raid. There will be no second chance.';
    setup.drones = [Math.ceil(k / 2), Math.floor(k / 2)];
    notes.push(`${count(left)} survived, so ${k} drones are coming. Six missiles are worth the wait.`);
  }
  // The two strikes never go to the same fields.
  if (kindOf(n + 1) === 'strike') setup.site = (c.seed + (n === 6 ? 1 + (c.seed >> 3) % 4 : 0)) % 5;
  state.next = { number: n + 1, kind: PLAN[n].kind, seed: c.seed + n * 7919, setup };
  return state;
}

export function crashLines(o: Outcome, b: State): string[] {
  const lines: string[] = [];
  if (o.crashed) lines.push(`You got out, but the jet is gone. ${b.jets === 0 ? 'It was the last one' : `${b.jets} ${b.jets === 1 ? 'jet' : 'jets'} left`}.`);
  if (o.crashed && o.goal) lines.push('Your task was done before the crash, so it still counts.');
  return lines;
}
/** What the mission just flown changed, for the debriefing. */
export function aftermath(before: Campaign, after: Campaign): string[] {
  if (storyOf(after) === 'island') return islandAftermath(before, after);
  if (storyOf(after) === 'border') return stripAftermath(after);
  if (storyOf(after) === 'north') return northAftermath(after);
  if (after.map) return valleyAftermath(after);
  const a = stateOf(before), b = stateOf(after), o = after.outcomes.at(-1)!, n = after.outcomes.length, lines = crashLines(o, b);
  if (o.kind === 'raid') lines.push(o.goal && !o.hits ? 'The power station was not touched.' : `The power station is at ${b.station}%.`);
  if (o.wing && !b.over) lines.push(wingNews(o));
  if (b.over) return [...lines, `${ending(after).title}.`];
  if (n <= 2) lines.push(o.goal ? `Good practice: your ground crew will be ${b.start} seconds quicker in the Carpathians.` : 'The aircraft was not turned away, and your ground crew learned little.');
  if (n === 4) {
    lines.push(o.launchers ? `${o.launchers} ${o.launchers === 1 ? 'launcher' : 'launchers'} fewer: the next raid will be ${o.launchers === 3 ? 'half the size' : 'smaller'}.` : 'All the launchers survived: expect a full raid next.');
    lines.push(o.depot ? 'Without the depot, the last launch site will be short of missiles.' : 'The depot survived and will supply the last launch site.');
  }
  if (n === 6) lines.push(o.goal ? 'The sky over your airfield is clear again.' : `Enemy fighters now watch your airfield: your ground crew is ${CAMPAIGN.watched} seconds slower.`);
  if (n === 7) lines.push('The launch site fired. One last raid will decide it.');
  const dark = (s: State) => s.station < CAMPAIGN.weak;
  if (dark(b) && !dark(a)) lines.push(`Power cuts slow your ground crew by ${CAMPAIGN.dark} seconds until the station is repaired to ${CAMPAIGN.weak}%.`);
  return lines;
}

/** The last words of a campaign. It never claims to end the war, only what happened in this valley. */
export function ending(c: Campaign): { title: string; text: string } {
  if (storyOf(c) === 'island') return islandEnding(c);
  if (storyOf(c) === 'border') return stripEnding(c);
  if (storyOf(c) === 'north') return northEnding(c);
  if (c.map) return valleyEnding(c);
  const s = stateOf(c);
  if (s.over === 'won') return s.station >= 85 && s.jets === CAMPAIGN.jets
    ? { title: 'The valley kept its light', text: 'The launch sites within reach are gone, the power station runs, and every jet came home. The war is not over, but tonight nobody here sits in the dark.' }
    : { title: 'The valley held', text: `The raids on this valley have stopped. The power station is at ${s.station}% and ${s.jets} of ${CAMPAIGN.jets} jets are left. The war is not over, but the lights are on.` };
  if (!s.jets) return { title: 'No jet left to fly', text: 'You got out every time, but your last jet is gone. Others will have to defend the valley.' };
  return { title: 'The valley went dark', text: 'The last raid got through and the power station has stopped. Repairs will take all winter.' };
}
