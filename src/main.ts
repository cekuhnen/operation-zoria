import { backHome, inPlace, lamp, outbound, wayIn, wayOut } from './sim/parking';
import { SHELTER, inShelter, slide, berthOf } from './sim/shelter';
import { press, settle, shown, shutDown } from './sim/startup';
import { Sound } from './audio/engine';
import { Rival } from './audio/rival';
import { soundSpeed } from './sim/barrier';
import { CALLED, Speaker } from './audio/speaker';
import { strikeFilm } from './render/film';
import { paintedMemory } from './render/release';
import { Cockpit, jamText, warnings, type Warnings } from './cockpit/cockpit';
import { type Camera, readCamera } from './input/cameras';
import { FaceTracker } from './input/face';
import { type Reach, readReach } from './cockpit/away';
import { CalibrationCard } from './screens/calibrate';
import { Input } from './input/input';
import { MouseStick } from './input/mouse';
import { Touch } from './input/touch';
import { said, ways } from './input/wording';
import { type Units, inUnits, setUnits, units, withUnits } from './input/units';
import { type MapData, ROAD_LIFT } from './render/realMap';
import type { WaterData } from './render/waters';
import { showWaters, showFrontier } from './screens/map';
import { smokeAtYou, smokeOf } from './render/streaks';
import { Vapour } from './sim/vapour';
import { Contrails } from './sim/contrails';
import { GunSmoke, drawn } from './sim/gunSmoke';
import { FlareSmoke } from './sim/flareSmoke';
import { Clearings } from './render/clearings';
import { World, isCockpit, type Plane, type Scene, type View } from './render/world';
import { stickFrom, surfacesFor } from './render/surfaces';
import { nationOf } from './sim/pair';
import { REGIONS, STATION, type Region, groundHeight, FIELD, region, setRegion, useLakes } from './sim/terrain';
import { bomberAttitude } from './sim/bomber';
import { fighterAttitude } from './sim/fighter';
import { SubHunt } from './sim/hunt';
import { CABLE, SilentShip } from './sim/silent';
import { type Fix, Intercept } from './sim/intercept';
import { Aftermath } from './sim/aftermath';
import { EJECTED, Ejection, SURE } from './sim/eject';
import { ClimbOut, type Pose } from './sim/climbOut';
import { Follow, callIt } from './sim/follow';
import { LENS, lookThrough, showsHeat, worthShowing } from './sim/lens';
import { Radar } from './sim/radar';
import { type Ally, ahead, flies, holding } from './cockpit/contacts';
import { PAGES, type Page } from './cockpit/pages';
import { Eyes, type Sight } from './cockpit/eyes';
import { type MissionPlan, planOf } from './sim/plan';
import { openPause, setUpPause, showPause } from './screens/pauseCard';
import { planCard } from './screens/planCard';
import { rewriteManual, setUpManual, showManual } from './screens/manual';
import { Keeper, handOver } from './screens/backup';
import { CameraChoice } from './screens/camera';
import { DETAILS, SCENERIES, keep, kept, linesOf, openPreferences, placePreferences, sceneryOf, setUpPreferences, showPreferences } from './screens/preferences';
import { best, readBackup } from './sim/pilots';
import { OrderMenu } from './screens/orderMenu';
import type { Win } from './cockpit/windows';
import { setUpArrange } from './screens/arrange';
import { type Drop, dropped, jump } from './sim/jump';
import { STORES, loadout } from './sim/loadout';
import { type Missile, SEEKERS, SKIM, bombMark, muzzle, rocketMark } from './sim/weapons';
import { Armed } from './sim/armed';
import { Partner } from './sim/partner';
import { Together } from './sim/together';
import { invited, leaveRoom, offer, paint, paired, room as pair, setUpFriend } from './screens/friend';
import { banditAttitude } from './sim/bandit';
import { Duel } from './sim/duel';
import { Defection } from './sim/defection';
import { Escort } from './sim/escort';
import { BearHunt } from './sim/bearHunt';
import { COURSES, type CourseId, Lesson, type Part, trainedWell } from './sim/lesson';
import { DRILLS, type DrillId, Range } from './sim/range';
import { Raid, STORE } from './sim/raid';
import { LowRaid } from './sim/lowRaid';
import { Column, type Vehicle, tall } from './sim/column';
import { tallRadar } from './sim/radarHunt';
import { RadarHunt } from './sim/radarHunt';
import { Beachhead } from './sim/beachhead';
import { Corridor } from './sim/corridor';
import { Four } from './sim/four';
import { AIRFIELD, useBase } from './sim/terrain';
import { BorderRaid, type What, tallOf } from './sim/border';
import { PARKED, type Plan, SU34, SU35 } from './sim/airframe';
import { parkedLook } from './sim/parked';
import { Depot } from './sim/depot';
import { Airfield } from './sim/airfield';
import { GlideHunt } from './sim/glideHunt';
import { Rooks } from './sim/rooks';
import { Shadow } from './sim/shadow';
import { Heavies } from './sim/heavies';
import { Northwester } from './sim/northwester';
import { LongNight } from './sim/longNight';
import { Advance } from './sim/advance';
import { fragile } from './sim/breakup';
import { Bridge } from './sim/bridge';
import { Flown } from './sim/flyers';
import { Hornets } from './sim/hornets';
import { Rescue } from './sim/rescue';
import { Ghost } from './sim/ghost';
import { Train } from './sim/train';
import { CIRCLE, CircleHold } from './sim/circleHold';
import { SearchCamera, aheadOf } from './sim/searchCamera';
import { HEAT } from './render/closeUp';
import { Command } from './sim/command';
import { GroundFire } from './sim/groundFire';
import { Strike } from './sim/strike';
import { Boats } from './sim/boats';
import { Radio, type Voice } from './sim/radio';
import { Tower } from './sim/tower';
import { UnderFire, clockTo } from './sim/underFire';
import { Sortie, type Task, crewTime, placeOf, leadsOn } from './sim/sortie';
import { SKY_NAMES, nextSky, usualSky } from './sim/skies';
import { ArmingBay } from './render/bay';
import { BriefingRoom } from './render/briefing';
import { OperationsRoom } from './render/operations';
import { ReadyRoom, SPOTS, type Spot } from './render/lobby';
import { Gaze } from './screens/lookout';
import { type Table, onTable } from './screens/map';
import { chosenLoad, crewLoad, briefSigns, onLoad, placeTags, setUpScreens, showArming, showBriefing, debriefSigns, replay, showDebrief, showSigns, withWing } from './screens/screens';
import { LockerRoom } from './render/locker';
import { learn, learnt, showLobby, lockers, chosenPlace, regionPins, choosePlace, currentLevel, freeSky, trained, leavePilots, log, setUpCareer, setUpSchool, showEurope, showPilots, showSchool, untrained } from './screens/career';
import { backToCampaigns, focusCampaign, forgetCampaign, frontPins, leaveCampaign, openCampaign, setUpCampaign, showCampaigns } from './screens/campaign';
import { aftermath } from './sim/campaign';
import { Scope, passes } from './screens/scope';
import { fovAt } from './render/world';
import { BACK, EYE } from './cockpit/seat';
import { layout as stage } from './cockpit/layout';
import { INTRO_SECONDS, MUSIC_FROM, SUN_SIDE, TITLE_AT, FILM_CUTS, type Frame, introAt, musicAt } from './sim/intro';
import { safeHeight } from './sim/nav';
import { TANK } from './sim/fuel';
import { smoulder } from './sim/scars';
import { GunAim } from './sim/gunAim';
import { Legs } from './sim/legs';
import { endure, fresh, held, sight } from './sim/strain';
import { showSight } from './screens/sight';
import { WHEELS, rough, soil } from './sim/paving';
import { type Controls, type Flight, STEP, axes, createFlight, defaultTuning, gearState, headingOf, running as engineRuns, step } from './sim/flight';
import { type Vec3, clamp, fromHeadingPitch, len, lerp, qmul, qnorm, rotate, scale, smooth, v3 } from './sim/math';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = (id: string) => $<HTMLCanvasElement>(id);

const world = new World(canvas('world'));
const cockpit = new Cockpit(canvas('behind'), canvas('panel'), canvas('front'));
world.room = cockpit.room;
const input = new Input();
const touch = new Touch($('touch'), input);
const sound = new Sound(), rival = new Rival();
/** Reads the radio calls aloud, on devices that have his voice. */
const speaker = new Speaker();
const hear = (from: Voice, words: string) => { const text = inUnits(words), voice = speaker.say(from, text, () => sound.over(), sound.hearing); sound.radio(from, text, voice); };
/** Turns the pilot's head with the player's own. Off at every start, because it needs the camera. */
const face = new FaceTracker(why => { showTracking(why); if (mode === 'flying') say(why, 5); }, () => showPreferences());
const tuning = { ...defaultTuning };

let flight = createFlight('runway');
/** What the G do to you. */
let strain = fresh();
/** You have been told once on this flight why it gets dark. */
let toldStrain = false;
/** You were told that the grass is too rough for this speed, and until when that holds. */
let toldRough = -Infinity;
/** The mission being planned or flown. Its seed lets R restart exactly the same one. */
let task: Task | null = null;
let sortie: Sortie | null = null;
/** No room is needed between the trees. */
const clearings = new Clearings();
const SHUT: Bridge['open'] = [];
let mission: Intercept | Raid | LowRaid | Duel | Strike | SubHunt | Boats | Column | SilentShip | RadarHunt | Corridor | Four | Depot | Train | Command | Airfield | Advance | Bridge | Rescue | Hornets | Rooks | Lesson | Range | null = null;
/** You have left the jet: the canopy, you in the seat or below the parachute, and what the jet sounds like without you. */
let exit: { out: Ejection; heard: Flight; turn: Vec3 | null } | null = null;
/** You are parked, and the canopy opens for you to climb out. */
let climb: ClimbOut | null = null;
/** When the handle was pulled for the first time. The second pull fires the seat. */
let sure = -Infinity;
let before = snapshot();
/** Vapour behind everyone who turns hard, in every kind of flight. */
const vapour = new Vapour(), contrails = new Contrails(), gunSmoke = new GunSmoke(), flareSmoke = new FlareSmoke(), self = (p: { pos: Vec3; att: typeof flight.att }) => ({ key: 'you', kind: 'gripen', pos: p.pos, att: p.att });
let start: 'runway' | 'air' = 'runway';
/** Brightness of the cockpit frame now on the page. */
let dimmed = 1;
let view: View = 'front';
/** Following the target with the eyes, once switched on. */
const eyes = new Eyes();
let mode: 'loading' | 'intro' | 'lobby' | 'school' | 'europe' | 'campaign' | 'pilots' | 'board' | 'manual' | 'lookout' | 'brief' | 'arming' | 'boarding' | 'flying' | 'paused' | 'arrange' | 'over' | 'debrief' = 'loading';
/** The chunky retro picture is a choice; the smooth one is standard. */
let pixels = kept('pixels', ['on', 'off'], 'off') === 'on';
/** What the player has chosen on the notice board and what is not kept anywhere else. */
const prefs = { detail: kept('detail', DETAILS, 'auto'), scenery: kept('scenery', SCENERIES, 'simple'), aim: kept('aim', ['on', 'off'], 'on'), statistics: kept('statistics', ['on', 'off'], 'off'), eyes: kept('eyes', ['key', 'start'], 'key'), head: kept('head', ['on', 'off'], 'off'), camera: null as Camera | null };
try { prefs.camera = readCamera(localStorage.getItem('camera')); } catch { /* storage is optional */ }
/** How far this player turns the head, once calibrated. */
let reach: Reach | null = null;
try { face.reach = reach = readReach(localStorage.getItem('head-reach')); } catch { /* storage is optional */ }
face.fine = kept('head-fine', ['on', 'off'], 'on') === 'on';
world.shadowed = kept('shadows', ['on', 'off'], 'on') === 'on';
input.invertPitch = kept('stick', ['pull', 'push'], 'pull') === 'push';
sound.muted = speaker.muted = kept('sound', ['on', 'off'], 'on') === 'off';
speaker.on = kept('voice', ['on', 'off'], 'on') === 'on';
setUnits(kept<Units>('units', ['metric', 'air'], 'metric'));
/** The controls and tips on the pause card stand in the page, written in knots and feet. */
const written = (() => { const all: [Node, string][] = [], walk = document.createTreeWalker($('controls'), NodeFilter.SHOW_TEXT); while (walk.nextNode()) { const text = walk.currentNode.textContent ?? ''; if (/\d (knots|feet)\b/.test(text)) all.push([walk.currentNode, text]); } return all; })();
withUnits(() => { for (const [node, text] of written) node.textContent = inUnits(text); rewriteManual(); });
/** The 3D cockpit is standard; the painted one is a choice. */
try { cockpit.deep = localStorage.getItem('cockpit') !== 'painted'; } catch { /* storage is optional */ }
cockpit.likeHud = kept('helmet', ['own', 'hud'], 'own') === 'hud';
/** Sitting back is standard; leaning forward to the head-up display is a choice. */
world.head3d.back = true;
try { world.head3d.back = localStorage.getItem('seat') !== 'forward'; } catch { /* storage is optional */ }
let warn: Warnings = warnings(flight);
let practice = false;
let idleRadar = new Radar();
/** The radio and tower of a free flight. Missions and training have their own. */
let freeRadio = new Radio(), freeTower = new Tower(freeRadio);
const talk = () => sortie ?? (mission instanceof Lesson ? mission : { radio: freeRadio, tower: freeTower });
/** How many times faster than normal the game runs. */
let pace: 1 | 2 | 4 = 1;
let landedShown = false;
/** The tower is leading you to the runway. */
let leading = false;
/** What you steered to before the tower led you, for when you stop it. */
let steered: { follow: boolean; waypoint: number } | null = null;
/** The fight is over, but STEER stays on the enemy you were after: which one, and until when if you lose it. */
let staying: { on: number; until: number } | null = null;
/** The launchers are gone but the second target still stands. */
let secondUp = false;
/** The map has zoomed in on the search area once. */
let closeMap = false;
let messageUntil = 0;
/** Radio calls already announced with a click. */
let heard = 0;

/** What a parked jet really consists of, for showing its damage. */
const PARKS: Partial<Record<What, Plan>> = { bomber: SU34, alert: SU35, mock: PARKED };
/** Length in metres of everything the target camera can look at. */
const SIZES: Partial<Record<Plane['kind'], number>> = { drone: 3.5, decoy: 3, jet: 3.5, cruise: 7.5, su35: 22, su57: 20, mig31: 22, su24: 22, su34: 23, su25: 15, redsu25: 15, mocksu34: 23, mig29: 17, redmig29: 17, f16: 15, fuelstore: 28, tower: 18, tp84: 32, globaleye: 30, cargojet: 55, gripen: 15, f35: 16, tu95: 50, launcher: 10, truck: 10, tank: 9, apc: 8, dugtank: 10, dugapc: 10, gunship: 15, hind: 17, cargo: 9, sam: 9, mast: 9, flak: 8, pickup: 6, radar: 10, gun: 8, depot: 26, bunker: 26, fullbunker: 26, bay: 20, fullbay: 20, post: 34, camp: 30, locomotive: 17, boxcar: 14, tankcar: 13, flatcar: 14, dummycar: 14, launchcar: 14, sheetcar: 14, emptycar: 14, pantsircar: 15, flakcar: 14, bridge: 60, longbridge: 90, landing: 112, warship: 130, submarine: 74, boat: 8, missileboat: 8, freighter: 145, silent: 145, tanker: 175, ferry: 122, trawler: 28 };
const BODY = { tank: 'tank', apc: 'apc', truck: 'cargo', sam: 'sam', flak: 'flak', pickup: 'pickup' } as const satisfies Record<Vehicle['what'], Plane['kind']>;
const RANGE_BODY = { drone: 'drone', bomber: 'tu95', boat: 'boat', landing: 'landing', warship: 'warship', tank: 'tank', apc: 'apc', truck: 'cargo', bunker: 'bunker', fuel: 'fuelstore', gun: 'gun', radar: 'mast', sam: 'sam', flak: 'flak', tower: 'tower' } as const satisfies Record<Range['things'][number]['what'], Plane['kind']>;
/** The camera picture the pilot chose for this flight: heat or colour. Null follows the light. */
let heat: boolean | null = null;
/** Searching, the camera shows heat unless the pilot wants colours. */
const hot = () => showsHeat(heat, finder.on || world.dark);
function otherLens() { heat = !hot(); say(heat ? 'Camera: heat' : 'Camera: colour', 2); }
/** The autopilot that flies a level circle, and the camera in your own hands. The arrow keys move the camera while the jet circles by itself. */
const ring = new CircleHold(), finder = new SearchCamera();
/** The command post: you can search for it only with the camera, so the jet circles for you. */
const seekable = () => mission instanceof Command && mission.phase === 'strike' ? mission : null;
/** The camera can be taken into your own hands on every flight, in the air. */
const filming = () => !flight.onGround && !flight.crashed && !falling() && !exit;
/** Something lies here that can be marked or chosen under the cross. */
const markable = () => !!seekable() || mission instanceof GroundFire && mission.searches;
/** Where the camera begins: on your target, if that is on the ground, or else ahead of you. */
function firstLook(): { at: Vec3; anew: boolean } {
  const fix = mission?.fix(flight);
  if (fix && !['FLY TO', 'SONAR'].includes(fix.source) && fix.pos.y - Math.max(0, groundHeight(fix.pos.x, fix.pos.z)) < 40 && !lookThrough(flight, fix.pos, 200).blind) return { at: fix.pos, anew: true };
  return { at: aheadOf(flight), anew: !!finder.look(flight).blind };
}
/** Fly a circle, or stop it. Returns whether the jet circles now. */
function circle(): boolean {
  if (ring.on) { ring.stop(); say(finder.on ? 'You are flying. The camera holds its spot' : 'You are flying again', 3); return false; }
  const no = ring.start(flight, (finder.on || seekable() ? finder.at : null) ?? seekable()?.circle.pos ?? null);
  mouse.centre();
  say(no || (finder.on ? 'Circling. The arrow keys move the camera' : `Circling at ${(Math.round(flight.pos.y * 3.281 / 50) * 50).toLocaleString('en-US')} feet. Move the stick to fly again`), 3);
  return !no;
}
/** Take the camera into your hands, or put it away. */
function seek() {
  if (finder.on) { finder.close(); mouse.centre(); say(ring.on ? 'Camera off. Still circling: move the stick to fly' : 'Camera off', 3); return; }
  const m = seekable();
  if (!filming()) { say('The camera works in the air', 3); return; }
  if (!m) {
    // In the middle of a mission the jet stays in your own hands.
    const { at, anew } = firstLook();
    finder.open(at, anew); mouse.centre();
    if (!isCockpit(view)) view = 'front';
    say(ring.on ? 'Arrow keys move the camera, + and - zoom. Shift+F ends' : 'Click in the picture to move the camera, + and - zoom. Shift+O circles, Shift+F ends', 6);
    return;
  }
  if (!ring.on) { const no = ring.start(flight, finder.at ?? m.circle.pos); if (no) { say(no.replace('You can circle', 'The search camera works'), 3); return; } }
  finder.open(m.circle.pos); mouse.centre(); cockpit.zoomIn(2);
  if (!isCockpit(view)) view = 'front';
  say('Arrow keys move the camera, + and - zoom, Space marks. Shift+F ends', 6);
}
function markSpot() {
  const m = seekable();
  if (!finder.at) return;
  const { blind } = finder.look(flight, world.overcast);
  if (!m) {
    const id = mission instanceof GroundFire ? mission.under() : null;
    if (blind || id === null) say(blind ? `The camera sees nothing there: ${blind.toLowerCase()}` : 'Nothing found under the cross yet', 3); else choose(id);
    return;
  }
  say(blind ? `The camera sees nothing there: ${blind.toLowerCase()}` : m.mark(finder.at), 3);
}
/** What marks the spot under the cross, and whether only while the jet circles by itself. */
const MARK_KEYS: Record<string, boolean> = { Mark: false, Enter: false, NumpadEnter: false, Space: true };
/** What takes the jet out of its circle, or the camera out of your hands. */
function mind() {
  if (finder.on && !filming()) finder.close();
  if (!ring.on) return;
  const c = input.controls, missile = mission instanceof UnderFire && !!mission.threat(flight);
  const why = missile ? 'Missile! You are flying' : flight.onGround || flight.crashed || flight.gear || falling() || strain.out > 0 ? ' ' : !engineRuns(flight) ? 'The engine is off: you are flying' : flight.stalled ? 'Too slow: you are flying' : !finder.on && Math.max(Math.abs(c.pitch), Math.abs(c.roll)) > CIRCLE.stick ? 'You are flying again' : '';
  if (!why) return;
  ring.stop(); if (missile) finder.close();
  if (why.trim()) say(why, 3);
}
/** What the camera watched last, so that it can stay a moment when the target is hit. */
let watched: { key: string; pos: Vec3; size: number; until: number } | null = null;
/** What stands or flies where the target is reported. */
function bodyOf(wanted: Fix, planes: Plane[]): Plane | undefined {
  // A report by radio is enough for something that stands on the ground, but not for an aircraft.
  const far = (p: Plane) => Math.hypot(p.pos.x - wanted.pos.x, p.pos.y - wanted.pos.y, p.pos.z - wanted.pos.z);
  // The infrared sensor only guesses the distance, so the camera looks along a longer stretch.
  const near = 900 + (wanted.source === 'IR' ? 0.2 * Math.hypot(wanted.pos.x - flight.pos.x, wanted.pos.z - flight.pos.z) : 0);
  if (wanted.name === 'RUNWAY') return { key: 'runway', kind: 'depot', pos: wanted.pos, att: flight.att };
  if (wanted.source === 'GROUND' && !(mission instanceof GroundFire || mission instanceof SubHunt || mission instanceof SilentShip)) return undefined;
  return planes.filter(p => SIZES[p.kind] && p.key !== 'two' && p.key !== 'three' && !p.dead && far(p) < near).sort((a, b) => far(a) - far(b))[0];
}
/** Keeps the tactical view and the view that follows a target there for a moment after it was destroyed. */
const impact = new Aftermath();
/** The outside view behind a weapon you fired. */
const rider = new Follow();
function linger(fix: Fix | null, planes: Plane[]) {
  if (!mission || flight.onGround || flight.crashed) { impact.clear(); return; }
  const target = fix && fix.name !== 'RUNWAY' && !['SEARCH', 'SONAR', 'FLY TO'].includes(fix.source) ? bodyOf(fix, planes) : null;
  impact.watch(flight.time, target ?? null, planes, mission instanceof Armed ? mission.wrecks.map(w => w.key) : []);
}
/** What the eyes can follow: the target, or for a moment what is left of it. */
function inEyes(fix: Fix | null): Sight | null {
  const chosen = mission instanceof Armed ? mission.selected : 0;
  if (impact.at) return { key: chosen, place: false, at: impact.at };
  return fix && { key: ['SEARCH', 'SONAR', 'FLY TO'].includes(fix.source) ? fix.source : chosen, place: ['SEARCH', 'SONAR', 'FLY TO'].includes(fix.source), at: fix.pos };
}
/** The picture for the chosen target, wherever the pilot is steering: after the last hit STEER goes to HOME, but there may be more to attack. */
function aimCamera(fix: Fix | null, planes: Plane[]) {
  if (!mission || flight.onGround || flight.crashed) return watched = null;
  const wanted = fix && !['SEARCH', 'SONAR', 'FLY TO'].includes(fix.source) ? fix : null;
  if (watched) {
    const still = watched.key === 'runway' ? wanted?.name === 'RUNWAY' : planes.find(p => p.key === watched!.key && !p.dead);
    if (still) { if (!wanted) watched = null; else watched.until = flight.time + LENS.hold; }
    else if (flight.time < watched.until + (planes.some(p => p.key === watched!.key) ? 5 : 0)) {
      // Follow it down for a moment, a little longer while there is something falling.
      watched.pos = planes.find(p => p.key === watched!.key)?.pos ?? watched.pos;
      const look = lookThrough(flight, watched.pos, watched.size, world.overcast);
      if (!look.blind) return { ...look, at: watched.pos, late: true };
    } else watched = null;
  }
  if (!wanted) return null;
  const found = bodyOf(wanted, planes);
  // Close behind or ahead of a ship, the camera looks at that end of it.
  const part = found && mission instanceof SilentShip ? mission.detail(flight) : null;
  const size = part?.size ?? (found ? SIZES[found.kind]! : 1), spot = part?.pos ?? found?.pos ?? null, look = lookThrough(flight, spot, size, world.overcast);
  if (found && !look.blind) watched = { key: found.key, pos: spot!, size, until: flight.time + LENS.hold };
  else watched = null;
  return worthShowing(look, cockpit.follow) ? { ...look, at: spot, late: false } : null;
}

