import type { Flight } from '../src/sim/flight';
import { type MissionPlan, ROOM, planOf } from '../src/sim/plan';
import type { Sortie } from '../src/sim/sortie';

/** Reads the plan every second of a flight: which steps were the current one, in order, everything that was said about each side, and what is wrong with it. */
export function reader() {
  const steps: string[] = [], seen = new Map<string, Set<string>>(), wrong = new Set<string>();
  let last: MissionPlan | null = null, next = -1;
  const read = (run: Pick<Sortie, 'mission' | 'wings' | 'task'> & { radio?: Sortie['radio'] }, s: Flight) => {
    if (run.mission.time < next) return;
    next = run.mission.time + 1;
    const p = last = planOf(run as Sortie, s), key = p.steps[p.at]?.key ?? '?';
    if (steps.at(-1) !== key) steps.push(key);
    if (p.steps.filter(q => q.state === 'now').length !== 1) wrong.add(`steps: ${p.steps.map(q => `${q.key} ${q.state}`)}`);
    for (const q of p.steps) if (q.text.length > ROOM.step) wrong.add(`long step: ${q.text}`);
    for (const q of p.parties) {
      if (!seen.has(q.name)) seen.set(q.name, new Set());
      seen.get(q.name)!.add(q.does.replace(/\d+:\d\d|\d+\.\d/g, '#'));
      if (q.does.length > ROOM.does) wrong.add(`long: ${q.name} ${q.does}`);
      if (q.name.length > ROOM.name) wrong.add(`long name: ${q.name}`);
    }
    const all = JSON.stringify([p.steps, p.parties.map(({ pos: _, ...q }) => q), p.limit?.text ?? '']);
    for (const bad of ['undefined', 'NaN', 'Infinity', 'null', ' -', '  ']) if (all.includes(bad)) wrong.add(`${bad}: ${all.slice(Math.max(0, all.indexOf(bad) - 60), all.indexOf(bad) + 20)}`);
    if (p.limit && !(p.limit.seconds >= 0)) wrong.add(`limit ${p.limit.seconds}`);
  };
  return { read, steps, seen, wrong, get last() { return last!; } };
}
