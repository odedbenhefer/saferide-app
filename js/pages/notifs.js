// Notifications and the shared message board. A card is a query over the requests, not a table (ARCHITECTURE 3.5):
// "request approved" for the parent of the child, "new join request" for the driver whose ride is asked for.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, icon, tabs, hebrewDay, shortDate } from '../dom.js';
import { createBoard } from '../talk.js';
import { fetchRequests, fetchDriverRequests, fetchPeople } from '../requests.js';
import { requestState, REQUEST_TEXT } from '../../shared/rules.js';
import { requestRow, stateTone } from '../cards.js';
import { pendingBlock, waitingFor } from '../driver.js';
import { visibleEntries } from '../children.js';
import { approvedByDriver, approvedKey, waitingKey, readSeen, announce, countBoard, markAlertsSeen, markBoardRead, bell, setBell } from '../alerts.js';
import { weekdayOf, todayInJerusalem } from '../../shared/dates.js';

// the head of a notification card: icon square, title and the line under it (as in the prototype)
const head = (kind, iconName, title, meta) => el('div', { class: 'act-top' }, el('div', { class: `actic ${kind}`, 'aria-hidden': 'true' }, icon(iconName, 26)),
  el('div', { class: 'grow' }, el('h2', { class: 't3' }, title), el('p', { class: 'bsm mut' }, meta)));

function approvedCard(request, me, lists) {
  const child = me.children.find((c) => c.id === request.child_id);
  const state = requestState(request);
  return el('section', { class: 'card' },
    head('ok', 'check', 'בקשת הצטרפות אושרה', `${child?.name ?? ''} · ${lists.activityName[request.out.activity_id] ?? ''} · יום ${hebrewDay(weekdayOf(request.out.ride_date))}, ${shortDate(request.out.ride_date)}`),
    requestRow('הלוך', request.out, request.status_out, request.parent_id, lists.areaName),
    requestRow('חזור', request.back, request.status_back, request.parent_id, lists.areaName),
    el('p', { class: `sub-state ${stateTone(state)}` }, REQUEST_TEXT[state]));
}

bell.locked = true; // the bell follows the tabs of this screen
try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const params = new URLSearchParams(location.search);
  const today = todayInJerusalem();

  let mine = [];
  let driverRequests = [];
  let people = { child: {}, parent: {} };
  let approved = [];
  let notice = null;
  const load = async () => {
    const asked = fetchRequests(client, me.children); // the parent's own requests and the rides below are asked at the same time
    const names = me.can_drive ? fetchPeople(client) : null;
    if (me.can_drive) {
      const { data, error } = await client.from('rides')
        .select('id,direction,activity_id,ride_date,ride_time,area_id,driver_id,driver_child_id,seats_total,seats_free,status')
        .eq('driver_id', me.id).in('status', ['open', 'full']).gte('ride_date', today).order('ride_date').order('ride_time');
      if (error) throw error;
      mine = data;
      [driverRequests, people] = await Promise.all([fetchDriverRequests(client, mine.map((r) => r.id)), names]);
    }
    approved = (await asked).filter((r) => r.out.ride_date >= today && requestState(r) !== 'rejected' && approvedByDriver(r));
  };
  await load();

  const onResult = async ({ ok, message, reload = true }) => {
    setTimeout(announce, 600);
    notice = { ok, message };
    if (ok || reload) { try { await load(); } catch { /* keep what is on screen */ } }
    draw();
  };

  const board = createBoard({ me, lists });
  // the numbers on the tabs, as they were when the screen opened (the same ones the bell showed); a tab's number goes when it was read
  const fresh = { alerts: 0, talk: 0 };
  const shownApproved = () => {
    const kids = new Set(visibleEntries(me.children).map((c) => c.id));
    return approved.filter((r) => kids.has(r.child_id));
  };
  const newRequests = () => mine.flatMap((ride) => waitingFor(driverRequests, ride).map((request) => ({ request, ride })));

  const newRequestCard = ({ request, ride }) => {
    const child = people.child[request.child_id] ?? 'ילד';
    return el('section', { class: 'card' },
      head('wait', 'users', 'בקשת הצטרפות חדשה', `${lists.activityName[ride.activity_id] ?? ''} · יום ${hebrewDay(weekdayOf(ride.ride_date))}, ${shortDate(ride.ride_date)} · ${ride.ride_time.slice(0, 5)}`),
      pendingBlock(request, ride, { lists, people, onResult }));
  };

  const alerts = () => {
    const cards = [...newRequests().map(newRequestCard), ...shownApproved().map((r) => approvedCard(r, me, lists))];
    const list = cards.length ? el('div', { class: 'stack' }, cards)
      : el('section', { class: 'card' }, el('p', { class: 'mut' }, 'אין התראות חדשות. כשבקשת הצטרפות תאושר או הסעה תשתנה, זה יופיע כאן.'));
    return notice ? el('div', { class: 'stack' }, el('p', { class: `notice ${notice.ok ? 'ok' : 'err'}`, role: 'status' }, notice.message), list) : list;
  };
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'התראות', me, nav: 'notifs', onFilter: () => { board.redraw(); draw(); } });
  let view;
  let current = params.get('tab') === 'talk' ? 'talk' : 'alerts';
  let shown = null;
  const draw = () => {
    view = tabs([
      { id: 'alerts', label: 'התראות', badge: fresh.alerts, render: alerts },
      { id: 'talk', label: 'לוח הודעות שיתופי', badge: fresh.talk, render: () => board.node },
    ], current, (id) => {
      // leaving a tab that was read: its number goes
      if (shown && shown !== id) { fresh[shown] = 0; view?.node.querySelector(`.tab[data-id="${shown}"] .badge`)?.remove(); }
      shown = id;
      current = id;
      seen();
      setBell(fresh.alerts + fresh.talk);
    });
    content.replaceChildren(view.node);
  };
  // what the open tab shows is read: the alerts (new requests and approvals), or the board. The bell of the bottom bar goes down with it.
  const seen = () => {
    if (current === 'talk') markBoardRead(me);
    else markAlertsSeen(me, [...approved.map(approvedKey), ...mine.flatMap((ride) => waitingFor(driverRequests, ride).map((request) => waitingKey(request, ride)))]);
  };
  const unseen = readSeen(me);
  fresh.alerts = shownApproved().filter((r) => !unseen.has(approvedKey(r))).length
    + mine.flatMap((ride) => waitingFor(driverRequests, ride).filter((request) => !unseen.has(waitingKey(request, ride)))).length;
  fresh.talk = await countBoard(me).catch(() => 0);
  draw();
  if (params.get('focus') === '1' && params.get('tab') === 'talk') board.focus();
} catch {
  showLoadError();
}
