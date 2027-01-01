import { ADVANCE, Advance } from './advance';
import { Airfield } from './airfield';
import { Boats } from './boats';
import { big, clock, count, TELL } from './border';
import { Bridge } from './bridge';
import { Command, SMOKE } from './command';
import { Corridor } from './corridor';
import { Depot, HIDDEN } from './depot';
import { Defection } from './defection';
import { OWL, Owl } from './owl';
import { Escort } from './escort';
import type { Flight } from './flight';
import { FOUR, Four } from './four';
import { WildGeese } from './geese';
import { Ghost } from './ghost';
import { Train } from './train';
import { GlideHunt } from './glideHunt';
import { Heavies } from './heavies';
import { HORNETS, Hornets } from './hornets';
import { SubHunt } from './hunt';
import { ago } from './listening';
import type { Kind } from './loadout';
import { NORTHWESTER, Northwester } from './northwester';
import { LongNight } from './longNight';
import type { Vec3 } from './math';
import { type Group, PAIR } from './pair';
import { RadarHunt } from './radarHunt';
import { RESCUE, Rescue } from './rescue';
import { RoadBase } from './roadBase';
import { Rooks } from './rooks';
import { SHADOW, Shadow } from './shadow';
import { type Sortie, briefing } from './sortie';
import { ROAD, base } from './terrain';
import { clockTo } from './underFire';

/** One part of the plan. `text` is short enough for the cockpit display, `more` is a sentence or two for the card. `missed`: it went on without you. */
export interface PlanStep { key: string; text: string; more: string; state: 'done' | 'missed' | 'now' | 'next' }
/** Somebody in this mission, and what they are doing at this moment. */
export interface Party { name: string; what: string; does: string; /** How far away, and in which direction as on a clock face. */ where: string; /** Its place, where the map can name it. */ pos: Vec3 | null; side: 'friend' | 'enemy'; /** A building or field, not somebody to look for. */ place?: true; /** One line on the cockpit display is enough. */ brief?: true; /** It needs you now. */ trouble?: true; /** Something is wrong. */ bad: boolean }
/** The answer to "what was the plan, and what is going on?" */
export interface MissionPlan { title: string; steps: PlanStep[]; at: number; parties: Party[]; /** What the time is running out for. */ limit: { text: string; seconds: number } | null; /** The last radio call, for when it is gone from the screen. */ heard: { from: string; text: string } | null }

/** What the display has room for, in letters. */
export const ROOM = { step: 24, does: 29, name: 14 };

