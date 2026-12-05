do $$
#variable_conflict use_variable
declare
  admin_id uuid;
  venue_id uuid;
  artist_id uuid;
  event_id uuid;
  first_id uuid;
  second_id uuid;
  third_id uuid;
  expected jsonb;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  insert into public.venues (name) values ('Venue de prueba') returning id into venue_id;
  insert into public.artists (project_name, type_id, genre_id, contact_name, phone)
    values ('Artista de prueba', (select id from public.artist_types limit 1), (select id from public.music_genres limit 1), 'Contacto', '123') returning id into artist_id;
  event_id := public.save_agenda_event(null, 'Evento de prueba', venue_id, '2026-12-06', 1320, 1620,
    '[{"start_minute":1380,"end_minute":1410},{"start_minute":1440,"end_minute":1500},{"start_minute":1530,"end_minute":1575}]'::jsonb);
  select id into first_id from public.agenda_slots where agenda_slots.event_id = event_id and start_minute = 1380;
  select id into second_id from public.agenda_slots where agenda_slots.event_id = event_id and start_minute = 1440;
  select id into third_id from public.agenda_slots where agenda_slots.event_id = event_id and start_minute = 1530;
  perform public.save_slot_show(third_id, artist_id,
    '{"name":"Acuerdo","minimum_tickets":10,"type":"free","sound_included":true,"sound_cost":null,"description":"Términos"}'::jsonb, false);
  select jsonb_agg(jsonb_build_object('id', id, 'start_minute', start_minute, 'end_minute', end_minute))
    into expected from public.agenda_slots where agenda_slots.event_id = event_id;
  perform public.reorder_agenda_slots(event_id, expected, array[third_id, first_id, second_id]);
  if not exists (select 1 from public.agenda_slots where id = third_id and start_minute = 1380 and end_minute = 1425 and show_name = 'Artista de prueba')
    or not exists (select 1 from public.agenda_slots where id = first_id and start_minute = 1425 and end_minute = 1455)
    or not exists (select 1 from public.agenda_slots where id = second_id and start_minute = 1455 and end_minute = 1515)
    or not exists (select 1 from public.slot_shows where slot_id = third_id and minimum_tickets = 10 and description = 'Términos') then
    raise exception 'El orden, horarios o show no se conservaron.';
  end if;
  begin
    perform public.reorder_agenda_slots(event_id, expected, array[first_id, second_id, third_id]);
    raise exception 'Se aceptó una versión desactualizada.';
  exception when others then
    if sqlerrm <> 'Los slots cambiaron; actualiza la agenda e inténtalo nuevamente.' then raise; end if;
  end;
  select jsonb_agg(jsonb_build_object('id', id, 'start_minute', start_minute, 'end_minute', end_minute))
    into expected from public.agenda_slots where agenda_slots.event_id = event_id;
  begin
    perform public.reorder_agenda_slots(event_id, expected, array[first_id, first_id, third_id]);
    raise exception 'Se aceptaron identificadores duplicados.';
  exception when others then
    if sqlerrm <> 'Los slots cambiaron; actualiza la agenda e inténtalo nuevamente.' then raise; end if;
  end;
  if not exists (select 1 from public.agenda_slots where id = third_id and start_minute = 1380 and end_minute = 1425) then
    raise exception 'Una operación inválida alteró la agenda.';
  end if;
  if has_function_privilege('anon', 'public.reorder_agenda_slots(uuid,jsonb,uuid[])', 'execute') then
    raise exception 'Un usuario anónimo puede reordenar slots.';
  end if;
  perform set_config('test.reorder_event', event_id::text, true);
  perform set_config('test.reorder_admin', admin_id::text, true);
  perform set_config('test.reorder_expected', expected::text, true);
  perform set_config('test.reorder_order', array[first_id, second_id, third_id]::text, true);
end;
$$;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  begin
    perform public.reorder_agenda_slots(current_setting('test.reorder_event')::uuid,
      current_setting('test.reorder_expected')::jsonb, current_setting('test.reorder_order')::uuid[]);
    raise exception 'Otro usuario pudo reordenar los slots.';
  exception when others then
    if sqlerrm <> 'Solo un administrador puede modificar la agenda.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.reorder_admin'), true);
  perform public.reorder_agenda_slots(current_setting('test.reorder_event')::uuid,
    current_setting('test.reorder_expected')::jsonb, current_setting('test.reorder_order')::uuid[]);
  if not exists (
    select 1 from public.agenda_slots
    where id = (current_setting('test.reorder_order')::uuid[])[1] and start_minute = 1380 and end_minute = 1410
  ) then raise exception 'Admin no pudo reordenar el slot.'; end if;
end;
$$;
