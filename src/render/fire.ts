import * as THREE from 'three';
import { hash2 } from '../sim/terrain';
import { grain } from './clouds';
import { DITHER, HAZE, srgb } from './style';

type At = { x: number; y: number; z: number };
/** One puff: place, size, heat (1 is white-hot, 0 is only smoke), how solid it is, a number for variety and its tone (0 oily black smoke, 1 pale dust, 2 white spray or snow). */
export type Put = (x: number, y: number, z: number, r: number, heat: number, solid: number, odd: number, tone: number) => void;
export type Spark = (x: number, y: number, z: number, X: number, Y: number, Z: number) => void;
export interface Bang { id: number; pos: At; age: number; size: number; water?: boolean; vel?: At; ground?: boolean; shell?: 'earth' | 'metal'; most?: number }

const G = 9.81, ease = (t: number) => 1 - Math.exp(-t), clamp = (v: number) => Math.min(1, Math.max(0, v));
/** How far something has flown that is slowed down by the air: `k` is how strongly. */
const flown = (k: number, t: number) => (1 - Math.exp(-k * t)) / k;

/**
 * An explosion at one moment, after videos of real ones: a white flash, a lumpy ball of fire that flies on the way the aircraft was going,
 * burning pieces that fall in arcs with smoke behind them, and dark smoke that stays. On the ground it throws up earth, and goes on burning.
 * Everything follows from its age, so nothing has to be remembered. `eye` is where you are; `size` is its size in metres.
 */
