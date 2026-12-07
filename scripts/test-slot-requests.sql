do $$
declare
  uid uuid; other uuid; aid uuid; venue uuid; ev uuid; free uuid; taken uuid; past uuid; tid bigint; gid bigint; req uuid; list jsonb;
begin
  select id into uid from public.profiles where role = 'admin' limit 1;
  select id into other from public.profiles where id <> uid limit 1;
  select id into tid from public.artist_types limit 1;
  select id into gid from public.music_genres limit 1;
  insert into public.venues (name) values ('Venue Test') returning id into venue;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute) values ('Futuro', venue, current_date + 30, 1200, 1400) returning id into ev;
  insert into public.agenda_slots (event_id, start_minute, end_minute) values (ev, 1200, 1260) returning id into free;
  insert into public.agenda_slots (event_id, start_minute, end_minute, show_name) values (ev, 1260, 1320, 'Ocupado') returning id into taken;
  insert into public.agenda_events (name, venue_id, start_date, start_minute, end_minute) values ('Pasado', venue, current_date - 3, 1200, 1400);
  insert into public.agenda_slots (event_id, start_minute, end_minute) select id, 1200, 1260 from public.agenda_events where name = 'Pasado' returning id into past;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, owner_id) values ('Proyecto Test', 'Eva', tid, gid, '1111111111', uid) returning id into aid;

  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  list := public.available_slots();
  if not exists (select 1 from jsonb_array_elements(list) x where (x ->> 'slot_id')::uuid = free)
    or exists (select 1 from jsonb_array_elements(list) x where (x ->> 'slot_id')::uuid in (taken, past)) then raise exception 'available_slots: %', list; end if;

  req := public.request_slot(free, aid, ' hola ');
  if not exists (select 1 from public.slot_requests where id = req and status = 'pending' and note = 'hola' and requester_id = uid) then raise exception 'request falla'; end if;
  begin perform public.request_slot(free, aid, null); raise exception 'duplicado aceptado';
  exception when others then if sqlerrm = 'duplicado aceptado' then raise; end if; end;
  begin perform public.request_slot(taken, aid, null); raise exception 'ocupado aceptado';
  exception when others then if sqlerrm = 'ocupado aceptado' then raise; end if; end;
  begin perform public.request_slot(past, aid, null); raise exception 'pasado aceptado';
  exception when others then if sqlerrm = 'pasado aceptado' then raise; end if; end;
  if jsonb_array_length(public.my_slot_requests()) <> 1 then raise exception 'my_slot_requests'; end if;
  perform public.cancel_slot_request(req);
  req := public.request_slot(free, aid, null);

  perform set_config('request.jwt.claim.sub', other::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', other)::text, true);
  begin perform public.request_slot(free, aid, null); raise exception 'proyecto ajeno aceptado';
  exception when others then if sqlerrm = 'proyecto ajeno aceptado' then raise; end if; end;
  begin perform public.cancel_slot_request(req); raise exception 'cancelación ajena aceptada';
  exception when others then if sqlerrm = 'cancelación ajena aceptada' then raise; end if; end;
  if jsonb_array_length(public.my_slot_requests()) <> 0 then raise exception 'solicitudes ajenas visibles'; end if;
end;
$$;
