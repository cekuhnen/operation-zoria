import type { Voice } from '../sim/radio';
import { talking } from './radio';

/**
 * Daniel reads the radio calls. He is a voice of the player's own device: the game holds no recordings of him, sends nothing
 * anywhere, and stays with text alone where he is missing. The browser speaks past the game's own mix, so the radio is
 * only heard around the words, never on them.
 */

type Known = Pick<SpeechSynthesisVoice, 'name' | 'lang' | 'localService' | 'voiceURI'>;
/** The best Daniel there is, or none. Never a voice from the network: the words would leave the device. */
export function daniel<T extends Known>(all: readonly T[]): T | null {
  const worth = (v: Known) => /premium/i.test(v.name + v.voiceURI) ? 3 : /enhanced/i.test(v.name + v.voiceURI) ? 2 : /super-compact/i.test(v.voiceURI) ? 0 : 1;
  return all.filter(v => /^Daniel\b/.test(v.name) && /^en[-_]GB/i.test(v.lang) && v.localService).sort((a, b) => worth(b) - worth(a))[0] ?? null;
}

/** One man for everybody, so height and speed of the voice tell the speakers apart. 1 is how he is made. */
export const MANNER: Record<Voice, { pitch: number; rate: number }> = {
  TOWER: { pitch: 1, rate: 1 }, GROUND: { pitch: 0.84, rate: 0.97 }, SHIP: { pitch: 0.76, rate: 0.95 },
  YOU: { pitch: 1.05, rate: 1.06 }, TWO: { pitch: 1.14, rate: 1.1 }, THREE: { pitch: 0.93, rate: 1.1 }, LEAD: { pitch: 0.98, rate: 1.08 },
  FALK: { pitch: 0.88, rate: 1.05 }, HAUKKA: { pitch: 1.08, rate: 1.02 }, KORP: { pitch: 0.96, rate: 1.05 }, KALYNA: { pitch: 1.18, rate: 1.05 }, YAVIR: { pitch: 0.8, rate: 1.05 },
  BOMBER: { pitch: 0.72, rate: 0.95 }, TRANSPORT: { pitch: 0.9, rate: 1 }, UGGLA: { pitch: 1.03, rate: 1.02 }, CARGO: { pitch: 0.78, rate: 1.08 }, TROOPS: { pitch: 0.82, rate: 1.12 }, PILOT: { pitch: 1.1, rate: 1 }, GUEST: { pitch: 0.9, rate: 1.02 },
  LELEKA: { pitch: 1.02, rate: 1.06 }, SHERSHEN: { pitch: 0.86, rate: 1.08 },
};
/** The name each one gives before the message, after "This is". You are Lead, unless you fly as Two with a friend: see `Speaker.you`. */
export const CALLED: Record<Voice, string> = {
  TOWER: 'Tower', GROUND: 'Ground', SHIP: 'the ship', YOU: 'Lead', TWO: 'Two', THREE: 'Three', LEAD: 'Lead',
  FALK: 'Falk', HAUKKA: 'Haukka', KORP: 'Korp', KALYNA: 'Kalyna', YAVIR: 'Yavir', LELEKA: 'Leleka', SHERSHEN: 'Shershen',
  BOMBER: 'the bomber', TRANSPORT: 'the transport', UGGLA: 'Uggla', CARGO: 'Cargo seven one', TROOPS: 'the troops', PILOT: 'the pilot', GUEST: 'your guest',
};
/** Clear above the engine. */
const LOUD = 0.95;

const DIGITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const digits = (n: string) => [...n].map(d => DIGITS[+d]).join(' ');
const some = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`;
/** The words as a radio operator says them: directions digit by digit, no units in short, and no keys of the keyboard. */
export function aloud(text: string): string {
  return text
    .replace(/(^|[.!?] )Press [A-Z]\b[^.!?]*[.!?]?/g, '$1').replace(/ \([A-Z]\)/g, '')
    .replace(/\b(runway|heading|bearing) (\d{2,3})\b/gi, (_, what: string, n: string) => `${what} ${digits(n)}`)
    .replace(/\b(\d+):(\d\d)\b/g, (_, m: string, s: string) => [+m ? some(+m, 'minute') : '', +s || !+m ? some(+s, 'second') : ''].filter(Boolean).join(' '))
    .replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/(\d) km\/h/g, '$1 kilometres an hour').replace(/(\d) m\/s/g, '$1 metres a second').replace(/(\d) km\b/g, '$1 kilometres').replace(/(\d) m\b/g, '$1 metres')
    .replace(/\b(MiG|Su|Tu|F)-(?=\d)/g, '$1 ')
    .replace(/[\s.]+$/, '').trim();
}
/** The whole call: first who speaks, then a short stop, then the message. */
export function called(from: Voice, text: string, name = CALLED[from]): string {
  const words = aloud(text);
  // A ship that gives its own name has said it.
  return words && !words.startsWith('This is ') ? `This is ${name}. ${words}` : words;
}
/** About how long he talks, in seconds. */
export const lasts = (words: string) => 0.6 + words.length * 0.07;

type Synth = Pick<SpeechSynthesis, 'getVoices' | 'speak' | 'cancel' | 'speaking' | 'pending'> & { addEventListener?: SpeechSynthesis['addEventListener'] };
export class Speaker {
  /** The player wants to hear him. */
  on = true;
  /** Nothing is to be heard at all just now. */
  muted = false;
  /** Your own name on the radio. */
  you = CALLED.YOU;
  /** The device has told which voices it has. */
  changed: (() => void) | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  /** What is being said. It is kept here because browsers forget to tell the end of something nobody holds. */
  private now: { words: SpeechSynthesisUtterance; over: () => void; watch: ReturnType<typeof setTimeout> } | null = null;
  private woken = false;

  constructor(private readonly synth: Synth | null = typeof speechSynthesis === 'undefined' ? null : speechSynthesis) {
    // The list of voices often comes a moment after the page.
    this.look(); this.synth?.addEventListener?.('voiceschanged', () => { this.look(); this.changed?.(); });
  }
  private look() { this.voice = daniel(this.synth?.getVoices() ?? []); }
  /** Whether this device has him. */
  get here() { if (!this.voice) this.look(); return !!this.voice; }
  get ready() { return this.on && !this.muted && this.here; }
  get talking() { return !!this.now; }

  /** A tablet lets a page speak only once it has spoken during a tap. */
  wake() {
    if (this.woken || !this.ready) return;
    this.woken = true;
    const quiet = new SpeechSynthesisUtterance(' '); quiet.volume = 0; quiet.voice = this.voice; this.synth!.speak(quiet);
  }
  /** Says it, and cuts off whatever is still being said. False if he cannot; `over` comes once in any case where he can. */
  say(from: Voice, text: string, over: () => void, hearing = 1): boolean {
    const words = called(from, text, from === 'YOU' ? this.you : undefined);
    this.stop();
    if (!this.ready || !words) return false;
    const u = new SpeechSynthesisUtterance(words), { pitch, rate } = MANNER[from];
    u.voice = this.voice; u.lang = this.voice!.lang; u.pitch = pitch; u.rate = rate; u.volume = LOUD * hearing;
    // Some browsers never report the end. Nobody waits for them for ever.
    const mine = this.now = { words: u, over, watch: setTimeout(() => { if (this.now === mine) this.stop(); }, (lasts(words) * 1.6 + 1.5) * 1000) };
    let began = false;
    u.onstart = () => { began = true; };
    // Some take the words and never say them. Then the radio lasts as long as it does without a voice.
    u.onend = u.onerror = () => { if (this.now !== mine) return; if (began) { this.finish(); return; } clearTimeout(mine.watch); mine.watch = setTimeout(() => { if (this.now === mine) this.finish(); }, talking(text) * 1000); };
    this.synth!.speak(u);
    return true;
  }
  /** Silence at once. */
  stop() {
    if (!this.now) return;
    this.finish(); this.synth!.cancel();
  }
  private finish() { const { over, watch } = this.now!; clearTimeout(watch); this.now = null; over(); }
}
