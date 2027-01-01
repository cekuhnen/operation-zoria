import * as THREE from 'three';
import type { Quat, Vec3 } from '../sim/math';
import type { Loadout, Store } from '../sim/loadout';
import { BOATS } from '../sim/boats';
import { singleMesh } from './stores';
import { FIELD, STATION, footing, groundHeight, region } from '../sim/terrain';
import { CruiseModel, DroneModel, type Effects, EffectsMesh, EjectedModel, chuteMesh, missileMesh } from './arms';
import { Gripen, lid } from './gripen';
import { GEAR_HEIGHT } from '../sim/flight';
import { type Stick, type Surfaces, su35Surfaces, surfacesFor } from './surfaces';
import { Helicopter, Ship, buoyMesh, chargeMesh } from './ships';
import { type Runner, Wakes } from './wakes';
import { Su24 } from './su24';
import { Mig31, longMissile } from './mig31';
import { Su35 } from './su35';
import { type Hatches, Su57 } from './su57';
import { type Nation, home, host } from '../sim/nation';
import { F35 } from './f35';
import { Su25 } from './su25';
import { MockSu34, Su34 } from './su34';
import { Ambush } from './ambush';
import { Dug, Gunship } from './gunship';
import { Hind } from './hind';
import { Mig29 } from './mig29';
import { F16 } from './f16';
import { buildRoadBase } from './roadStrip';
import { FuelStore, Watchtower, PAVED, type Place, buildField, cleared } from './field';
import { Pallet, Tp84 } from './tp84';
import { CargoJet, GlobalEye } from './globaleye';
import { type Crossing, FloatingBridge, canopyMesh } from './pontoon';
import { Tu95 } from './tu95';
import type { Chunk } from '../sim/breakup';
import { Debris, type Shed } from './debris';
import { SKINS } from './dronePieces';
import { Armour, HEIGHTS } from './armour';
import { Vehicle } from './vehicles';
import { Freight, type Rolling } from './freight';
import { Earthworks, type Earthwork } from './earthworks';
import { Lukewarm } from './lukewarm';
import { layout } from '../cockpit/layout';
import { EYE } from '../cockpit/seat';
import type { Airframe } from '../sim/airframe';
import { FLAME_AIR } from './afterburner';
import { CLEAR, DITHER, PALETTE, THICK, SUN, installBandedFog, srgb } from './style';
import { Lamps, type Look, dawnLook, lookAt } from './sky';
import { Clouds } from './clouds';
import { Snow } from './snow';
import { DirtTracks } from './dirtTracks';
import type { Scar } from '../sim/scars';
import { Scars } from './scars';
import { Holes, Rubble, Ruins } from './ruins';
import { useTown } from '../sim/structures';
import { LIGHT, NearShadows, installSunlight, shadeHills, solid } from './light';
import { cloudTop, type Sky } from '../sim/skies';
import { type Shown, dampness } from '../sim/vapour';
import { type MapData, ROAD_LIFT, RealMap } from './realMap';
import { Sea } from './sea';
import { type WaterData, Waters } from './waters';
import { Cover } from './cover';
import { MEDIUM } from './fineTrees';
import { GROUND } from './ground';
import { Leisure } from './leisure';
import type { Scenery } from '../screens/preferences';
import { Mirrors } from './mirrors';
import { type Gap, felled } from './clearings';
import { CloseUp, HEAT, LENS_HEAT, LENS_LIFT } from './closeUp';
import type { Room } from '../cockpit/room';
import { Head, overSill, reach, type Look as Glance } from '../cockpit/head';
import type { Shot } from '../sim/follow';
import { TerrainMesh, airfieldLamps } from './terrainMesh';
import { buildAirfield, buildStation, hurtJets, openShelter, signal } from './base';
import { SHELTER, SHELTERS, covered, inShelter } from '../sim/shelter';

export type View = 'front' | 'left' | 'right' | 'rear' | 'down' | 'track' | 'chase' | 'tactical' | 'flyby' | 'weapon';
const NONE: readonly never[] = [];
export type Kind = 'team' | 'rock' | 'deer' | 'burnt' | 'tu95' | 'su35' | 'su57' | 'mig31' | 'su24' | 'tp84' | 'globaleye' | 'cargojet' | 'pallet' | 'gripen' | 'f35' | 'su34' | 'mocksu34' | 'su25' | 'redsu25' | 'mig29' | 'redmig29' | 'f16' | 'fuelstore' | 'drone' | 'decoy' | 'jet' | 'cruise' | 'missile' | 'long' | 'launcher' | 'radar' | 'gun' | 'depot' | 'truck' | Rolling | Earthwork | Crossing | 'canopy' | 'tank' | 'apc' | 'cargo' | 'sam' | 'mast' | 'flak' | 'pickup' | 'gunship' | 'hind' | 'tower' | 'dugtank' | 'dugapc' | 'landing' | 'warship' | 'submarine' | 'boat' | 'missileboat' | 'freighter' | 'ferry' | 'trawler' | 'tanker' | 'silent' | 'buoy' | 'charge' | 'helo' | 'chute' | 'ejected' | 'lid' | Exclude<Store, 'ir'>;
export interface Plane { key: string; kind: Kind; /** Whose flag a Gripen or an F-35 carries. Without it, the usual one here. */ nation?: Nation; pos: Vec3; att: Quat; /** Where a Gripen's landing gear is, from 0 (in) to 1 (out). */ gear?: number; stick?: Stick; /** What an Su-57 has open. */ hatches?: Hatches; burning?: boolean; /** How hard a Gripen's engine works, from 0 (idle) to 1. Without it the engine is off. */ power?: number; dead?: boolean; /** Flies without lights. */ unlit?: boolean; /** Not moving, so it leaves no wake. */ still?: boolean; /** What has been hit, for aircraft that show it. */ frame?: Airframe; /** Its missiles are gone. */ empty?: boolean; /** Its wheels are down. */ wheels?: boolean; /** Long-range missiles still under a MiG-31. */ left?: number; /** A building that has fallen down altogether. */ down?: boolean; /** What has come off a drone. */ torn?: readonly Chunk[]; stores?: Loadout }
export interface Scene { planes: Plane[]; /** Where the target camera needs single trees although you are far away. */ grove?: Vec3 | null; /** What the tactical view shows together with the jet. */ duel?: Vec3 | null; /** The camera of the 'weapon' view, behind something you fired. */ shot?: Shot | null; /** What hits have done to your own jet. */ hurt?: Airframe; effects: Effects | null; /** What the air shows of hard turns. */ vapour?: Shown; stores: Loadout; vel: Vec3; /** Slide the picture sideways to make room for a panel, in stage pixels. */ shift?: number; /** What the pilot's head follows in the 'track' view. */ look?: Vec3 | null; /** Ground that the target camera looks at. */ spot?: Vec3 | null;
  /** The 3D cockpit is in use: the head turns smoothly in it, or at once for those who want less motion. */ seat?: 'smooth' | 'still' | null;
  /** Pictures for the cockpit's own glass, drawn just before the world itself is. */ glass?: () => void;
  /** You have ejected: your jet flies on without canopy and pilot, or it has already come down. */ left?: 'empty' | 'gone' | null;
  /** A film camera for the 'chase' view instead of the one behind the jet. */ film?: { eye: Vec3; look: Vec3; fov: number; /** From the seat: the way the head points, in the jet's own axes. */ head?: Quat; /** You climb out of the jet: the height on the stage of what is level with the eye. The camera comes very close to things. */ middle?: number; /** Light of your own flame on the ground. */ flare?: number; /** Falling snow. */ snow?: boolean } }
