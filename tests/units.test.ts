import { readFileSync, readdirSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { aloud } from '../src/audio/speaker';
import { aboveText, climbText, heightText, inUnits, setUnits, speedText, stepped, withUnits } from '../src/input/units';
import { said } from '../src/input/wording';

afterEach(() => setUnits('metric'));
const LEFT = /\b(knots?|feet|ft|kt|KT|FT|FPM)\b/;

describe('speed and height in the units of the player', () => {
  it('letters the displays', () => {
    expect([speedText(100), heightText(1000), climbText(-4.06), climbText(-0.01), aboveText(1520), aboveText(-1500), aboveText(20)]).toEqual(['360 KM/H', '1000 M', '-4.1 M/S', '0.0 M/S', '+1.5', '-1.5', '=']);
    expect(stepped(1012, 50, 100, Math.ceil)).toBe(1050);
    setUnits('air');
    expect([speedText(100), heightText(1000), climbText(-4.06), aboveText(1520), aboveText(20)]).toEqual(['194 KT', '3281 FT', '-700 FPM', '+5', '=']);
    expect(stepped(1012, 50, 100, Math.ceil)).toBe(3400);
  });
  it('gives round orders in metric', () => {
    expect(said('Turn left, heading 040. Come down to 2,000 feet')).toBe('Turn left, heading 040. Come down to 600 m');
    expect(said('Fly between 250 and 300 knots')).toBe('Fly between 460 and 560 km/h');
    expect(said('Start down now, 800 feet a minute')).toBe('Start down now, 4 m/s');
    expect(said('312 feet per minute')).toBe('1.6 m/s');
    expect(said('Go below 1,300 feet and within 1,300 m')).toBe('Go below 400 m and within 1,300 m');
    expect(said('The bombers fly at 30,000 feet')).toBe('The bombers fly at 9,000 m');
  });
  it('leaves knots and feet alone for those who want them', () => {
    setUnits('air');
    expect(said('Slow down to 250 knots. Climb to 2,000 feet')).toBe('Slow down to 250 knots. Climb to 2,000 feet');
  });
  it('says the metric units in full on the radio', () => {
    expect(aloud(inUnits('Slow down to 250 knots. Come down to 2,000 feet'))).toBe('Slow down to 460 kilometres an hour. Come down to 600 metres');
    expect(aloud(inUnits('Start down now, 800 feet a minute'))).toBe('Start down now, 4 metres a second');
  });
  it('paints again what stays, once the units change', () => {
    let painted = 0; withUnits(() => { painted++; }); setUnits('metric'); expect(painted).toBe(1); setUnits('air'); expect(painted).toBe(2);
  });
  it('leaves no knots or feet in any sentence, the manual or the pause card', () => {
    const left: string[] = [];
    for (const f of [...readdirSync('src/sim').map(f => `src/sim/${f}`), 'src/main.ts']) for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (/^\s*(\/\/|\/?\*)/.test(line) || line.includes("id: 'units'")) continue;
      for (const [, text] of line.replace(/\$\{[^{}]*\}/g, '1000').matchAll(/(?<=[^\w])['`]([^'`\n]*?[a-z]{3}[^'`\n]*?)['`]/g)) if (/\d ?(knots|feet)|\((KT|FT)\)|FPM/.test(text) && LEFT.test(inUnits(text))) left.push(`${f}: ${inUnits(text)}`);
    }
    expect(left).toEqual([]);
    for (const f of ['src/screens/manual.html', 'index.html']) expect(inUnits(readFileSync(f, 'utf8')).match(new RegExp(`.{30}${LEFT.source}.{20}`, 'g')), f).toBeNull();
    expect(inUnits(readFileSync('src/screens/manual.html', 'utf8'))).toContain('<b>+1.5</b> beside it means 1.5 km above you');
  });
});
