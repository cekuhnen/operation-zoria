import type { Check } from '../sim/gaze';
import { EXITS, OUT, TAXIWAY, backHome, next, nextOut, outbound, placeOf } from '../sim/parking';
import { FLYING, type Switch, type Switches, waking } from '../sim/startup';
import { type Bearing, COVER, type Cover, ago } from '../sim/listening';
import { type Fault, Watch, blank } from './watch';
import type { Trace } from '../sim/radarHunt';
import { FOV, type View } from '../render/world';
import { TANK, lowFuel } from '../sim/fuel';
import { FLAP_SPEED, type Flight, axes, gearState, headingOf, running } from '../sim/flight';
import { clamp, dot, len, rotate, v3, type Quat, type Vec3 } from '../sim/math';
import { Damage } from '../sim/damage';
import type { Jam } from '../sim/groundFire';
import type { Threat } from '../sim/underFire';
import { type Approach, NO_CUES, ON_SPEED, SAFE_REACH, approach, cues, farText, lookAhead, needles, safeHeight, speedByAngle, steer, timeText, wrap180 } from '../sim/nav';
import type { Fix, Other } from '../sim/intercept';
import { type Throw, TOSS, cue } from '../sim/toss';
import type { MissionPlan } from '../sim/plan';
import { GUN, SPLASH, type Target, type Weapons, leadPath } from '../sim/weapons';
import type { Radar } from '../sim/radar';
import { FIELD, groundHeight, heightSample, region, waypoints } from '../sim/terrain';
import { said } from '../input/wording';
import { climbText, heightOf, heightText, letters, speedOf, speedText, stepped } from '../input/units';
import { Art } from './art';
import { BUTTONS, Room, lit } from './room';
import { ARC, DIAL, LINES, NUMBERS, PITCH, fromRest, onLeaned, onSight, sightEdge, straight, toScreen, toStage } from './seat';
import { type Head, turned } from './head';
import { type Ally, type Contact, type Spot, aboutAlly, allies, flies, gather, hueOf, marks, sourceWord, under, called, times } from './contacts';
import { type Page, PAGES, Pages, TABS, type Tap, pageHeight, watchWord } from './pages';
import { Sunbeam, sunInside } from './sunbeam';
import { LAMPS, displayBox, displayPath, displayPoints, lampPositions, layout, onMirror } from './layout';
import { Displays, EDGE, type Pane, SIZE, type Win, inner, pull, ringIn, room as roomFor } from './windows';
import type { Waters } from '../render/waters';

const MINT = '#8ff0c4', AMBER = '#ffb84d', DIM = '#3f7f69', RED = '#ff6a4d', YELLOW = '#ffe45c', GLASS = '#0b1a18';
const FOCAL = 540 / Math.tan(FOV * Math.PI / 360);
const DEG = 180 / Math.PI;
export const MAP_KM = 200;
const MAP_PX = 1000;
const BOX = displayBox(layout.display.path);
const GLASS_PATH = displayPath(displayPoints(layout.display.path));
/** Spare rows above and below the panel, so it can shift under G without showing a gap. */
const MARGIN = 24;
/** Close enough to see the taxiways. */
const AIRFIELD_SCALE = { k: 0.26, bar: 0.5 };
const MAP_SCALES = [{ k: 0.0024, bar: 40 }, { k: 0.0048, bar: 20 }, { k: 0.0096, bar: 10 }, { k: 0.028, bar: 3 }];
/** Where the foot of the throttle lever slides in the left view. The console is low, so at rest all of it is below the picture. */
const LEVER = { from: [1159, 1469], to: [1756, 1469], size: 0.72 } as const;
/** From the top of a window to the middle of its title. */
const TITLE = 20;
/** A hidden radar window stays this many seconds after you ask for one of its pages. */
const CALLED = 10;
const within = (p: Pane, x: number, y: number) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h;
/** Where an arrow sits that points this way: between the numbers, below the heading scale and above the lowest lines. */
const pointer = (a: number): [number, number] => glued(layout.hud.center[0] + Math.cos(a) * 104, layout.hud.center[1] + Math.sin(a) * (Math.sin(a) > 0 ? 140 : 84));
/** Where the pilot's head is while the head-up display is drawn. Scales and text stay on the glass when it moves; marks on the world stay on the world. */
let leaned: Vec3 | null = null;
const glued = (x: number, y: number): [number, number] => leaned ? onLeaned(x, y, leaned) : [x, y];
/** The word at the target, with the name of the missile or bomb where it is about that: another one reaches further or less far. */
export const shotWord = (label: string, word: string) => SHOT_WORDS.has(word) ? `${label} ${word}` : word;
const SHOT_WORDS = new Set(['LOCK', 'LOCKING', 'LONG SHOT', 'TOO TIGHT', 'TOO CLOSE', 'TOO FAR', 'DROP']);
/** The middle of the glass. */
const middleOfGlass = () => glued(...layout.hud.center);
/** Sitting back makes everything smaller, so text grows a little where there is room for it. */
let bigger = 1;
const mono = (px: number) => `bold ${px * bigger}px Menlo, Consolas, monospace`;

/** Draws scales and text of the head-up display in the plane of its glass, which leans. Takes the same stage coordinates as an upright display. */
class Etched {
  constructor(private c: CanvasRenderingContext2D) {}
  at(x: number, y: number): [number, number] { const [cx, cy] = layout.hud.center, p = onSight(x - cx, y - cy); return glued(cx + p.x, cy + p.y); }
  move(x: number, y: number) { this.c.moveTo(...this.at(x, y)); }
  line(x: number, y: number) { this.c.lineTo(...this.at(x, y)); }
  arc(x: number, y: number, r: number, from: number, to: number) {
    const n = Math.max(12, Math.ceil(Math.abs(to - from) * r / 8));
    for (let i = 0; i <= n; i++) { const a = from + (to - from) * i / n, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (i) this.line(px, py); else this.move(px, py); }
  }
  box(x: number, y: number, w: number, h: number) { this.c.beginPath(); this.move(x, y); this.line(x + w, y); this.line(x + w, y + h); this.line(x, y + h); this.c.closePath(); this.c.stroke(); }
  /** Letter by letter, so that each one leans as much as the glass does at its place. */
  text(text: string, x: number, y: number) {
    const { c } = this, [cx, cy] = layout.hud.center, step = c.measureText('0').width, wide = step * text.length;
    const start = x - (c.textAlign === 'right' ? wide : c.textAlign === 'center' ? wide / 2 : 0) + step / 2;
    c.save(); c.textAlign = 'center';
    for (let i = 0; i < text.length; i++) if (text[i] !== ' ') {
      const p = onSight(start + i * step - cx, y - cy);
      const [ax, ay] = glued(cx + p.x, cy + p.y), [rx, ry] = glued(cx + p.x + 1, cy + p.y), [dx, dy] = glued(cx + p.x, cy + p.y + 1);
      c.save(); c.transform(rx - ax, ry - ay, dx - ax, dy - ay, ax, ay); c.transform(p.size, 0, p.skew, p.tall, 0, 0); c.fillText(text[i], 0, 0); c.restore();
    }
    c.restore();
  }
}
/** The same strokes where there is no glass to lean with: on the visor of the helmet. */
class Upright implements Pick<Etched, 'move' | 'line' | 'arc' | 'text'> {
  constructor(private c: CanvasRenderingContext2D) {}
  move(x: number, y: number) { this.c.moveTo(x, y); }
  line(x: number, y: number) { this.c.lineTo(x, y); }
  arc(x: number, y: number, r: number, from: number, to: number) { this.c.moveTo(x + Math.cos(from) * r, y + Math.sin(from) * r); this.c.arc(x, y, r, from, to, to < from); }
  text(text: string, x: number, y: number) { this.c.fillText(text, x, y); }
}

export interface Warnings { stall: boolean; terrain: boolean; gear: boolean }

export function warnings(s: Flight): Warnings {
  let terrain = false;
  // Look along the flight path for ground in the next eight seconds.
  if (!s.onGround && !s.gear) for (let t = 1; t <= 8 && !terrain; t++) {
    terrain = s.pos.y + s.vel.y * t < groundHeight(s.pos.x + s.vel.x * t, s.pos.z + s.vel.z * t) + 25;
  }
  const height = s.pos.y - groundHeight(s.pos.x, s.pos.z);
  return {
    stall: s.stalled, terrain,
    // Climbing away with the wheels in is right. With the handle down it only warns when there is no time left for the gear to lock.
    gear: s.vel.y < 1 && (!s.gear || s.wheels < 1 && height < 60) && height < 250 && len(s.vel) < 110,
  };
}

/** What the display says about the engine. */
export const powerWord = (s: Flight, throttle: number) => s.burning ? 'BURNER' : s.starting ? 'START' : running(s) ? `${Math.round(throttle * 100)}%` : 'OFF';

export type GearLamp = 'green' | 'red' | 'amber' | 'dark';
/**
 * The colour of the GEAR key: green when down, amber while it moves, dark when in, and red when it is down but should come up,
 * because you climb away or fly too fast for it. `was` is the colour a moment ago: red stays until you come down slowly, so it never flickers.
 */
export function gearLamp(s: Flight, was: GearLamp): GearLamp {
  const state = gearState(s);
  if (state !== 'DOWN') return state === 'MOVING' ? 'amber' : 'dark';
  if (s.onGround) return 'green';
  const fast = len(s.vel) > FLAP_SPEED + (was === 'red' ? 5 : 10), climbing = was === 'red' ? s.vel.y > -1 : s.vel.y > 3 && s.pos.y - groundHeight(s.pos.x, s.pos.z) > 10;
  return fast || climbing ? 'red' : 'green';
}

/** The jammer in a few letters: ready, seconds it still runs, seconds it cools, or broken. */
export const jamText = (j: Jam) => ({ ready: 'JAM READY', on: `JAM ON ${Math.ceil(j.left)}`, weak: 'JAM WEAK', rest: `JAM WAIT ${Math.ceil(j.left)}`, out: 'JAM OUT' })[j.state];
const jamHue = (j: Jam) => j.state === 'out' ? RED : j.state === 'rest' || j.state === 'weak' ? AMBER : MINT;

/** What a report says about aircraft in an area: the way they fly, how many, how high, and how many seconds ago. */
export interface AirReport { course: Vec3; jets: number; /** What they are, if not jets. */ what?: string; height: number; age: number }
export interface CockpitState { /** The covered buttons. */ switches?: Switches; /** The plan of this mission and who is doing what, or nothing on a flight without one. */ plan?: MissionPlan | null; /** The heading the tower wants, in degrees, while it leads you in. */ tower?: number | null; throttle: number; view: View; dt: number; radar: Radar; fix: Fix | null; others: Other[]; /** The number of the chosen target, or null where nothing can be chosen. */ selected: number | null; /** Whether a target can be chosen now. */ offers?: (id: number) => boolean; /** What the weapons are pointed at. */ aim: Target | null; /** Ways somebody may come through, and how well each point of them has been searched, 0 to 1. */ bands?: { line: { x: number; z: number }[]; searched: number[] }[]; /** Railway that has to be searched. */ rail?: { x: number; z: number; done: boolean }[] | null; /** Where something was heard that nobody sees. */ lane?: { x: number; z: number }[] | null; /** Places you have found, marked by name. `over`: nothing left to do there. */ places?: { name: string; pos: Vec3; over: boolean }[]; circles?: { pos: Vec3; reach: number; /** Missiles reach this far. */ deadly?: boolean; report?: AirReport }[]; /** Radar hunt: what you remember of each vehicle, the directions you hear now, and the ground where they do not see you. */ memory?: { traces: Trace[]; bearings: Bearing[]; cover: Cover | null } | null; /** Your wingmen, drawn in green so you never mistake them for a target. */ wings?: { who: { voice: string }; pos: Vec3; vel: Vec3; damage: Damage; down: boolean }[]; /** The ship you protect. */ convoy?: { pos: Vec3; vel: Vec3 } | null; /** Ships that say who they are, and a cable on the sea bed. */ coast?: { ships: { name: string; pos: Vec3; vel: Vec3 }[]; cable: { from: { x: number; z: number }; to: { x: number; z: number } } } | null; arms: Weapons | null;
  /** Only where someone shoots back: flares, what is damaged, and incoming missiles, the nearest first. */
  fight?: { flares: number; /** The radar jammer, where a radar shoots. */ jam: Jam | null; damage: Damage; threats: Threat[];
    /** A radar that sees you, on the ground or in a fighter, and how far it has got with aiming, 0 to 1. */ watched: Threat | null; aimed: number; /** Show height above the ground, for low flying. */ low: boolean } | null;
  /** Submarine hunt: buoys with the distance each has measured, the area to search, and where the next drop would land. */
  sea?: { buoys: { pos: Vec3; heard: number | null }[]; area: { pos: Vec3; reach: number } | null; mark: Vec3 | null; store: 'buoy' | 'charge'; left: { buoy: number; charge: number }; friends: { pos: Vec3; vel: Vec3 }[] } | null;
  /** Where a plain bomb or rocket would land, while one is selected, and for a rocket when. */
  bomb?: Vec3 & { time?: number } | null;
  /** The target camera: how wide an angle it shows, or why it has no picture. `late`: it still watches a target that is gone. */
  /** The camera can be taken into the pilot's hands now. */ camera?: boolean;
  lens?: { wide: number; blind: string | null; late: boolean; /** Looking at something to tell what it is: how far that has got. */ check?: Check | null; /** The heat picture, not the colours. */ heat: boolean;
    /** You move the camera yourself: metres to its spot, whether the arrow keys move it now, where the spot is, and how to find marked places in the picture. */ search?: { range: number; moving: boolean; at: Vec3; place: (p: Vec3, aspect: number) => [number, number] | null } } | null;
  /** The pilot's head in the 3D cockpit. */ head: Head; /** Where the stick is held, -1 to 1. */ stick: { pitch: number; roll: number; yaw?: number };
  /** Where the pilot's head points, for the side and follow views. */ gaze?: Quat; /** The eyes follow the target, or wait for one. */ eyes?: boolean; /** The target under the helmet's cross, which Q would choose. */ under?: Vec3 | null;
  /** How brightly the cockpit itself is lit: about 1 by day, under a half at night. */ light?: number;
  /** The sun as it reaches the jet: where it is, how strong, and its colour. */ sun?: { dir: Vec3; power: number; color: [number, number, number] } }

const LEVEL: Quat = { x: 0, y: 0, z: 0, w: 1 };

/** The painted panel with live instruments behind it and needles and lamps in front. */
const SEA = [14, 42, 48], BRIGHT_SEA = [36, 78, 106];

/** Where the map names a beam: on it, inside the compass ring, and clear of your own jet. */
const named = (b: Bearing, cx: number, cy: number): [number, number] => [cx + Math.sin(b.angle) * 72, cy - Math.cos(b.angle) * 72];

export class Cockpit {
  private behind: CanvasRenderingContext2D;
  private front: CanvasRenderingContext2D;
  private panelCtx: CanvasRenderingContext2D;
  private art = new Art(() => { this.panelFor = null; });
  private map = drawMap(true);
  private pixelated = true;
  /** The tower leads the way to the runway. */
  private led = false;
  private panelFor: View | null = null;
  /** The 3D cockpit. */
  readonly room = new Room();
  /** Use the 3D cockpit instead of the painting. The retro picture is too coarse for it and keeps the painting. */
  deep = true;
  /** The helmet shows what it has to say the way the head-up display does, and not with its own symbols. */
  likeHud = false;
  /** True while the 3D cockpit is what you see from the seat. */
  get seated() { return this.deep && !this.pixelated; }
  /** How the pilot sees the stage: the scale, the height of the horizon, and how the head is turned. */
  private seen = { zoom: 1, middle: layout.hud.center[1], q: LEVEL };
  /** The point of the main display at this point of the stage, wherever the pilot looks. */
  private onGlass(x: number, y: number): { x: number; y: number } | null {
    if (!this.seated) return { x, y };
    const p = straight(x, y, this.seen);
    return p && toScreen(...p, this.room.head);
  }
  private gearKey: GearLamp = 'dark';
  /** The displays have power. */
  private live = true;
  /** You are rolling to your place: the map shows the airfield from close by, until you change its range. */
  private field: 'off' | 'on' | 'away' = 'off';
  /** Where to roll next. */
  private rolling: { name: string; x: number; z: number } | null = null;
  private cues = NO_CUES;
  private beam = new Sunbeam();
  private painted = '';
  /** Where the mirrors are at this moment, on the 1920x1080 stage. Empty when you look elsewhere. */
  mirrors: { x: number; y: number; w: number; h: number }[] = [];
  /** Where the windows of the main display stand. */
  readonly displays = new Displays();
  private mapScale = 1;
  private shift = 0;
  /** Set to 1 when the jet is hit; the panel shakes and settles. */
  jolt = 0;
  /** How hard your own cannon shakes the cockpit around you, 0 to 1. The marks you aim with stay still. */
  kick = 0;
  waypoint = 0;
  /** Steer to the mission contact instead of a waypoint. */
  follow = false;
  /** The page you chose for the left window. */
  sensor: Page = 'air';
  /** The page it shows now: a missile or damage brings up its own page for a while. */
  shown: Page = 'air';
  readonly pages = new Pages();
  contacts: Contact[] = [];
  /** Your own side, and the name of the one you want to find. It never changes what the weapons point at. */
  allies: Ally[] = [];
  ally: string | null = null;
  private get found() { return this.allies.find(q => q.name === this.ally) ?? null; }
  /** Whose call for help you have already followed. */
  private answered = '';
  /** Find the next of your own. The first press after a call for help goes to whoever called. After the last one, none. */
  nextAlly(): Ally | null {
    const caller = this.allies.find(q => q.trouble)?.name ?? '';
    this.ally = caller && caller !== this.answered ? caller : this.allies[this.allies.findIndex(q => q.name === this.ally) + 1]?.name ?? null;
    this.answered = caller;
    return this.found;
  }
  /** Find this one, or stop if it is the one already. */
  findAlly(name: string): Ally | null { this.ally = this.ally === name ? null : name; return this.found; }
  /** Marks on the map that can be tapped. */
  private onMap: Spot<Tap>[] = [];
  private has: Record<Page, boolean> = { air: true, ground: true, threat: false, weapons: false, jet: true, ahead: true, plan: false };
  private plan: MissionPlan | null = null;
  /** The page to go back to from the plan. */
  private left: Page = 'air';
  /** Until when the threat page shows by itself, and whether you have put it away. */
  private alarm = 0;
  private hush = false;
  /** A missile was on its way when the display was last drawn. */
  private warned = false;
  private whole = new Damage();
  /** After a hit that breaks something, the damage page shows by itself until this time. */
  private peek = 0;
  private known = 0;
  /** Where the panel is open for the target camera's picture, on the 1920x1080 stage. */
  picture: { x: number; y: number; w: number; h: number } | null = null;
  private lens: CockpitState['lens'] = null;
  /** Where a tap takes the camera into your hands, or puts it away. */
  private taker: Pane | null = null;
  /** The word in the camera window that changes between heat and colour. */
  private kind: Pane | null = null;
  /** Nobody knows yet whose the chosen target is. */
  private unknown = false;
  private lock = 0;
  private contact: Fix | null = null;
  private camps: { name: string; pos: Vec3; over: boolean }[] = [];
  private circles: { pos: Vec3; reach: number; deadly?: boolean; report?: AirReport }[] = [];
  private memory: CockpitState['memory'] = null;
  /** The safe ground as a picture, and which version of it. */
  private shade: { canvas: HTMLCanvasElement; of: Cover; version: number } | null = null;
  /** A hidden way in to the target. */
  private lane: { x: number; z: number }[] | null = null;
  private rail: { x: number; z: number; done: boolean }[] | null = null;
  private bands: NonNullable<CockpitState['bands']> = [];
  private incoming: Threat[] = [];
  private sea: NonNullable<CockpitState['sea']> | null = null;
  private wings: { who: { voice: string }; pos: Vec3; vel: Vec3 }[] = [];
  private convoy: { pos: Vec3; vel: Vec3 } | null = null;
  private coast: CockpitState['coast'] = null;

