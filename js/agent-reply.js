// Ridi's answers. The model only said what the parent asked for (api/agent). Every answer here is built from the parent's own data,
// read under the database's row rules, so Ridi can only say what the parent could look up on the other screens.
import { client } from './supabase.js';
import { el, icon, ridi, hebrewDay, shortDate, dirChip, chip } from './dom.js';
import { fetchOpenRides, buildCards, activityDates, summary } from './matching.js';
import { fetchRequests, fetchOwnChildRides, fetchDriverRequests, fetchPeople } from './requests.js';
import { renderCard, requestRow, ACTIVITY_ICON } from './cards.js';
import { waitingFor, approvedIn, seatsLine, dirOf, pendingBlock, rideActions } from './driver.js';
import { callApi } from './api.js';
import { distinctChildren } from './children.js';
import { weekdayOf, todayInJerusalem, weekIndex, daysBetween, isPast, addDays, reportWindow } from '../shared/dates.js';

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

// ---------- things Ridi can do, always with a button the parent presses ----------
const cleanName = (name) => String(name ?? '').replace(/\(.*?\)/g, '').trim().toLowerCase();
// after a decision or a cancel: the same answer again, with the result on top
const after = (a, rerun) => ({ ok, message }) => rerun({ ...a, notice: { ok, message } });

// The requests that wait for the driver, as cards with the approve and reject buttons. Ridi only finds them: nothing happens until a button is pressed.
async function manageRequest(a, { me, lists, now }, rerun) {
  if (!me.can_drive) return reply('אין לכם הסעות, ולכן אין בקשות לאישור.');
  const data = await driverData(me, now);
  let waiting = data.rides.filter((ride) => rideMatches(ride, a, now))
    .flatMap((ride) => waitingFor(data.requests, ride).map((q) => ({ q, ride })));
  if (a.person_name) {
    const wanted = cleanName(a.person_name);
    waiting = waiting.filter(({ q }) => cleanName(data.people.child[q.child_id]).includes(wanted));
  }
  if (!waiting.length) {
    return reply(a.person_name ? withWhen(`לא מצאתי בקשה שממתינה של ${a.person_name}`, a) + '.' : withWhen('אין בקשות שממתינות לאישור שלכם', a) + '.');
  }
  const shown = waiting.slice(0, 4);
  const verb = a.decision === 'approve' ? 'לאשר' : a.decision === 'reject' ? 'לדחות' : 'לאשר או לדחות';
  return reply(`${verb} ${shown.length === 1 ? 'את הבקשה הזאת' : 'את אחת הבקשות האלה'}? שום דבר לא יקרה עד שתלחצו על כפתור.`,
    ...shown.map(({ q, ride }) => pendingBlock(q, ride, { lists, people: data.people, onResult: after(a, rerun) })),
    waiting.length > shown.length ? el('p', { class: 'bsm mut' }, `יש עוד ${waiting.length - shown.length} בקשות במסך ניהול הסעות.`) : null);
}

// The rides the driver may cancel, each with the cancel button of the ride screen (it asks again before it cancels).
async function cancelRide(a, { me, lists, now }, rerun) {
  if (!me.can_drive) return reply('אין לכם הסעות לבטל.');
  const data = await driverData(me, now);
  const rides = data.rides.filter((ride) => rideMatches(ride, a, now));
  if (!rides.length) return reply(withWhen('לא מצאתי הסעה שלכם לבטל', a) + '.');
  const shown = rides.slice(0, 4);
  return reply(rides.length === 1 ? 'זו ההסעה שמצאתי. הכפתור מבקש אישור נוסף לפני הביטול:' : 'באיזו הסעה מדובר? הכפתור מבקש אישור נוסף לפני הביטול:',
    ...shown.map((ride) => el('div', { class: 'stack' },
      line(ride, lists, el('span', { class: 'cap' }, `${seatsLine(ride)}${riders(ride, me, data).length ? ` · נוסעים: ${riders(ride, me, data).join(', ')}` : ''}`)),
      rideActions(ride, { onResult: after(a, rerun), only: 'cancel' }))),
    rides.length > shown.length ? el('p', { class: 'bsm mut' }, `יש עוד ${rides.length - shown.length} הסעות במסך ניהול הסעות.`) : null);
}

