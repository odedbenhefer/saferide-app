// The activity cards of a parent's screens: a card per child, activity and date,
// with the fitting ride of each direction, or the state of the request (ARCHITECTURE 5.5).
import { el, icon, avatar, hebrewDay, shortDate, statusChip, dirChip } from './dom.js';
import { summary, groupByWeek, requestAvailability } from './matching.js';
import { REQUEST_TEXT } from '../shared/rules.js';
import { weekdayOf, weekStart, addDays, todayInJerusalem } from '../shared/dates.js';

const opened = new Map(); // card key -> open? Kept in memory only, so a reload returns to the default.

const seatsText = (n) => (n === 1 ? 'מקום פנוי אחד' : `${n} מקומות פנויים`);

export const STATUS_CHIP = {
  pending: ['wait', 'clock', 'ממתינה'],
  approved: ['ok', 'check', 'אושרה'],
  rejected: ['no', 'x', 'נדחתה'],
};
// The colour of a status line: settled is green, waiting (or a direction still missing) is yellow, rejected is red.
export const stateTone = (state) => ({ settled: 'ok', pending: 'wait', missing_out: 'wait', missing_back: 'wait', rejected: 'no' })[state] ?? '';
export const ACTIVITY_ICON = { basketball: 'ball', judo: 'judo', art: 'palette' };
const rowTone = (label) => (label === 'הלוך' ? 'out' : 'back');
const driverAvatar = (driver, label) => avatar(driver, label === 'הלוך' ? 'sky' : 'peach');

// One direction of a request: the ride, the driver, and the status of that direction.
export function requestRow(label, ride, status, parentId, areaName) {
  const own = ride.driver_id === parentId;
  const state = own ? statusChip('ok', 'check', 'הילד בהסעה שלך') : statusChip(...STATUS_CHIP[status]);
  return el('div', { class: `rrow ${rowTone(label)}` }, driverAvatar(ride.driver, label),
    el('div', { class: 'meta' }, el('span', { class: 'bs' }, ride.driver?.full_name ?? 'מסיע'),
      el('span', { class: 'cap mut' }, `${ride.ride_time.slice(0, 5)} · ${areaName[ride.area_id] ?? ride.area_id}`),
      el('div', { class: 'sub' }, state)),
    dirChip(label));
}

function rideRow(label, rides, areaName, missing, mine) {
  if (mine) {
    return el('div', { class: `rrow ${rowTone(label)}` },
      el('span', { class: 'av empty ok', 'aria-hidden': 'true' }, icon('check', 18)),
      el('div', { class: 'meta' }, el('span', { class: 'bs' }, 'הילד כבר בהסעה שלך'),
        el('span', { class: 'cap mut' }, `${mine.ride_time.slice(0, 5)} · ${areaName[mine.area_id] ?? mine.area_id}`),
        el('div', { class: 'sub' }, statusChip('ok', 'check', 'מסודר'))),
      dirChip(label));
  }
  if (!rides.length) {
    return el('div', { class: 'rrow empty' }, el('span', { class: 'av empty', 'aria-hidden': 'true' }, icon('minus', 18)),
      el('div', { class: 'meta grow' }, el('span', { class: 'bsm mut' }, missing)), dirChip(label));
  }
  const [first, ...others] = rides;
  return el('div', { class: `rrow ${rowTone(label)}` }, driverAvatar(first.driver, label),
    el('div', { class: 'meta' },
      el('span', { class: 'bs' }, first.driver?.full_name ?? 'מסיע'),
      el('span', { class: 'cap mut' }, `${first.ride_time.slice(0, 5)} · ${areaName[first.area_id] ?? first.area_id} · ${seatsText(first.seats_free)}`),
      // An open ride the child is not in yet: the red chip says the child has no ride in this direction (a state the parent must notice). (A green "verified" chip here read as if the child was settled.)
      el('div', { class: 'sub' },
        statusChip('no', 'minus', 'ללא הסעה'),
        others.length ? el('span', { class: 'cap mut' }, others.length === 1 ? 'ועוד אפשרות אחת' : `ועוד ${others.length} אפשרויות`) : null)),
    dirChip(label));
}

