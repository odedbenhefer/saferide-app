// Two approvals at the same moment for the last seat: exactly one succeeds (M6, ARCHITECTURE 5.3).
// Runs lib/decide-logic.js against an in-memory database that applies each conditional update in one step, like PostgREST.
// Run: node scripts/test-double-approve.mjs   (no sign-in and no network: the live check is in the M6 report)
import { createDecide, DecideError } from '../lib/decide-logic.js';

const match = (row, [key, value]) => {
  if (key === 'select') return true;
  const [op, ...rest] = value.split('.');
  const arg = rest.join('.');
  if (op === 'eq') return String(row[key]) === arg;
  if (op === 'neq') return String(row[key]) !== arg;
  if (op === 'in') return arg.replace(/^\(|\)$/g, '').split(',').includes(String(row[key]));
  throw new Error(`unsupported ${value}`);
};
const makeDb = (state) => async (path, { method = 'GET', body } = {}) => {
  const [table, query] = path.split('?');
  const filters = [...new URLSearchParams(query)];
  await Promise.resolve();
  const rows = state[table].filter((row) => filters.every((f) => match(row, f)));
  if (method === 'PATCH') for (const row of rows) Object.assign(row, body);
  const copy = rows.map((r) => ({ ...r }));
  await Promise.resolve();
  return copy;
};

const dana = 'd0000000-0000-0000-0000-000000000001';
const ride = { id: 'a0000000-0000-0000-0000-000000000001', direction: 'to', activity_id: 'basketball', ride_date: '2027-01-04', ride_time: '16:30:00', driver_id: dana, area_id: 'ramat_aviv', driver_child_id: 'ron_basketball', seats_total: 2, seats_free: 1, status: 'open' };
const back = { ...ride, id: 'a0000000-0000-0000-0000-000000000002', direction: 'from', driver_id: 'd0000000-0000-0000-0000-000000000002', driver_child_id: null, seats_total: 4, seats_free: 4 };
const request = (n, parent, child) => ({ id: `b0000000-0000-0000-0000-0000000000${n}`, parent_id: parent, child_id: child, out_ride_id: ride.id, back_ride_id: back.id, status_out: 'pending', status_back: 'pending', end_reason: null });

let good = 0;
const rounds = 200;
for (let i = 0; i < rounds; i += 1) {
  const state = { rides: [{ ...ride }, { ...back }], join_requests: [request('01', 'd0000000-0000-0000-0000-000000000003', 'noam_basketball'), request('02', 'd0000000-0000-0000-0000-000000000004', 'noam_judo')] };
  const decide = createDecide(makeDb(state));
  const results = await Promise.allSettled([
    decide.approve(dana, { request_id: state.join_requests[0].id, direction: 'out' }),
    decide.approve(dana, { request_id: state.join_requests[1].id, direction: 'out' }),
  ]);
  const won = results.filter((r) => r.status === 'fulfilled').length;
  const lost = results.filter((r) => r.status === 'rejected' && r.reason instanceof DecideError && r.reason.status === 409 && r.reason.message === 'המקום האחרון כבר נתפס. הבקשה לא אושרה.').length;
  const approved = state.join_requests.filter((q) => q.status_out === 'approved').length;
  if (won === 1 && lost === 1 && approved === 1 && state.rides[0].seats_free === 0 && state.rides[0].status === 'full') good += 1;
}
console.log(`${good}/${rounds} rounds: exactly one approved, the other refused, seats 0 and full`);
process.exit(good === rounds ? 0 : 1);
