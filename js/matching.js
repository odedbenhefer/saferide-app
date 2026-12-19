// Which open rides fit a parent's children, decided in code (no AI). ARCHITECTURE 5.5.
import { todayInJerusalem, weekdayOf, isPast, addDays, weekIndex } from '../shared/dates.js';

// Columns are listed one by one: select * on parents fails because phone is not readable.
export const RIDE_COLUMNS = 'id,direction,activity_id,ride_date,ride_time,driver_id,area_id,seats_free,status,'
  + 'driver:parents!driver_id(id,full_name,license_status,insurance_status,background_status)';

// One query per activity and area of the children. The code below checks every rule again.
export async function fetchOpenRides(client, me, children, now = new Date()) {
  const wanted = new Map(children.map((c) => [`${c.activity_id}|${c.area_id}`, c]));
  const answers = await Promise.all([...wanted.values()].map((child) => client.from('rides').select(RIDE_COLUMNS)
    .eq('status', 'open').gt('seats_free', 0)
    .eq('activity_id', child.activity_id).eq('area_id', child.area_id)
    .gte('ride_date', todayInJerusalem(now)).neq('driver_id', me.id)
    .order('ride_date').order('ride_time')));
  const failed = answers.find((answer) => answer.error);
  if (failed) throw failed.error;
  return answers.flatMap((answer) => answer.data);
}

// The rule itself: same activity, same area, open, a free seat, the activity's weekday,
// not in the past, and not the parent's own ride.
export function rideFits(ride, child, activity, meId, now = new Date()) {
  return ride.status === 'open' && ride.seats_free > 0
    && ride.activity_id === child.activity_id && ride.area_id === child.area_id
    && weekdayOf(ride.ride_date) === activity.weekday
    && !isPast(ride.ride_date, ride.ride_time, now)
    && ride.driver_id !== meId;
}

// The dates of an activity from today, for this many weeks. Today counts until the activity starts.
export function activityDates(activity, weeks, now = new Date()) {
  const today = todayInJerusalem(now);
  const dates = [];
  for (let day = 0; day < weeks * 7; day += 1) {
    const date = addDays(today, day);
    if (weekdayOf(date) === activity.weekday && !isPast(date, activity.start_time, now)) dates.push(date);
  }
  return dates;
}

// A card per child, activity and date, with the fitting rides of each direction.
// state "join": at least one ride fits. state "none": no ride yet.
export function buildCards({ children, activities, rides, meId, weeks, now = new Date() }) {
  const cards = [];
  children.forEach((child, order) => {
    const activity = activities.find((a) => a.id === child.activity_id);
    if (!activity) return;
    for (const date of activityDates(activity, weeks, now)) {
      const fitting = rides.filter((r) => r.ride_date === date && rideFits(r, child, activity, meId, now))
        .sort((a, b) => a.ride_time.localeCompare(b.ride_time));
      const to = fitting.filter((r) => r.direction === 'to');
      const from = fitting.filter((r) => r.direction === 'from');
      cards.push({ key: `${child.id}|${date}`, child, activity, date, order, to, from, state: to.length + from.length ? 'join' : 'none' });
    }
  });
  return cards.sort((a, b) => a.date.localeCompare(b.date) || a.activity.start_time.localeCompare(b.activity.start_time) || a.order - b.order);
}

// The current week, then the following weeks in groups.
export function groupByWeek(cards, now = new Date()) {
  const thisWeek = cards.filter((c) => weekIndex(c.date, now) === 0);
  const later = new Map();
  for (const card of cards) {
    const index = weekIndex(card.date, now);
    if (index > 0) later.set(index, [...(later.get(index) ?? []), card]);
  }
  return { thisWeek, later: [...later].map(([index, list]) => ({ index, cards: list })) };
}

export function summary(card) {
  if (card.state === 'none') return 'אין עדיין הסעות';
  if (card.to.length && card.from.length) return 'יש הסעות להצטרפות';
  return card.to.length ? 'יש הסעת הלוך בלבד' : 'יש הסעת חזור בלבד';
}

export const isVerified = (driver) => Boolean(driver)
  && driver.license_status === 'verified' && driver.insurance_status === 'verified' && driver.background_status === 'verified';
