import { smooth } from '../sim/math';

/**
 * The sounds of the jet, calculated once as short recordings. Nothing here needs a browser, so tests can measure them.
 * `engine.ts` plays and mixes them. A loop ends where it begins; everything else starts and ends in silence.
 */
export const RATE = 44100;
/** Rounds in the cannon's loop, and how many leave the gun each second. */
export const BURST = { rounds: 14, perSecond: 28 };

type Buf = Float32Array<ArrayBuffer>;
/** A value that may change with time, in seconds. */
type Curve = number | ((t: number) => number);
const at = (c: Curve, t: number) => typeof c === 'number' ? c : c(t);
const samples = (seconds: number) => Math.round(seconds * RATE);

/** Even random numbers from -1 to 1, the same ones for the same seed. */
function dice(seed: number) {
  let a = seed * 0x9e3779b1 | 0;
  return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
}
/** Hiss: `white` is even, `pink` is softer at the top, `brown` is mostly rumble. */
function noise(seconds: number, seed: number, colour: 'white' | 'pink' | 'brown' = 'white'): Buf {
  const b = new Float32Array(samples(seconds)), roll = dice(seed);
  let p = 0, q = 0, r = 0;
  for (let i = 0; i < b.length; i++) {
    const w = roll();
    if (colour === 'white') b[i] = w;
    else if (colour === 'brown') { p = p * 0.996 + w * 0.09; b[i] = p; }
    else { p = 0.99765 * p + w * 0.099; q = 0.963 * q + w * 0.2965; r = 0.57 * r + w * 1.0527; b[i] = (p + q + r + w * 0.1848) * 0.3; }
  }
  return b;
}
/** Low, high or band pass. The frequency may move; it stays steady while it does. */
function filter(b: Buf, kind: 'low' | 'high' | 'band', hz: Curve, q = 0.7): Buf {
  let s1 = 0, s2 = 0, g = 0, a = 0;
  const k = 1 / q;
  for (let i = 0; i < b.length; i++) {
    if (i === 0 || typeof hz !== 'number' && i % 16 === 0) { g = Math.tan(Math.PI * Math.min(0.45, Math.max(5, at(hz, i / RATE)) / RATE)); a = 1 / (1 + g * (g + k)); }
    const x = b[i], v1 = a * (s1 + g * (x - s2)), v2 = s2 + g * v1;
    s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
    b[i] = kind === 'low' ? v2 : kind === 'band' ? v1 * k : x - k * v1 - v2;
  }
  return b;
}
const shape = (b: Buf, gain: (t: number) => number): Buf => { for (let i = 0; i < b.length; i++) b[i] *= gain(i / RATE); return b; };
/** Overload it softly: louder and rougher, but never beyond 1. */
const drive = (b: Buf, k: number): Buf => { for (let i = 0; i < b.length; i++) b[i] = Math.tanh(b[i] * k); return b; };
const mix = (to: Buf, b: Buf, gain = 1, from = 0): Buf => { const o = samples(from); for (let i = 0; i < b.length && i + o < to.length; i++) to[i + o] += b[i] * gain; return to; };
const silence = (seconds: number): Buf => new Float32Array(samples(seconds));
/** Rises within `up` seconds, then dies away, down to about a third every `down` seconds. */
const strike = (up: number, down: number) => (t: number) => t < up ? t / up : Math.exp(-(t - up) / down);
/** A drum: a tone that falls from one frequency to another as it dies. */
function drum(seconds: number, from: number, to: number, fall: number, down: number): Buf {
  const b = silence(seconds), env = strike(0.002, down);
  let phase = 0;
  for (let i = 0; i < b.length; i++) { const t = i / RATE; phase += (to + (from - to) * Math.exp(-t / fall)) / RATE; b[i] = Math.sin(phase * 2 * Math.PI) * env(t) * (1 - i / b.length); }
  return b;
}
/** An uneven swell around 1, as air that never flows quite evenly. */
function gusts(seconds: number, hz: number, depth: number, seed: number) {
  const b = filter(noise(seconds, seed), 'low', hz);
  let sum = 0;
  for (const v of b) sum += v * v;
  const k = depth / Math.sqrt(sum / b.length);
  return (t: number) => Math.max(0, 1 + (b[Math.min(b.length - 1, Math.floor(t * RATE))] ?? 0) * k);
}
/** Make the loudest moment `peak`. */
function level(chans: Buf[], peak: number): Buf[] {
  let top = 1e-9;
  for (const b of chans) for (const v of b) top = Math.max(top, Math.abs(v));
  for (const b of chans) for (let i = 0; i < b.length; i++) b[i] *= peak / top;
  return chans;
}
/** No click at the end, no weight that only pushes the loudspeaker out. */
function finish(chans: Buf[], peak: number, fade = 0.08): Buf[] {
  for (const b of chans) { filter(b, 'high', 22); const n = Math.min(b.length, samples(fade)); for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n; b[0] = 0; }
  return level(chans, peak);
}
const OVER = 0.35;
/** A loop without a seam: what runs on past the end is blended into the beginning. `make` gets the longer length. */
function endless(seconds: number, make: (seconds: number, side: number) => Buf, sides = 2): Buf[] {
  const size = samples(seconds), over = samples(OVER);
  return level(Array.from({ length: sides }, (_, side) => {
    const b = filter(make(seconds + OVER, side), 'high', 18), out = b.slice(0, size);
    for (let i = 0; i < over; i++) { const k = i / over * Math.PI / 2; out[i] = b[i] * Math.sin(k) + b[i + size] * Math.cos(k); }
    return out;
  }), 0.9);
}
const both = (make: (side: number) => Buf): Buf[] => [make(0), make(1)];

