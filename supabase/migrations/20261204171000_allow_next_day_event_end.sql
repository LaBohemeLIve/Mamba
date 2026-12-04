alter table public.agenda_events drop constraint agenda_events_check;
alter table public.agenda_events add constraint agenda_events_time_check
  check (end_minute > start_minute and end_minute <= 2879);

create or replace function public.save_agenda_event(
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
    or p_end_minute is null or p_end_minute <= p_start_minute or p_end_minute > 2879 then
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
