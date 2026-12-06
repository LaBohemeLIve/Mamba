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
declare
  project text := 'Proyecto prueba ' || gen_random_uuid()::text;
  first_contact uuid;
  second_contact uuid;
  third_contact uuid;
  first_id uuid;
  second_id uuid;
  result jsonb;
  item jsonb;
begin
  if to_regprocedure('public.import_contacts(text,jsonb)') is not null then
    raise exception 'La función de importación sigue disponible';
  end if;
  item := jsonb_build_object('name', 'Contacto de prueba', 'category', 'artist',
    'project_name', project, 'labels', '["Bandas"]'::jsonb, 'phones', '["123"]'::jsonb,
    'emails', '[]'::jsonb, 'source_data', '{"Notes":"original"}'::jsonb);
  first_contact := public.save_contact(item);
  select artist_id into first_id from public.contacts where id = first_contact;
  if first_id is null or not exists (select 1 from public.artists where id = first_id and genre_id is null) then
    raise exception 'No se creó el proyecto incompleto';
  end if;
  second_contact := public.save_contact(item);
  select artist_id into second_id from public.contacts where id = second_contact;
  if first_id <> second_id then raise exception 'El proyecto repetido no se vinculó'; end if;
  result := public.list_contacts(project, 'artist', 'Bandas', 0, 25);
  if (result->>'total')::integer <> 2 then raise exception 'Falló búsqueda o filtros'; end if;
  insert into public.artists (project_name) values (project);
  third_contact := public.save_contact(item);
  if not exists (select 1 from public.contacts where id = third_contact and artist_id is null) then
    raise exception 'La coincidencia ambigua no quedó pendiente';
  end if;
  perform public.save_contact(jsonb_build_object('id', third_contact,
    'name', 'Contacto', 'category', 'artist', 'artist_id', first_id, 'phones', '[]'::jsonb, 'emails', '[]'::jsonb, 'labels', '[]'::jsonb));
  if not exists (select 1 from public.contacts where id = third_contact and artist_id = first_id and source_data->>'Notes' = 'original') then
    raise exception 'No se vinculó manualmente el artista';
  end if;
  perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
  if exists (select 1 from public.contacts where id = first_contact) then raise exception 'Otro rol puede leer contactos'; end if;
  begin
    perform public.save_contact(item);
    raise exception 'Otro rol puede crear contactos';
  exception when others then
    if sqlerrm <> 'Acceso denegado' then raise; end if;
  end;
end;
$$;
reset role;
