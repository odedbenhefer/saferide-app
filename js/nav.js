// The bottom bar of the parent's screens and the "+" sheet.
import { el, icon } from './dom.js';

const ITEMS = [
  { id: 'home', label: 'בית', href: 'home.html', icon: 'home' },
  { id: 'rides', label: 'ניהול הסעות', href: 'my-ride.html', icon: 'car' },
  { id: 'notifs', label: 'התראות', href: 'notifs.html', icon: 'bell' },
];

function addSheet(me) {
  const close = () => { sheet.hidden = true; fab.focus(); };
  const rideOption = me.can_drive
    ? el('a', { class: 'menu-item', href: 'new-ride.html' }, el('span', { class: 'menu-ic' }, icon('car')), 'פתיחת הסעה')
    : el('div', { class: 'menu-item off', 'aria-disabled': 'true' }, el('span', { class: 'menu-ic' }, icon('car')),
      el('span', {}, 'פתיחת הסעה', el('span', { class: 'cap mut', style: 'display:block' }, 'עוד לא מורשים להסיע')));
  const sheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === sheet) close(); } },
    el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'הוספה' },
      el('div', { class: 'menu-hd' }, el('h2', { class: 't3' }, 'הוספה'),
        el('button', { type: 'button', class: 'icon-btn', 'aria-label': 'סגירה', onclick: close }, icon('close'))),
      rideOption));
  const fab = el('button', { type: 'button', class: 'fab', 'aria-label': 'הוספה', 'aria-haspopup': 'dialog',
    onclick: () => { sheet.hidden = false; sheet.querySelector('.menu-item, .icon-btn').focus(); } }, icon('plus', 28));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !sheet.hidden) close(); });
  return [fab, sheet];
}

export function mountNav(active, me) {
  const bar = el('nav', { class: 'bnav', 'aria-label': 'ניווט ראשי' },
    ITEMS.map((item) => el('a', { class: 'bnav-item', href: item.href, 'aria-current': item.id === active ? 'page' : false },
      el('span', { class: 'bnav-ic' }, icon(item.icon, 26)), el('span', { class: 'bnav-lb' }, item.label))));
  document.querySelector('.app').append(bar, ...addSheet(me));
  document.querySelector('.app').classList.add('has-nav');
}
