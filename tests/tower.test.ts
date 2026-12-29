import { beforeEach, describe, expect, it } from 'vitest';
import { type Flight, STEP, createFlight } from '../src/sim/flight';
import { loadout } from '../src/sim/loadout';
import { v3 } from '../src/sim/math';
import { Radio } from '../src/sim/radio';
import { Sortie } from '../src/sim/sortie';
import { Tower } from '../src/sim/tower';
import { useRegion } from './heights';

beforeEach(() => useRegion('lofoten'));
function make(from: 'runway' | 'air') {
  const s = createFlight(from), radio = new Radio(), tower = new Tower(radio), heard = new Set<string>();
  const wait = (seconds: number) => { for (let t = 0; t < seconds; t += STEP) { tower.step(s, STEP); radio.step(STEP); radio.calls.forEach(c => heard.add(`${c.from}: ${c.text}`)); } };
  wait(0.1);
  return { s, radio, tower, heard, wait };
}
const lift = (s: Flight) => { s.onGround = false; s.vel = v3(0, 5, -80); };
const down = (s: Flight, speed = 60) => { s.onGround = true; s.vel = v3(0, 0, -speed); };

describe('the tower', () => {
  it('clears a take-off a moment after you ask, and says nothing more', () => {
    const { s, tower, heard, wait } = make('runway');
    expect(tower.hint(s)).toMatch(/L .*take-off/);
    tower.ask(s);
    wait(1); expect(tower.cleared).toBeNull();
    wait(4); expect(tower.cleared).toBe('takeoff');
    expect(tower.hint(s)).toBe('');
    lift(s); wait(4);
    expect([...heard]).toEqual(['YOU: Ready for take-off', 'TOWER: Runway 36, cleared for take-off']);
    expect(tower.broken).toEqual([]);
  });
  it('lets you go without asking, but notices', () => {
    const { s, tower, wait } = make('runway');
    lift(s); wait(1); down(s); wait(1);
    expect(tower.broken).toEqual(['Took off without permission', 'Landed without permission']);
  });
  it('clears a landing only near the airfield, and tells you about the wheels', () => {
    const { s, tower, heard, wait } = make('air');
    s.pos = v3(0, 2000, 45000);
    tower.ask(s); wait(6);
    expect(tower.cleared).toBeNull();
    s.pos = v3(0, 700, 12000);
    expect(tower.hint(s)).toMatch(/landing/);
    tower.ask(s); wait(6);
    expect(tower.cleared).toBe('landing');
    expect([...heard].join()).toMatch(/45 kilometres away.*Runway 36, cleared to land. Check your wheels/);
  });
  it('counts a bounce or touch-and-go as one landing, and wants a new permission after a stop', () => {
    const { s, tower, wait } = make('air');
    s.pos = v3(0, 700, 12000);
    tower.ask(s); wait(3);
    s.pos = v3(0, 30, 800);
    down(s); wait(0.5); lift(s); wait(0.5); down(s); wait(0.5);
    expect(tower.broken).toEqual([]);
    down(s, 0); wait(0.5);
    expect(tower.cleared).toBeNull();
    lift(s); wait(0.5);
    expect(tower.broken).toEqual(['Took off without permission']);
  });
  it('writes it into the flight log and the debrief', () => {
    const s = createFlight('runway'), sortie = new Sortie({ kind: 'intercept', seed: 3, level: 'pilot' }, loadout(0));
    sortie.step(s, STEP); lift(s); sortie.step(s, STEP);
    const r = sortie.report(s);
    expect(r.events.map(e => e.text)).toContain('Took off without permission');
    expect(r.facts).toContainEqual(['Control tower', 'Took off without permission']);
  });
});

it('radio calls stay readable when the game runs faster', () => {
  const r = new Radio();
  r.pace = 4;
  r.say('TOWER', 'hello');
  for (let t = 0; t < 20; t += STEP) r.step(STEP);
  expect(r.calls).toHaveLength(1);
  for (let t = 0; t < 6; t += STEP) r.step(STEP);
  expect(r.calls).toHaveLength(0);
});
