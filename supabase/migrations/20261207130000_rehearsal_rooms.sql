create table public.rehearsal_rooms (
  id uuid primary key default gen_random_uuid(),
  name text not null check (name = btrim(name) and char_length(name) between 1 and 80),
  capacity integer not null check (capacity between 1 and 500),
  description text check (description is null or char_length(description) <= 500),
  is_recording boolean not null default false,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index rehearsal_rooms_name_idx on public.rehearsal_rooms (lower(name));

create table public.rehearsal_hours (
  weekday smallint primary key check (weekday between 1 and 7),
  opens time,
  closes time,
  check ((opens is null) = (closes is null)),
  check (opens is null or opens <> closes)
);
insert into public.rehearsal_hours (weekday) select generate_series(1, 7);

alter table public.rehearsal_rooms enable row level security;
alter table public.rehearsal_hours enable row level security;
create policy "Admins manage rehearsal rooms" on public.rehearsal_rooms
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "Admins manage rehearsal hours" on public.rehearsal_hours
  for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.rehearsal_rooms, public.rehearsal_hours from anon, authenticated;
grant select, insert, update, delete on public.rehearsal_rooms to authenticated;
grant select, update on public.rehearsal_hours to authenticated;

create function public.save_rehearsal_hours(items jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
  day smallint;
  open_time time;
  close_time time;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) <> 7 then raise exception 'Se requieren los siete días de la semana'; end if;
  if (select count(distinct e->>'weekday') from jsonb_array_elements(items) e) <> 7 then raise exception 'Hay días repetidos'; end if;
  for item in select * from jsonb_array_elements(items) loop
    day := (item->>'weekday')::smallint;
    open_time := nullif(item->>'opens', '')::time;
    close_time := nullif(item->>'closes', '')::time;
    if day not between 1 and 7 then raise exception 'Día inválido'; end if;
    if (open_time is null) <> (close_time is null) then raise exception 'Indica apertura y cierre, o deja el día cerrado'; end if;
    if open_time = close_time then raise exception 'La apertura y el cierre no pueden coincidir'; end if;
    update public.rehearsal_hours set opens = open_time, closes = close_time where weekday = day;
  end loop;
end;
$$;

revoke all on function public.save_rehearsal_hours(jsonb) from public, anon;
grant execute on function public.save_rehearsal_hours(jsonb) to authenticated;
