import { type Backup, readBackup, together } from '../sim/pilots';

/** Where a copy of the pilots goes. The game sends nothing itself: the file goes into a folder, or to the tablet's own share sheet. */
export const FILE = 'operation-zoria-pilots.json';

type Allowed = 'granted' | 'denied' | 'prompt';
interface Folder { name: string; getFileHandle(name: string, how?: { create: boolean }): Promise<{ getFile(): Promise<File>; createWritable(): Promise<{ write(text: string): Promise<void>; close(): Promise<void> }> }>;
  queryPermission(how: { mode: 'readwrite' }): Promise<Allowed>; requestPermission(how: { mode: 'readwrite' }): Promise<Allowed> }
type Picker = (how: { id: string; mode: 'readwrite' }) => Promise<Folder>;
const picker = () => (window as { showDirectoryPicker?: Picker }).showDirectoryPicker;
/** Only Chrome and Edge on a computer let a page keep a folder. */
export const canKeepFolder = () => !!picker();

/** A folder can only be remembered in the browser's database, not in the ordinary storage. */
function shelf<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((done, fail) => {
    const open = indexedDB.open('zoria', 1);
    open.onupgradeneeded = () => { open.result.createObjectStore('kept'); };
    open.onerror = () => fail(open.error);
    open.onsuccess = () => { const db = open.result, t = db.transaction('kept', mode), r = act(t.objectStore('kept')); t.oncomplete = () => { db.close(); done(r.result); }; t.onabort = t.onerror = () => { db.close(); fail(t.error); }; };
  });
}

/** Keeps a copy of the pilots in a folder of the player's choice, such as one that Google Drive keeps in step. */
export class Keeper {
  folder: Folder | null = null;
  /** `ask`: the browser wants the player's word again before the folder may be used. */
  state: 'none' | 'ask' | 'ready' | 'failed' = 'none';
  note = '';
  private busy: Promise<unknown> = Promise.resolve();
  constructor(private now: () => Backup, private changed: () => void) {}

  private set(state: Keeper['state'], note = '') { this.state = state; this.note = note; this.changed(); }
  /** Find the folder from last time. */
  async recall() {
    if (!canKeepFolder()) return;
    try {
      this.folder = await shelf<Folder | undefined>('readonly', s => s.get('folder')) ?? null;
      if (this.folder) this.set(await this.folder.queryPermission({ mode: 'readwrite' }) === 'granted' ? 'ready' : 'ask');
    } catch { this.folder = null; }
  }
  /** Must follow a click. */
  async choose() {
    let folder: Folder;
    // Closing the window without choosing is not a mistake.
    try { folder = await picker()!({ id: 'zoria-backup', mode: 'readwrite' }); } catch (e) { if ((e as Error).name !== 'AbortError') this.set(this.state, 'The browser does not allow this folder. Try another one'); return; }
    this.folder = folder; this.state = 'ready';
    try { await shelf('readwrite', s => s.put(folder, 'folder')); } catch { /* It works until the page is closed. */ }
    await this.save();
  }
  /** Must follow a click. */
  async allow() {
    if (!this.folder) return;
    try { if (await this.folder.requestPermission({ mode: 'readwrite' }) !== 'granted') { this.set('ask', 'The folder was not allowed, so nothing is saved there'); return; } } catch { this.set('ask', 'The browser did not ask. Choose the folder again'); return; }
    this.state = 'ready'; await this.save();
  }
  async forget() { this.folder = null; this.set('none', 'The folder is not used any more. The backup in it stays'); try { await shelf('readwrite', s => s.delete('folder')); } catch { /* storage is optional */ } }
  /** One after the other, so that two saves never write into each other. */
  save() { return this.busy = this.busy.then(() => this.write()); }
  private async write() {
    const { folder } = this;
    if (!folder || this.state === 'none' || this.state === 'ask') return;
    try {
      let old = '';
      try { old = await (await (await folder.getFileHandle(FILE)).getFile()).text(); } catch (e) { if ((e as Error).name !== 'NotFoundError') throw e; }
      const mine = this.now(), there = old.trim() ? readBackup(old) : null;
      // Never write over something that cannot be read: it may be all that is left of somebody's pilots.
      if (typeof there === 'string') { this.set('failed', `${FILE} in this folder was left alone. ${there}`); return; }
      // Another computer may use the same folder, so its pilots stay in the file.
      const to = await (await folder.getFileHandle(FILE, { create: true })).createWritable();
      await to.write(JSON.stringify(there ? { ...mine, pilots: together(mine.pilots, there.pilots), lessons: [...new Set([...mine.lessons, ...there.lessons])] } : mine)); await to.close();
      if (this.folder === folder) this.set('ready', `Saved at ${new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`);
    } catch (e) {
      if (this.folder !== folder) return;
      if ((e as Error).name === 'NotAllowedError') this.set('ask'); else this.set('failed', 'The backup could not be written. Is the folder still there?');
    }
  }
}

/** Hand the file over once: on a tablet through its share sheet, elsewhere as a download. Says what happened. Must follow a click. */
export async function handOver(b: Backup, tablet: boolean): Promise<string> {
  const file = new File([JSON.stringify(b)], `operation-zoria-pilots-${b.saved.slice(0, 10)}.json`, { type: 'application/json' });
  if (tablet && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'Handed over. Check that the file has arrived'; } catch (e) { if ((e as Error).name === 'AbortError') return ''; }
  }
  const a = document.createElement('a'), url = URL.createObjectURL(file);
  a.href = url; a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
  return `Saved as ${file.name} in your downloads`;
}
