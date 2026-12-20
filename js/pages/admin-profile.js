// The manager's profile: the details of the signed-in manager and of the activity, the way to the parents list, and editing.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, hebrewDay } from '../dom.js';
import { ACTIVITY_ICON } from '../cards.js';
import { loadPhone, contactCard, editCard, takeSavedNotice } from '../contact.js';

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const activity = lists.activities.find((a) => a.id === me.activity_id);
  const name = lists.activityName[me.activity_id] ?? me.activity_id;
  let phone = null;
  try { phone = await loadPhone(); } catch { /* the card says it could not load */ }
  const content = renderShell({ name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'הפרופיל שלי',
    subtitle: `חוג ${name}`, me, nav: 'profile', signOutButton: true,
    back: { href: 'admin.html', label: 'חזרה לסקירה' } });
  const saved = takeSavedNotice();
  const identity = el('section', { class: 'card' },
    el('div', { class: 'photo-btn' }, el('span', { class: 'av lilac', 'aria-hidden': 'true' }, me.full_name.charAt(0)),
      el('div', { class: 'grow' }, el('h2', { class: 't3' }, me.full_name), el('div', { class: 'bsm mut' }, `מנהל חוג ${name}`))),
    activity ? el('div', { class: 'act-line' }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[activity.id] ?? 'ball', 24)),
      el('div', { class: 'grow' }, el('div', { class: 'bs' }, `חוג ${activity.name}`),
        el('div', { class: 'cap mut' }, `יום ${hebrewDay(activity.weekday)} · ${activity.start_time}–${activity.end_time}`),
        el('div', { class: 'cap mut' }, `${activity.place}, ${activity.addr}, ${activity.city}`))) : null);
  const manage = el('section', { class: 'card' }, el('h2', { class: 't3' }, 'ניהול'),
    el('a', { class: 'btn secondary block', href: 'admin-parents.html' }, 'אימות הורים'));
  const view = () => content.replaceChildren(...[saved, identity, contactCard(phone, edit), manage].filter(Boolean));
  const edit = () => content.replaceChildren(identity, editCard(me, phone, lists.activityName, view));
  view();
} catch {
  showLoadError();
}
