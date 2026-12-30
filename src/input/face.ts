import { type Away, Centre, type Reach, USUAL, onlyTurned } from '../cockpit/away';
import { type Camera, camerasIn, findCamera, pictureFrom } from './cameras';

export type FaceNews = { kind: 'ready' } | { kind: 'failed'; why: string } | { kind: 'face'; matrix: number[] | null; time: number; took: number };

/** Without a face for this long, in milliseconds, the head goes back to the middle. Turned far, a face is often lost for a moment: the view waits for it. */
const LOST = 1200;
const STUCK = 'Head tracking stopped working. Switch it on again to retry';

/** Follows the player's head with a camera: the one they chose, or the one the browser offers. The pictures stay on the device. */
export class FaceTracker {
  state: 'off' | 'starting' | 'on' = 'off';
  /** What the readout shows: faces per second, how long one takes, and how old a picture is when its result is there, in milliseconds. */
  readonly pace = { faces: 0, took: 0, delay: 0 };
  seen = false;
  /** The cameras of this device, once the player has allowed one, and the one in use. */
  cameras: Camera[] = [];
  camera: Camera | null = null;
  get stream() { return this.video?.srcObject as MediaStream | null ?? null; }
  /** Leaning and tilting count as well, not only turning. */
  fine = true;
  private centre = new Centre();
  /** How far this player turns the head, once calibrated. Null for the usual reach. */
  set reach(to: Reach | null) { this.centre.reach = to ?? USUAL; }
  /** How far the player's own head is turned, in degrees, or null while that is not known. */
  get turned() { return this.seen ? this.centre.turned : null; }
  private video: HTMLVideoElement | null = null;
  private worker: Worker | null = null;
  private busy = false;
  private shown = -1;
  private last = -Infinity;
  private count = { from: 0, n: 0 };
  /** Goes up with every start and stop, so that a late answer to an earlier one is ignored. */
  private turn = 0;

