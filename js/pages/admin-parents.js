// The activity manager sets who may drive and the manual verification statuses.
import { client } from '../supabase.js';
import { requireSession, PARENT_COLUMNS } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, statusChip } from '../dom.js';
import { todayInJerusalem } from '../../shared/dates.js';

const hebrewDate = (iso) => (iso ? `אימות אחרון: ${iso.split('-').reverse().join('.')}` : 'עוד לא אומת');
const verifiedChip = (at) => (at ? statusChip('verified', 'shield', 'מאומת על ידי החוג') : statusChip('wait', 'clock', 'ממתין לאימות'));
const status = (checked) => (checked ? 'verified' : 'not_verified');

function parentRow(parent) {
  const box = (name, label, checked, disabled) => el('label', { class: 'check' },
    el('input', { type: 'checkbox', name, checked, disabled }), label);
  const hasChild = parent.children.length > 0;
  const date = el('div', { class: 'cap mut' }, hebrewDate(parent.verified_at));
  const note = el('span', { role: 'status' });
  const stateChip = el('div', {}, verifiedChip(parent.verified_at));
  const save = el('button', { type: 'submit', class: 'btn primary sm' }, 'שמירה');
  const form = el('form', { class: 'card prow', 'aria-label': parent.full_name },
    el('div', { class: 'row' },
      el('span', { class: 'av aqua', 'aria-hidden': 'true' }, parent.full_name.charAt(0)),
      el('div', { class: 'grow' },
        el('div', { class: 't3' }, parent.full_name),
        el('div', { class: 'bsm mut' }, [...new Set(parent.children.map((c) => c.name))].join(', ') || 'אין ילד משויך'),
        date),
      stateChip),
    el('div', { class: 'checks' },
      // every driving parent has a child in the activity, so the box is closed without one
      box('can_drive', 'מורשה להסיע', parent.can_drive, !hasChild && !parent.can_drive),
      box('license', 'רישיון נהיגה', parent.license_status === 'verified'),
      box('insurance', 'ביטוח', parent.insurance_status === 'verified'),
      box('background', 'בדיקת רקע', parent.background_status === 'verified')),
    el('div', { class: 'save' }, note, save));

  form.addEventListener('change', () => { note.textContent = ''; });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fields = form.elements;
    const today = todayInJerusalem();
    save.disabled = true;
    note.className = '';
    note.textContent = 'שומרים…';
    let saved = false;
    try {
      const { data, error } = await client.from('parents').update({
        can_drive: fields.can_drive.checked,
        license_status: status(fields.license.checked),
        insurance_status: status(fields.insurance.checked),
        background_status: status(fields.background.checked),
        verified_at: today,
      }).eq('id', parent.id).select('id');
      saved = !error && data.length === 1;
    } catch { /* reported below */ }
    save.disabled = false;
    note.className = saved ? 'done' : 'err';
    note.textContent = saved ? 'נשמר' : 'השמירה לא הצליחה';
    if (saved) { date.textContent = hebrewDate(today); stateChip.replaceChildren(verifiedChip(today)); }
  });
  return form;
}

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const { data, error } = await client.from('parents').select(PARENT_COLUMNS)
    .eq('role', 'parent').eq('activity_id', me.activity_id).order('full_name');
  if (error) throw error;
  const waiting = data.filter((parent) => parent.verified_at === null);
  const list = (rows, empty) => el('div', { class: 'stack' }, ...(rows.length ? rows.map(parentRow) : [el('p', { class: 'mut' }, empty)]));
  const content = renderShell({
    name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'אימות הורים', me, nav: 'overview',
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id} · ${data.length} הורים`,
    back: { href: 'admin.html', label: 'חזרה לסקירה' },
  });
  content.append(tabs([
    { id: 'all', label: 'הכל', render: () => list(data, 'אין עדיין הורים בחוג') },
    { id: 'waiting', label: 'ממתינים לאימות', badge: waiting.length, render: () => list(waiting, 'אין הורים שממתינים לאימות') },
  ], new URLSearchParams(location.search).get('tab') === 'waiting' ? 'waiting' : 'all').node);
} catch {
  showLoadError();
}
