import type { sight } from '../sim/strain';

const veil = document.getElementById('sight')!, stage = document.getElementById('stage')!;
let was = '';
/** Draw the pilot's failing sight over the picture. Messages and the buttons on a tablet stay readable. */
export function showSight(s: ReturnType<typeof sight> | null, /** Taking the colour out of the whole picture costs time, so a tablet leaves it. */ colour: boolean) {
  const now = s && (s.grey || s.dark || s.red) ? [s.grey, s.dark, s.red].map(v => v.toFixed(2)).join() : '';
  if (now === was) return;
  was = now;
  stage.style.filter = s && now && colour && s.grey ? `saturate(${1 - s.grey * 0.95}) brightness(${1 - s.grey * 0.3})` : '';
  if (!s || !now) { veil.style.background = ''; return; }
  const ring = (rgb: string, k: number, most: number) => {
    const clear = (1 - k) * 78, middle = Math.max(0, (k - 0.75) * 4) * most;
    return `radial-gradient(circle farthest-corner at center, rgb(${rgb} / ${middle.toFixed(3)}) ${clear.toFixed(1)}%, rgb(${rgb} / ${most * Math.min(1, k * 5)}) ${(clear + 6 + 46 * (1 - k)).toFixed(1)}%)`;
  };
  veil.style.background = [s.dark ? ring('4 5 6', s.dark, 1) : '', s.red ? ring('150 8 4', s.red, 0.92) : ''].filter(Boolean).join(', ');
}
