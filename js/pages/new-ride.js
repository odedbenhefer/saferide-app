// A driver writes a sentence, the AI fills the form, the driver checks it and saves the ride.
import { client } from '../supabase.js';
import { callApi } from '../api.js';
import { requireSession } from '../auth.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, ridi } from '../dom.js';
import { isPast, todayInJerusalem, weekdayOf } from '../../shared/dates.js';

const MAX_TEXT = 300;
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const NAMES = { direction: 'כיוון', date: 'תאריך', time: 'שעה', area_id: 'אזור', seats: 'מקומות' };
const COLUMNS = 'id,direction,activity_id,ride_date,ride_time,area_id,driver_child_id,seats_total,seats_free';

const load = async (path) => (await fetch(path)).json();
const hebrewDate = (iso) => `יום ${DAYS[weekdayOf(iso)]}, ${iso.split('-').reverse().join('.')}`;
const directionName = (value) => (value === 'to' ? 'הלוך, אל החוג' : 'חזור, מהחוג');
const areaTitle = (direction) => ({ to: 'אזור האיסוף', from: 'אזור ההורדה' }[direction] ?? 'אזור');
const option = (value, label) => el('option', { value }, label);
const field = (id, label, control, iconName) => el('div', { class: 'field' },
  el('label', { for: id }, el('span', {}, label), iconName ? icon(iconName) : null), control, el('p', { class: 'err', id: `${id}-missing` }));

function start(me, content, activities, areas) {
  const activityName = (id) => activities.find((a) => a.id === id)?.name ?? id;
  const areaName = (id) => areas.find((a) => a.id === id)?.name ?? id;
  const childFor = (activityId) => me.children.find((c) => c.activity_id === activityId) ?? null;

  const text = el('textarea', { class: 'in', id: 'text', rows: 3, maxlength: MAX_TEXT,
    placeholder: 'למשל: נוסע ביום שני ב-16:30 מרמת אביב אל החוג, יש לי 3 מקומות' });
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

  const activity = el('select', { class: 'in', id: 'activity', name: 'activity' },
    activities.map((a) => option(a.id, a.name)));
  const direction = el('select', { class: 'in', id: 'direction', name: 'direction' },
    option('', 'בחרו'), option('to', directionName('to')), option('from', directionName('from')));
  const date = el('input', { class: 'in', id: 'date', name: 'date', type: 'date', min: todayInJerusalem() });
  const time = el('input', { class: 'in', id: 'time', name: 'time', type: 'time' });
  const area = el('select', { class: 'in', id: 'area', name: 'area' },
    option('', 'בחרו'), areas.map((a) => option(a.id, a.name)));
  const seats = el('input', { class: 'in', id: 'seats', name: 'seats', type: 'number', min: 1, max: 8, inputmode: 'numeric' });
  const controls = { direction, date, time, area_id: area, seats };

  const dayHint = el('p', { class: 'cap mut' });
  const childLine = el('p', { class: 'bsm' });
  const saveNote = el('p', { class: 'err', role: 'alert' });
  const saveButton = el('button', { type: 'submit', class: 'btn primary block' }, 'אישור ושמירה');
  const areaField = field('area', 'אזור', area, 'pin');
  const rideForm = el('form', { class: 'card', hidden: true, novalidate: true },
    el('h2', { class: 't3' }, 'בדקו ותקנו'),
    field('activity', 'חוג', activity, 'ball'), field('direction', 'כיוון', direction, 'car'),
    field('date', 'תאריך', date, 'cal'), dayHint, field('time', 'שעה', time, 'clock'), areaField,
    field('seats', 'מקומות ברכב', seats, 'users'), childLine, saveNote, saveButton);

  const mark = (key, isMissing) => {
    const control = controls[key];
    control.classList.toggle('bad', isMissing);
    rideForm.querySelector(`#${control.id}-missing`).textContent = isMissing ? `חסר: ${NAMES[key]}` : '';
  };

  // the lines that depend on what is in the form now
  const refresh = () => {
    areaField.querySelector('label span').textContent = areaTitle(direction.value);
    dayHint.textContent = date.value ? hebrewDate(date.value) : '';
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

  askForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    askNote.textContent = '';
    if (!text.value.trim()) { askNote.textContent = 'כתבו משפט שמתאר את ההסעה.'; return; }
    askButton.disabled = true;
    askButton.classList.add('busy');
    let answer = null;
    try {
      const { data } = await client.auth.getSession();
      answer = await callApi('/api/ask', { text: text.value }, data.session?.access_token);
    } catch { /* reported below */ }
    askButton.disabled = false;
    askButton.classList.remove('busy');
    if (!answer?.ok) { askNote.textContent = answer?.message ?? 'אין תשובה מהשרת. נסו שוב.'; return; }

    const found = answer.data;
    activity.value = found.activity_id;
    if (!activity.value) activity.value = me.activity_id;
    direction.value = found.direction ?? '';
    date.value = found.date ?? '';
    time.value = found.time ?? '';
    area.value = found.area_id ?? '';
    seats.value = found.seats ?? '';
    Object.keys(controls).forEach((key) => mark(key, answer.missing.includes(key)));
    saveNote.textContent = '';
    refresh();
    rideForm.hidden = false;
    rideForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
      el('a', { class: 'btn secondary block', href: 'new-ride.html' }, 'פתיחת הסעה נוספת'));
    content.replaceChildren(card, el('a', { class: 'btn secondary block', href: 'home.html' }, 'חזרה לבית'));
    card.focus();
  }

  content.append(askForm, rideForm);

  // opened from a card that has no ride yet: the activity and the date arrive filled in
  const params = new URLSearchParams(location.search);
  const wantedDate = params.get('date');
  if (activities.some((a) => a.id === params.get('activity')) && /^\d{4}-\d{2}-\d{2}$/.test(wantedDate ?? '')) {
    activity.value = params.get('activity');
    date.value = wantedDate;
    rideForm.hidden = false;
    refresh();
  }
}

try {
  const me = await requireSession('parent');
  if (!me.can_drive) location.replace('home.html');
  else {
    const [activities, areas] = await Promise.all([load('data/activities.json'), load('data/areas.json')]);
    const content = renderShell({ name: me.full_name, role: 'הורה מסיע', tone: 'sky', title: 'אני רידי, סוכן ה-AI החכם שלך', me, nav: 'rides', noRidi: true });
    const title = document.querySelector('.pgttl h1');
    title?.classList.add('ridi-title');
    title?.append(el('span', { class: 'ridi ridi-mini' }, ridi(30)));
    start(me, content, activities, areas);
  }
} catch {
  showLoadError();
}
