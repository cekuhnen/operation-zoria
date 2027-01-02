import { Duel } from '../sim/duel';
import { Defection } from '../sim/defection';
import { OWL, Owl } from '../sim/owl';
import { Escort } from '../sim/escort';
import { BEAR, BearHunt } from '../sim/bearHunt';
import { STRIKE, Strike } from '../sim/strike';
import { SubHunt } from '../sim/hunt';
import { CABLE, SilentShip } from '../sim/silent';
import { Boats } from '../sim/boats';
import { Column } from '../sim/column';
import { RadarHunt } from '../sim/radarHunt';
import { Corridor } from '../sim/corridor';
import { Four } from '../sim/four';
import { ROADS, RoadBase } from '../sim/roadBase';
import { BorderRaid } from '../sim/border';
import { Depot, HIDDEN } from '../sim/depot';
import { Ghost } from '../sim/ghost';
import { Airfield } from '../sim/airfield';
import { GLIDE, GlideHunt } from '../sim/glideHunt';
import { Rooks } from '../sim/rooks';
import { Shadow } from '../sim/shadow';
import { POST, STATIONS, WATCH, WATCHED, bandOf } from '../sim/fjords';
import { GEESE } from '../sim/geese';
import { Heavies } from '../sim/heavies';
import { Northwester } from '../sim/northwester';
import { LongNight, NIGHT } from '../sim/longNight';
import { ADVANCE, Advance } from '../sim/advance';
import { Bridge } from '../sim/bridge';
import { Hornets } from '../sim/hornets';
import { RESCUE, Rescue } from '../sim/rescue';
import { Command } from '../sim/command';
import { KINDS, type Kind, type Loadout, LOAD_TIME, PRESETS, RAILS, STORES, type Store, choices, inWords, isArmed, loadout, standardLoad, wingLoad } from '../sim/loadout';
import { said } from '../input/wording';
import { SKY_NAMES } from '../sim/skies';
import { OUTLINES, POD } from '../render/forms';
import { Raid } from '../sim/raid';
import { LowRaid } from '../sim/lowRaid';
import { type Report, Sortie, type Task, briefing, clock, crewTime, crews, timeLeft } from '../sim/sortie';
import { STATION } from '../sim/terrain';
import { fuelFlow } from '../sim/flight';
import { burden, hardest, heft, weigh } from '../sim/burden';
import { TANK, kilos, startFuel } from '../sim/fuel';
import { withinStock } from '../sim/valley';
import { POD_AT } from '../render/bay';
import { chiefSays } from './chief';
import { paint, paired } from './friend';
import { Signs } from './signs';
import { type Table, onTable, trackNames, drawHeard, drawGlide, drawJoint, drawPlan, drawRaid, drawStretch, drawTargets, drawTracks, drawAdvance, drawFlanks, drawPost, drawPosts, drawWays } from './map';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const el = (tag: string, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });

/** Loads are remembered per mission until the page is closed. */
const loads = Object.fromEntries(KINDS.map(k => [k, standardLoad(k)])) as Record<Kind, Loadout>;
/** In a campaign with limited stocks, only what the store can supply. */
export const chosenLoad = (task: Pick<Task, 'kind' | 'setup'>) => withinStock(loads[task.kind], task.setup?.arms);

/** Fly with a wingman? Remembered until the page is closed. */
let wingman = true;
export const withWing = (task: Task) => (wingman || !!task.step?.orders) && task.setup?.wing !== false;

