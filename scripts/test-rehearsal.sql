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
declare days jsonb := (select jsonb_agg(jsonb_build_object('weekday', d, 'opens', case when d = 5 then '18:00' end, 'closes', case when d = 5 then '02:00' end)) from generate_series(1, 7) d);
begin
  insert into public.rehearsal_rooms (name, capacity, is_recording) values ('Sala prueba', 6, true);
  begin insert into public.rehearsal_rooms (name, capacity) values ('SALA PRUEBA', 4); raise exception 'Nombre duplicado aceptado';
  exception when unique_violation then null; end;
  begin insert into public.rehearsal_rooms (name, capacity) values ('Otra', 0); raise exception 'Capacidad inválida aceptada';
  exception when check_violation then null; end;
  perform public.save_rehearsal_hours(days);
  if not exists (select 1 from public.rehearsal_hours where weekday = 5 and opens = '18:00' and closes = '02:00')
    or (select count(*) from public.rehearsal_hours where opens is null) <> 6 then raise exception 'Horarios no guardados'; end if;
  begin perform public.save_rehearsal_hours(jsonb_build_array(jsonb_build_object('weekday', 1, 'opens', '10:00', 'closes', '10:00'))); raise exception 'Horario inválido aceptado';
  exception when others then if sqlerrm = 'Horario inválido aceptado' then raise; end if; end;
end;
$$;
