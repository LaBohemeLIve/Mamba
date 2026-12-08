do $$
declare
  admin_id uuid; artist_user uuid; venue_id uuid; event_id uuid; v_slot_id uuid;
  project1 uuid; project2 uuid; request1 uuid; request2 uuid; type_id bigint; genre_id bigint;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  select id into artist_user from public.profiles where role = 'artista' limit 1;
  if admin_id is null or artist_user is null then raise exception 'Se requieren un administrador y un artista.'; end if;
  select id into type_id from public.artist_types limit 1;
  select id into genre_id from public.music_genres limit 1;
  insert into public.venues (name) values ('Venue de prueba de mensajes no leídos') returning id into venue_id;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
    values ('Evento de prueba', venue_id, current_date + 30, 1200, 1400) returning id into event_id;
  insert into public.agenda_slots (event_id, start_minute, end_minute)
    values (event_id, 1200, 1260) returning id into v_slot_id;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 1', 'Contacto', type_id, genre_id, '1111111111', artist_user) returning id into project1;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 2', 'Contacto', type_id, genre_id, '1111111112', artist_user) returning id into project2;
  insert into public.slot_requests (slot_id, artist_id, requester_id)
    values (v_slot_id, project1, artist_user) returning id into request1;
  insert into public.slot_requests (slot_id, artist_id, requester_id)
    values (v_slot_id, project2, artist_user) returning id into request2;
  insert into public.notifications (user_id, request_id, kind, created_at, read_at) values
    (admin_id, request1, 'message', now() - interval '3 minutes', null),
    (admin_id, request1, 'message', now() - interval '2 minutes', null),
    (admin_id, request1, 'message', now() - interval '1 minute', null),
    (admin_id, request1, 'message', now(), now()),
    (admin_id, request1, 'agreement', now(), null),
    (admin_id, request2, 'message', now(), null),
    (artist_user, request1, 'message', now() - interval '3 minutes', null);
  perform set_config('test.unread_admin', admin_id::text, true);
  perform set_config('test.unread_artist', artist_user::text, true);
  perform set_config('test.unread_request1', request1::text, true);
  perform set_config('test.unread_request2', request2::text, true);
end;
$$;

set local role authenticated;
do $$
declare request1 uuid := current_setting('test.unread_request1')::uuid;
  request2 uuid := current_setting('test.unread_request2')::uuid;
  requests jsonb;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.unread_admin'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.unread_admin'),
    'iat', extract(epoch from clock_timestamp())::bigint + 3600)::text, true);
  requests := public.admin_slot_requests();
  if (select (item->>'unread_messages')::integer from jsonb_array_elements(requests) item where item->>'id' = request1::text) is distinct from 3
    or (select (item->>'unread_messages')::integer from jsonb_array_elements(requests) item where item->>'id' = request2::text) is distinct from 1 then
    raise exception 'El contador incluye avisos leídos, de otra clase o de otro usuario, o no agrupa por solicitud.';
  end if;
  update public.notifications set read_at = now()
  where request_id = request1 and kind = 'message' and read_at is null and created_at <= now() - interval '2 minutes';
  requests := public.admin_slot_requests();
  if (select (item->>'unread_messages')::integer from jsonb_array_elements(requests) item where item->>'id' = request1::text) is distinct from 1
    or (select (item->>'unread_messages')::integer from jsonb_array_elements(requests) item where item->>'id' = request2::text) is distinct from 1 then
    raise exception 'Marcar mensajes leídos afectó mensajes posteriores u otra solicitud.';
  end if;
  update public.notifications set read_at = now() where request_id = request2 and kind = 'message' and read_at is null;
  requests := public.admin_slot_requests();
  if (select (item->>'unread_messages')::integer from jsonb_array_elements(requests) item where item->>'id' = request2::text) is distinct from 0 then
    raise exception 'Una solicitud sin mensajes no leídos debe tener contador cero.';
  end if;
  perform set_config('request.jwt.claim.sub', current_setting('test.unread_artist'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.unread_artist'),
    'iat', extract(epoch from clock_timestamp())::bigint + 3600)::text, true);
  if (select count(*) from public.notifications where request_id = request1 and kind = 'message' and read_at is null) <> 1 then
    raise exception 'La lectura de otro usuario modificó sus notificaciones.';
  end if;
  begin
    perform public.admin_slot_requests();
    raise exception 'Un artista pudo consultar las solicitudes administrativas.';
  exception when others then
    if sqlerrm = 'Un artista pudo consultar las solicitudes administrativas.' then raise; end if;
  end;
end;
$$;
reset role;
