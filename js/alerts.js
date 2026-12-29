// What is new for the signed-in user, for the badge on the bell of the bottom bar (the manager: on the messages button).
// A notification is a query over the requests, not a table (ARCHITECTURE 3.5), so "new" is kept in this browser:
//  - a new join request for the driver's ride and an approval of a child's request count until the notifications screen was opened;
//  - a board message of someone else counts until the board was opened.
// The number on the bell is exactly what the screen shows on its two tabs; reading a tab clears it.
import { client } from './supabase.js';
import { waitingFor } from './driver.js';
import { requestState } from '../shared/rules.js';
import { todayInJerusalem, weekIndex } from '../shared/dates.js';

// A direction that another parent approved. The direction of the parent's own ride was approved when the ride was opened.
export const approvedByDriver = (request) => (request.status_out === 'approved' && request.out.driver_id !== request.parent_id)
  || (request.status_back === 'approved' && request.back.driver_id !== request.parent_id);

// the same approval changes its key when the other direction is approved too, so it is new again
export const approvedKey = (request) => `a:${request.id}:${request.status_out}${request.status_back}`;
// a request that waits for the decision on one ride
export const waitingKey = (request, ride) => `w:${request.id}:${ride.id}`;

const storeKey = (me, name) => `saferide.${name}.${me.id}`;
export const readSeen = (me) => {
  try { return new Set(JSON.parse(localStorage.getItem(storeKey(me, 'seen')) ?? '[]')); } catch { return new Set(); }
};
export function markAlertsSeen(me, keys) {
  const seen = readSeen(me);
  keys.forEach((key) => seen.add(key));
  try { localStorage.setItem(storeKey(me, 'seen'), JSON.stringify([...seen].slice(-300))); } catch { /* private mode: the badge just stays */ }
  announce();
}

const boardSeenAt = (me) => localStorage.getItem(storeKey(me, 'board')) ?? '';
async function latestMessages() {
  const { data, error } = await client.from('talk_messages').select('author_id,activity_id,created_at').order('created_at', { ascending: false }).limit(30);
  if (error) throw error;
  return data;
}
// The board was opened: everything up to its newest message is read.
export async function markBoardRead(me) {
  try {
    const [newest] = await latestMessages();
    if (newest) localStorage.setItem(storeKey(me, 'board'), newest.created_at);
  } catch { /* the badge just stays */ }
  announce();
}

// The screens that show a badge listen to this and ask again.
export const CHANGED = 'saferide:alerts';
export const announce = () => window.dispatchEvent(new Event(CHANGED));

// { waiting, approved, board }: the number of each kind that is new now.
export async function countNew(me) {
  const today = todayInJerusalem();
  const seen = readSeen(me);
  const since = boardSeenAt(me);
  const board = latestMessages().then((rows) => rows.filter((m) => m.author_id !== me.id && m.created_at > since && (me.role === 'admin' || !m.activity_id || (me.children ?? []).some((c) => c.activity_id === m.activity_id))).length);
  let approved = Promise.resolve(0);
  let waiting = Promise.resolve(0);
  // Everything that waits for an approval and concerns this parent this week, read or not (the yellow circle):
  //  - requests for rides this parent drives (their decision), and
  //  - directions of their children's requests that another driver has not approved yet.
  let week = Promise.resolve(0);
  let childWeek = Promise.resolve(0);
  if (me.role === 'parent') {
    const ids = [...new Set((me.children ?? []).map((c) => c.id))];
    if (ids.length) {
      const asked = client.from('join_requests')
        .select('id,parent_id,child_id,status_out,status_back,end_reason,out:rides!out_ride_id(ride_date,driver_id),back:rides!back_ride_id(ride_date,driver_id)')
        .in('child_id', ids).then(({ data, error }) => {
          if (error) throw error;
          const live = data.filter((r) => r.out.ride_date >= today && requestState(r) !== 'rejected');
          const waitingDirections = live.reduce((n, r) => n + ['out', 'back'].filter((d) => r[`status_${d}`] === 'pending' && r[d].driver_id !== me.id && weekIndex(r[d].ride_date) <= 0).length, 0);
          return { unseen: live.filter((r) => approvedByDriver(r) && !seen.has(approvedKey(r))).length, waiting: waitingDirections };
        });
      approved = asked.then((x) => x.unseen);
      childWeek = asked.then((x) => x.waiting);
    }
    if (me.can_drive) {
      const asked = client.from('rides').select('id,direction,ride_date').eq('driver_id', me.id).in('status', ['open', 'full']).gte('ride_date', today)
        .then(async ({ data: rides, error }) => {
          if (error) throw error;
          if (!rides.length) return { unseen: 0, week: 0 };
          const list = rides.map((r) => r.id).join(',');
          const { data, error: failed } = await client.from('join_requests').select('id,out_ride_id,back_ride_id,status_out,status_back')
            .or(`out_ride_id.in.(${list}),back_ride_id.in.(${list})`);
          if (failed) throw failed;
          const sum = (rows, onlyUnseen) => rows.reduce((n, ride) => n + waitingFor(data, ride).filter((request) => !onlyUnseen || !seen.has(waitingKey(request, ride))).length, 0);
          return { unseen: sum(rides, true), week: sum(rides.filter((ride) => weekIndex(ride.ride_date) <= 0), false) };
        });
      waiting = asked.then((x) => x.unseen);
      week = asked.then((x) => x.week);
    }
  }
  const [b, a, w, k, c] = await Promise.all([board.catch(() => 0), approved.catch(() => 0), waiting.catch(() => 0), week.catch(() => 0), childWeek.catch(() => 0)]);
  return { waiting: w, approved: a, board: b, alerts: w + a, total: w + a + b, week: k + c, weekAsDriver: k, weekForChildren: c };
}

// The unread board messages, for the number on the board tab.
export async function countBoard(me) {
  const since = boardSeenAt(me);
  const rows = await latestMessages();
  return rows.filter((m) => m.author_id !== me.id && m.created_at > since && (me.role === 'admin' || !m.activity_id || (me.children ?? []).some((c) => c.activity_id === m.activity_id))).length;
}

// On the notifications screen the bell shows the numbers of its two tabs (what is on the screen), not the unread count that falls as soon as a tab opens.
export const bell = { locked: false };
export const BELL_SET = 'saferide:bell';
export const setBell = (alerts, board) => window.dispatchEvent(new CustomEvent(BELL_SET, { detail: { alerts, board } }));
