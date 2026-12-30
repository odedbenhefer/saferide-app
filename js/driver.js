// What a driver sees of a ride: the approved children, and the requests that wait for a decision (features 15 and 16).
import { el, icon, hebrewDay, shortDate, statusChip, dirChip } from './dom.js';
import { client } from './supabase.js';
import { callApi } from './api.js';
import { requestRow, STATUS_CHIP, ACTIVITY_ICON } from './cards.js';
import { foldable } from './fold.js';
import { weekdayOf, isPast, reportWindow, todayInJerusalem } from '../shared/dates.js';

export const dirOf = (ride) => (ride.direction === 'to' ? 'out' : 'back');
const other = (d) => (d === 'out' ? 'back' : 'out');
const label = (d) => (d === 'out' ? 'הלוך' : 'חזור');
const STATUS = { open: ['open', 'plus', 'פתוחה'], full: ['none', 'lock', 'מלאה'], cancelled: ['none', 'ban', 'בוטלה'], completed: ['ok', 'check', 'הושלמה'] };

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

// "The trip was started" is remembered on this device only (the trip screen opened for this ride). Until then the green "arrived safely" on the card is grey and
// cannot be pressed. There is no field for it in the database; a driver who starts on one device and finishes on another sees the green button after opening the trip there.
const tripKey = (rideId) => `saferide.trip.${rideId}`;
const tripStarted = (rideId) => { try { return localStorage.getItem(tripKey(rideId)) === '1'; } catch { return false; } };
// The tap on "start trip": the loading screen covers the card at once, while the browser fetches the next page, which opens with the same screen.
function coverWithSplash() {
  const node = el('div', { class: 'splash', role: 'status' },
    el('img', { class: 'splash-ridi', src: 'assets/ridi.svg', alt: '', width: 120, height: 120 }),
    el('div', { class: 'splash-word', dir: 'ltr' }, el('span', { class: 'safe' }, 'Safe'), el('span', { class: 'ride' }, 'Ride')),
    el('p', { class: 'splash-line' }, 'נוסעים יחד, נוסעים בטוח.'),
    el('span', { class: 'splash-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')));
  document.body.append(node);
  // coming back with the browser's back button must not show the cover again
  window.addEventListener('pageshow', () => node.remove(), { once: true });
}

export function markTripStarted(rideId) {
  try { localStorage.setItem(tripKey(rideId), '1'); } catch { /* private mode: the button stays grey until the page is opened again */ }
  document.dispatchEvent(new CustomEvent('saferide:trip-started', { detail: { rideId } }));
}

const END_MESSAGES = {
  cancel: 'ההסעה בוטלה. הבקשות שלה בוטלו, והמקומות בכיוון השני שוחררו.',
  complete: 'ההסעה סומנה כהושלמה.',
  report_arrival: 'דווח שהגענו בבטחה. ההורים רואים את זה.',
  finish: 'דווח שהגענו בבטחה, וההסעה סומנה כהושלמה. ההורים רואים את זה.',
};

// cancel, complete and report_arrival of one ride (M7). onResult is called like for a decision.
async function endAction(action, ride, buttons, onResult) {
  for (const b of buttons) b.disabled = true;
  let answer;
  try {
    const { data } = await client.auth.getSession();
    answer = await callApi('/api/decide', { action, ride_id: ride.id }, data.session?.access_token);
  } catch {
    answer = { ok: false, code: 'network', message: 'לא הצלחנו להתחבר. נסו שוב.' };
  }
  if (answer.ok) onResult({ ok: true, message: END_MESSAGES[action] });
  else onResult({ ok: false, message: answer.message ?? 'משהו השתבש. נסו שוב.', reload: answer.code !== 'network' && answer.code !== 'server_error' });
  for (const b of buttons) b.disabled = b.hasAttribute('data-wait');
}