// A draft of a message for the board. The parent reads it, may edit it, and presses to publish.
function messageDraft(a, { me, lists }) {
  const activityIds = me.children.length ? [...new Set(me.children.map((c) => c.activity_id))] : lists.activities.map((x) => x.id);
  const text = el('textarea', { class: 'in', rows: 3, maxlength: 500, 'aria-label': 'נוסח ההודעה', placeholder: 'כתבו את ההודעה' });
  text.value = a.message_text ?? '';
  const select = el('select', { class: 'in', 'aria-label': 'חוג' }, activityIds.map((id) => el('option', { value: id }, lists.activityName[id] ?? id)));
  select.value = activityIds.includes(a.activity_id) ? a.activity_id : activityIds[0];
  const childFor = () => me.children.find((c) => c.activity_id === select.value && (!a.child_name || c.name === a.child_name))
    ?? me.children.find((c) => c.activity_id === select.value) ?? null;
  const childLine = el('p', { class: 'cap mut' });
  const note = el('p', { class: 'err', role: 'alert' });
  const refresh = () => { childLine.textContent = childFor() ? `הילד שיופיע בהודעה: ${childFor().name}` : ''; };
  select.addEventListener('change', refresh);
  refresh();
  const publish = el('button', { type: 'button', class: 'btn primary' }, icon('send', 20), 'פרסום בלוח');
  const card = reply('זו ההודעה שהכנתי. היא תתפרסם בלוח רק אחרי שתלחצו על "פרסום":',
    activityIds.length > 1 ? select : null, text, childLine, note,
    el('div', { class: 'row' }, publish, el('button', { type: 'button', class: 'btn secondary', onclick: () => card.remove() }, 'ביטול')));
  publish.addEventListener('click', async () => {
    const body = text.value.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 500);
    if (!body) { note.textContent = 'כתבו הודעה לפני הפרסום.'; return; }
    note.textContent = '';
    publish.disabled = true;
    let saved = false;
    try {
      const { error } = await client.from('talk_messages').insert({ author_id: me.id, activity_id: select.value, child_id: childFor()?.id ?? null, body });
      saved = !error;
    } catch { /* reported below */ }
    publish.disabled = false;
    if (!saved) { note.textContent = 'הפרסום לא הצליח. נסו שוב.'; return; }
    card.querySelector('.reply-body').replaceChildren(el('p', { class: 'bs' }, '✓ ההודעה פורסמה בלוח.'), link('notifs.html?tab=talk', 'לצפייה בלוח'));
  });
  return card;
}

// Whether a child arrived safely, from the reports of today and yesterday (the same source as the card on the home screen).
async function childArrived(a, { me, lists }) {
  const entries = a.child_name ? me.children.filter((c) => c.name === a.child_name) : me.children;
  if (!entries.length) return reply('לא מצאתי ילד כזה בחשבון שלכם.');
  const { data } = await client.auth.getSession();
  const answer = await callApi('/api/decide', { action: 'my_arrivals' }, data.session?.access_token);
  if (!answer?.ok) throw new Error('arrivals');
  const BY = { child: 'הילד דיווח', driver: 'המסיע דיווח' };
  const found = answer.arrivals.filter((x) => entries.some((c) => c.id === x.child_id));
  const who = namesOf(entries);
  if (!found.length) return reply(`עוד לא דווח על הגעה של ${who} היום או אתמול.`);
  return reply(`${who} הגיע בבטחה:`, ...found.map((x) => el('div', { class: 'rrow' },
    el('span', { class: 'av empty ok', 'aria-hidden': 'true' }, icon('check', 18)),
    el('div', { class: 'meta' }, el('span', { class: 'bs' }, `${firstName(x.child_name)} הגיע בבטחה`),
      el('span', { class: 'cap mut' }, `${lists.activityName[x.activity_id] ?? x.activity_id} · ${DIRECTION[x.direction]} · ${dayText(x.ride_date)} · ${x.ride_time}`),
      el('span', { class: 'cap' }, x.by.map((w) => BY[w]).join(' · '))))));
}

