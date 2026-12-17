// The child's screen. The full schedule arrives in a later milestone.
import { requireSession } from '../auth.js';
import { renderShell, showLoadError } from '../shell.js';
import { el } from '../dom.js';

try {
  const me = await requireSession('child');
  const content = renderShell({ name: me.full_name, role: 'החשבון שלי', tone: 'blush', title: `שלום, ${me.full_name}` });
  content.append(el('section', { class: 'card' }, el('p', {}, 'בקרוב תראו כאן מי לוקח אתכם לחוג ומי מחזיר.')));
} catch {
  showLoadError();
}
