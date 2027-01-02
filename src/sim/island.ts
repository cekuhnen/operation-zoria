import { CAMPAIGN, type Campaign, type Outcome, type Setup, type State, crashLines, noWing, wingNews } from './campaign';
import { LEVELS } from './levels';
import type { Kind } from './loadout';

/** The Gotland campaign. The whole crisis is invented. */
export const ISLAND = { ashore: 20, repair: 10, practice: 20, scouted: 60 };
export const ISLAND_PLAN: { kind: Kind; title: string }[] = [
  { kind: 'escorts', title: 'Uninvited guests' }, { kind: 'sub', title: 'Something in the water' },
  { kind: 'ships', title: 'The first landing' }, { kind: 'duel', title: 'The sky over Gotland' },
  { kind: 'sub', title: 'It came back' }, { kind: 'ships', title: 'The main landing' },
  { kind: 'ships', title: 'The last wave' },
];
/** The seventh mission is only flown if the main landing gets through. */
export const ISLAND_LENGTH = ISLAND_PLAN.length - 1;

const ashore = (o: Outcome) => o.goal ? 0 : 3 - o.launchers;
const ships = (n: number) => n === 1 ? 'One landing ship' : n === 2 ? 'Two landing ships' : 'All three landing ships';

export function islandState(c: Campaign): State {
  let defence = 100, jets = CAMPAIGN.jets;
  const done = c.outcomes, n = done.length;
  for (const [i, o] of done.entries()) {
    if (i) defence = Math.min(100, defence + ISLAND.repair);
    if (o.kind === 'ships') defence = Math.max(0, defence - ashore(o) * ISLAND.ashore);
    if (o.crashed) jets--;
  }
  const practice = !!done[0]?.goal, lostSky = !!done[3] && !done[3].goal, weak = defence < CAMPAIGN.weak;
  const start = (practice ? ISLAND.practice : 0) - (lostSky ? CAMPAIGN.watched : 0) - (weak ? CAMPAIGN.dark : 0);
  const over = n === ISLAND_LENGTH && done[5].goal || n === ISLAND_PLAN.length && done[6].goal ? 'won' : !jets || !defence || n === ISLAND_PLAN.length ? 'lost' : '';
  const state: State = { station: defence, jets, start, over, next: null, average: n ? Math.round(done.reduce((a, o) => a + o.score, 0) / n) : 0 };
  if (over) return state;

  const { kind, title } = ISLAND_PLAN[n], notes: string[] = [];
  const setup: Setup = { title, story: '', notes, start: n ? start : 0, where: 'gotland', sky: (['evening', 'day', 'cloud', 'day', 'day', 'evening', 'night'] as const)[n] };
  if (n) {
    if (practice) notes.push(`Your first watch drilled the ground crew: ${ISLAND.practice} seconds quicker.`);
    if (lostSky) notes.push(`Enemy fighters still watch your airfield, so the crew works in short bursts: ${CAMPAIGN.watched} seconds slower.`);
    if (weak) notes.push(`Troops ashore disturb supplies to your airfield: ${CAMPAIGN.dark} seconds slower.`);
  }
  const alone = noWing(done);
  if (alone) { setup.wing = false; notes.push(alone); }
  if (n === 0) setup.story = 'You are a Swedish pilot, stationed on Gotland in a fictional crisis. An unidentified large aircraft is approaching from the south-east with two smaller ones beside it. None of them answers radio calls.';
  if (n === 1) {
    setup.story = 'Two nights later a fisherman reports a mast at sea where no ship is registered. A foreign submarine is reconnoitring the beaches of Gotland. Locate it and force it to surface.';
    notes.push(`If it gets away, it reports what it saw, and the next ships will be ${ISLAND.scouted} seconds closer when you hear of them.`);
  }
  if (n === 4) {
    setup.story = 'The submarine has returned, and a larger group of ships is assembling far out at sea. It is presumed to be scouting a landing route.';
    notes.push(`If it gets away, the main landing will be ${ISLAND.scouted} seconds closer when you hear of it.`);
  }
  if (n === 2) {
    setup.story = 'The crisis has turned into an attack. Three Russian landing ships, escorted by a warship, are heading for an undefended beach.';
    notes.push(`Each landing ship that gets through costs ${ISLAND.ashore}% of the island's defence. Sinking the warship weakens the main landing.`);
  }
  if (n === 3) {
    setup.story = `A further attack is under way. ${LEVELS[c.level].foes === 1 ? 'A Russian Su-35 is' : 'Two Russian Su-35s are'} inbound over the sea to gain control of the air over the island.`;
    notes.push('If you win, your crew can work in peace from now on.');
  }
  if (n === 5) {
    setup.story = 'This is the main landing. Stop it, and the operation has failed. If part of it gets through, a final wave is expected to reinforce it.';
    if (done[2].depot) { setup.stock = 0.5; notes.push('You sank the first warship. Its replacement was sent in a hurry, with half the missiles.'); }
    else notes.push('The first warship survived and is back with all its missiles.');
  }
  if (n === 6) {
    setup.story = 'The final wave is on its way to reinforce the troops already ashore. Without it they are cut off and will have to surrender. There will be no second chance.';
    notes.push(`${ships(ashore(done[5]))} of the main landing got through.`);
    if (done[5].depot) { setup.stock = 0.5; notes.push('You sank its warship, so this one has only half its missiles.'); }
  }
  if (kind === 'ships') {
    const hunt = n === 2 ? done[1] : done[4];
    if (n < 6) {
      if (!hunt.goal) { setup.early = ISLAND.scouted; notes.push(`The submarine guided them: they are ${ISLAND.scouted} seconds closer.`); }
      else notes.push('You drove the submarine off, so they come without a guide.');
    }
    // Three landings, three different beaches.
    const second = 1 + (c.seed >> 3) % 4;
    setup.site = (c.seed + [0, second, second % 4 + 1][(n - 2) / 2 | 0]) % 5;
  }
  // The submarine never hides in the same waters twice.
  if (kind === 'sub') setup.site = (c.seed + (n === 4 ? 1 + (c.seed >> 5) % 4 : 0)) % 5;
  state.next = { number: n + 1, kind, seed: c.seed + n * 7919, setup };
  return state;
}

