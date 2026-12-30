import type { Reach } from '../cockpit/away';
import { Calibration, STEPS, type Step } from '../cockpit/calibration';
import type { FaceTracker } from '../input/face';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const WORDS: Record<Step, string> = {
  ahead: 'Sit as you fly, look at the middle of the screen and hold still.',
  left: 'Turn your head to the left, as far as you can still see the screen well. Hold still.',
  right: 'Now to the right, as far as is comfortable. Hold still.',
  up: 'Now tip your head up. Hold still.',
  down: 'Now down. Hold still.',
};
/** The dot moves this many percent of the field for every degree. */
const SCALE = 1.4;

/** A card over the notice board or the pause card that measures how far the player turns the head. */
export class CalibrationCard {
  private box = $<HTMLDialogElement>('calibration');
  private run = new Calibration();
  private pause = 0;
  constructor(private face: FaceTracker, private done: (reach: Reach) => void) {
    // The keys of the game stay out of it: Escape only closes this card.
    for (const kind of ['keydown', 'keyup'] as const) this.box.addEventListener(kind, e => e.stopPropagation());
    $('calibration-close').onclick = () => this.box.close();
    $('calibration-again').onclick = () => this.begin();
  }
  get open() { return this.box.open; }
  show() { this.begin(); if (!this.box.open) this.box.showModal(); }
  private begin() { this.run = new Calibration(); this.pause = 0; this.face.recentre(); }

  /** Call for every picture of the game. */
  update(dt: number) {
    if (!this.open) return;
    const { face, run } = this, turned = face.turned, ready = face.state === 'on';
    this.pause = Math.max(0, this.pause - dt);
    if (ready && !this.pause) {
      const step = run.next(turned, dt);
      if (step) this.pause = 0.5;
      if (step && run.reach) this.done(run.reach);
    }
    const { step } = run, at = step ? STEPS.indexOf(step) : STEPS.length;
    const text = face.state === 'off' ? 'The camera is off. Close this and switch on head tracking.' : !ready ? 'The camera is starting. Allow it when the browser asks.' : !step ? 'Done. The cockpit now turns to suit you.' : !face.seen ? 'No face in the camera.' : WORDS[step];
    if ($('calibration-text').textContent !== text) $('calibration-text').textContent = text;
    $('calibration-step').textContent = step ? `Step ${at + 1} of ${STEPS.length}` : 'Finished';
    $('calibration-bar').style.width = `${(step ? run.held : 1) * 100}%`;
    $('calibration-field').dataset.step = step ?? '';
    const dot = $('calibration-dot'); dot.hidden = !turned;
    if (turned) { const put = (v: number) => `${Math.max(3, Math.min(97, 50 + v * SCALE))}%`; dot.style.left = put(run.middle.yaw - turned.yaw); dot.style.top = put(run.middle.pitch - turned.pitch); }
    $('calibration-again').hidden = at === 0; $('calibration-close').textContent = step ? 'Cancel' : 'Close';
  }
}
