// Ride management: the rides I drive (with the requests that wait for me), and the cards of rides I can join.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, shortDate } from '../dom.js';
import { fetchOpenRides, buildCards } from '../matching.js';
import { fetchRequests, fetchOwnChildRides, fetchDriverRequests, fetchPeople } from '../requests.js';
import { renderCardList } from '../cards.js';
import { driverRideCard, waitingFor } from '../driver.js';
import { announce } from '../alerts.js';
import { distinctChildren, selectedChild, visibleEntries } from '../children.js';
import { weekIndex, weekStart, addDays, todayInJerusalem } from '../../shared/dates.js';

const MY_COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,driver_id,driver_child_id,seats_total,seats_free,status';

async function fetchMyRides(me, now) {
  const { data, error } = await client.from('rides').select(MY_COLUMNS).eq('driver_id', me.id)
    .gte('ride_date', weekStart(todayInJerusalem(now))).order('ride_date').order('ride_time');
  if (error) throw error;
  return data;
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const start = new Date();
  const [open, requests, own] = await Promise.all([
    me.children.length ? fetchOpenRides(client, me, me.children, start) : [],
    fetchRequests(client, me.children),
    fetchOwnChildRides(client, me, me.children, start),
  ]);
  let mine = [];
  let driverRequests = [];
  let people = { child: {}, parent: {} };
  const loadDriver = async () => {
    if (!me.can_drive) return;
    const names = fetchPeople(client); // asked at the same time as the rides
    mine = await fetchMyRides(me, new Date());
    [driverRequests, people] = await Promise.all([fetchDriverRequests(client, mine.map((r) => r.id)), names]);
  };
  await loadDriver();
  let weeks = 8;
  let current = me.can_drive ? 'mine' : 'join';
  let notice = null; // { ok, message } shown after a decision

  // after a decision: show the answer, and load the rides again (also after a 409, so the screen shows the truth)
  const onResult = async ({ ok, message, reload = true }) => {
    setTimeout(announce, 600); // the dot on the bottom bar counts again after a decision
    notice = { ok, message };
    if (ok || reload) {
      try { await loadDriver(); } catch { /* the old data stays on screen */ }
    }
    draw();
  };

  const myRidesView = (ctx) => {
    if (!me.can_drive) {
      return el('section', { class: 'card' }, el('p', {}, 'אין הסעות שאתם מסיעים.'),
        el('p', { class: 'mut' }, 'פתיחת הסעה זמינה להורים שמנהל החוג אישר להסיע.'),
        el('button', { type: 'button', class: 'btn secondary block', onclick: () => view.show('join') }, 'להצטרף להסעה'));
    }
    const kid = selectedChild();
    const alive = mine.filter((ride) => ride.status !== 'cancelled');
    const shown = kid === 'all' ? alive : alive.filter((ride) => me.children.filter((c) => c.name === kid)
      .some((c) => c.activity_id === ride.activity_id || c.id === ride.driver_child_id));
    const thisWeek = shown.filter((r) => weekIndex(r.ride_date, ctx.now) <= 0);
    const later = shown.filter((r) => weekIndex(r.ride_date, ctx.now) >= 1);
    const card = (r) => driverRideCard(r, { lists, me, requests: driverRequests, people, onResult });
    // as in the prototype: one list, the week first, then a heading per later week
    const parts = [];
    if (thisWeek.length) parts.push(el('section', { class: 'wk' }, el('h2', { class: 'sec-t' }, 'השבוע'), el('div', { class: 'stack' }, thisWeek.map(card))));
    const groups = new Map();
    for (const ride of later) groups.set(weekIndex(ride.ride_date, ctx.now), [...(groups.get(weekIndex(ride.ride_date, ctx.now)) ?? []), ride]);
    for (const [index, list] of groups) {
      const from = addDays(weekStart(todayInJerusalem(ctx.now)), index * 7);
      const range = `${shortDate(from)} עד ${shortDate(addDays(from, 6))}`;
      const named = index === 1 ? 'שבוע הבא' : index === 2 ? 'בעוד שבועיים' : '';
      parts.push(el('section', { class: 'wk' }, el('h2', { class: 'sec-t' }, named || range, named ? el('span', { class: 'cap mut' }, range) : null), el('div', { class: 'stack' }, list.map(card))));
    }
    return parts.length ? el('div', { class: 'stack' }, parts) : el('p', { class: 'mut empty-msg' }, 'אין הסעות. אפשר לפתוח הסעה חדשה בכפתור הפלוס.');
  };

  let view;
  const draw = () => {
    const now = new Date();
    const cards = buildCards({ children: visibleEntries(me.children), activities: lists.activities, rides: open, requests, own, meId: me.id, weeks, now });
    const ctx = { now };
    view = tabs([
      { id: 'mine', label: 'הסעות שלי', badge: mine.reduce((n, r) => n + waitingFor(driverRequests, r).length, 0), render: () => myRidesView(ctx) },
      { id: 'join', label: 'להצטרף להסעה', badge: cards.filter((c) => c.state === 'join').length,
        render: () => me.children.length ? renderCardList(cards, { lists, me, now, showChild: distinctChildren(me.children).length >= 2 && selectedChild() === 'all' },
          { empty: 'אין חוגים להצטרפות כרגע. כשתיפתח הסעה שמתאימה, היא תופיע כאן.', more: () => { weeks += 4; draw(); } })
          : el('p', { class: 'mut' }, 'אין ילד משויך לחשבון. מנהל החוג משייך ילדים להורים.') },
    ], current, (id) => { current = id; });
    content.replaceChildren(...(notice ? [el('p', { class: `notice ${notice.ok ? 'ok' : 'err'}`, role: 'status' }, notice.message)] : []), view.node);
  };

  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'ניהול הסעות', me, nav: 'rides', onFilter: () => { notice = null; draw(); } });
  draw();
} catch {
  showLoadError();
}
