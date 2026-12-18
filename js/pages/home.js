// Parent home, for now the profile: activity, children and verification.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, chip } from '../dom.js';

function childCards(children, { activityName, areaName }) {
  const byName = new Map();
  for (const child of children) byName.set(child.name, [...(byName.get(child.name) ?? []), child]);
  return [...byName].map(([name, entries]) => el('div', { class: 'row' },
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
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id}`,
  });
  content.append(
    ...(me.can_drive ? [el('a', { class: 'btn primary block', href: 'new-ride.html' }, 'פתיחת הסעה')] : []),
    el('section', { class: 'card' }, el('h2', { class: 't3' }, 'הילד שלי'),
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
