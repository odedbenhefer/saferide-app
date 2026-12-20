// The manager's overview: what needs attention and the counts. Each strip opens its list.
import { client } from '../supabase.js';
import { requireSession, PARENT_COLUMNS } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, statusChip } from '../dom.js';
import { todayInJerusalem } from '../../shared/dates.js';

// A strip of the overview, as in the prototype: icon square, label (with a line under it), the count, and a chevron when it opens a list.
function strip(label, count, href, { iconName, sub, urgent } = {}) {
  const body = [el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(iconName, 26)),
    el('span', { class: 'strip-l' }, label, sub ? el('span', { class: 'cap mut', style: 'display:block' }, sub) : null),
    count === null ? null : el('span', { class: 'strip-n' }, String(count))];
  return href ? el('a', { class: `strip${urgent ? ' urgent' : ''}`, href }, ...body, el('span', { class: 'chev' }, icon('goback', 20)))
    : el('div', { class: 'strip' }, ...body);
}

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const [parents, rides] = await Promise.all([
    client.from('parents').select(PARENT_COLUMNS).eq('role', 'parent').eq('activity_id', me.activity_id),
    client.from('rides').select('id').eq('activity_id', me.activity_id).gte('ride_date', todayInJerusalem()).in('status', ['open', 'full']),
  ]);
  if (parents.error || rides.error) throw parents.error ?? rides.error;
  const waiting = parents.data.filter((p) => p.verified_at === null).length;
  const childCount = new Set(parents.data.flatMap((p) => p.children.map((c) => c.id))).size;
  const content = renderShell({ name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'סקירה', me, nav: 'overview',
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id}` });
  content.append(
    waiting ? strip('דורש טיפול', null, 'admin-parents.html?tab=waiting', { iconName: 'clock', sub: `${waiting} הורים ממתינים לאימות`, urgent: true })
      : statusChip('ok', 'check', 'אין מה לטפל בו עכשיו'),
    strip('הורים', parents.data.length, 'admin-parents.html', { iconName: 'users' }),
    strip('ילדים', childCount, null, { iconName: 'user' }),
    strip('הסעות קרובות', rides.data.length, 'admin-rides.html', { iconName: 'car' }));
} catch {
  showLoadError();
}
