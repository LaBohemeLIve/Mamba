create table public.agreements (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  minimum_tickets integer not null default 0 check (minimum_tickets >= 0),
  type text not null check (type in ('free', 'ticket_percentage', 'fixed_cost', 'cache', 'other')),
  sound_included boolean not null,
  sound_cost numeric check (
    (sound_included and sound_cost is null) or
    (not sound_included and sound_cost is not null and sound_cost between 0 and 9999999999.99 and sound_cost = round(sound_cost, 2))
  ),
  included_consumptions text,
  description text,
  conditions text,
  created_at timestamptz not null default now()
);

create index agreements_name_idx on public.agreements (name);
alter table public.agreements enable row level security;
create policy "Admins manage agreements" on public.agreements
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.agreements from anon, authenticated;
grant select, insert, update, delete on public.agreements to authenticated;
