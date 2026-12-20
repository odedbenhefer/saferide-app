-- SafeRide: the pick-up address of each child, for the driver's trip screen. Run after profile.sql.
-- A parent writes and reads only their own children's addresses. The browser can read just its own rows (policy), and cannot
-- write at all: set_child_addresses is the only way. The driver of a ride gets the address of an approved child from api/decide
-- ("trip"), with the secret key, and only on the ride day. Nothing else can read an address.

create table if not exists public.child_addresses (
  parent_id uuid not null references public.parents (id) on delete cascade,
  child_id text not null,
  address text not null check (char_length(btrim(address)) between 3 and 120),
  primary key (parent_id, child_id)
);

alter table public.child_addresses enable row level security;
revoke all on public.child_addresses from anon, authenticated;
grant select on public.child_addresses to authenticated;

drop policy if exists addresses_own on public.child_addresses;
create policy addresses_own on public.child_addresses for select to authenticated
  using (parent_id = (select auth.uid()));

-- p_items: [{ "child_id": "...", "address": "..." }]. An empty address removes the row. Only children of the signed-in parent.
create or replace function public.set_child_addresses(p_items jsonb) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  me public.parents;
  item jsonb;
  addr text;
begin
  select * into me from public.parents where id = (select auth.uid());
  if not found or me.role <> 'parent' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 20 then
    raise exception 'bad items' using errcode = '22023';
  end if;
  for item in select * from jsonb_array_elements(p_items) loop
    if not (me.children @> jsonb_build_array(jsonb_build_object('id', item ->> 'child_id'))) then
      raise exception 'not your child' using errcode = '42501';
    end if;
    addr := btrim(coalesce(item ->> 'address', ''));
    if addr = '' then
      delete from public.child_addresses where parent_id = me.id and child_id = item ->> 'child_id';
    else
      if char_length(addr) < 3 or char_length(addr) > 120 then
        raise exception 'bad address' using errcode = '22023';
      end if;
      insert into public.child_addresses (parent_id, child_id, address) values (me.id, item ->> 'child_id', addr)
        on conflict (parent_id, child_id) do update set address = excluded.address;
    end if;
  end loop;
end $$;

revoke all on function public.set_child_addresses(jsonb) from public, anon;
grant execute on function public.set_child_addresses(jsonb) to authenticated;