/** What the target camera shows: where on the 1920x1080 stage, which place, and how wide an angle. */
export interface Zoom { x: number; y: number; w: number; h: number; at: Vec3; wide: number; /** The heat picture, not the colours. */ heat: boolean; /** Searching: the ground is turned up bright enough to read. */ gain?: number }
interface Model { group: THREE.Object3D; hatches?: (open: Hatches, dt: number) => void; update?: (time: number, dead?: boolean, still?: boolean, empty?: boolean, wheels?: boolean, left?: number, down?: boolean) => void; /** Shows damage. */ hurt?: (f?: Airframe, burnt?: boolean) => void; /** What has just come off it. */ shed?: Shed[]; /** Hides what has come off a drone. */ tear?: (torn?: readonly Chunk[]) => void; /** A MiG-31 steers with its tail alone. */ heavy?: Mig31; steer?: Su35['steer']; /** Another Gripen moves its own way. */ jet?: Gripen; /** An F-35 carries the flag of its country. */ wear?: F35['wear'] }
const SHOTS: Exclude<Store, 'ir'>[] = ['rdr', 'ag', 'arm', 'gbu', 'sdb', 'mk', 'asm', 'ffar'];
export const MODELS: Record<Kind, () => Model> = {
  tu95: () => new Tu95(), su35: () => new Su35(), su57: () => new Su57(), f35: () => new F35(), su34: () => new Su34(), mocksu34: () => new MockSu34(), su25: () => new Su25(), redsu25: () => new Su25(true), mig29: () => new Mig29(), redmig29: () => new Mig29(true), f16: () => new F16(), fuelstore: () => new FuelStore(), tower: () => new Watchtower(), mig31: () => { const m = new Mig31(); return { group: m.group, update: (t, dead, still, empty, wheels, left) => m.update(t, dead, still, empty, wheels, left), heavy: m, hurt: f => m.hurt(f), shed: m.shed }; }, su24: () => new Su24(), tp84: () => new Tp84(), globaleye: () => new GlobalEye(), cargojet: () => new CargoJet(), pallet: () => new Pallet(), gripen: () => { const jet = new Gripen(); jet.update(0, false, 0); return { group: jet.group, jet, hurt: f => jet.hurt(f), shed: jet.shed }; }, drone: () => new DroneModel(), decoy: () => new DroneModel('decoy'), jet: () => new DroneModel('jet'), cruise: () => new CruiseModel(), missile: () => ({ group: missileMesh() }), long: () => ({ group: longMissile() }),
  locomotive: () => new Freight('locomotive'), boxcar: () => new Freight('boxcar'), tankcar: () => new Freight('tankcar'), flatcar: () => new Freight('flatcar'), dummycar: () => new Freight('dummycar'), launchcar: () => new Freight('launchcar'), sheetcar: () => new Freight('sheetcar'), emptycar: () => new Freight('emptycar'), pantsircar: () => new Freight('pantsircar'), flakcar: () => new Freight('flakcar'),
  bridge: () => new FloatingBridge('bridge'), longbridge: () => new FloatingBridge('longbridge'), canopy: () => ({ group: canopyMesh() }),
  bunker: () => new Earthworks('bunker'), fullbunker: () => new Earthworks('fullbunker'), bay: () => new Earthworks('bay'), fullbay: () => new Earthworks('fullbay'), crane: () => new Earthworks('crane'), shelters: () => new Earthworks('shelters'), post: () => new Earthworks('post'), camp: () => new Earthworks('camp'),
  team: () => new Ambush(), rock: () => new Lukewarm('rock'), deer: () => new Lukewarm('deer'), burnt: () => new Lukewarm('burnt'),
  launcher: () => new Vehicle('launcher'), radar: () => new Vehicle('radar'), gun: () => new Vehicle('gun'), depot: () => new Vehicle('depot'), truck: () => new Vehicle('truck'),
  tank: () => new Armour('tank'), apc: () => new Armour('apc'), cargo: () => new Armour('cargo'), sam: () => new Armour('sam'), mast: () => new Armour('mast'), flak: () => new Armour('flak'), pickup: () => new Armour('pickup'), gunship: () => new Gunship(), hind: () => new Hind(), dugtank: () => new Dug('tank'), dugapc: () => new Dug('apc'),
  landing: () => new Ship('landing'), warship: () => new Ship('warship'), submarine: () => new Ship('submarine'), boat: () => new Ship('boat'), missileboat: () => new Ship('missileboat'), freighter: () => new Ship('freighter'), ferry: () => new Ship('ferry'), trawler: () => new Ship('trawler'), tanker: () => new Ship('tanker'), silent: () => new Ship('silent'), buoy: () => ({ group: buoyMesh() }), charge: () => ({ group: chargeMesh() }), helo: () => new Helicopter(), chute: () => ({ group: chuteMesh() }), ejected: () => new EjectedModel(),
  lid: () => { const { frames, panes } = lid(), inner = new THREE.Group().add(frames.children[1], panes.children[1]); inner.position.set(0, -0.6, 3.55); return { group: new THREE.Group().add(inner) }; },
  ...Object.fromEntries(SHOTS.map(w => [w, () => ({ group: singleMesh(w) })])) as unknown as Record<Exclude<Store, 'ir'>, () => Model>,
};
/** Metres across for things too small to see far away. They are drawn at least a few pixels wide. */
const TINY: Partial<Record<Kind, number>> = { drone: 2.5, decoy: 2.2, jet: 2.5, cruise: 3.2, missile: 2.9, launcher: 9, radar: 9, gun: 6, tank: 8, apc: 7, cargo: 8, sam: 8, mast: 8, flak: 7, pickup: 5, gunship: 13, hind: 15, dugtank: 10, dugapc: 10, boat: 7, missileboat: 7, buoy: 2, charge: 1.9, helo: 13, chute: 9, canopy: 9, pallet: 9, rdr: 3.6, ag: 2.5, arm: 4.1, gbu: 3.1, sdb: 1.8, mk: 2.2, asm: 4.3, ffar: 1.4 };
/** Vehicles grow much less than drones, or they would look like buildings. */
const GROWTH: Partial<Record<Kind, number>> = { launcher: 2.2, radar: 2.2, gun: 2.2, tank: 2.2, apc: 2.2, cargo: 2.2, sam: 2.2, mast: 2.2, flak: 2.2, pickup: 2.2, gunship: 2, hind: 2.5, dugtank: 2, dugapc: 2, boat: 2.5, missileboat: 2.5, buoy: 6, helo: 3, pallet: 3, canopy: 3 };
export const FOV = 50;
/** The angle seen from top to bottom when everything looks `zoom` times as large. */
export const fovAt = (zoom: number) => 2 * Math.atan(Math.tan(FOV * Math.PI / 360) / zoom) * 180 / Math.PI;
/** A Gripen here has its wheels on the ground. */
const standing = (p: Vec3) => p.y - footing(p.x, p.z) < GEAR_HEIGHT + 0.15;
export const isCockpit = (v: View) => v !== 'chase' && v !== 'tactical' && v !== 'flyby' && v !== 'weapon';

