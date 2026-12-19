// Ride management for the manager: every ride of the activity, this week and later. View only.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, hebrewDay, shortDate } from '../dom.js';
import { weekdayOf, weekIndex, weekStart, todayInJerusalem } from '../../shared/dates.js';

const COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,seats_total,seats_free,status,driver:parents!driver_id(id,full_name)';
const STATUS = { open: 'פתוחה', full: 'מלאה', cancelled: 'בוטלה', completed: 'הושלמה' };

function rideRow(ride, lists) {
  return el('section', { class: 'card' },
    el('div', { class: 'row', style: 'justify-content:space-between' },
      el('h3', { class: 't3' }, `${lists.activityName[ride.activity_id] ?? ride.activity_id} · ${ride.direction === 'to' ? 'הלוך' : 'חזור'}`),
      el('span', { class: `chip ${ride.status === 'open' ? 'ok' : 'none'}` }, STATUS[ride.status])),
    el('p', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))} · ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
    el('div', { class: 'kv' }, el('span', { class: 'mut' }, 'מסיע'), el('span', {}, ride.driver?.full_name ?? '')),
    el('div', { class: 'kv' }, el('span', { class: 'mut' }, ride.direction === 'to' ? 'אזור האיסוף' : 'אזור ההורדה'), el('span', {}, lists.areaName[ride.area_id] ?? ride.area_id)),
    el('div', { class: 'kv' }, el('span', { class: 'mut' }, 'מקומות פנויים'), el('span', {}, `${ride.seats_free} מתוך ${ride.seats_total}`)));
}

try {
  const me = await requireSession('admin');
  const lists = await loadLists();
  const now = new Date();
  const { data, error } = await client.from('rides').select(COLUMNS).eq('activity_id', me.activity_id)
    .gte('ride_date', weekStart(todayInJerusalem(now))).order('ride_date').order('ride_time');
  if (error) throw error;
  const week = data.filter((r) => weekIndex(r.ride_date, now) <= 0);
  const future = data.filter((r) => weekIndex(r.ride_date, now) >= 1);
  const list = (rows, empty) => rows.length ? el('div', { class: 'stack' }, rows.map((r) => rideRow(r, lists))) : el('p', { class: 'mut empty-msg' }, empty);
  const content = renderShell({ name: me.full_name, role: 'מנהל החוג', tone: 'lilac', title: 'ניהול הסעות', me, nav: 'rides',
    subtitle: `חוג ${lists.activityName[me.activity_id] ?? me.activity_id} · תצוגה בלבד` });
  content.append(tabs([
    { id: 'week', label: 'השבוע', badge: week.length, render: () => list(week, 'אין השבוע הסעות.') },
    { id: 'future', label: 'מועדים עתידיים', badge: future.length, render: () => list(future, 'אין הסעות עתידיות.') },
  ], 'week').node);
} catch {
  showLoadError();
}
