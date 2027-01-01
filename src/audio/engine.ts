import { type Flight, SPOOL, axes, running } from '../sim/flight';
import { Barrier, soundSpeed } from '../sim/barrier';
import { rough } from '../sim/paving';
import { type Vec3, clamp, len, smooth } from '../sim/math';
import type { Voice } from '../sim/radio';
import { radarBeat } from '../sim/underFire';
import { BURST, type Name, RATE } from './kit';
import { type Heard, Passing } from './passing';
import { type Mixed } from './rival';
import { CROWD, LOUD, OWN, SPEAKS, talking } from './radio';
import { climb, flameout, rundown, rushing, spoolGain, swell, turning } from './starting';
import { Theme } from './theme';

const LOOPS = ['rumble', 'roar', 'whine', 'burner', 'air', 'buffet', 'roll', 'brake', 'pump', 'twin', 'howl'] as const satisfies readonly Name[];
type Loop = typeof LOOPS[number];
/** Where the ear is: in the cockpit, or outside this many metres from the jet. */
export interface Ear { inside: boolean; metres: number; /** The brakes are on. */ brake?: boolean; /** The listener stands still while the jet flies past: both places, and the time in seconds. */ post?: { time: number; jet: Vec3; vel: Vec3; ear: Vec3 } }
/** Heavy enough to push everything else aside for a moment: how much of it is left, and for how long. */
const PUSHED: Partial<Record<Name, [left: number, seconds: number]>> = { blast0: [0.2, 0.9], blast1: [0.2, 0.9], crash: [0.1, 1.6], sonic0: [0.35, 0.7], sonic1: [0.35, 0.7], hit0: [0.6, 0.12], hit1: [0.6, 0.12], hit2: [0.6, 0.12], hit3: [0.6, 0.12] };
/** Engine and wind stay this far down, to leave room for guns, hits and warnings. */
const BED = 0.6;
/**
 * What still gets through to a pilot, in hertz: nothing above it is heard. The world outside has to pass the canopy and the helmet. A blow to the
 * jet itself comes through the airframe and the seat. Radio and warnings are in the headset, so they stay clear. `free` is for the views from outside.
 */
const HEARD = { world: 620, wind: 650, frame: 1500, wing: 2000, gun: 1300, free: 16000 };
/** The brakes stay well below the noise of the wheels. */
const BRAKES = 0.12;
/** Seconds that the legs go on squeaking after a touchdown. */
const SETTLES = 2.5;
/** Seconds between two hits that are heard one by one. */
const HIT_GAP = 0.045;
/** Sounds of which there are several, so that the same one is never heard twice in a row. */
const SEVERAL = {
  launch: ['launch0', 'launch1'], rocket: ['rocket0', 'rocket1', 'rocket2', 'rocket3'], hit: ['hit0', 'hit1', 'hit2', 'hit3'], blast: ['blast0', 'blast1'],
  near: ['near0', 'near1', 'near2'], boom: ['boom0', 'boom1', 'boom2'], squeak: ['squeak0', 'squeak1', 'squeak2', 'squeak3'],
  sonic: ['sonic0', 'sonic1'],
} as const satisfies Record<string, readonly Name[]>;
interface Play { gain?: number; rate?: number; pan?: number; /** Seconds from now. */ wait?: number; /** Nothing above this frequency gets through. */ dull?: number; /** It happens outside, so the canopy muffles it. */ outside?: boolean; /** The way it takes to the pilot: from the world outside, or through the airframe. */ via?: 'world' | 'frame'; /** Somewhere of its own instead. */ into?: AudioNode }