// Who drives a child: the driver of each direction and the state of the request, or the parent's own ride.
async function childDriver(a, ctx) {
  const { me, lists, now } = ctx;
  const entries = (a.child_name ? me.children.filter((c) => c.name === a.child_name) : me.children).filter((c) => !a.activity_id || c.activity_id === a.activity_id);
  if (!entries.length) return reply('לא מצאתי ילד כזה בחשבון שלכם.');
  let cards = await cardsFor(entries, a, ctx);
  if (!a.date && !a.scope) {
    const seen = new Set();
    cards = cards.filter((card) => { if (seen.has(card.child.id)) return false; seen.add(card.child.id); return true; });
  }
  if (!cards.length) return reply(withWhen(`אין מועד חוג של ${namesOf(entries)}`, a) + '.');
  const mine = (label, ride) => el('div', { class: `rrow ${label === 'הלוך' ? 'out' : 'back'}` },
    el('span', { class: 'av empty ok', 'aria-hidden': 'true' }, icon('check', 18)),
    el('div', { class: 'meta' }, el('span', { class: 'bs' }, 'אתם המסיעים'),
      el('span', { class: 'cap mut' }, `${ride.ride_time.slice(0, 5)} · ${lists.areaName[ride.area_id] ?? ride.area_id}`)), dirChip(label));
  return reply(withWhen(`אלה המסיעים של ${namesOf(entries)}`, a) + ':', ...cards.map((card) => {
    const rows = card.request
      ? [requestRow('הלוך', card.request.out, card.request.status_out, card.request.parent_id, lists.areaName),
        requestRow('חזור', card.request.back, card.request.status_back, card.request.parent_id, lists.areaName)]
      : [card.mine.to ? mine('הלוך', card.mine.to) : null, card.mine.from ? mine('חזור', card.mine.from) : null].filter(Boolean);
    return el('div', { class: 'stack' }, el('p', { class: 'bs' }, `${firstName(card.child.name)} · חוג ${card.activity.name} · ${dayText(card.date)}`),
      ...(rows.length ? rows : [el('p', { class: 'bsm mut' }, 'עוד לא נבחרה הסעה. אפשר לבקש ממני למצוא הסעה.')]));
  }));
}

// A short summary of the board: written by the model from the messages the parent can read.
async function boardSummary() {
  const { data } = await client.auth.getSession();
  const answer = await callApi('/api/agent', { action: 'summarize_board' }, data.session?.access_token);
  if (!answer?.ok) return reply(answer?.message ?? 'לא הצלחתי לסכם את הלוח. נסו שוב.');
  if (!answer.summary) return reply('עוד אין הודעות בלוח.', link('notifs.html?tab=talk', 'לכתיבת הודעה'));
  return reply(answer.summary, el('p', { class: 'cap mut' }, `סיכום של ${answer.count} הודעות מהשבועיים האחרונים. הסיכום נכתב על ידי AI.`), link('notifs.html?tab=talk', 'לכל ההודעות'));
}

