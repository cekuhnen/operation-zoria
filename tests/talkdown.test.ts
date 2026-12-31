import { beforeEach, describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { fromHeadingPitch, v3 } from '../src/sim/math';
import { Radio } from '../src/sim/radio';
import { TALK } from '../src/sim/talkdown';
import { Tower } from '../src/sim/tower';
import { useRegion } from './heights';

beforeEach(() => useRegion('gotland'));
/** A jet that moves straight on, whatever the tower says. Heading in degrees, speed and sink in metres a second. */
function put(x: number, z: number, y: number, heading: number, speed: number, more: Partial<Flight> = {}, sink = 0) {
  const s = createFlight('air'), radio = new Radio(), tower = new Tower(radio), h = heading * Math.PI / 180;
  s.pos = v3(x, y, z); s.vel = v3(Math.sin(h) * speed, -sink, -Math.cos(h) * speed); s.att = fromHeadingPitch(h, 0); Object.assign(s, more);
  const fly = (seconds: number, move = true) => { for (let t = 0; t < seconds; t += STEP) { if (move) s.pos = v3(s.pos.x + s.vel.x * STEP, s.pos.y + s.vel.y * STEP, s.pos.z + s.vel.z * STEP); tower.step(s, STEP); radio.step(STEP); } };
  const said = () => radio.log.filter(c => c.from === 'TOWER').map(c => c.text);
  fly(0.1); tower.ask(s); fly(3);
  return { s, tower, fly, said };
}
/** On the 3 degree path this far before touchdown, wheels out. */
const path = (u: number, more: Partial<Flight> = {}, x = 0, up = 0, speed = 77) => put(x, u + 1100, 16 + u * 0.0524 + up, 0, speed, { gear: true, wheels: 1, ...more }, speed * 0.0524);

describe('the tower leads you in', () => {
  it('gives heading, height and speed, on the radio and in a line that stays', () => {
    const { s, tower, fly, said } = put(-9000, 20000, 3000, 0, 200);
    fly(8);
    expect(said()[0]).toBe('Runway 36, cleared to land. I lead you in');
    expect(said().join('\n')).toMatch(/Turn right, heading 0\d\d\. Come down to 2,000 feet\nSlow down to 250 knots/);
    expect(tower.line(s)).toMatch(/^TOWER: heading 0\d\d\n2,000 feet, 250 knots, wheels up$/);
    expect(tower.guide!.heading).toBeGreaterThan(30);
  });
  it('sends you out first when you are too near, and sees when you are lined up already', () => {
    const near = put(1000, 2000, 1500, 0, 130); expect(near.tower.guide!.stage).toBe('out'); expect(Math.abs(near.tower.guide!.orders.heading - 180)).toBeLessThan(30);
    expect(path(7000).tower.guide!.stage).toBe('final');
  });
  it('says what is wrong on the way down', () => {
    const hear = (p: ReturnType<typeof path>) => { p.fly(18); return p.said().slice(1).join('\n'); };
    expect(hear(path(7000))).not.toMatch(/Too|Come|Slow|wheels/i);
    expect(hear(path(7000, {}, 300))).toMatch(/Come left/); expect(path(7000, {}, 300).tower.guide!.heading).toBeGreaterThan(300); expect(hear(path(7000, {}, -300))).toMatch(/Come right/);
    expect(hear(path(7000, {}, 0, 200))).toMatch(/Too high\. Come down at [\d,]+ feet a minute/); expect(hear(path(7000, {}, 0, -130))).toMatch(/Too low/);
    expect(hear(path(7000, {}, 0, 0, 105))).toMatch(/Slow down to 150 knots/); expect(hear(path(7000, {}, 0, 0, 66))).toMatch(/Too slow\. More power/);
    expect(hear(path(7000, { gear: false, wheels: 0 }))).toMatch(/Wheels down now/);
  });
  it('sends you around with the wheels up, and leads you in again', () => {
    const p = path(3500, { gear: false, wheels: 0 });
    p.fly(30);
    expect(p.said().join('\n')).toMatch(/Your wheels are up! Lower them now/); expect(p.said().join('\n')).toMatch(/Your wheels are not down\. Go around/);
    expect(p.tower.guide!.stage).toBe('around'); expect(p.tower.line(p.s)).toMatch(/go around/);
    p.s.vel.y = 20; p.fly(16);
    expect(p.tower.guide!.stage).toBe('out'); expect(p.tower.cleared).toBe('landing');
  });
  it('never sends a jet around that has no engine', () => {
    const p = path(3000, { fuel: 0, spin: 0 }, 0, 250); p.fly(30);
    expect(p.said().join()).not.toMatch(/Go around|power/);
  });
  it('repeats an order that you do not follow less and less often, and all of them when you ask', () => {
    const p = put(-9000, 20000, 3000, 180, 128); p.fly(150, false);
    const turns = () => p.said().filter(t => /^Turn/.test(t)).length;
    expect(turns()).toBeGreaterThan(1); expect(turns()).toBeLessThan(6);
    const before = turns(); p.tower.ask(p.s); p.fly(4, false); expect(turns()).toBe(before + 1);
  });
  it('lets you go when you fly away', () => {
    const p = put(0, 25000, 2000, 180, 200); p.s.pos.z = TALK.leave + 100; p.fly(1);
    expect(p.tower.guide).toBeNull(); expect(p.tower.cleared).toBeNull(); expect(p.tower.line(p.s)).toBe(''); expect(p.said().at(-1)).toMatch(/Call again/);
  });
  it('stops when you ask it to, and starts again when you call', () => {
    const p = put(-9000, 20000, 3000, 0, 200); p.fly(8);
    expect(p.tower.stop(p.s)).toBe(true);
    expect(p.tower.guide).toBeNull(); expect(p.tower.line(p.s)).toBe(''); expect(p.tower.hint(p.s)).toBe(''); expect(p.tower.cleared).toBe('landing');
    p.fly(40, false); expect(p.said().at(-1)).toBe('Understood. You are still cleared to land');
    expect(p.tower.stop(p.s)).toBe(false);
    p.tower.ask(p.s); p.fly(3, false); expect(p.tower.guide).not.toBeNull();
  });
  it('takes back a question that has no answer yet', () => {
    const s = createFlight('air'), t = new Tower(new Radio()); s.pos = v3(0, 700, 12000); t.ask(s);
    expect(t.stop(s)).toBe(true); for (let i = 0; i < 300; i++) t.step(s, STEP);
    expect(t.cleared).toBeNull(); expect(t.guide).toBeNull();
  });
  it('stays quiet in training, where the lesson leads', () => {
    const s = createFlight('air'), t = new Tower(new Radio(), false); s.pos = v3(0, 700, 12000); t.ask(s); for (let i = 0; i < 200; i++) t.step(s, STEP);
    expect(t.cleared).toBe('landing'); expect(t.guide).toBeNull();
  });
});
