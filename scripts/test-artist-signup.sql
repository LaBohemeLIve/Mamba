do $$
declare
  uid uuid; aid uuid; res jsonb; tid bigint; gid bigint; linked uuid;
begin
  select id into uid from public.profiles where role = 'admin' and artist_id is null limit 1;
  select id into tid from public.artist_types limit 1;
  select id into gid from public.music_genres limit 1;
  if public.normalize_phone('11 5555-1234') <> '+5491155551234' or public.normalize_phone('+54 9 11 5555 1234') <> '+5491155551234'
    or public.normalize_phone('011 5555-1234') <> '+5491155551234' or public.normalize_phone('+54 11 5555 1234') <> '+5491155551234'
    or public.normalize_phone('abc') is not null or public.normalize_phone('123') is not null then raise exception 'normalize_phone falla'; end if;

  insert into public.artists (project_name, contact_name, type_id, genre_id, phone) values ('Banda Test', 'Ana', tid, gid, '011 5555-9999') returning id into aid;
  res := public.find_artist_signup('1155559999');
  if res ->> 'status' <> 'artist' or (res ->> 'artist_id')::uuid <> aid then raise exception 'artista no encontrado: %', res; end if;
  if public.find_artist_signup('xx') ->> 'status' <> 'invalid' then raise exception 'invalid'; end if;
  if public.find_artist_signup('1100000001') ->> 'status' <> 'none' then raise exception 'none'; end if;

  insert into public.contacts (name, category, phones) values ('Contacto Test', 'other', array['1144443333']);
  res := public.find_artist_signup('+54 9 11 4444 3333');
  if res ->> 'status' <> 'contact' then raise exception 'contacto no encontrado: %', res; end if;

  begin perform public.complete_artist_signup(uid, '1144443333', '', 'X', tid, gid, 'x@y.com'); raise exception 'Faltan datos aceptado';
  exception when others then if sqlerrm = 'Faltan datos aceptado' then raise; end if; end;
  linked := public.complete_artist_signup(uid, '1144443333', 'Nueva Banda', 'Contacto Test', tid, gid, 'x@y.com');
  if not exists (select 1 from public.artists where id = linked and phone = '+5491144443333' and project_name = 'Nueva Banda')
    or not exists (select 1 from public.contacts where artist_id = linked and category = 'artist')
    or not exists (select 1 from public.profiles where id = uid and artist_id = linked) then raise exception 'alta de contacto falla'; end if;
  if public.find_artist_signup('1144443333') ->> 'status' <> 'taken' then raise exception 'debería estar tomado'; end if;
  begin perform public.complete_artist_signup(uid, '1144443333', 'Otra', 'X', tid, gid, 'x@y.com'); raise exception 'Doble alta aceptada';
  exception when others then if sqlerrm = 'Doble alta aceptada' then raise; end if; end;

  update public.profiles set artist_id = null where id = uid;
  perform public.complete_artist_signup(uid, '011 5555-9999', null, null, null, null, 'a@b.com');
  if not exists (select 1 from public.profiles where id = uid and artist_id = aid) or (select email from public.artists where id = aid) <> 'a@b.com' then raise exception 'alta de artista falla'; end if;

  if not public.signup_rate_limit('t', 2, interval '1 hour') or not public.signup_rate_limit('t', 2, interval '1 hour')
    or public.signup_rate_limit('t', 2, interval '1 hour') then raise exception 'rate limit falla'; end if;
end;
$$;

do $$
declare
  uid uuid; aid uuid; tid bigint; gid bigint; mine jsonb;
begin
  select id into uid from public.profiles where role = 'admin' and artist_id is null limit 1;
  select id into tid from public.artist_types limit 1;
  select id into gid from public.music_genres limit 1;
  insert into public.artists (project_name, contact_name, type_id, genre_id, phone, ranking) values ('Ñandú Rock!', 'Eva', tid, gid, '011 5555-7777', 4) returning id into aid;
  perform public.complete_artist_signup(uid, '1155557777', null, null, null, null, null);
  if (select username from public.profiles where id = uid) <> 'Nandu_Rock' then raise exception 'username: %', (select username from public.profiles where id = uid); end if;

  perform set_config('request.jwt.claim.sub', uid::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', uid)::text, true);
  mine := public.my_artist();
  if mine ->> 'project_name' <> 'Ñandú Rock!' or mine ? 'ranking' then raise exception 'my_artist: %', mine; end if;
  perform public.update_my_artist('Nuevo Nombre', tid, gid, 'Eva', '', 5, 'Rosario', '', 100);
  if not exists (select 1 from public.artists where id = aid and project_name = 'Nuevo Nombre' and ranking = 4 and member_count = 5 and email is null and phone = '+5491155557777' or id = aid and project_name = 'Nuevo Nombre' and ranking = 4 and member_count = 5 and email is null and phone = '011 5555-7777')
    then raise exception 'update_my_artist falla'; end if;
end;
$$;
