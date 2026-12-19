// Ride management: the rides I drive, and the cards of rides I can join.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, hebrewDay, shortDate } from '../dom.js';
import { fetchOpenRides, buildCards } from '../matching.js';
import { fetchRequests, fetchOwnChildRides } from '../requests.js';
import { renderCardList } from '../cards.js';
import { distinctChildren, selectedChild, visibleEntries } from '../children.js';
import { weekdayOf, weekIndex, weekStart, addDays, todayInJerusalem } from '../../shared/dates.js';

const MY_COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,driver_child_id,seats_total,seats_free,status';
const STATUS = { open: 'פתוחה', full: 'מלאה', cancelled: 'בוטלה', completed: 'הושלמה' };

async function fetchMyRides(me, now) {
  const { data, error } = await client.from('rides').select(MY_COLUMNS).eq('driver_id', me.id)
    .gte('ride_date', weekStart(todayInJerusalem(now))).order('ride_date').order('ride_time');
  if (error) throw error;
  return data;
}

function myRideCard(ride, { lists, me }) {
  const child = me.children.find((c) => c.id === ride.driver_child_id);
  const line = (label, value) => el('div', { class: 'kv' }, el('span', { class: 'mut' }, label), el('span', {}, value));
  return el('section', { class: 'card' },
    el('div', { class: 'row', style: 'justify-content:space-between' },
      el('h3', { class: 't3' }, `${lists.activityName[ride.activity_id]} · ${ride.direction === 'to' ? 'הלוך' : 'חזור'}`),
      el('span', { class: `chip ${ride.status === 'open' ? 'ok' : 'none'}` }, STATUS[ride.status])),
    el('p', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))} · ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
    line(ride.direction === 'to' ? 'אזור האיסוף' : 'אזור ההורדה', lists.areaName[ride.area_id] ?? ride.area_id),
    child ? line('מקום תפוס', child.name) : null,
    line('מקומות פנויים', String(ride.seats_free)));
}

function myRidesView(rides, ctx, goJoin) {
  const { me, now } = ctx;
  if (!me.can_drive) {
    return el('section', { class: 'card' }, el('p', {}, 'אין הסעות שאתם מסיעים.'),
      el('p', { class: 'mut' }, 'פתיחת הסעה זמינה להורים שמנהל החוג אישר להסיע.'),
      el('button', { type: 'button', class: 'btn secondary block', onclick: goJoin }, 'להצטרף להסעה'));
  }
  const kid = selectedChild();
  const mine = kid === 'all' ? rides : rides.filter((ride) => {
    const entries = me.children.filter((c) => c.name === kid);
    return entries.some((c) => c.activity_id === ride.activity_id || c.id === ride.driver_child_id);
  });
  if (!mine.length) return el('p', { class: 'mut empty-msg' }, 'אפשר לפתוח הסעה חדשה בכפתור הפלוס.');
  const groups = new Map();
  for (const ride of mine) groups.set(weekIndex(ride.ride_date, now), [...(groups.get(weekIndex(ride.ride_date, now)) ?? []), ride]);
  return el('div', { class: 'stack' }, [...groups].map(([index, list]) => {
    const start = addDays(weekStart(todayInJerusalem(now)), index * 7);
    const title = index <= 0 ? 'השבוע' : index === 1 ? 'שבוע הבא' : index === 2 ? 'בעוד שבועיים' : `${shortDate(start)}–${shortDate(addDays(start, 6))}`;
    return el('section', { class: 'wk' }, el('h2', { class: 'sec-t' }, title), el('div', { class: 'stack' }, list.map((r) => myRideCard(r, ctx))));
  }));
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const start = new Date();
  const [open, mine, requests, own] = await Promise.all([
    me.children.length ? fetchOpenRides(client, me, me.children, start) : [],
    me.can_drive ? fetchMyRides(me, start) : [],
    fetchRequests(client, me.children),
    fetchOwnChildRides(client, me, me.children, start),
  ]);
  let weeks = 8;
  let current = me.can_drive ? 'mine' : 'join';

  const draw = () => {
    const now = new Date();
    const cards = buildCards({ children: visibleEntries(me.children), activities: lists.activities, rides: open, requests, own, meId: me.id, weeks, now });
    const ctx = { lists, me, now, showChild: distinctChildren(me.children).length >= 2 && selectedChild() === 'all' };
    const view = tabs([
      { id: 'mine', label: 'הסעות שלי', render: () => myRidesView(mine, ctx, () => view.show('join')) },
      { id: 'join', label: 'להצטרף להסעה', badge: cards.filter((c) => c.state === 'join').length,
        render: () => me.children.length ? renderCardList(cards, ctx, { empty: 'אין חוגים להצטרפות כרגע. כשתיפתח הסעה שמתאימה, היא תופיע כאן.',
          more: () => { weeks += 4; draw(); } }) : el('p', { class: 'mut' }, 'אין ילד משויך לחשבון. מנהל החוג משייך ילדים להורים.') },
    ], current, (id) => { current = id; });
    content.replaceChildren(view.node);
  };

  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'ניהול הסעות', me, nav: 'rides', onFilter: draw });
  draw();
} catch {
  showLoadError();
}
