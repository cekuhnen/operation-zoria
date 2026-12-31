import { CAMPAIGN, STORIES, type Story, ending, hasMap, kindOf, lengthOf, stateOf, titleOf } from '../sim/campaign';
import { LEVELS } from '../sim/levels';
import { LANES } from '../sim/advance';
import { Bridge } from '../sim/bridge';
import { Hornets } from '../sim/hornets';
import { Rescue } from '../sim/rescue';
import { BorderRaid } from '../sim/border';
import { PRESETS } from '../sim/loadout';
import { GlideHunt } from '../sim/glideHunt';
import { NORTH, type North, northDelivery } from '../sim/north';
import { Beachhead } from '../sim/beachhead';
import { STRIP, type Strip, frontLine, kilometres, stripDelivery } from '../sim/strip';
import { Sortie, type Task, briefing, clock, placeOf } from '../sim/sortie';
import { BearHunt } from '../sim/bearHunt';
import { Column } from '../sim/column';
import { DUEL, Duel } from '../sim/duel';
import { Escort } from '../sim/escort';
import { Heavies } from '../sim/heavies';
import { Raid } from '../sim/raid';
import { LowRaid } from '../sim/lowRaid';
import { SITES, Strike } from '../sim/strike';
import { type Region, region } from '../sim/terrain';
import { type Orders, VALLEY, type Valley, dayOf, deliveryOn, describeStock, diary, stepFor, twoCannot } from '../sim/valley';
import { log } from './career';
import { type Table, drawFront, onTable } from './map';
import { Signs } from './signs';
import type { Sheet, Standing } from '../render/operations';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

/** The words around each campaign. */
const WORDS: Record<Story, { name: string; sub: string; title: string; text: string; change: string; meter: string; quick: number }> = {
  valley: { name: 'The valley', sub: 'Seven days in the Carpathians', title: 'A valley to defend', text: 'You trained on the Gripen abroad and are home to defend one valley in the Carpathians. New air defences arrive in seven days. Until then the power station must not fail. Everything here is invented.', change: '', meter: 'Power station', quick: 0 },
  island: { name: 'The island', sub: 'Six linked missions around Gotland', title: 'An island to defend', text: 'An invented crisis in the Baltic. It begins with aircraft that do not answer and ends with a landing on Gotland. You fly from the island itself.', change: 'a submarine that gets away brings the ships closer', meter: 'Island defence', quick: 1 },
  border: { name: 'The border', sub: 'Ten days near Sumy', title: 'A strip to free', text: `Along the border near Sumy, Russian troops hold a strip ${kilometres(STRIP.steps)} km deep. Ours want to free it before the autumn rain turns the fields to mud, in ten days. They can only advance if somebody covers them from the air. The strip and everything in this story are invented.`, change: '', meter: 'Strip freed', quick: 99 },
  north: { name: 'The north', sub: 'Ten days from Lofoten to Gotland', title: 'The long night', text: 'An invented winter crisis. Russian troops have landed on empty shores in Lofoten, more ships are on their way to Gotland, and bombers go for the airfields. Norwegian and Finnish F-35s fly with the Swedish Gripens. Drive every landing out, and be ready for the night in which they send everything they still have.', change: '', meter: 'Airfields', quick: 99 },
};
/** The campaign on the screen. At first, the one under way with the most missions flown. */
let shown: Story | null = null;
const story = (): Story => shown ?? STORIES.flatMap(s => { const c = log.campaign(s); return c && !stateOf(c).over ? [{ s, n: c.outcomes.length }] : []; }).sort((a, b) => b.n - a.n)[0]?.s ?? 'valley';

