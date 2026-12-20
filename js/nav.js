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

function sheetOptions(me) {
  const option = (href, label, name) => el('a', { class: 'menu-item', href }, el('span', { class: 'menu-ic' }, icon(name)), label);
  if (me.role === 'admin') return [option('admin-msgs.html?focus=1', 'כתיבת הודעה', 'chat')];
  const ride = me.can_drive
    ? option('new-ride.html', 'פתיחת הסעה', 'car')
    : el('div', { class: 'menu-item off', 'aria-disabled': 'true' }, el('span', { class: 'menu-ic' }, icon('car')),
      el('span', {}, 'פתיחת הסעה', el('span', { class: 'cap mut', style: 'display:block' }, 'עוד לא מורשים להסיע')));
  return [ride, option('notifs.html?tab=talk&focus=1', 'כתיבת הודעה', 'chat')];
}

function addSheet(me) {
  const close = () => { sheet.hidden = true; fab.focus(); };
  const sheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === sheet) close(); } },
    el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'הוספה' },
      el('div', { class: 'menu-hd' }, el('h2', { class: 't3' }, 'הוספה'),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'סגירה', onclick: close }, icon('close'))),
      ...sheetOptions(me)));
  const fab = el('button', { type: 'button', class: 'fab', 'aria-label': 'הוספה', 'aria-haspopup': 'dialog',
    onclick: () => { sheet.hidden = false; sheet.querySelector('.menu-item, .icon-btn').focus(); } }, icon('plus', 28));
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
