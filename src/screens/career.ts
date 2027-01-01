import { LEVELS, type Level, isLevel } from '../sim/levels';
import type { Kind } from '../sim/loadout';
import type { Region as Area } from '../sim/terrain';
import { COURSES, type CourseId } from '../sim/lesson';
import { DRILLS, DRILL_IDS, type DrillId } from '../sim/range';
import { PilotLog, best, totals } from '../sim/pilots';
import { type Sky, SKY_NAMES, nextSky } from '../sim/skies';
import { briefing, clock } from '../sim/sortie';
import { forgetCampaign } from './campaign';
import { PLACES, type Place } from './europe';
import { Signs } from './signs';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
const button = (text: string, onclick: () => void, className = '') => Object.assign(el('button', text, className), { type: 'button', onclick });

function storage() { try { return localStorage; } catch { return null; } }
export const log = new PilotLog(storage());
export const currentLevel = (): Level => log.current?.level ?? 'pilot';
const title = (kind: Kind, place?: Region) => briefing({ kind, place, level: 'pilot' }).title;

const MISSIONS: Partial<Record<Place['id'], Kind[]>> = { lofoten: ['intercept', 'escorts', 'bear', 'geese', 'northwester', 'shadow', 'corridor', 'four'], carpathians: ['raid', 'low', 'duel', 'strike', 'radars'], gotland: ['ships', 'boats', 'column', 'sub', 'transport', 'owl'], baltic: ['intercept', 'escorts', 'silent'], lapland: ['intercept', 'duel', 'defector', 'road', 'night'], odesa: ['raid', 'low', 'boats', 'duel', 'bombers'], border: ['depot', 'train', 'ghost', 'command', 'airfield', 'glide', 'advance', 'bridge', 'rescue', 'hornets', 'rooks'] };
type Region = Area['id'];
interface Actions { mission(kind: Kind, where: Region): void }
/** Where and under which sky free flights go, remembered until the page is closed. They start over Gotland, like the lessons. */
export let freeSky: Sky = 'evening';
let freePlace: Region = 'gotland';
const FREE = [['runway', 'From the runway'], ['air', 'In the air'], ['fog', 'Landing in fog']] as const;
export type FreeStart = typeof FREE[number][0];
let act: Actions;
let place: Place = PLACES[0];
export const chosenPlace = () => place.id;
/** The names on the map of Europe. */
export const regionPins = new Signs($('europe'), $('europe-pins'), $('europe-paper'));

/** The map of Europe on the wall of the operations room: choose a region there, and a flight on the paper. */
export function showEurope(status = '') {
  $('europe-status').textContent = status || log.problem;
  paintPlace();
}
/** The labels in the ready room. New players are sent to the simulator first. */
export function showLobby(status = '') {
  $('lobby-status').textContent = status || log.problem;
  $('lobby-pilot').textContent = log.current ? `Pilot: ${log.current.name}` : log.pilots.length ? 'Choose a pilot' : 'Register a pilot';
  $('lobby-training').textContent = untrained() ? 'New here? Start here' : 'Training and practice';
  $('to-training').classList.toggle('call', untrained());
}

