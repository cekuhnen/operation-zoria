import { inUnits, units } from '../input/units';

/** The pilot manual in the ready room. Its pages are in manual.html, its pictures in public/manual. Both load when you first open it. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let chapters: HTMLElement[] = [], open = 0;

const tabs = () => [...$('manual-chapters').querySelectorAll('button')];
/** Open a chapter at its top. */
function turn(to: number) {
  if (!chapters[to]) return;
  open = to;
  chapters.forEach((c, i) => { c.hidden = i !== to; });
  tabs().forEach((b, i) => { if (i === to) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('manual-page').scrollTop = 0;
  $<HTMLButtonElement>('manual-before').disabled = !to; $<HTMLButtonElement>('manual-next').disabled = to === chapters.length - 1;
}
/** A chapter made from a part of the pause card, so that the text exists only once. */
function chapter(title: string, from: string) {
  const a = document.createElement('article'), h = document.createElement('h3');
  a.dataset.title = h.textContent = title; a.append(h, ...[...$(from).children].map(c => c.cloneNode(true)));
  for (const d of a.querySelectorAll('details')) d.open = true;
  return a;
}
/** Fill the tablet once. It opens again where you left it. */
export async function showManual() {
  if (chapters.length) return;
  const page = $('manual-page');
  page.textContent = 'Loading...';
  try {
    const { default: text } = await import('./manual.html?raw');
    if (chapters.length) return;
    const t = document.createElement('template'); t.innerHTML = inUnits(text);
    // The pictures were taken once, in knots and feet.
    if (units() === 'metric') for (const i of t.content.querySelectorAll('img')) if (/(cockpit|takeoff|toss|landing)\.jpg$/.test(i.getAttribute('src')!)) i.after(Object.assign(document.createElement('p'), { className: 'sub', textContent: 'This picture was taken with speed in knots (KT) and height in feet (FT).' }));
    for (const i of t.content.querySelectorAll('img')) { i.loading = 'lazy'; i.src = import.meta.env.BASE_URL + i.getAttribute('src'); }
    t.content.append(chapter('All controls', 'controls'), chapter('About the game', 'about'));
    chapters = [...t.content.querySelectorAll('article')];
    page.replaceChildren(t.content);
    $('manual-chapters').replaceChildren(...chapters.map((c, i) => {
      const li = document.createElement('li'), b = document.createElement('button');
      b.type = 'button'; b.textContent = c.dataset.title!; b.onclick = () => { turn(i); page.focus(); }; li.append(b); return li;
    }));
    turn(open);
  } catch { page.textContent = 'The manual could not be loaded. Go back and open it again.'; }
}
/** The next time it opens it is written anew, in the units of the player. */
export function rewriteManual() { chapters = []; }
export function setUpManual() {
  // A button that has just been switched off would lose the keyboard, so the page takes it.
  const step = (by: number) => { turn(open + by); $('manual-page').focus(); };
  $('manual-before').onclick = () => step(-1); $('manual-next').onclick = () => step(1);
  // Left and right turn the chapters; up and down move the page as in any text.
  $('manual').addEventListener('keydown', e => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (by && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); step(by); }
  });
}
