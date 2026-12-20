// Ridi's answers. The model only said what the parent asked for (api/agent). Every answer here is built from the parent's own data,
// read under the database's row rules, so Ridi can only say what the parent could look up on the other screens.
import { client } from './supabase.js';
import { el, icon, ridi, hebrewDay, shortDate, dirChip } from './dom.js';
import { fetchOpenRides, buildCards, activityDates } from './matching.js';
import { fetchRequests, fetchOwnChildRides, fetchDriverRequests, fetchPeople } from './requests.js';
import { renderCard, ACTIVITY_ICON } from './cards.js';
import { waitingFor, approvedIn, seatsLine, dirOf } from './driver.js';
import { distinctChildren } from './children.js';
import { weekdayOf, todayInJerusalem, weekIndex, daysBetween, isPast } from '../shared/dates.js';

const MY_COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,driver_id,driver_child_id,seats_total,seats_free,status';
const dayText = (date) => `ביום ${hebrewDay(weekdayOf(date))} (${shortDate(date)})`;
const DIRECTION = { to: 'הלוך', from: 'חזור' };
const firstName = (name) => name.split(' ')[0];

// "ביום שני (21.12)", "השבוע" or "בשבוע הבא": the time the parent asked about, in words.
const when = (a) => (a.date ? dayText(a.date) : a.scope === 'this_week' ? 'השבוע' : a.scope === 'next_week' ? 'בשבוע הבא' : '');
const withWhen = (text, a) => [text, when(a)].filter(Boolean).join(' ');

function inFrame(date, a, now) {
  if (a.date) return date === a.date;
  if (a.scope === 'this_week') return weekIndex(date, now) === 0;
  if (a.scope === 'next_week') return weekIndex(date, now) === 1;
  return true;
}
const rideMatches = (ride, a, now) => inFrame(ride.ride_date, a, now) && (!a.activity_id || ride.activity_id === a.activity_id)
  && (!a.direction || ride.direction === a.direction);

// One answer: Ridi's face, a sentence, and what goes under it.
const reply = (text, ...under) => el('section', { class: 'card reply', role: 'status' },
  el('span', { class: 'ridi ridi-mini', 'aria-hidden': 'true' }, ridi(30)),
  el('div', { class: 'reply-body' }, el('p', { class: 'bs' }, text), ...under.filter(Boolean)));