export function explosion(b: Bang, eye: At, size: number, put: Put, spark: Spark) {
  const t = b.age, s = size, X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z, v = b.vel ?? { x: 0, y: 0, z: 0 };
  const rnd = (i: number, k: number) => hash2(b.id * 61 + i * 7 + 3, k * 13 + 5), up = b.ground ? 1 : 0;
  // Hitting the ground takes most of the speed away.
  const keep = up ? 0.15 : 0.85, move = (k: number) => { const f = flown(k, t) * keep; return [v.x * f, up ? 0 : v.y * f, v.z * f]; };
  const big = clamp(s / 14), [cx, cy, cz] = move(1.1);
  const aim = (i: number, k: number): [number, number, number] => { const a = rnd(i, k) * 6.283, h = up ? 0.15 + rnd(i, k + 1) * 0.85 : rnd(i, k + 1) * 2 - 1, r = Math.sqrt(1 - h * h); return [Math.cos(a) * r, h, Math.sin(a) * r]; };

  // Flash, with a glow around it
  if (t < 0.3) { put(X + cx, Y + cy + up * s * 0.2, Z + cz, s * (0.7 + t * 2.5), 1.5, 1 - t / 0.3, 0.3, 0); put(X + cx, Y + cy, Z + cz, s * 1.7, 0.95, 0.22 * (1 - t / 0.3), 0.8, 0); }

  // The ball of fire: lumps that push outwards, cool one after the other and turn into smoke
  const lumps = Math.round(7 + 11 * big), last = up ? 11 : 8.5;
  for (let i = 0; i < lumps; i++) {
    const [dx, dy, dz] = aim(i, 1), far = s * (0.2 + 0.62 * rnd(i, 3)) * ease(t * 5) * (1 + t * 0.05), rise = (up ? s * 0.32 : 1.2) * flown(0.35, t) * (0.6 + rnd(i, 4) * 0.8);
    const r = s * (0.24 + 0.2 * rnd(i, 5)) * ease(t * 11 + 0.5) * (1 + 0.16 * flown(0.3, t)), heat = 1.35 - t * (0.75 + 0.75 * rnd(i, 6));
    put(X + cx + dx * far + t * 1.5, Y + cy + dy * far + rise, Z + cz + dz * far, r, heat, clamp((last - t) / (last * 0.7)) * 0.95, rnd(i, 7), 0.08 + rnd(i, 8) * 0.12);
  }
  // In the air: a streak along the path it still flew
  const speed = Math.hypot(v.x, v.y, v.z);
  if (!up && speed > 20) {
    const gone = ease(1.1 * t), n = Math.round(Math.min(34, 5 + speed * gone / 1.1 / (s * 0.14)));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, old = t + Math.log(1 - f * gone) / 1.1, r = s * (0.09 + 0.17 * f) * (0.75 + 0.5 * rnd(i, 9)) * (1 + old * 0.2), off = s * 0.1 * (rnd(i, 10) - 0.5);
      put(X + cx * f, Y + cy * f + off + old * 0.6, Z + cz * f + off, r, 0.95 - old * 1.6, clamp((7 - t) / 5) * 0.7 * clamp(t * 8), rnd(i, 11), 0.1);
    }
  }
  // Burning pieces. Each one leaves its own smoke behind.
  const pieces = s < 5 ? 3 : Math.round(5 + 7 * big), steps = 16;
  for (let i = 0; i < pieces && t < 6.5; i++) {
    const [dx, dy, dz] = aim(i, 21), out = 9 + s * (0.7 + 1.5 * rnd(i, 23)), burn = 1.6 + rnd(i, 24) * 2.6, k = 0.5, share = keep * (0.7 + 0.35 * rnd(i, 25));
    const place = (a: number): [number, number, number] => { const f = flown(k, a), drop = G / k * (a - f); return [X + (v.x * share + dx * out) * f, Y + ((up ? 0 : v.y * share) + dy * out * (up ? 1.5 : 1)) * f - drop, Z + (v.z * share + dz * out) * f]; };
    for (let j = 0; j < steps; j++) {
      const a = t - j * (0.03 + j * 0.0045); if (a <= 0) break;
      if (a > burn + 0.4) continue;
      const [x, y, z] = place(a), old = j * (0.03 + j * 0.0045);
      put(x, y, z, j ? s * 0.04 * (1 + old * 2.2) + 0.25 : s * 0.05 + 0.3, j ? 0.95 - old * 2.4 - a / burn * 0.4 : 1.25 - a / burn * 0.7, (j ? 0.75 * (1 - j / steps) : 1) * clamp((burn + 0.4 - a) * 2.5), rnd(i, 26 + j), 0.12);
    }
  }
  // Sparks, gone within a second
  if (t < 1 && s > 5) for (let i = 0; i < 26; i++) {
    const [dx, dy, dz] = aim(i, 41), out = s * (2.5 + 5 * rnd(i, 43)), life = 0.35 + 0.6 * rnd(i, 44); if (t > life) continue;
    const at = (a: number): [number, number, number] => { const f = flown(2.2, a); return [X + (v.x * keep + dx * out) * f, Y + (v.y * keep * (1 - up) + dy * out) * f - 4 * a * a, Z + (v.z * keep + dz * out) * f]; };
    spark(...at(t), ...at(Math.max(0, t - 0.05)));
  }
  if (!up) return;

  // Earth thrown up in a crown that falls back
  if (t < 4) for (let i = 0; i < 12; i++) {
    const a = i * 0.5236 + rnd(i, 51) * 0.5, lean = 0.2 + rnd(i, 52) * 0.45, out = s * (1.5 + 1.1 * rnd(i, 53));
    for (let j = 0; j < 3; j++) { const q = t * (1 - j * 0.2), f = flown(0.9, q), y = out * f - 0.5 * G * q * q; if (y > -s * 0.1) put(X + Math.cos(a) * lean * out * f, Y + y, Z + Math.sin(a) * lean * out * f, s * (0.09 + 0.05 * j + t * 0.05), 0, clamp((3.6 - t) / 2) * 0.85, rnd(i, 54 + j), 0.5); }
  }
  // Dust that rolls outwards along the ground
  if (t < 9) for (let i = 0; i < 16; i++) { const a = i * 0.3927 + rnd(i, 61) * 0.3, d = s * (0.35 + 1.5 * ease(t * 1.3)); put(X + Math.cos(a) * d, Y + s * 0.08, Z + Math.sin(a) * d, s * (0.16 + 0.22 * ease(t * 0.9)), 0, clamp((9 - t) / 8) * 0.5, rnd(i, 62), 0.75); }
  // It goes on burning, under a column of smoke that leans with the wind
  const end = clamp((22 - t) / 6);
  for (let i = 0; i < 18; i++) {
    const cycle = 9, turn = Math.floor((t + i * cycle / 18) / cycle), a = (t + i * cycle / 18) % cycle, born = t - a; if (born < 0.5) continue;
    put(X + a * 3.2 + (rnd(i, 71 + turn) - 0.5) * s * 0.3, Y + s * 0.1 + a * 5.5 * (1 - a * 0.03), Z + a * 0.7 + (rnd(i, 72 + turn) - 0.5) * s * 0.3, s * (0.13 + a * 0.045), 0.85 - a * 1.1, clamp((cycle - a) / 5) * 0.8 * end, rnd(i, 73), 0.08);
  }
}

/** A fight on the ground is drawn a little larger from further off, as a screen shows less than the eye, but never so that it looks like bombs. */
const afar = (far: number, most = 3) => Math.min(most, Math.max(1, far / 1800));
/**
 * The shell of a tank lands. In earth: a short flash, a narrow spurt of soil that falls back, and dust that drifts off. On armour: a white flash,
 * sparks that fly off, and a little dark smoke. There is no ball of fire, for hardly anything burns. Everything follows from its age.
 */
