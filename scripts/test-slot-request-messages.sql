do $$
declare
  admin_id uuid; artist_user uuid; outsider uuid; project_id uuid; venue_id uuid;
  event_id uuid; slot_id uuid; request_id uuid; type_id bigint; genre_id bigint;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  select id into artist_user from public.profiles where role <> 'admin' limit 1;
  outsider := gen_random_uuid();
  if admin_id is null or artist_user is null then
    raise exception 'Se requieren un administrador y un usuario no administrador para la prueba.';
  end if;
  select id into type_id from public.artist_types limit 1;
  select id into genre_id from public.music_genres limit 1;
  insert into public.venues (name) values ('Venue de prueba de conversaciones') returning id into venue_id;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
    values ('Evento de prueba de conversaciones', venue_id, current_date + 30, 1200, 1400) returning id into event_id;
  insert into public.agenda_slots (event_id, start_minute, end_minute)
    values (event_id, 1200, 1260) returning id into slot_id;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto de prueba', 'Contacto', type_id, genre_id, '1111111111', artist_user) returning id into project_id;
  insert into public.slot_requests (slot_id, artist_id, requester_id)
    values (slot_id, project_id, artist_user) returning id into request_id;

  perform set_config('request.jwt.claim.sub', artist_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', artist_user)::text, true);
  perform public.send_slot_request_message(request_id, '  Hola  ');
  if (public.slot_request_conversation(request_id)->0->>'body') <> 'Hola' then
    raise exception 'No se guardó el mensaje del solicitante.';
  end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id)::text, true);
  perform public.send_slot_request_message(request_id, 'Respuesta');
  perform public.send_slot_request_message(request_id, 'Otra respuesta');
  if jsonb_array_length(public.slot_request_conversation(request_id)) <> 3 then
    raise exception 'La conversación no conserva todos los mensajes.';
  end if;
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', outsider)::text, true);
  begin
    perform public.slot_request_conversation(request_id);
    raise exception 'Se permitió leer una conversación ajena.';
  exception when others then
    if sqlerrm = 'Se permitió leer una conversación ajena.' then raise; end if;
  end;
  begin
    perform public.send_slot_request_message(request_id, 'Intrusión');
    raise exception 'Se permitió escribir en una conversación ajena.';
  exception when others then
    if sqlerrm = 'Se permitió escribir en una conversación ajena.' then raise; end if;
  end;
  update public.slot_requests set status = 'approved' where id = request_id;
  perform set_config('request.jwt.claim.sub', artist_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', artist_user)::text, true);
  if jsonb_array_length(public.slot_request_conversation(request_id)) <> 3 then
    raise exception 'Debe poder leerse una conversación cerrada.';
  end if;
  begin
    perform public.send_slot_request_message(request_id, 'Mensaje tardío');
    raise exception 'Se permitió escribir en una conversación cerrada.';
  exception when others then
    if sqlerrm = 'Se permitió escribir en una conversación cerrada.' then raise; end if;
  end;
end;
$$;
