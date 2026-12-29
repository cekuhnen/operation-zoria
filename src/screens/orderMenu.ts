import type { Choice, Bidding, OrderList } from '../sim/sortie';

/** Seconds after which the menu goes away by itself. */
const OPEN = 8;

/** The orders for Two, over the picture while the flight goes on. A number gives one at once; the marked one also goes out with the key that opened the menu. */
export class OrderMenu {
  open = false;
  private until = 0;
  private marked: Bidding = 'join';
  private shown = '';
  private list: OrderList | null = null;

  /** `give` carries out an order. */
  constructor(private root: HTMLElement, private give: (order: Bidding) => void) {}

  show(list: OrderList, now: number) { this.open = true; this.until = now + OPEN * 1000; this.marked = list.usual; this.update(list, now); }
  hide() { this.open = false; this.list = null; this.shown = ''; this.root.hidden = true; }

  /** What stands there changes with the fight. */
  update(list: OrderList | null, now: number) {
    if (!this.open) return;
    if (!list?.choices.length || now > this.until) { this.hide(); return; }
    this.list = list;
    const key = JSON.stringify([list, this.marked]);
    if (key === this.shown) return;
    this.shown = key;
    const make = (tag: string, text: string, className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
    const rows = list.choices.map(c => {
      const b = make('button', '', [c.order === this.marked ? 'marked' : '', c.now ? 'now' : ''].join(' ').trim()) as HTMLButtonElement;
      b.type = 'button'; b.tabIndex = -1; b.setAttribute('aria-disabled', String(!c.can));
      b.append(make('kbd', String(c.key)), make('b', c.text), make('small', c.now ? 'Doing this now' : c.note));
      b.onpointerdown = e => { e.preventDefault(); this.choose(c, performance.now()); };
      return b;
    });
    this.root.replaceChildren(make('h2', list.title), make('p', list.state), ...rows);
    this.root.hidden = false;
  }

  /** True if the menu used this key, so that nothing else does. */
  key(code: string, now: number): boolean {
    if (!this.open || !this.list) return false;
    const all = this.list.choices, at = all.findIndex(c => c.order === this.marked);
    if (code === 'Escape') { this.hide(); return true; }
    if (code === 'MenuUp' || code === 'MenuDown') { this.until = now + OPEN * 1000; this.marked = all[(at + (code === 'MenuUp' ? -1 : 1) + all.length) % all.length].order; this.update(this.list, now); return true; }
    const c = code === 'KeyJ' ? all[at] : all.find(c => code === `Digit${c.key}` || code === `Numpad${c.key}`);
    if (c) this.choose(c, now);
    return !!c || code === 'KeyJ';
  }
  private choose(c: Choice, now: number) {
    // The line itself says why not, so the menu stays for another choice.
    if (!c.can) { this.marked = c.order; this.until = now + OPEN * 1000; this.update(this.list, now); return; }
    this.hide();
    this.give(c.order);
  }
}
