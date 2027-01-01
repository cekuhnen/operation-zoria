import { type Flight, axes, running } from './flight';
import { type Vec3, len, v3 } from './math';
import { EXITS, TAXIWAY } from './paving';
import { SHELTER, SHELTERS, berthOf, covered } from './shelter';
import { FIELD } from './terrain';
export { EXITS, TAXIWAY };

/** Where you stand in your shelter after a flight: metres east of the runway's middle and south of it. You roll in nose first, towards the east. */
export const HOME = { name: 'shelter 3', x: 240, z: SHELTER.z, /** Where it is good to stop. */ from: 231, to: 249, side: 4, /** The lamps that tell you when to stop. */ lamps: 256 };
const PLACES = new Map(SHELTERS.map((z, i) => [z, z === HOME.z ? HOME : { ...HOME, name: `shelter ${i + 1}`, z }]));
/** Where you belong: shelter 3, or shelter 2 if you fly as Two with a friend. */
export const placeOf = (s: Flight) => PLACES.get(berthOf(s))!;
const EDGE = FIELD.halfWidth + 14;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** On the ground of your own airfield, after a flight. */
export const backHome = (s: Flight) => s.onGround && s.flown && !s.crashed && Math.abs(s.pos.x) < 600 && Math.abs(s.pos.z) < 2100;
/** Standing where you belong. */
export const inPlace = (s: Flight) => { const p = placeOf(s); return backHome(s) && len(s.vel) < 0.5 && s.pos.x > p.from && s.pos.x < p.to && Math.abs(s.pos.z - p.z) < p.side; };

