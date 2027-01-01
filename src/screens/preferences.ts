import type { Keeper } from './backup';
import { canKeepFolder } from './backup';

/** The notice board in the ready room: how the game looks and behaves on this device, and a copy of the pilots. The pause screen shows the same choices. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** One thing to choose. What is chosen lives in the game itself, so a key pressed in flight and the board never disagree. */
export interface Choice { id: string; name: string; options: readonly (readonly [value: string, label: string])[]; now(): string; set(value: string): void; /** What to know about it. */ note(): string; /** More to set, under the note. */ more?: { box: HTMLElement; show(): void }; /** Belongs to the choice above, and is only there while this says so. */ under?(): boolean }
export interface Group { name: string; choices: Choice[] }

/** A setting kept in this browser, or `usual` when there is none that fits. */
export function kept<T extends string>(key: string, allowed: readonly T[], usual: T): T {
  try { const v = localStorage.getItem(key) as T | null; return v !== null && allowed.includes(v) ? v : usual; } catch { return usual; }
}
export function keep(key: string, value: string) { try { localStorage.setItem(key, value); } catch { /* storage is optional */ } }

/** How many lines the picture may have. The automatic one starts high, and on a tablet it comes down when the picture is slow. */
export const DETAILS = ['auto', 'sharp', 'medium', 'light'] as const;
export type Detail = typeof DETAILS[number];
export const linesOf = (d: Detail, tablet: boolean) => ({ auto: tablet ? 1080 : 1440, sharp: 1440, medium: 1080, light: 720 })[d];

/** How fine the trees near you are. The automatic choice stays with the simple ones on a tablet, because its speed with fine ones has not been measured. */
export const SCENERIES = ['auto', 'fine', 'simple'] as const;
export type Scenery = typeof SCENERIES[number];
export const sceneryOf = (s: Scenery, tablet: boolean): Scenery => s === 'auto' && tablet ? 'simple' : s;

let groups: Group[] = [];
export function setUpPreferences(all: Group[], keeper: Keeper, act: { handOver(): Promise<string>; load(file: File): Promise<string>; pilots(): number }) {
  groups = all;
  $('board-choices').replaceChildren(...groups.flatMap(g => {
    const h = document.createElement('h3'); h.textContent = g.name;
    return [h, ...g.choices.map(c => {
      const row = document.createElement('div'), name = document.createElement('span'), set = document.createElement('div'), note = document.createElement('p');
      row.className = c.under ? 'choice under' : 'choice'; row.id = `pref-${c.id}`; name.id = `pref-${c.id}-name`; name.textContent = c.name; note.id = `pref-${c.id}-note`; note.className = 'sub'; note.setAttribute('aria-live', 'polite');
      set.className = 'options'; set.setAttribute('role', 'group'); set.setAttribute('aria-labelledby', name.id); set.setAttribute('aria-describedby', note.id);
      set.append(...c.options.map(([value, label]) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'quiet'; b.id = `pref-${c.id}-${value}`; b.textContent = label; b.onclick = () => { c.set(value); showPreferences(); }; return b; }));
      row.append(name, set, note); if (c.more) row.append(c.more.box); return row;
    })];
  }));
  const say = (text: string) => { $('backup-status').textContent = text; };
  $('backup-file').onclick = async () => say(await act.handOver());
  $('backup-load').onclick = () => $('backup-pick').click();
  $<HTMLInputElement>('backup-pick').onchange = async () => { const box = $<HTMLInputElement>('backup-pick'), f = box.files?.[0]; if (f) say(await act.load(f)); box.value = ''; };
  $('backup-folder').onclick = () => { say(''); void (keeper.state === 'ask' ? keeper.allow() : keeper.choose()); };
  $('backup-forget').onclick = () => { void keeper.forget(); $('backup-folder').focus(); };
  showBackup = () => {
    const here = canKeepFolder(), { state, folder, note } = keeper;
    $('backup-folder').hidden = !here; $('backup-forget').hidden = !folder;
    $('backup-folder').textContent = state === 'ask' ? 'Allow the folder again' : folder ? 'Choose another folder' : 'Choose a backup folder';
    $<HTMLButtonElement>('backup-file').disabled = !act.pilots();
    $('backup-text').textContent = !here ? 'Save a copy of your pilots, their flights and campaigns to Google Drive or anywhere else, and load it again on any device. On a tablet, choose Google Drive or Files when the share window opens.'
      : 'Choose a folder once, and the game saves your pilots there after every flight. For Google Drive, choose a folder inside the Google Drive folder on this computer. You can also save and load a single file by hand.';
    $('backup-note').textContent = [folder ? `Backup folder: ${folder.name}.` : '', state === 'ask' ? 'The browser wants your permission again before the game may save there.' : '', note && `${note}.`].filter(Boolean).join(' ');
  };
}
let showBackup = () => {};
/** Mark what is chosen now. */
export function showPreferences() {
  for (const c of groups.flatMap(g => g.choices)) {
    const now = c.now();
    for (const [value] of c.options) $(`pref-${c.id}-${value}`).setAttribute('aria-pressed', String(value === now));
    const note = $(`pref-${c.id}-note`), text = c.note(); if (note.textContent !== text) note.textContent = text;
    if (c.under) $(`pref-${c.id}`).hidden = !c.under();
    c.more?.show();
  }
  showBackup();
}
/** There is one list of choices, and it stands on the screen that is open: the notice board or the pause screen. */
export function placePreferences(where: 'board-place' | 'menu-choices') { $(where).append($('board-choices')); showPreferences(); }
/** An old message about a backup should not stand there on the next visit. */
export function openPreferences() { $('backup-status').textContent = ''; $('board-sheet').scrollTop = 0; placePreferences('board-place'); }
