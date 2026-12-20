// The decisions of api/decide: approve and reject a direction of a pair request, and keep seats right (ARCHITECTURE 5.3),
// and the end of a ride: cancel, complete, "arrived safely" (M7).
// Only a date helper is imported, and there is no environment: `db` is a PostgREST-style function (path, { method, body }) -> rows,
// so the same code runs in the functions (secret key) and in tests/decide-test.html (an in-memory database).
// Every change of a request or a ride is one conditional update. An empty answer means the condition no longer held.
import { isPast, todayInJerusalem, reportWindow } from '../shared/dates.js';

export class DecideError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RIDE = 'id,direction,activity_id,ride_date,ride_time,driver_id,area_id,driver_child_id,seats_total,seats_free,status';
const REQUEST = 'id,parent_id,child_id,out_ride_id,back_ride_id,status_out,status_back,end_reason,created_at';
const other = (d) => (d === 'out' ? 'back' : 'out');
const dirOf = (ride) => (ride.direction === 'to' ? 'out' : 'back');
const RIDE_ARR = `${RIDE},arrivals`;

export const MESSAGES = {
  seat_taken: 'המקום האחרון כבר נתפס. הבקשה לא אושרה.',
  ride_closed: 'ההסעה כבר לא פתוחה.',
  not_pending: 'הבקשה כבר לא ממתינה להחלטה.',
  busy: 'העומס גבוה כרגע. נסו שוב.',
  too_early: 'אפשר לסמן הסעה כהושלמה רק אחרי מועד ההסעה.',
  arrival_too_early: 'אפשר לדווח "הגענו בבטחה" רק מרגע ההסעה.',
  window_closed: 'חלון הדיווח נסגר בחצות של יום ההסעה.',
  not_driver: 'רק מסיע ההסעה יכול לעשות את זה.',
  no_children: 'אין בהסעה ילדים לדווח עליהם.',
  not_parent: 'רק הורה של הילד יכול להוציא אותו מהסעה.',
  ride_past: 'ההסעה כבר עברה.',
  trip_early: 'אפשר להתחיל נסיעה רק ביום ההסעה.',
};

