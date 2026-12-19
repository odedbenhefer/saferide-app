-- SafeRide: the shared message board ("לוח הודעות שיתופי"), a fourth table added after M4 on Oded's decision.
-- Run after policies.sql. Text only. Read: not a child account, and the message is the reader's own, written by the
-- activity manager, or about an activity one of the reader's children is in; the manager reads everything.
-- Write: only in your own name, 1 to 500 characters, about an activity of your child (a manager: any activity).

create table public.talk_messages (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.parents (id),
  activity_id text not null,
  child_id text,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.talk_messages enable row level security;
revoke all on public.talk_messages from anon, authenticated;
grant select (id, author_id, activity_id, child_id, body, created_at) on public.talk_messages to authenticated;
grant insert (author_id, activity_id, child_id, body) on public.talk_messages to authenticated;  -- no update or delete

create index talk_messages_created_idx on public.talk_messages (created_at desc);

create policy talk_read on public.talk_messages for select to authenticated
  using (
    (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'child'
    and (
      author_id = (select auth.uid())
      or (select private.admin_activity()) is not null
      or exists (select 1 from public.parents a where a.id = talk_messages.author_id and a.role = 'admin')
      or exists (select 1 from public.parents p
                 where p.id = (select auth.uid())
                   and p.children @> jsonb_build_array(jsonb_build_object('activity_id', talk_messages.activity_id)))
    )
  );

create policy talk_insert on public.talk_messages for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (select auth.jwt() -> 'app_metadata' ->> 'role') is distinct from 'child'
    and (
      -- the manager: any activity, no child
      ((select private.admin_activity()) is not null and child_id is null)
      -- a parent: an activity of their child, and the child shown is one of theirs in that activity (or none)
      or exists (select 1 from public.parents p
                 where p.id = (select auth.uid()) and p.role = 'parent'
                   and (jsonb_array_length(p.children) = 0
                        or (p.children @> jsonb_build_array(jsonb_build_object('activity_id', talk_messages.activity_id))
                            and (talk_messages.child_id is null
                                 or p.children @> jsonb_build_array(jsonb_build_object('id', talk_messages.child_id,
                                                                                       'activity_id', talk_messages.activity_id))))))
    )
  );