  constructor(behind: HTMLCanvasElement, panel: HTMLCanvasElement, front: HTMLCanvasElement) {
    this.behind = behind.getContext('2d')!;
    this.panelCtx = panel.getContext('2d')!;
    this.front = front.getContext('2d')!;
    panel.style.top = `${-MARGIN}px`;
    panel.style.height = `${1080 + MARGIN * 2}px`;
    this.setPixelated(true);
  }

  setPixelated(on: boolean) {
    this.pixelated = on;
    this.panelFor = null;
    const size = (c: CanvasRenderingContext2D, w: number, h: number) => {
      c.canvas.width = w; c.canvas.height = h * w / 1920;
      c.setTransform(w / 1920, 0, 0, w / 1920, 0, 0);
    };
    size(this.behind, on ? 960 : 1920, 1080);
    size(this.front, on ? 960 : 1920, 1080);
    size(this.panelCtx, on ? 480 : 1920, 1080 + MARGIN * 2);
  }

  /** Finds a display that has gone empty, as Safari may leave it when the memory for pictures runs out. */
  readonly watch = new Watch();
  private small: CanvasRenderingContext2D | null = null;
  /** Look at the displays now and then, right after the picture on `screen` was drawn, and renew what is empty. Says what was found. */
  tend(screen: HTMLCanvasElement, dt: number): Fault | null {
    if (!this.seated || !this.watch.due(dt)) return null;
    const c = this.small ??= Object.assign(document.createElement('canvas'), { width: 24, height: 12 }).getContext('2d', { willReadFrequently: true })!;
    const empty = (from: HTMLCanvasElement, x = 0, y = 0, w = from.width, h = from.height) => { if (!w || !h) return true; c.clearRect(0, 0, 24, 12); c.drawImage(from, x, y, w, h, 0, 0, 24, 12); return blank(c.getImageData(0, 0, 24, 12).data); };
    const at = this.room.onScreen(), { width: W, height: H } = screen;
    const f = empty(this.map) || this.chart && empty(this.chart.c.canvas) ? 'map' : empty(this.room.main.c.canvas) ? 'display' : at && empty(screen, at.x * W, at.y * H, at.w * W, at.h * H) ? 'screen' : null;
    if (f === 'map') { this.map.width = this.map.height = 0; this.map = drawMap(true); this.chart = null; }
    if (f) this.room.renew();
    this.watch.saw(f); return f;
  }

  /** Call after the region changes. */
  regionChanged(real: { mainRoads: number[][]; railways: number[][]; waters?: Waters | null; data: { places: [string, number, number, number][]; frontier?: number[][] } } | null) {
    this.map = drawMap(true);
    this.waypoint = 0;
    this.places = real?.data.places.filter(p => p[1] < 2) ?? [];
    const trace = (lines: number[][] = []) => { const p = new Path2D(); for (const [, ...r] of lines) for (let i = 0; i < r.length; i += 2) { if (i) p.lineTo(r[i], r[i + 1]); else p.moveTo(r[i], r[i + 1]); } return p; };
    this.roads = trace(real?.mainRoads);
    this.rails = trace(real?.railways);
    this.frontier = trace(real?.data.frontier?.map(f => [0, ...f]));
    this.waters = real?.waters ?? null;
  }
  private places: [string, number, number, number][] = [];
  private roads = new Path2D();
  private rails = new Path2D();
  private frontier = new Path2D();
  private waters: Waters | null = null;
  /** Step through the waypoints, with the mission contact as one more stop when there is one. */
  nextWaypoint(hasContact: boolean) {
    if (this.follow) { this.follow = false; this.waypoint = 0; }
    else if (hasContact && this.waypoint === waypoints().length - 1) { this.follow = true; return 'the contact'; }
    else this.waypoint = (this.waypoint + 1) % waypoints().length;
    return waypoints()[this.waypoint].name;
  }
  /** What the main display shows, for the training. */
  get screen() { return { page: this.shown as string, map: this.mapScale, layout: this.displays.at }; }
  nextMapScale() { if (this.field === 'on') { this.field = 'away'; return; } this.mapScale = (this.mapScale + 1) % MAP_SCALES.length; }
  /** One step wider. The widest scale is the end: unlike the next scale, it does not start again. */
  widerMap() { if (this.field === 'on') this.field = 'away'; else this.mapScale = Math.max(0, this.mapScale - 1); }
  /** The closest scale, for reading buoys. */
  zoomIn(scale = MAP_SCALES.length - 1) { this.mapScale = scale; }

  /** The switch at this point of the stage: POWER, ENGINE, FIRE EXT or WEAPONS. Only the 3D cockpit has them. */
  switchAt(x: number, y: number): Switch | null {
    const p = this.seated ? straight(x, y, this.seen) : null;
    if (!p) return null;
    for (const [k, at] of Object.entries(this.room.switches) as [Switch, Vec3][]) { const [a, b] = toStage(at, this.room.head); if (Math.abs(p[0] - a) < 24 && Math.abs(p[1] - b) < 34) return k; }
    return null;
  }
  /** Whether this point of the stage lies on a plate with these corners. */
  private within(corners: Vec3[], x: number, y: number): boolean {
    const p = this.seated ? straight(x, y, this.seen) : null;
    if (!p) return false;
    const at = corners.map(q => toStage(q, this.room.head)), side = at.map(([ax, ay], i) => { const [bx, by] = at[(i + 1) % at.length]; return (bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax); });
    return side.every(k => k > 0) || side.every(k => k < 0);
  }
  /** Whether the lid on the slope beside the right knee is at this point of the stage. Only the 3D cockpit has it. */
  lidAt(x: number, y: number) { return this.within(this.room.hatch, x, y); }
  /** A hand on that lid. Returns whether it is open now. */
  lift() { return this.room.lift(); }
  /** Is the handle of the canopy at this point of the stage? */
  canopyAt(x: number, y: number) { return this.within(this.room.release, x, y); }
  /** A hand on that switch: it opens the cover, and only then presses the button. */
  press(k: Switch) { return this.room.touch(k); }
  /** The window whose inner edge is at this point on the 1920x1080 stage, if any. */
  edgeAt(x: number, y: number, reach = 18): Win | null {
    const at = this.onGlass(x, y);
    if (!at) return null;
    ({ x, y } = at);
    const now = this.displays.now;
    return this.order.find(id => { const p = this.panes[id]; return p && now[id].on && Math.abs(BOX.x + inner(now[id]) - x) < reach && y > p.y - 10 && y < p.y + p.h + 10; }) ?? null;
  }
  /** Drag that edge to this point. */
  dragEdge(id: Win, x: number, y: number) {
    const at = this.onGlass(x, y);
    if (!at) return;
    ({ x } = at);
    const a = pull(this.displays.now, id, x - BOX.x);
    if (a) this.displays.set(a);
  }
  /** The window at this point of the display. The radar window may lie on top of others when it comes up by itself. */
  private windowAt(x: number, y: number): Win | null { return this.order.find(id => { const p = this.panes[id]; return p && within(p, x, y); }) ?? null; }
  /** What a tap at this point on the 1920x1080 stage touches: a part of the main display, or a mirror. */
  partAt(x: number, y: number): Win | 'map' | 'mirror' | null {
    const flat = this.seated ? straight(x, y, this.seen) : [x, y] as [number, number], glass = this.onGlass(x, y);
    if (flat && onMirror(...this.seated ? fromRest(flat, this.room.head) : flat)) return 'mirror';
    if (!glass) return null;
    ({ x, y } = glass);
    if (x < BOX.x || x > BOX.x + BOX.w || y < BOX.top || y > BOX.bottom) return null;
    return this.windowAt(x, y) ?? 'map';
  }
  /** Where in the camera's picture this point of the stage lies, from -1 to 1 across and up, and the shape of the picture. */
  inPicture(x: number, y: number): { x: number; y: number; aspect: number } | null {
    const glass = this.onGlass(x, y), p = this.panes.camera;
    return glass && p && within(p, glass.x, glass.y) ? { x: (glass.x - p.x) / p.w * 2 - 1, y: 1 - (glass.y - p.y) / p.h * 2, aspect: p.w / p.h } : null;
  }
  /** What a tap on the main display chooses there: a page, a target or a weapon. */
  touchAt(x: number, y: number): Tap | null {
    const glass = this.onGlass(x, y);
    if (!glass || !this.live) return null;
    ({ x, y } = glass);
    const at = this.windowAt(x, y), inPage = at === 'page', tab = inPage && this.pages.tabAt(this.panes.page!, x, y);
    if (tab) return { page: tab };
    if (at !== 'page' && this.taker && within(this.taker, x, y)) return { camera: true };
    if (at === 'camera' && this.kind && within(this.kind, x, y)) return { lens: true };
    if (at && !inPage) return null;
    if (inPage) this.called = true;
    const hit = under(inPage ? this.pages.spots : this.onMap, x, y);
    // On the map, a tap on the target you have already changes the range, as anywhere else.
    return !hit || (!inPage && hit.chosen && !('ally' in hit.what)) ? null : hit.what;
  }
  /** Show a page of the left window. Returns why not, if this flight has no such page. */
  show(page: Page): string {
    if (!this.has[page]) return page === 'plan' ? 'This flight has no mission plan' : page === 'weapons' ? 'This flight carries no weapons' : 'Nobody shoots back on this flight';
    // The same radar page again looks closely at the target.
    if (page === 'air' || page === 'ground') this.pages.expand = this.shown === page && !this.pages.expand;
    this.sensor = page; this.hush = this.warned; this.peek = 0; this.called = true;
    return '';
  }
  /** Open the plan, or go back to the page before it. */
  togglePlan(): string {
    if (this.shown === 'plan' && this.panes.page) { this.show(this.left); this.pages.expand = false; return ''; }
    if (this.sensor !== 'plan') this.left = this.sensor;
    return this.show('plan');
  }
  nextPage() { const all = PAGES.filter(p => this.has[p.id]), i = all.findIndex(p => p.id === this.shown); this.pages.expand = false; this.show(all[(i + 1) % all.length].id); }
  /** The radar page that is open, also while a warning covers it for a moment. Null if another page is, or none. */
  get looking(): 'air' | 'ground' | null { return this.panes.page && (this.sensor === 'air' || this.sensor === 'ground') ? this.sensor : null; }
  /** Change the range of the radar page that shows. Returns the new one in kilometres, or null if no radar page does. */
  range(by: 1 | -1): number | null {
    const page = this.shown;
    if (!this.panes.page || page !== 'air' && page !== 'ground') return null;
    this.pages.expand = false; this.called = true;
    return this.pages.reach.step(page, by);
  }
  /** Let the range of the radar page that shows fit the target you have, or stop that. Returns what to say. */
  autoRange(): string {
    const page = this.shown, reach = this.pages.reach;
    if (!this.panes.page || page !== 'air' && page !== 'ground') return 'The radar range changes on the AIR and GND pages: press 6 or 7';
    this.called = true;
    if (reach.auto) { reach.hold(); return 'Radar range by hand'; }
    const t = this.contacts.find(q => q.chosen);
    if (!t || t.id === null) return 'No target for the radar range to fit';
    if (flies(t) !== (page === 'air')) return `Your target is on the ${page === 'air' ? 'GND page: press 7' : 'AIR page: press 6'}`;
    this.pages.expand = false;
    reach.fit(t.id);
    return 'Radar range fits your target';
  }
  /** Is this point of the stage on the radar page? */
  onRadar(x: number, y: number) { const at = this.onGlass(x, y); return !!at && (this.shown === 'air' || this.shown === 'ground') && this.windowAt(at.x, at.y) === 'page'; }
  /** A new flight starts with the radar for its targets. */
  fresh(page: Page) { this.room.shut(); this.sensor = this.shown = page; this.pages.expand = false; this.pages.reach.reset(); this.pages.ground.clear(); this.alarm = this.peek = this.known = this.stay = 0; this.hush = this.warned = this.called = false; }

  /** How dark it is outside, 0 to 1. */
  private dark = 0;
  /** The windows as they were last drawn, on the 1920x1080 stage. Null while one does not show. */
  private panes: Record<Win, Pane | null> = { page: null, steer: null, camera: null };
  private readonly order: Win[] = ['page', 'steer', 'camera'];
  /** You asked for a page while the radar window is hidden, and until when it stays. */
  private called = false;
  private stay = 0;
  /** What the display showed last, so that it can be drawn again while you arrange it. */
  private again: ((c: CanvasRenderingContext2D) => void) | null = null;
  /** The main display on another canvas, with every window at its full size. The canvas shows only the glass. */
  preview(c: CanvasRenderingContext2D) {
    if (!this.again) return;
    const k = c.canvas.width / BOX.w;
    c.setTransform(k, 0, 0, k, -BOX.x * k, -BOX.top * k);
    this.again(c);
  }

