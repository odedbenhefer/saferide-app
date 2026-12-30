// The bottom bar and the "+" sheet. Parents: home, ride management, notifications. The manager: overview, rides, messages.
import { el, icon } from './dom.js';
import { countNew, CHANGED, bell, BELL_SET } from './alerts.js';
import { manageList } from './manage.js';
import { client } from './supabase.js';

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

// The plus sheet: "what would you like to do". Open a ride and write a message, then (after a thin line) cancel a ride and take a child out of a ride.
function sheetOptions(me, openPanel) {
  const opt = (tag, props, name, title, sub) => el(tag, { class: 'opt', ...props }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(name, 26)),
    el('span', { class: 'grow' }, el('span', { class: 'bs' }, title), el('span', { class: 'cap mut' }, sub)));
  // each choice has its own soft colour; a choice that is not available stays grey
  const tone = (node, name) => { if (!node.classList.contains('off')) node.classList.add(name); return node; };
  const message = (href) => tone(opt('a', { href }, 'edit', 'כתיבת הודעה', 'פרסום הודעה בלוח ההודעות השיתופי'), 'tone-msg');
  if (me.role === 'admin') return [message('admin-msgs.html?focus=1')];
  const ride = me.can_drive
    ? opt('a', { href: 'open-ride.html' }, 'car', 'פתיחת הסעה', 'מילוי פרטי ההסעה: חוג, יום, שעה ואזור')
    : opt('div', { class: 'opt off', 'aria-disabled': 'true' }, 'car', 'פתיחת הסעה', 'עוד לא מורשים להסיע');
  const cancel = me.can_drive
    ? opt('button', { type: 'button', onclick: () => openPanel('cancel') }, 'x', 'ביטול הסעה', 'בחירה מההסעות שפתחתי')
    : opt('div', { class: 'opt off', 'aria-disabled': 'true' }, 'x', 'ביטול הסעה', 'אין הסעות שאתם מסיעים');
  const leave = (me.children ?? []).length
    ? opt('button', { type: 'button', onclick: () => openPanel('leave') }, 'users', 'הוצאת ילד מהסעה', 'בחירה מההסעות שהילד שלי רשום אליהן')
    : opt('div', { class: 'opt off', 'aria-disabled': 'true' }, 'users', 'הוצאת ילד מהסעה', 'אין ילד משויך לחשבון');
  return [tone(ride, 'tone-ride'), message('notifs.html?tab=talk&focus=1'), el('hr', { class: 'opt-sep' }), tone(cancel, 'tone-cancel'), tone(leave, 'tone-leave')];
}

function addSheet(me) {
  let changed = false; // something was cancelled: the screen behind the sheet loads again when the sheet closes
  const close = () => {
    sheet.hidden = true;
    if (changed) { location.reload(); return; }
    fab.focus();
  };
  const x = (label = 'סגירה') => el('button', { type: 'button', class: 'menu-x', 'aria-label': label, onclick: close }, icon('x', 22));
  const menu = el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'הוספה' });
  const showMain = () => {
    menu.replaceChildren(
      el('div', { class: 'menu-hd' }, el('h2', { class: 't2' }, 'מה תרצו לעשות?'), x()),
      el('div', { class: 'opts' }, ...sheetOptions(me, showPanel)));
  };
  const showPanel = (kind) => {
    const title = kind === 'cancel' ? 'ביטול הסעה' : 'הוצאת ילד מהסעה';
    const hint = kind === 'cancel' ? 'אלה ההסעות שפתחתם. בחרו את ההסעה לביטול.' : 'אלה ההסעות שהילד שלכם רשום אליהן. בחרו את ההסעה להוצאה.';
    menu.replaceChildren(
      el('div', { class: 'menu-hd' },
        el('h2', { class: 't2' }, title),
        x()),
      el('p', { class: 'bsm mut' }, hint),
      manageList(kind, me, { onChange: () => { changed = true; } }));
  };
  const sheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === sheet) close(); } }, menu);
  const fab = el('button', { type: 'button', class: 'fab', 'aria-label': 'הוספה', 'aria-haspopup': 'dialog',
    onclick: () => { showMain(); sheet.hidden = false; sheet.querySelector('.opt:not(.off)')?.focus(); } }, icon('plus', 28));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !sheet.hidden) close(); });
  return [fab, sheet];
}

