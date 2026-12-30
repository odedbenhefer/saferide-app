// The trip of a driver: the children to pick up (or to drop off) with their address and the phone of a parent, and "the trip is over".
// The addresses and phones come from api/decide ("trip"): only the driver of this ride, only on the day of the ride.
import { client } from '../supabase.js';
import { callApi } from '../api.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, hebrewDay, shortDate, statusChip, dirChip } from '../dom.js';
import { ACTIVITY_ICON } from '../cards.js';
import { weekdayOf } from '../../shared/dates.js';

const rideId = new URLSearchParams(location.search).get('ride');

async function call(action) {
  const { data } = await client.auth.getSession();
  try {
    return await callApi('/api/decide', { action, ride_id: rideId }, data.session?.access_token);
  } catch {
    return { ok: false, code: 'network', message: 'לא הצלחנו להתחבר. נסו שוב.' };
  }
}

// The trip is asked from the server at once, while the sign-in check and the lists load, so the waits overlap instead of adding up.
const tripAnswer = rideId ? call('trip').catch(() => ({ ok: false, code: 'network', message: 'לא הצלחנו להתחבר. נסו שוב.' })) : null;

const telHref = (phone) => `tel:${phone.replace(/[^0-9+]/g, '')}`;

function childCard(child, { out, areaName }) {
  const phone = child.phone
    ? el('a', { class: 'btn secondary sm trip-call', href: telHref(child.phone), dir: 'ltr' }, icon('phone', 16), child.phone)
    : el('span', { class: 'bsm mut' }, 'אין מספר טלפון');
  return el('div', { class: 'trip-kid' },
    el('div', { class: 'row' }, el('span', { class: 'av blush big', 'aria-hidden': 'true' }, child.name.charAt(0)),
      el('div', { class: 'grow' }, el('h2', { class: 't3' }, child.name),
        child.arrived_at ? statusChip('ok', 'check', 'הגיע בבטחה') : null)),
    el('div', { class: 'trip-line' }, icon('pin', 18), el('div', {},
      el('div', { class: 'cap mut' }, `${out ? 'כתובת איסוף' : 'כתובת הורדה'}${child.area_id ? ` · ${areaName[child.area_id] ?? ''}` : ''}`),
      child.address ? el('div', { class: 'bs' }, child.address) : el('div', { class: 'bs mut' }, 'ההורה עוד לא הזין כתובת'))),
    el('div', { class: 'trip-line' }, icon('user', 18), el('div', {},
      el('div', { class: 'cap mut' }, child.parent_name ? `הורה: ${child.parent_name}` : 'הורה'), phone)));
}