export function showBriefing(task: Task) {
  const b = briefing(task), m = new Sortie(task, loadout(0)).mission;
  $('brief-sky').textContent = `Sky: ${SKY_NAMES[task.sky ?? 'evening']}`;
  $('brief-title').textContent = b.title;
  paint();
  $('brief-place').textContent = b.place;
  $('brief-situation').textContent = b.situation;
  $('brief-notes').replaceChildren(...(task.setup?.notes ?? []).map(n => el('li', n)));
  $('brief-back').textContent = task.step ? 'Back to the campaign' : 'Back to the map';
  $('brief-task').replaceChildren(...b.task.map(t => el('li', said(t))));
  $('brief-rules').textContent = said(b.rules);
  $('brief-expect').textContent = said(b.expect);
  if (m instanceof SubHunt) { drawTargets($<HTMLCanvasElement>('brief-map'), [], { at: m.area.pos, range: m.area.reach, name: 'SEARCH AREA' }); return; }
  if (m instanceof SilentShip) { drawTargets($<HTMLCanvasElement>('brief-map'), [], { at: m.area.pos, range: m.area.reach, name: 'SEARCH AREA' }, { ...CABLE, name: 'POWER CABLE' }); return; }
  if (m instanceof LowRaid) { drawHeard($<HTMLCanvasElement>('brief-map'), m.circles.map((o, i) => ({ name: `GROUP ${i + 1}`, at: o.pos, reach: o.reach }))); return; }
  if (m instanceof Shadow) { drawWays($<HTMLCanvasElement>('brief-map'), m.open.map(w => ({ name: WATCHED[WATCH[w]].toUpperCase(), at: STATIONS[WATCH[w]].at, line: bandOf(w) })), { name: 'COMMAND POST', at: POST }); return; }
  if (m instanceof Rooks) { drawPosts($<HTMLCanvasElement>('brief-map'), m.positions.map(p => ({ name: p.name.toUpperCase(), at: p.pos }))); return; }
  if (m instanceof Boats) { drawHeard($<HTMLCanvasElement>('brief-map'), m.circles.map((o, i) => ({ name: `GROUP ${i + 1}`, at: o.pos, reach: o.reach })), { name: m.ship.name.toUpperCase(), at: m.ship.pos }); return; }
  if (m instanceof Column) {
    const [x, z] = m.route[m.route.length - 1];
    drawTargets($<HTMLCanvasElement>('brief-map'), [{ name: 'COLUMN', at: m.vehicles[0].pos, main: true }, { name: 'VILLAGES', at: { x, z }, main: false }], { at: m.vehicles.find(v => v.radar)!.pos, range: STRIKE.range }, undefined, m.route.map(([x, z]) => ({ x, z })));
    return;
  }
  if (m instanceof RadarHunt) {
    drawTargets($<HTMLCanvasElement>('brief-map'), [], { at: m.area.pos, range: m.area.reach, name: 'SEARCH AREA' });
    return;
  }
  if (m instanceof BorderRaid) {
    const map = $<HTMLCanvasElement>('brief-map'), /** Only the helicopters' plan is built on known radars. Elsewhere you find them yourself. */ radars = m instanceof Hornets ? m.up.map(t => t.pos) : [], range = STRIKE.range;
    if (m instanceof Depot) drawRaid(map, { target: { name: 'DEPOT', at: m.site, reach: HIDDEN.reach }, radars, range });
    else if (m instanceof Airfield) drawJoint(map, { from: { x: m.pair.meet.x - 0.62 * 30000, z: m.pair.meet.z + 0.78 * 30000 }, meet: m.pair.meet, site: m.site, radars, range, names: ['MiG-29s', 'AIRFIELD'] });
    else if (m instanceof Advance) drawAdvance(map, { from: spot(m.on(0, 0)), to: m.goal, lines: ADVANCE.lines.map(l => ({ a: spot(m.on(l, -420)), b: spot(m.on(l, 420)) })), radars, range });
    else if (m instanceof Bridge) drawRaid(map, { target: { name: 'BRIDGE', at: m.bridge.pos }, radars, range, road: { way: [...m.place.near.map(spot).reverse(), m.bridge.pos, ...m.place.far.map(spot).reverse()], end: 'CONVOYS' } });
    else if (m instanceof Hornets) drawRaid(map, { target: { name: 'SHERSHEN', at: m.lead.pos, ours: true }, radars, range, road: { way: m.course, end: '', ours: true } });
    else if (m instanceof Rescue) drawRaid(map, { target: { name: 'PILOT', at: m.pilot }, radars, range, road: { way: [m.pilot, spot(m.on(RESCUE.wait, 0))], end: 'LELEKA', ours: true } });
    else if (m instanceof Command) drawRaid(map, { target: { name: 'SEARCH AREA', at: m.circle.pos, reach: m.circle.reach }, radars, range });
    // Only the two stretches between the breaks are known, and an old sighting.
    else if (m instanceof Ghost) drawStretch(map, m.ways.map(w => w.map(spot)), m.clue && { at: m.clue.pos, reach: m.clue.reach });
    else drawRaid(map, { target: { name: 'TRAIN', at: m.engine.pos }, radars, range, road: { way: m.track.map(([x, z]) => ({ x, z })), end: 'TOWN' } });
    return;
  }
  if (m instanceof Four) {
    const { meet, sent } = m.pair, [site, other] = m.sites;
    drawJoint($<HTMLCanvasElement>('brief-map'), { from: { x: meet.x + 0.72 * 26000, z: meet.z + 0.69 * 26000 }, meet, site, radars: m.up.map(t => t.pos), range: STRIKE.range, names: [sent > 1 ? 'TWO GRIPENS' : sent ? 'GRIPEN' : '', 'YOUR SITE'], second: { at: other, name: sent ? 'THEIR SITE' : 'SECOND SITE' } });
    return;
  }
  if (m instanceof Corridor) {
    const { meet } = m.pair;
    drawJoint($<HTMLCanvasElement>('brief-map'), { from: { x: meet.x + 0.55 * 30000, z: meet.z + 0.84 * 30000 }, meet, site: m.site, radars: m.up.map(t => t.pos), range: STRIKE.range, names: ['F-35s', 'LANDING SITE'] });
    return;
  }
  if (m instanceof Strike) {
    const at = (what: Strike['sites'][number]['what']) => m.told(what);
    drawTargets($<HTMLCanvasElement>('brief-map'), m.sea ? [{ name: 'LANDING SHIPS', at: at('landing'), main: true }, { name: 'WARSHIP', at: at('warship'), main: false }, { name: 'BEACH', at: m.beach!, main: false }] : [{ name: m.lane ? 'LAUNCHERS' : 'LAUNCHERS NEAR HERE', at: at('launcher'), main: true }, { name: 'DEPOT', at: at('depot'), main: false }], m.near ? { at: at('launcher'), range: STRIKE.range, name: 'MISSILES EXPECTED' } : { at: at('warship'), range: STRIKE.range }, undefined, undefined, m.lane);
    if (m.lane) $('brief-expect').textContent += said(` The launchers stand behind a ridge. Their position is confirmed by photographs, and STEER leads to it. The blue line on the map marks a valley hidden from the radar: stay within 100 m of the ground there. From its end you can throw plain bombs over the ridge: hold X, pull up when told, then go low again.`);
    return;
  }
  if (m instanceof Owl) {
    // Where it circles is known. Where anybody might come from is not.
    drawPost($<HTMLCanvasElement>('brief-map'), { name: 'UGGLA', at: m.point, reach: OWL.circle, what: 'IT CIRCLES HERE' });
    return;
  }
  if (m instanceof Defection) {
    // Only he is known. Nobody can say where the others will come from. He starts beyond the map, so the arrow begins where you will meet him.
    const east = m.bombers[0].pos, k = 0.55;
    drawPlan($<HTMLCanvasElement>('brief-map'), [{ name: 'GUEST', from: { x: east.x * k, z: east.z * k }, to: { x: 0, z: 0 } }]);
    return;
  }
  if (m instanceof GlideHunt) { drawGlide($<HTMLCanvasElement>('brief-map'), { from: m.bombers[0].pos, goal: m.goal, line: GLIDE.line, meet: GLIDE.meet, way: { x: 0.93, z: -0.36 }, names: ['SU-34s', 'F-16s', 'OUR TROOPS'], act: 'THEY DROP HERE' }); return; }
  if (m instanceof Northwester) {
    const { line, meet, coast, waves, left, middle, right } = m.sketch;
    drawFlanks($<HTMLCanvasElement>('brief-map'), { line, meet, coast, waves, guard: 'COAST: KORP', ways: [{ name: 'LEFT: FALK', what: 'F-35', to: left }, { name: 'MIDDLE: YOU', what: 'JAS-39', to: middle }, { name: 'RIGHT: HAUKKA', what: 'F-35', to: right }] });
    return;
  }
  if (m instanceof Heavies) {
    const night = m instanceof LongNight, from = m.bears[0].pos, d = Math.hypot(from.x, from.z), road = m instanceof RoadBase, K = night ? NIGHT : road ? { line: ROADS.line, meet: 0 } : GEESE, n = m.cover.sent;
    drawGlide($<HTMLCanvasElement>('brief-map'), { from, goal: { x: 0, z: 0 }, line: K.line, meet: n ? { x: from.x / d * K.meet, z: from.z / d * K.meet } : null, way: { x: night ? 0.55 : -0.55, z: -0.84 }, names: [m.bears.length > 1 ? 'TU-95s' : 'TU-95', n > 1 ? 'F-35s' : 'F-35', 'AIRFIELD'], act: m.bears.length > 1 ? 'THEY LAUNCH HERE' : 'IT LAUNCHES HERE', ...(night ? { also: { at: m.places[1].pos, name: 'RADAR STATION' } } : road ? { also: { at: m.places[1].pos, name: 'ROAD BASE' } } : {}) });
    return;
  }
  if (m instanceof BearHunt) {
    const from = m.bear.pos, k = 0.75, line = BEAR.line / Math.hypot(from.x, from.z);
    drawPlan($<HTMLCanvasElement>('brief-map'), [{ name: 'TU-95', from: { x: from.x * k, z: from.z * k }, to: { x: from.x * line, z: from.z * line } }, { name: 'ITS MISSILES', from: { x: from.x * line, z: from.z * line }, to: { x: 0, z: 0 } }]);
    return;
  }
  if (m instanceof Escort) {
    // Only the first group is known. The second one waits in the south, somewhere.
    const f = m.fighters[0].pos, k = 0.78;
    drawPlan($<HTMLCanvasElement>('brief-map'), [{ name: m.ahead > 1 ? 'FIGHTERS' : 'FIGHTER', from: { x: f.x * k, z: f.z * k }, to: m.point }], { name: m.job.label, from: m.bombers[0].pos, to: m.point, end: m.job.cargo ? 'DROP ZONE' : 'LAUNCH' });
    return;
  }
  drawPlan($<HTMLCanvasElement>('brief-map'), m instanceof Raid
    ? m.leaders.map((d, i) => ({ name: `GROUP ${i + 1}`, from: d.pos, to: STATION }))
    : m instanceof Duel ? [{ name: m.fighters.length > 1 ? 'FIGHTERS' : 'FIGHTER', from: m.fighters[0].pos, to: { x: m.hold.x * 0.4, z: m.hold.z * 0.4 } }]
    : [{ name: 'UNKNOWN', from: m.bomber.pos, to: { x: 0, z: 0 } }]);
}