/** The jet, its weapons and what hits it, mixed live from the recordings in `kit.ts`, and the warning tones. */
export class Sound {
  muted = false;
  /** How much the pilot hears, 1 all. Less while fainting. */
  hearing = 1;
  private ctx: AudioContext | null = null;
  private theme: Theme | null = null;
  private musicLevel = 0;
  private musicCalm = false;
  private nodes!: { /** Where the other jet is, left or right. */ beside: StereoPannerNode; master: GainNode; /** All that is not a warning. */ bed: GainNode; pushed: GainNode; events: GainNode; canopy: BiquadFilterNode; /** Two filters each, one after the other: they cut twice as steeply. */ world: BiquadFilterNode[]; wind: BiquadFilterNode[]; frame: BiquadFilterNode[]; muffle: BiquadFilterNode; hum: OscillatorNode; humGain: GainNode; beep: GainNode; seeker: GainNode; seekerTone: OscillatorNode; tone: OscillatorNode; noise: AudioBuffer };
  private readonly kit = new Map<Name, AudioBuffer>();
  private readonly loops = new Map<Loop, { gain: GainNode; source: AudioBufferSourceNode | null; rate: number }>();

  constructor() {
    if (typeof Worker === 'undefined') return;
    new Worker(new URL('./kitWorker.ts', import.meta.url), { type: 'module' }).onmessage = ({ data: { name, sides } }: MessageEvent<{ name: Name; sides: Float32Array<ArrayBuffer>[] }>) => {
      const b = new AudioBuffer({ numberOfChannels: sides.length, length: sides[0].length, sampleRate: RATE });
      sides.forEach((side, i) => b.copyToChannel(side, i));
      this.kit.set(name, b);
      this.spin();
    };
  }