// The badge on the bell (the manager: on messages): how many things are new. The last number shows at once, the real one arrives a moment later.
function addBadge(me, item, link, waitingLink = null) {
  const badge = el('span', { class: 'bnav-badge', hidden: true, 'aria-hidden': 'true' });
  link.querySelector('.bnav-ic').append(badge);
  // the yellow circle on ride management: requests that wait for this driver's approval this week
  const dot = el('span', { class: 'bnav-badge wait', hidden: true, 'aria-hidden': 'true' });
  waitingLink?.querySelector('.bnav-ic').append(dot);
  let detail = '';
  const showWaiting = (count) => {
    dot.hidden = !count;
    dot.textContent = count > 9 ? '9+' : String(count);
    if (count) waitingLink.setAttribute('aria-label', `ניהול הסעות, ${count === 1 ? 'דבר אחד ממתין' : `${count} דברים ממתינים`} לאישור השבוע${detail}`); else waitingLink?.removeAttribute('aria-label');
  };
  const cache = 'saferide.badge';
  const show = (total) => {
    badge.hidden = !total;
    badge.textContent = total > 9 ? '9+' : String(total);
    if (total) link.setAttribute('aria-label', `${item.label}, ${total} חדשות`); else link.removeAttribute('aria-label');
  };
  try {
    const last = JSON.parse(sessionStorage.getItem(cache) ?? 'null');
    if (last?.uid === me.id) { show(last.total); if (waitingLink) showWaiting(last.week ?? 0); }
  } catch { /* no cached number */ }
  const refresh = async () => {
    try {
      const { total, week, weekAsDriver, weekForChildren } = await countNew(me);
      detail = `: ${weekAsDriver} אצלך כמסיע, ${weekForChildren} אצל מסיעים אחרים`;
      if (!bell.locked) show(total);
      if (waitingLink) showWaiting(week);
      sessionStorage.setItem(cache, JSON.stringify({ uid: me.id, total: bell.locked ? (JSON.parse(sessionStorage.getItem(cache) ?? '{}').total ?? total) : total, week }));
    } catch { /* the badge keeps what it shows */ }
  };
  refresh();
  window.addEventListener(CHANGED, refresh);
  window.addEventListener(BELL_SET, (event) => show(event.detail));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
}

// The way back to an open trip. js/pages/trip.js writes this key when the trip screen opens and removes it when the trip is over (the same device, like the "trip started" mark of the card).
const TRIP_ACTIVE = 'saferide.trip.active';

// A round button above the bottom bar, on the side opposite the "+": shown on every screen with the bar while a trip that started today is not over.
async function addTripFab(me, bar) {
  if (me.role === 'admin' || location.pathname.endsWith('trip.html')) return;
  let active = null;
  try { active = JSON.parse(localStorage.getItem(TRIP_ACTIVE) ?? 'null'); } catch { /* nothing stored */ }
  if (!active?.id) return;
  const forget = () => { try { localStorage.removeItem(TRIP_ACTIVE); } catch { /* private mode */ } };
  // the Jerusalem date, as in shared/dates.js (not imported: this file must not depend on a newer copy of another file)
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  if (active.date !== today) { forget(); return; }
  if (client) {
    try {
      // a ride that was completed or cancelled since (on the card, by the manager) has no open trip
      const { data, error } = await client.from('rides').select('status').eq('id', active.id).maybeSingle();
      if (!error && (!data || (data.status !== 'open' && data.status !== 'full'))) { forget(); return; }
    } catch { /* cannot tell now: the button stays, the trip screen says if there is a problem */ }
  }
  bar.append(el('a', { class: 'trip-fab', href: `trip.html?ride=${encodeURIComponent(active.id)}`, 'aria-label': 'חזרה לנסיעה הפתוחה' },
    icon('car-side', 26), el('span', { class: 'trip-fab-dot', 'aria-hidden': 'true' })));
  document.querySelector('.app')?.classList.add('has-trip-fab');
}

export function mountNav(active, me) {
  const items = me.role === 'admin' ? ADMIN_ITEMS : PARENT_ITEMS;
  const [fab, sheet] = addSheet(me);
  const links = items.map((item) => el('a', { class: 'bnav-item', href: item.href, 'aria-current': item.id === active ? 'page' : false },
    el('span', { class: 'bnav-ic' }, icon(item.icon, 26)), el('span', { class: 'bnav-lb' }, item.label)));
  const bar = el('nav', { class: 'bnav', 'aria-label': 'ניווט ראשי' }, el('div', { class: 'bnav-in' }, links), fab);
  document.querySelector('.app').append(bar, sheet);
  document.querySelector('.app').classList.add('has-nav');
  addTripFab(me, bar);
  const watched = me.role === 'admin' ? 'msgs' : 'notifs';
  const index = items.findIndex((item) => item.id === watched);
  const ridesIndex = me.role === 'admin' ? -1 : items.findIndex((item) => item.id === 'rides');
  if (index >= 0) addBadge(me, items[index], links[index], ridesIndex >= 0 ? links[ridesIndex] : null);
}
