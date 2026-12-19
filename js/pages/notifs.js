// Notifications and the shared message board. Nothing creates notifications yet: approvals and cancellations arrive in M5 and M6.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs } from '../dom.js';
import { createBoard } from '../talk.js';

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const params = new URLSearchParams(location.search);
  const board = createBoard({ me, lists });
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'התראות', me, nav: 'notifs', onFilter: () => board.redraw() });
  const view = tabs([
    { id: 'alerts', label: 'התראות', render: () => el('section', { class: 'card' },
      el('p', { class: 'mut' }, 'אין התראות חדשות. כשבקשת הצטרפות תאושר או הסעה תשתנה, זה יופיע כאן.')) },
    { id: 'talk', label: 'לוח הודעות שיתופי', render: () => board.node },
  ], params.get('tab') === 'talk' ? 'talk' : 'alerts');
  content.append(view.node);
  if (params.get('focus') === '1' && params.get('tab') === 'talk') board.focus();
} catch {
  showLoadError();
}
