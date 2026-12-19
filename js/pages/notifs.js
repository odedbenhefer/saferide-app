// Notifications and the shared message board. A request-approved card is a query over the requests, not a table (ARCHITECTURE 3.5).
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, hebrewDay, shortDate } from '../dom.js';
import { createBoard } from '../talk.js';
import { fetchRequests } from '../requests.js';
import { requestState, REQUEST_TEXT } from '../../shared/rules.js';
import { requestRow } from '../cards.js';
import { visibleEntries } from '../children.js';
import { weekdayOf, todayInJerusalem } from '../../shared/dates.js';

// A direction that another parent approved. The direction of the parent's own ride was approved when the ride was opened.
const approvedByDriver = (request) => (request.status_out === 'approved' && request.out.driver_id !== request.parent_id)
  || (request.status_back === 'approved' && request.back.driver_id !== request.parent_id);

function approvedCard(request, me, lists) {
  const child = me.children.find((c) => c.id === request.child_id);
  const state = requestState(request);
  return el('section', { class: 'card' },
    el('h2', { class: 't3' }, 'בקשת הצטרפות אושרה'),
    el('p', { class: 'bsm mut' }, `${child?.name ?? ''} · ${lists.activityName[request.out.activity_id] ?? ''} · יום ${hebrewDay(weekdayOf(request.out.ride_date))} · ${shortDate(request.out.ride_date)}`),
    requestRow('הלוך', request.out, request.status_out, request.parent_id, lists.areaName),
    requestRow('חזור', request.back, request.status_back, request.parent_id, lists.areaName),
    el('p', { class: 'sub-state' }, REQUEST_TEXT[state]));
}

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const params = new URLSearchParams(location.search);
  const today = todayInJerusalem();
  const requests = (await fetchRequests(client, me.children)).filter((r) => r.out.ride_date >= today && requestState(r) !== 'rejected' && approvedByDriver(r));
  const board = createBoard({ me, lists });
  const shown = () => {
    const mine = new Set(visibleEntries(me.children).map((c) => c.id));
    return requests.filter((r) => mine.has(r.child_id));
  };
  const alerts = () => (shown().length ? el('div', { class: 'stack' }, shown().map((r) => approvedCard(r, me, lists)))
    : el('section', { class: 'card' }, el('p', { class: 'mut' }, 'אין התראות חדשות. כשבקשת הצטרפות תאושר או הסעה תשתנה, זה יופיע כאן.')));
  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'התראות', me, nav: 'notifs', onFilter: () => { board.redraw(); draw(); } });
  let view;
  let current = params.get('tab') === 'talk' ? 'talk' : 'alerts';
  const draw = () => {
    view = tabs([
      { id: 'alerts', label: 'התראות', badge: shown().length, render: alerts },
      { id: 'talk', label: 'לוח הודעות שיתופי', render: () => board.node },
    ], current, (id) => { current = id; });
    content.replaceChildren(view.node);
  };
  draw();
  if (params.get('focus') === '1' && params.get('tab') === 'talk') board.focus();
} catch {
  showLoadError();
}
