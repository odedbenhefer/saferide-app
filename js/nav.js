// The bottom bar and the "+" sheet. Parents: home, ride management, notifications. The manager: overview, rides, messages.
import { el, icon } from './dom.js';

const PARENT_ITEMS = [
  { id: 'home', label: 'בית', href: 'home.html', icon: 'home' },
  { id: 'rides', label: 'ניהול הסעות', href: 'my-ride.html', icon: 'car' },
  { id: 'notifs', label: 'התראות', href: 'notifs.html', icon: 'bell' },
];
const ADMIN_ITEMS = [
  { id: 'overview', label: 'סקירה', href: 'admin.html', icon: 'overview' },
  { id: 'rides', label: 'ניהול הסעות', href: 'admin-rides.html', icon: 'car' },
  { id: 'msgs', label: 'הודעות', href: 'admin-msgs.html', icon: 'chat' },
];

// The plus sheet, as in the prototype: "what would you like to add", an option card each, and a cancel button.
function sheetOptions(me) {
  const opt = (tag, props, name, title, sub) => el(tag, { class: 'opt', ...props }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(name, 26)),
    el('span', { class: 'grow' }, el('span', { class: 'bs' }, title), el('span', { class: 'cap mut' }, sub)));
  const message = (href) => opt('a', { href }, 'edit', 'כתיבת הודעה', 'פרסום הודעה בלוח ההודעות השיתופי');
  if (me.role === 'admin') return [message('admin-msgs.html?focus=1')];
  const ride = me.can_drive
    ? opt('a', { href: 'new-ride.html' }, 'car', 'פתיחת הסעה', 'ספרו לרידי מתי ולאן נוסעים')
    : opt('div', { class: 'opt off', 'aria-disabled': 'true' }, 'car', 'פתיחת הסעה', 'עוד לא מורשים להסיע');
  return [message('notifs.html?tab=talk&focus=1'), ride];
}

function addSheet(me) {
  const close = () => { sheet.hidden = true; fab.focus(); };
  const sheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === sheet) close(); } },
    el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'הוספה' },
      el('h2', { class: 't2' }, 'מה תרצו להוסיף?'),
      el('div', { class: 'opts' }, ...sheetOptions(me)),
      el('button', { type: 'button', class: 'btn secondary block', onclick: close }, 'ביטול')));
  const fab = el('button', { type: 'button', class: 'fab', 'aria-label': 'הוספה', 'aria-haspopup': 'dialog',
    onclick: () => { sheet.hidden = false; sheet.querySelector('a.opt, .btn').focus(); } }, icon('plus', 28));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !sheet.hidden) close(); });
  return [fab, sheet];
}

export function mountNav(active, me) {
  const items = me.role === 'admin' ? ADMIN_ITEMS : PARENT_ITEMS;
  const [fab, sheet] = addSheet(me);
  const bar = el('nav', { class: 'bnav', 'aria-label': 'ניווט ראשי' },
    el('div', { class: 'bnav-in' }, items.map((item) => el('a', { class: 'bnav-item', href: item.href, 'aria-current': item.id === active ? 'page' : false },
      el('span', { class: 'bnav-ic' }, icon(item.icon, 26)), el('span', { class: 'bnav-lb' }, item.label)))), fab);
  document.querySelector('.app').append(bar, sheet);
  document.querySelector('.app').classList.add('has-nav');
}
