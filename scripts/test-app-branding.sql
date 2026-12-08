do $$
declare admin_id uuid; artist_id uuid;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  select id into artist_id from public.profiles where role = 'artista' limit 1;
  if admin_id is null or artist_id is null then raise exception 'Se requieren un administrador y un artista.'; end if;
  perform set_config('test.branding_admin', admin_id::text, true);
  perform set_config('test.branding_artist', artist_id::text, true);
end;
$$;

set local role anon;
do $$
begin
  if not exists (select 1 from public.app_branding where name is null and slogan is null and logo_file_id is null and revision = 0) then
    raise exception 'La identidad predeterminada no es pública.';
  end if;
  if has_table_privilege('anon', 'public.app_branding', 'update')
    or has_function_privilege('anon', 'public.save_app_branding(text,text,text,integer)', 'execute') then
    raise exception 'Un visitante puede modificar la identidad.';
  end if;
end;
$$;
reset role;

set local role authenticated;
do $$
declare saved jsonb;
begin
  perform set_config('request.jwt.claim.sub', current_setting('test.branding_artist'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.branding_artist'),
    'iat', extract(epoch from clock_timestamp())::bigint + 3600)::text, true);
  begin
    perform public.save_app_branding('No autorizado', null, null, 0);
    raise exception 'Un artista pudo cambiar la identidad.';
  exception when others then
    if sqlerrm = 'Un artista pudo cambiar la identidad.' then raise; end if;
  end;
  if has_table_privilege('authenticated', 'public.app_branding', 'update') then
    raise exception 'Los usuarios pueden modificar la tabla directamente.';
  end if;

  perform set_config('request.jwt.claim.sub', current_setting('test.branding_admin'), true);
  perform set_config('request.jwt.claims', json_build_object('sub', current_setting('test.branding_admin'),
    'iat', extract(epoch from clock_timestamp())::bigint + 3600)::text, true);
  saved := public.save_app_branding('  Nombre de prueba  ', '  Slogan  ', 'test_logo_123456', 0);
  if saved->>'name' is distinct from 'Nombre de prueba' or saved->>'slogan' is distinct from 'Slogan'
    or saved->>'logo_file_id' is distinct from 'test_logo_123456' or (saved->>'revision')::integer is distinct from 1 then
    raise exception 'La identidad no se guardó correctamente.';
  end if;
  begin
    perform public.save_app_branding('Desactualizado', null, null, 0);
    raise exception 'Se sobrescribió una revisión más reciente.';
  exception when others then
    if sqlerrm = 'Se sobrescribió una revisión más reciente.' then raise; end if;
  end;
  begin
    perform public.save_app_branding(null, null, 'invalid/id', 1);
    raise exception 'Se aceptó un identificador de imagen inválido.';
  exception when check_violation then null;
  end;
  saved := public.save_app_branding(' ', '', null, 1);
  if saved->>'name' is not null or saved->>'slogan' is not null or saved->>'logo_file_id' is not null
    or (saved->>'revision')::integer is distinct from 2 then
    raise exception 'No se pudo restaurar la identidad predeterminada.';
  end if;
end;
$$;
reset role;
