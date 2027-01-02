import { type Quat, type Vec3, rotate, v3 } from '../sim/math';
import { displayBox, layout } from './layout';

/**
 * Where things are in the 3D cockpit, in metres from the pilot's eye: x right, y up, z back.
 * Pure numbers, so that what the pilot can see can be checked without drawing anything.
 */
export const FOCAL = 540 / Math.tan(25 * Math.PI / 180);
/** Sitting back: how large things still look, and at which height of the stage the horizon then sits. */
export const BACK = { zoom: 0.75, middle: 380 };
const [HX, HY] = layout.hud.center;
export const BOX = displayBox(layout.display.path);
/** The instrument panel leans away at the top, so that it faces the eye. */
export const PANEL = { y: -0.21, z: -0.78, tilt: 16 * Math.PI / 180 };
/** The main display on the panel: its middle, measured down the panel, and its size. */
export const SCREEN = { down: 0.1455, w: 0.6, h: 0.6 * (BOX.bottom - BOX.top) / BOX.w };
/**
 * The two small screens stand on pedestals of their own, nearer to the pilot than the main display. `x` and `down` say where on the panel
 * the pilot sees them; `near` is how far away they really are, as a part of the distance to that spot.
 */
export const CORNER = { x: 0.387, down: 0.2155, near: 0.885 };
/** The face of such a pedestal, from the middle of its screen: half its width, its top, and the lower outer corner, cut off to fit under the shield. The switches are in the space above the screen. */
export const FACE = { x: 0.057, top: 0.1125, low: 0.0845, flat: 0.03 };
/**
 * The shield over the panel is one folded black sheet: a flat top, a sloping shoulder, and a side plate that sweeps down and back towards
 * the pilot, where it goes on without a break as the side panel (`LINER`). `edge` has its folds on the right, x, y and z, along the edge nearest the pilot. From there the sheet
 * runs forward past the panel (`mid`) and on into the nose of the jet (`nose`), getting narrower and lower.
 */
type Fold = [x: number, y: number, z: number];
export const HOOD = {
  top: -0.163, lip: -0.655, face: 0.008,
  edge: [[0, -0.163, -0.655], [0.25, -0.163, -0.655], [0.335, -0.2, -0.655], [0.385, -0.255, -0.645], [0.43, -0.305, -0.585], [0.505, -0.305, -0.585]] as Fold[],
  mid: [[0, -0.173, -0.8], [0.255, -0.173, -0.8], [0.335, -0.203, -0.8], [0.385, -0.262, -0.8], [0.415, -0.31, -0.8], [0.43, -0.33, -0.8]] as Fold[],
  nose: [[0, -0.25, -1.2], [0.17, -0.25, -1.2], [0.23, -0.3, -1.2], [0.28, -0.38, -1.2], [0.33, -0.44, -1.2], [0.38, -0.47, -1.2]] as Fold[],
  /** Its front end, which dips under the skin of the nose. */
  tip: [[0, -0.42, -1.36], [0.16, -0.42, -1.36], [0.21, -0.44, -1.36], [0.25, -0.48, -1.36], [0.29, -0.51, -1.36], [0.33, -0.53, -1.36]] as Fold[],
};
/** The block of lit keys in the middle of the shield: its middle, its front face, and its size. */
export const KEYS = { y: -0.1615, z: -0.642, w: 0.345, h: 0.036 };
/** The flat box on the shield that carries the head-up display. Its top falls a little towards the nose: `top` at the front edge, above the key block, and `low` at the back. */
export const BASE = { w: 0.385, top: -0.1435, front: -0.636, low: -0.1605, back: -0.8 };
/**
 * The upper edge of the side panel on the right. It starts as the edge of the shield beside the main display and runs back past the pilot in one line,
 * inside the canopy rail and lower than it, so that the front and the sides of the cockpit are one piece.
 */
