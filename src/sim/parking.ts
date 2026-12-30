import { type Flight, axes, running } from './flight';
import { type Vec3, len, v3 } from './math';
import { FIELD } from './terrain';

/** Your place on the apron, beside those of your wingmen: metres east of the runway's middle and south of it. You roll in towards the east. */
export const PLACE = { name: 'place 4', x: 285, z: 500, /** Where it is good to stop. */ from: 270, to: 300, side: 6, /** The lamps that tell you when to stop. */ lamps: 318 };
/** The yellow lines off the runway, and the taxiway they lead to. */
export const EXITS = [-150, 1150], TAXIWAY = 170;
const EDGE = FIELD.halfWidth + 14;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** On the ground of your own airfield, after a flight. */
export const backHome = (s: Flight) => s.onGround && s.flown && !s.crashed && Math.abs(s.pos.x) < 600 && Math.abs(s.pos.z) < 2100;
/** Standing where you belong. */
export const inPlace = (s: Flight) => backHome(s) && len(s.vel) < 0.5 && s.pos.x > PLACE.from && s.pos.x < PLACE.to && Math.abs(s.pos.z - PLACE.z) < PLACE.side;

/** The next point to roll to, what it is, and its name on the displays. */
export function next(s: Flight): { at: Vec3; what: string; sign: string } {
  const { x, z } = s.pos, { fwd } = axes(s.att), to = (px: number, pz: number, what: string) => ({ at: v3(px, FIELD.elevation, pz), what, sign: px === PLACE.x || pz === PLACE.z ? PLACE.name.toUpperCase() : px === TAXIWAY ? 'TAXIWAY' : 'EXIT' }), line = EXITS.find(e => Math.abs(z - e) < 45);
  if (x < EDGE) {
    if (line !== undefined) return to(TAXIWAY, line, 'the taxiway');
    // The next line ahead. With none ahead, the nearest one behind.
    const far = (e: number) => (e - z) * Math.sign(fwd.z || -1), e = EXITS.filter(q => far(q) > 0).sort((a, b) => far(a) - far(b))[0] ?? [...EXITS].sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
    return to(0, e, 'the yellow line off the runway');
  }
  if (x < TAXIWAY - 16) return to(TAXIWAY, line ?? Math.min(EXITS[1], Math.max(EXITS[0], z)), 'the taxiway');
  if (x < TAXIWAY + 26 && Math.abs(z - PLACE.z) > 20) return to(TAXIWAY, PLACE.z, `the line to ${PLACE.name}`);
  // Past it, or beside it: a jet cannot roll backwards, so round once more.
  if (x > PLACE.to || x > PLACE.from - 45 && Math.abs(z - PLACE.z) > PLACE.side * 2) return to(TAXIWAY, PLACE.z, `the line to ${PLACE.name} once more`);
  return to(PLACE.x, PLACE.z, PLACE.name);
}
/** The way to your place, in one line. */
export function wayIn(s: Flight): string {
  if (inPlace(s)) return s.awake <= 0 ? 'Parked, and everything is off. Well done' : running(s) ? `You are in ${PLACE.name}. Press Shift+S to switch everything off` : 'The engine is off. POWER goes off last';
  const { at, what } = next(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, d = Math.hypot(dx, dz), off = wrap(Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z));
  const turn = Math.abs(off) < 0.2 ? 'Straight on' : Math.abs(off) > 2.4 ? 'Turn round' : off < 0 ? 'Turn left' : 'Turn right';
  if (what === PLACE.name && Math.abs(off) < 0.2) return `Straight on into ${PLACE.name}, ${Math.round(d)} m. Stop at the red lamp`;
  return `${turn} to ${what}, ${Math.round(d / 10) * 10} m`;
}
/** The lamps at the end of your place: come on, slowly, stop. Dark while you are elsewhere. */
export function lamp(s: Flight): 'go' | 'slow' | 'stop' | null {
  if (!backHome(s) || s.awake <= 0 || Math.abs(s.pos.z - PLACE.z) > 30 || s.pos.x < TAXIWAY + 5 || s.pos.x > PLACE.lamps + 5) return null;
  return s.pos.x > PLACE.x - 4 ? 'stop' : s.pos.x > PLACE.x - 32 ? 'slow' : 'go';
}
