create table if not exists public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  city text check (city is null or char_length(city) <= 120),
  address text check (address is null or char_length(address) <= 240),
  logo_file_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.venues enable row level security;

drop policy if exists "Admins manage venues" on public.venues;
create policy "Admins manage venues"
on public.venues
for all
to authenticated
using (public.is_admin())
with check (public.is_admin());

grant select, insert, update, delete on public.venues to authenticated;

create or replace function public.touch_venue_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists venues_touch_updated_at on public.venues;
create trigger venues_touch_updated_at
before update on public.venues
for each row execute function public.touch_venue_updated_at();