export const LINER: Fold[] = [HOOD.edge[3], HOOD.edge[4], [0.455, -0.33, -0.46], [0.462, -0.338, -0.25], [0.462, -0.34, 0.1], [0.455, -0.34, 0.395]];
export const WALL = 0.5, SILL = -0.215;
/** Ahead of the canopy the walls close in, first under the bow and then along the windscreen: the inner edge of the rail on the right. */
export const NOSE: Fold[] = [[WALL, SILL, -0.6], [0.425, -0.222, -0.7], [0.36, -0.4, -1.25]];
/** Behind the pilot's shoulders the walls close in as well, under a canopy shaped like a drop, until they meet the spine of the jet. */
export const TAIL: Fold[] = ([[0.1, 0.5], [0.3, 0.494], [0.5, 0.473], [0.7, 0.44], [0.9, 0.402], [1.1, 0.364], [1.34, 0.325]] as const).map(([z, x]) => [x, SILL, z]);
/** How far to the side the inner face of the wall is, this far along the cockpit. */
export function wallAt(z: number) {
  const line = z < 0 ? [...NOSE].reverse() : TAIL, i = Math.max(1, line.findIndex(p => p[2] >= z)), [a, b] = [line[i - 1], line[i]];
  if (z > line.at(-1)![2]) return line.at(-1)![0];
  return a[0] + (b[0] - a[0]) * Math.max(0, z - a[2]) / (b[2] - a[2]);
}
/** Where the pilot's eye is in the jet, measured from the middle of its model: under the canopy, where the head of the pilot is. */
export const EYE = v3(0, 0.62, -3.92);
/** The hoop at the end of the canopy, where the spine begins: half its width, its top, and how far back it stands. */
export const HOOP = { w: 0.325, top: 0.075, z: 1.31 };
/** The consoles beside the seat, tipped towards the pilot. They lie low beside the thighs, and in front they meet the pedestals of the small screens. */
export const DESK = { x: 0.355, y: -0.52, w: 0.19, from: -0.54, to: 0.36, tip: 0.14 };
/**
 * Between a pedestal and its console the metal is folded, not cut: a short steep strip and then a long slope that gets wider towards the pilot.
 * `fold` is the middle of the edge between the two on the right, `half` half its width, and `to` where the slope reaches the flat console.
 */
export const SLOPE = { fold: v3(0.333, -0.474, -0.562), half: 0.056, to: -0.39 };
/** Where the throttle stands along the ship: idle, and full power. It is ahead of the pilot's elbow all the way, so that an arm can work it. */
export const THROTTLE = { idle: -0.09, full: -0.36 };
/** The rear end of the cockpit, and the headrest behind the pilot. */
export const REAR = 1.34, HEADREST = { top: -0.02, z: 0.26 };

/**
 * The bow of the windscreen (inner) and the bow of the canopy (outer) are round hoops that rise from the canopy rail, round the same middle.
 * Both lean towards the nose at the top, as on the real jet, where it is about 25 degrees: with that much the mirrors would leave the view ahead.
 * `inner` and `outer` are their radii and `near` and `far` how far ahead they are level with the eye. `foot` is how much further out the inner one ends, to stand on the rail.
 */
export const BOW = { y: -0.215, inner: 0.435, outer: 0.503, lean: Math.tan(15 * Math.PI / 180), far: -0.58, near: -0.504, foot: 0.045 };
/** Where the canopy parts from the windscreen at this height, between the two bows. */
export const bowZ = (y: number) => (BOW.far + BOW.near) / 2 - BOW.lean * y;
/** How much further out the inner hoop is here than a round one. */
const splay = (turn: number) => BOW.foot * (1 - Math.max(0, Math.sin(turn))) ** 2;
/** A point between the hoops: `turn` up from the rail on the right, and how far from the inner hoop (0) to the outer one (1). Below the rail the hoops run straight down. */
export function onBow(turn: number, across: number): Vec3 {
  const at = (r: number, z: number, wide: number) => { const below = Math.min(turn, Math.PI - turn), c = below < 0 ? Math.sign(Math.cos(turn)) : Math.cos(turn), y = BOW.y + r * (below < 0 ? below : Math.sin(turn)); return [r * c + wide * Math.sign(c), y, z - BOW.lean * y]; };
  const a = at(BOW.inner, BOW.far, splay(turn)), b = at(BOW.outer, BOW.near, 0), mix = (i: number) => a[i] + (b[i] - a[i]) * across;
  return v3(mix(0), mix(1), mix(2));
}
/** The right mirror: a long piece of the ring between the hoops that follows their curve, its lower end the wider one. */
const MIRROR = Array.from({ length: 48 }, (_, i) => {
  const t = i / 48 * 2 * Math.PI, soft = (v: number, k: number) => Math.sign(v) * Math.abs(v) ** k, u = soft(Math.sin(t), 0.75);
  return onBow((41 + 13 * u) * Math.PI / 180, 0.52 + (0.35 - 0.06 * u) * soft(Math.cos(t), 0.6));
});
export const MIRROR_EDGE: [number, number][] = MIRROR.map(p => [p.x, p.y]);
/** How far away the glass of a mirror is at this point. */
export function mirrorZ(x: number, y: number) {
  const up = y - BOW.y; let turn = 0, across = 0.5;
  // The inner hoop is not quite round, so the place between the hoops is found step by step.
  for (let i = 0; i < 12; i++) { const side = Math.abs(x) - splay(turn) * (1 - across); turn = Math.atan2(up, side); across = (Math.hypot(side, up) - BOW.inner) / (BOW.outer - BOW.inner); }
  return onBow(turn, across).z;
}

