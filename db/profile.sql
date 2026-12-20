-- Editing the own profile (name, phone, names of the children). Run after policies.sql.
-- The browser cannot update `parents` (only the manager's verification columns are granted), and it cannot read `phone`.
-- These two functions are the only way: they act on the signed-in user's own row, and nothing else can change
-- (not the role, not the driving permission, not the verification, not the ids, activities or areas of the children).

create or replace function public.get_my_phone() returns text
language sql stable security definer set search_path = ''
as $$ select phone from public.parents where id = (select auth.uid()) $$;

create or replace function public.update_my_profile(p_name text, p_phone text, p_children jsonb default null) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me public.parents;
  name_ text := btrim(coalesce(p_name, ''));
  phone_ text := nullif(btrim(coalesce(p_phone, '')), '');
  kids jsonb;
  i int;
  new_name text;
begin
  select * into me from public.parents where id = (select auth.uid());
  if not found or me.role = 'child' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if char_length(name_) < 2 or char_length(name_) > 60 then
    raise exception 'bad name' using errcode = '22023';
  end if;
  if phone_ is not null and phone_ !~ '^[0-9+() -]{7,20}$' then
    raise exception 'bad phone' using errcode = '22023';
  end if;

  kids := me.children;
  if me.role = 'parent' and p_children is not null then
    if jsonb_typeof(p_children) <> 'array' or jsonb_array_length(p_children) <> jsonb_array_length(me.children) then
      raise exception 'bad children' using errcode = '22023';
    end if;
    for i in 0 .. jsonb_array_length(me.children) - 1 loop
      new_name := btrim(coalesce(p_children -> i ->> 'name', ''));
      if (p_children -> i ->> 'id') is distinct from (me.children -> i ->> 'id') or char_length(new_name) < 1 or char_length(new_name) > 40 then
        raise exception 'bad children' using errcode = '22023';
      end if;
      -- only the name changes
      kids := jsonb_set(kids, array[i::text, 'name'], to_jsonb(new_name));
    end loop;
  end if;

  update public.parents set full_name = name_, phone = phone_, children = kids where id = me.id;
end $$;

revoke all on function public.get_my_phone() from public, anon;
revoke all on function public.update_my_profile(text, text, jsonb) from public, anon;
grant execute on function public.get_my_phone() to authenticated;
grant execute on function public.update_my_profile(text, text, jsonb) to authenticated;
