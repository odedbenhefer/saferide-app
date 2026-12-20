// Parent home: an activity card for every child, activity and date, this week and later.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs, hebrewDay, shortDate } from '../dom.js';
import { callApi } from '../api.js';
import { weekdayOf } from '../../shared/dates.js';
import { fetchOpenRides, buildCards } from '../matching.js';
import { fetchRequests, fetchOwnChildRides } from '../requests.js';
import { renderCardList } from '../cards.js';
import { distinctChildren, selectedChild, visibleEntries } from '../children.js';

try {
  const me = await requireSession('parent');
  const lists = await loadLists();
  const [rides, requests, own] = me.children.length
    ? await Promise.all([fetchOpenRides(client, me, me.children), fetchRequests(client, me.children), fetchOwnChildRides(client, me, me.children)])
    : [[], [], []];
  // M7: children that arrived safely today or yesterday. The screen does not wait for it (the function can take seconds to wake up):
  // the cards are added when the answer comes. A failed call just shows no card.
  let arrivals = [];
  const BY = { child: 'הילד דיווח', driver: 'המסיע דיווח' };
  const arrivalCard = (a) => el('section', { class: 'arrival-card', role: 'status' },
    el('span', { 'aria-hidden': 'true' }, '✓'),
    el('div', {}, el('div', { class: 't3' }, `${a.child_name} הגיע בבטחה`),
      el('div', { class: 'bsm' }, `${lists.activityName[a.activity_id] ?? a.activity_id} · ${a.direction === 'to' ? 'הלוך' : 'חזור'} · יום ${hebrewDay(weekdayOf(a.ride_date))} ${shortDate(a.ride_date)} · ${a.ride_time}`),
      el('div', { class: 'cap' }, a.by.map((who) => BY[who]).join(' · '))));
  let weeks = 8;
  let view = null;
  let current = 'week';

  const visibleArrivals = () => (selectedChild() === 'all' ? arrivals : arrivals.filter((a) => me.children.some((c) => c.id === a.child_id && c.name === selectedChild())));

  const draw = () => {
    const now = new Date();
    const cards = buildCards({ children: visibleEntries(me.children), activities: lists.activities, rides, requests, own, meId: me.id, weeks, now });
    const ctx = { lists, me, now, showChild: distinctChildren(me.children).length >= 2 && selectedChild() === 'all' };
    view = tabs([
      { id: 'week', label: 'השבוע', render: () => el('div', { class: 'stack' }, ...visibleArrivals().map(arrivalCard), renderCardList(cards, ctx, { only: 'week', empty: 'אין השבוע מועדי חוג.' })) },
      { id: 'future', label: 'חוגים עתידיים', render: () => renderCardList(cards, ctx, { only: 'future', empty: 'אין מועדים עתידיים.',
        more: () => { weeks += 4; draw(); } }) },
    ], current, (id) => { current = id; });
    content.replaceChildren(view.node);
  };

  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'בית', hideTitle: true, me, nav: 'home', onFilter: draw });
  if (!me.children.length) content.append(el('p', { class: 'mut' }, 'אין ילד משויך לחשבון. מנהל החוג משייך ילדים להורים.'));
  else draw();
  if (me.children.length) {
    client.auth.getSession()
      .then(({ data }) => callApi('/api/decide', { action: 'my_arrivals' }, data.session?.access_token))
      .then((answer) => { if (answer.ok && answer.arrivals.length) { arrivals = answer.arrivals; draw(); } })
      .catch(() => { /* no cards */ });
  }
} catch {
  showLoadError();
}
