// The join request: choose an outbound and a return ride, then send one request for both (ARCHITECTURE 5.5, features 11 to 13, 32).
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, avatar, hebrewDay, shortDate, statusChip } from '../dom.js';
import { fetchOpenRides, buildCards, isVerified } from '../matching.js';
import { fetchRequests, fetchOwnChildRides } from '../requests.js';
import { ACTIVITY_ICON, stateTone } from '../cards.js';
import { REQUEST_TEXT } from '../../shared/rules.js';
import { weekdayOf } from '../../shared/dates.js';

const seatsText = (n) => (n === 1 ? 'מקום פנוי אחד' : `${n} מקומות פנויים`);
const status = (ok, yes, no) => statusChip(ok ? 'ok' : 'none', ok ? 'check' : 'x', ok ? yes : no);

// Who drives: photo, name, the group verification and the two main documents. An unverified driver is shown in grey.
function driverBlock(driver, activityName) {
  const verified = isVerified(driver);
  return el('div', { class: 'stack', style: 'gap:8px' },
    el('div', { class: 'row' }, avatar(driver, 'sky'),
      el('div', {}, el('div', { class: 'name t3' }, driver?.full_name ?? 'מסיע'),
        el('div', { class: 'cap mut' }, `חוג ${activityName}`))),
    el('div', { class: 'chips' },
      verified ? statusChip('verified', 'shield', 'מאומת על ידי החוג') : statusChip('none', 'minus', 'הורה לא מאומת'),
      status(driver?.license_status === 'verified', 'רישיון מאומת', 'רישיון לא מאומת'),
      status(driver?.insurance_status === 'verified', 'ביטוח מאומת', 'ביטוח לא מאומת')));
}

// the direction heading is a large chip, as in the prototype
const heading = (name) => (name === 'out' ? statusChip('out', 'out', 'הלוך · אל החוג', true) : statusChip('back', 'back', 'חזור · הביתה', true));

