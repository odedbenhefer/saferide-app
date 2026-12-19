// The manager's overview: what needs attention and the counts. Each strip opens its list.
import { client } from '../supabase.js';
import { requireSession, PARENT_COLUMNS } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon } from '../dom.js';
import { todayInJerusalem } from '../../shared/dates.js';

function strip(label, count, href, urgent) {
  const body = [el('span', { class: 'strip-n' }, String(count)), el('span', { class: 'strip-l' }, label)];
  return href ? el('a', { class: `strip${urgent ? ' urgent' : ''}`, href }, ...body, el('span', { class: 'chev' }, icon('back', 20)))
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
    waiting ? el('a', { class: 'strip urgent', href: 'admin-parents.html?tab=waiting' },
      el('span', { class: 'strip-n' }, String(waiting)), el('span', { class: 'strip-l' }, 'הורים ממתינים לאימות'),
      el('span', { class: 'chev' }, icon('back', 20))) : el('p', { class: 'chip ok' }, '✓ אין מה לטפל בו עכשיו'),
    strip('הורים', parents.data.length, 'admin-parents.html'),
    strip('ילדים', childCount, null),
    strip('הסעות קרובות', rides.data.length, 'admin-rides.html'));
} catch {
  showLoadError();
}
