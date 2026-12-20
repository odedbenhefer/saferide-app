// The schema Ridi's model must fill, and the check of what it returned (ARCHITECTURE 6.5, 6.6).
import { readAnswer } from './ask-schema.js';
import { nextDateForWeekday, nextDateForDayMonth, todayInJerusalem, addDays } from '../shared/dates.js';

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
export const INTENTS = ['create_ride', 'find_ride', 'question', 'manage_request', 'cancel_ride', 'post_message', 'other'];
export const TOPICS = ['my_rides', 'free_seats', 'who_rides', 'pending_requests', 'child_status', 'next_activity', 'child_arrived', 'child_driver', 'board_summary'];
// the intents that look at one day, one activity and one direction, like a question does
const DAY_INTENTS = ['find_ride', 'question', 'manage_request', 'cancel_ride', 'post_message'];
const RELATIVE = ['today', 'tomorrow'];
const SCOPES = ['this_week', 'next_week'];

const choice = (values) => (values.length ? { type: ['string', 'null'], enum: [...values, null] } : { type: ['string', 'null'] });

export function buildAgentSchema(activities, areas, childNames) {
  const properties = {
    intent: { type: 'string', enum: INTENTS },
    topic: choice(TOPICS),
    child_name: choice(childNames),
    person_name: { type: ['string', 'null'] },
    decision: choice(['approve', 'reject']),
    message_text: { type: ['string', 'null'] },
    activity_id: choice(activities.map((a) => a.id)),
    direction: choice(['to', 'from']),
    weekday: choice(WEEKDAYS),
    date_day: { type: ['integer', 'null'] },
    date_month: { type: ['integer', 'null'] },
    relative_day: choice(RELATIVE),
    scope: choice(SCOPES),
    time: { type: ['string', 'null'], description: 'HH:MM, 24 hour clock' },
    area_id: choice(areas.map((a) => a.id)),
    seats: { type: ['integer', 'null'] },
  };
  return { type: 'object', properties, required: Object.keys(properties) };
}

const oneOf = (value, allowed) => (allowed.includes(value) ? value : null);
const text80 = (value, max = 40) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);
const whole = (value, min, max) => (Number.isInteger(value) && value >= min && value <= max ? value : null);

// Returns { intent, ... } or null when the text is not the expected JSON object.
// For "create_ride" the ride fields come from the same reading as api/ask. For the other intents the date is the day asked about
// (today counts), and the screen decides what to show.
export function readAgentAnswer(text, { activities, areas, childNames, defaultActivity, now = new Date() }) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !INTENTS.includes(raw.intent) || !('direction' in raw) || !('time' in raw)) return null;

  const intent = raw.intent;
  if (intent === 'create_ride') {
    const ride = readAnswer(text, { activities, areas, defaultActivity, now });
    return ride ? { intent, ride } : null;
  }
  if (!DAY_INTENTS.includes(intent)) return { intent: 'other' };

  const topic = intent === 'question' ? oneOf(raw.topic, TOPICS) : null;
  if (intent === 'question' && !topic) return { intent: 'other' };
  const weekday = WEEKDAYS.indexOf(raw.weekday);
  const day = whole(raw.date_day, 1, 31);
  const month = whole(raw.date_month, 1, 12);
  let date = null;
  if (weekday >= 0) date = nextDateForWeekday(weekday, null, now);
  else if (day && month) date = nextDateForDayMonth(day, month, null, now);
  else if (raw.relative_day === 'today') date = todayInJerusalem(now);
  else if (raw.relative_day === 'tomorrow') date = addDays(todayInJerusalem(now), 1);

  return {
    intent,
    topic,
    child_name: oneOf(raw.child_name, childNames),
    activity_id: oneOf(raw.activity_id, activities.map((a) => a.id)),
    direction: oneOf(raw.direction, ['to', 'from']),
    date,
    scope: date ? null : oneOf(raw.scope, SCOPES),
    time: typeof raw.time === 'string' && TIME.test(raw.time) ? raw.time : null,
    person_name: text80(raw.person_name),
    decision: oneOf(raw.decision, ['approve', 'reject']),
    message_text: intent === 'post_message' ? text80(raw.message_text, 500) : null,
  };
}