function directionSection({ name, rides, mine, lists, activityName }) {
  const title = el('h2', { class: 'sec-t' }, heading(name));
  if (mine) {
    return el('section', { class: 'dirbox plain' }, title,
      el('div', { class: 'pick fixed' }, el('div', {},
        el('div', { class: 'name t3' }, 'הילד כבר בהסעה שלך'),
        el('div', { class: 'bsm mut' }, `${mine.ride_time.slice(0, 5)} · ${lists.areaName[mine.area_id] ?? mine.area_id}`)),
      statusChip('ok', 'check', 'מסודר')));
  }
  if (!rides.length) {
    return el('section', { class: 'dirbox plain' }, title, el('p', { class: 'mut' }, name === 'out' ? 'אין עדיין הסעת הלוך' : 'אין עדיין הסעת חזור'));
  }
  return el('fieldset', { class: 'dirbox plain' }, el('legend', { class: 'sec-t' }, heading(name)),
    rides.map((ride) => el('label', { class: 'pick' },
      el('input', { type: 'radio', name, value: ride.id }),
      el('div', { class: 'stack', style: 'gap:8px;flex:1' }, driverBlock(ride.driver, activityName),
        el('div', { class: 'bsm' }, `${ride.ride_time.slice(0, 5)} · ${lists.areaName[ride.area_id] ?? ride.area_id} · ${seatsText(ride.seats_free)}`)))));
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const params = new URLSearchParams(location.search);
  const child = me.children.find((c) => c.id === params.get('child'));
  const activity = lists.activities.find((a) => a.id === child?.activity_id);
  const date = params.get('date') ?? '';
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'בקשת הצטרפות', me, nav: 'home', back: { href: 'home.html', label: 'חזרה לבית' } });
  const home = el('a', { class: 'btn secondary block', href: 'home.html' }, icon('goback', 18), 'חזרה לבית');

  const [rides, requests, own] = child ? await Promise.all([
    fetchOpenRides(client, me, [child]), fetchRequests(client, [child]), fetchOwnChildRides(client, me, [child])]) : [[], [], []];
  const card = child && activity && /^\d{4}-\d{2}-\d{2}$/.test(date)
    ? buildCards({ children: [child], activities: lists.activities, rides, requests, own, meId: me.id, weeks: 26 }).find((c) => c.date === date) : null;

  if (!card) {
    content.append(el('p', { class: 'mut' }, 'לא מצאנו את המועד הזה. חזרו לבית ובחרו מועד.'), home);
  } else if (card.request && card.state !== 'rejected') {
    content.append(el('section', { class: 'card' }, el('p', { class: `sub-state ${stateTone(card.state)}` }, `כבר נשלחה בקשה: ${REQUEST_TEXT[card.state]}`),
      el('p', { class: 'mut' }, 'אפשר לראות אותה בכרטיס החוג בבית.')), home);
  } else {
    const form = el('form', { class: 'stack', novalidate: true });
    const submit = el('button', { type: 'submit', class: 'btn primary block', disabled: true }, 'בקשת הצטרפות');
    const help = el('p', { class: 'bsm help', role: 'status' });
    const note = el('p', { class: 'err', role: 'alert' });
    const when = `יום ${hebrewDay(weekdayOf(date))}, ${shortDate(date)}`;
    const chosen = (name) => form.querySelector(`input[name="${name}"]:checked`)?.value ?? '';
    const ready = () => (card.mine.to || chosen('out')) && (card.mine.from || chosen('back'));
    const refresh = () => {
      submit.disabled = !ready();
      const missing = [!card.mine.to && !card.to.length ? 'אין עדיין הסעת הלוך' : '', !card.mine.from && !card.from.length ? 'אין עדיין הסעת חזור' : ''].filter(Boolean);
      help.textContent = card.mine.to && card.mine.from ? 'הילד כבר בשתי ההסעות שלך.' : missing.length ? missing.join('. ') + '.' : ready() ? '' : 'בחרו הסעת הלוך והסעת חזור.';
    };
    form.append(
      el('section', { class: 'card' },
        el('div', { class: 'act-top' }, el('div', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[activity.id] ?? 'ball', 26)),
          el('div', { class: 'grow' }, el('h2', { class: 't3' }, `חוג ${activity.name}`), el('div', { class: 'bsm mut' }, when))),
        el('div', { class: 'row' }, el('span', { class: 'av blush', 'aria-hidden': 'true' }, child.name.charAt(0)), el('span', { class: 'bs' }, child.name)),
      el('p', { class: 'why' }, icon('sparkle', 18), el('span', {}, `מתאים ל${child.name}: חוג ${activity.name}, אזור ${lists.areaName[child.area_id]}, יום ${hebrewDay(weekdayOf(date))}.`))),
      directionSection({ name: 'out', rides: card.to, mine: card.mine.to, lists, activityName: activity.name }),
      directionSection({ name: 'back', rides: card.from, mine: card.mine.from, lists, activityName: activity.name }),
      submit, help, note);
    form.addEventListener('change', () => { note.textContent = ''; refresh(); });
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!ready()) return;
      const out = card.mine.to ?? card.to.find((r) => r.id === chosen('out'));
      const back = card.mine.from ?? card.from.find((r) => r.id === chosen('back'));
      submit.disabled = true;
      note.textContent = '';
      let error = null;
      try {
        ({ error } = await client.from('join_requests').insert({
          parent_id: me.id, child_id: child.id, out_ride_id: out.id, back_ride_id: back.id,
          status_out: card.mine.to ? 'approved' : 'pending', status_back: card.mine.from ? 'approved' : 'pending',
        }));
      } catch { error = { code: 'network' }; }
      if (error) {
        note.textContent = error.code === '23505' ? 'כבר נשלחה בקשה לאותן הסעות עבור הילד הזה.'
          : error.code === '42501' ? 'אי אפשר לשלוח את הבקשה. ייתכן שאחת ההסעות כבר לא פתוחה. חזרו לבית ובחרו שוב.'
            : 'השליחה לא הצליחה. נסו שוב.';
        refresh();
        return;
      }
      content.replaceChildren(el('section', { class: 'card', tabindex: '-1', id: 'sent' },
        el('p', { class: 'sub-state' }, '✓ הבקשה נשלחה'),
        el('p', { class: 'mut' }, card.mine.to || card.mine.from ? 'הכיוון שבהסעה שלך כבר מסודר. הכיוון השני ממתין לאישור המסיע.'
          : 'שני הכיוונים ממתינים לאישור המסיעים. תראו את המצב בכרטיס החוג בבית.')), home);
      document.getElementById('sent').focus();
    });
    refresh();
    content.append(form);
  }
} catch {
  showLoadError();
}
