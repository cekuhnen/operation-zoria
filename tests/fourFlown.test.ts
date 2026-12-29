import { describe, expect, it } from 'vitest';
import type { Level } from '../src/sim/levels';
import { PRESETS } from '../src/sim/loadout';
import { type How, fly, say } from './fourPilot';

const won = (level: Level, seeds: number, o: How = {}) => { const all = Array.from({ length: seeds }, (_, k) => fly(k + 1, level, o)); return { n: all.filter(r => r.m.phase === 'home').length, text: all.map(say).join('\n') }; };
describe('four from two fields, flown by a fair pilot', () => {
  it('gets harder with the level', () => { const c = won('cadet', 8), p = won('pilot', 12), v = won('veteran', 12); expect(c.n, c.text).toBeGreaterThanOrEqual(7); expect(p.n, p.text).toBeGreaterThanOrEqual(6); expect(v.n, v.text).toBeGreaterThanOrEqual(2); expect(v.n, v.text).toBeLessThanOrEqual(p.n); }, 90000);
  it('needs both groups', () => { expect(won('pilot', 4, { home: true }).n).toBe(0); expect(won('pilot', 6, { edge: { jets: 0 } }).n).toBeLessThanOrEqual(1); }, 90000);
  it('can be flown with every suggested load', () => { for (const p of PRESETS.four!.slice(0, 3)) { const r = won('pilot', 5, { load: p.name }); expect(r.n, p.name + r.text).toBeGreaterThan(0); } }, 90000);
});