/** What you have decided for today, until you fly it. A new day starts without a decision. */
let today: { key: string; orders: Orders } = { key: '', orders: { fly: '', two: 'with' } };
function plans(id: string, v: Valley): Orders {
  const key = `${id} ${v.day}`;
  if (today.key !== key) today = { key, orders: { fly: '', two: 'with' } };
  return today.orders;
}
/** The next mission of the current pilot's campaign, ready to be briefed. */
export function campaignTask(): Task | null {
  const c = log.campaign(story());
  if (c && hasMap(c)) {
    const v = dayOf(c), o = plans(c.id, v), step = stepFor(v, o);
    return step ? { kind: step.kind, seed: step.seed, level: c.level, setup: step.setup, step: { campaign: c.id, number: step.number, story: story(), orders: { ...o } } } : null;
  }
  const next = c && stateOf(c).next;
  return next ? { kind: next.kind, seed: next.seed, level: c.level, setup: next.setup, step: { campaign: c.id, number: next.number, story: story() } } : null;
}
/** How far the current pilot has come in a campaign. */
function progress(k: Story) {
  const c = log.campaign(k), s = c && stateOf(c);
  if (!c || !s) return 'Not started';
  if (!s.next) return s.over === 'won' ? 'Won' : 'Lost';
  return `${hasMap(c) ? 'Day' : 'Mission'} ${s.next.number} of ${Math.max(lengthOf(k), s.next.number)}, ${s.jets} of ${CAMPAIGN.jets} jets, level ${LEVELS[c.level].name}`;
}
/** All campaigns side by side on the paper, instead of one of them. */
let overview = true;
/** All campaigns at the table. */
export function showCampaigns() { overview = true; confirming = false; showCampaign(); }
/** Step back from one campaign to all of them. False if they are on the paper already. */
export function backToCampaigns() {
  if (overview) return false;
  const from = story();
  showCampaigns(); $(`story-${from}`).focus();
  return true;
}
/** The one campaign on the paper after a mission. */
export function openCampaign(status = '') { overview = false; showCampaign(status); }
/** What the keyboard stands on when you come to the table. */
export function focusCampaign() {
  if (overview) $(`story-${story()}`).focus();
  else if ($<HTMLButtonElement>('campaign-go').disabled) document.querySelector<HTMLElement>('#front-threats button')?.focus();
  else $('campaign-go').focus();
}
function showOverview() {
  $('campaign-pilot').textContent = log.current ? `Pilot: ${log.current.name}` : 'You need a pilot, so that your progress can be saved.';
  for (const k of STORIES) $(`story-${k}`).replaceChildren(el('b', WORDS[k].name), el('small', WORDS[k].sub), el('small', progress(k), 'far'));
  act.post({ name: 'DAY', jets: CAMPAIGN.jets, of: CAMPAIGN.jets, meter: 100, sheets: [] });
  // Whatever region is loaded lies on the table, so that nothing has to load before a choice.
  lay('overview', '', region.id, () => onTable(() => drawFront($<HTMLCanvasElement>('front-map'), [], [])));
}