// ---------- a day, the driver's approval, how the app works, reporting a ride ----------
const FAQ = {
  how_to_join: ['איך מבקשים הצטרפות להסעה?', 'נכנסים למסך הבית או ללשונית "להצטרף להסעה", פותחים את כרטיס החוג של הילד ולוחצים "בקשת הצטרפות". בוחרים הסעת הלוך והסעת חזור ושולחים. כל מסיע מאשר או דוחה את הכיוון שלו.', 'home.html', 'למסך הבית'],
  two_directions: ['למה צריך שני כיוונים?', 'בקשה נשלחת תמיד לשני הכיוונים יחד, הלוך וחזור. הילד מסודר רק כששני המסיעים אישרו. אם אחד מהם דחה, גם הכיוון השני מתבטל.'],
  ride_cancelled: ['מה קורה כשהסעה מתבטלת?', 'כשמסיע מבטל הסעה, כל הבקשות להסעה הזאת מתבטלות, גם הכיוון השני שלהן, והמקומות בכיוון השני משתחררים. ההורים צריכים למצוא הסעה אחרת, ואפשר לבקש ממני: "צריך הסעה לרון".'],
  verification_meaning: ['מה זה מסיע מאומת?', 'מסיע מאומת הוא מסיע שמנהל החוג אישר את הרישיון, הביטוח ובדיקת הרקע שלו. רק הורה שמנהל החוג אישר להסיע יכול לפתוח הסעה. מסיע מאומת מסומן בכרטיס ההסעה.', 'profile.html', 'הפרופיל שלי'],
  arrival_report: ['איך מדווחים שהגענו בבטחה?', 'ביום ההסעה, אחרי שעת ההסעה, מופיע כפתור "הגענו בבטחה". הילד או המסיע יכולים ללחוץ עליו, וההורים רואים בבית כרטיס "הגיע בבטחה".'],
  how_to_open_ride: ['איך פותחים הסעה?', 'הורה שמנהל החוג אישר להסיע כותב לרידי משפט, למשל "נוסע ביום שני ב-16:30 מרמת אביב, 3 מקומות", בודק את הטופס שמתמלא ולוחץ "אישור ושמירה". הורה שעוד לא אושר יכול לבקש הצטרפות להסעות של אחרים.'],
  seats: ['איך נספרים המקומות ברכב?', 'כשהילד של המסיע נוסע בהסעה שלו, הוא תופס מקום ברכב. לכן צריך לפחות 2 מקומות, ומספר המקומות הפנויים קטן באחד.'],
};

function faq(key) {
  const [title, text, href, label] = FAQ[key];
  return reply(title, el('p', {}, text), href ? link(href, label) : null);
}

const dateLabel = (a, now) => {
  const today = todayInJerusalem(now);
  if (a.date === today) return 'היום';
  if (a.date === addDays(today, 1)) return 'מחר';
  return when(a) || 'היום';
};

// Everything the parent has on a day or in a week: the rides they drive, and the activities of the children with their state.
async function agenda(a, ctx) {
  const { me, lists, now } = ctx;
  const frame = a.date || a.scope ? a : { ...a, date: todayInJerusalem(now) };
  const items = [];
  if (me.can_drive) {
    const data = await driverData(me, now);
    for (const ride of data.rides.filter((r) => inFrame(r.ride_date, frame, now))) {
      const names = riders(ride, me, data);
      items.push({ date: ride.ride_date, time: ride.ride_time.slice(0, 5), node: line(ride, lists,
        el('span', { class: 'cap' }, `אתם מסיעים · ${seatsLine(ride)}${names.length ? ` · נוסעים: ${names.join(', ')}` : ''}`)) });
    }
  }
  if (me.children.length) {
    for (const card of await cardsFor(me.children, frame, ctx)) {
      items.push({ date: card.date, time: card.activity.start_time, node: el('div', { class: 'rrow' },
        el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[card.activity.id] ?? 'ball', 24)),
        el('div', { class: 'meta' }, el('span', { class: 'bs' }, `${firstName(card.child.name)} · חוג ${card.activity.name} · ${card.activity.start_time}–${card.activity.end_time}`),
          el('span', { class: 'cap mut' }, summary(card)))) });
    }
  }
  const label = dateLabel(frame, now);
  if (!items.length) return reply(`אין לכם הסעות או חוגים ${label}.`);
  items.sort((x, y) => x.date.localeCompare(y.date) || x.time.localeCompare(y.time));
  const dates = [...new Set(items.map((item) => item.date))];
  const rows = dates.flatMap((date) => [dates.length > 1 ? el('p', { class: 'bs' }, `יום ${hebrewDay(weekdayOf(date))} (${shortDate(date)})`) : null,
    ...items.filter((item) => item.date === date).map((item) => item.node)]);
  return reply(`זה מה שיש לכם ${label}:`, ...rows.slice(0, 20), link('home.html', 'למסך הבית'));
}