/** The pressure of a real bang: straight up, down through zero within `long` seconds, and back. It has weight but no note. */
function push(seconds: number, long: number): Buf {
  const b = silence(seconds);
  for (let i = 0; i < b.length; i++) { const t = i / RATE / long; b[i] = (1 - t) * Math.exp(-t) * Math.min(1, i / 6); }
  return b;
}
/** Part of an airframe that something strikes: many short notes at once, none of them clear, so it sounds like a panel and not like a bell. */
function panel(hit: Buf, seed: number, low: number, high: number, down: number, notes = 46): Buf {
  const b = silence(hit.length / RATE), roll = dice(seed);
  for (let n = 0; n < notes; n++) {
    const hz = low * (high / low) ** ((n + 0.5 + roll() * 0.5) / notes), last = down * (low / hz) ** 0.45 * (1 + roll() * 0.5), r = Math.exp(-1 / (last * RATE)), w = 2 * Math.PI * hz / RATE, k1 = 2 * r * Math.cos(w), k2 = r * r, amp = (0.35 + (roll() + 1) * 0.5) * Math.sin(w) * Math.sign(roll()) * (low / hz) ** 0.12;
    let y1 = 0, y2 = 0;
    for (let i = 0; i < b.length; i++) { const y = hit[i] + k1 * y1 - k2 * y2; y2 = y1; y1 = y; b[i] += y * amp; }
  }
  return level([b], 1)[0];
}
/** A knock to strike a panel with: rough, and `long` seconds until it has died. */
const knock = (seconds: number, seed: number, long: number) => shape(noise(seconds, seed), strike(0.0004, long));

/** Fold one sound into another, as a room does with every sound in it. */
function fold(a: Buf, room: Buf): Buf {
  let n = 1;
  while (n < a.length + room.length) n *= 2;
  const re = new Float64Array(n), im = new Float64Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  re.set(a); im.set(room);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
  const turn = () => {
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= n; size *= 2) for (let i = 0, half = size / 2, step = n / size; i < n; i += size) for (let k = 0; k < half; k++) {
      const p = i + k, q = p + half, c = cos[k * step], d = sin[k * step], x = re[q] * c - im[q] * d, y = re[q] * d + im[q] * c;
      re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y;
    }
  };
  turn();
  // Both went in together, one as the real and one as the imaginary part. Take them apart and multiply.
  const xr = new Float64Array(n), xi = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const j = (n - i) % n, ar = (re[i] + re[j]) / 2, ai = (im[i] - im[j]) / 2, br = (im[i] + im[j]) / 2, bi = (re[j] - re[i]) / 2;
    xr[i] = ar * br - ai * bi; xi[i] = -(ar * bi + ai * br);
  }
  re.set(xr); im.set(xi);
  turn();
  const out = new Float32Array(a.length + room.length);
  for (let i = 0; i < out.length; i++) out[i] = re[i] / n;
  return out;
}
// ---- Engine and air ----

/** The deep shudder of the engine that you feel through the seat. */
const rumble = () => endless(3.1, (s, e) => {
  const g = gusts(s, 5, 0.22, 11 + e), b = shape(filter(noise(s, 21 + e, 'brown'), 'low', 120), g);
  return mix(b, filter(noise(s, 25 + e), 'band', 74, 5), 0.5);
});
/** The rush of the jet itself, broad and a little torn. */
const roar = () => endless(4.3, (s, e) => {
  const b = filter(noise(s, 31 + e, 'pink'), 'low', 1500, 0.5);
  mix(b, filter(noise(s, 35 + e, 'pink'), 'band', 260, 0.8), 1.1);
  return drive(shape(b, gusts(s, 9, 0.16, 37 + e)), 1.6);
});
/** Fan and compressor: thin tones that beat against each other, each in its own breath of noise. */
const whine = () => {
  const seconds = 2, b = silence(seconds), roll = dice(41);
  // Whole numbers of turns in the loop, so it closes without a blend.
  for (const [hz, amp] of [[417, 0.3], [834, 0.22], [1246, 1], [1253.5, 0.22], [1873, 0.28], [2492, 0.5], [2503, 0.2], [3738, 0.2], [4984, 0.1]]) {
    const w = 2 * Math.PI * hz / RATE, p = roll() * 3, wob = 1 + Math.floor((roll() + 1) * 3), slow = 2 * Math.PI * wob / (seconds * RATE), q = roll() * 3;
    for (let i = 0; i < b.length; i++) b[i] += amp * Math.sin(w * i + p + 0.5 * Math.sin(slow * i + q)) * (1 + 0.25 * Math.sin(slow * 2 * i + p));
  }
  const [air] = endless(seconds, s => mix(filter(noise(s, 45), 'band', 1248, 14), filter(noise(s, 46), 'band', 2495, 16), 0.6), 1);
  return level([mix(b, air, 1.6)], 0.9);
};
/** The afterburner: a heavy flame, with the crackle of shock waves tearing the air. */
const burner = () => endless(4.7, (s, e) => {
  const b = shape(mix(filter(noise(s, 51 + e, 'brown'), 'low', 210), filter(noise(s, 53 + e, 'pink'), 'band', 420, 0.6), 1.2), gusts(s, 14, 0.3, 55 + e)), roll = dice(57 + e);
  const crackle = silence(s);
  // Steep rise, slow fall: that lopsided wave is what the ear knows as crackle.
  for (let t = 0; t < s; t += 0.004 + (roll() + 1) ** 2 * 0.011) {
    const o = samples(t), amp = 0.25 + (roll() + 1) ** 3 * 0.12, long = 60 + (roll() + 1) * 110;
    for (let i = 0; i < long * 5 && o + i < crackle.length; i++) crackle[o + i] += amp * Math.exp(-i / long) * (1 - i / long * 0.8);
  }
  return drive(mix(b, filter(crackle, 'high', 60), 0.8), 1.7);
});
/**
 * The Su-57 from outside: two large engines far apart that never run quite alike, so the roar throbs slowly and wanders between the ears.
 * It lies deeper than the one engine of a Gripen, and its edge tears like cloth.
 */
