// The schema the model must fill, and the check of what it returned (ARCHITECTURE 6.5, 6.6).
import { nextDateForWeekday, nextDateForDayMonth } from '../shared/dates.js';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const choice = (values) => ({ type: ['string', 'null'], enum: [...values, null] });

export function buildSchema(activities, areas) {
  const properties = {
    direction: choice(['to', 'from']),
    activity_id: choice(activities.map((a) => a.id)),
    weekday: choice(WEEKDAYS),
    date_day: { type: ['integer', 'null'] },
    date_month: { type: ['integer', 'null'] },
    time: { type: ['string', 'null'], description: 'HH:MM, 24 hour clock' },
    area_id: choice(areas.map((a) => a.id)),
    seats: { type: ['integer', 'null'] },
  };
  return { type: 'object', properties, required: Object.keys(properties) };
}

const oneOf = (value, allowed) => (allowed.includes(value) ? value : null);
const whole = (value, min, max) => (Number.isInteger(value) && value >= min && value <= max ? value : null);

// Returns { data, missing }, or null when the text is not the expected JSON object.
export function readAnswer(text, { activities, areas, defaultActivity, now = new Date() }) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !('direction' in raw) || !('time' in raw)) return null;

  const time = typeof raw.time === 'string' && TIME.test(raw.time) ? raw.time : null;
  const weekday = WEEKDAYS.indexOf(raw.weekday);
  const day = whole(raw.date_day, 1, 31);
  const month = whole(raw.date_month, 1, 12);
  let date = null;
  if (weekday >= 0) date = nextDateForWeekday(weekday, time, now);
  else if (day && month) date = nextDateForDayMonth(day, month, time, now);

  const data = {
    direction: oneOf(raw.direction, ['to', 'from']),
    activity_id: oneOf(raw.activity_id, activities.map((a) => a.id)) ?? defaultActivity,
    date,
    time,
    area_id: oneOf(raw.area_id, areas.map((a) => a.id)),
    seats: whole(raw.seats, 1, 8),
  };
  const missing = ['direction', 'date', 'time', 'area_id', 'seats'].filter((key) => data[key] === null);
  return { data, missing };
}