let confirming = false;
export const leaveCampaign = () => { confirming = false; };
/** Another pilot starts with their own campaign on the screen. */
export const forgetCampaign = () => { shown = null; overview = true; };
function showCampaign(status = '') {
  const p = log.current, id = story(), w = WORDS[id], c = log.campaign(id), s = c && stateOf(c);
  $('campaign-status').textContent = status || log.problem;
  $('campaign-all').hidden = $('campaign-home').hidden = !overview;
  $('campaign-sub').hidden = $('campaign-go').hidden = $('campaign-others').hidden = overview;
  if (overview) {
    for (const k of ['campaign-front', 'campaign-plain', 'campaign-restart', 'campaign-keep']) $(k).hidden = true;
    showOverview();
    return;
  }
  $('campaign-sub').textContent = c ? `${w.name}. ${p!.name}, ${LEVELS[c.level].name}` : `${w.name}. ${w.sub}`;
  $('campaign-steps').hidden = $('campaign-facts').hidden = !c;
  $('campaign-restart').hidden = !c || !c.outcomes.length || !!s!.over;
  $('campaign-restart').textContent = confirming ? 'Yes, give up this campaign' : 'Start over';
  $('campaign-keep').hidden = !confirming;
  $('campaign-go').textContent = !p ? 'Choose a pilot' : !c ? 'Start the campaign' : s!.over ? 'Start a new campaign' : 'Go to the briefing';
  const home = id === 'border' ? 'border' : id === 'valley' ? 'carpathians' : id === 'north' ? 'lofoten' : 'gotland';
  const all = Math.max(lengthOf(id), c?.outcomes.length ?? 0, s?.next?.number ?? 0), map = !!c && hasMap(c) && !s!.over;
  act.post({ name: id === 'island' ? 'MISSION' : 'DAY', jets: s?.jets ?? CAMPAIGN.jets, of: CAMPAIGN.jets, meter: s?.station ?? (id === 'border' ? Math.round(STRIP.first / STRIP.steps * 100) : 100), sheets: Array.from({ length: all }, (_, i): Sheet => { const o = c?.outcomes[i]; return o ? o.goal ? 'done' : 'lost' : s && !s.over && i === c!.outcomes.length ? 'now' : 'later'; }) });
  if (!map) {
    const next = c && s?.next && !hasMap(c) ? campaignTask() : null;
    if (next) lay(c!.id, `mission ${s!.next!.number}`, placeOf(next), () => act.preview(next));
    else lay(id, `before ${(s as Strip | undefined)?.front ?? ''}`, home, () => onTable(() => drawFront($<HTMLCanvasElement>('front-map'), [], [], id === 'border' ? stripOf((s as Strip | undefined)?.front ?? STRIP.first) : undefined)));
  }
  $('campaign-front').hidden = !map;
  $('campaign-plain').hidden = map;
  $<HTMLButtonElement>('campaign-go').disabled = false;
  if (map) { showFront(c!.id, dayOf(c!)); $('front-diary').hidden = !c!.outcomes.length; $('front-diary').querySelector('ol')!.replaceChildren(...diary(c!).map(d => el('li', `${d.title}: ${d.text}`))); return; }
  const text = (title: string, story: string, notes: string[] = []) => {
    $('campaign-title').textContent = title;
    $('campaign-story').textContent = story;
    $('campaign-notes').replaceChildren(...notes.map(n => el('li', n)));
  };
  if (!c || !s) {
    text(w.title, w.text, id === 'border' ? [
      'Every day shows more tasks than you can fly. You take one, Two can take another, and the rest happens without you.',
      `Each advance frees ${STRIP.step} km, and then the troops need a day of rest. Glide bombs that nobody stops push them back every second evening.`,
      'Raids pay off later: without their depot no glide bombs fall, without their command post no helicopters come, and bombers that burn on the ground stay gone.',
      `A cut bridge halves their supplies for ${STRIP.cut} days. A pilot who comes home gives everybody new courage.`,
      `You have ${CAMPAIGN.jets} jets. After a crash you fly Two's, and Two waits two days for a new one. The third crash ends the campaign.`,
      'Leaving a mission before it ends costs nothing.',
      p ? `The campaign keeps the level you start with: ${LEVELS[p.level].name}.` : 'You need a pilot, so that your progress can be saved.',
    ] : id === 'north' ? [
      'Every day shows more tasks than you can fly. You take one, Two can take another, and the rest happens without you. The tasks are spread over Lofoten, Lapland and Gotland.',
      `When no landing is left, from day ${NORTH.night} on, the long night comes. Win it and the campaign is won. After day ${NORTH.days} a second fleet arrives and it is lost.`,
      'What you do before that night counts in it: every bomber you stop is one less, and only with a clear sky over Lapland can both Finnish F-35s come.',
      `You have ${CAMPAIGN.jets} jets. After a crash you fly Two's, and Two waits two days for a new one. The third crash ends the campaign.`,
      'Leaving a mission before it ends costs nothing.',
      p ? `The campaign keeps the level you start with: ${LEVELS[p.level].name}.` : 'You need a pilot, so that your progress can be saved.',
    ] : id === 'valley' ? [
      'Every day shows more threats than you can meet. You fly against one, Two can take another, and the rest happens without you.',
      'Weapons are limited. New ones are delivered each evening, unless enemy fighters watch your airfield. From their second evening, they also bomb the power station.',
      `You have ${CAMPAIGN.jets} jets. After a crash you fly Two's, and Two waits two days for a new one. The repair crew searches for you that night, so the power station is not repaired. The third crash ends the campaign.`,
      'Leaving a mission before it ends costs nothing.',
      p ? `The campaign keeps the level you start with: ${LEVELS[p.level].name}.` : 'You need a pilot, so that your progress can be saved.',
    ] : [
      `Each mission changes the next ones: ${w.change}.`,
      `You have ${CAMPAIGN.jets} jets. A crash costs one, and the campaign goes on.`,
      'A lost mission is not flown again. Leaving a mission before it ends costs nothing.',
      p ? `The campaign keeps the level you start with: ${LEVELS[p.level].name}.` : 'You need a pilot, so that your progress can be saved.',
    ]);
    return;
  }
  if (hasMap(c)) $('campaign-steps').replaceChildren(...diary(c).map(d => { const li = el('li', '', d.done ? 'done' : 'lost'); li.append(el('b', d.title), el('span', d.text)); return li; }));
  const n = c.outcomes.length, last = Math.max(lengthOf(id), n, s.next?.number ?? 0);
  if (!hasMap(c)) $('campaign-steps').replaceChildren(...Array.from({ length: last }, (_, i) => {
    const o = c.outcomes[i], now = !o && i === n && !s.over, li = el('li', '', o ? o.goal ? 'done' : 'lost' : now ? 'now' : 'later');
    if (now) li.setAttribute('aria-current', 'step');
    li.append(el('b', titleOf(i + 1, id)), el('span', `${briefing({ kind: kindOf(i + 1, id), level: c.level }).title}: ${o ? `${o.goal ? 'done' : 'lost'}${o.crashed ? ', jet lost' : ''}` : now ? 'next' : s.over ? 'not flown' : 'to come'}`));
    return li;
  }));
  const facts: [string, string][] = [[w.meter, id === 'border' ? freed(s as Strip) : `${s.station}%`], ['Jets', `${s.jets} of ${CAMPAIGN.jets}`]];
  if (n >= w.quick && !s.over) facts.push(['Ground crew', s.start ? `${clock(Math.abs(s.start))} ${s.start > 0 ? 'quicker' : 'slower'} than usual` : 'As usual']);
  if (n) facts.push(['Average score', String(s.average)]);
  $('campaign-facts').replaceChildren(...facts.flatMap(([k, v]) => [el('dt', k), el('dd', v)]));
  if (s.next) text(`Mission ${s.next.number}: ${s.next.setup.title}`, s.next.setup.story, s.next.setup.notes);
  else { const e = ending(c); text(e.title, e.text); }
}