const twin = () => endless(5.1, (s, e) => {
  const b = silence(s);
  for (const n of [0, 1]) {
    // One engine is a little nearer to each ear.
    const own = shape(mix(filter(noise(s, 701 + n * 7, 'brown'), 'low', n ? 150 : 128), filter(noise(s, 703 + n * 7, 'pink'), 'band', n ? 236 : 198, 0.9), 1.5), gusts(s, n ? 2.3 : 1.7, 0.34, 705 + n * 7));
    mix(b, own, n === e ? 1 : 0.62);
  }
  mix(b, shape(filter(noise(s, 721 + e, 'pink'), 'band', 760, 0.5), gusts(s, 21, 0.55, 723 + e)), 0.55);
  const tear = silence(s), roll = dice(727 + e);
  for (let t = 0; t < s; t += 0.006 + (roll() + 1) ** 2 * 0.016) {
    const o = samples(t), amp = 0.2 + (roll() + 1) ** 3 * 0.15, long = 90 + (roll() + 1) * 150;
    for (let i = 0; i < long * 5 && o + i < tear.length; i++) tear[o + i] += amp * Math.exp(-i / long) * (1 - i / long * 0.8);
  }
  return drive(mix(b, filter(tear, 'high', 45), 0.6), 1.5);
});
/** What sings ahead of it: two fans of one kind, a hair apart, deep in their wide ducts. Mostly breath, with little tone. */
const howl = () => {
  const seconds = 3, b = silence(seconds), roll = dice(731);
  // Whole numbers of turns in the loop, so it closes without a blend.
  for (const [hz, amp] of [[286, 0.5], [287, 0.45], [858, 0.5], [861, 0.5], [1144, 0.16], [1716, 0.2], [1722, 0.18]]) { const w = 2 * Math.PI * hz / RATE, p = roll() * 3, slow = 2 * Math.PI / (seconds * RATE) * (1 + Math.floor((roll() + 1) * 2)), q = roll() * 3; for (let i = 0; i < b.length; i++) b[i] += amp * Math.sin(w * i + p + 0.7 * Math.sin(slow * i + q)); }
  const [breath] = endless(seconds, s => mix(filter(noise(s, 741), 'band', 860, 5), filter(noise(s, 742, 'pink'), 'band', 430, 1.6), 1.4), 1);
  return level([mix(b, breath, 3.4)], 0.9);
};
/** Air over the canopy. */
const air = () => endless(5.3, (s, e) => {
  const b = filter(filter(noise(s, 61 + e), 'band', 900, 0.45), 'low', 4200, 0.6), g = gusts(s, 1.6, 0.14, 63 + e);
  mix(b, shape(filter(noise(s, 65 + e), 'band', 2300, 2.2), gusts(s, 0.9, 0.45, 67 + e)), 0.35);
  return shape(b, g);
});
/** Air that breaks away from the wing, or beats against wheels that are out: a loose, uneven drumming. */
const buffet = () => endless(3.7, (s, e) => {
  const b = shape(filter(noise(s, 71 + e, 'brown'), 'low', 95), gusts(s, 11, 0.75, 73)), rattle = shape(filter(noise(s, 75 + e), 'band', 340, 1.2), gusts(s, 16, 1.1, 77));
  return drive(mix(b, rattle, 0.22), 1.5);
});

// ---- Cannon ----

/** One round of 27 mm, as it reaches the seat: a deep blow through the airframe, the blast behind it, and only a little of the crack. */
function round(roll: () => number): Buf {
  const s = 0.2, seed = 1000 + Math.floor((roll() + 1) * 5000), b = silence(s);
  mix(b, shape(filter(noise(s, seed), 'high', 900), strike(0.0005, 0.0035)), 0.22);
  mix(b, shape(filter(noise(s, seed + 1), 'low', t => 300 + 1500 * Math.exp(-t / 0.008), 0.8), strike(0.0009, 0.0125)), 3.6);
  mix(b, shape(filter(noise(s, seed + 2), 'band', 170, 0.9), strike(0.0015, 0.0135)), 3.2);
  mix(b, drum(s, 150, 48, 0.012, 0.0145), 1.6);
  return drive(b, 1.4);
}
/** Half a second of steady fire. */
const gun = () => {
  const { rounds, perSecond } = BURST, size = samples(rounds / perSecond), roll = dice(81);
  const sides = both(() => new Float32Array(size));
  for (let n = 0; n < rounds; n++) {
    const one = round(roll), from = Math.round(n * RATE / perSecond), amp = 0.94 + roll() * 0.06, lean = roll() * 0.05;
    // What still sounds at the end goes on at the start.
    for (let i = 0; i < one.length; i++) { const k = (from + i) % size; sides[0][k] += one[i] * amp * (1 + lean); sides[1][k] += one[i] * amp * (1 - lean); }
  }
  return level(sides, 0.95);
};
/** After the last round: its echo rolls away. */
const gunEnd = () => finish(both(e => {
  const s = 1.1, out = mix(silence(s), round(dice(84)));
  return mix(out, shape(filter(noise(s, 87 + e), 'low', t => 190 + 650 * Math.exp(-t / 0.14)), strike(0.02, 0.2)), 1.2);
}), 0.9);

// ---- What bangs, flames and metal are made of ----

