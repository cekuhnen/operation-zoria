/**
 * An original piece in D minor, played live by simple synth voices: a modern, cold and sparse mood
 * for a real war in the north, not a folk tune. Low held chords, a soft bass pulse and a few felt
 * piano notes. No fiddle, singers, lute or hand drum: together those sound like a fantasy game.
 */
const BPM = 72, STEP = 60 / BPM / 4, BAR = 16;
/** [sixteenth, MIDI note, how hard it is struck from 0 to 1]. Piano notes ring on until they fade. */
export type Note = [at: number, note: number, touch: number];

interface Chord { bass: number; pad: number[] }
const Dm: Chord = { bass: 38, pad: [50, 57, 64, 65] }, Bb: Chord = { bass: 34, pad: [50, 53, 57, 65] };
const Gm: Chord = { bass: 31, pad: [50, 55, 58, 69] }, Am: Chord = { bass: 33, pad: [52, 57, 60, 67] };

type Part = 'open' | 'watch' | 'move' | 'rest';
/** `push`, 0 to 1, is how far the dramatic version has built up in this bar. */
export type Bar = { part: Part; chord: Chord; tune: Note[]; push?: number };
/** The whole piece, bar by bar; it then starts over. */
export const SCORE: Bar[] = [];
const add = (part: Part, chords: Chord[], tune: Note[][]) => chords.forEach((chord, i) => SCORE.push({ part, chord, tune: tune[i] ?? [] }));
add('open', [Dm, Dm], [[], [[8, 69, 0.5]]]);
add('watch', [Dm, Dm, Bb, Bb, Gm, Gm, Am, Am], [
  [[0, 74, 0.7], [6, 76, 0.5], [12, 69, 0.6]], [], [[0, 74, 0.7], [6, 77, 0.6]], [[8, 76, 0.4]],
  [[0, 74, 0.7], [6, 70, 0.5], [12, 69, 0.5]], [], [[0, 72, 0.6], [8, 76, 0.5]], [],
]);
// The same four notes come back lower. The G sharp leaning on A is the one trace of a Ukrainian mode.
add('move', [Dm, Dm, Bb, Bb, Gm, Gm, Am, Dm], [
  [[0, 62, 0.8], [6, 64, 0.6], [12, 57, 0.7]], [[8, 68, 0.4], [12, 69, 0.5]], [[0, 62, 0.8], [6, 65, 0.7]], [[0, 70, 0.5], [8, 69, 0.5]],
  [[0, 62, 0.8], [6, 58, 0.6], [12, 57, 0.6]], [[8, 67, 0.5]], [[0, 64, 0.6], [8, 60, 0.5]], [[0, 62, 0.7]],
]);
add('rest', [Dm, Dm, Bb, Bb, Dm, Dm], [[], [], [[0, 69, 0.4]], [], [], []]);

/** The version for the opening film, of the same length. It opens the same way, builds, peaks and falls quiet. */
export const DRAMATIC: Bar[] = [
  ...SCORE.slice(0, 6),
  ...([[Gm, [[0, 62, 0.7], [6, 58, 0.6], [12, 57, 0.6]]], [Gm, []], [Am, [[0, 64, 0.7], [8, 60, 0.6]]], [Am, []], [Bb, [[0, 65, 0.8], [8, 70, 0.7]]], [Am, [[0, 69, 0.8], [8, 72, 0.8], [12, 76, 0.8]]]] as [Chord, Note[]][])
    .map(([chord, tune], i) => ({ part: 'move' as const, chord, tune, push: 0.1 + i * 0.1 })),
  ...([[Dm, [[0, 74, 1], [6, 76, 0.8], [12, 69, 0.9]]], [Dm, [[8, 69, 0.7], [12, 72, 0.7]]], [Bb, [[0, 74, 1], [6, 77, 0.9]]], [Bb, [[0, 76, 0.8], [8, 74, 0.8]]],
    [Gm, [[0, 74, 1], [6, 79, 0.9], [12, 77, 0.8]]], [Gm, [[8, 76, 0.7], [12, 74, 0.7]]], [Am, [[0, 76, 1], [8, 81, 0.9]]], [Am, [[0, 79, 0.8], [8, 76, 0.8]]]] as [Chord, Note[]][])
    .map(([chord, tune], i) => ({ part: 'move' as const, chord, tune, push: 0.8 + Math.min(i, 4) * 0.05 })),
  { part: 'rest', chord: Dm, tune: [[0, 62, 0.7]] }, { part: 'rest', chord: Dm, tune: [[8, 68, 0.4], [12, 69, 0.5]] }, { part: 'rest', chord: Dm, tune: [] }, { part: 'rest', chord: Dm, tune: [] },
];

const hz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/** One oscillator through a low-pass filter: it swells in, holds, and fades out over `release` seconds. */
function hold(ctx: BaseAudioContext, out: AudioNode, note: number, t: number, length: number, v: { type: OscillatorType; level: number; attack: number; release: number; bright: number; detune?: number }) {
  const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + length + v.release;
  o.type = v.type; o.frequency.value = hz(note); o.detune.value = v.detune ?? 0;
  f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = v.bright;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v.level, t + v.attack);
  g.gain.setValueAtTime(v.level, t + Math.max(v.attack, length)); g.gain.linearRampToValueAtTime(0, end);
  o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(end);
}
/** A felt piano: a few pure partials, the high ones dying first, with no hard edge at the start. */
function piano(ctx: BaseAudioContext, out: AudioNode, note: number, t: number, touch: number) {
  for (const [partial, level, ring] of [[1, 1, 3.2], [2.002, 0.28, 1.7], [3.006, 0.09, 0.9], [4.012, 0.03, 0.5]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), peak = 0.13 * touch * level;
    o.frequency.value = hz(note) * partial;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + 0.014);
    g.gain.exponentialRampToValueAtTime(peak * 0.004, t + ring); g.gain.linearRampToValueAtTime(0, t + ring + 0.05);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + ring + 0.06);
  }
}