  /** One picture on the displays of the 3D cockpit, whatever cockpit the player has chosen. For the opening film. */
  still(s: Flight, w: Warnings, o: CockpitState) {
    const { deep, pixelated, turns } = this; this.deep = true; this.pixelated = false; this.turns = 1;
    try { this.draw(s, w, o); } finally { this.deep = deep; this.pixelated = pixelated; this.turns = turns; }
  }
  draw(s: Flight, w: Warnings, o: CockpitState) {
    this.sight = null;
    const room = this.seated ? this.room : null, away = room ? o.head.away * DEG : 0;
    // In the 3D cockpit the head-up display fades into the helmet's own marks as the head turns.
    const helmet = room ? clamp((away - 22) / 14, 0, 1) : 0, front = room ? away < 89 : o.view === 'front';
    // The panel dips slightly under positive G and floats up under negative G.
    const goal = clamp((s.g - 1) * 3 + this.jolt * 14 * Math.sin(s.time * 60), -20, 22);
    this.jolt = Math.max(0, this.jolt - o.dt * 2.5);
    this.shift += (goal - this.shift) * Math.min(1, o.dt * 6);
    // Two beats that do not fit together, so that it trembles and does not swing.
    const beat = this.kick * (0.6 * Math.sin(s.time * 101) + 0.4 * Math.sin(s.time * 163)), across = this.kick * (0.6 * Math.sin(s.time * 127 + 1) + 0.4 * Math.sin(s.time * 71));
    const shift = room ? 0 : this.pixelated ? Math.round((this.shift + beat * 4) / 4) * 4 : this.shift + beat * 3;
    const sun = o.sun && o.sun.power > 0.02 ? { ...o.sun, dir: sunInside(o.sun.dir, s.att) } : null;
    if (!room) this.seen = { zoom: 1, middle: layout.hud.center[1], q: LEVEL };
    this.panelCtx.canvas.style.display = room ? 'none' : '';
    if (!room) this.paintPanel(o.view, o.throttle, sun);
    this.mirrors = room ? front ? room.spots : [] : front ? (layout.mirrors ?? []).map(([x, y, w, h]) => ({ x, y: y + shift, w, h })) : [];
    this.panelCtx.canvas.style.transform = `translateY(${shift}px)`;
    this.picture = null;
    const power = waking(s.awake);
    this.live = power.main >= 1;
    const out = this.leaving = outbound(s), home = out || backHome(s), on = out ? nextOut(s) : home ? next(s) : null;
    if (!home) this.field = 'off'; else if (this.field === 'off') this.field = 'on';
    // In your place the mark stays ahead of you, and does not turn back to a point under the jet.
    this.rolling = on && { name: on.sign, x: on.at.x + (home && !out && on.at.x === placeOf(s).x && s.pos.x > placeOf(s).from ? 40 : 0), z: on.at.z };
    room?.shine(power.main, power.engine, power.horizon, power.lamps);

    const c = this.behind;
    c.clearRect(0, 0, 1920, 1080);
    // Every full sheet that is touched costs a tablet several milliseconds, even an empty one.
    if (this.marked || !room) this.front.clearRect(0, 0, 1920, 1080);
    this.marked = !room;
    // At night the lettering on the panels glows.
    const glow = this.art.glow(o.view), night = this.dark = clamp((0.75 - (o.light ?? 1)) / 0.3, 0, 1);
    if (glow && night && !room) { this.front.globalAlpha = night; this.front.drawImage(glow, 0, shift, 1920, 1080); this.front.globalAlpha = 1; }
    if (room) {
      const middle = o.head.middle(layout.hud.center[1]), zoom = o.head.zoom, style = c.canvas.style;
      this.seen = { zoom, middle, q: o.head.q };
      style.transform = o.head.resting && zoom === 1 ? '' : turned(o.head.q, FOCAL, layout.hud.center[0], layout.hud.center[1], middle, FOCAL * zoom);
      style.opacity = String(1 - helmet);
      const marks = power.hud ? helmet * (1 - o.head.inside) : 0;
      if (marks && o.gaze) { this.marked = true; this.front.globalAlpha = marks; this.helmet(this.front, s, o, o.gaze, middle, FOCAL * zoom); this.front.globalAlpha = 1; }
    } else if (c.canvas.style.transform || c.canvas.style.opacity) c.canvas.style.transform = c.canvas.style.opacity = '';
    // The head sinks a little under G. The marks at infinity stay where they are; only the cockpit around them moves.
    const sway = v3(o.head.lean.x + across * 0.0011, o.head.lean.y - this.shift * 0.0004 + beat * 0.002, o.head.lean.z), seat = { sway, sun, light: o.light ?? 1, throttle: o.throttle, stick: o.stick, firing: !!o.arms?.firing, switches: o.switches, dt: o.dt, awake: s.awake };
    if (!front) {
      if (room) room.update({ ...seat, picture: null, fresh: false });
      else if (o.gaze) this.helmet(this.front, s, o, o.gaze);
      return;
    }
    const heading = headingOf(axes(s.att).fwd);
    // The ILS comes on by itself when HOME is selected, or when the gear is down on the approach.
    const beam = s.onGround ? null : approach(s.pos, heading), land = beam && (s.gear || (!this.follow && this.waypoint === 0)) ? beam : null;
    const contact = this.follow && !land ? o.fix : null;
    this.contact = contact;
    this.contacts = gather(o.radar, o.others, o.fix, o.selected, o.offers);
    this.camps = o.places ?? []; this.circles = o.circles ?? []; this.memory = o.memory ?? null;
    this.lane = o.lane ?? null; this.rail = o.rail ?? null; this.bands = o.bands ?? [];
    this.incoming = o.fight?.threats ?? [];
    this.lens = land ? null : o.lens ?? null; this.unknown = o.fix?.side === 'unknown';
    this.lock = o.arms?.lock ?? 0; this.held = o.switches?.weapons === 0;
    const onFire = o.fight?.damage.fire != null;
    this.wings = (o.wings ?? []).filter(w => !w.down);
    this.convoy = o.convoy ?? null;
    this.allies = allies(this.wings, [...o.others, ...o.convoy ? [{ ...o.convoy, name: 'SHIP', side: 'friend' as const }] : [], ...(o.sea?.friends ?? []).map((h, i) => ({ ...h, name: `HELICOPTER ${i + 1}`, side: 'friend' as const }))], o.plan?.parties ?? []);
    this.coast = o.coast ?? null;
    this.again = c => { const { panes, onMap } = this, { spots } = this.pages; this.screens(c, s, heading, nav, null, o, 0, true); this.panes = panes; this.onMap = onMap; this.pages.spots = spots; };
    const to = contact && !out ? { name: contact.name, x: contact.pos.x, z: contact.pos.z } : this.rolling ?? waypoints()[land ? 0 : this.waypoint];
    const nav = steer(s.pos, heading, to);
    // On the way home the steering mark shows what the tower says.
    this.led = o.tower != null && !contact && !this.rolling && this.waypoint === 0;
    if (this.led) { nav.bearing = o.tower!; nav.turn = wrap180(o.tower! - heading * DEG); }
    // In front of the posts of the glass, but behind the shield
    const view = room ? c : this.front;
    if (room) room.head = sway;
    view.save(); view.beginPath(); view.rect(0, 0, 1920, room ? room.rim : lampPositions(layout.warningLamps)[0][1] - 12 + shift); view.clip();
    // The marks are far away, but they are only seen through the glass.
    view.beginPath(); for (const [x, y] of sightEdge(room ? sway : undefined)) view.lineTo(x, y + shift); view.closePath(); view.clip();
    // Without power there is nothing on the glass.
    if (!power.hud) { view.beginPath(); view.rect(0, 0, 0, 0); view.clip(); }
    const back = room ? o.head.pose.back : 0;
    bigger = 1 + 0.2 * back;
    leaned = room ? sway : null;
    this.hud(view, s, nav.bearing, land);
    if (o.arms) this.aim(view, s, o.arms, o.fix, o.bomb ?? null);
    if (o.eyes) { view.font = mono(20); view.fillStyle = MINT; view.textAlign = 'left'; view.textBaseline = 'middle'; new Etched(view).text('EYES', layout.hud.center[0] - LINES + 16, layout.hud.center[1] + 135); }
    this.sea = o.sea ?? null;
    if (o.sea) this.drop(view, s, o.sea, o.fix);
    if (o.fight) this.fight(view, s, o.fight);
    view.restore();
    leaned = null;
    bigger = 1;

    if (room) {
      // The main display in one picture, the small ones in the next: no picture has to wait for all of them.
      const turn = this.turn = (this.turn + 1) % this.turns, large = turn === 0, small = this.turns === 1 || turn === 1;
      if (large) { this.screens(room.main.c, s, heading, nav, land, o, back); if (!this.live) this.picture = null; this.pictured = this.picture; room.main.map.needsUpdate = true; } else this.picture = this.pictured;
      if (small) { this.engine(room.engine.c, s, layout.sides!.engine); this.horizon(room.horizon.c, s, layout.sides!.horizon); room.engine.map.needsUpdate = room.horizon.map.needsUpdate = true; }
      this.overlay(s, w, onFire, room);
      room.update({ ...seat, picture: this.picture, fresh: false });
      return;
    }
    c.save();
    c.translate(0, shift);
    // Slightly oversize: the painted bezel in front hides the edge, leaving no seam.
    const glass = new Path2D(GLASS_PATH);
    c.strokeStyle = c.fillStyle = GLASS; c.lineWidth = 16; c.stroke(glass); c.fill(glass);
    c.clip(glass);
    this.screens(c, s, heading, nav, land, o);
    if (!this.live) { c.fillStyle = '#07090a'; c.fillRect(BOX.x, BOX.top, BOX.w, BOX.bottom - BOX.top); this.picture = null; }
    c.restore();
    if (this.picture) (this.picture as { y: number }).y += shift;
    if (layout.sides) { c.save(); c.translate(0, shift); this.engine(c, s, layout.sides.engine); this.horizon(c, s, layout.sides.horizon); c.fillStyle = '#07090a'; for (const [on, [x, y, w, h]] of [[power.engine, layout.sides.engine], [power.horizon, layout.sides.horizon]] as const) if (on < 1) c.fillRect(x - 8, y - 8, w + 16, h + 16); c.restore(); }

    this.front.save();
    this.front.translate(0, shift);
    this.overlay(s, w, onFire); this.names(this.front, o.switches ?? FLYING);
    this.front.restore();
  }

  /** The main display: one map over the whole glass, and the windows on it where you have put them. While you arrange them, all show in full. */
  private screens(c: CanvasRenderingContext2D, s: Flight, heading: number, nav: ReturnType<typeof steer>, land: Approach | null, o: CockpitState, back = 0, arranging = false) {
    c.fillStyle = GLASS; c.fillRect(BOX.x, BOX.top, BOX.w, BOX.bottom - BOX.top); c.textBaseline = 'middle';
    const damage = o.fight?.damage, harm = damage?.faults.reduce((n, p) => n + damage.state(p), 0) ?? 0;
    if (harm > this.known) this.peek = s.time + 5;
    this.known = harm;
    // A missile on its way matters more than what it may break.
    if (o.fight?.threats.length) this.alarm = s.time + 2; else if (s.time >= this.alarm) this.hush = false;
    const soon = (until: number, most: number) => s.time < until && until - s.time <= most;
    this.warned = soon(this.alarm, 2);
    this.has.threat = !!o.fight; this.has.weapons = !!o.arms; this.plan = o.plan ?? null; this.has.plan = !!this.plan;
    const shown = this.shown = o.fight && !this.hush && this.warned ? 'threat' : soon(this.peek, 5) ? 'jet' : this.has[this.sensor] ? this.sensor : 'air';
    if (this.called) { this.called = false; this.stay = s.time + CALLED; }
    const now = this.displays.now, onGlass = (p: Pane): Pane => ({ x: BOX.x + p.x, y: BOX.top + p.y, w: p.w, h: p.h });
    // A hidden radar window comes up for a missile, after a bad hit, and when you ask for a page.
    const page = now.page.on || (!arranging && (shown === 'threat' && this.warned || soon(this.peek, 5) || soon(this.stay, CALLED))) ? onGlass(now.page) : null;
    if (page && !arranging) {
      // Only as tall as its page needs to be. It stays at the edge of the glass where you have put it.
      const tall = pageHeight(shown, page.w), low = tall === null ? page.h : Math.min(page.h, tall + TABS);
      if (now.page.y > EDGE || now.page.y + now.page.h >= SIZE.h - EDGE) page.y += page.h - low;
      page.h = low;
    }
    const data = now.steer.on ? onGlass(now.steer) : null, camera = (now.camera.on || this.lens?.search) && (arranging || this.lens || land) ? onGlass(now.camera) : null;
    this.panes = { page, steer: data, camera }; this.kind = this.taker = null;
    bigger = 1 + 0.2 * back;
    this.zone(c, { x: BOX.x, y: BOX.top, w: BOX.w, h: BOX.bottom - BOX.top }, () => this.mapZone(c, s, onGlass(roomFor(now)), heading, nav.bearing));
    bigger = 1 + 0.06 * back;
    if (data) this.pane(c, data, () => this.navZone(c, s, data, nav, land, o.throttle, heading));
    if (camera) this.pane(c, camera, () => { if (arranging) this.sample(c, camera); else if (land && !this.lens?.search) this.ils(c, camera, land); else this.camera(c, this.lens!, camera, this.lens!.search ? steer(s.pos, heading, { name: '', ...this.lens!.search.at }).turn : nav.turn); });
    else if (o.camera && now.camera.on) this.cameraButton(c, onGlass(now.camera));
    bigger = 1;
    // The radar window comes last, because it may have to lie on top.
    if (page) this.pane(c, page, () => {
      const f = o.fight, pages = this.pages, found = this.contacts.some(q => q.chosen), recalled = found ? null : this.memory?.traces.find(q => q.chosen) ?? null;
      const state = { s, heading, radar: o.radar, lost: !!damage?.radarLost, contacts: this.contacts, friends: [...this.wings, ...o.sea?.friends ?? [], ...o.coast?.ships ?? []], allies: this.allies, ally: this.ally, arms: o.arms, aim: found || recalled?.live && o.arms?.kind === 'arm' ? o.aim : null, selected: o.selected ?? -1, recalled,
        threats: f?.threats ?? [], watched: f?.watched ?? null, heard: this.memory?.bearings, aimed: f?.aimed ?? 0, flares: f?.flares ?? null, jam: f?.jam ? { text: jamText(f.jam), state: f.jam.state } : null, damage: damage ?? this.whole, mates: (o.wings ?? []).flatMap(w => { const h = w.down ? { text: 'DOWN', bad: true } : w.damage.headline; return h ? [{ ...h, text: `${w.who.voice}: ${h.text}` }] : []; }) };
      pages.spots = [];
      if (shown === 'air' || shown === 'ground') pages.radar(c, page, state, shown);
      else if (shown === 'threat') pages.threat(c, page, state);
      else if (shown === 'weapons') pages.weapons(c, page, state);
      else if (shown === 'jet') pages.jet(c, page, state);
      else if (shown === 'plan') pages.plan(c, page, this.plan!);
      else this.profileZone(c, s, { ...page, h: page.h - TABS }, heading);
      pages.tabs(c, page, shown, p => this.has[p]);
    });
    // A grip on the edge that can be dragged
    c.fillStyle = MINT;
    if (!arranging) for (const id of this.order) { const p = this.panes[id]; if (p && now[id].on) c.fillRect(BOX.x + inner(now[id]) - 3, p.y + p.h / 2 - 20, 6, 40); }
  }
  private pane(c: CanvasRenderingContext2D, p: Pane, body: () => void) {
    c.fillStyle = '#0b1a18f2'; c.fillRect(p.x, p.y, p.w, p.h);
    this.zone(c, p, body);
    c.strokeStyle = DIM; c.lineWidth = 3; c.strokeRect(p.x, p.y, p.w, p.h);
  }

  /** Paint the frame, the throttle lever where your power is set, and the sun on top. Only when one of them has changed. */
  private paintPanel(view: View, throttle: number, sun: CockpitState['sun'] | null) {
    const at = view === 'left' ? Math.round(clamp(throttle, 0, 1) * 200) / 200 : 0, fine = (v: number) => Math.round(v * 150);
    const key = [view, at, sun ? [fine(sun.dir.x), fine(sun.dir.y), fine(sun.dir.z), sun.power.toFixed(2), sun.color] : ''].join();
    if (this.panelFor === view && key === this.painted) return;
    const c = this.panelCtx, img = this.art.panel(view), lever = view === 'left' && this.art.get('lever');
    c.clearRect(0, 0, 1920, 1080 + MARGIN * 2);
    if (img) {
      // The spare rows are a reflection of the painting's own edge.
      const W = img.naturalWidth, H = img.naturalHeight, rows = MARGIN * H / 1080;
      for (const [from, at] of [[0, MARGIN], [H - rows, 1080 + MARGIN * 2]]) { c.save(); c.translate(0, at); c.scale(1, -1); c.drawImage(img, 0, from, W, rows, 0, 0, 1920, MARGIN); c.restore(); }
      c.drawImage(img, 0, MARGIN, 1920, 1080);
    }
    if (lever) {
      c.save(); c.translate(LEVER.from[0] + (LEVER.to[0] - LEVER.from[0]) * at, LEVER.from[1] + (LEVER.to[1] - LEVER.from[1]) * at + MARGIN); c.rotate((at - 0.5) * 0.3);
      c.drawImage(lever, -180 * LEVER.size, -430 * LEVER.size, 360 * LEVER.size, 460 * LEVER.size); c.restore();
    }
    if (sun) this.beam.paint(c, view, sun.dir, sun.power, sun.color, FOCAL, MARGIN);
    this.panelFor = view;
    this.painted = key;
  }

  /** Fuel and engine temperature as two bars. */
  private engine(c: CanvasRenderingContext2D, s: Flight, [x, y, w, h]: [number, number, number, number]) {
    c.fillStyle = GLASS; c.fillRect(x - 8, y - 8, w + 16, h + 16);
    c.font = mono(20); c.textAlign = 'center'; c.textBaseline = 'middle';
    const fuel = s.fuel / TANK.full, tall = h - 72;
    for (const [i, name, value, bad] of [[0, 'FUEL', fuel, lowFuel(s)], [1, 'TEMP', s.heat, s.heat > 0.85]] as const) {
      const cx = x + w * (0.27 + i * 0.46), v = clamp(value, 0, 1);
      c.fillStyle = MINT; c.fillText(name, cx, y + 18);
      c.fillStyle = '#17342d'; c.fillRect(cx - 14, y + 34, 28, tall);
      c.fillStyle = bad ? RED : MINT; c.fillRect(cx - 14, y + 34 + tall * (1 - v), 28, tall * v);
      c.fillText(String(Math.round(v * 100)), cx, y + h - 18);
    }
  }

  /** Backup horizon: sky, ground and a fixed jet symbol. */
  private horizon(c: CanvasRenderingContext2D, s: Flight, [x, y, w, h]: [number, number, number, number]) {
    const { right, up, fwd } = axes(s.att), k = 2.2, cx = x + w / 2, cy = y + h / 2;
    const pitch = Math.asin(clamp(fwd.y, -1, 1)) * DEG, roll = Math.atan2(-right.y, up.y);
    c.save(); c.beginPath(); c.rect(x - 8, y - 8, w + 16, h + 16); c.clip();
    c.fillStyle = '#2f6f8f'; c.fillRect(x - 8, y - 8, w + 16, h + 16);
    c.translate(cx, cy); c.rotate(-roll); c.translate(0, pitch * k);
    c.fillStyle = '#7a5a38'; c.fillRect(-400, 0, 800, 800);
    c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(-400, 0); c.lineTo(400, 0); c.stroke();
    c.lineWidth = 3; c.beginPath();
    for (const p of [-60, -40, -20, 20, 40, 60]) { c.moveTo(-18, -p * k); c.lineTo(18, -p * k); }
    c.stroke(); c.restore();
    c.strokeStyle = AMBER; c.lineWidth = 6; c.beginPath(); c.moveTo(cx - 48, cy); c.lineTo(cx - 18, cy); c.moveTo(cx + 18, cy); c.lineTo(cx + 48, cy); c.stroke();
    c.fillStyle = AMBER; c.fillRect(cx - 4, cy - 4, 8, 8);
  }

  private zone(c: CanvasRenderingContext2D, p: Pane, body: () => void) {
    c.save(); c.beginPath(); c.rect(p.x, p.y, p.w, p.h); c.clip(); body(); c.restore();
  }

  /** Speed, height, G, climb and heading around a middle. The head-up display and, if the player wants, the helmet show them alike. Straight up or down there is no `heading`. */
  private dials(c: CanvasRenderingContext2D, g: Pick<Etched, 'move' | 'line' | 'arc' | 'text'>, s: Flight, cx: number, cy: number, heading: number | null, steerTo: number | null) {
    const speed = len(s.vel) * 1.944, alt = s.pos.y * 3.281;
    c.strokeStyle = c.fillStyle = MINT; c.lineWidth = 4; c.textBaseline = 'middle';

    // Side arcs fill upward with speed (left) and altitude (right).
    const arc = (left: boolean, fill: number) => {
      const from = left ? 145 : 35, to = left ? 215 : -35, at = from + (to - from) * clamp(fill, 0, 1);
      c.lineWidth = 3; c.beginPath(); g.arc(cx, cy, ARC, from / DEG, to / DEG); c.stroke();
      c.lineWidth = 10; c.beginPath(); g.arc(cx, cy, ARC + 8, from / DEG, at / DEG); c.stroke();
    };
    arc(true, speed / 800); arc(false, alt / 40000);
    c.font = mono(34);
    c.textAlign = 'left'; g.text(speedOf(len(s.vel)).toFixed(0), cx - NUMBERS, cy - 62);
    c.textAlign = 'right'; g.text(heightOf(s.pos.y).toFixed(0), cx + NUMBERS, cy - 62);
    c.font = mono(20);
    g.text(letters().height, cx + NUMBERS, cy - 32); c.textAlign = 'left'; g.text(letters().speed, cx - NUMBERS, cy - 32);
    g.text(`${s.g.toFixed(1)} G`, cx - LINES, cy + 104);
    c.textAlign = 'right'; g.text(climbText(s.vel.y), cx + LINES, cy + 104);

    // Heading arc along the top.
    if (heading === null) return;
    const hy = cy + DIAL.down, r = DIAL.r;
    c.textAlign = 'center'; c.lineWidth = 3;
    for (let h = Math.ceil((heading - 40) / 10) * 10; h <= heading + 40; h += 10) {
      const a = (h - heading - 90) / DEG, x = Math.cos(a), y = Math.sin(a), major = h % 30 === 0;
      c.beginPath(); g.move(cx + x * r, hy + y * r); g.line(cx + x * (r + (major ? 16 : 8)), hy + y * (r + (major ? 16 : 8))); c.stroke();
      if (major) g.text(String((h + 360) % 360).padStart(3, '0'), cx + x * (r + DIAL.label), hy + y * (r + DIAL.label));
    }
    // Amber bug: where to turn for the chosen waypoint. It rests at the arc's end when far off.
    if (steerTo !== null) {
      const bug = (clamp(wrap180(steerTo - heading), -42, 42) - 90) / DEG;
      c.fillStyle = AMBER; c.beginPath(); g.arc(cx + Math.cos(bug) * (r + 4), hy + Math.sin(bug) * (r + 4), 9, 0, 7); c.fill();
    }
    c.fillStyle = MINT;
    c.beginPath(); g.move(cx, hy - r + 4); g.line(cx - 9, hy - r + 18); g.line(cx + 9, hy - r + 18); c.fill();
  }

