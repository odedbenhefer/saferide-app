// The child's screen "השיבוץ שלי": one card per activity, assigned or not and why. Read only.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { callApi } from '../api.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, avatar, hebrewDay, shortDate } from '../dom.js';
import { weekdayOf } from '../../shared/dates.js';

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
  const state = info.covered ? el('span', { class: 'chip ok' }, '✓ מאושר')
    : info.pending ? el('span', { class: 'chip wait' }, '◷ ממתינה') : el('span', { class: 'chip none' }, '— חסר');
  const body = info.covered
    ? el('div', { class: 'row' }, avatar(info.driver, 'sky'),
      el('div', {}, el('div', { class: 't3' }, info.driver?.full_name ?? 'מסיע'),
        el('div', { class: 'bsm mut' }, `שעת איסוף ${info.ride_time}`),
        info.by_parent ? el('div', { class: 'cap mut' }, 'ההורה שלך מסיע') : null))
    : el('p', { class: 'bsm mut' }, 'אין עדיין הסעה');
  const arrived = info.covered && info.arrived_at ? el('span', { class: 'chip ok' }, '✓ הגענו בבטחה') : null;
  const report = info.covered && info.can_report
    ? el('button', { type: 'button', class: 'btn primary block', onclick: (event) => reportArrival(info, event.currentTarget, onDone) }, 'הגענו בבטחה') : null;
  return el('div', { class: 'dirbox' }, el('div', { class: 'dir-hd' }, label, state), body, arrived, report);
}

function scheduleCard(item, onDone) {
  const { activity, date, assigned, reason, directions } = item;
  const time = directions.to.covered ? directions.to.ride_time : activity.start_time;
  return el('section', { class: 'card' },
    el('h2', { class: 't3' }, activity.name),
    el('p', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(date))}, ${shortDate(date)}, ${time}`),
    el('div', {}, assigned ? el('span', { class: 'chip ok lg' }, '✓ משובץ') : el('span', { class: 'chip none lg' }, '✕ לא משובץ')),
    reason ? el('p', { class: 'sub-state' }, REASONS[reason]) : null,
    direction('הלוך', directions.to, onDone), direction('חזור', directions.from, onDone));
}

try {
  const me = await requireSession('child');
  const content = renderShell({ name: me.full_name, role: 'שלום,', tone: 'blush', title: 'השיבוץ שלי' });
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
