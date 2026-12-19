-- SafeRide demo data (dummy only). Run AFTER the seven users exist in Supabase Auth.
-- Rows are matched to users by email, so no ids or passwords appear here.
do $$
declare
  admin_id uuid; dana uuid; sharon uuid; michal uuid; avi uuid; noam uuid; gal uuid;
  -- next week's Monday (basketball) and Wednesday (judo)
  bb1 date := current_date + ((1 - extract(dow from current_date)::int + 7) % 7) + 7;
  judo1 date := current_date + ((3 - extract(dow from current_date)::int + 7) % 7) + 7;
  -- this week's Monday (basketball) and next week's Thursday (art), for the matching examples (M4)
  bb0 date := current_date + ((1 - extract(dow from current_date)::int + 7) % 7);
  art1 date := current_date + ((4 - extract(dow from current_date)::int + 7) % 7) + 7;
  r1 uuid := 'a0000000-0000-0000-0000-000000000001';
  r2 uuid := 'a0000000-0000-0000-0000-000000000002';
  r3 uuid := 'a0000000-0000-0000-0000-000000000003';
  r4 uuid := 'a0000000-0000-0000-0000-000000000004';
  r5 uuid := 'a0000000-0000-0000-0000-000000000005';
  r6 uuid := 'a0000000-0000-0000-0000-000000000006';
  noam_kids jsonb := '[{"id":"noam_basketball","name":"נועם (דמה)","activity_id":"basketball","area_id":"ramat_aviv"},
                       {"id":"noam_judo","name":"נועם (דמה)","activity_id":"judo","area_id":"ramat_aviv"}]';
  -- Michal also has a second child, in another area, so the child filter and the area rule show
  michal_kids jsonb := '[{"id":"noam_basketball","name":"נועם (דמה)","activity_id":"basketball","area_id":"ramat_aviv"},
                         {"id":"noam_judo","name":"נועם (דמה)","activity_id":"judo","area_id":"ramat_aviv"},
                         {"id":"tamar_judo","name":"תמר (דמה)","activity_id":"judo","area_id":"ramat_gan"}]';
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

  delete from public.talk_messages;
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
    (michal, 'מיכל לוי (דמה)', '050-0000004', 'basketball', 'parent', null, false, 'verified', 'verified', 'not_verified', current_date, michal_kids),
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

  -- M4 matching examples. For Noam (basketball, ramat_aviv) these must show or not show:
  insert into public.rides (id, direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id, seats_total, seats_free, status) values
    -- shows: this week, "to" only, so the card says there is no return ride yet
    ('a0000000-0000-0000-0000-000000000007', 'to',   'basketball', bb0,     '16:30', sharon, 'ramat_aviv', 'gal_basketball', 3, 2, 'open'),
    -- hidden: another area
    ('a0000000-0000-0000-0000-000000000008', 'to',   'basketball', bb1,     '16:30', sharon, 'ramat_gan',  null, 3, 3, 'open'),
    -- hidden: full, cancelled, completed
    ('a0000000-0000-0000-0000-000000000009', 'from', 'basketball', bb1,     '18:30', dana,   'ramat_aviv', null, 3, 0, 'full'),
    ('a0000000-0000-0000-0000-000000000010', 'to',   'basketball', bb1,     '17:00', sharon, 'ramat_aviv', null, 3, 2, 'cancelled'),
    ('a0000000-0000-0000-0000-000000000011', 'to',   'basketball', bb1,     '17:15', sharon, 'ramat_aviv', null, 3, 1, 'completed'),
    -- hidden: another activity (nobody's child is in art)
    ('a0000000-0000-0000-0000-000000000012', 'to',   'art',        art1,    '16:00', dana,   'ramat_aviv', null, 3, 3, 'open'),
    -- hidden: a Tuesday, not the activity day
    ('a0000000-0000-0000-0000-000000000013', 'to',   'basketball', bb1 + 1, '16:30', sharon, 'ramat_aviv', null, 3, 3, 'open'),
    -- hidden: the date has passed
    ('a0000000-0000-0000-0000-000000000014', 'to',   'basketball', bb1 - 14, '16:30', dana,  'ramat_aviv', null, 3, 3, 'open'),
    -- shows for Tamar (judo, ramat_gan) only
    ('a0000000-0000-0000-0000-000000000015', 'to',   'judo',       judo1,   '16:00', sharon, 'ramat_gan',  null, 3, 3, 'open');

  insert into public.join_requests (parent_id, child_id, out_ride_id, back_ride_id, status_out, status_back, end_reason) values
    (michal, 'noam_basketball', r1, r2, 'approved', 'approved', null),
    (dana,   'ron_basketball',  r1, r2, 'approved', 'pending',  null),
    (michal, 'noam_basketball', r3, r4, 'rejected', 'rejected', 'out_rejected'),
    (michal, 'noam_judo',       r5, r6, 'pending',  'pending',  null),
    (sharon, 'gal_basketball',  r3, r4, 'approved', 'pending',  null);
  -- M5: Tamar (judo, ramat_gan): a rejected request on the first date, and on the next one the return ride is approved while the outbound ride is still pending
  insert into public.rides (id, direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id, seats_total, seats_free, status) values
    ('a0000000-0000-0000-0000-000000000016', 'from', 'judo', judo1,     '17:45', sharon, 'ramat_gan', null, 3, 3, 'open'),
    ('a0000000-0000-0000-0000-000000000017', 'to',   'judo', judo1 + 7, '16:00', dana,   'ramat_gan', null, 3, 3, 'open'),
    ('a0000000-0000-0000-0000-000000000018', 'from', 'judo', judo1 + 7, '17:45', sharon, 'ramat_gan', null, 3, 2, 'open');
  insert into public.join_requests (parent_id, child_id, out_ride_id, back_ride_id, status_out, status_back, end_reason) values
    (michal, 'tamar_judo', 'a0000000-0000-0000-0000-000000000015', 'a0000000-0000-0000-0000-000000000016', 'rejected', 'rejected', 'out_rejected'),
    (michal, 'tamar_judo', 'a0000000-0000-0000-0000-000000000017', 'a0000000-0000-0000-0000-000000000018', 'pending', 'approved', null);
  -- demo photos (assets/avatars/<name>.svg)
  update public.parents set photo_path = 'assets/avatars/' || split_part((select email from auth.users u where u.id = parents.id), '@', 1) || '.svg' where role = 'parent';

  -- the shared message board (needs db/talk.sql)
  insert into public.talk_messages (author_id, activity_id, child_id, body, created_at) values
    (admin_id, 'basketball', null, 'שימו לב: האימון ביום שני מתחיל בחצי שעה מאוחר יותר.', now() - interval '3 hours'),
    (sharon, 'basketball', 'gal_basketball', 'מי מוכן לחלק הסעות לאימון הבא? אפשר להתחלק.', now() - interval '2 hours'),
    (michal, 'judo', 'tamar_judo', 'יש מישהו מרמת גן שנוסע לג''ודו ביום רביעי?', now() - interval '40 minutes');
end $$;