const line = (ride, lists, ...extra) => el('div', { class: `rrow ${dirOf(ride)}` },
  el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[ride.activity_id] ?? 'ball', 24)),
  el('div', { class: 'meta' },
    el('span', { class: 'bs' }, `${dayText(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
    el('span', { class: 'cap mut' }, `${lists.activityName[ride.activity_id] ?? ride.activity_id} · ${lists.areaName[ride.area_id] ?? ride.area_id}`),
    ...extra),
  dirChip(DIRECTION[ride.direction]));

const link = (href, label) => el('a', { class: 'btn secondary block', href }, label);

// ---------- the parent's own rides (a driver) ----------
async function driverData(me, now) {
  const { data, error } = await client.from('rides').select(MY_COLUMNS).eq('driver_id', me.id)
    .in('status', ['open', 'full']).gte('ride_date', todayInJerusalem(now)).order('ride_date').order('ride_time');
  if (error) throw error;
  const rides = data.filter((ride) => !isPast(ride.ride_date, ride.ride_time.slice(0, 5), now));
  const [requests, people] = rides.length
    ? await Promise.all([fetchDriverRequests(client, rides.map((r) => r.id)), fetchPeople(client)])
    : [[], { child: {}, parent: {} }];
  return { rides, requests, people };
}

const riders = (ride, me, { requests, people }) => [
  ...(ride.driver_child_id ? [me.children.find((c) => c.id === ride.driver_child_id)?.name] : []),
  ...approvedIn(requests, ride).map((q) => people.child[q.child_id]),
].filter(Boolean);

async function driverTopic(topic, a, { me, lists, now }) {
  if (!me.can_drive) return reply('אין הסעות שאתם מסיעים. פתיחת הסעה זמינה להורים שמנהל החוג אישר להסיע.');
  const data = await driverData(me, now);
  const rides = data.rides.filter((ride) => rideMatches(ride, a, now));

  if (topic === 'pending_requests') {
    const waiting = rides.flatMap((ride) => waitingFor(data.requests, ride).map((q) => ({ q, ride })));
    if (!waiting.length) return reply(withWhen('אין בקשות שממתינות לאישור שלכם', a) + '.');
    const text = waiting.length === 1 ? 'יש בקשה אחת שממתינה לאישור שלכם' : `יש ${waiting.length} בקשות שממתינות לאישור שלכם`;
    return reply(withWhen(text, a) + ':',
      ...waiting.map(({ q, ride }) => line(ride, lists, el('span', { class: 'cap' }, `${data.people.child[q.child_id] ?? 'ילד'} · הבקשה מ${data.people.parent[q.parent_id] ?? 'הורה'}`))),
      link('my-ride.html', 'לאישור או דחייה'));
  }
  if (!rides.length) return reply(withWhen('אין לכם הסעות', a) + '.');
  if (topic === 'free_seats') {
    const free = rides.reduce((sum, ride) => sum + ride.seats_free, 0);
    return reply(withWhen(`יש ${free} מקומות פנויים ב-${rides.length === 1 ? 'הסעה אחת' : `${rides.length} הסעות`}`, a) + ':',
      ...rides.map((ride) => line(ride, lists, el('span', { class: 'cap' }, seatsLine(ride)))));
  }
  if (topic === 'who_rides') {
    const anyone = rides.some((ride) => riders(ride, me, data).length);
    return reply(anyone ? withWhen('כך נראים הנוסעים בהסעות שלכם', a) + ':' : withWhen('עוד אין נוסעים בהסעות שלכם', a) + '.',
      ...rides.map((ride) => {
        const names = riders(ride, me, data);
        return line(ride, lists, el('span', { class: 'cap' }, names.length ? `נוסעים: ${names.join(', ')}` : 'עוד אין נוסעים'));
      }));
  }
  // my_rides
  return reply(withWhen(rides.length === 1 ? 'יש לכם הסעה אחת' : `יש לכם ${rides.length} הסעות`, a) + ':',
    ...rides.map((ride) => {
      const names = riders(ride, me, data);
      return line(ride, lists, el('span', { class: 'cap' }, `${seatsLine(ride)}${names.length ? ` · נוסעים: ${names.join(', ')}` : ''}`));
    }),
    link('my-ride.html', 'לניהול ההסעות'));
}

// ---------- the parent's children ----------
const namesOf = (entries) => [...new Set(entries.map((c) => firstName(c.name)))].join(' ו');

// The child entries the question is about, or null when it is not clear which child.
function entriesFor(a, me) {
  let entries = me.children;
  if (a.child_name) entries = entries.filter((c) => c.name === a.child_name);
  else if (distinctChildren(me.children).length >= 2) return null;
  if (a.activity_id) entries = entries.filter((c) => c.activity_id === a.activity_id);
  return entries;
}

function askWhichChild(a, me, rerun) {
  return reply(a.intent === 'find_ride' ? 'לאיזה ילד לחפש הסעה?' : 'על איזה ילד?',
    el('div', { class: 'row' }, distinctChildren(me.children).map((child) => el('button', { type: 'button', class: 'btn secondary',
      onclick: () => rerun({ ...a, child_name: child.name }) }, firstName(child.name)))));
}

async function cardsFor(entries, a, { me, lists, now }) {
  const horizon = a.date ? Math.min(12, Math.floor(daysBetween(todayInJerusalem(now), a.date) / 7) + 2) : 4;
  const [rides, requests, own] = await Promise.all([fetchOpenRides(client, me, entries, now), fetchRequests(client, entries), fetchOwnChildRides(client, me, entries, now)]);
  const cards = buildCards({ children: entries, activities: lists.activities, rides, requests, own, meId: me.id, weeks: horizon, now });
  return cards.filter((card) => inFrame(card.date, a, now));
}

const cardList = (cards, ctx, entries) => el('div', { class: 'stack' }, cards.map((card) => renderCard(card, {
  lists: ctx.lists, me: ctx.me, showChild: distinctChildren(entries).length >= 2, openByDefault: true })));

async function findRide(a, ctx, rerun) {
  const entries = entriesFor(a, ctx.me);
  if (!entries) return askWhichChild(a, ctx.me, rerun);
  if (!entries.length) return reply('לא מצאתי ילד כזה בחשבון שלכם.');
  let cards = await cardsFor(entries, a, ctx);
  // without a day: the next two weeks, and only the dates where something can be done
  if (!a.date && !a.scope) cards = cards.filter((card) => daysBetween(todayInJerusalem(ctx.now), card.date) < 14);
  const open = cards.filter((card) => card.state === 'join');
  const shown = (a.date || a.scope ? cards : open).slice(0, 3);
  const who = namesOf(entries);
  if (!shown.length) {
    return reply(withWhen(`עוד אין הסעות פתוחות שמתאימות ל${who}`, a) + '. כשתיפתח הסעה היא תופיע בלשונית "להצטרף להסעה".', link('my-ride.html', 'לניהול ההסעות'));
  }
  const nothing = shown.every((card) => card.state === 'none');
  const text = open.length ? withWhen(`מצאתי הסעות ל${who}`, a) + ':'
    : nothing ? withWhen(`אין כרגע הסעות פתוחות ל${who}`, a) + '. זה המצב:' : withWhen(`זה המצב של ${who}`, a) + ':';
  return reply(text, cardList(shown, ctx, entries));
}

async function childStatus(a, ctx, rerun) {
  const entries = entriesFor(a, ctx.me);
  if (!entries) return askWhichChild(a, ctx.me, rerun);
  if (!entries.length) return reply('לא מצאתי ילד כזה בחשבון שלכם.');
  let cards = await cardsFor(entries, a, ctx);
  // without a day: the next date of every child and activity
  if (!a.date && !a.scope) {
    const seen = new Set();
    cards = cards.filter((card) => { const key = `${card.child.id}`; if (seen.has(key)) return false; seen.add(key); return true; });
  }
  if (!cards.length) return reply(withWhen(`אין מועד חוג של ${namesOf(entries)}`, a) + '.');
  return reply(withWhen(`זה המצב של ${namesOf(entries)}`, a) + ':', cardList(cards, ctx, entries));
}

function nextActivity(a, { me, lists, now }) {
  const entries = entriesFor(a, me) ?? me.children;
  const rows = entries.map((child) => {
    const activity = lists.activities.find((x) => x.id === child.activity_id);
    const date = activity ? activityDates(activity, 2, now)[0] : null;
    return date ? el('div', { class: 'rrow' }, el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[activity.id] ?? 'ball', 24)),
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, `${firstName(child.name)} · חוג ${activity.name}`),
        el('span', { class: 'cap mut' }, `${dayText(date)} · ${activity.start_time}–${activity.end_time}`),
        el('span', { class: 'cap mut' }, `${activity.place}, ${activity.addr}, ${activity.city}`))) : null;
  }).filter(Boolean);
  return rows.length ? reply('אלה החוגים הקרובים:', ...rows) : reply('אין חוגים קרובים.');
}

// What Ridi says when it does not know the request.
export function helpReply(me) {
  return reply('אני רידי. אפשר לבקש ממני:', el('ul', { class: 'help-list' },
    me.can_drive ? el('li', {}, 'לפתוח הסעה: "נוסע ביום שני ב-16:30 מרמת אביב, 3 מקומות"') : null,
    el('li', {}, 'למצוא הסעה לילד: "צריך הסעה לרון ביום שני"'),
    el('li', {}, 'לשאול על הילדים וההסעות שלכם: "מה המצב של רון?", "מי נוסע איתי ביום שני?"')),
  el('p', { class: 'bsm mut' }, 'עוד אי אפשר לבטל או לאשר דרכי. את זה עושים במסך ניהול הסעות.'));
}

// The answer to one sorted sentence. rerun(answer) shows another answer (for a question to the parent, such as "which child").
export async function buildReply(a, { me, lists, rerun, now = new Date() }) {
  const ctx = { me, lists, now };
  if (a.intent === 'create_ride') {
    return reply('פתיחת הסעה זמינה להורים שמנהל החוג אישר להסיע. אפשר לבקש ממני למצוא הסעה לילד.');
  }
  if (a.intent === 'find_ride') return findRide(a, ctx, rerun);
  if (a.intent === 'question') {
    if (a.topic === 'child_status') return childStatus(a, ctx, rerun);
    if (a.topic === 'next_activity') return nextActivity(a, ctx);
    return driverTopic(a.topic, a, ctx);
  }
  return helpReply(me);
}

// Sentences the parent can tap, made from the parent's own children and activities.
export function suggestions(me, lists) {
  const list = [];
  const kids = distinctChildren(me.children);
  const first = me.children[0];
  const activity = first ? lists.activities.find((x) => x.id === first.activity_id) : null;
  if (me.can_drive && activity) list.push(`אילו הסעות אני מסיע השבוע?`, `מי נוסע איתי ביום ${hebrewDay(activity.weekday)}?`);
  if (first && activity) list.push(`צריך הסעה ל${firstName(first.name)} ביום ${hebrewDay(activity.weekday)}`);
  if (kids.length) list.push(`מה המצב של ${kids[0].first}?`);
  return list.slice(0, 4);
}