/** The layers that build the dramatic version: opening chords, a harder pulse, low swells and a deep impact. */
function drive(ctx: BaseAudioContext, out: AudioNode, { chord, push = 0 }: Bar, bar: number, s: number, t: number) {
  const long = STEP * BAR, peak = push >= 0.8;
  if (s === 0) {
    for (const note of chord.pad) hold(ctx, out, note, t, long, { type: 'sawtooth', level: 0.026 * push, attack: 1, release: 1.2, bright: 500 + 900 * push });
    // Two low voices a fifth apart swell through the bar, towards the next one.
    for (const note of [chord.bass + 12, chord.bass + 19]) hold(ctx, out, note, t, long, { type: 'sawtooth', level: 0.05 * push, attack: long * 0.8, release: 0.5, bright: 300 + 400 * push });
  }
  if (peak && s === 0 && bar % 2 === 0) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(36, t + 0.5);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 2);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + 2.05);
  }
  // Sixteenths fill in between the eighths once it nears the peak.
  if (s % 2 === 0 || push > 0.45) hold(ctx, out, chord.bass + (s % 8 === 6 ? 19 : 12), t, 0.08, { type: 'sawtooth', level: (s % 4 === 0 ? 0.09 : s % 2 === 0 ? 0.06 : 0.035) * (0.5 + push / 2), attack: 0.01, release: 0.12, bright: 260 + 500 * push });
}

/** Everything that starts on one sixteenth note. When calm, only the held chords and bass are played. */
export function playStep(ctx: BaseAudioContext, out: AudioNode, n: number, t: number, calm = false, score = SCORE) {
  const bar = Math.floor(n / BAR) % score.length, s = n % BAR, { part, chord, tune, push } = score[bar], long = STEP * BAR;
  if (s === 0) {
    // Each bar's chord overlaps the next, so the sound never stops and starts.
    for (const note of chord.pad) for (const detune of [-5, 5]) hold(ctx, out, note, t, long, { type: 'sawtooth', level: 0.017, attack: 1.4, release: 1.6, bright: part === 'move' ? 620 : 430, detune });
    hold(ctx, out, chord.bass, t, long, { type: 'triangle', level: 0.1, attack: 0.6, release: 0.8, bright: 220 });
  }
  if (calm) return;
  if (push) drive(ctx, out, score[bar], bar, s, t);
  // A muted pulse on the eighths, felt more than heard, gives the middle its forward motion.
  if (part === 'move' && !push && s % 2 === 0) hold(ctx, out, chord.bass + 12, t, 0.09, { type: 'triangle', level: s % 8 === 0 ? 0.12 : 0.065, attack: 0.012, release: 0.16, bright: 340 });
  for (const [at, note, touch] of tune) if (at === s) {
    piano(ctx, out, note, t, touch);
    if (push && push >= 0.8) piano(ctx, out, note - 12, t, touch * 0.7);
  }
}
export const STEP_SECONDS = STEP;

/** A dark, even space behind the players. Connect the music to what this returns. */
export function room(ctx: BaseAudioContext, out: AudioNode): AudioNode {
  const input = ctx.createGain(), wet = ctx.createGain(), space = ctx.createConvolver(), size = Math.floor(ctx.sampleRate * 2.6);
  const echo = ctx.createBuffer(2, size, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = echo.getChannelData(c); let soft = 0; for (let i = 0; i < size; i++) { soft += (Math.random() * 2 - 1 - soft) * 0.15; d[i] = soft * (1 - i / size) ** 3; } }
  space.buffer = echo; wet.gain.value = 0.25;
  input.connect(out); input.connect(space); space.connect(wet); wet.connect(out);
  return input;
}

/** Schedules a little ahead of time, so it stays even when the page is busy. */
export class Theme {
  /** Only the held chords and bass, for screens where the player reads and plans. */
  calm = false;
  private out: GainNode;
  private players: AudioNode;
  private n = 0;
  private first = 0;
  private next = 0;
  private playing = false;
  constructor(private ctx: AudioContext) { this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(ctx.destination); this.players = room(ctx, this.out); setInterval(() => this.fill(), 60); }
  /** Begin at this many seconds into the piece. Silent until `from`, so that something else can come first. */
  restart(at = 0, from = 0) { this.n = Math.round(at / STEP); this.first = Math.round(from / STEP); this.next = 0; }
  /** Seconds into the piece as heard now, or nothing while it does not play. */
  get at(): number | null { return this.playing && this.next && this.ctx.state === 'running' ? this.n * STEP - (this.next - this.ctx.currentTime) : null; }
  /** 0 stops it after a short fade. */
  level(v: number) {
    if (v > 0 && !this.playing) this.next = 0;
    this.playing = v > 0;
    this.out.gain.setTargetAtTime(v, this.ctx.currentTime, v ? 0.3 : 0.5);
  }
  private fill() {
    if (!this.playing || this.ctx.state !== 'running') return;
    if (this.next < this.ctx.currentTime) this.next = this.ctx.currentTime + 0.05;
    while (this.next < this.ctx.currentTime + 0.25) { if (this.n >= this.first) playStep(this.ctx, this.players, this.n, this.next, this.calm, this.calm ? SCORE : DRAMATIC); this.n++; this.next += STEP; }
  }
}