export function shellburst(b: Bang, eye: At, put: Put, spark: Spark) {
  const t = b.age; if (t > 9) return;
  const X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z, k = afar(Math.hypot(X, Y, Z), b.most), s = b.size * 0.45 * k, metal = b.shell === 'metal', rnd = (i: number, n: number) => hash2(b.id * 61 + i * 7 + 3, n * 13 + 5);
  if (t < 0.12) put(X, Y + s * 0.3, Z, s * (metal ? 0.7 : 0.5) * (1 + t * 5), 1.5, 1 - t / 0.12 * 0.7, 0.3, 0);
  if (t < 0.9) for (let i = 0; i < (metal ? 24 : 8); i++) {
    const a = rnd(i, 1) * 6.283, wide = 8 + 26 * rnd(i, 2), up = 6 + 20 * rnd(i, 3), life = 0.25 + 0.6 * rnd(i, 4); if (t > life) continue;
    const at = (q: number): [number, number, number] => { const f = flown(2.2, q) * k; return [X + Math.cos(a) * wide * f, Y + 0.5 + Math.max(0, up * f - G / 2 * q * q), Z + Math.sin(a) * wide * f]; };
    spark(...at(t), ...at(Math.max(0, t - 0.04)));
  }
  if (!metal) for (let i = 0; i < 6; i++) {
    const rise = 0.6 + 0.2 * rnd(i, 7), sink = 1.3, part = t < rise ? 1 - (1 - t / rise) ** 2 : 1 - ((t - rise) / sink) ** 2; if (part <= 0) continue;
    const a = i * 1.047 + rnd(i, 8), lean = 0.1 + 0.3 * rnd(i, 9), high = s * (2.4 + 2.4 * rnd(i, 10)), thin = clamp((rise + sink - t) / sink);
    for (let j = 0; j < 12; j++) { const f = j / 11, y = high * part * f, off = s * 0.3 * f; put(X + Math.cos(a) * lean * y + (rnd(i, 31 + j) - 0.5) * off, Y + y, Z + Math.sin(a) * lean * y + (rnd(i, 51 + j) - 0.5) * off, s * ((0.5 - 0.22 * f) * (0.75 + 0.5 * rnd(i, 71 + j)) + t * 0.22), 0, (0.6 - 0.35 * f) * thin * clamp(t * 30), rnd(i, 11 + j), 0.5); }
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 0.698 + rnd(i, 21), d = s * (metal ? 0.3 : 0.9) * ease(t * 1.6);
    put(X + Math.cos(a) * d + t * 1.5, Y + s * (0.3 + i * (metal ? 0.3 : 0.12) * ease(t)) + t * 0.5, Z + Math.sin(a) * d + t * 0.5, s * (0.3 + 0.75 * ease(t * 0.8)), 0, 0.5 * clamp(t * 10) * clamp((9 - t) / 7), rnd(i, 22), metal ? 0.2 : 0.8);
  }
}
/**
 * A tank or a carrier fires: a flame out of the barrel, and for a tank dust that is blown up around it and grey smoke that drifts off.
 * `age` is the time since this round was fired.
 */
export function gunshot(b: { id: number; what: 'tank' | 'apc'; from: At; vel: At; age: number }, eye: At, put: Put) {
  const t = b.age; if (t < 0 || t > 5) return;
  const X = b.from.x - eye.x, Y = b.from.y - eye.y, Z = b.from.z - eye.z, far = Math.hypot(X, Y, Z), tank = b.what === 'tank', s = (tank ? 1 : 0.38) * afar(far), v = Math.hypot(b.vel.x, b.vel.y, b.vel.z) || 1, fx = b.vel.x / v, fz = b.vel.z / v, rnd = (i: number, n: number) => hash2(b.id * 61 + i * 7 + 3, n * 13 + 5);
  const flash = tank ? 0.13 : 0.07;
  if (t < flash) for (let i = 0; i < 5; i++) put(X + fx * i * 0.9 * s, Y, Z + fz * i * 0.9 * s, s * (1.1 - i * 0.14), 1.55 - i * 0.13, 1 - t / flash * 0.6, rnd(i, 1), 0);
  const last = tank ? 5 : 1.4, many = tank ? 9 : 2;
  for (let i = 0; i < many; i++) {
    const on = s * (1 + 5 * rnd(i, 2)) * ease(t * 3), side = (rnd(i, 3) - 0.5) * s * 4 * ease(t * 2);
    put(X + fx * on - fz * side + t * 1.5, Y + t * 0.5 + rnd(i, 4) * s, Z + fz * on + fx * side + t * 0.5, s * (0.5 + 1.7 * ease(t)), 0, 0.45 * clamp(t * 12) * clamp((last - t) / last), rnd(i, 5), 1.3);
  }
  if (tank) for (let i = 0; i < 10; i++) { const a = i * 0.628 + rnd(i, 6) * 0.4, d = s * (2 + 3.5 * ease(t * 2)); put(X - fx * 4 + Math.cos(a) * d + t * 1.5, Y - 1.6 + s * 0.3, Z - fz * 4 + Math.sin(a) * d + t * 0.5, s * (0.5 + 1.1 * ease(t)), 0, 0.35 * clamp(t * 12) * clamp((last - t) / last), rnd(i, 7), 0.85); }
}

