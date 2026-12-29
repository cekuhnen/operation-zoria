import type { View } from '../render/world';

/** Any of these files found in cockpit-template/ is used; the rest are drawn by the game. */
const files = import.meta.glob<string>('../../cockpit-template/*.png', { eager: true, query: '?url', import: 'default' });

export class Art {
  private images = new Map<string, HTMLImageElement>();
  constructor(onLoad: () => void) {
    for (const [path, url] of Object.entries(files)) {
      const name = path.split('/').pop()!.replace('.png', '');
      if (!/^(cockpit-((panel|left|right|rear)(-glow)?|blank)|needle-\w+|lamp-\d|lever)$/.test(name)) continue;
      const img = new Image();
      img.onload = onLoad;
      img.src = url;
      this.images.set(name, img);
    }
  }
  get(name: string) {
    const img = this.images.get(name);
    return img?.complete && img.naturalWidth ? img : null;
  }
  /** The lettering that glows in the dark, on its own. */
  glow(view: View) { return this.get(`cockpit-${view === 'front' ? 'panel' : view}-glow`); }
  panel(view: View) {
    return view === 'front' ? this.get('cockpit-panel') ?? this.get('cockpit-blank') : this.get(`cockpit-${view}`);
  }
}
