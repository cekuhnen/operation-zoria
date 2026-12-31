const DEG = Math.PI / 180;
export type Level = 'cadet' | 'pilot' | 'veteran';
/** What a level changes. The jet itself flies the same at every level. */
export const LEVELS: Record<Level, { name: string; text: string; /** Gun aiming help: how far off the lead mark it reaches, and which part of the error it takes away. */ assist: number; bend: number; /** Holding the trigger steers the nose onto an aircraft or drone: from how far off the mark, and with how much of the stick. */ steer: { reach: number; hand: number }; hits: number; identify: number; gap: number; press: number;
  /** Enemy fighters: how many, most G, aiming error in radians, missiles each, chance that a flare works, and how hard hits are on you. */
  foes: number; pull: number; aim: number; missiles: number; flare: number; hurt: number;
  /** Ground strike: seconds until the launchers fire, seconds the radar needs to aim, how low hides you (degrees above the horizon), guns, and missiles in stock. */
  deadline: number; aiming: number; hide: number; guns: number; stock: number;
  /** Chance that a radar hunter still hits a radar that has long been switched off, and that air defences shoot down a slow weapon. */
  hunter: number; stop: number; /** Chance that the transponder of a friend is broken. */ mute: number;
  /** Enemy aircraft you do not see: seconds between two reports, seconds until a fighter you lost is forgotten, and seconds until somebody warns you of one behind you. */
  report: number; fade: number; warn: number }> = {
  cadet: { name: 'Cadet', text: 'More aiming help and a gun that finds its mark, the power station takes two hits, fighters keep further away, one enemy fighter instead of two, slower air defences', assist: 2.2 * DEG, bend: 0.75, steer: { reach: 18 * DEG, hand: 0.95 }, hits: 2, identify: 2, gap: 40, press: 6, foes: 1, pull: 5.5, aim: 0.02, missiles: 1, flare: 0.3, hurt: 0.6, deadline: 780, aiming: 8, hide: 1.4, guns: 1, stock: 4, hunter: 0.9, stop: 0.15, mute: 0, report: 3, fade: 40, warn: 1 },
  pilot: { name: 'Pilot', text: 'The standard game', assist: 1.5 * DEG, bend: 0.5, steer: { reach: 14 * DEG, hand: 0.85 }, hits: 1, identify: 3, gap: 28, press: 9, foes: 2, pull: 6.75, aim: 0.012, missiles: 2, flare: 0.5, hurt: 1, deadline: 660, aiming: 5.5, hide: 1, guns: 2, stock: 6, hunter: 0.65, stop: 0.25, mute: 0.5, report: 5, fade: 25, warn: 2.5 },
  veteran: { name: 'Veteran', text: 'Little aiming help, no drone may get through, fighters come closer, turn harder and shoot better, quicker air defences', assist: 0.8 * DEG, bend: 0.25, steer: { reach: 8 * DEG, hand: 0.7 }, hits: 0, identify: 5, gap: 25, press: 14, foes: 2, pull: 8.1, aim: 0.007, missiles: 3, flare: 0.65, hurt: 1.25, deadline: 540, aiming: 4, hide: 0.7, guns: 3, stock: 12, hunter: 0.45, stop: 0.4, mute: 0.75, report: 8, fade: 15, warn: 5 },
};
export const isLevel = (x: unknown): x is Level => typeof x === 'string' && Object.hasOwn(LEVELS, x);
