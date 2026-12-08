do $$
declare
  admin_id uuid; v_user_id uuid; venue_id uuid; event_id uuid; v_slot_id uuid;
  project1 uuid; project2 uuid; request1 uuid; request2 uuid; type_id bigint; genre_id bigint;
  terms jsonb := '{"name":"Acuerdo","minimum_tickets":0,"type":"free","sound_included":true,"sound_cost":null}'::jsonb;
  admin_endpoint text := 'https://fcm.googleapis.com/test-admin';
  artist_endpoint text := 'https://fcm.googleapis.com/test-artist';
  claimed record;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  select id into v_user_id from public.profiles where role = 'artista' limit 1;
  if admin_id is null or v_user_id is null then raise exception 'Se requieren un administrador y un artista.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id)::text, true);
  perform public.register_push_subscription(admin_endpoint, repeat('A', 87), repeat('B', 22));
  perform set_config('request.jwt.claim.sub', v_user_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', v_user_id)::text, true);
  begin
    perform public.register_push_subscription('https://example.invalid/blocked', repeat('A', 87), repeat('B', 22));
    raise exception 'Se aceptó un servicio push no autorizado.';
  exception when others then if sqlerrm = 'Se aceptó un servicio push no autorizado.' then raise; end if; end;
  perform public.register_push_subscription(artist_endpoint, repeat('A', 87), repeat('B', 22));
  select id into type_id from public.artist_types limit 1;
  select id into genre_id from public.music_genres limit 1;
  insert into public.venues (name) values ('Venue de prueba de avisos') returning id into venue_id;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute)
    values ('Evento de prueba de avisos', venue_id, current_date + 30, 1200, 1400) returning id into event_id;
  insert into public.agenda_slots (event_id, start_minute, end_minute)
    values (event_id, 1200, 1260) returning id into v_slot_id;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 1', 'Contacto', type_id, genre_id, '1111111111', v_user_id) returning id into project1;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id)
    values ('Proyecto 2', 'Contacto', type_id, genre_id, '1111111112', v_user_id) returning id into project2;
  request1 := public.request_slot(v_slot_id, project1, null);
  request2 := public.request_slot(v_slot_id, project2, null);
  if not exists (select 1 from public.notifications where request_id = request1 and user_id = admin_id and kind = 'request')
    or not exists (select 1 from public.push_deliveries d join public.notifications n on n.id = d.notification_id
      join public.push_subscriptions s on s.id = d.subscription_id where n.request_id = request1 and s.endpoint = admin_endpoint) then
    raise exception 'No se encoló el aviso al administrador.';
  end if;
  perform public.send_slot_request_message(request1, 'Hola');
  if not exists (select 1 from public.notifications where request_id = request1 and user_id = admin_id and kind = 'message') then
    raise exception 'No se avisó al administrador del mensaje.';
  end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', admin_id)::text, true);
  perform public.send_slot_request_message(request1, 'Respuesta');
  perform public.save_request_agreement(request1, terms);
  perform public.decide_slot_request(request1, 'approved');
  if not exists (select 1 from public.notifications where request_id = request1 and user_id = v_user_id and kind = 'message')
    or not exists (select 1 from public.notifications where request_id = request1 and user_id = v_user_id and kind = 'agreement')
    or not exists (select 1 from public.notifications where request_id = request1 and user_id = v_user_id and kind = 'approved')
    or not exists (select 1 from public.notifications where request_id = request2 and user_id = v_user_id and kind = 'rejected') then
    raise exception 'Faltan avisos al artista.';
  end if;
  update auth.users set banned_until = now() + interval '1 hour' where id = v_user_id;
  if exists (select 1 from public.claim_push_deliveries() where endpoint = artist_endpoint) then
    raise exception 'Se intentó enviar push a una cuenta bloqueada.';
  end if;
  update auth.users set banned_until = null where id = v_user_id;
  select * into claimed from public.claim_push_deliveries() where endpoint = artist_endpoint limit 1;
  if claimed.delivery_id is null then raise exception 'No se pudo reclamar la entrega.'; end if;
  perform public.finish_push_delivery(claimed.delivery_id, 'retry', 'prueba');
  if not exists (select 1 from public.push_deliveries where id = claimed.delivery_id and attempts = 1 and last_error = 'prueba' and claimed_at is null and next_attempt_at > now()) then
    raise exception 'No se programó el reintento.';
  end if;
  perform public.finish_push_delivery(claimed.delivery_id, 'sent', null);
  if not exists (select 1 from public.push_deliveries where id = claimed.delivery_id and delivered_at is not null) then
    raise exception 'No se registró la entrega.';
  end if;
  if has_table_privilege('authenticated', 'public.push_subscriptions', 'select')
    or has_function_privilege('authenticated', 'public.claim_push_deliveries()', 'execute')
    or has_column_privilege('authenticated', 'public.notifications', 'kind', 'update') then
    raise exception 'Los permisos de notificaciones son demasiado amplios.';
  end if;
  perform set_config('test.push_artist', v_user_id::text, true);
  perform set_config('test.push_request', request1::text, true);
end;
$$;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.push_artist'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.push_artist'),
    'iat', extract(epoch from clock_timestamp())::bigint + 3600)::text, true);
  if not exists (select 1 from public.notifications where request_id = current_setting('test.push_request')::uuid and kind = 'approved')
    or exists (select 1 from public.notifications where user_id <> (select auth.uid())) then
    raise exception 'La visibilidad de notificaciones no está limitada al destinatario.';
  end if;
  begin
    perform public.claim_push_deliveries();
    raise exception 'El cliente puede reclamar entregas.';
  exception when insufficient_privilege then null;
  end;
end;
$$;
reset role;
