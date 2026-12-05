create function public.reorder_agenda_slots(p_event_id uuid, p_expected jsonb, p_order uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  event_row public.agenda_events%rowtype;
  item record;
  next_start integer;
  slot_count integer;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede modificar la agenda.';
  end if;
  select * into event_row from public.agenda_events where id = p_event_id for update;
  if not found then raise exception 'El evento ya no existe.'; end if;
  if jsonb_typeof(p_expected) is distinct from 'array' or p_order is null then
    raise exception 'El orden de slots es inválido.';
  end if;

  select count(*), min(start_minute) into slot_count, next_start
  from public.agenda_slots where event_id = p_event_id;
  if slot_count < 2 or jsonb_array_length(p_expected) <> slot_count or cardinality(p_order) <> slot_count
    or (select count(distinct value) from unnest(p_order) as ids(value)) <> slot_count
    or (select count(distinct id) from jsonb_to_recordset(p_expected) as expected(id uuid, start_minute integer, end_minute integer)) <> slot_count
    or exists (
      select 1 from jsonb_to_recordset(p_expected) as expected(id uuid, start_minute integer, end_minute integer)
      where not exists (
        select 1 from public.agenda_slots s where s.event_id = p_event_id and s.id = expected.id
          and s.start_minute = expected.start_minute and s.end_minute = expected.end_minute
      )
    )
    or exists (
      select 1 from unnest(p_order) as ids(value)
      where not exists (select 1 from public.agenda_slots s where s.event_id = p_event_id and s.id = ids.value)
    ) then
    raise exception 'Los slots cambiaron; actualiza la agenda e inténtalo nuevamente.';
  end if;

  if next_start < event_row.start_minute or next_start + (
    select sum(end_minute - start_minute) from public.agenda_slots where event_id = p_event_id
  ) > event_row.end_minute then
    raise exception 'Los slots no caben dentro del horario del evento.';
  end if;
  for item in
    select s.id, s.end_minute - s.start_minute as duration
    from unnest(p_order) with ordinality as ids(value, position)
    join public.agenda_slots s on s.id = ids.value and s.event_id = p_event_id
    order by ids.position
  loop
    update public.agenda_slots set start_minute = next_start, end_minute = next_start + item.duration
    where id = item.id;
    next_start := next_start + item.duration;
  end loop;
end;
$$;
revoke all on function public.reorder_agenda_slots(uuid, jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_agenda_slots(uuid, jsonb, uuid[]) to authenticated;
