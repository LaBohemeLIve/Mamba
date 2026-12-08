do $$
declare
  admin_id uuid; user_id uuid; venue_id uuid; event_id uuid; v_slot_id uuid;
  project1 uuid; project2 uuid; request1 uuid; request2 uuid; type_id bigint; genre_id bigint;
  terms jsonb := '{"name":"Acuerdo de prueba","minimum_tickets":10,"type":"free","sound_included":true,"sound_cost":null}'::jsonb;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  select id into user_id from public.profiles where role = 'artista' limit 1;
  if admin_id is null or user_id is null then raise exception 'Se requieren un administrador y un artista.'; end if;
  select id into type_id from public.artist_types limit 1;
  select id into genre_id from public.music_genres limit 1;
  insert into public.venues (name) values ('Venue de prueba de solicitudes') returning id into venue_id;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
    values ('Evento de prueba de solicitudes', venue_id, current_date + 30, 1200, 1400) returning id into event_id;
  insert into public.agenda_slots (event_id, start_minute, end_minute)
    values (event_id, 1200, 1260) returning id into v_slot_id;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 1', 'Contacto', type_id, genre_id, '1111111111', user_id) returning id into project1;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 2', 'Contacto', type_id, genre_id, '1111111112', user_id) returning id into project2;
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id)::text, true);
  request1 := public.request_slot(v_slot_id, project1, 'Hola');
  request2 := public.request_slot(v_slot_id, project2, null);
  begin
    perform public.decide_slot_request(request1, 'approved');
    raise exception 'Un artista pudo aprobar.';
  exception when others then if sqlerrm = 'Un artista pudo aprobar.' then raise; end if; end;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id)::text, true);
  begin
    perform public.decide_slot_request(request1, 'approved');
    raise exception 'Se confirmó sin acuerdo.';
  exception when others then if sqlerrm = 'Se confirmó sin acuerdo.' then raise; end if; end;
  perform public.save_request_agreement(request1, terms);
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', user_id)::text, true);
  if public.request_agreement(request1)->>'name' <> 'Acuerdo de prueba' then raise exception 'El artista no ve el acuerdo.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id)::text, true);
  perform public.decide_slot_request(request1, 'approved');
  if not exists (select 1 from public.slot_requests where id = request1 and status = 'approved')
    or not exists (select 1 from public.slot_requests where id = request2 and status = 'rejected')
    or not exists (select 1 from public.slot_shows where slot_id = v_slot_id and artist_id = project1 and agreement_name = 'Acuerdo de prueba') then
    raise exception 'La confirmación no asignó el show y rechazó las demás solicitudes.';
  end if;
  begin
    perform public.send_slot_request_message(request1, 'Cerrado');
    raise exception 'Se permitió escribir después de confirmar.';
  exception when others then if sqlerrm = 'Se permitió escribir después de confirmar.' then raise; end if; end;
end;
$$;