/** Where a raid comes from: the first drone of each group, or on a low raid only the circles in which it was heard. */
const raidSpots = (t: Valley['threats'][number], level: Task['level']): { x: number; z: number; reach?: number }[] => t.kind === 'low'
  ? new LowRaid(t.step.seed, undefined, level, false, t.step.setup).circles.map(o => ({ x: o.pos.x, z: o.pos.z, reach: o.reach }))
  : new Raid(t.step.seed, undefined, level, t.step.setup.drones).leaders.map(d => d.pos);
let act: Actions;
/** What lies on the table, and the terrain asked for last. */
let laid = '', asked = '', loads = 0, /** Which load is under way, or 0. */ loading = 0;
interface Tag { name: string; title: string; ridge: boolean; pressed: boolean; two: boolean; pick(): void }
/** The names over the table. */
export const frontPins = new Signs($('campaign'), $('front-pins'), $('campaign-paper'));
/** Put a situation on the table, unless it lies there already, and its names over it. The last ones can be chosen. The table needs the terrain of its region; everything on the paper works without it. */
function lay(id: string, what: string, where: Region['id'], draw: () => Table, tags: Tag[] = []) {
  const key = `${id} ${what} ${where}`;
  if (region.id !== where) {
    laid = ''; act.lay(null, $<HTMLCanvasElement>('front-map')); frontPins.show([]);
    const say = (failed: boolean) => { $('campaign-status').textContent ||= failed ? 'The map could not be loaded. You can still choose on the paper.' : 'Loading the map...'; };
    if (asked === where) { say(!loading); return; }
    asked = where; say(false);
    const turn = loading = ++loads;
    void act.ground(where).then(ok => {
      // Another map was asked for since, or none is needed any more.
      if (turn !== loads) return;
      loading = 0;
      if ($('campaign').hidden) { asked = ''; return; }
      if (ok) asked = '';
      showCampaign();
    });
    return;
  }
  asked = ''; loading = 0; loads++;
  const canvas = $<HTMLCanvasElement>('front-map');
  if (laid !== key) { names = act.lay(draw(), canvas); laid = key; }
  frontPins.show(names.map((n, i) => {
    const t = tags[i - names.length + tags.length];
    if (!t) { const e = el('span', n.text, 'sign'); e.style.color = n.color; return e; }
    const b = Object.assign(el('button', t.name, `sign${t.two ? ' two' : ''}${t.ridge ? ' ridge' : ''}`), { type: 'button', title: t.title, onclick: t.pick, tabIndex: -1 });
    b.style.color = n.color; b.setAttribute('aria-pressed', String(t.pressed));
    return b;
  }));
}
let names: { text: string; color: string }[] = [];
/** A launch site behind a ridge, with a hidden valley leading in. */
const behindRidge = (t: Valley['threats'][number]) => t.place !== undefined && !!SITES[t.place].lane;
/** Where a threat is on the map. */
function spotOf(t: Valley['threats'][number], level: Task['level'], fighters?: Valley['threats'][number]): { x: number; z: number } {
  if (t.place !== undefined) return { x: SITES[t.place].main[0], z: SITES[t.place].main[1] };
  if (t.kind === 'raid' || t.kind === 'low') {
    // Name the group that is furthest from the fighters, so the two labels do not cover each other.
    const from = fighters ? spotOf(fighters, level) : { x: 0, z: 0 }, far = (p: { x: number; z: number }) => Math.hypot(p.x - from.x, p.z - from.z);
    return raidSpots(t, level).sort((a, b) => far(b) - far(a))[0];
  }
  const p = new Duel(t.step.seed, undefined, level).fighters[0].pos, k = 30000 / DUEL.start;
  return { x: p.x * k, z: p.z * k };
}
const freed = (v: Strip) => `${kilometres(v.front)} of ${kilometres(STRIP.steps)} km`;
const stripOf = (front: number) => ({ now: frontLine(front), far: frontLine(STRIP.steps), near: frontLine(0) });
/** Where a task near the border is, as far as anybody knows this morning. */
function placeNear(t: Valley['threats'][number], level: Task['level']): { x: number; z: number } {
  if (t.kind === 'advance') { const [x, z] = LANES[t.step.setup.site ?? 0].at; return { x, z }; }
  const m = new Sortie({ kind: t.kind, seed: t.step.seed, level, setup: t.step.setup }, { rails: [...PRESETS[t.kind]![0].rails], pod: false }).mission;
  if (m instanceof GlideHunt) { const g = m.goal, p = m.bombers[0].pos, k = 52000 / Math.hypot(p.x - g.x, p.z - g.z); return { x: g.x + (p.x - g.x) * k, z: g.z + (p.z - g.z) * k }; }
  const all = m instanceof Bridge ? [m.bridge] : m instanceof Rescue ? [{ pos: m.pilot }] : m instanceof Hornets ? m.up : m instanceof BorderRaid ? m.targets.filter(q => !q.radar && q.what !== 'gun') : [];
  return { x: all.reduce((n, q) => n + q.pos.x, 0) / all.length, z: all.reduce((n, q) => n + q.pos.z, 0) / all.length };
}
/** Where a task in the north is, in its own region. */
function placeNorth(t: Valley['threats'][number], level: Task['level']): { x: number; z: number } {
  const m = new Sortie({ kind: t.kind, seed: t.step.seed, level, setup: t.step.setup }, { rails: [...PRESETS[t.kind]![0].rails], pod: false }).mission;
  const p = m instanceof Beachhead ? m.targets[0].pos : m instanceof Heavies ? m.bears[0].pos : m instanceof BearHunt ? m.bear.pos : m instanceof Escort ? m.point : m instanceof Duel ? m.fighters[0].pos : m instanceof Strike ? m.sites[0].pos : m instanceof Column ? m.vehicles[0].pos : { x: 0, z: 0 };
  // What comes from far away is shown at the edge, where it will be first.
  const k = Math.min(1, 45000 / (Math.hypot(p.x, p.z) || 1));
  return { x: p.x * k, z: p.z * k };
}
const COMES: Record<string, string> = { geese: 'GROUP', bear: 'GROUP', night: 'GROUP', road: 'GROUP', fighters: 'FIGHTER' };
/** The facts beside the map of the north. */
function northFacts(v: North): [string, string][] {
  const left = (n: number) => n ? String(n) : 'none', at = [v.islands ? `${v.islands} in Lofoten` : '', v.gotland ? `${v.gotland} on Gotland` : ''].filter(Boolean).join(', ');
  return [['Landings', at || 'None left'], ['Airfields', `${v.station}%`], ['Jets', `${v.jets} of ${CAMPAIGN.jets}. F-35s: Norwegian ${left(v.falk)}, Finnish ${left(v.haukka)}. Swedish Gripens: ${left(v.korp)}`],
    ['The other side', `${v.bombers} bomber${v.bombers === 1 ? '' : 's'}${v.lapland ? '. Their fighters control Lapland' : ''}`],
    ['Weapons', describeStock(v.stock) || 'Only plain bombs and the cannon'], ['Tonight', v.day === NORTH.days ? 'The last night' : describeStock(northDelivery(v.day))]];
}
/** The facts beside the map of the border. */
function stripFacts(v: Strip): [string, string][] {
  const left = (n: number) => n ? String(n) : 'none', soon = [v.quiet ? `No glide bombs for ${v.quiet === 1 ? 'one evening' : `${v.quiet} evenings`}` : '', v.short ? 'few air defence missiles' : '', v.deaf ? 'nobody directs them' : '', v.cut ? 'only half of their supplies gets over the river' : ''].filter(Boolean).join(', ');
  return [['Freed', `${freed(v)}. ${v.rest ? `The troops rest ${v.rest === 1 ? 'today' : `${v.rest} days`}` : 'The troops are ready'}${v.shaken ? ', but the glide bombs have shaken them' : ''}${v.trust ? '. They stand firm: nobody is left behind' : ''}`],
    ['Jets', `${v.jets} of ${CAMPAIGN.jets}. MiG-29s: ${left(v.migs)}. F-16s: ${left(v.vipers)}`],
    ['The other side', `${v.bombers} bomber${v.bombers === 1 ? '' : 's'}${soon ? `. ${soon[0].toUpperCase()}${soon.slice(1)}` : ''}`],
    ['Weapons', describeStock(v.stock) || 'Only plain bombs and the cannon'], ['Tonight', v.day === STRIP.days ? 'The last night' : describeStock(stripDelivery(v.day))]];
}
function showFront(id: string, v: Valley) {
  const o = plans(id, v), c = log.campaign(story())!, near = story() === 'border' ? v as Strip : null, north = story() === 'north' ? v as North : null, chosen = v.threats.find(t => t.id === o.fly), refresh = () => { showCampaign(); };
  if (o.two === o.fly) o.two = 'with';
  const pick = (t: string) => { o.fly = t; refresh(); };
  $('front-day').textContent = `Day ${v.day} of ${near ? STRIP.days : north ? NORTH.days : VALLEY.days}`;
  $('front-goal').textContent = v.day === 1 ? north ? `Drive out every landing before a second fleet comes after day ${NORTH.days}. You cannot be everywhere.` : near ? 'Free the strip up to the border before the mud comes after day 10. You cannot be everywhere.' : 'Keep the power station running until new air defences arrive after day 7. You cannot be everywhere.' : 'Since yesterday:';
  $('front-news').replaceChildren(...v.news.map(t => el('li', t)));
  $('front-facts').replaceChildren(...(north ? northFacts(north) : near ? stripFacts(near) : [['Power station', `${v.station}%`], ['Jets', `${v.jets} of ${CAMPAIGN.jets}. ${v.jets === 1 ? 'The last one: lose it and the valley is lost' : 'After a crash, your wingman waits two days and the power station is not repaired that night'}`], ['Weapons', describeStock(v.stock) || 'Only plain bombs and the cannon'],
    ['Tonight', v.day === VALLEY.days ? 'The last night' : `${v.fighters ? 'Only if the fighters are gone: ' : ''}${describeStock(deliveryOn(v.day))}`]] as [string, string][]).flatMap(([k, t]) => [el('dt', k), el('dd', t)]));
  $('front-threats').classList.toggle('many', v.threats.length > 3);
  $('front-threats').replaceChildren(...v.threats.map(t => {
    const b = Object.assign(el('button', t.title, 'quiet'), { type: 'button', id: `fly-${t.id}`, onclick: () => { pick(t.id); $(`fly-${t.id}`).focus(); } });
    b.setAttribute('aria-pressed', String(t.id === o.fly));
    b.append(el('small', `${t.left[0].toUpperCase()}${t.left.slice(1)}${behindRidge(t) ? '. Behind a ridge' : ''}`));
    return b;
  }));
  const others = v.threats.filter(t => t.id !== o.fly), short = (t: Valley['threats'][number]) => t.name;
  $('front-two').replaceChildren(...[{ id: 'with', name: v.two ? 'Fly with you' : v.waiting ? 'No jet yet' : 'In repair', why: '' }, ...others.map(t => ({ id: t.id, name: short(t), why: twoCannot(v, t.id) })).filter(x => !x.why)].map(x => {
    const b = Object.assign(el('button', x.name, 'quiet') as HTMLButtonElement, { type: 'button', id: `two-${x.id}`, disabled: !v.two, onclick: () => { o.two = x.id; refresh(); $(`two-${x.id}`).focus(); } });
    b.setAttribute('aria-pressed', String(x.id === o.two && v.two));
    return b;
  }));
  const no = others.map(t => twoCannot(v, t.id)).find(Boolean), task = v.threats.find(t => t.id === o.two);
  $('front-hint').textContent = !v.two ? `${v.waiting ? 'Two is waiting for a new jet' : 'Two\'s jet is being repaired today'}, so you fly alone.` : task ? `${task.two}. You fly alone, and Two stays with you tomorrow. If Two is shot down, a new jet takes two days.` : no ? `${no}.` : 'Two protects you and brings two missiles, or can take a task alone.';
  const go = $<HTMLButtonElement>('campaign-go');
  go.disabled = !chosen;
  go.textContent = chosen ? 'Go to the briefing' : 'Choose where you fly';

  if (near) {
    lay(id, `${v.day} ${near.front} ${v.threats.map(t => t.id).join()}`, 'border', () => onTable(() => drawFront($<HTMLCanvasElement>('front-map'), v.threats.map(t => ({ ...placeNear(t, c.level), name: t.name, color: '#ffb84d', flies: t.kind === 'glide' ? 'GROUP' : undefined })), [], stripOf(near.front))),
      v.threats.map(t => ({ name: t.name, title: t.title, ridge: false, pressed: t.id === o.fly, two: t.id === o.two, pick: () => pick(t.id) })));
    return;
  }
  if (north) {
    // The table shows one region at a time: the one you have chosen. The list has them all.
    const where = placeOf((chosen ?? v.threats[0]).step), here = v.threats.filter(t => placeOf(t.step) === where);
    lay(id, `${v.day} ${here.map(t => t.id).join()}`, where, () => onTable(() => drawFront($<HTMLCanvasElement>('front-map'), here.map(t => ({ ...placeNorth(t, c.level), name: t.name, color: '#ffb84d', flies: COMES[t.id] })), [])),
      here.map(t => ({ name: t.name, title: t.title, ridge: false, pressed: t.id === o.fly, two: t.id === o.two, pick: () => pick(t.id) })));
    return;
  }
  const fighters = v.threats.find(t => t.kind === 'duel');
  // The same choice is in the list, so the keyboard need not visit both.
  lay(id, `${v.day} ${v.threats.map(t => t.id).join()}`, 'carpathians', () => onTable(() => drawFront($<HTMLCanvasElement>('front-map'),
    v.threats.map(t => ({ ...spotOf(t, c.level, fighters), name: t.name, color: '#ffb84d', piece: t.place !== undefined ? 'launcher' as const : undefined, flies: t.kind === 'duel' ? 'FIGHTER' : undefined })), raidSpots(v.threats[0], c.level))),
  v.threats.map(t => ({ name: t.name, title: `${t.title}${behindRidge(t) ? ', behind a ridge: a hidden valley leads in' : ''}`, ridge: behindRidge(t), pressed: t.id === o.fly, two: t.id === o.two, pick: () => pick(t.id) })));
}
interface Actions {
  /** Load a region's terrain. */
  ground(where: Region['id']): Promise<boolean>;
  /** Put this on the table in the operations room, or clear it. Gives the names on it. */
  lay(t: Table | null, paint: HTMLCanvasElement): { text: string; color: string }[];
  /** The table of a mission's own briefing. */
  preview(task: Task): Table;
  /** The wall behind the table. */
  post(s: Standing): void;
  /** Get a pilot, and come back to the campaign that `pick` puts on the paper. */
  pilots(pick: () => void): void; fly(task: Task): void;
}
export function setUpCampaign(actions: Actions) {
  act = actions;
  for (const k of STORIES) {
    const b = Object.assign(el('button', '', 'quiet'), { id: `story-${k}`, type: 'button', onclick: () => { shown = k; confirming = false; openCampaign(); $('campaign-paper').querySelector('.sheet')!.scrollTop = 0; focusCampaign(); } });
    $('campaign-stories').append(b);
  }
  $('campaign-others').onclick = () => { backToCampaigns(); };
  $('campaign-go').onclick = () => {
    const c = log.campaign(story());
    if (!log.current) { const k = story(); act.pilots(() => { shown = k; }); return; }
    if (!c || stateOf(c).over) { log.startCampaign(story()); confirming = false; showCampaign(); focusCampaign(); return; }
    const task = campaignTask();
    // Come back to this campaign afterwards, also when that was its last mission.
    if (task) { shown = story(); act.fly(task); }
  };
  $('campaign-restart').onclick = () => {
    if (!confirming) { confirming = true; showCampaign(); $('campaign-keep').focus(); return; }
    confirming = false;
    log.startCampaign(story());
    showCampaign();
    focusCampaign();
  };
  $('campaign-keep').onclick = () => { confirming = false; showCampaign(); $('campaign-restart').focus(); };
}
