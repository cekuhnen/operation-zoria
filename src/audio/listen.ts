import { GEAR_TIME, createFlight, running, spool } from '../sim/flight';
import { fromHeadingPitch, v3 } from '../sim/math';
import type { Voice } from '../sim/radio';
import { Sound } from './engine';
import { NEAR_BY, Rival } from './rival';
import { Speaker } from './speaker';

/** /sounds.html: every sound of the jet at the press of a button, through the mix of the game. Not part of the built game. */
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sound = new Sound(), speaker = new Speaker(), on = new Set<string>();
let flight = createFlight('air'), firing = false, passing: number | null = null, sink = 0, down = 0, last = performance.now();

const press = (id: string, act: () => void) => { $(id).onclick = () => { sound.start(); act(); }; };
for (const id of ['burner', 'turn', 'outside', 'silent']) press(id, () => { if (!on.delete(id)) on.add(id); $(id).setAttribute('aria-pressed', String(on.has(id))); });
const gun = $('gun'), hold = (now: boolean) => { sound.start(); firing = now; };
gun.onpointerdown = () => hold(true); gun.onpointerup = gun.onpointerleave = gun.onpointercancel = () => { firing = false; };
gun.onkeydown = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); hold(true); } }; gun.onkeyup = gun.onblur = () => { firing = false; };
press('launch', () => sound.away('launch')); press('flare', () => sound.away('flare'));
press('rockets', () => { for (let i = 0; i < 8; i++) sound.away('rocket', i / 11); });
press('round', () => sound.hit('round')); press('missile', () => sound.hit('missile'));
press('rounds', () => { for (let i = 0; i < 7; i++) setTimeout(() => sound.hit('round'), i * 75); });
for (const m of [200, 1500, 5000]) press(`b${m}`, () => sound.explosion(m));
press('sonic', () => sound.sonic());
press('pass', () => { passing = -900; });
/** You stand still on the ground, 60 m beside its path, and your own engine is off. It flies as fast as the slider says. */
const rival = new Rival();
let felon: number | null = null;
press('felon', () => { rival.clear(); felon = -1400; });
press('crash', () => { flight.crashed = 'You flew into terrain'; setTimeout(() => { flight = createFlight('air'); }, 5500); });
/** Lift off first, if the wheels still roll from the last time. */
const land = (hard: number) => () => { down = 0; setTimeout(() => { sink = hard; down = 6; }, 200); };
press('soft', land(0.8)); press('hard', land(4.5));
press('gear', () => { flight.gear = !flight.gear; });
/** As on the screen in flight: the words, and the radio around them. */
const say = (from: Voice, text: string) => { $('call').textContent = `${from}: ${text}`; const voice = speaker.say(from, text, () => sound.over()); sound.radio(from, text, voice); };
let later: number[] = [];
const calls = (...all: [Voice, string][]) => () => { later.forEach(clearTimeout); later = all.map(([from, text], i) => window.setTimeout(() => say(from, text), i * (speaker.ready ? 4500 : 2200))); };
press('call-you', calls(['YOU', 'Coming home, asking to land']));
press('call-falk', calls(['FALK', 'We see you. We take their fighters, the bombers are yours']));
press('call-two', calls(['TWO', 'Missile away']));
press('call-ground', calls(['GROUND', 'You are low on fuel. Land now']));
press('call-troops', calls(['TROOPS', 'We are through. Thank you up there']));
press('call-leleka', calls(['LELEKA', 'We have your pilot. We are coming out']));
press('call-many', calls(['FALK', 'We see you. We go ahead and take their fighters'], ['TWO', 'On your left wing'], ['GROUND', 'Bombers still coming'], ['TROOPS', 'We see you above us. We are moving']));

function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000), power = Number($<HTMLInputElement>('power').value), speed = Number($<HTMLInputElement>('speed').value);
  last = now;
  $('power-now').textContent = `${power}%`; $('speed-now').textContent = `${Math.round(speed * 1.944)} knots`;
  flight.time += dt; down = Math.max(0, down - dt);
  const landed = down > 0, silent = on.has('silent') || felon !== null;
  flight.spin = spool(flight.spin, !silent, 0, true, dt); flight.starting = !silent && flight.spin < 1;
  flight.power += Math.max(-dt / 2, Math.min(dt / 2, (landed || !running(flight) ? 0 : power / 100) - flight.power));
  flight.burning = on.has('burner') && running(flight) && !landed;
  flight.onGround = landed; flight.touchdown = sink;
  // The nose comes down a second and a half after the wheels.
  flight.att = fromHeadingPitch(0, landed ? Math.max(0, (down - 4.5) * 0.1) : 0.05);
  flight.vel = v3(0, 0, -(landed ? 75 * down / 6 : silent ? 0 : speed));
  flight.pos = v3(0, 1000, 0);
  flight.alpha = on.has('turn') ? 0.34 : 0.05;
  flight.wheels = landed ? 1 : Math.max(0, Math.min(1, flight.wheels + (flight.gear ? dt : -dt) / GEAR_TIME));
  if (passing !== null) { passing += Math.max(120, speed) * dt; if (passing > 1100) passing = null; }
  if (felon !== null) { felon += Math.max(120, speed) * dt; if (felon > NEAR_BY) felon = null; }
  sound.rival(felon === null ? null : rival.hear(flight.time, { pos: v3(felon, 60, -60), vel: v3(Math.max(120, speed), 0, 0), power: power / 100, flame: on.has('burner') }, v3(), v3(), v3(1, 0, 0)));
  sound.update(flight, false, false, { firing, lock: 0 }, false, null, { inside: passing === null && felon === null && !on.has('outside'), metres: passing === null ? 30 : Math.hypot(passing, 35), brake: landed && down < 4,
    post: passing === null ? undefined : { time: flight.time, jet: v3(0, 1000, -passing), vel: v3(0, 0, -Math.max(120, speed)), ear: v3(28, 1008, 0) } });
}
requestAnimationFrame(frame);
Object.assign(window, { sound });
