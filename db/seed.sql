-- SafeRide demo data (dummy only). Run AFTER the seven users exist in Supabase Auth.
-- Rows are matched to users by email, so no ids or passwords appear here.
do $$
declare
  admin_id uuid; dana uuid; sharon uuid; michal uuid; avi uuid; noam uuid; gal uuid;
  -- next week's Monday (basketball) and Wednesday (judo)
  bb1 date := current_date + ((1 - extract(dow from current_date)::int + 7) % 7) + 7;
  judo1 date := current_date + ((3 - extract(dow from current_date)::int + 7) % 7) + 7;
  r1 uuid := 'a0000000-0000-0000-0000-000000000001';
  r2 uuid := 'a0000000-0000-0000-0000-000000000002';
  r3 uuid := 'a0000000-0000-0000-0000-000000000003';
  r4 uuid := 'a0000000-0000-0000-0000-000000000004';
  r5 uuid := 'a0000000-0000-0000-0000-000000000005';
  r6 uuid := 'a0000000-0000-0000-0000-000000000006';
  noam_kids jsonb := '[{"id":"noam_basketball","name":"נועם (דמה)","activity_id":"basketball","area_id":"ramat_aviv"},
                       {"id":"noam_judo","name":"נועם (דמה)","activity_id":"judo","area_id":"ramat_aviv"}]';
begin
  select id into admin_id from auth.users where email = 'admin@example.com';
  select id into dana from auth.users where email = 'dana@example.com';
  select id into sharon from auth.users where email = 'sharon@example.com';
  select id into michal from auth.users where email = 'michal@example.com';
  select id into avi from auth.users where email = 'avi@example.com';
  select id into noam from auth.users where email = 'noam@example.com';
  select id into gal from auth.users where email = 'gal@example.com';
  if admin_id is null or dana is null or sharon is null or michal is null or avi is null or noam is null or gal is null then
    raise exception 'some of the seven demo users are missing in Supabase Auth';
  end if;

  delete from public.join_requests;
  delete from public.rides;
  delete from public.parents;

  insert into public.parents (id, full_name, phone, activity_id, role, child_refs, can_drive,
                              license_status, insurance_status, background_status, verified_at, children) values
    (admin_id, 'מנהל החוג (דמה)', '050-0000001', 'basketball', 'admin', null, false, 'not_verified', 'not_verified', 'not_verified', null, '[]'),
    (dana, 'דנה כהן (דמה)', '050-0000002', 'basketball', 'parent', null, true, 'verified', 'verified', 'verified', current_date,
       '[{"id":"ron_basketball","name":"רון (דמה)","activity_id":"basketball","area_id":"ramat_aviv"}]'),
    (sharon, 'שרון ברק (דמה)', '050-0000003', 'basketball', 'parent', null, true, 'verified', 'verified', 'verified', current_date,
       '[{"id":"gal_basketball","name":"גל (דמה)","activity_id":"basketball","area_id":"ramat_aviv"}]'),
    (michal, 'מיכל לוי (דמה)', '050-0000004', 'basketball', 'parent', null, false, 'verified', 'verified', 'not_verified', current_date, noam_kids),
    (avi, 'אבי לוי (דמה)', '050-0000005', 'basketball', 'parent', null, false, 'not_verified', 'not_verified', 'not_verified', null, noam_kids),
    (noam, 'נועם (דמה)', null, 'basketball', 'child', '["noam_basketball","noam_judo"]', false, 'not_verified', 'not_verified', 'not_verified', null, '[]'),
    (gal, 'גל (דמה)', null, 'basketball', 'child', '["gal_basketball"]', false, 'not_verified', 'not_verified', 'not_verified', null, '[]');

  -- seats_free = seats_total - driver's child - approved directions of OTHER parents
  insert into public.rides (id, direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id, seats_total, seats_free) values
    (r1, 'to',   'basketball', bb1,     '16:30', dana,   'ramat_aviv', 'ron_basketball', 4, 2),
    (r2, 'from', 'basketball', bb1,     '18:30', sharon, 'ramat_aviv', 'gal_basketball', 4, 2),
    (r3, 'to',   'basketball', bb1 + 7, '16:30', sharon, 'ramat_aviv', 'gal_basketball', 3, 2),
    (r4, 'from', 'basketball', bb1 + 7, '18:30', dana,   'ramat_aviv', 'ron_basketball', 2, 1),
    (r5, 'to',   'judo',       judo1,   '16:00', dana,   'ramat_aviv', null, 3, 3),
    (r6, 'from', 'judo',       judo1,   '17:45', sharon, 'ramat_aviv', null, 3, 3);

  insert into public.join_requests (parent_id, child_id, out_ride_id, back_ride_id, status_out, status_back, end_reason) values
    (michal, 'noam_basketball', r1, r2, 'approved', 'approved', null),
    (dana,   'ron_basketball',  r1, r2, 'approved', 'pending',  null),
    (michal, 'noam_basketball', r3, r4, 'rejected', 'rejected', 'out_rejected'),
    (michal, 'noam_judo',       r5, r6, 'pending',  'pending',  null),
    (sharon, 'gal_basketball',  r3, r4, 'approved', 'pending',  null);
end $$;