  private hud(c: CanvasRenderingContext2D, s: Flight, steerTo: number, land: Approach | null) {
    const [cx, cy] = layout.hud.center, R = layout.hud.radius, [mx, my] = middleOfGlass();
    const { right, up, fwd } = axes(s.att), g = new Etched(c);
    const project = (d: Vec3): [number, number] | null => {
      const depth = dot(d, fwd);
      return depth < 0.2 ? null : [cx + FOCAL * dot(d, right) / depth, cy - FOCAL * dot(d, up) / depth];
    };
    this.dials(c, g, s, cx, cy, headingOf(fwd) * DEG, steerTo);

    // Horizon and pitch marks, conformal with the world, below the heading scale. Between the rows of numbers there is room for a long horizon.
    c.save(); c.beginPath(); c.arc(mx, my + DIAL.down, DIAL.r - 18, 0, Math.PI * 2); c.clip();
    c.beginPath(); c.rect(mx - PITCH, my - R, PITCH * 2, R * 2 - 50); c.rect(mx - 190, my - 16, 380, 104); c.clip();
    const flat = Math.hypot(fwd.x, fwd.z);
    if (flat > 0.05) for (let p = -85; p <= 85; p += 5) {
      const e = p / DEG, fx = fwd.x / flat, fz = fwd.z / flat;
      const mid = project(v3(fx * Math.cos(e), Math.sin(e), fz * Math.cos(e)));
      const side = project(v3(fx * Math.cos(e) - fz * 0.05, Math.sin(e), fz * Math.cos(e) + fx * 0.05));
      if (!mid || !side) continue;
      const a = Math.atan2(side[1] - mid[1], side[0] - mid[0]);
      c.save(); c.translate(mid[0], mid[1]); c.rotate(a); c.lineWidth = p === 0 ? 4 : 3;
      const inner = 34, outer = p === 0 ? 180 : p % 10 ? 48 : 60;
      c.setLineDash(p < 0 ? [10, 8] : []); c.beginPath();
      c.moveTo(-outer, 0); c.lineTo(-inner, 0); c.moveTo(inner, 0); c.lineTo(outer, 0); c.stroke();
      if (p % 10 === 0 && p) c.fillText(String(Math.abs(p)), outer + 18, 0);
      c.restore();
    }
    c.restore();
    c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 8, cy); c.lineTo(cx + 8, cy); c.moveTo(cx, cy - 8); c.lineTo(cx, cy + 8); c.stroke();
    const path = len(s.vel) > 15 ? project(scaleTo(s.vel)) : null;
    if (path) {
      // Flight-path marker: a diamond with canard-like ticks.
      const [x, y] = path; c.strokeStyle = AMBER; c.lineWidth = 4; c.beginPath();
      c.moveTo(x, y - 11); c.lineTo(x + 11, y); c.lineTo(x, y + 11); c.lineTo(x - 11, y); c.closePath();
      c.moveTo(x - 11, y); c.lineTo(x - 28, y + 6); c.moveTo(x + 11, y); c.lineTo(x + 28, y + 6); c.stroke();
    }
    this.attack(c, s, cx - 104, cy);
    const { framed, plain } = marks(this.contacts, this.contact, !!land);
    // A small open diamond on each contact in view, the same ones as on the radar page
    for (const { pos: f } of this.wings) {
      const m = project(scaleTo(v3(f.x - s.pos.x, f.y - s.pos.y, f.z - s.pos.z)));
      if (m && Math.hypot(m[0] - mx, m[1] - my) < R - 10) { c.strokeStyle = MINT; c.lineWidth = 3; c.beginPath(); c.arc(m[0], m[1], 14, 0, 7); c.stroke(); }
    }
    for (const f of plain) {
      const m = project(scaleTo(v3(f.pos.x - s.pos.x, f.pos.y - s.pos.y, f.pos.z - s.pos.z)));
      if (!m || Math.hypot(m[0] - mx, m[1] - my) > R - 10) continue;
      c.strokeStyle = hueOf(f); c.lineWidth = 3; c.beginPath();
      if (f.side === 'friend') { c.arc(m[0], m[1], 14, 0, 7); c.stroke(); continue; }
      c.moveTo(m[0], m[1] - 13); c.lineTo(m[0] + 13, m[1]); c.lineTo(m[0], m[1] + 13); c.lineTo(m[0] - 13, m[1]); c.closePath(); c.stroke();
    }
    // The one of your own you want to find: a ring with its name and range and above them its type and speed, or an arrow at the edge.
    const mine = this.found;
    if (mine) {
      const d = v3(mine.pos.x - s.pos.x, mine.pos.y - s.pos.y, mine.pos.z - s.pos.z), m = project(scaleTo(d)), text = `${called(mine)} ${(len(d) / 1000).toFixed(1)} KM`, about = aboutAlly(mine);
      c.strokeStyle = c.fillStyle = MINT; c.lineWidth = 4; c.textAlign = 'center';
      if (m && Math.hypot(m[0] - mx, m[1] - my) < R - 10) { c.beginPath(); c.arc(m[0], m[1], 21, 0, 7); c.stroke(); c.fillText(text, m[0], m[1] - 36); c.fillText(about, m[0], m[1] - 62); }
      else {
        const a = Math.atan2(-dot(d, up), dot(d, right)), [x, y] = pointer(a);
        c.save(); c.translate(x, y); c.rotate(a); c.beginPath(); c.moveTo(20, 0); c.lineTo(-8, 12); c.lineTo(-8, -12); c.closePath(); c.stroke(); c.restore();
        c.font = mono(20); g.text(text, cx, cy + 165); g.text(about, cx, cy + 139);
      }
    }
    if (framed) {
      // Open bracket around the contact, with its range in kilometres.
      const d = v3(framed.pos.x - s.pos.x, framed.pos.y - s.pos.y, framed.pos.z - s.pos.z), mark = project(scaleTo(d));
      if (mark && Math.hypot(mark[0] - mx, mark[1] - my) < R - 10) {
        const [x, y] = mark, old = 'mark' in framed ? framed.mark : undefined, small = ['DRONE', 'DECOY', 'JET'].includes(framed.name), k = Math.max(16, Math.min(small ? 34 : 70, (small ? 4 : 30) * FOCAL / len(d)));
        c.strokeStyle = c.fillStyle = AMBER; c.lineWidth = 3;
        if (old) {
          // From memory: a dashed ring, never the bracket of something you see. Its name and age say how good it is.
          c.setLineDash([7, 6]); c.beginPath(); c.arc(x, y, 26, 0, 7); c.stroke(); c.setLineDash([]);
          c.textAlign = 'center'; c.fillText(framed.name, x, y - 40); c.fillText(`~${(len(d) / 1000).toFixed(0)} KM`, x, y + 42); c.fillText(ago(old), x, y + 64);
          return;
        }
        c.beginPath();
        for (const i of [-1, 1]) { c.moveTo(x + i * k * 0.5, y - k * 0.8); c.lineTo(x + i * k, y); c.lineTo(x + i * k * 0.5, y + k * 0.8); }
        c.stroke(); c.textAlign = 'center'; c.fillText(`${(len(d) / 1000).toFixed(1)} KM`, x, y + k * 0.8 + 16);
      }
    } else if (land) {
      const { localizer, glideslope, lined, sloped } = needles(land);
      // Flight director: two separate bars, the upright one for left and right, the level one for up and down.
      // Fly the small diamond to where they cross and it leads to the runway. Each turns green once the jet is on that part of the beam.
      const ring = project(scaleTo(v3(land.target.x - s.pos.x, land.target.y - s.pos.y, land.target.z - s.pos.z)));
      if (ring) {
        // The nose rides high on approach, so the bars may go lower than the circle, down to the edge of the shield.
        const x = clamp(ring[0], mx - 90, mx + 90), y = clamp(ring[1], my - 78, my + R + 40), heldX = x !== ring[0], heldY = y !== ring[1];
        c.lineWidth = 5;
        const bar = (on: boolean, off: boolean, x1: number, y1: number, x2: number, y2: number) => { c.strokeStyle = on ? MINT : AMBER; c.setLineDash(off ? [12, 8] : []); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
        // Each bar keeps its place along its own length, so only its own error moves it.
        bar(lined, heldX, x, my - 84, x, my + R + 40);
        bar(sloped, heldY, mx - PITCH, y, mx + PITCH, y);
        c.setLineDash([]);
      }
      // Raw ILS: localizer below the middle, glideslope on the right. The diamonds show where the beam is.
      const low = cy + 131, side = cx + 104;
      c.strokeStyle = c.fillStyle = MINT; c.lineWidth = 3;
      for (const i of [-2, -1, 1, 2]) for (const [x, y] of [[cx + i * 40, low], [side, cy + i * 40]]) { c.beginPath(); g.arc(x, y, 5, 0, 7); c.stroke(); }
      c.beginPath(); g.move(cx, low - 12); g.line(cx, low + 12); g.move(side - 12, cy); g.line(side + 12, cy); c.stroke();
      for (const [x, y, on] of [[cx + localizer * 80, low, lined], [side, cy - glideslope * 80, sloped]] as const) { c.fillStyle = on ? MINT : AMBER; c.beginPath(); g.move(x, y - 11); g.line(x + 11, y); g.line(x, y + 11); g.line(x - 11, y); c.fill(); }
      c.fillStyle = lined && sloped ? MINT : AMBER; c.textAlign = 'center'; g.text(`ILS ${land.sign} ${(land.distance / 1000).toFixed(1)} KM`, cx, cy - 95);
    } else if (!s.onGround) {
      const to = waypoints()[this.waypoint], ground = groundHeight(to.x, to.z);
      const mark = project(scaleTo(v3(to.x - s.pos.x, ground - s.pos.y, to.z - s.pos.z)));
      if (mark && Math.hypot(mark[0] - mx, mark[1] - my) < R - 20) {
        c.strokeStyle = c.fillStyle = AMBER; c.lineWidth = 3;
        c.beginPath(); c.moveTo(mark[0] - 16, mark[1] + 10); c.lineTo(mark[0], mark[1] - 14); c.lineTo(mark[0] + 16, mark[1] + 10); c.closePath(); c.stroke();
        c.fillText(to.name, mark[0], mark[1] + 26);
      }
    }
  }

  /** Angle of attack, only while it matters: a scale for landing, whose block is the right angle, and a bare number near the stall. */
  private attack(c: CanvasRenderingContext2D, s: Flight, x: number, cy: number) {
    const deg = s.alpha * DEG, g = new Etched(c);
    const y = (d: number) => cy + 72 - clamp(d, 0, 24) / 24 * 120, show = this.cues = cues(s, this.cues);
    c.textAlign = 'center';
    if (show.stall) { c.fillStyle = RED; g.text(`AOA ${Math.round(deg)}`, x + 14, y(24) - 16); }
    if (show.wheels) { c.fillStyle = AMBER; g.text('GEAR', x + 14, y(0) + 18); }
    c.fillStyle = MINT;
    if (!show.scale) return;
    c.lineWidth = 3; c.strokeStyle = MINT; c.beginPath(); g.move(x, y(0)); g.line(x, y(ON_SPEED.high)); c.stroke();
    c.strokeStyle = RED; c.beginPath(); g.move(x, y(ON_SPEED.high)); g.line(x, y(24)); c.stroke();
    c.strokeStyle = MINT; g.box(x - 7, y(ON_SPEED.to), 14, y(ON_SPEED.from) - y(ON_SPEED.to));
    const hue = deg > ON_SPEED.high ? RED : speedByAngle(deg) === 'good' ? MINT : AMBER, at = y(deg);
    c.fillStyle = hue; c.beginPath(); g.move(x + 9, at); g.line(x + 25, at - 9); g.line(x + 25, at + 9); c.fill();
    g.text(`AOA ${Math.round(deg)}`, x + 14, y(24) - 16);
    if (s.flaps > 0) { c.fillStyle = s.flaps < 1 ? AMBER : MINT; g.text('FLAPS', x + 14, y(0) + 18); }
    c.fillStyle = c.strokeStyle = MINT;
  }

  /** Your own airfield from close by: runway, taxiway, apron, and the way to your place. */
  private airfield(c: CanvasRenderingContext2D, place: ReturnType<typeof placeOf>, at: (x: number, z: number) => [number, number], k: number, label: (text: string, x: number, y: number) => void) {
    const pave = (x: number, z: number, w: number, d: number, hue: string) => { const [a, b] = at(x - w, z - d); c.fillStyle = hue; c.fillRect(a, b, w * 2 * k, d * 2 * k); };
    for (const z of EXITS) pave(95, z, 75, 13, '#a3aaa6');
    pave(260, 500, 80, 260, '#8a918e'); pave(TAXIWAY, 500, 13, 700, '#a3aaa6'); pave(0, 0, FIELD.halfWidth, FIELD.halfLength, '#3a4144');
    c.strokeStyle = '#6b5310'; c.lineWidth = 2; c.beginPath();
    for (const z of EXITS) { c.moveTo(...at(0, z)); c.lineTo(...at(TAXIWAY, z)); }
    c.moveTo(...at(TAXIWAY, EXITS[0])); c.lineTo(...at(TAXIWAY, EXITS[1])); c.moveTo(...at(TAXIWAY, place.z)); c.lineTo(...at(place.x, place.z)); c.stroke();
    // On the way out the mark stands where you line up.
    const [px, pz, sign] = this.leaving ? [0, OUT.line, 'RUNWAY'] as const : [place.x, place.z, place.name.toUpperCase()] as const, [x, y] = at(px, pz);
    c.strokeStyle = c.fillStyle = MINT; c.lineWidth = 4; c.strokeRect(x - 13, y - 13, 26, 26); c.font = mono(20); c.textAlign = 'center'; label(sign, x, y - 28);
  }
  private leaving = false;

