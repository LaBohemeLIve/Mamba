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
  a uuid; b uuid; changed integer; stats jsonb;
begin
  insert into public.contacts (name, category, labels) values ('Prueba A', 'other', array['zz-x', 'zz-keep']) returning id into a;
  insert into public.contacts (name, category, labels) values ('Prueba B', 'other', '{}') returning id into b;

  changed := public.bulk_contact_labels(array[a, b], array['zz-new', ' zz-x '], array['zz-keep']);
  if changed <> 2 or not exists (select 1 from public.contacts where id = a and labels @> array['zz-x', 'zz-new'] and not labels @> array['zz-keep'])
    or not exists (select 1 from public.contacts where id = b and labels @> array['zz-x', 'zz-new']) then
    raise exception 'El etiquetado masivo falló';
  end if;
  perform public.bulk_contact_labels(array[a], array['zz-x'], '{}');
  if (select cardinality(labels) from public.contacts where id = a) <> 2 then raise exception 'Se duplicó una etiqueta'; end if;

  perform public.save_contact_label('zz-x', '#112233');
  perform public.save_contact_label('zz-renamed', '#aabbcc', 'zz-x');
  if exists (select 1 from public.contacts where labels @> array['zz-x']) or (select count(*) from public.contacts where labels @> array['zz-renamed']) <> 2
    or exists (select 1 from public.contact_label_colors where name = 'zz-x') then
    raise exception 'El renombrado falló';
  end if;
  perform public.save_contact_label('zz-new', '#445566', 'zz-renamed');
  if (select count(*) from public.contacts where labels @> array['zz-new']) <> 2 or (select cardinality(labels) from public.contacts where id = a) <> 1 then
    raise exception 'La fusión falló';
  end if;
  perform public.save_contact_label('zz-empty', '#000000');
  stats := public.contact_label_stats();
  if not exists (select 1 from jsonb_array_elements(stats) e where e->>'name' = 'zz-empty' and (e->>'count')::int = 0 and e->>'color' = '#000000')
    or not exists (select 1 from jsonb_array_elements(stats) e where e->>'name' = 'zz-new' and (e->>'count')::int = 2) then
    raise exception 'Las estadísticas de etiquetas fallaron';
  end if;
  perform public.delete_contact_label('zz-new');
  if exists (select 1 from public.contacts where labels @> array['zz-new']) or exists (select 1 from public.contact_label_colors where name = 'zz-new') then
    raise exception 'La eliminación falló';
  end if;
  begin perform public.save_contact_label('x', 'rojo'); raise exception 'Color inválido aceptado';
  exception when others then if sqlerrm = 'Color inválido aceptado' then raise; end if; end;
end;
$$;