/** Bring its loudest twentieth of a second to the same strength, so that parts can be weighed against each other. */
function even(b: Buf): Buf {
  const n = Math.min(b.length, samples(0.05));
  let sum = 0, top = 1e-12;
  for (let i = 0; i < b.length; i++) { sum += b[i] * b[i]; if (i >= n) sum -= b[i - n] * b[i - n]; top = Math.max(top, sum); }
  const k = 0.3 / Math.sqrt(top / n);
  for (let i = 0; i < b.length; i++) b[i] *= k;
  return b;
}
/** Roaring air. Above `hz` every octave is half as strong as the one below, as in nature; plain noise would only hiss. */
function roaring(seconds: number, seed: number, hz: Curve): Buf {
  const b = noise(seconds, seed);
  let y = 0, k = 0;
  for (let i = 0; i < b.length; i++) { if (i % 16 === 0) k = 1 - Math.exp(-2 * Math.PI * at(hz, i / RATE) / RATE); b[i] = y += k * (b[i] - y); }
  return b;
}
/** Fire: no steady noise but countless small bangs, few of them strong, from `short` to `long` seconds each. `many` is how many there are each second. */
function fire(seconds: number, seed: number, many: (t: number) => number, short = 0.00015, long = 0.005): Buf {
  const b = silence(seconds), roll = dice(seed), some = () => (roll() + 1) / 2;
  for (let t = 0; t < seconds;) {
    const n = many(t);
    if (n < 2) break;
    const size = (long / short) ** some(), wide = short * size * RATE, amp = size ** 0.55 * (0.03 + some()) ** -0.75 * (some() < 0.8 ? 1 : -0.6), o = samples(t);
    for (let i = 0; i < wide * 5 && o + i < b.length; i++) b[o + i] += amp * Math.min(1, (i + 1) / 3) * (1 - i / wide) * Math.exp(-i / wide);
    t += -Math.log(1 - some() * 0.999) / n;
  }
  return b;
}
/** A microphone's own limit: it holds a bang back only after the first instant, and lets go again slowly, so the bang stays in front and the rest stays alive. */
function grip(b: Buf, limit: number, back: number): Buf {
  level([b], 1);
  const ahead = samples(0.0008), slow = Math.exp(-1 / (back * RATE)), quick = 1 - Math.exp(-1 / (0.0025 * RATE));
  let env = 0;
  for (let i = 0; i < b.length; i++) { const x = Math.abs(b[Math.min(b.length - 1, i + ahead)]); env = x > env ? env + (x - env) * quick : env * slow; if (env > limit) b[i] *= (limit / env) ** 0.7; }
  return b;
}
/** The same sound a moment later on top of itself, off the ground or the wing. When the gap moves, the sound sweeps, as anything does that flies past. */
function reflect(b: Buf, gap: Curve, much: number): Buf {
  const from = b.slice();
  for (let i = 0; i < b.length; i++) { const x = i - at(gap, i / RATE) * RATE, k = Math.floor(x); if (k >= 0) b[i] += much * (from[k] + (from[k + 1] - from[k]) * (x - k)); }
  return b;
}
/** Noise for a pair of ears: they share what is deep and differ only in what is high. */
const pair = (seconds: number, seed: number) => { const deep = filter(noise(seconds, seed), 'low', 260, 0.5); return both(e => mix(filter(noise(seconds, seed + 1 + e), 'high', 260, 0.5), deep)); };
/** Round off only the few highest peaks, so that all the rest can be louder. */
function firm(chans: Buf[], k: number): Buf[] {
  level(chans, k);
  for (const b of chans) for (let i = 0; i < b.length; i++) { const x = Math.abs(b[i]); if (x > 0.45) b[i] = Math.sign(b[i]) * (0.45 + 0.55 * Math.tanh((x - 0.45) / 0.55)); }
  return chans;
}
/** Let a sound be heard in a place, once for each ear. `wet` is how strong the place answers against the sound itself. */
function heard(b: Buf, place: Buf[], wet: number): Buf[] {
  const part = b.slice(0, Math.min(b.length, samples(1.6))), power = (x: Buf) => { let s = 1e-12; for (const v of x) s += v * v; return Math.sqrt(s); }, own = power(part);
  const aside = filter(b.slice(), 'high', 380, 0.5);
  // What is high also reaches the ears by different ways, so it has width. What is deep stays in the middle and keeps its weight.
  return firm(place.map((room, e) => { const wave = fold(part, room), ear = mix(b.slice(), wave, wet * own / power(wave)); mix(ear, aside, e ? -0.42 : 0.42, 0.0127); return mix(ear, aside, e ? 0.26 : -0.26, 0.0231); }), 1.6);
}
/** The cockpit: a small hard box with a pilot in a helmet in it. Its walls answer within thousandths of a second, and the box itself hums for a moment. */
function cockpit(b: Buf, seed: number, wet = 0.7): Buf[] {
  const s = 0.26, place = pair(s, seed), hum = silence(s), roll = dice(seed + 5);
  for (const [hz, last] of [[86, 0.05], [131, 0.05], [178, 0.042], [243, 0.036], [322, 0.03], [447, 0.022], [610, 0.016]]) { const w = 2 * Math.PI * hz * (1 + roll() * 0.05) / RATE; for (let i = 0; i < hum.length; i++) hum[i] += Math.sin(w * i) * Math.exp(-i / (last * RATE)) * 0.016; }
  for (const ear of place) {
    filter(shape(ear, t => 0.22 * Math.exp(-t / 0.028)), 'low', t => 600 + 3600 * Math.exp(-t / 0.02));
    for (let n = 0; n < 9; n++) mix(ear, filter(push(0.01, 0.00012), 'low', 4200), 0.9 * Math.exp(-n * 0.22) * Math.sign(roll()), 0.0006 + n * 0.0011 + (roll() + 1) * 0.0006);
    mix(ear, hum);
  }
  // The helmet takes the edge off everything.
  return heard(filter(b, 'low', 5200, 0.6), place, wet);
}
/** Open country: the ground answers at once, slopes and mountains one after the other, each later, duller and more smeared, and from another side. */
function country(b: Buf, seed: number, wet: number, hills = 6): Buf[] {
  const s = 3, place = pair(s, seed), roll = dice(seed + 5);
  for (const ear of place) filter(shape(ear, t => 0.09 * Math.min(1, t / 0.07) * Math.exp(-t / 0.62)), 'low', t => 240 + 1500 * Math.exp(-t / 0.5));
  for (let n = 0; n < hills; n++) {
    const when = 0.12 + n * 0.29 + (roll() + 1) * 0.12, wide = 0.02 + n * 0.018, side = roll() * 0.55, echo = pair(wide * 6, seed + 20 + n * 3), much = 0.5 * Math.exp(-n * 0.42);
    place.forEach((ear, e) => mix(ear, filter(shape(echo[e], t => Math.min(1, t / wide) * Math.exp(-t / wide)), 'low', 1500 / (1 + n * 0.7)), much * (e ? 1 + side : 1 - side), when + (e ? side : -side) * 0.0004));
  }
  return heard(b, place, wet);
}
/** Loose things shake against each other until the airframe has come to rest. */
function shiver(seconds: number, seed: number, o: { hz: number; last: number; things: number; low: number }): Buf {
  const b = silence(seconds), roll = dice(seed);
  for (let thing = 0; thing < o.things; thing++) {
    const low = o.low * (1 + (roll() + 1) * 1.4), hz = o.hz * (0.8 + (roll() + 1) * 0.25), own = 0.4 + (roll() + 1) * 0.3, hits = silence(seconds);
    for (let t = 0.02 + (roll() + 1) * 0.05; t < seconds - 0.1; t += (1 + roll() * 0.35) / hz) { const amp = own * Math.exp(-t / o.last) * (0.6 + (roll() + 1) * 0.4); if (amp < 0.01) break; mix(hits, knock(0.02, seed + 40 + thing * 50 + Math.floor(t * 40), 0.0012 + (roll() + 1) * 0.0012), amp, t); }
    mix(b, panel(hits, seed + 10 + thing, low, low * 7, 0.02, 18), own);
  }
  return b;
}
/** The body of an explosion: the shock, fire that bursts out several times, close together, and a deep breath of burning air behind it. `size` stretches all of it. */
function eruption(seconds: number, seed: number, o: { size: number; bright: number; rough?: number }): Buf {
  const b = silence(seconds), roll = dice(seed), { size, bright, rough = 1 } = o;
  mix(b, push(0.5, 0.0052 * size), 1.5);
  mix(b, push(0.9, 0.017 * size), 0.9, 0.003);
  for (let n = 0; n < 5; n++) {
    const when = n ? (0.035 * n + 0.017 * n * n) * size * (1 + roll() * 0.3) : 0, down = (0.085 + 0.05 * n) * size, long = Math.min(seconds - when, down * 9), beat = gusts(long, 17, 0.55, seed + 11 + n);
    const part = shape(roaring(long, seed + 21 + n, t => 70 + bright * 0.13 * 0.8 ** n * Math.exp(-t / (0.13 * size))), t => beat(t) * strike(0.002 + n * 0.009, down)(t));
    mix(b, even(part), 1.35 * 0.8 ** n, when);
    mix(b, even(filter(fire(long, seed + 31 + n, t => 620 * Math.exp(-t / down), 0.0004, 0.006), 'low', t => 350 + bright * 0.6 * Math.exp(-t / (0.3 * size)))), 0.95 * rough * 0.75 ** n, when);
  }
  const breath = gusts(seconds, 6, 0.5, seed + 41);
  mix(b, even(shape(roaring(seconds, seed + 42, t => 90 + 160 * Math.exp(-t / size)), t => breath(t) * Math.min(1, t / 0.09) * Math.exp(-t / (0.62 * size)))), 0.85);
  // The ground throws it back almost at once. The sharp part is over soon; smoke and heat swallow the rest.
  return filter(reflect(b, 0.0043 + (roll() + 1) * 0.0015, -0.35), 'low', t => 480 + (bright + 1200) * Math.exp(-t / (0.32 * size)), 0.6);
}

