// Notifications. Nothing creates them yet: approvals and cancellations arrive in M5 and M6.
import { requireSession } from '../auth.js';
import { renderShell, showLoadError } from '../shell.js';
import { el } from '../dom.js';

try {
  const me = await requireSession('parent');
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'התראות', me, nav: 'notifs' });
  content.append(el('section', { class: 'card' }, el('p', { class: 'mut' }, 'אין התראות חדשות. כשבקשת הצטרפות תאושר או הסעה תשתנה, זה יופיע כאן.')));
} catch {
  showLoadError();
}
