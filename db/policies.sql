-- SafeRide: RLS and grants (ARCHITECTURE 4.4). Run after schema.sql.
-- anon gets nothing. Nobody changes seats or request status from the browser: only api/decide does.

alter table parents enable row level security;
alter table rides enable row level security;
alter table join_requests enable row level security;

revoke all on public.parents, rides, join_requests from anon, authenticated;

-- parents: קריאה לכל משתמש שאינו ילד (קהילה סגורה), בלי phone. ילד קורא רק את שורת עצמו.
-- עדכון רק של עמודות האימות.
-- ילד מזוהה לפי app_metadata.role = 'child' ב-token (נקבע ידנית, לא ניתן לשינוי בידי המשתמש).
-- בדיקה על ה-token ולא על שורה בטבלה, כדי שלא תהיה רקורסיה בין parents, rides ו-join_requests.
grant select (id, full_name, photo_path, activity_id, role, child_refs, can_drive,
              license_status, insurance_status, background_status, verified_at, children)
  on public.parents to authenticated;
grant update (can_drive, license_status, insurance_status, background_status, verified_at)
  on public.parents to authenticated;
-- arrivals מוחרגת מכאן: ההורה מקבל אותה רק מ-my_arrivals, כדי שלא יראה דיווחים של ילדים אחרים (פיצ'ר 33).
grant select (id, direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id,
              seats_total, seats_free, status, created_at) on public.rides to authenticated;
grant insert (direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id,
              seats_total, seats_free, status) on public.rides to authenticated;   -- אין update או delete מהדפדפן
grant select, insert on public.join_requests to authenticated;  -- אין update או delete מהדפדפן

create policy parents_read on public.parents for select to authenticated
  using (id = (select auth.uid())
         or (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'child');

-- A subquery on parents inside a parents policy recurses, so the admin check is a function
-- in a schema the API does not expose.
create schema if not exists private;
create or replace function private.admin_activity() returns text
language sql stable security definer set search_path = ''
as $$ select activity_id from public.parents where id = (select auth.uid()) and role = 'admin' $$;
revoke all on function private.admin_activity() from public;
grant usage on schema private to authenticated;
grant execute on function private.admin_activity() to authenticated;

create policy parents_admin_update on public.parents for update to authenticated
  using (activity_id = (select private.admin_activity()))
  with check (activity_id = (select private.admin_activity()));

create policy rides_read on public.rides for select to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'child');

create policy rides_insert on public.rides for insert to authenticated
  with check (
    driver_id = (select auth.uid())
    and status = 'open'
    and exists (select 1 from public.parents p where p.id = (select auth.uid()) and p.can_drive)
    and (
      (driver_child_id is null and seats_free = seats_total)
      or (driver_child_id is not null
          and seats_total >= 2 and seats_free = seats_total - 1
          and exists (select 1 from public.parents p
                      where p.id = (select auth.uid())
                        and p.children @> jsonb_build_array(
                              jsonb_build_object('id', rides.driver_child_id,
                                                 'activity_id', rides.activity_id))))
    )
  );

create policy requests_read on public.join_requests for select to authenticated
  using (
    parent_id = (select auth.uid())
    -- ההורה השני של הילד רואה את הבקשה גם הוא
    or exists (select 1 from public.parents p
               where p.id = (select auth.uid())
                 and p.children @> jsonb_build_array(jsonb_build_object('id', join_requests.child_id)))
    or exists (select 1 from public.rides r
               where r.id in (join_requests.out_ride_id, join_requests.back_ride_id)
                 and r.driver_id = (select auth.uid()))
  );

create policy requests_insert on public.join_requests for insert to authenticated
  with check (
    parent_id = (select auth.uid())
    and end_reason is null
    and exists (select 1 from public.parents p
                where p.id = (select auth.uid())
                  and p.children @> jsonb_build_array(jsonb_build_object('id', join_requests.child_id)))
    and exists (select 1 from public.rides o, public.rides b
                where o.id = join_requests.out_ride_id and b.id = join_requests.back_ride_id
                  and o.direction = 'to' and b.direction = 'from'
                  and o.activity_id = b.activity_id and o.ride_date = b.ride_date
                  -- כל כיוון: הסעה של מסיע אחר (ממתינה, פתוחה),
                  -- או הסעה של המבקש עצמו שהילד הזה נמצא בה (מאושר מראש) - החריג, סעיף 1 פער 9
                  and ((o.driver_id <> (select auth.uid()) and o.status = 'open'
                        and join_requests.status_out = 'pending')
                    or (o.driver_id = (select auth.uid()) and o.driver_child_id = join_requests.child_id
                        and o.status in ('open', 'full') and join_requests.status_out = 'approved'))
                  and ((b.driver_id <> (select auth.uid()) and b.status = 'open'
                        and join_requests.status_back = 'pending')
                    or (b.driver_id = (select auth.uid()) and b.driver_child_id = join_requests.child_id
                        and b.status in ('open', 'full') and join_requests.status_back = 'approved'))
                  and not (o.driver_id = (select auth.uid()) and b.driver_id = (select auth.uid())))
  );
