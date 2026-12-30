import type { FaceTracker } from '../input/face';
import type { Camera } from '../input/cameras';

/** Under the switch for head tracking on the notice board: which camera, and what it sees. */
export class CameraChoice {
  readonly box = document.createElement('div');
  private list = document.createElement('select');
  private view = document.createElement('video');
  private sees = document.createElement('p');
  private row = document.createElement('label');
  private drawn = '';

  constructor(private face: FaceTracker, private chosen: () => Camera | null, choose: (camera: Camera | null) => void) {
    this.box.className = 'camera';
    this.list.id = 'camera-list';
    this.list.onchange = () => choose(this.face.cameras.find(c => c.id === this.list.value) ?? null);
    // Letters look for a camera in the list; they must not reach the keys of the game.
    this.list.onkeydown = e => { if (e.key !== 'Escape') e.stopPropagation(); };
    this.row.append('Camera ', this.list);
    Object.assign(this.view, { muted: true, playsInline: true, autoplay: true });
    this.view.setAttribute('aria-label', 'What the camera sees');
    this.sees.className = 'sub';
    this.box.append(this.row, this.view, this.sees);
  }

  show() {
    const { face } = this, chosen = this.chosen(), here = face.find(chosen);
    const options: [string, string][] = [['', 'Chosen by the browser'], ...face.cameras.map((c): [string, string] => [c.id, c.name])];
    // Before the camera is allowed, nobody knows yet what is connected.
    if (chosen && !here) options.push(['gone', face.cameras.length ? `${chosen.name} (not connected)` : chosen.name]);
    // Only when something changed: filling the list again would close it under the player's hand.
    const text = JSON.stringify(options);
    if (text !== this.drawn) { this.drawn = text; this.list.replaceChildren(...options.map(([value, name]) => { const o = new Option(name, value); o.disabled = value === 'gone'; return o; })); }
    this.list.value = here ? here.id : chosen ? 'gone' : '';
    this.row.hidden = !face.cameras.length && !chosen;
    this.watch();
  }

  /** Call for every picture while the board is open. */
  watch() {
    const { face, view, sees } = this, stream = face.state === 'on' ? face.stream : null;
    if (view.srcObject !== stream) { view.srcObject = stream; if (stream) void view.play().catch(() => {}); }
    view.hidden = sees.hidden = !stream;
    if (!stream) return;
    const name = face.camera?.name ?? 'This camera';
    const text = `${name}: ${face.seen ? 'your face is in the picture.' : /iphone/i.test(name) ? 'no face. Turn the back of the iPhone towards you.' : 'no face in the picture.'}`;
    if (sees.textContent !== text) sees.textContent = text;
  }
  /** Lets go of the picture when the board is left. */
  close() { if (this.view.srcObject) this.view.srcObject = null; }
}