try {
  const [me, lists] = await Promise.all([requireSession('parent'), loadLists()]);
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: 'sky', title: 'הנסיעה', me, nav: 'rides',
    back: { href: 'my-ride.html', label: 'חזרה' } });
  // only "back" and the arrow show; a screen reader still hears where it goes
  document.querySelector('a.back')?.setAttribute('aria-label', 'חזרה להסעות');
  if (!rideId) {
    content.append(el('p', { class: 'err', role: 'alert' }, 'לא נבחרה הסעה. חזרו להסעות ובחרו הסעה.'));
  } else {
    // the screen is not empty while the server answers: a card with the same dots as the loading screen
    const loading = el('section', { class: 'card trip-loading', role: 'status' }, el('p', { class: 'bs' }, 'טוענים את הנסיעה…'), el('div', { class: 'trip-dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i')));
    content.append(loading);
    const answer = await tripAnswer;
    loading.remove();
    if (!answer.ok) {
      content.append(el('p', { class: 'notice err', role: 'alert' }, answer.message ?? 'לא הצלחנו לטעון את הנסיעה.'));
    } else {
      const { ride, children, own_child: ownChild } = answer;
      // opening the trip screen is starting the trip: the card's "arrived safely" turns green (the key is the one js/driver.js reads; no import, so a cached older driver.js cannot break this page)
      try { localStorage.setItem(`saferide.trip.${ride.id}`, '1'); } catch { /* private mode */ }
      // the floating "back to the trip" button of the bottom bar reads this (js/nav.js); it goes away when the trip is over
      try { localStorage.setItem('saferide.trip.active', JSON.stringify({ id: ride.id, date: ride.ride_date })); } catch { /* private mode */ }
      const out = ride.direction === 'to';
      const message = el('p', { role: 'status' });
      const done = el('section', { class: 'card', hidden: true },
        el('p', { class: 'notice ok' }, 'הנסיעה הסתיימה. הילדים וההורים שלהם רואים שהגענו בבטחה.'),
        el('a', { class: 'btn primary block', href: 'my-ride.html' }, icon('goback', 18), 'חזרה להסעות'));
      const finish = el('button', { type: 'button', class: 'btn success block', onclick: () => dialog.showModal() }, icon('shield'), 'הגענו בבטחה');
      const dialog = el('dialog', { class: 'confirm', 'aria-labelledby': 'trip-end-t' },
        el('h3', { class: 't3', id: 'trip-end-t' }, 'לסיים את הנסיעה?'),
        el('p', {}, 'הילדים וההורים שלהם יראו שהנסיעה הסתיימה בהצלחה, וההסעה תסומן כהושלמה.'),
        el('div', { class: 'row' },
          el('button', { type: 'button', class: 'btn success', onclick: async () => {
            dialog.close();
            finish.disabled = true;
            message.className = 'bsm';
            message.textContent = 'שולחים…';
            const result = await call('finish');
            if (result.ok) {
              finish.parentElement.hidden = true;
              try { localStorage.removeItem('saferide.trip.active'); } catch { /* private mode */ }
              message.textContent = '';
              done.hidden = false;
              done.scrollIntoView({ block: 'center' });
            } else {
              finish.disabled = false;
              message.className = 'notice err';
              message.textContent = result.message ?? 'משהו השתבש. נסו שוב.';
            }
          } }, 'כן, הנסיעה הסתיימה'),
          el('button', { type: 'button', class: 'btn secondary', onclick: () => dialog.close() }, 'עוד לא')));
      const count = children.length + (ownChild ? 1 : 0);
      const empty = children.length || ownChild ? null : el('div', { class: 'trip-kid' }, el('p', { class: 'mut' }, 'עוד לא אושרו ילדים להסעה הזאת.'));
      content.append(...[
        el('section', { class: 'card trip-one' },
          el('div', { class: 'act-top' }, el('div', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[ride.activity_id] ?? 'ball', 26)),
            el('div', { class: 'grow' }, el('h2', { class: 't3' }, `חוג ${lists.activityName[ride.activity_id] ?? ride.activity_id}`),
              el('div', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))}, ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`)),
            dirChip(out ? 'הלוך' : 'חזור')),
          el('p', { class: 'bsm mut' }, `${out ? 'איסוף' : 'הורדה'}: ${lists.areaName[ride.area_id] ?? ride.area_id} · ${count === 0 ? 'אין ילדים בנסיעה' : count === 1 ? 'ילד אחד בנסיעה' : `${count} ילדים בנסיעה`}`),
          ownChild ? el('div', { class: 'trip-kid' }, el('div', { class: 'row' }, el('span', { class: 'av blush', 'aria-hidden': 'true' }, ownChild.charAt(0)),
            el('div', { class: 'grow' }, el('div', { class: 'bs' }, ownChild), el('div', { class: 'cap mut' }, 'הילד שלכם, כבר ברכב')))) : null,
          ...children.map((child) => childCard(child, { out, areaName: lists.areaName })),
          empty,
          el('div', { class: 'trip-end' }, finish, message)),
        done, dialog].filter(Boolean));
    }
  }
} catch {
  showLoadError();
}
