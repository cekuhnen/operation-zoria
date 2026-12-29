import { STEP_SECONDS } from '../audio/theme';
import { type Quat, type Vec3, clamp, fromHeadingPitch, lerp, qmul, smooth, v3 } from './math';
import { cloudTop } from './skies';
import { FIELD } from './terrain';
import { EYE } from '../cockpit/seat';

/**
 * The opening film, "Before dawn", one alarm start: a contact on the radar scope, the shelter, the cockpit, the take-off into the cloud,
 * the bomber above it in the last of the night with you beside it, then the sunrise.
 * Every cut falls on a bar of the music, and the sun comes up on its loudest one.
 */
export const BAR = 16 * STEP_SECONDS;
/** Darkness and wind before the first chord. */
const LEAD = 12 * STEP_SECONDS;
/** The bar of the music on which the film begins, and the one on which it peaks. */
const FIRST = 0, PEAK = 12, LAST = 24;
const bar = (n: number) => LEAD + (n - FIRST) * BAR;
export const TITLE_AT = bar(PEAK);
/** Who has seen the film starts here: the last look before the sun. */
export const SHORT_FROM = bar(PEAK - 2);
/** The film and the music end together, and both begin again. */
export const INTRO_SECONDS = bar(LAST);
/** Where the music stands at a moment of the film, in seconds from its beginning, and the first moment at which it is heard. */
export const musicAt = (t: number) => t - LEAD + FIRST * BAR, MUSIC_FROM = FIRST * BAR;

/** The scenes on the ground, each with the bar on which it begins. Above the clouds follows on bar 6. */
export type Scene = 'scope' | 'lamps' | 'door' | 'cockpit' | 'runway' | 'climb' | 'air';
const SCENES: [Scene, number][] = [['scope', 0], ['lamps', bar(1)], ['door', bar(2)], ['cockpit', bar(3)], ['runway', bar(4)], ['climb', bar(5)], ['air', bar(6)]];
export const ABOVE_FROM = bar(6);
/** A moment inside each scene that is drawn in 3D, to prepare them all. */
export const FILM_CUTS = SCENES.slice(1).map(s => s[1] + 1);
/** The seconds of the flight above the clouds began to count a little before you see it. */
const ALOFT = ABOVE_FROM - LEAD;

/** Metres from the bomber: ahead, to its right (away from the sun), up. */
type Spot = [ahead: number, right: number, up: number];
interface Shot { from: number; /** The camera rides with the bomber, or with you. */ on: 'bear' | 'own'; eye: [Spot, Spot]; look: [Spot, Spot]; fov: [number, number] }
const SHOTS: Shot[] = [
  { from: ABOVE_FROM, on: 'own', eye: [[-34, 9, 7], [-25, -7, 3]], look: [[200, -8, 5], [200, -34, 4]], fov: [46, 40] },
  { from: bar(8), on: 'bear', eye: [[46, -30, 0], [35, -38, 6]], look: [[2, 6, 0], [14, 10, 0]], fov: [44, 42] },
  { from: SHORT_FROM, on: 'bear', eye: [[-60, 130, -5], [-76, 152, -8]], look: [[7, 0, 9], [7, 0, 9]], fov: [38, 38] },
];
const LINES: { from: number; to: number; text: string }[] = [
  { from: 1.9, to: bar(1) - 0.1, text: 'Unknown aircraft, heading south. No answer.' },
  { from: bar(1) + 0.9, to: bar(2), text: 'Go and look.' },
  { from: TITLE_AT + 2.5, to: Infinity, text: 'Зоря: the star, and the dawn.' },
];

const START = v3(-24000, 270, 2000), SPEED = 200;
/** Towards the sun, seen from above: south-east, on the bomber's left. */
export const SUN_SIDE = { x: 0.88, z: 0.475 };

/** Your place beside the bomber: you come up from behind and below, slowly at the end. */
function beside(t: number): Spot {
  return [lerp(-900, 25, smooth(-7, 14.5, t)) + 1.5 * Math.sin(t * 0.31), lerp(120, 46, smooth(4, 14, t)) + 0.8 * Math.sin(t * 0.47), lerp(-50, 2, smooth(0, 11, t)) + 0.6 * Math.sin(t * 0.83)];
}
// Flying south: ahead is +z and right is -x.
const place = (from: Vec3, [ahead, right, up]: Spot): Vec3 => v3(from.x - right, from.y + up, from.z + ahead);
const roll = (q: Quat, bank: number): Quat => qmul(q, { x: 0, y: 0, z: -Math.sin(bank / 2), w: Math.cos(bank / 2) });
const between = ([a, b]: [Spot, Spot], k: number): Spot => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

