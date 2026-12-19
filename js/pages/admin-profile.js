// The manager's profile: who is signed in, the way to the parents list, and sign-out.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el } from '../dom.js';

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const content = renderShell({ name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'הפרופיל שלי',
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id}`, me, nav: 'profile', signOutButton: true,
    back: { href: 'admin.html', label: 'חזרה לסקירה' } });
  content.append(el('section', { class: 'card' }, el('h2', { class: 't3' }, 'ניהול'),
    el('a', { class: 'btn secondary block', href: 'admin-parents.html' }, 'אימות הורים')));
} catch {
  showLoadError();
}
