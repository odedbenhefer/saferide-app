// A card whose details fold away under its head, with a small arrow at the end of the head (as the activity cards of the home screen).
// The head (an .act-top row) and the lines in "peek" stay when the card is folded; "hint" shows only while it is folded.
// Open or folded is kept in memory per card, so a redraw of the list keeps what the user chose; a reload returns to open.
import { el, icon } from './dom.js';

const opened = new Map();

export function foldable(key, { top, peek = [], hint = null, body }) {
  const id = `fold-${String(key).replace(/[^a-z0-9]/gi, '-')}`;
  const isOpen = () => opened.get(key) ?? true;
  const bodyNode = el('div', { class: 'fold-body', id }, ...body);
  const chevron = icon('chevron', 22);
  const toggle = el('button', { type: 'button', class: 'chev fold-btn', 'aria-controls': id }, chevron);
  const apply = () => {
    const open = isOpen();
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'קיפול הכרטיס' : 'פתיחת הכרטיס');
    bodyNode.hidden = !open;
    if (hint) hint.hidden = open;
    chevron.classList.toggle('up', open);
  };
  const flip = () => { opened.set(key, !isOpen()); apply(); };
  toggle.addEventListener('click', (event) => { event.stopPropagation(); flip(); });
  top.append(toggle);
  top.classList.add('fold-top');
  top.addEventListener('click', (event) => { if (!event.target.closest('a, button')) flip(); });
  apply();
  return el('section', { class: 'card ridecard' }, top, ...peek, hint, bodyNode);
}
