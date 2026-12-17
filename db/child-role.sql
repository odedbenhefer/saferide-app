-- Mark the two child users. The policies read this claim from the token, and a user cannot change it.
-- Run after the users exist. A signed-in child has to sign in again to get the new token.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"child"}'::jsonb
where email in ('noam@example.com', 'gal@example.com');
