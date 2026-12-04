create function public.agenda_event_action(
  p_event_id uuid,
  p_action text,
  p_date date default null,
  p_name text default null,
  p_start_minute integer default null,
  p_end_minute integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  original public.agenda_events%rowtype;
  result_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Solo un administrador puede modificar la agenda.';
  end if;

  select * into original from public.agenda_events where id = p_event_id for update;
  if not found then raise exception 'El evento ya no existe.'; end if;

  case p_action
    when 'move', 'duplicate' then
      if p_date is null or p_date = original.start_date then
        raise exception 'Selecciona una fecha diferente.';
      end if;
      if p_action = 'move' then
        update public.agenda_events set start_date = p_date where id = original.id;
        result_id := original.id;
      else
        insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
        values (original.name, original.venue_id, p_date, original.start_minute, original.end_minute)
        returning id into result_id;
        insert into public.agenda_slots (event_id, start_minute, end_minute)
        select result_id, s.start_minute, s.end_minute
        from public.agenda_slots s where s.event_id = original.id;
      end if;
    when 'rename' then
      if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
        raise exception 'El nombre del evento es inválido.';
      end if;
      update public.agenda_events set name = btrim(p_name) where id = original.id;
      result_id := original.id;
    when 'add_slot' then
      if p_start_minute is null or p_end_minute is null
        or p_start_minute < original.start_minute or p_end_minute > original.end_minute
        or p_end_minute <= p_start_minute then
        raise exception 'El slot debe estar dentro del horario del evento.';
      end if;
      if exists (
        select 1 from public.agenda_slots s where s.event_id = original.id
          and s.start_minute < p_end_minute and p_start_minute < s.end_minute
      ) then
        raise exception 'El slot no puede superponerse con otro slot del evento.';
      end if;
      insert into public.agenda_slots (event_id, start_minute, end_minute)
      values (original.id, p_start_minute, p_end_minute);
      result_id := original.id;
    when 'clear_event' then
      update public.agenda_slots set show_name = null
      where event_id = original.id and show_name is not null;
      result_id := original.id;
    when 'clear_slots' then
      delete from public.agenda_slots where event_id = original.id;
      result_id := original.id;
    when 'delete' then
      delete from public.agenda_events where id = original.id;
      result_id := original.id;
    else
      raise exception 'Acción de agenda inválida.';
  end case;
  return result_id;
end;
$$;

revoke all on function public.agenda_event_action(uuid, text, date, text, integer, integer) from public, anon, authenticated;
grant execute on function public.agenda_event_action(uuid, text, date, text, integer, integer) to authenticated;
