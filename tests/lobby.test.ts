import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPOTS } from '../src/render/lobby';

const page = readFileSync('index.html', 'utf8');

describe('the ready room', () => {
  it('has a labelled button for everything you can choose, in the order in which they are placed', () => {
    const ids = [...page.matchAll(/<button id="([^"]+)" class="spot">/g)].map(m => m[1]);
    const leads: Record<string, string> = { 'to-pilots': 'pilots', 'to-europe': 'europe', 'to-training': 'school', 'to-intro': 'film', 'to-help': 'help', 'to-manual': 'manual', 'to-window': 'window' };
    expect(ids.map(id => leads[id])).toEqual(SPOTS);
  });
  it('is reached from the lockers, the map and the simulator, and nothing on the page exists twice', () => {
    for (const id of ['to-lobby', 'pilots-back', 'school-back', 'manual-back', 'lookout-back']) expect(page).toContain(`id="${id}"`);
    const all = [...page.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });
});