/** Seconds until the last foam of a splash is gone. */
export const SPLASHED = 14;
/**
 * A bomb goes off in water: a short flash, then a white column with ragged jets leaning out around it. It rises fast, hangs, and falls back;
 * where it falls, spray rolls outwards over the water, and foam and a little mist stay behind. Nothing burns.
 */
export function splash(b: Bang, eye: At, size: number, put: Put) {
  const t = b.age, s = size, X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z; if (t >= SPLASHED) return;
  const rnd = (i: number, k: number) => hash2(b.id * 61 + i * 7 + 3, k * 13 + 5), born = clamp(t * 25);
  if (t < 0.16) put(X, Y + s * 0.12, Z, s * (0.22 + t * 1.5), 1.35, 1 - t / 0.16, rnd(0, 1), 1.6);

  // More water takes longer to go up and come down. `late`: the jets around the column fall first.
  const rise = Math.min(3.4, 0.5 * Math.sqrt(s)), high = s * (1.55 + 0.35 * rnd(0, 2)), leanX = (rnd(0, 3) - 0.5) * 0.16, leanZ = (rnd(0, 4) - 0.5) * 0.16;
  const part = (late: number) => { const up = rise * late; return t < up ? 1 - (1 - t / up) ** 2 : 1 - ((t - up) / (up * 1.15)) ** 2; };
  const thin = (late: number) => clamp((rise * late * 2.15 - t) / (rise * late * 1.1)), top = part(1);
  if (top > 0) for (let i = 0; i < 40; i++) {
    const f = i / 39, y = high * top * (1 - (1 - f) ** 1.25), off = s * (0.2 - 0.09 * f);
    // The explosive leaves a little grey in the middle of the white.
    put(X + y * leanX + (rnd(i, 5) - 0.5) * off, Y + y, Z + y * leanZ + (rnd(i, 6) - 0.5) * off, s * ((0.17 * (1 - f) ** 0.7 + 0.06) * (0.7 + 0.6 * rnd(i, 7)) + t * 0.012), 0, (0.1 + 0.85 * thin(1)) * (1 - 0.4 * f) * born, rnd(i, 8), i % 6 === 3 ? 1.85 : 2);
  }
  for (let i = 0; i < 11; i++) {
    const late = 0.6 + 0.3 * rnd(i, 9), p = part(late); if (p <= 0) continue;
    const a = i * 0.571 + rnd(i, 10) * 0.5, up = high * p * (0.3 + 0.4 * rnd(i, 11)), out = 0.16 + 0.4 * rnd(i, 12);
    for (let j = 0; j < 12; j++) { const f = j / 11, y = up * f, d = s * 0.08 + out * y; put(X + Math.cos(a) * d, Y + y, Z + Math.sin(a) * d, s * (0.08 - 0.05 * f + 0.02 * rnd(i, 51 + j) + t * 0.012), 0, 0.8 * (1 - 0.65 * f) * thin(late) * born, rnd(i, 13 + j), 1.97); }
  }
  // Spray that rolls outwards, first from the blow and then from the water coming down
  for (let i = 0; i < 48; i++) {
    const a = i * 0.1309 + rnd(i, 21) * 0.2, d = s * (0.12 + (0.5 + 0.5 * rnd(i, 22)) * ease(t * 0.8)), r = s * (0.08 + 0.15 * ease(t * 0.7)) * (0.7 + 0.6 * rnd(i, 24));
    put(X + Math.cos(a) * d, Y + r * 0.45, Z + Math.sin(a) * d, r, 0, 0.42 * clamp((8 - t) / 6) * born, rnd(i, 23), 1.95);
  }
  // Mist that drifts off with the wind
  if (t > 0.8) for (let i = 0; i < 8; i++) put(X + t * 1.5 + (rnd(i, 31) - 0.5) * s * 0.6, Y + high * (0.12 + 0.6 * i / 7) * (1 - t * 0.06), Z + t * 0.5 + (rnd(i, 32) - 0.5) * s * 0.6, s * (0.18 + t * 0.02), 0, 0.26 * clamp((t - 0.8) / 1.5) * clamp((11 - t) / 6), rnd(i, 33), 2);
  // Foam on the water
  for (let i = 0; i < 64; i++) {
    const a = i * 2.4 + rnd(i, 43) * 0.5, d = s * Math.sqrt((i + 0.5) / 64) * (0.25 + 0.75 * ease(t * 0.6));
    put(X + Math.cos(a) * d, Y + 0.1, Z + Math.sin(a) * d, s * (0.1 + 0.1 * rnd(i, 41)), 0, 0.5 * clamp((SPLASHED - t) / 8) * born, rnd(i, 42), 1.95);
  }
}