  /** Browsers only allow sound after a key press or click. */
  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    const ctx = this.ctx = new AudioContext();
    this.theme = new Theme(ctx);
    this.theme.calm = this.musicCalm;
    this.theme.level(this.musicLevel);
    const gain = (v: number, to: AudioNode) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type: BiquadFilterType, f: number, to: AudioNode) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = 0.5; n.connect(to); return n; };
    const master = gain(0, ctx.destination);
    // An explosion on top of the afterburner must not overload the loudspeaker. Anything softer passes as it is, so that a bang stays a bang.
    const press = ctx.createDynamicsCompressor(); press.threshold.value = -4; press.knee.value = 4; press.ratio.value = 12; press.attack.value = 0.002; press.release.value = 0.12; press.connect(gain(1.2, master));
    const events = gain(1, press), pushed = gain(1, press), bed = gain(BED, pushed), canopy = filter('lowpass', HEARD.gun, events), muffle = filter('lowpass', 1200, bed);
    const steep = (f: number, to: AudioNode) => { const last = filter('lowpass', f, to); return [filter('lowpass', f, last), last]; }, world = steep(HEARD.world, events), frame = steep(HEARD.frame, events), wind = steep(HEARD.wind, bed);
    const beside = ctx.createStereoPanner(); beside.connect(world[0]);
    for (const name of LOOPS) this.loops.set(name, { gain: gain(0, name === 'twin' || name === 'howl' ? beside : ['rumble', 'roar', 'whine', 'burner'].includes(name) ? muffle : name === 'air' || name === 'buffet' ? wind[0] : bed), source: null, rate: 1 });
    this.spin();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hum = ctx.createOscillator(); hum.type = 'sawtooth'; const humGain = gain(0, master); hum.connect(filter('lowpass', 420, humGain)); hum.start();
    const beep = gain(0, master), tone = ctx.createOscillator(); tone.type = 'square'; tone.frequency.value = 720; tone.connect(beep); tone.start();
    // Seeker: a growl that turns into a steady tone.
    const seeker = gain(0, master), seekerTone = ctx.createOscillator(); seekerTone.type = 'triangle'; seekerTone.connect(seeker); seekerTone.start();
    this.nodes = { beside, master, bed, pushed, events, canopy, world, wind, frame, muffle, hum, humGain, beep, seeker, seekerTone, tone, noise };
  }

  /** Start the loops whose recordings are ready. */
  private spin() {
    for (const [name, l] of this.loops) {
      const buffer = this.kit.get(name);
      if (l.source || !buffer) continue;
      l.source = this.ctx!.createBufferSource();
      l.source.buffer = buffer; l.source.loop = true; l.source.playbackRate.value = l.rate;
      l.source.connect(l.gain); l.source.start(0, Math.random() * buffer.duration);
    }
  }
  private sat = true;
  /** Sit in the cockpit, or listen from outside. */
  private sit(inside: boolean) {
    if (inside === this.sat) return;
    this.sat = inside;
    // At once, not gliding: a filter that nothing passes through stands still, and the next bang would start with the old setting.
    for (const way of ['world', 'wind', 'frame'] as const) for (const f of this.nodes[way]) f.frequency.setValueAtTime(inside ? HEARD[way] : HEARD.free, this.ctx!.currentTime);
  }
  /** How loud and how fast a loop runs. */
  private run(name: Loop, gain: number, rate = 1, settle = 0.07) {
    const l = this.loops.get(name)!, t = this.ctx!.currentTime;
    l.gain.gain.setTargetAtTime(gain, t, settle);
    l.rate = rate;
    l.source?.playbackRate.setTargetAtTime(rate, t, settle);
  }
  /** Play a recording once. No two sound exactly alike. */
  play(name: Name, { gain = 1, rate = 1, pan = 0, wait = 0, dull = 0, outside = false, via, into }: Play = {}) {
    const ctx = this.ctx, buffer = this.kit.get(name);
    if (!ctx || !buffer) return;
    const t = ctx.currentTime + wait, src = ctx.createBufferSource(), g = ctx.createGain(), side = ctx.createStereoPanner();
    src.buffer = buffer; src.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = gain; side.pan.value = pan;
    src.connect(g); g.connect(side);
    const to = into ?? (via ? this.nodes[via][0] : outside ? this.nodes.canopy : this.nodes.events);
    if (dull) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = dull; f.Q.value = 0.5; side.connect(f); f.connect(to); } else side.connect(to);
    src.start(t);
    const push = PUSHED[name];
    if (push) { const p = this.nodes.pushed.gain; p.cancelScheduledValues(t); p.setTargetAtTime(1 - (1 - push[0]) * Math.min(1, gain), t, 0.008); p.setTargetAtTime(1, t + push[1] * 0.35, push[1]); }
  }

  private readonly last: Partial<Record<keyof typeof SEVERAL, number>> = {};
  /** Another one of several than the last time. */
  private another(kind: keyof typeof SEVERAL): Name {
    const all = SEVERAL[kind], was = this.last[kind] ?? 0, now = this.last[kind] = (was + 1 + Math.floor(Math.random() * (all.length - 1))) % all.length;
    return all[now];
  }

  /** Play the theme at this level; 0 fades it out. Calm leaves out the piano and the pulse. */
  music(level: number, calm = false) {
    this.musicCalm = calm;
    if (this.theme) this.theme.calm = calm;
    if (level === this.musicLevel) return;
    this.musicLevel = level;
    this.theme?.level(level);
  }

  /** Start the theme at a place in the piece, silent until `from`; both in seconds. */
  cue(at: number, from: number) { this.theme?.restart(at, from); }
  get musicAt() { return this.theme?.at ?? null; }

  /** A lamp or a relay switches: a short dull knock. */
  clunk(loud = 1) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = this.nodes.noise; f.type = 'lowpass'; f.frequency.value = 420; g.gain.setValueAtTime(0.9 * loud, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    src.connect(f); f.connect(g); g.connect(this.nodes.events); src.start(t, 0.3); src.stop(t + 0.18);
  }
  /** A soft tone for a contact on the scope. */
  ping() {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g); g.connect(this.nodes.master); o.start(t); o.stop(t + 0.95);
  }

  /** The opening film: wind, the beating hum of a bomber's propellers, and your own engine, each from 0 to 1. `wind` is less indoors. */
  film(bomber: number, dark: number, engine = 0, wind = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, n = this.nodes, set = (p: AudioParam, v: number) => p.setTargetAtTime(v, t, 0.25);
    this.sit(false);
    set(n.master.gain, this.muted ? 0 : 0.5); set(n.bed.gain, BED);
    // Eight propellers never turn quite alike, so the hum swells and fades.
    set(n.hum.frequency, 49); set(n.humGain.gain, engine ? 0 : 0.16 * bomber * (0.75 + 0.25 * Math.sin(t * 4.1)) * (1 - dark));
    this.engine(engine, Math.max(0, engine - 0.9) * 10 * engine, { inside: false, metres: 45 }, engine ? 1 : 0, 0.25);
    this.run('rumble', (engine ? 0.3 * engine : 0) + 0.12 * bomber * (1 - dark), 1, 0.25);
    this.run('air', 0.11 * wind + 0.045 * Math.sin(t * 0.7) + 0.025 * Math.sin(t * 1.9), 0.62, 0.25);
    for (const quiet of ['buffet', 'roll', 'brake', 'pump', 'twin', 'howl'] as const) this.run(quiet, 0);
  }

  /** Metres to the ear a moment ago, and the pitch that follows from how fast that changes. */
  private far = 0;
  private readonly passing = new Passing();
  private shift = 1;
  /** The engine at this power, from 0 to 1, and the flame behind it. `on` is 0 while it stands still. `spin` is how fast the spool turns below idle. */
  private engine(power: number, flame: number, ear: Ear, on = 1, settle = 0.07, spin = 1, by: Heard | null = null) {
    const { inside } = ear, near = inside ? 1 : 1 / (1 + Math.max(0, ear.metres - 30) / 130), push = power * power;
    this.nodes.muffle.frequency.setTargetAtTime(inside ? 480 + power * 420 + flame * 400 : 1200 + 15000 * near, this.ctx!.currentTime, 0.05);
    const loud = on * (by ? by.gas * 2.2 : near * (inside ? 1 : 1.35)), sings = by ? on * by.spool * 1.35 : loud;
    const air = rushing(spin), whir = turning(spin);
    this.run('rumble', loud * air.gain * (0.11 + 0.17 * power + 0.16 * flame), (0.75 + 0.3 * power) * air.rate * this.shift, settle);
    this.run('roar', loud * air.gain * (0.05 + 0.3 * push + 0.12 * flame), (0.62 + 0.42 * power + 0.08 * flame) * air.rate * this.shift, settle);
    // Spools are heard best at low power: later the jet drowns them.
    this.run('whine', sings * whir.gain * (inside ? spoolGain(power) : 0.07 - 0.035 * power), (0.5 + 0.5 * power) * whir.rate * this.shift, settle);
    this.run('burner', loud * 0.9 * flame, (0.92 + 0.08 * power) * this.shift, settle);
  }

  /** Another jet close by, or nothing. In the cockpit only its deep part gets through, so there it is louder than it would be alone. */
  rival(m: Mixed | null) {
    if (!this.ctx) return;
    const much = this.inside ? 1.15 : 0.95;
    if (m) this.nodes.beside.pan.setTargetAtTime(m.side, this.ctx.currentTime, 0.08);
    this.run('twin', m ? much * (0.62 * m.roar + 0.4 * m.flame) : 0, m ? (0.9 + 0.12 * m.flame) * m.pitch : 1);
    this.run('howl', m ? much * 0.2 * m.howl : 0, m ? m.pitch : 1);
  }

  private pod = 0;
  private inside = true;
  /** A weapon leaves the jet: a long whoosh for a missile, a short one for a small rocket. Flares are only two dull pops behind you. */
  away(kind: 'launch' | 'rocket' | 'flare', wait = 0) {
    if (kind === 'flare') { this.play(kind, { wait, gain: 0.5, via: 'world' }); return; }
    // It rushes past close by, so more of it is heard than of the world further out. The pods take turns, left and right.
    this.pod = 1 - this.pod;
    this.play(this.another(kind), { wait, gain: { launch: 0.7, rocket: 0.42 }[kind], pan: kind === 'rocket' ? this.pod ? 0.45 : -0.45 : 0, dull: this.inside ? HEARD.wing : 0 });
  }
  /** You pull the handle: the canopy bangs off, and the gun and rocket of the seat throw you out into the wind. */
  eject() {
    this.play(this.another('near'), { gain: 0.35, rate: 1.7 });
    this.play(this.another('blast'), { gain: 0.8, rate: 1.25, wait: 0.35 });
    this.play(this.another('rocket'), { gain: 0.8, wait: 0.38 });
  }
  /** What you hear as the canopy opens and you climb out. While `motor` is on, a pump lifts the canopy. */
  private lifting = false;
  climb(what: 'latch' | 'motor' | 'open' | 'ladder' | 'step') {
    this.lifting = what === 'motor' || what === 'ladder' && this.lifting;
    if (what === 'latch') { this.shutter(); this.play('thump', { gain: 0.3, rate: 1.7, dull: 900 }); }
    else if (what === 'open') this.play('thump', { gain: 0.35, rate: 1.3, dull: 800 });
    else if (what === 'ladder') { this.play('own1', { gain: OWN, rate: 0.7, pan: 0.4 }); this.play('thump', { gain: 0.25, rate: 1.9, pan: 0.4, dull: 1200 }); }
    else if (what === 'step') this.play('thump', { gain: 0.16, rate: 2.1, dull: 900 });
  }
  /** Nothing moves any more. */
  climbed() { this.lifting = false; }
  /** The parachute fills with a dull flap. */
  billow() { this.play('thump', { gain: 0.5, rate: 0.6, dull: 700 }); }
  /** Something explodes this many metres away. Far off it is late, dull and soft, and in the cockpit it is only a thud, or nothing at all. `size` as the simulation gives it, 9 for a missile. */
  explosion(metres: number, size = 9) {
    if (metres > 14000) return;
    const big = clamp((size / 14) ** 0.35, 0.6, 1.5), wait = Math.min(6, metres / 340), rate = 1.12 / big, close = 1 / (1 + (metres / 260) ** 2), left = this.inside ? 0.9 / (1 + metres / 2500) : 1;
    if (close > 0.08) this.play(this.another('near'), { gain: 0.9 * big * close * left, rate, wait, via: 'world' });
    this.play(this.another('boom'), { gain: 0.75 * big * (1 - close * 0.6) / (1 + metres / 1400) * left, rate, wait, via: 'world', dull: Math.max(220, 2600 / (1 + metres / 900)) });
  }
  private boomedAt = -Infinity;
  /**
   * The jet gets faster than sound. A real pilot hears nothing of it, for the boom stays behind; here it is a deep thud in the cockpit, so that the moment is not lost.
   * From outside it is the full double bang. In the fly-by view every new place hears its own, so those that follow soon are softer.
   */
  sonic(weight = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, again = t - this.boomedAt < 8;
    this.boomedAt = t;
    this.play(this.another('sonic'), { gain: (this.inside ? 1.1 : 0.95) * weight * (again ? 0.45 : 1), via: 'world' });
  }
  private shockAt = -Infinity;
  /** Another jet's boom gets here, `wait` seconds from now. From further off it is softer and duller. Several at once would only be noise. */
  shock(metres: number, wait = 0) {
    if (!this.ctx) return;
    const at = this.ctx.currentTime + wait, gain = 0.9 * (this.inside ? 0.8 : 1) / (1 + metres / 1100);
    if (gain < 0.05 || Math.abs(at - this.shockAt) < 1.2) return;
    this.shockAt = at;
    this.play(this.another('sonic'), { gain, wait, via: 'world', dull: Math.max(260, 3400 / (1 + metres / 900)) });
  }
  private hitAt = -1;
  /** You are hit: by a cannon round, or by a missile's warhead. */
  hit(by: 'round' | 'missile') {
    if (!this.ctx) return;
    if (by === 'missile') { this.play(this.another('blast'), { gain: 1.4, via: 'frame' }); return; }
    const t = this.ctx.currentTime;
    if (t - this.hitAt < HIT_GAP) return;
    this.hitAt = t;
    this.play(this.another('hit'), { via: 'frame', gain: 0.8 + Math.random() * 0.15, rate: 0.9 + Math.random() * 0.2, pan: Math.random() * 1.2 - 0.6 });
  }

  private fire: { source: AudioBufferSourceNode; began: number } | null = null;
  /** The cannon runs in whole rounds: it stops after one, and only then comes the echo. It sits low on the left. */
  private cannon(on: boolean) {
    const ctx = this.ctx!, buffer = this.kit.get('gun'), pan = -0.18, gain = 0.65;
    if (on && !this.fire && buffer) {
      const source = ctx.createBufferSource(), g = ctx.createGain(), side = ctx.createStereoPanner();
      source.buffer = buffer; source.loop = true; g.gain.value = gain; side.pan.value = pan;
      source.connect(g); g.connect(side); side.connect(this.nodes.canopy);
      source.start();
      this.fire = { source, began: ctx.currentTime };
    } else if (!on && this.fire) {
      const { source, began } = this.fire, rounds = Math.max(1, Math.ceil((ctx.currentTime - began) * BURST.perSecond)), end = began + rounds / BURST.perSecond;
      source.stop(end);
      this.play('gunEnd', { gain, pan, wait: Math.max(0, end - ctx.currentTime), outside: true });
      this.fire = null;
    }
  }

  /** The call that is on the radio now, to cut it off when someone else comes in, and when the last one began. */
  private call: GainNode | null = null;
  private calledAt = -Infinity;
  private turn = 0;
  /** Ends the call of a voice that has finished. */
  private release: (() => void) | null = null;
  /** The voice has finished: the hiss ends, and the button is let go. */
  over() { this.release?.(); this.release = null; }
  /** A radio call: the button, a faint hiss while they talk, and the burst as they let go. `spoken`: a voice reads it, and `over` tells when it has finished. */
  radio(from: Voice, text: string, spoken = false) {
    this.release = null;
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime, how = SPEAKS[from], long = spoken ? 30 : talking(text), line = ctx.createGain(), n = this.turn = 1 - this.turn;
    this.call?.gain.setTargetAtTime(0, t, 0.006);
    this.call = line; line.connect(this.nodes.events);
    if (how === 'own') { 
      this.play('own0', { gain: OWN, into: line });
      const end = (wait: number) => this.play('own1', { gain: OWN * 0.8, wait, into: line });
      if (spoken) this.release = () => end(0); else end(long);
      return;
    }
    const loud = LOUD[how], crowded = t - this.calledAt < CROWD;
    this.calledAt = t;
    this.play(n ? `${how}Open1` : `${how}Open0`, { gain: loud.open, into: line });
    const close = (wait: number) => this.play(n ? `${how}Close1` : `${how}Close0`, { gain: loud.close * (0.85 + Math.random() * 0.3), wait, into: line });
    // Voices never talk over each other, so each one may have its whole radio.
    if (spoken) this.release = () => close(0); else if (crowded) return; else close(long);
    const buffer = this.kit.get(`${how}Hiss`);
    if (!buffer) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = buffer; src.loop = true;
    g.gain.setValueAtTime(0, t); g.gain.setValueAtTime(0, t + 0.03); g.gain.linearRampToValueAtTime(loud.hiss, t + 0.08); g.gain.setValueAtTime(loud.hiss, t + long); g.gain.linearRampToValueAtTime(0, t + long + 0.02);
    src.connect(g); g.connect(line); src.start(t, Math.random() * buffer.duration); src.stop(t + long + 0.03);
    if (spoken) this.release = () => { const now = ctx.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.008); src.stop(now + 0.05); close(0); };
  }
  /** The camera takes a picture. */
  shutter() { this.play('own0', { gain: OWN }); this.play('own1', { gain: OWN, wait: 0.09 }); }

  private beat = 1;
  private heardAt = 0;
  /** A radar sees you: a dry tick that speeds up as it aims. The first one comes at once. */
  private tick(s: Flight, radar: number | null) {
    const dt = Math.min(0.1, Math.max(0, s.time - this.heardAt));
    this.heardAt = s.time;
    if (radar === null || !this.ctx) { this.beat = 1; return; }
    this.beat += dt * radarBeat(radar);
    if (this.beat < 1) return;
    this.beat %= 1;
    const t = this.ctx.currentTime, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = 'triangle'; o.frequency.value = 2100;
    g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    o.connect(g); g.connect(this.nodes.master); o.start(t); o.stop(t + 0.05);
  }

  /** How fast the spool is heard to turn, 1 at idle or more, how much of the flame is heard, and whose they are. */
  private spool = 1;
  private flame = 0;
  private engineOf: Flight | null = null;
  private follow(s: Flight, dt: number) {
    if (this.engineOf !== s) { this.engineOf = s; this.spool = s.starting ? climb(s.spin) : s.spin; this.flame = s.burning ? 1 : 0; }
    this.spool = s.spin >= 1 ? 1 : s.starting ? Math.max(this.spool, climb(s.spin)) : rundown(this.spool, s.onGround ? 0 : Math.min(s.spin, SPOOL.mill), dt);
    this.flame = swell(this.flame, s.burning, dt);
  }

  /** What was so a moment ago, to hear what changes. */
  private was: { flight: Flight; ground: boolean; crashed: boolean; speed: number; nose: boolean; running: boolean; broken: boolean } | null = null;
  private landedAt = -Infinity;
  /** The main wheels are down after a flight, and the nose wheel is not yet. */
  private settling = false;
  private squeakAt = 0;
  private barrier = new Barrier();
  /** What happens once: wheels touch, the engine goes out, the jet breaks, or it gets faster than sound. */
  private moments(s: Flight, speed: number, /** Someone on the way hears it when it gets there. */ post: boolean) {
    const now = { flight: s, ground: s.onGround, crashed: !!s.crashed, speed, nose: s.onGround && axes(s.att).fwd.y < 0.012, running: running(s), broken: !!s.broken }, was = this.was, t = this.ctx!.currentTime;
    this.was = now;
    // Another flight has begun: nothing has happened in it yet.
    if (!was || was.flight !== s) { this.landedAt = -Infinity; this.settling = false; this.barrier = new Barrier(); this.barrier.step(speed / soundSpeed(s.pos.y), 0); return; }
    if (now.crashed) { if (!was.crashed) this.play('crash', { via: 'frame', gain: 0.55 + 0.7 * smooth(20, 120, was.speed) }); return; }
    if (now.broken && !was.broken) this.play('crash', { via: 'frame', gain: 0.3 + 0.3 * smooth(20, 80, speed) });
    if (this.barrier.step(speed / soundSpeed(s.pos.y), 0) && !post) this.sonic();
    if (now.ground && !was.ground && t - this.landedAt > 0.5) {
      this.landedAt = t; this.settling = true;
      const hard = clamp(s.touchdown / 4, 0, 1);
      this.play('screech', { gain: 0.52 * smooth(15, 75, speed), rate: 0.85 + speed / 400 });
      this.squeakAt = t + 0.35;
      this.play('thump', { gain: 0.4 + 0.5 * hard, rate: 1.1 - 0.2 * hard });
    } else if (now.nose && !was.nose && was.ground && speed > 15) { this.play('thump', { gain: 0.3, rate: 1.15 }); if (this.settling) this.play(this.another('squeak'), { gain: 0.2, wait: 0.12 }); this.settling = false; }
    if (was.running && !now.running) this.play('flameout', { gain: flameout(s.power), via: 'frame' });
  }

  update(s: Flight, /** The jet is on fire, or something else is wrong. */ warning: boolean | 'fire', paused: boolean, arms: { firing: boolean; lock: number } | null = null, missile = false, /** How far a radar has got with aiming at you, 0 to 1, or nothing if none sees you. */ radar: number | null = null, ear: Ear = { inside: true, metres: 0 }) {
    if (!this.ctx) return;
    this.tick(s, paused || missile ? null : radar);
    const t = this.ctx.currentTime, n = this.nodes, set = (p: AudioParam, v: number, settle = 0.06) => p.setTargetAtTime(v, t, settle), speed = len(s.vel), { inside } = ear;
    this.inside = inside; this.sit(inside);
    if (!paused || s.crashed) this.moments(s, speed, !!ear.post);
    // The noise of a crash rings out while the game already asks what to do next.
    set(n.master.gain, this.muted || paused && !s.crashed ? 0 : 0.5 * this.hearing);
    set(n.bed.gain, s.crashed ? 0 : BED);
    set(n.canopy.frequency, inside ? HEARD.gun : HEARD.free); set(n.humGain.gain, 0);

    // Something that comes towards you sounds higher, and lower once it has passed. A camera that jumps says nothing about speed.
    const gone = clamp(t - this.heardFrom, 0.001, 0.2), going = (ear.metres - this.far) / gone;
    this.far = ear.metres; this.heardFrom = t;
    const by = ear.post ? this.passing.hear(ear.post.time, ear.post.jet, ear.post.vel, ear.post.ear, soundSpeed(ear.post.jet.y)) : null;
    if (by?.boom && !paused) this.sonic(by.boom);
    if (by) ear = { ...ear, metres: by.metres }; else this.passing.clear();
    if (inside) this.shift = 1; else if (by) this.shift = by.pitch; else if (Math.abs(going) < 900) this.shift += (clamp(340 / (340 + Math.max(-200, going)), 0.6, 1.8) - this.shift) * Math.min(1, gone * 9);
    this.follow(s, paused ? 0 : gone);
    this.engine(s.power, smooth(0, 1, this.flame), ear, 1, this.spool < 1 ? 0.25 : 0.07, this.spool, by);

    // What counts is how hard the air presses: fast and low is loud, fast and high is not.
    const press = Math.exp(-Math.max(s.pos.y, 0) / 9000) * (speed / 300) ** 2, near = inside ? 1 : by ? 0.6 * by.air : 0.6 / (1 + Math.max(0, ear.metres - 30) / 60);
    this.run('air', near * (inside ? 0.8 : 1) * Math.min(0.55, 0.3 * press ** 0.75) * (1 + 0.35 * s.wheels), 0.6 + 0.5 * Math.min(1.5, speed / 300));
    const torn = s.onGround ? 0 : smooth(0.16, 0.36, Math.abs(s.alpha)) * Math.min(1, press * 3) + (s.stalled ? 0.5 : 0) + s.wheels * Math.min(0.5, press * 1.4) + (ear.brake ? Math.min(0.6, press * 1.2) : 0);
    this.run('buffet', near * 0.42 * Math.min(1, torn), 0.8 + 0.5 * Math.min(1, press));

    const rolling = s.onGround ? Math.min(1, speed / 75) : 0;
    // Grass rumbles deeper and louder than concrete. Without wheels the belly scrapes over it.
    const soft = s.onGround && (!!s.broken || rough(s.pos));
    this.run('roll', near * (soft ? 1.6 : 1.15) * rolling ** 0.6, (0.55 + 0.55 * rolling) * (soft ? 0.7 : 1));
    // The legs squeak only while they take up the weight after a touchdown, less and less. Taxiing and taking off, you hear just the wheels roll.
    const fresh = 1 - (t - this.landedAt) / SETTLES;
    if (s.onGround && !paused && !s.crashed && speed > 15 && fresh > 0 && t > this.squeakAt) {
      this.squeakAt = t + 0.35 + Math.random() * 0.6;
      this.play(this.another('squeak'), { gain: near * (0.1 + Math.random() * 0.1) * (0.4 + 0.6 * fresh), rate: 0.85 + Math.random() * 0.35, pan: Math.random() < 0.5 ? -0.4 : 0.4 });
    }
    this.run('brake', s.onGround && (ear.brake || s.broken) ? near * BRAKES * (s.broken ? 2 : 1) * smooth(1, 25, speed) : 0, 0.75 + 0.3 * rolling, 0.15);
    this.run('pump', this.lifting ? 0.12 : !s.onGround && s.wheels > 0 && s.wheels < 1 ? near * 0.105 : 0, 1, 0.12);
    this.cannon(!!arms?.firing && !paused && !s.crashed);

    const quiet = !!s.crashed;
    set(n.seeker.gain, arms?.lock && !quiet ? 0.05 : 0);
    set(n.seekerTone.frequency, arms && arms.lock >= 1 ? 940 : 420);
    // An incoming missile beeps higher and faster than any other warning.
    // Fire is the only warning with two tones, high and low in turn, without a pause.
    const fire = warning === 'fire' && !missile;
    n.tone.frequency.setValueAtTime(missile ? 1450 : fire ? Math.floor(s.time * 4) % 2 ? 610 : 915 : 720, t);
    const on = !quiet && (missile ? Math.floor(s.time * 11) % 2 === 0 : fire || warning && Math.floor(s.time * 5) % 2 === 0);
    n.beep.gain.setTargetAtTime(on ? 0.07 : 0, t, missile ? 0.01 : 0.06);
  }
  private heardFrom = 0;
}