type Draft = [key: string, text: string, more: string];
/** What you do in the missions that have no plan of their own here, in a few words. */
const JOBS: Partial<Record<Kind, string>> = {
  intercept: 'Escort it out', escorts: 'Escort it out', raid: 'Stop the drones', low: 'Stop the raid', duel: 'Win the dogfight', strike: 'Destroy the launchers', ships: 'Stop the landing ships', sub: 'Find the submarine',
  boats: 'Protect the ship', column: 'Stop the column', silent: 'Photograph the ship', radars: 'Destroy the radars', bear: 'Stop the bomber', train: 'Stop the train', bridge: 'Cut the bridge',
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function planOf(run: Sortie, s: Flight): MissionPlan {
  const m = run.mission, off = s.onGround && !s.flown, home = m.phase === 'home' || m.phase === 'done', parties: Party[] = [];
  const where = (p: Vec3 | null) => { if (!p) return ''; const t = clockTo(s, p); return t.range < 300 ? 'beside you' : `${t.range < 9950 ? (t.range / 1000).toFixed(1) : Math.round(t.range / 1000)} km${s.onGround ? '' : `, ${t.clock} o'clock`}`; };
  const add = (name: string, what: string, does: string, pos: Vec3 | null = null, bad = false, side: Party['side'] = 'friend') => parties.push({ name, what, does, where: where(pos), pos: pos && { ...pos }, side, bad });
  const foe = (name: string, does: string, bad = true, pos: Vec3 | null = null) => add(name, '', does, pos, bad, 'enemy');
  const drafts: Draft[] = [['off', 'Take off', `${run.holding ? 'Ask the tower (L) to taxi, and again at the yellow bars for the take-off. The clock starts on the runway. Then' : 'Ask the tower (L), take off and'} follow STEER.`]];
  let now = '', limit: MissionPlan['limit'] = null;
  const missed = new Set<string>();

  /** The other group: the meeting comes into the plan, and the jets into the list. True while you still have to meet. */
  const group = (g: Group | null, job: string, busy: string, watching = 'Keeping watch'): boolean => {
    if (!g) return false;
    const { name } = g.squad, n = g.jets.filter(j => j.lost).length;
    if (!g.sent) { add(name.toUpperCase(), '', 'Cannot come today', null, true); return false; }
    const early = g.stage === 'inbound' || g.stage === 'wait', { able } = g;
    drafts.push(['meet', `Meet ${name}`, `Follow STEER to MEET. ${name} waits there for ${PAIR.wait} seconds, then goes in without you. ${job}`]);
    if (!early && !g.met) missed.add('meet');
    const does = !able.length ? n === g.sent ? 'Shot down' : 'Out of the fight' : g.stage === 'inbound' ? `At MEET in ${clock(g.due)}` : g.stage === 'wait' ? `Waits at MEET, ${clock(PAIR.wait - g.waited)} more` : g.stage === 'home' ? 'On the way home' : g.stage === 'watch' ? watching : busy;
    add(name.toUpperCase(), `${g.called.replace(/^the /, g.sent > 1 ? 'two ' : 'one ')}${n && able.length ? `, ${n} lost` : ''}`, does, (able[0] ?? g.lead)?.pos ?? null, n > 0 || !able.length);
    return early && able.length > 0;
  };

  if (m instanceof Corridor) {
    const p = m.pair, n = m.up.length, meets = group(p, 'They destroy the radars, you and Two bomb the supplies.', 'Attacking the radars', p.weapons ? 'Watching for new radars' : 'Watching, no hunters left');
    if (p.sent) drafts.push(['wait', 'Stay behind Falk', 'Stay out of the radars\' reach until you hear that the corridor is open.']);
    drafts.push(['job', `Burn ${plural(m.total, 'supply dump')}`, `Drop from above 1,500 m while the corridor is open. J sends Two, who has two guided bombs. ${m.dumps} of ${m.total} still stand.`]);
    now = meets ? 'meet' : p.sent && m.openedAt === null && p.working && n ? 'wait' : 'job';
    foe('RADARS', n ? `${n} on. Stay low` : m.closes! > 0 ? `Silent for ${clock(m.closes!)} more` : 'All silent', n > 0);
  } else if (m instanceof Four) {
    const p = m.pair, meets = group(p, 'They attack the other site at the same moment as you attack yours.', p.going ? 'Attacking their site' : 'Goes in when you do');
    const there = m.alarm !== null || Math.hypot(s.pos.x - m.sites[0].x, s.pos.z - m.sites[0].z) < FOUR.signal;
    drafts.push(['site', 'Fly to your site', `Come within ${FOUR.signal / 1000} km of it${p.sent ? ', and Korp goes in too' : ''}. Stay low until you attack.`],
      ['job', `Burn ${m.rules.need} of ${m.total} dumps`, `There is no time limit. Use the hills, deal with the radars, and land for more weapons if you need them. J sends Two. ${m.burnt ? big(count(m.burnt)) : 'None'} burnt so far.`]);
    now = meets ? 'meet' : there ? 'job' : 'site';
    const left = (n: number) => n ? `${plural(n, 'dump')} left` : 'All burnt';
    foe('YOUR SITE', left(m.standing(0).length), false, m.sites[0]);
    foe('OTHER SITE', left(m.standing(1).length), false, m.sites[1]);
  } else if (m instanceof Airfield) {
    const p = m.pair, n = m.up.length, meets = group(p, 'They destroy the radars, you and Two take the bombers.', n ? 'Attacking the radars' : 'Radars are down');
    if (p.sent) drafts.push(['wait', 'Stay low', 'Yavir destroys the radars first. Stay below their view until they are down.']);
    drafts.push(['job', `Burn ${plural(m.rules.need, 'bomber')}`, `Look at the parked jets through the camera: some may be made of wood. J sends Two. ${m.burnt ? big(count(m.burnt)) : 'None'} burnt so far.`]);
    now = meets ? 'meet' : p.sent && p.working && n ? 'wait' : 'job';
    foe('RADARS', n ? `${n} on. Stay low` : 'All silent', n > 0);
    foe('FIGHTERS', m.scramble.up.length ? `${m.scramble.up.length} in the air` : m.alarm === null ? 'No alarm yet' : m.cut ? 'Runway is cut' : 'Alarm! Getting ready', m.alarm !== null && !m.cut);
  } else if (m instanceof Depot) {
    const bays = m.targets.filter(t => t.what === 'bay'), seen = bays.filter(t => t.gone || m.located(t)), known = bays.filter(t => t.known), full = known.filter(t => m.full.has(t.id) && !t.gone);
    drafts.push(['find', 'Find the bays', `They lie along the edge of a wood inside the circle on the map. Dirt tracks leave the road and lead to them. Found: ${seen.length} of ${bays.length}.`],
      ['check', 'Check with the camera', `Q chooses a bay. Keep it in the camera picture for ${HIDDEN.time} seconds, from 6 km or closer, with the sensor pod from 10 km. J, then 3 lets Two look. Checked: ${known.length} of ${bays.length}.`],
      ['job', 'Bomb the full bays', `Only bays marked FULL. ${big(count(m.standing))} of ${count(m.total)} still to destroy. Stay 500 m away when one goes up.`]);
    now = full.length ? 'job' : seen.some(t => !t.gone && !t.known) ? 'check' : 'find';
    foe('DEPOT', !seen.length ? 'Not found yet' : m.exploding ? 'Burning. Keep away' : `${m.total - m.standing} of ${m.total} full bays gone`, false, m.site);
  } else if (m instanceof Command) {
    const open = m.camps.filter(t => !t.known && m.located(t)), old = m.camps.filter(t => t !== m.post && t.known).length;
    drafts.push(['find', 'Find the camp', `It hides at the edge of a wood inside the circle on the map. Shift+F gives you the camera while the jet circles by itself. Move it along the trees and the dirt tracks, look for warm spots and nets, and mark them with Space. High up you hear the radio of the post, and the circle gets smaller.${old ? ` Abandoned camps found: ${old}.` : ''}`],
      ['look', 'Look at it', `A mark proves nothing. Keep the camera on it from less than ${TELL.camera / 1000} km, with the sensor pod ${TELL.pod / 1000} km, or fly past. If trees are in the way, look from the open side. Marks stay on your map.`],
      ['job', 'Destroy the post', 'It is soft: a bomb, a good burst of rockets or a missile. J sends Two.'],
      ['again', 'Look again', `Smoke hides it for ${SMOKE} seconds after a hit. Then look through the camera or fly past.`]);
    now = m.unclear ? 'again' : m.post.known ? 'job' : open.length ? 'look' : 'find';
    foe('POST', m.confirmed ? 'Destroyed' : m.unclear ? 'Hit. Look again' : m.post.known ? 'Found, on your map' : m.hears ? 'On the radio now' : 'Not found yet', false, m.post.known ? m.post.pos : m.circle.pos);
  } else if (m instanceof Ghost) {
    const up = m.scramble.up, p = m.pantsir;
    drafts.push(['find', 'Find the train', `It is on one of the two marked railway lines. ${m.found ? '' : m.clue?.radio ? 'Its radio came from the circle. ' : m.clue ? 'A train was seen in the circle, but it may be an old empty one. ' : ''}Low down they notice you later. High up you hear its radio every two minutes or so. J sends Two to search from the other end. ${m.found ? '' : `Searched: ${Math.round(m.searched * 100)}%.`}`],
      ['pantsir', 'Destroy the Pantsir', 'It stands on one of the wagons, on a different one each time. Come in low or from behind a hill, or fire from far away. You may also leave it alone and stay low.'],
      ['look', 'Find the launcher', `Look at the covered wagons: through the camera from 3.5 km, with the sensor pod from 6 km, or fly past. J sends Two to look. ${big(count(m.cars.filter(c => c.what === 'sheetcar' && c.known).length))} of ${count(m.cars.filter(c => c.what === 'sheetcar').length)} harmless ones ruled out.`],
      ['job', 'Destroy the launcher', 'One good hit is enough. Stay 300 m away from it. Nothing else on the train matters.']);
    now = !m.found ? 'find' : m.launcher.known ? 'job' : p.gone || m.cars.some(c => c.what === 'sheetcar' && (c.known || c.gone)) ? 'look' : 'pantsir';
    if (m.found && now !== 'pantsir' && !p.gone) missed.add('pantsir');
    foe('TRAIN', !m.found ? `Not found, ${Math.round(m.searched * 100)}% searched` : m.engine.gone ? 'Stands still for good' : m.speed[0] > 1 ? 'Driving' : 'Standing', false, m.found ? m.engine.pos : null);
    foe('PANTSIR', p.gone ? 'Destroyed' : m.awake ? 'Radar on. Stay low' : 'Radar off, still silent', m.awake && !p.gone, m.found && !p.gone ? p.pos : null);
    foe('FIGHTERS', up.length ? `${up.length} after you` : { quiet: 'None yet', uneasy: 'They have heard you', sent: 'Gone', here: '' }[m.alarm], up.length > 0 || m.alarm === 'uneasy' && !m.found, up[0]?.pos);
  } else if (m instanceof Advance) {
    const meets = group(m.pair, 'They take on the radars, you help the troops.', m.up.length ? 'Attacking the radars' : 'Radars are down'), marked = m.dug.filter(t => t.known).length, air = m.flown.filter(f => f.state !== 'home'), hurt = m.able.length - m.rules.need;
    drafts.push(['troops', 'Join the troops', `They wait for you ${ADVANCE.wait} seconds once they are ready, then set off alone.`],
      ['job', 'Clear the way for them', `Destroy the armour they mark, and keep helicopters and bombers away. J sends Two after marked armour. At least ${count(m.rules.need)} vehicles must get through.`]);
    if (m.rolling && !m.met) missed.add('troops');
    now = m.rolling ? 'job' : meets ? 'meet' : 'troops';
    add('TROOPS', plural(m.able.length, 'vehicle'), !m.rolling ? m.due > 0 ? `Ready in ${clock(m.due)}` : 'Waiting for you' : m.held ? 'Held up by armour' : `${Math.max(0, (ADVANCE.long - m.lead.road) / 1000).toFixed(1)} km to go`, m.lead.pos, m.held || hurt <= 0);
    foe('ARMOUR', marked ? `${marked} marked for you` : m.dug.length ? 'Nothing marked yet' : 'All destroyed', marked > 0);
    if (air.length) foe('AIRCRAFT', `${air.length} going for the troops`, true, air[0].pos);
    for (const t of m.teams) if (!t.mark.gone && !t.mark.away && m.located(t.mark)) foe('MISSILE TEAM', 'Found. Stay 3 km away', true, t.mark.pos);
  } else if (m instanceof Rescue) {
    const h = m.helo, air = m.flown.filter(f => f.state !== 'home'), n = m.searchers.length;
    drafts.push(['meet', 'Meet Leleka', 'The rescue helicopter waits behind our lines and does not go in without you.'],
      ['clear', 'Clear the way in', 'Silence the guns on its way, and stop the searchers before they reach the pilot. J sends Two after both.'],
      ['guard', 'Guard the landing', `Leleka stands beside the pilot for ${RESCUE.load} seconds. Keep everybody away.`],
      ['back', 'Cover Leleka home', 'Stay near it until it is over our lines. Watch for attack helicopters.']);
    now = m.state === 'back' ? 'back' : m.state === 'ground' ? 'guard' : m.met ? 'clear' : 'meet';
    add('LELEKA', 'rescue helicopter', h.lost ? 'Shot down' : m.state === 'safe' ? 'Safe, pilot on board' : m.state === 'back' ? `${Math.max(0, (RESCUE.safe - h.out) / 1000).toFixed(1)} km to our lines` : m.state === 'ground' ? 'On the ground, loading' : !m.met ? 'Waiting for you' : m.stops === 'gun' ? 'Held up by a gun' : m.stops ? 'Searchers are too close' : `Going in, ${(h.out / 1000).toFixed(1)} km left`, h.lost ? null : h.pos, h.lost || !!m.stops || h.frame.crippled);
    if (!m.aboard) add('PILOT', '', n ? 'Hiding, searchers coming' : 'Hiding, nobody near', m.pilot, n > 0);
    foe('GUNS', m.nests.length ? `${m.nests.length} on the way in` : 'None that we know of', m.nests.length > 0);
    if (!m.aboard) foe('SEARCHERS', n ? `${plural(n, 'vehicle')} left` : 'More are on their way', n > 0);
    if (air.length) foe('HELICOPTERS', `${air.length} after Leleka`, true, air[0].pos);
    if (!m.aboard) limit = { text: 'Pilot found', seconds: m.left };
  } else if (m instanceof Hornets) {
    const n = m.up.length, foes = m.hunters.up, gone = HORNETS.count - m.living.length;
    drafts.push(['meet', 'Meet Shershen', 'Four attack helicopters behind the border. They set off when you are there, or without you.'],
      ['job', 'Keep fighters off them', 'They destroy the radars themselves. Stay outside the red circles or low. Hold J: they land and wait, and again: they go on. A short J sends Two after the fighters.'],
      ['back', 'Cover them home', `At least ${count(HORNETS.need)} of the four must come back.`]);
    if (m.state !== 'wait' && !m.met) missed.add('meet');
    now = m.state === 'wait' ? 'meet' : m.state === 'back' || m.state === 'safe' ? 'back' : 'job';
    add('SHERSHEN', `${m.living.length} of ${HORNETS.count} helicopters`, m.state === 'wait' ? m.due > 0 ? `Sets off in ${clock(m.due)}` : 'Setting off' : m.state === 'safe' ? 'Safe' : m.down ? 'Landed. Hold J to go on' : m.held > 0 ? 'Held up by a gun' : m.state === 'back' ? 'Flying home' : m.empty ? 'No missiles: radars are yours' : m.state === 'fire' ? 'Shooting at a radar' : 'Flying to the next radar', m.lead.pos, gone > 0 || m.held > 0 || m.empty);
    foe('RADARS', n ? `${n} on` : 'All silent', n > 0);
    foe('FIGHTERS', foes.length ? `${foes.length} after Shershen` : 'None in the air', foes.length > 0, foes[0]?.pos);
  } else if (m instanceof Northwester) {
    const g = m.cover, n = m.coming.length, foes = m.fighters.filter(b => !b.gone && b.plan !== 'leave' && m.shows(b)), k = m.places[0], more = k.stands - k.hits, open = m.holders.find(q => q.state === 'trouble'), early = (g.stage === 'inbound' || g.stage === 'wait') && g.able.length > 0;
    if (g.sent) drafts.push(['meet', 'Meet Falk', `Follow STEER to MEET. Falk waits there for ${PAIR.wait} seconds, then you fly out together.`]);
    if (!early && !g.met) missed.add('meet');
    drafts.push(['job', 'Stop the bombers', `Stay in the middle. One missile hit sends a bomber home. J sends Two after another one. If a pair calls for help, come within ${NORTHWESTER.help / 1000} km of it in time and it stays in the fight. Hold J: Korp comes forward to you, and again: it goes back to the coast.`]);
    now = early && !m.danger.length ? 'meet' : 'job';
    for (const q of m.states) {
      const { squad, sent, called, jets, able, lead } = q.group, lost = jets.filter(j => j.lost).length;
      add(squad.name.toUpperCase(), sent ? `${called.replace(/^the /, sent > 1 ? 'two ' : 'one ')}${lost ? `, ${lost} lost` : ''}` : '', sent ? `${q.side}: ${q.text}` : 'Cannot come today', sent ? (able[0] ?? lead)?.pos ?? null : null, q.amber || lost > 0);
      Object.assign(parties.at(-1)!, { brief: true, ...(q.trouble ? { trouble: true } : {}) });
    }
    add('AIRFIELD', '', more < 0 ? 'Out of action' : more ? `Can stand ${plural(more, 'hit')}` : 'Cannot stand a hit', k.pos, more <= 0);
    Object.assign(parties.at(-1)!, { place: true, brief: true });
    foe('BOMBERS', n ? `${n} coming` : 'None left', n > 0, m.coming[0]?.pos);
    if (m.danger.length) foe('INCOMING', `${m.danger.length}, first in ${clock(Math.min(...m.danger.map(f => m.arrives(f))))}`);
    if (foes.length) foe('FIGHTERS', `${foes.length} in the air`, true, foes[0].pos);
    // Whoever needs you has the least time.
    limit = open ? { text: `${open.squad.name} can hold`, seconds: Math.max(0, open.left) } : { text: 'Next launch', seconds: m.toLine };
  } else if (m instanceof RadarHunt) {
    const known = m.standing.filter(u => u.mark).length, out = m.total - m.standing.length;
    drafts.push(['area', 'Find the radars', 'Follow STEER to AREA. Climb above the ridges for a moment: your receiver gives the direction of the radar that is on. Fly across that direction, and its mark gets smaller.'],
      ['job', `Destroy ${plural(m.total, 'radar')}`, `Q chooses a mark, also from memory. Hide on the blue ground of the map, climb, fire and hide again. J sends Two. ${out ? big(count(out)) : 'None'} destroyed so far.`]);
    now = known || out ? 'job' : 'area';
    for (const u of m.units) if (u.what === 'radar') {
      const t = u.gone ? null : m.trace(u);
      foe(u.name, u.gone ? 'Out of action' : !t ? 'Not found yet' : t.live ? t.reach > 1000 ? 'Heard now, place unsure' : 'Heard now' : `Last known ${ago(t).toLowerCase()}`, !u.gone, t?.pos ?? null);
    }
  } else if (m instanceof Shadow) {
    const all = m.fighters.filter(b => !b.gone), seen = all.filter(b => m.present(b) && m.placed(b.id)), heard = m.circles[0], n = m.inbound.length, post = m.command, many = m.fighters.length > 1, told = m.reports.some(r => r.told <= m.clock) || m.found !== null;
    drafts.push(['wait', 'Choose a fjord to watch', 'The bands on the map are the ways it may take. They fade while you or Two look into them, and come back later. J, then 8 sends Two to another fjord.'],
      ['hunt', 'Follow the reports', 'Each call says where it was heard, and which way it went. It is further on by now: cut it off. It hears your radar and may change its way. The infrared sensor does not give you away.'],
      ['job', n ? 'Stop its missiles' : 'Get behind it', 'From the front your missiles hardly hold it. J, then 1 lets Two attack as well. Driving it away is enough. Once it has fired, its missiles come first: the cannon can stop them too.']);
    now = seen.length || n ? 'job' : told ? 'hunt' : 'wait';
    add('POST', 'our command post', post.hits > m.rules.stands ? 'Destroyed' : post.hits ? 'Hit, but it still works' : 'Not hit', post.pos, post.hits > 0); Object.assign(parties.at(-1)!, { place: true, brief: true });
    foe(many ? 'SU-57S' : 'SU-57', seen.length ? seen.length > 1 ? 'Both in contact' : 'In contact' : !all.length ? 'Gone' : heard ? `Heard near ${heard.report.place}` : told ? 'Lost again' : 'Not heard yet', seen.length > 0, seen[0]?.pos ?? (all.length ? heard?.pos : null) ?? null);
    if (n) { foe('MISSILES', `${n} flying at the post`, true, m.inbound[0].pos); limit = { text: 'Missiles hit', seconds: Math.min(...m.inbound.map(d => Math.hypot(d.pos.x - post.pos.x, d.pos.z - post.pos.z))) / SHADOW.missile.speed }; }
    else if (m.coming.length) limit = { text: 'Earliest attack', seconds: m.soonest };
  } else if (m instanceof Rooks) {
    const near = m.coming.filter(b => m.found(b.id) || m.shared(b.id)), areas = m.circles.length, more = m.rules.allow - m.drops;
    drafts.push(['front', 'Fly to the front', 'Follow STEER to FRONT. People on the ground call when they hear engines. Two or three minutes may pass.'], ['job', 'Find and stop them', `Search inside the circle on the map, with radar, camera and eyes. Q changes the area or the target. J sends Two to search somewhere else, and to attack once they are found. The troops can stand ${count(Math.max(0, more))} more.`]);
    now = m.called ? 'job' : 'front';
    for (const p of m.positions) { add(p.name.toUpperCase(), 'our troops', p.hits ? `Bombed ${p.hits === 1 ? 'once' : `${p.hits} times`}` : 'Not attacked', p.pos, p.hits > 0); Object.assign(parties.at(-1)!, { place: true, brief: true }); }
    foe('SU-25S', near.length ? `${near.length} in sight` : areas ? `Heard in ${areas === 1 ? 'one area' : `${areas} areas`}` : m.called ? 'No engines heard' : 'Not heard yet', near.length > 0 || areas > 0, near[0]?.pos ?? m.circles[0]?.pos ?? null);
  } else if (m instanceof GlideHunt || m instanceof Heavies) {
    const n = m.coming.length, foes = m instanceof GlideHunt ? m.fighters.filter(b => !b.gone && b.plan !== 'leave') : m.fighters.filter(b => !b.gone && b.plan !== 'leave' && m.shows(b)), g = m.cover, night = m instanceof LongNight ? m : null, road = m instanceof RoadBase ? m : null;
    // On the long night the others come only for the last part.
    if (night) drafts.push(['drones', 'Stop the drones', 'Use the cannon on them, and let decoys fly. Save missiles for later.'], ['cruise', 'Stop cruise missiles', 'They are fast: be ahead of them. In a quiet minute, land and rearm.']);
    const geese = m instanceof WildGeese ? m : null, meets = group(road ? null : g, geese ? 'Then they go ahead and fight the fighters.' : 'They take on the fighters, the bombers are yours.', foes.length ? 'Fighting their fighters' : 'Ready for their fighters');
    if (geese && g.sent) drafts.push(['wait', 'Hold for Falk', 'Circle at HOLD. Once Falk is in the dogfight, HOLD moves up behind it, so you see the fight ahead of you. Falk calls you when it is your turn. Q chooses a bomber if you want to go in at once.']);
    drafts.push(['job', 'Stop the bombers', m instanceof GlideHunt ? `Search the circle on the map with your radar, then choose a target with Q. Climb, and shoot from far away. If bombs are dropped, you can still shoot them down. The troops can stand ${count(Math.max(0, m.rules.allow - m.drops))} more. J sends Two after the fighters.` : `One missile hit sends a bomber home. Then stop what they have launched.${road ? ' Between the waves, land where the ground tells you to and rearm.' : geese && geese.rules.waves.length > 1 ? ' Between the waves, land and rearm.' : ''} J sends ${geese ? 'Two and Three after others' : 'Two after another one'}.`]);
    now = night && night.stage < 3 ? night.stage < 2 ? 'drones' : 'cruise' : meets && (!night || !night.danger.length) ? 'meet' : geese?.waiting ? 'wait' : 'job';
    if (m instanceof GlideHunt) add('POSITION', 'our troops', m.drops > m.rules.allow ? 'Lost' : m.drops < m.rules.allow ? `Can stand ${plural(m.rules.allow - m.drops, 'drop')}` : 'Cannot stand a drop', m.goal, m.drops >= m.rules.allow);
    else for (const p of m.places) {
      const more = p.stands - p.hits, shut = road && p === m.places[0] && road.closed;
      add(p.name.toUpperCase().slice(0, ROOM.name), '', more < 0 ? 'Out of action' : shut ? 'Runway closed for now' : more ? `Can stand ${plural(more, 'hit')}` : 'Cannot stand a hit', p.pos, more <= 0 || !!shut);
      parties.at(-1)!.place = true;
    }
    if (!night || night.stage >= 3) foe('BOMBERS', n ? Number.isFinite(m.toLine) ? `${n} coming, ${clock(m.toLine)} to go` : `${n} coming` : 'None left', n > 0, m instanceof GlideHunt ? m.coming.map(b => m.seenAt(m.prize + b.id)).find(Boolean) ?? m.circles[0]?.pos ?? null : m.coming[0]?.pos);
    if (m instanceof GlideHunt && m.inbound.length) foe('GLIDE BOMBS', `${m.inbound.length}, first in ${clock(m.toHit)}`, true, m.inbound.map(f => m.seenAt(m.first + f.id)).find(Boolean) ?? null);
    if (m instanceof Heavies && m.danger.length) foe('INCOMING', `${m.danger.length}, first in ${clock(Math.min(...m.danger.map(f => m.arrives(f))))}`);
    if (foes.length) foe('FIGHTERS', `${foes.length} in the air`, true, m instanceof GlideHunt ? foes.map(b => m.seenAt(b.id)).find(Boolean) ?? null : foes[0].pos);
  } else if (m instanceof Owl) {
    const b = m.owl, foes = m.coming, near = Math.hypot(b.pos.x - s.pos.x, b.pos.y - s.pos.y, b.pos.z - s.pos.z), many = m.baits.length > 1;
    drafts.push(['join', 'Join Uggla', 'Follow STEER and climb. The radar plane circles over the sea and waits for you.'], ['guard', 'Guard Uggla', 'Stay near it with your own radar silent (full stop): it sees for you, and guides your radar missiles. If something seems odd, look at it, or send Two (J, then 8).'], ['save', 'Keep them off Uggla', 'Its radar is off while they are near, so use your own. Those that you attack turn on you. J sends Two.']);
    if (m.sprungAt && !m.metAt) missed.add('join');
    now = m.sprungAt ? 'save' : m.metAt ? 'guard' : 'join';
    add('UGGLA', 'our radar plane', b.state === 'lost' ? 'Shot down' : b.state === 'safe' ? 'Safe near your airfield' : b.hurt ? 'Badly hit, flying home' : m.dark ? 'Radar off, running for home' : near < OWL.join ? 'On its post, sees for you' : 'Circling on its post', b.state === 'flying' ? b.pos : null, b.state === 'lost' || b.hurt || m.dark);
    if (m.cargo) add('CARGO 71', 'civil, to Copenhagen', m.sprungAt ? 'Turning away' : m.sweep() ? 'Coming past Uggla' : 'Flying on', m.cargo.pos);
    foe('FIGHTERS', !foes.length ? 'None seen' : m.sprungAt ? `${foes.length} attacking` : many ? 'Two far out, in and out' : 'One far out, in and out', m.sprungAt > 0 && foes.length > 0, foes[0]?.pos);
  } else if (m instanceof Escort) {
    const guest = m instanceof Defection ? m : null, { job } = m, out = m.out.some(b => b.leg === 'out'), foes = m.fighters.filter(b => !b.gone && b.plan !== 'leave' && m.shows(b)), them = job.words.them.replace(/^the /, '');
    if (guest) drafts.push(['find', 'Find Guest', 'Follow STEER. It is him if he carries no missiles and rocks his wings. Look before you fire.'], ['beside', 'Fly beside Guest', 'Stay near him and watch the radar. MiG-29s will come for him.'], ['fight', 'Stop the MiG-29s', 'They have heat seekers and a cannon only. Two groups come, one after the other. J sends Two.'], ['job', 'Bring Guest home', 'Your airfield covers him near home. He lands first, then you.']);
    else drafts.push(['join', `Join the ${them}`, 'Follow STEER. They do not wait for you.'], ['out', `Cover the ${them} out`, `Keep fighters away until ${job.cargo ? 'the load is dropped' : 'the missiles are launched'}. J sends Two after the fighters.`], ['job', `Cover the ${them} home`, 'Stay near, and draw the fighters onto you.']);
    if (guest && !guest.metAt) missed.add('find');
    const near = Math.min(...m.out.map(b => Math.hypot(b.pos.x - s.pos.x, b.pos.y - s.pos.y, b.pos.z - s.pos.z)));
    now = guest ? guest.coming.length ? 'fight' : !guest.metAt ? 'find' : guest.waiting === 2 ? 'beside' : guest.waiting ? 'fight' : 'job' : !out ? 'job' : near > 9000 ? 'join' : 'out';
    for (const b of m.bombers) {
      // Until you have recognised him, nobody can say where he is.
      if (guest && !guest.metAt) { add('GUEST', 'the defector', 'Not recognised yet'); continue; }
      add(guest ? 'GUEST' : b.name, '', b.state === 'lost' ? 'Shot down' : b.state === 'safe' ? 'Safe' : guest ? `Safe in ${clock(guest.toCover)}` : `${b.hurt ? 'Hit. ' : ''}${b.leg === 'out' ? `${job.cargo ? 'Drops' : 'Launches'} in ${clock(m.toLaunch)}` : 'Flying home'}`, b.state === 'flying' ? b.pos : null, b.state === 'lost' || b.hurt);
    }
    foe(guest ? 'MIG-29S' : 'FIGHTERS', foes.length ? `${foes.length} in the air` : 'None seen', foes.length > 0, foes[0]?.pos);
  } else {
    const kind = run.task.kind, tasks = briefing(run.task).task;
    // The orders from the briefing, without taking off and landing.
    drafts.push(['job', JOBS[kind] ?? 'Do the job', tasks.slice(0, -1).map(t => t.replace(/^Take off(, stay low)?( and|,) (.)/, (_, _low, _and, c: string) => c.toUpperCase())).map(t => /[.!?]$/.test(t) ? t : `${t}.`).join(' ')]);
    now = 'job';
    if (m instanceof SubHunt) for (const h of m.helos) add(`HELICOPTER ${h.id + 1}`, 'navy', Math.hypot(h.vel.x, h.vel.z) > 5 ? 'On its way' : 'Waiting for a spot', h.pos);
    if (m instanceof Boats) add('SHIP', m.ship.name, m.arrived ? `Hit ${m.arrived === 1 ? 'once' : `${m.arrived} times`}` : 'Not hit', m.ship.pos, m.arrived > 0);
    if (m instanceof Train && m.flyers.length) { const up = m.flown.filter(f => f.state !== 'home'), after = up.some(f => f.state === 'work'); foe('HELICOPTERS', !up.length ? 'None left' : after ? `${up.length} turning on you` : `${up.length} beside the train`, after, up[0]?.pos); }
    if (m instanceof Bridge) limit = { text: 'Second convoy', seconds: m.left };
  }
  drafts.push(m instanceof Northwester ? ['home', 'Fly home together', 'The other pairs join you. Press E until STEER shows the runway, and ask the tower (L) to land.'] : ['home', base === ROAD ? 'Land on the road' : 'Go home and land', 'Press E until STEER shows the runway, and ask the tower (L) to land.']);

  // Your wingman comes first: it is the one you can give orders to.
  for (const w of [...run.wings].reverse()) {
    const rails = w.armed ? w.missiles ? `${plural(w.missiles, 'missile')} left` : w.rounds > 0 && 'hunt' in m ? 'only the cannon left' : 'no missiles left' : 'unarmed', high = !s.onGround;
    parties.unshift({ name: w.who.voice, what: `${w.human ? 'your friend' : 'your wingman'}, ${rails}`, does: w.remote || w.landing ? w.doing : w.down || w.hurt || w.order !== 'join' ? w.doing : w.grounded ? 'Takes off with you' : !high && !w.climbing ? 'Circling, waiting for you' : Math.hypot(w.pos.x - s.pos.x, w.pos.z - s.pos.z) > 1500 ? 'Coming to your wing' : 'On your wing', where: w.down ? '' : where(w.pos), pos: w.down ? null : { ...w.pos }, side: 'friend', bad: w.hurt || w.down });
  }
  if (home) { now = 'home'; limit = null; } else if (off) now = 'off';
  const at = drafts.findIndex(d => d[0] === now), steps = drafts.map(([key, text, more], i): PlanStep => ({ key, text, more, state: i === at ? 'now' : i > at ? 'next' : missed.has(key) ? 'missed' : 'done' }));
  // The time matters while there is any.
  if (limit && !(limit.seconds >= 0 && Number.isFinite(limit.seconds))) limit = null;
  return { title: briefing(run.task).title, steps, at, parties, limit, heard: run.radio?.log.at(-1) ?? null };
}