export interface Frame {
  scene: Scene; /** Seconds since this scene began. */ at: number;
  bear: { pos: Vec3; att: Quat } | null; own: { pos: Vec3; att: Quat; heading: number; /** 1 is down. */ wheels: number; burning: boolean };
  eye: Vec3; look: Vec3; fov: number;
  /** In the cockpit: how far the head is turned to the left and up, in radians, and how far the throttle is pushed. */ head: { yaw: number; pitch: number } | null; throttle: number;
  /** 0 deep night, 1 the sun stands above the clouds. */ dawn: number;
  /** 1 is black. */ dark: number;
  line: string; /** How far the title has come up. */ title: number;
  /** Loudness of the bomber's propellers and of your own engine, 0 to 1. */ hum: number; engine: number;
}
const lineAt = (t: number) => LINES.find(l => t >= l.from && t < l.to)?.text ?? '';
/** On and from the runway. The camera stands beside it as you pass, then flies behind you. */
function ground(scene: Scene, at: number, t: number): Frame {
  const y = FIELD.elevation + 2.4, L = FIELD.halfLength, base = { scene, at, bear: null, dawn: 0, line: lineAt(t), title: 0, hum: 0, head: null, throttle: 1 };
  // Black under the scope, which is drawn over it; a quick blink at each cut.
  const cut = 1 - clamp(at / 0.22, 0, 1), up = (pitch: number, bank = 0): Quat => roll(fromHeadingPitch(0, pitch), bank);
  if (scene === 'runway') {
    const run = 62 * at + 6 * at * at, off = Math.max(0, at - 1.45), pitch = 0.2 * smooth(0.95, 2.1, at), pos = v3(0, y + 5.5 * off * off, L - 420 - run), eye = v3(15, FIELD.elevation + 1.5, L - 420 - 128);
    // Your eyes are a little late, as a jet at this speed always is.
    const late = Math.max(0, at - 0.07), r = 62 * late + 6 * late * late;
    return { ...base, own: { pos, att: up(pitch), heading: 0, wheels: 1, burning: true }, eye, look: v3(0, pos.y + 1, L - 420 - r), fov: lerp(44, 30, smooth(1.8, 3.3, at)), dark: cut, engine: 1 };
  }
  if (scene === 'climb') {
    const pitch = 0.46, v = 165, pos = v3(0, FIELD.elevation + 265 + v * Math.sin(pitch) * at, -3000 - v * Math.cos(pitch) * at), att = up(pitch, 0.12 * Math.sin(at * 0.9));
    const eye = v3(lerp(19, 14, at / BAR), pos.y - lerp(7, 9, at / BAR), pos.z + lerp(21, 24, at / BAR));
    return { ...base, own: { pos, att, heading: 0, wheels: 1 - smooth(-1, 2, at), burning: true }, eye, look: v3(1, pos.y + 2, pos.z - 2), fov: 48, dark: Math.max(cut, smooth(2.35, 3.2, at)), engine: 1 - 0.75 * smooth(2.2, 3.3, at) };
  }
  // In the shelter and in the cockpit you sit at the end of the runway.
  const pos = v3(0, y, L - 120), k = smooth(0.7, 2.5, at), inside = scene === 'cockpit', sit = v3(EYE.x, pos.y + EYE.y, pos.z + EYE.z);
  return {
    ...base, own: { pos, att: up(0), heading: 0, wheels: 1, burning: false }, eye: sit, look: v3(0, sit.y, sit.z - 100), fov: 50,
    head: inside ? { yaw: lerp(0.02, 0.5, k), pitch: lerp(-0.3, -0.62, k) } : null, throttle: inside ? smooth(1.75, 2.9, at) : 0,
    dark: scene === 'scope' ? 1 : cut, engine: inside ? 0.18 + 0.6 * smooth(1.9, 3.3, at) : 0,
  };
}
export function introAt(time: number): Frame {
  const now = clamp(time, 0, INTRO_SECONDS), [scene, from] = SCENES.filter(s => now >= s[1]).pop() ?? SCENES[0];
  if (scene !== 'air') return ground(scene, now - from, now);
  const shot = SHOTS.filter(s => now >= s.from).pop() ?? SHOTS[0], end = SHOTS[SHOTS.indexOf(shot) + 1]?.from ?? INTRO_SECONDS, t = now - ALOFT, title = TITLE_AT - ALOFT;
  const bear = v3(START.x, cloudTop() + START.y + 1.2 * Math.sin(t * 0.4), START.z + t * SPEED);
  const spot = beside(t), next = beside(t + 0.1), after = beside(t + 0.2), own = place(bear, spot);
  // The nose follows the path, and sliding sideways needs a little bank.
  const drift = (next[1] - spot[1]) * 10, push = (after[1] - 2 * next[1] + spot[1]) * 100, climb = (next[2] - spot[2]) * 10, speed = SPEED + (next[0] - spot[0]) * 10;
  const heading = Math.PI + Math.atan2(drift, speed);
  // The last shot begins quickly and then hardly moves, for as long as the title stands.
  const last = shot === SHOTS[SHOTS.length - 1], k = last ? 1 - Math.exp(-(now - shot.from) / 14) : clamp((now - shot.from) / (end - shot.from), 0, 1);
  const base = shot.on === 'own' ? own : bear;
  // Out of the cloud slowly, then quick cuts.
  const fresh = shot === SHOTS[0] ? 1 - smooth(ABOVE_FROM, ABOVE_FROM + 1.8, now) : 1 - clamp((now - shot.from) / 0.25, 0, 1);
  return {
    scene, at: now - from,
    bear: { pos: bear, att: roll(fromHeadingPitch(Math.PI, 0.02), 0.012 * Math.sin(t * 0.37)) },
    own: { pos: own, att: roll(fromHeadingPitch(heading, 0.045 + climb / speed), Math.atan(push / 9.81) + 0.015 * Math.sin(t * 0.9)), heading, wheels: 0, burning: false },
    eye: place(base, between(shot.eye, k)), look: place(base, between(shot.look, k)), fov: lerp(shot.fov[0], shot.fov[1], k), head: null, throttle: 0.6,
    dawn: t < title ? 0.62 * (t / title) ** 1.6 : 0.62 + 0.38 * (1 - Math.exp(-(t - title) / 7)),
    dark: Math.max(fresh, smooth(INTRO_SECONDS - 2.5, INTRO_SECONDS - 0.3, now)),
    line: lineAt(now), title: smooth(TITLE_AT, TITLE_AT + 0.9, now),
    hum: smooth(ABOVE_FROM, bar(8), now) * (last ? 0.6 : 1), engine: 0,
  };
}
