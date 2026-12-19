-- M7, feature 23: profile photos. A private bucket, one object per parent: <user_id>.jpg.
-- Everyone signed in may read (the photo is shown on cards). A parent writes only the object that carries their own id.
-- A child account has no photo and writes nothing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy avatars_read on storage.objects for select to authenticated
  using (bucket_id = 'avatars');

create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg'
              and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'child');

create policy avatars_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg'
         and coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') <> 'child')
  with check (bucket_id = 'avatars' and name = auth.uid()::text || '.jpg');
