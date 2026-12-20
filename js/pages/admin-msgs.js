// The manager's messages: writes to the shared board in the manager's name.
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el } from '../dom.js';
import { createBoard } from '../talk.js';
import { markBoardRead } from '../alerts.js';

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const board = createBoard({ me, lists });
  const content = renderShell({ name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'הודעות', me, nav: 'msgs' });
  content.append(el('p', { class: 'bsm mut' }, 'ההודעה תופיע בלוח ההודעות השיתופי של ההורים, בשם מנהל החוג.'), board.node);
  markBoardRead(me); // the board is open: its messages are read
  if (new URLSearchParams(location.search).get('focus') === '1') board.focus();
} catch {
  showLoadError();
}
