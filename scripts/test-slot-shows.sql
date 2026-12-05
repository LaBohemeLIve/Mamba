do $$
#variable_conflict use_variable
declare
  admin_id uuid;
  venue_id uuid;
  artist_id uuid;
  agreement_id uuid;
  event_id uuid;
  slot_id uuid;
  copy_id uuid;
  terms jsonb;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  insert into public.venues (name) values ('Venue de prueba') returning id into venue_id;
  insert into public.artists (project_name, type_id, genre_id, contact_name, phone)
    values ('Artista de prueba', (select id from public.artist_types limit 1), (select id from public.music_genres limit 1), 'Contacto', '123') returning id into artist_id;
  insert into public.agreements (name, type, minimum_tickets, sound_included, sound_cost, description)
    values ('Acuerdo original', 'fixed_cost', 10, false, 500, 'Términos originales') returning id into agreement_id;
  select to_jsonb(a) into terms from public.agreements a where a.id = agreement_id;
  event_id := public.save_agenda_event(null, 'Evento de prueba', venue_id, '2026-12-06', 1200, 1380,
    '[{"start_minute":1200,"end_minute":1260}]'::jsonb);
  select id into slot_id from public.agenda_slots where agenda_slots.event_id = event_id;
  perform public.save_slot_show(slot_id, artist_id, terms, false);
  update public.agreements set name = 'Acuerdo cambiado', minimum_tickets = 20 where id = agreement_id;
  delete from public.agreements where id = agreement_id;
  if not exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id and agreement_name = 'Acuerdo original'
    and minimum_tickets = 10 and sound_cost = 500 and description = 'Términos originales') then
    raise exception 'El acuerdo del show no conservó la copia original.';
  end if;
  terms := jsonb_set(terms, '{minimum_tickets}', '25');
  perform public.save_slot_show(slot_id, artist_id, terms, true);
  if not exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id and minimum_tickets = 25) then
    raise exception 'No se editaron los términos del show.';
  end if;
  begin
    perform public.save_slot_show(slot_id, artist_id, jsonb_set(terms, '{minimum_tickets}', '-1'), true);
    raise exception 'Se aceptaron términos inválidos.';
  exception when check_violation then null;
  end;
  if not exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id and minimum_tickets = 25) then
    raise exception 'Un error alteró los términos guardados.';
  end if;
  perform public.save_agenda_event(event_id, 'Evento editado', venue_id, '2026-12-06', 1200, 1380,
    jsonb_build_array(jsonb_build_object('id', slot_id, 'start_minute', 1200, 'end_minute', 1260)));
  if not exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id and minimum_tickets = 25) then
    raise exception 'Editar el evento perdió los términos.';
  end if;
  begin
    perform public.save_slot_show(slot_id, artist_id, terms, false);
    raise exception 'Se sobrescribió un show existente.';
  exception when others then
    if sqlerrm <> 'El estado del slot cambió; actualiza la agenda.' then raise; end if;
  end;
  copy_id := public.agenda_event_action(event_id, 'duplicate', '2026-12-07');
  if exists (select 1 from public.agenda_slots s join public.slot_shows sh on sh.slot_id = s.id where s.event_id = copy_id)
    or exists (select 1 from public.agenda_slots where agenda_slots.event_id = copy_id and show_name is not null) then
    raise exception 'La copia debe tener slots vacíos.';
  end if;
  perform public.agenda_event_action(event_id, 'move', '2026-12-08');
  if not exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id and minimum_tickets = 25) then
    raise exception 'Mover el evento perdió los términos.';
  end if;
  perform public.agenda_event_action(event_id, 'clear_event');
  if exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id) then
    raise exception 'Vaciar evento no eliminó los términos.';
  end if;
  perform public.save_slot_show(slot_id, artist_id, terms, false);
  perform public.slot_action(slot_id, 'clear', true);
  if exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id)
    or not exists (select 1 from public.agenda_slots where id = slot_id and show_name is null) then
    raise exception 'Vaciar slot no eliminó sus términos.';
  end if;
  perform public.save_slot_show(slot_id, artist_id, terms, false);
  begin
    perform public.slot_action(slot_id, 'delete', false);
    raise exception 'Se eliminó un slot con un estado desactualizado.';
  exception when others then
    if sqlerrm <> 'El estado del slot cambió; actualiza la agenda.' then raise; end if;
  end;
  perform public.slot_action(slot_id, 'delete', true);
  if exists (select 1 from public.slot_shows where slot_shows.slot_id = slot_id) then
    raise exception 'Eliminar slot no eliminó sus términos.';
  end if;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  begin
    perform public.slot_action(slot_id, 'delete', true);
    raise exception 'Un usuario no administrador pudo modificar un slot.';
  exception when others then
    if sqlerrm <> 'Solo un administrador puede modificar la agenda.' then raise; end if;
  end;
  begin
    perform public.save_slot_show(slot_id, artist_id, terms, false);
    raise exception 'Un usuario no administrador pudo guardar un show.';
  exception when others then
    if sqlerrm <> 'Solo un administrador puede modificar la agenda.' then raise; end if;
  end;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  select id into slot_id from public.agenda_slots where agenda_slots.event_id = copy_id;
  perform public.save_slot_show(slot_id, artist_id, terms, false);
  perform set_config('test.slot_show_id', slot_id::text, true);
  perform set_config('test.slot_show_admin', admin_id::text, true);
  if has_function_privilege('anon', 'public.save_slot_show(uuid,uuid,jsonb,boolean)', 'execute')
    or has_function_privilege('anon', 'public.slot_action(uuid,text,boolean)', 'execute') then
    raise exception 'Un usuario anónimo puede ejecutar acciones.';
  end if;
end;
$$;

set local role authenticated;
do $$
begin
  if not exists (select 1 from public.slot_shows where slot_id = current_setting('test.slot_show_id')::uuid) then
    raise exception 'Admin no puede leer los términos.';
  end if;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select 1 from public.slot_shows where slot_id = current_setting('test.slot_show_id')::uuid) then
    raise exception 'Otro usuario puede leer los términos.';
  end if;
  begin
    delete from public.slot_shows where slot_id = current_setting('test.slot_show_id')::uuid;
    raise exception 'Se concedió escritura directa a los términos.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.slot_show_admin'), true);
  perform public.slot_action(current_setting('test.slot_show_id')::uuid, 'clear', true);
  if exists (select 1 from public.slot_shows where slot_id = current_setting('test.slot_show_id')::uuid) then
    raise exception 'La limpieza autenticada falló.';
  end if;
end;
$$;
