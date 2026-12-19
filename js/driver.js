// What a driver sees of a ride: the approved children, and the requests that wait for a decision (features 15 and 16).
import { el, hebrewDay, shortDate } from './dom.js';
import { client } from './supabase.js';
import { callApi } from './api.js';
import { requestRow, STATUS_CHIP } from './cards.js';
import { weekdayOf } from '../shared/dates.js';

export const dirOf = (ride) => (ride.direction === 'to' ? 'out' : 'back');
const other = (d) => (d === 'out' ? 'back' : 'out');
const label = (d) => (d === 'out' ? 'הלוך' : 'חזור');
const STATUS = { open: 'פתוחה', full: 'מלאה', cancelled: 'בוטלה', completed: 'הושלמה' };

export const seatsLine = (ride) => (ride.seats_free === 0 ? 'אין מקומות פנויים' : ride.seats_free === 1 ? 'מקום פנוי אחד' : `${ride.seats_free} מקומות פנויים`);

// Requests that ask this driver to approve this ride, and are still alive.
export function waitingFor(requests, ride) {
  const d = dirOf(ride);
  return requests.filter((q) => q[`${d}_ride_id`] === ride.id && q[`status_${d}`] === 'pending' && q[`status_${other(d)}`] !== 'rejected');
}

// Children approved for this ride, except the driver's own child (shown first, separately).
export function approvedIn(requests, ride) {
  const d = dirOf(ride);
  return requests.filter((q) => q[`${d}_ride_id`] === ride.id && q[`status_${d}`] === 'approved' && q.child_id !== ride.driver_child_id);
}

// Approve or reject one direction. onResult({ ok, message }) is called when the server answered; the buttons stay locked meanwhile.
async function decide(action, request, d, buttons, onResult) {
  for (const b of buttons) b.disabled = true;
  let answer;
  try {
    const { data } = await client.auth.getSession();
    answer = await callApi('/api/decide', { action, request_id: request.id, direction: d }, data.session?.access_token);
  } catch {
    answer = { ok: false, code: 'network', message: 'לא הצלחנו להתחבר. נסו שוב.' };
  }
  if (answer.ok) onResult({ ok: true, message: action === 'approve' ? 'הכיוון אושר.' : 'הבקשה נדחתה, וגם הכיוון השני בוטל.' });
  else onResult({ ok: false, message: answer.message ?? 'משהו השתבש. נסו שוב.', reload: answer.code !== 'network' && answer.code !== 'server_error' });
  for (const b of buttons) b.disabled = false;
}

// One request waiting for this driver, with the other direction and its status, and the two buttons.
export function pendingBlock(request, ride, { lists, people, onResult }) {
  const d = dirOf(ride);
  const o = other(d);
  const child = people.child[request.child_id] ?? 'ילד';
  const full = ride.seats_free === 0 || ride.status !== 'open';
  const approve = el('button', { type: 'button', class: 'btn primary', disabled: full || undefined,
    onclick: () => decide('approve', request, d, [approve, reject], onResult) }, `אישור ${label(d)}`);
  const reject = el('button', { type: 'button', class: 'btn secondary',
    onclick: () => decide('reject', request, d, [approve, reject], onResult) }, 'דחייה');
  return el('div', { class: 'dirbox pending' },
    el('div', { class: 'dir-hd' }, el('span', {}, `${child} · ${label(d)}`)),
    el('div', { class: 'bsm mut' }, `הבקשה מ${people.parent[request.parent_id] ?? 'הורה'}`),
    requestRow(label(o), request[o], request[`status_${o}`], null, lists.areaName),
    el('div', { class: 'row' }, approve, reject),
    full ? el('p', { class: 'bsm help', role: 'status' }, 'אין מקומות פנויים בהסעה הזאת.') : null,
    el('p', { class: 'cap mut' }, `דחייה מבטלת את שני הכיוונים. אישור ${label(d)} לא מסדר את הילד עד שגם ה${label(o)} יאושר.`));
}

const otherChip = (q, d) => {
  const o = other(d);
  const [tone, text] = STATUS_CHIP[q[`status_${o}`]];
  return el('span', { class: `chip ${tone}` }, `${label(o)}: ${text}`);
};

// The card of one ride I drive.
export function driverRideCard(ride, { lists, me, requests, people, onResult }) {
  const d = dirOf(ride);
  const approved = approvedIn(requests, ride);
  const waiting = waitingFor(requests, ride);
  const ownChild = ride.driver_child_id ? me.children.find((c) => c.id === ride.driver_child_id) : null;
  const ownRequest = ownChild ? requests.find((q) => q.parent_id === me.id && q.child_id === ownChild.id && q[`${d}_ride_id`] === ride.id) : null;
  const count = approved.length + (ownChild ? 1 : 0);
  const line = (key, value) => el('div', { class: 'kv' }, el('span', { class: 'mut' }, key), el('span', {}, value));
  const kid = (name, chips) => el('div', { class: 'ride-row' }, el('div', { class: 'rr-main' }, el('div', { class: 'name' }, name)), ...chips);
  return el('section', { class: 'card' },
    el('div', { class: 'row', style: 'justify-content:space-between' },
      el('h3', { class: 't3' }, `${lists.activityName[ride.activity_id]} · ${label(d)}`),
      el('span', { class: `chip ${ride.status === 'open' ? 'ok' : 'none'}` }, STATUS[ride.status])),
    el('p', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))} · ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
    line(d === 'out' ? 'אזור האיסוף' : 'אזור ההורדה', lists.areaName[ride.area_id] ?? ride.area_id),
    line('מקומות', seatsLine(ride)),
    line('ילדים', `${count}/${ride.seats_total}`),
    count ? el('div', { class: 'stack' },
      ownChild ? kid(ownChild.name, [el('span', { class: 'chip ok' }, 'ילד המסיע'),
        ownRequest ? otherChip(ownRequest, d) : el('span', { class: 'chip none' }, `טרם נשלחה בקשה ל${label(other(d))}`)]) : null,
      ...approved.map((q) => kid(people.child[q.child_id] ?? 'ילד', [otherChip(q, d)]))) : null,
    waiting.length ? el('div', { class: 'stack' }, el('h4', { class: 'sec-t' }, `בקשות ממתינות (${waiting.length})`),
      ...waiting.map((q) => pendingBlock(q, ride, { lists, people, onResult }))) : null);
}
