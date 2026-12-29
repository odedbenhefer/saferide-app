// The three items of the bottom bar (parents, and the manager) and the links built from them. Shared by the bar itself and by the early bar of the loading screen.
import { el, icon } from './dom.js';

export const PARENT_ITEMS = [
  { id: 'home', label: 'בית', href: 'home.html', icon: 'home' },
  { id: 'rides', label: 'ניהול הסעות', href: 'my-ride.html', icon: 'car' },
  { id: 'notifs', label: 'התראות', href: 'notifs.html', icon: 'bell' },
];
export const ADMIN_ITEMS = [
  { id: 'overview', label: 'סקירה', href: 'admin.html', icon: 'overview' },
  { id: 'rides', label: 'ניהול הסעות', href: 'admin-rides.html', icon: 'car' },
  { id: 'msgs', label: 'הודעות', href: 'admin-msgs.html', icon: 'chat' },
];

export const navLinks = (items, active) => items.map((item) => el('a', { class: 'bnav-item', href: item.href, 'aria-current': item.id === active ? 'page' : false },
  el('span', { class: 'bnav-ic' }, icon(item.icon, 26)), el('span', { class: 'bnav-lb' }, item.label)));
