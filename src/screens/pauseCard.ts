/** The pause screen: the mission report first, the controls and the settings each on a page of their own. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
/** Each page with its tab. */
const PAGES = { mission: ['plan-card', 'menu-mission'], controls: ['controls', 'menu-controls'], settings: ['menu-settings', 'menu-settings-tab'] } as const;
export type PausePage = keyof typeof PAGES;

/** Open one page at its top, or none: then only the buttons and the tabs are there. */
export function openPause(page: PausePage | null) {
  for (const [name, [id, tab]] of Object.entries(PAGES)) { $(id).hidden = name !== page; $(tab).setAttribute('aria-pressed', String(name === page)); }
  $('menu-page').hidden = !page;
  $('menu-page').setAttribute('aria-labelledby', PAGES[page ?? 'controls'][1]);
  $('menu-page').scrollTop = 0;
}
/** What the pause screen starts with. Training and free flights have no plan, and after a crash the first thing is another try. */
export function showPause(title: string, mission: boolean, over: boolean) {
  $('menu-title').textContent = title;
  $('menu-mission').hidden = !mission;
  openPause(over ? null : mission ? 'mission' : 'controls');
}
export function setUpPause() {
  for (const name of Object.keys(PAGES) as PausePage[]) $(PAGES[name][1]).onclick = () => openPause(name);
}
