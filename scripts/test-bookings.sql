do $$
declare admin_id uuid;
begin
  select p.id into admin_id from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'admin' and not p.must_change_password and (u.banned_until is null or u.banned_until <= now()) limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador activo.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'iat', extract(epoch from now())::bigint + 60)::text, true);
end;
$$;

set local role authenticated;
do $$
declare room uuid; other uuid; b uuid;
begin
  insert into public.rehearsal_rooms (name, capacity) values ('Sala T1', 4) returning id into room;
  insert into public.rehearsal_rooms (name, capacity) values ('Sala T2', 4) returning id into other;
  insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-07', 1080, 1200, 'Banda') returning id into b;
  begin insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-07', 1140, 1260, 'Otra'); raise exception 'Solapamiento aceptado';
  exception when exclusion_violation then null; end;
  insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-07', 1200, 1260, 'Pegada');
  insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (other, '2030-01-07', 1080, 1200, 'Otra sala');
  insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-07', 1320, 1560, 'Madrugada');
  begin insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-08', 0, 60, 'Choca con madrugada'); exception when exclusion_violation then null; end;
  update public.room_bookings set status = 'cancelled' where id = b;
  insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-07', 1080, 1200, 'Reutiliza cancelada');
  begin insert into public.room_bookings (room_id, booking_date, start_minute, end_minute, artist_name) values (room, '2030-01-09', 600, 600, 'Cero'); raise exception 'Duración cero aceptada';
  exception when check_violation then null; end;
  begin delete from public.rehearsal_rooms where id = room; raise exception 'Sala con reservas eliminada';
  exception when foreign_key_violation then null; end;
end;
$$;
