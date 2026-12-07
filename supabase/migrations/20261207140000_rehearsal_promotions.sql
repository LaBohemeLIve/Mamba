create table public.rehearsal_promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  monthly_hours numeric(6, 2) not null check (monthly_hours > 0 and monthly_hours <= 744),
  price numeric(12, 2) not null check (price >= 0),
  created_at timestamptz not null default now()
);
create unique index rehearsal_promotions_name_idx on public.rehearsal_promotions (lower(name));

alter table public.rehearsal_promotions enable row level security;
create policy "Admins manage rehearsal promotions" on public.rehearsal_promotions
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.rehearsal_promotions from anon, authenticated;
grant select, insert, update, delete on public.rehearsal_promotions to authenticated;
