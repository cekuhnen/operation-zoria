import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEAKS, talking } from '../src/audio/radio';
import { CALLED, MANNER, Speaker, aloud, called, daniel, lasts } from '../src/audio/speaker';
import { Radio } from '../src/sim/radio';

const voice = (name: string, voiceURI = name, lang = 'en-GB', localService = true) => ({ name, voiceURI, lang, localService, default: false });
const DANIEL = voice('Daniel');
interface Said { text: string; pitch: number; rate: number; volume: number; onstart?: () => void; onend?: () => void }
class Utterance { onstart = null; onend = null; onerror = null; constructor(public text: string) {} }
/** A device that says nothing, and ends a call when the test says so. */
const device = (voices = [DANIEL]) => ({ said: [] as Said[], cancelled: 0, speaking: false, pending: false, getVoices() { return voices; }, speak(u: unknown) { this.said.push(u as Said); }, cancel() { this.cancelled++; } });
const speaker = (d: ReturnType<typeof device>) => new Speaker(d as unknown as SpeechSynthesis);

describe('the voice', () => {
  it('is Daniel, the best one on this device, and never one from the network or anybody else', () => {
    const small = voice('Daniel', 'com.apple.voice.super-compact.en-GB.Daniel'), usual = voice('Daniel', 'com.apple.voice.compact.en-GB.Daniel'), good = voice('Daniel (Enhanced)');
    expect(daniel([small, usual])).toBe(usual); expect(daniel([small, usual, good])).toBe(good);
    expect(daniel([voice('Reed (English (UK))'), voice('Daniel', 'x', 'fr-FR'), voice('Daniel', 'x', 'en-GB', false)])).toBeNull();
    expect(daniel([voice('Daniel (English (United Kingdom))')])).not.toBeNull();
  });
  it('has a manner for every speaker, and the ones who fly or work together differ', () => {
    expect(Object.keys(MANNER).sort()).toEqual(Object.keys(SPEAKS).sort());
    for (const group of [['TOWER', 'GROUND', 'TWO', 'THREE'], ['FALK', 'HAUKKA', 'KORP', 'TWO', 'GROUND']] as const) for (const a of group) for (const b of group) if (a < b) expect(Math.abs(MANNER[a].pitch - MANNER[b].pitch), `${a} ${b}`).toBeGreaterThan(0.03);
  });
  it('says numbers as on the radio, and no keys', () => {
    expect(aloud('Runway 36, cleared for take-off')).toBe('Runway three six, cleared for take-off');
    expect(aloud('Turn left, heading 040. Come down to 2,000 feet')).toBe('Turn left, heading zero four zero. Come down to 2000 feet');
    expect(aloud('Contact bearing 105, 32 kilometres')).toBe('Contact bearing one zero five, 32 kilometres');
    expect(aloud('Two Tu-95s on their way with fighters. Launch in 4:30')).toBe('Two Tu 95s on their way with fighters. Launch in 4 minutes 30 seconds');
    expect(aloud('They need 1:00')).toBe('They need 1 minute');
    expect(aloud('Two fighters coming from the north, 40 km from Shershen')).toBe('Two fighters coming from the north, 40 kilometres from Shershen');
    expect(aloud('On your left wing. Press J for my orders')).toBe('On your left wing');
    expect(aloud('Well done. Come home, and call the tower (L) to land')).toBe('Well done. Come home, and call the tower to land');
  });
});

describe('the name first', () => {
  it('is said by everybody, you too', () => {
    expect(called('TOWER', 'Runway 36, cleared to land')).toBe('This is Tower. Runway three six, cleared to land');
    expect(called('TWO', 'On your left wing. Press J for my orders')).toBe('This is Two. On your left wing');
    expect(called('TROOPS', 'We are moving on')).toBe('This is the troops. We are moving on');
    expect(called('YOU', 'Ready for take-off')).toBe('This is Lead. Ready for take-off');
    expect(called('YOU', 'Ready for take-off', CALLED.TWO)).toBe('This is Two. Ready for take-off');
    expect(Object.values(CALLED).every(Boolean)).toBe(true);
  });
  it('is not said twice by a ship that gives its own', () => { expect(called('SHIP', 'This is Marta. Our transmitter is broken')).toBe('This is Marta. Our transmitter is broken'); });
  it('is not said alone, when nothing is left to say', () => { expect(called('TWO', 'Press J for my orders')).toBe(''); });
});