/** The next point to roll to, what it is, and its name on the displays. */
export function next(s: Flight): Step {
  const p = placeOf(s), v = len(s.vel), { x, z } = s.pos, { fwd } = axes(s.att), to = (px: number, pz: number, what: string) => ({ at: v3(px, FIELD.elevation, pz), what, sign: pz === p.z ? p.name.toUpperCase() : px === TAXIWAY ? 'TAXIWAY' : 'EXIT' }), line = EXITS.find(e => Math.abs(z - e) < 45);
  if (x < EDGE) {
    // Nobody turns off at full speed.
    if (line !== undefined && v < 25) return to(TAXIWAY, line, 'the taxiway');
    // The next line ahead at which you can be slow enough. With none ahead, the nearest one behind.
    const far = (e: number) => (e - z) * Math.sign(fwd.z || -1), e = EXITS.filter(q => far(q) > v * v / 8).sort((a, b) => far(a) - far(b))[0] ?? [...EXITS].sort((a, b) => Math.abs(a - z) - Math.abs(b - z))[0];
    return to(0, e, 'the yellow line off the runway');
  }
  if (x < TAXIWAY - 16) return to(TAXIWAY, line ?? Math.min(EXITS[1], Math.max(EXITS[0], z)), 'the taxiway');
  if (x < TAXIWAY + 26 && Math.abs(z - p.z) > 20) return to(TAXIWAY, p.z, `the line to ${p.name}`);
  // Past it, or beside it: a jet cannot roll backwards, so round once more.
  if (x > p.to || x > p.from - 45 && Math.abs(z - p.z) > p.side * 2) return to(TAXIWAY, p.z, `the line to ${p.name} once more`);
  // First straight in front of the doors, then in.
  return to(x < 200 ? 214 : p.x, p.z, p.name);
}
/** From the shelter to the runway. `hold`: where you stop before the runway and call the tower, short of the two yellow bars. `ends`: so near the bars you ask for the take-off. */
export const OUT = { line: EXITS[2], hold: 62, ends: 90 };
/** You began in the shelter and have not flown yet. */
export const outbound = (s: Flight) => s.door !== undefined && s.onGround && !s.flown && !s.crashed && !linedUp(s);
/** Metres beside the middle line at which you take off: Two stands left of Lead. */
const laneOf = (s: Flight) => berthOf(s) === SHELTER.z ? 0 : -15;
/** At the bars before the runway, or past them. */
export const atBars = (s: Flight) => s.pos.x < OUT.ends;
/** On the runway and pointing along it, either way. The mission begins here. */
export const linedUp = (s: Pick<Flight, 'pos' | 'att' | 'onGround'>) => { const { fwd } = axes(s.att); return !s.onGround || Math.abs(s.pos.x) < FIELD.halfWidth && Math.abs(s.pos.z) < FIELD.halfLength && Math.abs(fwd.x) < 0.3; };
/** The next point on the way out. */
export function nextOut(s: Flight): Step {
  const { x, z } = s.pos, own = berthOf(s), lane = laneOf(s), to = (px: number, pz: number, what: string, sign: string): Step => ({ at: v3(px, FIELD.elevation, pz), what, sign });
  if (x > TAXIWAY + 16) return to(TAXIWAY, Math.abs(z - own) < 25 ? own : z, 'the taxiway', 'TAXIWAY');
  if (x > TAXIWAY - 25 && Math.abs(z - OUT.line) > 16) return to(TAXIWAY, OUT.line, 'the yellow line to the runway', 'TO RUNWAY');
  if (x > OUT.hold + 3) return to(OUT.hold, OUT.line, 'the two yellow bars', 'BARS');
  // The left side is found within a short way, the middle has the whole runway.
  return x > FIELD.halfWidth - 8 + lane ? to(lane, OUT.line, 'the runway', 'RUNWAY') : to(lane, z - (lane ? 80 : 500), 'the runway', 'RUNWAY');
}
/** The way to the runway, in one line. `cleared`: the tower lets you take off. */
export function wayOut(s: Flight, cleared: boolean): string {
  if ((s.door ?? 1) < 1 && covered(s.pos, s.berth)) return `${s.starting || s.spin >= 1 ? 'The doors are opening' : 'The doors open when the engine starts'}. Shift+L puts you on the runway at once`;
  const to = nextOut(s);
  if (Math.abs(s.pos.x) < FIELD.halfWidth) return laneOf(s) ? 'Line up on the left side of the runway, beside Lead' : 'Line up along the runway. The mission begins there';
  if (atBars(s) && !cleared) return s.pos.x > OUT.hold + 12 ? headed(s, to) : 'Wait at the yellow bars';
  return headed(s, atBars(s) && s.pos.x > FIELD.halfWidth ? { ...to, at: v3(laneOf(s), FIELD.elevation, OUT.line), what: 'the runway' } : to);
}
interface Step { at: Vec3; what: string; sign: string }
/** Which way to turn for it, and how far it is. */
function headed(s: Flight, { at, what }: Step) {
  const { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = wrap(Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z));
  return `${Math.abs(off) < 0.2 ? 'Straight on' : Math.abs(off) > 2.4 ? 'Turn round' : off < 0 ? 'Turn left' : 'Turn right'} to ${what}, ${Math.round(Math.hypot(dx, dz) / 10) * 10} m`;
}
/** The way to your place, in one line. */
export function wayIn(s: Flight): string {
  const p = placeOf(s);
  if (inPlace(s)) return s.awake <= 0 ? 'Parked, and everything is off. Well done\nPress O to open the canopy, or look right (3) and pull the handle' : running(s) ? `You are in ${p.name}. Press Shift+S to switch everything off` : 'The engine is off. POWER goes off last';
  const { at, what } = next(s), { fwd } = axes(s.att), dx = at.x - s.pos.x, dz = at.z - s.pos.z, off = wrap(Math.atan2(dx, -dz) - Math.atan2(fwd.x, -fwd.z));
  if (what === p.name && Math.abs(off) < 0.2) return `Straight on into ${p.name}, ${Math.round(p.x - s.pos.x)} m. Slowly, and stop at the red lamp`;
  return headed(s, { at, what, sign: '' });
}
/** The lamps at the end of your place: come on, slowly, stop. Dark while you are elsewhere. */
export function lamp(s: Flight): 'go' | 'slow' | 'stop' | null {
  const p = placeOf(s);
  if (!backHome(s) || s.awake <= 0 || Math.abs(s.pos.z - p.z) > 30 || s.pos.x < TAXIWAY + 5 || s.pos.x > p.lamps + 5) return null;
  return s.pos.x > p.x - 4 ? 'stop' : s.pos.x > p.x - 32 ? 'slow' : 'go';
}