  /** For a tablet: displays that take less time to paint and to send. They change in every second picture. */
  spare() { this.turns = 2; this.soft = true; this.chart = null; this.room.soften(); }
  private soft = false;
  /** Whether anything stands on the front sheet. */
  private marked = true;
  /** The displays are painted in every so many pictures. */
  private turns = 1;
  private turn = 0;
  /** Where the camera's picture was when the main display was last painted. */
  private pictured: Cockpit['picture'] = null;
  private chart: { c: CanvasRenderingContext2D; k: number; x: number; z: number; map: HTMLCanvasElement; dots: number } | null = null;
  /** The part of the map that seldom changes: heights, waters, roads and railways. `x`, `y` is where the middle of the region lies. */
  private land(c: CanvasRenderingContext2D, k: number, x: number, y: number, left: number, top: number, w: number, h: number) {
    const half = MAP_KM * 500 * k; c.imageSmoothingEnabled = !this.pixelated;
    // Beyond the surveyed square there is only open sea off Norway.
    if (region.sea) { c.fillStyle = `rgb(${BRIGHT_SEA})`; c.fillRect(left, top, w, h); }
    c.drawImage(this.map, x - half, y - half, half * 2, half * 2);
    c.save(); c.translate(x, y); c.scale(k, k);
    if (this.waters) drawWaters(c, this.waters, 1 / k);
    c.strokeStyle = '#d8c79a'; c.lineWidth = 2 / k; c.stroke(this.roads);
    c.strokeStyle = '#1c2422'; c.setLineDash([6 / k, 4 / k]); c.stroke(this.rails);
    c.strokeStyle = '#c2452f'; c.lineWidth = 3 / k; c.setLineDash([14 / k, 5 / k, 3 / k, 5 / k]); c.stroke(this.frontier); c.setLineDash([]); c.restore();
  }
  /** The land on a sheet a little larger than the display. It is drawn again only when you come near its edge, or change the scale. */
  private drawChart(c: CanvasRenderingContext2D, s: Flight, k: number, cx: number, cy: number) {
    const w = BOX.w, h = BOX.bottom - BOX.top, spare = 160, dots = c.getTransform().a, W = w + spare * 2, H = h + spare * 2;
    let t = this.chart;
    // Where the middle of the sheet has to be: at the middle of the glass
    const mx = s.pos.x + (BOX.x + w / 2 - cx) / k, mz = s.pos.z + (BOX.top + h / 2 - cy) / k;
    if (!t || t.k !== k || t.map !== this.map || t.dots !== dots || Math.abs(mx - t.x) * k > spare - 2 || Math.abs(mz - t.z) * k > spare - 2) {
      const d = t?.c ?? document.createElement('canvas').getContext('2d', { willReadFrequently: this.soft })!, pw = Math.round(W * dots), ph = Math.round(H * dots);
      if (d.canvas.width !== pw || d.canvas.height !== ph) { d.canvas.width = pw; d.canvas.height = ph; }
      d.setTransform(dots, 0, 0, dots, 0, 0); d.fillStyle = GLASS; d.fillRect(0, 0, W, H);
      this.land(d, k, W / 2 - mx * k, H / 2 - mz * k, 0, 0, W, H);
      t = this.chart = { c: d, k, x: mx, z: mz, map: this.map, dots };
    }
    c.imageSmoothingEnabled = !this.pixelated;
    c.drawImage(t.c.canvas, BOX.x - spare + (t.x - mx) * k, BOX.top - spare + (t.z - mz) * k, W, H);
  }
  /** The map fills the glass. The jet is in the middle of `free`, the part between the windows. */
  private mapZone(c: CanvasRenderingContext2D, s: Flight, free: Pane, heading: number, bearing: number) {
    const panes = this.order.flatMap(id => this.panes[id] ?? []);
    /** Lettering with a dark edge, so that it reads on land and on water. */
    const label = (text: string, x: number, y: number) => {
      // Names stay clear of the windows, and names of places under a window are left out.
      const half = c.measureText(text).width / 2 + 6;
      for (const p of c.textAlign === 'center' ? panes : []) {
        if (y < p.y - 10 || y > p.y + p.h + 10 || x + half < p.x || x - half > p.x + p.w) continue;
        if (x >= p.x && x <= p.x + p.w) return;
        x = x < p.x ? p.x - half : p.x + p.w + half;
      }
      c.save(); c.strokeStyle = '#0b1a18'; c.lineWidth = 5; c.lineJoin = 'round'; c.setLineDash([]); c.strokeText(text, x, y); c.restore(); c.fillText(text, x, y); };
    const near = this.field === 'on', { k, bar } = near ? AIRFIELD_SCALE : MAP_SCALES[this.mapScale], cx = free.x + free.w / 2, cy = free.y + free.h / 2;
    const at = (x: number, z: number): [number, number] => [cx + (x - s.pos.x) * k, cy + (z - s.pos.z) * k];
    c.imageSmoothingEnabled = !this.pixelated;
    this.drawChart(c, s, k, cx, cy);
    if (this.memory?.cover) this.safe(c, this.memory.cover, at, k);
    if (near) this.airfield(c, placeOf(s), at, k, label);
    // The scale stands in the lower right corner, or left of the windows that reach down there.
    const len = bar * 1000 * k, low = panes.filter(p => p.y + p.h > BOX.bottom - 60).sort((a, b) => b.x - a.x);
    let right = BOX.x + BOX.w - 20;
    for (const p of low) if (p.x < right + 20 && p.x + p.w > right - Math.max(len, 70)) right = p.x - 20;
    // At night the map is dimmed, so that it does not outshine the world outside.
    if (this.dark) { c.fillStyle = `rgba(8, 18, 22, ${0.45 * this.dark})`; c.fillRect(BOX.x, BOX.top, BOX.w, BOX.bottom - BOX.top); }
    // Towns always, villages only on the closest scale and only where there is room for the name.
    c.font = mono(16); c.textAlign = 'center';
    const taken: [number, number][] = waypoints().map(p => { const [x, y] = at(p.x, p.z); return [x, y + 24]; });
    taken.push([right - len / 2, BOX.bottom - 32]);
    // The names and ages of the radars you remember come before those of towns.
    for (const b of this.memory?.bearings ?? []) if (b.mode && !b.placed) taken.push(named(b, cx, cy));
    for (const m of this.memory?.traces ?? []) if (!m.fixed) { const [x, y] = at(m.pos.x, m.pos.z); taken.push([x, y - 22]); }
    for (const [name, size, px, pz] of this.places) {
      const [x, y] = at(px, pz);
      if (size > (this.mapScale >= 2 ? 1 : 0) || x < BOX.x || x > BOX.x + BOX.w || y < BOX.top || y > BOX.bottom) continue;
      c.fillStyle = '#fff'; c.fillRect(x - 3, y - 3, 6, 6);
      // A place to fly to may have the name of the town beside it. Once is enough.
      if (this.contact?.source === 'FLY TO' && this.contact.name === name.toUpperCase()) continue;
      if (this.mapScale === 0 || taken.some(([a, b]) => Math.abs(a - x) < 110 && Math.abs(b - y + 13) < 24) || waypoints().some(p => Math.hypot(p.x - px, p.z - pz) < 2500)) continue;
      taken.push([x, y - 13]);
      c.fillStyle = '#e9e4d4'; label(name.toUpperCase(), x, y - 13);
    }
    // A compass ring around the jet, with the same amber mark as the head-up display: where to turn.
    const ring = ringIn(free);
    c.strokeStyle = '#d9f5e8b0'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, ring, 0, 7);
    for (let i = 1; i < 12; i++) { const u = Math.sin(i * Math.PI / 6), v = -Math.cos(i * Math.PI / 6); c.moveTo(cx + u * ring, cy + v * ring); c.lineTo(cx + u * (ring - (i % 3 ? 9 : 16)), cy + v * (ring - (i % 3 ? 9 : 16))); }
    c.stroke();
    const active = this.contact ? this.contact.pos : this.rolling ?? waypoints()[this.waypoint], [ax, ay] = at(active.x, active.z);
    c.strokeStyle = AMBER; c.lineWidth = 3; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(ax, ay); c.stroke(); c.setLineDash([]);
    c.font = mono(20); c.textAlign = 'center';
    waypoints().forEach((p, i) => {
      const [x, y] = at(p.x, p.z);
      c.fillStyle = !this.contact && !this.rolling && i === this.waypoint ? AMBER : '#fff';
      if (i === 0) c.fillRect(x - 4, y - 11, 8, 22);
      else { c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 8, y); c.lineTo(x, y + 8); c.lineTo(x - 8, y); c.fill(); }
      // Above its mark where the scale would cover it.
      if (this.mapScale > 0 && Math.hypot(x - cx, y - cy) > 30) label(p.name, x, y + 24 > BOX.bottom - 62 && x + 60 > right - Math.max(len, 70) && x - 60 < right ? y - 24 : y + 24);
    });
    if (this.sea) {
      const { area, buoys } = this.sea;
      if (area) { const [x, y] = at(area.pos.x, area.pos.z); c.strokeStyle = AMBER; c.lineWidth = 3; c.setLineDash([6, 8]); c.beginPath(); c.arc(x, y, area.reach * k, 0, 7); c.stroke(); c.setLineDash([]); }
      for (const b of buoys) {
        const [x, y] = at(b.pos.x, b.pos.z);
        c.fillStyle = c.strokeStyle = b.heard === null ? '#9fb3ad' : MINT; c.lineWidth = 3;
        c.beginPath(); c.arc(x, y, 5, 0, 7); c.fill();
        if (b.heard !== null) { c.beginPath(); c.arc(x, y, b.heard * k, 0, 7); c.stroke(); }
      }
    }
    // Ways to search: a band fades as you look into it, and comes back when that was long ago.
    for (const b of this.bands) {
      c.lineJoin = 'round'; c.lineWidth = Math.max(9, 2600 * k);
      // Stretches that look the same are one stroke, so their joints do not show.
      const tone = (i: number) => Math.round((1 - b.searched[i]) * 5);
      for (let i = 0; i < b.line.length - 1;) {
        const now = tone(i); c.strokeStyle = `rgba(255, 184, 77, ${(0.06 + 0.072 * now).toFixed(2)})`; c.beginPath(); c.moveTo(...at(b.line[i].x, b.line[i].z));
        do { i++; c.lineTo(...at(b.line[i].x, b.line[i].z)); } while (i < b.line.length - 1 && tone(i) === now);
        c.stroke();
      }
    }
    // Railway to search: what has been looked at is thin and grey.
    if (this.rail) for (const done of [true, false]) {
      c.strokeStyle = done ? '#9aa39a' : '#ffb84d'; c.lineWidth = done ? 2 : 5; c.lineJoin = 'round'; c.beginPath();
      this.rail.forEach((p, i, all) => { if (i && all[i - 1].done === done && Math.hypot(p.x - all[i - 1].x, p.z - all[i - 1].z) < 600) { c.moveTo(...at(all[i - 1].x, all[i - 1].z)); c.lineTo(...at(p.x, p.z)); } }); c.stroke();
    }
    if (this.lane) { c.strokeStyle = '#7cc4ff'; c.lineWidth = 4; c.lineJoin = 'round'; c.beginPath(); this.lane.forEach((p, i) => { if (i) c.lineTo(...at(p.x, p.z)); else c.moveTo(...at(p.x, p.z)); }); c.stroke(); }
    for (const o of this.circles) { const [x, y] = at(o.pos.x, o.pos.z); c.strokeStyle = o.deadly ? RED : AMBER; c.fillStyle = o.deadly ? '#ff6a4d1c' : '#ffb84d1c'; c.lineWidth = 3; c.setLineDash([6, 8]); c.beginPath(); c.arc(x, y, Math.max(13, o.reach * k), 0, 7); c.fill(); c.stroke(); c.setLineDash([]); if (o.report) this.reported(c, o.report, x, y, k, cx, cy, ring, label); }
    if (this.memory) this.recall(c, this.memory, at, k, cx, cy, label);
    if (this.coast) {
      const { from, to } = this.coast.cable;
      c.strokeStyle = '#7cc4ff'; c.lineWidth = 3; c.beginPath(); c.moveTo(...at(from.x, from.z)); c.lineTo(...at(to.x, to.z)); c.stroke();
      for (const v of this.coast.ships) {
        const [x, y] = at(v.pos.x, v.pos.z);
        this.blip(c, x, y, v, MINT, 0.6);
        // Names where there is room for them.
        if (this.mapScale < 1 || Math.hypot(x - cx, y - cy) < 30 || taken.some(([a, b]) => Math.abs(a - x) < 100 && Math.abs(b - y - 22) < 22)) continue;
        taken.push([x, y + 22]);
        c.fillStyle = MINT; label(v.name, x, y + 22);
      }
    }
    for (const h of this.sea?.friends ?? []) this.blip(c, ...at(h.pos.x, h.pos.z), h, MINT, 0.8);
    // The one you steer to is drawn later, on top. While you steer elsewhere, the chosen target is still here, a little larger.
    for (const f of marks(this.contacts, this.contact, true).plain) {
      const [x, y] = at(f.pos.x, f.pos.z);
      this.blip(c, x, y, f, hueOf(f), f.chosen ? 1 : 0.7);
      if (f.trouble) { c.strokeStyle = AMBER; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 17, 0, 7); c.stroke(); }
    }
    const mine = this.found;
    if (mine) {
      const [x, y] = at(mine.pos.x, mine.pos.z);
      c.strokeStyle = MINT; c.lineWidth = 3; c.setLineDash([3, 7]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]); c.beginPath(); c.arc(x, y, 19, 0, 7); c.stroke();
    }
    const own = this.allies.map(q => { const [x, y] = at(q.pos.x, q.pos.z); return { x, y, reach: 24, what: { ally: q.name }, chosen: q.name === this.ally }; });
    this.onMap = this.contacts.flatMap((q): Spot<Tap>[] => { const [x, y] = at(q.pos.x, q.pos.z); return q.id === null || q.side === 'friend' ? [] : [{ x, y, reach: 24, what: { target: q.id }, chosen: q.chosen }]; }).concat((this.memory?.traces ?? []).filter(t => !this.contacts.some(q => q.id === t.id)).map(t => { const [x, y] = at(t.pos.x, t.pos.z); return { x, y, reach: 24, what: { target: t.id }, chosen: t.chosen }; }), own);
    for (const m of this.incoming) { const [x, y] = at(m.pos.x, m.pos.z); c.strokeStyle = RED; c.fillStyle = RED; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(cx, cy); c.stroke(); c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
    if (this.convoy) {
      const [x, y] = at(this.convoy.pos.x, this.convoy.pos.z);
      this.blip(c, x, y, this.convoy, MINT);
      if (this.mapScale > 0) { c.fillStyle = MINT; label('SHIP', x, y + 26); }
    }
    for (const w of this.wings) this.blip(c, ...at(w.pos.x, w.pos.z), w, MINT, 0.7);
    // What you have found yourself: a frame with its name, grey and crossed out when nothing is left to do there.
    // What still matters is named first and drawn on top; a name with no free place is left out, but never that of the post.
    const rank = (p: { name: string; over: boolean }) => p.over ? 2 : p.name.endsWith('?') ? 1 : 0;
    const camps = [...this.camps].sort((a, b) => rank(a) - rank(b)).map(p => {
      const [x, y] = at(p.pos.x, p.pos.z), spot = [y + 34, y - 22].find(v => !taken.some(([a, b]) => Math.abs(a - x) < 80 && Math.abs(b - v) < 18)) ?? (rank(p) ? undefined : y + 34);
      if (spot !== undefined) taken.push([x, spot]);
      return { p, x, y, spot };
    });
    for (const { p, x, y, spot } of camps.reverse()) {
      const hue = p.over ? '#9aa39a' : p.name.endsWith('?') ? AMBER : RED;
      c.strokeStyle = hue; c.lineWidth = 3; c.strokeRect(x - 15, y - 15, 30, 30);
      if (p.over) { c.beginPath(); c.moveTo(x - 9, y - 9); c.lineTo(x + 9, y + 9); c.moveTo(x + 9, y - 9); c.lineTo(x - 9, y + 9); c.stroke(); }
      if (spot !== undefined) { c.font = mono(16); c.textAlign = 'center'; c.fillStyle = hue; label(p.name, x, spot); }
    }
    // Where the camera looks while you search with it.
    if (this.lens?.search) {
      const [x, y] = at(this.lens.search.at.x, this.lens.search.at.z);
      c.strokeStyle = MINT; c.lineWidth = 2.5; c.setLineDash([4, 6]); c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
      c.beginPath(); for (const s of [-1, 1]) { c.moveTo(x + s * 4, y); c.lineTo(x + s * 13, y); c.moveTo(x, y + s * 4); c.lineTo(x, y + s * 13); } c.stroke();
    }
    // Who is who among your own side. The place to meet has its name too.
    if (this.plan && this.mapScale > 0) {
      const names = this.plan.parties.filter(q => q.side === 'friend' && q.pos && q.name !== 'SHIP').map((q): { name: string; pos: Vec3; trouble?: boolean } => ({ name: q.name, pos: q.pos!, trouble: q.trouble }));
      if (this.contact?.source === 'FLY TO') names.unshift({ name: this.contact.name, pos: this.contact.pos });
      c.font = mono(16); c.fillStyle = MINT; c.textAlign = 'center';
      for (const q of names) {
        const [x, y] = at(q.pos.x, q.pos.z), spot = [22, -22].map(d => y + d).find(v => !taken.some(([a, b]) => Math.abs(a - x) < 80 && Math.abs(b - v) < 18));
        // Beside you there is no room for a name, and none is needed.
        if (spot === undefined || Math.hypot(x - cx, y - cy) < 34 || x < BOX.x || x > BOX.x + BOX.w || y < BOX.top || y > BOX.bottom) continue;
        taken.push([x, spot]); c.fillStyle = q.trouble ? AMBER : MINT; label(called({ name: q.name, group: this.allies.find(a => a.name === q.name)?.group }), x, spot);
      }
    }
    // Zoomed out there are no names, but a mark for several still says how many.
    if (this.mapScale === 0) for (const q of this.allies) if (q.group) { const [x, y] = at(q.pos.x, q.pos.z); if (Math.hypot(x - cx, y - cy) >= 34 && x > BOX.x && x < BOX.x + BOX.w && y + 22 > BOX.top && y + 22 < BOX.bottom) { c.font = mono(16); c.fillStyle = MINT; c.textAlign = 'center'; label(times(q), x, y + 22); } }
    // A place to search is a circle already, so it gets no mark that looks like a target.
    if (this.contact && !this.contact.mark && !(this.contact.source === 'SEARCH' && this.circles.length)) this.blip(c, ax, ay, this.contact, this.contact.source === 'FLY TO' ? AMBER : hueOf({ chosen: true, side: this.contact.side }), 1, 0, this.contact.source === 'GROUND' && flies(this.contact));
    c.save(); c.translate(cx, cy); c.rotate(heading);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -17); c.lineTo(11, 12); c.lineTo(0, 6); c.lineTo(-11, 12); c.fill(); c.restore();
    c.fillStyle = '#e9fff5'; c.textAlign = 'center';
    label('N', cx, cy - ring);
    c.save(); c.translate(cx, cy); c.rotate(bearing / DEG); c.fillStyle = AMBER; c.strokeStyle = '#0b1a18'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(0, -ring - 13); c.lineTo(10, -ring + 7); c.lineTo(-10, -ring + 7); c.closePath(); c.stroke(); c.fill(); c.restore();
    c.fillStyle = '#e9fff5'; c.textAlign = 'right'; label(`${bar} KM`, right, BOX.bottom - 40);
    c.fillRect(right - len, BOX.bottom - 24, len, 4);
  }

  /** Ground where the radars you know of do not see you, at the height above it that you have now. */
  private safe(c: CanvasRenderingContext2D, cover: Cover, at: (x: number, z: number) => [number, number], k: number) {
    const { n } = cover;
    if (this.shade?.of !== cover || this.shade.version !== cover.version) {
      const canvas = this.shade?.of === cover ? this.shade.canvas : document.createElement('canvas'), x = (canvas.width = canvas.height = n, canvas.getContext('2d')!), img = x.createImageData(n, n);
      cover.cells.forEach((v, i) => { if (v === 1) img.data.set([70, 190, 255, 105], i * 4); });
      x.putImageData(img, 0, 0);
      this.shade = { canvas, of: cover, version: cover.version };
    }
    c.save(); c.imageSmoothingEnabled = true; c.drawImage(this.shade!.canvas, ...at(cover.corner.x, cover.corner.z), n * COVER.cell * k, n * COVER.cell * k); c.restore();
  }
  /** The note beside an area in which aircraft were reported, and an arrow for the way they fly. Off the map it stands inside the ring, in the direction of the area. */
  private reported(c: CanvasRenderingContext2D, o: AirReport, x: number, y: number, k: number, cx: number, cy: number, ring: number, label: (text: string, x: number, y: number) => void) {
    c.font = mono(16); c.textAlign = 'center';
    if (x > BOX.x && x < BOX.x + BOX.w && y > BOX.top && y < BOX.bottom) {
      this.arrow(c, x, y, Math.atan2(o.course.x, -o.course.z), AMBER, 0.9, true); c.fillStyle = AMBER;
      ['REPORTED', `${o.jets} ${o.what ?? 'JET'}${o.jets === 1 ? '' : 'S'}, ${heightText(Math.round(o.height / 100) * 100)}`, ago({ age: o.age, live: false })].forEach((text, i) => label(text, x, y + 28 + i * 18));
      return;
    }
    // One line above the arrow, because the place to meet often lies in the same direction and has its name below.
    const a = Math.atan2(x - cx, cy - y), px = cx + Math.sin(a) * ring * 0.86, py = cy - Math.cos(a) * ring * 0.86;
    this.arrow(c, px, py, a, AMBER, 0.9, true); c.fillStyle = AMBER;
    label(`REPORTED ${Math.round(Math.hypot(x - cx, y - cy) / k / 1000)} KM`, px, py - 24);
  }
  /** What you hear now as a narrow beam, and what you remember as an outline that fades and grows, with its name and age. */
  private recall(c: CanvasRenderingContext2D, m: NonNullable<CockpitState['memory']>, at: (x: number, z: number) => [number, number], k: number, cx: number, cy: number, label: (text: string, x: number, y: number) => void) {
    c.save(); c.lineJoin = 'round';
    for (const b of m.bearings) {
      if (b.placed) continue;
      const far = 45000 * k, end = (a: number): [number, number] => [cx + Math.sin(a) * far, cy - Math.cos(a) * far];
      c.fillStyle = '#ffb84d59'; c.beginPath(); c.moveTo(cx, cy); c.lineTo(...end(b.angle - b.half)); c.lineTo(...end(b.angle + b.half)); c.fill();
    }
    c.font = mono(16); c.textAlign = 'center';
    // Radars and guns stand close together, so their names make room for each other.
    const taken: [number, number][] = [], write = (text: string, x: number, y: number) => { while (taken.some(([a, b]) => Math.abs(a - x) < 110 && Math.abs(b - y) < 18)) y -= 18; taken.push([x, y]); label(text, x, y); };
    m.bearings.filter(b => b.mode && !b.placed).forEach(b => { c.fillStyle = b.mode === 'LAUNCH' ? RED : AMBER; write(`${b.name} ${b.mode}`, ...named(b, cx, cy)); });
    for (const t of m.traces) {
      // The chosen one has its mark already while a report says where it is.
      if (t.fade !== undefined && this.contacts.some(q => q.id === t.id)) continue;
      const [x, y] = at(t.pos.x, t.pos.z), hue = t.side ? hueOf(t) : t.chosen ? RED : AMBER;
      c.globalAlpha = t.fade !== undefined ? 0.25 + 0.75 * t.fade : t.fixed || t.live ? 1 : clamp(1 - t.age / 300, 0.45, 1);
      c.strokeStyle = c.fillStyle = hue; c.lineWidth = t.chosen ? 4 : 3;
      if (t.reach * k > 12) { c.setLineDash(t.live ? [] : [6, 7]); c.beginPath(); t.shape.forEach((p, i) => { if (i) c.lineTo(...at(p.x, p.z)); else c.moveTo(...at(p.x, p.z)); }); c.closePath(); c.stroke(); c.globalAlpha *= 0.13; c.fill(); c.globalAlpha /= 0.13; c.setLineDash([]); }
      // Hollow, unlike something you see at this moment.
      const w = t.fixed || t.fade !== undefined && !t.chosen ? 5 : 8; c.strokeRect(x - w, y - w, w * 2, w * 2);
      // The names of guns only where there is room for them, and of drones, which come in groups, only the chosen one.
      if (t.said !== undefined) { if (t.said && this.mapScale > 0) write(t.said, x, y - 22); continue; }
      if (this.mapScale > 0 && (t.fade === undefined || t.chosen) && (!t.fixed || this.mapScale > 1)) label(t.fixed ? t.name : `${t.name} ${ago(t)}`, x, y - 22);
    }
    c.restore();
  }

  /** The weapons are switched off. */
  private held = false;
  /** Ammunition, the lead circle for the cannon, and the missile seeker's ring. */
  private aim(c: CanvasRenderingContext2D, s: Flight, arms: Weapons, target: Fix | null, bomb: Vec3 & { time?: number } | null) {
    const [cx, cy] = layout.hud.center, [mx, my] = middleOfGlass(), R = layout.hud.radius, { right, up, fwd } = axes(s.att), g = new Etched(c);
    c.font = mono(20); c.fillStyle = MINT;
    c.textAlign = 'left'; if (this.held) c.fillStyle = AMBER; g.text(this.held ? 'WPN OFF' : `GUN ${arms.rounds}`, cx - LINES, cy + 165); c.fillStyle = MINT;
    c.textAlign = 'right'; g.text(arms.away ? 'NO WEAPON' : `${arms.seeker.label} ${arms.missiles}`, cx + LINES, cy + 165);
    if (arms.toss) this.toss(c, s, arms.toss, arms.hold);
    else if (bomb) {
      // A rocket flies for a few seconds, so a moving target has to be led.
      const { rocket, wide = 1 } = arms.seeker, t = bomb.time ?? 0, off = target && Math.hypot(target.pos.x + target.vel.x * t - bomb.x, target.pos.z + target.vel.z * t - bomb.z);
      this.cross(c, s, bomb, off !== null && off < SPLASH.full * wide + (rocket ? 5 : 0), rocket ? 'FIRE' : 'DROP');
    }
    if (!target || s.onGround) return;
    // Missiles lock; bombs are simply close enough to drop.
    const word = shotWord(arms.seeker.label, arms.close ? 'TOO CLOSE' : arms.seeker.glide ? 'DROP' : arms.doubt ? 'UNKNOWN' : arms.tight ? 'TOO TIGHT' : arms.long ? 'LONG SHOT' : 'LOCK'), good = arms.locked && !arms.tight && !arms.long && !arms.doubt;
    const d = v3(target.pos.x - s.pos.x, target.pos.y - s.pos.y, target.pos.z - s.pos.z), range = len(d);
    const view = (p: Vec3): [number, number] => { const k = FOCAL / Math.max(dot(p, fwd), 1e-3); return [cx + dot(p, right) * k, cy - dot(p, up) * k]; };
    const [x, y] = view(d), ahead = dot(d, fwd) > 0;
    if (!ahead || Math.hypot(x - mx, y - my) > R - 10) {
      // Off the display: an arrowhead shows which way to turn.
      const a = Math.atan2(-dot(d, up), dot(d, right));
      c.save(); c.translate(...pointer(a)); c.rotate(a); c.fillStyle = c.strokeStyle = good ? RED : AMBER; c.lineWidth = 3;
      // Hollow for a place from memory.
      c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, 11); c.lineTo(-8, -11); c.closePath(); if (target.mark && !good) c.stroke(); else c.fill(); c.restore();
      // The seeker sees further to the side than this display does.
      if (arms.locked || arms.close) { c.fillStyle = good ? RED : AMBER; c.textAlign = 'center'; g.text(word, cx, cy + 92); }
    } else if (arms.close) { c.fillStyle = AMBER; c.textAlign = 'center'; c.fillText(word, x, y - 62);
    } else if (arms.lock > 0) {
      c.strokeStyle = c.fillStyle = good ? RED : AMBER; c.lineWidth = 5;
      c.beginPath(); c.arc(x, y, 46, -Math.PI / 2, -Math.PI / 2 + arms.lock * Math.PI * 2); c.stroke();
      if (arms.locked) { c.textAlign = 'center'; c.fillText(word, x, y - 62); }
    }
    if (range > GUN.range * 1.8 || target.source === 'GROUND' || target.source === 'SEARCH' || target.source === 'FLY TO' || !arms.rounds) return;
    const mark = arms.aimed(target), path = leadPath(s, arms.led(mark)), lead = path[path.length - 1], ready = arms.onTarget(s, target);
    if (path.some(p => dot(p, fwd) < 0.5)) return;
    const [lx, ly] = view(lead), size = clamp(FOCAL * Math.tan(arms.cone(range, mark.reach)), 14, 60);
    // The way it will fly until the rounds arrive, from the target to the rim of the circle. It bends as the target turns.
    if (Math.hypot(x - lx, y - ly) > size) {
      c.save(); c.beginPath(); c.arc(mx, my, R - 10, 0, 7); c.clip();
      c.strokeStyle = ready ? RED : MINT; c.lineWidth = 3; c.lineJoin = 'round'; c.beginPath();
      path.map(view).filter(([px, py]) => Math.hypot(px - lx, py - ly) > size).forEach(([px, py], i) => { if (i) c.lineTo(px, py); else c.moveTo(px, py); });
      c.stroke(); c.restore();
    }
    if (Math.hypot(lx - mx, ly - my) > R - 10) return;
    c.strokeStyle = c.fillStyle = ready ? RED : MINT; c.lineWidth = 4; c.setLineDash(range < GUN.range ? [] : [8, 8]);
    c.beginPath(); c.arc(lx, ly, size, 0, 7); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.arc(lx, ly, 3, 0, 7); c.fill();
    // While the trigger is held and the jet still brings the nose onto the mark, the cannon waits.
    if (ready || arms.steered) { c.textAlign = 'center'; g.text(ready ? 'FIRE' : 'AIMING', cx, cy + 92); }
  }

  /**
   * Throwing a bomb: an upright line towards the target to steer along, a bar on it that sinks to the flight path and
   * touches it when the bomb leaves, and what to do now in large letters.
   */
  /** `hold`: seconds the launch key must still be held. */
  private toss(c: CanvasRenderingContext2D, s: Flight, t: Throw, hold: number) {
    const [cx, cy] = layout.hud.center, [mx, my] = middleOfGlass(), R = layout.hud.radius, { right, up, fwd } = axes(s.att), g = new Etched(c), word = cue(t);
    const at = (climb: number): [number, number] | null => { const d = v3(Math.sin(t.heading) * Math.cos(climb), Math.sin(climb), -Math.cos(t.heading) * Math.cos(climb)), z = dot(d, fwd); return z < 0.2 ? null : [cx + dot(d, right) * FOCAL / z, cy - dot(d, up) * FOCAL / z]; };
    const on = Math.abs(t.beside) < TOSS.miss, a = at(t.climb - 4 / DEG), b = at(t.climb + 9 / DEG), bar = at(t.climb + 8 / DEG * clamp((t.gap ?? 0) / 2000, 0, 1));
    c.save(); c.beginPath(); c.arc(mx, my, R - 10, 0, 7); c.clip();
    c.strokeStyle = on ? MINT : AMBER; c.lineWidth = 4;
    if (a && b) { c.beginPath(); c.moveTo(...a); c.lineTo(...b); c.stroke(); }
    if (a && b && bar) {
      const lean = Math.atan2(b[1] - a[1], b[0] - a[0]) + Math.PI / 2, x = Math.cos(lean) * 26, y = Math.sin(lean) * 26;
      c.lineWidth = 6; c.beginPath(); c.moveTo(bar[0] - x, bar[1] - y); c.lineTo(bar[0] + x, bar[1] + y); c.stroke();
    }
    c.restore();
    const now = word === 'PULL UP';
    // Below the cue, so that a look ahead tells when the finger may leave the key.
    c.font = mono(20); c.textAlign = 'center'; c.fillStyle = hold > 0 ? AMBER : MINT; g.text(hold > 0 ? `HOLD ${Math.ceil(hold)}` : 'BOMB SET', cx, cy + 194);
    if (now && Math.floor(s.time * 6) % 3 === 2) return;
    c.font = mono(now ? 34 : 26); c.textAlign = 'center'; c.fillStyle = now ? RED : word === 'HOLD' || word.startsWith('PULL') ? MINT : AMBER;
    // HOLD would sound like the key, which may be let go by now.
    g.text(word === 'HOLD' && hold <= 0 ? 'STEADY' : word, cx, cy + 162);
    c.font = mono(20);
  }

  /** Submarine hunt: what the helicopters still carry, the marker on the target, and the cross that marks a spot for them. */
  private drop(c: CanvasRenderingContext2D, s: Flight, o: NonNullable<CockpitState['sea']>, target: Fix | null) {
    const [cx, cy] = layout.hud.center, [mx, my] = middleOfGlass(), R = layout.hud.radius, { right, up, fwd } = axes(s.att), g = new Etched(c);
    c.font = mono(20); c.textAlign = 'right';
    for (const [i, what, name] of [[0, 'buoy', 'BUOY'], [1, 'charge', 'CHG']] as const) {
      const on = o.store === what, text = `${name} ${o.left[what]}`, y = cy + 165 + i * 35;
      // The frame shows which one is chosen; a dimmer colour would be lost against the water.
      c.fillStyle = MINT; g.text(text, cx + LINES, y);
      if (on) { c.strokeStyle = MINT; c.lineWidth = 3; const w = c.measureText(text).width + 16; g.box(cx + LINES + 8 - w, y - 15, w, 30); }
    }
    c.textAlign = 'left'; c.fillStyle = MINT; g.text(`HGT ${this.height(s)}`, cx - LINES, cy + 165);
    if (s.onGround) return;
    const view = (p: Vec3): [number, number] | null => { const d = v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z), z = dot(d, fwd); return z < 1 ? null : [cx + dot(d, right) * FOCAL / z, cy - dot(d, up) * FOCAL / z]; };
    const t = target && view(target.pos);
    if (target && (!t || Math.hypot(t[0] - mx, t[1] - my) > R - 10)) {
      const d = v3(target.pos.x - s.pos.x, target.pos.y - s.pos.y, target.pos.z - s.pos.z), a = Math.atan2(-dot(d, up), dot(d, right));
      c.save(); c.translate(...pointer(a)); c.rotate(a); c.fillStyle = AMBER;
      c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, 11); c.lineTo(-8, -11); c.fill(); c.restore();
    }
    if (o.mark) this.cross(c, s, o.mark, target?.source === 'SONAR' && Math.hypot(target.pos.x - o.mark.x, target.pos.z - o.mark.z) < 100, 'MARK');
  }
  /** A cross on the ground or water, tied to the flight path. Red when it covers the target. */
  private cross(c: CanvasRenderingContext2D, s: Flight, at: Vec3, on: boolean | null, word = 'DROP') {
    const [cx, cy] = layout.hud.center, [mx, my] = middleOfGlass(), R = layout.hud.radius, { right, up, fwd } = axes(s.att), d = v3(at.x - s.pos.x, at.y - s.pos.y, at.z - s.pos.z), z = dot(d, fwd);
    if (z < 1) return;
    const px = cx + dot(d, right) * FOCAL / z, py = cy - dot(d, up) * FOCAL / z;
    // Below the display it waits at the lower edge, dashed.
    const low = py > my + R - 24, y = Math.min(py, my + R - 24), x = clamp(px, mx - R + 30, mx + R - 30);
    c.strokeStyle = c.fillStyle = on ? RED : MINT; c.lineWidth = 4; c.setLineDash(low ? [6, 6] : []);
    c.beginPath(); c.moveTo(cx, cy); c.lineTo(x, y - 14); c.moveTo(x - 16, y); c.lineTo(x + 16, y); c.moveTo(x, y - 14); c.lineTo(x, y + 14); c.stroke(); c.setLineDash([]);
    // On the left of the line, wherever it leans: the climb rate on the right is long in a dive, and the warnings are just above.
    if (on) { const down = 102, beside = cx + (x - cx) * clamp(down / Math.max(y - 14 - cy, 1), 0, 1); c.textAlign = 'right'; c.fillText(word, beside - 14, cy + down); }
  }

  /** Height above the ground, rounded so it can be read at a glance. */
  private height(s: Flight) { return Math.max(0, stepped(s.pos.y - groundHeight(s.pos.x, s.pos.z), 5, 10)); }

  /** Where the pilot looks through the helmet sight, or null while it is off: ahead the head-up display is there, and down in the cockpit there is nothing to aim at. */
  sight: Vec3 | null = null;

  /** What the pilot's helmet shows when looking away from the front, after the Targo helmet of the Gripen E: a cross, the heading, the essentials, and where everything is. */
  private helmet(c: CanvasRenderingContext2D, s: Flight, o: CockpitState, gaze: Quat, cy = 540, focal = FOCAL) {
    const cx = 960, R = 330, right = rotate(gaze, v3(1, 0, 0)), up = rotate(gaze, v3(0, 1, 0)), fwd = rotate(gaze, v3(0, 0, -1)), nose = axes(s.att).fwd;
    const see = (d: Vec3) => { const z = dot(d, fwd), x = dot(d, right), y = dot(d, up); return { ahead: z > 0.05 * len(d), x: cx + focal * x / Math.max(z, 1e-3), y: cy - focal * y / Math.max(z, 1e-3), angle: Math.atan2(-y, x) }; };
    /** Mark a direction: a drawing where it is in view, or an arrow at the rim that says which way to turn the head. */
    const mark = (d: Vec3, color: string, name: string, draw: (x: number, y: number) => void, drop = 0) => {
      const p = see(d);
      c.strokeStyle = c.fillStyle = color; c.lineWidth = 4; c.textAlign = 'center';
      if (p.ahead && Math.hypot(p.x - cx, p.y - cy) < R) { draw(p.x, p.y); return; }
      const x = cx + Math.cos(p.angle) * R, y = cy + Math.sin(p.angle) * R;
      c.save(); c.translate(x, y); c.rotate(p.angle); c.beginPath(); c.moveTo(22, 0); c.lineTo(-10, 14); c.lineTo(-10, -14); c.fill(); c.restore();
      // Between the numbers of the head-up display and the rim there is no room for a name, so it goes outside.
      const side = this.likeHud ? 1 : -1;
      if (name) c.fillText(name, x + side * Math.cos(p.angle) * 62, y + side * Math.sin(p.angle) * 32 + drop * Math.abs(Math.cos(p.angle)));
    };
    const to = (p: Vec3) => v3(p.x - s.pos.x, p.y - s.pos.y, p.z - s.pos.z);
    this.sight = fwd;
    if (this.likeHud) this.dials(c, new Upright(c), s, cx, cy, Math.hypot(fwd.x, fwd.z) > 0.2 ? headingOf(fwd) * DEG : null, null);
    else {
      c.font = mono(24); c.textBaseline = 'middle'; c.fillStyle = MINT;
      c.strokeStyle = MINT; c.lineWidth = 3; c.textAlign = 'center';
      const boxed = (text: string, x: number) => { c.strokeRect(x - 78, 192, 156, 38); c.fillText(text, x, 212); };
      boxed(speedText(len(s.vel)), cx - 290);
      boxed(heightText(s.pos.y), cx + 290);
      c.font = mono(20);
      c.fillText(`${s.g.toFixed(1)} G`, cx - 290, 252); c.fillText(`HGT ${this.height(s)}`, cx + 290, 252);
      // The compass heading of where the pilot looks. Straight up or down there is none.
      if (Math.hypot(fwd.x, fwd.z) > 0.2) {
        const h = headingOf(fwd) * DEG;
        for (let n = Math.ceil((h - 24) / 5) * 5; n <= h + 24; n += 5) {
          const x = cx + (n - h) * 9;
          if (n % 10) { c.beginPath(); c.moveTo(x, 90); c.lineTo(x, 100); c.stroke(); } else c.fillText(String((n % 360 + 360) % 360).padStart(3, '0'), x, 96);
        }
        c.beginPath(); c.moveTo(cx - 11, 128); c.lineTo(cx, 114); c.lineTo(cx + 11, 128); c.stroke();
      }
    }
    // The cross. With the target on it, the marks of the target take its place, or nobody could see the aircraft.
    const on = o.fix && see(to(o.fix.pos));
    if (!on?.ahead || Math.hypot(on.x - cx, on.y - cy) > 40) {
      c.lineWidth = 4; c.beginPath();
      for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(cx + x * 7, cy + y * 7); c.lineTo(cx + x * 22, cy + y * 22); }
      c.stroke();
    }
    if (this.likeHud) this.stock(c, s, o, cx, cy);
    else {
      const items = [...(o.eyes ? ['EYES'] : []), ...(o.arms ? [this.held ? 'WPN OFF' : `GUN ${o.arms.rounds}`, o.arms.away ? 'NO WEAPON' : `${o.arms.seeker.label} ${o.arms.missiles}`] : []), ...(o.sea ? [`BUOY ${o.sea.left.buoy}`, `CHG ${o.sea.left.charge}`] : []), ...(o.fight ? [`FLR+CHF ${o.fight.flares}`, ...(o.fight.jam ? [jamText(o.fight.jam)] : [])] : []), ...(o.fight?.damage.headline ? [o.fight.damage.headline.text] : [])];
      c.fillText(items.join('   '), cx, 160);
    }
    // The real horizon, broken in the middle
    const flat = Math.hypot(fwd.x, fwd.z);
    if (flat > 0.15) {
      const e = (a: number) => see(v3((fwd.x * Math.cos(a) - fwd.z * Math.sin(a)) / flat, 0, (fwd.z * Math.cos(a) + fwd.x * Math.sin(a)) / flat));
      // Between the numbers of the head-up display only a short one fits, and not across the heading.
      const [out, gap] = this.likeHud ? [Math.atan(180 / focal), Math.atan(34 / focal)] : [0.32, 0.12], [a, b, d, g] = [-out, -gap, gap, out].map(e);
      c.save();
      if (this.likeHud) { c.beginPath(); c.arc(cx, cy + DIAL.down, DIAL.r - 18, 0, 7); c.clip(); c.beginPath(); c.rect(cx - PITCH, cy - R, PITCH * 2, R * 2); c.rect(cx - 190, cy - 16, 380, 104); c.clip(); }
      c.strokeStyle = MINT; c.lineWidth = 3; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.moveTo(d.x, d.y); c.lineTo(g.x, g.y); c.stroke();
      c.restore();
    }
    mark(nose, MINT, 'NOSE', (x, y) => { c.beginPath(); c.arc(x, y, 13, 0, 7); c.moveTo(x - 30, y); c.lineTo(x - 13, y); c.moveTo(x + 13, y); c.lineTo(x + 30, y); c.stroke(); });
    const mine = this.found;
    if (mine) { const d = to(mine.pos), text = `${called(mine)} ${(len(d) / 1000).toFixed(1)} KM`, about = aboutAlly(mine); mark(d, MINT, text, (x, y) => { c.beginPath(); c.arc(x, y, 21, 0, 7); c.stroke(); c.fillText(text, x, y - 36); c.fillText(about, x, y - 62); }, -40); }
    if (o.fix) {
      const d = to(o.fix.pos), range = `${o.fix.source === 'IR' ? '~' : ''}${(len(d) / 1000).toFixed(o.fix.source === 'IR' ? 0 : 1)} KM`;
      const old = o.fix.mark, words = old ? `${o.fix.name} ~${(len(d) / 1000).toFixed(0)} KM  ${ago(old)}` : '';
      if (old) mark(d, AMBER, words, (x, y) => { c.setLineDash([8, 7]); c.beginPath(); c.arc(x, y, 30, 0, 7); c.stroke(); c.setLineDash([]); c.fillText(words, x, y + 50); });
      else mark(d, AMBER, range, (x, y) => { const k = Math.max(20, Math.min(70, 24 * focal / len(d))); c.beginPath(); for (const i of [-1, 1]) { c.moveTo(x + i * k * 0.5, y - k * 0.8); c.lineTo(x + i * k, y); c.lineTo(x + i * k * 0.5, y + k * 0.8); } c.stroke(); c.fillText(range, x, y + k * 0.8 + (this.likeHud ? 52 : 44)); });
    }
    if (o.under) { const p = see(to(o.under)); if (p.ahead) { c.strokeStyle = YELLOW; c.lineWidth = 3; c.setLineDash([5, 7]); c.beginPath(); c.arc(p.x, p.y, 34, 0, 7); c.stroke(); c.setLineDash([]); } }
    this.seeker(c, s, o, see, cx, cy);
    const f = o.fight;
    if (f?.threats.length) { if (Math.floor(s.time * 8) % 2 === 0) f.threats.slice(0, 2).forEach((t, i) => mark(to(t.pos), RED, i ? '' : 'MISSILE', (x, y) => { const k = i ? 11 : 18; c.strokeRect(x - k, y - k, k * 2, k * 2); if (!i) c.fillText('MISSILE', x, y - 34); })); }
    else if (f?.watched) { const word = watchWord(f.watched, f.aimed); mark(to(f.watched.pos), AMBER, word, (x, y) => { c.strokeRect(x - 14, y - 14, 28, 28); c.fillRect(x - 14, y + 14 - 28 * f.aimed, 28, 28 * f.aimed); c.fillText(word, x, y - 28); }, 26); }
  }

  /** Weapons, flares and damage in the places where the head-up display has them. */
  private stock(c: CanvasRenderingContext2D, s: Flight, o: CockpitState, cx: number, cy: number) {
    const put = (left: boolean, row: number, text: string, hue = MINT) => { c.textAlign = left ? 'left' : 'right'; c.fillStyle = hue; c.fillText(text, left ? cx - LINES : cx + LINES, cy + 165 + row * 35); };
    const { arms, sea, fight } = o, hurt = fight?.damage.headline;
    c.font = mono(20);
    if (arms) { put(true, 0, this.held ? 'WPN OFF' : `GUN ${arms.rounds}`, this.held ? AMBER : MINT); put(false, 0, arms.away ? 'NO WEAPON' : `${arms.seeker.label} ${arms.missiles}`); }
    if (sea) { put(false, 0, `BUOY ${sea.left.buoy}`); put(false, 1, `CHG ${sea.left.charge}`); put(true, 0, `HGT ${this.height(s)}`); }
    if (fight) {
      put(false, 1, `FLR+CHF ${fight.flares}`, fight.flares ? MINT : AMBER);
      if (fight.jam) put(false, 2, jamText(fight.jam), jamHue(fight.jam));
      if (hurt) put(true, 1, hurt.text, hurt.bad ? RED : AMBER);
      if (fight.low) put(true, 2, `HGT ${this.height(s)}`);
    }
    if (o.eyes) { c.textAlign = 'center'; c.fillStyle = MINT; c.fillText('EYES', cx, cy + 165); }
  }

  /**
   * How far the seeker has got, and in a word whether it is ready. The helmet's own mark is a yellow diamond that goes from the cross to the target;
   * like the head-up display it is a ring that closes around the target and turns red.
   */
  private seeker(c: CanvasRenderingContext2D, s: Flight, o: CockpitState, see: (d: Vec3) => { ahead: boolean; x: number; y: number }, cx: number, cy: number) {
    const { arms, aim } = o;
    if (!arms || !aim || arms.away || s.onGround || o.fix?.mark || !o.fix) return;
    const p = see(v3(aim.pos.x - s.pos.x, aim.pos.y - s.pos.y, aim.pos.z - s.pos.z));
    if (!p.ahead || Math.hypot(p.x - cx, p.y - cy) > 330) return;
    const word = arms.status(s, aim, o.selected ?? -1), k = arms.lock, x = cx + (p.x - cx) * k, y = cy + (p.y - cy) * k, z = 42;
    const hue = word === 'LOCK' || word === 'DROP' ? RED : AMBER;
    if (k > 0 && this.likeHud) { c.strokeStyle = hue; c.lineWidth = 5; c.beginPath(); c.arc(p.x, p.y, 46, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); c.stroke(); }
    else if (k > 0) { c.strokeStyle = YELLOW; c.lineWidth = 4; c.setLineDash(arms.locked ? [] : [9, 7]); c.beginPath(); c.moveTo(x, y - z); c.lineTo(x + z, y); c.lineTo(x, y + z); c.lineTo(x - z, y); c.closePath(); c.stroke(); c.setLineDash([]); }
    c.textAlign = 'center'; c.fillStyle = hue; c.fillText(shotWord(arms.seeker.label, word), p.x, !this.likeHud && p.y < 340 ? p.y + 86 : p.y - 62); // Near the top the readings are in the way.
  }

  /** Flares and chaff left, the jammer, damage once there is some, an amber arrowhead towards a radar that fills until it fires, and red ones towards missiles. */
  private fight(c: CanvasRenderingContext2D, s: Flight, o: NonNullable<CockpitState['fight']>) {
    const [cx, cy] = layout.hud.center, g = new Etched(c);
    c.font = mono(20); c.textAlign = 'right'; c.fillStyle = o.flares ? MINT : AMBER; g.text(`FLR+CHF ${o.flares}`, cx + LINES, cy + 200);
    if (o.jam) { c.fillStyle = jamHue(o.jam); g.text(jamText(o.jam), cx + LINES, cy + 235); }
    const hurt = o.damage.headline;
    if (hurt) { c.textAlign = 'left'; c.fillStyle = hurt.bad ? RED : AMBER; g.text(hurt.text, cx - LINES, cy + 200); }
    if (o.low) { c.textAlign = 'left'; c.fillStyle = MINT; g.text(`HGT ${this.height(s)}`, cx - LINES, cy + 235); }
    // Large, in the middle, and it does not wait for the missile warning.
    if (o.damage.fire !== null && Math.floor(s.time * 4) % 2 === 0) { c.save(); c.font = mono(26); c.fillStyle = RED; c.textAlign = 'center'; g.text('ENGINE FIRE', cx, cy - 62); c.restore(); }
    // One warning at a time: a missile matters more than the radar behind it.
    const arrow = (around: number, size: number, draw: () => void) => {
      const a = around - Math.PI / 2;
      c.save(); c.translate(...pointer(a)); c.rotate(a); c.scale(size, size); draw(); c.restore();
      return a;
    };
    const head = () => { c.beginPath(); c.moveTo(30, 0); c.lineTo(-14, 20); c.lineTo(-14, -20); c.closePath(); };
    if (o.watched && !o.threats.length) {
      c.strokeStyle = c.fillStyle = AMBER; c.lineWidth = 4; c.textAlign = 'center'; g.text(watchWord(o.watched, o.aimed), cx, cy + (o.watched.air ? 120 : 62));
      arrow(o.watched.around, 1.15, () => {
        // Filled from the tail: when it is full, the missile comes.
        const k = clamp(o.aimed, 0, 1), w = 20 * (1 - k), x = -14 + 44 * k;
        c.beginPath(); c.moveTo(-14, -20); c.lineTo(x, -w); c.lineTo(x, w); c.lineTo(-14, 20); c.fill();
        head(); c.stroke();
      });
    }
    if (!o.threats.length || Math.floor(s.time * 8) % 2) return;
    const [first, other] = o.threats;
    c.fillStyle = RED; c.textAlign = 'center'; g.text(`MISSILE ${(first.range / 1000).toFixed(1)}`, cx, cy + 62);
    if (other) arrow(other.around, 0.6, () => { head(); c.fill(); });
    const a = arrow(first.around, 1, () => { head(); c.fill(); });
    if (first.level) { const [x, y] = pointer(a); c.fillText(first.level.toUpperCase(), x, y + 42); }
  }

  /** Things that move are arrows; things on the ground are squares. */
  private blip(c: CanvasRenderingContext2D, x: number, y: number, f: { vel: Vec3 }, color: string, size = 1, turn = 0, hollow = false) {
    if (len(f.vel) > 1) { this.arrow(c, x, y, Math.atan2(f.vel.x, -f.vel.z) - turn, color, size, hollow); return; }
    c.strokeStyle = '#0b1a18'; c.lineWidth = 4; c.strokeRect(x - 8 * size, y - 8 * size, 16 * size, 16 * size); c.fillStyle = color; c.fillRect(x - 8 * size, y - 8 * size, 16 * size, 16 * size);
  }
  /** Hollow for what somebody reported a few seconds ago. */
  private arrow(c: CanvasRenderingContext2D, x: number, y: number, angle: number, color: string, size = 1, hollow = false) {
    c.save(); c.translate(x, y); c.rotate(angle); c.scale(size, size); c.fillStyle = color;
    c.beginPath(); c.moveTo(0, -14); c.lineTo(9, 9); c.lineTo(-9, 9); c.closePath(); c.strokeStyle = '#0b1a18'; c.lineWidth = hollow ? 6 : 4; c.stroke();
    if (hollow) { c.strokeStyle = color; c.lineWidth = 3; c.stroke(); } else c.fill();
    c.restore();
  }

  /** Side-on slice of the ground ahead. Height and distance share one scale, so slopes, the jet's nose and the dashed flight path have their real angles. */
  private profileZone(c: CanvasRenderingContext2D, s: Flight, p: Pane, heading: number) {
    const { x: x0, w } = p, left = x0 + 40, wide = w - 40, base = p.y + p.h - 24, tall = base - p.y - 50;
    const range = lookAhead(s.pos.y, wide / tall), hx = Math.sin(heading), hz = -Math.cos(heading);
    // The safe height looks further than the picture, so a mountain beyond it is no surprise.
    const reach = Math.max(range, SAFE_REACH), safe = safeHeight(s.pos, heading, reach);
    const y = (h: number) => base - h / range * wide;
    c.fillStyle = '#173a4d'; c.fillRect(x0, p.y, w, p.h);
    c.beginPath(); c.moveTo(x0, base + 60);
    for (let i = 0; i <= 60; i++) {
      const x = x0 + w * i / 60, d = (x - left) / wide * range; // A little of the ground behind the jet as well.
      c.lineTo(x, y(groundHeight(s.pos.x + hx * d, s.pos.z + hz * d)));
    }
    c.lineTo(x0 + w, base + 60); c.closePath(); c.fillStyle = '#2f6b52'; c.fill(); c.strokeStyle = MINT; c.lineWidth = 4; c.stroke();
    const jy = y(s.pos.y), { fwd } = axes(s.att);
    c.lineWidth = 3; c.strokeStyle = DIM; c.beginPath(); c.moveTo(left, y(safe)); c.lineTo(x0 + w, y(safe)); c.stroke();
    c.font = mono(15); c.textAlign = 'right'; c.fillStyle = MINT; c.fillText(`${Math.round(reach / 1000)} KM`, x0 + w - 12, y(safe) - 11);
    const path = Math.atan2(s.vel.y, Math.max(Math.hypot(s.vel.x, s.vel.z), 1)), nose = Math.atan2(fwd.y, Math.hypot(fwd.x, fwd.z));
    c.lineWidth = 4; c.strokeStyle = AMBER; c.setLineDash([10, 8]); c.beginPath(); c.moveTo(left, jy);
    c.lineTo(left + Math.cos(path) * w * 2, jy - Math.sin(path) * w * 2); c.stroke(); c.setLineDash([]);
    c.save(); c.translate(left, jy); c.rotate(-nose);
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(16, 0); c.lineTo(-12, -9); c.lineTo(-12, 9); c.fill(); c.restore();
    const ty = p.y + TITLE;
    c.fillStyle = GLASS; c.fillRect(x0, p.y, w, TITLE + 14);
    c.font = mono(20); c.textAlign = 'left'; c.fillStyle = MINT; c.fillText(`AHEAD ${Math.round(range / 1000)} KM`, x0 + 12, ty);
    c.textAlign = 'right'; c.fillStyle = s.pos.y < safe ? AMBER : MINT;
    c.fillText(`SAFE ${stepped(safe, 50, 100, Math.ceil)}`, x0 + w - 12, ty);
  }

  /**
   * Only the way to go: a compass turned with the jet, an amber arrow to where you steer with the turn that is left, how far it is and how
   * long it takes. Speed, height and wheels are on the head-up display and the lamps, and those of a target are on the radar page.
   */
  private navZone(c: CanvasRenderingContext2D, s: Flight, p: Pane, nav: ReturnType<typeof steer>, land: Approach | null, throttle: number, heading: number) {
    const { x: x0, w } = p, k = Math.min(w / 300, p.h / 200), head = 34 * k, side = 46 * k;
    // On the way to the runway the arrow belongs to the taxiway, not to the target.
    // On the approach the numbers belong to the runway, whatever is selected.
    const t = this.leaving || land ? null : this.contact, warm = t?.source === 'IR', to = this.rolling ?? waypoints()[land ? 0 : this.waypoint];
    const word = land ? 'ILS' : t ? t.mark ? t.mark.live ? 'HEARD' : 'MEMORY' : sourceWord(t, s) : 'STEER', name = land ? `RWY ${land.sign}` : t ? t.name : this.led ? 'TOWER' : to.name;
    c.font = mono(20 * k); c.textAlign = 'left'; c.fillStyle = DIM; c.fillText(word, x0 + 12 * k, p.y + 20 * k);
    const after = 12 * k + c.measureText(`${word} `).width;
    c.fillStyle = AMBER; c.fillText(name, x0 + after, p.y + 20 * k, w - after - 10 * k);

    const space = w - side - 104 * k, r = Math.min(space - 16 * k, p.h - head - 16 * k) / 2, cx = x0 + 10 * k + (space - 10 * k) / 2, cy = p.y + head + (p.h - head) / 2 - 2 * k;
    const on = (deg: number, out: number): [number, number] => { const a = deg / DEG; return [cx + Math.sin(a) * r * out, cy - Math.cos(a) * r * out]; };
    const line = (deg: number, from: number, until: number) => { c.beginPath(); c.moveTo(...on(deg, from)); c.lineTo(...on(deg, until)); c.stroke(); };
    c.strokeStyle = DIM; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    c.font = mono(16 * k); c.textAlign = 'center';
    for (let h = 0; h < 360; h += 30) {
      const at = h - heading * DEG;
      if (h % 90) { line(at, 0.89, 1); continue; }
      c.fillStyle = h ? MINT : '#fff'; c.fillText('NESW'[h / 90], ...on(at, 0.82));
    }
    // The runway as a line across the compass. It lies beside the jet until you are in line with it.
    if (land) {
      const a = (land.runway - heading * DEG) / DEG, { localizer, lined } = needles(land);
      c.save(); c.translate(cx, cy); c.rotate(a); c.strokeStyle = lined ? MINT : AMBER; c.lineWidth = 5 * k;
      c.beginPath(); c.moveTo(localizer * r * 0.5, -r * 0.6); c.lineTo(localizer * r * 0.5, r * 0.6); c.stroke(); c.restore();
    }
    // The way home stays in view while you steer elsewhere.
    if (!s.onGround && !land && (t || this.waypoint !== 0)) {
      const home = waypoints()[0], [x, y] = on(steer(s.pos, heading, home).turn, 0.47);
      c.fillStyle = MINT; c.font = mono(15 * k); c.fillText('H', x, y); c.strokeStyle = MINT; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 9 * k, 0, 7); c.stroke();
    }
    // How far to turn, and which way round.
    const turn = nav.turn / DEG;
    c.strokeStyle = AMBER; c.lineWidth = 5 * k; c.beginPath(); c.arc(cx, cy, r, -Math.PI / 2, turn - Math.PI / 2, turn < 0); c.stroke();
    c.save(); c.translate(cx, cy); c.rotate(turn); c.fillStyle = AMBER;
    c.beginPath(); c.moveTo(0, -r * 1.06); c.lineTo(r * 0.19, -r * 0.7); c.lineTo(-r * 0.19, -r * 0.7); c.closePath(); c.fill(); c.restore();
    this.arrow(c, cx, cy, 0, '#fff', k);

    // Heat alone and a memory give only a rough distance. On the approach it counts down to where the wheels should touch, like the head-up display.
    const away = land ? land.distance : t ? Math.hypot(nav.distance, t.pos.y - s.pos.y) : nav.distance, rough = warm || !!t?.mark, [far, unit] = farText(away, warm);
    const tx = x0 + w - side - 6 * k, wide = 88 * k;
    c.textAlign = 'right'; c.fillStyle = AMBER; c.font = mono(30 * k); c.fillText(`${rough ? '~' : ''}${far}`, tx, p.y + head + 24 * k, wide);
    c.fillStyle = DIM; c.font = mono(15 * k); c.fillText(unit, tx, p.y + head + 46 * k);
    c.fillStyle = AMBER; c.font = mono(22 * k); c.fillText(`${String(Math.round(nav.bearing) % 360).padStart(3, '0')}°`, tx, p.y + head + 78 * k, wide);
    c.font = mono(22 * k); c.fillStyle = MINT;
    if (t?.mark && !t.mark.live) { c.fillStyle = AMBER; c.fillText(ago(t.mark).replace(' AGO', ''), tx, p.y + head + 116 * k, wide); }
    else {
      // To a place: at this speed, once you have turned towards it. To something that moves: as fast as you come nearer now.
      const d = { x: Math.sin(nav.bearing / DEG), z: -Math.cos(nav.bearing / DEG) }, moves = t && len(t.vel) > 1;
      // The tower's heading does not lead straight to the field, and heat does not tell how fast a target is.
      c.fillText(this.led || warm ? '--' : timeText(away, moves ? (s.vel.x - t.vel.x) * d.x + (s.vel.z - t.vel.z) * d.z : len(s.vel)), tx, p.y + head + 116 * k, wide);
    }
    c.fillStyle = DIM; c.font = mono(15 * k); c.fillText(t?.mark && !t.mark.live ? 'AGO' : 'TIME', tx, p.y + head + 138 * k);

    // The engine's power, and a white line where the throttle stands.
    const px = x0 + w - side / 2 - 11 * k, py = p.y + head + 4 * k, tall = p.h - head - 34 * k;
    c.fillStyle = '#17342d'; c.fillRect(px, py, 18 * k, tall);
    c.fillStyle = s.burning ? AMBER : MINT; c.fillRect(px, py + tall * (1 - s.power), 18 * k, tall * s.power);
    c.fillStyle = '#fff'; c.fillRect(px - 6 * k, py + tall * (1 - throttle) - 2, 30 * k, 4);
    c.textAlign = 'center'; c.font = mono(16 * k); c.fillStyle = s.burning || !running(s) ? AMBER : MINT; c.fillText(powerWord(s, throttle), px + 9 * k, p.y + p.h - 15 * k, side - 4 * k);
  }

  /** The crossed needles on the approach, in the window of the target camera. */
  private ils(c: CanvasRenderingContext2D, p: Pane, land: Approach) {
    const cx = p.x + p.w / 2, cy = p.y + p.h / 2, r = Math.min(p.w, p.h) / 2 - 16, { localizer, glideslope, lined, sloped } = needles(land), x = cx + localizer * (r - 14), y = cy - glideslope * (r - 14);
    c.font = mono(18); c.textAlign = 'left'; c.fillStyle = DIM; c.fillText('ILS', p.x + 10, p.y + 17);
    c.strokeStyle = DIM; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    for (const i of [-1, -0.5, 0.5, 1]) for (const [a, b] of [[i, 0], [0, i]]) { c.beginPath(); c.arc(cx + a * (r - 14), cy + b * (r - 14), 3, 0, 7); c.fill(); }
    c.lineWidth = 4;
    c.strokeStyle = lined ? MINT : AMBER; c.beginPath(); c.moveTo(x, cy - r + 10); c.lineTo(x, cy + r - 10); c.stroke();
    c.strokeStyle = sloped ? MINT : AMBER; c.beginPath(); c.moveTo(cx - r + 10, y); c.lineTo(cx + r - 10, y); c.stroke();
    c.fillStyle = '#fff'; c.fillRect(cx - 4, cy - 4, 8, 8);
  }

  /** Stands for the camera's picture while you arrange the display: a target with the weapon locked on. */
  private sample(c: CanvasRenderingContext2D, { x, y, w, h }: Pane) {
    const cx = x + w / 2, cy = y + h / 2, k = Math.min(w, h * 1.4) / 26, kx = w * 0.26, ky = h * 0.3, n = 16;
    c.fillStyle = '#4c5553'; c.fillRect(x, y, w, h);
    // A fighter from behind: wings, body, two fins and two hot engines.
    c.save(); c.translate(cx, cy); c.scale(k, k); c.fillStyle = '#a9b3af';
    c.beginPath(); c.moveTo(-7, 0.5); c.lineTo(-1.8, -0.5); c.lineTo(-2.3, -3.4); c.lineTo(-1.9, -3.4); c.lineTo(-1, -0.9); c.lineTo(1, -0.9); c.lineTo(1.9, -3.4); c.lineTo(2.3, -3.4); c.lineTo(1.8, -0.5); c.lineTo(7, 0.5); c.lineTo(1.8, 0.9); c.lineTo(-1.8, 0.9); c.closePath(); c.fill();
    c.fillStyle = '#fff'; for (const i of [-1, 1]) { c.beginPath(); c.arc(i * 1.1, 0.2, 0.75, 0, 7); c.fill(); }
    c.restore();
    c.strokeStyle = AMBER; c.lineWidth = 5; c.beginPath();
    for (const i of [-1, 1]) for (const j of [-1, 1]) { c.moveTo(cx + i * (kx - n), cy + j * ky); c.lineTo(cx + i * kx, cy + j * ky); c.lineTo(cx + i * kx, cy + j * (ky - n)); }
    c.stroke();
    c.font = mono(18); c.textAlign = 'left'; c.fillStyle = MINT; c.fillText('EXAMPLE', x + 10, y + 17); c.textAlign = 'right'; c.fillStyle = AMBER; c.fillText('LOCK', x + w - 10, y + 17);
  }

  /** Where the camera's picture would be, while there is none: take the camera into your own hands. */
  private cameraButton(c: CanvasRenderingContext2D, { x, y, w }: Pane) {
    const bw = 104, bh = 34, left = x + w - bw, top = y; // Below it the map has its scale.
    c.fillStyle = '#0b1a18d0'; c.fillRect(left, top, bw, bh); c.strokeStyle = DIM; c.lineWidth = 2; c.strokeRect(left, top, bw, bh);
    c.font = mono(18); c.textAlign = 'center'; c.fillStyle = MINT; c.fillText('CAMERA', left + bw / 2, top + bh / 2 + 1);
    this.taker = { x: left - 10, y: top - 5, w: bw + 20, h: bh + 20 };
  }
  /** The word that says which picture it is, and changes it. */
  private lensWord(c: CanvasRenderingContext2D, heat: boolean, { x, y, h }: Pane) {
    const word = heat ? 'HEAT' : 'COLOUR', wide = c.measureText(word).width + 12;
    c.textAlign = 'left'; c.fillStyle = '#0b1a18b0'; c.fillRect(x + 2, y + h - 28, wide, 26); c.fillStyle = MINT; c.fillText(word, x + 8, y + h - 14);
    // A finger needs more room than the word takes.
    this.kind = { x, y: y + h - 48, w: wide + 24, h: 48 };
  }
  /** In your own hands, the camera can be put away with a tap. */
  private closeWord(c: CanvasRenderingContext2D, { x, y, h }: Pane) {
    const wide = c.measureText('CLOSE').width + 12;
    c.textAlign = 'left'; c.fillStyle = '#0b1a18b0'; c.fillRect(x + 2, y + h - 76, wide, 26); c.fillStyle = MINT; c.fillText('CLOSE', x + 8, y + h - 62);
    this.taker = { x, y: y + h - 94, w: wide + 24, h: 45 };
  }
  /** Opens the panel for the target camera and draws its marks. Without a picture it says why, and which way to turn. */
  private camera(c: CanvasRenderingContext2D, lens: NonNullable<CockpitState['lens']>, { x, y, w, h }: Pane, turn: number) {
    const cx = x + w / 2, cy = y + h / 2, small = Math.min(1, h / 196);
    c.font = mono(18); c.textAlign = 'left';
    if (lens.blind) {
      c.fillStyle = DIM; c.fillText('CAMERA', x + 10, y + 17);
      c.textAlign = 'right'; c.fillStyle = AMBER; c.fillText(lens.blind, x + w - 10, y + 17);
      this.lensWord(c, lens.heat, { x, y, w, h }); if (lens.search) this.closeWord(c, { x, y, w, h });
      c.strokeStyle = DIM; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, 58 * small, 0, 7); c.stroke();
      c.save(); c.translate(cx, cy); c.rotate(turn / DEG); c.scale(small, small); c.beginPath(); c.moveTo(0, -50); c.lineTo(12, 14); c.lineTo(0, 7); c.lineTo(-12, 14); c.fill(); c.restore();
    } else {
      c.clearRect(x, y, w, h);
      this.picture = { x, y, w, h };
      const label = (text: string, at: number, color: string) => { c.fillStyle = '#0b1a18b0'; const wide = c.measureText(text).width + 12, left = at < 0 ? x + 2 : x + w - wide - 2; c.fillRect(left, y + 2, wide, 26); c.textAlign = 'left'; c.fillStyle = color; c.fillText(text, left + 6, y + 16); };
      label(`${Math.max(1, Math.round(w / 2 / Math.tan(lens.wide / 2) / FOCAL))}X`, -1, MINT);
      this.lensWord(c, lens.heat, { x, y, w, h });
      if (lens.late) label('LAST TARGET', 1, AMBER);
      else if (lens.search) this.seeking(c, lens.search, lens.check ?? null, { x, y, w, h });
      else {
        // Four corners close in while the weapon locks on, then turn amber.
        const locked = this.lock >= 1, kx = w * (0.36 - 0.1 * this.lock), ky = h * (0.36 - 0.06 * this.lock), n = 16;
        c.strokeStyle = locked ? AMBER : MINT; c.lineWidth = locked ? 5 : 3; c.beginPath();
        for (const i of [-1, 1]) for (const j of [-1, 1]) { c.moveTo(cx + i * (kx - n), cy + j * ky); c.lineTo(cx + i * kx, cy + j * ky); c.lineTo(cx + i * kx, cy + j * (ky - n)); }
        c.stroke();
        if (locked) label(this.unknown ? 'UNKNOWN' : 'LOCK', 1, AMBER);
        if (lens.check) {
          // At the lower right: what it is, or how long the camera still has to rest on it.
          const { share, closer, word } = lens.check, text = word !== 'CHECK' ? word : closer > 0 ? `${(closer / 1000).toFixed(1)} KM CLOSER` : 'CHECK', wide = Math.max(c.measureText(text).width + 12, 74), left = x + w - wide - 2, hue = word === 'FULL' ? AMBER : MINT;
          c.fillStyle = '#0b1a18b0'; c.fillRect(left, y + h - 28, wide, 26);
          if (word === 'CHECK' && !closer) { c.fillStyle = `${MINT}59`; c.fillRect(left, y + h - 28, wide * share, 26); }
          c.textAlign = 'left'; c.fillStyle = hue; c.fillText(text, left + 6, y + h - 14);
        }
      }
    }
  }

  /** The marks over the picture while you search: a cross with a gap, the distance, and what you have marked. */
  private seeking(c: CanvasRenderingContext2D, o: NonNullable<NonNullable<CockpitState['lens']>['search']>, check: Check | null, { x, y, w, h }: Pane) {
    const cx = x + w / 2, cy = y + h / 2, small = w < 420;
    this.closeWord(c, { x, y, w, h });
    const tag = (text: string, left: number, top: number, hue: string) => { const wide = c.measureText(text).width + 12; c.fillStyle = '#0b1a18b0'; c.fillRect(left, top, wide, 26); c.textAlign = 'left'; c.fillStyle = hue; c.fillText(text, left + 6, top + 14); return wide; };
    c.strokeStyle = MINT; c.lineWidth = 2.5; c.beginPath();
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(cx + a * 16, cy + b * 16); c.lineTo(cx + a * 62, cy + b * 62); }
    c.stroke();
    const far = said(`${(o.range / 1000).toFixed(1)} km`).toUpperCase();
    tag(far, x + w - c.measureText(far).width - 14, y + 2, MINT);
    if (!o.moving && !small) tag('CAMERA HOLDS: YOU FLY', cx - 130, y + 2, AMBER);
    for (const p of this.camps) {
      const at = o.place(p.pos, w / h);
      if (!at) continue;
      const px = cx + at[0] * w / 2, py = cy - at[1] * h / 2, hue = p.over ? '#9aa39a' : p.name.endsWith('?') ? AMBER : RED;
      c.strokeStyle = hue; c.lineWidth = 2.5; c.strokeRect(px - 30, py - 24, 60, 48);
      // Below the frame, where there is room for it.
      if (py + 54 < y + h - 30) { c.font = mono(16); tag(p.name, px - c.measureText(p.name).width / 2 - 6, py + 28, hue); c.font = mono(18); }
    }
    if (check) {
      const { share, closer, word } = check, text = word === 'CHECK' && closer > 0 ? said(`${(closer / 1000).toFixed(1)} km closer`).toUpperCase() : word, wide = Math.max(c.measureText(text).width + 12, 90), left = small ? x + w - wide - 2 : cx - wide / 2, top = y + h - 30;
      c.fillStyle = '#0b1a18b0'; c.fillRect(left, top, wide, 26);
      if (word === 'CHECK' && !closer) { c.fillStyle = `${MINT}59`; c.fillRect(left, top, wide * share, 26); }
      c.textAlign = 'left'; c.fillStyle = ['TREES IN THE WAY', 'POST', 'FULL', 'LAUNCHER'].includes(word) ? AMBER : MINT; c.fillText(text, left + 6, top + 14);
    }
  }

  /** The names below the covered buttons in the painted cockpit, a little larger than in the painting so that large pixels can show them. */
  private names(c: CanvasRenderingContext2D, w: Switches) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 19px Helvetica, Arial, sans-serif';
    for (const [k, [x, y, wide, high]] of Object.entries(layout.names ?? {}) as [Switch, [number, number, number, number]][]) {
      const cx = x + wide / 2, cy = y + high / 2, color = lit(k, w), half = Math.max(wide / 2, 36);
      c.fillStyle = '#0d1012'; c.fillRect(cx - half, cy - 9, half * 2, 18);
      c.fillStyle = `#${(color ?? 0x8d9994).toString(16).padStart(6, '0')}`; c.globalAlpha = color === null ? 1 - this.dark * 0.5 : 1;
      c.fillText(BUTTONS[k].name, cx, cy + 1, half * 2 - 4); c.globalAlpha = 1;
    }
    c.restore();
  }

  private overlay(s: Flight, w: Warnings, fire: boolean, room: Room | null = null) {
    const c = room?.lamps.c ?? this.front, l = layout.warningLamps, spots = lampPositions(l);
    const blink = Math.floor(s.time * 4) % 2 === 0;
    const lit = [w.stall && blink, w.terrain && blink, w.gear && blink, fire && blink], gear = this.gearKey = gearLamp(s, this.gearKey);
    // The GEAR key has a colour of its own. Only with the wheels in does it blink red as a warning, like the others.
    const powered = waking(s.awake).lamps >= 1, hues: string[] = lit.map(on => on && powered ? RED : '');
    if (gear !== 'dark' && powered) hues[2] = gear === 'green' ? '#4fc08a' : gear === 'red' ? RED : blink ? AMBER : '';
    if (room) {
      const key = hues.join();
      if (key === room.lampsLit) return;
      room.lampsLit = key; room.lamps.map.needsUpdate = true;
      c.fillStyle = '#0d1012'; c.fillRect(room.lamps.x, room.lamps.y, room.lamps.w, room.lamps.h);
    }
    c.font = mono(20); c.textAlign = 'center'; c.textBaseline = 'middle';
    LAMPS.forEach((name, i) => {
      const [x, y] = spots[i], img = this.art.get(`lamp-${i + 1}`);
      if (hues[i] === RED && img) { c.drawImage(img, x, y, l.w, l.h); return; }
      if (hues[i]) { c.fillStyle = hues[i]; c.fillRect(x, y, l.w, l.h); }
      else if (layout.painted?.lampNames) return;
      // Tall letters, and nearly dark until there is something to say
      c.save(); c.translate(x + l.w / 2, y + l.h / 2 + 1); c.scale(1, 1.3);
      c.fillStyle = hues[i] ? '#1a1205' : '#456e5c'; c.fillText(name, 0, 0); c.restore();
    });
    const values: Record<string, [string, number]> = { fuel: ['FUEL', s.fuel / TANK.full], heat: ['TEMP', s.heat] };
    for (const d of layout.dials) {
      const [x, y] = d.center, [name, value] = values[d.id], r = d.radius;
      c.strokeStyle = '#c9c3b2'; c.lineWidth = 4;
      if (!layout.painted?.dialMarks) for (let i = 0; i <= 8; i++) {
        const a = (d.minAngle + (d.maxAngle - d.minAngle) * i / 8 - 90) / DEG, from = i % 4 ? r - 16 : r - 24;
        c.beginPath(); c.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from); c.lineTo(x + Math.cos(a) * (r - 6), y + Math.sin(a) * (r - 6)); c.stroke();
      }
      if (!layout.painted?.dialMarks) { c.fillStyle = '#c9c3b2'; c.fillText(name, x, y + 46); }
      const a = (d.minAngle + (d.maxAngle - d.minAngle) * clamp(value, 0, 1)) / DEG;
      c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = AMBER;
      const needle = this.art.get(`needle-${d.id}`);
      if (needle) { c.drawImage(needle, -100, -100, 200, 200); c.restore(); continue; }
      c.beginPath(); c.moveTo(-5, 12); c.lineTo(-2, -r + 18); c.lineTo(2, -r + 18); c.lineTo(5, 12); c.fill();
      c.beginPath(); c.arc(0, 0, 10, 0, 7); c.fill(); c.restore();
    }
  }
}

