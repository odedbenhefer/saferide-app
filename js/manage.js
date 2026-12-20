// The two actions of the "+" sheet that end something: cancel a ride of mine, and take my child out of a ride.
// Each shows the rides it applies to, one card per ride, and asks before it acts. The server decides (api/decide).
import { el, icon, hebrewDay, shortDate, dirChip } from './dom.js';
import { client } from './supabase.js';
import { callApi } from './api.js';
import { loadLists } from './lists.js';
import { rideActions } from './driver.js';
import { fetchRequests } from './requests.js';
import { weekdayOf, todayInJerusalem } from '../shared/dates.js';

const dayLine = (date) => `יום ${hebrewDay(weekdayOf(date))}, ${shortDate(date)}`;
const byDate = (a, b) => `${a.ride_date}${a.ride_time}`.localeCompare(`${b.ride_date}${b.ride_time}`);

// the rides I drive that can still be cancelled
async function ridesToCancel(me) {
  const { data, error } = await client.from('rides')
    .select('id,direction,activity_id,ride_date,ride_time,area_id,seats_total,seats_free,status,driver_id')
    .eq('driver_id', me.id).in('status', ['open', 'full']).gte('ride_date', todayInJerusalem()).order('ride_date').order('ride_time');
  if (error) throw error;
  return data;
}

function cancelCard(ride, lists, onResult) {
  return el('section', { class: 'card manage' },
    el('div', { class: 'manage-top' },
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, `חוג ${lists.activityName[ride.activity_id] ?? ride.activity_id}`),
        el('span', { class: 'cap mut' }, `${dayLine(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
        el('span', { class: 'cap mut' }, `${lists.areaName[ride.area_id] ?? ride.area_id} · ${ride.seats_total - ride.seats_free} מתוך ${ride.seats_total} תפוסים`)),
      dirChip(ride.direction === 'to' ? 'הלוך' : 'חזור')),
    rideActions(ride, { only: 'cancel', onResult }));
}

// the requests of my children that are still alive, in rides of other drivers
async function childRequests(me) {
  const today = todayInJerusalem();
  const rows = await fetchRequests(client, me.children ?? []);
  return rows.filter((q) => q.status_out !== 'rejected' && q.status_back !== 'rejected' && q.out && q.back && q.out.ride_date >= today
    && !(q.out.driver_id === me.id && q.back.driver_id === me.id) && ['open', 'full'].includes(q.out.status))
    .sort((a, b) => byDate(a.out, b.out));
}

const STATE = { approved: 'אושרה', pending: 'ממתינה לאישור' };

function leaveCard(request, me, lists, onResult) {
  const child = (me.children ?? []).find((c) => c.id === request.child_id);
  const line = (d, ride) => el('div', { class: 'bsm manage-dir' }, dirChip(d === 'out' ? 'הלוך' : 'חזור'),
    el('span', {}, `${ride.driver?.full_name ?? 'מסיע'} · ${ride.ride_time.slice(0, 5)} · ${STATE[request[`status_${d}`]] ?? ''}`));
  const dialog = el('dialog', { class: 'confirm', 'aria-labelledby': `leave-t-${request.id}` },
    el('h3', { class: 't3', id: `leave-t-${request.id}` }, `להוציא את ${child?.name ?? 'הילד'} מההסעה?`),
    el('p', {}, 'הבקשה תבוטל בשני הכיוונים, והמקומות יתפנו למשפחות אחרות. אפשר לבקש הצטרפות מחדש בהמשך.'),
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'btn danger', onclick: () => { dialog.close(); run(); } }, 'כן, להוציא'),
      el('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, 'לא, להשאיר')));
  const button = el('button', { type: 'button', class: 'btn danger block', onclick: () => dialog.showModal() }, icon('x'), 'הוצאת הילד מההסעה');
  const run = async () => {
    button.disabled = true;
    let answer;
    try {
      const { data } = await client.auth.getSession();
      answer = await callApi('/api/decide', { action: 'leave', request_id: request.id }, data.session?.access_token);
    } catch {
      answer = { ok: false, code: 'network', message: 'לא הצלחנו להתחבר. נסו שוב.' };
    }
    if (answer.ok) onResult({ ok: true, message: `${child?.name ?? 'הילד'} הוצא מההסעה. הבקשה בוטלה בשני הכיוונים.` });
    else onResult({ ok: false, message: answer.message ?? 'משהו השתבש. נסו שוב.', reload: answer.code !== 'network' && answer.code !== 'server_error' });
    button.disabled = false;
  };
  return el('section', { class: 'card manage' },
    el('div', { class: 'manage-top' },
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, `${child?.name ?? 'הילד'} · חוג ${lists.activityName[request.out.activity_id] ?? request.out.activity_id}`),
        el('span', { class: 'cap mut' }, dayLine(request.out.ride_date)))),
    el('div', { class: 'stack' }, line('out', request.out), line('back', request.back)),
    button, dialog);
}

// kind: 'cancel' | 'leave'. onChange is called after a successful action (the screen behind reloads when the sheet closes).
export function manageList(kind, me, { onChange }) {
  const box = el('div', { class: 'stack manage-list', 'aria-live': 'polite' }, el('p', { class: 'mut' }, 'טוענים...'));
  let notice = null;
  const empty = kind === 'cancel' ? 'אין הסעות פתוחות שאפשר לבטל.' : 'אין הסעות שהילדים שלכם רשומים אליהן.';
  const draw = async () => {
    let cards;
    try {
      const lists = await loadLists();
      const onResult = async ({ ok, message, reload = true }) => {
        notice = { ok, message };
        if (ok) onChange();
        if (ok || reload) await draw(); else paint();
      };
      const items = kind === 'cancel' ? await ridesToCancel(me) : await childRequests(me);
      cards = items.map((item) => (kind === 'cancel' ? cancelCard(item, lists, onResult) : leaveCard(item, me, lists, onResult)));
    } catch {
      cards = [el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון. נסו שוב.')];
    }
    paint(cards);
  };
  let last = [];
  function paint(cards = last) {
    last = cards;
    box.replaceChildren(...[notice ? el('p', { class: `notice ${notice.ok ? 'ok' : 'err'}`, role: 'status' }, notice.message) : null,
      ...(cards.length ? cards : [el('p', { class: 'mut' }, empty)])].filter(Boolean));
  }
  draw();
  return box;
}
