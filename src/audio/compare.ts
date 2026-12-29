import { type Bar, DRAMATIC, SCORE, STEP_SECONDS, playStep, room } from './theme';

/** /music.html: both versions of the theme in step, so the ear can switch between them. Not part of the built game. */
const RATE = 44100, STEPS = SCORE.length * 16, SECONDS = STEPS * STEP_SECONDS, TAIL = 5;
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

/** One pass as a seamless loop: what rings on past the end is added to the start. */
export async function render(score: Bar[]) {
  const ctx = new OfflineAudioContext(2, Math.ceil((SECONDS + TAIL) * RATE), RATE), out = room(ctx, ctx.destination), size = Math.round(SECONDS * RATE);
  for (let n = 0; n < STEPS; n++) playStep(ctx, out, n, n * STEP_SECONDS, false, score);
  const full = await ctx.startRendering(), loop = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: RATE });
  for (let c = 0; c < 2; c++) {
    const from = full.getChannelData(c), to = loop.getChannelData(c);
    to.set(from.subarray(0, size));
    for (let i = size; i < from.length; i++) to[i - size] += from[i];
  }
  return loop;
}

const names = ['now', 'dramatic'] as const;
type Name = typeof names[number];
let ctx: AudioContext | null = null, playing: { sources: AudioBufferSourceNode[]; gains: Record<Name, GainNode>; began: number } | null = null, chosen: Name | null = null;
const loops = {} as Record<Name, AudioBuffer>;
const seek = $<HTMLInputElement>('seek');

const show = () => {
  if (playing && ctx) seek.value = String(Math.max(0, ctx.currentTime - playing.began) % SECONDS);
  const at = Math.floor(Number(seek.value));
  $('time').textContent = `${Math.floor(at / 60)}:${String(at % 60).padStart(2, '0')}`;
};
function stop() {
  playing?.sources.forEach(s => s.stop());
  playing = null; chosen = null;
  for (const n of names) $(n).setAttribute('aria-pressed', 'false');
  $('status').textContent = 'Stopped.';
}
function start(at: number) {
  ctx ??= new AudioContext();
  void ctx.resume();
  playing?.sources.forEach(s => s.stop());
  const c = ctx, gains = {} as Record<Name, GainNode>, when = c.currentTime + 0.05;
  const sources = names.map(name => {
    const g = gains[name] = c.createGain(), s = c.createBufferSource();
    g.gain.value = name === chosen ? 0.55 : 0; // As loud as in the intro.
    s.buffer = loops[name]; s.loop = true; s.connect(g); g.connect(c.destination); s.start(when, at);
    return s;
  });
  playing = { sources, gains, began: when - at };
}
function choose(name: Name) {
  chosen = name;
  if (!playing) start(Number(seek.value) % SECONDS);
  for (const n of names) { playing!.gains[n].gain.setTargetAtTime(n === name ? 0.55 : 0, ctx!.currentTime, 0.08); $(n).setAttribute('aria-pressed', String(n === name)); }
  $('status').textContent = name === 'now' ? 'Playing the earlier version.' : 'Playing the version in the intro.';
}
const go = (at: number) => { seek.value = String(at); if (playing) start(at % SECONDS); show(); };

for (const n of names) $(n).onclick = () => choose(n);
$('stop').onclick = stop;
$('peak').onclick = () => { go(35); if (!playing) choose('dramatic'); };
seek.oninput = () => go(Number(seek.value));
setInterval(show, 250);

try {
  [loops.now, loops.dramatic] = await Promise.all([render(SCORE), render(DRAMATIC)]);
  for (const id of [...names, 'stop', 'peak', 'seek']) $<HTMLButtonElement>(id).disabled = false;
  $('status').textContent = 'Ready. Choose a version to start.';
} catch { $('status').textContent = 'The music could not be prepared. Reload the page to try again.'; }
