import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ArmingBay } from '../src/render/bay';
import { BriefingRoom } from '../src/render/briefing';
import { ReadyRoom, SPOTS } from '../src/render/lobby';
import { LockerRoom } from '../src/render/locker';
import { OperationsRoom } from '../src/render/operations';

const page = readFileSync('index.html', 'utf8');

describe('the ready room', () => {
  it('has a labelled button for everything you can choose, in the order in which they are placed', () => {
    const ids = [...page.matchAll(/<(?:button|div) id="([^"]+)" class="spot"/g)].map(m => m[1]);
    const leads: Record<string, string> = { 'to-pilots': 'pilots', 'ops-door': 'europe', 'to-training': 'school', 'to-intro': 'film', 'to-help': 'help', 'to-manual': 'manual', 'to-window': 'window' };
    expect(ids.map(id => leads[id])).toEqual(SPOTS);
  });
  it('offers the missions and the campaigns at the door to operations, and each paper leads to the other', () => {
    const door = page.slice(page.indexOf('id="ops-door"'), page.indexOf('id="to-training"')), part = (id: string) => page.slice(page.indexOf(`<section id="${id}"`)).split('</section>')[0];
    for (const id of ['to-europe', 'to-table']) expect(door).toContain(`id="${id}"`);
    expect(part('europe')).toContain('id="to-campaign"');
    expect(part('campaign')).toContain('id="campaign-back"');
  });
  it('has free flight in the simulator, beside the training, and not among the missions', () => {
    const part = (id: string) => page.slice(page.indexOf(`<section id="${id}"`)).split('</section>')[0];
    expect(part('school')).toContain('id="school-free"');
    expect(part('europe')).not.toMatch(/free flight/i);
  });
  it('is reached from the lockers, the map and the simulator, and nothing on the page exists twice', () => {
    for (const id of ['to-lobby', 'pilots-back', 'school-back', 'manual-back', 'lookout-back']) expect(page).toContain(`id="${id}"`);
    const all = [...page.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
    expect(all.filter((id, i) => all.indexOf(id) !== i)).toEqual([]);
  });
});

describe('when the graphics chip has lost its memory, as on an iPad', () => {
  it('every room draws its own light again, or it would stay dark', () => {
    for (const room of [ReadyRoom, LockerRoom, OperationsRoom, BriefingRoom, ArmingBay]) expect(room.prototype.relight, room.name).toBeTypeOf('function');
    const main = readFileSync('src/main.ts', 'utf8'), again = main.split('\n').find(l => l.includes("'webglcontextrestored'")) ?? '';
    for (const room of ['lounge', 'changing', 'room', 'hut', 'bay']) expect(again).toMatch(new RegExp(`\\b${room}\\b`));
    expect(again).toContain('relight()');
  });
});
