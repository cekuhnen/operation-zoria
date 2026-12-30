import { STEP_SECONDS } from '../audio/theme';
import { G } from './flight';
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
  { from: bar(8), on: 'bear', eye: [[46, -30, 11], [35, -38, 9]], look: [[2, 6, 1], [14, 10, 0]], fov: [44, 42] },
  { from: bar(PEAK - 2), on: 'bear', eye: [[-60, 130, -5], [-76, 152, -8]], look: [[7, 0, 9], [7, 0, 9]], fov: [38, 38] },
];
const LINES: { from: number; to: number; text: string }[] = [
  { from: 1.9, to: bar(1) - 0.1, text: 'Unknown aircraft, heading south. No answer.' },
  { from: bar(1) + 0.9, to: bar(2), text: 'Go and look.' },
  { from: TITLE_AT + 2.5, to: Infinity, text: 'Зоря: the star, and the dawn.' },
];

const START = v3(-24000, 270, 2000), SPEED = 200;
/** Towards the sun, seen from above: south-east, on the bomber's left. */
export const SUN_SIDE = { x: 0.88, z: 0.475 };

/** Like smooth(), but the push itself also begins and ends at nothing: a jet that follows it never snaps from one bank to another. */
const ease = (lo: number, hi: number, x: number) => { const k = clamp((x - lo) / (hi - lo), 0, 1); return k * k * k * (k * (6 * k - 15) + 10); };
/** Your place beside the bomber: you come up from behind and below, slide in towards it, and settle. */
function beside(t: number): Spot {
  return [lerp(-700, 25, ease(-7, 16.5, t)) + 1.5 * Math.sin(t * 0.31), lerp(120, 46, ease(3.2, 14.8, t)) + 0.8 * Math.sin(t * 0.47), lerp(-50, 2, ease(-1, 12.5, t)) + 0.6 * Math.sin(t * 0.83)];
}
// Flying south: ahead is +z and right is -x.
const place = (from: Vec3, [ahead, right, up]: Spot): Vec3 => v3(from.x - right, from.y + up, from.z + ahead);
const roll = (q: Quat, bank: number): Quat => qmul(q, { x: 0, y: 0, z: -Math.sin(bank / 2), w: Math.cos(bank / 2) });
const between = ([a, b]: [Spot, Spot], k: number): Spot => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

interface Own { pos: Vec3; att: Quat; heading: number; /** 1 is down. */ wheels: number; burning: boolean; /** What the pilot's hand does, for the canards and elevons: 1 is all the way back, or right. */ stick: { pitch: number; roll: number }; alpha: number }
/** How a jet must sit in the air to fly this path: the nose a little above it, more when it pulls, and the wings banked into every turn. */
function poseOn(path: (t: number) => Vec3, t: number) {
  const pose = (t: number) => {
    const h = 0.08, a = path(t - h), b = path(t), c = path(t + h), vx = (c.x - a.x) / 2 / h, vy = (c.y - a.y) / 2 / h, vz = (c.z - a.z) / 2 / h;
    const flat = Math.hypot(vx, vz), speed = Math.hypot(flat, vy), heading = Math.atan2(vx, -vz), climb = Math.atan2(vy, flat);
    // What the wings must carry: the bend of the path and the weight, seen to the right of the path and above it.
    const ax = (a.x + c.x - 2 * b.x) / h / h, ay = (a.y + c.y - 2 * b.y) / h / h + G, az = (a.z + c.z - 2 * b.z) / h / h;
    const right = ax * Math.cos(heading) + az * Math.sin(heading), ahead = ax * Math.sin(heading) - az * Math.cos(heading), over = ay * Math.cos(climb) - ahead * Math.sin(climb);
    const load = Math.hypot(right, over) / G;
    return { heading, climb, load, bank: Math.atan2(right, over), alpha: 0.045 * load * (200 / speed) ** 2 };
  };
  const now = pose(t), turn = (pose(t + 0.1).bank - pose(t - 0.1).bank) / 0.2, bank = now.bank + 0.012 * Math.sin(t * 0.9) + 0.006 * Math.sin(t * 2.3);
  // The angle of attack lifts the nose towards the top of the jet, so in a bank it also points a little into the turn.
  const side = now.alpha * Math.sin(bank) / Math.cos(now.climb), att = roll(fromHeadingPitch(now.heading + side, now.climb + now.alpha * Math.cos(bank)), bank);
  return { att, heading: now.heading, alpha: now.alpha, stick: { pitch: clamp((now.load - 1) * 0.35, -0.5, 0.7) + 0.02 * Math.sin(t * 1.9), roll: clamp(turn * 0.8, -0.7, 0.7) + 0.02 * Math.sin(t * 2.3) } };
}
/** The take-off, seconds after the cut: how fast, how steeply up, and how far and high that has brought you. */
const RUN = { speed: 62, gain: 12 }, runAt = (at: number) => RUN.speed * at + RUN.gain / 2 * at * at, liftAt = (at: number) => 0.2 * ease(1.2, 4.2, at);
/** Into the cloud: you pull up, then roll left towards the bomber. */
const steep = (at: number) => lerp(0.33, 0.5, ease(-0.8, 2.6, at)), turned = (at: number) => -0.2 * ease(0.1, 4.6, at);
/** Add up a rate from the cut to this moment. */
const sum = (rate: (t: number) => number, to: number) => { const n = 40; let all = 0; for (let i = 0; i < n; i++) all += rate((i + 0.5) / n * to); return all * to / n; };
const CLIMB = 165;
const climbing = (at: number): Vec3 => v3(sum(t => CLIMB * Math.cos(steep(t)) * Math.sin(turned(t)), at), FIELD.elevation + 265 + sum(t => CLIMB * Math.sin(steep(t)), at), -3000 - sum(t => CLIMB * Math.cos(steep(t)) * Math.cos(turned(t)), at));

