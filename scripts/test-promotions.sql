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
begin
  insert into public.rehearsal_promotions (name, monthly_hours, price) values ('Pack 8', 8, 40000.50);
  begin insert into public.rehearsal_promotions (name, monthly_hours, price) values ('PACK 8', 4, 1); raise exception 'Nombre duplicado aceptado';
  exception when unique_violation then null; end;
  begin insert into public.rehearsal_promotions (name, monthly_hours, price) values ('Cero', 0, 1); raise exception 'Horas inválidas aceptadas';
  exception when check_violation then null; end;
  begin insert into public.rehearsal_promotions (name, monthly_hours, price) values ('Neg', 1, -1); raise exception 'Importe inválido aceptado';
  exception when check_violation then null; end;
end;
$$;
