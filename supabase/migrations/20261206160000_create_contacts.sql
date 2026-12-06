alter table public.artists
  alter column type_id drop not null,
  alter column genre_id drop not null,
  alter column contact_name drop not null,
  alter column phone drop not null;

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text,
  category text not null check (category in ('artist', 'other')),
  artist_id uuid references public.artists(id) on delete set null,
  project_name text,
  phones text[] not null default '{}',
  emails text[] not null default '{}',
  labels text[] not null default '{}',
  notes text,
  source_data jsonb,
  source_hash text,
  source_row integer,
  created_at timestamptz not null default now(),
  check (category = 'artist' or (artist_id is null and project_name is null)),
  check ((source_hash is null and source_row is null) or
    (source_hash ~ '^[0-9a-f]{64}$' and source_row > 0)),
  unique (source_hash, source_row)
);

create index contacts_name_idx on public.contacts (name, id);
create index contacts_labels_idx on public.contacts using gin (labels);
create index artists_normalized_project_idx on public.artists
  (lower(regexp_replace(btrim(project_name), '\s+', ' ', 'g')));

alter table public.contacts enable row level security;
create policy "Admins manage contacts" on public.contacts
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.contacts from anon, authenticated;
grant select, insert, update, delete on public.contacts to authenticated;

create function public.list_contacts(search text, category_filter text, label_filter text, page_number integer, page_size integer)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if page_number < 0 or page_size not in (10, 25, 50) or category_filter not in ('', 'artist', 'other', 'pending') then
    raise exception 'Filtro inválido';
  end if;
  with filtered as (
    select c.id, c.name, c.category, c.artist_id, c.project_name, c.phones, c.emails, c.labels, c.notes,
      a.project_name as linked_project
    from public.contacts c left join public.artists a on a.id = c.artist_id
    where (category_filter = '' or c.category = category_filter
      or (category_filter = 'pending' and c.category = 'artist' and c.artist_id is null))
      and (label_filter = '' or label_filter = any(c.labels))
      and (search = '' or strpos(lower(concat_ws(' ', c.name, c.project_name, a.project_name,
        array_to_string(c.phones, ' '), array_to_string(c.emails, ' '))), lower(search)) > 0)
  ), page as (
    select * from filtered order by name asc nulls last, id
    limit page_size offset (page_number::bigint * page_size)
  )
  select jsonb_build_object('total', (select count(*) from filtered),
    'items', coalesce((select jsonb_agg(to_jsonb(page) order by page.name asc nulls last, page.id) from page), '[]'::jsonb))
  into result;
  return result;
end;
$$;

create function public.contact_labels()
returns setof text
language sql
stable
set search_path = ''
as $$
  select distinct label from public.contacts c cross join lateral unnest(c.labels) label
  where public.is_admin() order by label;
$$;

