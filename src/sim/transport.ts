import { TP84 } from './airframe';
import { ESCORT, type Job, flat } from './escort';
import { groundHeight } from './terrain';
import { v3 } from './math';

/** Open meadow in the north-east of Gotland. The nearest mapped house is 1 km away, and no lake is near. */
export const ZONE = { x: 29900, z: -10950 };
const START = 26000, HEIGHT = 1300, BEARING = Math.atan2(ZONE.x, -ZONE.z) * 180 / Math.PI;

/**
 * One Tp 84 Hercules brings supplies from the mainland and drops them by parachute in the north-east of Gotland. The crisis is invented.
 * It is slow and alone: losing it loses the mission. In return it is large and tough, and it goes on to the drop zone even when badly hit.
 */
export const TRANSPORT: Job = {
  ...ESCORT, start: START, safe: 5000, height: HEIGHT, speed: 140, hurt: 118, turn: 0.06,
  first: 88000, second: 46000, commit: 100000, gap: 8000, early: { cadet: 1, pilot: 2, veteran: 2 }, later: { cadet: 1, pilot: 1, veteran: 1 },
  round: 0.065, burst: 1.4, shock: [0.12, 0.42], flares: 0.4, fire: 14, burns: 0.4,
  planes: 1, plan: TP84, kind: 'tp84', reach: 11, near: 8, body: 24, boom: 34, stubborn: true, cargo: true, at: 420, descent: 15000,
  place(roll) {
    const goal = v3(ZONE.x, groundHeight(ZONE.x, ZONE.z) + 380, ZONE.z);
    return { goal, base: flat(BEARING + 176 + roll() * 12, START, HEIGHT), first: BEARING + 14 + roll() * 24, second: BEARING + 78 + roll() * 22 };
  },
  voice: 'TRANSPORT', label: 'TRANSPORT', name: () => 'TRANSPORT', who: () => 'The transport',
  words: {
    them: 'the transport', Them: 'Transport', one: 'the transport', launched: 'dropped its load', away: 'All pallets are out and the parachutes are open. Turning for home, stay with us',
    safe: 'We are safe from here. Thank you', limping: 'will make it from here. Thank you',
    failing: 'is badly hit and slower now, but they need this load. We go on', goingOn: 'is badly hit and slower now. Stay with us', down: 'is down. All five of the crew jumped and have good parachutes',
    lost: ['The transport was shot down'], never: 'The transport did not reach the drop zone',
    waiting: t => `Our transport ${t ? `passes over in ${t}` : 'is on its way to the drop zone'}. Take off and join it`, leg: t => t ? `drops in ${t}` : 'on its way home', home: 'The transport is safe. Return home and land', join: 'Follow STEER and join it',
  },
};
