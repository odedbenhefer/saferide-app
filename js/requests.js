// Join requests of a parent's children, and the parent's own rides that carry a child (ARCHITECTURE 3.4).
import { todayInJerusalem } from '../shared/dates.js';
import { withStoredPhotos } from './avatars.js';

const RIDE = 'id,direction,activity_id,ride_date,ride_time,driver_id,area_id,status,driver_child_id,'
  + 'driver:parents!driver_id(id,full_name,photo_path,license_status,insurance_status,background_status)';
export const REQUEST_COLUMNS = 'id,parent_id,child_id,out_ride_id,back_ride_id,status_out,status_back,end_reason,created_at,'
  + `out:rides!out_ride_id(${RIDE}),back:rides!back_ride_id(${RIDE})`;

const childIds = (children) => [...new Set(children.map((c) => c.id))];

// The database lets a parent read the requests of their own children, whoever sent them.
export async function fetchRequests(client, children) {
  if (!children.length) return [];
  const { data, error } = await client.from('join_requests').select(REQUEST_COLUMNS)
    .in('child_id', childIds(children)).order('created_at', { ascending: false });
  if (error) throw error;
  await withStoredPhotos(data.flatMap((q) => [q.out?.driver, q.back?.driver]));
  return data;
}

// The parent's own coming rides in which one of the children holds the driver's seat.
export async function fetchOwnChildRides(client, me, children, now = new Date()) {
  if (!children.length || !me.can_drive) return [];
  const { data, error } = await client.from('rides').select(RIDE)
    .eq('driver_id', me.id).in('driver_child_id', childIds(children)).in('status', ['open', 'full'])
    .gte('ride_date', todayInJerusalem(now));
  if (error) throw error;
  await withStoredPhotos(data.map((ride) => ride.driver));
  return data;
}

// Requests that wait on, or belong to, the rides this parent drives. The database lets a driver read them (requests_read).
export async function fetchDriverRequests(client, rideIds) {
  if (!rideIds.length) return [];
  const list = rideIds.join(',');
  const { data, error } = await client.from('join_requests').select(REQUEST_COLUMNS)
    .or(`out_ride_id.in.(${list}),back_ride_id.in.(${list})`).order('created_at');
  if (error) throw error;
  return data;
}

// Names of the parents and of their children, by id. A driver sees the name of a child that asks to join.
export async function fetchPeople(client) {
  const { data, error } = await client.from('parents').select('id,full_name,children').eq('role', 'parent');
  if (error) throw error;
  const people = { child: {}, parent: {} };
  for (const parent of data) {
    people.parent[parent.id] = parent.full_name;
    for (const child of parent.children ?? []) people.child[child.id] ??= child.name;
  }
  return people;
}