create function public.save_contact(item jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  contact_id uuid := nullif(item->>'id', '')::uuid;
  selected_artist uuid := nullif(item->>'artist_id', '')::uuid;
  project text := nullif(btrim(item->>'project_name'), '');
  category_value text := item->>'category';
  person text := nullif(btrim(item->>'name'), '');
  match_count integer;
  artist_type bigint;
  phone_value text;
  email_value text;
  result_id uuid;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if category_value not in ('artist', 'other') or category_value is null then
    raise exception 'Categoría inválida';
  end if;
  if contact_id is not null and not exists (select 1 from public.contacts where id = contact_id) then
    raise exception 'El contacto no existe';
  end if;
  if category_value = 'other' then
    selected_artist := null;
    project := null;
  elsif selected_artist is not null then
    select project_name into project from public.artists where id = selected_artist;
    if not found then raise exception 'El artista seleccionado no existe'; end if;
  elsif project is not null then
    if char_length(project) > 120 then raise exception 'El proyecto supera 120 caracteres'; end if;
    perform pg_advisory_xact_lock(hashtext('mamba_contact_artists'));
    select count(*), (array_agg(id order by id))[1] into match_count, selected_artist
    from public.artists
    where lower(regexp_replace(btrim(project_name), '\s+', ' ', 'g')) =
      lower(regexp_replace(project, '\s+', ' ', 'g'));
    if match_count = 0 then
      select id into artist_type from public.artist_types where name = 'Banda'
        and exists (select 1 from jsonb_array_elements_text(coalesce(item->'labels', '[]'::jsonb)) l where lower(l) = 'bandas');
      select value into phone_value from jsonb_array_elements_text(coalesce(item->'phones', '[]'::jsonb)) limit 1;
      select value into email_value from jsonb_array_elements_text(coalesce(item->'emails', '[]'::jsonb)) limit 1;
      insert into public.artists (project_name, type_id, contact_name, phone, email, location)
      values (project, artist_type,
        case when char_length(person) <= 120 then person end,
        case when char_length(phone_value) <= 50 then phone_value end,
        case when char_length(email_value) <= 254 then email_value end,
        case when char_length(item->>'location') <= 200 then nullif(btrim(item->>'location'), '') end)
      returning id into selected_artist;
    elsif match_count > 1 then
      selected_artist := null;
    end if;
  end if;

  if contact_id is null then
    insert into public.contacts (name, category, artist_id, project_name, phones, emails, labels, notes, source_data, source_hash, source_row)
    values (person, category_value, selected_artist, project,
      array(select jsonb_array_elements_text(coalesce(item->'phones', '[]'::jsonb))),
      array(select jsonb_array_elements_text(coalesce(item->'emails', '[]'::jsonb))),
      array(select jsonb_array_elements_text(coalesce(item->'labels', '[]'::jsonb))),
      nullif(btrim(item->>'notes'), ''), item->'source_data', item->>'source_hash',
      nullif(item->>'source_row', '')::integer)
    returning id into result_id;
  else
    update public.contacts set name = person, category = category_value,
      artist_id = selected_artist, project_name = project,
      phones = array(select jsonb_array_elements_text(coalesce(item->'phones', '[]'::jsonb))),
      emails = array(select jsonb_array_elements_text(coalesce(item->'emails', '[]'::jsonb))),
      labels = array(select jsonb_array_elements_text(coalesce(item->'labels', '[]'::jsonb))),
      notes = nullif(btrim(item->>'notes'), '')
    where id = contact_id returning id into result_id;
  end if;
  return result_id;
end;
$$;

create function public.import_contacts(source_hash text, items jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  item jsonb;
  imported integer := 0;
  skipped integer := 0;
begin
  if not public.is_admin() then raise exception 'Acceso denegado'; end if;
  if source_hash !~ '^[0-9a-f]{64}$' or source_hash is null
    or jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 100 then
    raise exception 'Lote de importación inválido';
  end if;
  perform pg_advisory_xact_lock(hashtext('mamba_contact_import'));
  for item in select value from jsonb_array_elements(items) loop
    if (item->>'source_row')::integer is null or (item->>'source_row')::integer < 1 then
      raise exception 'Número de fila inválido';
    end if;
    if exists (select 1 from public.contacts c where c.source_hash = import_contacts.source_hash and c.source_row = (item->>'source_row')::integer) then
      skipped := skipped + 1;
    else
      perform public.save_contact(item || jsonb_build_object('source_hash', source_hash) - 'id' - 'artist_id');
      imported := imported + 1;
    end if;
  end loop;
  return jsonb_build_object('imported', imported, 'skipped', skipped);
end;
$$;

revoke all on function public.save_contact(jsonb), public.import_contacts(text, jsonb),
  public.list_contacts(text, text, text, integer, integer), public.contact_labels() from public, anon;
grant execute on function public.save_contact(jsonb), public.import_contacts(text, jsonb),
  public.list_contacts(text, text, text, integer, integer), public.contact_labels() to authenticated;