export function createDecide(db, { now = () => new Date() } = {}) {
  const getRide = async (id) => (await db(`rides?id=eq.${id}&select=${RIDE}`))[0] ?? null;
  const getRequest = async (id) => (await db(`join_requests?id=eq.${id}&select=${REQUEST}`))[0] ?? null;

  // Takes one seat of a ride, and turns the ride "full" in the same update when it was the last one.
  async function claimSeat(rideId) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ride = await getRide(rideId);
      if (!ride) throw new DecideError(404, 'not_found', 'ההסעה לא נמצאה.');
      if (ride.status !== 'open') {
        throw new DecideError(409, 'ride_not_open', ride.status === 'full' ? MESSAGES.seat_taken : MESSAGES.ride_closed);
      }
      const left = ride.seats_free - 1;
      const rows = await db(`rides?id=eq.${rideId}&status=eq.open&seats_free=eq.${ride.seats_free}&select=${RIDE}`,
        { method: 'PATCH', body: { seats_free: left, status: left === 0 ? 'full' : 'open' } });
      if (rows.length) return rows[0];
    }
    throw new DecideError(409, 'try_again', MESSAGES.busy);
  }

  // Gives a seat back. A cancelled or completed ride is left alone.
  async function releaseSeat(rideId) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const ride = await getRide(rideId);
      if (!ride || (ride.status !== 'open' && ride.status !== 'full')) return null;
      if (ride.seats_free >= ride.seats_total) return ride;
      const rows = await db(`rides?id=eq.${rideId}&status=eq.${ride.status}&seats_free=eq.${ride.seats_free}&select=${RIDE}`,
        { method: 'PATCH', body: { seats_free: ride.seats_free + 1, status: 'open' } });
      if (rows.length) return rows[0];
    }
    throw new DecideError(409, 'try_again', MESSAGES.busy);
  }

  // Closes a request (both directions rejected) and gives back the seat of the other direction if it was approved.
  // d is the direction that was rejected or cancelled. allowedD lists the statuses of d that may be closed.
  // The seat of a ride of the requester themselves (the driver's own child) is never released: it was counted when the ride opened.
  async function closePair(request, d, reason, allowedD) {
    const o = other(d);
    for (const v of ['pending', 'approved']) {
      const rows = await db(`join_requests?id=eq.${request.id}&status_${d}=in.(${allowedD})&status_${o}=eq.${v}&select=${REQUEST}`,
        { method: 'PATCH', body: { status_out: 'rejected', status_back: 'rejected', end_reason: reason } });
      if (rows.length) {
        if (v === 'approved') {
          const rideO = await getRide(request[`${o}_ride_id`]);
          if (rideO && rideO.driver_id !== request.parent_id) await releaseSeat(rideO.id);
        }
        return rows[0];
      }
    }
    throw new DecideError(409, 'request_not_pending', MESSAGES.not_pending);
  }

  // Checks the input and that the caller drives the ride of that direction. Anyone else gets 403.
  async function load(userId, input) {
    const { request_id: id, direction: d } = input ?? {};
    if (typeof id !== 'string' || !UUID.test(id) || (d !== 'out' && d !== 'back')) {
      throw new DecideError(400, 'bad_input', 'הבקשה לא תקינה.');
    }
    const request = await getRequest(id);
    if (!request) throw new DecideError(404, 'not_found', 'הבקשה לא נמצאה.');
    const ride = await getRide(request[`${d}_ride_id`]);
    if (!ride || ride.driver_id !== userId) throw new DecideError(403, 'forbidden', 'רק מסיע ההסעה יכול להחליט.');
    return { request, ride, d, o: other(d) };
  }

  async function approve(userId, input) {
    const { request, ride, d, o } = await load(userId, input);
    if (request[`status_${d}`] !== 'pending' || request[`status_${o}`] === 'rejected') {
      throw new DecideError(409, 'request_not_pending', MESSAGES.not_pending);
    }
    await claimSeat(ride.id);
    const rows = await db(`join_requests?id=eq.${request.id}&status_${d}=eq.pending&status_${o}=neq.rejected&select=${REQUEST}`,
      { method: 'PATCH', body: { [`status_${d}`]: 'approved' } });
    if (!rows.length) {
      await releaseSeat(ride.id); // the request was closed in the meantime: give the seat back
      throw new DecideError(409, 'request_not_pending', MESSAGES.not_pending);
    }
    return { request: rows[0], ride: await getRide(ride.id) };
  }

  async function reject(userId, input) {
    const { request, ride, d } = await load(userId, input);
    const closed = await closePair(request, d, `${d}_rejected`, 'pending');
    return { request: closed, ride: await getRide(ride.id) };
  }

  // ---- the end of a ride (M7) ----
  const getRideWith = async (id) => (await db(`rides?id=eq.${id}&select=${RIDE_ARR}`))[0] ?? null;

  const rideIdOf = (input) => {
    const id = input?.ride_id;
    if (typeof id !== 'string' || !UUID.test(id)) throw new DecideError(400, 'bad_input', 'ההסעה לא תקינה.');
    return id;
  };

  async function loadOwnRide(userId, input) {
    const ride = await getRide(rideIdOf(input));
    if (!ride) throw new DecideError(404, 'not_found', 'ההסעה לא נמצאה.');
    if (ride.driver_id !== userId) throw new DecideError(403, 'forbidden', MESSAGES.not_driver);
    return ride;
  }

  // The ride becomes cancelled in one conditional update, and then every live request on it is closed with closePair:
  // the other direction is rejected too, and its seat is given back. A request that was decided at the same moment is skipped.
  async function cancel(userId, input) {
    const ride = await loadOwnRide(userId, input);
    const d = dirOf(ride);
    const rows = await db(`rides?id=eq.${ride.id}&status=in.(open,full)&select=${RIDE}`, { method: 'PATCH', body: { status: 'cancelled' } });
    if (!rows.length) throw new DecideError(409, 'ride_not_open', MESSAGES.ride_closed);
    const live = await db(`join_requests?${d}_ride_id=eq.${ride.id}&status_${d}=in.(pending,approved)&select=${REQUEST}`);
    for (const request of live) {
      try {
        await closePair(request, d, `${d}_cancelled`, 'pending,approved');
      } catch (error) {
        if (!(error instanceof DecideError) || error.code !== 'request_not_pending') throw error;
      }
    }
    return { ride: await getRide(ride.id) };
  }

  // A parent takes their child out of a ride: the whole request ends (both directions), the seats of both directions are given back
  // and the reason is "cancelled". Only a parent of the child may do it, and only before the day of the ride is over.
  async function leave(userId, input) {
    const id = input?.request_id;
    if (typeof id !== 'string' || !UUID.test(id)) throw new DecideError(400, 'bad_input', 'הבקשה לא תקינה.');
    const request = await getRequest(id);
    if (!request) throw new DecideError(404, 'not_found', 'הבקשה לא נמצאה.');
    const [me] = await db(`parents?id=eq.${userId}&select=children`);
    if (!(me?.children ?? []).some((c) => c.id === request.child_id)) throw new DecideError(403, 'forbidden', MESSAGES.not_parent);
    if (request.status_out === 'rejected' || request.status_back === 'rejected') throw new DecideError(409, 'request_not_pending', MESSAGES.not_pending);
    const rideOut = await getRide(request.out_ride_id);
    if (!rideOut || rideOut.ride_date < todayInJerusalem(now())) throw new DecideError(409, 'ride_past', MESSAGES.ride_past);
    const was = request.status_out;
    const closed = await closePair(request, 'out', 'out_cancelled', was);
    // closePair gives back the seat of the way back; the seat of the way there is given back here
    if (was === 'approved' && rideOut.driver_id !== request.parent_id) await releaseSeat(rideOut.id);
    return { request: closed };
  }

  // Only after the ride time. open or full becomes completed.
  async function complete(userId, input) {
    const ride = await loadOwnRide(userId, input);
    if (!isPast(ride.ride_date, ride.ride_time.slice(0, 5), now())) throw new DecideError(409, 'too_early', MESSAGES.too_early);
    const rows = await db(`rides?id=eq.${ride.id}&status=in.(open,full)&select=${RIDE}`, { method: 'PATCH', body: { status: 'completed' } });
    if (!rows.length) throw new DecideError(409, 'ride_not_open', MESSAGES.ride_closed);
    return { ride: rows[0] };
  }

  // The report window: from the ride time until midnight of the same date (Asia/Jerusalem).
  const windowOf = (ride, at = now()) => reportWindow(ride, at);

  // The children a ride carries: the driver's own child and every child approved in this direction.
  async function carried(ride) {
    const d = dirOf(ride);
    const approved = await db(`join_requests?${d}_ride_id=eq.${ride.id}&status_${d}=eq.approved&select=child_id`);
    return [...new Set([...(ride.driver_child_id ? [ride.driver_child_id] : []), ...approved.map((q) => q.child_id)])];
  }

  // "Arrived safely". The driver reports for every child of the ride, a child only for themself. Reporting again changes nothing.
  async function reportArrival(userId, input) {
    const id = rideIdOf(input);
    const ride = await getRideWith(id);
    if (!ride) throw new DecideError(404, 'not_found', 'ההסעה לא נמצאה.');
    if (ride.status === 'cancelled') throw new DecideError(409, 'ride_not_open', MESSAGES.ride_closed);
    const ids = await carried(ride);
    let who;
    let targets;
    if (ride.driver_id === userId) {
      who = 'driver_at';
      targets = ids;
    } else {
      const [me] = await db(`parents?id=eq.${userId}&select=role,child_refs`);
      if (me?.role !== 'child') throw new DecideError(403, 'forbidden', MESSAGES.not_driver);
      who = 'child_at';
      targets = ids.filter((c) => (me.child_refs ?? []).includes(c));
      if (!targets.length) throw new DecideError(403, 'forbidden', 'הילד הזה לא נמצא בהסעה.');
    }
    const state = windowOf(ride);
    if (state === 'too_early') throw new DecideError(409, 'too_early', MESSAGES.arrival_too_early);
    if (state === 'closed') throw new DecideError(409, 'window_closed', MESSAGES.window_closed);
    if (!targets.length) throw new DecideError(400, 'no_children', MESSAGES.no_children);
    await writeArrivals(id, ride, who, targets);
    return { reported: targets };
  }

  // Writes the first report of each child: who is 'driver_at' or 'child_at'. Reporting again changes nothing.
  // One conditional update on the arrivals as they were read, repeated when somebody wrote in the meantime.
  async function writeArrivals(id, ride, who, targets) {
    const at = now().toISOString();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const current = attempt === 0 ? ride : await getRideWith(id);
      const before = current.arrivals ?? {};
      const arrivals = { ...before };
      let changed = false;
      for (const child of targets) {
        const entry = { ...(arrivals[child] ?? {}) };
        if (!entry[who]) { entry[who] = at; changed = true; }
        arrivals[child] = entry;
      }
      if (!changed) return;
      const rows = await db(`rides?id=eq.${id}&arrivals=eq.${encodeURIComponent(JSON.stringify(before))}&select=id`, { method: 'PATCH', body: { arrivals } });
      if (rows.length) return;
    }
    throw new DecideError(409, 'try_again', MESSAGES.busy);
  }

  // ---- the trip of a driver: the children to pick up, and the end of the trip ----
  // Only on the day of the ride, and only the driver. The addresses and the phones are read here with the secret key.
  async function tripDay(ride) {
    if (ride.status !== 'open' && ride.status !== 'full') throw new DecideError(409, 'ride_not_open', MESSAGES.ride_closed);
    const today = todayInJerusalem(now());
    if (ride.ride_date > today) throw new DecideError(409, 'too_early', MESSAGES.trip_early);
    if (ride.ride_date < today) throw new DecideError(409, 'window_closed', MESSAGES.window_closed);
  }

  async function trip(userId, input) {
    const ride = await loadOwnRide(userId, input);
    await tripDay(ride);
    const full = await getRideWith(ride.id);
    const d = dirOf(ride);
    const approved = await db(`join_requests?${d}_ride_id=eq.${ride.id}&status_${d}=eq.approved&select=${REQUEST}`);
    const arrivals = full.arrivals ?? {};
    const children = [];
    for (const request of approved) {
      if (request.child_id === ride.driver_child_id) continue;
      const [parent] = await db(`parents?id=eq.${request.parent_id}&select=full_name,phone,children`);
      const child = (parent?.children ?? []).find((c) => c.id === request.child_id);
      const [row] = await db(`child_addresses?parent_id=eq.${request.parent_id}&child_id=eq.${request.child_id}&select=address`);
      const entry = arrivals[request.child_id] ?? {};
      children.push({ child_id: request.child_id, name: child?.name ?? 'ילד', area_id: child?.area_id ?? null, address: row?.address ?? null,
        parent_name: parent?.full_name ?? null, phone: parent?.phone ?? null, arrived_at: [entry.child_at, entry.driver_at].filter(Boolean).sort()[0] ?? null });
    }
    children.sort((a, b) => a.name.localeCompare(b.name, 'he'));
    let ownChild = null;
    if (ride.driver_child_id) {
      const [me] = await db(`parents?id=eq.${userId}&select=children`);
      ownChild = (me?.children ?? []).find((c) => c.id === ride.driver_child_id)?.name ?? null;
    }
    return { ride: { id: ride.id, direction: ride.direction, activity_id: ride.activity_id, ride_date: ride.ride_date, ride_time: ride.ride_time, area_id: ride.area_id, status: ride.status },
      own_child: ownChild, children };
  }

  // "The trip is over": the driver reports for every child of the ride (they see it as arrived safely) and the ride is completed.
  async function finish(userId, input) {
    const ride = await loadOwnRide(userId, input);
    await tripDay(ride);
    const full = await getRideWith(ride.id);
    const targets = await carried(full);
    if (targets.length) await writeArrivals(ride.id, full, 'driver_at', targets);
    const rows = await db(`rides?id=eq.${ride.id}&status=in.(open,full)&select=${RIDE}`, { method: 'PATCH', body: { status: 'completed' } });
    if (!rows.length) throw new DecideError(409, 'ride_not_open', MESSAGES.ride_closed);
    return { ride: rows[0], reported: targets };
  }

  // What a parent may know: the reports about their own children, from today and yesterday. Nothing about other children.
  async function myArrivals(userId) {
    const [me] = await db(`parents?id=eq.${userId}&select=role,children`);
    if (!me || me.role === 'child') throw new DecideError(403, 'forbidden', 'המסך הזה מיועד להורים.');
    const names = new Map((me.children ?? []).map((c) => [c.id, c]));
    if (!names.size) return { arrivals: [] };
    const today = todayInJerusalem(now());
    const yesterday = new Date(`${today}T00:00:00Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const days = `${yesterday.toISOString().slice(0, 10)},${today}`;
    const rides = await db(`rides?ride_date=in.(${days})&select=${RIDE_ARR}`);
    const list = [];
    for (const ride of rides) {
      for (const [childId, entry] of Object.entries(ride.arrivals ?? {})) {
        const child = names.get(childId);
        if (!child || (!entry.child_at && !entry.driver_at)) continue;
        list.push({ child_id: childId, child_name: child.name, activity_id: ride.activity_id, direction: ride.direction, ride_date: ride.ride_date,
          ride_time: ride.ride_time.slice(0, 5), at: [entry.child_at, entry.driver_at].filter(Boolean).sort()[0],
          by: [...(entry.child_at ? ['child'] : []), ...(entry.driver_at ? ['driver'] : [])] });
      }
    }
    list.sort((a, b) => b.at.localeCompare(a.at));
    return { arrivals: list };
  }

  return { approve, reject, cancel, leave, trip, finish, complete, reportArrival, myArrivals, windowOf, carried, claimSeat, releaseSeat, closePair };
}
