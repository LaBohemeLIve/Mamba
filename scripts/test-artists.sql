do $$
declare
  admin_id uuid;
  type_id bigint;
  genre_id bigint;
  artist_id uuid;
begin
  select id into admin_id from public.profiles where role = 'admin' limit 1;
  if admin_id is null then raise exception 'Se necesita un administrador para la prueba.'; end if;
  if (select count(*) from public.artist_types) <> 4 or (select count(*) from public.music_genres) <> 41 then
    raise exception 'Los catálogos no tienen los valores esperados.';
  end if;
  select id into type_id from public.artist_types where name = 'Banda de Covers';
  select id into genre_id from public.music_genres where name = 'Psicodélico';
  if type_id is null or genre_id is null then raise exception 'Falta un valor del catálogo.'; end if;
  perform set_config('request.jwt.claim.sub', admin_id::text, true);
  perform set_config('test.admin_id', admin_id::text, true);
  insert into public.artists (project_name, type_id, genre_id, contact_name, phone, ranking, last_fee, logo_file_id)
  values ('Proyecto de prueba', type_id, genre_id, 'Contacto', '123', 5, 1234.50, 'logo-prueba') returning id into artist_id;
  perform set_config('test.artist_id', artist_id::text, true);
end;
$$;

set local role authenticated;
do $$
begin
  if not exists (select 1 from public.artists where id = current_setting('test.artist_id')::uuid and ranking = 5 and last_fee = 1234.50 and logo_file_id = 'logo-prueba') then
    raise exception 'Admin no puede leer el artista.';
  end if;
  update public.artists set project_name = 'Proyecto editado', logo_file_id = null where id = current_setting('test.artist_id')::uuid;
  if not exists (select 1 from public.artists where id = current_setting('test.artist_id')::uuid and project_name = 'Proyecto editado' and logo_file_id is null) then
    raise exception 'Admin no puede editar el artista.';
  end if;
  begin
    update public.artists set ranking = 6 where id = current_setting('test.artist_id')::uuid;
    raise exception 'Se aceptó un ranking inválido.';
  exception when check_violation then null;
  end;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select 1 from public.artists where id = current_setting('test.artist_id')::uuid)
    or exists (select 1 from public.artist_types) or exists (select 1 from public.music_genres) then
    raise exception 'Otro rol puede leer datos privados.';
  end if;
  begin
    insert into public.artists (project_name, type_id, genre_id, contact_name, phone)
    values ('No autorizado', 1, 1, 'Contacto', '123');
    raise exception 'Otro rol pudo crear un artista.';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', current_setting('test.admin_id'), true);
  delete from public.artists where id = current_setting('test.artist_id')::uuid;
  if exists (select 1 from public.artists where id = current_setting('test.artist_id')::uuid) then
    raise exception 'Admin no puede eliminar el artista.';
  end if;
end;
$$;