/** Seconds until the cloud of a launch is gone. The trail lasts longer, so the missile is still in the list. */
export const CLOUD = 12;
/**
 * The cloud where a missile left the ground: a flash, white smoke that is blown outwards along the ground, and a heap that swells and rises.
 * From afar it is drawn up to three times as large, because it is what tells you where to look. Everything follows from its age.
 */
export function launchCloud(b: { pos: At; age: number; size: number }, eye: At, put: Put) {
  const t = b.age; if (t >= CLOUD) return;
  const X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z, s = 28 * b.size * Math.min(3, Math.max(1, Math.hypot(X, Y, Z) / 1800));
  const place = Math.imul(Math.round(b.pos.x), 31) + Math.round(b.pos.z), rnd = (i: number, k: number) => hash2(place + i * 7, k * 13 + 5), thin = clamp((CLOUD - t) / 7) * clamp(0.3 + t * 8);
  if (t < 0.5) put(X, Y + s * 0.3, Z, s * (0.5 + t), 1.5, 1 - t / 0.5, 0.3, 1);
  for (let i = 0; i < 14; i++) {
    const a = i * 0.449 + rnd(i, 1) * 0.4, d = s * (0.3 + (1.1 + 0.8 * rnd(i, 2)) * ease(t * 1.4));
    put(X + Math.cos(a) * d + t * 1.5, Y + s * (0.2 + 0.03 * t), Z + Math.sin(a) * d + t * 0.5, s * (0.3 + 0.4 * ease(t * 0.9)) * (0.8 + 0.4 * rnd(i, 3)), 0, 0.75 * thin, rnd(i, 4), 1.7);
  }
  for (let i = 0; i < 12; i++) {
    const a = rnd(i, 5) * 6.283, d = s * 0.6 * rnd(i, 6) * ease(t * 2), up = s * (0.2 + 1.7 * i / 11 * ease(t * 1.1) + 0.05 * t);
    put(X + Math.cos(a) * d + t * 1.5, Y + up, Z + Math.sin(a) * d + t * 0.5, s * (0.35 + 0.45 * ease(t * 0.8)) * (0.8 + 0.4 * rnd(i, 7)), 0, 0.9 * thin, rnd(i, 8), 1.9);
  }
}

/** What a round can strike. */
export type Surface = 'earth' | 'rock' | 'snow' | 'water' | 'metal' | 'wall';
/** For each surface: how many sparks, how many spurts, and the tone of the spurts and of the dust. */
const THROWN: Record<Exclude<Surface, 'water'>, [number, number, number, number]> = { earth: [6, 5, 0.32, 0.9], rock: [13, 3, 0.8, 1.25], snow: [3, 5, 1.75, 1.95], metal: [16, 0, 0, 0.3], wall: [7, 3, 1.3, 1.5] };
/**
 * How much larger than life a strike is drawn. Up to 320 m it has its true size; from there it grows to four times that at about 650 m and stays so.
 * That makes up for a screen, which shows far less detail than the eye sees from a real cockpit, without overdoing it.
 */
export function seen(far: number) {
  const k = clamp((far - 320) / 280);
  return Math.min(4, Math.max(1, far * 0.0031) * (1 + k * k * (3 - 2 * k)));
}
/**
 * What one cannon round throws up at one moment. On land: a flash, sparks that fly on the way the round was going, a spurt of earth
 * that falls back and dust that drifts off. On water: a thin white fountain that rises, falls back and leaves foam and mist.
 * Like an explosion, everything follows from its age.
 */