/** Topics learnt so far, kept in the browser. */
const TOPICS = ['flying', 'weapons', 'defence', 'displays'] as const satisfies CourseId[];
export function learnt(): string[] {
  try { const v: unknown = JSON.parse(localStorage.getItem('lessons') ?? '[]'); return Array.isArray(v) ? v.filter(x => typeof x === 'string') : []; } catch { return []; }
}
export function trained(course: CourseId) {
  try { localStorage.setItem('lessons', JSON.stringify([...new Set([...learnt(), ...(course === 'full' ? TOPICS : [course])])])); } catch { /* storage is optional */ }
}
/** Lessons done on another device count here too. */
export function learn(more: string[]) {
  try { localStorage.setItem('lessons', JSON.stringify([...new Set([...learnt(), ...more.filter(l => (TOPICS as string[]).includes(l))])])); } catch { /* storage is optional */ }
}
/** Offer the training prominently until some of it has been flown, or the pilot clearly does not need it. */
export function untrained() {
  let before = false;
  try { before = localStorage.getItem('trained') === 'yes'; } catch { /* storage is optional */ }
  return !before && !learnt().length && !log.current?.results.some(r => r.success);
}
export function setUpSchool(start: (course: CourseId) => void, practise: (drill: DrillId) => void, free: (where: Region, how: FreeStart) => void) {
  $('range-drills').replaceChildren(...DRILL_IDS.map(id => {
    const li = el('li'), b = button(DRILLS[id].name, () => practise(id));
    b.id = `range-${id}`;
    li.append(b, el('span', DRILLS[id].text));
    return li;
  }));
  $('school-topics').replaceChildren(...[...TOPICS, 'full' as const].map(id => {
    const li = el('li'), b = button(COURSES[id].name, () => start(id), id === 'full' ? 'quiet' : '');
    b.id = `school-${id}`;
    li.append(b, el('span', COURSES[id].text));
    return li;
  }));
  const choice = (id: string, text: () => string, next: () => void) => { const b = button(text(), () => { next(); b.textContent = text(); }); b.id = id; return b; };
  const lands = PLACES.filter(p => p.built);
  $('school-free').replaceChildren(
    ...FREE.map(([how, text]) => { const b = button(text, () => free(freePlace, how)); b.id = how; return b; }),
    choice('free-place', () => `Over: ${PLACES.find(p => p.id === freePlace)!.name}`, () => { freePlace = lands[(lands.findIndex(p => p.id === freePlace) + 1) % lands.length].id; }),
    choice('free-sky', () => `Sky: ${SKY_NAMES[freeSky]}`, () => { freeSky = nextSky(freeSky); }));
}
/** The menu on the screen of the simulator: four topics in any order or all of them in one flight, the practice range, and free flight. */
export function showSchool(status = '') {
  const done = learnt();
  for (const id of TOPICS) $(`school-${id}`).textContent = COURSES[id].name + (done.includes(id) ? ' (done)' : '');
  $('school-status').textContent = status;
}
export function choosePlace(id: Place['id']) { place = PLACES.find(p => p.id === id)!; paintPlace(); }
function paintPlace() {
  for (const p of PLACES) $(`pin-${p.id}`).setAttribute('aria-pressed', String(p === place));
  $('place-name').textContent = place.name;
  $('place-text').textContent = place.text;
  const id = place.id;
  $('place-missions').replaceChildren(...(MISSIONS[id] ?? []).map(kind => {
    const top = best(log.current, kind, id as Region), li = el('li'), b = button(title(kind, id as Region), () => act.mission(kind, id as Region));
    b.id = kind;
    li.append(b, el('span', top ? `Best: ${top.score}, ${top.grade}` : 'Not completed yet'));
    return li;
  }));
  $('place-missions-title').hidden = !place.built;
  $('place-later').hidden = place.built;
}

