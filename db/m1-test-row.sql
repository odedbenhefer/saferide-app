-- M1 only: one test row for api/decide, then delete it at the end of the milestone.
insert into public.parents (id, full_name, activity_id, role)
values ('11111111-1111-1111-1111-111111111111', 'שורת בדיקה', 'basketball', 'parent');

-- must be rejected by the CHECK constraints (more free seats than seats):
-- insert into public.rides (direction, activity_id, ride_date, ride_time, driver_id, area_id, seats_total, seats_free)
-- values ('to', 'basketball', current_date, '17:00', '11111111-1111-1111-1111-111111111111', 'ramat_aviv', 2, 3);

-- at the end of M1:
-- delete from public.parents where id = '11111111-1111-1111-1111-111111111111';
