import { Airframe, type Part, type Plan } from './airframe';

/** Where something that stands on the ground was hit worst. `fire`: nowhere, but it burnt with what stood beside it. */
type Zone = 'left' | 'right' | 'middle' | 'rear' | 'front' | 'fire';
const ZONES: Partial<Record<Part, Zone>> = { left: 'left', right: 'right', engine: 'rear', engine2: 'rear', tail: 'rear', electrics: 'front', radar: 'front' };
/** What its fuel and its bombs leave of a jet that blows up there. 0: broken off. Everything else is damaged at least. */
const BROKEN = 0.2, SCORCHED = 0.5;
const WRECKS: Record<Zone, Partial<Record<Part, number>>> = {
  left: { left: 0, fuselage: BROKEN, fuel: BROKEN, engine: BROKEN, warhead: BROKEN }, right: { right: 0, fuselage: BROKEN, fuel: BROKEN, engine2: BROKEN, warhead: BROKEN },
  middle: { fuselage: 0, warhead: 0, fuel: BROKEN, hydraulics: BROKEN, left: BROKEN, right: BROKEN }, rear: { fuselage: 0, engine: BROKEN, engine2: BROKEN, tail: BROKEN },
  front: { radar: BROKEN, electrics: BROKEN, fuselage: BROKEN, fuel: BROKEN, warhead: BROKEN }, fire: { fuselage: BROKEN, fuel: BROKEN, tail: BROKEN, left: BROKEN, engine: BROKEN, warhead: BROKEN },
};
/** The mission counts five rough parts on a jet that stands there. Which of them each part of the real jet belongs to, and how much of its damage it takes. */
const OF: Partial<Record<Part, [Part, number]>> = { fuselage: ['warhead', 1], fuel: ['warhead', 0.9], electrics: ['electrics', 1], radar: ['electrics', 0.85], engine: ['engine', 1], engine2: ['engine', 1], tail: ['engine', 0.85] };

interface Look { frame: Airframe; /** The engine that was hit first. */ side: 'engine' | 'engine2' | null; key: string }
const LOOKS = new WeakMap<Airframe, Look>();
/**
 * How a parked jet with this damage looks, part by part: `plan` is the real jet, or what the mission counts if that is the same. Nothing of it changes what the mission does.
 * `gone`: it has blown up, or burnt with what stood beside it.
 */
export function parkedLook(was: Airframe, plan: Plan, gone: boolean): Airframe {
  let look = LOOKS.get(was);
  if (!look) LOOKS.set(was, look = { frame: new Airframe(plan), side: null, key: '' });
  const key = `${gone} ${was.plan.map(s => was.condition(s.part)).join()}`;
  look.frame.marks = was.marks;
  if (key === look.key) return look.frame;
  look.key = key;
  // Seen from behind, one engine lies on each side: only the one that was hit shows it.
  if (!look.side && was.condition('engine') < 1) look.side = was.marks.some(m => m.at.z < -4 && m.at.x > 0) ? 'engine2' : 'engine';
  const now = new Map(plan.map(({ part }) => {
    const [from, share] = was.has(part) ? [part, 1] as const : OF[part] ?? [part, 1];
    return [part, part.startsWith('engine') && plan.some(s => s.part === 'engine2') && !was.has('engine2') && look.side !== part ? 1 : 1 - (1 - was.condition(from)) * share];
  }));
  if (gone) {
    const worst = was.plan.map(s => s.part).sort((a, b) => was.condition(a) - was.condition(b))[0], wreck = WRECKS[was.condition(worst) < 1 ? ZONES[worst] ?? 'middle' : 'fire'];
    for (const [part, c] of now) now.set(part, Math.min(c, wreck[part] ?? SCORCHED));
    // Only one thing breaks off. What else is hit as badly is still there, in pieces.
    for (const part of ['fuselage', 'left', 'right'] as const) if (now.get(part) === 0 && wreck[part] !== 0) now.set(part, BROKEN);
  }
  look.frame.wearAs(plan.map(s => now.get(s.part)!), false);
  return look.frame;
}
