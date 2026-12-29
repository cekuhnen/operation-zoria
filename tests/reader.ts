import { type Flight, axes, headingOf } from '../src/sim/flight';
import type { Lesson } from '../src/sim/lesson';
import { clamp } from '../src/sim/math';

/** What somebody does who follows the instructions about displays and defence. Null for all other steps. */
export function read(l: Lesson, s: Flight): { turn: number; climb: number; want: number; burner: boolean; hard: boolean } | null {
  if (l.atSea) {
    const f = l.fix(s), w = l.weapons, height = clamp((2600 / 3.281 - s.pos.y) / 1200, -0.1, 0.1);
    if (!f) return { turn: 0, climb: height, want: 350, burner: false, hard: false };
    const to = Math.atan2(f.pos.x - s.pos.x, -(f.pos.z - s.pos.z)) - headingOf(s.vel), turn = Math.atan2(Math.sin(to), Math.cos(to)), far = Math.hypot(f.pos.x - s.pos.x, f.pos.z - s.pos.z);
    // Point the nose at it for the lock; the bomb is dropped from level flight.
    const aim = l.task === 'guided' && far < 7000 ? Math.atan2(f.pos.y - s.pos.y, far) * 0.6 : height;
    w.salvo = l.task === 'bomb';
    if (!w.toss && !w.flying.some(m => !m.spent) && (l.task === 'guided' ? w.locked : s.pos.y > 620 && far < 5000 && Math.abs(turn) < 0.1)) l.launch(s);
    return { turn, climb: aim, want: 350, burner: false, hard: false };
  }
  if (l.part !== 'displays' && l.part !== 'defence') return null;
  const id = l.task, height = (feet: number) => clamp((feet / 3.281 - s.pos.y) / 1200, -0.1, 0.1), plan = { turn: 0, climb: height(2600), want: 350, burner: false, hard: false };
  // A page is opened two seconds after reading about it.
  const now = Math.floor(l.time * 60) % 120 === 0, scr = l.screen;
  if (l.part === 'displays') {
    plan.want = 250;
    if (now && ['jet', 'air', 'ground', 'threat'].includes(id)) scr.page = id;
    if (now && id === 'arms') scr.page = 'weapons';
    if (now && id === 'map') scr.map = (scr.map + 1) % 4;
    if (now && (id === 'layout' || id === 'usual')) scr.layout = (scr.layout + 1) % 4;
    return plan;
  }
  if (now && id === 'seen') scr.page = 'threat';
  if (id === 'hide') plan.climb = height(500);
  if (now && id === 'jam' && l.aimed > 0) l.jam(s);
  const m = l.threat(s);
  if (!m) return plan;
  if (id === 'run') {
    const from = Math.atan2(m.pos.x - s.pos.x, -(m.pos.z - s.pos.z)), h = headingOf(axes(s.att).fwd), away = from + Math.PI - h;
    plan.turn = Math.atan2(Math.sin(away), Math.cos(away)); plan.burner = true; plan.hard = Math.abs(plan.turn) > 0.5;
  } else {
    if (m.range < 3000 && Math.floor(l.time * 60) % 30 === 0) l.drop(s);
    plan.turn = m.around >= 0 ? 1 : -1; plan.hard = m.range < 3000;
  }
  return plan;
}
