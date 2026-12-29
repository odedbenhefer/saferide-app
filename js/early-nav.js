// While the loading screen shows, the bottom bar and the "+" button are already there, so the screen does not look empty.
// The page it belongs to is known from its file name; the real bar replaces this one (same place, same look) when the page is ready.
import { el, icon } from './dom.js';
import { PARENT_ITEMS, ADMIN_ITEMS, navLinks } from './nav-items.js';

const ACTIVE = {
  'home.html': 'home', 'request.html': 'home', 'my-ride.html': 'rides', 'new-ride.html': 'rides', 'open-ride.html': 'rides', 'trip.html': 'rides', 'notifs.html': 'notifs',
  'admin.html': 'overview', 'admin-parents.html': 'overview', 'admin-rides.html': 'rides', 'admin-msgs.html': 'msgs',
};

export function showEarlyNav(role) {
  if ((role !== 'parent' && role !== 'admin') || document.querySelector('.bnav-early')) return;
  const file = location.pathname.split('/').pop() || 'index.html';
  const links = navLinks(role === 'admin' ? ADMIN_ITEMS : PARENT_ITEMS, ACTIVE[file]);
  // the numbers on the bell and on ride management that the last page showed
  try {
    const last = JSON.parse(sessionStorage.getItem('saferide.badge') ?? 'null');
    const put = (link, count, extra = '') => {
      if (!link || !count) return;
      link.querySelector('.bnav-ic').append(el('span', { class: `bnav-badge${extra}`, 'aria-hidden': 'true' }, count > 9 ? '9+' : String(count)));
    };
    put(links[2], last?.total);
    if (role === 'parent') put(links[1], last?.week, ' wait');
  } catch { /* no numbers */ }
  const fab = el('span', { class: 'fab', 'aria-hidden': 'true' }, icon('plus', 28));
  document.body.append(el('nav', { class: 'bnav bnav-early', 'aria-label': 'ניווט ראשי' }, el('div', { class: 'bnav-in' }, links), fab));
}
