import { inUnits } from './units';

/** Whether the player uses the controls on the screen rather than the keyboard. */
export const ways = { touch: false };

/** Every sentence that names a key, said for a touch screen. Earlier rules win. */
const RULES: [RegExp, string | ((...found: string[]) => string)][] = [
  // The search camera and the circle
  [/Arrow keys move the camera, \+ and - zoom\. Shift\+F ends/g, 'The stick moves the camera, or tap the picture. ZOOM is on the right'], [/Click in the picture to move the camera, \+ and - zoom\. Shift\+O circles, Shift\+F ends/g, 'Tap the picture to move the camera. ZOOM and CIRCLE are on the right'],
  [/Arrow keys move the camera, \+ and - zoom, Space marks\. Shift\+F ends/g, 'The stick moves the camera, or tap the picture. ZOOM and MARK are on the right'], [/The arrow keys move the camera/g, 'The stick moves the camera'], [/ \(Shift\+F\)/g, ' (SEARCH)'], [/\bShift\+F\b/g, 'SEARCH'], [/\bShift\+O\b/g, 'CIRCLE'], [/\bSpace marks\b/g, 'MARK marks'], [/\bmark them with Space\b/g, 'mark them with MARK'], [/\bMark what you find with Space\b/g, 'Tap MARK on what you find'],
  // The tower, the wheels and the wingman
  [/Press L to ask the tower for/g, 'Tap TOWER to ask for'], [/ \(L\)/g, ' (TOWER)'], [/Shift\+L puts/g, 'TO RUNWAY puts'],
  [/\bPress G\b/g, 'Tap GEAR'], [/\bpress G\b/g, 'tap GEAR'], [/ \(G\)/g, ' (GEAR)'], [/\bPress J\b/g, 'Tap TWO'], [/\bJ brings\b/g, 'NEXT DRILL brings'], [/\bHold J\b/g, 'Hold TWO'], [/\bhold J\b/g, 'hold TWO'],
  // The pages of the displays
  [/\b[Pp]ress [06789] for ([^.(]*) \((\w+)\)/g, 'Tap $2 for $1'], [/\bPress Enter for the debriefing/g, 'Tap TOWER for the debriefing'], [/\bPress O to open the canopy(, or look right \(3\) and pull the handle)?/g, 'Tap CANOPY to open the canopy'], [/\bPress Enter for the plan/g, 'Tap PLN for the plan'], [/\bPress 8 to\b/g, 'Tap THR to'], [/\bPress M to change the range of the map/g, 'Tap the map to change its range'],
  [/changes on the AIR and GND pages: press 6 or 7/g, 'changes on the AIR and GND pages'], [/on the (AIR|GND) page: press [67]/g, 'on the $1 page: tap $1'],
  [/\bPress Z\b/g, 'Tap the camera picture'], [/\bPress Tab\b/g, 'Tap x1'],
  [/\bShift\+Q finds/g, 'A tap on the map finds'],
  // Defence
  [/\b(P|p)ress H\b/g, 'tap FLARES CHAFF'], [/\bPress O for the jammer/g, 'Tap JAM for the jammer'], [/press B for the afterburner/g, 'slide the throttle to BURN'],
  [/\b(P|p)ress Shift\+E\b/g, (_, p) => `${p === 'P' ? 'T' : 't'}ap EJECT`], [/Press any key to go on/g, 'Tap to go on'],
  // Power and brakes
  [/Press Shift\+S to switch everything off/g, 'Tap ENGINE, then POWER, to switch everything off'], [/press Shift\+C(, or open WEAPONS and press it)?/g, 'tap WEAPONS'],
  [/press Shift\+S to start it/g, 'tap START ENGINE'], [/Press Shift\+S to start the engine, then hold W until it runs at full power\. It stays there when you let go/g, 'Tap START ENGINE, then slide the throttle on the left up to FULL. It stays there when you let go'],
  [/Hold W until the engine runs at full power\. It stays there when you let go/g, 'Slide the throttle on the left up to FULL. It stays there when you let go'],
  [/hold W for more power/g, 'more throttle'], [/W gives more power, S less/g, 'set your power with the throttle on the left'],
  [/Hold S for no power, and Space to brake/g, 'Throttle all the way down, and hold BRAKE'], [/hold S, and Space for the air brake/g, 'less throttle, and hold BRAKE'],
  [/: hold S\b/g, ': less throttle'], [/Throttle back \(S\)/g, 'Throttle back'], [/press Backspace for the extinguisher/g, 'tap FIRE BOTTLE'], [/with W and S\b/g, 'with the throttle'], [/A and D steer/g, 'the stick steers'],
  // The stick. "Down arrow" and "Up arrow" are also the ways to move it.
  [/\b(hold|tap) the (Down|Up) arrow/g, (_, how, way) => `${way === 'Down' ? 'pull the stick down' : 'push the stick up'}${how === 'tap' ? ' a little' : ''}`],
  [/roll with (Left|Right)/g, (_, way) => `push the stick to the ${way.toLowerCase()}`], [/hold Left or Right/g, 'push the stick to one side'],
  [/Let go of the arrow keys/g, 'Let go of the stick'],
  // Weapons
  [/\bU selects one/g, 'WEAPON selects one'], [/U changes the weapon, Q the target/g, 'Tap WEAPON or TARGET to change'], [/Q changes the target, U the weapon/g, 'Tap TARGET or WEAPON to change'],
  [/\bpress X for a picture/g, 'tap PHOTO for a picture'], [/\bPress X for a picture/g, 'Tap PHOTO for a picture'], [/\bX takes a picture/g, 'PHOTO takes a picture'],
  [/\bhold X\b/g, 'hold LAUNCH'], [/\bPress again to cancel/g, 'Tap again to cancel'], [/LOCK: press X/g, 'LOCK: tap LAUNCH'], [/\bpress X\b/g, 'tap MARK'], [/ \(X\)/g, ' (MARK)'], [/\bX marks\b/g, 'MARK chooses'],
  [/\bhold C\b/g, 'hold GUN'], [/ \(C\)/g, ' (GUN)'], [/ \(J\)/g, ' (TWO)'], [/ \(H\)/g, ''], [/ \(O\)/g, ' (JAM)'], [/ \(full stop\)/g, ' (on the AIR page)'],
  [/\b(P|p)ress Q\b/g, 'tap TARGET'], [/\bQ switches between/g, 'STORE switches between'], [/\bQ (changes|chooses|for)\b/g, 'TARGET $1'],
  [/\bPress E until STEER shows/g, 'Tap the steering window until it shows'], [/\bpress E to go home/g, 'tap the steering window to go home'],
  [/Press any key or click/g, 'Tap'],
];

export function forTouch(text: string): string {
  for (const [from, to] of RULES) text = text.replace(from, to as string);
  // A rule may have put a small letter where a sentence begins.
  return text.replace(/(^|[.\n] ?)(tap|pull|push)\b/g, (m: string) => m.replace(/[a-z]/, c => c.toUpperCase()));
}
/** The sentence as this player should read it. */
export const said = (text: string) => inUnits(ways.touch ? forTouch(text) : text);