let confirming = false;
export function showPilots(error = '') {
  const p = log.current;
  $('pilots-problem').textContent = log.problem;
  $('pilot-error').textContent = error;
  $('pilot-list').replaceChildren(...log.pilots.map(q => {
    const li = el('li'), b = button(q.name, () => { log.choose(q.id); forgetCampaign(); confirming = false; showPilots(); focusPilot(q.id); }, 'quiet');
    b.dataset.id = q.id;
    b.setAttribute('aria-pressed', String(q === p));
    b.append(el('small', `${LEVELS[q.level].name}, ${q.results.length} flown`));
    li.append(b);
    return li;
  }));
  if (!log.pilots.length) $('pilot-list').append(el('li', 'No pilots yet. Add one below.', 'sub'));
  $('pilot-card').hidden = !p;
  $('pilots-go').textContent = p ? 'Go to the map' : 'Fly without saving';
  $('pilot-guest').hidden = !p;
  if (!p) return;
  $('pilot-name').textContent = p.name;
  $<HTMLSelectElement>('pilot-level').value = p.level;
  $('pilot-level-text').textContent = LEVELS[p.level].text;
  const t = totals(p);
  $('pilot-totals').replaceChildren(...([['Missions flown', t.flown], ['Completed', t.completed], ['Average score', t.completed ? t.average : 'None yet'], ['Drones shot down', t.drones], ['Fighters shot down', t.fighters], ['Ground targets destroyed', t.ground], ['Ships sunk', t.ships], ['Drone boats stopped', t.boats], ['Submarines forced up', t.subs], ['Time in the air', `${t.minutes} min`]] as const)
    .flatMap(([k, v]) => [el('dt', k), el('dd', String(v))]));
  $('pilot-empty').hidden = p.results.length > 0;
  $('pilot-table').hidden = !p.results.length;
  $('pilot-results').replaceChildren(...[...p.results].reverse().map(r => {
    const tr = el('tr', '', r.success ? '' : 'lost'), day = new Date(r.date), what = el('td', `${title(r.kind, r.place)}${r.campaign ? ' (campaign)' : ''}`);
    if (r.note) what.append(el('small', r.note));
    tr.append(el('td', Number.isNaN(day.getTime()) ? '' : day.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })), what, el('td', LEVELS[r.level].name), el('td', clock(r.seconds)), el('td', r.success ? String(r.score) : 'Lost'));
    return tr;
  }));
  $('pilot-remove').textContent = confirming ? `Remove ${p.name}, ${p.results.length} results${['', ' and the campaign', ' and both campaigns', ' and all three campaigns', ' and all four campaigns'][[p.campaign, p.island, p.border, p.north].filter(Boolean).length]} for good` : 'Remove pilot';
  $('pilot-keep').hidden = !confirming;
}
const focusPilot = (id: string) => document.querySelector<HTMLElement>(`#pilot-list [data-id="${id}"]`)?.focus();

export function setUpCareer(actions: Actions) {
  act = actions;
  regionPins.show(PLACES.map(p => {
    const b = button(p.name, () => choosePlace(p.id), 'pin');
    b.id = `pin-${p.id}`;
    b.classList.toggle('later', !p.built);
    b.classList.toggle('left', !!p.left);
    return b;
  }));
  for (const id of ['pilot-level', 'new-level']) $(id).append(...Object.entries(LEVELS).map(([k, l]) => new Option(l.name, k)));
  $<HTMLSelectElement>('new-level').value = 'pilot';
  $('pilot-level').onchange = () => { const v = $<HTMLSelectElement>('pilot-level').value; if (isLevel(v)) log.setLevel(v); showPilots(); };
  $('pilot-new').onsubmit = e => {
    e.preventDefault();
    const name = $<HTMLInputElement>('new-name'), level = $<HTMLSelectElement>('new-level').value, why = log.create(name.value, isLevel(level) ? level : 'pilot');
    if (!why) forgetCampaign();
    confirming = false;
    showPilots(why);
    if (why) name.focus(); else { name.value = ''; $('pilots-go').focus(); }
  };
  $('pilot-remove').onclick = () => {
    if (!confirming) { confirming = true; showPilots(); $('pilot-keep').focus(); return; }
    confirming = false;
    if (log.current) log.remove(log.current.id);
    showPilots();
    $('new-name').focus();
  };
  $('pilot-keep').onclick = () => { confirming = false; showPilots(); $('pilot-remove').focus(); };
}
/** Who the lockers belong to, and which one is yours. */
export const lockers = () => ({ owners: log.pilots.map(p => ({ name: p.name, done: totals(p).completed })), mine: log.pilots.findIndex(p => p === log.current) });
/** Leaving the screen cancels a half-finished removal. */
export const leavePilots = () => { confirming = false; };
