begin;

do $$
declare
  admin_id uuid;
  venue_id uuid;
  v_event_id uuid;
  duplicate_id uuid;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  if admin_id is null then raise exception 'No hay un administrador para la prueba.'; end if;
  if has_function_privilege('anon', 'public.agenda_event_action(uuid,text,date,text,integer,integer)', 'execute') then
    raise exception 'Un usuario anónimo puede ejecutar acciones.';
  end if;
  insert into public.venues (name) values ('Prueba de agenda temporal') returning id into venue_id;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  v_event_id := public.save_agenda_event(null, 'Prueba', venue_id, '2026-12-04', 1320, 1560,
    '[{"start_minute":1320,"end_minute":1440},{"start_minute":1440,"end_minute":1500}]'::jsonb);
  update public.agenda_slots set show_name = 'Show de prueba' where agenda_slots.event_id = v_event_id and start_minute = 1320;
  duplicate_id := public.agenda_event_action(v_event_id, 'duplicate', '2026-12-05');
  if (select count(*) from public.agenda_slots where agenda_slots.event_id = duplicate_id) <> 2
    or exists (select 1 from public.agenda_slots where agenda_slots.event_id = duplicate_id and show_name is not null) then
    raise exception 'La copia debe tener todos los horarios sin shows.';
  end if;
  begin
    perform public.agenda_event_action(v_event_id, 'duplicate', '2026-12-04');
    raise exception 'Se aceptó la fecha original.';
  exception when others then
    if sqlerrm <> 'Selecciona una fecha diferente.' then raise; end if;
  end;
  perform public.agenda_event_action(v_event_id, 'move', '2026-12-06');
  if not exists (select 1 from public.agenda_events where id = v_event_id and start_date = '2026-12-06')
    or not exists (select 1 from public.agenda_slots where agenda_slots.event_id = v_event_id and show_name = 'Show de prueba') then
    raise exception 'El evento movido debe conservar sus shows.';
  end if;
  perform public.agenda_event_action(v_event_id, 'rename', p_name => 'Nuevo nombre');
  if not exists (select 1 from public.agenda_events where id = v_event_id and name = 'Nuevo nombre') then
    raise exception 'No se renombró el evento.';
  end if;
  begin
    perform public.agenda_event_action(v_event_id, 'add_slot', p_start_minute => 1380, p_end_minute => 1450);
    raise exception 'Se aceptó un slot superpuesto.';
  exception when others then
    if sqlerrm <> 'El slot no puede superponerse con otro slot del evento.' then raise; end if;
  end;
  perform public.agenda_event_action(v_event_id, 'add_slot', p_start_minute => 1500, p_end_minute => 1560);
  perform public.agenda_event_action(v_event_id, 'clear_event');
  if (select count(*) from public.agenda_slots where agenda_slots.event_id = v_event_id) <> 3
    or exists (select 1 from public.agenda_slots where agenda_slots.event_id = v_event_id and show_name is not null) then
    raise exception 'Vaciar evento debe conservar los slots sin shows.';
  end if;
  update public.agenda_slots set show_name = 'Show de prueba' where agenda_slots.event_id = v_event_id and start_minute = 1320;
  perform public.agenda_event_action(v_event_id, 'clear_slots');
  if exists (select 1 from public.agenda_slots where agenda_slots.event_id = v_event_id) then
    raise exception 'Vaciar slots debe eliminar todos los slots.';
  end if;
  update public.agenda_slots set show_name = 'Show de prueba' where agenda_slots.event_id = duplicate_id and start_minute = 1320;
  perform public.agenda_event_action(duplicate_id, 'delete');
  if exists (select 1 from public.agenda_events where id = duplicate_id)
    or exists (select 1 from public.agenda_slots where agenda_slots.event_id = duplicate_id) then
    raise exception 'Eliminar evento debe eliminar sus slots.';
  end if;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  begin
    perform public.agenda_event_action(v_event_id, 'delete');
    raise exception 'Un usuario no administrador pudo modificar la agenda.';
  exception when others then
    if sqlerrm <> 'Solo un administrador puede modificar la agenda.' then raise; end if;
  end;
end;
$$;

rollback;
