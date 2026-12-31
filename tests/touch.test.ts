import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { displayBox, layout, onMirror } from '../src/cockpit/layout';
import { leverAt, powerAt, soften } from '../src/input/touch';
import { type PadLook, PadEyes } from '../src/input/pad';
import { forTouch } from '../src/input/wording';

/** Anything that still names a key. */
const KEY = /\b[Pp]ress [A-Z]\b|\b[Hh]old [A-Z]\b|\([A-Z]\)|\b(Up|Down) arrow\b|\barrow keys\b|\bSpace\b|\b[A-Z] (and|marks|changes|switches|for|gives)\b|, [A-Z] the\b|press E/;

describe('controls on the screen', () => {
  it('names no keys on a touch screen', () => {
    const files = ['sim', 'screens'].flatMap(d => readdirSync(`src/${d}`).map(f => `src/${d}/${f}`)).concat('src/main.ts');
    const left: string[] = [];
    for (const f of files) for (const line of readFileSync(f, 'utf8').split('\n')) {
      if (line.trim().startsWith('//') || line.trim().startsWith('/*')) continue;
      // The stick's two ways are filled in while flying.
      const shown = line.replaceAll('${pull}', 'Down arrow').replaceAll('${this.pull}', 'Down arrow').replaceAll('${push}', 'Up arrow').replace(/\$\{this\.turn\(s\) < 0 \? 'Left' : 'Right'\}/, 'Left');
      for (const [, text] of shown.matchAll(/(?<=[^\w])['`]([^'`\n]*?[a-z]{3}[^'`\n]*?)['`]/g)) if (KEY.test(forTouch(text))) left.push(`${f}: ${forTouch(text)}`);
    }
    // Only a keyboard can bring this one up.
    expect(left.filter(t => !/press K|main\.ts: (Up|Down) arrow|main\.ts: 3D|lesson\.ts: (Up|Down) arrow$/.test(t))).toEqual([]);
  });
  it('reads as proper sentences', () => {
    for (const more of ['', ', or open WEAPONS and press it']) expect(forTouch(`The weapons are off: press Shift+C${more}`)).toBe('The weapons are off: tap WEAPONS');
    expect(forTouch('Press L to ask the tower for take-off, and wait for the answer')).toBe('Tap TOWER to ask for take-off, and wait for the answer');
    expect(forTouch('Turn to the point: roll with Left, then hold the Down arrow.')).toBe('Turn to the point: push the stick to the left, then pull the stick down.');
    expect(forTouch('Missile, left, 2.0 km. Turn hard and drop flares (H)')).toBe('Missile, left, 2.0 km. Turn hard and drop flares');
    expect(forTouch('That one is a decoy. Leave it and press Q for the next')).toBe('That one is a decoy. Leave it and tap TARGET for the next');
    expect(forTouch('Two drones are coming. Press Q to choose where to search')).toBe('Two drones are coming. Tap TARGET to choose where to search');
  });
  it('reaches full power and the afterburner, and nothing by accident', () => {
    expect(powerAt(0)).toEqual({ throttle: 0, burner: false });
    expect(powerAt(0.82)).toEqual({ throttle: 1, burner: false });
    expect(powerAt(0.95)).toEqual({ throttle: 1, burner: true });
    for (let p = 0, last = -1; p <= 1; p += 0.01) { const t = powerAt(p).throttle; expect(t).toBeGreaterThanOrEqual(last); last = t; }
    // The lever stands close to the finger that set it.
    for (const p of [0.2, 0.4, 0.6, 0.93]) { const { throttle, burner } = powerAt(p); expect(Math.abs(leverAt(throttle, burner) - p)).toBeLessThan(0.05); }
  });
  it('never takes a tap on the main display for a mirror', () => {
    const b = displayBox(layout.display.path);
    for (let x = b.x; x <= b.x + b.w; x += 10) for (let y = b.top; y <= b.bottom; y += 10) expect(onMirror(x, y)).toBe(false);
    for (const [x, y, w, h] of layout.mirrors!) expect(onMirror(x + w / 2, y + h / 2)).toBe(true);
  });
  it('has a stick that is calm in the middle and full at the edge', () => {
    expect(soften(0.05)).toBe(0); expect(soften(1)).toBe(1); expect(soften(-2)).toBe(-1);
    expect(soften(0.5)).toBeLessThan(0.3);
  });
});

describe('looking around with the direction pad', () => {
  /** Hold these directions for so many seconds, one after the other, and list where the pilot looks. */
  const run = (...steps: [held: string, seconds: number][]) => {
    const eyes = new PadEyes(), seen: PadLook[] = [];
    for (const [held, seconds] of steps) for (let t = 0; t < seconds; t += 1 / 60) { const look = eyes.update(held.includes('L'), held.includes('R'), held.includes('D'), 1 / 60); if (look) seen.push(look); }
    return seen;
  };
  it('looks to the side and down, and ahead again when let go', () => {
    expect(run(['', 0.5])).toEqual([]);
    expect(run(['D', 1], ['', 0.2])).toEqual(['LookDown', 'Ahead']);
    expect(run(['L', 1], ['', 0.2], ['R', 1], ['', 0.2])).toEqual(['Digit2', 'Ahead', 'Digit3', 'Ahead']);
  });
  it('looks over the shoulder on the side that is held, turning to that side first', () => {
    expect(run(['RD', 1], ['', 0.2])).toEqual(['Digit3', 'Digit4', 'Ahead']);
    expect(run(['L', 0.5], ['LD', 1], ['', 0.2])).toEqual(['Digit2', 'Digit4', 'Ahead']);
    expect(run(['LD', 1], ['L', 1])).toEqual(['Digit2', 'Digit4', 'Digit2']);
  });
  it('does not glance down or aside while a corner is let go', () => {
    expect(run(['RD', 1], ['D', 0.05], ['', 0.2])).toEqual(['Digit3', 'Digit4', 'Ahead']);
    expect(run(['RD', 1], ['R', 0.05], ['', 0.2])).toEqual(['Digit3', 'Digit4', 'Ahead']);
  });
});