export function impact(b: { pos: At; vel: At; age: number }, on: Surface, eye: At, put: Put, spark: Spark) {
  const t = b.age, X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z, speed = Math.hypot(b.vel.x, b.vel.y, b.vel.z) || 1, fx = b.vel.x / speed, fz = b.vel.z / speed;
  const s = seen(Math.hypot(X, Y, Z));
  const place = Math.imul(Math.round(b.pos.x * 8), 31) + Math.round(b.pos.z * 8), rnd = (i: number, k: number) => hash2(place + i * 7, k * 13 + 5);

  if (on === 'water') {
    // The fountain shoots up in most of a second and sinks more slowly: a plume, wide at its foot and ragged at the top, that thins out into spray.
    const rise = 0.65 + 0.2 * rnd(0, 1), sink = 1.7, high = s * (8 + 5 * rnd(0, 2)), part = t < rise ? 1 - (1 - t / rise) ** 2 : 1 - ((t - rise) / sink) ** 2;
    const thin = clamp((rise + sink - t) / sink), leanX = fx * 0.12 + (rnd(0, 3) - 0.5) * 0.14, leanZ = fz * 0.12 + (rnd(0, 4) - 0.5) * 0.14;
    if (part > 0) {
      for (let i = 0; i < 13; i++) {
        const f = i / 12, y = high * part * (1 - (1 - f) ** 1.45), off = s * 0.45 * f;
        put(X + y * leanX + (rnd(i, 5) - 0.5) * off, Y + y, Z + y * leanZ + (rnd(i, 6) - 0.5) * off, s * ((0.95 * (1 - f) ** 0.6 + 0.4) * (0.8 + 0.4 * rnd(i, 7)) + t * 0.3), 0, (0.12 + 0.83 * thin) * clamp(t * 30), rnd(i, 8), 2);
      }
      // Thinner jets that lean outwards around it
      for (let i = 0; i < 4; i++) {
        const a = i * 1.571 + rnd(i, 9) * 1.2, up = high * part * (0.35 + 0.3 * rnd(i, 10)), out = 0.35 + 0.3 * rnd(i, 11);
        for (let j = 1; j < 4; j++) { const y = up * j / 3; put(X + y * leanX + Math.cos(a) * out * y, Y + y, Z + y * leanZ + Math.sin(a) * out * y, s * (0.62 - j * 0.11 + t * 0.25), 0, 0.8 * thin * clamp(t * 30), rnd(i, 12 + j), 1.95); }
      }
    }
    // Foam that spreads on the water, and mist that drifts off
    for (let i = 0; i < 7; i++) { const a = i * 0.898 + rnd(i, 16), d = s * (0.5 + 2 * ease(t * 1.2)); put(X + Math.cos(a) * d, Y + 0.05, Z + Math.sin(a) * d, s * (0.5 + 0.35 * ease(t)), 0, 0.65 * clamp((4 - t) / 3) * clamp(t * 6), rnd(i, 17), 1.85); }
    if (t > 0.4) for (let i = 0; i < 3; i++) put(X + (fx * 1.2 + 1.5) * t + (rnd(i, 18) - 0.5) * s, Y + s * (1.5 + i * 2.2) * (1 - t * 0.12), Z + (fz * 1.2 + 0.5) * t + (rnd(i, 19) - 0.5) * s, s * (1.1 + t * 0.7), 0, 0.2 * clamp((t - 0.4) * 2.5) * clamp((3.9 - t) / 2.5), rnd(i, 20), 2);
    return;
  }

  const [sparks, spurts, soil, dust] = THROWN[on];
  // The shell bursts: a flash of a tenth of a second
  if (t < 0.11) put(X, Y + s * 0.35, Z, s * (0.7 + t * 6), 1.5, 1 - t / 0.11 * 0.7, rnd(0, 1), 0);
  if (t < 0.8) for (let i = 0; i < sparks; i++) {
    const life = 0.25 + 0.5 * rnd(i, 2); if (t > life) continue;
    const a = rnd(i, 3) * 6.283, wide = 6 + 16 * rnd(i, 4), ahead = 10 + 45 * rnd(i, 5), up = 6 + 24 * rnd(i, 6);
    const at = (q: number): [number, number, number] => { const f = flown(2.4, q) * s; return [X + (fx * ahead + Math.cos(a) * wide) * f, Y + 0.1 + Math.max(0, up * f - G / 2 * q * q), Z + (fz * ahead + Math.sin(a) * wide) * f]; };
    spark(...at(t), ...at(Math.max(0, t - 0.035)));
  }
  // Earth, stones or snow thrown up in ragged spurts that lean apart, mostly onwards, and fall back
  for (let i = 0; i < spurts; i++) {
    const rise = 0.4 + 0.15 * rnd(i, 7), sink = 0.9, part = t < rise ? 1 - (1 - t / rise) ** 2 : 1 - ((t - rise) / sink) ** 2; if (part <= 0) continue;
    const a = i * 6.283 / spurts + rnd(i, 8), out = 0.15 + 0.4 * rnd(i, 9), high = s * (3.2 + 4.3 * rnd(i, 10)), thin = clamp((rise + sink - t) / sink);
    for (let j = 0; j < 6; j++) {
      const f = j / 5, y = high * part * (1 - (1 - f) ** 1.3);
      put(X + (fx * 0.3 + Math.cos(a) * out) * y, Y + y, Z + (fz * 0.3 + Math.sin(a) * out) * y, s * ((0.75 - 0.5 * f) * (0.75 + 0.5 * rnd(i, 11 + j)) + t * 0.35), 0, (0.15 + 0.75 * thin) * clamp(t * 30), rnd(i, 17 + j), soil);
    }
  }
  // Dust, or a little smoke from metal, that swells and drifts off with the wind
  const cloud = on === 'metal' ? 0.5 : 1;
  for (let i = 0; i < 6; i++) {
    const a = i * 1.047 + rnd(i, 23), d = s * cloud * 1.3 * ease(t * 2), up = s * cloud * (0.4 + i * 0.6 * ease(t * 1.5));
    put(X + Math.cos(a) * d + fx * 2.5 * ease(t) + t * 1.5, Y + up + t * 0.25, Z + Math.sin(a) * d + fz * 2.5 * ease(t) + t * 0.5, s * cloud * (0.6 + 1.7 * ease(t)), 0, 0.55 * clamp(t * 14) * clamp((4 - t) / 3.4), rnd(i, 24), dust);
  }
}

