// Join requests of a parent's children, and the parent's own rides that carry a child (ARCHITECTURE 3.4).
import { todayInJerusalem } from '../shared/dates.js';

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
  return data;
}

// The parent's own coming rides in which one of the children holds the driver's seat.
export async function fetchOwnChildRides(client, me, children, now = new Date()) {
  if (!children.length || !me.can_drive) return [];
  const { data, error } = await client.from('rides').select(RIDE)
    .eq('driver_id', me.id).in('driver_child_id', childIds(children)).in('status', ['open', 'full'])
    .gte('ride_date', todayInJerusalem(now));
  if (error) throw error;
  return data;
}
