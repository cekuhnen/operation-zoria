import { said } from '../input/wording';
import { clock } from '../sim/border';
import type { MissionPlan } from '../sim/plan';
import type { Radio } from '../sim/radio';

const el = (tag: string, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: said(text) });
const part = (...inside: HTMLElement[]) => { const e = el('div'); e.append(...inside); return e; };
const STATE = { done: 'Done', missed: 'Went on without you', now: 'Now', next: '' };

/** The plan in full on the pause screen: every step with its orders, who is doing what, and everything that was said on the radio, the latest first. */
export function planCard(root: HTMLElement, plan: MissionPlan, log: Radio['log'], now: number) {
  const steps = el('ol', 'plan-steps'), who = el('dl', 'plan-who'), radio = el('dl', 'plan-radio');
  for (const s of plan.steps) {
    const li = el('li', s.state);
    li.append(el('b', '', s.text), ...STATE[s.state] ? [el('i', '', STATE[s.state])] : [], ...s.state === 'done' || s.state === 'missed' ? [] : [el('span', '', s.more)]);
    if (s.state === 'now') li.setAttribute('aria-current', 'step');
    steps.append(li);
  }
  for (const p of plan.parties) {
    const dd = el('dd', p.bad ? 'bad' : '', p.does);
    if (p.what || p.where) dd.append(el('span', '', [p.what, p.where].filter(Boolean).join(' · ')));
    who.append(el('dt', p.side, p.name), dd);
  }
  for (const c of [...log].reverse()) radio.append(el('dt', '', `${clock(now - c.time)} ago`), el('dd', '', `${c.from}: ${c.text}`));
  root.replaceChildren(...plan.limit ? [el('p', 'plan-limit', `${plan.limit.text}${plan.limit.text.endsWith('hold') ? ' for' : ' in'} ${clock(plan.limit.seconds)}`)] : [],
    part(el('h3', '', 'The plan'), steps), ...plan.parties.length ? [part(el('h3', '', 'Right now'), who)] : [], part(el('h3', '', 'Radio, latest first'), log.length ? radio : el('p', '', 'Nothing was said yet')));
}
