// Dates in Asia/Jerusalem. Used by the browser and by the functions (ARCHITECTURE 5.2).
const ZONE = 'Asia/Jerusalem';

export function todayInJerusalem(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function timeInJerusalem(now = new Date()) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
}

const asUtc = (date) => new Date(`${date}T00:00:00Z`);
export const addDays = (date, days) => new Date(asUtc(date).getTime() + days * 86400000).toISOString().slice(0, 10);

// 0 = Sunday
export const weekdayOf = (date) => asUtc(date).getUTCDay();

export function isPast(date, time, now = new Date()) {
  const today = todayInJerusalem(now);
  if (date !== today) return date < today;
  return Boolean(time) && time <= timeInJerusalem(now);
}

// The next date with this weekday. Today counts only while the time has not passed.
export function nextDateForWeekday(weekday, time, now = new Date()) {
  const today = todayInJerusalem(now);
  const date = addDays(today, (weekday - weekdayOf(today) + 7) % 7);
  return isPast(date, time, now) ? addDays(date, 7) : date;
}

// The next date with this day and month, or null when no such date exists.
export function nextDateForDayMonth(day, month, time, now = new Date()) {
  const year = Number(todayInJerusalem(now).slice(0, 4));
  for (let y = year; y <= year + 4; y += 1) {
    const date = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const real = !Number.isNaN(asUtc(date).getTime()) && asUtc(date).toISOString().startsWith(date);
    if (real && !isPast(date, time, now)) return date;
  }
  return null;
}

export const daysBetween = (from, to) => Math.round((asUtc(to) - asUtc(from)) / 86400000);

// The Sunday that starts the Israeli week of this date.
export const weekStart = (date) => addDays(date, -weekdayOf(date));

// 0 for the current week (today until Saturday), 1 for the next one, and so on.
export const weekIndex = (date, now = new Date()) => Math.floor(daysBetween(weekStart(todayInJerusalem(now)), date) / 7);

// "Arrived safely" window (M7): from the ride time until midnight of the same date.
// 'too_early' before the ride time, 'open' during that date, 'closed' after it.
export function reportWindow(ride, now = new Date()) {
  const today = todayInJerusalem(now);
  if (ride.ride_date > today || (ride.ride_date === today && ride.ride_time.slice(0, 5) > timeInJerusalem(now))) return 'too_early';
  return ride.ride_date < today ? 'closed' : 'open';
}
