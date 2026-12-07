create extension if not exists btree_gist with schema extensions;

create table public.room_bookings (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rehearsal_rooms(id) on delete restrict,
  booking_date date not null,
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null,
  artist_id uuid references public.artists(id) on delete set null,
  artist_name text not null check (artist_name = btrim(artist_name) and char_length(artist_name) between 1 and 120),
  notes text check (notes is null or char_length(notes) <= 500),
  status text not null default 'active' check (status in ('active', 'cancelled')),
  series_id uuid,
  created_at timestamptz not null default now(),
  check (end_minute > start_minute and end_minute - start_minute <= 1440),
  constraint room_bookings_no_overlap exclude using gist (
    room_id with =,
    int8range(
      (booking_date - date '2000-01-01')::bigint * 1440 + start_minute,
      (booking_date - date '2000-01-01')::bigint * 1440 + end_minute
    ) with &&
  ) where (status = 'active')
);
create index room_bookings_date_idx on public.room_bookings (booking_date);
create index room_bookings_artist_idx on public.room_bookings (artist_id);

alter table public.room_bookings enable row level security;
create policy "Admins manage room bookings" on public.room_bookings
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.room_bookings from anon, authenticated;
grant select, insert, update, delete on public.room_bookings to authenticated;
