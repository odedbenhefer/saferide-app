// The parent's profile: activity, children and verification.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, chip } from '../dom.js';
import { distinctChildren } from '../children.js';

function childCards(children, { activityName, areaName }) {
  return distinctChildren(children).map(({ name, entries }) => el('div', { class: 'row' },
    el('span', { class: 'av blush', 'aria-hidden': 'true' }, name.charAt(0)),
    el('div', {},
      el('div', { class: 't3' }, name),
      el('div', { class: 'bsm mut' }, `${entries.map((c) => activityName[c.activity_id] ?? c.activity_id).join(', ')} · ${areaName[entries[0].area_id] ?? ''}`))));
}

const line = (label, value) => el('div', { class: 'kv' }, el('span', {}, label), value);

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const content = renderShell({
    name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua', title: 'הפרופיל שלי',
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id}`, me, nav: 'profile', signOutButton: true,
    back: { href: 'home.html', label: 'חזרה לבית' },
  });
  content.append(
    el('section', { class: 'card' }, el('h2', { class: 't3' }, distinctChildren(me.children).length > 1 ? 'הילדים שלי' : 'הילד שלי'),
      me.children.length ? childCards(me.children, lists) : el('p', { class: 'mut' }, 'אין ילד משויך')),
    el('section', { class: 'card' }, el('h2', { class: 't3' }, 'אימות'),
      line('הרשאה להסיע', chip(me.can_drive, 'מורשה', 'לא מורשה')),
      line('רישיון נהיגה', chip(me.license_status === 'verified', 'מאומת', 'לא מאומת')),
      line('ביטוח', chip(me.insurance_status === 'verified', 'מאומת', 'לא מאומת')),
      line('בדיקת רקע', chip(me.background_status === 'verified', 'מאומת', 'לא מאומת')),
      line('אימות אחרון', el('span', { class: 'mut' }, me.verified_at ? me.verified_at.split('-').reverse().join('.') : 'עוד לא בוצע'))));
} catch {
  showLoadError();
}
