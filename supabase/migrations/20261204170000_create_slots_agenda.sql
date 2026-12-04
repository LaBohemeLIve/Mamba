create table public.agenda_events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  venue_id uuid not null references public.venues(id) on delete restrict,
  start_date date not null,
  start_minute integer not null check (start_minute between 0 and 1439),
  end_minute integer not null,
  created_at timestamptz not null default now(),
  check (end_minute > start_minute and end_minute <= start_minute + 1440)
);

create index agenda_events_start_date_idx on public.agenda_events (start_date);
create index agenda_events_venue_id_idx on public.agenda_events (venue_id);

create table public.agenda_slots (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.agenda_events(id) on delete cascade,
  start_minute integer not null check (start_minute between 0 and 2879),
  end_minute integer not null check (end_minute > start_minute and end_minute <= 2880),
  show_name text check (show_name is null or char_length(btrim(show_name)) between 1 and 120)
);

create index agenda_slots_event_id_idx on public.agenda_slots (event_id);

alter table public.agenda_events enable row level security;
alter table public.agenda_slots enable row level security;

create policy "Admins can view agenda events" on public.agenda_events
for select to authenticated using (public.is_admin());
create policy "Admins can view agenda slots" on public.agenda_slots
for select to authenticated using (public.is_admin());

revoke all on public.agenda_events, public.agenda_slots from anon, authenticated;
grant select on public.agenda_events, public.agenda_slots to authenticated;

create function public.save_agenda_event(
  p_id uuid, p_name text, p_venue_id uuid, p_start_date date,
  p_start_minute integer, p_end_minute integer, p_slots jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
  slot record;
  previous_end integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede modificar la agenda.';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120
    or p_venue_id is null or p_start_date is null
    or p_start_minute is null or p_start_minute not between 0 and 1439
    or p_end_minute is null or p_end_minute <= p_start_minute
    or p_end_minute > p_start_minute + 1440 then
    raise exception 'Datos u horarios del evento inválidos.';
  end if;
  if jsonb_typeof(p_slots) is distinct from 'array' then
    raise exception 'La lista de slots es inválida.';
  end if;

  if p_id is null then
    insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
    values (btrim(p_name), p_venue_id, p_start_date, p_start_minute, p_end_minute)
    returning id into v_event_id;
  else
    select id into v_event_id from public.agenda_events where id = p_id for update;
    if not found then raise exception 'El evento ya no existe.'; end if;
    if exists (select 1 from public.agenda_slots where event_id = v_event_id and show_name is not null)
      and exists (
        select 1 from public.agenda_events e where e.id = v_event_id
          and (e.venue_id, e.start_date, e.start_minute, e.end_minute)
            is distinct from (p_venue_id, p_start_date, p_start_minute, p_end_minute)
      ) then
      raise exception 'No se puede cambiar el horario, la fecha ni el venue de un evento con slots ocupados.';
    end if;
    update public.agenda_events set name = btrim(p_name), venue_id = p_venue_id,
      start_date = p_start_date, start_minute = p_start_minute, end_minute = p_end_minute
    where id = v_event_id;
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
    where s.id is not null and not exists (
      select 1 from public.agenda_slots existing where existing.id = s.id and existing.event_id = v_event_id
    )
  ) or exists (
    select 1 from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
    where s.id is not null group by s.id having count(*) > 1
  ) then
    raise exception 'Los identificadores de slots son inválidos.';
  end if;

  if exists (
    select 1 from public.agenda_slots existing
    where existing.event_id = v_event_id and existing.show_name is not null
      and not exists (
        select 1 from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
        where s.id = existing.id and s.start_minute = existing.start_minute and s.end_minute = existing.end_minute
      )
  ) then
    raise exception 'No se puede modificar ni eliminar un slot ocupado.';
  end if;

  previous_end := p_start_minute;
  for slot in
    select * from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
    order by s.start_minute, s.end_minute
  loop
    if slot.start_minute is null or slot.end_minute is null
      or slot.start_minute < previous_end or slot.end_minute <= slot.start_minute
      or slot.end_minute > p_end_minute then
      raise exception 'Los slots deben estar dentro del evento y no superponerse.';
    end if;
    previous_end := slot.end_minute;
  end loop;

  delete from public.agenda_slots existing
  where existing.event_id = v_event_id
    and not exists (
      select 1 from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
      where s.id = existing.id
    );
  for slot in select * from jsonb_to_recordset(p_slots) as s(id uuid, start_minute integer, end_minute integer)
  loop
    if slot.id is null then
      insert into public.agenda_slots (event_id, start_minute, end_minute)
      values (v_event_id, slot.start_minute, slot.end_minute);
    else
      update public.agenda_slots set start_minute = slot.start_minute, end_minute = slot.end_minute
      where id = slot.id and agenda_slots.event_id = v_event_id;
    end if;
  end loop;
  return v_event_id;
end;
$$;

create function public.delete_agenda_event(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Solo un administrador puede modificar la agenda.'; end if;
  perform 1 from public.agenda_events where id = p_id for update;
  if not found then raise exception 'El evento ya no existe.'; end if;
  if exists (select 1 from public.agenda_slots where event_id = p_id and show_name is not null) then
    raise exception 'No se puede eliminar un evento con slots ocupados.';
  end if;
  delete from public.agenda_events where id = p_id;
end;
$$;

revoke all on function public.save_agenda_event(uuid, text, uuid, date, integer, integer, jsonb) from public;
revoke all on function public.delete_agenda_event(uuid) from public;
grant execute on function public.save_agenda_event(uuid, text, uuid, date, integer, integer, jsonb) to authenticated;
grant execute on function public.delete_agenda_event(uuid) to authenticated;
