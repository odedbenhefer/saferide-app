// api/decide: my_schedule (a child reads their own schedule, read only), and approve / reject of a direction of a pair request (M6).
import { send, fail, withCors } from '../lib/http.js';
import { userFromRequest } from '../lib/auth.js';
import { rest } from '../lib/rest.js';
import { createDecide, DecideError } from '../lib/decide-logic.js';
import { scheduleItem } from '../shared/rules.js';
import activities from '../data/activities.json' with { type: 'json' };

const ID = /^[A-Za-z0-9_-]+$/;
const RIDE_COLUMNS = 'id,direction,activity_id,ride_date,ride_time,driver_id,status,driver_child_id';
const decide = createDecide(rest);

function bodyFrom(req) {
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    return body && typeof body === 'object' ? body : {};
  } catch {
    return {};
  }
}
// The caller's role is read with the secret key from the parents row, not from claims in the token.
async function mySchedule(res, user) {
  const [me] = await rest(`parents?id=eq.${user.id}&select=role,child_refs`);
  if (me?.role !== 'child') return fail(res, 403, 'forbidden', 'המסך הזה מיועד לחשבון ילד.');
  const refs = Array.isArray(me.child_refs) ? me.child_refs.filter((id) => typeof id === 'string' && ID.test(id)) : [];
  if (!refs.length) return fail(res, 400, 'bad_input', 'החשבון עדיין לא מוכן. פנו להורה.');

  // the activity of each child id comes from the parents who hold it (both parents hold the same copy)
  const parents = await rest('parents?role=eq.parent&select=id,children');
  const entries = new Map();
  for (const parent of parents) for (const child of parent.children ?? []) if (refs.includes(child.id)) entries.set(child.id, child);
  if (!entries.size) return fail(res, 400, 'bad_input', 'החשבון עדיין לא מוכן. פנו להורה.');

  const list = [...entries.keys()].join(',');
  const [requests, ownRides] = await Promise.all([
    rest(`join_requests?child_id=in.(${list})&select=id,child_id,out_ride_id,back_ride_id,status_out,status_back,end_reason,created_at`),
    rest(`rides?driver_child_id=in.(${list})&select=${RIDE_COLUMNS}`),
  ]);
  const ids = [...new Set(requests.flatMap((r) => [r.out_ride_id, r.back_ride_id]))];
  const asked = ids.length ? await rest(`rides?id=in.(${ids.join(',')})&select=${RIDE_COLUMNS}`) : [];
  const all = new Map([...asked, ...ownRides].map((ride) => [ride.id, ride]));
  const driverIds = [...new Set([...all.values()].map((ride) => ride.driver_id))];
  const drivers = driverIds.length ? await rest(`parents?id=in.(${driverIds.join(',')})&select=id,full_name,photo_path`) : [];
  const byDriver = new Map(drivers.map((d) => [d.id, { full_name: d.full_name, photo_path: d.photo_path }]));
  for (const ride of all.values()) ride.driver = byDriver.get(ride.driver_id) ?? null;
  const rides = Object.fromEntries(all);

  const schedule = [...entries.values()].map((child) => {
    const activity = activities.find((a) => a.id === child.activity_id);
    if (!activity) return null;
    return scheduleItem({
      activity, childId: child.id, rides,
      requests: requests.filter((r) => r.child_id === child.id),
      ownRides: ownRides.filter((r) => r.driver_child_id === child.id).map((r) => rides[r.id]),
    });
  }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date) || a.activity.name.localeCompare(b.activity.name, 'he'));
  send(res, 200, { ok: true, schedule });
}

// The caller must drive the ride of the direction: checked inside the decision, against the rides table.
async function decision(res, user, body, run) {
  try {
    const result = await run(user.id, body);
    send(res, 200, { ok: true, ...result });
  } catch (error) {
    if (error instanceof DecideError) return fail(res, error.status, error.code, error.message);
    throw error;
  }
}

export default withCors(async (req, res) => {
  const user = await userFromRequest(req);
  if (!user) return fail(res, 401, 'unauthorized', 'צריך להיכנס מחדש.');
  const body = bodyFrom(req);
  if (body.action === 'my_schedule') return mySchedule(res, user);
  if (body.action === 'approve') return decision(res, user, body, decide.approve);
  if (body.action === 'reject') return decision(res, user, body, decide.reject);
  fail(res, 400, 'bad_input', 'הפעולה אינה נתמכת.');
});