/** A point on the panel: right, down from its top edge, and out towards the pilot. */
export function onPanel(right: number, down: number, out = 0): Vec3 {
  const c = Math.cos(PANEL.tilt), s = Math.sin(PANEL.tilt);
  return v3(right, PANEL.y - down * c + out * s, PANEL.z + down * s + out * c);
}
/**
 * The glass of the head-up display leans between two upright plates, its top towards the pilot: the foot and the tip of its right edge.
 * The plates are parallel, and only look as if they lean outwards. `arch` is how much higher the glass is in the middle than at the plates.
 */
export const SIGHT = { foot: v3(0.168, -0.158, -0.725), tip: v3(0.168, 0.1, -0.592), arch: 0.022 };
/**
 * The right plate from the side, as how far ahead of the eye and how high. A front leg that curves towards the pilot at the top, a strut along the glass
 * down to the rear foot, and a rear post for the second glass. `bend` are the two handles of the curve from the front foot to the tip.
 */
export const PLATE = {
  thick: 0.016, leg: [0.652, -0.09], bend: [[0.652, -0.02], [0.622, 0.05]], tip: [0.584, 0.102],
  rest: [[0.597, 0.109], [0.687, -0.066], [0.693, 0.103], [0.745, 0.002], [0.745, -0.165], [0.652, -0.165]],
  holes: [[[0.67, -0.146], [0.67, -0.062], [0.708, -0.135], [0.708, -0.146]], [[0.71, -0.082], [0.71, 0.049], [0.73, 0.01], [0.73, -0.112]]],
  /** The edge of the second glass, along the sloping top of the rear post. Its rim passes above the heading numbers. */
  second: [v3(0.168, 0.101, -0.695), v3(0.168, 0.002, -0.745)],
} as const;
/** The upper edge of a glass from left to right, arched in its own plane. The corners are its right edge, top and bottom. */
export const arched = (tip: Vec3, foot: Vec3, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const u = i / n * 2 - 1, k = SIGHT.arch * (1 - u * u) / Math.hypot(tip.y - foot.y, tip.z - foot.z); return v3(u * tip.x, tip.y + (tip.y - foot.y) * k, tip.z + (tip.z - foot.z) * k); });
/** The whole outline of the glass on the stage, with its arch. Marks on the world show everywhere inside it. */
export const sightEdge = (head?: Vec3) => [...arched(SIGHT.tip, SIGHT.foot), SIGHT.foot, v3(-SIGHT.foot.x, SIGHT.foot.y, SIGHT.foot.z)].map(p => toStage(p, head));
/** The corners of that glass on the stage without the arch: top left, top right, bottom right, bottom left. Scales and text keep inside it. */
export const sightGlass = (head?: Vec3) => ([[-1, SIGHT.tip], [1, SIGHT.tip], [1, SIGHT.foot], [-1, SIGHT.foot]] as const).map(([s, p]) => toStage(v3(s * p.x, p.y, p.z), head));
/**
 * The marks on the head-up display, in stage pixels from its middle. The side arcs run along the edge of the glass, with the numbers just inside them.
 * The pitch marks keep to the space between the numbers.
 */
