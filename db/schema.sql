-- SafeRide: the three tables (ARCHITECTURE 3). Run once in the Supabase SQL Editor.

create table public.parents (
  id uuid primary key,                              -- equals auth.users.id
  full_name text not null,
  phone text,
  photo_path text,
  activity_id text not null,
  role text not null check (role in ('parent', 'admin', 'child')),
  child_refs jsonb,
  can_drive boolean not null default false,
  license_status text not null default 'not_verified' check (license_status in ('verified', 'not_verified')),
  insurance_status text not null default 'not_verified' check (insurance_status in ('verified', 'not_verified')),
  background_status text not null default 'not_verified' check (background_status in ('verified', 'not_verified')),
  verified_at date,
  children jsonb not null default '[]'::jsonb check (jsonb_typeof(children) = 'array'),
  constraint child_row_has_refs check (
    (role = 'child') = (
      case when child_refs is null then false
           else jsonb_typeof(child_refs) = 'array' and jsonb_array_length(child_refs) >= 1
      end
    )
  )
);

create table public.rides (
  id uuid primary key default gen_random_uuid(),
  direction text not null check (direction in ('to', 'from')),
  activity_id text not null,
  ride_date date not null,
  ride_time time not null,
  driver_id uuid not null references public.parents (id),
  area_id text not null,
  driver_child_id text,
  seats_total int not null check (seats_total between 1 and 8),
  seats_free int not null,
  status text not null default 'open' check (status in ('open', 'full', 'cancelled', 'completed')),
  arrivals jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint seats_free_in_range check (seats_free between 0 and seats_total),
  constraint open_has_seats check (status <> 'open' or seats_free > 0),
  constraint full_has_none check (status <> 'full' or seats_free = 0),
  constraint driver_child_takes_a_seat check (driver_child_id is null or seats_total >= 2)
);

create table public.join_requests (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid not null references public.parents (id),
  child_id text not null,
  out_ride_id uuid not null references public.rides (id),
  back_ride_id uuid not null references public.rides (id),
  status_out text not null default 'pending' check (status_out in ('pending', 'approved', 'rejected')),
  status_back text not null default 'pending' check (status_back in ('pending', 'approved', 'rejected')),
  end_reason text check (end_reason in ('out_rejected', 'back_rejected', 'out_cancelled', 'back_cancelled')),
  created_at timestamptz not null default now(),
  constraint two_different_rides check (out_ride_id <> back_ride_id),
  constraint one_request_per_pair unique (child_id, out_ride_id, back_ride_id),
  constraint both_rejected_together check ((status_out = 'rejected') = (status_back = 'rejected')),
  constraint rejected_has_reason check ((status_out = 'rejected') = (end_reason is not null))
);

-- No access from the browser until policies.sql (M2). The secret key in the functions still works.
alter table public.parents enable row level security;
alter table public.rides enable row level security;
alter table public.join_requests enable row level security;
