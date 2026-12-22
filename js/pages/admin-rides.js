// Ride management for the manager: every ride of the activity, this week and later. View only.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, tabs, hebrewDay, shortDate, statusChip, dirChip } from '../dom.js';
import { foldable } from '../fold.js';
import { ACTIVITY_ICON } from '../cards.js';
import { weekdayOf, weekIndex, weekStart, todayInJerusalem } from '../../shared/dates.js';

const COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,seats_total,seats_free,status,driver:parents!driver_id(id,full_name)';
const STATUS = { open: ['open', 'plus', 'פתוחה'], full: ['none', 'lock', 'מלאה'], cancelled: ['none', 'ban', 'בוטלה'], completed: ['ok', 'check', 'הושלמה'] };

function rideRow(ride, lists) {
  const d = ride.direction === 'to' ? 'הלוך' : 'חזור';
  const occupied = ride.seats_total - ride.seats_free;
  return foldable(`admin-ride-${ride.id}`, {
    top: el('div', { class: 'act-top' }, el('div', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[ride.activity_id] ?? 'ball', 26)),
      el('div', { class: 'grow' }, el('h3', { class: 't3' }, `חוג ${lists.activityName[ride.activity_id] ?? ride.activity_id}`),
        el('div', { class: 'bsm mut' }, `יום ${hebrewDay(weekdayOf(ride.ride_date))}, ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`)),
      dirChip(d)),
    peek: [el('div', { class: 'meter' }, el('span', { class: 'bars', 'aria-hidden': 'true' },
      ...Array.from({ length: ride.seats_total }, (_, i) => el('i', { class: i < occupied ? 'on' : '' }))),
      el('span', { class: 'cap mut' }, ride.seats_free === 0 ? 'מלאה' : `${occupied} מתוך ${ride.seats_total} תפוסים · ${ride.seats_free === 1 ? 'מקום פנוי אחד' : `${ride.seats_free} פנויים`}`))],
    body: [el('div', { class: 'sub-line' }, statusChip(...STATUS[ride.status]),
      el('span', { class: 'cap mut addr' }, icon('pin', 14), `${ride.direction === 'to' ? 'איסוף' : 'הורדה'}: ${lists.areaName[ride.area_id] ?? ride.area_id}`)),
    el('div', { class: `rrow ${ride.direction === 'to' ? 'out' : 'back'}` },
      el('span', { class: `av ${ride.direction === 'to' ? 'sky' : 'peach'}`, 'aria-hidden': 'true' }, (ride.driver?.full_name ?? '?').charAt(0)),
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, ride.driver?.full_name ?? ''), el('span', { class: 'cap mut' }, 'מסיע')))],
  });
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
