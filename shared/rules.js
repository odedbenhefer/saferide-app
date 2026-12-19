// Values that are derived, never stored (ARCHITECTURE 3.5). Pure functions: the browser and the functions use them.
import { todayInJerusalem, nextDateForWeekday } from './dates.js';

// One request, both directions: 'rejected', 'settled' (both approved), 'pending' (nothing approved yet),
// 'missing_out' or 'missing_back' (the other direction is approved).
export function requestState(request) {
  if (request.status_out === 'rejected' || request.status_back === 'rejected') return 'rejected';
  if (request.status_out === 'approved' && request.status_back === 'approved') return 'settled';
  if (request.status_out !== 'approved' && request.status_back !== 'approved') return 'pending';
  return request.status_out === 'approved' ? 'missing_back' : 'missing_out';
}

export const isRejected = (request) => requestState(request) === 'rejected';
export const isSettled = (request) => requestState(request) === 'settled';

export const REQUEST_TEXT = {
  rejected: 'הבקשה נדחתה',
  settled: 'הילד מסודר',
  pending: 'ממתינה לאישור',
  missing_out: 'חסר הלוך',
  missing_back: 'חסר חזור',
};

const DIRECTIONS = ['to', 'from'];
const statusOf = (request, direction) => (direction === 'to' ? request.status_out : request.status_back);
const rideOf = (request, direction, rides) => rides[direction === 'to' ? request.out_ride_id : request.back_ride_id];
const usable = (ride) => Boolean(ride) && ride.status !== 'cancelled';

// The request that belongs to the child's coming activity: the earliest date, a request that is not rejected first.
function relevantRequest(requests, activityId, rides, today) {
  const dated = requests.map((request) => ({ request, ride: rides[request.out_ride_id] }))
    .filter(({ ride }) => ride && ride.activity_id === activityId && ride.ride_date >= today);
  if (!dated.length) return null;
  const first = dated.map(({ ride }) => ride.ride_date).sort()[0];
  const sameDay = dated.filter(({ ride }) => ride.ride_date === first)
    .sort((a, b) => String(b.request.created_at ?? '').localeCompare(String(a.request.created_at ?? '')));
  return (sameDay.find(({ request }) => !isRejected(request)) ?? sameDay[0]).request;
}

// The child's card for one activity (my_schedule). rides: ride id -> ride, each with `driver` ({ full_name, photo_path }).
// requests: the requests on this child. ownRides: rides of a parent in which this child holds the driver's seat.
export function scheduleItem({ activity, childId, requests, rides, ownRides, now = new Date() }) {
  const today = todayInJerusalem(now);
  const request = relevantRequest(requests, activity.id, rides, today);
  const own = ownRides.filter((ride) => ride.driver_child_id === childId && ride.activity_id === activity.id
    && ride.ride_date >= today && usable(ride));
  const date = request ? rides[request.out_ride_id].ride_date
    : own.length ? own.map((ride) => ride.ride_date).sort()[0]
      : nextDateForWeekday(activity.weekday, activity.start_time, now);
  const live = request && !isRejected(request);
  const directions = {};
  for (const direction of DIRECTIONS) {
    const mine = own.find((ride) => ride.ride_date === date && ride.direction === direction);
    const asked = live ? rideOf(request, direction, rides) : null;
    if (mine) directions[direction] = { covered: true, by_parent: true, ride_id: mine.id, ride_time: mine.ride_time.slice(0, 5), driver: mine.driver ?? null };
    else if (live && statusOf(request, direction) === 'approved' && usable(asked)) {
      directions[direction] = { covered: true, ride_id: asked.id, ride_time: asked.ride_time.slice(0, 5), driver: asked.driver ?? null };
    } else directions[direction] = { covered: false, pending: Boolean(live && statusOf(request, direction) === 'pending' && usable(asked)) };
  }
  const assigned = directions.to.covered && directions.from.covered;
  let reason = null;
  if (!assigned) {
    if (!request) reason = 'no_request';
    else if (isRejected(request)) reason = 'rejected';
    else if (!directions.to.covered && !directions.from.covered) reason = 'pending';
    else reason = directions.to.covered ? 'missing_back' : 'missing_out';
  }
  return { activity: { id: activity.id, name: activity.name, weekday: activity.weekday, start_time: activity.start_time }, date, assigned, reason, directions };
}
