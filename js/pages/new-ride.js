// A driver writes a sentence, the AI fills the form, the driver checks it and saves the ride.
import { client } from '../supabase.js';
import { callApi } from '../api.js';
import { requireSession } from '../auth.js';
import { renderShell, showLoadError } from '../shell.js';
import { loadLists } from '../lists.js';
import { buildReply, suggestions, reply as ridiSays } from '../agent-reply.js';
import { el, icon, ridi, fullDate } from '../dom.js';
import { isPast, todayInJerusalem, weekdayOf, addDays } from '../../shared/dates.js';

// open-ride.html: the ride form on its own, filled by hand. new-ride.html: Ridi, who fills the same form from a sentence.
const MANUAL = document.body.dataset.mode === 'manual';
const MAX_TEXT = 300;
const NOT_LOADED = 'לא הצלחתי לטעון את הנתונים. נסו שוב.';
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const NAMES = { direction: 'כיוון', date: 'תאריך', time: 'שעה', area_id: 'אזור', seats: 'מקומות' };
const HISTORY = 'saferide.ridi'; // the earlier conversations with Ridi, kept in this tab only (the question and the first sentence of the answer)
const readHistory = (uid) => {
  try { const saved = JSON.parse(sessionStorage.getItem(HISTORY) ?? 'null'); return saved?.uid === uid && Array.isArray(saved.items) ? saved.items : []; } catch { return []; }
};
const keepHistory = (uid, items) => { try { sessionStorage.setItem(HISTORY, JSON.stringify({ uid, items: items.slice(-20) })); } catch { /* not kept */ } };
const COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,driver_child_id,seats_total,seats_free';

const hebrewDate = (iso) => `יום ${DAYS[weekdayOf(iso)]}, ${fullDate(iso)}`;
const directionName = (value) => (value === 'to' ? 'הלוך, אל החוג' : 'חזור, מהחוג');
const areaTitle = (direction) => ({ to: 'אזור האיסוף', from: 'אזור ההורדה' }[direction] ?? 'אזור');
const option = (value, label) => el('option', { value }, label);
const field = (id, label, control, iconName) => el('div', { class: 'field' },
  el('label', { for: id }, iconName ? icon(iconName) : null, el('span', {}, label)), control, el('p', { class: 'err', id: `${id}-missing` }));