export function renderCard(card, { lists, me, showChild, openByDefault }) {
  const bodyId = `card-${card.key.replace(/[^a-z0-9]/gi, '-')}`;
  const isOpen = () => opened.get(card.key) ?? openByDefault;
  const day = `יום ${hebrewDay(weekdayOf(card.date))}, ${shortDate(card.date)}`;
  const summaryTone = REQUEST_TEXT[card.state] ? stateTone(card.state) : '';
  const summaryLine = el('span', { class: summaryTone ? `bsm sub-state ${summaryTone}` : 'bsm mut' }, summary(card));
  const body = el('div', { class: 'act-body', id: bodyId });
  const chevron = icon('chevron', 22);
  const head = el('button', { type: 'button', class: 'act-hd', 'aria-controls': bodyId },
    el('span', { class: 'actic', 'aria-hidden': 'true' }, icon(ACTIVITY_ICON[card.activity.id] ?? 'ball', 26)),
    el('span', { class: 'act-ttl' },
      el('span', { class: 't3' }, `חוג ${card.activity.name}`),
      el('span', { class: 'bsm mut' }, showChild ? `${day} · ${card.child.name}` : day),
      summaryLine),
    el('span', { class: 'chev' }, chevron));
  const apply = () => {
    const open = isOpen();
    head.setAttribute('aria-expanded', String(open));
    head.setAttribute('aria-label', `${card.activity.name}, ${day}, ${summary(card)}, ${open ? 'פתוח. לחצו לקיפול.' : 'מקופל. לחצו לפתיחה.'}`);
    body.hidden = !open;
    summaryLine.hidden = open;
    chevron.classList.toggle('up', open);
  };
  head.addEventListener('click', () => { opened.set(card.key, !isOpen()); apply(); });

  const { request } = card;
  if (request) {
    body.append(
      el('p', { class: `sub-state ${stateTone(card.state)}` }, REQUEST_TEXT[card.state]),
      requestRow('הלוך', request.out, request.status_out, request.parent_id, lists.areaName),
      requestRow('חזור', request.back, request.status_back, request.parent_id, lists.areaName));
  }
  if (request && card.state !== 'rejected') {
    // the request is shown above, there is nothing more to ask for
  } else if (card.state === 'join' || card.state === 'rejected' || card.mine.to || card.mine.from) {
    const can = requestAvailability(card);
    body.append(
      request ? el('p', { class: 'bsm mut' }, 'אפשר לבחור הסעות אחרות ולשלוח בקשה חדשה.')
        : el('p', { class: 'why' }, icon('sparkle', 18), el('span', {}, `מתאים ל${card.child.name}: חוג ${card.activity.name}, אזור ${lists.areaName[card.child.area_id]}, יום ${hebrewDay(weekdayOf(card.date))}.`)),
      rideRow('הלוך', card.to, lists.areaName, 'אין עדיין הסעת הלוך', card.mine.to),
      rideRow('חזור', card.from, lists.areaName, 'אין עדיין הסעת חזור', card.mine.from),
      can.ok
        ? el('a', { class: 'btn primary block', href: `request.html?child=${encodeURIComponent(card.child.id)}&date=${card.date}` }, 'בקשת הצטרפות')
        : el('div', {}, el('button', { type: 'button', class: 'btn block', disabled: true }, 'בקשת הצטרפות'),
          el('p', { class: 'bsm help', role: 'status' }, can.why)));
  } else {
    const prefill = `open-ride.html?activity=${encodeURIComponent(card.activity.id)}&date=${card.date}`;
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
      const range = `${shortDate(start)} עד ${shortDate(addDays(start, 6))}`;
      parts.push(section(weekTitle(group.index) || range, weekTitle(group.index) ? range : '', group.cards, ctx, false));
    }
    if (more && later.length) parts.push(el('button', { type: 'button', class: 'btn secondary block', onclick: more }, 'הצגת עוד 4 שבועות'));
  }
  return parts.length ? el('div', { class: 'stack' }, parts) : el('p', { class: 'mut empty-msg' }, empty ?? 'אין כאן מועדים.');
}
