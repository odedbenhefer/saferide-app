// The child's screen "השיבוץ שלי": one card per activity, assigned or not and why. Read only.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { callApi } from '../api.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, avatar, hebrewDay, shortDate, statusChip, dirChip } from '../dom.js';
import { foldable } from '../fold.js';
import { ACTIVITY_ICON } from '../cards.js';
import { weekdayOf } from '../../shared/dates.js';

const REASON_TONE = { pending: 'wait', missing_out: 'wait', missing_back: 'wait', rejected: 'no' };
const REASONS = {
  no_request: 'עוד לא נשלחה בקשה.',
  pending: 'הבקשה ממתינה לאישור.',
  missing_out: 'חסרה הסעת הלוך.',
  missing_back: 'חסרה הסעת חזור.',
  rejected: 'הבקשה נדחתה.',
};

async function reportArrival(info, button, onDone) {
  button.disabled = true;
  let answer = null;
  try {
    const { data } = await client.auth.getSession();
    answer = await callApi('/api/decide', { action: 'report_arrival', ride_id: info.ride_id }, data.session?.access_token);
  } catch { /* shown below */ }
  onDone(answer?.ok ? null : (answer?.message ?? 'לא הצלחנו לדווח. נסו שוב.'));
}

function direction(label, info, onDone) {
  const tone = label === 'הלוך' ? 'out' : 'back';
  if (!info.covered) {
    return el('div', { class: 'rrow empty' }, el('span', { class: 'av empty', 'aria-hidden': 'true' }, icon('minus', 18)),
      el('div', { class: 'meta' }, el('span', { class: 'bsm mut' }, info.pending ? 'הבקשה ממתינה לאישור' : 'אין עדיין הסעה'),
        info.pending ? el('div', { class: 'sub' }, statusChip('wait', 'clock', 'ממתינה')) : null),
      dirChip(label));
  }
  const arrived = info.arrived_at ? statusChip('ok', 'shield', 'הגענו בבטחה') : null;
  const report = info.can_report
    ? el('button', { type: 'button', class: 'btn success block', onclick: (event) => reportArrival(info, event.currentTarget, onDone) }, icon('shield'), 'הגענו בבטחה') : null;
  return el('div', { class: 'stack', style: 'gap:8px' },
    el('div', { class: `rrow ${tone}` }, avatar(info.driver, tone === 'out' ? 'sky' : 'peach'),
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, info.driver?.full_name ?? 'מסיע'),
        el('span', { class: 'cap mut' }, `שעת איסוף ${info.ride_time}`),
        el('div', { class: 'sub' }, statusChip('ok', 'check', 'מאושר'), arrived, info.by_parent ? el('span', { class: 'cap mut' }, 'ההורה שלך מסיע') : null)),
      dirChip(label)),
    report);
}

function scheduleCard(item, onDone) {
  const { activity, date, assigned, reason, directions } = item;
  const time = directions.to.covered ? directions.to.ride_time : activity.start_time;
  return foldable(`child-${activity.id}-${date}`, {
    top: el('div', { class: 'act-top' }, el('div', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[activity.id] ?? 'ball', 26)),
      el('div', { class: 'grow' }, el('h2', { class: 't3' }, `חוג ${activity.name}`),
        el('div', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(date))}, ${shortDate(date)} · ${time}`)),
      assigned ? statusChip('ok', 'check', 'משובץ', true) : statusChip('none', 'minus', 'לא משובץ', true)),
    body: [reason ? el('p', { class: `sub-state ${REASON_TONE[reason] ?? ''}` }, REASONS[reason]) : null,
      direction('הלוך', directions.to, onDone), direction('חזור', directions.from, onDone)],
  });
}

try {
  const me = await requireSession('child');
  const content = renderShell({ name: me.full_name, role: 'ילד', tone: 'blush', kick: 'הסעות לחוגים', heading: `שלום, ${me.full_name.split(' ')[0]}`, title: 'השיבוץ שלי' });
  let problem = null;
  const onDone = (message) => { problem = message; load(); };
  const load = async () => {
    content.replaceChildren(el('p', { class: 'mut', role: 'status' }, 'טוען…'));
    let answer = null;
    try {
      const { data } = await client.auth.getSession();
      answer = await callApi('/api/decide', { action: 'my_schedule' }, data.session?.access_token);
    } catch { /* shown below */ }
    if (answer?.ok) {
      content.replaceChildren(...(problem ? [el('p', { class: 'err', role: 'alert' }, '✕ ' + problem)] : []), ...(answer.schedule.length ? answer.schedule.map((item) => scheduleCard(item, onDone)) : [el('p', { class: 'mut' }, 'אין חוגים לשיבוץ כרגע.')]));
      return;
    }
    const text = answer?.code === 'bad_input' ? answer.message : 'לא הצלחנו לטעון את השיבוץ. נסו שוב.';
    content.replaceChildren(el('p', { class: 'err', role: 'alert' }, `✕ ${text}`),
      answer?.code === 'bad_input' ? null : el('button', { type: 'button', class: 'btn secondary block', onclick: load }, 'ניסיון חוזר'));
  };
  await load();
} catch {
  showLoadError();
}
