import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const page = readFileSync('index.html', 'utf8'), menu = page.slice(page.indexOf('<main id="menu"'), page.indexOf('</main>'));
const code = readFileSync('src/screens/pauseCard.ts', 'utf8');

describe('the pause screen', () => {
  it('has a tab for each of its pages, the mission report first, and all of them start closed', () => {
    const pages = [...code.matchAll(/(\w+): \['([\w-]+)', '([\w-]+)'\]/g)].map(m => m.slice(1));
    expect(pages.map(p => p[0])).toEqual(['mission', 'controls', 'settings']);
    const tabs = [...menu.slice(menu.indexOf('id="menu-tabs"'), menu.indexOf('id="menu-page"')).matchAll(/<button id="([^"]+)"/g)].map(m => m[1]);
    expect(tabs).toEqual(pages.map(p => p[2]));
    for (const [, id] of pages) expect(menu.slice(menu.indexOf('id="menu-page"'))).toMatch(new RegExp(`<\\w+ id="${id}"[^>]* hidden>`));
  });
  it('keeps the credits in the manual, not in flight', () => {
    expect(menu).not.toContain('Credits'); expect(page).toContain('<div id="about" hidden>'); expect(page).toContain('<summary>Credits</summary>');
  });
  it('sorts the controls the same way for the keyboard and for touch', () => {
    const groups = (way: string) => [...menu.slice(menu.indexOf(`<div class="${way}">`)).split('</div>')[0].matchAll(/<h4>([^<]+)</g)].map(m => m[1]);
    expect(groups('by-key')).toEqual(['Flying', 'Weapons and defence', 'Targets and radar', 'Looking around', 'Displays', 'The game']);
    expect(groups('by-touch')).toEqual(groups('by-key'));
  });
  it('shows the preferences of the notice board, from one list, so that both always agree', () => {
    const settings = menu.slice(menu.indexOf('id="menu-settings"')).split('</section>')[0];
    expect(settings).toContain('id="menu-choices"'); expect(settings).toContain('id="to-arrange"');
    expect(page.match(/id="board-choices"/g)).toHaveLength(1);
    expect(settings.match(/<button/g)).toHaveLength(1);
  });
});