/** A weapon lying on its side, nose to the left, in its true outline: see forms.ts. All cards share one scale. */
const lying = (path: string, at: number[]) => `<svg viewBox="-1.95 -.56 3.9 1.12" aria-hidden="true"><g transform="rotate(-90)">${at.map(x => `<path transform="translate(${x})" d="${path}"/>`).join('')}</g></svg>`;
let armingTask: Task | null = null, picked = 0;
/** What the text on the board is about: the chosen station, the fuel or the wingman. */
let topic: 'station' | 'fuel' | 'wing' = 'station';
let changed: () => void = () => {};
/** Tell the shelter whenever the load changes. */
export const onLoad = (f: () => void) => { changed = f; };
/** The load as the crew will fit it. On Cadet the tanks are always full. */
export const crewLoad = (task: Task): Loadout => { const l = chosenLoad(task); return { ...l, full: task.level === 'cadet' || !!l.full }; };
export function showArming(task: Task) {
  armingTask = task; topic = 'station';
  // Start at a station that has something to choose, wingtips last.
  picked = isArmed(task.kind) ? Math.max(0, [4, 2, 0, 6].find(i => choices(task.kind, i).length) ?? 0) : POD_AT;
  paintArming();
}
const spot = ([x, z]: readonly [number, number]) => ({ x, z });
const enemies = (kind: Kind) => ({ raid: 'drones do', low: 'drones do', strike: 'launchers do', ships: 'ships do', boats: 'boats do', column: 'vehicles do', radars: 'clock does', corridor: 'F-35s do', four: 'Gripens do', road: 'bombers do', depot: 'lorries do', train: 'train does', ghost: 'fighters do', command: 'post does', airfield: 'bombers do', glide: 'bombers do', geese: 'bombers do', northwester: 'bombers do', night: 'drones do', advance: 'troops do', bridge: 'convoys do', rescue: 'searchers do', hornets: 'fighters do', rooks: 'Su-25s do', shadow: 'Su-57 does', bear: 'bomber does' }[kind as string] ?? 'fighters do');
function change(edit: (l: Loadout) => void) { if (!armingTask) return; edit(loads[armingTask.kind]); paintArming(); changed(); }
/** Rails with this store on one station, or null if the campaign's stock does not have it. */
function fitted(task: Task, i: number, w: Store | null) {
  const rails = [...chosenLoad(task).rails]; rails[i] = w;
  return withinStock({ rails, pod: false }, task.setup?.arms).rails.join() === rails.join() ? rails : null;
}
function paintArming() {
  if (!armingTask) return;
  const task = armingTask, { kind } = task, l = chosenLoad(task), arms = task.setup?.arms, orders = task.step?.orders, armed = isArmed(kind), sub = kind === 'sub', silent = kind === 'silent';
  const always = task.level === 'cadet', full = always || !!l.full, tank = startFuel(task.level, l), minutes = (burning: boolean) => tank / fuelFlow(1, burning) / 60, b = burden(l), h = heft(b, 'gripen', tank);
  for (let i = 0; i <= POD_AT; i++) {
    const t = $<HTMLButtonElement>(`rail${i}`), pod = i === POD_AT, w = pod ? null : l.rails[i], on = pod ? l.pod : !!w, name = pod ? 'Under the right air intake' : RAILS[i].name;
    t.hidden = !pod && !armed;
    t.textContent = pod ? 'POD' : w ? STORES[w].short : '+';
    t.classList.toggle('on', on);
    t.setAttribute('aria-pressed', String(topic === 'station' && picked === i));
    t.setAttribute('aria-label', t.title = `${name}: ${pod ? l.pod ? 'sensor pod' : 'no pod' : w ? STORES[w].name : 'empty'}`);
  }
  const pair = paired(), repair = task.setup?.wing === false, many = crews(task.kind).length > 1, two = $<HTMLButtonElement>('arm-wing');
  two.disabled = repair || !!orders || pair;
  two.setAttribute('aria-pressed', String(pair || withWing(task)));
  two.textContent = pair ? `With you: your friend${many ? ' and Three' : ''}` : repair ? orders && orders.two !== 'with' ? 'Wingman: on another task' : 'Wingman: no jet today' : `${many ? 'Wingmen' : 'Wingman'}: ${wingman || orders ? many ? 'fly with you' : 'flies with you' : many ? 'stay home' : 'stays home'}`;
  const more = $<HTMLButtonElement>('arm-fuel');
  more.disabled = always;
  more.setAttribute('aria-pressed', String(full));
  more.textContent = `Fuel: ${full ? 'full tanks' : 'normal'}, ${kilos(tank)}`;
  $('arm-presets').hidden = !armed;
  $('arm-presets').replaceChildren(...(PRESETS[kind] ?? []).map((p, i) => {
    const q = el('button', p.name, 'quiet') as HTMLButtonElement;
    q.type = 'button';
    q.setAttribute('aria-pressed', String(l.rails.join() === p.rails.join()));
    q.onclick = () => { topic = 'station'; change(o => { o.rails = [...p.rails]; }); ($('arm-presets').children[i] as HTMLElement).focus(); };
    return q;
  }));
  // The cards: what this station can carry
  const pod = picked === POD_AT, now = pod ? l.pod : l.rails[picked];
  $('arm-station').textContent = pod ? 'Under the right air intake' : RAILS[picked].name;
  const card = (label: string, art: string, note: string, on: boolean, fit: (() => void) | null, index: number) => {
    const q = el('button', '', 'card') as HTMLButtonElement;
    q.type = 'button'; q.disabled = !fit; q.innerHTML = art; q.append(el('span', label), ...(note ? [el('small', note)] : []));
    q.setAttribute('aria-pressed', String(on));
    q.onclick = () => { topic = 'station'; fit?.(); ($('arm-cards').children[index] as HTMLElement).focus(); };
    return q;
  };
  $('arm-cards').replaceChildren(...(pod
    ? [card('Empty', lying('', []), '', !l.pod, () => change(o => { o.pod = false; }), 0), card('Sensor pod', lying(POD, [0]), '', l.pod, () => change(o => { o.pod = true; }), 1)]
    : [null, ...choices(kind, picked)].map((w, i) => {
      const rails = fitted(task, picked, w);
      return card(w ? STORES[w].name.replace(/,.*/, '') : 'Empty', w ? lying(OUTLINES[w].path, OUTLINES[w].at) : lying('', []), w && arms && w in arms ? `${arms[w]} in store` : w && STORES[w].each > 1 ? `${STORES[w].each} on a station` : '', now === w, rails && (() => change(o => { o.rails = rails; })), i);
    })));
  const podText = `Sensor pod: ${sub ? 'photograph the submarine from 1,300 m instead of 700 m' : silent ? 'photograph ships from 1,300 m instead of 700 m, and tell what kind they are from 10 km instead of 6.5 km' : armed ? `missiles lock on in half the time${kind === 'low' ? ', the camera finds hidden targets from 6.5 km instead of 4 km, and tells decoys apart from 4.5 km instead of 2.5 km' : kind === 'boats' ? ', the camera finds boats from 10 km instead of 6.5 km, and the missile boat from 4.5 km instead of 2.5 km' : kind === 'radars' ? ', and the camera finds radars that are off from 8 km instead of 4 km' : ''}` : 'identify the aircraft from 900 m instead of 500 m'}. Takes ${LOAD_TIME.pod} seconds to fit.${armed ? '' : ' This mission is flown unarmed, so the missile rails stay empty.'}`;
  const fuelText = `The fuel lasts about ${Math.floor(minutes(false))} minutes at full power, but only ${minutes(true).toFixed(1)} with the afterburner. ${always ? 'On Cadet the tanks are always full.' : full ? `Filling them up takes ${LOAD_TIME.fuel} seconds more.` : `Full tanks hold ${kilos(TANK.full)} and take ${LOAD_TIME.fuel} seconds more.`} More fuel makes the jet heavier until it is burnt. Landing during the mission refuels you.`;
  const wingText = !withWing(task) ? 'You fly alone.' : said(sub ? 'Press J in flight and Two marks a good spot for a buoy. Two can do this twice.' : silent ? 'Press J in flight and Two looks at a ship for you with a second camera. Two can do this twice.' : crews(kind).length > 1 ? `Two flies on your left and Three on your right, each with ${inWords(wingLoad(kind, !!task.setup?.edge)!)}. After that they still have the cannon, for cruise missiles. Press J in flight to send both to attack, and again to call them back. The menu also lets you speak to one of them alone.` : armed ? `Two brings ${inWords(wingLoad(kind, !!task.setup?.edge)!)}, and uses whatever fits the target. Press J in flight to send Two to attack, and again to call Two back.` : 'Two flies beside you, unarmed like you.') + (crews(kind).length > 1 ? ' Both take off with you.' : ' Two takes off with you.');
  const storeText = now && now !== true ? `${STORES[now].name}. ${STORES[now].use}. Takes ${STORES[now].time} seconds to fit.` : `Choose what to hang here. Every store takes the ground crew time, and the ${enemies(kind)} not wait. Weight and drag make the jet slower and its turns wider.`;
  $('arm-info').textContent = topic === 'fuel' ? fuelText : topic === 'wing' ? wingText : pod ? podText : `${storeText}${arms ? ' Weapons you launch are gone from the store; the rest comes back with you.' : ''}`;
  facts($('arm-facts'), [
    ...(armed ? [['Cannon', '120'], ...(kind !== 'raid' && kind !== 'low' ? [['Flares', '20']] : [])] as [string, string][] : sub ? [['Helicopters', '8 buoys, 5 charges']] as [string, string][] : []),
    ['Load', kilos(b.kg)], ['With fuel', kilos(weigh(b, 'gripen', tank))], ['Drag', `+${Math.round(h.drag * 100)}%`], ['Hardest turn', `${hardest(h).toFixed(1)} G`],
    ['Crew time', clock(crewTime(task, l))],
  ]);
  $('arm-says').textContent = chiefSays(kind, l, full, hardest(h));
  $('arm-time').textContent = timeLeft(task, l); $('arm-time').hidden = !$('arm-time').textContent;
  paint();
}
/** Keep the labels on their stations, and mark the ones the crew still works on. */
export function placeTags(at: { x: number; y: number }[], busy: (i: number) => boolean) {
  const frame = $('arming').getBoundingClientRect(), wide = frame.height * 16 / 9;
  at.forEach((p, i) => {
    const t = $(`rail${i}`);
    t.style.transform = `translate(${(frame.width / 2 + (p.x - 0.5) * wide).toFixed(1)}px, ${(p.y * frame.height).toFixed(1)}px) translate(-50%, -50%)`;
    t.classList.toggle('busy', busy(i));
  });
}