  /** `lost` is told why, if tracking stops by itself later on. */
  constructor(private lost: (why: string) => void, private changed: () => void = () => {}) {
    // An iPhone may be connected at any time.
    navigator.mediaDevices?.addEventListener?.('devicechange', () => { void this.look().then(this.changed); });
  }
  find(chosen: Camera | null) { return findCamera(chosen, this.cameras); }
  /** Look again which cameras there are. */
  async look() {
    const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => null);
    if (!all) return;
    const named = camerasIn(all);
    // Without their names, the ones known from before are still the better list.
    if (named.length || !all.some(d => d.kind === 'videoinput')) this.cameras = named;
  }

  /** Opens the chosen camera, or another one when it is not connected. */
  private async open(chosen: Camera | null, stale: () => boolean): Promise<MediaStream> {
    const ask = (video: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio: false, video });
    let stream = await ask(pictureFrom(chosen));
    const used = () => { const t = stream.getVideoTracks()[0]; return { id: t.getSettings().deviceId ?? '', name: t.label }; };
    await this.look();
    // The browser takes the choice as a wish only, and may have given the camera a new id since the last visit.
    const right = this.find(chosen);
    if (right && right.id !== used().id && !stale()) {
      for (const t of stream.getTracks()) t.stop();
      stream = await ask(pictureFrom(right, true));
    }
    if (!stale()) this.camera = used();
    return stream;
  }

  /** Asks for the camera. Returns why it did not work, or nothing. */
  async start(chosen: Camera | null = null): Promise<string> {
    this.stop();
    if (!navigator.mediaDevices?.getUserMedia) return 'The browser only gives the camera to a page with a secure address (https)';
    const turn = this.turn;
    this.state = 'starting';
    let stream: MediaStream;
    try { stream = await this.open(chosen, () => turn !== this.turn); }
    catch (e) {
      if (turn !== this.turn) return '';
      this.stop();
      const mine = this.turn;
      // With the list, the player can choose another one.
      await this.look();
      if (mine !== this.turn) return '';
      const name = e instanceof DOMException ? e.name : '';
      return name === 'NotAllowedError' ? 'The camera is not allowed for this page. You can change that in the settings of the browser' : name === 'NotFoundError' ? 'There is no camera' : 'The camera could not be started. Another program may be using it';
    }
    const end = () => { for (const t of stream.getTracks()) t.stop(); };
    if (turn !== this.turn) { end(); return ''; }
    const video = this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
    // Safari may stop a video that is not on the page.
    video.className = 'eye'; video.setAttribute('aria-hidden', 'true');
    document.body.append(video);
    stream.getVideoTracks()[0].onended = () => { if (turn === this.turn) this.fail('The camera was switched off'); };
    try {
      await video.play();
      const worker = this.worker = new Worker(new URL('./faceWorker.ts', import.meta.url), { type: 'module' });
      await new Promise<void>((ready, failed) => {
        worker.onerror = e => failed(e);
        worker.onmessage = ({ data }: MessageEvent<FaceNews>) => { if (data.kind === 'ready') ready(); else if (data.kind === 'failed') failed(new Error(data.why)); };
        // Stopped while it was loading: the worker will never answer.
        this.giveUp = ready;
      });
      if (turn !== this.turn) return '';
      worker.onerror = () => this.fail(STUCK);
      worker.onmessage = ({ data }: MessageEvent<FaceNews>) => this.hear(data);
    } catch (e) {
      if (turn !== this.turn) return '';
      console.error('Head tracking', e);
      this.stop();
      return 'Head tracking could not be loaded';
    }
    this.recentre();
    this.state = 'on';
    return '';
  }
  private giveUp = () => {};
  private fail(why: string) { this.stop(); this.lost(why); }

  stop() {
    this.turn++;
    this.worker?.terminate(); this.worker = null;
    this.giveUp();
    if (this.video) { for (const t of (this.video.srcObject as MediaStream).getTracks()) { t.onended = null; t.stop(); } this.video.srcObject = null; this.video.remove(); this.video = null; }
    this.camera = null;
    this.state = 'off'; this.busy = this.seen = false; this.shown = -1; this.last = -Infinity;
    Object.assign(this.pace, { faces: 0, took: 0, delay: 0 }); this.count = { from: 0, n: 0 };
  }

  /** The way the player sits and looks next becomes straight ahead. */
  recentre() { this.centre.clear(); }

  private hear(news: FaceNews) {
    if (news.kind === 'failed') { console.error('Head tracking', news.why); this.fail(STUCK); return; }
    if (news.kind !== 'face') return;
    this.busy = false;
    const now = performance.now(), mean = (a: number, b: number) => a ? a + (b - a) * 0.1 : b;
    this.pace.took = mean(this.pace.took, news.took); this.pace.delay = mean(this.pace.delay, now - news.time);
    this.count.n++;
    if (news.matrix) { this.centre.add(news.matrix, news.time / 1000); this.last = now; }
  }

  /** Call for every picture of the game. Returns how far the head is from the middle, or null when that is not known or not wanted. */
  update(now: number, wanted: boolean): Away | null {
    if (this.state !== 'on') return null;
    if (now - this.count.from > 1000) { this.pace.faces = this.count.from ? this.count.n * 1000 / (now - this.count.from) : 0; this.count = { from: now, n: 0 }; }
    if (!wanted) { this.seen = false; return null; }
    const { video, worker } = this;
    if (video && worker && !this.busy && video.readyState >= 2 && video.currentTime !== this.shown) {
      this.busy = true; this.shown = video.currentTime;
      const time = performance.now();
      createImageBitmap(video).then(frame => { if (worker === this.worker) worker.postMessage({ frame, time }, [frame]); else frame.close(); }, () => { if (worker === this.worker) this.busy = false; });
    }
    this.seen = performance.now() - this.last < LOST;
    const { away } = this.centre;
    return !this.seen || !away ? null : this.fine ? away : onlyTurned(away);
  }
}
