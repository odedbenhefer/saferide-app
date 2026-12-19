// The decisions of api/decide: approve and reject a direction of a pair request, and keep seats right (ARCHITECTURE 5.3).
// No imports and no environment: `db` is a PostgREST-style function (path, { method, body }) -> rows,
// so the same code runs in the functions (secret key) and in tests/decide-test.html (an in-memory database).
// Every change of a request or a ride is one conditional update. An empty answer means the condition no longer held.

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

export const MESSAGES = {
  seat_taken: 'המקום האחרון כבר נתפס. הבקשה לא אושרה.',
  ride_closed: 'ההסעה כבר לא פתוחה.',
  not_pending: 'הבקשה כבר לא ממתינה להחלטה.',
  busy: 'העומס גבוה כרגע. נסו שוב.',
};

export function createDecide(db) {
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

  return { approve, reject, claimSeat, releaseSeat, closePair };
}
