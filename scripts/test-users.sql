begin;

do $$
declare
  admin_id uuid;
  test_id uuid := gen_random_uuid();
  test_name text := 'test_' || left(replace(test_id::text, '-', ''), 20);
  result jsonb;
begin
  select p.id into admin_id from public.profiles p join auth.users u on u.id = p.id
  where p.role = 'admin' and not p.must_change_password and (u.banned_until is null or u.banned_until <= now()) limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador activo.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'iat', extract(epoch from now())::bigint + 60)::text, true);
  insert into auth.users (id, email, aud, role, created_at, updated_at, raw_user_meta_data, raw_app_meta_data)
    values (test_id, test_name || '@example.invalid', 'authenticated', 'authenticated', now(), now(),
      jsonb_build_object('username', test_name), '{"mamba_initial_role":"productor","mamba_password_change":true}');
  if not exists (select 1 from public.profiles where id = test_id and role = 'productor' and must_change_password) then
    raise exception 'La cuenta nueva no requiere el cambio de contraseña.';
  end if;
  result := public.admin_list_users(test_name, 'productor', 'pending', 'username', true, 0, 10);
  if (result ->> 'total')::integer <> 1 then raise exception 'La búsqueda o el filtro de usuarios falló.'; end if;
  if has_function_privilege('authenticated', 'public.complete_initial_password_change(uuid)', 'execute') then
    raise exception 'Un usuario puede habilitar su cuenta sin cambiar la contraseña.';
  end if;
  perform set_config('test.users_id', test_id::text, true);
end;
$$;

set local role authenticated;
do $$
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.users_id'), true);
  if public.account_access_state() <> 'password_change' or public.is_admin() then
    raise exception 'La cuenta pendiente tiene acceso indebido.';
  end if;
  if exists (select 1 from public.profiles) then raise exception 'La cuenta pendiente puede leer perfiles.'; end if;
  begin
    perform public.admin_list_users();
    raise exception 'Un usuario pendiente puede listar cuentas.';
  exception when others then
    if sqlerrm <> 'Solo un administrador puede consultar usuarios' then raise; end if;
  end;
end;
$$;

reset role;
do $$
declare
  test_id uuid := current_setting('test.users_id')::uuid;
begin
  perform public.complete_initial_password_change(test_id);
  perform set_config('request.jwt.claims', '{"iat":1}', true);
  if public.account_access_state() <> 'reauthenticate' then
    raise exception 'El token anterior al cambio de contraseña sigue siendo válido.';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object('iat', extract(epoch from now())::bigint + 60)::text, true);
  if public.account_access_state() <> 'active' then raise exception 'La cuenta no se habilitó.'; end if;
  update auth.users set banned_until = now() + interval '1 day' where id = test_id;
  if public.account_access_state() <> 'blocked' then raise exception 'La cuenta no se bloqueó.'; end if;
  update auth.users set banned_until = null where id = test_id;
  perform set_config('request.jwt.claims', '{"iat":1}', true);
  if public.account_access_state() <> 'reauthenticate' then
    raise exception 'El token anterior al bloqueo sigue siendo válido.';
  end if;
end;
$$;

rollback;