function start(me, content, lists) {
  const { activities, areas } = lists;
  const activityName = (id) => activities.find((a) => a.id === id)?.name ?? id;
  const areaName = (id) => areas.find((a) => a.id === id)?.name ?? id;
  const childFor = (activityId) => me.children.find((c) => c.activity_id === activityId) ?? null;

  const text = el('textarea', { class: 'in', id: 'text', rows: 3, maxlength: MAX_TEXT,
    placeholder: me.can_drive ? 'למשל: נוסע ביום שני ב-16:30 מרמת אביב אל החוג, יש לי 3 מקומות' : 'למשל: צריך הסעה לרון ביום שני' });
  // a small round button floats at the corner of the text field and starts the AI, like the send button of a chat
  const askButton = el('button', { type: 'submit', class: 'send-fab', 'aria-label': 'מלאו לי את הפרטים' }, icon('arrowup', 24));
  const askNote = el('p', { class: 'err', role: 'alert' });
  // the arrow looks ready (full colour) only once there is something to send
  askButton.classList.add('idle');
  text.addEventListener('input', () => askButton.classList.toggle('idle', !text.value.trim()));
  // the X closes the screen and returns to the screen the user came from
  const leave = () => { if (history.length > 1 && document.referrer.startsWith(location.origin)) history.back(); else location.href = 'home.html'; };
  const askForm = el('form', { class: 'card' },
    el('div', { class: 'field' },
      el('div', { class: 'ask-hd' }, el('label', { for: 'text' }, icon('sparkle'), el('span', {}, 'מלאו לי פרטים ואסייע')),
        el('button', { type: 'button', class: 'menu-x', 'aria-label': 'סגירה', onclick: leave }, icon('x', 22))),
      el('div', { class: 'ask-box' }, text, askButton)),
    askNote);
  // The conversation, like a chat: my sentence and Ridi's answer are bubbles that pile up above the text field.
  // The earlier conversations (before this visit) wait under the form, like the sent messages of the message board.
  const chat = el('div', { class: 'chat', 'aria-live': 'polite', 'aria-label': 'השיחה עם רידי' });
  const mine = (words) => el('div', { class: 'bub own' }, el('span', { class: 'bt' }, words));
  const past = readHistory(me.id);
  const sent = [];
  const earlier = past.length ? el('section', { class: 'stack' },
    el('h2', { class: 'talk-sep' }, el('span', {}, 'שיחות קודמות')),
    el('div', { class: 'talk', 'aria-label': 'שיחות קודמות, החדשה ביותר למעלה' },
      [...past].reverse().flatMap((x) => [mine(x.q), el('div', { class: 'bub oth' }, el('span', { class: 'bn' }, 'רידי'), el('span', { class: 'bt' }, x.a))]))) : null;
  const sample = (sentence) => { text.value = sentence; askButton.classList.remove('idle'); askForm.requestSubmit(); };
  const examples = suggestions(me, lists);
  const tips = examples.length ? el('div', { class: 'sugg-row' }, examples.map((sentence) => el('button', { type: 'button', class: 'sugg', onclick: () => sample(sentence) }, sentence))) : null;

  const activity = el('select', { class: 'in', id: 'activity', name: 'activity' },
    activities.map((a) => option(a.id, a.name)));
  const direction = el('select', { class: 'in', id: 'direction', name: 'direction' },
    option('', 'בחרו'), option('to', directionName('to')), option('from', directionName('from')));
  const date = el('input', { class: 'in', id: 'date', name: 'date', type: 'date', min: todayInJerusalem() });
  const time = el('input', { id: 'time', name: 'time', type: 'hidden' }); // HH:MM, 24 hours; chosen in the sheet below
  const area = el('select', { class: 'in', id: 'area', name: 'area' },
    option('', 'בחרו'), areas.map((a) => option(a.id, a.name)));
  const seats = el('input', { class: 'in', id: 'seats', name: 'seats', type: 'number', min: 1, max: 8, inputmode: 'numeric' });
  const controls = { direction, date, time, area_id: area, seats };

  // On a phone a choice is a row of buttons, not a drop-down: the select stays hidden as the value and the buttons set it.
  const choices = (select, columns) => {
    const box = el('div', { class: `choices c${columns}`, role: 'group' });
    const sync = () => box.querySelectorAll('.choice').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === select.value)));
    for (const o of [...select.options].filter((x) => x.value)) {
      box.append(el('button', { type: 'button', class: 'choice', 'data-value': o.value, onclick: () => {
        select.value = o.value;
        select.dispatchEvent(new Event('input', { bubbles: true }));
        sync();
      } }, o.textContent));
    }
    select.hidden = true;
    box.append(select);
    select.sync = sync;
    select.box = box;
    sync();
    return box;
  };
  // the day: quick buttons for the next days, and the calendar for any other day
  const quickDays = el('div', { class: 'choices c3' });
  const dayButtons = [0, 1, 2].map((plus) => {
    const iso = addDays(todayInJerusalem(), plus);
    return el('button', { type: 'button', class: 'choice', 'data-value': iso, onclick: () => {
      date.value = iso;
      date.dispatchEvent(new Event('input', { bubbles: true }));
    } }, plus === 0 ? 'היום' : plus === 1 ? 'מחר' : `יום ${DAYS[weekdayOf(iso)]}`);
  });
  quickDays.append(...dayButtons);
  // The phone's own date field writes the date as month/day/year, so the field shows day/month/year and the calendar sits invisibly on top of it.
  const dateText = el('span', { class: 'date-text' }, 'dd/mm/yyyy');
  const dateField = el('div', { class: 'date-field' }, dateText, icon('cal', 22), date);
  date.addEventListener('click', () => { try { date.showPicker?.(); } catch { /* the field opens itself */ } });
  const datePick = el('div', { class: 'date-pick' }, quickDays, dateField);
  date.sync = () => {
    dayButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.value === date.value)));
    dateText.textContent = date.value ? fullDate(date.value) : 'dd/mm/yyyy';
    dateText.classList.toggle('empty', !date.value);
  };
  // the number of seats: a stepper, because it is a small number and not free text
  const step = (by) => {
    const next = Math.min(8, Math.max(1, (Number(seats.value) || (by > 0 ? 0 : 2)) + by));
    seats.value = String(next);
    seats.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const stepper = el('div', { class: 'stepper' },
    el('button', { type: 'button', class: 'step', 'aria-label': 'פחות מקומות', onclick: () => step(-1) }, icon('minus', 22)),
    seats,
    el('button', { type: 'button', class: 'step', 'aria-label': 'עוד מקום', onclick: () => step(1) }, icon('plus', 22)));
  seats.box = stepper;
  date.box = datePick;

  // The time is always 24 hours (the phone's own time field writes AM/PM): a sheet with the hours and the minutes as buttons.
  const pad = (value) => String(value).padStart(2, '0');
  const timeText = el('span', { class: 'date-text empty' }, 'HH:MM');
  const timeField = el('button', { type: 'button', class: 'date-field time-field', 'aria-haspopup': 'dialog', onclick: () => openTime() }, timeText, icon('clock', 22));
  time.box = timeField;
  time.sync = () => {
    timeText.textContent = time.value || 'HH:MM';
    timeText.classList.toggle('empty', !time.value);
  };
  let pickedHour = null;
  let pickedMinute = 0;
  const hourButtons = Array.from({ length: 24 }, (_, hour) => el('button', { type: 'button', class: 'choice sm', onclick: () => { pickedHour = hour; paint(); } }, pad(hour)));
  const minuteButtons = Array.from({ length: 12 }, (_, i) => el('button', { type: 'button', class: 'choice sm', onclick: () => { pickedMinute = i * 5; paint(); } }, pad(i * 5)));
  const timeShown = el('p', { class: 'time-shown' });
  const timeOk = el('button', { type: 'button', class: 'btn primary block', onclick: () => {
    time.value = `${pad(pickedHour)}:${pad(pickedMinute)}`;
    time.dispatchEvent(new Event('input', { bubbles: true }));
    closeTime();
  } }, 'אישור');
  const paint = () => {
    hourButtons.forEach((b, hour) => b.setAttribute('aria-pressed', String(hour === pickedHour)));
    minuteButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i * 5 === pickedMinute)));
    timeShown.textContent = pickedHour === null ? 'בחרו שעה' : `${pad(pickedHour)}:${pad(pickedMinute)}`;
    timeOk.disabled = pickedHour === null;
  };
  const closeTime = () => { timeSheet.hidden = true; timeField.focus(); };
  const timeSheet = el('div', { class: 'sheet-bk', hidden: true, onclick: (event) => { if (event.target === timeSheet) closeTime(); } },
    el('div', { class: 'menu', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'בחירת שעה' },
      el('div', { class: 'menu-hd' }, el('h2', { class: 't2' }, 'באיזו שעה?'),
        el('button', { type: 'button', class: 'menu-x', 'aria-label': 'סגירה', onclick: closeTime }, icon('x', 22))),
      timeShown,
      el('p', { class: 'bs' }, 'שעה'), el('div', { class: 'time-grid', dir: 'ltr' }, hourButtons),
      el('p', { class: 'bs' }, 'דקות'), el('div', { class: 'time-grid', dir: 'ltr' }, minuteButtons),
      timeOk));
  document.querySelector('.app').append(timeSheet);
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !timeSheet.hidden) closeTime(); });
  function openTime() {
    const [hour, minute] = (time.value || '').split(':').map(Number);
    pickedHour = Number.isInteger(hour) ? hour : null;
    pickedMinute = Number.isInteger(minute) ? minute : 0;
    paint();
    timeSheet.hidden = false;
  }

  const dayHint = el('p', { class: 'cap mut' });
  const childLine = el('p', { class: 'bsm' });
  const saveNote = el('p', { class: 'err', role: 'alert' });
  const saveButton = el('button', { type: 'submit', class: 'btn primary block' }, 'אישור ושמירה');
  const areaField = field('area', 'אזור', choices(area, 2), 'pin');
  const rideForm = el('form', { class: 'card', hidden: true, novalidate: true },
    el('h2', { class: 't3' }, 'בדקו ותקנו'),
    field('activity', 'חוג', choices(activity, 3), 'ball'), field('direction', 'כיוון', choices(direction, 2), 'car'),
    field('date', 'תאריך', datePick, 'cal'), dayHint, field('time', 'שעה', el('div', {}, timeField, time), 'clock'), areaField,
    field('seats', 'מקומות ברכב', stepper, 'users'), childLine, saveNote, saveButton);

  const mark = (key, isMissing) => {
    const control = controls[key];
    control.classList.toggle('bad', isMissing);
    control.box?.classList.toggle('bad', isMissing);
    rideForm.querySelector(`#${control.id}-missing`).textContent = isMissing ? `חסר: ${NAMES[key]}` : '';
  };

  // the lines that depend on what is in the form now
  const refresh = () => {
    areaField.querySelector('label span').textContent = areaTitle(direction.value);
    dayHint.textContent = date.value ? hebrewDate(date.value) : '';
    [activity, direction, area, date, time].forEach((control) => control.sync?.());
    const child = childFor(activity.value);
    const total = Number(seats.value);
    childLine.textContent = child && total >= 2 ? `מקום תפוס: ${child.name} · מקומות פנויים: ${total - 1}`
      : child ? `${child.name} נוסע בהסעה, ולכן צריך לפחות 2 מקומות` : '';
  };
  rideForm.addEventListener('input', (event) => {
    const key = Object.keys(controls).find((k) => controls[k] === event.target);
    if (key) mark(key, !event.target.value);
    saveNote.textContent = '';
    refresh();
  });

  // the ride form, filled from what Ridi read
  const fillForm = ({ data: found, missing }) => {
    activity.value = found.activity_id;
    if (!activity.value) activity.value = me.activity_id;
    direction.value = found.direction ?? '';
    date.value = found.date ?? '';
    time.value = (found.time ?? '').slice(0, 5);
    area.value = found.area_id ?? '';
    seats.value = found.seats ?? '';
    Object.keys(controls).forEach((key) => mark(key, missing.includes(key)));
    saveNote.textContent = '';
    refresh();
    rideForm.hidden = false;
    rideForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // while Ridi works: a bubble with moving dots, and a longer sentence when the answer takes its time
  const thinking = () => {
    const say = el('p', { class: 'bs' }, 'רידי חושב');
    const node = el('section', { class: 'card reply thinking', role: 'status' },
      el('span', { class: 'ridi ridi-mini', 'aria-hidden': 'true' }, ridi(30)),
      el('div', { class: 'reply-body' }, say, el('span', { class: 'dots', 'aria-hidden': 'true' }, el('i'), el('i'), el('i'))));
    const timers = [
      setTimeout(() => { say.textContent = 'עוד רגע, בודק את זה'; }, 5000),
      setTimeout(() => { say.textContent = 'זה לוקח קצת יותר מהרגיל, עוד רגע'; }, 12000),
      setTimeout(() => { say.textContent = 'השירות איטי עכשיו. אפשר לחכות עוד קצת או לנסות שוב'; }, 20000),
    ];
    return { node, stop: () => { timers.forEach(clearTimeout); node.remove(); } };
  };

  // the last request of this conversation, so that "ומה ביום רביעי?" can continue it
  let previous = null;
  const CONTINUES = ['question', 'find_ride', 'manage_request', 'cancel_ride', 'ride_action'];

  // one sorted sentence: the answer replaces `slot` (the dots, or the earlier answer when Ridi asked something back)
  const show = async (found, slot, question = null) => {
    askNote.textContent = '';
    const remember = (answerText) => {
      if (!question) return;
      sent.push({ q: question.slice(0, MAX_TEXT), a: String(answerText ?? '').slice(0, 280) });
      keepHistory(me.id, [...past, ...sent]);
    };
    if (found.intent === 'create_ride' && found.allowed !== false && found.ride) {
      const said = 'מילאתי את פרטי ההסעה בטופס שמתחת. בדקו ואשרו.';
      slot.replaceWith(ridiSays(said));
      remember(said);
      fillForm(found.ride);
      return;
    }
    let node = null;
    try {
      node = await buildReply(found, { me, lists, rerun: (next) => show(next, node) });
    } catch { /* reported below */ }
    if (!node) { slot.replaceWith(ridiSays(NOT_LOADED)); return; }
    if (CONTINUES.includes(found.intent)) {
      const { intent, topic, child_name, activity_id, direction, faq_key, date } = found;
      previous = { intent, topic, child_name, activity_id, direction, faq_key, date };
    }
    remember(node.querySelector('.bs')?.textContent);
    rideForm.hidden = true;
    slot.replaceWith(node);
    node.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  askForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (askButton.disabled) return; // one question at a time
    askNote.textContent = '';
    const question = text.value.trim();
    if (!question) { askNote.textContent = 'כתבו לרידי מה אתם צריכים.'; return; }
    askButton.disabled = true;
    askButton.classList.add('busy');
    const wait = thinking();
    const bubble = mine(question);
    chat.append(bubble, wait.node); // the text field empties, like after sending a chat message
    text.value = '';
    askButton.classList.add('idle');
    bubble.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    let answer = null;
    try {
      const { data } = await client.auth.getSession();
      answer = await callApi('/api/agent', { text: question, previous }, data.session?.access_token);
    } catch { /* reported below */ }
    askButton.disabled = false;
    askButton.classList.remove('busy');
    if (!answer?.ok) { // nothing was sent: take the bubble back and give the sentence back to the parent
      wait.stop();
      bubble.remove();
      text.value = question;
      askButton.classList.remove('idle');
      askNote.textContent = answer?.message ?? 'אין תשובה מהשרת. נסו שוב.';
      return;
    }
    await show(answer, wait.node, question); // the dots stay until the answer is drawn
    wait.stop();
  });

  rideForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const empty = Object.keys(controls).filter((key) => !controls[key].value);
    Object.keys(controls).forEach((key) => mark(key, empty.includes(key)));
    const total = Number(seats.value);
    const child = childFor(activity.value);
    let problem = '';
    if (empty.length) problem = 'השלימו את השדות המסומנים.';
    else if (isPast(date.value, time.value)) problem = 'התאריך והשעה כבר עברו.';
    else if (!Number.isInteger(total) || total < 1 || total > 8) problem = 'מקומות ברכב: מספר בין 1 ל-8.';
    else if (child && total < 2) problem = 'כשהילד נוסע בהסעה צריך לפחות שני מקומות ברכב.';
    saveNote.textContent = problem;
    if (problem) return;

    saveButton.disabled = true;
    saveButton.textContent = 'שומרים…';
    let saved = null;
    try {
      const { data, error } = await client.from('rides').insert({
        direction: direction.value,
        activity_id: activity.value,
        ride_date: date.value,
        ride_time: time.value,
        driver_id: me.id,
        area_id: area.value,
        driver_child_id: child?.id ?? null,
        seats_total: total,
        seats_free: child ? total - 1 : total,
        status: 'open',
      }).select(COLUMNS).single();
      if (!error) saved = data;
    } catch { /* reported below */ }
    saveButton.disabled = false;
    saveButton.textContent = 'אישור ושמירה';
    if (!saved) { saveNote.textContent = 'ההסעה לא נשמרה. נסו שוב.'; return; }
    showSaved(saved);
  });

  function showSaved(ride) {
    const line = (label, value) => el('div', { class: 'kv' }, el('span', { class: 'mut' }, label), el('span', {}, value));
    const child = me.children.find((c) => c.id === ride.driver_child_id);
    const card = el('section', { class: 'card', role: 'status', tabindex: -1 },
      el('h2', { class: 't3 done' }, '✓ ההסעה נשמרה'),
      line('חוג', activityName(ride.activity_id)),
      line('כיוון', directionName(ride.direction)),
      line('תאריך', hebrewDate(ride.ride_date)),
      line('שעה', ride.ride_time.slice(0, 5)),
      line(areaTitle(ride.direction), areaName(ride.area_id)),
      child && line('מקום תפוס', child.name),
      line('מקומות פנויים', String(ride.seats_free)),
      el('a', { class: 'btn secondary block', href: MANUAL ? 'open-ride.html' : 'new-ride.html' }, 'פתיחת הסעה נוספת'));
    content.replaceChildren(card, el('a', { class: 'btn secondary block', href: 'home.html' }, icon('goback', 18), 'חזרה לבית'));
    card.focus();
  }

  if (MANUAL) {
    if (!me.can_drive) {
      content.append(el('section', { class: 'card' }, el('p', { class: 'mut' }, 'עוד לא מורשים להסיע. מנהל החוג צריך לאשר את הרישיון, הביטוח ובדיקת הרקע.')));
      return;
    }
    const heading = rideForm.querySelector('h2');
    heading.textContent = 'פרטי ההסעה';
    // the X, like on Ridi's screen: closes the screen and returns to the one the user came from
    const top = el('div', { class: 'ask-hd' });
    heading.before(top);
    top.append(heading, el('button', { type: 'button', class: 'menu-x', 'aria-label': 'סגירה', onclick: leave }, icon('x', 22)));
    rideForm.hidden = false;
    activity.value = me.activity_id && activities.some((a) => a.id === me.activity_id) ? me.activity_id : activities[0]?.id;
    refresh();
    content.append(rideForm);
  } else {
    content.append(chat, askForm, ...(tips ? [tips] : []), rideForm, ...(earlier ? [earlier] : []));
  }

  // opened from a card that has no ride yet: the activity and the date arrive filled in
  const params = new URLSearchParams(location.search);
  const wantedDate = params.get('date');
  if (me.can_drive && activities.some((a) => a.id === params.get('activity')) && /^\d{4}-\d{2}-\d{2}$/.test(wantedDate ?? '')) {
    activity.value = params.get('activity');
    date.value = wantedDate;
    rideForm.hidden = false;
    refresh();
  }
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: MANUAL ? 'פתיחת הסעה' : 'אני רידי, סוכן ה-AI החכם שלך', me, nav: 'rides', noRidi: !MANUAL });
  if (!MANUAL) {
    const title = document.querySelector('.pgttl h1');
    title?.classList.add('ridi-title');
    document.querySelector('.pgttl')?.classList.add('pgttl-fix'); // the title row stays under the header while the chat scrolls
    title?.append(el('span', { class: 'ridi ridi-mini' }, ridi(30)));
  }
  start(me, content, lists);
} catch {
  showLoadError();
}