const FIELDS = [['license_status', 'רישיון נהיגה'], ['insurance_status', 'ביטוח'], ['background_status', 'בדיקת רקע']];
const fullDate = (iso) => iso.split('-').reverse().join('.');

// Whether the parent may drive, and which of the three checks is missing. Read from the parent's own row.
function verification({ me }) {
  const missing = FIELDS.filter(([key]) => me[key] !== 'verified').map(([, label]) => label);
  const head = me.can_drive ? 'כן, אתם מאושרים להסיע.' : 'עוד לא. מנהל החוג עדיין לא אישר אתכם להסיע.';
  const tail = missing.length ? `חסר אימות: ${missing.join(', ')}. מנהל החוג מאמת את המסמכים.`
    : `כל הבדיקות מאומתות${me.verified_at ? ` (אימות אחרון: ${fullDate(me.verified_at)})` : ''}.`;
  return reply(head, ...FIELDS.map(([key, label]) => el('div', { class: 'kv' }, el('span', { class: 'mut' }, label),
    chip(me[key] === 'verified', 'מאומת', 'לא מאומת'))), el('p', { class: 'bsm' }, tail));
}

// "We arrived safely" and "completed": the rides the button of the ride screen fits, each with its button (the parent presses it).
async function rideAction(a, { me, lists, now }, rerun) {
  if (!me.can_drive) return reply('אין לכם הסעות, ולכן אין מה לדווח.');
  const { data, error } = await client.from('rides').select(MY_COLUMNS).eq('driver_id', me.id).in('status', ['open', 'full'])
    .gte('ride_date', addDays(todayInJerusalem(now), -7)).order('ride_date').order('ride_time');
  if (error) throw error;
  const arrived = a.ride_action !== 'complete';
  const fits = data.filter((ride) => rideMatches(ride, a, now) && (arrived ? reportWindow(ride, now) === 'open' : isPast(ride.ride_date, ride.ride_time.slice(0, 5), now)));
  if (!fits.length) {
    return reply(arrived ? 'אפשר לדווח "הגענו בבטחה" רק ביום ההסעה, אחרי שעת ההסעה. עוד אין הסעה כזאת.'
      : 'אפשר לסמן הסעה כהושלמה רק אחרי שעת ההסעה. אין עכשיו הסעה כזאת.');
  }
  return reply(arrived ? 'באיזו הסעה הגעתם בבטחה? ההורים יראו את הדיווח רק אחרי שתלחצו:' : 'איזו הסעה להשלים? הסימון יתבצע רק אחרי שתלחצו:',
    ...fits.slice(0, 4).map((ride) => el('div', { class: 'stack' }, line(ride, lists),
      rideActions(ride, { onResult: after(a, rerun), only: arrived ? 'arrival' : 'complete' }))));
}