export function islandAftermath(before: Campaign, after: Campaign): string[] {
  const a = islandState(before), b = islandState(after), o = after.outcomes.at(-1)!, n = after.outcomes.length, lines = crashLines(o, b);
  if (o.kind === 'ships') lines.push(ashore(o) ? `${ships(ashore(o))} got through. The island's defence is at ${b.station}%.` : 'Nobody got ashore.');
  if (o.wing && !b.over) lines.push(wingNews(o));
  if (b.over) return [...lines, `${islandEnding(after).title}.`];
  if (n === 1) lines.push(o.goal ? `Good practice: your ground crew will be ${ISLAND.practice} seconds quicker.` : 'The aircraft were not turned away, and your ground crew learned little.');
  if (o.kind === 'sub') lines.push(o.goal ? 'The submarine left without its report: the next ships come without a guide.' : `The submarine got away: the next ships will be ${ISLAND.scouted} seconds closer.`);
  if (n === 3) lines.push(o.depot ? 'Without this warship, the main landing will be short of missiles.' : 'The warship survived and will protect the main landing.');
  if (n === 4) lines.push(o.goal ? 'The sky over the island is clear again.' : `Enemy fighters now watch your airfield: your ground crew is ${CAMPAIGN.watched} seconds slower.`);
  if (n === 6) lines.push('One last wave will decide it.');
  if (b.station < CAMPAIGN.weak && a.station >= CAMPAIGN.weak) lines.push(`Troops ashore slow your ground crew by ${CAMPAIGN.dark} seconds until the defence is back at ${CAMPAIGN.weak}%.`);
  return lines;
}

export function islandEnding(c: Campaign): { title: string; text: string } {
  const s = islandState(c);
  if (s.over === 'won') return s.station >= 85 && s.jets === CAMPAIGN.jets
    ? { title: 'The island stands', text: 'The ships that are left have turned back and every jet came home. The crisis is not over, but tonight the ferries to Gotland sail again.' }
    : { title: 'The island held', text: `The landings have failed. The island's defence is at ${s.station}% and ${s.jets} of ${CAMPAIGN.jets} jets are left. The crisis is not over, but Gotland is still free.` };
  if (!s.jets) return { title: 'No jet left to fly', text: 'You got out every time, but your last jet is gone. Others will have to defend the island.' };
  return { title: 'The landing got through', text: 'The last wave has joined the troops ashore. Getting the island back will take far longer than defending it.' };
}
