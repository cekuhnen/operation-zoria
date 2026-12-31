import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CLOSE } from '../src/cockpit/pages';
import { EYES, FADE, LOW } from '../src/sim/memory';
import { FLARES } from '../src/sim/underFire';
import { DEFENCE, JAMMER } from '../src/sim/groundFire';
import { LEVELS } from '../src/sim/levels';
import { INFRARED, RADAR } from '../src/sim/radar';
import { TOSS } from '../src/sim/toss';
import { APPROACH_RANGE } from '../src/sim/nav';
import { DRILLS } from '../src/sim/range';
import { GEAR_TIME, SPOOL } from '../src/sim/flight';

const html = readFileSync('src/screens/manual.html', 'utf8'), text = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('the pilot manual', () => {
  it('has a chapter for everything a new pilot asks about', () => {
    expect([...html.matchAll(/<article data-title="([^"]+)"/g)].map(m => m[1])).toEqual(['Take-off', 'The displays (MFD)', 'Radar', 'Selecting targets', 'Free-fall bombs', 'Evading SAMs and missiles', 'Landing', 'The main keys']);
  });
  it('shows twelve pictures that exist and say what they show', () => {
    const pictures = [...html.matchAll(/<img src="([^"]+)" width="\d+" height="\d+" alt="([^"]+)">/g)];
    expect(pictures).toHaveLength(12); expect(html.match(/<img/g)).toHaveLength(12);
    for (const [, file, alt] of pictures) { expect(existsSync(`public/${file}`), file).toBe(true); expect(alt.length).toBeGreaterThan(20); }
  });
  it('gives the numbers that the game uses', () => {
    const km = (m: number) => `${+(m / 1000).toFixed(1)} km`, ft = (m: number) => Math.round(m * 3.281);
    expect(text).toContain(`sees ${km(DEFENCE.see)} and shoots from ${DEFENCE.near / 1000} to ${km(DEFENCE.range)}`);
    expect(text).toContain(`Guns reach ${km(DEFENCE.gun.range)}`);
    expect(text).toContain(`For ${JAMMER.run} seconds the radar aims more slowly`); expect(text).toContain(`cools down for ${JAMMER.rest} seconds`); expect(text).toContain(`within ${km(JAMMER.near)} of the radar`);
    expect(text).toContain(`${LEVELS.cadet.aiming} seconds on Cadet, ${LEVELS.pilot.aiming} on Pilot and ${LEVELS.veteran.aiming} on Veteran`);
    expect(text).toContain(`drones and cruise missiles: ${km(EYES.drone)}`); expect(text).toContain(`helicopters: ${km(EYES.helicopter)}`); expect(text).toContain(`fighters: ${km(EYES.fighter)}, and larger jets such as the Su-34: ${km(EYES.striker)}`); expect(text).toContain(`the big Tu-95: ${km(EYES.bomber)}`);
    expect(text).toContain(`forgotten after ${FADE} seconds`); expect(text).toContain(`every ${LEVELS.cadet.report} seconds on Cadet, ${LEVELS.pilot.report} on Pilot and ${LEVELS.veteran.report} on Veteran`); expect(text).toContain(`lower than ${LOW.height} m is in only every third report`); expect(LOW.every).toBe(3);
    expect(text).toContain(`uses 2 of your ${FLARES.count}`);
    expect(text).toContain(`up to ${km(RADAR.range)}`); expect(text).toContain(`${RADAR.sweep} seconds`); expect(text).toContain(`about ${km(INFRARED.range)} from the side`);
    expect(text).toContain(`within ${km(APPROACH_RANGE)}`); expect(text).toContain(`They take ${GEAR_TIME} seconds`);
    expect(text).toContain(`it starts in ${SPOOL.start} seconds`); expect(text).toContain(`about half the ${SPOOL.start} seconds`);
    expect(text).toContain(`on AIR the picture is ${km(CLOSE.air)} wide, with squares of ${km(CLOSE.air / 3)}. On GND it is ${km(CLOSE.ground)} wide, with squares of ${CLOSE.ground / 3} m`);
    expect(text).toContain(`Hold X or the middle mouse button for ${TOSS.keep} seconds`);
    // "Above about 2,000 feet no pull is needed": below this the bomb has to be thrown.
    expect(Math.abs(ft(TOSS.low) - 2000)).toBeLessThan(50);
  });
  it('sends you to drills that the simulator has', () => {
    const drills = Object.values(DRILLS).map(d => d.name);
    for (const [, name] of html.matchAll(/Simulator &gt; ([^<]+)</g)) if (name !== 'Defence') expect(drills).toContain(name);
    expect(html).toContain('Simulator &gt; Bombing');
  });
});
