/** Names over a 3D scene, as ordinary sharp text, and the paper beside it. Places in the picture run from 0 to 1; the picture is 16:9 and cut off at the sides on a narrow screen. */
export class Signs {
  private all: HTMLElement[] = [];
  constructor(private readonly screen: HTMLElement, private readonly box: HTMLElement, private readonly paper: HTMLElement) {}
  show(all: HTMLElement[]) { this.all = all; this.box.replaceChildren(...all); }
  /** How much of the picture each one takes. */
  sizes() { const h = this.screen.offsetHeight || 1; return this.all.map(e => ({ w: (e.offsetWidth + 4) / (h * 16 / 9), h: (e.offsetHeight + 3) / h })); }
  /** What the paper leaves free of the picture. */
  free() {
    const f = this.screen, part = f.offsetWidth / (f.offsetHeight * 16 / 9 || 1), px = part / (f.offsetWidth || 1), left = 0.5 - part / 2;
    return { left: left + 8 * px, right: left + (this.paper.offsetLeft - 8) * px, top: 0.04, bottom: 0.98 };
  }
  place(at: { x: number; y: number }[]) {
    const f = this.screen, wide = f.offsetHeight * 16 / 9;
    this.all.forEach((e, i) => {
      const half = e.offsetWidth / 2 + 3, x = f.offsetWidth / 2 + (at[i].x - 0.5) * wide;
      // A sign at the edge stays readable. A pin has its marker at one end, so it stays where it is.
      e.style.left = `${(e.classList.contains('pin') ? x : Math.min(this.paper.offsetLeft - half, Math.max(half, x))).toFixed(1)}px`; e.style.top = `${(at[i].y * f.offsetHeight).toFixed(1)}px`;
    });
  }
}
