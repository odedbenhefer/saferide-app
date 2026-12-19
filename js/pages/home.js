// Parent home: an activity card for every child, activity and date, this week and later.
import { client } from '../supabase.js';
import { requireSession } from '../auth.js';
import { loadLists } from '../lists.js';
import { renderShell, showLoadError } from '../shell.js';
import { el, tabs } from '../dom.js';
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
  let weeks = 8;
  let view = null;
  let current = 'week';

  const draw = () => {
    const now = new Date();
    const cards = buildCards({ children: visibleEntries(me.children), activities: lists.activities, rides, requests, own, meId: me.id, weeks, now });
    const ctx = { lists, me, now, showChild: distinctChildren(me.children).length >= 2 && selectedChild() === 'all' };
    view = tabs([
      { id: 'week', label: 'השבוע', render: () => renderCardList(cards, ctx, { only: 'week', empty: 'אין השבוע מועדי חוג.' }) },
      { id: 'future', label: 'חוגים עתידיים', render: () => renderCardList(cards, ctx, { only: 'future', empty: 'אין מועדים עתידיים.',
        more: () => { weeks += 4; draw(); } }) },
    ], current, (id) => { current = id; });
    content.replaceChildren(view.node);
  };

  const content = renderShell({ name: me.full_name, role: me.can_drive ? 'הורה מסיע' : 'הורה', tone: me.can_drive ? 'sky' : 'aqua',
    title: 'בית', me, nav: 'home', onFilter: draw });
  if (!me.children.length) content.append(el('p', { class: 'mut' }, 'אין ילד משויך לחשבון. מנהל החוג משייך ילדים להורים.'));
  else draw();
} catch {
  showLoadError();
}