// ---- Leaving the jet ----

const smoothly = (from: number, to: number, t: number) => { const k = Math.min(1, Math.max(0, (t - from) / (to - from))); return k * k * (3 - 2 * k); };
/** Rushing air that swells, passes and is gone: no bang and nothing hard in it. It is at its fullest after `swell` seconds, and brightest there, at `top`; then it fades to a third every `fade` seconds and gets deeper. */
function whoosh(seconds: number, seed: number, o: { swell: number; fade: number; low: number; top: number }): Buf {
  const full = (t: number) => t < o.swell ? smoothly(0, o.swell, t) : 1 / (1 + ((t - o.swell) / o.fade) ** 1.7), breath = gusts(seconds, 7, 0.14, seed + 1), hz = (t: number) => o.low + (o.top - o.low) * full(t) ** (t < o.swell ? 1.4 : 0.8);
  const b = even(filter(noise(seconds, seed + 2), 'band', hz, 0.75));
  mix(b, even(filter(noise(seconds, seed + 3), 'band', t => hz(t) * 0.42, 0.8)), 0.9);
  mix(b, even(roaring(seconds, seed + 4, 120)), 0.4);
  // Its echo off the wing slides along with it: that is what makes air sound as if it moves.
  reflect(b, t => 0.0005 + 0.0022 * (1 - full(t)), 0.5);
  return shape(b, t => full(t) * breath(t) * (1 - smoothly(seconds - 0.4, seconds, t)));
}
/** A missile leaves its rail: a long whoosh that swells beside you and draws away ahead. */
const launch = (n: number) => { const s = 3.2, seed = 400 + n * 60; return finish(cockpit(whoosh(s, seed, { swell: 0.2 + n * 0.05, fade: 0.5, low: 190, top: 1500 - n * 150 }), seed + 50, 0.45).map(x => x.slice(0, samples(s))), 0.95, 0.5); };
/** A small rocket out of its tube: a short whoosh. Four of them, because many follow each other. */
const rocket = (n: number) => { const s = 1.3, seed = 700 + n * 60; return finish(cockpit(whoosh(s, seed, { swell: 0.055 + n * 0.008, fade: 0.12 + n * 0.012, low: 260, top: 2100 - n * 160 }), seed + 40, 0.45).map(x => x.slice(0, samples(s))), 0.92, 0.4); };
/** Two flares are thrown out: two dull pops behind you, and a rush that stays behind. */
const flare = () => {
  const s = 0.9, b = silence(s);
  for (const [n, from] of [[0, 0], [1, 0.061]]) { mix(b, push(0.2, 0.0036), 1, from); mix(b, panel(knock(0.2, 131 + n, 0.003), 133 + n, 120, 1500, 0.022, 36), 0.5, from); mix(b, even(shape(roaring(0.3, 135 + n, 420), strike(0.002, 0.03))), 0.9, from); }
  mix(b, even(shape(roaring(s, 138, t => 200 + 700 * Math.exp(-t / 0.2)), strike(0.03, 0.15))), 0.6, 0.02);
  return finish(cockpit(b, 139, 0.6).map(x => x.slice(0, samples(s))), 0.9, 0.2);
};

// ---- Being hit, and explosions ----

/** One of their cannon rounds bursts on your skin: a hard bang, sheet metal that tears, a blow through the whole frame, and bits that skip about. */
const hit = (n: number) => {
  const s = 1.3, seed = 1300 + n * 90, roll = dice(seed), b = silence(s), low = 74 + (roll() + 1) * 22, tear = 0.045 + (roll() + 1) * 0.03;
  mix(b, push(0.3, 0.0034 + n * 0.0004), 1.6);
  mix(b, push(0.4, 0.011), 0.7, 0.002);
  mix(b, even(shape(roaring(0.4, seed + 1, t => 200 + 1500 * Math.exp(-t / 0.018)), strike(0.0008, 0.026))), 1.7);
  mix(b, panel(knock(0.8, seed + 2, 0.007), seed + 3, low, 2300, 0.075, 64), 0.9, 0.001);
  // Tearing is a run of small cracks that comes to a stop.
  mix(b, even(panel(fire(0.5, seed + 4, t => 1300 * Math.exp(-t / tear), 0.0001, 0.0009), seed + 5, 240, 5200, 0.012, 40)), 0.75, 0.012);
  for (let i = 0; i < 11; i++) { const when = 0.06 + ((roll() + 1) / 2) ** 1.6 * 0.6, own = 260 + (roll() + 1) * 420; mix(b, panel(knock(0.16, seed + 20 + i, 0.0013), seed + 40 + i, own, own * 9, 0.02, 16), 0.24 * Math.exp(-when / 0.25) * (0.4 + (roll() + 1) * 0.5), when); }
  mix(b, shiver(s, seed + 60, { hz: 19, last: 0.13, things: 3, low: 150 }), 0.28);
  return finish(cockpit(grip(b, 0.45, 0.12), seed + 80, 0.65).map(x => x.slice(0, samples(s))), 0.97, 0.25);
};

