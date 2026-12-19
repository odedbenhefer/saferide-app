// The activity cards of a parent's screens: a card per child, activity and date,
// with the fitting ride of each direction (ARCHITECTURE 5.5).
import { el, icon, hebrewDay, shortDate } from './dom.js';
import { summary, isVerified, groupByWeek } from './matching.js';
import { weekdayOf, weekStart, addDays, todayInJerusalem } from '../shared/dates.js';

const opened = new Map(); // card key -> open? Kept in memory only, so a reload returns to the default.
const TONES = { basketball: 'sky', judo: 'aqua', art: 'blush' };

const seatsText = (n) => (n === 1 ? 'מקום פנוי אחד' : `${n} מקומות פנויים`);

function rideRow(label, rides, areaName, missing) {
  if (!rides.length) return el('div', { class: 'ride-row empty' }, el('span', { class: 'dir' }, label), el('span', { class: 'mut' }, missing));
  const [first, ...others] = rides;
  return el('div', { class: 'ride-row' },
    el('span', { class: 'dir' }, label),
    el('div', { class: 'rr-main' },
      el('div', { class: 'name' }, first.driver?.full_name ?? 'מסיע'),
      el('div', { class: 'bsm mut' }, `${first.ride_time.slice(0, 5)} · ${areaName[first.area_id] ?? first.area_id} · ${seatsText(first.seats_free)}`),
      others.length ? el('div', { class: 'cap mut' }, others.length === 1 ? 'ועוד אפשרות אחת' : `ועוד ${others.length} אפשרויות`) : null),
    isVerified(first.driver) ? el('span', { class: 'chip ok' }, '✓ מאומת') : null);
}

export function renderCard(card, { lists, me, showChild, openByDefault }) {
  const bodyId = `card-${card.key.replace(/[^a-z0-9]/gi, '-')}`;
  const isOpen = () => opened.get(card.key) ?? openByDefault;
  const day = `יום ${hebrewDay(weekdayOf(card.date))} · ${shortDate(card.date)}`;
  const summaryLine = el('span', { class: 'bsm mut' }, summary(card));
  const body = el('div', { class: 'act-body', id: bodyId });
  const chevron = icon('chevron', 22);
  const head = el('button', { type: 'button', class: 'act-hd', 'aria-controls': bodyId }, 
    el('span', { class: `av ${TONES[card.activity.id] ?? 'lilac'}`, 'aria-hidden': 'true' }, card.activity.name.charAt(0)),
    el('span', { class: 'act-ttl' },
      el('span', { class: 't3' }, card.activity.name),
      el('span', { class: 'bsm mut' }, showChild ? `${day} · ${card.child.name}` : day),
      summaryLine),
    el('span', { class: 'chev' }, chevron));
  const apply = () => {
    const open = isOpen();
    head.setAttribute('aria-expanded', String(open));
    head.setAttribute('aria-label', `${card.activity.name}, ${day}, ${open ? 'פתוח. לחצו לקיפול.' : 'מקופל. לחצו לפתיחה.'}`);
    body.hidden = !open;
    summaryLine.hidden = open;
    chevron.classList.toggle('up', open);
  };
  head.addEventListener('click', () => { opened.set(card.key, !isOpen()); apply(); });

  if (card.state === 'join') {
    body.append(
      el('p', { class: 'why bsm' }, `מתאים ל${card.child.name}: חוג ${card.activity.name}, אזור ${lists.areaName[card.child.area_id]}, יום ${hebrewDay(weekdayOf(card.date))}.`),
      rideRow('הלוך', card.to, lists.areaName, 'אין עדיין הסעת הלוך'),
      rideRow('חזור', card.from, lists.areaName, 'אין עדיין הסעת חזור'));
  } else {
    const prefill = `new-ride.html?activity=${encodeURIComponent(card.activity.id)}&date=${card.date}`;
    body.append(
      el('p', { class: 'mut' }, 'אין עדיין הסעות. כשתיפתח הסעה היא תופיע כאן.'),
      me.can_drive
        ? el('a', { class: 'btn primary block', href: prefill }, 'פתיחת הסעה')
        : el('button', { type: 'button', class: 'btn block', disabled: true }, 'עוד לא מורשים להסיע'));
  }
  apply();
  return el('section', { class: 'card act' }, head, body);
}

const weekTitle = (index) => (index === 1 ? 'שבוע הבא' : index === 2 ? 'בעוד שבועיים' : '');
const section = (title, range, cards, ctx, openByDefault) => el('section', { class: 'wk' },
  el('h2', { class: 'sec-t' }, title, range ? el('span', { class: 'cap mut' }, range) : null),
  el('div', { class: 'stack' }, cards.map((card) => renderCard(card, { ...ctx, openByDefault }))));

// only: 'week' (this week), 'future' (the weeks after), or nothing (both, with a title for this week).
export function renderCardList(cards, ctx, { only, empty, more } = {}) {
  const { thisWeek, later } = groupByWeek(cards, ctx.now);
  const today = todayInJerusalem(ctx.now);
  const parts = [];
  if (only !== 'future' && thisWeek.length) parts.push(only ? el('div', { class: 'stack' }, thisWeek.map((c) => renderCard(c, { ...ctx, openByDefault: true })))
    : section('השבוע', '', thisWeek, ctx, true));
  if (only !== 'week') {
    for (const group of later) {
      const start = addDays(weekStart(today), group.index * 7);
      const range = `${shortDate(start)}–${shortDate(addDays(start, 6))}`;
      parts.push(section(weekTitle(group.index) || range, weekTitle(group.index) ? range : '', group.cards, ctx, false));
    }
    if (more && later.length) parts.push(el('button', { type: 'button', class: 'btn secondary block', onclick: more }, 'הצגת עוד 4 שבועות'));
  }
  return parts.length ? el('div', { class: 'stack' }, parts) : el('p', { class: 'mut empty-msg' }, empty ?? 'אין כאן מועדים.');
}