/** Everything else in the air. Keys stay the same from step to step, so motion can be smoothed. */
type Seen = Plane & { brake?: boolean };
/** What was shot down goes on falling, in place of the aircraft it was. */
function wrecks(): Seen[] {
  if (!(mission instanceof Armed)) return [];
  const chutes = mission instanceof UnderFire ? [...mission.chutes.entries()] : [];
  return [...mission.wrecks.map(w => ({ key: w.key, /* Theirs are attack helicopters. Only the rescue helicopter is a grey one. */ kind: w.kind === 'helo' && w.key !== 'leleka' ? 'gunship' as const : w.kind, pos: { ...w.pos }, att: { ...w.att }, dead: true, frame: w.frame, torn: w.torn, still: fragile(w.kind) && w.how !== 'guidance' })),
    ...chutes.map(([n, pos]) => ({ key: `chute${n}`, kind: 'chute' as const, pos: { ...pos }, att: fromHeadingPitch(0, Math.sin(mission!.time * 1.1 + n) * 0.12), dead: true }))];
}
/** The power at which your friends' engines are drawn in the air. */
const CRUISE = 0.7;
/** Your own jet is lost, and you see your friend's instead. */
function watching() { return sortie?.watching ? sortie.link?.partner ?? null : null; }
/** The jet that you sit in or look at. */
function seat(): Pick<Flight, 'pos' | 'att'> { return watching() ?? flight; }
/** Your jet was shot down and is still falling. */
const falling = () => !exit && !flight.crashed && mission instanceof UnderFire && !mission.watching ? mission.doom : null;
function leaving(): Seen[] {
  if (!exit) return [];
  const { out } = exit;
  return [{ key: 'lid', kind: 'lid', pos: { ...out.lid.pos }, att: { ...out.lid.att }, dead: true }, ...(out.stage === 'canopy' ? [] : [{ key: 'ejected', kind: 'ejected' as const, pos: { ...out.pos }, att: { ...out.att }, dead: true, still: !!out.fate, left: out.open }])];
}
function handle() {
  const now = performance.now() / 1000;
  // In a falling jet there is no time to ask.
  if (!falling() && now - sure > SURE) { sure = now; say('Press Shift+E again to eject', SURE); return; }
  sure = -Infinity;
  sound.eject();
  // Two players: you see your friend's jet at once, as after every other loss.
  if (sortie?.link) { flight.crashed = EJECTED; return; }
  exit = { out: new Ejection(flight, input.controls), heard: { ...flight }, turn: null };
  sortie?.eject(flight, exit.out);
  view = 'chase'; world.orbit = { yaw: 0, pitch: 0 }; pace = 1; strain = fresh(); guided = null;
  eyes.stop(); impact.clear(); rider.stop(); orders.hide(); input.trigger = input.launching = false;
  before = snapshot(); say('');
}
/** Parked in your own place with everything off, and nothing left to do: you may climb out. */
const parked = () => !climb && !exit && !flight.crashed && !watching() && inPlace(flight) && input.controls.dead && flight.awake <= 0 && (sortie ? !!sortie.ending : !mission);
/** The handle of the canopy, or its key. */
function openCanopy() {
  if (climb) return;
  if (!parked()) { say(!flight.onGround ? 'The canopy stays shut in the air' : !inPlace(flight) ? 'The canopy opens once you are parked in your shelter' : !input.controls.dead || flight.awake > 0 ? 'First switch everything off (Shift+S)' : 'The mission is not over yet', 3); return; }
  climb = new ClimbOut(!cockpit.seated, still.matches, mission instanceof UnderFire ? mission.damage : undefined);
  if (sortie) sortie.climbing = true;
  if (!isCockpit(view)) view = 'front';
  eyes.stop(); orders.hide(); rider.stop(); pace = 1; say('', 0);
}
/** You stand beside your jet, or do not want to see the rest. */
function climbedOut() {
  if (!climb) return;
  climb = null; sound.climbed();
  if (sortie) { sortie.climbing = false; sortie.leave(); } else setMode('over', 'Parked, and everything is off. Fly again?');
}
/** How you sit and look now, for the camera that leaves the seat from there. */
function seatedPose(): Pose {
  const h = world.head3d, d = axes(h.q).fwd, { lean } = h;
  return { eye: v3(EYE.x + lean.x, EYE.y + lean.y, EYE.z + lean.z), yaw: Math.atan2(-d.x, -d.z), pitch: Math.asin(clamp(d.y, -1, 1)), fov: fovAt(h.zoom), middle: h.middle(stage.hud.center[1]) };
}
/** One step after you have left: the jet flies on by itself, and everybody else goes on as before. */
function alone() {
  const { out } = exit!, open = out.stage, blasts = mission instanceof Armed ? mission.blasts.at(-1)?.id ?? -1 : -1, down = flight.crashed;
  vapour.step([self(before), ...before.planes], STEP, p => world.damp(p));
  contrails.step([self(before), ...before.planes], STEP);
  step(flight, controls(), tuning);
  if (sortie) sortie.step(flight, STEP); else if (mission instanceof Range && !flight.crashed) mission.step(flight, STEP);
  if (mission instanceof Armed) {
    gunSmoke.step(ourRounds(mission), STEP, theirRounds(mission));
    flareSmoke.step(mission instanceof UnderFire || mission instanceof LowRaid ? mission.flares : [], STEP);
    mission.news = '';
  }
  const off = (p: Vec3) => len(v3(p.x - out.pos.x, p.y - out.pos.y, p.z - out.pos.z));
  if (flight.crashed && !down) {
    // Without weapons on board nobody else draws or sounds the crash.
    // A jet that was shot down has already blown up by itself.
    if (mission instanceof Armed) { if (!mission.blasts.some(b => b.id > blasts && Math.hypot(b.pos.x - flight.pos.x, b.pos.y - flight.pos.y, b.pos.z - flight.pos.z) < 30)) mission.goOff(flight.pos, 24); } else sound.explosion(off(flight.pos), 24);
    exit!.heard = { ...flight, crashed: null, vel: v3(), power: 0, burning: false, spin: 0, starting: false };
  } else if (!flight.crashed) Object.assign(exit!.heard, flight);
  if (mission instanceof Armed) for (const b of mission.blasts.filter(b => b.id > blasts).slice(-3)) sound.explosion(off(b.pos), b.size);
  out.step(flight, STEP);
  if (open !== 'chute' && out.stage === 'chute') sound.billow();
  if (out.over) landedAlone();
}
/** What there was to see is over, or you do not want to see it. */
function landedAlone() {
  if (!exit) return;
  flight.crashed = EJECTED;
  if (sortie) { exit.out.finish(flight); toDebrief(); } else setMode('over', `${EJECTED}. Try again?`);
}
function traffic(): Seen[] {
  return [...enemies(), ...leaving(), ...wrecks(), ...(sortie?.wings ?? []).filter(w => !w.down && w !== watching()).map((w): Plane => ({ key: w.who.name.toLowerCase(), kind: 'gripen', pos: { ...w.pos }, att: w.att, gear: w.gear, burning: w.thrusts, power: w.landing?.stage === 'parked' || w.taxi && !w.taxi.awake ? undefined : w.grounded ? 0 : w.engine.power, stores: twoLoad(w.missiles), frame: w.damage, ...(w instanceof Partner && w.human ? { burning: w.burning, power: w.power, stores: w.stores ?? twoLoad(w.missiles) } : {}) }))];
}
const near = (p: Vec3) => Math.hypot(p.x - flight.pos.x, p.z - flight.pos.z) < 30000;
/** Two's missiles hang on the wingtips, or under the wings when they are ground missiles. */
const twoLoad = (n: number) => loadout(n, false, mission instanceof Beachhead ? 'gbu' : mission instanceof Command || mission instanceof GroundFire || mission instanceof Boats ? 'ag' : 'ir');
const shots = (list: Missile[]): Seen[] => list.filter(m => !m.spent).map(m => ({ key: `missile${m.id}`, kind: m.own?.by ? 'long' : !m.kind || m.kind === 'ir' ? 'missile' : m.kind, pos: { ...m.pos }, att: fighterAttitude({ ...m, bank: 0 }) }));
function enemies(): Seen[] {
  if (mission instanceof Lesson) return [
    ...(mission.drone ? [{ key: 'practice', kind: 'drone' as const, pos: { ...mission.drone.pos }, att: fighterAttitude(mission.drone) }] : []),
    ...mission.hulks.map(h => { const down = h.sunk === null ? 0 : mission!.time - h.sunk; return { h, down }; }).filter(q => q.down < 60).map(({ h, down }) => ({ key: `hulk${h.id}`, kind: 'freighter' as const, pos: { ...h.pos, y: -((down / 7) ** 2) }, att: fromHeadingPitch(h.heading, Math.min(0.5, down / 80)), dead: h.sunk !== null, still: true })),
    ...(mission.site ? [{ key: `range${mission.site.pos.x}`, kind: mission.site.afloat ? 'trawler' as const : 'mast' as const, pos: { ...mission.site.pos, y: mission.site.afloat ? 0 : mission.site.pos.y - 1 }, att: fromHeadingPitch(0.6, 0), still: mission.site.afloat }] : []),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (mission instanceof Range) { const m = mission; return [
    ...m.migs.up.map(b => ({ key: m.migs.key(`fighter${b.id}`), kind: m.migs.flies, pos: { ...b.pos }, att: banditAttitude(b), burning: b.throttle > 0.95 && len(b.vel) < 240, brake: b.brake, frame: b.frame })),
    ...m.things.filter(t => !(t.gone && (t.unit || t.body)) && near(t.pos)).map(t => {
      const down = m.surface && t.gone && m.sea ? m.time - t.goneAt : 0;
      return { t, down };
    }).filter(({ down }) => down < 60).map(({ t, down }) => ({ key: m.key(t), kind: RANGE_BODY[t.what], pos: { ...t.pos, y: t.pos.y - (down / 7) ** 2 + (m.drill === 'tanks' ? ROAD_LIFT : 0) }, att: down ? fromHeadingPitch(t.heading, Math.min(0.5, down / 80)) : m.attitude(t), dead: t.gone, frame: t.body ? t.frame : undefined, down: !!t.frame.lost, still: m.surface && len(t.vel) < 0.5 })),
    ...shots([...m.weapons.flying, ...m.missiles]),
  ]; }
  if (mission instanceof Raid) return [
    ...mission.drones.filter(d => !d.gone).map(d => ({ key: `drone${d.id}`, kind: 'drone' as const, pos: { ...d.pos }, att: fighterAttitude(d) })),
    ...shots(mission.weapons.flying),
  ];
  if (mission instanceof Rooks) return [
    ...mission.rooks.filter(b => !b.gone).map(b => ({ key: `rook${b.id}`, kind: b.ours ? 'su25' as const : 'redsu25' as const, pos: { ...b.pos }, att: fighterAttitude(b), empty: b.ours || b.dropped || b.state === 'home', frame: b.frame })),
    // Our troops, dug in around the middle of each position.
    ...mission.positions.filter(p => near(p.pos)).flatMap((p, i) => ([['dugtank', -60, -45], ['dugapc', 55, -70], ['cargo', 20, 85]] as const).map(([kind, x, z]) => ({ key: `troops${i}${kind}`, kind, pos: v3(p.pos.x + x, groundHeight(p.pos.x + x, p.pos.z + z) + (kind === 'cargo' ? 1.6 : tallOf(kind)), p.pos.z + z), att: fromHeadingPitch(0.5 + i, 0), still: true }))),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (mission instanceof LowRaid) return [
    ...mission.flyers.filter(f => !f.gone).map(f => ({ key: `flyer${f.id}`, kind: f.what, pos: { ...f.pos }, att: fighterAttitude(f) })),
    { key: 'team', kind: 'gun' as const, pos: { ...mission.team.pos }, att: fromHeadingPitch(1.2, 0), still: true },
    ...shots(mission.weapons.flying),
  ];
  if (mission instanceof Strike) return [
    ...mission.sites.filter(t => t.trip !== 'later').map(t => ({ key: `site${t.id}`, kind: t.what, ...afloat(t, mission as Strike), dead: t.gone, still: (mission as Strike).left <= 0 || t.adrift })),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (mission instanceof Corridor || mission instanceof Four) { const m = mission; return [
    ...m.pair.jets.filter(j => j.flying).map(j => ({ key: `${j.squad.key}${j.id}`, kind: m instanceof Four ? 'gripen' as const : 'f35' as const, pos: { ...j.pos }, att: j.att, frame: j.frame, burning: j.burning, power: CRUISE, ...(m instanceof Four ? { stores: loadout(j.weapons, false, 'gbu') } : {}) })),
    // A radar nobody knows of stands there with its antenna folded. From 30 km nothing here covers a pixel, and it is a lot to draw.
    ...m.targets.filter(t => Math.hypot(t.pos.x - flight.pos.x, t.pos.z - flight.pos.z) < 30000).map(t => { const down = t.what === 'ship' && t.gone ? m.time - t.goneAt : 0; return { key: `target${t.id}`, kind: ({ dump: 'depot', gun: 'gun', radar: 'mast', ship: 'landing' } as const)[t.what], pos: { ...t.pos, y: t.pos.y - Math.min(60, (down / 7) ** 2) }, att: fromHeadingPitch(t.heading, Math.min(0.5, down / 80)), dead: t.gone, still: t.what === 'ship' || !t.radar }; }),
    ...shots([...m.weapons.flying, ...m.missiles]),
  ]; }
  if (mission instanceof BorderRaid) { const m = mission; return [
    // From 30 km nothing here covers a pixel, and it is a lot to draw.
    ...(m instanceof Ghost ? m.scramble.up.map(b => ({ key: `fighter${b.id}`, kind: 'su35' as const, pos: { ...b.pos }, att: banditAttitude(b), burning: b.throttle > 0.95 && len(b.vel) < 240, brake: b.brake, frame: b.frame })) : []),
    ...(m instanceof Airfield ? [
      ...m.pair.jets.filter(j => j.flying).map(j => ({ key: `yavir${j.id}`, kind: 'mig29' as const, pos: { ...j.pos }, att: j.att, frame: j.frame, burning: j.burning })),
      ...m.scramble.up.map(b => ({ key: `fighter${b.id}`, kind: 'su35' as const, pos: { ...b.pos }, att: banditAttitude(b), burning: b.throttle > 0.95 && len(b.vel) < 240, brake: b.brake, frame: b.frame })),
    ] : []),
    ...(m instanceof Hornets ? [
      ...m.living.map(h => ({ key: `shershen${h.id}`, kind: 'hind' as const, pos: { ...h.pos }, att: m.stance(h), frame: h.frame })),
      ...m.hunters.up.map(b => ({ key: `fighter${b.id}`, kind: 'su35' as const, pos: { ...b.pos }, att: banditAttitude(b), burning: b.throttle > 0.95 && len(b.vel) < 240, brake: b.brake, frame: b.frame })),
      ...m.darts.map(d => ({ key: `dart${d.id}`, kind: 'ag' as const, pos: { ...d.pos }, att: fighterAttitude({ ...d, bank: 0 }) })),
    ] : []),
    ...(m instanceof Train ? m.flown.map(f => ({ key: `${f.what}${f.id}`, kind: 'gunship' as const, pos: { ...f.pos }, att: m.attitude(f), frame: f.frame })) : []),
    ...(m instanceof Rescue ? [
      ...(m.helo.lost ? [] : [{ key: 'leleka', kind: 'helo' as const, pos: { ...m.helo.pos }, att: m.stance, frame: m.helo.frame }]),
      ...(m.aboard ? [] : [{ key: 'canopy', kind: 'canopy' as const, pos: v3(m.pilot.x + 34, groundHeight(m.pilot.x + 34, m.pilot.z + 26), m.pilot.z + 26), att: fromHeadingPitch(0.7, 0), still: true }]),
      ...m.flown.map(f => ({ key: `${f.what}${f.id}`, kind: 'gunship' as const, pos: { ...f.pos }, att: m.attitude(f), frame: f.frame })),
      ...m.bolts.map(d => ({ key: `bolt${d.id}`, kind: 'ag' as const, pos: { ...d.pos }, att: fighterAttitude({ ...d, bank: 0 }) })),
    ] : []),
    ...(m instanceof Advance ? [
      ...(m.pair?.jets ?? []).filter(j => j.flying).map(j => ({ key: `yavir${j.id}`, kind: 'mig29' as const, pos: { ...j.pos }, att: j.att, frame: j.frame, burning: j.burning })),
      ...m.flown.map(f => ({ key: `${f.what}${f.id}`, kind: f.what === 'helo' ? 'gunship' as const : 'su24' as const, pos: { ...f.pos }, att: m.attitude(f), frame: f.frame })),
      ...m.darts.map(d => ({ key: `dart${d.id}`, kind: 'ag' as const, pos: { ...d.pos }, att: fighterAttitude({ ...d, bank: 0 }) })),
      ...m.troops.filter(t => near(t.pos)).map(t => ({ key: `troop${t.id}`, kind: t.what, pos: { ...t.pos }, att: fromHeadingPitch(t.heading, 0), dead: t.gone, still: !len(t.vel) })),
    ] : []),
    ...(m instanceof Command ? m.warm.filter(q => near(q.pos)).map((q, i) => ({ key: `warm${i}`, kind: q.what, pos: { ...q.pos }, att: fromHeadingPitch(q.heading, 0), still: true })) : []),
    ...m.targets.filter(t => near(t.pos) && !t.away && t.what !== 'runway').map(t => ({ key: `target${t.id}`, wheels: t.what === 'bomber' || t.what === 'alert', kind: m instanceof Depot && m.full.has(t.id) ? 'fullbay' as const : ({ gun: 'gun', radar: 'mast', bunker: 'bunker', bay: 'bay', engine: 'locomotive', boxcar: 'boxcar', tankcar: 'tankcar', flatcar: 'flatcar', dummy: 'dummycar', flakcar: 'flakcar', pantsir: 'pantsircar', launchcar: 'launchcar', sheetcar: 'sheetcar', oldengine: 'locomotive', emptycar: 'emptycar', post: 'post', camp: 'camp', bomber: 'su34', mock: 'mocksu34', alert: 'su35', fuel: 'fuelstore', runway: 'fuelstore', dugtank: 'dugtank', dugapc: 'dugapc', tower: 'tower', bridge: m instanceof Bridge && m.place.wide > 60 ? 'longbridge' : 'bridge', lorry: 'cargo', flak: 'flak', pickup: 'pickup', apc: 'apc', team: 'team' } as const)[t.what], pos: { ...t.pos }, att: fromHeadingPitch(t.heading, m instanceof Train && t.id < m.cars.length ? m.at(m.road[t.id]).slope : 0), dead: t.gone, down: !!t.frame.lost, still: !t.radar && !len(t.vel), frame: PARKS[t.what] && parkedLook(t.frame, PARKS[t.what]!, t.gone) })),
    ...(m instanceof Depot ? m.lorries.filter(l => near(l.pos)).map((l, i) => ({ key: `lorry${i}`, kind: 'cargo' as const, pos: { ...l.pos, y: l.pos.y + 1.6 }, att: fromHeadingPitch(l.heading, 0), dead: m.targets[l.by].gone || l.body.since !== null, still: true })) : []),
    ...(m instanceof Depot ? m.props.filter(p => near(p.pos)).map((p, i) => ({ key: `prop${i}`, kind: p.kind, pos: { ...p.pos }, att: fromHeadingPitch(p.heading, 0), still: true })) : []),
    ...shots([...m.weapons.flying, ...m.missiles]),
  ]; }
  if (mission instanceof Column) return [
    ...mission.vehicles.filter(v => v.end !== 'through').map(v => ({ key: `vehicle${v.id}`, kind: BODY[v.what], pos: { ...v.pos, y: v.pos.y + ROAD_LIFT * clamp((8 - Math.abs(v.side)) / 4, 0, 1) }, att: fromHeadingPitch(v.heading, 0), dead: v.end === 'burnt', still: v.gone || len(v.vel) < 0.5 })),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (mission instanceof RadarHunt) return [
    // The antenna is folded while the crew gets ready to leave, and on the way.
    ...mission.units.map(u => ({ key: `unit${u.id}`, kind: u.what === 'radar' ? 'mast' as const : u.what, pos: { ...u.pos }, att: fromHeadingPitch(u.heading, 0), dead: u.end === 'burnt', still: u.gone || u.state === 'packing' || u.state === 'driving' })),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (mission instanceof Boats) {
    const m = mission, { ship } = m, hurt = m.phase === 'failed';
    return [
      { key: 'convoy', kind: ship.what, pos: { ...ship.pos }, att: fromHeadingPitch(ship.heading, 0), still: hurt },
      // A sunk boat is gone within seconds; one without an engine drifts with the waves.
      ...m.boats.filter(b => b.gone !== 'arrived' && !(b.gone === 'sunk' && m.time - b.goneAt > 12)).map(b => {
        const down = b.gone === 'sunk' ? m.time - b.goneAt : 0, speed = len(b.vel);
        return { key: `boat${b.id}`, kind: b.frame.has('guns') ? 'missileboat' as const : 'boat' as const, pos: { ...b.pos, y: b.pos.y - down * 0.25 }, att: fromHeadingPitch(b.heading, 0.02 + speed * 0.003 + Math.sin(m.time * 2.3 + b.id) * 0.03 + down * 0.06), dead: b.gone === 'sunk', still: speed < 4 };
      }),
      ...shots([...m.weapons.flying, ...m.missiles]),
    ];
  }
  if (mission instanceof SilentShip) {
    const { time, ships } = mission;
    return ships.map(v => ({ key: `ship${v.id}`, kind: v.guilty ? 'silent' as const : v.kind, pos: { ...v.pos }, att: fromHeadingPitch(v.heading, Math.sin(time * 0.7 + v.id) * (v.kind === 'trawler' ? 0.025 : 0.004)), still: len(v.vel) < 0.5 }));
  }
  if (mission instanceof SubHunt) {
    const { sub } = mission, up = sub.up * sub.up * (3 - 2 * sub.up);
    return [
      ...(up > 0 ? [{ key: 'sub', kind: 'submarine' as const, pos: { ...sub.pos, y: 3 - (1 - up) * 16 }, att: fromHeadingPitch(sub.heading, (1 - up) * 0.25), still: sub.speed < 0.5 }] : []),
      ...mission.buoys.map(b => ({ key: `drop${b.id}`, kind: 'buoy' as const, pos: { ...b.pos, y: 0.2 }, att: fromHeadingPitch(0, Math.sin(mission!.time * 1.3 + b.id) * 0.12) })),
      ...mission.helos.map(h => ({ key: `helo${h.id}`, kind: 'helo' as const, pos: { ...h.pos }, att: fromHeadingPitch(h.heading, -len(h.vel) / 700) })),
      ...mission.drops.map(d => ({ key: `drop${d.id}`, kind: d.what, pos: { ...d.pos }, att: d.what === 'buoy' ? fromHeadingPitch(0, 0) : fighterAttitude({ ...d, bank: 0 }) })),
    ];
  }
  const job = mission instanceof Escort ? mission.job : null;
  if (mission instanceof Duel) return [
    ...mission.fighters.filter(b => !b.gone && (mission as Duel).present(b)).map(b => ({ key: `fighter${b.id}`, kind: (mission as Duel).flies, hatches: (mission as Duel).hatches(b), pos: { ...b.pos }, att: banditAttitude(b), burning: b.throttle > 0.95 && len(b.vel) < 240, brake: b.brake, frame: b.frame })),
    ...(mission.ally.gone ? [] : [{ key: 'ally', kind: mission.allyFlies, pos: { ...mission.ally.pos }, att: fighterAttitude(mission.ally), power: CRUISE, frame: mission.ally.frame }]),
    ...(mission instanceof Shadow ? [
      ...(near(mission.command.pos) ? [{ key: 'post', kind: 'post' as const, pos: { ...mission.command.pos, y: mission.command.pos.y + tallOf('post') }, att: fromHeadingPitch(0.6, 0), dead: mission.command.hits > mission.rules.stands, still: true }] : []),
      ...mission.inbound.map(d => ({ key: `dart57${d.id}`, kind: 'cruise' as const, pos: { ...d.pos }, att: fighterAttitude(d) })),
    ] : []),
    ...(mission instanceof BearHunt ? [
      ...(mission.bear.gone ? [] : [{ key: 'bear', kind: 'tu95' as const, pos: { ...mission.bear.pos }, att: bomberAttitude(mission.bear.body), frame: mission.bear.frame }]),
      ...mission.inbound.map(c => ({ key: `cruise${c.id}`, kind: 'cruise' as const, pos: { ...c.pos }, att: fighterAttitude(c) })),
    ] : []),
    ...(mission instanceof GlideHunt ? [
      ...mission.covers.flatMap(g => g.jets).filter(j => j.flying).map(j => ({ key: `${j.squad.key}${j.id}`, kind: j.squad.kind, pos: { ...j.pos }, att: j.att, frame: j.frame })),
      ...mission.bombers.filter(b => !b.gone).map(b => ({ key: `bomber${b.id}`, kind: 'su34' as const, pos: { ...b.pos }, att: fighterAttitude(b), empty: b.state === 'home', burning: b.engine.burning, frame: b.frame })),
      ...mission.falling.map(f => ({ key: `glide${f.id}`, kind: 'gbu' as const, pos: { ...f.pos }, att: fighterAttitude(f) })),
      ...(near(mission.battery.pos) ? [{ key: 'battery', kind: 'sam' as const, pos: { ...mission.battery.pos, y: mission.battery.pos.y + tall('sam') }, att: fromHeadingPitch(0.9, 0), still: true }] : []),
    ] : []),
    ...(mission instanceof Heavies ? [
      ...mission.covers.flatMap(g => g.jets).filter(j => j.flying).map(j => ({ key: `${j.squad.key}${j.id}`, kind: j.squad.kind, pos: { ...j.pos }, att: j.att, frame: j.frame })),
      ...mission.bears.filter(b => !b.gone).map(b => ({ key: `bear${b.id}`, kind: 'tu95' as const, pos: { ...b.pos }, att: bomberAttitude(b.body), frame: b.frame })),
      ...mission.flyers.filter(f => !f.gone).map(f => ({ key: `flyer${f.id}`, kind: f.what, pos: { ...f.pos }, att: fighterAttitude(f) })),
      ...(!(mission instanceof Northwester) && near(mission.battery.pos) ? [{ key: 'battery', kind: 'sam' as const, pos: { ...mission.battery.pos, y: mission.battery.pos.y + tall('sam') }, att: fromHeadingPitch(0.9, 0), still: true }] : []),
      ...(mission instanceof LongNight && near(mission.places[1].pos) ? [{ key: 'station', kind: 'mast' as const, pos: { ...mission.places[1].pos, y: mission.places[1].pos.y + tallRadar }, att: fromHeadingPitch(0.4, 0), dead: mission.dark }] : []),
    ] : []),
    ...(mission instanceof Escort ? [
      ...mission.bombers.filter(b => b.state !== 'lost').map(b => ({ key: `bomber${b.id}`, kind: job!.kind, pos: { ...b.pos }, att: { ...b.body.att }, empty: b.launched || mission instanceof Defection, wheels: mission instanceof Defection && mission.onWheels, frame: b.frame })),
      ...mission.released.filter(r => r.age >= 0).map(r => ({ key: `released${r.id}`, kind: job!.cargo ? 'pallet' as const : 'cruise' as const, pos: { ...r.pos }, still: r.down,
        att: job!.cargo ? fromHeadingPitch(r.id, r.down ? 0 : Math.sin(r.age * 1.1 + r.id) * 0.1) : fighterAttitude({ ...r, bank: 0 }) })),
    ] : []),
    ...shots([...mission.weapons.flying, ...mission.missiles]),
  ];
  if (!mission) return [];
  return [{ key: 'bomber', kind: 'tu95', pos: { ...mission.bomber.pos }, att: bomberAttitude(mission.bomber) },
    ...(mission.escorts?.pair ?? []).map((f, i) => ({ key: `fighter${i}`, kind: 'su35' as const, pos: { ...f.pos }, att: fighterAttitude(f), burning: f.burning }))];
}
/** Where a target is drawn: a sunk ship leans over and goes down within a minute. */
function afloat(t: Strike['sites'][number], m: Strike) {
  const down = m.sea && t.gone ? m.time - t.goneAt : 0;
  return { pos: { ...t.pos, y: t.pos.y - Math.min(60, (down / 7) ** 2) }, att: fromHeadingPitch(t.heading, Math.min(0.5, down / 80)) };
}
/** Rounds from aircraft, yours and the others'. Those with a life of their own come from guns on the ground and from bombers. */
const ourRounds = (m: Armed) => [...m.weapons.bullets, ...(m instanceof Heavies ? m.rounds : [])], theirRounds = (m: Armed) => m instanceof UnderFire ? m.bullets.filter(b => b.life === undefined) : [];
function snapshot() { const { pos, att } = seat(); return { planes: traffic(), pos: { ...pos }, att: { ...att } }; }

/** The fog practice starts airborne, off to one side of the approach, with home selected. */
function begin(from: 'runway' | 'air' | 'shelter', fog = false, next: Task | null = null, school: { course: CourseId; part: Part } | null = null, drill: DrillId | null = null) {
  // The same flight again begins on the runway: you have seen the way there.
  start = from === 'air' ? 'air' : 'runway';
  practice = fog;
  watched = null; heat = null; impact.clear(); ring.stop(); finder.reset();
  flight = createFlight(start);
  drops.length = 0; legs.reset(); exit = climb = null; sound.climbed(); sure = -Infinity;
  vapour.clear(); contrails.clear(); gunSmoke.clear(); flareSmoke.clear();
  strain = fresh();
  toldStrain = false; toldRough = -Infinity;
  if (fog) { flight.pos = v3(-1200, FIELD.elevation + 786, 16500); flight.vel.z = -130; }
  else if (from === 'air') {
    // The mountains lie to the south in both regions, so start facing them.
    flight.att = fromHeadingPitch(Math.PI, 0);
    flight.vel.z = 210;
    flight.pos.y = Math.max(flight.pos.y, safeHeight(flight.pos, Math.PI));
  }
  task = next;
  if (!next) leaveRoom();
  const two = task && pair?.flying && pair.friendFlying ? pair : null;
  sortie = task && new Sortie({ ...task, wing: withWing(task) }, chosenLoad(task), two && { leads: two.leads, crew: crewsReady });
  // You may want to see your wingmen land, and to drive back into your shelter.
  if (sortie) sortie.waits = true;
  speaker.you = two && !two.leads ? CALLED.TWO : CALLED.YOU;
  if (sortie && two) sortie.link = new Together(sortie, two.leads, (fast, x) => two.send(fast, x), () => performance.now() / 1000, two.flight);
  flight.fuel = sortie?.fuel ?? TANK.full;
  sortie?.lineUp(flight);
  if (from === 'shelter') sortie?.depart(flight);
  cockpit.ally = null; heard = 0; plan = null; planStep = ''; planAt = 0; planSaid.clear();
  pace = 1;
  freeRadio = new Radio();
  freeTower = new Tower(freeRadio);
  const lesson = school && new Lesson(school.part, school.course);
  const range = drill && new Range(drill, currentLevel(), newSeed());
  lesson?.place(flight); range?.place(flight);
  mission = lesson ?? range ?? sortie?.mission ?? null;
  idleRadar = new Radar();
  cockpit.follow = !!mission; staying = null;
  cockpit.fresh(!mission ? 'ahead' : onSurface() ? 'ground' : 'air');
  world.setFog(fog);
  world.setSky(task ? task.sky ?? usualSky(task) : lesson || range ? 'day' : fog ? 'evening' : freeSky);
  world.orbit = { yaw: 0, pitch: 0 };
  cockpit.waypoint = 0;
  before = snapshot();
  // On the runway the weapons are always off: POWER must not switch them on.
  input.reset(from === 'air', !carries() || from !== 'air'); guided = null;
  if (start === 'runway') flight.spin = flight.awake = 0;
  if (lesson) { lesson.pull = input.invertPitch ? 'Up arrow' : 'Down arrow'; lesson.push = input.invertPitch ? 'Down arrow' : 'Up arrow'; }
  if (fog) input.controls.throttle = flight.power = 0.35;
  world.preload(flight.pos);
  landedShown = secondUp = closeMap = false;
  view = 'front'; eyes.stop();
  if (fog) say('ILS: fly the small diamond to where the two bars cross. Gear and flaps down (G) by 8 km, land at 130 to 170 knots', 12); else say(sortie ? 'Press Enter for the plan' : '', 7);
  lookSoon();
  sound.start(); speaker.wake();
  setMode('flying');
  if (prefs.head === 'on' && face.state === 'off' && cockpit.seated) void trackHead(true);
}
/** The roof of the shelter keeps the sun off you until you are out of the doors. */
const underSky = (sun: ReturnType<World['sunlight']>, at: Vec3) => flight.door === undefined ? sun : { ...sun, power: sun.power * (Math.abs(inShelter(at, berthOf(flight)).right) < SHELTER.wide ? clamp((inShelter(at).ahead - SHELTER.front + 8) / 6, 0, 1) : 1) };
/** The eyes go to the target by themselves as soon as the wheels are in, because the player wants it so. */
let eyesDue = false;
function lookSoon() { eyesDue = prefs.eyes === 'start' && !!mission && !(mission instanceof Lesson); }

/** Seconds until both jets are loaded, when two fly. */
let crewsReady = 0;
/** Something is done because the other player's computer said so, so it need not be told back. */
let fromFriend = false;
const forFriend = (what: () => void) => { fromFriend = true; try { what(); } finally { fromFriend = false; } };
const WAITING = 'Waiting for your friend';
/** You are ready for the flight for two, or not any more. */
function toggleReady() {
  if (!pair || !task) return;
  // Lead has chosen something else while you were still flying: read the orders first.
  if (pair.task && pair.task.seed !== task.seed) { void follow(pair.task); return; }
  pair.setReady(!pair.ready, crewTime(task, chosenLoad(task)));
}
/** To the briefing of the mission that Lead has chosen. */
async function follow(t: NonNullable<typeof pair>['task'] & object) {
  if (region.id !== t.place || !ready) { if (!await loadRegion(t.place, () => pair?.task === t)) return; }
  if (pair?.task === t) forFriend(() => toBriefing({ ...t }));
}
/** Your part of a flight for two is over: say so once, with everything that happened last. */
function parted() { if (pair?.flying) { sortie?.link?.finish(); pair.land(); } }
/** The same flight again. Training goes back to the start of the part you were in. */
function restart() {
  if (pair?.joined && task) {
    if (mode === 'debrief') toggleReady(); else if (pair.leads) pair.start(); else say('Only Lead can start this flight again', 3);
    return;
  }
  if (mission instanceof Lesson) train(mission.course, mission.part); else if (mission instanceof Range) practise(mission.drill); else begin(start, practice, task);
}
const train = (course: CourseId, part: Part = COURSES[course].parts[0]) => begin(part === 'takeoff' ? 'runway' : 'air', false, null, { course, part });
const practise = (drill: DrillId) => begin('air', false, null, null, drill);

/** Write the mission report for the pause screen, if this flight has a mission. */
function writeReport() {
  const plan = sortie ? planOf(sortie, flight) : null;
  if (plan) planCard($('plan-card'), plan, sortie!.radio.log, sortie!.radio.time);
  return plan;
}
function setMode(next: typeof mode, reason = '') {
  // Two players: a pause holds both flights, and going on needs both of you.
  if (pair?.flying && !fromFriend && sortie?.link && (next === 'flying' ? mode === 'paused' : next === 'paused' && mode === 'flying') && !pair.pause(next === 'paused')) { $('reason').textContent = pair.friendAway ? 'Your friend is not looking at the game just now' : 'Going on as soon as your friend is there'; return; }
  mode = next;
  // A call that belongs to the flight or the film ends with it.
  speaker.stop();
  input.flying = next === 'flying';
  // You look at the screen when you go on flying, so that is a good moment to find the middle.
  if (next === 'flying' && face.state === 'on') { face.recentre(); if (cockpit.seated) say('Head tracking: look straight ahead', 2); }
  if (next !== 'flying') touch.update(null);
  if (next === 'flying') clearRooms(); else if (next === 'paused') showCheck();
  mouse.modeChanged();
  $('menu').hidden = !['paused', 'over'].includes(next);
  for (const id of ['intro', 'lobby', 'manual', 'lookout', 'school', 'europe', 'campaign', 'pilots', 'board', 'brief', 'arming', 'boarding', 'arrange', 'debrief']) $(id).hidden = next !== id;
  $('fade').hidden = next !== 'intro' && next !== 'boarding';
  $('abandon').textContent = task?.step ? 'Back to the campaign' : 'Back to the map';
  $('resume').hidden = $('menu-windows').hidden = next !== 'paused';
  // One button stands out: what you most likely want now.
  $('restart').classList.toggle('quiet', next === 'paused');
  $('restart').hidden = pair?.leads === false;
  $('more-training').hidden = !!task;
  if (reason) $('reason').textContent = reason;
  if (next === 'paused' || next === 'over') {
    const plan = next === 'paused' ? writeReport() : null;
    showPause(plan?.title ?? (mission instanceof Lesson ? COURSES[mission.course].name : mission instanceof Range ? DRILLS[mission.drill].name : 'Operation Zoria'), !!plan, next === 'over');
    placePreferences('menu-choices');
  }
  leavePilots();
  leaveCampaign();
  playMusic();
  const focus = { loading: '', intro: '', lobby: untrained() ? 'to-training' : log.current ? 'to-europe' : 'to-pilots', school: 'school-flying', europe: '', campaign: '', pilots: log.pilots.length ? 'pilots-go' : 'new-name', board: 'board-sheet', manual: 'manual-page', lookout: 'lookout-back', brief: 'brief-next', arming: 'arm-go', boarding: '', debrief: task?.step ? 'campaign-next' : 'again', over: 'restart', paused: 'resume', arrange: 'arr-done', flying: '' }[next];
  if (next === 'campaign') focusCampaign();
  else if (focus) $(focus).focus();
  else if (next === 'europe') (document.querySelector<HTMLElement>('#place-missions button') ?? $('to-lobby')).focus();
  else (document.activeElement as HTMLElement | null)?.blur();
}
/** The full theme plays over the opening film, only its held chords quietly behind the planning screens, nothing in flight. */
function playMusic() {
  const quiet = sound.muted || document.hidden || (mode === 'intro' && filmed === null) || ['loading', 'flying', 'paused', 'arrange', 'over'].includes(mode);
  sound.music(quiet ? 0 : mode === 'intro' ? 0.55 : 0.22, mode !== 'intro');
}

/** Seconds into the opening film, or nothing while it waits in the dark for the key press that browsers want before any sound. */
let filmed: number | null = null, filmFrom = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');
async function toIntro(now = false) {
  if (region.id !== 'lofoten' && !await loadRegion('lofoten')) return;
  task = null;
  park();
  world.setSky('cloud');
  world.dawn = { k: 0, side: SUN_SIDE };
  prepareFilm();
  filmed = null;
  $('intro-line').textContent = '';
  $('intro-title').style.opacity = '0';
  $('intro').classList.add('waiting');
  $('intro-skip').textContent = said('Press any key or click');
  setMode('intro');
  // The film starts by itself as soon as its scenes are prepared.
  soon = now;
}
/** The film starts, or starts again, at this second. */
function roll(from: number) {
  filmed = from; filmFrom = performance.now(); filmHeard = ''; soon = false;
  sound.start(); speaker.wake();
  sound.cue(musicAt(from), MUSIC_FROM);
  $('intro').classList.remove('waiting');
  $('intro-skip').textContent = said('Press any key or click to start');
  playMusic();
}
/** The first key or click brings sound and picture, the whole film every time, and the next one leaves. */
function introKey() {
  // The page already shows while the terrain is loading.
  if (mode !== 'intro') return;
  if (filmed === null) roll(still.matches ? TITLE_AT : 0);
  // The second half of a double click is not a wish to skip.
  else if (performance.now() - filmFrom > 500) leaveIntro();
}
/** One picture of the film. It keeps time with the music, gently enough that nobody sees it. */
function film(now: number, dt: number) {
  if (filmed !== null) {
    filmed += dt;
    const heard = sound.musicAt, off = heard === null ? 0 : heard - musicAt(filmed);
    filmed += Math.abs(off) > 0.3 ? off : off * Math.min(1, dt * 2);
    if (filmed >= INTRO_SECONDS) roll(0);
  }
  const f = introAt(still.matches ? TITLE_AT + 9 : filmed ?? 0), was = filmHeard, line = filmed === null ? '' : f.line, dark = filmed === null ? 1 : still.matches ? 0 : f.dark;
  if ($('intro-line').textContent !== line) { $('intro-line').textContent = line; if (line && filmed! < TITLE_AT) hear('GROUND', line); }
  $('fade').style.opacity = String(dark);
  $('intro-title').style.opacity = filmed === null ? '0' : String(f.title);
  $('intro').classList.toggle('titled', f.title > 0);
  $('intro-scope').hidden = filmed === null || f.scene !== 'scope';
  if (filmed !== null) shoot(f, now / 1000, dt); else if (unseen.length) shoot(introAt(unseen.shift()!), 0, 0); else if (soon) roll(0);
  // What you hear happen: the beam meets the contact, the lamps come on, the door starts to move.
  const heardNow = `${f.scene} ${f.scene === 'scope' ? passes(f.at).length : f.scene === 'lamps' ? Math.floor(lampsAt(f.at)) : 0}`;
  if (filmed !== null && heardNow !== was) { filmHeard = heardNow; if (f.scene === 'scope') { if (!heardNow.endsWith(' 0')) sound.ping(); } else if (f.scene === 'lamps' ? !heardNow.endsWith(' 0') : f.scene === 'door') sound.clunk(); }
  const indoors = f.scene === 'scope' || f.scene === 'lamps' || f.scene === 'cockpit';
  sound.film(filmed === null ? 0 : f.hum, dark, filmed === null ? 0 : f.engine, indoors ? 0.35 : 1);
}
let filmHeard = '';
/** Moments of the film that are still to be prepared. */
let unseen: number[] = [];
let soon = false;
let scope: Scope | null = null;
/** How many rows of lamps are on: one more on every half beat. */
const lampsAt = (at: number) => at < 0.42 ? 0 : 1 + (at - 0.42) / 0.4167;
/** Draw one picture of the film, whatever scene it is in. */
function shoot(f: Frame, time: number, dt: number) {
  if (f.scene === 'scope') { (scope ??= new Scope($<HTMLCanvasElement>('intro-scope'))).draw(f.at); return; }
  if (f.scene === 'lamps' || f.scene === 'door') {
    const front = f.scene === 'lamps';
    shelter().film(world.renderer, { from: front ? 'front' : 'behind', at: f.at, lit: front ? lampsAt(f.at) : 9, open: front ? 0 : smooth(0.25, 3.0, f.at), load: loadout(0), time });
    return;
  }
  world.dawn = { k: f.dawn, side: SUN_SIDE };
  const { yaw, pitch } = f.head ?? { yaw: 0, pitch: 0 }, head = f.head ? qmul({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, { x: Math.sin(pitch / 2), y: 0, z: 0, w: Math.cos(pitch / 2) }) : undefined;
  world.render(f.own.pos, f.own.att, 'chase', time, dt, { wheels: f.own.wheels, burning: f.own.burning, power: f.throttle, heading: f.own.heading, surfaces: introSurfaces(f) },
    { planes: f.bear ? [{ key: 'bear', kind: 'tu95', ...f.bear, unlit: true }] : [], effects: null, stores: loadout(0), vel: v3(0, 0, 200), glass: () => world.mirrors(cockpit.room.spots),
      film: { eye: f.eye, look: f.look, fov: head ? fovAt(BACK.zoom) : f.fov, head, flare: f.own.burning ? 1 : 0, snow: f.scene === 'runway' || f.scene === 'cockpit' } });
  if (head) {
    // The displays wake one after another; the big one flickers once.
    const t = f.at, on = (from: number) => clamp((t - from) / 0.35, 0, 1), main = t > 0.5 && t < 0.58 ? 0.5 : on(0.72);
    cockpit.room.shine(main, on(0.3), on(0.45), t > 0.15 && t < 1.1 ? 1 : 0.25);
    cockpit.room.update({ sway: v3(), sun: null, light: 0.75 - 0.33 * on(0.1), throttle: f.throttle, stick: { pitch: 0.04 * Math.sin(t * 2), roll: 0.03 * Math.sin(t * 1.4) }, fresh: false, picture: null });
    world.sitIn(head, BACK.zoom);
  }
}
/** Everything the film shows is built and drawn once in the dark, so that no cut stutters. */
function prepareFilm() {
  $('fade').hidden = false; $('fade').style.opacity = '1';
  const s = $<HTMLCanvasElement>('intro-scope'); (scope ??= new Scope(s)).forget(); scope.prepare();
  cockpit.still({ ...flight }, warnings(flight), { throttle: 0, view: 'front', dt: 0, radar: idleRadar, fix: null, others: [], selected: null, aim: null, arms: null, head: world.head3d, stick: { pitch: 0, roll: 0 }, light: 0.42, sun: undefined });
  world.preload(flight.pos);
  // One a frame while the page waits in the dark: the graphics card does some of its work only for pictures that are really shown.
  // The way from the shelter to the outside comes twice, and the airfield last, because it is seen first.
  unseen = still.matches ? [] : [...FILM_CUTS, ...FILM_CUTS.slice(0, 3)];
}
/** Put away what the film changed in places that the game uses too. */
function endFilm() { filmed = null; soon = false; filmHeard = ''; $('intro-scope').hidden = true; bay?.strike(); cockpit.room.shine(1, 1, 1, 1); }
function leaveIntro() {
  endFilm();
  // A phone has little memory for the film's shelter and the ready room together. When Safari runs out, it loads the page again, and you are back at the intro.
  if (handheld) { bay?.dispose(); bay = null; }
  sound.start(); speaker.wake();
  park();
  toLobby();
}
/** The ready room: doors to the lockers and to operations, the simulator, the television and the notice board. */
let lounge: ReadyRoom | null = null;
const lobby = () => { lounge ??= new ReadyRoom(handheld); lounge.still = still.matches; lounge.calling = untrained(); return lounge; };
/** What happens when you get to where you are walking. */
let bound: (() => void) | null = null;
function arrive() { const then = bound; bound = null; then?.(); }
function walkTo(to: Spot, then: () => void) { if (bound) arrive(); else if (still.matches) then(); else { lobby().go(to); bound = then; } }
function toLobby(status = '') { leaveRoom(); const near = mode === 'school' || mode === 'board' || mode === 'manual' || mode === 'lookout'; task = null; bound = null; if (ready) park(); showLobby(status); $('lobby').classList.remove('keys'); setMode('lobby'); lobby().go(null, !near); run(); }
function toSchool(status = '') { leaveRoom(); const near = mode === 'lobby'; task = null; if (ready) park(); showSchool(status); setMode('school'); lobby().go('school', !near); run(); }
function toEurope(status = '') { if (!pair?.leads) leaveRoom(); parted(); task = null; if (ready) park(); showEurope(status); setMode('europe'); run(); }
function toCampaign(status = '') { leaveRoom(); task = null; if (ready) park(); openCampaign(status); setMode('campaign'); }
/** The table with all campaigns. */
function toCampaigns() { leaveRoom(); task = null; if (ready) park(); showCampaigns(); setMode('campaign'); run(); }
/** Leave a mission's screens for wherever it was chosen. */
const leaveTask = () => task?.step ? toCampaign() : toEurope();
/** The changing room: a locker for every pilot. */
let changing: LockerRoom | null = null;
const lockerRoom = () => { changing ??= new LockerRoom(); changing.still = still.matches; const { owners, mine } = lockers(); changing.show(owners, mine); return changing; };
/** Where a chosen pilot goes on to: the missions, or the campaign that asked for a pilot. */
let onward = toEurope;
function toPilots(then: () => void = toEurope) { onward = then; leaveRoom(); showPilots(); lockerRoom().arrive(); setMode('pilots'); run(); }

/** Put the jet back on its runway behind the planning screens. */
function park() {
  mission = sortie = null; exit = climb = null; sound.climbed();
  practice = false;
  useBase(AIRFIELD);
  flight = createFlight('runway');
  flight.fuel = TANK.full;
  before = snapshot();
  world.setFog(false);
  world.dawn = null;
  world.setSky(task ? task.sky ?? usualSky(task) : 'evening');
  world.preload(flight.pos);
  view = 'front'; eyes.stop();
  cockpit.follow = false;
  cockpit.waypoint = 0;
  say('');
}
/** The shelter of the arming screen, built while you read your first briefing. */
let bay: ArmingBay | null = null;
const shelter = () => bay ??= new ArmingBay();
onLoad(() => { if (task) { shelter().choose(crewLoad(task)); if (pair?.ready) pair.setReady(true, crewTime(task, chosenLoad(task))); } });
/** The operations room: the map of Europe and the campaign's table. */
let room: OperationsRoom | null = null;
const ops = () => room ??= new OperationsRoom();
/** The hut with the terrain table. */
let hut: BriefingRoom | null = null;
function toBriefing(next: Task) {
  const t = task = { ...next, sky: next.sky ?? usualSky(next) };
  if (!fromFriend) { parted(); offer(t); }
  park(); hut ??= new BriefingRoom();
  hut.open(onTable(() => showBriefing(t)), $<HTMLCanvasElement>('brief-map'), t.sky);
  showSigns(hut.names); setMode('brief'); $('brief-orders').scrollTop = 0; setTimeout(shelter, 400);
}
function toArming() {
  if (!task) return;
  park(); showArming(task);
  shelter().still = still.matches; shelter().open(crewLoad(task), task.sky ?? usualSky(task));
  setMode('arming');
}
/** You begin in the shelter, and your wingmen in theirs. */
const place = () => task ? 'shelter' : 'runway';
/** Up the ladder into the seat. Any key or tap goes straight to the runway. */
function board() {
  if (paired() && !pair!.flying) { toggleReady(); return; }
  if (still.matches || !bay) { begin(place(), false, task); return; }
  $('objective').textContent = $('message').textContent = '';
  bay.climb(cockpit.room); $('fade').style.opacity = '0'; setMode('boarding');
}
function seated(at: 'runway' | 'shelter' = 'runway') {
  if (mode !== 'boarding') return;
  begin(at, false, task);
  // The world comes out of the dark in which the arming scene went.
  const f = $('fade'), from = f.style.opacity; f.hidden = false; f.style.opacity = '0';
  f.animate([{ opacity: from }, { opacity: 0 }], 350).onfinish = () => { if (mode !== 'intro' && mode !== 'boarding') f.hidden = true; };
}
/** A tablet has little memory for pictures, so the rooms go when a flight starts. Each is built again when you come back to it. */
function clearRooms() {
  if (!handheld) return;
  for (const r of [lounge, changing, room, hut, bay]) r?.dispose();
  lounge = changing = room = hut = bay = null; strikeFilm();
}
/** Back in the hut: the table shows the flight, and your jet stands outside as it came home. */
function layFlight(t: Table) {
  const fight = mission instanceof UnderFire ? mission.damage.worst : new Map(), kind = sortie!.task.kind;
  hut ??= new BriefingRoom();
  hut.open(t, $<HTMLCanvasElement>('debrief-map'), sortie!.task.sky ?? usualSky(sortie!.task), { mission: kind, lost: !!flight.crashed, stores: mission instanceof Armed ? mission.weapons.stores : loadout(0), hits: fight });
  say(''); $('objective').textContent = $('radio').textContent = '';
  if (climb) { climb = null; sound.climbed(); }
  setMode('debrief');
}
function toDebrief() {
  if (!sortie) return;
  parted();
  const report = sortie.report(flight), result = sortie.result(report), old = best(log.current, result.kind, result.place);
  log.add(result);
  const step = task?.step, was = step && log.campaign(step.story ?? 'valley');
  if (step) {
    // The campaign counts this mission once, and only if it is still the one waiting to be flown.
    const ok = !!was && log.advance(step.campaign, step.number, sortie.outcome(flight, report), step.story);
    layFlight(showDebrief(report, ok ? log.saving ? `Saved in ${log.current!.name}'s campaign and log.` : log.problem : 'Not counted, because this campaign has already moved on.', ok ? aftermath(was, log.campaign(step.story ?? 'valley')!) : []));
    return;
  }
  const name = log.current?.name, record = report.success && (!old || report.score > old.score) ? 'New best score. ' : '';
  layFlight(showDebrief(report, !name ? 'Not saved, because no pilot is chosen.' : log.saving ? `${record}Saved in ${name}'s log.` : `${record}${log.problem}`));
}
const newSeed = () => Math.floor(Math.random() * 1e6);

/** The plan and who is doing what. It is worked out a few times a second, which is as fast as anybody reads. */
let plan: MissionPlan | null = null, planAt = 0, planStep = '';
/** Steps you have been told about, so that one you come back to is not said again. */
const planSaid = new Set<string>();
function followPlan(now: number) {
  if (!sortie) { plan = null; return; }
  if (now < planAt && plan) return;
  planAt = now + 250;
  plan = planOf(sortie, flight);
  const step = plan.steps[plan.at];
  // A new step is said once, but never while something is shooting at you or another message still stands.
  if (mode !== 'flying' || climb || step.key === planStep || planStep && (danger() || now < messageUntil)) return;
  if (planStep && !planSaid.has(step.key)) say(`Now: ${step.text}`, 4);
  planSaid.add(planStep = step.key);
}
function say(text: string, seconds = 4) { $('message').textContent = said(text); messageUntil = performance.now() + seconds * 1000; }

function setPixels(on: boolean) {
  pixels = on; keep('pixels', on ? 'on' : 'off');
  world.setPixelated(on, parseFloat($('frame').style.height) * devicePixelRatio);
  cockpit.setPixelated(on);
  $('stage').classList.toggle('pixels', on);
}

/** What to know about head tracking now. */
function showTracking(note?: string) {
  trackingNote = note ?? (face.state === 'off' ? ''
    : !cockpit.seated ? 'Head tracking works in the 3D cockpit only'
    : face.state === 'on' ? 'Look straight ahead when you go on flying: that becomes the middle. To set it again, pause and resume. The camera picture stays on this device'
    : 'Allow the camera when the browser asks. The camera picture stays on this device');
  showPreferences();
}
let trackingNote = '';
/** Switch head tracking on or off. It starts again by itself on the next visit, with the first flight. */
async function trackHead(on: boolean) {
  prefs.head = on ? 'on' : 'off'; keep('head', prefs.head);
  if (!on) { face.stop(); showTracking(); return; }
  if (face.state !== 'off') return;
  paceBefore = pictures.rate;
  const start = face.start(prefs.camera);
  showTracking();
  const no = await start;
  // Without a camera it would only ask again before every flight.
  if (no) { prefs.head = 'off'; keep('head', 'off'); if (mode === 'flying') say(no, 5); }
  showTracking(no || undefined);
}
/** Leaning and tilting, on top of turning the head. */
function setFine(on: boolean) { face.fine = on; keep('head-fine', on ? 'on' : 'off'); showTracking(); }
/** Take this reach of the player's head from now on, or null for the usual one. */
function setReach(to: Reach | null) { face.reach = reach = to; keep('head-reach', JSON.stringify(to)); showTracking(); }
const calibration = new CalibrationCard(face, setReach);
function calibrate() { calibration.show(); if (face.state === 'off') void trackHead(true); }
/** Take this camera from now on, or null for the browser's own choice. */
function setCamera(to: Camera | null) {
  prefs.camera = to; keep('camera', JSON.stringify(to));
  if (face.state !== 'off') { face.stop(); void trackHead(true); } else showPreferences();
}
/** Whether the preferences are on the screen. */
const choosing = () => mode === 'board' || (mode === 'paused' || mode === 'over') && !$('menu-settings').hidden;
const cameraChoice = new CameraChoice(face, () => prefs.camera, setCamera);
function setVoice(on: boolean) { speaker.on = on; keep('voice', on ? 'on' : 'off'); speaker.stop(); if (on) hear('TWO', 'On your left wing'); showPreferences(); }
function setSound(on: boolean) { sound.muted = speaker.muted = !on; if (!on) speaker.stop(); keep('sound', on ? 'on' : 'off'); playMusic(); showPreferences(); }
function setSeat(back: boolean) { world.head3d.back = back; keep('seat', back ? 'back' : 'forward'); }
/** How fine the picture is, by choice. */
function setDetail(to: typeof prefs.detail) { prefs.detail = to; keep('detail', to); slow = 0; world.finest = linesOf(to, handheld); layout(); }

/** How fine the trees near you are, by choice. */
function setScenery(to: typeof prefs.scenery) { prefs.scenery = to; keep('scenery', to); world.scenery = sceneryOf(to, handheld); }

/** Choose between the 3D cockpit and the painted one. */
function setCockpit(deep: boolean) {
  cockpit.deep = deep;
  showTracking();
  keep('cockpit', deep ? '3d' : 'painted');
  showPreferences();
}

/** Fit the 16:9 picture to the window, cropping the sides down to 4:3 at most. */
function layout() {
  const shape = Math.min(16 / 9, Math.max(4 / 3, innerWidth / innerHeight));
  const h = Math.min(innerHeight, innerWidth / shape), k = h / 1080;
  Object.assign($('frame').style, { width: `${h * shape}px`, height: `${h}px` });
  $('stage').style.transform = `scale(${k}) translateX(-50%)`;
  // The controls on the screen grow and shrink with the picture.
  $('frame').style.setProperty('--u', `${h / 820}px`);
  world.setPixelated(pixels, h * devicePixelRatio);
}

const orders = new OrderMenu($('orders'), order => { sortie?.give(order); if (leadsOn(order)) askOrders(); });
/** Open the menu of orders, if there is anybody to give them to. */
function askOrders() {
  const list = sortie?.orders(flight);
  if (list?.choices.length) orders.show(list, performance.now());
  else if (sortie?.wings.some(w => w.landed)) say(sortie.wings.length > 1 ? 'Your wingmen are on the ground' : 'Two is on the ground', 3);
  else say(sortie?.link && sortie.wings.length < 2 ? 'Your friend decides alone' : sortie?.wings.length ? `${sortie.wings.length > 1 ? 'Two and Three were' : 'Two was'} shot down. You are flying alone` : 'You are flying alone', 3);
}
/** When J went down, on a mission where holding it speaks to the helicopters, or to Korp, at once. */
let ordering: number | null = null;
const HOLD = 550;
/** Look at the key again: held long enough it is an order for the helicopters or Korp, and the menu goes away. */
function heed(now: number) {
  if (ordering === null) return;
  if (!(mission instanceof Hornets || mission instanceof Northwester) || !input.holds('KeyJ')) ordering = null;
  else if (now - ordering > HOLD) { ordering = null; orders.hide(); if (mission instanceof Hornets) sortie?.give('helos'); else if (mission.onCall) sortie?.give('korp'); else say(mission.summon(), 3); }
}

input.onKey = code => {
  if (code === 'KeyT') { $('tuning').hidden = !$('tuning').hidden; return; }
  if (code === 'KeyK') {
    setPixels(!pixels); showPreferences();
    return;
  }
  if (code === 'KeyI') { setCockpit(!cockpit.deep); say(!cockpit.deep ? 'Painted cockpit' : pixels ? '3D cockpit. It shows in the smooth picture: press K' : '3D cockpit', 3); return; }
  if (code === 'KeyN') { setSound(sound.muted); say(sound.muted ? 'Sound off' : 'Sound on', 2); return; }
  if (code === 'KeyR' && ['flying', 'paused', 'over', 'debrief'].includes(mode)) {
    // A finished campaign mission counts once.
    if (mode !== 'debrief' || !task?.step) restart();
    return;
  }
  if (mode === 'flying' && !(strain.out > 0) && orders.key(code, performance.now())) return;
  if (code === 'KeyP' || code === 'Escape') {
    if (mode === 'flying') setMode('paused', 'Paused'); else if (mode === 'paused') setMode('flying'); else if (mode === 'arrange') leaveArrange();
    else if (code === 'Escape' && mode === 'brief') leaveTask(); else if (code === 'Escape' && mode === 'debrief') leaveTask(); else if (code === 'Escape' && (mode === 'board' || mode === 'manual' || mode === 'lookout' || mode === 'school' || mode === 'europe' || mode === 'pilots')) toLobby(); else if (code === 'Escape' && mode === 'campaign') { if (!backToCampaigns()) toLobby(); } else if (code === 'Escape' && mode === 'over') leaveTask(); else if (code === 'Escape' && mode === 'arming' && task) toBriefing(task);
    return;
  }
  if (mode !== 'flying') return;
  const c = input.controls;
  if (watching() && code !== 'KeyV') return;
  // Once the parachute is open, any key goes on to the debriefing.
  if (exit) { if (exit.out.open >= 1 || exit.out.fate) landedAlone(); return; }
  // Climbing out, you can only look around, or go straight to the debriefing.
  if (climb && !['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Comma', 'LookDown', 'Ahead'].includes(code)) { if (/^(Enter|NumpadEnter|Tap|Space)$/.test(code)) climbedOut(); return; }
  // Unconscious, you can touch nothing in the cockpit.
  if (strain.out > 0 && !['KeyV', 'KeyM', 'KeyZ'].includes(code)) return;
  // In a falling jet only the handle still does something. Shift may be forgotten.
  if (falling() && !['KeyV', 'KeyM'].includes(code)) { if (code === 'KeyE' || code === 'Eject') handle(); return; }
  if (code === 'Engine' || code === 'KeyS' && input.shift) {
    // In your own place this is the end of the flight: the engine, and then the power.
    if (inPlace(flight) && !c.dead) { shutDown(c); say('Switching off', 2); } else { input.engine(); say(c.off ? 'Engine off' : 'Starting the engine', 2); }
    return;
  }
  if (code === 'Finder' || code === 'KeyF' && input.shift) { seek(); return; }
  if (code === 'Circle' || code === 'KeyO' && input.shift && !flight.onGround) { circle(); return; }
  if (finder.on) {
    // With the jet in your own hands, the space bar is the trigger again.
    if (code in MARK_KEYS && markable() && (ring.on || !MARK_KEYS[code])) { markSpot(); return; }
    const by = code === 'Closer' ? 1 : code === 'Wider' ? -1 : RANGE_KEYS[code];
    if (by) { if (!finder.zoom(by)) say(by > 0 ? 'The camera cannot get closer' : 'The camera cannot see wider', 2); return; }
    if (code === 'KeyZ' && !input.shift && cockpit.displays.searching) return;
    // The circle looks after the speed: W and S change it.
  }
  if (code === 'KeyB' && ring.on) { say('No afterburner while the jet circles', 2); return; }
  if (code === 'KeyW' && c.off) { say('First start the engine', 2); return; }
  if (code === 'KeyW' && input.shift) { input.full(); return; }
  if (code === 'KeyB') { if (c.throttle >= 0.95) c.burner = !c.burner; else say('Afterburner needs full throttle', 2); }
  if (code === 'KeyG') { if (flight.onGround) say('The gear is locked on the ground', 2); else c.gear = !c.gear; }
  if (code === 'Tab' && sortie?.link) { say('Two players fly at normal speed', 2); return; }
  if (code === 'Tab') { if (pace === 1 && danger()) say('Not now: danger', 2); else pace = pace === 1 ? 2 : pace === 2 ? 4 : 1; }
  if (code === 'KeyL' && ways.touch && sortie?.ending) { sortie.leave(); return; }
  if (code === 'Runway' || code === 'KeyL' && input.shift && sortie?.holding) { if (sortie?.holding) { sortie.hurry(flight); before = snapshot(); say('On the runway', 2); } return; }
  // A finger that stays on the button a little long has only just asked, so there it needs the directions to be there already.
  if (code === 'TowerOff' || code === 'KeyL' && input.shift && !flight.onGround) {
    const { tower } = talk();
    if (code === 'TowerOff' && !tower.guide) return;
    if (!tower.stop(flight)) { say('The tower is not leading you', 2); return; }
    // Back to what you steered to, unless you have chosen something else since.
    if (steered && !cockpit.follow && cockpit.waypoint === 0) Object.assign(cockpit, steered);
    steered = null;
    say('Directions off', 2);
    return;
  }
  if (code === 'KeyL') talk().tower.ask(flight);
  if (code === 'Eject' || code === 'KeyE' && input.shift) { handle(); return; }
  if (code === 'KeyE') say(`Steering to ${cockpit.nextWaypoint(!!mission)}`, 2);
  if (code === 'KeyQ' && input.shift) { sayAlly(cockpit.allies.length ? cockpit.nextAlly() : null); return; }
  if (code === 'Weapons' || code === 'KeyC' && input.shift) { weapons(); return; }
  if ((code === 'KeyC' || code === 'KeyX') && c.safe && carries()) { say(weaponsOff(), 3); return; }
  if (code === 'KeyC' || code === 'KeyX' || code === 'KeyQ') {
    if (!(mission instanceof Armed)) say('This flight carries no weapons', 2);
    else if (mission instanceof SilentShip && code !== 'KeyQ') { const n = mission.pictures, no = code === 'KeyX' ? mission.launch(flight) : 'Your jet is unarmed on this flight. X takes a picture'; if (no) say(no, 3); if (mission.pictures > n) sound.shutter(); }
    else if (mission instanceof SubHunt && code !== 'KeyQ') { const no = code === 'KeyX' ? sortie?.mark(flight) : 'Your jet is unarmed on this flight. X marks a spot for the helicopters'; if (no) say(no, 3); }
    else if (code === 'KeyQ' && underCross() !== null) choose(underCross()!);
    else if (code === 'KeyQ' && !(mission instanceof SubHunt) && !onPage(mission)) say(cockpit.looking === 'air' ? 'No aircraft to choose. Other targets are on the GND page: press 7' : 'Nothing to choose on the ground. Aircraft are on the AIR page: press 6', 3);
    else if (code === 'KeyQ') { mission.next(flight); impact.clear(); if (!(mission instanceof SubHunt)) cockpit.pages.reach.fit(mission.selected);
      // On the way home STEER shows the runway, until you choose somebody.
      if (!(mission instanceof SubHunt) && mission.phase === 'home' && mission.offers(mission.selected)) { cockpit.follow = true; staying = null; } }
    else if (code === 'KeyX') { const no = mission.launch(flight); if (no) say(no, 3); else { if (!mission.news) say(`${STORES[mission.weapons.flying.at(-1)!.kind!].name.replace(/,.*/, '')} away`, 2); left(mission.weapons.flying.at(-1)!.kind); } }
    else if (!mission.weapons.rounds) say('The cannon is empty. Land to rearm', 3);
  }
  if (code === 'KeyU') say(!(mission instanceof Armed) || mission instanceof SubHunt || mission instanceof SilentShip ? 'This flight carries no weapons' : input.shift ? mission.toggleWeapon() : mission.switch(), 2);
  if (code === 'Backspace') extinguish();
  if (code === 'KeyH') {
    if (!(mission instanceof UnderFire) || !defending()) say('No flares or chaff on this part of the flight', 2);
    else { const had = mission.flaresLeft, no = mission.drop(flight); if (no) say(no, 3); else if (mission.flaresLeft < had) sound.away('flare'); }
  }
  if (code === 'Canopy' || code === 'KeyO' && parked()) { openCanopy(); return; }
  if (code === 'KeyO') {
    if (!(mission instanceof GroundFire) || !defending()) say('No radar to jam on this flight', 2);
    else { const no = mission.jam(flight), weak = !no && mission.jammer(flight).state === 'weak'; say(no || (weak ? 'Jammer on, but too close to the radar to help' : 'Jammer on'), 2); }
  }
  if (code === 'KeyJ') {
    if (mission instanceof Range) { mission.cycle(flight); impact.clear(); cockpit.fresh(onSurface() ? 'ground' : 'air'); cockpit.follow = true; }
    else { sortie?.first(); askOrders(); if (mission instanceof Hornets && mission.phase === 'strike' || mission instanceof Northwester && mission.phase === 'defend') ordering = performance.now(); }
  }
  // Your wingmen are still coming in, but you have seen enough. On a touch screen the button of the tower does it.
  if (sortie?.ending && (code === 'Enter' || code === 'NumpadEnter')) { sortie.leave(); return; }
  if (code === 'Enter' || code === 'NumpadEnter') {
    // The plan stands on the main display, so from anywhere else you look there first.
    const away = !isCockpit(view) || view === 'left' || view === 'right' || view === 'rear', no = away && cockpit.shown === 'plan' ? '' : cockpit.togglePlan();
    say(no, 2); if (!no && away) { view = 'front'; eyes.stop(); }
  }
  if (code === 'KeyF') cockpit.nextPage();
  const page = code.startsWith('Digit') ? PAGES['67890'.indexOf(code[5])] : undefined;
  if (page) { showPage(page.id); return; }
  if (code === 'Period') { search(); return; }
  if (input.shift && RANGE_KEYS[code] === 1) { say(cockpit.autoRange(), 2); return; }
  if (code in RANGE_KEYS) { radarRange(RANGE_KEYS[code]); return; }
  if (code === 'Deselect' || code === 'KeyY' && input.shift) { deselect(); return; }
  if (code === 'KeyY') {
    const seen = underCross(), t = seen === null ? ahead(flight, cockpit.contacts) : null;
    if (seen !== null) choose(seen); else if (!t) say(mission instanceof Armed ? 'Nothing to choose ahead of the nose' : 'There is no target to choose', 2); else choose(t.id!);
  }
  if (code === 'KeyM') { if (input.shift) cockpit.widerMap(); else cockpit.nextMapScale(); }
  if (code === 'KeyZ' && input.shift) otherLens();
  else if (code === 'KeyZ') say(`Display: ${cockpit.displays.next().toLowerCase()}`, 2);
  if (code === 'KeyV' || code.startsWith('Digit')) world.orbit = { yaw: 0, pitch: 0 };
  // The tactical view needs something to show beside your jet.
  if (code === 'KeyV' && watching()) { view = view === 'chase' ? 'flyby' : 'chase'; return; }
  // A weapon you have just fired goes before the other views.
  const fired = code === 'KeyV' && mission instanceof Armed ? rider.next(mission.weapons.flying) : null;
  if (fired) { rider.start(fired, (mission as Armed).blasts); view = 'weapon'; say(`Following your ${callIt(fired)}`, 2); return; }
  if (code === 'KeyV') { view = view === 'chase' ? opponent() ? 'tactical' : 'flyby' : view === 'tactical' ? 'flyby' : view === 'flyby' ? 'front' : 'chase'; if (view === 'tactical') say('Tactical view', 1); }
  // 1 always gives the eyes back.
  if (code === 'Digit1' && eyes.on) { eyes.stop(); view = 'front'; say('Eyes ahead', 1); return; }
  // Already looking ahead: lean forward to the head-up display, or sit back again.
  if (code === 'Digit1' && view === 'front') {
    if (!cockpit.seated) { say(`Sitting back needs the 3D cockpit: press ${pixels ? 'K' : 'I'}`, 3); return; }
    setSeat(!world.head3d.back);
    return;
  }
  const look = ({ Ahead: 'front', Digit1: 'front', Digit2: 'left', Digit3: 'right', Digit4: 'rear', Comma: 'down', LookDown: cockpit.seated ? 'down' : 'rear' } as Record<string, View>)[code];
  if (look === 'down' && !cockpit.seated) { say(`Looking down needs the 3D cockpit: press ${pixels ? 'K' : 'I'}`, 3); return; }
  // The same key again looks ahead.
  if (look) view = view === look && code !== 'LookDown' ? 'front' : look;
  if (code === 'Digit5') {
    // From a glance or an outside view it brings the eyes back to the target first.
    if (eyes.on && (view === 'front' || view === 'track')) { eyes.stop(); say('Eyes ahead', 1); }
    else if (!mission) say('There is no target to follow', 2);
    else { const s = inEyes(mission.fix(flight)); eyes.start(s); say(s ? 'Eyes on the target' : 'Eyes on the next target', 1); }
    view = 'front';
  }
};
setUpFriend({
  task: () => task,
  brief: t => {
    const busy = mode === 'flying' || mode === 'paused' || mode === 'arrange' || mode === 'boarding';
    if (busy) say('Lead has chosen another flight', 4); else void follow(t);
  },
  start: crew => {
    if (!pair?.task) return;
    crewsReady = crew;
    const next: Task = { ...pair.task }, there = mode === 'arming', again = mode === 'debrief' || mode === 'flying' || mode === 'paused';
    // The right ground may still be missing if somebody was quick.
    void (async () => {
      if (region.id !== placeOf(next)) { if (!await loadRegion(placeOf(next))) return; }
      task = next;
      forFriend(() => { if (there) board(); else begin(again ? 'runway' : 'shelter', false, next); });
    })();
  },
  pause: on => forFriend(() => {
    if (on && mode === 'flying') setMode('paused', 'Your friend has paused the flight');
    else if (!on && (mode === 'paused' || mode === 'arrange')) { if (mode === 'arrange') view = lookedAt; sound.start(); speaker.wake(); setMode('flying'); }
  }),
  over: () => {
    if (!sortie?.link || mode !== 'flying' && mode !== 'paused' && mode !== 'arrange') return;
    if (watching()) { forFriend(toDebrief); return; }
    // Somebody who leaves in the middle of the fight has not landed.
    const down = sortie.link.partner.down, early = mission instanceof UnderFire && mission.phase === 'defend';
    sortie.link.close(!early); sortie.link = null;
    if (!down) say(early ? 'Your friend has left this flight. The computer flies the other jet now' : 'Your friend has landed', 5);
    if (mode === 'paused') $('reason').textContent = early ? 'Your friend has left this flight. You can go on alone' : 'Your friend has landed. You can go on alone';
  },
  flight: x => sortie?.link?.take(x),
  gone: why => {
    const inAir = mode === 'flying' || mode === 'paused' || mode === 'arrange', words = why === 'lost' ? 'Connection lost' : 'Your friend has left';
    if (inAir && sortie?.link) {
      if (watching()) { toDebrief(); return; }
      const down = sortie.link.partner.down;
      sortie.link.close(); sortie.link = null;
      say(`${words}. ${down ? 'You fly on alone' : 'The computer flies the other jet now'}`, 8);
      if (mode === 'paused') $('reason').textContent = `${words}. You can go on alone`;
    } else if (mode === 'brief' || mode === 'arming' || mode === 'debrief') { if (task) paint(); }
  },
});
setUpCareer({
  mission: async (kind, where) => {
    if (region.id !== where || !ready) { if (!await loadRegion(where)) return; }
    toBriefing({ kind, place: where, seed: newSeed(), level: currentLevel() });
  },
});
$('more-training').onclick = $('to-training').onclick = () => toSchool();
$('school-back').onclick = $('board-back').onclick = $('manual-back').onclick = $('lookout-back').onclick = $('to-lobby').onclick = $('pilots-back').onclick = () => toLobby();
// The door to operations leads to two stations: the map with the missions, and the table with the campaigns.
const toMap = () => walkTo('europe', () => { ops().enter('map'); toEurope(); });
$('to-europe').onclick = toMap;
$('to-table').onclick = () => walkTo('europe', () => { ops().enter('table'); toCampaigns(); });
$('ops-door').onclick = e => { if (e.target === e.currentTarget) toMap(); };
/** The button for each thing in the ready room, in the order of SPOTS. */
const LEADS = ['to-pilots', 'ops-door', 'to-training', 'to-intro', 'to-help', 'to-manual', 'to-window'];
for (const [i, id] of LEADS.entries()) {
  const b = $(id); b.onpointerenter = () => { lobby().over = SPOTS[i]; }; b.onpointerleave = () => { lobby().over = null; };
  // The door holds two buttons, and their focus counts as its own.
  b.addEventListener('focusin', () => { lobby().over = SPOTS[i]; }); b.addEventListener('focusout', () => { lobby().over = null; });
}
$('lobby').onpointerdown = () => { if (bound) arrive(); };
// The frame around the focused thing shows only while the keys are used to move through the room.
addEventListener('keydown', e => { if (mode === 'lobby' && (e.key === 'Tab' || e.key.startsWith('Arrow'))) $('lobby').classList.add('keys'); }, true);
$('lobby').addEventListener('pointermove', e => { if (e.movementX || e.movementY) $('lobby').classList.remove('keys'); });
// The arrow keys move through the menu of the simulator, and from one thing to the next in the ready room.
for (const id of ['lobby', 'school']) $(id).addEventListener('keydown', e => {
  const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!step) return;
  const all = [...$(id).querySelectorAll('button')], order = id === 'lobby' ? all.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left) : all, at = order.indexOf(document.activeElement as HTMLButtonElement), side = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
  const other = id === 'school' && side && !document.activeElement?.closest('#school-free') ? $(step > 0 ? 'range-drills' : 'school-topics').querySelector('button') : order[(at + step + order.length) % order.length];
  e.preventDefault(); other?.focus();
});
/** Lessons and the practice range are flown over Gotland, free flights wherever you like. */
async function flyOver(where: typeof region.id, go: () => void) {
  $('school-status').textContent = 'Loading terrain...';
  $('school').inert = true;
  const ok = (region.id === where && ready) || await loadRegion(where);
  $('school').inert = false;
  if (ok) go(); else $('school-status').textContent = 'The terrain could not be loaded. Try again.';
}
setUpSchool(course => void flyOver('gotland', () => train(course)), drill => void flyOver('gotland', () => practise(drill)), (where, how) => void flyOver(where, () => begin(how === 'runway' ? 'runway' : 'air', how === 'fog')));
setUpCampaign({
  pilots: pick => toPilots(() => { pick(); toCampaign(); }),
  // The paper stays usable meanwhile. If you have moved on, the terrain is no longer wanted.
  ground: where => loadRegion(where, () => mode === 'campaign'),
  lay: (t, paint) => { ops().lay(t, paint); return ops().table.names; },
  preview: next => { const t = onTable(() => showBriefing(next)); $<HTMLCanvasElement>('front-map').getContext('2d')!.drawImage($<HTMLCanvasElement>('brief-map'), 0, 0); return t; },
  post: s => ops().post(s),
  fly: async next => {
    const where = placeOf(next);
    if (region.id !== where || !ready) {
      $('campaign-status').textContent = 'Loading terrain...';
      $('campaign').inert = true;
      const ok = await loadRegion(where);
      $('campaign').inert = false;
      if (!ok) { $('campaign-status').textContent = 'The terrain could not be loaded. Try again.'; return; }
    }
    toBriefing(next);
  },
});
$('to-campaign').onclick = () => toCampaigns();
$('campaign-next').onclick = () => toCampaign();
$('campaign-home').onclick = () => toLobby();
$('campaign-back').onclick = () => toEurope();
$('to-pilots').onclick = () => walkTo('pilots', toPilots);
$('to-help').onclick = () => walkTo('help', () => { openPreferences(); setMode('board'); lobby().go('help'); });
$('to-manual').onclick = () => walkTo('manual', () => { void showManual(); setMode('manual'); lobby().go('manual'); });
setUpManual();
/** At the window of the ready room. The mouse, a finger, the arrow keys or the head look about; nothing here is a task. */
const gaze = new Gaze();
$('to-window').onclick = () => { gaze.clear(); Object.assign(lobby().gaze, gaze.now); walkTo('window', () => {
  setMode('lookout'); lobby().go('window'); $('lookout-head').hidden = prefs.head !== 'on';
  if (face.state === 'on') face.recentre(); else if (prefs.head === 'on' && face.state === 'off') void trackHead(true);
}); };
{
  const pane = $('lookout'); let held: { id: number; x: number; y: number } | null = null;
  pane.onpointerdown = e => { if (held || e.button || (e.target as HTMLElement).closest('button')) return; e.preventDefault(); held = { id: e.pointerId, x: e.clientX, y: e.clientY }; pane.setPointerCapture(e.pointerId); pane.classList.add('held'); };
  pane.onpointermove = e => { if (held?.id !== e.pointerId) return; const high = pane.clientHeight || 1; gaze.drag((e.clientX - held.x) / high, (e.clientY - held.y) / high); held.x = e.clientX; held.y = e.clientY; };
  pane.onpointerup = pane.onpointercancel = pane.onlostpointercapture = e => { if (held?.id === e.pointerId) { held = null; pane.classList.remove('held'); } };
  addEventListener('keydown', e => { if (mode === 'lookout' && !e.metaKey && !e.ctrlKey && !e.altKey && gaze.key(e.code, true)) e.preventDefault(); });
  addEventListener('keyup', e => { gaze.key(e.code, false); }); addEventListener('blur', () => gaze.release());
}
$('to-intro').onclick = () => walkTo('film', () => void toIntro(true));
$('pilots-go').onclick = () => onward();
$('pilot-guest').onclick = () => { log.choose(null); toEurope(); };
$('restart').onclick = () => restart();
// Any key or click leaves the intro and the climb into the jet. Stopping the event keeps it from also pressing a button on the next screen.
addEventListener('keydown', e => {
  if (mode === 'lobby' && bound && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); arrive(); return; }
  if (mode !== 'intro' && mode !== 'boarding' || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  e.preventDefault(); e.stopImmediatePropagation(); if (mode === 'intro') introKey(); else seated();
}, true);
$('intro').onclick = introKey;
$('brief-next').onclick = $('reload').onclick = toArming;
$('brief-back').onclick = leaveTask;
$('brief-sky').onclick = () => { if (task) { task.sky = nextSky(task.sky!); world.setSky(task.sky); hut?.dress(task.sky); $('brief-sky').textContent = `Sky: ${SKY_NAMES[task.sky]}`; if (pair?.task) pair.task.sky = task.sky; } };
$('to-menu').onclick = () => toEurope();
$('abandon').onclick = leaveTask;
$('arm-back').onclick = () => { if (task) toBriefing(task); };
$('again').onclick = () => { if (paired()) toggleReady(); else begin('runway', false, task); };
$('arm-go').onclick = board;
$('boarding').onclick = () => seated();
$('fresh').onclick = () => { if (task) toBriefing({ ...task, seed: newSeed() }); };
const arrange = setUpArrange(cockpit.displays);
/** Where you looked before arranging the display, which needs the view ahead. */
let lookedAt: View = 'front';
$('to-arrange').onclick = () => { lookedAt = view; view = 'front'; arrange.refresh(); setMode('arrange'); };
function leaveArrange() { view = lookedAt; setMode('paused', 'Paused'); openPause('settings'); $('to-arrange').focus(); }
$('arr-done').onclick = leaveArrange;
setUpPause();
$('resume').onclick = () => { sound.start(); speaker.wake(); setMode('flying'); };
document.addEventListener('visibilitychange', () => { if (document.hidden && mode === 'flying') setMode('paused', 'Paused'); pair?.look(); playMusic(); });
addEventListener('resize', layout);

/** Follow the hand: touching the screen brings up the controls there, and a key puts them away. */
function setTouch(on: boolean) {
  if (ways.touch === on && document.body.classList.contains('touch') === on) return;
  ways.touch = on;
  document.body.classList.toggle('touch', on);
  if (mode !== 'loading') $('intro-skip').textContent = said(filmed !== null ? 'Press any key or click to start' : 'Press any key or click');
  $('boarding-skip').textContent = said('Press any key or click to go straight to the runway');
  if (!on) touch.update(null);
}
/** A tablet or phone, where fingers are the usual way. */
const handheld = matchMedia('(pointer: coarse)').matches;
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') setTouch(true); }, true);
// Typing a name on the tablet's own keyboard does not count.
addEventListener('keydown', e => { if (!(e.target instanceof HTMLInputElement)) setTouch(false); }, true);
// Safari would zoom the page with two thumbs on the controls.
addEventListener('gesturestart', e => e.preventDefault());
$('frame').addEventListener('contextmenu', e => { if (mode === 'flying') e.preventDefault(); });

// Mouse or touch: tap a display to use it, drag the edge of a window, or drag to look around, in the 3D cockpit or outside the jet.
let drag: { id: number; edge: Win | null; head: boolean; /** Has not moved yet, so it may be a tap. */ tap: boolean; reach: number; x: number; y: number } | null = null;
/** A right click gives the mouse the stick instead, and another one the pointer back. */
const mouse = new MouseStick($('stage'), $('mouse-stick'), input, () => mode === 'flying', () => !!drag, e => overRadar(e), say);
const stagePoint = (e: MouseEvent) => {
  const r = $('stage').getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * 1920, y: (e.clientY - r.top) / r.height * 1080 };
};
/** Is the pointer on the radar page, where the wheel changes the range? */
const overRadar = (e: MouseEvent) => { const p = stagePoint(e); return view === 'front' && !(strain.out > 0) && cockpit.onRadar(p.x, p.y); };
/** The key that does the same as touching this part of the cockpit. */
const PARTS = { map: 'KeyM', steer: 'KeyE', mirror: 'Digit4' } as const;
/** Does this flight carry weapons at all? */
const carries = () => mission instanceof Armed && !(mission instanceof SubHunt || mission instanceof SilentShip);
const weaponsOff = () => `The weapons are off: press Shift+C${cockpit.seated ? ', or open WEAPONS and press it' : ''}`;
/** All weapons on or off. */
function weapons() { if (carries()) { sound.shutter(); say(input.weapons(flight), 2); } else say('This flight carries no weapons', 2); }
/** Empty the fire extinguisher into the engine bay. */
function extinguish() {
  if (!(mission instanceof UnderFire)) { say('Nothing is burning', 2); return; }
  const had = mission.damage.bottle;
  say(mission.damage.extinguish(flight.power), 3);
  if (had && !mission.damage.bottle) sound.away('flare');
}
function showPage(page: Page) { const no = cockpit.show(page); if (no) say(no, 2); }
/** The next way of searching with the nose: wide, narrow, silent. */
function search() {
  const r = mission?.radar ?? idleRadar;
  if (r.lost) { say(r.dead ? 'The electrics are out: no radar and no infrared' : 'The radar is broken. Only the infrared sensor is left', 3); return; }
  r.next();
  say({ wide: 'Radar: wide search', narrow: 'Radar: narrow search around the target', silent: 'Radar silent. Infrared sensor only' }[r.search], 2);
}
/** Plus and minus, where American and German keyboards have them. */
const RANGE_KEYS: Record<string, 1 | -1> = { Equal: 1, BracketRight: 1, NumpadAdd: 1, Minus: -1, Slash: -1, NumpadSubtract: -1 };
/** Let the radar page show more or less. */
function radarRange(by: 1 | -1) { const km = cockpit.range(by); say(km === null ? 'The radar range changes on the AIR and GND pages: press 6 or 7' : `Radar range ${km} km`, 2); }
/** Say where the one of your own is that you want to find. */
function sayAlly(a: Ally | null) {
  if (!a) { say(cockpit.allies.length ? 'No friend selected' : 'None of your own to find here', 2); return; }
  const t = clockTo(flight, a.pos), km = t.range / 1000;
  say(`${a.name[0]}${a.name.slice(1).toLowerCase()}: ${km.toFixed(km < 10 ? 1 : 0)} km${flight.onGround ? '' : `, ${t.clock} o'clock`}`, 3);
}
/** The target under the cross of the helmet. While the eyes follow a target the cross is always on that one, so then Q goes through all of them. */
const underCross = () => mission instanceof Armed && cockpit.sight && view !== 'track' && !flight.onGround ? mission.underCross(flight, cockpit.sight) : null;
/** Keep Q to the radar page that is open. False if that page has no target, but the other one does. */
function onPage(m: Armed) { const page = cockpit.looking; m.only = page && (t => flies(t) === (page === 'air')); return !m.elsewhere; }
/** Choose a target that was tapped, or that the pilot looks at. */
function choose(id: number) {
  if (!(mission instanceof Armed)) return;
  if (!mission.pick(id)) { say('That one cannot be chosen now', 2); return; }
  impact.clear();
  cockpit.follow = true; staying = null;
  cockpit.pages.reach.fit(id);
  const name = mission.fix(flight)?.name;
  if (name) say(`Target: ${name.toLowerCase().replace(/^su-/, 'Su-')}`, 2);
}
/** Have no target at all, until the next choice by hand. */
function deselect() {
  if (!(mission instanceof Armed) || !mission.deselect()) { say('No target is selected', 2); return; }
  impact.clear();
  say('Target deselected', 2);
}
function tapped(x: number, y: number) {
  if (mode === 'flying' && (exit || climb && !climb.seated)) { input.onKey('Tap'); return; }
  if (climb) return;
  if (mode !== 'flying' || !isCockpit(view)) return;
  if (strain.out === 0 && !falling() && cockpit.lidAt(x, y)) { sound.shutter(); if (cockpit.lift()) say('Somebody packed you lunch', 3); return; }
  if (!(strain.out > 0) && !falling() && cockpit.canopyAt(x, y)) { sound.shutter(); openCanopy(); return; }
  // Looking elsewhere, any other tap looks ahead again.
  if (view !== 'front') { input.onKey('Digit1'); return; }
  const button = strain.out > 0 || falling() ? null : cockpit.switchAt(x, y);
  if (button) {
    // The first press opens the yellow cover, the next one reaches the button.
    const hand = cockpit.press(button);
    if (hand === 'opens') { sound.shutter(); say(`${{ power: 'POWER', engine: 'ENGINE', fire: 'FIRE EXT', weapons: 'WEAPONS' }[button]} cover open. Now press the button`, 3); }
    if (hand !== 'pressed') return;
  }
  if (button === 'weapons') { weapons(); return; }
  if (button === 'fire') { sound.shutter(); extinguish(); return; }
  if (button) { sound.shutter(); say(press(button, input.controls, flight), 3); return; }
  const tap = cockpit.touchAt(x, y);
  if (tap) {
    if ('page' in tap) showPage(tap.page);
    else if ('lens' in tap) otherLens();
    else if ('camera' in tap) seek();
    // The selected one again: let go of it.
    else if ('target' in tap) { if (mission instanceof Armed && mission.selected === tap.target) deselect(); else choose(tap.target); }
    else if ('ally' in tap) sayAlly(cockpit.findAlly(tap.ally));
    else if ('search' in tap) search();
    else if ('range' in tap) radarRange(tap.range);
    else if ('auto' in tap) say(cockpit.autoRange(), 2);
    else if ('expand' in tap) cockpit.pages.expand = !cockpit.pages.expand;
    else if ('extinguish' in tap) extinguish();
    // The selected one again: put it away.
    else if (mission instanceof Armed && !mission.weapons.away && mission.weapons.kind === tap.weapon && mission.weapons.has(tap.weapon)) say(mission.toggleWeapon(), 2);
    else if (mission instanceof Armed) say(mission.weapons.choose(tap.weapon) ? `${STORES[tap.weapon].name.replace(/,.*/, '')} selected` : `${STORES[tap.weapon].name.replace(/,.*/, '')}: none left`, 2);
    return;
  }
  const part = cockpit.partAt(x, y);
  const spot = finder.on && part === 'camera' ? cockpit.inPicture(x, y) : null;
  if (spot) { finder.point(flight, spot.x, spot.y, spot.aspect); return; }
  if (part === 'camera') say(`Display: ${cockpit.displays.enlarge().toLowerCase()}`, 2);
  else if (part && part !== 'page') input.onKey(PARTS[part]);
}
// The wheel over the radar page changes its range, one step for each notch.
let wheeled = 0;
$('stage').addEventListener('wheel', e => {
  if (mode !== 'flying' || !overRadar(e)) { wheeled = 0; return; }
  e.preventDefault();
  if (wheeled * e.deltaY < 0) wheeled = 0;
  wheeled += e.deltaMode ? e.deltaY * 30 : e.deltaY;
  if (Math.abs(wheeled) >= 60) { radarRange(wheeled > 0 ? 1 : -1); wheeled = 0; }
}, { passive: false });
$('stage').addEventListener('pointerdown', e => {
  if (drag || e.button !== 0 || mouse.on) return;
  const finger = e.pointerType === 'touch', p = stagePoint(e), edge = view === 'front' ? cockpit.edgeAt(p.x, p.y, finger ? 30 : 18) : null;
  if (view === 'flyby' || view === 'weapon' || (mode !== 'flying' && mode !== 'paused' && edge === null && view !== 'chase')) return;
  drag = { id: e.pointerId, edge, head: edge === null && isCockpit(view) && cockpit.seated, tap: true, reach: finger ? 18 : 6, ...p };
  $('stage').setPointerCapture(e.pointerId);
});
$('stage').addEventListener('pointermove', e => {
  if (mouse.on) return;
  const p = stagePoint(e);
  if (!drag) { $('stage').style.cursor = isCockpit(view) && (cockpit.lidAt(p.x, p.y) || cockpit.canopyAt(p.x, p.y)) ? 'pointer' : view !== 'front' ? '' : cockpit.switchAt(p.x, p.y) ? 'pointer' : cockpit.edgeAt(p.x, p.y) !== null ? 'col-resize' : ''; return; }
  if (e.pointerId !== drag.id) return;
  if (drag.tap && Math.hypot(p.x - drag.x, p.y - drag.y) < drag.reach) return;
  if (drag.tap && drag.head) $('stage').style.cursor = 'grabbing';
  drag.tap = false;
  if (drag.edge !== null) cockpit.dragEdge(drag.edge, p.x, p.y);
  else if (drag.head) world.head3d.drag((drag.x - p.x) * 0.0028, (drag.y - p.y) * 0.0028);
  else if (view === 'chase') {
    world.orbit.yaw -= (p.x - drag.x) * 0.004;
    world.orbit.pitch = Math.min(1, Math.max(-0.6, world.orbit.pitch + (p.y - drag.y) * 0.003));
  }
  Object.assign(drag, p);
});
for (const end of ['pointerup', 'pointercancel'] as const) $('stage').addEventListener(end, e => {
  if (!drag || e.pointerId !== drag.id) return;
  const { tap, edge, head, x, y } = drag;
  drag = null;
  if (tap) { if (end === 'pointerup') tapped(x, y); return; }
  if (edge !== null) cockpit.displays.save();
  if (head) { world.head3d.release(); $('stage').style.cursor = ''; }
});

function buildTuning() {
  const ranges: Record<keyof typeof tuning, [string, number, number, number]> = {
    rollRate: ['Roll rate', 1, 6, 0.1], maxG: ['Maximum G', 4, 12, 0.5], response: ['Pitch response', 1, 6, 0.1],
    dryThrust: ['Thrust, dry (kN)', 60, 160, 5], burnerThrust: ['Thrust, burner (kN)', 120, 260, 5],
    drag: ['Drag', 0.01, 0.05, 0.001], turnAssist: ['Turn assist', 0, 1, 0.1],
  };
  for (const key of Object.keys(ranges) as (keyof typeof tuning)[]) {
    const [name, min, max, stepSize] = ranges[key];
    const label = document.createElement('label'), out = document.createElement('output'), range = document.createElement('input');
    Object.assign(range, { type: 'range', min, max, step: stepSize, value: tuning[key] });
    out.textContent = String(tuning[key]);
    range.oninput = () => { tuning[key] = Number(range.value); out.textContent = range.value; };
    range.onchange = () => range.blur();
    label.append(name, out, range);
    $('tuning').append(label);
  }
}

function afterStep() {
  if (eyesDue && !flight.onGround && !flight.wheels) { eyesDue = false; if (!eyes.on) eyes.start(null); }
  if (watching()) { if (mission!.phase !== 'defend') toDebrief(); return; }
  if (flight.crashed && sortie?.bailOut(flight)) {
    view = 'chase'; before = snapshot(); strain = fresh(); input.reset(false); orders.hide();
    say(`${flight.crashed}. You now see your friend's jet`, 7);
    return;
  }
  if (mission instanceof Lesson) {
    if (mission.phase === 'done') { trained(mission.course); setMode('over', trainedWell(mission.course)); $('more-training').focus(); }
    else if (flight.crashed) setMode('over', `${flight.crashed}. That happens to everybody. Try this part again?`);
    return;
  }
  if (mission && (flight.crashed || mission.phase === 'failed' || mission.phase === 'done')) { toDebrief(); return; }
  if (flight.crashed) { setMode('over', `${flight.crashed}. Try again?`); return; }
  if (flight.flown && flight.onGround && !flight.broken && len(flight.vel) === 0 && !landedShown && !mission) {
    landedShown = true;
    say(`Safely down. Touchdown at ${(flight.touchdown * 196.85).toFixed(0)} feet per minute`, 8);
  }
  if (!flight.onGround) landedShown = false;
}

/** Are the targets of this flight on the ground or at sea? */
const onSurface = () => (mission instanceof Lesson ? mission.atSea : mission instanceof Range ? mission.surface : mission instanceof GroundFire && !((mission instanceof Airfield || mission instanceof Ghost || mission instanceof Flown || mission instanceof Hornets) && (mission.selected < 0 || mission.selected >= mission.targets.length))) || mission instanceof Boats || mission instanceof SubHunt || mission instanceof SilentShip;
/** Does somebody shoot back? In training only while that is being taught. */
const defending = () => mission instanceof UnderFire && (!(mission instanceof Lesson) || mission.defending);
/** What the tactical view shows beside your jet: the nearest missile, or else what was just destroyed, or else the target. */
const opponent = () => (mission instanceof UnderFire ? mission.threat(flight)?.pos : null) ?? impact.at ?? mission?.fix(flight)?.pos ?? null;
/** Holding the cannon key near an aircraft brings the nose onto the mark. Never towards a friend, the ground or a ship. */
const gunAim = new GunAim();
let guided: Controls | null = null;
function guide() {
  guided = null;
  if (mission instanceof Armed) mission.weapons.unaided = prefs.aim === 'off';
  if (falling()) { finder.close(); return; }
  mind();
  if (ring.on) {
    if (finder.on) finder.slew(flight, input.controls.roll, (input.invertPitch ? 1 : -1) * input.controls.pitch, STEP);
    const c = guided = { ...input.controls };
    ring.steer(flight, c, STEP, +input.holds('KeyW') - +input.holds('KeyS'));
    Object.assign(input.controls, { throttle: c.throttle, burner: false });
    return;
  }
  if (!(mission instanceof Armed) || mission instanceof SubHunt || mission instanceof SilentShip) return;
  // Only towards what the head-up display shows a lead mark for.
  const fix = mission.fix(flight), good = fix && fix.side !== 'friend' && fix.source !== 'GROUND' && fix.source !== 'SEARCH';
  guided = gunAim.steer(flight, input.controls, input.trigger, mission.weapons, good ? mission.aim : null, mission.selected, STEP, tuning);
}
/** What the jet does with your controls: a damaged engine gives less. */
const controls = () => { const c = exit ? exit.out.controls : held(strain, guided ?? input.controls); return mission instanceof UnderFire ? mission.damage.limit(c) : c; };
/** Moments that need normal speed. */
const danger = () => strain.out > 0 || !!falling() || !flight.onGround && (warn.stall || warn.terrain) || mission instanceof UnderFire && (!!mission.threat(flight) || mission.damage.fire !== null);
/** What has been dropped on this flight, for the jump that the jet makes each time. */
const drops: Drop[] = [];
/** The jet nods on its wheels when it brakes. */
const legs = new Legs();
/** A weapon left the jet. A bomb drops without a sound; an anti-ship missile lights its motor only after it has dropped. */
function left(kind: Missile['kind'] = 'ir') {
  const { burn, skim } = SEEKERS[kind];
  const drop = dropped(kind, flight.time);
  if (drop) drops.push(drop);
  if (burn) sound.away(kind === 'ffar' ? 'rocket' : 'launch', skim ? SKIM.drop : 0);
}
/** You were hit: a bang, a shaking panel and a red edge for a moment. */
function struck(by: 'round' | 'missile') {
  pace = 1;
  sound.hit(by);
  if (!still.matches) cockpit.jolt = 1;
  $('struck').classList.add('now');
  setTimeout(() => $('struck').classList.remove('now'), 90);
}

/** Small, unhurried corrections, as a pilot makes in level flight. */
const introSurfaces = ({ own }: Frame) => surfacesFor({ ...own.stick, yaw: 0, brake: false }, { vel: v3(0, 0, -200), alpha: own.alpha, flaps: own.wheels, onGround: false });

/** On a tablet: draw fewer lines when the picture has been slow for a while. */
let slow = 0;
function keepUp(took: number) {
  if (!handheld || prefs.detail !== 'auto' || mode !== 'flying' || pixels || took > 0.25 || world.finest <= 720) return;
  slow = Math.max(0, slow + (took > 1 / 38 ? took : -took));
  if (slow > 2.5) { slow = 0; world.finest -= 180; layout(); }
}

/** Counts pictures while you fly, for the statistics at the top of the picture. `worst` is the longest wait for one, in milliseconds. */
const pictures = { from: 0, n: 0, slowest: 0, rate: 0, worst: 0 };
/** Pictures per second before head tracking was switched on, to compare with. 0 when not known. */
let paceBefore = 0;
function countPictures(now: number, took: number) {
  const p = pictures;
  if (mode !== 'flying') { p.from = 0; $('tracking').hidden = true; return; }
  if (!p.from) { Object.assign(p, { from: now, n: 0, slowest: 0 }); return; }
  p.n++; p.slowest = Math.max(p.slowest, took);
  if (now - p.from < 1000) return;
  p.rate = p.n * 1000 / (now - p.from); p.worst = p.slowest;
  Object.assign(p, { from: now, n: 0, slowest: 0 });
  if ($('tracking').hidden = prefs.statistics === 'off') return;
  const { faces, took: each, delay } = face.pace, tracked = face.state === 'on';
  $('tracking').textContent = [`Picture ${p.rate.toFixed(0)}/s${tracked && paceBefore ? `, was ${paceBefore.toFixed(0)}` : ''}, slowest ${p.worst.toFixed(0)} ms, ${$<HTMLCanvasElement>('world').height} lines`,
    !tracked ? '' : !cockpit.seated || !isCockpit(view) ? 'Head tracking waits for the 3D cockpit' : face.seen ? `Face ${faces.toFixed(0)}/s, ${each.toFixed(0)} ms each, ${delay.toFixed(0)} ms behind` : 'No face in the camera'].filter(Boolean).join('\n');
}

/** For a tablet, on the pause card: what to pass on when something looked wrong. The last fault is kept until the next one. */
const losses = { n: 0 };
declare const __MADE__: string;
function checkText() {
  const { map, display, screen: glass } = cockpit.watch.found, c = world.renderer.domElement;
  return `Version ${__MADE__}. Screen ${innerWidth} x ${innerHeight} x ${devicePixelRatio}, ${c.height} lines, ${pictures.rate.toFixed(0)} pictures/s. Painted pictures ${paintedMemory()} MB, on the graphics chip ${world.renderer.info.memory.textures}. Empty displays: map ${map}, display ${display}, screen ${glass}. Graphics lost ${losses.n} times.`;
}
function keepCheck(what: string) { try { localStorage.setItem('last-fault', `${new Date().toLocaleString('en-GB')}, ${what}. ${checkText()}`); } catch { /* storage is optional */ } }
function showCheck() {
  let old = ''; try { old = localStorage.getItem('last-fault') ?? ''; } catch { /* storage is optional */ }
  $('check').textContent = `Display check: ${checkText()}${old ? `\nLast fault: ${old}` : ''}`;
}
world.renderer.domElement.addEventListener('webglcontextlost', () => { losses.n++; keepCheck('graphics lost'); });
// Pictures and models go to the chip again by themselves, but what a room drew only once is gone. Without this it stays dark.
world.renderer.domElement.addEventListener('webglcontextrestored', () => { for (const r of [lounge, changing, room, hut, bay]) r?.relight(); });

let last = performance.now(), pending = 0, warnAt = 0, placeAt = 0;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  keepUp((now - last) / 1000);
  countPictures(now, now - last);
  // Among the preferences the camera only shows whether it sees a face.
  const away = face.update(now, calibration.open || choosing() || mode === 'lookout' || mode === 'flying' && cockpit.seated && isCockpit(view));
  world.head3d.guide(mode === 'flying' ? away : null);
  calibration.update(dt);
  if (choosing()) cameraChoice.watch(); else cameraChoice.close();
  last = now;
  if (mode === 'flying') {
    if (pace > 1 && danger()) { pace = 1; if (!$('message').textContent) say('Back to normal speed', 2); }
    talk().radio.pace = pace; talk().radio.busy = () => speaker.talking;
    heed(performance.now());
    pending += dt * pace;
    while (pending >= STEP && mode === 'flying') {
      before = snapshot();
      // Nobody flies ahead while the other one is still climbing in.
      if (sortie?.link && pair?.flying && !sortie.link.open) { sortie.link.knock(STEP); pending -= STEP; if ($('message').textContent !== WAITING) say(WAITING, 1); continue; }
      if (watching()) { sortie!.watch(flight, STEP); if (mission instanceof UnderFire) { gunSmoke.step(ourRounds(mission), STEP, theirRounds(mission)); flareSmoke.step(mission.flares, STEP); if (mission.news) mission.news = ''; } afterStep(); pending -= STEP; continue; }
      if (exit) { alone(); pending -= STEP; continue; }
      vapour.step([self(before), ...before.planes], STEP, p => world.damp(p));
      for (const b of vapour.shocks(view === 'flyby' ? world.place : before.pos)) sound.shock(b.metres, b.wait);
      contrails.step([self(before), ...before.planes], STEP);
      const { throttle: hand, off } = input.controls, awake = !strain.out;
      input.update(STEP);
      settle(input.controls, flight);
      if (!awake) { Object.assign(input.controls, { throttle: hand, off }); input.trigger = input.launching = false; }
      if (awake && input.asked && carries() && !falling()) say(weaponsOff(), 3);
      guide();
      const whole = !flight.broken;
      step(flight, controls(), tuning);
      if (whole && flight.broken) say(`The wheels broke on the ${soil()}`, 5);
      else if (!flight.broken && flight.onGround && flight.time > toldRough && len(flight.vel) > WHEELS.safe * 0.85 && rough(flight.pos)) { toldRough = flight.time + 8; say(`Too fast for the ${soil()}. Slow down, or the wheels break`, 3); }
      legs.step(flight, controls().brake, STEP);
      endure(strain, flight.g, STEP);
      if (awake && strain.out > 0) say('You blacked out', 5);
      else if (!toldStrain && strain.drain > 0.4) { toldStrain = true; say('Too many G: ease the pull before you black out', 3); }
      if (mission) {
        const phase = mission.phase, twist = mission instanceof Armed ? mission.twist : 'none';
        if (mission instanceof Armed) {
          const hits = mission instanceof UnderFire ? mission.struck : 0;
          const blasts = mission.blasts.at(-1)?.id ?? -1;
          mission.weapons.trigger = input.trigger && !(mission instanceof SubHunt || mission instanceof SilentShip);
          mission.weapons.salvo = input.launching;
          if (input.controls.safe) mission.weapons.cancel();
          // Without your senses you look at nothing.
          mission.weapons.sight = awake ? cockpit.sight : null;
          const { rockets, missiles } = mission.weapons.used;
          const atSea = mission instanceof Lesson && mission.atSea;
          if (mission instanceof Lesson) mission.screen = cockpit.screen;
          // Practice puts you back in the air at once, so this is the only moment to hear it.
          if (mission instanceof Range && flight.crashed) sound.play('crash');
          if (sortie) sortie.step(flight, STEP); else { mission.step(flight, STEP); slide(flight, STEP); }
          gunSmoke.step(ourRounds(mission), STEP, theirRounds(mission));
          flareSmoke.step(mission instanceof UnderFire || mission instanceof LowRaid ? mission.flares : [], STEP);
          if (mission instanceof Range) { freeTower.step(flight, STEP); freeRadio.step(STEP); }
          if (mission.weapons.used.rockets > rockets) left('ffar'); else if (mission.weapons.used.missiles > missiles) left(mission.weapons.flying.at(-1)?.kind);
          // The target changes from the air to the sea, and the radar page with it.
          if (mission instanceof Lesson && mission.atSea !== atSea) cockpit.fresh(onSurface() ? 'ground' : 'air');
          const hurt = mission instanceof UnderFire && mission.struck > hits, fresh = mission.blasts.filter(b => b.id > blasts).map(b => ({ size: b.size, off: len(v3(b.pos.x - flight.pos.x, b.pos.y - flight.pos.y, b.pos.z - flight.pos.z)) }));
          // A warhead beside you is heard as the hit itself.
          if (hurt) struck(fresh.some(b => b.off < 60) ? 'missile' : 'round');
          for (const b of fresh.slice(-3)) if (!(hurt && b.off < 60)) sound.explosion(b.off, b.size);
          if (mission instanceof SubHunt && !closeMap && Math.hypot(mission.area.pos.x - flight.pos.x, mission.area.pos.z - flight.pos.z) < 9000) { closeMap = true; cockpit.zoomIn(); }
          if (mission instanceof SilentShip && !closeMap && mission.near(flight)) { closeMap = true; cockpit.zoomIn(2); }
          if (mission.news) { say(mission.news); mission.news = ''; }
        } else sortie!.step(flight, STEP);
        // Something new to decide or do: give the pilot time to read it.
        if (phase !== mission.phase || mission instanceof Armed && mission.twist !== twist) pace = 1;
        // Training uses both: points to fly to, and the runway.
        if (mission instanceof Lesson && (phase === 'home') !== (mission.phase === 'home')) { cockpit.follow = mission.phase !== 'home'; cockpit.waypoint = 0; }
        // The escort is over: hand navigation back to the runway.
        // After a strike, steering stays on the second target while there is one.
        const more = mission instanceof Strike && mission.more, had = secondUp;
        secondUp = more && mission.phase === 'home';
        if ((phase !== 'home' && mission.phase === 'home' && !more) || (had && !secondUp)) {
          steered = null;
          // An enemy you still have keeps its place on the displays until you lose it, or press E.
          if (cockpit.follow && mission instanceof Armed && holding(mission.fix(flight))) staying = { on: mission.selected, until: flight.time + 5 };
          else { cockpit.follow = false; cockpit.waypoint = 0; }
        }
        if (staying) {
          const same = mission instanceof Armed && mission.selected === staying.on;
          if (!cockpit.follow) staying = null;
          else if (same && holding(mission.fix(flight))) staying.until = flight.time + 5;
          else if (!same || flight.time > staying.until) { staying = null; cockpit.follow = false; cockpit.waypoint = 0; }
        }
      } else { slide(flight, STEP); idleRadar.step(flight, [], STEP); freeTower.step(flight, STEP); freeRadio.step(STEP); }
      afterStep();
      pending -= STEP;
    }
  } else pending = 0;
  if (climb && mode === 'flying') { for (const what of climb.step(dt)) { sound.climb(what); /* From the handle you turn back, to see the canopy go up. */ if (what === 'motor' && climb.seated && view !== 'front') input.onKey('Digit1'); } if (climb.seated && climb.rising) view = 'front'; if (climb.done) climbedOut(); }

  // In the menus you see clearly, however hard you were pulling.
  showSight(mode === 'flying' ? sight(strain) : null, !handheld);
  sound.hearing = strain.out > 0 ? 0.15 : 1 - 0.6 * sight(strain).dark;

  if (mode === 'intro') {
    film(now, dt);
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    return;
  }

  if (mode === 'europe' || mode === 'campaign') {
    const o = ops(), here = mode === 'europe', signs = here ? regionPins : frontPins;
    o.still = still.matches;
    if (here) o.choose(chosenPlace());
    o.draw(world.renderer, dt, here ? 'map' : 'table', signs.free(), here ? [] : signs.sizes());
    signs.place(here ? o.regions() : o.table.places(o.camera));
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    return;
  }
  if (mode === 'lobby' || mode === 'school' || mode === 'board' || mode === 'manual' || mode === 'lookout') {
    const o = lobby(), f = $('frame'), tall = f.offsetHeight, wide = tall * 16 / 9, part = f.offsetWidth / wide, free = { left: 0.5 - part / 2, right: 0.5 + part / 2, top: 0, bottom: 1 };
    const put = (e: HTMLElement, { x0, y0, x1, y1 }: { x0: number; y0: number; x1: number; y1: number }) => { const l = f.offsetWidth / 2 + (x0 - 0.5) * wide; e.style.left = `${l.toFixed(1)}px`; e.style.top = `${(y0 * tall).toFixed(1)}px`; e.style.width = `${((x1 - x0) * wide).toFixed(1)}px`; e.style.height = `${((y1 - y0) * tall).toFixed(1)}px`; };
    o.beside = innerWidth <= 820 || innerHeight <= 600 ? 0.36 : 0.46;
    if (mode === 'lookout') Object.assign(o.gaze, gaze.update(dt, away, still.matches));
    o.draw(world.renderer, dt, free);
    if (mode === 'lobby') { o.spots().forEach((r, i) => put($(LEADS[i]), r)); $('lobby').classList.toggle('walking', !!bound || !o.there); if (bound && o.there) arrive(); }
    else if (mode === 'school') { put($('school'), o.screen(free)); $('school').classList.toggle('on', o.there); }
    else if (mode === 'manual') { o.close = tall < 700; put($('manual'), o.screen(free, 'manual')); $('manual').classList.toggle('on', o.there); }
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    return;
  }
  if (mode === 'pilots') {
    const paper = $('pilots-paper'), f = $('frame'), part = f.offsetWidth / (f.offsetHeight * 16 / 9), left = 0.5 - part / 2;
    lockerRoom().draw(world.renderer, dt, { left, right: left + paper.offsetLeft / f.offsetWidth * part, top: 0, bottom: 1 });
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    return;
  }
  // Everything else shows the world.
  if (!ready) return;

  if ((mode === 'brief' || mode === 'debrief') && hut) {
    const after = mode === 'debrief', signs = after ? debriefSigns : briefSigns, free = signs.free();
    // The replay's controls lie below the table.
    if (after) { free.bottom = $('debrief-replay').offsetTop / $('debrief').offsetHeight - 0.01; hut.play(replay(dt)); }
    hut.still = still.matches;
    hut.draw(world.renderer, dt, free, signs.sizes());
    signs.place(hut.places());
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    return;
  }

  if (mode === 'boarding') {
    const dark = shelter().ascend(world.renderer, dt, cockpit.room);
    $('fade').style.opacity = String(dark);
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    if (dark >= 1) seated(place());
    return;
  }
  if (mode === 'arming') {
    const b = shelter();
    b.board = $('arm-board').offsetHeight / $('frame').offsetHeight;
    b.draw(world.renderer, dt);
    placeTags(b.labels(), i => b.busy(i));
    for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = 'hidden';
    sound.update(flight, false, true);
    return;
  }

  // Draw between the last two simulation steps so motion is even at any refresh rate.
  const t = mode === 'flying' ? pending / STEP : 1, a = before, b = seat();
  const flat = qnorm({ x: lerp(a.att.x, b.att.x, t), y: lerp(a.att.y, b.att.y, t), z: lerp(a.att.z, b.att.z, t), w: lerp(a.att.w, b.att.w, t) });
  // Something heavy was dropped: the jet jumps up and settles again.
  const kick = jump(drops, flight.time - (1 - t) * STEP), nod = still.matches || watching() ? { nose: 0, rise: 0, lean: 0 } : legs.at(t), nose = kick.nose + nod.nose, lifted = scale(axes(flat).up, kick.rise + nod.rise);
  const pos = v3(lerp(a.pos.x, b.pos.x, t) + lifted.x, lerp(a.pos.y, b.pos.y, t) + lifted.y, lerp(a.pos.z, b.pos.z, t) + lifted.z);
  const att = nose || nod.lean ? qnorm(qmul(flat, { x: Math.sin(nose / 2), y: 0, z: Math.sin(nod.lean / 2), w: Math.cos(nose / 2) })) : flat;
  const planes = traffic().map(n => ({ n, p: a.planes.find(q => q.key === n.key) ?? n })).map(({ n, p }) => ({
    key: n.key, kind: n.kind, nation: nationOf(n.key), burning: n.burning, power: n.power, dead: n.dead, still: n.still, empty: n.empty, wheels: n.wheels, gear: n.gear, left: n.left, down: n.down, torn: n.torn, frame: n.frame, stores: n.stores, hatches: n.hatches, stick: n.kind === 'su35' || n.kind === 'su57' || n.kind === 'mig31' || n.kind === 'gripen' ? stickFrom(p.att, n.att, STEP, n.brake) : undefined,
    pos: v3(lerp(p.pos.x, n.pos.x, t), lerp(p.pos.y, n.pos.y, t), lerp(p.pos.z, n.pos.z, t)),
    att: qnorm({ x: lerp(p.att.x, n.att.x, t), y: lerp(p.att.y, n.att.y, t), z: lerp(p.att.z, n.att.z, t), w: lerp(p.att.w, n.att.w, t) }),
  }));
  const armed = mission instanceof Armed ? mission : null, raid = mission instanceof Raid ? mission : null, low = mission instanceof LowRaid ? mission : null, sea = mission instanceof SubHunt ? mission : null, silent = mission instanceof SilentShip ? mission : null, fight = mission instanceof UnderFire && defending() ? mission : null, strike = mission instanceof Strike ? mission : null, boats = mission instanceof Boats ? mission : null, column = mission instanceof Column ? mission : null, radars = mission instanceof RadarHunt ? mission : null, defended = mission instanceof GroundFire && defending() ? mission : null, duel = mission instanceof Duel ? mission : null, jam = defended?.jammer(flight) ?? null;
  // Aircraft are drawn a part of a step behind; so is what flies along with them.
  const late = (1 - t) * STEP;
  const effects = armed && {
    tracers: [...armed.weapons.bullets.filter(b => gunSmoke.glows(b)).map(b => drawn(b, late, b.mate === undefined ? scale(flight.vel, STEP) : undefined)), ...(low?.team.tracers ?? []), ...(mission instanceof Advance ? mission.shells.filter(q => q.age > 0 && q.left > 0).map(q => drawn(q, late)) : []), ...(mission instanceof Heavies ? mission.rounds.filter(b => gunSmoke.glows(b)).map(b => drawn(b, late)) : [])], incoming: (fight?.bullets ?? []).filter(b => b.life !== undefined || gunSmoke.glows(b)).map(b => drawn(b, late)),
    muzzle: armed.weapons.firing ? { ...muzzle({ pos, att }), ahead: axes(att).fwd } : null, flares: flareSmoke.show(late), puffs: armed.smoke,
    plumes: armed.weapons.flying.filter(m => m.kind === 'asm').map(m => ({ pos: planes.find(p => p.kind === 'asm' && p.key === `missile${m.id}`)?.pos ?? m.pos, vel: m.vel, lit: !m.spent && m.age > SKIM.drop && m.age < SKIM.boost, trail: m.trail })),
    rockets: [...armed.weapons.flying.filter(m => m.kind !== 'asm' && SEEKERS[m.kind ?? 'ir'].glide === undefined).map(m => ({ m, burn: SEEKERS[m.kind ?? 'ir'].burn, smoke: smokeOf(m), yours: !m.wing && !m.post })),
      ...(fight?.missiles ?? []).map(m => ({ m, burn: fight!.motor(m).burn, smoke: smokeAtYou(m, fight!.heat), yours: false }))]
      .map(({ m, burn, ...more }) => ({ ...more, pos: planes.find(p => p.key === `missile${m.id}`)?.pos ?? m.pos, vel: m.vel, lit: !m.spent && m.age < burn, trail: m.trail, from: m.from, age: m.age })),
    trails: armed.mist(late, view === 'flyby' || view === 'weapon' ? null : pos), blasts: armed.blasts, gunshots: mission instanceof Advance ? mission.shells : [], breakups: armed.breakups, impacts: (fight ? [...armed.weapons.impacts, ...fight.marks] : armed.weapons.impacts).map(m => 'drift' in m && m.drift ? { ...m, pos: v3(m.pos.x - m.drift.x * late, m.pos.y - m.drift.y * late, m.pos.z - m.drift.z * late) } : m), scars: armed.scars, holes: armed.weapons.holes, buildings: armed.structures.list,
    fires: [...armed.structures.burning, ...(mission instanceof Lesson ? mission.hulks.filter(h => h.holed && h.sunk === null).map(h => ({ ...h.pos, y: 14, size: 0.2 })) : []), ...(mission instanceof Lesson ? mission.hulks.filter(h => h.sunk !== null && armed.time - h.sunk < 40).map(h => ({ ...h.pos, size: 0.9 })) : []),
      ...(raid?.arrived || low?.arrived ? [{ x: STATION.x + 25, y: groundHeight(STATION.x, STATION.z) + 30, z: STATION.z, size: 1 }] : []),
      ...(raid?.twist === 'missed' ? [{ x: STORE.x, y: groundHeight(STORE.x, STORE.z) + 12, z: STORE.z, size: 0.8 }] : []),
      ...(strike?.sites.filter(t => t.gone && (!strike.sea || strike.time - t.goneAt < 40)).map(t => ({ ...t.pos, size: t.what === 'depot' || strike.sea ? 0.9 : 0.45 })) ?? []),
      ...(mission instanceof Beachhead ? mission.targets.filter(t => t.gone ? t.what !== 'ship' || armed.time - t.goneAt < 40 : t.frame.faults.length).map(t => ({ ...t.pos, size: !t.gone ? 0.2 : t.what === 'dump' || t.what === 'ship' ? 0.9 : 0.45 })) : []),
      ...(mission instanceof BorderRaid || mission instanceof Range ? mission.burning : []),
      // Damaged but not destroyed: a thinner column.
      ...(strike?.sites.filter(t => !t.gone && t.frame.faults.length).map(t => ({ ...t.pos, size: strike.sea ? 0.45 : 0.2 })) ?? []),
      ...([...column?.smoking ?? [], ...radars?.smoking ?? []].map(v => ({ ...v.pos, size: v.end === 'burnt' ? 0.45 : 0.2 }))),
      ...(boats?.smoking.map(b => ({ ...b.pos, size: b.gone ? 0.3 : 0.12 })) ?? []), ...(boats?.arrived ? [{ ...boats.ship.pos, y: 8, size: 0.8 }] : []),
      // Crashed aircraft burn, then smoulder on; craters smoke for a while.
      ...armed.scars.flatMap(s => { const k = smoulder(s); return k ? [{ ...s.pos, ...k, seed: 1000 + s.id * 7 }] : []; })],
  };
  followPlan(now);
  if (mode !== 'flying') orders.hide(); else if (orders.open) orders.update(sortie?.orders(flight) ?? null, now);
  input.menu = orders.open;
  const led = mode === 'flying' && !exit && !watching() ? talk().tower.line(flight) : '', hint = led || (mode === 'flying' && !exit ? talk().tower.hint(flight) : '');
  // The tower leads you in: the steering mark is for the way home now. E still changes it.
  if (!!led !== leading) { leading = !!led; if (leading) { steered = { follow: cockpit.follow, waypoint: cockpit.waypoint }; cockpit.follow = false; cockpit.waypoint = 0; } }
  const engine = exit || flight.crashed || watching() ? '' : !input.controls.dead && flight.awake < 1 ? 'The displays are coming on' : flight.starting ? 'The engine is starting' : input.controls.off ? `${input.controls.dead ? 'The jet is switched off' : 'The engine is off'}: press Shift+S to start it${cockpit.seated && flight.onGround ? input.controls.dead ? ', or open POWER and press it' : ', or open ENGINE and press it' : ''}` : '';
  // A reminder, once an enemy is near or a lesson is about the weapons.
  const foe = mission?.fix(flight), cold = !engine && !exit && !watching() && !flight.onGround && input.controls.safe && carries() && (mission instanceof Lesson ? mission.part === 'weapons' : foe?.side === 'hostile' && Math.hypot(foe.pos.x - flight.pos.x, foe.pos.z - flight.pos.z) < 30000) ? weaponsOff() : '';
  const roll = !mission && backHome(flight) ? wayIn(flight) : '', out = sortie?.holding && outbound(flight) ? sortie.behind(flight) || wayOut(flight, sortie.tower.cleared === 'takeoff') : sortie?.joining ?? '';
  $('objective').textContent = mode === 'flying' ? climb ? climb.words && (ways.touch ? climb.words + (climb.seated ? '' : '\nTap to go on') : `${climb.words}\nPress Enter for the debriefing`) : exit ? said(`${exit.out.words}${exit.out.open >= 1 ? '\nPress any key to go on' : ''}`) : falling() ? said(`The jet is lost! Press Shift+E to eject: ${Math.ceil(falling()!.left)} s`) : sortie?.ending ? said(sortie.ending) : said([roll || engine || cold, out, mission?.objective(flight), mission?.alert(flight), sortie?.fuelNote(flight), mission instanceof Lesson || roll ? '' : hint].filter(Boolean).join('\n')) : '';
  const calls = mode === 'flying' ? talk().radio.calls : [], spoken = said(calls.map(c => `${c.from}: ${c.text}`).join('\n'));
  if ($('radio').textContent !== spoken) $('radio').textContent = spoken;
  if (mode === 'flying' && talk().radio.sent > heard) { heard = talk().radio.sent; const c = calls.at(-1); if (c) hear(c.from, c.text); }
  const faster = mode === 'flying' ? [ring.on ? 'CIRCLE' : '', pace > 1 ? `x${pace}` : ''].filter(Boolean).join('  ') : '';
  if ($('pace').textContent !== faster) $('pace').textContent = faster;
  const wheels = mode === 'flying' && !exit && !climb && !isCockpit(view) ? `GEAR ${gearState(flight)}` : '';
  if ($('wheels').textContent !== wheels) { $('wheels').textContent = wheels; $('wheels').classList.toggle('moving', wheels === 'GEAR MOVING'); }
  // The painted cockpit has no picture for looking down.
  if (view === 'down' && !cockpit.seated) view = 'front';
  if (watching() && isCockpit(view)) view = 'chase';
  const fix = mission?.fix(flight) ?? null, aimed = aimCamera(fix, planes), lens = finder.on ? { ...finder.look(flight, world.overcast), at: finder.at, late: false } : aimed;
  // While you fly yourself, your own windows stay, and only the camera's picture changes.
  cockpit.displays.searching = finder.on && (ring.on || !!seekable());
  if (mission instanceof GroundFire) mission.camera = finder.on ? finder.at : null;
  linger(fix, planes);
  // The eyes follow while there is something to follow away from the nose. A glance to the side or an outside view goes before it.
  if (mode === 'flying' && (view === 'front' || view === 'track')) view = eyes.update(inEyes(fix), pos, axes(att).fwd, cockpit.seated ? axes(att).up : null) ? 'track' : 'front';
  if (view === 'tactical' && !opponent() && mode === 'flying') view = 'chase';
  // Once the explosion has been seen, you are back in the cockpit.
  if (view !== 'weapon') rider.stop();
  const shot = rider.weapon && rider.update(planes.find(p => p.key === `missile${rider.weapon!.id}`)?.pos ?? rider.weapon.pos, mode === 'flying' ? dt : 0, armed?.blasts);
  if (view === 'weapon' && !shot) view = 'front';
  let outside: Scene['film'];
  if (exit) {
    const at = planes.find(p => p.key === 'ejected')?.pos ?? (() => { const f = axes(att).fwd; return v3(pos.x + f.x * 3.6, pos.y + f.y * 3.6 + 0.3, pos.z + f.z * 3.6); })(), shot = exit.out.camera(at, pos, exit.turn, mode === 'flying' ? dt : 0, world.orbit.yaw);
    exit.turn = shot.turn; outside = shot; view = 'chase';
  }
  const gone = climb && !climb.seated ? climb.pose(seatedPose()) : null;
  if (gone) {
    const f = v3(-Math.sin(gone.yaw) * Math.cos(gone.pitch), Math.sin(gone.pitch), -Math.cos(gone.yaw) * Math.cos(gone.pitch)), e = rotate(att, gone.eye), d = rotate(att, f), eye = v3(pos.x + e.x, pos.y + e.y, pos.z + e.z), [a, b] = [gone.yaw / 2, gone.pitch / 2];
    outside = { eye, look: v3(eye.x + d.x, eye.y + d.y, eye.z + d.z), fov: gone.fov, middle: gone.middle, head: { x: Math.cos(a) * Math.sin(b), y: Math.sin(a) * Math.cos(b), z: -Math.sin(a) * Math.sin(b), w: Math.cos(a) * Math.cos(b) } }; view = 'chase';
  }
  cockpit.room.canopy({ pull: climb?.pull ?? 0, open: climb?.open ?? 0, ladder: climb?.ladder ?? 0, tint: climb?.tint ?? 0, lit: climb ? 'moving' : parked() ? 'ready' : 'off' });
  const glass = () => {
    world.mirrors(cockpit.mirrors);
    if (cockpit.picture && lens?.at) world.closeUp({ ...cockpit.picture, at: lens.at, wide: lens.wide, heat: hot(), gain: finder.on ? HEAT.search : 1 });
  };
  world.clearing(clearings.now(mission, mission instanceof Bridge || mission instanceof Rescue || mission instanceof Depot || mission instanceof Command ? mission.open : mission instanceof Shadow ? mission.glade : SHUT));
  world.tracks(mission instanceof Depot || mission instanceof Command ? mission.tracks : null);
  world.field(mission instanceof Airfield ? { x: mission.site.x, z: mission.site.z, lie: mission.lie } : null);
  const host = watching();
  world.parking(host ? null : lamp(flight), berthOf(flight)); world.shelter(host ? host.door : flight.door, pos, host?.berth ?? berthOf(flight), sortie?.wings);
  world.render(pos, att, view, flight.time, dt, { wheels: watching()?.gear ?? flight.wheels, burning: watching()?.burning ?? flight.burning, power: watching()?.power ?? (engineRuns(flight) ? flight.power : null), heading: headingOf(axes(att).fwd), surfaces: surfacesFor(controls(), flight) }, { planes, effects, vapour: { ...vapour.show([self({ pos, att }), ...planes], t, view === 'flyby' || view === 'weapon' ? null : pos), high: contrails.show([self({ pos, att }), ...planes], t), gun: armed ? gunSmoke.show((1 - t) * STEP) : [] }, hurt: watching()?.damage ?? (mission instanceof UnderFire ? mission.damage : undefined), stores: armed?.weapons.stores ?? (task ? chosenLoad(task) : loadout(0)), vel: flight.vel, look: impact.at ?? fix?.pos ?? null, duel: view === 'tactical' ? opponent() : null, shot, spot: lens?.at && !lens.blind && defended ? lens.at : null, grove: mission instanceof Command && lens?.at && !lens.blind ? lens.at : null, seat: cockpit.seated ? still.matches ? 'still' : 'smooth' : null, glass, film: outside, left: exit ? exit.out.wrecked === null ? 'empty' : 'gone' : null });

  if (gone) world.around(climb!.body, underSky(world.sunlight(pos.y), pos));
  if (climb) { const f = $('fade'); f.hidden = false; f.style.opacity = String(climb.dark); }
  if (exit || climb) touch.update(null); else if (ways.touch && mode === 'flying') touch.update({
    eject: !!falling() || !flight.onGround && (engineRuns(flight) ? !!fight && fight.damage.grave : true), sure: !!falling() || now / 1000 - sure < SURE,
    throttle: input.controls.throttle, burner: input.controls.burner, gear: input.controls.gear, pace, armed: !!armed, safe: !!input.controls.safe, off: !!input.controls.off && !sortie?.ending, locked: !!armed?.weapons.locked && !armed.weapons.doubt, hunt: sea ? 'mark' : silent ? 'photo' : '', fire: !!fight && fight.damage.fire !== null && fight.damage.bottle, flares: fight ? fight.flaresLeft : null, jam: jam && jamText(jam), jamming: jam?.state === 'on' || jam?.state === 'weak',
    wing: !!sortie?.wings.some(w => !w.down) || mission instanceof Hornets || mission instanceof Northwester, seek: filming() ? finder.on ? 'on' : 'off' : null, marks: finder.on && markable(), circling: flight.onGround ? null : ring.on, range: mission instanceof Range, runway: !!sortie?.holding, canopy: parked(), target: !!fix || eyes.on, following: eyes.on, down: cockpit.seated ? view === 'down' : null, tower: !!hint || mission instanceof Lesson && (mission.task === 'ask' || mission.task === 'call'),
  });

  if (now > warnAt) { warn = warnings(flight); warnAt = now + 100; }
  const inside = isCockpit(view), c = input.controls;
  for (const id of ['behind', 'panel', 'front']) $(id).style.visibility = inside ? 'visible' : 'hidden';
  if (dimmed !== world.panel) { dimmed = world.panel; $('panel').style.filter = dimmed === 1 ? '' : `brightness(${dimmed})`; }
  // Your cannon shakes the cockpit, unless you asked your computer for less motion.
  cockpit.kick = still.matches || mode !== 'flying' ? 0 : clamp(cockpit.kick + (armed?.weapons.firing ? dt / 0.04 : -dt / 0.16), 0, 1);
  // Rough ground shakes it too, only less.
  if (!still.matches && mode === 'flying') cockpit.kick = Math.max(cockpit.kick, legs.shaking * 0.3);
  if (!inside) cockpit.sight = null;
  const under = inside ? underCross() : null;
  if (inside) cockpit.draw({ ...flight, pos, att, g: flight.g + kick.g }, warn, { plan, switches: shown(input.controls, flight, mission instanceof UnderFire ? mission.damage : null), throttle: c.throttle, tower: led ? talk().tower.guide?.heading ?? null : null, view, dt, head: world.head3d, stick: ring.on ? guided ?? c : c, lens: lens && { ...lens, heat: hot(), check: mission instanceof GroundFire && !lens.late ? mission.check(flight) : null, search: finder.on && finder.at ? { range: finder.range(flight), moving: ring.on, at: finder.at, place: (p, aspect) => finder.place({ ...flight, pos }, p, aspect) } : undefined }, camera: filming(), light: world.panel, sun: underSky(world.sunlight(pos.y), pos), radar: mission?.radar ?? idleRadar, fix, selected: mission instanceof Armed && !(mission instanceof SubHunt) ? mission.selected : null, offers: id => mission instanceof Armed && mission.offers(id), aim: armed?.aim ?? null, gaze: world.gaze, eyes: eyes.on, under: under !== null && under !== armed?.selected ? armed!.seenAt(under) : null, others: mission?.others(flight) ?? [], wings: sortie?.wings, places: mission instanceof Command ? mission.places : [], circles: low?.circles ?? boats?.circles ?? silent?.circles ?? radars?.circles ?? (mission instanceof Command || mission instanceof Hornets || mission instanceof Rooks || mission instanceof Shadow || mission instanceof Strike || mission instanceof Ghost || mission instanceof GlideHunt ? mission.circles : null) ?? [], memory: radars ? { traces: radars.traces, bearings: radars.bearings, cover: radars.shade(flight) } : strike && !strike.sea ? { traces: strike.traces, bearings: strike.bearings, cover: null } : mission && 'traces' in mission ? { traces: mission.traces, bearings: [], cover: null } : null, lane: strike?.lane && strike.phase === 'strike' ? strike.lane : mission instanceof Hornets && mission.phase === 'strike' ? mission.course : null, rail: mission instanceof Ghost ? mission.stretch : null, bands: mission instanceof Shadow ? mission.bands : [], convoy: boats?.ship ?? null, coast: silent && { ships: silent.honest, cable: CABLE }, arms: sea || silent || (mission instanceof Lesson && !mission.shooting) ? null : armed?.weapons ?? null,
    sea: sea && { buoys: sea.buoys, area: sea.phase === 'search' ? sea.area : null, mark: sea.mark(flight), store: sea.store, left: sea.stock, friends: sea.helos },
    bomb: armed && !armed.weapons.away && armed.weapons.seeker.free && armed.weapons.missiles && (!armed.aim || armed.weapons.suits(armed.weapons.kind, armed.aim)) ? armed.weapons.seeker.rocket ? rocketMark(flight) : bombMark(flight) : null,
    fight: fight && { flares: fight.flaresLeft, jam, damage: fight.damage, threats: fight.threats(flight), watched: (defended ?? duel)?.watched(flight) ?? null, aimed: defended?.aimed ?? +!!duel?.held, low: !!defended || !!boats } });
  if (mode === 'arrange') cockpit.preview(arrange.picture);
  // The 3D cockpit has these pictures already; in the painted one they lie on top.
  if (inside) { if (cockpit.seated) world.sit(); else glass(); }
  if (handheld && mode === 'flying' && isCockpit(view)) { const f = cockpit.tend(world.renderer.domElement, dt); if (f) { keepCheck(f); say('A display was empty and has been drawn again', 4); } }
  sound.update(exit?.heard ?? flight, exit ? false : fight && fight.damage.fire !== null && !watching() ? 'fire' : (isCockpit(view) || view === 'weapon') && (warn.stall || warn.terrain || warn.gear), mode !== 'flying', sea || silent || exit ? null : armed?.weapons ?? null, !exit && !!fight?.threat(flight), exit ? null : defended?.watched(flight) ? defended.aimed : duel?.held && duel.watched(flight) ? 0.15 : null, { inside: isCockpit(view), metres: world.metres(pos), brake: input.controls.brake,
    post: view === 'flyby' ? { time: flight.time - (1 - t) * STEP, jet: pos, vel: watching()?.vel ?? flight.vel, ear: world.place } : undefined });
  const far = (p: Vec3) => len(v3(p.x - pos.x, p.y - pos.y, p.z - pos.z));
  const felon = mode === 'flying' && !exit && duel?.flies === 'su57' ? duel.fighters.filter(b => !b.gone && duel.present(b)).sort((a, b) => far(a.pos) - far(b.pos))[0] : undefined, post = view === 'flyby';
  if (felon) sound.rival(rival.hear(flight.time, { pos: felon.pos, vel: felon.vel, power: felon.throttle, flame: felon.throttle > 0.95 && len(felon.vel) < 240 }, post ? world.place : pos, post ? v3() : flight.vel, axes(flight.att).right, soundSpeed(pos.y))); else { rival.clear(); sound.rival(null); }
  if (now > placeAt) {
    placeAt = now + 500;
    const low = flight.pos.y - groundHeight(flight.pos.x, flight.pos.z) < 2500;
    $('place').textContent = mode === 'flying' && low && !flight.onGround ? world.map?.nearest(flight.pos.x, flight.pos.z) ?? '' : '';
  }
  if (now > messageUntil) $('message').textContent = '';
  // Sitting back, the head-up display is where messages usually are, so they move to the free strip below the main display.
  $('frame').classList.toggle('back', cockpit.seated && world.head3d.back && view === 'front');
  $('frame').classList.toggle('aside', cockpit.likeHud && !!cockpit.sight);
}

let ready = false, running = false, loads = 0;
/** Start drawing. The operations room needs no terrain, so it also shows when none could be loaded. */
function run() { if (running) return; running = true; last = performance.now(); requestAnimationFrame(frame); }
/** Load a region's terrain. The game stays where it was if that fails. */
async function loadRegion(id: Region['id'], wanted = () => true) {
  const turn = ++loads;
  $('europe').inert = true;
  $('europe-status').textContent = 'Loading terrain...';
  try {
    const part = (name: string) => fetch(`${import.meta.env.BASE_URL}terrain/${id}-${name}`).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r; });
    const [res, real, cover] = await Promise.all([fetch(import.meta.env.BASE_URL + REGIONS[id].file),
      // The game still works without the real map, only with fewer things on the ground.
      Promise.all([part('map.json').then(r => r.json() as Promise<MapData>), part('houses.bin').then(r => r.arrayBuffer()), part('water.json').then(r => r.json() as Promise<WaterData>).catch(() => null)]).catch(() => null),
      part('cover.bin').then(r => new Response(r.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()).then(b => new Uint8Array(b)).catch(() => null)]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const heights = await res.arrayBuffer();
    // Another region was asked for since.
    if (turn !== loads || !wanted()) return false;
    setRegion(REGIONS[id], heights);
    world.regionChanged(real?.[0] ?? null, real?.[1] ?? null, real?.[2] ?? null, cover);
    useLakes(world.map?.waters ?? null);
    showWaters(world.map?.waters ?? null); showFrontier(world.map?.data.frontier);
    cockpit.regionChanged(world.map);
    task = null;
    park();
    ready = true; run();
    $('europe-status').textContent = '';
    return true;
  } catch {
    if (turn !== loads) return false;
    $('europe-status').textContent = 'The terrain could not be loaded. Choose the flight again to retry.';
    return false;
  } finally { if (turn === loads) $('europe').inert = false; }
}

if (handheld) { setTouch(true); cockpit.spare(); }
world.finest = linesOf(prefs.detail, handheld);
world.scenery = sceneryOf(prefs.scenery, handheld);
/** Keeps a copy of the pilots in a folder, if the player has chosen one. */
const keeper = new Keeper(() => log.backup(learnt()), () => { showPreferences(); $('lobby-board').textContent = keeper.state === 'ask' ? 'The backup needs your permission' : keeper.state === 'failed' ? 'The backup was not saved' : 'Preferences and backup'; });
log.changed = () => { void keeper.save(); };
speaker.changed = () => { if (choosing()) showPreferences(); };
setUpPreferences([
  { name: 'Picture', choices: [
    { id: 'cockpit', name: 'Cockpit', options: [['3d', '3D'], ['painted', '2D, painted']], now: () => cockpit.deep ? '3d' : 'painted', set: v => setCockpit(v === '3d'),
      note: () => cockpit.deep && pixels ? 'The retro picture always shows the painted cockpit.' : cockpit.deep ? 'You can look around, look down and lean forward.' : 'Less work for the device. Looking down and head tracking need the 3D cockpit.' },
    { id: 'detail', name: 'Sharpness', options: [['auto', 'Automatic'], ['sharp', 'Sharp'], ['medium', 'Medium'], ['light', 'Light']], now: () => prefs.detail, set: v => setDetail(v as typeof prefs.detail),
      note: () => `${{ auto: handheld ? 'Comes down by itself when the picture is slow.' : 'As fine as your screen, up to 1440 lines.', sharp: 'Up to 1440 lines. For fast devices.', medium: 'At most 1080 lines.', light: '720 lines. Try this first when a tablet is slow or gets hot.' }[prefs.detail]}${pictures.rate ? ` ${mode === 'paused' ? 'This flight runs' : 'Your last flight ran'} at ${pictures.rate.toFixed(0)} pictures a second.` : ''}` },
    { id: 'scenery', name: 'Scenery', options: [['auto', 'Automatic'], ['fine', 'Fine'], ['simple', 'Simple']], now: () => prefs.scenery, set: v => setScenery(v as typeof prefs.scenery),
      note: () => pixels ? 'The retro picture always has simple trees.' : { auto: handheld ? 'Simple trees on a tablet. Fine shows more, but may be slow or make it hot.' : 'Trees near you have boughs and leaves, as long as the picture stays fast.', fine: 'Trees near you always have boughs and leaves. For fast devices.', simple: 'Plain trees everywhere. The least work for the device.' }[prefs.scenery] },
    { id: 'shadows', name: 'Shadows', options: [['on', 'On'], ['off', 'Off']], now: () => world.shadowed ? 'on' : 'off', set: v => { world.shadowed = v === 'on'; keep('shadows', v); }, note: () => 'Shadows of trees, houses and aircraft on the ground. Off makes the picture faster.' },
    { id: 'pixels', name: 'Style', options: [['off', 'Smooth'], ['on', 'Retro']], now: () => pixels ? 'on' : 'off', set: v => setPixels(v === 'on'), note: () => pixels ? 'Large pixels and the painted cockpit, as around 1990. The fastest picture of all.' : 'The full picture.' },
    { id: 'statistics', name: 'Statistics', options: [['off', 'Off'], ['on', 'On']], now: () => prefs.statistics, set: v => { prefs.statistics = v as typeof prefs.statistics; keep('statistics', v); }, note: () => prefs.statistics === 'on' ? 'Pictures a second, the longest wait and the sharpness, at the top while you fly. With head tracking, its speed too.' : 'Shows how fast the picture is while you fly.' },
  ] },
  { name: 'Looking and flying', choices: [
    { id: 'head', name: 'Head tracking', options: [['off', 'Off'], ['on', 'On']], now: () => prefs.head, set: v => void trackHead(v === 'on'), note: () => trackingNote ? `${trackingNote}.` : prefs.head === 'on' ? 'The camera starts with your next flight. Press On to see its picture now.' : 'A camera turns the pilot\'s head with yours. Switch it on to choose the camera.', more: cameraChoice },
    { id: 'fine', name: 'Fine tracking', options: [['off', 'Off'], ['on', 'On']], now: () => face.fine ? 'on' : 'off', set: v => setFine(v === 'on'), under: () => prefs.head === 'on', note: () => face.fine ? 'You also lean to every side and tilt your head.' : 'Only turning your head counts. Leaning and tilting do nothing.' },
    { id: 'reach', name: 'Calibration', options: [['usual', 'Standard'], ['own', 'Calibrate']], now: () => reach ? 'own' : 'usual', set: v => { if (v === 'own') calibrate(); else setReach(null); }, under: () => prefs.head === 'on', note: () => reach ? 'Fitted to how far you turn your head. Press Calibrate to measure again.' : 'Suits most people. Calibrate when the view turns too much or too little for you.' },
    { id: 'eyes', name: 'Eyes on the target', options: [['key', 'When I ask'], ['start', 'By themselves']], now: () => prefs.eyes, set: v => { prefs.eyes = v as typeof prefs.eyes; keep('eyes', v); if (mode === 'paused') lookSoon(); }, note: () => prefs.eyes === 'start' ? 'Once the wheels are in, the view follows a target that is near. You can still switch it off in flight.' : ways.touch ? 'EYES switches it on and off in flight.' : 'The key 5 switches it on and off in flight.' },
    { id: 'helmet', name: 'Helmet sight', options: [['own', 'Own symbols'], ['hud', 'Head-up display']], now: () => cockpit.likeHud ? 'hud' : 'own', set: v => { cockpit.likeHud = v === 'hud'; keep('helmet', v); }, note: () => cockpit.likeHud ? 'Looking to the side, you see the same numbers and the same red ring as ahead.' : 'Looking to the side, you see the symbols of the helmet, with a yellow diamond for the lock.' },
    { id: 'seat', name: 'Seat', options: [['back', 'Sit back'], ['forward', 'Lean forward']], now: () => world.head3d.back ? 'back' : 'forward', set: v => setSeat(v === 'back'), note: () => world.head3d.back ? 'You see the whole panel.' : 'Closer to the head-up display.' },
    { id: 'stick', name: 'Stick', options: [['pull', 'Back climbs'], ['push', 'Forward climbs']], now: () => input.invertPitch ? 'push' : 'pull', set: v => { input.invertPitch = v === 'push'; keep('stick', v); }, note: () => input.invertPitch ? 'The other way round from a real jet.' : 'As in a real jet: pull back or down to climb.' },
    { id: 'aim', name: 'Aim assist', options: [['on', 'On'], ['off', 'Off']], now: () => prefs.aim, set: v => { prefs.aim = v as typeof prefs.aim; keep('aim', v); }, note: () => prefs.aim === 'on' ? 'Hold the cannon near an aircraft, and the jet brings the nose onto the mark. Rounds and thrown bombs bend a little towards the target. How much depends on the level of your pilot.' : 'You aim alone: the jet does not steer for you, and rounds and thrown bombs go where you point them.' },
  ] },
  { name: 'Speed and height', choices: [
    { id: 'units', name: 'Units', options: [['metric', 'Metric'], ['air', 'Knots and feet']], now: units, set: v => { setUnits(v as Units); keep('units', v); if (mode === 'paused') writeReport(); }, note: () => units() === 'metric' ? 'Speed in km/h, height in metres, climb rate in metres a second, on the displays and on the radio.' : 'Speed in knots, height in feet, climb rate in feet a minute, as most pilots fly today. Distances stay in kilometres.' },
  ] },
  { name: 'Sound', choices: [{ id: 'sound', name: 'Sound', options: [['on', 'On'], ['off', 'Off']], now: () => sound.muted ? 'off' : 'on', set: v => setSound(v === 'on'), note: () => 'Everything, with music and radio.' },
    { id: 'voice', name: 'Radio voice', options: [['on', 'On'], ['off', 'Off']], now: () => speaker.on ? 'on' : 'off', set: v => setVoice(v === 'on'), under: () => !sound.muted, note: () => !speaker.here ? 'This device does not have the voice Daniel, so the calls stay text only.' : speaker.on ? 'Daniel, a voice of your device, reads every call aloud. The text stays on the screen. If you hear someone else, quit the browser completely and open it again.' : 'The calls are text only, with the click and hiss of the radio.' }] },
], keeper, {
  handOver: () => handOver(log.backup(learnt()), handheld),
  pilots: () => log.pilots.length,
  load: async file => {
    const b = readBackup(await file.text().catch(() => ''));
    if (typeof b === 'string') return b;
    const { added, updated, left } = log.restore(b); learn(b.lessons); forgetCampaign(); showPreferences();
    return [added.length ? `Added: ${added.join(', ')}.` : '', updated.length ? `Brought up to date: ${updated.join(', ')}.` : '', left.length ? `No room for: ${left.join(', ')}. Remove a pilot in the lockers and load the file again.` : '', log.problem].filter(Boolean).join(' ') || 'There are no pilots in this backup';
  },
});
void keeper.recall();
buildTuning();
setUpScreens();
layout();
setPixels(pixels);
setCockpit(cockpit.deep);
choosePlace('lofoten');
/** Somebody sent a link to fly with them. */
const asked = invited();
void loadRegion('lofoten').then(ok => { if (ok && asked) { toEurope(); $('join-go').focus(); } else if (ok) void toIntro(); else toEurope('The terrain could not be loaded. Choose the flight again to retry.'); });

if (import.meta.env.DEV) {
  Object.assign(window, { game: { roll, face, get filmed() { return filmed; }, sound, world, input, cockpit, get flight() { return flight; }, get strain() { return strain; }, get climb() { return climb; }, get mission() { return mission; }, get sortie() { return sortie; }, get mode() { return mode; }, get view() { return view; }, get pace() { return pace; }, get tower() { return talk().tower; } } });
}