/** Splinters and loose parts: strikes on panels of every size, crowded at first. */
function wreckage(s: number, seed: number, count: number, down: number, low = 140): Buf {
  const b = silence(s), roll = dice(seed);
  for (let i = 0; i < count; i++) {
    const when = 0.008 - Math.log(1 - (roll() + 1) * 0.495) * down, base = low * (1 + (roll() + 1) ** 2 * 1.3), amp = (0.2 + (roll() + 1) ** 2 * 0.2) * Math.exp(-when / (down * 3));
    if (when > s - 0.5) continue;
    mix(b, panel(knock(0.4, seed + 50 + i, 0.002 + (roll() + 1) * 0.004), seed + 90 + i, base, base * 16, 0.05, 26), amp, when);
  }
  return b;
}
/** A warhead goes off beside you: the shock strikes the whole airframe, splinters go through the skin, and everything loose shakes. */
const blast = (n: number) => {
  const s = 4.6, seed = 1800 + n * 200, b = eruption(s, seed, { size: 0.95, bright: 3300 });
  mix(b, panel(knock(1.8, seed + 60, 0.03), seed + 61, 34, 850, 0.3, 80), 1);
  mix(b, wreckage(s, seed + 70, 26, 0.2, 110), 0.7);
  mix(b, shiver(s, seed + 170, { hz: 13, last: 0.75, things: 7, low: 130 }), 0.55);
  return finish(cockpit(grip(b, 0.36, 0.35), seed + 190, 0.65).map(x => x.slice(0, samples(s))), 0.98, 1);
};
/** An explosion in the open, close enough for its crack. */
const near = (n: number) => finish(country(grip(eruption(5, 2300 + n * 100, { size: 1.05 + n * 0.12, bright: 3800 - n * 350 }), 0.4, 0.4), 2380 + n * 100, 0.6).map(x => x.slice(0, samples(5))), 0.96, 1.2);
/** The same from far off: the crack is lost on the way, the sound reaches you along many paths, one after the other, and rolls away between the mountains. */
const boom = (n: number) => {
  const s = 6.2, seed = 2700 + n * 100, roll = dice(seed), one = eruption(2.5, seed + 1, { size: 1.35, bright: 700, rough: 0.7 }), b = silence(s);
  for (let k = 0, when = 0; k < 9; k++) { mix(b, filter(one.slice(), 'low', 620 / (1 + k * 0.32), 0.6), 0.74 ** k * (0.8 + roll() * 0.25), when); when += 0.03 + (roll() + 1) * 0.085 + k * 0.012; }
  return finish(country(grip(b, 0.5, 0.5), seed + 80, 0.95, 8).map(x => x.slice(0, samples(s))), 0.96, 1.6);
};
/**
 * A sonic boom. Pressure leaps up at the nose, sinks steadily below normal and leaps back at the tail, so there are two bangs a tenth of a second apart.
 * That slow wave is too deep to be heard; what is heard are its two sharp edges, and then the sky and the land that throw them back.
 */
const sonic = (n: number) => {
  const s = 4.2, seed = 3500 + n * 100, gap = 0.105 + n * 0.022, b = silence(1.5);
  for (const [when, hard] of [[0, 1], [gap, 0.88]]) {
    mix(b, push(0.6, 0.0085 + n * 0.001), 1.5 * hard, when);
    mix(b, push(0.8, 0.022), 0.75 * hard, when + 0.002);
    mix(b, even(shape(roaring(0.6, seed + when * 1000, t => 130 + 1900 * Math.exp(-t / 0.02)), strike(0.0012, 0.045))), 1.5 * hard, when);
  }
  // Behind it the air rolls on for a moment, deep and uneven.
  const breath = gusts(1.5, 9, 0.5, seed + 7);
  mix(b, even(shape(roaring(1.5, seed + 8, t => 80 + 240 * Math.exp(-t / 0.25)), t => breath(t) * Math.min(1, t / 0.05) * Math.exp(-t / 0.3))), 0.8, 0.03);
  return finish(country(grip(b, 0.5, 0.15), seed + 20, 0.55, 5).map(x => x.slice(0, samples(s))), 0.97, 1.4);
};
/** The jet is finished: one huge blow, fire that bursts out behind it, and the heavy parts that go on ploughing through the ground until they lie still. No ringing metal and no flutter: many small notes that come and go sound like a badly squeezed recording. */
const crash = () => {
  const s = 6, b = eruption(s, 3100, { size: 1.5, bright: 2600, rough: 0.7 }), roll = dice(3161);
  mix(b, push(1.2, 0.034), 0.6);
  // Each blow is earth and weight, softer and duller than the last.
  for (let k = 0, when = 0.34; k < 5; k++) {
    const hard = 0.95 * 0.7 ** k;
    mix(b, push(0.8, 0.022 + k * 0.003), hard * 0.8, when);
    mix(b, even(shape(roaring(1.4, 3170 + k, t => 90 + (520 - k * 70) * Math.exp(-t / 0.09)), strike(0.012 + k * 0.004, 0.13 + k * 0.02))), hard * 1.1, when);
    when += 0.3 + (roll() + 1) * 0.17;
  }
  mix(b, even(shape(roaring(s, 3190, t => 130 + 420 * Math.exp(-t / 0.9)), t => Math.min(1, t / 0.12) * Math.exp(-t / 1.15))), 1.15);
  return finish(country(grip(b, 0.4, 0.45), 3340, 0.4).map(x => x.slice(0, samples(s))), 0.98, 1.6);
};