/**
 * A cannon round bursts on an aircraft: a flash and a puff of grey, with glowing splinters and torn metal. The flash stays on the
 * aircraft; whatever comes off is thrown back the way the round came, is caught by the air and falls behind.
 */
export function strike(b: { pos: At; vel: At; age: number; scale?: number }, drift: At, eye: At, put: Put, spark: Spark) {
  const t = b.age; if (t > 1.6) return;
  const X = b.pos.x - eye.x, Y = b.pos.y - eye.y, Z = b.pos.z - eye.z, s = seen(Math.hypot(X, Y, Z)) * (b.scale ?? 1), speed = Math.hypot(b.vel.x, b.vel.y, b.vel.z) || 1;
  // It moves with the aircraft, so this stays the same all the time.
  const place = Math.imul(Math.round((b.pos.x - drift.x * t) * 8), 31) + Math.round((b.pos.z - drift.z * t) * 8), rnd = (i: number, k: number) => hash2(place + i * 7, k * 13 + 5);
  if (t < 0.13) { const k = t / 0.13; put(X, Y, Z, s * (0.8 + k * 1.1), 1.6, 1 - k * 0.6, rnd(0, 1), 0); put(X, Y, Z, s * 0.5, 2, 1 - k, rnd(0, 2), 0); }
  /** Where something thrown off is by now, seen from the eye. `slow`: how quickly the air stops it. */
  const at = (i: number, q: number, slow: number, fast: number): [number, number, number] => {
    const f = flown(slow, q), thrown = (k: number, v: number) => (rnd(i, k) - 0.5) * 2 * fast - v / speed * fast * 0.5 * rnd(i, k + 3), side = f * s;
    return [X + drift.x * (f - q) + thrown(3, b.vel.x) * side, Y + drift.y * (f - q) + thrown(4, b.vel.y) * side - G / 2 * q * q, Z + drift.z * (f - q) + thrown(5, b.vel.z) * side];
  };
  for (let i = 0; i < 14; i++) if (t < 0.2 + 0.45 * rnd(i, 10)) spark(...at(i, t, 1.6, 26), ...at(i, Math.max(0, t - 0.03), 1.6, 26));
  // Pieces of skin, dark and larger, that tumble away
  for (let i = 20; i < 25; i++) put(...at(i, t, 0.7, 11), s * (0.1 + 0.12 * rnd(i, 11)) * (0.6 + 0.4 * Math.abs(Math.sin(t * 19 + i))), 0, clamp((1.6 - t) * 2), rnd(i, 12), 0.25);
  for (let i = 30; i < 34; i++) put(...at(i, t, 1.1, 4), s * (0.45 + 1.5 * ease(t)), 0, 0.5 * clamp(t * 20) * clamp((1.3 - t) / 1.1), rnd(i, 13), 0.45);
}

