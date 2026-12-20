-- SafeRide presentation data for the demo user Dana (dummy data only).
-- Run in the Supabase SQL Editor. It can be run again at any time: it resets the rides, the requests and the message board
-- to the same story, and gives Dana three children (two in different activities, one in another area).
-- Change `mon` to the Monday of the week you present (basketball is on Mondays, judo on Wednesdays, art on Thursdays).
-- Everything is relative to that Monday, so the story always has: this week, next weeks, a past ride, and a ride "today" when mon is today.
do $$
declare
  mon date := date '2026-12-21';
  admin_id uuid; dana uuid; sharon uuid; michal uuid;
  r text := 'a0000000-0000-0000-0000-0000000000';
  dana_kids jsonb := '[{"id":"ron_basketball","name":"רון (דמה)","activity_id":"basketball","area_id":"ramat_aviv"},
                       {"id":"ron_art","name":"רון (דמה)","activity_id":"art","area_id":"ramat_aviv"},
                       {"id":"maya_judo","name":"מאיה (דמה)","activity_id":"judo","area_id":"ramat_gan"}]';
begin
  select id into admin_id from auth.users where email = 'admin@example.com';
  select id into dana from auth.users where email = 'dana@example.com';
  select id into sharon from auth.users where email = 'sharon@example.com';
  select id into michal from auth.users where email = 'michal@example.com';
  if admin_id is null or dana is null or sharon is null or michal is null then
    raise exception 'the demo users are missing in Supabase Auth';
  end if;

  update public.parents set children = dana_kids where id = dana;

  delete from public.talk_messages;
  delete from public.join_requests;
  delete from public.rides;

  -- seats_free = seats_total - the driver's own child - the directions approved for other parents
  insert into public.rides (id, direction, activity_id, ride_date, ride_time, driver_id, area_id, driver_child_id, seats_total, seats_free, status, arrivals) values
    -- Monday of the show: Dana drives Ron both ways. Noam rides with her, Gal's request for the way back waits. Ron's arrival was reported.
    ((r || '19')::uuid, 'to',   'basketball', mon, '16:30', dana, 'ramat_aviv', 'ron_basketball', 4, 2, 'open', jsonb_build_object('ron_basketball', jsonb_build_object('driver_at', (mon + time '16:45')::text || '+02'))),
    ((r || '20')::uuid, 'from', 'basketball', mon, '18:30', dana, 'ramat_aviv', 'ron_basketball', 3, 1, 'open', '{}'),
    ((r || '07')::uuid, 'to',   'basketball', mon, '16:30', sharon, 'ramat_aviv', 'gal_basketball', 3, 2, 'open', '{}'),
    -- next Monday: Ron's way there is Dana's, the way back (Sharon's) is still pending
    ((r || '01')::uuid, 'to',   'basketball', mon + 7, '16:30', dana,   'ramat_aviv', 'ron_basketball', 4, 2, 'open', '{}'),
    ((r || '02')::uuid, 'from', 'basketball', mon + 7, '18:30', sharon, 'ramat_aviv', 'gal_basketball', 4, 2, 'open', '{}'),
    ((r || '08')::uuid, 'to',   'basketball', mon + 7, '16:30', sharon, 'ramat_gan',  null, 3, 3, 'open', '{}'),
    ((r || '10')::uuid, 'to',   'basketball', mon + 7, '17:00', sharon, 'ramat_aviv', null, 3, 2, 'cancelled', '{}'),
    ((r || '11')::uuid, 'to',   'basketball', mon + 7, '17:15', sharon, 'ramat_aviv', null, 3, 1, 'completed', '{}'),
    ((r || '13')::uuid, 'to',   'basketball', mon + 8, '16:30', sharon, 'ramat_aviv', null, 3, 3, 'open', '{}'),
    -- in two weeks: Dana drives Ron home, the way there is still free to ask for (a live request in the demo)
    ((r || '03')::uuid, 'to',   'basketball', mon + 14, '16:30', sharon, 'ramat_aviv', 'gal_basketball', 3, 2, 'open', '{}'),
    ((r || '04')::uuid, 'from', 'basketball', mon + 14, '18:30', dana,   'ramat_aviv', 'ron_basketball', 2, 1, 'open', '{}'),
    -- in three weeks: a full ride of Dana, and Ron's request was rejected
    ((r || '21')::uuid, 'to',   'basketball', mon + 21, '16:30', sharon, 'ramat_aviv', 'gal_basketball', 3, 1, 'open', '{}'),
    ((r || '09')::uuid, 'from', 'basketball', mon + 21, '18:30', dana,   'ramat_aviv', null, 2, 0, 'full', '{}'),
    -- the past: a ride that ended, one that was never closed, and a cancelled one (the profile history)
    ((r || '23')::uuid, 'from', 'basketball', mon - 7, '18:30', dana, 'ramat_aviv', null, 3, 1, 'completed', '{}'),
    ((r || '14')::uuid, 'to',   'basketball', mon - 7, '16:30', dana, 'ramat_aviv', null, 3, 3, 'open', '{}'),
    ((r || '22')::uuid, 'to',   'judo',       mon - 5, '16:00', dana, 'ramat_aviv', null, 3, 3, 'cancelled', '{}'),
    -- judo (Wednesday): Maya, in Ramat Gan
    ((r || '24')::uuid, 'to',   'judo', mon + 2, '16:00', sharon, 'ramat_gan', null, 3, 3, 'open', '{}'),
    ((r || '25')::uuid, 'from', 'judo', mon + 2, '17:45', sharon, 'ramat_gan', null, 3, 3, 'open', '{}'),
    ((r || '05')::uuid, 'to',   'judo', mon + 9, '16:00', dana,   'ramat_aviv', null, 3, 3, 'open', '{}'),
    ((r || '06')::uuid, 'from', 'judo', mon + 9, '17:45', sharon, 'ramat_aviv', null, 3, 3, 'open', '{}'),
    ((r || '15')::uuid, 'to',   'judo', mon + 9, '16:00', sharon, 'ramat_gan',  null, 3, 3, 'open', '{}'),
    ((r || '16')::uuid, 'from', 'judo', mon + 9, '17:45', sharon, 'ramat_gan',  null, 3, 3, 'open', '{}'),
    ((r || '17')::uuid, 'to',   'judo', mon + 16, '16:00', dana,   'ramat_gan', null, 3, 3, 'open', '{}'),
    ((r || '18')::uuid, 'from', 'judo', mon + 16, '17:45', sharon, 'ramat_gan', null, 3, 2, 'open', '{}'),
    -- art (Thursday): Ron
    ((r || '26')::uuid, 'to',   'art', mon + 3, '16:00', sharon, 'ramat_aviv', null, 3, 3, 'open', '{}'),
    ((r || '27')::uuid, 'from', 'art', mon + 3, '17:30', sharon, 'ramat_aviv', null, 3, 2, 'open', '{}'),
    ((r || '12')::uuid, 'to',   'art', mon + 10, '16:00', dana,   'ramat_aviv', 'ron_art', 3, 2, 'open', '{}'),
    ((r || '28')::uuid, 'from', 'art', mon + 10, '17:30', sharon, 'ramat_aviv', null, 3, 3, 'open', '{}');

  insert into public.join_requests (parent_id, child_id, out_ride_id, back_ride_id, status_out, status_back, end_reason) values
    -- Monday of the show
    (dana,   'ron_basketball', (r || '19')::uuid, (r || '20')::uuid, 'approved', 'approved', null),
    (michal, 'noam_basketball', (r || '19')::uuid, (r || '20')::uuid, 'approved', 'approved', null),
    (sharon, 'gal_basketball', (r || '07')::uuid, (r || '20')::uuid, 'approved', 'pending', null),
    -- next Monday
    (michal, 'noam_basketball', (r || '01')::uuid, (r || '02')::uuid, 'approved', 'approved', null),
    (dana,   'ron_basketball', (r || '01')::uuid, (r || '02')::uuid, 'approved', 'pending', null),
    -- in two weeks
    (michal, 'noam_basketball', (r || '03')::uuid, (r || '04')::uuid, 'rejected', 'rejected', 'out_rejected'),
    (sharon, 'gal_basketball', (r || '03')::uuid, (r || '04')::uuid, 'approved', 'pending', null),
    -- in three weeks
    (michal, 'noam_basketball', (r || '21')::uuid, (r || '09')::uuid, 'approved', 'approved', null),
    (sharon, 'gal_basketball', (r || '21')::uuid, (r || '09')::uuid, 'approved', 'approved', null),
    (dana,   'ron_basketball', (r || '21')::uuid, (r || '09')::uuid, 'rejected', 'rejected', 'out_rejected'),
    -- judo
    (dana,   'maya_judo', (r || '24')::uuid, (r || '25')::uuid, 'pending', 'pending', null),
    (michal, 'noam_judo', (r || '05')::uuid, (r || '06')::uuid, 'pending', 'pending', null),
    (michal, 'tamar_judo', (r || '15')::uuid, (r || '16')::uuid, 'rejected', 'rejected', 'out_rejected'),
    (michal, 'tamar_judo', (r || '17')::uuid, (r || '18')::uuid, 'pending', 'approved', null),
    -- art: the way back was approved, the way there waits
    (dana,   'ron_art', (r || '26')::uuid, (r || '27')::uuid, 'pending', 'approved', null);

  insert into public.talk_messages (author_id, activity_id, child_id, body, created_at) values
    (admin_id, 'basketball', null, 'שימו לב: האימון ביום שני מתחיל בחצי שעה מאוחר יותר.', now() - interval '5 hours'),
    (sharon, 'basketball', 'gal_basketball', 'מי מוכן לחלק הסעות לאימון הבא? אפשר להתחלק.', now() - interval '3 hours'),
    (dana, 'basketball', 'ron_basketball', 'ביום שני יש לי עוד שני מקומות פנויים בהסעה מרמת אביב. מוזמנים לבקש הצטרפות באפליקציה.', now() - interval '90 minutes'),
    (michal, 'judo', 'tamar_judo', 'יש מישהו מרמת גן שנוסע לג''ודו ביום רביעי?', now() - interval '40 minutes'),
    (dana, 'art', 'ron_art', 'מי נוסע לאומנות ביום חמישי? אשמח להתחלק בהסעות.', now() - interval '15 minutes');

  -- pick-up addresses for the trip screen (dummy addresses; db/trip.sql must be run first)
  delete from public.child_addresses;
  insert into public.child_addresses (parent_id, child_id, address) values
    (dana,   'ron_basketball',  'הרצל 12 (דמה), תל אביב'),
    (dana,   'ron_art',         'הרצל 12 (דמה), תל אביב'),
    (dana,   'maya_judo',       'ז''בוטינסקי 40 (דמה), רמת גן'),
    (sharon, 'gal_basketball',  'איינשטיין 8 (דמה), תל אביב'),
    (michal, 'noam_basketball', 'ברודצקי 21 (דמה), תל אביב'),
    (michal, 'noam_judo',       'ברודצקי 21 (דמה), תל אביב'),
    (michal, 'tamar_judo',      'ביאליק 5 (דמה), רמת גן');
end $$;
