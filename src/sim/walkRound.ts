import type { Airframe, Part, State } from './airframe';
import { type Vec3, clamp, smooth, v3 } from './math';

/** Something to stop at beside the parked jet. Places are measured from the middle of the model: right, up and back. */
export interface Sight { /** Without one it is only holes in the skin. */ part: Part | null; state: State; look: Vec3; /** Where you stand on the ring round the jet: 0 is its right, a quarter turn its tail, half a turn its left. */ angle: number; /** How near, as a share of the ring. */ near: number; /** Height of the eye: you bend down for what is below. */ high: number }

/** The ring runs clear of the wing tips, the walls and what stands along them. */
const RING = { x: 5.9, z: 10.6, middle: 0.2 };
/** Metres a second, seconds at each place, and metres from one footstep to the next. */
export const WALK = { speed: 2.4, stay: 2.6, pace: 0.8 };
const STAND = -0.68, TURN = Math.PI * 2, LEFT = Math.PI;
/** Where each part shows its damage, from which state on, and from where you see it. The skin tears in the same places in gripenDamage.ts. */
const PLACES: { part: Part; from: 1 | 2; look: [number, number, number]; angle: number; near?: number; high?: number }[] = [
  { part: 'radar', from: 1, look: [0, -0.45, -7.1], angle: -1.1, near: 0.92 },
  { part: 'electrics', from: 1, look: [0.62, -0.35, -4.6], angle: -0.42, near: 0.78 }, { part: 'electrics', from: 2, look: [-0.64, -0.22, -4.4], angle: LEFT + 0.42, near: 0.78 },
  { part: 'fuselage', from: 1, look: [-1.18, -0.3, -0.6], angle: LEFT + 0.2, near: 0.85 }, { part: 'fuselage', from: 2, look: [1.18, -0.4, -0.4], angle: -0.2, near: 0.85 },
  // The wings from below and behind, where no missile hangs in the way
  { part: 'right', from: 1, look: [2.5, -0.1, 2.7], angle: 0.69, near: 0.72, high: -1.65 }, { part: 'left', from: 1, look: [-2.5, -0.1, 2.7], angle: LEFT - 0.69, near: 0.72, high: -1.65 },
  { part: 'hydraulics', from: 1, look: [0.1, -1.1, 3], angle: 0.42, near: 0.72, high: -1.75 }, { part: 'hydraulics', from: 2, look: [-0.8, -0.72, 3.7], angle: LEFT - 0.45, near: 0.78, high: -1.3 },
  { part: 'engine', from: 1, look: [-0.5, -0.1, 5.2], angle: LEFT - 0.8, near: 0.85 }, { part: 'engine', from: 2, look: [0.5, -0.15, 5.1], angle: 0.8, near: 0.85 },
  { part: 'tail', from: 1, look: [0, 1.5, 4.3], angle: 0.62 },
];
/** Of holes alone, no more places than these. */
const MOST = 3;

/** Everything there is to see from the floor, in the order in which you come to it on the shorter way round. */
export function sightsOf(f: Airframe): Sight[] {
  const all: Sight[] = PLACES.filter(p => f.state(p.part) >= p.from).map(p => ({ part: p.part, state: f.state(p.part), look: v3(...p.look), angle: p.angle, near: p.near ?? 1, high: p.high ?? STAND }));
  let holes = 0;
  for (const { at, way } of f.marks) {
    if (holes >= MOST) break;
    // What came down from above, or lies behind the canards and wings, is seen from the cockpit and not from the floor.
    if (way.y < -0.6 || at.y > 0.05 && at.z < 2.8 && at.z > -4) continue;
    const look = v3(at.x, at.y, -at.z), left = Math.abs(way.x) > 0.4 ? way.x > 0 : at.x < 0, side = Math.asin(clamp((look.z * 0.9 - RING.middle) / RING.z, -0.8, 0.8)), angle = left ? LEFT - side : side;
    if (all.some(s => Math.cos(s.angle - angle) > 0.5 && Math.hypot(s.look.x - look.x, s.look.y - look.y, s.look.z - look.z) < 2.2)) continue;
    all.push({ part: null, state: 0, look, angle, near: Math.abs(look.x) > 1.6 ? 1 : 0.82, high: way.y > 0.6 || at.y < -0.6 ? -1.4 : STAND }); holes++;
  }
  // What is only a step back from the ladder comes first, either way.
  const start = -0.66, on = (a: number, way: 1 | -1) => { const d = (((a - start) * way) % TURN + TURN) % TURN; return d > TURN - 0.4 ? d - TURN : d; };
  const far = (way: 1 | -1) => Math.max(0, ...all.map(s => on(s.angle, way))), way = far(1) <= far(-1) ? 1 : -1;
  return all.map(s => ({ ...s, angle: start + way * on(s.angle, way) })).sort((a, b) => (a.angle - b.angle) * way);
}

const spot = (angle: number, near: number, high: number) => v3(Math.cos(angle) * RING.x * near, high, RING.middle + Math.sin(angle) * RING.z * near);
/**
 * The walk past all of them, `t` seconds after you stood at `from` beside the ladder: where the eye is, what it looks at, at what you stand,
 * the metres you have gone, and how long all of it takes. `still`: you are simply there, without a moving camera.
 */
export function walk(sights: Sight[], from: Vec3, t: number, still = false) {
  const x = from.x / RING.x, z = (from.z - RING.middle) / RING.z;
  let was = { angle: Math.atan2(z, x), near: Math.hypot(x, z), high: from.y, look: v3(0, 0.1, -2.6) }, eye = from, look = was.look, at: Sight | null = null, begun = 0, gone = 0, lasts = 0;
  for (const s of sights) {
    const arc = Math.abs(s.angle - was.angle), long = arc * Math.hypot(RING.x, RING.z) / Math.SQRT2 + Math.abs(s.near - was.near) * 6, takes = still ? 0 : Math.max(1, long / WALK.speed), k = takes ? smooth(0, 1, (t - begun) / takes) : 1;
    if (t >= begun) {
      // Between two places you go back out to the ring and upright, if it is far enough.
      const out = Math.sin(Math.PI * k) * Math.min(1, arc / 0.5), mix = (a: number, b: number) => a + (b - a) * k, near = mix(was.near, s.near), high = mix(was.high, s.high);
      eye = spot(mix(was.angle, s.angle), near + (1 - near) * out, high + (STAND - high) * out); look = v3(mix(was.look.x, s.look.x), mix(was.look.y, s.look.y), mix(was.look.z, s.look.z));
      gone += long * k; if (!still) eye.y += 0.022 * Math.abs(Math.sin(gone / WALK.pace * Math.PI)) * Math.sin(Math.PI * k);
      at = k > 0.8 ? s : null;
    }
    begun += takes + WALK.stay; lasts = begun; was = s;
  }
  return { eye, look, at, gone, lasts };
}
