// M7 checks: cancel, complete and "arrived safely" in lib/decide-logic.js, against an in-memory PostgREST.
// Run: node scripts/test-end-of-ride.mjs   (no sign-in and no network)
import { createDecide, DecideError } from '../lib/decide-logic.js';

const out = [];
let failed = 0;
const check = (name, ok, info) => {
  out.push(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(info)}`);
  if (!ok) failed += 1;
};

const canon = (value) => JSON.stringify(value, (key, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b))) : v));
function makeDb(state) {
  const match = (row, [key, value]) => {
    if (key === 'select') return true;
    const [op, ...rest] = value.split('.');
    const arg = rest.join('.');
    const cell = row[key];
    const text = cell !== null && typeof cell === 'object' ? canon(cell) : String(cell);
    if (op === 'eq') return text === (arg.startsWith('{') ? canon(JSON.parse(arg)) : arg);
    if (op === 'neq') return text !== arg;
    if (op === 'in') return arg.replace(/^\(|\)$/g, '').split(',').includes(text);
    throw new Error(`unsupported ${value}`);
  };
  return async (path, { method = 'GET', body } = {}) => {
    const [table, query] = path.split('?');
    const filters = [...new URLSearchParams(query)];
    await Promise.resolve();
    const rows = state[table].filter((row) => filters.every((f) => match(row, f)));
    if (method === 'PATCH') for (const row of rows) Object.assign(row, structuredClone(body));
    const copy = structuredClone(rows);
    await Promise.resolve();
    return copy;
  };
}

const U = { dana: 'd0000000-0000-0000-0000-000000000001', sharon: 'd0000000-0000-0000-0000-000000000002', michal: 'd0000000-0000-0000-0000-000000000003', avi: 'd0000000-0000-0000-0000-000000000004', noam: 'c0000000-0000-0000-0000-000000000001', gal: 'c0000000-0000-0000-0000-000000000002' };
const rid = (n) => `a0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const qid = (n) => `b0000000-0000-0000-0000-0000000000${String(n).padStart(2, '0')}`;
const ride = (n, direction, driver, total, free, extra = {}) => ({ id: rid(n), direction, activity_id: 'basketball', ride_date: '2027-01-04', ride_time: direction === 'to' ? '16:30:00' : '18:30:00',
  driver_id: driver, area_id: 'ramat_aviv', driver_child_id: null, seats_total: total, seats_free: free, status: free === 0 ? 'full' : 'open', arrivals: {}, created_at: '', ...extra });
const request = (n, parent, child, out_, back, so, sb, extra = {}) => ({ id: qid(n), parent_id: parent, child_id: child, out_ride_id: rid(out_), back_ride_id: rid(back),
  status_out: so, status_back: sb, end_reason: null, created_at: '', ...extra });
const parents = () => [
  { id: U.dana, role: 'parent', child_refs: null, children: [{ id: 'ron_basketball', name: 'רון', activity_id: 'basketball' }] },
  { id: U.sharon, role: 'parent', child_refs: null, children: [{ id: 'gal_basketball', name: 'גל', activity_id: 'basketball' }] },
  { id: U.michal, role: 'parent', child_refs: null, children: [{ id: 'noam_basketball', name: 'נועם', activity_id: 'basketball' }] },
  { id: U.avi, role: 'parent', child_refs: null, children: [{ id: 'noam_basketball', name: 'נועם', activity_id: 'basketball' }, { id: 'yuval_basketball', name: 'יובל', activity_id: 'basketball' }] },
  { id: U.noam, role: 'child', child_refs: ['noam_basketball'], children: [] },
  { id: U.gal, role: 'child', child_refs: ['gal_basketball'], children: [] },
];
const seatsRight = (state) => state.rides.filter((r) => r.status === 'open' || r.status === 'full').every((r) => {
  const approved = state.join_requests.filter((q) => q.parent_id !== r.driver_id
    && ((q.out_ride_id === r.id && q.status_out === 'approved') || (q.back_ride_id === r.id && q.status_back === 'approved'))).length;
  return r.seats_free === r.seats_total - (r.driver_child_id ? 1 : 0) - approved && r.status === (r.seats_free === 0 ? 'full' : 'open');
});
const fails = async (promise) => { try { await promise; return null; } catch (e) { return e instanceof DecideError ? e : { code: 'OTHER', message: e.message }; } };
const get = (state, table, id) => state[table].find((r) => r.id === id);
const at = (iso) => () => new Date(iso);
const BEFORE = '2027-01-04T10:00:00Z'; // 12:00 in Jerusalem, before the 16:30 ride
const DURING = '2027-01-04T16:45:00Z'; // 18:45 in Jerusalem, after both directions began
const NEXT_DAY = '2027-01-05T08:00:00Z';

// ---- cancel ----
{
  // dana drives out (ride 1, with her child ron, 4 seats), sharon drives back (ride 2, 4 seats).
  // michal asks for noam (out approved by dana, back approved by sharon), avi for noam too but only pending.
  const base = () => ({
    parents: parents(),
    rides: [ride(1, 'to', U.dana, 4, 2, { driver_child_id: 'ron_basketball' }), ride(2, 'from', U.sharon, 4, 3)],
    join_requests: [request(1, U.michal, 'noam_basketball', 1, 2, 'approved', 'approved'), request(2, U.avi, 'yuval_basketball', 1, 2, 'pending', 'pending')],
  });
  let s = base();
  let decide = createDecide(makeDb(s), { now: at(BEFORE) });
  // the seat counts of the fixture: ride 1 has 4 total, 1 for ron, 1 approved -> free 2 ; ride 2: 4 total, 1 approved -> free 3
  check('fixture seats are right', seatsRight(s), s.rides);
  check('cancel by a parent who is not the driver is 403', (await fails(decide.cancel(U.sharon, { ride_id: rid(1) })))?.status === 403);
  check('cancel with a bad id is 400', (await fails(decide.cancel(U.dana, { ride_id: 'x' })))?.status === 400);
  check('cancel of an unknown ride is 404', (await fails(decide.cancel(U.dana, { ride_id: rid(9) })))?.status === 404);
  const result = await decide.cancel(U.dana, { ride_id: rid(1) });
  check('cancel: the ride is cancelled', result.ride.status === 'cancelled' && get(s, 'rides', rid(1)).status === 'cancelled');
  const r1 = get(s, 'join_requests', qid(1));
  const r2 = get(s, 'join_requests', qid(2));
  check('cancel: the approved request is rejected in both directions with out_cancelled', r1.status_out === 'rejected' && r1.status_back === 'rejected' && r1.end_reason === 'out_cancelled', r1);
  check('cancel: the pending request is closed too', r2.status_out === 'rejected' && r2.status_back === 'rejected' && r2.end_reason === 'out_cancelled', r2);
  check('cancel: the seat of the other direction came back (ride 2 free 4)', get(s, 'rides', rid(2)).seats_free === 4 && get(s, 'rides', rid(2)).status === 'open', get(s, 'rides', rid(2)));
  check('seats are right after the cancel', seatsRight(s));
  check('cancel again is 409', (await fails(decide.cancel(U.dana, { ride_id: rid(1) })))?.code === 'ride_not_open');
  check('approve on a cancelled ride is refused', (await fails(decide.approve(U.dana, { request_id: qid(2), direction: 'out' }))) !== null);
  check('complete of a cancelled ride is 409', (await fails(createDecide(makeDb(s), { now: at(DURING) }).complete(U.dana, { ride_id: rid(1) })))?.code === 'ride_not_open');

  // cancel a full ride in the back direction
  s = base();
  Object.assign(get(s, 'rides', rid(2)), { seats_free: 0, status: 'full', seats_total: 1 });
  Object.assign(get(s, 'rides', rid(2)), { seats_total: 1 });
  decide = createDecide(makeDb(s), { now: at(BEFORE) });
  await decide.cancel(U.sharon, { ride_id: rid(2) });
  check('cancel of a full ride: back_cancelled and the out seat is given back (ride 1 free 3)', get(s, 'join_requests', qid(1)).end_reason === 'back_cancelled' && get(s, 'rides', rid(1)).seats_free === 3, [get(s, 'join_requests', qid(1)), get(s, 'rides', rid(1))]);

  // the driver's own child: the request of the driver, own ride cancelled, the other ride's seat is released
  s = base();
  s.join_requests.push(request(3, U.dana, 'ron_basketball', 1, 2, 'approved', 'approved'));
  Object.assign(get(s, 'rides', rid(2)), { seats_free: 2 });
  decide = createDecide(makeDb(s), { now: at(BEFORE) });
  await decide.cancel(U.dana, { ride_id: rid(1) });
  check('cancel: the driver\'s own request is closed and the other ride gets its seat back', get(s, 'join_requests', qid(3)).status_out === 'rejected' && get(s, 'rides', rid(2)).seats_free === 4, get(s, 'rides', rid(2)));
}

// ---- complete ----
{
  const s = { parents: parents(), rides: [ride(1, 'to', U.dana, 4, 4)], join_requests: [] };
  const early = createDecide(makeDb(s), { now: at(BEFORE) });
  const late = createDecide(makeDb(s), { now: at(DURING) });
  check('complete before the ride time is too_early (409)', (await fails(early.complete(U.dana, { ride_id: rid(1) })))?.code === 'too_early');
  check('complete by another parent is 403', (await fails(late.complete(U.sharon, { ride_id: rid(1) })))?.status === 403);
  const done = await late.complete(U.dana, { ride_id: rid(1) });
  check('complete after the ride time: completed', done.ride.status === 'completed');
  check('complete again is 409', (await fails(late.complete(U.dana, { ride_id: rid(1) })))?.code === 'ride_not_open');
  check('cancel of a completed ride is 409', (await fails(late.cancel(U.dana, { ride_id: rid(1) })))?.code === 'ride_not_open');
}

// ---- cancel against approve at the same moment ----
{
  let bad = 0;
  for (let i = 0; i < 40; i += 1) {
    const s = { parents: parents(), rides: [ride(1, 'to', U.dana, 3, 3), ride(2, 'from', U.sharon, 3, 3)], join_requests: [request(1, U.michal, 'noam_basketball', 1, 2, 'pending', 'pending'), request(2, U.avi, 'yuval_basketball', 1, 2, 'pending', 'pending')] };
    const decide = createDecide(makeDb(s), { now: at(BEFORE) });
    await Promise.allSettled([
      decide.cancel(U.dana, { ride_id: rid(1) }),
      decide.approve(U.dana, { request_id: qid(1), direction: 'out' }),
      decide.approve(U.dana, { request_id: qid(2), direction: 'out' }),
      decide.approve(U.sharon, { request_id: qid(1), direction: 'back' }),
    ]);
    const cancelledRide = get(s, 'rides', rid(1)).status === 'cancelled';
    const liveOnCancelled = s.join_requests.some((q) => q.status_out !== 'rejected');
    if (!cancelledRide || liveOnCancelled || !seatsRight(s)) bad += 1;
  }
  check('cancel racing four approvals, 40 rounds: ride cancelled, no live request on it, seats right', bad === 0, { bad });
}

// ---- arrived safely ----
{
  const fixture = () => ({
    parents: parents(),
    rides: [ride(1, 'to', U.dana, 4, 2, { driver_child_id: 'ron_basketball' }), ride(2, 'from', U.sharon, 4, 3)],
    join_requests: [request(1, U.michal, 'noam_basketball', 1, 2, 'approved', 'approved'), request(2, U.avi, 'yuval_basketball', 1, 2, 'pending', 'pending')],
  });
  let s = fixture();
  const early = createDecide(makeDb(s), { now: at(BEFORE) });
  check('driver before the ride time: too_early', (await fails(early.reportArrival(U.dana, { ride_id: rid(1) })))?.code === 'too_early');
  check('child before the ride time: too_early', (await fails(early.reportArrival(U.noam, { ride_id: rid(1) })))?.code === 'too_early');
  const during = createDecide(makeDb(s), { now: at(DURING) });
  const closed = createDecide(makeDb(s), { now: at(NEXT_DAY) });
  check('after midnight: window_closed', (await fails(closed.reportArrival(U.dana, { ride_id: rid(1) })))?.code === 'window_closed');
  check('a parent who does not drive is 403', (await fails(during.reportArrival(U.michal, { ride_id: rid(1) })))?.status === 403);
  check('a child that is not in the ride is 403', (await fails(during.reportArrival(U.gal, { ride_id: rid(1) })))?.status === 403);
  check('another driver is 403', (await fails(during.reportArrival(U.sharon, { ride_id: rid(1) })))?.status === 403);
  check('bad id is 400', (await fails(during.reportArrival(U.dana, { ride_id: 'nope' })))?.status === 400);
  const done = await during.reportArrival(U.dana, { ride_id: rid(1) });
  const arrivals = get(s, 'rides', rid(1)).arrivals;
  check('driver reports for every approved child and for their own child', done.reported.length === 2 && arrivals.noam_basketball?.driver_at && arrivals.ron_basketball?.driver_at, arrivals);
  check('the pending child is not reported', !arrivals.yuval_basketball, arrivals);
  const first = arrivals.noam_basketball.driver_at;
  await createDecide(makeDb(s), { now: at('2027-01-04T17:30:00Z') }).reportArrival(U.dana, { ride_id: rid(1) });
  check('reporting again changes nothing', get(s, 'rides', rid(1)).arrivals.noam_basketball.driver_at === first);
  await during.reportArrival(U.noam, { ride_id: rid(1) });
  const merged = get(s, 'rides', rid(1)).arrivals;
  check('the child adds child_at for themself only, and keeps driver_at', merged.noam_basketball.child_at && merged.noam_basketball.driver_at === first && !merged.ron_basketball.child_at, merged);

  // a cancelled ride
  s = fixture();
  await createDecide(makeDb(s), { now: at(BEFORE) }).cancel(U.dana, { ride_id: rid(1) });
  check('report on a cancelled ride is ride_not_open (409)', (await fails(createDecide(makeDb(s), { now: at(DURING) }).reportArrival(U.dana, { ride_id: rid(1) })))?.code === 'ride_not_open');

  // two reports at the same moment are both kept
  let lost = 0;
  for (let i = 0; i < 40; i += 1) {
    s = fixture();
    const d = createDecide(makeDb(s), { now: at(DURING) });
    await Promise.allSettled([d.reportArrival(U.dana, { ride_id: rid(1) }), d.reportArrival(U.noam, { ride_id: rid(1) })]);
    const a = get(s, 'rides', rid(1)).arrivals.noam_basketball ?? {};
    if (!a.driver_at || !a.child_at) lost += 1;
  }
  check('driver and child reporting at the same moment: both reports are kept, 40 rounds', lost === 0, { lost });

  // my_arrivals
  s = fixture();
  const reporter = createDecide(makeDb(s), { now: at(DURING) });
  await reporter.reportArrival(U.dana, { ride_id: rid(1) });
  const mine = await reporter.myArrivals(U.michal);
  check('my_arrivals: michal sees noam only, reported by the driver', mine.arrivals.length === 1 && mine.arrivals[0].child_id === 'noam_basketball' && mine.arrivals[0].by.join() === 'driver', mine);
  const avi = await reporter.myArrivals(U.avi);
  check('my_arrivals: the other parent of noam sees the same card, and not yuval', avi.arrivals.length === 1 && avi.arrivals[0].child_name === 'נועם', avi);
  const sharon = await reporter.myArrivals(U.sharon);
  check('my_arrivals: a parent of another child sees nothing', sharon.arrivals.length === 0, sharon);
  check('my_arrivals: a child account is 403', (await fails(reporter.myArrivals(U.noam)))?.status === 403);
  const tomorrow = await createDecide(makeDb(s), { now: at('2027-01-06T08:00:00Z') }).myArrivals(U.michal);
  check('my_arrivals: two days later the card is gone', tomorrow.arrivals.length === 0, tomorrow);
}

console.log(out.join('\n'));
console.log(failed ? `${failed} FAILED` : `ALL ${out.length} PASS`);
process.exit(failed ? 1 : 0);