describe('speaking', () => {
  beforeEach(() => { vi.useFakeTimers(); vi.stubGlobal('SpeechSynthesisUtterance', Utterance); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('tells once when it is over', () => {
    const d = device(), s = speaker(d), over = vi.fn();
    expect(s.say('TWO', 'Missile away', over)).toBe(true);
    expect(d.said[0].text).toBe('This is Two. Missile away'); expect(s.talking).toBe(true); expect(over).not.toHaveBeenCalled();
    d.said[0].onstart!(); d.said[0].onend!(); d.said[0].onend!(); vi.runAllTimers();
    expect(s.talking).toBe(false); expect(over).toHaveBeenCalledTimes(1);
  });
  it('cuts one call short for the next, and a late end of the first does not end the second', () => {
    const d = device(), s = speaker(d), first = vi.fn(), second = vi.fn();
    s.say('GROUND', 'Bombers still coming', first); s.say('TWO', 'Missile on me, breaking', second);
    expect(first).toHaveBeenCalledTimes(1); expect(d.cancelled).toBe(1);
    d.said[0].onend!(); expect(s.talking).toBe(true); expect(second).not.toHaveBeenCalled();
  });
  it('lets the radio sound as without a voice when a browser never says the words', () => {
    const d = device(), s = speaker(d), over = vi.fn();
    s.say('TWO', 'Missile away', over); d.said[0].onend!(); expect(over).not.toHaveBeenCalled();
    vi.advanceTimersByTime(talking('Missile away') * 1000 + 1); expect(over).toHaveBeenCalledTimes(1); expect(s.talking).toBe(false);
  });
  it('does not wait for ever for a browser that never reports the end', () => {
    const s = speaker(device()), over = vi.fn(), text = 'Missile away';
    s.say('TWO', text, over); vi.advanceTimersByTime(lasts(text) * 1000); expect(s.talking).toBe(true);
    vi.advanceTimersByTime(4000); expect(s.talking).toBe(false); expect(over).toHaveBeenCalledTimes(1);
  });
  it('is silent when switched off, muted, or without Daniel', () => {
    for (const set of [(s: Speaker) => { s.on = false; }, (s: Speaker) => { s.muted = true; }]) { const d = device(), s = speaker(d); set(s); expect(s.say('TWO', 'Missed', () => {})).toBe(false); expect(d.said).toHaveLength(0); }
    const d = device([voice('Reed')]), s = speaker(d); expect(s.here).toBe(false); expect(s.say('TWO', 'Missed', () => {})).toBe(false); expect(d.said).toHaveLength(0);
    expect(new Speaker(null).say('TWO', 'Missed', () => {})).toBe(false);
  });
});

describe('the radio with a voice', () => {
  const run = (r: Radio, s: number) => { for (let i = 0; i < s * 20; i++) r.step(0.05); };
  it('lets a call finish, keeps it on the screen, and then goes on', () => {
    const r = new Radio(); let talks = true; r.busy = () => talks;
    talks = false; r.say('GROUND', 'one'); r.step(0.05); talks = true; r.say('TWO', 'two');
    run(r, 7); expect(r.sent).toBe(1); expect(r.calls.map(c => c.text)).toEqual(['one']);
    talks = false; r.step(0.05); expect(r.sent).toBe(2); expect(r.calls.at(-1)!.text).toBe('two');
  });
  it('lets something urgent in at once', () => {
    const r = new Radio(); let talks = false; r.busy = () => talks;
    r.say('GROUND', 'one'); r.step(0.05); talks = true;
    r.say('TWO', 'Missile on me, breaking', true); r.step(0.05);
    expect(r.calls.at(-1)!.text).toBe('Missile on me, breaking');
  });
  it('lets you finish, and then brings the answer, however urgent', () => {
    const r = new Radio(); let talks = true; r.busy = () => talks;
    r.say('GROUND', 'old'); r.say('YOU', 'Two, protect me', true, 0); r.say('TWO', 'I keep them off you', true, 1);
    r.step(0.05); expect(r.calls.map(c => c.text)).toEqual(['Two, protect me']);
    run(r, 2); r.say('TWO', 'Missile on me, breaking', true); run(r, 1); expect(r.sent).toBe(1);
    talks = false; r.step(0.05); expect(r.calls.at(-1)!.text).toBe('Missile on me, breaking');
  });
  it('answers you soon where no voice speaks', () => {
    const r = new Radio(); r.say('YOU', 'Two, protect me', true, 0); r.say('TWO', 'I keep them off you', true, 1);
    r.step(0.05); expect(r.sent).toBe(1); run(r, 1.4); expect(r.calls.at(-1)!.text).toBe('I keep them off you');
  });
  it('still drops old news', () => {
    const r = new Radio(); let talks = false; r.busy = () => talks;
    r.say('GROUND', 'one'); r.step(0.05); talks = true; r.say('TWO', 'old'); run(r, 19); talks = false; run(r, 1);
    expect(r.sent).toBe(1);
  });
});