// The buttons that end a ride: "arrived safely" during the ride day, "complete" after the ride time, and "cancel" while it is open or full.
// Cancelling asks first, in a dialog.
// only: 'arrival', 'complete' or 'cancel' shows that button alone (used by Ridi).
// On the card (only = null) there is one finishing button, never two: on the ride day it is the green "arrived safely", which also marks a
// live ride as completed (the same as "the trip is over" on the trip screen); after that day it is "complete", the only way left to close the ride.
export function rideActions(ride, { onResult, now = new Date(), only = null }) {
  const live = ride.status === 'open' || ride.status === 'full';
  const buttons = [];
  const all = () => buttons;
  const want = (kind) => !only || only === kind;
  const arrivalOpen = ride.status !== 'cancelled' && reportWindow(ride, now) === 'open';
  const arrival = want('arrival') && arrivalOpen
    ? el('button', { type: 'button', class: 'btn success block', onclick: () => endAction(!only && live ? 'finish' : 'report_arrival', ride, all(), onResult) }, icon('shield'), 'הגענו בבטחה') : null;
  // on the card, a live ride whose trip was not started yet: the button is grey and cannot be pressed (it turns green when "start the trip" is pressed)
  if (arrival && !only && live && !tripStarted(ride.id)) {
    arrival.disabled = true;
    arrival.setAttribute('data-wait', '');
    arrival.title = 'אפשר לדווח אחרי שמתחילים את הנסיעה';
    const wake = (event) => {
      if (event.detail.rideId !== ride.id) return;
      arrival.removeAttribute('data-wait');
      arrival.removeAttribute('title');
      arrival.disabled = false;
      document.removeEventListener('saferide:trip-started', wake);
    };
    document.addEventListener('saferide:trip-started', wake);
  }
  const complete = want('complete') && live && isPast(ride.ride_date, ride.ride_time.slice(0, 5), now) && (only || !arrivalOpen)
    ? el('button', { type: 'button', class: 'btn aqua block', onclick: () => endAction('complete', ride, all(), onResult) }, icon('flag'), 'סימון כהושלמה') : null;
  const dialog = live && want('cancel') ? el('dialog', { class: 'confirm', 'aria-labelledby': `cancel-t-${ride.id}` },
    el('h3', { class: 't3', id: `cancel-t-${ride.id}` }, 'לבטל את ההסעה?'),
    el('p', {}, 'כל הבקשות להסעה הזאת יבוטלו, גם הכיוון השני שלהן, והורים יצטרכו למצוא הסעה אחרת. אי אפשר לבטל את הביטול.'),
    el('div', { class: 'row' },
      el('button', { type: 'button', class: 'btn danger', onclick: () => { dialog.close(); endAction('cancel', ride, all(), onResult); } }, 'כן, לבטל את ההסעה'),
      el('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, 'לא, להשאיר'))) : null;
  const cancel = live && want('cancel') ? el('button', { type: 'button', class: 'btn danger block', onclick: () => dialog.showModal() }, icon('x'), 'ביטול הסעה') : null;
  buttons.push(...[arrival, complete, cancel].filter(Boolean));
  const shown = [arrival, complete, cancel, dialog].filter(Boolean);
  return shown.length ? el('div', { class: 'stack' }, ...shown) : null;
}

// One request waiting for this driver, with the other direction and its status, and the two buttons.
export function pendingBlock(request, ride, { lists, people, onResult }) {
  const d = dirOf(ride);
  const o = other(d);
  const child = people.child[request.child_id] ?? 'ילד';
  const full = ride.seats_free === 0 || ride.status !== 'open';
  const approve = el('button', { type: 'button', class: 'btn primary', disabled: full || undefined,
    onclick: () => decide('approve', request, d, [approve, reject], onResult) }, `אישור ${label(d)}`);
  const reject = el('button', { type: 'button', class: 'btn danger',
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
  const [tone, iconName, text] = STATUS_CHIP[q[`status_${o}`]];
  return statusChip(tone, iconName, `${label(o)}: ${text}`);
};

// The card of one ride I drive.
export function driverRideCard(ride, { lists, me, requests, people, onResult }) {
  const d = dirOf(ride);
  const approved = approvedIn(requests, ride);
  const waiting = waitingFor(requests, ride);
  const ownChild = ride.driver_child_id ? me.children.find((c) => c.id === ride.driver_child_id) : null;
  const ownRequest = ownChild ? requests.find((q) => q.parent_id === me.id && q.child_id === ownChild.id && q[`${d}_ride_id`] === ride.id) : null;
  const count = approved.length + (ownChild ? 1 : 0);
  const occupied = ride.seats_total - ride.seats_free;
  const kid = (name, chips) => el('div', { class: `rrow ${d}` }, el('span', { class: 'av blush', 'aria-hidden': 'true' }, name.charAt(0)),
    el('div', { class: 'meta' }, el('span', { class: 'bs' }, name), el('div', { class: 'sub' }, ...chips)));
  return foldable(`ride-${ride.id}`, {
    top: el('div', { class: 'act-top' },
      el('div', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[ride.activity_id] ?? 'ball', 26)),
      el('div', { class: 'grow' }, el('h3', { class: 't3' }, `חוג ${lists.activityName[ride.activity_id]}`),
        el('div', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))}, ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`)),
      dirChip(label(d))),
    peek: [el('div', { class: 'meter' }, el('span', { class: 'bars', 'aria-hidden': 'true' },
      ...Array.from({ length: ride.seats_total }, (_, i) => el('i', { class: i < occupied ? 'on' : '' }))),
      el('span', { class: 'cap mut' }, ride.seats_free === 0 ? 'מלאה' : `${occupied} מתוך ${ride.seats_total} תפוסים · ${ride.seats_free === 1 ? 'מקום פנוי אחד' : `${ride.seats_free} פנויים`}`))],
    hint: el('div', { class: 'sub-line' }, statusChip(...STATUS[ride.status]), waiting.length ? statusChip('wait', 'clock', `${waiting.length} בקשות ממתינות`) : null),
    body: [el('div', { class: 'sub-line' }, statusChip(...STATUS[ride.status]),
      el('span', { class: 'cap mut addr' }, icon('pin', 14), `${d === 'out' ? 'איסוף' : 'הורדה'}: ${lists.areaName[ride.area_id] ?? ride.area_id}`)),
    count ? el('div', { class: 'rows' },
      ownChild ? kid(ownChild.name, [statusChip('ok', 'check', 'ילד המסיע'),
        ownRequest ? otherChip(ownRequest, d) : statusChip('none', 'minus', `טרם נשלחה בקשה ל${label(other(d))}`)]) : null,
      ...approved.map((q) => kid(people.child[q.child_id] ?? 'ילד', [otherChip(q, d)]))) : null,
    waiting.length ? el('div', { class: 'stack' }, el('h4', { class: 'sec-t' }, `בקשות ממתינות (${waiting.length})`),
      ...waiting.map((q) => pendingBlock(q, ride, { lists, people, onResult }))) : null,
    // on the day of the ride: the trip screen with the children to pick up. Once the trip started (on this device) only "arrived safely" is left; the floating button of the bottom bar leads back to the trip screen
    ride.ride_date === todayInJerusalem() && (ride.status === 'open' || ride.status === 'full') && !tripStarted(ride.id)
      ? el('a', { class: 'btn primary block', href: `trip.html?ride=${encodeURIComponent(ride.id)}`, onclick: (event) => { markTripStarted(ride.id); coverWithSplash(); event.currentTarget.hidden = true; } }, icon('car'), 'התחל נסיעה') : null,
    rideActions(ride, { onResult })],
  });
}
