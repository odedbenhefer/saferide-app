// The parent's profile: activity, children and verification.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, statusChip, hebrewDay, shortDate, avatar, fullDate } from '../dom.js';
import { withStoredPhotos, uploadMyPhoto } from '../avatars.js';
import { client } from '../supabase.js';
import { weekdayOf, weekStart, todayInJerusalem } from '../../shared/dates.js';
import { distinctChildren } from '../children.js';
import { ACTIVITY_ICON } from '../cards.js';
import { loadPhone, loadAddresses, contactCard, editCard, takeSavedNotice } from '../contact.js';

const activityLine = (activity) => `יום ${hebrewDay(activity.weekday)} · ${activity.start_time}–${activity.end_time}`;

// A child with every activity it is registered in: the day, the hours, the place, and the pick-up area.
function childCards(children, { activities, activityName, areaName }, addresses = {}) {
  return distinctChildren(children).map(({ name, entries }) => el('section', { class: 'card' },
    el('div', { class: 'row' }, el('span', { class: 'av blush big', 'aria-hidden': 'true' }, name.charAt(0)),
      el('div', {}, el('div', { class: 't3' }, name), el('div', { class: 'bsm mut' }, `אזור איסוף: ${areaName[entries[0].area_id] ?? ''}`),
        el('div', { class: 'bsm mut' }, entries.map((c) => addresses[c.id]).find(Boolean) ?? 'עוד לא הוזנה כתובת איסוף'))),
    ...entries.map((child) => {
      const activity = activities.find((a) => a.id === child.activity_id);
      return el('div', { class: 'act-line' }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[child.activity_id] ?? 'ball', 24)),
        el('div', { class: 'grow' }, el('div', { class: 'bs' }, `חוג ${activityName[child.activity_id] ?? child.activity_id}`),
          activity ? el('div', { class: 'cap mut' }, activityLine(activity)) : null,
          activity ? el('div', { class: 'cap mut' }, `${activity.place}, ${activity.addr}, ${activity.city}`) : null));
    })));
}

const HISTORY_STATUS = { cancelled: ['none', 'ban', 'בוטלה'], completed: ['ok', 'check', 'הושלמה'], open: ['none', 'minus', 'עברה'], full: ['none', 'minus', 'עברה'] };

// Rides I drove that are over: cancelled, completed, or from a past week (M7). Newest first.
async function historySection(me, { activityName }) {
  const { data, error } = await client.from('rides').select('id,direction,activity_id,ride_date,ride_time,status')
    .eq('driver_id', me.id).or(`status.in.(cancelled,completed),ride_date.lt.${weekStart(todayInJerusalem())}`)
    .order('ride_date', { ascending: false }).order('ride_time', { ascending: false }).limit(30);
  if (error) throw error;
  return el('div', { class: 'stack' }, el('h2', { class: 'sec-t' }, 'היסטוריית הסעות'), el('section', { class: 'card' },
    data.length ? el('div', {}, data.map((ride) => {
      const [tone, iconName, text] = HISTORY_STATUS[ride.status];
      return el('div', { class: 'hist-row' },
        el('div', {}, el('div', { class: 'name' }, `${activityName[ride.activity_id] ?? ride.activity_id} · ${ride.direction === 'to' ? 'הלוך' : 'חזור'}`),
          el('div', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))} · ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`)),
        statusChip(tone, iconName, text));
    })) : el('p', { class: 'mut' }, 'עוד אין הסעות שהסתיימו.')));
}

// The identity card of the parent, as in the prototype: photo, name, activity and the verification chips. The photo is a demo photo only (M7, feature 23).
function identityCard(me, activityName) {
  const holder = el('div', {});
  const message = el('p', { class: 'bsm', role: 'status' });
  const person = { id: me.id, full_name: me.full_name, photo_path: me.photo_path ?? null };
  const draw = () => holder.replaceChildren(avatar(person, me.can_drive ? 'sky' : 'aqua'));
  const input = el('input', { type: 'file', accept: 'image/jpeg,image/png', hidden: true, 'aria-label': 'בחירת תמונת פרופיל' });
  const button = el('button', { type: 'button', class: 'btn secondary sm', onclick: () => input.click() }, icon('upload'), 'העלאת תמונה');
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (!file) return;
    button.disabled = true;
    message.className = 'bsm';
    message.textContent = 'מעלה…';
    try {
      person.photo_path = await uploadMyPhoto(me.id, file);
      draw();
      message.textContent = 'התמונה עודכנה.';
    } catch {
      message.className = 'bsm err';
      message.textContent = 'לא הצלחנו להעלות את התמונה. נסו תמונה אחרת.';
    }
    button.disabled = false;
    input.value = '';
  });
  withStoredPhotos([person]).then(draw, draw);
  draw();
  const verified = (ok, yes, no) => (ok ? statusChip('ok', 'shield', yes) : statusChip('none', 'minus', no));
  return el('section', { class: 'card' },
    el('div', { class: 'photo-btn' }, holder,
      el('div', { class: 'grow' }, el('h2', { class: 't3' }, me.full_name), el('div', { class: 'bsm mut' }, `חוג ${activityName}`))),
    el('div', { class: 'chips' },
      verified(me.can_drive, 'מורשה להסיע', 'לא מורשה להסיע'),
      verified(me.license_status === 'verified', 'רישיון מאומת', 'רישיון לא מאומת'),
      verified(me.insurance_status === 'verified', 'ביטוח מאומת', 'ביטוח לא מאומת'),
      verified(me.background_status === 'verified', 'בדיקת רקע מאומתת', 'בדיקת רקע לא מאומתת')),
    el('p', { class: 'cap mut' }, me.verified_at ? `אימות אחרון: ${fullDate(me.verified_at)}` : 'אימות אחרון: עוד לא בוצע'),
    el('div', {}, button, input),
    el('p', { class: 'cap mut' }, 'אפשר להעלות תמונת דמה בלבד. מומלץ לא להעלות תמונה אמיתית.'), message);
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const activity = lists.activityName[me.activity_id] ?? me.activity_id;
  let phone = null;
  try { phone = await loadPhone(); } catch { /* the card says it could not load */ }
  let addresses = {};
  try { addresses = await loadAddresses(); } catch { /* the cards say no address */ }
  const content = renderShell({
    name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua', title: 'הפרופיל שלי',
    subtitle: `חוג ${activity}`, me, nav: 'profile', signOutButton: true,
    back: { href: 'home.html', label: 'חזרה לבית' },
  });
  const saved = takeSavedNotice();
  const identity = identityCard(me, activity);
  const kids = el('div', { class: 'stack' }, el('h2', { class: 'sec-t' }, distinctChildren(me.children).length > 1 ? 'הילדים והחוגים שלהם' : 'הילד והחוגים שלו'),
    ...(me.children.length ? childCards(me.children, lists, addresses) : [el('section', { class: 'card' }, el('p', { class: 'mut' }, 'אין ילד משויך'))]));
  const history = el('div', {});
  const view = () => content.replaceChildren(...[saved, identity, contactCard(phone, edit), kids, history].filter(Boolean));
  const edit = () => content.replaceChildren(identity, editCard(me, phone, lists.activityName, view, addresses));
  view();
  if (me.can_drive) {
    try {
      history.append(await historySection(me, lists));
    } catch {
      history.append(el('p', { class: 'err', role: 'alert' }, 'לא הצלחנו לטעון את היסטוריית ההסעות.'));
    }
  }
} catch {
  showLoadError();
}