const MOST = 6000;
/** Fire and smoke: soft, ragged puffs that glow while hot and catch the sun once they are smoke. */
export class Fire {
  readonly uniforms = { fogNear: { value: 0 }, fogFar: { value: 1 }, fog: { value: new THREE.Vector3() }, sun: { value: new THREE.Vector3(0, 1, 0) }, warm: { value: new THREE.Vector3(1, 1, 1) }, shade: { value: 1 }, grain: { value: grain() }, thermal: { value: 0 } };
  readonly mesh: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private place: THREE.InstancedBufferAttribute;
  private look: THREE.InstancedBufferAttribute;
  private list = new Float32Array(MOST * 8);
  private far = new Float32Array(MOST);
  private n = 0;
  constructor() {
    const quad = new THREE.PlaneGeometry(2, 2), four = () => new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    quad.setAttribute('place', this.place = four()); quad.setAttribute('look', this.look = four());
    this.mesh = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.uniforms,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec4 place, look; varying vec3 rel, vRight, vUp, vBack; varying vec2 uvs; varying vec4 vLook; varying float vNear;
        void main() {
          vec3 mid = place.xyz; float d = max(length(mid), 0.01);
          vBack = -mid / d; vRight = normalize(cross(vec3(0.0, 1.0, 0.0001), vBack)); vUp = cross(vBack, vRight);
          uvs = position.xy; vLook = look; vNear = smoothstep(0.1, 1.2, d / place.w);
          rel = mid + (vRight * position.x + vUp * position.y) * place.w;
          // Drawn at the same spot but a little nearer, so that the flat puff is not cut off where it meets the ground.
          rel *= 1.0 - min(0.5, 0.7 * place.w / d);
          gl_Position = projectionMatrix * viewMatrix * vec4(rel, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        uniform vec3 fog, sun, warm; uniform float fogNear, fogFar, shade, thermal; uniform sampler2D grain;
        ${DITHER}${HAZE}
        varying vec3 rel, vRight, vUp, vBack; varying vec2 uvs; varying vec4 vLook; varying float vNear;
        vec3 glow(float h) { vec3 c = mix(vec3(0.42, 0.07, 0.03), vec3(0.93, 0.33, 0.07), smoothstep(0.12, 0.42, h)); c = mix(c, vec3(1.0, 0.74, 0.24), smoothstep(0.4, 0.72, h)); return mix(c, vec3(1.0, 0.97, 0.86), smoothstep(0.72, 1.05, h)); }
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(uvs);
          if (r > 1.0) discard;
          vec2 q = uvs * 0.23 + vec2(vLook.z * 7.3, vLook.z * 3.1); float n = texture2D(grain, q).r, m = texture2D(grain, q * 2.9 + 0.4).r, k = n * 0.62 + m * 0.38;
          float a = smoothstep(0.0, 0.3, 1.0 - r - k * 0.75 + 0.14) * vLook.y * vNear;
          if (a < 0.01) discard;
          // Bulges: light on the side towards the sun, dark folds between them
          vec3 normal = normalize(vRight * (uvs.x + (n - 0.5) * 1.6) + vUp * (uvs.y + (m - 0.5) * 1.6) + vBack * sqrt(max(0.05, 1.0 - r * r)));
          float lit = clamp(0.42 + 0.5 * dot(normal, sun) + (k - 0.5) * 0.7, 0.0, 1.0), tone = min(vLook.w, 1.0), white = clamp(vLook.w - 1.0, 0.0, 1.0);
          vec3 smoke = mix(mix(vec3(0.07, 0.065, 0.07), vec3(0.3, 0.26, 0.2), tone), mix(vec3(0.36, 0.34, 0.34), vec3(0.8, 0.72, 0.6), tone), lit);
          smoke = mix(smoke, mix(vec3(0.62, 0.69, 0.75), vec3(0.97, 0.98, 1.0), lit), white) * warm * shade;
          smoke = mix(smoke, fog, haze(length(rel)));
          // The folds cool first, so dark smoke breaks through the fire.
          float h = vLook.x + (k - 0.5) * 1.5 * smoothstep(1.4, 0.7, vLook.x) - r * 0.22, hot = smoothstep(0.08, 0.3, h) * step(0.001, vLook.x);
          vec3 c = mix(smoke, mix(glow(h), fog, haze(length(rel)) * 0.4), hot);
          if (thermal > 0.5) c = vec3(mix(0.3 + lit * 0.12, 1.0, hot));
          gl_FragColor = vec4(c, a);
        }`,
    }), MOST);
    this.mesh.count = 0; this.mesh.frustumCulled = false;
  }
  setLight(fog: number, near: number, far: number, sun: THREE.Vector3, light: number, shade: number) {
    const u = this.uniforms, c = srgb(light);
    u.fog.value = srgb(fog); u.fogNear.value = near; u.fogFar.value = far; u.sun.value.copy(sun); u.shade.value = shade;
    // Only a tint of the sunlight, or the smoke would look painted.
    u.warm.value.set(1, 1, 1).lerp(c, 0.4);
  }
  begin() { this.n = 0; }
  put: Put = (x, y, z, r, heat, solid, odd, tone) => {
    if (this.n >= MOST || solid < 0.01 || r < 0.01) return;
    this.far[this.n] = x * x + y * y + z * z;
    this.list.set([x, y, z, r, Math.max(0, heat), solid, odd, tone], this.n++ * 8);
  };
  /** Far puffs are painted before near ones. */
  end() {
    const { n, far, list } = this, order = Array.from({ length: n }, (_, i) => i).sort((a, b) => far[b] - far[a]), p = this.place.array, l = this.look.array;
    order.forEach((from, i) => { for (let e = 0; e < 4; e++) { p[i * 4 + e] = list[from * 8 + e]; l[i * 4 + e] = list[from * 8 + 4 + e]; } });
    this.mesh.count = n;
    if (n) for (const a of [this.place, this.look]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
  }
}