const scaleTo = (v: Vec3) => { const k = 1 / (len(v) || 1); return v3(v.x * k, v.y * k, v.z * k); };

/** Main rivers and lakes on a map drawn in metres. `pixel` is the size of one pixel. */
export function drawWaters(c: CanvasRenderingContext2D, w: Waters, pixel: number) {
  c.fillStyle = c.strokeStyle = '#3f86a6'; c.lineWidth = 2.5 * pixel; c.lineJoin = 'round';
  // Nothing past the edge of the surveyed square.
  c.save(); c.beginPath(); c.rect(-MAP_KM * 500, -MAP_KM * 500, MAP_KM * 1000, MAP_KM * 1000); c.clip();
  c.fill(w.paths.lakes, 'evenodd'); c.stroke(w.paths.rivers); c.restore();
}
/** `bright` is for the cockpit, where the map lies under windows and symbols and should look like a chart in daylight. */
export function drawMap(bright = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = MAP_PX;
  const c = canvas.getContext('2d')!, img = c.createImageData(MAP_PX, MAP_PX), m = MAP_KM * 1000 / MAP_PX;
  for (let j = 0; j < MAP_PX; j++) for (let i = 0; i < MAP_PX; i++) {
    const h = heightSample((i - MAP_PX / 2) * m, (j - MAP_PX / 2) * m);
    const [a, b, d] = region.sea ? [120, 450, 1e9] : [420, 800, 1300];
    const rgb = bright ? h <= 0 ? BRIGHT_SEA : h < a ? [84, 114, 84] : h < b ? [106, 130, 94] : h < d ? [126, 130, 124] : [188, 194, 190] : h <= 0 ? SEA : h < a ? [31, 78, 60] : h < b ? [62, 108, 78] : h < d ? [112, 142, 100] : [186, 200, 172];
    const k = (j * MAP_PX + i) * 4;
    img.data[k] = rgb[0]; img.data[k + 1] = rgb[1]; img.data[k + 2] = rgb[2]; img.data[k + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  return canvas;
}