// What Ridi says when it does not know the request.
export function helpReply(me) {
  return reply('אני רידי. אפשר לבקש ממני:', el('ul', { class: 'help-list' },
    me.can_drive ? el('li', {}, 'לפתוח הסעה: "נוסע ביום שני ב-16:30 מרמת אביב, 3 מקומות"') : null,
    el('li', {}, 'למצוא הסעה לילד: "צריך הסעה לרון ביום שני"'),
    el('li', {}, 'לראות מה יש לכם ביום: "מה יש לי מחר?"'),
    el('li', {}, 'לדעת מי המסיע ואם הילד הגיע: "מי המסיע של רון?", "רון הגיע?"'),
    el('li', {}, 'לשאול על ההסעות והילדים: "מה המצב של רון?", "מי נוסע איתי ביום שני?"'),
    el('li', {}, 'לסכם את לוח ההודעות או לפרסם בו: "מה חדש בלוח?", "תודיע שאני מאחר 10 דקות"'),
    me.can_drive ? el('li', {}, 'לאשר או לדחות בקשה, לבטל הסעה ולדווח הגענו: "תאשר את גל", "בטל את ההסעה של יום שני", "דווח שהגענו בבטחה"') : null,
    el('li', {}, 'לשאול איך האפליקציה עובדת: "איך מבקשים הצטרפות?", "האם אני מאושר להסיע?"')),
  el('p', { class: 'bsm mut' }, 'פעולה שמשנה משהו מתבצעת רק אחרי שאתם לוחצים על כפתור. אפשר גם להמשיך שאלה: "ומה ביום רביעי?"'));
}

// The answer to one sorted sentence. rerun(answer) shows another answer (for a question to the parent, such as "which child").
async function build(a, { me, lists, rerun, now }) {
  const ctx = { me, lists, now };
  if (a.intent === 'create_ride') {
    return reply('פתיחת הסעה זמינה להורים שמנהל החוג אישר להסיע. אפשר לבקש ממני למצוא הסעה לילד.');
  }
  if (a.intent === 'find_ride') return findRide(a, ctx, rerun);
  if (a.intent === 'manage_request') return manageRequest(a, ctx, rerun);
  if (a.intent === 'cancel_ride') return cancelRide(a, ctx, rerun);
  if (a.intent === 'post_message') return messageDraft(a, ctx);
  if (a.intent === 'ride_action') return rideAction(a, ctx, rerun);
  if (a.intent === 'question') {
    if (a.topic === 'child_status') return childStatus(a, ctx, rerun);
    if (a.topic === 'next_activity') return nextActivity(a, ctx);
    if (a.topic === 'child_arrived') return childArrived(a, ctx);
    if (a.topic === 'child_driver') return childDriver(a, ctx);
    if (a.topic === 'board_summary') return boardSummary();
    if (a.topic === 'agenda') return agenda(a, ctx);
    if (a.topic === 'my_verification') return verification(ctx);
    if (a.topic === 'faq') return faq(a.faq_key);
    return driverTopic(a.topic, a, ctx);
  }
  return helpReply(me);
}

// The answer to one sorted sentence. rerun(answer) shows another answer (a question to the parent, or the same answer after a decision).
export async function buildReply(a, { me, lists, rerun, now = new Date() }) {
  const node = await build(a, { me, lists, rerun, now });
  if (a.notice) node.querySelector('.reply-body').prepend(el('p', { class: `notice ${a.notice.ok ? 'ok' : 'err'}`, role: 'status' }, a.notice.message));
  return node;
}

// Sentences the parent can tap, made from the parent's own children and activities.
export function suggestions(me, lists) {
  const list = [];
  const kids = distinctChildren(me.children);
  const first = me.children[0];
  const activity = first ? lists.activities.find((x) => x.id === first.activity_id) : null;
  list.push('מה יש לי מחר?');
  if (me.can_drive && activity) list.push('אילו הסעות אני מסיע השבוע?', `מי נוסע איתי ביום ${hebrewDay(activity.weekday)}?`);
  if (first && activity) list.push(`צריך הסעה ל${firstName(first.name)} ביום ${hebrewDay(activity.weekday)}`, `מי המסיע של ${firstName(first.name)}?`);
  if (kids.length) list.push(`${kids[0].first} הגיע?`, `מה המצב של ${kids[0].first}?`);
  list.push('מה חדש בלוח ההודעות?', 'תודיע שאני מאחר 10 דקות', 'איך מבקשים הצטרפות?');
  if (me.can_drive) list.push('יש בקשות שממתינות לי?', 'האם אני מאושר להסיע?', 'דווח שהגענו בבטחה');
  return list;
}