/** The signs on the terrain table of the briefing. */
export const briefSigns = new Signs($('brief'), $('brief-signs'), $('brief-paper'));
export function showSigns(names: { text: string; color: string }[]) {
  briefSigns.show(names.map(n => { const e = el('span', n.text); e.className = 'sign'; e.style.color = n.color; return e; }));
  $('brief-signs').setAttribute('aria-label', `Terrain table of the area, with signs for: ${names.map(n => n.text.toLowerCase()).join(', ')}`);
}

let report: Report | null = null;
/** `changes` is there only in a campaign: such a mission counts once, so it cannot be flown again. */
export function showDebrief(r: Report, saved: string, changes: string[] | null = null): Table {
  for (const id of ['again', 'reload', 'fresh']) $(id).hidden = !!changes;
  $('campaign-next').hidden = $('debrief-campaign').hidden = !changes;
  // In a campaign the way on is the next day, so the way out steps back.
  $('to-menu').classList.toggle('quiet', !!changes);
  $('debrief-changes').replaceChildren(...(changes ?? []).map(t => el('li', t)));
  $('debrief-saved').textContent = saved;
  paint();
  report = r;
  $('debrief').classList.toggle('lost', !r.success);
  $('debrief-title').textContent = r.headline;
  $('debrief-grade').replaceChildren(el('b', String(r.score)), r.success ? `of 100. ${r.grade}` : 'of 100 before it ended');
  $('debrief-lines').replaceChildren(...r.lines.map(l => {
    const row = el('li'); row.append(el('span', l.text), el('b', l.points > 0 ? `+${l.points}` : l.points < 0 ? `\u2212${-l.points}` : '0')); row.classList.toggle('loss', l.points < 0); return row;
  }));
  facts($('debrief-facts'), r.facts);
  $('debrief-events').replaceChildren(...r.events.map(e => {
    const row = el('li'), b = el('button', '', 'plain') as HTMLButtonElement;
    b.append(el('span', clock(e.time)), ` ${e.text}`);
    b.onclick = () => scrub(e.time);
    row.append(b);
    return row;
  }));
  const range = $<HTMLInputElement>('debrief-time');
  range.max = String(Math.max(1, Math.ceil(r.duration)));
  $('debrief-names').replaceChildren(...trackNames(r.paths).map(n => { const e = el('span', n.text); e.style.color = n.color; return e; }));
  const t = onTable(() => drawTracks($<HTMLCanvasElement>('debrief-map'), r.paths, r.events));
  marks = t.signs.map(n => {
    if (n.time === undefined) { const e = el('span', n.text); e.className = 'sign'; e.style.color = n.color; return { e, time: -1 }; }
    const from = parseInt(n.text) - 1, to = Number(n.text.split('-')[1] ?? from + 1), b = Object.assign(el('button', n.text), { className: 'sign event', type: 'button', tabIndex: -1, title: r.events.slice(from, to).map(e => e.text).join('. '), onclick: () => scrub(n.time!) });
    b.style.color = n.color;
    return { e: b, time: n.time };
  });
  debriefSigns.show(marks.map(m => m.e));
  $('debrief-paper').querySelector('.sheet')!.scrollTop = 0;
  scrub(r.duration);
  return t;
}
/** The names and numbers over the table, and when each appears. */
let marks: { e: HTMLElement; time: number }[] = [];
export const debriefSigns = new Signs($('debrief'), $('debrief-signs'), $('debrief-paper'));
/** The moment of the flight that the table shows, and whether it is running. A whole flight takes about half a minute. */
let moment = 0, running = false;
function scrub(time: number, go = false) {
  if (!report) return;
  moment = Math.min(report.duration, Math.max(0, time)); running = go;
  const range = $<HTMLInputElement>('debrief-time');
  range.value = String(Math.ceil(moment));
  range.setAttribute('aria-valuetext', clock(moment));
  $('debrief-clock').textContent = clock(moment);
  $('debrief-play').textContent = running ? 'Pause' : 'Replay';
  for (const m of marks) m.e.style.visibility = m.time > moment + 0.01 ? 'hidden' : '';
}
/** Let the replay run on. Returns the moment to show. */
export function replay(dt: number) {
  if (running && report) { const next = moment + dt * Math.max(8, report.duration / 30); scrub(next, next < report.duration); }
  return moment;
}
function facts(list: HTMLElement, rows: [string, string][]) { list.replaceChildren(...rows.flatMap(([k, v]) => [el('dt', k), el('dd', said(v))])); }

/** Build the parts that never change and connect the controls. */
export function setUpScreens() {
  for (let i = 0; i <= POD_AT; i++) {
    const b = el('button', '', 'tag') as HTMLButtonElement;
    Object.assign(b, { id: `rail${i}`, type: 'button' });
    b.onclick = () => { picked = i; topic = 'station'; paintArming(); };
    $('arm-tags').append(b);
  }
  $('arm-fuel').onclick = () => { topic = 'fuel'; change(l => { l.full = !l.full; }); };
  $('arm-wing').onclick = () => { topic = 'wing'; wingman = !wingman; paintArming(); };
  $<HTMLInputElement>('debrief-time').oninput = e => scrub(Number((e.target as HTMLInputElement).value));
  $('debrief-play').onclick = () => scrub(!running && report && moment >= report.duration ? 0 : moment, !running);
}