/** Draws the world with the camera fixed at the origin, so distant places stay steady. */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly depthMode: 'reversed' | 'logarithmic';
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 90000);
  private water = new Sea();
  private terrain = new TerrainMesh(this.water.inland);
  private airfield = buildAirfield();
  /** Which lamp shines on the back wall of your shelter. */
  parking(on: Parameters<typeof signal>[0], berth: number) { signal(on, berth); }
  /** The shelters: how far your doors are open, and by its place those of everybody else. Without a number you do not belong there, and it is shut. */
  shelter(door: number | undefined, jet: Vec3, berth: number, others: { berth: number; door: number }[] = []) {
    const { ahead, right } = inShelter(jet, berth), inside = door !== undefined && covered(jet, berth);
    SHELTERS.forEach((z, i) => { const d = z === berth ? door ?? 0 : others.find(o => o.berth === z)?.door ?? 0; openShelter(i, d, d > 0 || z === berth && inside); });
    this.gate = door ?? 0; this.berth = berth; this.indoors = door !== undefined && ahead > SHELTER.back && ahead < SHELTER.clear && Math.abs(right) < SHELTER.wide;
  }
  private berth = SHELTER.z;
  private gate = 0;
  private indoors = false;
  /** A camera outside the jet stays under the roof as long as it is there, and does not look in through the earth. */
  private keepIn(eye: THREE.Vector3) {
    const { ahead, right } = inShelter(eye, this.berth), shut = this.gate < 0.9;
    eye.y = Math.min(eye.y, FIELD.elevation + 5.2);
    // Behind a jet that comes in it looks through the open doors, not over them.
    if (ahead > SHELTER.front - 2 && !shut) { const wide = SHELTER.door.wide - 1.5; if (ahead < SHELTER.front + 14) eye.z = this.berth - Math.max(-wide, Math.min(wide, right)); return; }
    const side = SHELTER.wide - 2.2;
    eye.x = SHELTER.x - Math.min(shut ? SHELTER.front - 1 : Infinity, Math.max(SHELTER.back + 1, ahead)); eye.z = this.berth - Math.max(-side, Math.min(side, right))
  }
  private jet = new Gripen();
  private models = Object.fromEntries(Object.keys(MODELS).map(k => [k, [] as Model[]])) as Record<Kind, Model[]>;
  private debris = new Debris((kind, far) => this.grown(kind, far), (x, z) => this.terrain.surface(x, z));
  private effects = new EffectsMesh((x, z) => this.terrain.surface(x, z));
  private scars = new Scars((x, z) => this.terrain.surface(x, z), (x, z) => this.terrain.cover?.onRoad(x, z) ? ROAD_LIFT : 0,
    (s, before) => this.terrain.cover?.within(felled(s), [...this.kept(), ...before.map(felled)]) ?? []);
  private dirt = new DirtTracks();
  /** Tracks that wheels have worn into fields, for this mission only. */
  tracks(ways: readonly (readonly [number, number][])[] | null) { this.dirt.lay(ways); }
  private holes = new Holes();
  private ruins = new Ruins();
  private rubble = new Rubble();
  private wakes = new Wakes(this.water.uniforms);
  private station = buildStation();
  private shadow: THREE.Mesh;
  private sky = makeSky();
  private clouds = new Clouds();
  private town = new Lamps(12);
  private runway = new Lamps();
  private moving = new Lamps();
  private hemisphere = new THREE.HemisphereLight();
  private sun = new THREE.DirectionalLight();
  private near: NearShadows;
  private weather: Sky = 'evening';
  private lit = '';
  private shown = '';
  /** How bright the cockpit frame should be drawn. */
  panel = 1;
  /** Drag offsets for the chase camera, radians. */
  orbit = { yaw: 0, pitch: 0 };
  private chaseDir = new THREE.Vector3(0, 0, -1);
  private chasing = false;
  private flybyPos: THREE.Vector3 | null = null;
  /** From the jet to what the tactical view shows with it. */
  private facing: THREE.Vector3 | null = null;

  constructor(canvas: HTMLCanvasElement) {
    installBandedFog();
    installSunlight();
    const reversed = !!document.createElement('canvas').getContext('webgl2')?.getExtension('EXT_clip_control');
    this.depthMode = reversed ? 'reversed' : 'logarithmic';
    this.renderer = new THREE.WebGLRenderer({ canvas, reversedDepthBuffer: reversed, logarithmicDepthBuffer: !reversed, antialias: true });
    this.near = new NearShadows(this.sun, this.renderer);
    solid(this.airfield); solid(this.station); solid(this.jet.group, true, false);
    this.scene.fog = new THREE.Fog(PALETTE.fog, CLEAR.near, CLEAR.far);
    const blob = new THREE.BufferGeometry();
    blob.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -8, -4.3, 0, 4.2, 4.3, 0, 4.2], 3));
    this.shadow = new THREE.Mesh(blob, new THREE.MeshBasicMaterial({ color: 0x1d2a2e, side: THREE.DoubleSide }));
    this.scene.add(this.hemisphere, this.sun, this.sun.target, this.clouds.group, this.town.points, this.runway.points, this.moving.points, this.sky, this.water.mesh, this.wakes.mesh, this.wakes.drops, this.terrain.group, this.dirt.group, this.airfield, this.jet.group, this.station, this.scars.group, this.holes.mesh, this.rubble.mesh, this.effects.group, this.debris.group, this.shadow);
  }

  /** Rebuild the scenery for the region now set in the simulation. */
  regionChanged(map: MapData | null, houses: ArrayBuffer | null, water: WaterData | null = null, cover: Uint8Array<ArrayBuffer> | null = null) {
    this.terrain.clear();
    this.terrain.map = map && houses ? new RealMap(map, new Uint32Array(houses), water && new Waters(water)) : null;
    useTown(this.terrain.map);
    // Very old graphics hardware cannot hold the land cover map; the ground is then coloured by rule, as before.
    this.terrain.cover = cover && this.renderer.capabilities.maxTextureSize >= 8000 ? new Cover(cover, this.terrain.map) : null;
    if (this.terrain.cover) this.terrain.lay();
    this.scene.remove(this.airfield);
    for (const c of this.airfield.children) if (c instanceof THREE.Mesh) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); }
    this.airfield = solid(buildAirfield());
    if (region.road) this.airfield.add(solid(buildRoadBase(region.road)));
    this.scene.add(this.airfield);
    const lakes = this.terrain.map?.waters;
    this.water.regionChanged(lakes ? (x, z) => lakes.wet(x, z) : undefined, lakes?.data.lakes);
    this.lit = this.shown = '';
    this.shadows();
    this.warm();
    this.jet.wear(home());
    this.station.visible = !!region.station;
  }
  private abroad: { at: Place; group: THREE.Group; gaps: { x: number; z: number; r: number }[] } | null = null;
  /** The enemy airfield of this mission, or none. It is built once. */
  field(at: Place | null) {
    const now = this.abroad?.at;
    if (now?.x === at?.x && now?.z === at?.z && now?.lie === at?.lie) return;
    if (this.abroad) { this.scene.remove(this.abroad.group); for (const c of this.abroad.group.children as THREE.Mesh[]) { c.geometry.dispose(); (c.material as THREE.Material).dispose(); } this.abroad = null; }
    if (at) { this.abroad = { at, group: solid(buildField(at)), gaps: cleared(at) }; this.scene.add(this.abroad.group); }
    this.fell();
  }
  private open: readonly Gap[] = [];
  /** What lies on the ground since the last picture. Its trees stay down, whatever else needs room. */
  private fallen: readonly Scar[] = [];
  private kept(): Gap[] { return [...this.abroad?.gaps ?? [], ...this.open]; }
  private fell() { this.terrain.cover?.fell([...this.kept(), ...this.fallen.map(felled)]); }
  /** Where a mission needs room between the trees. */
  clearing(open: readonly Gap[]) {
    if (this.open === open) return;
    this.open = open;
    this.fell();
  }
  /** Where the pilot's head points, for drawing marks over the picture. */
  get gaze(): Quat { const { x, y, z, w } = this.camera.quaternion; return { x, y, z, w }; }
  private glass = new Mirrors();
  /** Draw what is behind you into the mirrors. Call right after render() while looking ahead. */
  mirrors(spots: { x: number; y: number; w: number; h: number }[]) {
    if (!spots.length) { this.glass.forget(); return; }
    const r = this.renderer, k = r.domElement.width / 1920, H = r.domElement.height, was = this.jet.group.visible;
    this.jet.group.visible = this.jet.fromSeat = true;
    this.glass.draw(r, this.scene, spots.map(o => { const h = Math.ceil(o.h * k) + 2; return { x: Math.floor(o.x * k) - 1, y: H - Math.floor(o.y * k) + 1 - h, w: Math.ceil(o.w * k) + 2, h }; }), this.jet.group.quaternion);
    this.jet.group.visible = was;
  }
  /** The sun as the cockpit feels it. None in fog or under a closed cloud, and only a hint from the moon. */
  sunlight(y: number): { dir: Vec3; power: number; color: [number, number, number] } {
    const look = lookAt(this.weather, y), hex = look.sun[0], hidden = this.foggy || (this.weather === 'cloud' && y < cloudTop());
    return { dir: { x: look.light.x, y: look.light.y, z: look.light.z }, power: hidden ? 0 : this.weather === 'night' ? 0.45 : 1, color: [hex >> 16 & 255, hex >> 8 & 255, hex & 255] };
  }
  /** The 3D cockpit, drawn last. */
  room: Room | null = null;
  readonly head3d = new Head();
  private seated = false;
  /** Over which shoulder the pilot follows something behind the jet: 1 is left, -1 is right. */
  private shoulder = 1;
  /** Draw the cockpit around the pilot. Call right after render(). */
  sit() { this.room?.draw(this.renderer, this.hemisphere, new THREE.Vector3(0, 1, 0).applyQuaternion(this.jet.group.quaternion.clone().invert()), this.head3d, this.glass.textures, this.zoom.texture); }
  /** You are climbing out, so the 3D cockpit stands in the jet, in place of the simple one it has for others. */
  private left = false;
  /** Draw the cockpit where it is in the jet, seen by a camera that has left the seat. Call right after render(). `body`: you still sit in it. */
  around(body: boolean, sun: ReturnType<World['sunlight']>) {
    const c = this.beside ??= new THREE.PerspectiveCamera(), { group } = this.jet, back = group.quaternion.clone().invert(), dir = new THREE.Vector3(sun.dir.x, sun.dir.y, sun.dir.z).applyQuaternion(back);
    c.copy(this.camera); c.position.copy(this.camera.position).sub(group.position).applyQuaternion(back).sub(new THREE.Vector3(EYE.x, EYE.y, EYE.z)); c.quaternion.copy(back).multiply(this.camera.quaternion); c.updateMatrixWorld();
    this.room?.within(this.renderer, c, this.hemisphere, { ...sun, dir: { x: dir.x, y: dir.y, z: dir.z } }, { body, light: this.panel });
  }
  private beside: THREE.PerspectiveCamera | null = null;
  private zoom = new CloseUp();
  private eye = new THREE.Vector3();
  /** Where the camera is. */
  get place(): Vec3 { return { x: this.eye.x, y: this.eye.y, z: this.eye.z }; }
  /** How far this is from the camera. */
  metres(p: Vec3) { return Math.hypot(p.x - this.eye.x, p.y - this.eye.y, p.z - this.eye.z); }
  /** How much larger than it is something small is drawn, this far away, so that it can still be seen. */
  private grown(kind: Kind, metres: number) { return Math.min(GROWTH[kind] ?? 12, Math.max(1, metres * (this.pixelated ? 4 : 2.6) / (289 * TINY[kind]!))); }
  /** Draw the target camera's picture over a part of the finished one. Call right after render(). */
  closeUp(o: Zoom) {
    const r = this.renderer, k = r.domElement.width / 1920, cam = this.zoom.camera, at = new THREE.Vector3(o.at.x, o.at.y, o.at.z).sub(this.eye), wide = 2 * at.length() * Math.tan(o.wide / 2);
    // A little larger than the opening in the panel, so that no edge shows.
    const x = Math.floor(o.x * k) - 1, w = Math.ceil(o.w * k) + 2, h = Math.ceil(o.h * k) + 2, y = r.domElement.height - Math.floor(o.y * k) + 1 - h;
    cam.aspect = w / h; cam.fov = 2 * Math.atan(Math.tan(o.wide / 2) / cam.aspect) * 180 / Math.PI;
    cam.position.set(0, 0, 0); cam.up.set(0, 1, 0); cam.lookAt(at); cam.updateProjectionMatrix();
    const undo: (() => void)[] = [], set = <T, K extends keyof T>(t: T, key: K, v: T[K]) => { const was = t[key]; t[key] = v; undo.push(() => { t[key] = was; }); };
    const tint = (c: THREE.Color, hex: number) => { const was = c.clone(); c.setHex(hex); undo.push(() => c.copy(was)); };
    for (const kind of Object.keys(MODELS) as Kind[]) for (const m of this.models[kind]) if (m.group.visible) {
      // Seen from afar, small things are drawn too large. Up close they get their real size back, or a little more.
      const tiny = TINY[kind], was = m.group.scale.x;
      if (tiny) { m.group.scale.setScalar(Math.min(was, Math.max(1, wide * 0.1 / tiny))); undo.push(() => m.group.scale.setScalar(was)); }
      if (kind in HEIGHTS) { const y = m.group.position.y; m.group.position.y -= HEIGHTS[kind as keyof typeof HEIGHTS] * (was - m.group.scale.x); undo.push(() => { m.group.position.y = y; }); }
      if (o.heat) m.group.traverse(c => { if (c.userData.spark) { set(c, 'visible', true); set((c as THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>).material, 'size', Math.max(2, 5 * k)); return; } const m = (c as THREE.Mesh).material as THREE.MeshLambertMaterial | undefined; if (m?.emissive) tint(m.emissive, m.userData.warmth ?? HEAT.glow); });
    }
    undo.push(this.debris.closer(kind => Math.max(1, wide * 0.1 / TINY[kind]!)));
    set(this.wakes.most, 'value', Math.max(1, wide * 0.1 / TINY.boat!));
    set(this.jet.group as THREE.Object3D, 'visible', false);
    // Woods far from you, which only this picture shows.
    const grove = this.terrain.cover?.distant; if (grove) set(grove as THREE.Object3D, 'visible', true);
    LENS_HEAT.value = o.heat ? 1 : 0; LENS_LIFT.value = o.gain && o.gain > 1 ? 1 : 0;
    if (o.heat) this.heated(set, tint, o.gain);
    // Points of light are sized for the main picture, so they need the zoom of this one.
    else for (const l of [this.town, this.runway, this.moving]) set(l.points.material.uniforms.scale, 'value', h / (2 * Math.tan(cam.fov * Math.PI / 360)));
    this.zoom.draw(r, this.scene, x, y, w, h, o.heat ? HEAT.sky : (this.scene.fog as THREE.Fog).color);
    while (undo.length) undo.pop()!();
  }
  /** Paint everything as a heat camera sees it: `set` and `tint` remember what it was. */
  private heated(set: <T, K extends keyof T>(t: T, key: K, v: T[K]) => void, tint: (c: THREE.Color, hex: number) => void, gain = 1) {
    for (const m of Object.values(SKINS)) tint(m.emissive, HEAT.glow);
    const w0 = this.water.uniforms, c0 = this.clouds.uniforms, fog = srgb(HEAT.sky);
    for (const [u, v] of [[w0.fog, fog], [w0.mid, fog], [w0.top, fog], [w0.deep, srgb(HEAT.sea)], [w0.light, srgb(HEAT.wave)], [w0.foam, srgb(HEAT.wave)], [w0.shoal, srgb(HEAT.sea)], [c0.fog, fog], [c0.light, srgb(HEAT.cloud)], [c0.dark, fog]] as const) set(u as THREE.IUniform, 'value', v);
    set(w0.shine, 'value', 0); set(this.effects.fire.uniforms.thermal, 'value', 1); set(FLAME_AIR.thermal, 'value', 1);
    tint((this.scene.fog as THREE.Fog).color, HEAT.sky);
    tint(this.sun.color, 0xffffff); set(this.sun, 'intensity', HEAT.sun * gain);
    tint(this.hemisphere.color, 0xffffff); tint(this.hemisphere.groundColor, 0x8a8a8a); set(this.hemisphere, 'intensity', HEAT.ambient * gain);
    for (const v of [this.sky, this.town.points, this.runway.points, this.moving.points]) set(v as THREE.Object3D, 'visible', false);
  }
  private head: { dir: THREE.Vector3; up: THREE.Vector3 } | null = null;
  /** Turn the head smoothly towards a direction, keeping the jet's own up as far as possible. */
  private follow(jet: THREE.Quaternion, want: THREE.Vector3, dt: number, from = jet) {
    const top = new THREE.Vector3(0, 1, 0).applyQuaternion(jet), h = this.head ??= { dir: new THREE.Vector3(0, 0, -1).applyQuaternion(from), up: new THREE.Vector3(0, 1, 0).applyQuaternion(from) };
    const angle = h.dir.angleTo(want), axis = new THREE.Vector3().crossVectors(h.dir, want);
    if (axis.lengthSq() < 1e-10) axis.copy(top);
    // A quick look, but not an instant one: 80% of the way in a quarter of a second.
    const turn = new THREE.Quaternion().setFromAxisAngle(axis.normalize(), angle * (1 - Math.exp(-dt * 7)));
    h.dir.applyQuaternion(turn).normalize();
    h.up.applyQuaternion(turn);
    // Straight overhead there is no clear "up", so hold the last one there instead of spinning.
    const flat = top.addScaledVector(h.dir, -top.dot(h.dir)), sure = flat.length();
    if (sure > 0.2) h.up.lerp(flat.normalize(), (1 - Math.exp(-dt * 6)) * Math.min(1, (sure - 0.2) * 2));
    h.up.addScaledVector(h.dir, -h.up.dot(h.dir)).normalize();
    this.camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(h.dir, h.up), h.up, h.dir.clone().negate()));
  }
  /** Prepare every model and effect once while loading, so none of them causes a stutter when it first appears. */
  private warm() {
    this.jet.prepare();
    for (const kind of Object.keys(MODELS) as Kind[]) if (!this.models[kind].length) for (let i = 0; i < (kind === 'missile' ? 4 : 1); i++) { const m = MODELS[kind](); this.models[kind].push(m); this.scene.add(solid(m.group, true, false)); }
    const hidden: THREE.Object3D[] = [];
    for (const o of [this.effects.group, ...Object.values(this.models).flat().map(m => m.group)]) o.traverse(c => { if (!c.visible) { hidden.push(c); c.visible = true; } });
    // No lake may be in view yet.
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.water.inland); puddle.frustumCulled = false; this.scene.add(puddle);
    this.renderer.compile(this.scene, this.camera);
    this.renderer.render(this.scene, this.camera);
    this.scene.remove(puddle); puddle.geometry.dispose();
    this.closeUp({ x: 0, y: 0, w: 200, h: 150, at: { x: 0, y: 0, z: -500 }, wide: 0.1, heat: true });
    this.mirrors([{ x: 0, y: 0, w: 200, h: 100 }]); this.sit(); this.glass.forget();
    for (const o of hidden) o.visible = false;
  }
  /** How readily the air shows vapour at a place, from 0 to 1. */
  damp(p: Vec3) { return this.foggy ? 1 : dampness(p.y, groundHeight(p.x, p.z) <= 0, this.clouds.band); }
  get map() { return this.terrain.map; }
  get cover() { return this.terrain.cover; }
  private pixelated = true;
  private foggy = false;
  private size = '';
  /** Shadows of trees, houses and aircraft on the ground. */
  get shadowed() { return this.near.allowed; }
  set shadowed(on: boolean) { this.near.allowed = on; }
  /** Finer trees near you: always, never, or for as long as the computer keeps up. */
  scenery: Scenery = 'auto';
  /** Fine trees go after the mirrors, but before the shadows. */
  private woods = new Leisure(3.5, 8);
  /** Whether fine trees are drawn where there are any. The retro picture has none: its pixels are too large for them. */
  get wooded() { return !this.pixelated && (this.scenery === 'fine' || this.scenery === 'auto' && this.woods.full); }
  private tend(eye: THREE.Vector3, dt: number) {
    // From higher up none is near enough, and the speed of the computer says nothing about them.
    if (this.scenery === 'auto' && !this.pixelated && eye.y - groundHeight(eye.x, eye.z) < MEDIUM && document.visibilityState === 'visible') this.woods.step(dt);
    this.terrain.cover?.refine(this.wooded, dt);
  }
  /** The most lines the smooth picture may have. */
  finest = 1440;
  /** The chunky retro picture, or a smooth one at about `height` lines. */
  setPixelated(on: boolean, height = 1080) {
    this.pixelated = on;
    // Sharper than full HD on fine screens, but capped so that slower computers keep up.
    const h = on ? 270 : Math.round(Math.min(this.finest, Math.max(1080, height))), size = `${h}`;
    if (size !== this.size) { this.size = size; this.renderer.setSize(Math.round(h * 16 / 9), h, false); }
    this.effects.thin = !on;
    this.sky.material.uniforms.smoothly.value = on ? 0 : 1;
    this.shown = '';
  }
  /** Too dark for a colour camera. */
  get dark() { return this.weather === 'night'; }
  get overcast() { return this.weather === 'cloud'; }
  setFog(on: boolean) { this.foggy = on; this.shown = ''; }
  /** Time of day and weather. Lights are placed the first time they are needed. */
  setSky(sky: Sky) { this.weather = sky; this.shown = ''; this.light(); this.shadows(); }
  /** The sun has moved, or the ground is another one. */
  private shadows() {
    const sun = lookAt(this.weather, 0).light, low = this.weather === 'cloud';
    shadeHills(`${this.weather} ${region.id}`, low ? null : sun);
    this.clouds.setSky(this.weather, sun);
  }
  private light() {
    if (this.lit === region.id || (this.weather !== 'night' && this.weather !== 'cloud')) return;
    this.lit = region.id;
    this.town.set(this.terrain.map?.lamps() ?? []);
    this.runway.set(airfieldLamps());
  }
  /** The opening film's sky above low cloud: how far the night has turned into day, and where the sun comes up. */
  dawn: { k: number; side: { x: number; z: number } } | null = null;
  /** Set every colour that depends on the sky, only when something changed. */
  private paint(y: number) {
    const first = this.dawn && dawnLook(this.dawn.k, this.dawn.side, y), look = first ?? lookAt(this.weather, y), thick = this.foggy, near = thick ? THICK.near : look.near, far = thick ? THICK.far : look.far;
    const key = [this.weather, look.fog, Math.round(far), near.toFixed(), this.pixelated, thick, this.dawn?.k].join() + (this.dawn ? Math.round(y) : '');
    if (key === this.shown) return look;
    this.shown = key;
    const fog = this.scene.fog as THREE.Fog, w = this.water.uniforms, s = this.sky.material.uniforms, c = this.clouds.uniforms, haze = this.pixelated ? far : -far;
    fog.color.setHex(look.fog);
    fog.near = w.fogNear.value = c.fogNear.value = near;
    fog.far = w.fogFar.value = c.fogFar.value = haze;
    c.fog.value = srgb(look.fog);
    this.water.paint(look, this.sunlight(y).power);
    s.low.value = srgb(look.fog); s.mid.value = srgb(look.mid); s.top.value = srgb(look.top); s.glow.value = srgb(look.glow); s.disc.value = srgb(look.disc); s.sun.value = look.light; s.stars.value = look.stars;
    // Thick fog, and the inside of a cloud, hide the sky as well.
    s.cover.value = thick ? 1 : this.weather === 'cloud' ? Math.max(0, Math.min(1, 1.3 - far / 12000)) : 0;
    const above = y > cloudTop();
    if (this.weather === 'cloud') { c.light.value = srgb(above ? 0xe3ebf2 : 0xa8b0b7); c.dark.value = srgb(above ? 0x8a9fb3 : 0x717c85); }
    s.wisps.value = thick || (this.weather === 'cloud' && !above) ? 0 : this.weather === 'night' ? 0.12 : 0.5; s.wisp.value = srgb(this.weather === 'evening' ? 0xffd9b8 : this.weather === 'night' ? 0x4a5a78 : 0xffffff);
    s.dawn.value = first ? 1 : 0; c.relief.value = 0;
    if (first) { c.light.value = srgb(first.cloud); c.dark.value = srgb(first.cloudShade); c.sun.value.copy(first.light); c.relief.value = 190; s.wisps.value = 0.35; s.wisp.value = srgb(first.cloud); }
    this.sun.color.setHex(look.sun[0]); this.sun.intensity = look.sun[1];
    this.hemisphere.color.setHex(look.ambient[0]); this.hemisphere.groundColor.setHex(look.ambient[1]); this.hemisphere.intensity = look.ambient[2];
    this.effects.fire.setLight(look.fog, near, haze, look.light, look.sun[0], look.smoke);
    FLAME_AIR.fogNear.value = near; FLAME_AIR.fogFar.value = haze; FLAME_AIR.dark.value = this.weather === 'night' ? 1 : this.weather === 'day' ? 0 : 0.5;
    this.panel = look.panel;
    return look;
  }
  /** Navigation lights on your own jet, your wingman and other aircraft that want to be seen. */
  private beacons(planes: Plane[], own: { pos: THREE.Vector3; q: THREE.Quaternion } | null, eye: THREE.Vector3, look: Look, time: number) {
    const list: number[] = [], add = (at: THREE.Vector3, q: THREE.Quaternion, p: [number, number, number], c: [number, number, number], size: number) => { const v = new THREE.Vector3(...p).applyQuaternion(q).add(at); list.push(v.x, v.y, v.z, ...c, size); };
    if (look.lamps) {
      const show = (at: THREE.Vector3, q: THREE.Quaternion, wide: number, tail: number) => {
        add(at, q, [-wide, 0, tail * 0.4], [1, 0.12, 0.08], 1.6); add(at, q, [wide, 0, tail * 0.4], [0.1, 1, 0.35], 1.6);
        add(at, q, [0, 1.5, tail], [1, 1, 1], time % 1.2 < 0.12 ? 5 : 1.1);
      };
      if (own) show(own.pos.clone().sub(eye), own.q, 4.3, 6);
      for (const p of planes) if (p.unlit) continue; else if (p.kind === 'gripen' || p.kind === 'mig29' || p.kind === 'f16' || p.kind === 'mig31' && p.empty || p.kind === 'tu95' || p.kind === 'su24' || p.kind === 'tp84' || p.kind === 'globaleye' || p.kind === 'cargojet' || p.kind === 'helo' || p.kind === 'hind') show(new THREE.Vector3(p.pos.x, p.pos.y, p.pos.z).sub(eye), new THREE.Quaternion(p.att.x, p.att.y, p.att.z, p.att.w), p.kind === 'tu95' ? 24 : p.kind === 'tp84' ? 20 : p.kind === 'globaleye' ? 14.3 : p.kind === 'cargojet' ? 23.8 : p.kind === 'mig29' ? 5.6 : p.kind === 'f16' ? 4.7 : p.kind === 'su24' || p.kind === 'mig31' ? 6.7 : p.kind === 'helo' ? 1.6 : 4.3, p.kind === 'tu95' ? 23 : p.kind === 'tp84' ? 14 : p.kind === 'su24' || p.kind === 'mig31' ? 10 : 6);
    }
    this.moving.set(list);
  }
  private flare: { light: THREE.PointLight; wet: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>; snow: Snow } | null = null;
  /** What only the opening film needs: the flame's light on a wet runway, and snow. Made when it is first shown. */
  private extras(film: Scene['film'], jet: THREE.Vector3, q: THREE.Quaternion, eye: THREE.Vector3, time: number) {
    if (!film?.flare && !film?.snow) { if (this.flare) this.flare.light.visible = this.flare.wet.visible = this.flare.snow.points.visible = false; return; }
    if (!this.flare) {
      const wet = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, uniforms: { power: { value: 0 }, time: { value: 0 } },
        vertexShader: 'varying vec2 at; varying vec3 on; void main() { at = uv * 2.0 - 1.0; on = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 at; uniform float power, time; float cell(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }
          void main() { float r = length(at), wide = exp(-r * r * 5.0), core = exp(-at.x * at.x * 90.0 - at.y * at.y * 7.0); gl_FragColor = vec4((vec3(1.0, 0.42, 0.16) * wide * 0.3 + vec3(1.0, 0.62, 0.36) * core * 0.55) * (0.92 + 0.08 * sin(time * 60.0)) * power * (1.0 - smoothstep(0.8, 1.0, r)), 1.0); }`,
      }));
      wet.renderOrder = 1; wet.frustumCulled = false;
      this.flare = { light: new THREE.PointLight(0xff8a48, 0, 160, 1.5), wet, snow: new Snow(2200, new THREE.Vector3(40, 24, 40), 0.1) };
      this.scene.add(this.flare.light, wet, this.flare.snow.points);
    }
    const { light, wet, snow } = this.flare, power = film.flare ?? 0, tail = new THREE.Vector3(0, -0.3, 9.5).applyQuaternion(q).add(jet), ground = footing(tail.x, tail.z), high = tail.y - ground, on = power * Math.exp(-high / 14);
    light.visible = true; light.position.copy(tail).sub(eye); light.intensity = 90 * power;
    wet.visible = on > 0.02; wet.position.set(tail.x, ground + 0.03, tail.z + 5).sub(eye); wet.scale.set(26 + high * 2, 1, 52 + high * 2); wet.material.uniforms.power.value = on; wet.material.uniforms.time.value = time;
    snow.points.visible = !!film.snow; if (film.snow) snow.fall(time, eye);
  }
  /** Draw the cockpit around the film's camera. Call right after render(). */
  sitIn(head: Quat, zoom: number) {
    // A little more light than the night gives, or the hands would not show.
    const was = this.hemisphere.intensity; this.hemisphere.intensity = was * 3.6;
    this.room?.draw(this.renderer, this.hemisphere, new THREE.Vector3(0, 1, 0).applyQuaternion(this.jet.group.quaternion.clone().invert()), { q: head, zoom, middle: () => 540 }, this.glass.textures, this.zoom.texture);
    this.hemisphere.intensity = was;
  }
  /** Soft light, a finer surface and the full shape of the land up to 32 km. Not in the retro picture, and not where the land cover is missing. */
  private soften() { const on = !!this.terrain.cover && !this.pixelated; this.terrain.wide = on; GROUND.groundOn.value = on ? 1 : 0; }
  preload(at: Vec3) { this.soften(); this.terrain.cover?.refine(this.wooded, Infinity); this.terrain.update(at, Infinity); }

  render(pos: Vec3, att: Quat, view: View, time: number, dt: number, state: { /** 0 in to 1 out */ wheels: number; burning: boolean; /** 0 idle to 1, or null when the engine is off. */ power: number | null; heading: number; surfaces: Surfaces }, scene: Scene) {
    const q = new THREE.Quaternion(att.x, att.y, att.z, att.w);
    const jetPos = new THREE.Vector3(pos.x, pos.y, pos.z);
    const eye = jetPos.clone();
    const inside = isCockpit(view);
    if (view !== 'flyby') this.flybyPos = null;
    if (view !== 'track') this.head = null;
    if (view !== 'tactical') this.facing = null;
    const seat = inside ? scene.seat ?? null : null, jump = !this.seated || seat === 'still';
    this.seated = !!seat;
    if (seat) {
      const h = this.head3d;
      eye.add(new THREE.Vector3(EYE.x, EYE.y, EYE.z).applyQuaternion(q));
      if (view === 'track') {
        const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(q), from = jump ? q : q.clone().multiply(new THREE.Quaternion().copy(h.q as THREE.Quaternion));
        const want = scene.look ? new THREE.Vector3(scene.look.x, scene.look.y, scene.look.z).sub(eye).normalize() : ahead, home = q.clone().invert();
        // Only as far round as a pilot can turn
        const now = (this.head?.dir.clone() ?? new THREE.Vector3(0, 0, -1).applyQuaternion(from)).applyQuaternion(home), can = reach(overSill(want.applyQuaternion(home)), now, this.shoulder);
        this.shoulder = can.side;
        this.follow(q, new THREE.Vector3(can.dir.x, can.dir.y, can.dir.z).applyQuaternion(q), seat === 'still' ? 1 : dt, from);
        h.follow(q.clone().invert().multiply(this.camera.quaternion), dt, jump);
      } else h.turn(view as Glance, dt, jump);
      const { x, y, z, w } = h.q, { lean } = h;
      this.camera.quaternion.copy(q).multiply(new THREE.Quaternion(x, y, z, w));
      // Leaning moves the eye past the wings and tail as well, not only past the cockpit.
      eye.add(new THREE.Vector3(lean.x, lean.y, lean.z).applyQuaternion(q));
    } else if (view === 'track') {
      eye.add(new THREE.Vector3(EYE.x, EYE.y, EYE.z).applyQuaternion(q));
      this.follow(q, scene.look ? new THREE.Vector3(scene.look.x, scene.look.y, scene.look.z).sub(eye).normalize() : new THREE.Vector3(0, 0, -1).applyQuaternion(q), dt);
    } else if (inside) {
      const turn = { front: 0, left: Math.PI / 2, right: -Math.PI / 2, rear: Math.PI }[view as 'front'];
      eye.add(new THREE.Vector3(EYE.x, EYE.y, EYE.z).applyQuaternion(q));
      this.camera.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    } else {
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(q);
      if (scene.film) eye.set(scene.film.eye.x, scene.film.eye.y, scene.film.eye.z);
      else if (view === 'weapon' && scene.shot) eye.set(scene.shot.eye.x, scene.shot.eye.y, scene.shot.eye.z);
      else if (view === 'chase') {
        // Start behind the jet, and never lag so far that the camera ends up in front of it.
        if (!this.chasing || this.chaseDir.dot(fwd) < -0.5) this.chaseDir.copy(fwd);
        this.chaseDir.lerp(fwd, 1 - Math.exp(-dt * 4)).normalize();
        const back = this.chaseDir.clone().multiplyScalar(-20).add(new THREE.Vector3(0, 5, 0));
        const side = new THREE.Vector3(-back.z, 0, back.x).normalize();
        back.applyAxisAngle(side, this.orbit.pitch).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.orbit.yaw);
        eye.add(back);
      } else if (view === 'tactical') {
        // On the far side of the jet from what matters, so that both are in the picture.
        const to = scene.duel ? new THREE.Vector3(scene.duel.x, scene.duel.y, scene.duel.z).sub(jetPos).normalize() : fwd;
        if (!this.facing) this.facing = to.clone(); else this.facing.lerp(to, 1 - Math.exp(-dt * 5));
        if (this.facing.lengthSq() < 0.01) this.facing.copy(to);
        this.facing.normalize();
        eye.addScaledVector(this.facing, -24).add(new THREE.Vector3(0, 6, 0));
      } else {
        if (!this.flybyPos || this.flybyPos.distanceTo(jetPos) > 420) {
          this.flybyPos = jetPos.clone().addScaledVector(fwd, 260).add(new THREE.Vector3(fwd.z * 28, 8, -fwd.x * 28));
        }
        eye.copy(this.flybyPos);
      }
      if (!scene.film) eye.y = Math.max(eye.y, groundHeight(eye.x, eye.z) + 3);
      if (this.indoors && view === 'chase' && !scene.film) this.keepIn(eye);
      this.camera.position.set(0, 0, 0);
      this.camera.up.set(0, 1, 0);
      const target = jetPos.clone().sub(eye);
      if (view === 'chase') target.addScaledVector(fwd, 30 * Math.max(0, 1 - Math.hypot(this.orbit.yaw, this.orbit.pitch) * 2));
      if (view === 'tactical' && this.facing) target.addScaledVector(this.facing, 60);
      if (view === 'weapon' && scene.shot) {
        // A bomb falls almost straight down, where the sky is no help to tell what is up.
        const { look, up } = scene.shot;
        target.set(look.x, look.y, look.z).sub(eye); this.camera.up.set(up.x, up.y, up.z);
      }
      if (scene.film) target.set(scene.film.look.x, scene.film.look.y, scene.film.look.z).sub(eye);
      this.camera.lookAt(target);
      if (scene.film?.head) { const { x, y, z, w } = scene.film.head; this.camera.quaternion.copy(q).multiply(new THREE.Quaternion(x, y, z, w)); }
    }
    this.chasing = view === 'chase';
    // The flyby camera zooms to keep the jet readable as it passes.
    this.camera.fov = scene.film ? scene.film.fov : view === 'flyby' ? THREE.MathUtils.clamp(2 * Math.atan(28 / eye.distanceTo(jetPos)) * 180 / Math.PI, 8, FOV) : seat ? fovAt(this.head3d.zoom) : FOV;
    this.camera.near = scene.film?.middle !== undefined ? 0.04 : 0.5;
    this.camera.updateProjectionMatrix();
    // In the forward view the horizon sits at the head-up display, not mid-screen.
    if (seat) this.camera.setViewOffset(1920, 1080, 0, 540 - this.head3d.middle(layout.hud.center[1]), 1920, 1080);
    else if (view === 'front') this.camera.setViewOffset(1920, 1080, 960 - layout.hud.center[0], 540 - layout.hud.center[1], 1920, 1080);
    else if (scene.film?.middle !== undefined) this.camera.setViewOffset(1920, 1080, 0, 540 - scene.film.middle, 1920, 1080);
    else if (scene.shift) this.camera.setViewOffset(1920, 1080, scene.shift, 0, 1920, 1080);
    else this.camera.clearViewOffset();

    this.eye.copy(eye);
    this.tend(eye, dt); this.soften();
    this.terrain.update(eye, 2, scene.spot);
    this.terrain.cover?.grove(this.terrain.group, eye, scene.grove ?? null);
    const look = this.paint(eye.y), lines = Number(this.size), far = this.foggy ? THICK.far : look.far;
    LIGHT.sunEye.value.copy(eye);
    this.clouds.update(eye, time, this.foggy);
    // Under a closed cloud there is no sun to throw a clear shadow.
    const sharp = !this.foggy && (this.weather !== 'cloud' || eye.y > cloudTop()) && !this.dawn;
    this.sun.position.copy(look.light); this.sun.target.position.set(0, 0, 0);
    this.near.update(eye, new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion), look.light, groundHeight(eye.x, eye.z), sharp, dt);
    this.town.draw(eye, look.lamps, far, lines);
    this.runway.draw(eye, look.lamps ? 1 : 0, Math.max(far, 6000), lines);
    this.airfield.position.set(-eye.x, -eye.y, -eye.z);
    // From far away the base is a few pixels: its buildings are not worth drawing then.
    for (const o of this.airfield.userData.near as THREE.Object3D[]) o.visible = Math.hypot(eye.x - 300, eye.z - 400) < 22000;
    this.water.move(eye, time);
    // Following something, you see your own wings and tail, which tells you where the nose is.
    this.jet.left = !!scene.left;
    this.jet.group.visible = scene.left !== 'gone' && (!inside || !!seat || view === 'track' || view === 'rear');
    if (this.left !== (scene.film?.middle !== undefined)) this.jet.boarding = this.left = !this.left;
    this.jet.fromSeat = !!seat || !!scene.film?.head || view === 'rear' || view === 'track';
    this.jet.group.position.copy(jetPos).sub(eye);
    this.jet.group.quaternion.copy(q);
    this.extras(scene.film, jetPos, q, eye, time);
    this.jet.update(state.wheels, state.burning, time, state.power);
    this.jet.roll(pos, standing(pos), dt);
    this.jet.steer(state.surfaces, dt);
    this.jet.hurt(scene.hurt);
    this.debris.take('own', pos, q, this.jet.shed, time);
    this.jet.setStores(scene.stores);
    this.station.position.set(STATION.x, groundHeight(STATION.x, STATION.z), STATION.z).sub(eye);
    this.station.visible = !!region.station && this.station.position.length() < 60000;
    this.dirt.update(eye);
    let raised = 0;
    if (this.abroad) {
      // From further away the ground is drawn more coarsely, so the pavement lies higher above it, with everything that stands there.
      const { group, at } = this.abroad, d = Math.hypot(at.x - eye.x, at.z - eye.z), close = scene.spot && Math.hypot(scene.spot.x - at.x, scene.spot.z - at.z) < 1500;
      raised = close ? 0 : THREE.MathUtils.clamp((d - 9000) / 1500, 0, 6);
      group.position.set(at.x, group.userData.base + raised, at.z).sub(eye);
      group.visible = d < 45000;
    }
    const runners: Runner[] = [];
    for (const kind of Object.keys(MODELS) as Kind[]) {
      const pool = this.models[kind], planes = scene.planes.filter(p => p.kind === kind);
      while (pool.length < planes.length) { const m = MODELS[kind](); pool.push(m); this.scene.add(solid(m.group, true, false)); }
      pool.forEach((m, i) => {
        const p = planes[i], tiny = TINY[kind];
        m.group.visible = !!p;
        if (!p) return;
        m.group.position.set(p.pos.x, p.pos.y, p.pos.z).sub(eye);
        if (this.abroad && (p.wheels || kind === 'mocksu34') && Math.hypot(p.pos.x - this.abroad.at.x, p.pos.z - this.abroad.at.z) < 1300) m.group.position.y += PAVED + raised;
        m.group.quaternion.set(p.att.x, p.att.y, p.att.z, p.att.w);
        if (tiny) m.group.scale.setScalar(this.grown(kind, m.group.position.length()));
        // Grow upwards from the waterline, or the wake sinks below the sea.
        if (kind === 'boat' || kind === 'missileboat') {
          m.group.position.y += BOATS.height * (m.group.scale.x - 1);
          runners.push({ key: p.key, pos: p.pos, ahead: new THREE.Vector3(0, 0, -1).applyQuaternion(m.group.quaternion), still: !!(p.dead || p.still), grow: m.group.scale.x });
        }
        if (kind in HEIGHTS) m.group.position.y += HEIGHTS[kind as keyof typeof HEIGHTS] * (m.group.scale.x - 1);
        m.jet?.wear(p.nation ?? home());
        m.wear?.(p.nation ?? host());
        m.hurt?.(p.frame, !!p.dead && (p.wheels || kind === 'mocksu34'));
        m.tear?.(p.torn);
        // What falls off a jet on the ground stays there.
        const stands = p.wheels || kind === 'mocksu34' ? { y: m.group.position.y + eye.y - 2.4, burnt: !!p.dead } : undefined;
        if (m.shed) this.debris.take(p.key, p.pos, m.group.quaternion, m.shed, time, stands);
        m.update?.(time, p.dead, p.still, p.empty, p.wheels, p.left, p.down);
        m.jet?.update(p.gear ?? 0, !!p.burning, time, p.power ?? null);
        m.jet?.roll(p.pos, standing(p.pos), dt);
        if (m.jet && p.stick) {
          m.jet.steer(surfacesFor(p.stick, { vel: { x: 0, y: 0, z: -200 }, alpha: 0.05, flaps: 0, onGround: false }), dt);
          if (p.stores) m.jet.setStores(p.stores);
        }
        m.hatches?.(p.hatches ?? {}, dt);
        if (p.stick && m.heavy) m.heavy.steer(p.stick, !!p.burning, time, dt);
        if (p.stick && m.steer) m.steer(su35Surfaces(p.stick), !!p.burning, time, dt);
      });
    }
    for (const b of scene.effects?.breakups ?? []) this.debris.crumble(b, time, eye);
    this.debris.update(time, eye);
    this.wakes.update(runners, eye, time);
    const scars = scene.effects?.scars ?? [];
    // Where an aircraft came down or a bomb went off, no tree is left standing.
    if (this.scars.update(scars, eye)) { this.fallen = [...scars]; this.fell(); }
    this.holes.update(scene.effects?.holes ?? [], eye);
    const y0 = groundHeight(STATION.x, STATION.z), near = this.airfield.userData.near as THREE.Object3D[];
    const built = scene.effects?.buildings ?? NONE, bays = region.road && this.airfield.getObjectByName('road base') as THREE.Mesh | undefined;
    this.terrain.map?.hurt(built);
    this.rubble.update(built, eye);
    hurtJets(built.filter(b => b.jet !== undefined), (key, pos, turn, shed, burnt) => this.debris.take(key, pos, turn, shed, time, { y: FIELD.elevation, burnt }));
    this.ruins.update(built, [
      ...(bays ? [{ mesh: bays, at: bays.position, turn: bays.rotation.y }] : []),
      { mesh: near[0] as THREE.Mesh, at: { x: 0, y: 0, z: 0 } }, { mesh: this.station.children[0] as THREE.Mesh, at: { x: STATION.x, y: y0, z: STATION.z } },
      ...(this.abroad ? [{ mesh: this.abroad.group.children[0] as THREE.Mesh, at: { x: this.abroad.at.x, y: this.abroad.group.userData.base as number, z: this.abroad.at.z } }] : []),
    ], b => this.terrain.map?.walls(b.pos.x, b.pos.z) ?? []);
    this.effects.update(scene.effects, eye, scene.vel, time, scene.vapour, put => this.debris.smoke(put, eye, time));
    this.beacons(scene.planes, inside || scene.left === 'gone' ? null : { pos: jetPos, q }, eye, look, time);
    this.moving.draw(null, look.lamps ? 1 : 0, Math.max(far, 4000), lines);
    const ground = footing(pos.x, pos.z);
    this.shadow.visible = !inside && !covered(pos, this.berth) && scene.left !== 'gone' && pos.y - ground < 400 && !(sharp && this.near.on);
    this.shadow.position.set(pos.x, ground + (pos.y - ground < 4 ? 0.12 : 0.7), pos.z).sub(eye);
    this.shadow.rotation.y = -state.heading;
    this.glass.leisure.step(dt);
    if (seat || scene.film?.head) scene.glass?.();
    this.renderer.render(this.scene, this.camera);
  }
}

function makeSky() {
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthTest: false, depthWrite: false,
    uniforms: { low: { value: srgb(PALETTE.fog) }, mid: { value: srgb(PALETTE.skyMid) }, top: { value: srgb(PALETTE.skyTop) }, glow: { value: srgb(PALETTE.sun) }, disc: { value: srgb(0xfff2d1) }, stars: { value: 0 }, sun: { value: SUN }, wisps: { value: 0 }, wisp: { value: new THREE.Vector3() }, cover: { value: 0 }, dawn: { value: 0 }, smoothly: { value: 0 } },
    vertexShader: 'varying vec3 dir; void main() { dir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 dir; uniform vec3 low, mid, top, glow, disc, sun, wisp; uniform float cover, dawn, smoothly, stars, wisps;
      ${DITHER}
      float shade(float v, float n) { return smoothly > 0.5 ? clamp(v, 0.0, 1.0) : banded(v, n); }
      float cell(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float soft(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); return mix(mix(cell(i), cell(i + vec2(1, 0)), f.x), mix(cell(i + vec2(0, 1)), cell(i + 1.0), f.x), f.y); }
      void main() {
        vec3 d = normalize(dir);
        float h = shade(smoothstep(0.0, 0.75, d.y), 14.0);
        vec3 c = h < 0.35 ? mix(low, mid, h / 0.35) : mix(mid, top, (h - 0.35) / 0.65);
        float s = dot(d, sun);
        c = mix(c, glow, shade(smoothstep(0.86, 1.0, s) * smoothstep(0.0, 0.12, d.y) * 0.7, 8.0));
        float faint = 1.0;
        if (dawn > 0.0) {
          // First light: a band along the horizon, brightest where the sun is about to be, that also warms the sky above it.
          float side = dot(normalize(d.xz), normalize(sun.xz)) * 0.5 + 0.5, y = max(d.y, 0.0);
          float warm = clamp(pow(side, 5.0) * exp(-y * 13.0) * 0.95 + pow(side, 9.0) * exp(-y * 4.0) * 0.3, 0.0, 1.0);
          c = mix(c, glow, shade(warm, 10.0)); faint = 1.0 - smoothstep(0.05, 0.4, warm);
        }
        if (stars > 0.0 && d.y > 0.02) {
          // One possible star in each small patch of sky.
          vec3 a = abs(d); vec2 q = a.y > max(a.x, a.z) ? d.xz / a.y : a.x > a.z ? vec2(d.y, d.z) / a.x + 3.0 * sign(d.x) : vec2(d.y, d.x) / a.z + 7.0 * sign(d.z);
          vec2 g = q * 90.0, i = floor(g); float v = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5453);
          vec2 o = 0.25 + 0.5 * vec2(fract(v * 71.3), fract(v * 913.7));
          c += faint * stars * step(0.93, v) * (0.35 + 0.65 * fract(v * 517.0)) * (1.0 - smoothstep(0.0, 0.09, length(fract(g) - o))) * smoothstep(0.02, 0.3, d.y);
        }
        if (wisps > 0.0 && d.y > 0.03) {
          // Thin ice clouds very high up, drawn out by the wind
          vec2 p = d.xz / (d.y + 0.08); p = vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6); p += 0.5 * vec2(soft(p * 0.9), soft(p * 0.9 + 9.0));
          float n = soft(p * vec2(0.7, 2.4)) * 0.5 + soft(p * vec2(1.6, 6.5) + 4.0) * 0.3 + soft(p * vec2(3.5, 15.0) + 8.0) * 0.2;
          c = mix(c, wisp, wisps * shade(smoothstep(0.5, 0.85, n) * smoothstep(0.35, 0.65, soft(p * 0.45 + 20.0)), 8.0) * smoothstep(0.03, 0.25, d.y));
        }
        if (s > 0.9988) c = disc;
        // A trace of noise hides the last colour steps of the screen itself.
        c += smoothly * (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
        gl_FragColor = vec4(mix(c, low, cover), 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 24, 16), m);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  return sky;
}