// ---- Wheels ----

/** Rubber or metal that sticks and slips many times a second. `hz` is how often; the body of the thing gives it its colour. It never holds a clean tone. */
function squeal(seconds: number, seed: number, hz: (t: number) => number, body: readonly number[], rough: number): Buf {
  const b = silence(seconds), slip = gusts(seconds, 38, rough, seed), fine = gusts(seconds, 420, rough * 1.8, seed + 1), breath = roaring(seconds, seed + 2, 3000), grain = gusts(seconds, 90, 0.5, seed + 3);
  let phase = 0;
  // It lets go suddenly each time: a ramp. Its corner is rounded, for a sharp one would ring with notes that are not there.
  for (let i = 0; i < b.length; i++) {
    const t = i / RATE, step = Math.max(1e-4, hz(t) * slip(t) * fine(t) / RATE);
    phase = (phase + step) % 1;
    const a = phase < step ? phase / step : phase > 1 - step ? (phase - 1) / step : null, round = a === null ? 0 : a >= 0 ? 2 * a - a * a - 1 : a * a + 2 * a + 1;
    b[i] = (2 * phase - 1 - round) * grain(t) + breath[i] * 2.2;
  }
  const out = silence(seconds);
  body.forEach((f, n) => mix(out, filter(b.slice(), 'band', f, 3.2), 0.6 ** n));
  return filter(out, 'low', 2600, 0.6);
}
/** Tyres that go from standing still to landing speed: they squeal at once, one after the other, over a soft rush of rubber. It swells in, for a sudden start sounds like metal. */
const screech = () => {
  const s = 1.3, b = silence(s);
  for (const [n, from, long, pitch, amp] of [[0, 0, 0.26, 720, 1], [1, 0.07, 0.3, 610, 0.9], [2, 0.3, 0.22, 660, 0.6], [3, 0.46, 0.26, 540, 0.5], [4, 0.7, 0.2, 500, 0.3]]) {
    const one = squeal(long, 231 + n * 9, t => pitch * (1.14 - 0.32 * t / long) + 22 * Math.sin(t * 60 + n), [pitch * 1.05, pitch * 2.1, 2500], 0.09);
    mix(b, even(shape(one, t => Math.sin(Math.PI * Math.min(1, t / long) ** 0.7) ** 0.9)), amp, from);
  }
  mix(b, even(shape(roaring(s, 281, t => 160 + 260 * Math.exp(-t / 0.2)), strike(0.05, 0.25))), 0.7);
  return finish(cockpit(b, 239, 0.5).map(x => x.slice(0, samples(s))), 0.92, 0.3);
};
/** Something in the legs or the brakes squeaks, each time a little differently. */
const squeak = (n: number) => {
  const s = 0.5, long = [0.13, 0.22, 0.17, 0.28][n], from = [830, 560, 1090, 430][n], to = [1020, 480, 860, 610][n], b = silence(s);
  mix(b, even(shape(squeal(long, 291 + n * 5, t => from + (to - from) * t / long + 30 * Math.sin(t * 60), [from * 1.05, from * 2.1, 2700], 0.09), t => Math.sin(Math.PI * Math.min(1, t / long)) ** 0.7)));
  return finish(cockpit(b, 298 + n * 3, 0.8).map(x => x.slice(0, samples(s))), 0.85, 0.15);
};
/** The weight of the jet settles on its legs: a deep swell that you feel in the seat, and a second one as the legs push back. It has no edge at all. */
const thump = () => {
  const s = 1.4, b = silence(s);
  mix(b, even(shape(roaring(1.2, 243, 95), strike(0.045, 0.16))), 1.8);
  mix(b, even(shape(roaring(1, 244, 80), strike(0.06, 0.17))), 0.8, 0.22);
  return finish(cockpit(filter(filter(b, 'low', 260), 'low', 420), 263, 0.3).map(x => x.slice(0, samples(s))), 0.96, 0.4);
};
/** The flame goes out: the rush sinks away behind you. */
const flameout = () => {
  const s = 2.6, b = shape(roaring(s, 316, t => 150 + 500 * Math.exp(-t / 0.7)), t => smooth(0, 0.3, t) * Math.exp(-t / 0.6));
  return finish(cockpit(b, 318, 0.35).map(x => x.slice(0, samples(s))), 0.9, 0.6);
};
/** The pump that moves the wheels. */
const pump = () => {
  const [hiss] = endless(1, s => filter(noise(s, 261), 'band', 760, 1.4), 1), b = silence(1);
  for (const [hz, amp] of [[96, 0.6], [192, 1], [384, 0.5], [576, 0.4], [1152, 0.18]]) for (let i = 0; i < b.length; i++) b[i] += amp * Math.sin(2 * Math.PI * hz * i / RATE + 0.3 * Math.sin(2 * Math.PI * 6 * i / RATE));
  return level([mix(b, hiss, 0.9)], 0.9);
};
/** Wheels on concrete: a rough rumble that you hear as much as feel, and the soft beat of uneven slabs. */
const roll = () => endless(6.1, (s, e) => {
  const b = shape(filter(noise(s, 271 + e, 'brown'), 'low', 230), gusts(s, 13, 0.45, 273)), at = dice(275);
  mix(b, shape(filter(noise(s, 277 + e), 'band', 270, 0.9), gusts(s, 23, 0.6, 278)), 0.75);
  for (let t = 0.1; t < s - 0.3; t += 0.27 + at() * 0.07) {
    const hard = 0.5 + (at() + 1) * 0.35;
    for (const [leg, k] of [[0, 1], [0.05, 0.7]]) { mix(b, filter(push(0.2, 0.011), 'low', 130), 0.6 * hard * k, t + leg); }
  }
  return b;
});
/** Brakes that rub: a dull, uneven grinding. They do not squeal, for you also brake while taxiing. */
const brake = () => endless(4.9, (s, e) => shape(filter(noise(s, 281 + e, 'pink'), 'band', 330, 1.1), gusts(s, 24, 0.5, 283)));

// ---- Radio ----