export interface Frame {
  scene: Scene; /** Seconds since this scene began. */ at: number;
  bear: { pos: Vec3; att: Quat } | null; own: Own;
  eye: Vec3; look: Vec3; fov: number;
  /** In the cockpit: how far the head is turned to the left and up, in radians, and how far the throttle is pushed. */ head: { yaw: number; pitch: number } | null; throttle: number;
  /** 0 deep night, 1 the sun stands above the clouds. */ dawn: number;
  /** 1 is black. */ dark: number;
  line: string; /** How far the title has come up. */ title: number;
  /** Loudness of the bomber's propellers and of your own engine, 0 to 1. */ hum: number; engine: number;
}
const lineAt = (t: number) => LINES.find(l => t >= l.from && t < l.to)?.text ?? '';
/** Metres from the middle of the jet back to its main wheels. */
const WHEELS_AFT = 1.3;
/** On and from the runway. The camera stands beside it as you pass, then flies behind you. */
function ground(scene: Scene, at: number, t: number): Frame {
  const y = FIELD.elevation + 2.4, L = FIELD.halfLength, base = { scene, at, bear: null, dawn: 0, line: lineAt(t), title: 0, hum: 0, head: null, throttle: 1 };
  // Black under the scope, which is drawn over it; a quick blink at each cut.
  const cut = 1 - clamp(at / 0.22, 0, 1), up = (pitch: number): Quat => fromHeadingPitch(0, pitch);
  if (scene === 'runway') {
    // The nose comes up first, turning on the main wheels; only then does the jet leave the ground.
    const nose = 0.17 * ease(0.6, 1.9, at), climb = liftAt(at), pitch = nose + 0.55 * climb;
    const place = (t: number) => v3(0, y + WHEELS_AFT * Math.sin(0.17 * ease(0.6, 1.9, t)) + sum(u => (RUN.speed + RUN.gain * u) * Math.sin(liftAt(u)), t), L - 420 - runAt(t));
    // Your eyes are a little late, as a jet at this speed always is.
    const pos = place(at), seen = place(Math.max(0, at - 0.07)), eye = v3(15, FIELD.elevation + 1.5, L - 420 - 128);
    const own: Own = { pos, att: up(pitch), heading: 0, wheels: 1, burning: true, alpha: pitch - climb, stick: { pitch: 0.75 * (smooth(0.35, 0.8, at) - 0.75 * smooth(1.3, 2.1, at)), roll: 0.03 * Math.sin(at * 5) } };
    return { ...base, own, eye, look: v3(0, seen.y + 1, seen.z), fov: lerp(44, 30, smooth(1.8, 3.3, at)), dark: cut, engine: 1 };
  }
  if (scene === 'climb') {
    const pos = climbing(at), k = ease(-1.2, 4.2, at);
    // The camera cannot quite keep up: you draw away from it, up and to the left.
    const eye = v3(pos.x + lerp(19, 17, k), pos.y - lerp(6, 11, k), pos.z + lerp(17, 34, k)), look = v3(pos.x + lerp(-3, 6, k), pos.y + lerp(4, -1, k), pos.z - 2);
    return { ...base, own: { pos, ...poseOn(climbing, at), wheels: 1 - smooth(-1, 2, at), burning: true }, eye, look, fov: 48, dark: Math.max(cut, smooth(2.35, 3.2, at)), engine: 1 - 0.75 * smooth(2.2, 3.3, at) };
  }
  // In the shelter and in the cockpit you sit at the end of the runway.
  const pos = v3(0, y, L - 120), k = smooth(0.7, 2.5, at), inside = scene === 'cockpit', sit = v3(EYE.x, pos.y + EYE.y, pos.z + EYE.z);
  return {
    ...base, own: { pos, att: up(0), heading: 0, wheels: 1, burning: false, alpha: 0, stick: { pitch: 0, roll: 0 } }, eye: sit, look: v3(0, sit.y, sit.z - 100), fov: 50,
    head: inside ? { yaw: lerp(0.02, 0.5, k), pitch: lerp(-0.3, -0.62, k) } : null, throttle: inside ? smooth(1.75, 2.9, at) : 0,
    dark: scene === 'scope' ? 1 : cut, engine: inside ? 0.18 + 0.6 * smooth(1.9, 3.3, at) : 0,
  };
}
export function introAt(time: number): Frame {
  const now = clamp(time, 0, INTRO_SECONDS), [scene, from] = SCENES.filter(s => now >= s[1]).pop() ?? SCENES[0];
  if (scene !== 'air') return ground(scene, now - from, now);
  const shot = SHOTS.filter(s => now >= s.from).pop() ?? SHOTS[0], end = SHOTS[SHOTS.indexOf(shot) + 1]?.from ?? INTRO_SECONDS, t = now - ALOFT, title = TITLE_AT - ALOFT;
  const bearAt = (t: number) => v3(START.x, cloudTop() + START.y + 1.2 * Math.sin(t * 0.4), START.z + t * SPEED), path = (t: number) => place(bearAt(t), beside(t));
  const bear = bearAt(t), own = path(t), spot = beside(t), late = beside(t - 0.5);
  // The last shot begins quickly and then hardly moves, for as long as the title stands.
  const last = shot === SHOTS[SHOTS.length - 1], k = last ? 1 - Math.exp(-(now - shot.from) / 14) : clamp((now - shot.from) / (end - shot.from), 0, 1);
  const base = shot.on === 'own' ? place(bear, [spot[0], late[1], late[2]]) : bear;
  // The camera behind you follows your slide a little late, so that you see yourself move.
  // Out of the cloud slowly, then quick cuts.
  const fresh = shot === SHOTS[0] ? 1 - smooth(ABOVE_FROM, ABOVE_FROM + 1.8, now) : 1 - clamp((now - shot.from) / 0.25, 0, 1);
  return {
    scene, at: now - from,
    bear: { pos: bear, att: roll(fromHeadingPitch(Math.PI, 0.02), 0.012 * Math.sin(t * 0.37)) },
    own: { pos: own, ...poseOn(path, t), wheels: 0, burning: false },
    eye: place(base, between(shot.eye, k)), look: place(base, between(shot.look, k)), fov: lerp(shot.fov[0], shot.fov[1], k), head: null, throttle: 0.6,
    dawn: t < title ? 0.62 * (t / title) ** 1.6 : 0.62 + 0.38 * (1 - Math.exp(-(t - title) / 7)),
    dark: Math.max(fresh, smooth(INTRO_SECONDS - 2.5, INTRO_SECONDS - 0.3, now)),
    line: lineAt(now), title: smooth(TITLE_AT, TITLE_AT + 0.9, now),
    hum: smooth(ABOVE_FROM, bar(8), now) * (last ? 0.6 : 1), engine: 0,
  };
}