export const ARC = 240, NUMBERS = 218, LINES = 210, PITCH = 96;
/** Scales and text look a little lower on the leaning glass. Less than its real lean would make them, so that they stay easy to read. */
const FLAT = 0.965;
/** How much wider the glass looks for every stage pixel further up, because it leans towards the pilot at the top. */
const LEAN = (() => { const [, [tx, ty], [bx, by]] = sightGlass(), slope = (tx - bx) / (by - ty); return slope / (bx - HX + slope * (by - HY)); })();
/**
 * Lays a mark on the leaning glass: from its place on an upright display, measured from the middle, to where it appears, and how wide and high it is there.
 * Upright lines then run parallel to the posts. Only for scales and text; marks that lie over the world outside must stay where the world is.
 */
export function onSight(x: number, y: number) { const down = y * FLAT, size = 1 / (1 + LEAN * down); return { x: x * size, y: down * size, size, tall: FLAT * size * size, skew: -LEAN * FLAT * x * size * size }; }
/**
 * Where a spot on the glass of the head-up display appears with the head at `head`, from where it is on the stage with the head at rest.
 * What is written on the glass moves with it when the pilot leans; what lies over the world outside does not.
 */
export function onLeaned(x: number, y: number, head: Vec3): [number, number] {
  const { foot, tip } = SIGHT, k = (tip.z - foot.z) / (tip.y - foot.y), right = (x - HX) / FOCAL, up = (HY - y) / FOCAL, far = (k * foot.y - foot.z) / (1 + k * up);
  return toStage(v3(right * far, up * far, -far), head);
}
/** The heading scale is part of a circle round a lower point, so that it lies flat under the top of the glass. */
export const DIAL = { down: 60, r: 188, label: 31 };
/** Where a point in the cockpit appears on the 1920x1080 stage, with the head at `head`. */
export function toStage(p: Vec3, head: Vec3 = v3(0, 0, 0)): [number, number] {
  const d = head.z - p.z;
  return [HX + FOCAL * (p.x - head.x) / d, HY - FOCAL * (p.y - head.y) / d];
}
/**
 * From a point of the stage, as seen with the head turned by `q`, to where the same thing is when looking ahead and leaning forward.
 * `middle` is the stage height of what is level with the eye. Null for what is beside or behind the pilot.
 */
export function straight(x: number, y: number, seen: { zoom: number; middle: number; q: Quat }): [number, number] | null {
  const f = FOCAL * seen.zoom, d = rotate(seen.q, v3((x - HX) / f, (seen.middle - y) / f, -1));
  return d.z < -0.05 ? [HX - FOCAL * d.x / d.z, HY + FOCAL * d.y / d.z] : null;
}
/** Where something about as far away as the mirrors is on the stage with the head at rest, from where it is with the head at `head`. */
export function fromRest([x, y]: [number, number], head: Vec3): [number, number] {
  const z = -0.62, d = head.z - z;
  return toStage(v3(head.x + (x - HX) / FOCAL * d, head.y + (HY - y) / FOCAL * d, z));
}
/** The point of the main display under a point of the stage, in the display's own stage-sized coordinates. */
export function toScreen(x: number, y: number, head: Vec3 = v3(0, 0, 0)): { x: number; y: number } | null {
  const dx = (x - HX) / FOCAL, dy = (HY - y) / FOCAL, s = Math.sin(PANEL.tilt), c = Math.cos(PANEL.tilt);
  // The ray (dx, dy, -1) meets the plane whose normal is (0, s, c).
  const facing = dy * s - c, t = ((PANEL.y - head.y) * s + (PANEL.z - head.z) * c) / facing;
  if (!(t > 0)) return null;
  const down = -(head.y + dy * t - PANEL.y) * c + (head.z - t - PANEL.z) * s;
  return { x: BOX.x + ((head.x + dx * t) / SCREEN.w + 0.5) * BOX.w, y: BOX.top + ((down - SCREEN.down) / SCREEN.h + 0.5) * (BOX.bottom - BOX.top) };
}