/** The radios, by who holds the other end: how much of a voice they let through in hertz, how uneven the signal is, how often a rotor chops it each second, and how long the hiss bursts out at the end. */
const SETS = {
  jet: { low: 480, high: 3300, rough: 0.08, chop: 0, tail: 0.075 }, base: { low: 360, high: 2600, rough: 0.05, chop: 0, tail: 0.12 },
  field: { low: 680, high: 2200, rough: 0.5, chop: 0, tail: 0.2 }, rotor: { low: 420, high: 2400, rough: 0.2, chop: 16, tail: 0.15 },
} as const;
export type Manner = keyof typeof SETS;
const MANNERS = Object.keys(SETS) as Manner[];
/** Through the narrow band of a radio: neither bass nor sparkle is left. */
const narrow = (b: Buf, { low, high }: { low: number; high: number }) => filter(filter(filter(filter(b, 'high', low), 'high', low), 'low', high), 'low', high);
/** A thumb on the button: the contact closes, and bounces once. */
function button(seconds: number, seed: number, hz: number): Buf {
  const b = silence(seconds);
  mix(b, filter(knock(0.04, seed, 0.003), 'band', hz, 1.1), 1, 0.004);
  return mix(b, filter(knock(0.04, seed + 1, 0.002), 'band', hz * 1.5, 1.3), 0.45, 0.019 + dice(seed)() * 0.004);
}
/** Someone starts to talk: the button, and a breath of hiss as the channel opens. */
const opens = (m: Manner, n: number) => {
  const s = 0.2, set = SETS[m], seed = 401 + MANNERS.indexOf(m) * 20 + n * 5, b = button(s, seed, 1500);
  mix(b, shape(noise(s, seed + 2), t => t < 0.02 ? 0 : Math.min(1, (t - 0.02) / 0.012) * Math.exp(-(t - 0.02) / 0.045)), 0.28);
  return finish([narrow(b, set)], 0.9, 0.05);
};
/** The channel is open: what hisses behind the words. A weak signal fades and spits, and a rotor cuts through it. */
const hisses = (m: Manner) => endless(3, s => {
  const set = SETS[m], seed = 491 + MANNERS.indexOf(m) * 10, g = gusts(s, 7, set.rough, seed), b = shape(noise(s, seed + 1), g), roll = dice(seed + 2);
  if (m === 'field') for (let t = 0.05; t < s; t += 0.03 + (roll() + 1) ** 2 * 0.09) mix(b, knock(0.02, seed + 3 + Math.floor(t * 1000), 0.0015), 1.6 + roll(), t);
  if (set.chop) shape(b, t => 1 - 0.6 * (0.5 + 0.5 * Math.cos(2 * Math.PI * set.chop * t)) ** 2);
  return narrow(b, set);
}, 1);
/** They let go: with the signal gone the bare hiss bursts through, until the set shuts it off with a tick. */
const closes = (m: Manner, n: number) => {
  const set = SETS[m], s = set.tail + 0.09, seed = 541 + MANNERS.indexOf(m) * 20 + n * 5, torn = gusts(s, 45, set.rough, seed + 1);
  const b = shape(noise(s, seed), t => (t < 0.003 ? t / 0.003 : t < set.tail ? 1 - 0.25 * t / set.tail : 0.75 * Math.exp(-(t - set.tail) / 0.006)) * torn(t));
  mix(b, button(0.06, seed + 2, 1300), 0.5, set.tail + 0.012);
  return finish([narrow(drive(b, 1.4), set)], 0.9, 0.03);
};
/** Your own button, soft and dull under a glove: once as you press it, once as you let go. */
const own = (n: number) => finish([filter(button(0.12, 631 + n * 5, n ? 780 : 950), 'low', 1800)], 0.9, 0.04);

type Recording = { make: () => Buf[]; loop: boolean };
const radios = Object.fromEntries(MANNERS.flatMap(m => [
  ...[0, 1].flatMap(n => [[`${m}Open${n}`, { make: () => opens(m, n), loop: false }], [`${m}Close${n}`, { make: () => closes(m, n), loop: false }]]), [`${m}Hiss`, { make: () => hisses(m), loop: true }],
])) as Record<`${Manner}${'Open' | 'Close'}${0 | 1}` | `${Manner}Hiss`, Recording>;

/** Everything that can be heard in the jet. `loop` runs on without an end. */
export const KIT = {
  rumble: { make: rumble, loop: true }, roar: { make: roar, loop: true }, whine: { make: whine, loop: true }, burner: { make: burner, loop: true }, twin: { make: twin, loop: true }, howl: { make: howl, loop: true },
  air: { make: air, loop: true }, buffet: { make: buffet, loop: true }, roll: { make: roll, loop: true }, brake: { make: brake, loop: true }, pump: { make: pump, loop: true },
  gun: { make: gun, loop: true }, gunEnd: { make: gunEnd, loop: false },
  launch0: { make: () => launch(0), loop: false }, launch1: { make: () => launch(1), loop: false }, rocket0: { make: () => rocket(0), loop: false }, rocket1: { make: () => rocket(1), loop: false }, rocket2: { make: () => rocket(2), loop: false }, rocket3: { make: () => rocket(3), loop: false }, flare: { make: flare, loop: false },
  hit0: { make: () => hit(0), loop: false }, hit1: { make: () => hit(1), loop: false }, hit2: { make: () => hit(2), loop: false }, hit3: { make: () => hit(3), loop: false },
  blast0: { make: () => blast(0), loop: false }, blast1: { make: () => blast(1), loop: false }, near0: { make: () => near(0), loop: false }, near1: { make: () => near(1), loop: false }, near2: { make: () => near(2), loop: false },
  boom0: { make: () => boom(0), loop: false }, boom1: { make: () => boom(1), loop: false }, boom2: { make: () => boom(2), loop: false }, crash: { make: crash, loop: false },
  sonic0: { make: () => sonic(0), loop: false }, sonic1: { make: () => sonic(1), loop: false },
  flameout: { make: flameout, loop: false }, screech: { make: screech, loop: false }, thump: { make: thump, loop: false },
  squeak0: { make: () => squeak(0), loop: false }, squeak1: { make: () => squeak(1), loop: false }, squeak2: { make: () => squeak(2), loop: false }, squeak3: { make: () => squeak(3), loop: false },
  own0: { make: () => own(0), loop: false }, own1: { make: () => own(1), loop: false }, ...radios,
} satisfies Record<string, Recording>;
export type Name = keyof typeof KIT;
